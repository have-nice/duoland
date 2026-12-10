#!/usr/bin/env python3
"""Render the Our Room V2 room to a PNG, offscreen, to check the art and layout.

This is a development check only. It repeats the engine's isometric maths in
Python so the composed room can be looked at without a browser (the headless
browser here cannot run WebGL). It reads the same three files the app reads:

    public/room-v2/atlas.png + atlas.json
    features/room-v2/assets/catalogue.json
    features/room-v2/assets/initial-layout.json

    python3 scripts/room-v2-preview.py [out.png]

It is not a substitute for the live page, and nothing in the app imports it.
"""
import json
import os
import sys

from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

GRID = 24
TILE_W, TILE_H = 32, 16
WALL_H, WALL_CAP, BASEBOARD = 96, 6, 10
FLOOR_LIGHT, FLOOR_DARK = 0x9a6f47, 0x8d6440
WALL_FILL, WALL_TOP, WALL_TRIM = (214, 196, 170), (236, 222, 199), (110, 82, 57)

HALF_W = GRID * TILE_W // 2
DEPTH = GRID * TILE_H


def load():
    atlas = Image.open(os.path.join(ROOT, "public/room-v2/atlas.png")).convert("RGBA")
    frames = json.load(open(os.path.join(ROOT, "public/room-v2/atlas.json")))["frames"]
    catalogue = json.load(open(os.path.join(ROOT, "features/room-v2/assets/catalogue.json")))
    layout = json.load(open(os.path.join(ROOT, "features/room-v2/assets/initial-layout.json")))
    items = {i["key"]: i for i in catalogue["items"]}
    return atlas, frames, catalogue, items, layout


def grid_to_screen(gx, gy):
    return ((gx - gy) * (TILE_W // 2), (gx + gy) * (TILE_H // 2))


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "features/room-v2/room-preview.png")
    atlas, frames, catalogue, items, layout = load()

    pad = 60
    width = HALF_W * 2 + pad * 2
    height = DEPTH + WALL_H + WALL_CAP + pad * 2
    img = Image.new("RGBA", (width, height), (20, 16, 15, 255))
    draw = ImageDraw.Draw(img)
    ox, oy = HALF_W + pad, WALL_H + WALL_CAP + pad

    def blit(key, wx, wy, anchor=(0.5, 1.0)):
        x, y, w, h = frames[key]
        piece = atlas.crop((x, y, x + w, y + h))
        px = ox + wx - w * anchor[0]
        py = oy + wy - h * anchor[1]
        img.alpha_composite(piece, (int(round(px)), int(round(py))))

    # floor
    wood = frames["floor.wood"]
    for gy in range(GRID):
        for gx in range(GRID):
            cx, cy = grid_to_screen(gx + 0.5, gy + 0.5)
            key = "floor.wood" if (gx + gy) % 7 else "floor.wood.dark"
            x, y, w, h = frames[key]
            img.alpha_composite(atlas.crop((x, y, x + w, y + h)), (int(ox + cx - w / 2), int(oy + cy - h / 2)))

    # walls: two back faces plus their thick tops
    for side in ("north", "west"):
        a = grid_to_screen(0, 0)
        b = grid_to_screen(GRID, 0) if side == "north" else grid_to_screen(0, GRID)
        poly = [(ox + a[0], oy + a[1] - WALL_H), (ox + b[0], oy + b[1] - WALL_H),
                (ox + b[0], oy + b[1]), (ox + a[0], oy + a[1])]
        draw.polygon(poly, fill=WALL_FILL)
        top = [(ox + a[0], oy + a[1] - WALL_H), (ox + b[0], oy + b[1] - WALL_H),
               (ox + b[0], oy + b[1] - WALL_H + WALL_CAP), (ox + a[0], oy + a[1] - WALL_H + WALL_CAP)]
        draw.polygon(top, fill=WALL_TOP)
        base = [(ox + a[0], oy + a[1]), (ox + b[0], oy + b[1]),
                (ox + b[0], oy + b[1] - BASEBOARD), (ox + a[0], oy + a[1] - BASEBOARD)]
        draw.polygon(base, fill=WALL_TRIM)

    def place(entry):
        item = items[entry["key"]]
        w, h = item["footprint"]
        cx, cy = entry["cx"], entry["cy"]
        base = grid_to_screen(cx + w, cy + h)
        blit(entry["key"], base[0], base[1] - entry.get("lift", 0))

    # draw order: wall art, rugs, then everything sorted by depth
    walls = [e for e in layout["placements"] if items[e["key"]]["layer"] == "wall"]
    rugs = [e for e in layout["placements"] if items[e["key"]]["layer"] == "rug"]
    rest = [e for e in layout["placements"] if items[e["key"]]["layer"] == "floor"]

    for entry in walls:
        place(entry)
    for entry in rugs:
        place(entry)

    def depth(entry):
        item = items[entry["key"]]
        w, h = item["footprint"]
        return ((entry["cx"] + w - 1) + (entry["cy"] + h - 1)) * 10 + entry.get("bias", 0)

    for entry in sorted(rest, key=lambda e: (depth(e), e["cx"])):
        place(entry)

    # furniture and layout sanity: report overlapping floor footprints
    taken = {}
    for entry in rest:
        item = items[entry["key"]]
        w, h = item["footprint"]
        for x in range(entry["cx"], entry["cx"] + w):
            for y in range(entry["cy"], entry["cy"] + h):
                if (x, y) in taken:
                    print(f"overlap at {x},{y}: {entry['key']} over {taken[(x, y)]}")
                taken[(x, y)] = entry["key"]

    img.save(out)
    print("wrote", out, img.size)


if __name__ == "__main__":
    main()
