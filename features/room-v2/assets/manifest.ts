/**
 * Sprite atlas loading for Our Room V2.
 *
 * The furniture is one PNG plus one JSON frame list, both built by
 * `scripts/room-v2-build-atlas.py` from the free packs in
 * `public/room-v2/source/`. Nothing else in the app touches texture bytes: the
 * database stores catalogue keys only.
 *
 * Set `USE_PLACEHOLDER_ART` to true to see the old code-drawn blocks instead of
 * the real sprites; the default room always uses the packs.
 */
import { Assets, Rectangle, Texture } from "pixi.js";

import { ITEMS, packsOf } from "./catalogue";

/** Off by default. The placeholder atlas is only a fallback for a broken pack. */
export const USE_PLACEHOLDER_ART = false;

const ATLAS_IMAGE = "/room-v2/atlas.png";
const ATLAS_FRAMES = "/room-v2/atlas.json";

export const ART = {
  status: USE_PLACEHOLDER_ART ? ("placeholder" as const) : ("ready" as const),
  projection: "2:1 diamond",
  /** One art pixel is one world unit; a tile is 32 x 16 of them. */
  tilePixels: { width: 32, height: 16 },
  packs: packsOf(ITEMS),
};

export type Atlas = {
  /** Texture for a catalogue key. Throws when the key is missing from the atlas. */
  get: (key: string) => Texture;
  has: (key: string) => boolean;
};

type FrameList = { image: string; frames: Record<string, [number, number, number, number]> };

export async function loadAtlas(): Promise<Atlas> {
  const [base, frames] = await Promise.all([
    Assets.load<Texture>(ATLAS_IMAGE),
    fetch(ATLAS_FRAMES).then((response) => {
      if (!response.ok) throw new Error(`The sprite atlas list is missing (${response.status}).`);
      return response.json() as Promise<FrameList>;
    }),
  ]);

  // Pixel art: never smooth the sprites.
  base.source.scaleMode = "nearest";

  const cache = new Map<string, Texture>();
  const get = (key: string): Texture => {
    const cached = cache.get(key);
    if (cached) return cached;
    const frame = frames.frames[key];
    if (!frame) throw new Error(`No sprite in the atlas for "${key}".`);
    const [x, y, width, height] = frame;
    const texture = new Texture({ source: base.source, frame: new Rectangle(x, y, width, height) });
    cache.set(key, texture);
    return texture;
  };

  return { get, has: (key) => Boolean(frames.frames[key]) };
}
