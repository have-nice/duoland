/**
 * Pixi bootstrap for Our Room V2.
 *
 * One WebGL canvas, one world container, one camera. React owns the list of
 * placed pieces; this layer turns pointer input into camera moves and piece
 * drags, and reports drops back to React without re-rendering anything itself.
 */
import { Application } from "pixi.js";

import { USE_PLACEHOLDER_ART, loadAtlas } from "../assets/manifest";
import {
  footprintOf,
  isPlacementLegal,
  type PlacedItem,
} from "../state/room-v2-model";
import { IsoCamera } from "./camera";
import { roomBounds, screenToGrid } from "./iso";
import { PALETTE } from "./palette";
import { createPlaceholderAtlas } from "./placeholder-atlas";
import { PlaceholderScene } from "./placeholder-scene";
import { attachCameraControls } from "./pointer";
import { RoomScene } from "./room-scene";

export type DropCell = { x: number; y: number };

export type RoomV2Callbacks = {
  /** A piece was pressed (or the floor was tapped, with null). */
  onSelect: (id: string | null) => void;
  /** A dragged piece would land on this cell. */
  onDragPreview: (id: string, cell: DropCell, valid: boolean) => void;
  /** The piece was released; `valid` false means it went back. */
  onDrop: (id: string, cell: DropCell, valid: boolean) => void;
};

export type RoomV2Handle = {
  destroy: () => void;
  fit: () => void;
  zoomIn: () => void;
  zoomOut: () => void;
  /** Grid cell under a screen point, relative to the canvas. */
  cellAt: (screenX: number, screenY: number) => { x: number; y: number };
  setItems: (items: readonly PlacedItem[]) => void;
  setDecorate: (on: boolean) => void;
  setSelection: (id: string | null) => void;
  /** Puts a dragged piece back under its item and drops the highlight. */
  cancelDrag: () => void;
};

/** How long the renderer may take to come up before we give up. */
const INIT_TIMEOUT_MS = 8000;

function targetPixelRatio(): number {
  return Math.min(window.devicePixelRatio || 1, 2);
}

async function initRenderer(app: Application): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error("The room canvas did not start in 8 seconds.")),
      INIT_TIMEOUT_MS,
    );
  });

  try {
    await Promise.race([
      app.init({
        background: PALETTE.void,
        antialias: false,
        autoDensity: true,
        resolution: targetPixelRatio(),
        roundPixels: true,
        // WebGL only: on a headless or software-GL browser a WebGPU adapter
        // request can hang instead of failing, and the whole tab with it.
        preference: "webgl",
        powerPreference: "high-performance",
        failIfMajorPerformanceCaveat: false,
      }),
      timeout,
    ]);
  } catch (cause) {
    try {
      app.destroy({ removeView: true }, { children: true });
    } catch {
      // A half-built renderer may refuse to destroy; the canvas is dropped anyway.
    }
    throw cause;
  } finally {
    clearTimeout(timer);
  }
}

