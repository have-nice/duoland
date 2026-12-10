import type { Metadata } from "next";

import { RoomV2Canvas } from "@/features/room-v2/components/room-v2-canvas";
import { requireSpace } from "@/lib/auth";

export const metadata: Metadata = { title: "Our Room V2 · DUOLAND" };
export const dynamic = "force-dynamic";

export default async function RoomV2Page() {
  // Same guards as every private page: signed in, and the two seats are filled.
  await requireSpace();

  return (
    <div className="mx-auto w-full max-w-6xl px-3 pt-4 pb-28 sm:px-5 md:pb-8">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="font-mono text-[9px] tracking-[0.3em] text-violet-300/55 uppercase">
            Our Room V2 · preview
          </p>
          <h1 className="mt-1 text-xl font-semibold text-white sm:text-2xl">Our house</h1>
        </div>
        <p className="text-[10px] text-violet-200/35">Placeholder art · engine shell</p>
      </header>

      <div className="mt-3">
        <RoomV2Canvas />
      </div>

      <p className="mt-2 text-[10px] text-violet-200/35">
        Drag to look around · pinch or scroll to zoom · double click to fit the house
      </p>
    </div>
  );
}
