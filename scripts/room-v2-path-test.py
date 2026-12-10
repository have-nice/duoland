#!/usr/bin/env python3
"""Offscreen check for the Our Room V2 walking rules.

The real pathfinder lives in `features/room-v2/state/room-v2-path.ts`. This
script repeats the same grid, the same footprint test and the same A* in
Python, loads the real seed layout, and proves three things a headless browser
cannot show here:

  1. a corner-to-corner walk crosses no furniture footprint,
  2. a target inside furniture resolves to the nearest free cell beside it,
  3. a tap outside the room or into a sealed pocket has no walk at all.

    python3 scripts/room-v2-path-test.py
"""
import json
import os
import sys
from collections import deque

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GRID = 24
STEPS = ((1, 0), (-1, 0), (0, 1), (0, -1))

results = []


def record(label, ok, detail=""):
    results.append((label, bool(ok), detail))


def footprint(meta, item):
    width, depth = meta[item["key"]]["footprint"]
    if item.get("rotation", 0) in (90, 270):
        return depth, width
    return width, depth


def load():
    catalogue = json.load(open(os.path.join(ROOT, "features/room-v2/assets/catalogue.json")))
    layout = json.load(open(os.path.join(ROOT, "features/room-v2/assets/initial-layout.json")))
    return {item["key"]: item for item in catalogue["items"]}, layout


def blocked_grid(meta, layout):
    grid = [[0] * GRID for _ in range(GRID)]
    covered = []
    for placement in layout["placements"]:
        entry = meta[placement["key"]]
        if entry["layer"] != "floor":
            continue
        width, depth = footprint(meta, placement)
        cells = []
        for x in range(placement["cx"], min(GRID, placement["cx"] + width)):
            for y in range(placement["cy"], min(GRID, placement["cy"] + depth)):
                grid[y][x] = 1
                cells.append((x, y))
        covered.append((placement["key"], cells))
    return grid, covered


def inside(cell):
    return 0 <= cell[0] < GRID and 0 <= cell[1] < GRID


def is_free(grid, cell):
    return inside(cell) and grid[cell[1]][cell[0]] == 0


def nearest_free(grid, cell):
    start = (round(cell[0]), round(cell[1]))
    if is_free(grid, start):
        return start
    seen = {start} if inside(start) else set()
    queue = deque([start])
    while queue:
        current = queue.popleft()
        for dx, dy in STEPS:
            nxt = (current[0] + dx, current[1] + dy)
            if not inside(nxt) or nxt in seen:
                continue
            seen.add(nxt)
            if grid[nxt[1]][nxt[0]] == 0:
                return nxt
            queue.append(nxt)
    return None


def find_path(grid, start, goal):
    start = (round(start[0]), round(start[1]))
    goal = (round(goal[0]), round(goal[1]))
    if not inside(goal) or grid[goal[1]][goal[0]] == 1:
        return None

    def heuristic(cell):
        return abs(cell[0] - goal[0]) + abs(cell[1] - goal[1])

    open_list = [(heuristic(start), 0, start)]
    came_from = {}
    best = {start: 0}

    while open_list:
        open_list.sort()
        _, cost, current = open_list.pop(0)
        if current == goal:
            path = []
            while current != start:
                path.append(current)
                current = came_from[current]
            return list(reversed(path))
        for dx, dy in STEPS:
            nxt = (current[0] + dx, current[1] + dy)
            if not inside(nxt) or grid[nxt[1]][nxt[0]] == 1:
                continue
            step = cost + 1
            if best.get(nxt, 10**6) <= step:
                continue
            best[nxt] = step
            came_from[nxt] = current
            open_list.append((step + heuristic(nxt), step, nxt))
    return None


def adjacent(a, b):
    return abs(a[0] - b[0]) + abs(a[1] - b[1]) == 1


def main():
    meta, layout = load()
    grid, covered = blocked_grid(meta, layout)
    blocked_cells = sum(row.count(1) for row in grid)

    record(
        "the seed layout blocks furniture cells",
        blocked_cells > 0,
        f"{blocked_cells} cells under {len(covered)} floor pieces",
    )

    # 1. Corner to corner, around the furniture.
    start = nearest_free(grid, (0, 0))
    goal = nearest_free(grid, (GRID - 1, GRID - 1))
    path = find_path(grid, start, goal)
    record("a corner-to-corner walk exists", path is not None, f"{start} -> {goal}")

    if path:
        record("every step is one cell", all(adjacent(a, b) for a, b in zip([start] + path, path)))
        record(
            "the walk stays inside the room",
            all(inside(cell) for cell in [start] + path),
        )
        record(
            "the walk crosses no furniture footprint",
            all(grid[cell[1]][cell[0]] == 0 for cell in path),
            f"{len(path)} steps",
        )
        record(
            "the start cell is free",
            is_free(grid, start),
        )

    # Every cell of every floor piece must resolve to the free cell closest to
    # it, so a tap on the middle of a sofa is answered at its edge.
    free_cells = [(x, y) for y in range(GRID) for x in range(GRID) if grid[y][x] == 0]
    bad = []
    for key, cells in covered:
        for cell in cells:
            landing = nearest_free(grid, cell)
            if landing is None:
                bad.append((key, cell, "no free cell"))
            elif grid[landing[1]][landing[0]] != 0:
                bad.append((key, cell, "landing is blocked"))
            else:
                closest = min(abs(c[0] - cell[0]) + abs(c[1] - cell[1]) for c in free_cells)
                if abs(landing[0] - cell[0]) + abs(landing[1] - cell[1]) != closest:
                    bad.append((key, cell, f"landing {landing} is not the nearest"))
    record(
        "a target inside furniture resolves to the nearest free cell",
        not bad,
        "" if not bad else f"{len(bad)} bad targets, first {bad[0]}",
    )

    # 2. Walks that must not exist.
    record("a tap outside the room has no walk", find_path(grid, start, (GRID + 4, 2)) is None)

    sealed = [[0] * GRID for _ in range(GRID)]
    for x in range(GRID):
        sealed[1][x] = 1
    record(
        "a sealed pocket has no walk",
        find_path(sealed, (5, 0), (5, 5)) is None,
    )

    # 3. A clear walk is the shortest one.
    open_grid = [[0] * GRID for _ in range(GRID)]
    straight = find_path(open_grid, (2, 2), (9, 6))
    record(
        "an empty room walks the shortest way",
        straight is not None and len(straight) == 7 + 4,
        f"{len(straight) if straight else 'none'} steps",
    )

    passed = sum(1 for _, ok, _ in results if ok)
    print("Our Room V2 · walking check")
    print(f"  layout: {len(covered)} furniture footprints, {blocked_cells} blocked cells")
    for label, ok, detail in results:
        mark = "PASS" if ok else "FAIL"
        extra = f"  ({detail})" if detail else ""
        print(f"  [{mark}] {label}{extra}")
    print(f"\n{passed}/{len(results)} checks passed")
    if passed != len(results):
        sys.exit(1)


if __name__ == "__main__":
    main()
