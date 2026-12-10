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
import { interactionOf } from "../state/room-v2-interactions";
import type { Note } from "../state/room-v2-notes";
import { blockedGrid, findPath, isFree, nearestFreeCell } from "../state/room-v2-path";
import type { SharedState } from "../state/room-v2-shared";
import { IsoCamera } from "./camera";
import type { Facing } from "./character";
import { GRID_SIZE, roomBounds, screenToGrid } from "./iso";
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
  /** The owner's character moved; fires about once a frame while walking. */
  onSelfMove: (state: CharacterPosition) => void;
  /** A note was tapped in view mode. */
  onNoteTap: (id: string) => void;
  /** The pointer entered or left a note, for the hover card. */
  onNoteHover: (id: string | null) => void;
  /** A spot was tapped while the note form is open. */
  onNotePlace: (spot: { face: "wall" | "floor"; x: number; y: number }) => void;
  /** An interactive piece was tapped in view mode. */
  onInteract: (id: string) => void;
  /** A window was tapped in view mode. */
  onToggleWindow: (key: string) => void;
};

export type CharacterPosition = { x: number; y: number; facing: Facing; walking: boolean };
export type CharacterLookInput = { name: string; palette: number };

const SELF_ID = "self";
const PARTNER_ID = "partner";

function variantOf(palette: number): "a" | "b" {
  return palette % 2 === 0 ? "a" : "b";
}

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
  /** Creates or renames the owner's character. */
  setSelf: (look: CharacterLookInput) => void;
  /** Creates, renames or (with null) removes the partner's character. */
  setPartner: (look: CharacterLookInput | null) => void;
  /** Jump the owner's character to a cell, e.g. on load. */
  placeSelf: (cell: DropCell, facing: Facing) => void;
  /** Jump the partner's character to a cell, e.g. after a reconnect. */
  placePartner: (cell: DropCell, facing: Facing) => void;
  /** Move the partner smoothly to a broadcast cell. */
  glidePartner: (cell: DropCell, facing: Facing) => void;
  /** Walk the owner's character to a cell. False when there is no walk. */
  walkTo: (cell: DropCell) => boolean;
  setNotes: (notes: readonly Note[]) => void;
  setNoteSelection: (id: string | null) => void;
  setSharedState: (state: SharedState) => void;
  /** While on, a tap in the room picks a spot for a new note. */
  setNoteMode: (on: boolean) => void;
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

  /* ------------------------------------------------------------ characters */

  let lastReport: CharacterPosition | null = null;
  let noteMode = false;
  let hoveredNote: string | null = null;

  const kick = () => {
    if (!app.ticker.started) app.ticker.start();
  };

  const reportSelf = (walking: boolean) => {
    const self = scene?.character(SELF_ID);
    if (!self) return;
    const { x, y } = self.position;
    const facing = self.direction;
    const previous = lastReport;
    if (
      previous &&
      Math.abs(previous.x - x) < 0.02 &&
      Math.abs(previous.y - y) < 0.02 &&
      previous.facing === facing &&
      previous.walking === walking
    ) {
      return;
    }
    lastReport = { x, y, facing, walking };
    callbacks.onSelfMove(lastReport);
  };

  const tick = () => {
    const delta = Math.min(0.1, app.ticker.deltaMS / 1000);
    const moving = scene?.tickCharacters(delta) ?? false;
    if (!scene) {
      app.ticker.stop();
      return;
    }
    app.render();
    reportSelf(moving);
    if (!moving) app.ticker.stop();
  };
  app.ticker.add(tick);

  const walkTo = (cell: DropCell): boolean => {
    if (!scene || decorate) return false;
    const self = scene.character(SELF_ID);
    if (!self) return false;

    const grid = blockedGrid(scene.placedItems());
    const from = { x: Math.round(self.position.x), y: Math.round(self.position.y) };
    let goal = { x: Math.round(cell.x), y: Math.round(cell.y) };
    if (goal.x < 0 || goal.y < 0 || goal.x >= GRID_SIZE || goal.y >= GRID_SIZE) return false;
    if (!isFree(grid, goal)) {
      const free = nearestFreeCell(grid, goal);
      if (!free) return false;
      goal = free;
    }
    const path = findPath(grid, from, goal);
    if (!path || path.length === 0) return false;
    self.walk(path);
    kick();
    return true;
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
    walk: (x, y) => {
      if (!scene || decorate) return;
      const point = worldPoint(x, y);

      // A new note wins over everything, then a note, a window and furniture.
      if (noteMode) {
        callbacks.onNotePlace(scene.noteSpotAt(point.x, point.y));
        return;
      }

      const note = scene.noteAt(point.x, point.y);
      if (note) {
        callbacks.onNoteTap(note);
        return;
      }

      const window = scene.openingAt(point.x, point.y);
      if (window) {
        callbacks.onToggleWindow(window);
        return;
      }

      const id = scene.hitTest(point.x, point.y);
      if (id) {
        const item = itemsById.get(id);
        if (item && interactionOf(item.key) !== "none") {
          callbacks.onInteract(id);
          return;
        }
      }

      walkTo(screenToGrid(point.x, point.y));
    },
    hover: (x, y) => {
      if (!scene) return;
      const point = worldPoint(x, y);
      const id = scene.noteAt(point.x, point.y);
      if (id === hoveredNote) return;
      hoveredNote = id;
      callbacks.onNoteHover(id);
    },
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
      // Leaving decorate mode returns characters to normal: nothing to reset
      // except a walk that decorate mode already blocked.
      app.render();
    },
    setSelection: (id) => scene?.setSelection(id),
    cancelDrag,
    setSelf: (look) => {
      const actor = scene?.addCharacter(SELF_ID, { name: look.name, variant: variantOf(look.palette) });
      if (actor) reportSelf(actor.isMoving);
      app.render();
    },
    setPartner: (look) => {
      if (!scene) return;
      if (!look) {
        scene.removeCharacter(PARTNER_ID);
        app.render();
        return;
      }
      scene.addCharacter(PARTNER_ID, { name: look.name, variant: variantOf(look.palette) });
      app.render();
    },
    placeSelf: (cell, facing) => {
      const actor = scene?.character(SELF_ID);
      if (!actor) return;
      actor.place(cell.x, cell.y, facing);
      reportSelf(false);
      app.render();
    },
    placePartner: (cell, facing) => {
      const actor = scene?.character(PARTNER_ID);
      if (!actor) return;
      actor.place(cell.x, cell.y, facing);
      app.render();
    },
    glidePartner: (cell, facing) => {
      const actor = scene?.character(PARTNER_ID);
      if (!actor) return;
      actor.glideTo(cell.x, cell.y, facing);
      kick();
    },
    walkTo,
    setNotes: (notes) => {
      scene?.setNotes(notes);
      app.render();
    },
    setNoteSelection: (id) => {
      scene?.setNoteSelection(id);
      app.render();
    },
    setSharedState: (state) => {
      scene?.setSharedState(state);
      app.render();
    },
    setNoteMode: (on) => {
      noteMode = on;
      canvas.style.cursor = on ? "crosshair" : "grab";
    },
  };
}
