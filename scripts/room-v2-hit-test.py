#!/usr/bin/env python3
"""Offscreen check for the Our Room V2 placement rules.

The real hit test and depth sort live in `features/room-v2/engine/room-scene.ts`
and `state/room-v2-model.ts`. This script repeats those few formulas in Python —
same atlas, same catalogue, same seed layout — and reports which piece a click
would pick at sample points, plus the depth order around it.

    python3 scripts/room-v2-hit-test.py

It cannot prove Pixi draws correctly; it proves the picking maths and the drop
rules, which is what a headless browser cannot show here.
"""
import json
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GRID = 24
TILE_W, TILE_H = 32, 16
OPENINGS = {
    "north": [("window", 0.12, 0.26), ("window", 0.58, 0.72)],
    "west": [("window", 0.16, 0.30), ("door", 0.56, 0.72)],
}
LAYER_RANK = {"wall": 0, "rug": 1}


def grid_to_screen(gx, gy):
    return ((gx - gy) * (TILE_W / 2), (gx + gy) * (TILE_H / 2))


def load():
    frames = json.load(open(os.path.join(ROOT, "public/room-v2/atlas.json")))["frames"]
    catalogue = json.load(open(os.path.join(ROOT, "features/room-v2/assets/catalogue.json")))
    layout = json.load(open(os.path.join(ROOT, "features/room-v2/assets/initial-layout.json")))
    meta = {item["key"]: item for item in catalogue["items"]}
    return frames, meta, layout


def footprint(meta, item):
    width, depth = meta[item["key"]]["footprint"]
    if item["rotation"] in (90, 270):
        return depth, width
    return width, depth


def is_mirrored(meta, item):
    can_flip = meta[item["key"]]["flip"]
    quarter = item["rotation"] in (90, 270)
    return bool(item["flip"]) != bool(quarter and can_flip)


def build_items(meta, layout, frames):
    items = []
    for index, placement in enumerate(layout["placements"]):
        key = placement["key"]
        entry = meta[key]
        item = {
            "id": f"{key}#{index}",
            "key": key,
            "layer": entry["layer"],
            "cx": placement["cx"],
            "cy": placement["cy"],
            "rotation": placement.get("rotation", 0),
            "flip": placement.get("flip", False),
            "elevation": placement.get("elevation", round(placement.get("lift", 0) / 10)),
            "zBias": placement.get("bias", 0),
        }
        width, depth = footprint(meta, item)
        base = grid_to_screen(item["cx"] + width, item["cy"] + depth)
        tex_w, tex_h = frames[key][2], frames[key][3]
        item["pos"] = (base[0], base[1] - item["elevation"] * 10)
        item["depth"] = ((item["cx"] + width - 1) + (item["cy"] + depth - 1)) * 10 + item["zBias"]
        item["rank"] = LAYER_RANK.get(item["layer"], 2) * 1_000_000 + item["depth"]
        item["bounds"] = (item["pos"][0] - tex_w / 2, item["pos"][1] - tex_h, tex_w, tex_h)
        item["front"] = (item["cx"] + width - 1, item["cy"] + depth - 1)
        items.append(item)
    return items


def contains(item, x, y):
    bx, by, bw, bh = item["bounds"]
    return bx <= x <= bx + bw and by <= y <= by + bh


def hit_test(items, x, y):
    hit = None
    for item in items:
        if not contains(item, x, y):
            continue
        if hit is None or item["rank"] > hit["rank"]:
            hit = item
    return hit


def legal(meta, item):
    width, depth = footprint(meta, item)
    if item["cx"] < 0 or item["cy"] < 0:
        return False
    if item["cx"] + width > GRID or item["cy"] + depth > GRID:
        return False
    if item["layer"] != "wall":
        return True
    if width != 1 and depth != 1:
        return False
    if item["cy"] == 0:
        side, start, span = "north", item["cx"], width
    elif item["cx"] == 0:
        side, start, span = "west", item["cy"], depth
    else:
        return False
    end = start + span
    for _, low, high in OPENINGS[side]:
        if high * GRID > start + 0.02 and low * GRID < end - 0.02:
            return False
    return True


def point_in(item, fx, fy):
    bx, by, bw, bh = item["bounds"]
    return bx + bw * fx, by + bh * fy


