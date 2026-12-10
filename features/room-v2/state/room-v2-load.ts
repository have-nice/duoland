/**
 * Loads the room, and gives a brand-new space its starting furniture.
 *
 * Server only: it takes the request's Supabase client. Row Level Security still
 * decides what comes back, so a member only ever sees their own space.
 */
import type { SupabaseClient } from "@supabase/supabase-js";

import { BY_KEY } from "../assets/catalogue";
import { INITIAL_LAYOUT } from "../assets/layout";
import { clamp } from "../engine/iso";
import { type RoomV2Row, storageId } from "./room-v2-model";

export const ROW_COLUMNS =
  "id, catalogue_id, layer, cell_x, cell_y, elevation, rotation, flip, z_bias, revision";

/** The starting room, translated into `room_v2_objects` rows. */
export function seedRows(spaceId: string, userId: string) {
  return INITIAL_LAYOUT.flatMap((placement) => {
    const meta = BY_KEY[placement.key];
    if (!meta) return [];
    return [
      {
        space_id: spaceId,
        catalogue_id: storageId(placement.key),
        layer: meta.layer,
        cell_x: clamp(placement.cx, 0, 23),
        cell_y: clamp(placement.cy, 0, 23),
        elevation: clamp(Math.round((placement.lift ?? 0) / 10), 0, 8),
        rotation: 0,
        flip: Boolean(placement.flip),
        z_bias: clamp(placement.bias ?? 0, -4, 4),
        created_by: userId,
        updated_by: userId,
      },
    ];
  });
}

export async function readRoomRows(supabase: SupabaseClient, spaceId: string): Promise<RoomV2Row[]> {
  const { data } = await supabase
    .from("room_v2_objects")
    .select(ROW_COLUMNS)
    .eq("space_id", spaceId)
    .order("cell_y", { ascending: true })
    .order("cell_x", { ascending: true });
  return (data ?? []) as RoomV2Row[];
}

/**
 * Reads the room, and writes the starting furniture the first time somebody
 * opens an empty one. If two people open it at the same moment, the second
 * insert is only a duplicate of the same room, never a mix of two rooms.
 */
export async function loadOrSeedRoom(
  supabase: SupabaseClient,
  spaceId: string,
  userId: string,
): Promise<RoomV2Row[]> {
  const rows = await readRoomRows(supabase, spaceId);
  if (rows.length > 0) return rows;

  const seed = seedRows(spaceId, userId);
  if (seed.length === 0) return rows;
  await supabase.from("room_v2_objects").insert(seed);
  return readRoomRows(supabase, spaceId);
}
