"use server";

import { z } from "zod";

import { requireAuth } from "@/lib/auth";
import {
  clampNote,
  clampPlacement,
  fetchRoomState,
  ITEM_COLUMNS,
  NOTE_COLUMNS,
  NOTE_MAX,
} from "@/lib/room";
import type { RoomItem, RoomNote, RoomState } from "@/lib/types";

export type ActionError = { ok: false; error: string };

async function memberClient() {
  const { supabase, user } = await requireAuth();
  return { supabase, userId: user.id };
}

async function isMember(spaceId: string): Promise<boolean> {
  const { supabase, userId } = await memberClient();
  const { data } = await supabase
    .from("space_members")
    .select("space_id")
    .eq("space_id", spaceId)
    .eq("user_id", userId)
    .maybeSingle();
  return Boolean(data);
}

const ROOM_PATCH = z
  .object({
    wallpaper: z.enum(["aurora", "blush", "meadow", "starry", "linen"]).optional(),
    floor: z.enum(["oak", "marble", "carpet", "tile"]).optional(),
    theme: z.enum(["violet", "amber", "rose", "mint"]).optional(),
    time_of_day: z.enum(["day", "night"]).optional(),
    decor: z.enum(["fairy_lights", "garland", "stars", "plants", "none"]).optional(),
  })
  .strict();

export type RoomPatch = z.infer<typeof ROOM_PATCH>;

const KIND = z.enum([
  "bed",
  "sofa",
  "chair",
  "table",
  "desk",
  "bookshelf",
  "lamp",
  "plant",
  "rug",
  "wall_art",
  "picture",
  "computer",
]);

const VARIANT = z.enum(["default", "light", "dark", "blush", "sage"]);
const ROTATION = z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]);
const COORD = z.number().min(0).max(1);

const ADD_ITEM = z.object({
  kind: KIND,
  variant: VARIANT.default("default"),
  x: COORD,
  y: COORD,
  rotation: ROTATION.default(0),
});

const MOVE_ITEM = z.object({ x: COORD, y: COORD });

const EDIT_ITEM = z
  .object({
    rotation: ROTATION.optional(),
    variant: VARIANT.optional(),
    flip: z.boolean().optional(),
    state: z.object({ on: z.boolean() }).optional(),
  })
  .strict();

const ADD_NOTE = z.object({
  body: z.string().trim().min(1, "Write something first").max(NOTE_MAX, `Notes are limited to ${NOTE_MAX} characters`),
  color: z.enum(["lilac", "rose", "mint", "amber"]).default("lilac"),
  x: COORD,
  y: COORD,
});

const EDIT_NOTE = z
  .object({
    body: z.string().trim().min(1, "Write something first").max(NOTE_MAX).optional(),
    color: z.enum(["lilac", "rose", "mint", "amber"]).optional(),
    x: COORD.optional(),
    y: COORD.optional(),
  })
  .strict();

export type AddItemInput = z.infer<typeof ADD_ITEM>;
export type AddNoteInput = z.infer<typeof ADD_NOTE>;

/* ---------------------------------------------------------------- handlers */

/** Updates only the fields the user actually changed (never a full row). */
export async function saveRoomAction(
  spaceId: string,
  patch: unknown,
): Promise<{ ok: true } | ActionError> {
  const { supabase, userId } = await memberClient();
  if (!(await isMember(spaceId))) return { ok: false, error: "You are not part of this room." };

  const parsed = ROOM_PATCH.safeParse(patch ?? {});
  if (!parsed.success || Object.keys(parsed.data).length === 0) {
    return { ok: false, error: "That room setting is not valid." };
  }

  const { error } = await supabase
    .from("rooms")
    .update({ ...parsed.data, updated_by: userId })
    .eq("space_id", spaceId);

  if (error) return { ok: false, error: "The room could not be saved. Try again." };
  return { ok: true };
}

export async function addItemAction(
  spaceId: string,
  input: unknown,
): Promise<{ ok: true; item: RoomItem } | ActionError> {
  const { supabase, userId } = await memberClient();
  if (!(await isMember(spaceId))) return { ok: false, error: "You are not part of this room." };

  const parsed = ADD_ITEM.safeParse(input);
  if (!parsed.success) return { ok: false, error: "That object cannot be placed there." };

  const point = clampPlacement(parsed.data.kind, parsed.data.x, parsed.data.y);

  const { data, error } = await supabase
    .from("room_items")
    .insert({
      space_id: spaceId,
      kind: parsed.data.kind,
      variant: parsed.data.variant,
      rotation: parsed.data.rotation,
      x: point.x,
      y: point.y,
      created_by: userId,
    })
    .select(ITEM_COLUMNS)
    .single();

  if (error || !data) return { ok: false, error: "That object could not be added. Try again." };
  return { ok: true, item: data as RoomItem };
}