def main():
    frames, meta, layout = load()
    items = build_items(meta, layout, frames)
    failures = []

    def by_key(key):
        return next(item for item in items if item["key"] == key)

    # A piece must be reachable somewhere in its own sprite: at least one pixel
    # of its box has to pick it, and the click must land on it, not a neighbour.
    cases = [
        "lamp.table",
        "nightstand.wood",
        "bed.plum.double",
        "sofa.red",
        "rug.rose.big",
        "rug.cottage",
        "kitchen.oven.stone",
        "wall.banner.gold",
        "decor.clock.floor",
        "plant.hedge",
    ]

    def samples(item, n=8):
        for i in range(n):
            for j in range(n):
                yield point_in(item, (i + 0.5) / n, (j + 0.5) / n)

    print("== hit test: every listed piece is clickable")
    for key in cases:
        item = by_key(key)
        hits = 0
        first = None
        for x, y in samples(item):
            hit = hit_test(items, x, y)
            if hit and hit["key"] == key:
                hits += 1
                if first is None:
                    first = (x, y)
        total = 64
        ok = hits > 0
        if not ok:
            failures.append(f"{key} cannot be clicked anywhere in its sprite")
        print(f"  {'ok  ' if ok else 'FAIL'} {key:26s} clicks land on it in {hits}/{total} samples")

    print("== occlusion: the front piece wins")
    for key in ["lamp.table", "coffee.table", "sofa.red", "kitchen.oven.stone", "wall.banner.gold"]:
        item = by_key(key)
        x, y = point_in(item, 0.5, 0.5)
        hit = hit_test(items, x, y)
        got = hit["key"] if hit else None
        ok = got == key
        if not ok:
            failures.append(f"centre of {key} picked {got}")
        print(f"  {'ok  ' if ok else 'FAIL'} centre of {key:26s} -> {got}")

    # Empty floor in the front-right corner of the room.
    empty = grid_to_screen(22.5, 22.5)
    hit = hit_test(items, empty[0], empty[1])
    ok = hit is None
    if not ok:
        failures.append(f"empty floor picked {hit['key']}")
    print(f"  {'ok  ' if ok else 'FAIL'} {'empty floor near the front corner':38s} -> {hit['key'] if hit else None}")

    # Depth order: wherever a click lands on several pieces, the one that wins
    # must never be further back than another piece of the same layer.
    print("== depth order at every sample point")
    checked = 0
    for key in cases:
        item = by_key(key)
        for x, y in samples(item):
            hit = hit_test(items, x, y)
            if hit is None:
                continue
            overlapping = [other for other in items if contains(other, x, y)]
            # A larger cell sum is nearer the viewer. Pieces on the same
            # diagonal tie, and the tie-breaker (z_bias) decides; that is fine.
            behind = [
                other for other in overlapping
                if other["layer"] == hit["layer"]
                and sum(other["front"]) > sum(hit["front"])
            ]
            checked += 1
            if behind:
                failures.append(
                    f"{hit['key']} picked but {behind[0]['key']} is nearer at {x:.0f},{y:.0f}"
                )
    print(f"  {'ok  ' if not failures else 'FAIL'} {checked} sample points, closer pieces always win")

    # Drop rules.
    print("== drop rules")
    checks = [
        ("bed inside the room", {"key": "bed.plum.double", "layer": "floor", "cx": 4, "cy": 4, "rotation": 0}, True),
        ("bed half outside the room", {"key": "bed.plum.double", "layer": "floor", "cx": 22, "cy": 4, "rotation": 0}, False),
        ("bed turned, still inside", {"key": "bed.plum.double", "layer": "floor", "cx": 4, "cy": 4, "rotation": 90}, True),
        ("bed turned, now outside", {"key": "bed.plum.double", "layer": "floor", "cx": 23, "cy": 4, "rotation": 90}, False),
        ("picture on the north wall", {"key": "wall.banner.gold", "layer": "wall", "cx": 9, "cy": 0, "rotation": 0}, True),
        ("picture over a window", {"key": "wall.banner.gold", "layer": "wall", "cx": 3, "cy": 0, "rotation": 0}, False),
        ("picture over the doorway", {"key": "wall.banner.gold", "layer": "wall", "cx": 0, "cy": 14, "rotation": 0}, False),
        ("picture in the middle of the floor", {"key": "wall.banner.gold", "layer": "wall", "cx": 10, "cy": 10, "rotation": 0}, False),
    ]
    for label, item, expected in checks:
        padded = {**item, "flip": False, "elevation": 0, "zBias": 0}
        ok = legal(meta, padded) == expected
        if not ok:
            failures.append(f"drop rule {label}: expected {expected}")
        print(f"  {'ok  ' if ok else 'FAIL'} {label:38s} -> {'allowed' if legal(meta, padded) else 'refused'}")

    print()
    if failures:
        for line in failures:
            print("FAILED:", line)
        sys.exit(1)
    print(f"all checks passed · {len(items)} placed pieces · {len(cases)} clickable pieces · {checked} depth samples · {len(checks)} drop rules")


if __name__ == "__main__":
    main()
