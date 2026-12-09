"use client";

/* eslint-disable @next/next/no-img-element */

import { useState } from "react";

import { cn } from "@/lib/cn";
import { withDownload } from "@/lib/signed-images";

/**
 * One image attachment inside a chat bubble.
 * Renders a signed URL only (never a public URL) and offers a download action.
 */
export function ImageMessage({
  url,
  fileName,
  bytes,
  status,
  onOpen,
  onRetry,
  mine,
}: {
  url: string | null;
  fileName: string;
  bytes: number | null;
  status: "loading" | "ready" | "error";
  onOpen: () => void;
  onRetry: () => void;
  mine: boolean;
}) {
  const [loaded, setLoaded] = useState(false);

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-2xl border",
        mine ? "border-white/15 bg-black/25" : "border-violet-300/15 bg-black/35",
      )}
    >
      {status === "error" ? (
        <div className="flex w-[13rem] flex-col items-center gap-2 px-4 py-6 text-center">
          <span className="text-lg" aria-hidden>
            🖼️
          </span>
          <p className="text-[11px] leading-relaxed text-violet-200/60">
            This photo could not be loaded.
          </p>
          <button
            type="button"
            onClick={onRetry}
            className="rounded-full border border-violet-300/25 px-3 py-1 text-[11px] text-violet-100 transition-colors hover:border-violet-300/45"
          >
            Try again
          </button>
        </div>
      ) : !url ? (
        <div
          className="flex h-40 w-[13rem] items-center justify-center bg-white/[0.03]"
          aria-busy="true"
          aria-label="Loading photo"
        >
          <span className="size-4 animate-spin rounded-full border-2 border-violet-300/30 border-t-violet-200" />
        </div>
      ) : (
        <button
          type="button"
          onClick={onOpen}
          className="group relative block cursor-zoom-in"
          aria-label={`Open photo ${fileName}`}
        >
          {!loaded ? (
            <span className="absolute inset-0 grid h-40 w-[13rem] place-items-center bg-white/[0.03]">
              <span className="size-4 animate-spin rounded-full border-2 border-violet-300/30 border-t-violet-200" />
            </span>
          ) : null}
          <img
            src={url}
            alt={fileName || "Shared photo"}
            className={cn(
              "max-h-[320px] w-auto max-w-[min(78vw,20rem)] object-contain transition-opacity duration-200",
              loaded ? "opacity-100" : "opacity-0",
            )}
            onLoad={() => setLoaded(true)}
            loading="lazy"
            decoding="async"
          />
          <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-transparent opacity-0 transition-opacity group-hover:opacity-100" />
        </button>
      )}

      {status === "ready" && url ? (
        <a
          href={withDownload(url, fileName || "duoland-photo")}
          className="absolute right-1.5 bottom-1.5 grid size-8 place-items-center rounded-full border border-white/15 bg-black/55 text-violet-50 backdrop-blur transition-colors hover:bg-black/75"
          aria-label="Download photo"
          title="Download"
        >
          <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
            <path d="M12 4v10m0 0 3.5-3.5M12 14l-3.5-3.5M5 18h14" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </a>
      ) : null}

      {bytes ? (
        <span className="pointer-events-none absolute top-1.5 left-1.5 rounded-full bg-black/55 px-2 py-0.5 text-[9px] tracking-wide text-white/70 backdrop-blur">
          {fileName.split(".").pop()?.toUpperCase()} · {Math.max(1, Math.round(bytes / 1024))} KB
        </span>
      ) : null}
    </div>
  );
}
