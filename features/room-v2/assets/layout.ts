/**
 * The first furnished room: the placements that ship with the build.
 *
 * Each placement becomes one row in `room_v2_objects` once saving lands, so the
 * shape here matches that table: a catalogue key, the back corner cell of the
 * footprint, and small offsets for pieces that stand on something else.
 */
import raw from "./initial-layout.json";

export type Placement = {
  /** Catalogue key, and the value stored in `room_v2_objects.catalogue_id`. */
  key: string;
  /** Back corner cell of the footprint. */
  cx: number;
  cy: number;
  /** Pixels to raise the sprite (a lamp on a table, a picture on a wall). */
  lift?: number;
  /** Tie-break inside one cell. */
  bias?: number;
  /** Mirrored copy, for a pair of chairs facing each other. */
  flip?: boolean;
};

export const INITIAL_LAYOUT = raw.placements as Placement[];
export const GRID = raw.grid as number;
