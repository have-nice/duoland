"use server";

import { fetchOlderMessages, MESSAGE_COLUMNS } from "@/lib/chat";
import { requireAuth } from "@/lib/auth";
import type { ChatMessage } from "@/lib/types";
import { firstIssue, messageSchema, } from "@/lib/validation";

export type SendMessageResult =
  | { ok: true; message: ChatMessage }
  | { ok: false; error: string };

export type LoadOlderResult =
  | { ok: true; messages: ChatMessage[] }
  | { ok: false; error: string };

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
    .insert({ space_id: spaceId, sender_id: user.id, body: parsed.data })
    .select(MESSAGE_COLUMNS)
    .single();

  if (error) {
    return { ok: false, error: "The message could not be sent. Try again." };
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
