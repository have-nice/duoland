"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useState } from "react";
import { createPortal } from "react-dom";

import { FurnitureArt } from "@/components/room/furniture-art";
import { cn } from "@/lib/cn";
import { NOTE_COLORS, NOTE_MAX } from "@/lib/room";
import type { NoteColor, RoomItem, RoomNote } from "@/lib/types";

export type RoomStats = {
  daysTogether: number;
  messages: number;
  photos: number;
  notes: number;
};

function Sheet({
  title,
  eyebrow,
  onClose,
  children,
  wide,
}: {
  title: string;
  eyebrow: string;
  onClose: () => void;
  children: React.ReactNode;
  wide?: boolean;
}) {
  // Portalled to <body>: the app shell's bottom navigation creates its own
  // stacking context, so a dialog inside <main> would sit under it on phones.
  if (typeof document === "undefined") return null;

  return createPortal(
    <motion.div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 p-3 backdrop-blur-sm sm:items-center"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={onClose}
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={cn(
          "glass relative w-full overflow-hidden rounded-3xl p-5 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.9)]",
          wide ? "max-w-2xl" : "max-w-md",
        )}
        initial={{ y: 24, scale: 0.98, opacity: 0 }}
        animate={{ y: 0, scale: 1, opacity: 1 }}
        exit={{ y: 16, opacity: 0 }}
        transition={{ type: "spring", stiffness: 320, damping: 28 }}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="font-mono text-[9px] tracking-[0.24em] text-violet-300/60 uppercase">{eyebrow}</p>
            <h2 className="mt-1 text-base font-semibold text-white">{title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid size-8 place-items-center rounded-full border border-white/10 text-violet-200/60 hover:bg-white/10 hover:text-white"
          >
            <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
              <path d="m6 6 12 12M18 6 6 18" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        <div className="mt-4">{children}</div>
      </motion.div>
    </motion.div>,
    document.body,
  );
}

/* ------------------------------------------------------------ the computer */

export function ScreenPanel({
  stats,
  onClose,
}: {
  stats: RoomStats;
  onClose: () => void;
}) {
  return (
    <Sheet eyebrow="Our computer" title="duoland://desk" onClose={onClose} wide>
      <div className="overflow-hidden rounded-2xl border border-cyan-300/20 bg-[#08101f]">
        <div className="flex items-center gap-1.5 border-b border-cyan-300/15 px-3 py-2">
          <span className="size-2 rounded-full bg-rose-400/70" />
          <span className="size-2 rounded-full bg-amber-300/70" />
          <span className="size-2 rounded-full bg-emerald-400/70" />
          <span className="ml-2 font-mono text-[9.5px] text-cyan-200/45">two seats · one world</span>
        </div>
        <div className="space-y-2 px-4 py-4 font-mono text-[11.5px] leading-relaxed text-emerald-200/85">
          <p className="text-cyan-200/70">$ duoland status</p>
          <p>
            <span className="text-violet-300/70">days together</span> · {stats.daysTogether}
          </p>
          <p>
            <span className="text-violet-300/70">messages</span> · {stats.messages}
          </p>
          <p>
            <span className="text-violet-300/70">photos</span> · {stats.photos}
          </p>
          <p>
            <span className="text-violet-300/70">sticky notes</span> · {stats.notes}
          </p>
          <p className="text-cyan-200/50">
            $ echo &quot;just the two of us&quot;
            <span className="ml-1 inline-block h-3 w-1.5 animate-pulse bg-emerald-300/80 align-middle" />
          </p>
        </div>
      </div>
    </Sheet>
  );
}

/* ------------------------------------------------------------- the shelf */

const BOOKS = [
  { title: "A Room With Two Chairs", author: "you, probably", color: "#f59e0b" },
  { title: "How To Be Slow Together", author: "the both of you", color: "#22d3ee" },
  { title: "Small Things, Kept", author: "notes in this room", color: "#fb7185" },
  { title: "Night Walks", author: "whomever is awake", color: "#a3e635" },
  { title: "The Loud Quiet", author: "our chat history", color: "#818cf8" },
];

export function BooksPanel({ onClose }: { onClose: () => void }) {
  return (
    <Sheet eyebrow="Bookshelf" title="Things on the shelf" onClose={onClose}>
      <ul className="space-y-2">
        {BOOKS.map((book) => (
          <li key={book.title} className="flex items-center gap-3 rounded-xl border border-white/8 bg-white/[0.02] p-2.5">
            <span
              className="h-9 w-1.5 rounded-full"
              style={{ background: book.color, boxShadow: `0 0 10px ${book.color}55` }}
            />
            <div>
              <p className="text-[12px] text-violet-50">{book.title}</p>
              <p className="text-[10px] text-violet-200/40">{book.author}</p>
            </div>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-[10px] text-violet-200/30">No pages to turn yet. The shelf just likes being looked at.</p>
    </Sheet>
  );
}

/* ----------------------------------------------------------- wall art view */

export function ArtPanel({ kind, variant, onClose }: { kind: RoomItem["kind"]; variant: RoomItem["variant"]; onClose: () => void }) {
  return (
    <Sheet eyebrow="On the wall" title="Look closer" onClose={onClose}>
      <div className="mx-auto w-full max-w-xs rounded-2xl border border-amber-200/25 bg-black/40 p-3">
        <FurnitureArt kind={kind} variant={variant} />
      </div>
      <p className="mt-3 text-center text-[10.5px] text-violet-200/40">
        A small thing that exists only in this room.
      </p>
    </Sheet>
  );
}

/* ------------------------------------------------------------- note editor */

export function NoteEditor({
  note,
  canEdit,
  busy,
  onClose,
  onSave,
  onDelete,
}: {
  note: RoomNote & { authorName?: string | null };
  canEdit: boolean;
  busy: boolean;
  onClose: () => void;
  onSave: (body: string, color: NoteColor) => Promise<boolean>;
  onDelete: () => void;
}) {
  const [body, setBody] = useState(note.body);
  const [color, setColor] = useState<NoteColor>(note.color);

  const dirty = body.trim() !== note.body || color !== note.color;

  return (
    <Sheet eyebrow={canEdit ? "Your note" : "Their note"} title={`@${note.authorName ?? "someone"}`} onClose={onClose}>
      <textarea
        value={body}
        onChange={(event) => setBody(event.target.value)}
        maxLength={NOTE_MAX}
        readOnly={!canEdit}
        rows={5}
        aria-label="Note text"
        className="w-full resize-none rounded-2xl border border-white/10 bg-black/35 px-3.5 py-3 text-[13px] leading-relaxed text-violet-50 focus:border-violet-300/45 focus:outline-none read-only:text-violet-100/80"
      />
      <p className="mt-1 text-right text-[9px] text-violet-200/30">
        {body.length}/{NOTE_MAX}
      </p>

      <div className="mt-2 flex items-center justify-between gap-2">
        <div className="flex gap-1.5">
          {NOTE_COLORS.map((id) => (
            <button
              key={id}
              type="button"
              disabled={!canEdit}
              aria-label={`${id} note`}
              aria-pressed={color === id}
              onClick={() => setColor(id)}
              className={cn(
                "size-6 rounded-full ring-1 ring-inset transition-transform disabled:opacity-40",
                color === id ? "scale-110 ring-white/80" : "ring-white/20",
              )}
              style={{
                background: { lilac: "#c4b5fd", rose: "#f9a8d4", mint: "#6ee7b7", amber: "#fcd34d" }[id],
              }}
            />
          ))}
        </div>

        {canEdit ? (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onDelete}
              disabled={busy}
              className="rounded-full border border-rose-400/30 bg-rose-500/10 px-3 py-1.5 text-[10.5px] text-rose-200 disabled:opacity-50"
            >
              Remove
            </button>
            <button
              type="button"
              disabled={!dirty || busy || !body.trim()}
              onClick={async () => {
                if (await onSave(body.trim(), color)) onClose();
              }}
              className="rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500 px-3.5 py-1.5 text-[10.5px] font-medium text-white disabled:opacity-40"
            >
              {busy ? "Saving…" : "Save"}
            </button>
          </div>
        ) : (
          <p className="text-[10px] text-violet-200/35">
            {new Date(note.created_at).toLocaleDateString(undefined, { day: "numeric", month: "long" })}
          </p>
        )}
      </div>
    </Sheet>
  );
}

export function RoomOverlays({
  screen,
  books,
  art,
  note,
  stats,
  canEditNote,
  busy,
  onClose,
  onSaveNote,
  onDeleteNote,
}: {
  screen: boolean;
  books: boolean;
  art: RoomItem | null;
  note: (RoomNote & { authorName?: string | null }) | null;
  stats: RoomStats;
  canEditNote: boolean;
  busy: boolean;
  onClose: () => void;
  onSaveNote: (body: string, color: NoteColor) => Promise<boolean>;
  onDeleteNote: () => void;
}) {
  return (
    <AnimatePresence>
      {screen ? <ScreenPanel stats={stats} onClose={onClose} /> : null}
      {books ? <BooksPanel onClose={onClose} /> : null}
      {art ? <ArtPanel kind={art.kind} variant={art.variant} onClose={onClose} /> : null}
      {note ? (
        <NoteEditor
          note={note}
          canEdit={canEditNote}
          busy={busy}
          onClose={onClose}
          onSave={onSaveNote}
          onDelete={onDeleteNote}
        />
      ) : null}
    </AnimatePresence>
  );
}
