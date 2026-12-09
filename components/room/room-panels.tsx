"use client";

import { useState } from "react";

import { FurnitureArt } from "@/components/room/furniture-art";
import { cn } from "@/lib/cn";
import {
  DECOR_LABELS,
  DECORS,
  FLOORS,
  FLOOR_STYLES,
  FURNITURE,
  FURNITURE_GROUPS,
  NOTE_COLORS,
  NOTE_MAX,
  ROOM_PRESETS,
  ROOM_THEMES,
  ROOM_THEME_STYLES,
  TIMES,
  WALLPAPERS,
  WALLPAPER_STYLES,
} from "@/lib/room";
import type {
  FurnitureKind,
  NoteColor,
  RoomConfig,
  RoomNote,
  WallpaperId,
  FloorId,
  RoomThemeId,
  TimeOfDay,
  DecorId,
} from "@/lib/types";

/* ------------------------------------------------------------------ chrome */

export function PanelSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2.5">
      <h3 className="font-mono text-[9px] tracking-[0.22em] text-violet-200/45 uppercase">{title}</h3>
      {children}
    </section>
  );
}

function Swatch({
  active,
  label,
  style,
  onClick,
  disabled,
}: {
  active: boolean;
  label: string;
  style: React.CSSProperties;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      className={cn(
        "group relative flex flex-col items-center gap-1.5 rounded-xl border p-1.5 transition-colors disabled:opacity-50",
        active
          ? "border-violet-300/60 bg-white/[0.07]"
          : "border-white/8 bg-white/[0.02] hover:border-violet-300/30",
      )}
    >
      <span className="block h-8 w-full rounded-lg ring-1 ring-white/10 ring-inset" style={style} />
      <span className={cn("text-[9.5px] leading-none", active ? "text-violet-50" : "text-violet-200/55")}>
        {label}
      </span>
      {active ? <span className="absolute top-1 right-1 size-1.5 rounded-full bg-violet-200" /> : null}
    </button>
  );
}

/* -------------------------------------------------------------- customize */

