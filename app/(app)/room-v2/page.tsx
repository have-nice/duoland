import type { Metadata } from "next";

import { RoomV2Editor } from "@/features/room-v2/components/room-v2-editor";
import {
  characterFromRow,
  defaultCharacter,
  type CharacterRow,
  type CharacterState,
} from "@/features/room-v2/state/room-v2-characters";
import { loadOrSeedRoom } from "@/features/room-v2/state/room-v2-load";
import { requireSpace } from "@/lib/auth";

export const metadata: Metadata = { title: "Our Room V2 · DUOLAND" };
export const dynamic = "force-dynamic";

const CHARACTER_COLUMNS = "user_id, sprite_key, palette, facing, home_cell_x, home_cell_y, revision";

export default async function RoomV2Page() {
  // Same guards as every private page: signed in, and the two seats are filled.
  const { supabase, user, space } = await requireSpace();
  const spaceId = space.space.id;

  // A brand-new room gets its starting furniture on the first visit, so both
  // members open the same room and the placement editor has real rows to move.
  const [rows, characterResult] = await Promise.all([
    loadOrSeedRoom(supabase, spaceId, user.id),
    supabase.from("room_v2_character_states").select(CHARACTER_COLUMNS).eq("space_id", spaceId),
  ]);
  const characterRows = (characterResult.data ?? []) as CharacterRow[];

  const selfRole = space.me.role;
  const partnerRole = selfRole === "owner" ? "partner" : "owner";
  const selfName = space.me.username ?? (selfRole === "owner" ? "Owner" : "Partner");
  const partnerName = space.partner?.username ?? (partnerRole === "owner" ? "Owner" : "Partner");

  const ownRow = characterRows.find((row) => row.user_id === user.id);
  const self: CharacterState = ownRow
    ? characterFromRow(ownRow, selfName)
    : defaultCharacter(user.id, selfName, selfRole);

  const partnerRow = space.partner
    ? characterRows.find((row) => row.user_id === space.partner?.id)
    : undefined;
  const partner: CharacterState | null = space.partner
    ? partnerRow
      ? characterFromRow(partnerRow, partnerName)
      : defaultCharacter(space.partner.id, partnerName, partnerRole)
    : null;

  return (
    <RoomV2Editor
      spaceId={spaceId}
      initialRows={rows}
      selfId={user.id}
      self={self}
      partner={partner}
    />
  );
}
