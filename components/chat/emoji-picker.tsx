"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { cn } from "@/lib/cn";
import {
  EMOJI_GROUPS,
  getRecentEmojis,
  rememberEmoji,
  searchEmojis,
  type EmojiCategoryId,
} from "@/lib/emoji";

/**
 * Category picker with search and recently used emojis. Rendered inside the
 * composer (absolute, above the text field) so it never pushes the layout and
 * stays reachable on mobile.
 */
export function EmojiPicker({
  onPick,
  onClose,
  anchor,
}: {
  onPick: (char: string) => void;
  onClose: () => void;
  /** The button the panel should sit above. */
  anchor: HTMLElement | null;
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<EmojiCategoryId>("recent");
  // The picker only mounts on the client (it opens after a click), so reading
  // localStorage in the initialiser cannot cause a hydration mismatch.
  const [recents, setRecents] = useState<string[]>(() => getRecentEmojis());
  const panelRef = useRef<HTMLDivElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);

  // The chat panel clips its children (overflow-hidden), so the picker is
  // rendered in a portal and positioned from the button's viewport rect.
  const [placement] = useState(() => {
    const rect = anchor?.getBoundingClientRect();
    const width = Math.min(336, window.innerWidth - 16);
    const left = rect
      ? Math.min(Math.max(8, rect.right - width), window.innerWidth - width - 8)
      : 8;
    const bottom = rect ? window.innerHeight - rect.top + 8 : 80;
    return { left, bottom, width };
  });

  useEffect(() => {
    requestAnimationFrame(() => searchRef.current?.focus({ preventScroll: true }));
  }, []);

  // Close on outside click and on Escape.
  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (!panelRef.current?.contains(event.target as Node)) onClose();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const onResize = () => onClose();
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", onResize);
    };
  }, [onClose]);

  const results = useMemo(() => (query.trim() ? searchEmojis(query) : []), [query]);

  const shown: string[] = useMemo(() => {
    if (query.trim()) return results.map((entry) => entry.char);
    if (category === "recent") return recents;
    return EMOJI_GROUPS.find((group) => group.id === category)?.entries.map((entry) => entry.char) ?? [];
  }, [category, query, recents, results]);

  const pick = useCallback(
    (char: string) => {
      rememberEmoji(char);
      setRecents(getRecentEmojis());
      onPick(char);
    },
    [onPick],
  );

  return createPortal(
    <AnimatePresence>
      <motion.div
        ref={panelRef}
        initial={{ opacity: 0, y: 8, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 8, scale: 0.985 }}
        transition={{ duration: 0.16, ease: "easeOut" }}
        style={{ position: "fixed", left: placement.left, bottom: placement.bottom, width: placement.width }}
        className="z-50 overflow-hidden rounded-2xl border border-violet-300/15 bg-abyss/95 shadow-[0_28px_60px_-24px_rgba(5,3,13,0.95)] backdrop-blur-xl"
        role="dialog"
        aria-label="Emoji picker"
      >
        <div className="border-b border-violet-300/10 p-2">
          <div className="relative">
            <svg
              viewBox="0 0 24 24"
              className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-violet-200/40"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              aria-hidden
            >
              <circle cx="11" cy="11" r="6.5" />
              <path d="m16 16 4 4" strokeLinecap="round" />
            </svg>
            <input
              ref={searchRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search emojis"
              aria-label="Search emojis"
              className="w-full rounded-xl border border-violet-300/15 bg-black/30 py-1.5 pr-2 pl-8 text-xs text-violet-50 placeholder:text-violet-200/30 focus:border-violet-300/40 focus:outline-none"
            />
          </div>
        </div>

        {!query.trim() ? (
          <div className="flex gap-0.5 overflow-x-auto border-b border-violet-300/10 px-1.5 py-1.5">
            {EMOJI_GROUPS.map((group) => (
              <button
                key={group.id}
                type="button"
                onClick={() => setCategory(group.id)}
                aria-label={group.label}
                aria-pressed={category === group.id}
                title={group.label}
                className={cn(
                  "grid size-7 shrink-0 place-items-center rounded-lg text-sm transition-colors",
                  category === group.id
                    ? "bg-violet-500/25 text-white"
                    : "text-violet-200/50 hover:bg-white/[0.06]",
                )}
              >
                {group.icon}
              </button>
            ))}
          </div>
        ) : null}

        <div className="scrollbar-slim max-h-52 overflow-y-auto p-1.5">
          {query.trim() && shown.length === 0 ? (
            <p className="px-2 py-6 text-center text-[11px] text-violet-200/40">No emoji matches “{query}”.</p>
          ) : shown.length === 0 ? (
            <p className="px-2 py-6 text-center text-[11px] text-violet-200/40">
              Emojis you use will show up here.
            </p>
          ) : (
            <div className="grid grid-cols-8 gap-0.5">
              {shown.map((char, index) => (
                <button
                  key={`${char}-${index}`}
                  type="button"
                  onClick={() => pick(char)}
                  className="grid aspect-square place-items-center rounded-lg text-lg transition-colors hover:bg-white/10 active:scale-95"
                  aria-label={`Insert ${char}`}
                >
                  {char}
                </button>
              ))}
            </div>
          )}
        </div>
      </motion.div>
    </AnimatePresence>,
    document.body,
  );
}
