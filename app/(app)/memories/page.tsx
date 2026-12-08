import type { Metadata } from "next";

import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = { title: "Memories · DUOLAND" };

export default function MemoriesPage() {
  return (
    <ComingSoon
      eyebrow="Memories"
      title="A shelf for the things worth keeping"
      description="Moments from your conversation, pinned forever. Until it is built, everything you write already lives in your chat history."
      milestone="Milestone 5+"
    />
  );
}
