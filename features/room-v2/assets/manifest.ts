/**
 * Asset integration point for Our Room V2.
 *
 * The engine currently draws a placeholder atlas in code (see
 * `engine/placeholder-atlas.ts`) so the layout and camera are real before the
 * art arrives. The final art is a free pixel-art pack (CC0, or CC-BY with the
 * credit below shown in the app and the README) and lives as static files in
 * `public/room-v2/`.
 *
 * How to plug a real pack in, once chosen:
 *   1. Put the PNGs under `public/room-v2/{tiles,furniture,characters,ui}/`.
 *   2. List each sprite here with its file path, footprint and anchor.
 *   3. Load them with `Assets.load` in `engine/pixi-app.ts` before building the
 *      scene, and pass the resulting textures to `RoomScene`.
 *   4. Delete the placeholder atlas; nothing else changes.
 *
 * No sprite bytes ever go into Postgres: rows store `catalogue_id` and a
 * palette index only.
 */
export const ART = {
  /** "placeholder" until a real pack is integrated. */
  status: "placeholder" as "placeholder" | "ready",
  /** Native pixel size of one floor tile in the chosen pack. */
  baseTilePixels: 32,
  projection: "2:1 diamond",
  /** Shown in the app's credits line and in the README once a pack is chosen. */
  credit: null as { pack: string; author: string; licence: string; url: string } | null,
} as const;

export type SpriteSource = {
  /** Catalogue key stored in `room_v2_objects.catalogue_id`. */
  key: string;
  /** Static path, relative to the site root. */
  src: string;
  /** Footprint in whole tiles. */
  footprint: { width: number; height: number };
  /** Where the sprite's origin sits inside its image, 0..1. */
  anchor: { x: number; y: number };
};

/** Filled in when the pack is chosen. */
export const SPRITE_SOURCES: SpriteSource[] = [];
