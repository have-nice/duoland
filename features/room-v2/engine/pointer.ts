/**
 * Pointer, wheel and touch controls for the V2 room.
 *
 * View mode: one finger or the mouse pans, two fingers pinch, wheel zooms,
 * double click fits the whole house.
 *
 * Decorate mode: pressing on a piece picks it up and drags it, pressing on the
 * floor pans, two fingers always pan and zoom (and put a dragged piece back).
 */
import type { IsoCamera } from "./camera";

type LocalPoint = { x: number; y: number };

export type RoomPointerHandlers = {
  /** True in decorate mode; view mode never drags a piece. */
  isDecorate: () => boolean;
  /** Item id under a screen point, or null. */
  pick: (x: number, y: number) => string | null;
  beginDrag: (id: string, x: number, y: number) => void;
  moveDrag: (id: string, x: number, y: number) => void;
  endDrag: (id: string) => void;
  cancelDrag: () => void;
  /** A tap without movement in decorate mode. `id` is null for empty floor. */
  tap: (id: string | null) => void;
  /** A tap without movement in view mode: walk, or act on what is there. */
  walk: (x: number, y: number) => void;
  /** The pointer moved over a screen point in view mode, for note hover. */
  hover: (x: number, y: number) => void;
};

/** Movement under this many pixels still counts as a tap. */
const TAP_SLOP = 4;

export function attachCameraControls(
  canvas: HTMLCanvasElement,
  camera: IsoCamera,
  handlers: RoomPointerHandlers,
): () => void {
  const points = new Map<number, LocalPoint>();
  let pinch: { distance: number; mid: LocalPoint } | null = null;
  let panLast: LocalPoint | null = null;
  let dragId: string | null = null;
  let downPoint: LocalPoint | null = null;
  let moved = false;

  const local = (clientX: number, clientY: number): LocalPoint => {
    const rect = canvas.getBoundingClientRect();
    return { x: clientX - rect.left, y: clientY - rect.top };
  };

  const pinchState = () => {
    const [first, second] = [...points.values()];
    if (!first || !second) return null;
    return {
      distance: Math.hypot(second.x - first.x, second.y - first.y),
      mid: { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 },
    };
  };

  const stopDrag = () => {
    if (dragId) {
      handlers.cancelDrag();
      dragId = null;
    }
  };

  const onWheel = (event: WheelEvent) => {
    event.preventDefault();
    const point = local(event.clientX, event.clientY);
    const step = event.deltaMode === 1 ? 0.05 : 0.0015;
    camera.zoomAt(point.x, point.y, Math.exp(-event.deltaY * step));
  };

  const onPointerDown = (event: PointerEvent) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const point = local(event.clientX, event.clientY);
    canvas.setPointerCapture(event.pointerId);
    points.set(event.pointerId, point);

    if (points.size >= 2) {
      // Two fingers: a dragged piece goes back, then pan and zoom take over.
      if (dragId) stopDrag();
      pinch = pinchState();
      panLast = null;
      return;
    }

    downPoint = point;
    moved = false;

    if (handlers.isDecorate()) {
      const id = handlers.pick(point.x, point.y);
      if (id) {
        dragId = id;
        handlers.beginDrag(id, point.x, point.y);
        return;
      }
    }

    panLast = point;
    pinch = null;
  };

  const onPointerMove = (event: PointerEvent) => {
    if (!points.has(event.pointerId)) return;
    const point = local(event.clientX, event.clientY);
    points.set(event.pointerId, point);

    if (downPoint && Math.hypot(point.x - downPoint.x, point.y - downPoint.y) > TAP_SLOP) moved = true;
    if (!handlers.isDecorate() && !dragId) handlers.hover(point.x, point.y);

    if (points.size >= 2) {
      const next = pinchState();
      if (next && pinch) {
        const ratio = pinch.distance > 0 ? next.distance / pinch.distance : 1;
        if (Math.abs(ratio - 1) > 0.002) camera.zoomAt(next.mid.x, next.mid.y, ratio);
        camera.panBy(next.mid.x - pinch.mid.x, next.mid.y - pinch.mid.y);
      }
      pinch = next;
      return;
    }

    if (dragId) {
      handlers.moveDrag(dragId, point.x, point.y);
      return;
    }

    if (panLast) {
      camera.panBy(point.x - panLast.x, point.y - panLast.y);
      panLast = point;
    }
  };

  const onPointerUp = (event: PointerEvent) => {
    points.delete(event.pointerId);
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);

    if (points.size === 0) {
      pinch = null;
      panLast = null;

      if (dragId) {
        handlers.endDrag(dragId);
        dragId = null;
      } else if (!moved && handlers.isDecorate()) {
        handlers.tap(null);
      } else if (!moved && downPoint) {
        handlers.walk(downPoint.x, downPoint.y);
      }
      downPoint = null;
      moved = false;
      return;
    }

    if (points.size === 1) {
      panLast = [...points.values()][0] ?? null;
      pinch = null;
    }
  };

  const onDoubleClick = () => camera.fit();

  canvas.addEventListener("wheel", onWheel, { passive: false });
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerUp);
  canvas.addEventListener("dblclick", onDoubleClick);
  canvas.addEventListener("contextmenu", (event) => event.preventDefault());

  return () => {
    canvas.removeEventListener("wheel", onWheel);
    canvas.removeEventListener("pointerdown", onPointerDown);
    canvas.removeEventListener("pointermove", onPointerMove);
    canvas.removeEventListener("pointerup", onPointerUp);
    canvas.removeEventListener("pointercancel", onPointerUp);
    canvas.removeEventListener("dblclick", onDoubleClick);
  };
}
