"use client";

import type { RealtimeChannel } from "@supabase/supabase-js";
import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import {
  addItemAction,
  addNoteAction,
  editItemAction,
  editNoteAction,
  moveItemAction,
  refreshRoomAction,
  removeItemAction,
  removeNoteAction,
  saveRoomAction,
  type RoomPatch,
} from "@/app/room/actions";
import { CustomizePanel, FurniturePanel, NotesPanel } from "@/components/room/room-panels";
import { RoomOverlays, type RoomStats } from "@/components/room/room-overlays";
import { RoomStage } from "@/components/room/room-stage";
import { cn } from "@/lib/cn";
import { defaultPlacement, FURNITURE } from "@/lib/room";
import { createClient } from "@/lib/supabase/client";
import type {
  FurnitureKind,
  MemberView,
  NoteColor,
  RoomConfig,
  RoomItem,
  RoomNote,
  RoomState,
} from "@/lib/types";

type SaveState = "idle" | "saving" | "saved" | "error";
type Runner = () => Promise<{ ok: boolean; error?: string }>;
type Tab = "furniture" | "customize" | "notes";
type NoteView = RoomNote & { authorName?: string | null };

const AVATAR_SPOTS = { me: { x: 0.38, y: 0.92 }, partner: { x: 0.62, y: 0.92 } };

