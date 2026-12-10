#!/usr/bin/env python3
"""Build the Our Room V2 sprite atlas from the free art packs.

One-off build tool, not part of the app runtime: the site only ever loads the
finished atlas. Run it again after you change a rect in
`features/room-v2/assets/catalogue.json`.

    python3 scripts/room-v2-build-atlas.py

Needs Pillow (`pip install pillow`). It reads the source sheets that sit next to
their licence files in `public/room-v2/source/`, cuts each catalogue rect, packs
the pieces into one `public/room-v2/atlas.png` and writes the matching
`public/room-v2/atlas.json` (key -> x, y, width, height).
"""
import json
import os
import sys

from PIL import Image, ImageEnhance, ImageOps

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CATALOGUE = os.path.join(ROOT, "features/room-v2/assets/catalogue.json")
OUT_PNG = os.path.join(ROOT, "public/room-v2/atlas.png")
OUT_JSON = os.path.join(ROOT, "public/room-v2/atlas.json")
PAD = 2


def load_sheets(catalogue):
    sheets = {}
    for sheet_id, rel in catalogue["sheets"].items():
        path = os.path.join(ROOT, rel)
        if not os.path.exists(path):
            sys.exit(f"missing source sheet: {rel}")
        sheets[sheet_id] = Image.open(path).convert("RGBA")
    return sheets


def recolor_reds(image):
    """Turns the red shirt of the guest sprite into a teal one.

    The sheet is indexed with flat colours, so this is a hue swap and keeps
    every shade: the second person is the same character in another colour.
    """
    pixels = image.load()
    for y in range(image.height):
        for x in range(image.width):
            r, g, b, a = pixels[x, y]
            if a > 0 and g == 0 and b == 0 and r > 40:
                pixels[x, y] = (0, int(r * 0.45), int(r * 0.42), a)
    return image


def character_pieces(catalogue, sheets):
    """Walk frames for every palette variant, one key per direction and frame."""
    config = catalogue.get("characters")
    if not config:
        return []
    frame_w, frame_h = config["frame"]
    count = config["framesPerDirection"]
    pieces = []

    for variant, options in config["variants"].items():
        sheet = sheets[config["sheet"]]
        if options.get("recolorReds"):
            sheet = recolor_reds(sheet.copy())
        for direction, spec in config["directions"].items():
            for index in range(count):
                box = (index * frame_w, spec["row"] * frame_h, (index + 1) * frame_w, (spec["row"] + 1) * frame_h)
                crop = sheet.crop(box)
                if spec.get("mirror"):
                    crop = ImageOps.mirror(crop)
                pieces.append((f"char.{variant}.{direction}.{index}", crop))
    return pieces


def collect(catalogue, sheets):
    """Every drawable key with its cropped image, in catalogue order."""
    pieces = character_pieces(catalogue, sheets)
    for key, tile in catalogue["tiles"].items():
        sheet = sheets[tile["sheet"]]
        x, y, w, h = tile["rect"]
        crop = sheet.crop((x, y, x + w, y + h))
        # Floor tiles are drawn for a 64 px tile but the room grid is 32 px.
        scale = tile.get("scale")
        if scale:
            crop = crop.resize((round(w * scale), round(h * scale)), Image.NEAREST)
        # The pack's wood is quite dark for a whole floor, so lift it a little.
        brighten = tile.get("brighten")
        if brighten:
            crop = ImageEnhance.Brightness(crop).enhance(brighten)
        pieces.append((key, crop))
    for item in catalogue["items"]:
        sheet = sheets[item["sheet"]]
        x, y, w, h = item["rect"]
        if x + w > sheet.width or y + h > sheet.height:
            sys.exit(f"{item['key']}: rect {item['rect']} is outside {sheet.size}")
        crop = sheet.crop((x, y, x + w, y + h))
        if crop.getchannel("A").getbbox() is None:
            sys.exit(f"{item['key']}: rect {item['rect']} is empty")
        pieces.append((item["key"], crop))
    return pieces


def pack(pieces, width=1024):
    """Simple shelf packer: tallest first, rows padded by PAD."""
    ordered = sorted(pieces, key=lambda p: (-p[1].height, -p[1].width))
    rows, row, row_w, row_h = [], [], 0, 0
    for key, image in ordered:
        if row and row_w + image.width + PAD > width:
            rows.append((row, row_w, row_h))
            row, row_w, row_h = [], 0, 0
        row.append((key, image))
        row_w += image.width + PAD
        row_h = max(row_h, image.height)
    if row:
        rows.append((row, row_w, row_h))

    total_h = sum(h + PAD for _, _, h in rows) + PAD
    atlas = Image.new("RGBA", (width, total_h), (0, 0, 0, 0))
    frames = {}
    y = PAD
    for row, _, row_h in rows:
        x = PAD
        for key, image in row:
            atlas.alpha_composite(image, (x, y))
            frames[key] = [x, y, image.width, image.height]
            x += image.width + PAD
        y += row_h + PAD
    return atlas, frames


def main():
    catalogue = json.load(open(CATALOGUE))
    sheets = load_sheets(catalogue)
    pieces = collect(catalogue, sheets)
    keys = [k for k, _ in pieces]
    if len(keys) != len(set(keys)):
        dupes = {k for k in keys if keys.count(k) > 1}
        sys.exit(f"duplicate keys: {sorted(dupes)}")

    atlas, frames = pack(pieces)
    atlas.save(OUT_PNG, optimize=True)
    with open(OUT_JSON, "w") as fh:
        json.dump({"image": "atlas.png", "frames": frames}, fh, indent=0)
        fh.write("\n")

    print(f"{len(frames)} sprites -> {os.path.relpath(OUT_PNG, ROOT)} {atlas.size}")
    print(f"frames -> {os.path.relpath(OUT_JSON, ROOT)}")


if __name__ == "__main__":
    main()
