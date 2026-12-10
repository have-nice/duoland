"use client";

import { useEffect, useRef, useState } from "react";

import { mountRoomV2, type RoomV2Handle } from "@/features/room-v2/engine/pixi-app";

/**
 * Mounts the isometric canvas once. React renders nothing inside the scene, so
 * panning and zooming never re-render the page.
 */
export function RoomV2Canvas() {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const handleRef = useRef<RoomV2Handle | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let cancelled = false;

    void (async () => {
      try {
        const handle = await mountRoomV2(host);
        if (cancelled) {
          handle.destroy();
          return;
        }
        handleRef.current = handle;
      } catch (cause) {
        if (cancelled) return;
        setError(cause instanceof Error ? cause.message : "The room canvas could not start.");
      }
    })();

    return () => {
      cancelled = true;
      handleRef.current?.destroy();
      handleRef.current = null;
    };
  }, []);

  return (
    <div className="relative overflow-hidden rounded-3xl border border-violet-300/12 bg-[#14100f]">
      <div
        ref={hostRef}
        role="application"
        aria-label="Isometric dollhouse. Drag to pan. Pinch or scroll to zoom. Double click to fit."
        className="h-[min(70vh,560px)] w-full cursor-grab active:cursor-grabbing sm:h-[min(74vh,660px)]"
      />
      {error ? (
        <div className="absolute inset-0 grid place-items-center bg-black/70 px-6 text-center">
          <p className="max-w-sm text-sm text-violet-100/80">
            {error} This preview needs a browser with WebGL.
          </p>
        </div>
      ) : null}
    </div>
  );
}
