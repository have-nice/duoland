# Our Room V2 — completion report

This is the state of `/room-v2` at commit `729b79f`, checked against the live database on
2026-12-10. Nothing in the old `/room` was changed to get here.

---

## 1. What Our Room V2 does now, piece by piece

### The room

- A 24 × 24 cell isometric dollhouse drawn with Pixi. One cell is 32 × 16 px in 2:1 projection;
  the walls, window openings and doorway are drawn in code (`engine/room-scene.ts`).
- The first visit to an empty space writes 87 starting placements into `room_v2_objects`, so both
  people open the same furnished room.
- Camera: drag to look around, pinch or wheel to zoom, double click to fit. An 8-second guard stops
  a broken renderer from freezing the tab, and the page says so if the canvas cannot start.
- **Decorate mode** (button in the header) shows the floor grid and the furniture panel with all
  **76 pieces in 11 filled categories**.
  - Drag a piece: it snaps to the grid, a highlight shows the cells it will take, and the drop is
    refused outside the room or over a window or the doorway (the piece returns).
  - Click to select; `R` rotates, `F` flips, arrow keys nudge, Delete removes; 40 steps of undo and
    redo with ⌘/Ctrl+Z.
  - One drag is one save: a 700 ms debounce collects the change into the smallest diff of inserts,
    updates and deletes.

### The two characters

- One free isometric sheet, cut into 32 frames: 2 palettes × 4 directions × 4 walk steps
  (`char.<variant>.<direction>.<step>`). The owner is the red guest, the partner the teal one.
- Each character stands where that person left it, with a name label on a dark pill above its head.
  Labels are drawn above the room, so a character behind a sofa is still named.
- **Tap or click the floor to walk.** The walk is the shortest four-direction path around every
  furniture footprint, and a tap inside a sofa goes to the nearest free cell beside it. The walk
  cycle plays only while moving, and the character faces the way it goes.
- Depth uses the same `(x + y) * 10 + bias` rule as the furniture, so a character passes behind a
  sofa and comes out in front of it.
- The partner's sprite glides between their broadcast positions, with the walk cycle while it moves.
- Decorate mode wins: a tap never walks and a drag never grabs a character.

### Sticky notes

- `Leave a note` in view mode, then tap a wall cell or a floor cell. A small form opens: plain text
  up to 280 characters, six paper colours, and a switch to put it on the wall or the floor.
- The note appears as a small paper square with a pin (on a wall) or lying on the floor above the
  furniture on that cell. Hover it with a mouse, or tap it, and the full text opens under the room
  with the writer's name and a plain time (`Sam · 5 minutes ago`).
- Either person can **edit** and **delete** any note. The name of the person who wrote it stays.
- Notes never block a walk and are never dragged by decorate mode; they are not furniture.

### Furniture switches

| Kind | Pieces | What a tap does |
| --- | --- | --- |
| `light` | 6: table lamp, lantern, wood stove, stone oven, brick fireplace, brick stove | Switches it on or off. A lit piece throws a warm pool on the floor; with every light off the room darkens. |
| `toggle` | 6: 4 wardrobes, dark cabinet, tall kitchen cupboard | Opens or closes it. The state is shared and stored; the room says so in a line of text. |
| `info` | 7: 2 banners, standing mirror, gold mirror, wall shelf, wall clock, hanging plant | Shows one calm line about the piece. |
| window | 3, drawn in code | Draws a curtain across the window or opens it to the night. |
| `none` | 57 of the 76 | Nothing. A tap walks the character to the nearest free cell instead. |

Tap order in view mode: a spot for a new note → a note → a window → an interactive piece → the floor
to walk. In decorate mode a tap selects the piece, as before.

---

## 2. What is shared and what is stored

| Data | Table / channel | Written when | Seen by |
| --- | --- | --- | --- |
| Furniture placement | `room_v2_objects` | 700 ms after a change in decorate mode | Both, after a reload (furniture is not pushed live) |
| Notes | `room_v2_notes` | On save, immediately | Both, at once (broadcast `note`) and after a reload |
| Lights, doors, curtains | `room_v2_configurations.shared_state` | On every switch | Both, at once (broadcast `room`) and after a reload |
| Character place and facing | `room_v2_character_states` | At most once a second while walking, and on arrival | Both, after a reload; live position by broadcast `move` |
| Walking, presence | Realtime `room-v2:<spaceId>` | ~10 messages a second while walking | The other browser, live |
| Open note card, hover highlight, half-typed note, the line of text under the room, glow and dark overlay | nothing | never | only the person looking |