export function CustomizePanel({
  config,
  busy,
  onPatch,
}: {
  config: RoomConfig;
  busy: boolean;
  onPatch: (patch: Partial<Pick<RoomConfig, "wallpaper" | "floor" | "theme" | "time_of_day" | "decor">>) => void;
}) {
  return (
    <div className="space-y-5">
      <PanelSection title="Room presets">
        <div className="grid grid-cols-2 gap-2">
          {ROOM_PRESETS.map((preset) => {
            const active =
              preset.config.wallpaper === config.wallpaper &&
              preset.config.floor === config.floor &&
              preset.config.theme === config.theme &&
              preset.config.time_of_day === config.time_of_day;
            return (
              <button
                key={preset.id}
                type="button"
                disabled={busy}
                onClick={() => onPatch(preset.config)}
                className={cn(
                  "rounded-xl border p-2 text-left transition-colors disabled:opacity-50",
                  active ? "border-violet-300/55 bg-violet-500/10" : "border-white/8 hover:border-violet-300/30",
                )}
              >
                <span className="flex items-center gap-1.5">
                  <span
                    className="size-4 rounded-full ring-1 ring-white/20"
                    style={{ background: WALLPAPER_STYLES[preset.config.wallpaper].swatch }}
                  />
                  <span className="text-[10.5px] font-medium text-violet-50">{preset.name}</span>
                </span>
                <span className="mt-1 block text-[9px] leading-tight text-violet-200/45">{preset.blurb}</span>
              </button>
            );
          })}
        </div>
      </PanelSection>

      <PanelSection title="Wallpaper">
        <div className="grid grid-cols-3 gap-1.5">
          {WALLPAPERS.map((id) => (
            <Swatch
              key={id}
              label={WALLPAPER_STYLES[id].label}
              active={config.wallpaper === id}
              style={{ backgroundImage: WALLPAPER_STYLES[id].swatch }}
              disabled={busy}
              onClick={() => onPatch({ wallpaper: id as WallpaperId })}
            />
          ))}
        </div>
      </PanelSection>

      <PanelSection title="Floor">
        <div className="grid grid-cols-4 gap-1.5">
          {FLOORS.map((id) => (
            <Swatch
              key={id}
              label={FLOOR_STYLES[id].label}
              active={config.floor === id}
              style={{ background: FLOOR_STYLES[id].swatch }}
              disabled={busy}
              onClick={() => onPatch({ floor: id as FloorId })}
            />
          ))}
        </div>
      </PanelSection>

      <PanelSection title="Light">
        <div className="grid grid-cols-4 gap-1.5">
          {ROOM_THEMES.map((id) => (
            <Swatch
              key={id}
              label={ROOM_THEME_STYLES[id].label.split(" ")[0]}
              active={config.theme === id}
              style={{ background: `radial-gradient(circle at 50% 30%, ${ROOM_THEME_STYLES[id].glow}, #120c24 78%)` }}
              disabled={busy}
              onClick={() => onPatch({ theme: id as RoomThemeId })}
            />
          ))}
        </div>
      </PanelSection>

      <PanelSection title="Atmosphere">
        <div className="grid grid-cols-2 gap-1.5">
          {TIMES.map((id) => (
            <button
              key={id}
              type="button"
              disabled={busy}
              onClick={() => onPatch({ time_of_day: id as TimeOfDay })}
              aria-pressed={config.time_of_day === id}
              className={cn(
                "rounded-xl border px-2 py-2 text-[10.5px] transition-colors disabled:opacity-50",
                config.time_of_day === id
                  ? "border-violet-300/55 bg-violet-500/10 text-violet-50"
                  : "border-white/8 text-violet-200/55 hover:border-violet-300/30",
              )}
            >
              {id === "day" ? "☀ Day" : "☾ Night"}
            </button>
          ))}
        </div>
      </PanelSection>

      <PanelSection title="Decoration">
        <div className="flex flex-wrap gap-1.5">
          {DECORS.map((id) => (
            <button
              key={id}
              type="button"
              disabled={busy}
              onClick={() => onPatch({ decor: id as DecorId })}
              aria-pressed={config.decor === id}
              className={cn(
                "rounded-full border px-2.5 py-1 text-[10px] transition-colors disabled:opacity-50",
                config.decor === id
                  ? "border-violet-300/55 bg-violet-500/15 text-violet-50"
                  : "border-white/8 text-violet-200/55 hover:border-violet-300/30",
              )}
            >
              {DECOR_LABELS[id]}
            </button>
          ))}
        </div>
      </PanelSection>
    </div>
  );
}

/* --------------------------------------------------------------- furniture */

