import type { SupabaseClient } from "@supabase/supabase-js";

import type { ChatMessage } from "@/lib/types";

export const MESSAGE_COLUMNS =
  "id, seq, space_id, sender_id, body, kind, storage_path, attachment_name, attachment_mime, attachment_bytes, created_at, delivered_at, read_at";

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

/** Unread messages from the other member: never counts your own. */
export async function fetchUnreadCount(
  supabase: SupabaseClient,
  spaceId: string,
  userId: string,
): Promise<number> {
  const { count } = await supabase
    .from("messages")
    .select("id", { count: "exact", head: true })
    .eq("space_id", spaceId)
    .neq("sender_id", userId)
    .is("read_at", null);

  return count ?? 0;
}
