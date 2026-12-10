/**
 * The typed view of the furniture catalogue.
 *
 * `catalogue.json` is the single source of truth: the atlas builder
 * (`scripts/room-v2-build-atlas.py`) crops the sprites from it, the engine
 * places them from it, and the database later stores only `key` values.
 */
import raw from "./catalogue.json";

export type Category =
  | "bedroom"
  | "living-room"
  | "tables-and-chairs"
  | "office-and-computers"
  | "storage-and-bookshelves"
  | "plants-and-flowers"
  | "lamps-and-lighting"
  | "rugs-and-carpets"
  | "wall-decorations"
  | "kitchen"
  | "electronics"
  | "decorative-objects";

/** Where a piece paints: on the floor, on the floor but under everything, or on a wall. */
export type Layer = "floor" | "rug" | "wall";

/**
 * What a tap on a piece does in view mode.
 *
 * `light` switches it on and off, `toggle` opens and closes it, `info` only says
 * a line about it, and `none` does nothing at all: a tap there walks instead.
 */
export type Interaction = "none" | "light" | "toggle" | "info";

export type CatalogueItem = {
  key: string;
  name: string;
  category: Category;
  pack: keyof typeof raw.packs;
  sheet: string;
  /** Pixel rect inside the source sheet: [x, y, width, height]. */
  rect: [number, number, number, number];
  /** Footprint in whole 24 x 24 room cells: [width, height]. */
  footprint: [number, number];
  layer: Layer;
  interaction: Interaction;
  /** True when the sprite reads correctly mirrored left to right. */
  flip: boolean;
  /** Turns the piece accepts, in degrees. Wall pieces only accept 0. */
  rotations: number[];
  /** Colour slots a future palette swap may repaint. */
  recolor: string[];
};

export const PACKS = raw.packs as Record<
  keyof typeof raw.packs,
  { name: string; author: string; url: string; licence: string }
>;

export const FLOOR_TILES = Object.keys(raw.tiles) as string[];

export const ITEMS = raw.items as unknown as CatalogueItem[];

export const BY_KEY: Readonly<Record<string, CatalogueItem>> = Object.fromEntries(
  ITEMS.map((item) => [item.key, item]),
);

export const CATEGORY_LABELS: Record<Category, string> = {
  bedroom: "Bedroom",
  "living-room": "Living room",
  "tables-and-chairs": "Tables and chairs",
  "office-and-computers": "Office and computers",
  "storage-and-bookshelves": "Storage and bookshelves",
  "plants-and-flowers": "Plants and flowers",
  "lamps-and-lighting": "Lamps and lighting",
  "rugs-and-carpets": "Rugs and carpets",
  "wall-decorations": "Wall decorations",
  kitchen: "Kitchen",
  electronics: "Electronics",
  "decorative-objects": "Decorative objects",
};

/** Which pack a piece comes from, for the in-app credit line. */
export function packsOf(items: readonly CatalogueItem[]): (typeof PACKS)[keyof typeof PACKS][] {
  const seen = new Set<keyof typeof PACKS>();
  const out: (typeof PACKS)[keyof typeof PACKS][] = [];
  for (const item of items) {
    if (seen.has(item.pack)) continue;
    seen.add(item.pack);
    out.push(PACKS[item.pack]);
  }
  return out;
}
