import type { CSSProperties } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";

import type {
  DecorId,
  FloorId,
  FurnitureKind,
  FurnitureVariant,
  NoteColor,
  RoomConfig,
  RoomItem,
  RoomNote,
  RoomState,
  RoomThemeId,
  TimeOfDay,
  WallpaperId,
} from "@/lib/types";

/* --------------------------------------------------------------- constants */

export const WALLPAPERS: WallpaperId[] = ["aurora", "blush", "meadow", "starry", "linen"];
export const FLOORS: FloorId[] = ["oak", "marble", "carpet", "tile"];
export const ROOM_THEMES: RoomThemeId[] = ["violet", "amber", "rose", "mint"];
export const TIMES: TimeOfDay[] = ["day", "night"];
export const DECORS: DecorId[] = ["fairy_lights", "garland", "stars", "plants", "none"];
export const NOTE_COLORS: NoteColor[] = ["lilac", "rose", "mint", "amber"];
export const VARIANTS: FurnitureVariant[] = ["default", "light", "dark", "blush", "sage"];

export const ROOM_COLUMNS = "space_id, wallpaper, floor, theme, time_of_day, decor, updated_at, updated_by";
export const ITEM_COLUMNS =
  "id, space_id, kind, variant, x, y, z, rotation, flip, state, created_by, created_at, updated_at";
export const NOTE_COLUMNS =
  "id, space_id, body, color, x, y, created_by, created_at, updated_at";

export const NOTE_MAX = 280;

/* ------------------------------------------------------------------ themes */

export const WALLPAPER_STYLES: Record<
  WallpaperId,
  { label: string; swatch: string; wall: CSSProperties }
> = {
  aurora: {
    label: "Aurora",
    swatch: "linear-gradient(160deg, #3b2a69, #1a1237)",
    wall: {
      backgroundImage:
        "radial-gradient(120% 80% at 50% 0%, rgba(139,92,246,0.42), transparent 62%), linear-gradient(180deg, #2a1f4d 0%, #1d1638 58%, #151029 100%)",
    },
  },
  blush: {
    label: "Blush",
    swatch: "linear-gradient(160deg, #5b2c46, #2a1626)",
    wall: {
      backgroundImage:
        "radial-gradient(110% 70% at 72% 6%, rgba(244,114,182,0.28), transparent 60%), linear-gradient(180deg, #43243a 0%, #301a2a 60%, #22121e 100%)",
    },
  },
  meadow: {
    label: "Meadow",
    swatch: "linear-gradient(160deg, #26504a, #12211f)",
    wall: {
      backgroundImage:
        "radial-gradient(100% 70% at 24% 4%, rgba(52,211,153,0.22), transparent 62%), linear-gradient(180deg, #203b36 0%, #172a26 60%, #101d1a 100%)",
    },
  },
  starry: {
    label: "Starry",
    swatch: "linear-gradient(160deg, #2a2f66, #0c0b20)",
    wall: {
      backgroundImage:
        "radial-gradient(1.5px 1.5px at 18% 22%, rgba(255,255,255,0.85), transparent 100%), radial-gradient(1.5px 1.5px at 63% 14%, rgba(255,255,255,0.7), transparent 100%), radial-gradient(1.2px 1.2px at 82% 31%, rgba(255,255,255,0.8), transparent 100%), radial-gradient(1.2px 1.2px at 42% 9%, rgba(255,255,255,0.6), transparent 100%), radial-gradient(1.4px 1.4px at 8% 40%, rgba(255,255,255,0.55), transparent 100%), radial-gradient(1.2px 1.2px at 55% 33%, rgba(255,255,255,0.5), transparent 100%), radial-gradient(110% 80% at 50% 0%, rgba(99,102,241,0.35), transparent 64%), linear-gradient(180deg, #1b2050 0%, #121538 60%, #0b0a1e 100%)",
      backgroundSize: "auto, auto, auto, auto, auto, auto, auto, auto",
    },
  },
  linen: {
    label: "Linen",
    swatch: "linear-gradient(160deg, #453a54, #221c2c)",
    wall: {
      backgroundImage:
        "radial-gradient(90% 60% at 50% 0%, rgba(251,191,36,0.16), transparent 60%), repeating-linear-gradient(90deg, rgba(255,255,255,0.035) 0 2px, transparent 2px 18px), linear-gradient(180deg, #3a3149 0%, #2a2338 60%, #1f1a2b 100%)",
    },
  },
};

