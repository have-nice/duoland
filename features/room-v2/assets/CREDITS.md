# Our Room V2 — art credits

Every sprite in the V2 room comes from a free pack. Nothing here is paid, and nothing here is
drawn by an icon font, an emoji or a plain shape.

The original sheets are committed unchanged in `public/room-v2/source/<pack>/`, next to this
file. `scripts/room-v2-build-atlas.py` cuts the rects listed in `catalogue.json` out of them and
packs `public/room-v2/atlas.png` + `atlas.json`.

## Packs used

| Pack | Author | Licence | Attribution needed | Source |
| --- | --- | --- | --- | --- |
| Pixel house furniture | hooded crow (sweeetpotato) | CC-BY 4.0 | **Yes** — name the author and keep the licence notice | https://opengameart.org/content/pixel-house-furniture |
| Isometric Furniture and Walls | hawkbirdtree | CC0 1.0 | No (credit given anyway) | https://opengameart.org/content/isometric-furniture-and-walls |
| cottage core bedroom furniture set | Pixelandbeans | CC-BY 4.0 | **Yes** — name the author and keep the licence notice | https://opengameart.org/content/cottage-core-bedroom-furniture-set |

Licence texts: CC0 1.0 <https://creativecommons.org/publicdomain/zero/1.0/>,
CC-BY 4.0 <https://creativecommons.org/licenses/by/4.0/>.

The CC-BY credit is also shown in the app, under the room, because CC-BY 4.0 requires
attribution wherever the art appears.

## Which pack each item comes from

`catalogue.json` gives every entry a `pack` field, so this list cannot drift:

- **hooded crow** — beds, nightstands, wardrobes, sofas, chairs, tables, bookcases, cupboards,
  rugs, plants, props (vases, bowls, baskets) and the floor tiles.
- **hawkbirdtree** — beds, dressers, wardrobes, desk, benches, side tables, potted flowers,
  topiary, banners, mirrors, clock, stove, oven, fireplace, wash stand, hand cart.
- **Pixelandbeans** — brass bed, dresser, table lamp, hanging plant, gold mirror, wall shelf
  with jars, book stack, brass duck, lace rug.

## Packs looked at and rejected

- **Isometric pixel house furniture** by hooded crow (the 2024 sheet set) — GPL 3.0, so it
  would force the whole project under GPL. Rejected even though the art is good.
- **Furniture Kit**, **Isometric Miniature Library / Farm**, Kenney — CC0 and high quality, but
  they are 3D renders at 256 x 512 per tile, not pixel art, so they do not mix with these packs.
- **Isometric Furniture** by RatMoleRat — CC0 but only 13 sprites (one bed, one cabinet, one
  table, chairs), too thin to build a room from.
- **isometric plant pack** by rubberduck — CC-BY-SA 4.0; share-alike is a heavier obligation
  than needed, and the plants above cover the gap.

## Still missing from the free packs

- **Electronics and computers.** No free isometric pixel-art TV, monitor, radio or record
  player was found in these packs. The `electronics` category is empty on purpose. Add a sprite
  to `catalogue.json` with `"category": "electronics"` when one is found; nothing else changes.
  The office category has a desk and a chair but no computer on it.
- Kitchen appliances beyond stoves and ovens (sink with taps, fridge) are not in the packs; the
  wash stand stands in for a sink.
- Wallpaper and the wall/window/door geometry are drawn in code (`engine/room-scene.ts`), not
  from a pack.