export function RoomExperience({
  spaceId,
  me,
  partner,
  stats,
  initial,
}: {
  spaceId: string;
  me: MemberView;
  partner: MemberView | null;
  stats: RoomStats;
  initial: RoomState;
}) {
  const supabase = useMemo(() => createClient(), []);

  const [config, setConfig] = useState<RoomConfig>(initial.room);
  const [items, setItems] = useState<RoomItem[]>(initial.items);
  const [notes, setNotes] = useState<RoomNote[]>(initial.notes);

  const [mode, setMode] = useState<"view" | "edit">("view");
  const [tab, setTab] = useState<Tab>("furniture");
  const [placing, setPlacing] = useState<FurnitureKind | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null);

  const [save, setSave] = useState<SaveState>("idle");
  const [failure, setFailure] = useState<{ message: string; retry: Runner } | null>(null);
  const [busy, setBusy] = useState(false);

  const [partnerOnline, setPartnerOnline] = useState(false);
  const [partnerAvatar, setPartnerAvatar] = useState<{ x: number; y: number } | null>(null);
  const [avatar, setAvatar] = useState(AVATAR_SPOTS.me);

  const [screen, setScreen] = useState(false);
  const [books, setBooks] = useState(false);
  const [art, setArt] = useState<RoomItem | null>(null);
  const [noteView, setNoteView] = useState<NoteView | null>(null);
  const [sparkle, setSparkle] = useState<{ id: number; x: number; y: number; glyph: string } | null>(null);

  const channelRef = useRef<RealtimeChannel | null>(null);
  const joinedOnce = useRef(false);
  const pendingWrites = useRef(0);
  const savedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flashSaved = useCallback(() => {
    setSave("saved");
    if (savedTimer.current) clearTimeout(savedTimer.current);
    savedTimer.current = setTimeout(() => setSave("idle"), 2200);
  }, []);

  /**
   * One place for saving state. A failed write keeps its own runner, so the
   * Retry button repeats exactly the change that failed.
   */
  const commit = useCallback(
    async (run: Runner): Promise<boolean> => {
      pendingWrites.current += 1;
      setSave("saving");
      const result = await run();
      pendingWrites.current = Math.max(0, pendingWrites.current - 1);

      if (!result.ok) {
        setSave("error");
        setFailure({ message: result.error ?? "That did not save. Try again.", retry: run });
        return false;
      }

      if (pendingWrites.current === 0) flashSaved();
      return true;
    },
    [flashSaved],
  );

  const refresh = useCallback(async () => {
    const result = await refreshRoomAction(spaceId);
    if (!result.ok) return;
    setConfig(result.state.room);
    setItems(result.state.items);
    setNotes(result.state.notes);
  }, [spaceId]);

  /* ------------------------------------------------------------- realtime */
  useEffect(() => {
    const channel = supabase.channel(`space:${spaceId}`, {
      config: {
        private: true,
        presence: { key: me.id },
        broadcast: { self: false },
      },
    });
    channelRef.current = channel;

    channel.on(
      "postgres_changes",
      { event: "*", schema: "public", table: "rooms", filter: `space_id=eq.${spaceId}` },
      (payload) => {
        if (payload.eventType === "DELETE") return;
        const next = payload.new as RoomConfig | undefined;
        if (next?.space_id) setConfig(next);
      },
    );

    channel.on(
      "postgres_changes",
      { event: "*", schema: "public", table: "room_items", filter: `space_id=eq.${spaceId}` },
      (payload) => {
        if (payload.eventType === "DELETE") {
          const old = payload.old as Partial<RoomItem> | undefined;
          if (old?.id) {
            setItems((current) => current.filter((item) => item.id !== old.id));
            setSelectedId((current) => (current === old.id ? null : current));
          }
          return;
        }
        const row = payload.new as RoomItem;
        if (!row?.id) return;
        setItems((current) => {
          const known = current.some((item) => item.id === row.id);
          return known ? current.map((item) => (item.id === row.id ? row : item)) : [...current, row];
        });
      },
    );

    channel.on(
      "postgres_changes",
      { event: "*", schema: "public", table: "room_notes", filter: `space_id=eq.${spaceId}` },
      (payload) => {
        if (payload.eventType === "DELETE") {
          const old = payload.old as Partial<RoomNote> | undefined;
          if (old?.id) {
            setNotes((current) => current.filter((note) => note.id !== old.id));
            setNoteView((current) => (current?.id === old.id ? null : current));
          }
          return;
        }
        const row = payload.new as RoomNote;
        if (!row?.id) return;
        setNotes((current) => {
          const known = current.some((note) => note.id === row.id);
          return known ? current.map((note) => (note.id === row.id ? row : note)) : [...current, row];
        });
        setNoteView((current) => (current?.id === row.id ? { ...current, ...row } : current));
      },
    );

    channel.on("broadcast", { event: "avatar" }, (event) => {
      const payload = event.payload as { user_id?: string; x?: number; y?: number } | undefined;
      if (!payload || payload.user_id === me.id) return;
      if (typeof payload.x !== "number" || typeof payload.y !== "number") return;
      setPartnerAvatar({
        x: Math.min(1, Math.max(0, payload.x)),
        y: Math.min(1, Math.max(0, payload.y)),
      });
    });

    channel.on("presence", { event: "sync" }, () => {
      const state = channel.presenceState<{ user_id: string }>();
      const others = Object.values(state)
        .flat()
        .filter((entry) => entry.user_id !== me.id);
      setPartnerOnline(others.length > 0);
    });

    void channel.subscribe((status) => {
      if (status !== "SUBSCRIBED") return;
      void channel.track({ user_id: me.id, username: me.username, online_at: new Date().toISOString() });
      if (joinedOnce.current) {
        // Reconnected after a drop: the only safe recovery is a fresh read.
        void refresh();
      }
      joinedOnce.current = true;
    });

    return () => {
      channelRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [supabase, spaceId, me.id, me.username, refresh]);

  // Escape cancels a placement, then clears the selection.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (placing) setPlacing(null);
      else if (selectedId) setSelectedId(null);
      else if (selectedNoteId) setSelectedNoteId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [placing, selectedId, selectedNoteId]);

  useEffect(
    () => () => {
      if (savedTimer.current) clearTimeout(savedTimer.current);
    },
    [],
  );

  /* --------------------------------------------------------------- actions */

  const patchRoom = useCallback(
    (patch: Partial<Pick<RoomConfig, "wallpaper" | "floor" | "theme" | "time_of_day" | "decor">>) => {
      setConfig((current) => ({ ...current, ...patch }));
      void commit(async () => {
        const result = await saveRoomAction(spaceId, patch);
        if (!result.ok) await refresh();
        return result;
      });
    },
    [commit, refresh, spaceId],
  );

  const place = useCallback(
    async (x: number, y: number) => {
      if (!placing) return;
      const kind = placing;
      const point = defaultPlacement(kind);
      setBusy(true);
      const result = await addItemAction(spaceId, { kind, x, y, rotation: 0 });
      setBusy(false);

      if (!result.ok) {
        setFailure({
          message: result.error,
          retry: async () => {
            setPlacing(kind);
            return { ok: true };
          },
        });
        return;
      }

      setPlacing(null);
      setItems((current) =>
        current.some((item) => item.id === result.item.id) ? current : [...current, result.item],
      );
      setSelectedId(result.item.id);
      setMode("edit");
      flashSaved();
      void point;
    },
    [flashSaved, placing, spaceId],
  );

  const moveItem = useCallback(
    (item: RoomItem, x: number, y: number) => {
      setItems((current) => current.map((row) => (row.id === item.id ? { ...row, x, y } : row)));
      void commit(async () => {
        const result = await moveItemAction(spaceId, item.id, { x, y });
        if (!result.ok) await refresh();
        return result;
      });
    },
    [commit, refresh, spaceId],
  );

  const rotateItem = useCallback(
    (item: RoomItem) => {
      const rotation = (item.rotation + 90) % 360;
      setItems((current) => current.map((row) => (row.id === item.id ? { ...row, rotation } : row)));
      void commit(async () => {
        const result = await editItemAction(spaceId, item.id, { rotation });
        if (!result.ok) await refresh();
        return result;
      });
    },
    [commit, refresh, spaceId],
  );

  const flipItem = useCallback(
    (item: RoomItem) => {
      const flip = !item.flip;
      setItems((current) => current.map((row) => (row.id === item.id ? { ...row, flip } : row)));
      void commit(async () => {
        const result = await editItemAction(spaceId, item.id, { flip });
        if (!result.ok) await refresh();
        return result;
      });
    },
    [commit, refresh, spaceId],
  );

  const toggleLight = useCallback(
    (item: RoomItem) => {
      const on = !(item.state?.on === true);
      setItems((current) =>
        current.map((row) => (row.id === item.id ? { ...row, state: { ...row.state, on } } : row)),
      );
      void commit(async () => {
        const result = await editItemAction(spaceId, item.id, { state: { on } });
        if (!result.ok) await refresh();
        return result;
      });
    },
    [commit, refresh, spaceId],
  );

  const deleteItem = useCallback(
    (item: RoomItem) => {
      setItems((current) => current.filter((row) => row.id !== item.id));
      setSelectedId(null);
      void commit(async () => {
        const result = await removeItemAction(spaceId, item.id);
        if (!result.ok) await refresh();
        return result;
      });
    },
    [commit, refresh, spaceId],
  );

  const sparkleAt = useCallback((item: RoomItem, glyph: string) => {
    setSparkle({ id: Date.now(), x: item.x, y: item.y, glyph });
    setTimeout(() => setSparkle(null), 1500);
  }, []);

  const interact = useCallback(
    (item: RoomItem) => {
      const interaction = FURNITURE[item.kind].interactive;
      if (interaction === "lamp") return toggleLight(item);
      if (interaction === "screen") {
        setScreen(true);
        if (!item.state?.on) {
          setItems((current) =>
            current.map((row) => (row.id === item.id ? { ...row, state: { ...row.state, on: true } } : row)),
          );
          void editItemAction(spaceId, item.id, { state: { on: true } });
        }
        return;
      }
      if (interaction === "books") return setBooks(true);
      if (interaction === "picture") return setArt(item);
      if (interaction === "rest") {
        const glyph = item.kind === "bed" ? "✦ z z" : "♥";
        return sparkleAt(item, glyph);
      }
    },
    [spaceId, sparkleAt, toggleLight],
  );

  const closeScreen = useCallback(() => {
    setScreen(false);
    const item = items.find((row) => row.kind === "computer" && row.state?.on);
    if (!item) return;
    setItems((current) =>
      current.map((row) => (row.id === item.id ? { ...row, state: { ...row.state, on: false } } : row)),
    );
    void editItemAction(spaceId, item.id, { state: { on: false } });
  }, [items, spaceId]);

  const createNote = useCallback(
    async (body: string, color: NoteColor) => {
      const result = await addNoteAction(spaceId, {
        body,
        color,
        x: 0.2 + Math.random() * 0.55,
        y: 0.24 + Math.random() * 0.4,
      });
      if (!result.ok) {
        setFailure({ message: result.error, retry: async () => ({ ok: true }) });
        return false;
      }
      setNotes((current) =>
        current.some((note) => note.id === result.note.id) ? current : [...current, result.note],
      );
      flashSaved();
      return true;
    },
    [flashSaved, spaceId],
  );

  const saveNote = useCallback(
    async (note: RoomNote, body: string, color: NoteColor) => {
      setNotes((current) =>
        current.map((row) => (row.id === note.id ? { ...row, body, color } : row)),
      );
      const ok = await commit(() => editNoteAction(spaceId, note.id, { body, color }));
      if (!ok) await refresh();
      return ok;
    },
    [commit, refresh, spaceId],
  );

  const deleteNote = useCallback(
    async (note: RoomNote) => {
      setNotes((current) => current.filter((row) => row.id !== note.id));
      setNoteView(null);
      const ok = await commit(() => removeNoteAction(spaceId, note.id));
      if (!ok) await refresh();
    },
    [commit, refresh, spaceId],
  );

  const moveNote = useCallback(
    (note: RoomNote, x: number, y: number) => {
      setNotes((current) => current.map((row) => (row.id === note.id ? { ...row, x, y } : row)));
      void commit(() => editNoteAction(spaceId, note.id, { x, y }));
    },
    [commit, spaceId],
  );

  const moveAvatar = useCallback(
    (x: number, y: number) => {
      setAvatar({ x, y });
      void channelRef.current?.send({
        type: "broadcast",
        event: "avatar",
        payload: { user_id: me.id, x, y },
      });
    },
    [me.id],
  );

  /* ----------------------------------------------------------------- render */

  const selectedItem = items.find((item) => item.id === selectedId) ?? null;
  const notesWithAuthors: NoteView[] = notes.map((note) => ({
    ...note,
    authorName: note.created_by === me.id ? (me.username ?? "you") : (partner?.username ?? "your person"),
  }));
  const focusedNote = noteView
    ? (notesWithAuthors.find((note) => note.id === noteView.id) ?? noteView)
    : null;

  const daysTogether = stats.daysTogether;
  const liveStats: RoomStats = {
    ...stats,
    notes: notes.length,
  };

  const enterEdit = () => {
    setMode("edit");
    setTab("furniture");
  };

  const exitEdit = () => {
    setMode("view");
    setPlacing(null);
    setSelectedId(null);
    setSelectedNoteId(null);
  };

  return (
    <div className="mx-auto w-full max-w-6xl px-3 pt-4 pb-28 sm:px-5 md:pb-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono text-[9px] tracking-[0.3em] text-violet-300/55 uppercase">Our Room</p>
          <h1 className="mt-1 flex items-baseline gap-2 text-xl font-semibold text-white sm:text-2xl">
            {partner ? `You & ${partner.username ?? "your person"}` : "Your room"}
            <span className="hidden text-[10px] font-normal text-violet-200/35 sm:inline">
              {daysTogether === 1 ? "day one" : `${daysTogether} days in`}
            </span>
          </h1>
          <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-violet-200/45">
            <span
              className={cn(
                "size-1.5 rounded-full",
                partnerOnline ? "presence-dot bg-emerald-400" : "bg-violet-300/35",
              )}
            />
            {partner
              ? partnerOnline
                ? `${partner.username ?? "Your person"} is here with you`
                : `${partner.username ?? "Your person"} is away · the room waits`
              : "Waiting for your person"}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={cn(
              "rounded-full border px-2.5 py-1 text-[10px] transition-colors",
              save === "error"
                ? "border-rose-400/40 bg-rose-500/10 text-rose-200"
                : save === "saving"
                  ? "border-violet-300/25 bg-violet-500/10 text-violet-200/70"
                  : save === "saved"
                    ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-200"
                    : "border-white/8 text-violet-200/35",
            )}
            role="status"
            aria-live="polite"
          >
            {save === "saving" ? "Saving…" : save === "saved" ? "Saved" : save === "error" ? "Not saved" : "In sync"}
          </span>

          {mode === "view" ? (
            <button
              type="button"
              onClick={enterEdit}
              className="rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500 px-3.5 py-1.5 text-[11px] font-medium text-white shadow-[0_10px_24px_-12px_rgba(139,92,246,0.9)]"
            >
              Decorate
            </button>
          ) : (
            <button
              type="button"
              onClick={exitEdit}
              className="rounded-full border border-violet-300/25 bg-white/[0.05] px-3.5 py-1.5 text-[11px] text-violet-100"
            >
              Done
            </button>
          )}
        </div>
      </header>

      {failure ? (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-rose-400/25 bg-rose-500/10 px-3 py-2 text-[11px] text-rose-200">
          <span>{failure.message}</span>
          <button
            type="button"
            onClick={() => {
              const retry = failure.retry;
              setFailure(null);
              void commit(retry);
            }}
            className="rounded-full border border-rose-200/30 px-2.5 py-1 text-[10px] text-rose-100 hover:bg-rose-500/15"
          >
            Retry
          </button>
        </div>
      ) : null}

      <div className="mt-3 grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0">
          <RoomStage
            config={config}
            items={items}
            notes={notesWithAuthors}
            me={me}
            partner={partner}
            partnerOnline={partnerOnline}
            mode={mode}
            selectedId={selectedId}
            selectedNoteId={selectedNoteId}
            placing={placing}
            avatar={avatar}
            partnerAvatar={partnerAvatar}
            onSelectItem={(item) => {
              setSelectedId(item.id);
              setSelectedNoteId(null);
            }}
            onSelectNote={(note) => {
              setSelectedNoteId(note.id);
              setSelectedId(null);
              setNoteView(note);
            }}
            onPlace={(x, y) => void place(x, y)}
            onMoveItem={moveItem}
            onMoveNote={moveNote}
            onInteract={interact}
            onMoveAvatar={moveAvatar}
            onClearSelection={() => {
              setSelectedId(null);
              setSelectedNoteId(null);
            }}
          />

          {mode === "edit" ? (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {placing ? (
                <>
                  <span className="rounded-full border border-violet-300/25 bg-violet-500/10 px-2.5 py-1 text-[10px] text-violet-100">
                    Placing {FURNITURE[placing].label.toLowerCase()}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPlacing(null)}
                    className="rounded-full border border-white/10 px-2.5 py-1 text-[10px] text-violet-200/60 hover:text-violet-50"
                  >
                    Cancel
                  </button>
                </>
              ) : selectedItem ? (
                <>
                  <span className="rounded-full border border-white/10 px-2.5 py-1 text-[10px] text-violet-100">
                    {FURNITURE[selectedItem.kind].label}
                  </span>
                  {FURNITURE[selectedItem.kind].rotatable ? (
                    <button
                      type="button"
                      onClick={() => rotateItem(selectedItem)}
                      className="rounded-full border border-white/10 px-2.5 py-1 text-[10px] text-violet-200/70 hover:border-violet-300/30 hover:text-violet-50"
                    >
                      Rotate ↻
                    </button>
                  ) : null}
                  {FURNITURE[selectedItem.kind].group !== "wall" ? (
                    <button
                      type="button"
                      onClick={() => flipItem(selectedItem)}
                      className="rounded-full border border-white/10 px-2.5 py-1 text-[10px] text-violet-200/70 hover:border-violet-300/30 hover:text-violet-50"
                    >
                      Flip ↔
                    </button>
                  ) : null}
                  {selectedItem.kind === "lamp" || selectedItem.kind === "computer" ? (
                    <button
                      type="button"
                      onClick={() => toggleLight(selectedItem)}
                      className="rounded-full border border-white/10 px-2.5 py-1 text-[10px] text-violet-200/70 hover:border-violet-300/30 hover:text-violet-50"
                    >
                      {selectedItem.state?.on ? "Switch off" : "Switch on"}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => deleteItem(selectedItem)}
                    className="rounded-full border border-rose-400/30 bg-rose-500/10 px-2.5 py-1 text-[10px] text-rose-200"
                  >
                    Remove
                  </button>
                  <span className="hidden text-[10px] text-violet-200/30 sm:inline">drag to move · Esc to deselect</span>
                </>
              ) : (
                <span className="text-[10px] text-violet-200/35">
                  Tap an object to select it · drag to move · tap the room to place a new piece
                </span>
              )}
            </div>
          ) : (
            <p className="mt-2 hidden text-center text-[10px] text-violet-200/30 sm:block">
              Tap the floor to walk around · tap a lamp, the screen, the shelf or a picture
            </p>
          )}
        </div>

        <aside className="glass rounded-3xl p-3 sm:p-4">
          {mode === "edit" ? (
            <>
              <div className="flex gap-1 rounded-full bg-black/35 p-1">
                {(
                  [
                    ["furniture", "Furniture"],
                    ["customize", "Look"],
                    ["notes", "Notes"],
                  ] as [Tab, string][]
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setTab(id)}
                    className={cn(
                      "flex-1 rounded-full px-2 py-1.5 text-[10.5px] transition-colors",
                      tab === id ? "bg-violet-500/25 text-violet-50" : "text-violet-200/45 hover:text-violet-100",
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="scrollbar-slim mt-3 max-h-[min(58vh,540px)] overflow-y-auto pr-1">
                {tab === "furniture" ? (
                  <FurniturePanel onPick={(kind) => setPlacing(kind)} disabled={busy} />
                ) : tab === "customize" ? (
                  <CustomizePanel config={config} busy={busy} onPatch={patchRoom as (patch: RoomPatch) => void} />
                ) : (
                  <NotesPanel
                    notes={notesWithAuthors}
                    meId={me.id}
                    busy={busy}
                    onCreate={createNote}
                    onFocus={(note) => setNoteView(note)}
                    onDelete={(note) => void deleteNote(note)}
                  />
                )}
              </div>
            </>
          ) : (
            <div className="space-y-3">
              <p className="font-mono text-[9px] tracking-[0.22em] text-violet-200/40 uppercase">
                In the room
              </p>
              <div className="grid grid-cols-3 gap-1.5 text-center">
                {[
                  [String(items.length), "pieces"],
                  [String(notes.length), "notes"],
                  [String(daysTogether), "days"],
                ].map(([value, label]) => (
                  <div key={label} className="rounded-xl border border-white/8 bg-white/[0.02] px-1 py-2">
                    <p className="text-sm font-semibold text-violet-50">{value}</p>
                    <p className="text-[9px] text-violet-200/40">{label}</p>
                  </div>
                ))}
              </div>
              <p className="text-[10.5px] leading-relaxed text-violet-200/40">
                Everything here is shared and saved. Move the sofa, change the light, leave a note —{" "}
                {partner?.username ?? "your person"} sees it as it happens.
              </p>
              <button
                type="button"
                onClick={enterEdit}
                className="w-full rounded-xl border border-violet-300/20 bg-violet-500/10 px-3 py-2 text-[11px] text-violet-100 hover:border-violet-300/40"
              >
                Open decorating tools
              </button>
            </div>
          )}
        </aside>
      </div>

      <AnimatePresence>
        {sparkle ? (
          <motion.div
            key={sparkle.id}
            className="pointer-events-none fixed inset-0 z-40 grid place-items-center"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.span
              initial={{ y: 0, opacity: 0, scale: 0.8 }}
              animate={{ y: -48, opacity: 1, scale: 1 }}
              exit={{ y: -90, opacity: 0 }}
              transition={{ duration: 1.4, ease: "easeOut" }}
              className="text-lg text-violet-100 drop-shadow-[0_0_12px_rgba(196,181,253,0.9)]"
            >
              {sparkle.glyph}
            </motion.span>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <RoomOverlays
        screen={screen}
        books={books}
        art={art}
        note={focusedNote}
        stats={liveStats}
        canEditNote={Boolean(focusedNote && focusedNote.created_by === me.id)}
        busy={busy}
        onClose={() => {
          if (screen) closeScreen();
          setBooks(false);
          setArt(null);
          setNoteView(null);
        }}
        onSaveNote={(body, color) =>
          focusedNote ? saveNote(focusedNote, body, color) : Promise.resolve(false)
        }
        onDeleteNote={() => {
          if (focusedNote) void deleteNote(focusedNote);
        }}
      />
    </div>
  );
}