export async function mountRoomV2(
  host: HTMLElement,
  callbacks: RoomV2Callbacks,
  initial: { items: readonly PlacedItem[]; decorate: boolean },
): Promise<RoomV2Handle> {
  const app = new Application();
  await initRenderer(app);

  const canvas = app.canvas;
  canvas.style.display = "block";
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  canvas.style.touchAction = "none";
  host.appendChild(canvas);

  app.ticker.stop();
  const render = () => app.render();

  let scene: RoomScene | null = null;
  if (USE_PLACEHOLDER_ART) {
    app.stage.addChild(new PlaceholderScene(createPlaceholderAtlas()).world);
  } else {
    scene = new RoomScene(await loadAtlas());
    scene.setItems(initial.items);
    scene.setDecorate(initial.decorate);
    app.stage.addChild(scene.world);
  }

  const world = scene?.world ?? app.stage.children[0];
  const camera = new IsoCamera(world, roomBounds(), render);

  let decorate = initial.decorate;
  const itemsById = new Map<string, PlacedItem>();
  for (const item of initial.items) itemsById.set(item.id, item);

  let drag: { id: string; offsetX: number; offsetY: number; cell: DropCell; valid: boolean } | null = null;

  const worldPoint = (screenX: number, screenY: number) => camera.screenToWorld(screenX, screenY);

  const beginDrag = (id: string, sx: number, sy: number) => {
    if (!scene) return;
    const item = itemsById.get(id);
    const anchor = scene.anchorOf(id);
    if (!item || !anchor) return;
    const point = worldPoint(sx, sy);
    drag = {
      id,
      offsetX: point.x - anchor.x,
      offsetY: point.y - anchor.y,
      cell: { x: item.cx, y: item.cy },
      valid: true,
    };
    scene.setSelection(id);
    callbacks.onSelect(id);
  };

  const moveDrag = (id: string, sx: number, sy: number) => {
    if (!scene || !drag || drag.id !== id) return;
    const item = itemsById.get(id);
    if (!item) return;

    const point = worldPoint(sx, sy);
    const anchorX = point.x - drag.offsetX;
    const anchorY = point.y - drag.offsetY;
    // The sprite anchor is the front corner of the footprint, so the cell falls
    // out of the anchor position and the footprint size.
    const [width, depth] = footprintOf(item);
    const grid = screenToGrid(anchorX, anchorY);
    const cx = Math.round(grid.x - width);
    const cy = Math.round(grid.y - depth);
    const candidate: PlacedItem = { ...item, cx, cy };
    const valid = isPlacementLegal(candidate);

    drag.cell = { x: cx, y: cy };
    drag.valid = valid;

    scene.dragTo(id, point.x, point.y, drag.offsetX, drag.offsetY, candidate);
    const cells = [];
    for (let x = cx; x < cx + width; x += 1) {
      for (let y = cy; y < cy + depth; y += 1) cells.push({ x, y });
    }
    scene.setHighlight(cells, valid);
    callbacks.onDragPreview(id, drag.cell, valid);
  };

  const endDrag = (id: string) => {
    if (!drag || drag.id !== id) return;
    const { cell, valid } = drag;
    drag = null;
    scene?.endDrag();
    scene?.setHighlight(null, true);
    if (valid) {
      callbacks.onDrop(id, cell, true);
    } else {
      scene?.refresh(id);
      callbacks.onDrop(id, cell, false);
    }
  };

  const cancelDrag = () => {
    if (!drag) return;
    scene?.endDrag();
    scene?.setHighlight(null, true);
    scene?.refresh(drag.id);
    drag = null;
  };

  const controls = attachCameraControls(canvas, camera, {
    isDecorate: () => decorate,
    pick: (x, y) => {
      if (!scene) return null;
      const point = worldPoint(x, y);
      return scene.hitTest(point.x, point.y);
    },
    beginDrag,
    moveDrag,
    endDrag,
    cancelDrag,
    tap: (id) => callbacks.onSelect(id),
  });

  const resize = () => {
    const rect = host.getBoundingClientRect();
    const width = Math.max(1, Math.round(rect.width));
    const height = Math.max(1, Math.round(rect.height));
    app.renderer.resize(width, height);
    camera.setViewport(app.screen.width, app.screen.height, true);
  };

  resize();
  camera.fit();
  camera.apply();

  const observer = new ResizeObserver(resize);
  observer.observe(host);

  let dprQuery: MediaQueryList | null = null;
  const onDprChange = () => {
    app.renderer.resolution = targetPixelRatio();
    resize();
    watchDpr();
  };
  const watchDpr = () => {
    dprQuery?.removeEventListener("change", onDprChange);
    dprQuery = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    dprQuery.addEventListener("change", onDprChange);
  };
  watchDpr();

  const onVisibility = () => {
    if (!document.hidden) app.render();
  };
  document.addEventListener("visibilitychange", onVisibility);

  return {
    destroy: () => {
      observer.disconnect();
      controls();
      dprQuery?.removeEventListener("change", onDprChange);
      document.removeEventListener("visibilitychange", onVisibility);
      app.destroy({ removeView: true }, { children: true });
    },
    fit: () => camera.fit(),
    zoomIn: () => camera.zoomBy(1.2),
    zoomOut: () => camera.zoomBy(1 / 1.2),
    cellAt: (screenX, screenY) => {
      const point = worldPoint(screenX, screenY);
      return screenToGrid(point.x, point.y);
    },
    setItems: (items) => {
      itemsById.clear();
      for (const item of items) itemsById.set(item.id, item);
      scene?.setItems(items);
    },
    setDecorate: (on) => {
      decorate = on;
      scene?.setDecorate(on);
      if (!on) cancelDrag();
    },
    setSelection: (id) => scene?.setSelection(id),
    cancelDrag,
  };
}
