"use client";

/* eslint-disable @next/next/no-img-element */

import { motion } from "framer-motion";
import { useEffect } from "react";

import { formatBytes } from "@/lib/images";
import { withDownload } from "@/lib/signed-images";

/** Full-screen viewer for a chat photo. Escape, backdrop and the close button. */
export function ImageViewer({
  url,
  fileName,
  bytes,
  onClose,
}: {
  url: string;
  fileName: string;
  bytes: number | null;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18 }}
      className="fixed inset-0 z-50 flex flex-col bg-black/85 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label={`Photo ${fileName}`}
      onClick={onClose}
    >
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <div className="min-w-0">
          <p className="truncate text-xs text-white/80">{fileName}</p>
          {bytes ? <p className="text-[10px] text-white/40">{formatBytes(bytes)}</p> : null}
        </div>
        <div className="flex items-center gap-2">
          <a
            href={withDownload(url, fileName || "duoland-photo")}
            onClick={(event) => event.stopPropagation()}
            className="rounded-full border border-white/20 bg-white/[0.06] px-3.5 py-1.5 text-[11px] text-white/90 transition-colors hover:bg-white/[0.12]"
          >
            Download
          </a>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close photo"
            className="grid size-9 place-items-center rounded-full border border-white/20 bg-white/[0.06] text-white/90 transition-colors hover:bg-white/[0.12]"
          >
            <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <path d="m6 6 12 12M18 6 6 18" strokeLinecap="round" />
            </svg>
          </button>
        </div>
      </div>

      <motion.div
        initial={{ opacity: 0, scale: 0.97 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.2, ease: "easeOut" }}
        className="flex min-h-0 flex-1 items-center justify-center p-3 pb-6"
        onClick={(event) => event.stopPropagation()}
      >
        <img
          src={url}
          alt={fileName || "Shared photo"}
          className="max-h-full max-w-full rounded-xl object-contain shadow-[0_40px_90px_-30px_rgba(0,0,0,0.9)]"
        />
      </motion.div>
    </motion.div>
  );
}