export function FurniturePanel({
  onPick,
  disabled,
}: {
  onPick: (kind: FurnitureKind) => void;
  disabled?: boolean;
}) {
  const [group, setGroup] = useState(FURNITURE_GROUPS[0].id);
  const active = FURNITURE_GROUPS.find((item) => item.id === group) ?? FURNITURE_GROUPS[0];

  return (
    <div className="space-y-3">
      <div className="flex gap-1.5">
        {FURNITURE_GROUPS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setGroup(item.id)}
            className={cn(
              "rounded-full px-2.5 py-1 text-[10px] transition-colors",
              item.id === group
                ? "bg-violet-500/25 text-violet-50"
                : "text-violet-200/50 hover:bg-white/[0.05]",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-1.5">
        {active.kinds.map((kind) => (
          <button
            key={kind}
            type="button"
            disabled={disabled}
            onClick={() => onPick(kind)}
            className="group flex flex-col items-center gap-1 rounded-xl border border-white/8 bg-white/[0.02] p-2 transition-colors hover:border-violet-300/35 hover:bg-white/[0.05] disabled:opacity-50"
          >
            <span className="grid h-11 w-11 place-items-end">
              <FurnitureArt kind={kind} variant="default" preview />
            </span>
            <span className="text-[9.5px] text-violet-200/65 group-hover:text-violet-50">
              {FURNITURE[kind].label}
            </span>
          </button>
        ))}
      </div>

      <p className="text-[10px] leading-relaxed text-violet-200/35">
        Pick an object, then tap the room where it should stand. Drag anything to move it.
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------- notes */

export function NotesPanel({
  notes,
  meId,
  busy,
  onCreate,
  onFocus,
  onDelete,
}: {
  notes: (RoomNote & { authorName?: string | null })[];
  meId: string;
  busy: boolean;
  onCreate: (body: string, color: NoteColor) => Promise<boolean>;
  onFocus: (note: RoomNote) => void;
  onDelete: (note: RoomNote) => void;
}) {
  const [body, setBody] = useState("");
  const [color, setColor] = useState<NoteColor>("lilac");
  const [saving, setSaving] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!body.trim() || saving) return;
    setSaving(true);
    const ok = await onCreate(body.trim(), color);
    setSaving(false);
    if (ok) setBody("");
  };

  return (
    <div className="space-y-4">
      <form onSubmit={submit} className="space-y-2">
        <textarea
          value={body}
          onChange={(event) => setBody(event.target.value)}
          maxLength={NOTE_MAX}
          rows={3}
          placeholder="Leave a note in the room…"
          aria-label="New note"
          className="w-full resize-none rounded-xl border border-white/10 bg-black/35 px-3 py-2 text-[12.5px] text-violet-50 placeholder:text-violet-200/30 focus:border-violet-300/45 focus:outline-none"
        />
        <div className="flex items-center justify-between gap-2">
          <div className="flex gap-1.5">
            {NOTE_COLORS.map((id) => (
              <button
                key={id}
                type="button"
                aria-label={`${id} note`}
                aria-pressed={color === id}
                onClick={() => setColor(id)}
                className={cn(
                  "size-5 rounded-full ring-1 ring-inset transition-transform",
                  color === id ? "scale-110 ring-white/80" : "ring-white/20",
                )}
                style={{
                  background: {
                    lilac: "#c4b5fd",
                    rose: "#f9a8d4",
                    mint: "#6ee7b7",
                    amber: "#fcd34d",
                  }[id],
                }}
              />
            ))}
          </div>
          <button
            type="submit"
            disabled={!body.trim() || saving || busy}
            className="rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500 px-3 py-1.5 text-[10.5px] font-medium text-white disabled:opacity-40"
          >
            {saving ? "Sticking…" : "Stick it"}
          </button>
        </div>
      </form>

      <div className="space-y-1.5">
        {notes.length === 0 ? (
          <p className="rounded-xl border border-dashed border-white/10 px-3 py-3 text-[10.5px] text-violet-200/35">
            No notes yet. The first one stays here for both of you.
          </p>
        ) : (
          notes.map((note) => (
            <div
              key={note.id}
              className="flex items-start gap-2 rounded-xl border border-white/8 bg-white/[0.02] p-2"
            >
              <button type="button" onClick={() => onFocus(note)} className="min-w-0 flex-1 text-left">
                <p className="line-clamp-2 text-[11px] leading-snug text-violet-50">{note.body}</p>
                <p className="mt-0.5 text-[9px] text-violet-200/35">
                  @{note.authorName ?? "someone"} ·{" "}
                  {new Date(note.created_at).toLocaleDateString(undefined, { day: "numeric", month: "short" })}
                </p>
              </button>
              {note.created_by === meId ? (
                <button
                  type="button"
                  onClick={() => onDelete(note)}
                  aria-label="Delete note"
                  className="rounded-full p-1 text-violet-200/35 hover:bg-rose-500/15 hover:text-rose-200"
                >
                  <svg viewBox="0 0 24 24" className="size-3" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                    <path d="m6 6 12 12M18 6 6 18" strokeLinecap="round" />
                  </svg>
                </button>
              ) : null}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
