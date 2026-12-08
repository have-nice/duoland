import type { SupabaseClient } from "@supabase/supabase-js";

import type { ChatMessage } from "@/lib/types";

export const MESSAGE_COLUMNS =
  "id, seq, space_id, sender_id, body, created_at, delivered_at, read_at";

/** Newest `limit` messages, returned oldest-first for rendering. */
export async function fetchLatestMessages(
  supabase: SupabaseClient,
  spaceId: string,
  limit = 40,
): Promise<ChatMessage[]> {
  const { data } = await supabase
    .from("messages")
    .select(MESSAGE_COLUMNS)
    .eq("space_id", spaceId)
    .order("seq", { ascending: false })
    .limit(limit);

  return ((data ?? []) as ChatMessage[]).slice().reverse();
}

/** One page of history before `beforeSeq`, returned oldest-first. */
export async function fetchOlderMessages(
  supabase: SupabaseClient,
  spaceId: string,
  beforeSeq: number,
  limit = 30,
): Promise<ChatMessage[]> {
  const { data } = await supabase
    .from("messages")
    .select(MESSAGE_COLUMNS)
    .eq("space_id", spaceId)
    .lt("seq", beforeSeq)
    .order("seq", { ascending: false })
    .limit(limit);

  return ((data ?? []) as ChatMessage[]).slice().reverse();
}
