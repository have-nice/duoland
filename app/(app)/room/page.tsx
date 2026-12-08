import type { Metadata } from "next";

import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = { title: "Our Room · DUOLAND" };

export default function RoomPage() {
  return (
    <ComingSoon
      eyebrow="Our Room"
      title="A shared room, not built yet"
      description="A private space the two of you decorate together — wallpaper, keepsakes, whatever makes it feel like yours. It arrives in a later milestone."
      milestone="Milestone 3+"
    />
  );
}