**Revision guard, on all four tables:** an update sends `revision = loaded + 1` and filters on
`revision = loaded`. A trigger refuses a write that does not advance the counter by exactly one. A
refused write changes nothing, and the browser keeps the other person's data.

`shared_state` stores only switches that differ from their default, in the compact form
`{"off":[ids],"open":[ids],"cur":["north:0.12"]}`. The worst case — all 12 pieces switched and all
3 curtains drawn — is 549 bytes against the column's 600-byte check.

---

## 3. What is still missing

- **Electronics have no art.** The `electronics` category is empty on purpose: no free isometric
  pixel-art TV, monitor, radio or record player was found. So the requested "tap a computer or a
  screen to turn it on" has no piece to act on. Adding a sprite is a data change only: put an entry
  in `catalogue.json` with `"category": "electronics"` and `"interaction": "toggle"`, rebuild the
  atlas, and the existing tap handling works.
- **No open-door sprites.** The free packs draw each wardrobe, cabinet and cupboard only closed.
  A tap stores the open state and reports it in a line of text; the sprite does not change shape.
  Making the doors move needs art that does not exist in these packs.
- **No picture frame piece.** The catalogue has banners, two mirrors, a wall shelf, a clock and a
  hanging plant, but no framed picture. Those seven carry `info` and say a line; the room has no
  "picture" to tap.
- **No sitting, lying or reading poses.** `room_v2_character_states.pose` exists and is stored as
  `idle`; the free sheet has one standing walk cycle and no chair, bed or sofa pose, so a character
  cannot sit on the furniture.
- **No separate idle frame.** The sheet has no idle pose, so a standing character shows walk frame 0.
- **Furniture is not pushed live.** A moved piece reaches the other person after a reload; only the
  notes, the switches and the characters are live. Adding furniture broadcast would need the same
  resync path the notes already use.

---

## 4. Known limits

- **The canvas was never seen rendering in this environment.** WebGL does not start in the cloud
  browser used to build this. Every visual claim below rests on offscreen renders and on the
  formulas being shared between the scripts and the app, not on watching the page.
- **One view per piece.** The art has a single angle for each item. A quarter turn swaps the
  footprint and mirrors the sprite; that is close but not a redrawn angle. Wall pieces accept one
  rotation only.
- **The character is 16 × 32 px** (two tiles tall) because that is the sheet's frame. It is drawn at
  native size, so it cannot be scaled up without blurring.
- **The character sheet is CC-BY-SA 3.0**, the only free four-direction isometric walk sheet found
  at this size. The share-alike term covers the character sprite.
- **Notes show three ruled lines on the paper**, not their text at that size. The text is read from
  the card under the room or the label, not from the paper.
- **The dark room is a flat overlay** (0.34 over the walls, 0.22 over the floor), not real lighting;
  the lamp glow is three soft circles, not a light map.
- **Revisions only go up.** A test that writes and then restores the old values leaves a higher
  revision. Content returns to its starting state; the counter does not, because the trigger
  forbids it.
- **Live sync needs both browsers signed in.** The channel is private to the two members; a
  signed-out client cannot read the tables (checked: `permission denied`).

---

## 5. Licences and credits

| Piece | Author | Licence | What it covers |
| --- | --- | --- | --- |
| Pixel house furniture | hooded crow (sweeetpotato) | **CC-BY 4.0** | beds, sofas, tables, bookcases, rugs, plants, props, floor tiles |
| Isometric Furniture and Walls | hawkbirdtree | CC0 1.0 | beds, dressers, desk, benches, banners, mirrors, stove, oven, fireplace |
| cottage core bedroom furniture set | Pixelandbeans | **CC-BY 4.0** | brass bed, dresser, table lamp, hanging plant, gold mirror, wall shelf |
| Isometric 32x16 Person sprite | Leonhard Vogt | **CC-BY-SA 3.0** | the two characters |
| Walls, windows, doorway, note paper, glow, dark overlay | drawn in code | — | nothing from a pack |