/** Drag commit: coordinates only. Cannot touch rotation, variant or state. */
export async function moveItemAction(
  spaceId: string,
  itemId: string,
  input: unknown,
): Promise<{ ok: true } | ActionError> {
  const { supabase } = await memberClient();
  if (!(await isMember(spaceId))) return { ok: false, error: "You are not part of this room." };

  const parsed = MOVE_ITEM.safeParse(input);
  if (!parsed.success) return { ok: false, error: "That position is outside the room." };

  const { data: row } = await supabase
    .from("room_items")
    .select("kind")
    .eq("id", itemId)
    .eq("space_id", spaceId)
    .maybeSingle();

  if (!row) return { ok: false, error: "That object is no longer in the room." };

  const point = clampPlacement(row.kind as RoomItem["kind"], parsed.data.x, parsed.data.y);

  const { data, error } = await supabase
    .from("room_items")
    .update({ x: point.x, y: point.y })
    .eq("id", itemId)
    .eq("space_id", spaceId)
    .select("id");

  if (error || !data?.length) return { ok: false, error: "The move could not be saved. Try again." };
  return { ok: true };
}

export async function editItemAction(
  spaceId: string,
  itemId: string,
  input: unknown,
): Promise<{ ok: true } | ActionError> {
  const { supabase } = await memberClient();
  if (!(await isMember(spaceId))) return { ok: false, error: "You are not part of this room." };

  const parsed = EDIT_ITEM.safeParse(input);
  if (!parsed.success || Object.keys(parsed.data).length === 0) {
    return { ok: false, error: "That change is not valid." };
  }

  const { data: row } = await supabase
    .from("room_items")
    .select("kind")
    .eq("id", itemId)
    .eq("space_id", spaceId)
    .maybeSingle();

  if (!row) return { ok: false, error: "That object is no longer in the room." };

  const kind = row.kind as RoomItem["kind"];
  if (parsed.data.state && kind !== "lamp" && kind !== "computer") {
    return { ok: false, error: "That object has no switch." };
  }

  const { data, error } = await supabase
    .from("room_items")
    .update(parsed.data)
    .eq("id", itemId)
    .eq("space_id", spaceId)
    .select("id");

  if (error || !data?.length) return { ok: false, error: "The change could not be saved. Try again." };
  return { ok: true };
}

export async function removeItemAction(
  spaceId: string,
  itemId: string,
): Promise<{ ok: true } | ActionError> {
  const { supabase } = await memberClient();
  if (!(await isMember(spaceId))) return { ok: false, error: "You are not part of this room." };

  const { data, error } = await supabase
    .from("room_items")
    .delete()
    .eq("id", itemId)
    .eq("space_id", spaceId)
    .select("id");

  if (error || !data?.length) return { ok: false, error: "That object could not be removed." };
  return { ok: true };
}

export async function addNoteAction(
  spaceId: string,
  input: unknown,
): Promise<{ ok: true; note: RoomNote } | ActionError> {
  const { supabase, userId } = await memberClient();
  if (!(await isMember(spaceId))) return { ok: false, error: "You are not part of this room." };

  const parsed = ADD_NOTE.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "That note is not valid." };
  }

  const point = clampNote(parsed.data.x, parsed.data.y);

  const { data, error } = await supabase
    .from("room_notes")
    .insert({
      space_id: spaceId,
      body: parsed.data.body,
      color: parsed.data.color,
      x: point.x,
      y: point.y,
      created_by: userId,
    })
    .select(NOTE_COLUMNS)
    .single();

  if (error || !data) return { ok: false, error: "The note could not be saved. Try again." };
  return { ok: true, note: data as RoomNote };
}

export async function editNoteAction(
  spaceId: string,
  noteId: string,
  input: unknown,
): Promise<{ ok: true } | ActionError> {
  const { supabase } = await memberClient();
  if (!(await isMember(spaceId))) return { ok: false, error: "You are not part of this room." };

  const parsed = EDIT_NOTE.safeParse(input);
  if (!parsed.success || Object.keys(parsed.data).length === 0) {
    return { ok: false, error: parsed.success ? "Nothing to change." : (parsed.error.issues[0]?.message ?? "That note is not valid.") };
  }

  const patch = { ...parsed.data };
  if (patch.x !== undefined || patch.y !== undefined) {
    const { data: current } = await supabase
      .from("room_notes")
      .select("x, y")
      .eq("id", noteId)
      .eq("space_id", spaceId)
      .maybeSingle();
    const point = clampNote(patch.x ?? current?.x ?? 0.5, patch.y ?? current?.y ?? 0.5);
    patch.x = point.x;
    patch.y = point.y;
  }

  const { data, error } = await supabase
    .from("room_notes")
    .update(patch)
    .eq("id", noteId)
    .eq("space_id", spaceId)
    .select("id");

  if (error || !data?.length) return { ok: false, error: "The note could not be saved. Try again." };
  return { ok: true };
}

export async function removeNoteAction(
  spaceId: string,
  noteId: string,
): Promise<{ ok: true } | ActionError> {
  const { supabase } = await memberClient();
  if (!(await isMember(spaceId))) return { ok: false, error: "You are not part of this room." };

  const { data, error } = await supabase
    .from("room_notes")
    .delete()
    .eq("id", noteId)
    .eq("space_id", spaceId)
    .select("id");

  if (error || !data?.length) return { ok: false, error: "That note could not be removed." };
  return { ok: true };
}

/** Called after a realtime reconnect: the only correct recovery is a refetch. */
export async function refreshRoomAction(
  spaceId: string,
): Promise<{ ok: true; state: RoomState } | ActionError> {
  const { supabase } = await memberClient();
  if (!(await isMember(spaceId))) return { ok: false, error: "You are not part of this room." };

  const state = await fetchRoomState(supabase, spaceId);
  return { ok: true, state };
}