export const FLOOR_STYLES: Record<FloorId, { label: string; swatch: string; floor: CSSProperties }> = {
  oak: {
    label: "Oak",
    swatch: "linear-gradient(160deg, #5a3d2a, #342215)",
    floor: {
      backgroundImage:
        "linear-gradient(180deg, rgba(0,0,0,0.35), rgba(0,0,0,0) 40%), repeating-linear-gradient(92deg, #5a3d2b 0 34px, #4b3222 34px 36px, #543927 36px 68px, #432c1e 68px 70px)",
    },
  },
  marble: {
    label: "Marble",
    swatch: "linear-gradient(160deg, #6b6280, #2b2639)",
    floor: {
      backgroundImage:
        "linear-gradient(180deg, rgba(0,0,0,0.32), transparent 45%), radial-gradient(60% 40% at 24% 30%, rgba(255,255,255,0.14), transparent 60%), radial-gradient(45% 35% at 74% 62%, rgba(255,255,255,0.1), transparent 62%), linear-gradient(160deg, #4c4459 0%, #3a3448 50%, #2c2736 100%)",
    },
  },
  carpet: {
    label: "Carpet",
    swatch: "linear-gradient(160deg, #4a2f4f, #251527)",
    floor: {
      backgroundImage:
        "linear-gradient(180deg, rgba(0,0,0,0.34), transparent 45%), repeating-radial-gradient(circle at 30% 30%, rgba(255,255,255,0.03) 0 1px, transparent 1px 4px), linear-gradient(160deg, #452b4a 0%, #35203a 55%, #28162b 100%)",
    },
  },
  tile: {
    label: "Tile",
    swatch: "conic-gradient(#3b3350 0 25%, #2b2439 0 50%, #3b3350 0 75%, #2b2439 0)",
    floor: {
      backgroundImage:
        "linear-gradient(180deg, rgba(0,0,0,0.3), transparent 42%), repeating-conic-gradient(from 0deg at 50% 50%, #3e3554 0deg 90deg, #332b45 90deg 180deg)",
      backgroundSize: "auto, 64px 64px",
    },
  },
};

export const ROOM_THEME_STYLES: Record<
  RoomThemeId,
  { label: string; glow: string; lamp: string; tint: string; accent: string }
> = {
  violet: {
    label: "Violet hour",
    glow: "rgba(167,139,250,0.55)",
    lamp: "rgba(251,191,120,0.95)",
    tint: "rgba(109,40,217,0.16)",
    accent: "#c4b5fd",
  },
  amber: {
    label: "Amber",
    glow: "rgba(251,191,36,0.5)",
    lamp: "rgba(253,186,116,0.98)",
    tint: "rgba(180,83,9,0.16)",
    accent: "#fcd34d",
  },
  rose: {
    label: "Rose",
    glow: "rgba(244,114,182,0.5)",
    lamp: "rgba(253,164,175,0.95)",
    tint: "rgba(190,24,93,0.14)",
    accent: "#f9a8d4",
  },
  mint: {
    label: "Mint",
    glow: "rgba(52,211,153,0.45)",
    lamp: "rgba(167,243,208,0.9)",
    tint: "rgba(5,150,105,0.13)",
    accent: "#6ee7b7",
  },
};

export const DECOR_LABELS: Record<DecorId, string> = {
  fairy_lights: "Fairy lights",
  garland: "Garland",
  stars: "Hanging stars",
  plants: "Hanging plants",
  none: "Nothing",
};

export type RoomPreset = {
  id: string;
  name: string;
  blurb: string;
  config: Pick<RoomConfig, "wallpaper" | "floor" | "theme" | "time_of_day" | "decor">;
};

export const ROOM_PRESETS: RoomPreset[] = [
  {
    id: "cocoon",
    name: "Midnight Cocoon",
    blurb: "Starry wall, warm lamp, deep violet hush.",
    config: { wallpaper: "starry", floor: "oak", theme: "violet", time_of_day: "night", decor: "fairy_lights" },
  },
  {
    id: "golden",
    name: "Golden Hour",
    blurb: "Linen wall, amber light, late afternoon.",
    config: { wallpaper: "linen", floor: "oak", theme: "amber", time_of_day: "day", decor: "garland" },
  },
  {
    id: "garden",
    name: "Quiet Garden",
    blurb: "Meadow wall, marble floor, soft daylight.",
    config: { wallpaper: "meadow", floor: "marble", theme: "mint", time_of_day: "day", decor: "plants" },
  },
  {
    id: "rosewater",
    name: "Rosewater",
    blurb: "Blush wall, carpet, rose glow.",
    config: { wallpaper: "blush", floor: "carpet", theme: "rose", time_of_day: "day", decor: "garland" },
  },
];

