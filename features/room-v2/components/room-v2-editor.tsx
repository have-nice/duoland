"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  loadCharacterStatesAction,
  loadRoomV2Action,
  saveCharacterStateAction,
  saveRoomV2Action,
} from "@/features/room-v2/actions";
import { PACKS } from "@/features/room-v2/assets/catalogue";
import { RoomV2Canvas } from "@/features/room-v2/components/room-v2-canvas";
import { RoomV2Panel } from "@/features/room-v2/components/room-v2-panel";
import { GRID_SIZE, clamp } from "@/features/room-v2/engine/iso";
import type { CharacterPosition, DropCell, RoomV2Handle } from "@/features/room-v2/engine/pixi-app";
import {
  fromDbFacing,
  type CharacterState,
  type Facing,
} from "@/features/room-v2/state/room-v2-characters";
import { RoomV2Live, type LiveStatus, type PartnerSnapshot } from "@/features/room-v2/state/room-v2-live";
import {
  canFlip,
  canRotate,
  diffOps,
  footprintOf,
  isPlacementLegal,
  newItem,
  nextRotation,
  opsCount,
  rowsToItems,
  type PlacedItem,
  type RoomV2Row,
  type Rotation,
} from "@/features/room-v2/state/room-v2-model";

type Props = {
  spaceId: string;
  initialRows: RoomV2Row[];
  selfId: string;
  self: CharacterState;
  partner: CharacterState | null;
};

type SaveState = "idle" | "saving" | "saved" | "error";

/** Snapshots kept for undo. */
const HISTORY_LIMIT = 40;
/** A drag settles before it saves, so one drag is one write. */
const SAVE_DELAY = 700;
/** Walking stores a place at most this often, plus once on arrival. */
const STEP_SAVE_MS = 1000;
/** The partner caption refreshes at most this often. */
const CAPTION_MS = 900;

const CHIP: Record<SaveState, string> = {
  idle: "View only",
  saving: "Saving…",
  saved: "Saved",
  error: "Not saved",
};

