/**
 * Pointer, wheel and touch controls for the V2 camera.
 *
 * One finger drags (pan), two fingers pinch (zoom) and move together (pan),
 * the wheel zooms at the cursor, and a double click or double tap fits the
 * whole dollhouse again.
 */
import type { IsoCamera } from "./camera";

type LocalPoint = { x: number; y: number };

export function attachCameraControls(canvas: HTMLCanvasElement, camera: IsoCamera): () => void {
  const points = new Map<number, LocalPoint>();
  let pinch: { distance: number; mid: LocalPoint } | null = null;
  let last: LocalPoint | null = null;

  const localPoint = (clientX: number, clientY: number): LocalPoint => {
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

  const onWheel = (event: WheelEvent) => {
    event.preventDefault();
    const point = localPoint(event.clientX, event.clientY);
    const step = event.deltaMode === 1 ? 0.05 : 0.0015;
    camera.zoomAt(point.x, point.y, Math.exp(-event.deltaY * step));
  };

  const onPointerDown = (event: PointerEvent) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    canvas.setPointerCapture(event.pointerId);
    points.set(event.pointerId, localPoint(event.clientX, event.clientY));
    if (points.size === 1) {
      last = points.get(event.pointerId) ?? null;
      pinch = null;
    } else if (points.size === 2) {
      pinch = pinchState();
      last = null;
    }
  };

  const onPointerMove = (event: PointerEvent) => {
    if (!points.has(event.pointerId)) return;
    points.set(event.pointerId, localPoint(event.clientX, event.clientY));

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

    const point = points.get(event.pointerId);
    if (point && last) {
      camera.panBy(point.x - last.x, point.y - last.y);
      last = point;
    }
  };

  const onPointerUp = (event: PointerEvent) => {
    points.delete(event.pointerId);
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    if (points.size === 0) {
      last = null;
      pinch = null;
    } else if (points.size === 1) {
      last = [...points.values()][0] ?? null;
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
