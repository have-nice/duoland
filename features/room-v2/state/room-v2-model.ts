/**
 * The placement model for Our Room V2: what a placed piece is, how it maps to a
 * `room_v2_objects` row, and the rules for a legal drop.
 *
 * Pure functions only — no React, no Pixi — so the editor, the renderer and the
 * offscreen checks all agree on the same numbers.
 */
import { BY_KEY, type CatalogueItem } from "../assets/catalogue";
import { GRID_SIZE, depthKey } from "../engine/iso";
import { wallCellBlocked, wallSideFor } from "../engine/room-shape";

export type Rotation = 0 | 90 | 180 | 270;
export type Layer = "floor" | "rug" | "wall";

export type PlacedItem = {
  /** Database id, or `new:<n>` until the row exists. */
  id: string;
  /** Catalogue key. Dots in the key become underscores in the database. */
  key: string;
  layer: Layer;
  /** Back corner cell of the footprint. */
  cx: number;
  cy: number;
  rotation: Rotation;
  flip: boolean;
  /** 0..8 levels of 10 px; raises a lamp onto a table or a picture onto a wall. */
  elevation: number;
  /** -4..4 tie-breaker inside one cell. */
  zBias: number;
  /** Row revision, 0 until saved. */
  revision: number;
};

/** One row of `room_v2_objects`, as the client needs it. */
export type RoomV2Row = {
  id: string;
  catalogue_id: string;
  layer: string;
  cell_x: number;
  cell_y: number;
  elevation: number;
  rotation: number;
  flip: boolean;
  z_bias: number;
  revision: number;
};

/** The database accepts `^[a-z0-9_]{3,40}$`, so catalogue dots travel as underscores. */
export function storageId(key: string): string {
  return key.replace(/\./g, "_");
}

export function catalogueKey(storage: string): string {
  return storage.replace(/_/g, ".");
}

export function itemMeta(item: PlacedItem): CatalogueItem | undefined {
  return BY_KEY[item.key];
}

/** Footprint in cells, with width and depth swapped on a quarter turn. */
export function footprintOf(item: Pick<PlacedItem, "key" | "rotation">): [number, number] {
  const base = BY_KEY[item.key]?.footprint ?? [1, 1];
  const quarter = item.rotation === 90 || item.rotation === 270;
  return quarter ? [base[1], base[0]] : base;
}

/** True when the sprite has to be drawn mirrored. */
export function isMirrored(item: Pick<PlacedItem, "key" | "rotation" | "flip">): boolean {
  const canFlip = BY_KEY[item.key]?.flip ?? false;
  const quarter = item.rotation === 90 || item.rotation === 270;
  return item.flip !== (quarter && canFlip);
}

export function liftPixels(item: Pick<PlacedItem, "elevation">): number {
  return item.elevation * 10;
}

/** Painter's order key for a placed piece (wall art sits between wall and floor). */
export function depthOf(item: PlacedItem): number {
  const [width, depth] = footprintOf(item);
  return depthKey(item.cx + width - 1, item.cy + depth - 1, item.zBias);
}

export function itemCells(item: PlacedItem): { x: number; y: number }[] {
  const [width, depth] = footprintOf(item);
  const cells: { x: number; y: number }[] = [];
  for (let x = item.cx; x < item.cx + width; x += 1) {
    for (let y = item.cy; y < item.cy + depth; y += 1) cells.push({ x, y });
  }
  return cells;
}

/** Wall pieces must stand on a back wall; floor pieces only need to fit inside the room. */
export function isPlacementLegal(
  item: Pick<PlacedItem, "key" | "layer" | "cx" | "cy" | "rotation">,
): boolean {
  const [width, depth] = footprintOf(item);
  if (item.cx < 0 || item.cy < 0) return false;
  if (item.cx + width > GRID_SIZE || item.cy + depth > GRID_SIZE) return false;

  if (item.layer !== "wall") return true;
  if (width !== 1 && depth !== 1) return false;

  const side = wallSideFor(item.cx, item.cy);
  if (!side) return false;
  return !wallCellBlocked(side, item.cx, item.cy, width, depth);
}

