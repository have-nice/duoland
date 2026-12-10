import type { Metadata } from "next";

import { RoomV2Editor } from "@/features/room-v2/components/room-v2-editor";
import { loadOrSeedRoom } from "@/features/room-v2/state/room-v2-load";
import { requireSpace } from "@/lib/auth";

export const metadata: Metadata = { title: "Our Room V2 · DUOLAND" };
export const dynamic = "force-dynamic";

export default async function RoomV2Page() {
  // Same guards as every private page: signed in, and the two seats are filled.
  const { supabase, user, space } = await requireSpace();
  const spaceId = space.space.id;

  // A brand-new room gets its starting furniture on the first visit, so both
  // members open the same room and the placement editor has real rows to move.
  const rows = await loadOrSeedRoom(supabase, spaceId, user.id);

  return <RoomV2Editor spaceId={spaceId} initialRows={rows} />;
}
