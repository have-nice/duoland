"use client";

import { useEffect, useRef, useState } from "react";

import {
  mountRoomV2,
  type CharacterPosition,
  type DropCell,
  type RoomV2Callbacks,
  type RoomV2Handle,
} from "@/features/room-v2/engine/pixi-app";
import type { PlacedItem } from "@/features/room-v2/state/room-v2-model";

type Props = {
  items: PlacedItem[];
  decorate: boolean;
  selection: string | null;
  onSelect: (id: string | null) => void;
  onDragPreview: (id: string, cell: DropCell, valid: boolean) => void;
  onDrop: (id: string, cell: DropCell, valid: boolean) => void;
  /** The owner's character moved (about once a frame while walking). */
  onSelfMove: (state: CharacterPosition) => void;
  onNoteTap: (id: string) => void;
  onNoteHover: (id: string | null) => void;
  onNotePlace: (spot: { face: "wall" | "floor"; x: number; y: number }) => void;
  onInteract: (id: string) => void;
  onToggleWindow: (key: string) => void;
  onReady: (handle: RoomV2Handle | null) => void;
};

/**
 * Mounts the isometric canvas once. React renders nothing inside the scene, so
 * dragging a piece or panning never re-renders the page; the editor pushes new
 * item lists in with `setItems`.
 */
export function RoomV2Canvas({
  items,
  decorate,
  selection,
  onSelect,
  onDragPreview,
  onDrop,
  onSelfMove,
  onNoteTap,
  onNoteHover,
  onNotePlace,
  onInteract,
  onToggleWindow,
  onReady,
}: Props) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const handleRef = useRef<RoomV2Handle | null>(null);
  const [error, setError] = useState<string | null>(null);

  // The mount effect runs once, so it reads the latest props and callbacks
  // through a ref that every render refreshes.
  const latest = useRef({
    items,
    decorate,
    onSelect,
    onDragPreview,
    onDrop,
    onSelfMove,
    onNoteTap,
    onNoteHover,
    onNotePlace,
    onInteract,
    onToggleWindow,
    onReady,
  });
  useEffect(() => {
    latest.current = {
      items,
      decorate,
      onSelect,
      onDragPreview,
      onDrop,
      onSelfMove,
      onNoteTap,
      onNoteHover,
      onNotePlace,
      onInteract,
      onToggleWindow,
      onReady,
    };
  });

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let cancelled = false;

    const callbacks: RoomV2Callbacks = {
      onSelect: (id) => latest.current.onSelect(id),
      onDragPreview: (id, cell, valid) => latest.current.onDragPreview(id, cell, valid),
      onDrop: (id, cell, valid) => latest.current.onDrop(id, cell, valid),
      onSelfMove: (state) => latest.current.onSelfMove(state),
      onNoteTap: (id) => latest.current.onNoteTap(id),
      onNoteHover: (id) => latest.current.onNoteHover(id),
      onNotePlace: (spot) => latest.current.onNotePlace(spot),
      onInteract: (id) => latest.current.onInteract(id),
      onToggleWindow: (key) => latest.current.onToggleWindow(key),
    };

    void (async () => {
      try {
        const handle = await mountRoomV2(host, callbacks, {
          items: latest.current.items,
          decorate: latest.current.decorate,
        });
        if (cancelled) {
          handle.destroy();
          return;
        }
        handleRef.current = handle;
        handle.setSelection(null);
        latest.current.onReady(handle);
      } catch (cause) {
        if (cancelled) return;
        setError(cause instanceof Error ? cause.message : "The room canvas could not start.");
      }
    })();

    return () => {
      cancelled = true;
      latest.current.onReady(null);
      handleRef.current?.destroy();
      handleRef.current = null;
    };
  }, []);

  useEffect(() => {
    handleRef.current?.setItems(items);
  }, [items]);

  useEffect(() => {
    handleRef.current?.setDecorate(decorate);
  }, [decorate]);

  useEffect(() => {
    handleRef.current?.setSelection(selection);
  }, [selection]);

  return (
    <div className="relative overflow-hidden rounded-3xl border border-violet-300/12 bg-[#14100f]">
      <div
        ref={hostRef}
        role="application"
        aria-label="Isometric dollhouse. Drag to pan, pinch or scroll to zoom, double click to fit the house."
        className="h-[min(70vh,560px)] w-full cursor-grab touch-none active:cursor-grabbing sm:h-[min(74vh,660px)]"
      />
      {error ? (
        <div className="absolute inset-0 grid place-items-center bg-black/70 px-6 text-center">
          <p className="max-w-sm text-sm text-violet-100/80">
            {error} This room needs a browser with WebGL.
          </p>
        </div>
      ) : null}
    </div>
  );
}
