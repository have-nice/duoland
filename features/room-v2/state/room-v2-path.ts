/**
 * Walking on the dollhouse grid.
 *
 * A walk is four-directional on the 24 x 24 cells. Furniture footprints block
 * cells; rugs and wall pieces do not. The grid is small, so a plain A* with a
 * linear open list is more than fast enough and easy to check offscreen.
 */
import { GRID_SIZE } from "../engine/iso";
import { footprintOf, type PlacedItem } from "./room-v2-model";

export type Cell = { x: number; y: number };

/** 1 = a character cannot stand there. */
export function blockedGrid(items: readonly PlacedItem[]): Uint8Array {
  const grid = new Uint8Array(GRID_SIZE * GRID_SIZE);
  for (const item of items) {
    if (item.layer !== "floor") continue;
    const [width, depth] = footprintOf(item);
    for (let x = Math.max(0, item.cx); x < Math.min(GRID_SIZE, item.cx + width); x += 1) {
      for (let y = Math.max(0, item.cy); y < Math.min(GRID_SIZE, item.cy + depth); y += 1) {
        grid[y * GRID_SIZE + x] = 1;
      }
    }
  }
  return grid;
}

export function inside(cell: Cell): boolean {
  return cell.x >= 0 && cell.y >= 0 && cell.x < GRID_SIZE && cell.y < GRID_SIZE;
}

export function isFree(grid: Uint8Array, cell: Cell): boolean {
  return inside(cell) && grid[cell.y * GRID_SIZE + cell.x] === 0;
}

/**
 * The closest cell a character can stand on, by grid distance (breadth first,
 * so a target inside a sofa lands beside it rather than across the room).
 */
export function nearestFreeCell(grid: Uint8Array, cell: Cell): Cell | null {
  const start = { x: Math.round(cell.x), y: Math.round(cell.y) };
  if (isFree(grid, start)) return start;

  const seen = new Uint8Array(GRID_SIZE * GRID_SIZE);
  const queue: Cell[] = [start];
  const startIndex = start.y * GRID_SIZE + start.x;
  if (inside(start)) seen[startIndex] = 1;

  const steps = [
    { x: 1, y: 0 },
    { x: -1, y: 0 },
    { x: 0, y: 1 },
    { x: 0, y: -1 },
  ];

  while (queue.length > 0) {
    const current = queue.shift() as Cell;
    for (const step of steps) {
      const next = { x: current.x + step.x, y: current.y + step.y };
      if (!inside(next)) continue;
      const index = next.y * GRID_SIZE + next.x;
      if (seen[index]) continue;
      seen[index] = 1;
      if (grid[index] === 0) return next;
      queue.push(next);
    }
  }
  return null;
}

/**
 * Shortest walk from `from` to `to`, avoiding blocked cells. The returned list
 * excludes the start cell and ends on the target. Null when no walk exists.
 */
export function findPath(grid: Uint8Array, from: Cell, to: Cell): Cell[] | null {
  const start = { x: Math.round(from.x), y: Math.round(from.y) };
  const goal = { x: Math.round(to.x), y: Math.round(to.y) };
  if (!inside(goal) || grid[goal.y * GRID_SIZE + goal.x] === 1) return null;

  const key = (cell: Cell) => cell.y * GRID_SIZE + cell.x;
  const open: { cell: Cell; g: number; f: number }[] = [];
  const best = new Map<number, number>();
  const cameFrom = new Map<number, number>();

  const heuristic = (cell: Cell) => Math.abs(cell.x - goal.x) + Math.abs(cell.y - goal.y);
  open.push({ cell: start, g: 0, f: heuristic(start) });
  best.set(key(start), 0);

  const steps = [
    { x: 1, y: 0 },
    { x: -1, y: 0 },
    { x: 0, y: 1 },
    { x: 0, y: -1 },
  ];

  while (open.length > 0) {
    let pick = 0;
    for (let index = 1; index < open.length; index += 1) {
      if (open[index].f < open[pick].f) pick = index;
    }
    const current = open.splice(pick, 1)[0];

    if (current.cell.x === goal.x && current.cell.y === goal.y) {
      const path: Cell[] = [];
      let index = key(current.cell);
      while (index !== key(start)) {
        path.unshift({ x: index % GRID_SIZE, y: Math.floor(index / GRID_SIZE) });
        const previous = cameFrom.get(index);
        if (previous === undefined) return null;
        index = previous;
      }
      return path;
    }

    for (const step of steps) {
      const next = { x: current.cell.x + step.x, y: current.cell.y + step.y };
      if (!inside(next)) continue;
      if (grid[next.y * GRID_SIZE + next.x] === 1) continue;
      const g = current.g + 1;
      const known = best.get(key(next));
      if (known !== undefined && known <= g) continue;
      best.set(key(next), g);
      cameFrom.set(key(next), key(current.cell));
      open.push({ cell: next, g, f: g + heuristic(next) });
    }
  }

  return null;
}

/** True when a straight walk between two cells touches no blocked cell. */
export function pathIsClear(path: readonly Cell[], grid: Uint8Array): boolean {
  return path.every((cell) => inside(cell) && grid[cell.y * GRID_SIZE + cell.x] === 0);
}
