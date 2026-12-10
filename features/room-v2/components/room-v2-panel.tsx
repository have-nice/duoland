"use client";

import { useEffect, useMemo, useState } from "react";

import { CATEGORY_LABELS, ITEMS, type Category } from "@/features/room-v2/assets/catalogue";

type Frame = [number, number, number, number];

/**
 * The catalogue, grouped by the categories the items already carry. Sprites come
 * straight from the atlas PNG with a CSS background, so the panel costs one
 * request and no extra images.
 */
export function RoomV2Panel({ onAdd }: { onAdd: (key: string) => void }) {
  const [frames, setFrames] = useState<Record<string, Frame> | null>(null);

  useEffect(() => {
    let cancelled = false;
    void fetch("/room-v2/atlas.json")
      .then((response) => (response.ok ? response.json() : null))
      .then((data: { frames?: Record<string, Frame> } | null) => {
        if (!cancelled && data?.frames) setFrames(data.frames);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const atlasSize = useMemo(() => {
    if (!frames) return { width: 1, height: 1 };
    let width = 1;
    let height = 1;
    for (const [x, y, w, h] of Object.values(frames)) {
      width = Math.max(width, x + w);
      height = Math.max(height, y + h);
    }
    return { width, height };
  }, [frames]);

  const groups = useMemo(() => {
    const byCategory = new Map<Category, typeof ITEMS>();
    for (const item of ITEMS) {
      const list = byCategory.get(item.category) ?? [];
      list.push(item);
      byCategory.set(item.category, list);
    }
    return [...byCategory.entries()];
  }, []);

  return (
    <aside className="flex max-h-[min(74vh,660px)] flex-col overflow-hidden rounded-3xl border border-violet-300/12 bg-[#181322]">
      <div className="border-b border-violet-300/10 px-3 py-2">
        <p className="font-mono text-[9px] tracking-[0.25em] text-violet-300/50 uppercase">Furniture</p>
        <p className="mt-0.5 text-[11px] text-violet-200/45">
          {ITEMS.length} pieces · click one to add it
        </p>
      </div>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-2 py-2">
        {groups.map(([category, list]) => (
          <section key={category}>
            <h3 className="px-1 pb-1 font-mono text-[9px] tracking-[0.2em] text-violet-300/45 uppercase">
              {CATEGORY_LABELS[category]} · {list.length}
            </h3>
            <div className="grid grid-cols-2 gap-1.5">
              {list.map((item) => {
                const frame = frames?.[item.key];
                const scale = frame ? Math.min(1.4, 40 / Math.max(frame[2], frame[3])) : 1;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => onAdd(item.key)}
                    className="flex items-center gap-1.5 rounded-xl border border-violet-300/10 bg-black/20 px-1.5 py-1.5 text-left transition-colors hover:border-violet-300/35 hover:bg-violet-300/10"
                  >
                    <span className="grid h-11 w-11 shrink-0 place-items-end justify-items-center overflow-hidden rounded-md bg-black/30">
                      {frame ? (
                        <span
                          aria-hidden
                          className="block"
                          style={{
                            width: frame[2] * scale,
                            height: frame[3] * scale,
                            backgroundImage: "url(/room-v2/atlas.png)",
                            backgroundPosition: `${-frame[0] * scale}px ${-frame[1] * scale}px`,
                            backgroundSize: `${atlasSize.width * scale}px ${atlasSize.height * scale}px`,
                            imageRendering: "pixelated",
                          }}
                        />
                      ) : null}
                    </span>
                    <span className="min-w-0 text-[10px] leading-tight text-violet-100/70">
                      {item.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        ))}

        <p className="px-1 pb-2 text-[10px] text-violet-200/30">
          Electronics are not in the free packs yet, so that group is empty.
        </p>
      </div>
    </aside>
  );
}
