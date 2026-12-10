/**
 * The fixed openings in the two back walls, in one place.
 *
 * `room-scene.ts` draws windows and the doorway from these numbers, and the
 * placement rules refuse a wall piece that would sit on top of one. Values are
 * fractions along the wall (0 = the far corner, 1 = the near end).
 */
import { GRID_SIZE } from "./iso";

export type WallSide = "north" | "west";

export type Opening = { side: WallSide; kind: "window" | "door"; from: number; to: number };

export const OPENINGS: readonly Opening[] = [
  { side: "north", kind: "window", from: 0.12, to: 0.26 },
  { side: "north", kind: "window", from: 0.58, to: 0.72 },
  { side: "west", kind: "window", from: 0.16, to: 0.3 },
  { side: "west", kind: "door", from: 0.56, to: 0.72 },
];

/** A window that can be opened or covered by a curtain. */
export type WindowOpening = Opening & { kind: "window"; key: string };

/**
 * The three windows, each with a stable key such as `north:0.12`. The key is an
 * opening's side plus its start fraction, so it never moves when another window
 * is added above it in the list.
 */
export const WINDOWS: readonly WindowOpening[] = OPENINGS.filter(
  (opening): opening is Opening & { kind: "window" } => opening.kind === "window",
).map((opening) => ({ ...opening, key: `${opening.side}:${opening.from}` }));

/** Window height on the wall, in pixels above the floor line. */
export const WINDOW_SILL = 44;
export const WINDOW_TOP = 88;

/** Which back wall a cell belongs to, if any. Row 0 is the north wall, column 0 the west. */
export function wallSideFor(cellX: number, cellY: number): WallSide | null {
  if (cellY === 0) return "north";
  if (cellX === 0) return "west";
  return null;
}

/** Opening ranges converted from wall fraction to whole cells. */
export function openingsInCells(side: WallSide, kind?: Opening["kind"]) {
  return OPENINGS.filter((opening) => opening.side === side && (!kind || opening.kind === kind)).map(
    (opening) => ({
      kind: opening.kind,
      from: opening.from * GRID_SIZE,
      to: opening.to * GRID_SIZE,
    }),
  );
}

/**
 * True when a wall piece spanning `width` cells from `cellX` along a wall would
 * cover a window or the doorway. Both edges of the piece must clear it.
 */
export function wallCellBlocked(side: WallSide, cellX: number, cellY: number, width: number, depth: number): boolean {
  const start = side === "north" ? cellX : cellY;
  const span = side === "north" ? width : depth;
  const end = start + span;

  return openingsInCells(side).some((opening) => opening.to > start + 0.02 && opening.from < end - 0.02);
}
