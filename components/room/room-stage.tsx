"use client";

import { memo, useCallback, useRef, useState } from "react";
import type { CSSProperties, PointerEvent as ReactPointerEvent } from "react";

import { FurnitureArt } from "@/components/room/furniture-art";
import { cn } from "@/lib/cn";
import {
  clampNote,
  clampPlacement,
  depthScale,
  FLOOR_STYLES,
  FURNITURE,
  itemZIndex,
  ROOM_THEME_STYLES,
  WALLPAPER_STYLES,
} from "@/lib/room";
import type { MemberView, RoomConfig, RoomItem, RoomNote } from "@/lib/types";

/* ------------------------------------------------------------------ pieces */

function RoomWindow({ night }: { night: boolean }) {
  return (
    <div
      className="pointer-events-none absolute overflow-hidden rounded-t-[42%] border border-white/15"
      style={{
        left: "72%",
        top: "9%",
        width: "19%",
        height: "26%",
        background: night
          ? "linear-gradient(180deg,#0e1436 0%,#1b2350 62%,#2a2a52 100%)"
          : "linear-gradient(180deg,#bfe4ff 0%,#e7d7f7 58%,#ffd9b8 100%)",
        boxShadow: "inset 0 0 24px rgba(0,0,0,0.45), 0 0 0 4px rgba(255,255,255,0.05)",
      }}
    >
      {night ? (
        <>
          <span className="absolute top-[16%] right-[18%] size-[22%] rounded-full bg-[#f6f1d8] shadow-[0_0_18px_rgba(246,241,216,0.65)]" />
          {[
            ["14%", "22%", "3px"],
            ["32%", "44%", "2px"],
            ["58%", "18%", "2px"],
            ["72%", "58%", "3px"],
            ["22%", "68%", "2px"],
            ["48%", "76%", "2px"],
          ].map(([left, top, size], index) => (
            <span
              key={index}
              className="absolute rounded-full bg-white/80"
              style={{ left, top, width: size, height: size }}
            />
          ))}
        </>
      ) : (
        <>
          <span className="absolute top-[14%] left-[16%] size-[26%] rounded-full bg-[#fff3c4] shadow-[0_0_22px_rgba(255,243,196,0.9)]" />
          <span className="absolute bottom-0 left-[10%] h-[26%] w-[46%] rounded-t-full bg-white/45" />
          <span className="absolute right-[16%] bottom-0 h-[18%] w-[34%] rounded-t-full bg-white/35" />
        </>
      )}
      <span className="absolute inset-y-0 left-1/2 w-[2px] -translate-x-1/2 bg-white/25" />
      <span className="absolute inset-x-0 top-1/2 h-[2px] -translate-y-1/2 bg-white/20" />
    </div>
  );
}