Sources: <https://opengameart.org/content/pixel-house-furniture>,
<https://opengameart.org/content/isometric-furniture-and-walls>,
<https://opengameart.org/content/cottage-core-bedroom-furniture-set>,
<https://opengameart.org/content/isometric-32x16-person-sprite>.

The CC-BY and CC-BY-SA credit lines are shown in the app under the room, because those licences
require attribution wherever the art appears. The original sheets are committed unchanged in
`public/room-v2/source/<pack>/`; `features/room-v2/assets/CREDITS.md` holds the per-pack detail and
the packs that were looked at and rejected (GPL-3.0, 3D renders, too few sprites, heavier
share-alike).

---

## 6. How to try it with two accounts

1. Sign in as person A and open `/room-v2`.
2. Tap the floor. A stands up and walks, and the room line names both people.
3. Press `Decorate`, drag a piece, press `Done`. Reload: the piece stayed.
4. Press `Leave a note`, tap a wall, type a few words, press `Pin it here`. Tap the note to read it.
5. Tap a lamp: the room warms. Tap the second window: a curtain falls. Tap the gold mirror: a line
   appears under the room.
6. Sign in as person B in a second browser or a private window, with the other account of the same
   space, and open `/room-v2`.
7. Move A's character, or write a note. It appears in B's room within a second, and the name label
   over B's view of A moves too. Tap a lamp as B: it goes out in A's room as well.
8. Reload B. The character stands where B left it, the notes and the switches are as they were.
9. Pull the network down for a moment. The chip beside the title says `Reconnecting…`; when the
   socket returns it says `Live` and the last stored places and notes are read again.

Test accounts used for the live check, in one space, both with the same password:
`v2a_563064@duoland.test` and `v2b_563064@duoland.test`.

---

## 7. What was verified, and how

| Check | Result |
| --- | --- |
| Old room untouched: `git diff 895996a HEAD -- app/(app)/room app/room components/room lib/room.ts supabase/migrations/20261209150000_duoland_room.sql artifacts` | empty output, zero commits touching those paths |
| Old tables `rooms`, `room_items`, `room_notes` still exist with the same columns (8, 13, 9) | pass, read as a signed-in member |
| A writes a note and moves a piece; B reads both | pass |
| B writes a note; A reads it | pass |
| Stale write refused (furniture and note), B's data survives | pass |
| Revision trigger refuses a write that does not advance | pass (`STALE_REVISION`) |
| Signed-out client cannot read any of the four `room_v2_*` tables | pass (`permission denied`) |
| A member sees nothing for another space id | pass (0 rows), plus the policy text in the migration |
| Subscribe to `room-v2:<spaceId>` and deliver a note broadcast to the other member | pass, with the app's own channel settings |
| Room back to its starting state after the test (0 notes, 2 objects, piece back at 0,8) | pass (the piece revision rose from 2 to 8, which the guard does not allow back) |
| `scripts/room-v2-hit-test.py` | 10/10 |
| `scripts/room-v2-path-test.py` | 10/10 |
| `scripts/room-v2-note-light-test.py` | 14/14 |
| `npx tsc --noEmit`, `npx eslint .`, `next build` | pass |

### Still not verified

- **Nothing was seen on screen.** WebGL does not start here, so the room, the walk, the notes, the
  glow and the curtain were never watched in a browser. The positions and the data are checked; the
  look is not.
- **The isolation check for "a client in a different space" used policies, not a second space.**
  Making a second space would have changed data, so the check reads the policy text
  (`public.is_space_member(space_id)` on every read) and confirms that a foreign space id returns no
  rows.
- **Realtime was checked with a script, not the UI.** A script subscribed to `room-v2:<space>` as
  member B and received a `note` broadcast sent by member A. The browser's own channel code is not
  exercised by that.
- **The `shared_state` round trip was checked against a model, not the live row.** The live check
  did not toggle a switch, so `room_v2_configurations` was left with no row (`revision: null`) in
  this space.