/* -------------------------------------------------------------- furniture */

export type FurnitureGroup = "floor" | "wall" | "rug";
export type Interaction = "lamp" | "screen" | "books" | "picture" | "rest";

export type FurnitureDef = {
  label: string;
  group: FurnitureGroup;
  /** Width as a percentage of the room width. */
  width: number;
  /** Art height divided by art width; keeps touch targets the size of the object. */
  aspect: number;
  rotatable: boolean;
  interactive?: Interaction;
  hint: string;
};

export const FURNITURE: Record<FurnitureKind, FurnitureDef> = {
  bed: { label: "Bed", group: "floor", width: 30, aspect: 0.66, rotatable: true, interactive: "rest", hint: "A place to lie down" },
  sofa: { label: "Sofa", group: "floor", width: 26, aspect: 0.66, rotatable: true, interactive: "rest", hint: "Sit together" },
  chair: { label: "Chair", group: "floor", width: 11, aspect: 1.56, rotatable: true, hint: "Small seat" },
  table: { label: "Table", group: "floor", width: 17, aspect: 0.52, rotatable: true, hint: "For tea and two cups" },
  desk: { label: "Desk", group: "floor", width: 21, aspect: 0.62, rotatable: true, hint: "Work, side by side" },
  bookshelf: { label: "Bookshelf", group: "floor", width: 15, aspect: 1.74, rotatable: false, interactive: "books", hint: "Open the shelf" },
  lamp: { label: "Lamp", group: "floor", width: 8, aspect: 2.18, rotatable: false, interactive: "lamp", hint: "Turn the light on or off" },
  plant: { label: "Plant", group: "floor", width: 9, aspect: 1.65, rotatable: false, hint: "Something alive" },
  rug: { label: "Rug", group: "rug", width: 34, aspect: 0.38, rotatable: true, hint: "Softens the floor" },
  wall_art: { label: "Wall art", group: "wall", width: 14, aspect: 0.77, rotatable: false, interactive: "picture", hint: "Look closer" },
  picture: { label: "Picture", group: "wall", width: 11, aspect: 1.27, rotatable: false, interactive: "picture", hint: "Look closer" },
  computer: { label: "Computer", group: "floor", width: 15, aspect: 0.83, rotatable: false, interactive: "screen", hint: "Wake the screen" },
};

export const FURNITURE_KINDS = Object.keys(FURNITURE) as FurnitureKind[];

export const FURNITURE_GROUPS: { id: FurnitureGroup; label: string; kinds: FurnitureKind[] }[] = [
  { id: "floor", label: "Furniture", kinds: FURNITURE_KINDS.filter((kind) => FURNITURE[kind].group === "floor") },
  { id: "wall", label: "Walls", kinds: FURNITURE_KINDS.filter((kind) => FURNITURE[kind].group === "wall") },
  { id: "rug", label: "Floors", kinds: FURNITURE_KINDS.filter((kind) => FURNITURE[kind].group === "rug") },
];

/** Placement bands, in normalised room coordinates. */
export const BOUNDS: Record<FurnitureGroup, { x: [number, number]; y: [number, number] }> = {
  floor: { x: [0.07, 0.93], y: [0.44, 0.94] },
  wall: { x: [0.1, 0.9], y: [0.15, 0.37] },
  rug: { x: [0.08, 0.92], y: [0.55, 0.94] },
};

export const NOTE_BOUNDS = { x: [0.05, 0.95] as [number, number], y: [0.12, 0.9] as [number, number] };

function clamp(value: number, [min, max]: [number, number]): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

/** Keeps every object inside its band. Used on the client and again on the server. */
export function clampPlacement(kind: FurnitureKind, x: number, y: number): { x: number; y: number } {
  const band = BOUNDS[FURNITURE[kind].group];
  return { x: clamp(x, band.x), y: clamp(y, band.y) };
}

export function clampNote(x: number, y: number): { x: number; y: number } {
  return { x: clamp(x, NOTE_BOUNDS.x), y: clamp(y, NOTE_BOUNDS.y) };
}