function RoomDecor({ decor, accent }: { decor: RoomConfig["decor"]; accent: string }) {
  if (decor === "none") return null;

  if (decor === "fairy_lights") {
    // Bulbs are plain CSS dots: a stretched SVG would make them oval.
    return (
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[15%]">
        <span className="absolute inset-x-0 top-[26%] h-px bg-white/15" />
        {Array.from({ length: 15 }).map((_, index) => {
          const t = index / 14;
          const left = 3 + t * 94;
          const top = 24 + Math.sin(t * Math.PI * 1.7) * 12;
          const bulb = index % 3 === 0 ? accent : "#fde68a";
          return (
            <span key={index} className="absolute" style={{ left: `${left}%`, top: `${top}%` }}>
              <span className="absolute -top-2 left-1/2 h-2 w-px -translate-x-1/2 bg-white/20" />
              <span
                className="room-twinkle absolute size-[5px] -translate-x-1/2 rounded-full"
                style={{
                  background: bulb,
                  boxShadow: `0 0 8px 2px ${bulb}80`,
                  animationDelay: `${index * 0.2}s`,
                }}
              />
            </span>
          );
        })}
      </div>
    );
  }

  if (decor === "garland") {
    return (
      <div className="pointer-events-none absolute inset-x-0 top-0 flex justify-around px-[4%]">
        {Array.from({ length: 9 }).map((_, index) => (
          <span
            key={index}
            className="room-bunting block h-[10px] w-[14px] rounded-b-[3px]"
            style={{
              background: ["#f472b6", "#c4b5fd", "#fcd34d", "#6ee7b7"][index % 4],
              transformOrigin: "top center",
              animationDelay: `${index * 0.3}s`,
            }}
          />
        ))}
      </div>
    );
  }

  if (decor === "stars") {
    return (
      <div className="pointer-events-none absolute inset-0">
        {[
          ["8%", "12%"],
          ["18%", "26%"],
          ["29%", "10%"],
          ["41%", "22%"],
          ["58%", "9%"],
          ["66%", "28%"],
          ["82%", "16%"],
          ["91%", "30%"],
          ["48%", "32%"],
        ].map(([left, top], index) => (
          <span
            key={index}
            className="room-twinkle absolute text-[10px]"
            style={{ left, top, color: accent, animationDelay: `${index * 0.4}s` }}
            aria-hidden
          >
            ✦
          </span>
        ))}
      </div>
    );
  }

  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 h-[30%]">
      {[["6%", "8%"], ["88%", "14%"], ["15%", "2%"], ["78%", "2%"]].map(([left, top], index) => (
        <span
          key={index}
          className="room-sway absolute"
          style={{ left, top, animationDelay: `${index * 0.7}s` }}
          aria-hidden
        >
          <svg width="26" height="46" viewBox="0 0 26 46" fill="none">
            <path d="M13 0v16" stroke="rgba(255,255,255,0.2)" strokeWidth="0.8" />
            <path d="M13 14c-7 2-9 10-8 16 4-6 6-9 8-10Z" fill="#34d399" opacity="0.7" />
            <path d="M13 12c7 3 9 11 7 18-3-7-5-10-7-11Z" fill="#10b981" opacity="0.6" />
          </svg>
        </span>
      ))}
    </div>
  );
}

function NameTag({ name, online, me }: { name: string; online: boolean; me?: boolean }) {
  return (
    <span
      className={cn(
        "pointer-events-none absolute -top-6 left-1/2 flex -translate-x-1/2 -translate-y-full items-center gap-1 rounded-full border px-1.5 py-[1px] text-[8px] whitespace-nowrap backdrop-blur-sm sm:text-[9px]",
        me
          ? "border-violet-300/35 bg-violet-500/25 text-violet-50"
          : "border-white/15 bg-black/45 text-white/85",
      )}
    >
      <span className={cn("size-1 rounded-full", online ? "bg-emerald-400" : "bg-white/35")} />
      {name}
    </span>
  );
}