export function RoomV2Editor({ spaceId, initialRows, selfId, self, partner }: Props) {
  const [items, setItems] = useState<PlacedItem[]>(() => rowsToItems(initialRows));
  const [baseline, setBaseline] = useState<PlacedItem[]>(() => rowsToItems(initialRows));
  const [selection, setSelection] = useState<string | null>(null);
  const [decorate, setDecorate] = useState(false);
  const [panelOpen, setPanelOpen] = useState(true);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [error, setError] = useState<string | null>(null);
  const [historyDepth, setHistoryDepth] = useState({ past: 0, future: 0 });
  const [liveStatus, setLiveStatus] = useState<LiveStatus>("connecting");
  const [partnerPlace, setPartnerPlace] = useState<{ x: number; y: number; facing: Facing } | null>(
    partner ? { x: partner.x, y: partner.y, facing: partner.facing } : null,
  );

  const handleRef = useRef<RoomV2Handle | null>(null);
  const itemsRef = useRef(items);
  const baselineRef = useRef(baseline);
  const selectionRef = useRef(selection);
  const pastRef = useRef<PlacedItem[][]>([]);
  const futureRef = useRef<PlacedItem[][]>([]);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const savingRef = useRef(false);
  const queuedRef = useRef(false);
  const counterRef = useRef(0);
  const saveRef = useRef<() => Promise<void>>(async () => {});

  // Characters: the engine owns the smooth walking, React owns the a11y text
  // and the database writes.
  const selfPosRef = useRef({
    x: self.x,
    y: self.y,
    facing: self.facing,
    walking: false,
    revision: self.revision,
    spriteKey: self.spriteKey,
    palette: self.palette,
  });
  const lastStepSaveRef = useRef(0);
  const charSavingRef = useRef(false);
  const charQueuedRef = useRef(false);
  const liveRef = useRef<RoomV2Live | null>(null);
  const partnerSeenRef = useRef(false);
  const captionAtRef = useRef(0);

  useEffect(() => {
    itemsRef.current = items;
  }, [items]);
  useEffect(() => {
    baselineRef.current = baseline;
  }, [baseline]);
  useEffect(() => {
    selectionRef.current = selection;
  }, [selection]);

  const syncHistory = useCallback(() => {
    setHistoryDepth({ past: pastRef.current.length, future: futureRef.current.length });
  }, []);

  /* ------------------------------------------------------------ characters */

  // A ref breaks the self-reference (a queued arrival calls the same function),
  // which the React compiler cannot memoize directly.
  const saveOwnCharacterRef = useRef<() => Promise<void>>(async () => {});

  const saveOwnCharacter = useCallback(async () => {
    if (charSavingRef.current) {
      charQueuedRef.current = true;
      return;
    }
    const position = selfPosRef.current;
    charSavingRef.current = true;
    lastStepSaveRef.current = Date.now();
    try {
      const result = await saveCharacterStateAction(spaceId, {
        x: Math.max(0, Math.min(GRID_SIZE - 1, Math.round(position.x))),
        y: Math.max(0, Math.min(GRID_SIZE - 1, Math.round(position.y))),
        facing: position.facing,
        spriteKey: position.spriteKey,
        palette: position.palette,
        revision: position.revision,
      });
      if (result.ok) position.revision = result.revision;
    } catch {
      // A missed step is fine: the next one carries the newer place.
    } finally {
      charSavingRef.current = false;
      if (charQueuedRef.current) {
        charQueuedRef.current = false;
        if (!selfPosRef.current.walking) void saveOwnCharacterRef.current();
      }
    }
  }, [spaceId]);

  useEffect(() => {
    saveOwnCharacterRef.current = saveOwnCharacter;
  }, [saveOwnCharacter]);

  const onSelfMove = useCallback(
    (state: CharacterPosition) => {
      const position = selfPosRef.current;
      const wasWalking = position.walking;
      position.x = state.x;
      position.y = state.y;
      position.facing = state.facing;
      position.walking = state.walking;

      liveRef.current?.sendMove(state.x, state.y, state.facing);

      const now = Date.now();
      if (state.walking) {
        if (now - lastStepSaveRef.current >= STEP_SAVE_MS) void saveOwnCharacter();
      } else if (wasWalking || now - lastStepSaveRef.current >= STEP_SAVE_MS) {
        void saveOwnCharacter();
      }
    },
    [saveOwnCharacter],
  );

  const onPartner = useCallback((snapshot: PartnerSnapshot) => {
    const handle = handleRef.current;
    if (!handle) return;
    handle.setPartner({ name: snapshot.name, palette: snapshot.palette });
    if (partnerSeenRef.current) {
      handle.glidePartner({ x: snapshot.x, y: snapshot.y }, snapshot.facing);
    } else {
      partnerSeenRef.current = true;
      handle.placePartner({ x: snapshot.x, y: snapshot.y }, snapshot.facing);
    }

    const now = Date.now();
    if (now - captionAtRef.current > CAPTION_MS) {
      captionAtRef.current = now;
      setPartnerPlace({ x: snapshot.x, y: snapshot.y, facing: snapshot.facing });
    }
  }, []);

  /** After a dropped socket: read the partner's last stored place. */
  const resyncPartner = useCallback(async () => {
    const result = await loadCharacterStatesAction(spaceId);
    if (!result.ok || !partner) return;
    const row = result.rows.find((entry) => entry.user_id === partner.userId);
    if (!row) return;
    const handle = handleRef.current;
    if (!handle) return;
    const palette = Math.max(0, Math.min(1, row.palette));
    handle.setPartner({ name: partner.name, palette });
    handle.placePartner({ x: row.home_cell_x, y: row.home_cell_y }, fromDbFacing(row.facing));
    partnerSeenRef.current = true;
    setPartnerPlace({ x: row.home_cell_x, y: row.home_cell_y, facing: fromDbFacing(row.facing) });
  }, [partner, spaceId]);

  useEffect(() => {
    if (!partner) return;
    const live = new RoomV2Live({
      spaceId,
      userId: selfId,
      name: self.name,
      palette: self.palette,
      onPartner,
      onResync: () => void resyncPartner(),
      onStatus: setLiveStatus,
    });
    liveRef.current = live;
    live.connect();
    return () => {
      live.disconnect();
      liveRef.current = null;
    };
  }, [onPartner, partner, resyncPartner, self.name, self.palette, selfId, spaceId]);

  /** The canvas is ready: put both characters where the table says they stand. */
  const handleReady = useCallback(
    (handle: RoomV2Handle | null) => {
      handleRef.current = handle;
      if (!handle) return;

      handle.setSelf({ name: self.name, palette: self.palette });
      handle.placeSelf({ x: selfPosRef.current.x, y: selfPosRef.current.y }, selfPosRef.current.facing);

      if (partner) {
        handle.setPartner({ name: partner.name, palette: partner.palette });
        handle.placePartner({ x: partner.x, y: partner.y }, partner.facing);
      }
    },
    [partner, self.name, self.palette],
  );

  /* -------------------------------------------------------------- saving */

  const runSave = useCallback(async () => {
    if (savingRef.current) {
      queuedRef.current = true;
      return;
    }
    const current = itemsRef.current;
    const base = baselineRef.current;
    const ops = diffOps(current, base);
    if (opsCount(ops) === 0) {
      setSaveState("saved");
      return;
    }

    savingRef.current = true;
    setSaveState("saving");
    try {
      const result = await saveRoomV2Action(spaceId, ops);
      if (!result.ok) {
        setError(result.error);
        setSaveState("error");
        // The database still holds the last saved room: go back to it.
        itemsRef.current = base;
        setItems(base);
        pastRef.current = [];
        futureRef.current = [];
        syncHistory();
        return;
      }

      const serverItems = rowsToItems(result.rows);
      baselineRef.current = serverItems;
      setBaseline(serverItems);

      const idMap = new Map(result.inserted.map((entry) => [entry.clientId, entry.id]));
      const revisions = new Map(result.rows.map((row) => [row.id, row.revision]));
      const merged = itemsRef.current.map((item) => {
        const id = idMap.get(item.id) ?? item.id;
        return { ...item, id, revision: revisions.get(id) ?? item.revision };
      });
      itemsRef.current = merged;
      setItems(merged);
      setError(null);
      setSaveState("saved");
      if (opsCount(diffOps(merged, serverItems)) > 0) queuedRef.current = true;
    } catch {
      setError("The room could not be saved. Check your connection and try again.");
      setSaveState("error");
      itemsRef.current = baselineRef.current;
      setItems(baselineRef.current);
    } finally {
      savingRef.current = false;
      if (queuedRef.current) {
        queuedRef.current = false;
        timerRef.current = setTimeout(() => void saveRef.current(), SAVE_DELAY);
      }
    }
  }, [spaceId, syncHistory]);

  useEffect(() => {
    saveRef.current = runSave;
  }, [runSave]);

  const scheduleSave = useCallback(() => {
    setSaveState("saving");
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => void saveRef.current(), SAVE_DELAY);
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  /* ------------------------------------------------------------ mutations */

  const commit = useCallback(
    (next: PlacedItem[], { remember = true }: { remember?: boolean } = {}) => {
      if (remember) {
        pastRef.current.push(itemsRef.current);
        if (pastRef.current.length > HISTORY_LIMIT) pastRef.current.shift();
        futureRef.current = [];
        syncHistory();
      }
      itemsRef.current = next;
      setItems(next);
      scheduleSave();
    },
    [scheduleSave, syncHistory],
  );

  const undo = useCallback(() => {
    const previous = pastRef.current.pop();
    if (!previous) return;
    futureRef.current.push(itemsRef.current);
    itemsRef.current = previous;
    setItems(previous);
    setSelection(null);
    syncHistory();
    scheduleSave();
  }, [scheduleSave, syncHistory]);

  const redo = useCallback(() => {
    const next = futureRef.current.pop();
    if (!next) return;
    pastRef.current.push(itemsRef.current);
    itemsRef.current = next;
    setItems(next);
    setSelection(null);
    syncHistory();
    scheduleSave();
  }, [scheduleSave, syncHistory]);

  const moveTo = useCallback(
    (id: string, cell: DropCell) => {
      const item = itemsRef.current.find((entry) => entry.id === id);
      if (!item) return;
      const candidate: PlacedItem = { ...item, cx: cell.x, cy: cell.y };
      if (item.cx === candidate.cx && item.cy === candidate.cy) return;
      if (!isPlacementLegal(candidate)) return;
      commit(itemsRef.current.map((entry) => (entry.id === id ? candidate : entry)));
      setSelection(id);
    },
    [commit],
  );

  const rotateSelected = useCallback(() => {
    const id = selectionRef.current;
    const item = itemsRef.current.find((entry) => entry.id === id);
    if (!item) return;
    const rotation = nextRotation(item);
    if (rotation === null) return;

    const candidate: PlacedItem = { ...item, rotation: rotation as Rotation };
    if (!isPlacementLegal(candidate)) {
      const [width, depth] = footprintOf(candidate);
      candidate.cx = clamp(candidate.cx, 0, GRID_SIZE - width);
      candidate.cy = clamp(candidate.cy, 0, GRID_SIZE - depth);
      if (!isPlacementLegal(candidate)) return;
    }
    commit(itemsRef.current.map((entry) => (entry.id === item.id ? candidate : entry)));
  }, [commit]);

  const flipSelected = useCallback(() => {
    const id = selectionRef.current;
    const item = itemsRef.current.find((entry) => entry.id === id);
    if (!item || !canFlip(item.key)) return;
    commit(itemsRef.current.map((entry) => (entry.id === id ? { ...entry, flip: !entry.flip } : entry)));
  }, [commit]);

  const removeSelected = useCallback(() => {
    const id = selectionRef.current;
    if (!id) return;
    commit(itemsRef.current.filter((entry) => entry.id !== id));
    setSelection(null);
  }, [commit]);

  const nudgeSelected = useCallback(
    (dx: number, dy: number) => {
      const id = selectionRef.current;
      const item = itemsRef.current.find((entry) => entry.id === id);
      if (!item) return;
      const candidate: PlacedItem = { ...item, cx: item.cx + dx, cy: item.cy + dy };
      if (!isPlacementLegal(candidate)) return;
      commit(itemsRef.current.map((entry) => (entry.id === id ? candidate : entry)));
    },
    [commit],
  );

  const placeNew = useCallback((item: PlacedItem): PlacedItem => {
    const [width, depth] = footprintOf(item);
    const startX = Math.floor((GRID_SIZE - width) / 2);
    const startY = Math.floor((GRID_SIZE - depth) / 2);

    if (item.layer === "wall") {
      const order: { cx: number; cy: number }[] = [];
      for (let step = 0; step < GRID_SIZE; step += 1) {
        const offset = Math.floor(step / 2) * (step % 2 === 0 ? 1 : -1);
        const line = clamp(startX + offset, 0, GRID_SIZE - 1);
        order.push({ cx: line, cy: 0 }, { cx: 0, cy: line });
      }
      for (const cell of order) {
        const candidate = { ...item, ...cell };
        if (isPlacementLegal(candidate)) return candidate;
      }
      return item;
    }

    for (let radius = 0; radius < GRID_SIZE; radius += 1) {
      for (let dx = -radius; dx <= radius; dx += 1) {
        for (let dy = -radius; dy <= radius; dy += 1) {
          const candidate = { ...item, cx: clamp(startX + dx, 0, GRID_SIZE - width), cy: clamp(startY + dy, 0, GRID_SIZE - depth) };
          if (isPlacementLegal(candidate)) return candidate;
        }
      }
    }
    return item;
  }, []);

  const addItem = useCallback(
    (key: string) => {
      counterRef.current += 1;
      const fresh = newItem(key, `new:${counterRef.current}`);
      if (!fresh) return;
      const placed = placeNew(fresh);
      commit([...itemsRef.current, placed]);
      setSelection(placed.id);
    },
    [commit, placeNew],
  );

  /* -------------------------------------------------------------- keyboard */

  useEffect(() => {
    if (!decorate) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) {
        return;
      }

      const meta = event.metaKey || event.ctrlKey;
      const key = event.key.toLowerCase();

      if (meta && key === "z") {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
        return;
      }
      if (meta && key === "y") {
        event.preventDefault();
        redo();
        return;
      }
      if (event.key === "Escape") {
        setSelection(null);
        handleRef.current?.cancelDrag();
        return;
      }
      if (!selectionRef.current) return;

      if (event.key === "Delete" || event.key === "Backspace") {
        event.preventDefault();
        removeSelected();
        return;
      }
      if (event.key.startsWith("Arrow")) {
        event.preventDefault();
        if (event.key === "ArrowLeft") nudgeSelected(-1, 0);
        if (event.key === "ArrowRight") nudgeSelected(1, 0);
        if (event.key === "ArrowUp") nudgeSelected(0, -1);
        if (event.key === "ArrowDown") nudgeSelected(0, 1);
        return;
      }
      if (key === "r") rotateSelected();
      if (key === "f") flipSelected();
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [decorate, nudgeSelected, redo, removeSelected, rotateSelected, flipSelected, undo]);

  /* ----------------------------------------------------------------- mode */

  const toggleDecorate = useCallback(() => {
    setDecorate((on) => {
      if (on) {
        setSelection(null);
        handleRef.current?.cancelDrag();
      }
      return !on;
    });
  }, []);

  const refreshFromServer = useCallback(async () => {
    const result = await loadRoomV2Action(spaceId);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    const serverItems = rowsToItems(result.rows);
    baselineRef.current = serverItems;
    itemsRef.current = serverItems;
    setBaseline(serverItems);
    setItems(serverItems);
    setSelection(null);
    pastRef.current = [];
    futureRef.current = [];
    syncHistory();
    setError(null);
    setSaveState("idle");
  }, [spaceId, syncHistory]);

  const selected = useMemo(() => items.find((item) => item.id === selection) ?? null, [items, selection]);
  const packs = useMemo(() => Object.values(PACKS), []);
  const chip = saveState === "idle" && decorate ? "Decorate" : CHIP[saveState];

  return (
    <div className="mx-auto w-full max-w-6xl px-3 pt-4 pb-28 sm:px-5 md:pb-8">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="font-mono text-[9px] tracking-[0.3em] text-violet-300/55 uppercase">
            Our Room V2 · preview
          </p>
          <h1 className="mt-1 text-xl font-semibold text-white sm:text-2xl">Our house</h1>
        </div>
        <div className="flex items-center gap-2">
          {partner ? (
            <span
              aria-live="polite"
              className={
                liveStatus === "live"
                  ? "rounded-full border border-emerald-300/20 bg-emerald-400/10 px-2.5 py-1 text-[10px] text-emerald-200/80"
                  : "rounded-full border border-amber-300/25 bg-amber-400/10 px-2.5 py-1 text-[10px] text-amber-200/85"
              }
            >
              {liveStatus === "live" ? "Live" : liveStatus === "reconnecting" ? "Reconnecting…" : "Connecting…"}
            </span>
          ) : null}
          <span
            aria-live="polite"
            className={
              saveState === "error"
                ? "rounded-full border border-rose-400/30 bg-rose-500/10 px-2.5 py-1 text-[10px] text-rose-200/80"
                : "rounded-full border border-violet-300/15 bg-violet-300/5 px-2.5 py-1 text-[10px] text-violet-200/60"
            }
          >
            {chip}
          </span>
          <button
            type="button"
            onClick={toggleDecorate}
            aria-pressed={decorate}
            className={
              decorate
                ? "rounded-full bg-violet-400 px-3 py-1 text-[11px] font-medium text-violet-950"
                : "rounded-full border border-violet-300/25 px-3 py-1 text-[11px] text-violet-100/80 hover:border-violet-300/50"
            }
          >
            {decorate ? "Done" : "Decorate"}
          </button>
        </div>
      </header>

      {error ? (
        <div
          role="alert"
          className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-2"
        >
          <p className="text-[11px] text-rose-100/85">{error}</p>
          <button
            type="button"
            onClick={() => void refreshFromServer()}
            className="rounded-full border border-rose-300/30 px-2.5 py-0.5 text-[10px] text-rose-100/80"
          >
            Reload room
          </button>
        </div>
      ) : null}

      <div
        className={
          decorate && panelOpen
            ? "mt-3 grid gap-3 lg:grid-cols-[minmax(0,1fr)_272px]"
            : "mt-3"
        }
      >
        <div className="min-w-0">
          <RoomV2Canvas
            items={items}
            decorate={decorate}
            selection={selection}
            onSelect={(id) => setSelection(id)}
            onDragPreview={() => undefined}
            onDrop={(id, cell, valid) => {
              if (valid) moveTo(id, cell);
            }}
            onSelfMove={onSelfMove}
            onReady={handleReady}
          />

          {/* The names stay readable even when a character is hidden behind a sofa. */}
          <div
            aria-live="polite"
            className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-violet-200/45"
          >
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden
                className="h-1.5 w-1.5 rounded-full"
                style={{ background: self.palette === 0 ? "#e05a5a" : "#3fae9c" }}
              />
              {self.name} · you
            </span>
            {partner ? (
              <span className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ background: partner.palette === 0 ? "#e05a5a" : "#3fae9c" }}
                />
                {partner.name}
                {partnerPlace
                  ? ` · cell ${partnerPlace.x + 1}, ${partnerPlace.y + 1}`
                  : " · has not stood here yet"}
              </span>
            ) : null}
          </div>

          {decorate ? (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPanelOpen((open) => !open)}
                aria-pressed={panelOpen}
                className="rounded-full border border-violet-300/20 px-2.5 py-1 text-[10px] text-violet-100/75 hover:border-violet-300/45"
              >
                {panelOpen ? "Hide furniture" : "Add furniture"}
              </button>
              <button
                type="button"
                onClick={rotateSelected}
                disabled={!selected || !canRotate(selected.key)}
                className="rounded-full border border-violet-300/20 px-2.5 py-1 text-[10px] text-violet-100/75 disabled:opacity-30"
              >
                Rotate
              </button>
              <button
                type="button"
                onClick={flipSelected}
                disabled={!selected || !canFlip(selected.key)}
                className="rounded-full border border-violet-300/20 px-2.5 py-1 text-[10px] text-violet-100/75 disabled:opacity-30"
              >
                Flip
              </button>
              <button
                type="button"
                onClick={removeSelected}
                disabled={!selected}
                className="rounded-full border border-rose-300/25 px-2.5 py-1 text-[10px] text-rose-100/70 disabled:opacity-30"
              >
                Delete
              </button>
              <span className="mx-1 h-4 w-px bg-violet-300/15" />
              <button
                type="button"
                onClick={undo}
                disabled={historyDepth.past === 0}
                className="rounded-full border border-violet-300/20 px-2.5 py-1 text-[10px] text-violet-100/75 disabled:opacity-30"
              >
                Undo
              </button>
              <button
                type="button"
                onClick={redo}
                disabled={historyDepth.future === 0}
                className="rounded-full border border-violet-300/20 px-2.5 py-1 text-[10px] text-violet-100/75 disabled:opacity-30"
              >
                Redo
              </button>
              {selected ? (
                <span className="ml-1 text-[10px] text-violet-200/40">
                  Selected: {selected.key.replace(/\./g, " ")}
                </span>
              ) : null}
            </div>
          ) : null}
        </div>

        {decorate && panelOpen ? <RoomV2Panel onAdd={addItem} /> : null}
      </div>

      <p className="mt-2 text-[10px] text-violet-200/35">
        {decorate
          ? "Drag a piece to move it · drag the floor to pan · pinch or scroll to zoom · Esc deselects · arrows nudge · Delete removes · ⌘/Ctrl+Z undoes"
          : "Tap the floor to walk there · drag to look around · pinch or scroll to zoom · double click to fit the house"}
      </p>

      {/* CC-BY and CC-BY-SA require the artists to be named wherever their art appears. */}
      <p className="mt-1 text-[10px] text-violet-200/30">
        Room and character art:{" "}
        {packs.map((pack, index) => (
          <span key={pack.url}>
            {index > 0 ? " · " : ""}
            <a className="underline decoration-violet-300/30" href={pack.url}>
              {pack.name}
            </a>{" "}
            by {pack.author} ({pack.licence})
          </span>
        ))}
      </p>
    </div>
  );
}