export function rowsToItems(rows: readonly RoomV2Row[]): PlacedItem[] {
  return rows.map((row) => ({
    id: row.id,
    key: catalogueKey(row.catalogue_id),
    layer: (row.layer as Layer) ?? "floor",
    cx: row.cell_x,
    cy: row.cell_y,
    rotation: (row.rotation as Rotation) ?? 0,
    flip: row.flip,
    elevation: row.elevation,
    zBias: row.z_bias,
    revision: row.revision,
  }));
}

/** What the browser sends up; one entry per changed row. */
export type SaveOps = {
  inserts: {
    clientId: string;
    key: string;
    layer: Layer;
    cx: number;
    cy: number;
    rotation: Rotation;
    flip: boolean;
    elevation: number;
    zBias: number;
  }[];
  updates: {
    id: string;
    revision: number;
    cx: number;
    cy: number;
    rotation: Rotation;
    flip: boolean;
    elevation: number;
    zBias: number;
  }[];
  deletes: { id: string; revision: number }[];
};

export function emptyOps(): SaveOps {
  return { inserts: [], updates: [], deletes: [] };
}

export function opsCount(ops: SaveOps): number {
  return ops.inserts.length + ops.updates.length + ops.deletes.length;
}

function sameShape(a: PlacedItem, b: PlacedItem): boolean {
  return (
    a.key === b.key &&
    a.cx === b.cx &&
    a.cy === b.cy &&
    a.rotation === b.rotation &&
    a.flip === b.flip &&
    a.elevation === b.elevation &&
    a.zBias === b.zBias &&
    a.layer === b.layer
  );
}

/**
 * Works out the smallest set of writes that turns `baseline` (what the database
 * holds) into `current` (what the person sees). Used for every save, so a drag,
 * a nudge, an undo and a redo all go through the same path.
 */
export function diffOps(current: readonly PlacedItem[], baseline: readonly PlacedItem[]): SaveOps {
  const ops = emptyOps();
  const byId = new Map(baseline.map((item) => [item.id, item]));

  for (const item of current) {
    const before = byId.get(item.id);
    if (!before) {
      ops.inserts.push({
        clientId: item.id,
        key: item.key,
        layer: item.layer,
        cx: item.cx,
        cy: item.cy,
        rotation: item.rotation,
        flip: item.flip,
        elevation: item.elevation,
        zBias: item.zBias,
      });
      continue;
    }
    if (sameShape(before, item)) continue;
    ops.updates.push({
      id: item.id,
      revision: before.revision,
      cx: item.cx,
      cy: item.cy,
      rotation: item.rotation,
      flip: item.flip,
      elevation: item.elevation,
      zBias: item.zBias,
    });
  }

  const kept = new Set(current.map((item) => item.id));
  for (const item of baseline) {
    if (!kept.has(item.id)) ops.deletes.push({ id: item.id, revision: item.revision });
  }

  return ops;
}

/** Every rotation the catalogue allows for a key, smallest first. */
export function rotationsOf(key: string): Rotation[] {
  const allowed = BY_KEY[key]?.rotations ?? [0];
  return allowed as Rotation[];
}

export function nextRotation(item: Pick<PlacedItem, "key" | "rotation">): Rotation | null {
  const allowed = rotationsOf(item.key);
  if (allowed.length < 2) return null;
  const index = allowed.indexOf(item.rotation);
  return allowed[(index + 1) % allowed.length] ?? allowed[0];
}

export function canRotate(key: string): boolean {
  return rotationsOf(key).length > 1;
}

export function canFlip(key: string): boolean {
  return BY_KEY[key]?.flip ?? false;
}

/** A fresh item for the catalogue panel; the caller gives it a temp id. */
export function newItem(key: string, id: string): PlacedItem | null {
  const meta = BY_KEY[key];
  if (!meta) return null;
  return {
    id,
    key,
    layer: meta.layer,
    cx: 0,
    cy: 0,
    rotation: 0,
    flip: false,
    elevation: 0,
    zBias: 0,
    revision: 0,
  };
}
