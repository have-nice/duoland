import type { Metadata } from "next";

import { ChatRoom } from "@/components/chat/chat-room";
import { requireSpace } from "@/lib/auth";
import { fetchLatestMessages } from "@/lib/chat";

export const metadata: Metadata = { title: "Chat · DUOLAND" };
export const dynamic = "force-dynamic";

const PAGE_SIZE = 40;

export default async function ChatPage() {
  const { supabase, space } = await requireSpace();
  const messages = await fetchLatestMessages(supabase, space.space.id, PAGE_SIZE);

  return (
    <ChatRoom
      spaceId={space.space.id}
      me={space.me}
      partner={space.partner}
      initialMessages={messages}
      initialHasMore={messages.length === PAGE_SIZE}
    />
  );
}