export function defaultPlacement(kind: FurnitureKind): { x: number; y: number } {
  const group = FURNITURE[kind].group;
  if (group === "wall") return { x: 0.5, y: 0.26 };
  if (group === "rug") return { x: 0.5, y: 0.74 };
  return { x: 0.5, y: group === "floor" ? 0.72 : 0.6 };
}

/** Depth scale: things nearer the front of the room are drawn larger. */
export function depthScale(y: number): number {
  return 0.62 + y * 0.52;
}

export function itemZIndex(item: Pick<RoomItem, "kind" | "y" | "z">): number {
  const group = FURNITURE[item.kind].group;
  if (group === "rug") return 2;
  if (group === "wall") return 6 + Math.round(item.y * 10);
  return 20 + Math.round(item.y * 100) + item.z;
}

/* --------------------------------------------------------------- defaults */

export const DEFAULT_ROOM = {
  wallpaper: "aurora" as WallpaperId,
  floor: "oak" as FloorId,
  theme: "violet" as RoomThemeId,
  time_of_day: "night" as TimeOfDay,
  decor: "fairy_lights" as DecorId,
};

/** A small starting layout so the room never looks empty on first visit. */
export const STARTER_LAYOUT: {
  kind: FurnitureKind;
  variant: FurnitureVariant;
  x: number;
  y: number;
  rotation: number;
}[] = [
  { kind: "rug", variant: "default", x: 0.5, y: 0.78, rotation: 0 },
  { kind: "bed", variant: "default", x: 0.24, y: 0.62, rotation: 0 },
  { kind: "sofa", variant: "default", x: 0.76, y: 0.6, rotation: 0 },
  { kind: "table", variant: "default", x: 0.5, y: 0.82, rotation: 0 },
  { kind: "lamp", variant: "default", x: 0.92, y: 0.52, rotation: 0 },
  { kind: "plant", variant: "default", x: 0.1, y: 0.88, rotation: 0 },
  { kind: "bookshelf", variant: "default", x: 0.62, y: 0.47, rotation: 0 },
  { kind: "picture", variant: "default", x: 0.34, y: 0.24, rotation: 0 },
  { kind: "desk", variant: "default", x: 0.16, y: 0.88, rotation: 0 },
  { kind: "computer", variant: "default", x: 0.2, y: 0.84, rotation: 0 },
];

/* ------------------------------------------------------------------ loader */

/**
 * Loads (and on first visit creates) the room for a space, plus its furniture
 * and notes. A conflict means the partner created it at the same moment, which
 * is fine: the second select finds their row.
 */
export async function fetchRoomState(
  supabase: SupabaseClient,
  spaceId: string,
): Promise<RoomState> {
  const read = async () => {
    const [{ data: room }, { data: items }, { data: notes }] = await Promise.all([
      supabase.from("rooms").select(ROOM_COLUMNS).eq("space_id", spaceId).maybeSingle(),
      supabase
        .from("room_items")
        .select(ITEM_COLUMNS)
        .eq("space_id", spaceId)
        .order("y", { ascending: true })
        .order("created_at", { ascending: true }),
      supabase
        .from("room_notes")
        .select(NOTE_COLUMNS)
        .eq("space_id", spaceId)
        .order("created_at", { ascending: true }),
    ]);
    return { room, items, notes };
  };

  let { room, items, notes } = await read();

  if (!room) {
    const created = await supabase
      .from("rooms")
      .insert({ space_id: spaceId })
      .select(ROOM_COLUMNS)
      .maybeSingle();

    if (created.data) {
      room = created.data;
      // A brand new room gets a small, lived-in starting layout.
      const seed = await supabase
        .from("room_items")
        .insert(
          STARTER_LAYOUT.map((item) => ({
            space_id: spaceId,
            kind: item.kind,
            variant: item.variant,
            x: item.x,
            y: item.y,
            rotation: item.rotation,
          })),
        )
        .select(ITEM_COLUMNS);
      if (seed.data) items = seed.data;
    } else {
      ({ room, items, notes } = await read());
    }
  }

  return {
    room: (room ?? { space_id: spaceId, ...DEFAULT_ROOM, updated_at: new Date().toISOString(), updated_by: "" }) as RoomConfig,
    items: (items ?? []) as RoomItem[],
    notes: (notes ?? []) as RoomNote[],
  };
}
