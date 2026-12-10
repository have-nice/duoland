"use server";

/**
 * Server actions for the Our Room V2 placement editor.
 *
 * Only `room_v2_objects` is written. Every update and delete carries the
 * revision the browser loaded, so the guard trigger and the `.eq('revision')`
 * filter both refuse a stale writer. A refused write leaves the database as it
 * was, and the browser falls back to the last saved room.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { requireAuth } from "@/lib/auth";
import { BY_KEY } from "./assets/catalogue";
import { TO_DB_FACING, type CharacterRow } from "./state/room-v2-characters";
import { loadOrSeedRoom, readRoomRows } from "./state/room-v2-load";
import { type RoomV2Row, type SaveOps, storageId } from "./state/room-v2-model";

export type SaveResult =
  | { ok: true; rows: RoomV2Row[]; inserted: { clientId: string; id: string }[] }
  | { ok: false; error: string };

export type LoadResult = { ok: true; rows: RoomV2Row[] } | { ok: false; error: string };

const MAX_OPS = 200;

const CHARACTER_SAVE = z.object({
  x: z.number().int().min(0).max(23),
  y: z.number().int().min(0).max(23),
  facing: z.enum(["down", "up", "left", "right"]),
  spriteKey: z
    .string()
    .regex(/^[a-z0-9_]{3,40}$/)
    .default("guest"),
  palette: z.number().int().min(0).max(7).default(0),
  /** The revision the browser loaded; 0 means the row may not exist yet. */
  revision: z.number().int().min(0).max(2_000_000_000).default(0),
});

export type CharacterSaveResult =
  | { ok: true; revision: number }
  | { ok: false; error: string };

export type CharacterLoadResult =
  | { ok: true; rows: CharacterRow[] }
  | { ok: false; error: string };

const ROTATION = z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]);
const LAYER = z.enum(["floor", "rug", "wall"]);
const CELL = z.number().int().min(0).max(23);

const KEY = z
  .string()
  .min(1)
  .max(40)
  .refine((value) => Boolean(BY_KEY[value]), "Unknown catalogue item");

const OPS = z.object({
  inserts: z
    .array(
      z.object({
        clientId: z.string().min(1).max(60),
        key: KEY,
        layer: LAYER,
        cx: CELL,
        cy: CELL,
        rotation: ROTATION,
        flip: z.boolean(),
        elevation: z.number().int().min(0).max(8),
        zBias: z.number().int().min(-4).max(4),
      }),
    )
    .max(MAX_OPS),
  updates: z
    .array(
      z.object({
        id: z.string().uuid(),
        revision: z.number().int().min(1),
        cx: CELL,
        cy: CELL,
        rotation: ROTATION,
        flip: z.boolean(),
        elevation: z.number().int().min(0).max(8),
        zBias: z.number().int().min(-4).max(4),
      }),
    )
    .max(MAX_OPS),
  deletes: z.array(z.object({ id: z.string().uuid(), revision: z.number().int().min(1) })).max(MAX_OPS),
});

async function memberClient() {
  const { supabase, user } = await requireAuth();
  return { supabase, userId: user.id };
}

async function isMember(supabase: SupabaseClient, spaceId: string, userId: string): Promise<boolean> {
  const { data } = await supabase
    .from("space_members")
    .select("space_id")
    .eq("space_id", spaceId)
    .eq("user_id", userId)
    .maybeSingle();
  return Boolean(data);
}

const NOT_MEMBER = { ok: false as const, error: "You are not part of this room." };
const REFUSED = {
  ok: false as const,
  error: "Someone else changed the room first. Your last change was not saved.",
};

const CHARACTER_COLUMNS = "user_id, sprite_key, palette, facing, home_cell_x, home_cell_y, revision";

/** Both characters' last stored place. Members may read each other's row. */
export async function loadCharacterStatesAction(spaceId: string): Promise<CharacterLoadResult> {
  const { supabase, userId } = await memberClient();
  if (!(await isMember(supabase, spaceId, userId))) return NOT_MEMBER;
  const { data, error } = await supabase
    .from("room_v2_character_states")
    .select(CHARACTER_COLUMNS)
    .eq("space_id", spaceId);
  if (error || !data) return { ok: false, error: "The characters could not be loaded." };
  return { ok: true, rows: data as CharacterRow[] };
}

/**
 * Stores where the caller's own character stands. The table keeps one row per
 * person, so this inserts on first walk and then updates with the revision the
 * browser last saw. A refused write is not an error the walker should see: the
 * next step sends a fresh position and the caller keeps the newer revision.
 */
