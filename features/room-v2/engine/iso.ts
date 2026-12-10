/**
 * Isometric grid maths for Our Room V2.
 *
 * The floor is a 24 x 24 tile diamond grid drawn in 2:1 isometric projection:
 * one tile is TILE_WIDTH wide and TILE_HEIGHT tall, with TILE_WIDTH = 2 x
 * TILE_HEIGHT. Screen space is measured from the room's far corner (grid 0,0),
 * so x grows to the right and y grows to the front of the room.
 *
 * The tile is 32 x 16 px: the art packs are drawn about twice as large as one
 * tile, so this keeps the furniture the right size for a 24 x 24 room and the
 * sprites stay at their native pixel size. Nothing here depends on Pixi or the
 * DOM.
 */

export const GRID_SIZE = 24;
export const TILE_WIDTH = 32;
export const TILE_HEIGHT = 16;

/** Height of the back walls, in screen pixels at zoom 1. */
export const WALL_HEIGHT = 96;
/** The thick visible top of each wall. */
export const WALL_CAP = 6;
/** The skirting board at the bottom of each wall. */
export const BASEBOARD = 10;

export type Point = { x: number; y: number };

/** Grid coordinates may be fractional (a point inside a tile). */
export function gridToScreen(gx: number, gy: number): Point {
  return {
    x: (gx - gy) * (TILE_WIDTH / 2),
    y: (gx + gy) * (TILE_HEIGHT / 2),
  };
}

/** Inverse of `gridToScreen`. */
export function screenToGrid(sx: number, sy: number): Point {
  const a = sx / (TILE_WIDTH / 2); // gx - gy
  const b = sy / (TILE_HEIGHT / 2); // gx + gy
  return { x: (a + b) / 2, y: (b - a) / 2 };
}

/** Centre of a whole cell, used to anchor tiles. */
export function cellToScreen(cellX: number, cellY: number): Point {
  return gridToScreen(cellX + 0.5, cellY + 0.5);
}

/**
 * Front corner of a footprint: where the lowest point of the piece's floor
 * diamond sits, and so where a sprite anchored bottom-centre goes.
 */
export function footprintBaseToScreen(cellX: number, cellY: number, width: number, height: number): Point {
  return gridToScreen(cellX + width, cellY + height);
}

/**
 * Painter's order for isometric depth: things with a larger x+y are nearer the
 * viewer and must be drawn later. `bias` breaks ties inside one cell (a lamp
 * standing on a table, a book on a shelf).
 */
export function depthKey(cellX: number, cellY: number, bias = 0): number {
  return (cellX + cellY) * 10 + bias;
}

/** Everything the camera must keep in view, in world pixels at zoom 1. */
export function roomBounds() {
  const halfWidth = (GRID_SIZE * TILE_WIDTH) / 2;
  const floorDepth = GRID_SIZE * TILE_HEIGHT;
  const top = -(WALL_HEIGHT + WALL_CAP);
  return {
    x: -halfWidth,
    y: top,
    width: halfWidth * 2,
    height: floorDepth - top,
  };
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
