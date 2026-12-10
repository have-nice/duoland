/**
 * Sticky notes for Our Room V2.
 *
 * A note is a short plain-text message pinned to a wall cell or laid on a floor
 * cell. The table already exists (`room_v2_notes`); nothing here needs a schema
 * change. This module is shared by the server action, the renderer and the
 * offscreen check, so the screen position of a note is written once.
 *
 * Pure functions and types only: no React, no Pixi.
 */
export type NoteFace = "wall" | "floor";
export type NoteColour = "butter" | "peach" | "mint" | "lilac" | "sky" | "rose";

/** The longest message the table accepts (`char_length(body) between 1 and 280`). */
export const NOTE_MAX = 280;

export const NOTE_COLOURS: { id: NoteColour; label: string; paper: string; ink: string }[] = [
  { id: "butter", label: "Butter", paper: "#f5dfa0", ink: "#4a3a17" },
  { id: "peach", label: "Peach", paper: "#f6c4a8", ink: "#4d2a1b" },
  { id: "mint", label: "Mint", paper: "#bfe4c8", ink: "#1f4433" },
  { id: "lilac", label: "Lilac", paper: "#d6c7ee", ink: "#382a55" },
  { id: "sky", label: "Sky", paper: "#bcd9f2", ink: "#1d3a52" },
  { id: "rose", label: "Rose", paper: "#f3bfc9", ink: "#4d2030" },
];

export const DEFAULT_COLOUR: NoteColour = "butter";

export function colourOf(value: string): NoteColour {
  return NOTE_COLOURS.some((entry) => entry.id === value) ? (value as NoteColour) : DEFAULT_COLOUR;
}

export function paperOf(value: string): { paper: string; ink: string } {
  const match = NOTE_COLOURS.find((entry) => entry.id === colourOf(value));
  return match ?? NOTE_COLOURS[0];
}

/** One row of `room_v2_notes`, as the client needs it. */
export type NoteRow = {
  id: string;
  body: string;
  color: string;
  face: string;
  cell_x: number;
  cell_y: number;
  rotation: number;
  revision: number;
  created_by: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
};

export type Note = {
  id: string;
  body: string;
  colour: NoteColour;
  face: NoteFace;
  cellX: number;
  cellY: number;
  revision: number;
  authorId: string;
  authorName: string;
  createdAt: string;
  updatedAt: string;
  /** True until the row exists (a saved note is never pending). */
  pending?: boolean;
};

export function noteFromRow(row: NoteRow, names: Record<string, string>): Note {
  return {
    id: row.id,
    body: row.body,
    colour: colourOf(row.color),
    face: row.face === "floor" ? "floor" : "wall",
    cellX: row.cell_x,
    cellY: row.cell_y,
    revision: row.revision,
    authorId: row.created_by,
    authorName: names[row.created_by] ?? "Someone",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Where a note is drawn, in world pixels at zoom 1.
 *
 * Wall notes sit on the back walls. The room has two: the north wall runs from
 * grid (0, 0) to (24, 0) and the west wall from (0, 0) to (0, 24); each cell
 * along it is 16 px wide and leans 8 px. Floor notes sit on the centre of their
 * diamond. The same formula is repeated in `scripts/room-v2-note-light-test.py`.
 */
export function noteScreen(note: Pick<Note, "face" | "cellX" | "cellY">): { x: number; y: number } {
  if (note.face === "wall") {
    if (note.cellY === 0) {
      return { x: (note.cellX + 0.5) * 16, y: (note.cellX + 0.5) * 8 - 44 };
    }
    return { x: -(note.cellY + 0.5) * 16, y: (note.cellY + 0.5) * 8 - 44 };
  }
  return { x: (note.cellX - note.cellY) * 16, y: (note.cellX + note.cellY + 1) * 8 };
}

/** Painter's order for a floor note: above the furniture standing on that cell. */
export function noteDepth(note: Pick<Note, "face" | "cellX" | "cellY">): number {
  if (note.face === "wall") return 1;
  return (note.cellX + note.cellY) * 10 + 8;
}

/** The cell a note occupies, clamped into the room. */
export function noteCell(cellX: number, cellY: number): { x: number; y: number } {
  return {
    x: Math.max(0, Math.min(23, Math.round(cellX))),
    y: Math.max(0, Math.min(23, Math.round(cellY))),
  };
}

/** Which side of the room a wall note hangs on, from its two cells. */
export function wallSideOf(note: Pick<Note, "face" | "cellX" | "cellY">): "north" | "west" | null {
  if (note.face !== "wall") return null;
  if (note.cellY === 0) return "north";
  if (note.cellX === 0) return "west";
  return null;
}

/**
 * Turns a tap into a note spot. A tap above the floor line lands on the closer
 * back wall; a tap on the floor stays on the floor.
 */
export function noteSpotFromGrid(gx: number, gy: number): { face: NoteFace; x: number; y: number } {
  const aboveNorth = gy < 0;
  const aboveWest = gx < 0;
  if (aboveNorth && !aboveWest) return { face: "wall", ...noteCell(gx, 0) };
  if (aboveWest && !aboveNorth) return { face: "wall", ...noteCell(0, gy) };
  if (aboveNorth && aboveWest) {
    return Math.abs(gy) <= Math.abs(gx)
      ? { face: "wall", ...noteCell(gx, 0) }
      : { face: "wall", ...noteCell(0, gy) };
  }
  return { face: "floor", ...noteCell(gx, gy) };
}

/** "Sam wrote this 5 minutes ago" in plain words. */
export function noteTime(iso: string, now = Date.now()): string {
  const then = Date.parse(iso);
  if (Number.isNaN(then)) return "just now";
  const seconds = Math.max(0, Math.round((now - then) / 1000));
  if (seconds < 45) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"} ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? "" : "s"} ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days} day${days === 1 ? "" : "s"} ago`;
  return new Date(then).toLocaleDateString();
}