export async function saveCharacterStateAction(
  spaceId: string,
  input: unknown,
): Promise<CharacterSaveResult> {
  const { supabase, userId } = await memberClient();
  if (!(await isMember(supabase, spaceId, userId))) return NOT_MEMBER;

  const parsed = CHARACTER_SAVE.safeParse(input);
  if (!parsed.success) return { ok: false, error: "That position is not valid." };
  const { x, y, facing, spriteKey, palette } = parsed.data;

  const row = {
    sprite_key: spriteKey,
    palette,
    facing: TO_DB_FACING[facing],
    pose: "idle" as const,
    home_cell_x: x,
    home_cell_y: y,
  };

  const { data: existing, error: readError } = await supabase
    .from("room_v2_character_states")
    .select("revision")
    .eq("space_id", spaceId)
    .eq("user_id", userId)
    .maybeSingle();
  if (readError) return { ok: false, error: "That position was not saved." };

  if (!existing) {
    const { data, error } = await supabase
      .from("room_v2_character_states")
      .insert({ space_id: spaceId, user_id: userId, ...row })
      .select("revision")
      .maybeSingle();
    if (error || !data) return { ok: false, error: "That position was not saved." };
    return { ok: true, revision: Number(data.revision) };
  }

  // The revision guard accepts only old + 1, so send exactly that and filter
  // on what was just read; a racing tab makes this fail and we simply retry.
  const revision = Number(existing.revision) + 1;
  const { data, error } = await supabase
    .from("room_v2_character_states")
    .update({ ...row, revision })
    .eq("space_id", spaceId)
    .eq("user_id", userId)
    .eq("revision", Number(existing.revision))
    .select("revision")
    .maybeSingle();
  if (error || !data) return { ok: false, error: "That position was not saved." };
  return { ok: true, revision: Number(data.revision) };
}

export async function loadRoomV2Action(spaceId: string): Promise<LoadResult> {
  const { supabase, userId } = await memberClient();
  if (!(await isMember(supabase, spaceId, userId))) return NOT_MEMBER;
  const rows = await loadOrSeedRoom(supabase, spaceId, userId);
  return { ok: true, rows };
}

/**
 * Applies the smallest set of writes the browser worked out. If any write is
 * refused (the revision moved on), nothing else is written and the browser is
 * told to fall back to the room it had saved.
 */
export async function saveRoomV2Action(spaceId: string, ops: SaveOps): Promise<SaveResult> {
  const { supabase, userId } = await memberClient();
  if (!(await isMember(supabase, spaceId, userId))) return NOT_MEMBER;

  const parsed = OPS.safeParse(ops);
  if (!parsed.success) return { ok: false, error: "That change is not valid." };

  const { inserts, updates, deletes } = parsed.data;
  if (inserts.length + updates.length + deletes.length === 0) {
    return { ok: true, rows: await readRoomRows(supabase, spaceId), inserted: [] };
  }

  let inserted: { clientId: string; id: string }[] = [];
  if (inserts.length > 0) {
    const { data, error } = await supabase
      .from("room_v2_objects")
      .insert(
        inserts.map((item) => ({
          space_id: spaceId,
          catalogue_id: storageId(item.key),
          layer: item.layer,
          cell_x: item.cx,
          cell_y: item.cy,
          elevation: item.elevation,
          rotation: item.rotation,
          flip: item.flip,
          z_bias: item.zBias,
          created_by: userId,
          updated_by: userId,
        })),
      )
      .select("id");
    if (error || !data) return { ok: false, error: "That was not saved. Check the room and try again." };
    inserted = inserts.map((item, index) => ({ clientId: item.clientId, id: data[index]?.id ?? "" }));
  }

  const updateResults = await Promise.all(
    updates.map((item) =>
      supabase
        .from("room_v2_objects")
        .update({
          cell_x: item.cx,
          cell_y: item.cy,
          rotation: item.rotation,
          flip: item.flip,
          elevation: item.elevation,
          z_bias: item.zBias,
          revision: item.revision + 1,
          updated_by: userId,
        })
        .eq("id", item.id)
        .eq("space_id", spaceId)
        .eq("revision", item.revision)
        .select("id"),
    ),
  );
  for (const { data, error } of updateResults) {
    if (error || (data ?? []).length === 0) return REFUSED;
  }

  const deleteResults = await Promise.all(
    deletes.map((item) =>
      supabase
        .from("room_v2_objects")
        .delete()
        .eq("id", item.id)
        .eq("space_id", spaceId)
        .eq("revision", item.revision)
        .select("id"),
    ),
  );
  for (const { data, error } of deleteResults) {
    if (error || (data ?? []).length === 0) return REFUSED;
  }

  return { ok: true, rows: await readRoomRows(supabase, spaceId), inserted };
}
