import type { Metadata } from "next";

import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = { title: "Our Pet · DUOLAND" };

export default function PetPage() {
  return (
    <ComingSoon
      eyebrow="Our Pet"
      title="Something small to raise together"
      description="A creature that lives in your world and grows from how often you two show up. It does not exist yet — this is only the doorway."
      milestone="Milestone 4+"
    />
  );
}