export function RoomAvatar({
  name,
  x,
  y,
  me,
  online,
  tone,
}: {
  name: string;
  x: number;
  y: number;
  me?: boolean;
  online: boolean;
  tone: "violet" | "rose";
}) {
  const body = tone === "violet" ? "#a78bfa" : "#fb7185";
  const bodyDeep = tone === "violet" ? "#7c3aed" : "#e11d48";
  return (
    <div
      className="pointer-events-none absolute transition-[left,top] duration-700 ease-out"
      style={{ left: `${x * 100}%`, top: `${y * 100}%`, zIndex: 320 }}
    >
      <div className="relative -translate-x-1/2 -translate-y-full">
        <NameTag name={name} online={online} me={me} />
        <div className={cn("room-idle", !online && "opacity-45")}>
          <svg width="34" height="46" viewBox="0 0 34 46" fill="none" aria-hidden>
            <ellipse cx="17" cy="44" rx="9" ry="2" fill="rgba(0,0,0,0.35)" />
            <path d="M12 40h3v4h-3zM19 40h3v4h-3z" fill="#2b2438" />
            <path d="M9 22c0-5 3.6-8 8-8s8 3 8 8v14a4 4 0 0 1-4 4H13a4 4 0 0 1-4-4Z" fill={bodyDeep} />
            <path d="M11 23c0-4 2.7-6.5 6-6.5s6 2.5 6 6.5v10c0 2-1.5 3.5-3.5 3.5h-5c-2 0-3.5-1.5-3.5-3.5Z" fill={body} />
            <circle cx="17" cy="12.5" r="6" fill="#f3d9c6" />
            <path d="M10.6 12.5a6.4 6.4 0 0 1 12.8-1.2c-2.2.6-4 .2-5.4-.9-1.6 1.4-4.4 2-7.4 2.1Z" fill="#3b2a45" />
            <circle cx="14.8" cy="13" r="0.8" fill="#2b2438" />
            <circle cx="19.2" cy="13" r="0.8" fill="#2b2438" />
            <path d="M15.6 15.6c.8.6 2 .6 2.8 0" stroke="#2b2438" strokeWidth="0.7" strokeLinecap="round" />
            <path d="M9.5 24c-1.6 3-1.4 6 0 8M24.5 24c1.6 3 1.4 6 0 8" stroke={bodyDeep} strokeWidth="2.2" strokeLinecap="round" />
          </svg>
        </div>
        {(me || online) && (
          <span className="absolute -bottom-1 left-1/2 size-[7px] -translate-x-1/2 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.9)]" />
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------- item view */

const ANCHORS: Record<string, string> = {
  floor: "translate(-50%, -100%)",
  wall: "translate(-50%, -50%)",
  rug: "translate(-50%, -50%)",
};

const ItemView = memo(function ItemView({
  item,
  editable,
  selected,
  stageRef,
  onSelect,
  onMove,
}: {
  item: RoomItem;
  editable: boolean;
  selected: boolean;
  stageRef: React.RefObject<HTMLDivElement | null>;
  onSelect: (item: RoomItem) => void;
  onMove: (item: RoomItem, x: number, y: number) => void;
}) {
  const nodeRef = useRef<HTMLDivElement | null>(null);
  const scaleRef = useRef<HTMLDivElement | null>(null);
  const drag = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    rect: DOMRect;
    moved: boolean;
  } | null>(null);
  const [moving, setMoving] = useState(false);

  const group = FURNITURE[item.kind].group;
  const def = FURNITURE[item.kind];

  const applyPoint = (x: number, y: number) => {
    const node = nodeRef.current;
    if (!node) return;
    node.style.left = `${x * 100}%`;
    node.style.top = `${y * 100}%`;
    node.style.zIndex = String(itemZIndex({ kind: item.kind, y, z: item.z }));
    if (scaleRef.current) scaleRef.current.style.transform = `scale(${depthScale(y)})`;
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    onSelect(item);
    if (!editable || event.button !== 0) return;
    const node = nodeRef.current;
    const rect = stageRef.current?.getBoundingClientRect();
    if (!node || !rect) return;

    event.stopPropagation();
    node.setPointerCapture(event.pointerId);
    drag.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: item.x,
      originY: item.y,
      rect,
      moved: false,
    };
    setMoving(true);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const state = drag.current;
    if (!state || state.pointerId !== event.pointerId) return;
    const dx = (event.clientX - state.startX) / state.rect.width;
    const dy = (event.clientY - state.startY) / state.rect.height;
    if (!state.moved && Math.abs(dx) + Math.abs(dy) < 0.004) return;
    state.moved = true;
    const point = clampPlacement(item.kind, state.originX + dx, state.originY + dy);
    applyPoint(point.x, point.y);
  };

  const finish = (event: ReactPointerEvent<HTMLDivElement>) => {
    const state = drag.current;
    if (!state) return;
    drag.current = null;
    setMoving(false);
    nodeRef.current?.releasePointerCapture?.(event.pointerId);
    if (!state.moved) return;

    const node = nodeRef.current;
    if (!node) return;
    const x = Number.parseFloat(node.style.left) / 100;
    const y = Number.parseFloat(node.style.top) / 100;
    const point = clampPlacement(item.kind, x, y);
    applyPoint(point.x, point.y);
    onMove(item, point.x, point.y);
  };

  const lit = item.state?.on === true && (item.kind === "lamp" || item.kind === "computer");

  return (
    <div
      ref={nodeRef}
      data-room-node={item.id}
      className={cn(
        "absolute touch-none select-none",
        // In view mode the art never swallows a click: the room, the notes and the
        // interaction targets below handle taps themselves.
        editable ? "cursor-grab active:cursor-grabbing" : "pointer-events-none",
      )}
      style={{
        left: `${item.x * 100}%`,
        top: `${item.y * 100}%`,
        width: `${def.width}%`,
        zIndex: itemZIndex(item),
        transform: ANCHORS[group],
      }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={finish}
      onPointerCancel={finish}
      title={!editable ? def.hint : undefined}
    >
      <div
        ref={scaleRef}
        style={{
          transform: `scale(${depthScale(item.y)})`,
          transformOrigin: group === "wall" ? "center center" : "bottom center",
        }}
      >
        <div
          className={cn(
            "relative rounded-xl transition-[filter,outline-color]",
            selected && "outline outline-2 outline-offset-4 outline-violet-300/70",
            moving && "brightness-110 drop-shadow-[0_12px_18px_rgba(0,0,0,0.55)]",
            !editable && def.interactive && "hover:brightness-110",
          )}
          style={{ transform: `rotate(${item.rotation}deg)${item.flip ? " scaleX(-1)" : ""}` }}
        >
          {lit && item.kind === "lamp" ? (
            <span
              className="pointer-events-none absolute -inset-[70%] -z-10 rounded-full"
              style={{
                background:
                  "radial-gradient(circle, rgba(253,224,150,0.35) 0%, rgba(253,224,150,0.12) 42%, transparent 70%)",
                animation: "room-flicker 6s ease-in-out infinite",
              }}
            />
          ) : null}
          <FurnitureArt kind={item.kind} variant={item.variant} on={item.state?.on} />
        </div>
      </div>

      {selected && editable ? (
        <span className="pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 -translate-y-full rounded-full bg-violet-500/90 px-2 py-0.5 text-[9px] whitespace-nowrap text-white shadow">
          {def.label}
        </span>
      ) : null}
    </div>
  );
});

/* --------------------------------------------------------------- note card */

export const RoomNoteCard = memo(function RoomNoteCard({
  note,
  editable,
  selected,
  stageRef,
  onSelect,
  onMove,
}: {
  note: NoteWithAuthor;
  editable: boolean;
  selected: boolean;
  stageRef: React.RefObject<HTMLDivElement | null>;
  onSelect: (note: RoomNote) => void;
  onMove: (note: RoomNote, x: number, y: number) => void;
}) {
  const nodeRef = useRef<HTMLDivElement | null>(null);
  const drag = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    rect: DOMRect;
    moved: boolean;
  } | null>(null);

  const COLORS: Record<RoomNote["color"], { bg: string; ink: string; pin: string }> = {
    lilac: { bg: "linear-gradient(160deg,#ddd0ff,#bda6ff)", ink: "#2a2140", pin: "#7c3aed" },
    rose: { bg: "linear-gradient(160deg,#ffd9e6,#ffb6cd)", ink: "#3a1e2a", pin: "#db2777" },
    mint: { bg: "linear-gradient(160deg,#cff7e6,#a5eccf)", ink: "#12312a", pin: "#059669" },
    amber: { bg: "linear-gradient(160deg,#ffeec4,#ffd88a)", ink: "#3a2a12", pin: "#d97706" },
  };
  const tone = COLORS[note.color];

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    onSelect(note);
    if (!editable || event.button !== 0) return;
    const node = nodeRef.current;
    const rect = stageRef.current?.getBoundingClientRect();
    if (!node || !rect) return;
    event.stopPropagation();
    node.setPointerCapture(event.pointerId);
    drag.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: note.x,
      originY: note.y,
      rect,
      moved: false,
    };
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const state = drag.current;
    if (!state || state.pointerId !== event.pointerId) return;
    const dx = (event.clientX - state.startX) / state.rect.width;
    const dy = (event.clientY - state.startY) / state.rect.height;
    if (!state.moved && Math.abs(dx) + Math.abs(dy) < 0.004) return;
    state.moved = true;
    const point = clampNote(state.originX + dx, state.originY + dy);
    if (nodeRef.current) {
      nodeRef.current.style.left = `${point.x * 100}%`;
      nodeRef.current.style.top = `${point.y * 100}%`;
    }
  };

  const finish = (event: ReactPointerEvent<HTMLDivElement>) => {
    const state = drag.current;
    if (!state) return;
    drag.current = null;
    nodeRef.current?.releasePointerCapture?.(event.pointerId);
    if (!state.moved || !nodeRef.current) return;
    const x = Number.parseFloat(nodeRef.current.style.left) / 100;
    const y = Number.parseFloat(nodeRef.current.style.top) / 100;
    const point = clampNote(x, y);
    onMove(note, point.x, point.y);
  };

  return (
    <div
      ref={nodeRef}
      className={cn("absolute z-[280] w-[15%] min-w-[84px] touch-none select-none sm:min-w-[104px]", editable ? "cursor-grab active:cursor-grabbing" : "cursor-pointer")}
      style={{ left: `${note.x * 100}%`, top: `${note.y * 100}%`, transform: "translate(-50%, -50%)" }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={finish}
      onPointerCancel={finish}
    >
      <div
        className={cn(
          "room-note relative rounded-[10px] px-2 pt-3.5 pb-2 shadow-[0_10px_20px_-10px_rgba(0,0,0,0.9)] transition-transform",
          selected && editable && "ring-2 ring-white/70",
        )}
        style={{ background: tone.bg, color: tone.ink }}
      >
        <span
          className="absolute top-1.5 left-1/2 size-1.5 -translate-x-1/2 rounded-full"
          style={{ background: tone.pin, boxShadow: `0 0 6px ${tone.pin}` }}
        />
        <p className="line-clamp-4 text-[9px] leading-[1.28] break-words sm:text-[10.5px]">{note.body}</p>
        <p className="mt-1 truncate text-[7px] opacity-55 sm:text-[8px]">@{note.authorName ?? "note"}</p>
      </div>
    </div>
  );
});

/** Notes are stored with creator ids; the stage receives a display name map. */
export type NoteWithAuthor = RoomNote & { authorName?: string | null };

/* -------------------------------------------------------------- room stage */

export type RoomStageProps = {
  config: RoomConfig;
  items: RoomItem[];
  notes: NoteWithAuthor[];
  me: MemberView;
  partner: MemberView | null;
  partnerOnline: boolean;
  mode: "view" | "edit";
  selectedId: string | null;
  selectedNoteId: string | null;
  placing: RoomItem["kind"] | null;
  avatar: { x: number; y: number };
  partnerAvatar: { x: number; y: number } | null;
  onSelectItem: (item: RoomItem) => void;
  onSelectNote: (note: RoomNote) => void;
  onPlace: (x: number, y: number) => void;
  onMoveItem: (item: RoomItem, x: number, y: number) => void;
  onMoveNote: (note: RoomNote, x: number, y: number) => void;
  onInteract: (item: RoomItem) => void;
  onMoveAvatar: (x: number, y: number) => void;
  onClearSelection: () => void;
};

export function RoomStage({
  config,
  items,
  notes,
  me,
  partner,
  partnerOnline,
  mode,
  selectedId,
  selectedNoteId,
  placing,
  avatar,
  partnerAvatar,
  onSelectItem,
  onSelectNote,
  onPlace,
  onMoveItem,
  onMoveNote,
  onInteract,
  onMoveAvatar,
  onClearSelection,
}: RoomStageProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [ghost, setGhost] = useState<{ x: number; y: number } | null>(null);

  const theme = ROOM_THEME_STYLES[config.theme];
  const wallpaper = WALLPAPER_STYLES[config.wallpaper];
  const floor = FLOOR_STYLES[config.floor];
  const night = config.time_of_day === "night";

  const pointFromEvent = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return null;
    return {
      x: Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)),
    };
  }, []);

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!placing) return;
    const point = pointFromEvent(event);
    if (!point) return;
    const clamped = clampPlacement(placing, point.x, point.y);
    setGhost(clamped);
  };

  const handleClick = (event: ReactPointerEvent<HTMLDivElement>) => {
    // Only clicks on empty room parts reach this handler (items stop propagation).
    const point = pointFromEvent(event);
    if (!point) return;

    if (placing) {
      onPlace(point.x, point.y);
      setGhost(null);
      return;
    }

    onClearSelection();
    if (mode === "view" && point.y > 0.42) onMoveAvatar(point.x, Math.min(0.94, point.y));
  };

  const sortedItems = [...items].sort((a, b) => itemZIndex(a) - itemZIndex(b));

  return (
    <div
      ref={stageRef}
      className={cn(
        "room-stage relative w-full touch-none overflow-hidden rounded-[26px] border border-violet-300/15 bg-[#0a0717] select-none",
        placing && "cursor-copy",
      )}
      style={
        {
          aspectRatio: "16 / 10",
          boxShadow: `inset 0 0 70px rgba(0,0,0,0.6), 0 26px 60px -34px ${theme.glow}`,
          ["--room-glow" as string]: theme.glow,
        } as CSSProperties
      }
      onPointerMove={handlePointerMove}
      onPointerLeave={() => setGhost(null)}
      onClick={handleClick}
      role="application"
      aria-label="Our Room"
    >
      {/* wall */}
      <div className="absolute inset-0" style={wallpaper.wall} />
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(60% 46% at 50% 8%, ${night ? "rgba(255,255,255,0.06)" : "rgba(255,240,214,0.22)"}, transparent 70%), linear-gradient(180deg, rgba(0,0,0,0.28), transparent 30%, rgba(0,0,0,0.35))`,
        }}
      />

      <RoomWindow night={night} />
      <RoomDecor decor={config.decor} accent={theme.accent} />

      {/* doorway */}
      <div
        className="pointer-events-none absolute overflow-hidden rounded-t-[10px]"
        style={{
          left: "3%",
          top: "20%",
          width: "10%",
          height: "24%",
          background: "linear-gradient(180deg,#191228,#0d0918)",
          boxShadow: "0 0 0 2px rgba(255,255,255,0.07), inset 0 0 18px rgba(0,0,0,0.8)",
        }}
      >
        <span className="absolute top-1/2 right-[10%] size-[3px] rounded-full bg-white/40" />
      </div>

      {/* floor */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[58%]"
        style={{ clipPath: "polygon(7% 0, 93% 0, 100% 100%, 0 100%)", ...floor.floor }}
      />
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[58%]"
        style={{
          clipPath: "polygon(7% 0, 93% 0, 100% 100%, 0 100%)",
          background: `linear-gradient(180deg, rgba(0,0,0,0.45), transparent 40%), radial-gradient(60% 70% at 50% 90%, ${theme.tint}, transparent 70%)`,
        }}
      />
      <div
        className="pointer-events-none absolute h-[3px]"
        style={{ left: "7%", right: "7%", top: "41.8%", background: "linear-gradient(90deg,transparent,rgba(255,255,255,0.22),transparent)" }}
      />

      {/* room light */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(50% 42% at 50% 48%, ${night ? theme.glow.replace(/0?\.\d+\)$/, "0.16)") : "rgba(255,236,200,0.2)"}, transparent 72%)`,
          mixBlendMode: "screen",
        }}
      />

      {sortedItems.map((item) => (
        <ItemView
          key={item.id}
          item={item}
          editable={mode === "edit"}
          selected={selectedId === item.id}
          stageRef={stageRef}
          onSelect={onSelectItem}
          onMove={onMoveItem}
        />
      ))}

      {notes.map((note) => (
        <RoomNoteCard
          key={note.id}
          note={note}
          editable={mode === "edit"}
          selected={selectedNoteId === note.id}
          stageRef={stageRef}
          onSelect={onSelectNote}
          onMove={onMoveNote}
        />
      ))}

      {partner ? (
        <RoomAvatar
          name={partner.username ?? "your person"}
          x={partnerAvatar?.x ?? 0.64}
          y={partnerAvatar?.y ?? 0.9}
          online={partnerOnline}
          tone="rose"
        />
      ) : null}
      <RoomAvatar name={me.username ?? "you"} x={avatar.x} y={avatar.y} online me tone="violet" />

      {/* click targets for interactive objects in view mode */}
      {mode === "view"
        ? sortedItems
            .filter((item) => FURNITURE[item.kind].interactive)
            .map((item) => (
              <button
                key={`hit-${item.id}`}
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  onInteract(item);
                }}
                className="absolute cursor-pointer rounded-2xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-300/80"
                style={{
                  left: `${item.x * 100}%`,
                  top: `${item.y * 100}%`,
                  width: `${FURNITURE[item.kind].width}%`,
                  // Same depth order as the art, so a nearer object still sits in front.
                  zIndex: itemZIndex(item) + 1,
                  height: `${FURNITURE[item.kind].width * FURNITURE[item.kind].aspect}%`,
                  transform:
                    FURNITURE[item.kind].group === "wall" ? "translate(-50%, -50%)" : "translate(-50%, -100%)",
                }}
                aria-label={`${FURNITURE[item.kind].label}: ${FURNITURE[item.kind].hint}`}
                title={FURNITURE[item.kind].hint}
              />
            ))
        : null}

      {placing && ghost ? (
        <div
          className="pointer-events-none absolute opacity-80"
          style={{
            left: `${ghost.x * 100}%`,
            top: `${ghost.y * 100}%`,
            width: `${FURNITURE[placing].width}%`,
            zIndex: 300,
            transform:
              FURNITURE[placing].group === "wall" ? "translate(-50%, -50%)" : "translate(-50%, -100%)",
          }}
        >
          <div className="rounded-xl outline-2 outline-dashed outline-violet-300/70 outline-offset-4">
            <FurnitureArt kind={placing} variant="default" />
          </div>
        </div>
      ) : null}

      {placing ? (
        <div className="pointer-events-none absolute inset-x-0 top-3 flex justify-center">
          <span className="rounded-full border border-violet-300/25 bg-black/65 px-3 py-1 text-[10px] text-violet-100 backdrop-blur">
            {ghost ? "Tap or click to place · Esc to cancel" : "Move over the room to place"}
          </span>
        </div>
      ) : null}

      {/* dust motes */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {Array.from({ length: 7 }).map((_, index) => (
          <span
            key={index}
            className="room-mote absolute size-[3px] rounded-full bg-white/40"
            style={{
              left: `${12 + index * 12}%`,
              top: `${40 + (index % 4) * 12}%`,
              animationDelay: `${index * 1.6}s`,
              animationDuration: `${14 + index * 2}s`,
            }}
          />
        ))}
      </div>
    </div>
  );
}
