#!/usr/bin/env python3
"""Offscreen check for the Our Room V2 notes and shared switches.

The real positions live in `features/room-v2/state/room-v2-notes.ts` and the
switch object in `state/room-v2-shared.ts`. This script repeats those formulas in
Python and checks three things a headless browser cannot show here:

  1. a note on any wall cell resolves to a point inside that wall, and a note on
     any floor cell resolves to the centre of its diamond,
  2. a light switched off survives a save/load round trip through
     `room_v2_configurations.shared_state`, and the JSON stays under the table's
     600-byte check,
  3. the revision contract is the same as the furniture: only old + 1 is
     accepted, and a stale writer gets nothing.

    python3 scripts/room-v2-note-light-test.py
"""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GRID = 24
EDGE = (GRID * 16) / 2  # 192: screen y at the far floor corner
WALL_HEIGHT = 96
# The two back walls, as fractions along the wall (see engine/room-shape.ts).
WINDOWS = [("north", 0.12, 0.26), ("north", 0.58, 0.72), ("west", 0.16, 0.3)]

results = []


def record(label, ok, detail=""):
    results.append((label, bool(ok), detail))


def note_screen(face, cell_x, cell_y):
    """The same formula as noteScreen() in state/room-v2-notes.ts."""
    if face == "wall":
        if cell_y == 0:
            return ((cell_x + 0.5) * 16, (cell_x + 0.5) * 8 - 44)
        return (-(cell_y + 0.5) * 16, (cell_y + 0.5) * 8 - 44)
    return ((cell_x - cell_y) * 16, (cell_x + cell_y + 1) * 8)


def grid_to_screen(gx, gy):
    return ((gx - gy) * 16, (gx + gy) * 8)


def wall_floor_y(side, cell):
    """Screen y of the floor line under a wall cell."""
    return (cell + 0.5) * 8


def main():
    catalogue = json.load(open(os.path.join(ROOT, "features/room-v2/assets/catalogue.json")))
    meta = {item["key"]: item for item in catalogue["items"]}

    # 1. Wall notes.
    bad_wall = []
    for side in ("north", "west"):
        seen = set()
        # The far corner cell (0, 0) belongs to the north wall, so the west wall
        # starts one cell in; that is the same rule the app uses.
        start = 0 if side == "north" else 1
        for cell in range(start, GRID):
            face_x, face_y = note_screen("wall", cell, 0) if side == "north" else note_screen("wall", 0, cell)
            floor_y = wall_floor_y(side, cell)
            height = floor_y - face_y
            if not (0 < height < WALL_HEIGHT):
                bad_wall.append((side, cell, "outside the wall band", height))
                continue
            if side == "north" and not (0 < face_x < EDGE * 2):
                bad_wall.append((side, cell, "past the north wall", face_x))
            if side == "west" and not (-EDGE * 2 < face_x < 0):
                bad_wall.append((side, cell, "past the west wall", face_x))
            if (face_x, face_y) in seen:
                bad_wall.append((side, cell, "duplicate position"))
            seen.add((face_x, face_y))
    record(
        "a wall note lands inside the wall it hangs on",
        not bad_wall,
        "" if not bad_wall else f"{len(bad_wall)} bad spots, first {bad_wall[0]}",
    )
    record(
        "wall notes are 44 px above the floor line",
        wall_floor_y("north", 5) - note_screen("wall", 5, 0)[1] == 44,
    )

    # 2. Floor notes.
    bad_floor = []
    for x in range(GRID):
        for y in range(GRID):
            note = note_screen("floor", x, y)
            centre = grid_to_screen(x + 0.5, y + 0.5)
            if note != centre:
                bad_floor.append((x, y))
    record(
        "a floor note lands on the centre of its diamond",
        not bad_floor,
        "" if not bad_floor else f"{len(bad_floor)} bad cells",
    )

    # 3. The shared switch object, saved and loaded again.
    def serialize(state):
        out = {}
        if state["off"]:
            out["off"] = list(state["off"])
        if state["open"]:
            out["open"] = list(state["open"])
        if state["curtains"]:
            out["cur"] = list(state["curtains"])
        return out

    def parse(raw):
        return {
            "off": [v for v in raw.get("off", []) if isinstance(v, str)],
            "open": [v for v in raw.get("open", []) if isinstance(v, str)],
            "curtains": [v for v in raw.get("cur", []) if isinstance(v, str)],
        }

    room = {"off": [], "open": [], "curtains": []}
    lights = [key for key, item in meta.items() if item["interaction"] == "light"]
    toggles = [key for key, item in meta.items() if item["interaction"] == "toggle"]
    infos = [key for key, item in meta.items() if item["interaction"] == "info"]
    record("the catalogue has six lights", len(lights) == 6, f"{len(lights)} lights")
    record("the catalogue has toggling doors", len(toggles) >= 1, f"{len(toggles)} doors")
    record("wall pieces can carry a line of text", len(infos) >= 1, f"{len(infos)} info pieces")

    # A real object id is a uuid; use six of them plus every switch, worst case.
    ids = [f"{n:08d}-1111-2222-3333-444444444444" for n in range(1, 7)]
    room["off"] = ids[:6]
    room["open"] = ids[:6]
    room["curtains"] = [f"{side}:{start}" for side, start, _ in WINDOWS]

    text = json.dumps(serialize(room))
    record("the full switch object fits the 600-byte column", len(text.encode("utf-8")) <= 600, f"{len(text)} bytes")

    loaded = parse(json.loads(text))
    record(
        "a light switched off is still off after a reload",
        loaded["off"] == room["off"] and ids[0] in loaded["off"],
    )
    record("open doors and drawn curtains survive too", loaded["open"] == room["open"] and loaded["curtains"] == room["curtains"])

    off_again = parse(serialize({**room, "off": [v for v in room["off"] if v != ids[1]]}))
    record("switching a light back on removes it", ids[1] not in off_again["off"] and ids[0] in off_again["off"])

    # 4. The revision contract, as the trigger and the `.eq('revision')` filter do it.
    table = {"revision": 1, "shared_state": serialize({"off": [], "open": [], "curtains": []})}

    def update(expected, state):
        if table["revision"] != expected:
            return False
        table["revision"] = expected + 1
        table["shared_state"] = serialize(state)
        return True

    def toggle_light(state, light, on):
        off = [v for v in state["off"] if v != light]
        if not on:
            off.append(light)
        return {**state, "off": off}

    first = update(1, toggle_light(parse(table["shared_state"]), ids[0], False))
    record("the first toggle is accepted", first and table["revision"] == 2)
    stale = update(1, toggle_light(parse(table["shared_state"]), ids[1], False))
    record("a stale writer is refused", not stale)
    second = update(2, toggle_light(parse(table["shared_state"]), ids[2], False))
    record("the next toggle continues from revision 2", second and table["revision"] == 3)
    record(
        "both lights are off after the round trip",
        ids[0] in table["shared_state"]["off"]
        and ids[2] in table["shared_state"]["off"]
        and ids[1] not in table["shared_state"]["off"],
    )

    passed = sum(1 for _, ok, _ in results if ok)
    print("Our Room V2 · notes and switches check")
    for label, ok, detail in results:
        mark = "PASS" if ok else "FAIL"
        extra = f"  ({detail})" if detail else ""
        print(f"  [{mark}] {label}{extra}")
    print(f"\n{passed}/{len(results)} checks passed")
    if passed != len(results):
        sys.exit(1)


if __name__ == "__main__":
    main()
