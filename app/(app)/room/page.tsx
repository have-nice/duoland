import type { Metadata } from "next";

import { RoomExperience } from "@/components/room/room-experience";
import { requireSpace } from "@/lib/auth";
import { fetchRoomState } from "@/lib/room";

export const metadata: Metadata = { title: "Our Room · DUOLAND" };
export const dynamic = "force-dynamic";

export default async function RoomPage() {
  const { supabase, space } = await requireSpace();
  const spaceId = space.space.id;

  const [initial, messageCount, photoCount] = await Promise.all([
    fetchRoomState(supabase, spaceId),
    supabase.from("messages").select("id", { count: "exact", head: true }).eq("space_id", spaceId),
    supabase
      .from("messages")
      .select("id", { count: "exact", head: true })
      .eq("space_id", spaceId)
      .eq("kind", "image"),
  ]);

  const daysTogether = Math.max(
    1,
    Math.ceil((Date.now() - new Date(space.space.created_at).getTime()) / 86_400_000),
  );

  return (
    <RoomExperience
      spaceId={spaceId}
      me={space.me}
      partner={space.partner}
      stats={{
        daysTogether,
        messages: messageCount.count ?? 0,
        photos: photoCount.count ?? 0,
        notes: initial.notes.length,
      }}
      initial={initial}
    />
  );
}
