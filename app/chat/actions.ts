"use server";

import { requireAuth } from "@/lib/auth";
import { fetchOlderMessages, MESSAGE_COLUMNS } from "@/lib/chat";
import { IMAGE_MIME, imagePath, MAX_IMAGE_BYTES } from "@/lib/images";
import type { ChatMessage } from "@/lib/types";
import { firstIssue, messageSchema } from "@/lib/validation";

export type SendMessageResult =
  | { ok: true; message: ChatMessage }
  | { ok: false; error: string };

export type LoadOlderResult =
  | { ok: true; messages: ChatMessage[] }
  | { ok: false; error: string };

export type SendImagePayload = {
  id: string;
  path: string;
  name: string;
  mime: string;
  bytes: number;
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FILE_NAME_RE = /^[A-Za-z0-9._-]{1,80}$/;

async function isMember(spaceId: string): Promise<boolean> {
  const { supabase, user } = await requireAuth();
  const { data } = await supabase
    .from("space_members")
    .select("space_id")
    .eq("space_id", spaceId)
    .eq("user_id", user.id)
    .maybeSingle();

  return Boolean(data);
}

export async function sendMessageAction(spaceId: string, body: string): Promise<SendMessageResult> {
  const { supabase, user } = await requireAuth();

  if (!(await isMember(spaceId))) {
    return { ok: false, error: "You are not part of this world." };
  }

  const parsed = messageSchema.safeParse(body);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };

  const { data, error } = await supabase
    .from("messages")
    .insert({ space_id: spaceId, sender_id: user.id, body: parsed.data, kind: "text" })
    .select(MESSAGE_COLUMNS)
    .single();

  if (error) {
    return { ok: false, error: "The message could not be sent. Try again." };
  }

  return { ok: true, message: data as ChatMessage };
}

/**
 * Records an image message after the file is already in Storage.
 * The path must match `<space_id>/<message_id>/<file>` for this space and this
 * id — the same rule is a CHECK constraint in Postgres, so a forged payload
 * cannot point at another space's object.
 */
export async function sendImageMessageAction(
  spaceId: string,
  payload: SendImagePayload,
): Promise<SendMessageResult> {
  const { supabase, user } = await requireAuth();

  if (!(await isMember(spaceId))) {
    return { ok: false, error: "You are not part of this world." };
  }

  if (!UUID_RE.test(spaceId) || !UUID_RE.test(payload.id)) {
    return { ok: false, error: "That attachment is not valid." };
  }
  if (!FILE_NAME_RE.test(payload.name)) {
    return { ok: false, error: "That file name is not supported." };
  }
  const expectedPath = imagePath(spaceId, payload.id, payload.name);
  if (payload.path !== expectedPath) {
    return { ok: false, error: "That attachment is not valid." };
  }
  if (!IMAGE_MIME[payload.mime]) {
    return { ok: false, error: "Only JPG, PNG, WebP and GIF images can be sent." };
  }
  if (!Number.isFinite(payload.bytes) || payload.bytes <= 0 || payload.bytes > MAX_IMAGE_BYTES) {
    return { ok: false, error: "That image is too large." };
  }

  const { data, error } = await supabase
    .from("messages")
    .insert({
      id: payload.id,
      space_id: spaceId,
      sender_id: user.id,
      body: "",
      kind: "image",
      storage_path: expectedPath,
      attachment_name: payload.name,
      attachment_mime: payload.mime,
      attachment_bytes: payload.bytes,
    })
    .select(MESSAGE_COLUMNS)
    .single();

  if (error) {
    return { ok: false, error: "The photo could not be sent. Try again." };
  }

  return { ok: true, message: data as ChatMessage };
}

export async function loadOlderMessagesAction(
  spaceId: string,
  beforeSeq: number,
): Promise<LoadOlderResult> {
  const { supabase } = await requireAuth();

  if (!(await isMember(spaceId))) {
    return { ok: false, error: "You are not part of this world." };
  }

  if (!Number.isFinite(beforeSeq) || beforeSeq <= 0) {
    return { ok: true, messages: [] };
  }

  const messages = await fetchOlderMessages(supabase, spaceId, beforeSeq);
  return { ok: true, messages };
}
