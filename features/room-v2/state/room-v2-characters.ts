/**
 * Character state for Our Room V2.
 *
 * One row in `room_v2_character_states` per person per room holds the look and
 * the place the character stands (the table's `home_cell_*`), so a reload puts
 * the character back where it was left. Walking between saves lives only in
 * memory and in the Realtime broadcast.
 *
 * This module is shared by the server action and the browser, so it must not
 * import Pixi or anything from the engine.
 */
export type Facing = "down" | "up" | "left" | "right";

/** The eight values the table allows; four of them are used. */
export type DbFacing = "n" | "ne" | "e" | "se" | "s" | "sw" | "w" | "nw";

export const TO_DB_FACING: Record<Facing, DbFacing> = {
  down: "s",
  up: "n",
  left: "w",
  right: "e",
};

export function fromDbFacing(value: string): Facing {
  if (value === "n" || value === "nw" || value === "ne") return "up";
  if (value === "w") return "left";
  if (value === "e") return "right";
  return "down";
}

/** The row as it comes back from Supabase. */
export type CharacterRow = {
  user_id: string;
  sprite_key: string;
  palette: number;
  facing: string;
  home_cell_x: number;
  home_cell_y: number;
  revision: number;
};

/** What the engine needs to draw one character. */
export type CharacterState = {
  userId: string;
  name: string;
  spriteKey: string;
  palette: number;
  x: number;
  y: number;
  facing: Facing;
  revision: number;
};

/** Where a character stands before it has ever moved. */
export const START_CELL: Record<"owner" | "partner", { x: number; y: number; facing: Facing }> = {
  owner: { x: 7, y: 15, facing: "down" },
  partner: { x: 16, y: 15, facing: "down" },
};

/**
 * Two palettes cut from the same sheet tell the two people apart: the room's
 * owner is the red guest, the partner the teal one.
 */
export function paletteForRole(role: "owner" | "partner"): number {
  return role === "owner" ? 0 : 1;
}

export function characterFromRow(row: CharacterRow, name: string): CharacterState {
  return {
    userId: row.user_id,
    name,
    spriteKey: row.sprite_key,
    palette: Math.max(0, Math.min(1, row.palette)),
    x: row.home_cell_x,
    y: row.home_cell_y,
    facing: fromDbFacing(row.facing),
    revision: row.revision,
  };
}

/** Fallback when nobody has a stored row yet. */
export function defaultCharacter(
  userId: string,
  name: string,
  role: "owner" | "partner",
): CharacterState {
  const start = START_CELL[role];
  return {
    userId,
    name,
    spriteKey: "guest",
    palette: paletteForRole(role),
    x: start.x,
    y: start.y,
    facing: start.facing,
    revision: 0,
  };
}
