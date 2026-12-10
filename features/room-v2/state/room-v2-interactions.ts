/**
 * What a tap on a piece does.
 *
 * The catalogue already carries an `interaction` key per item. This module maps
 * a key to one of four kinds and gives the plain line of text each kind shows.
 * A piece with `none` does nothing at all: no invented behaviour.
 */
import { BY_KEY } from "../assets/catalogue";
import type { SharedState } from "./room-v2-shared";

export type InteractionKind = "light" | "toggle" | "info" | "none";

export function interactionOf(key: string): InteractionKind {
  const value = BY_KEY[key]?.interaction;
  if (value === "light" || value === "toggle" || value === "info") return value;
  return "none";
}

export function isInteractive(key: string): boolean {
  return interactionOf(key) !== "none";
}

export function itemName(key: string): string {
  return BY_KEY[key]?.name ?? "piece";
}

/**
 * One short sentence for a wall piece. Pictures, mirrors and shelves have no
 * moving parts, so they simply say what they are; the room stays calm.
 */
const INFO_LINES: Record<string, string> = {
  "wall.banner.gold": "The gold banner sways a little in the draught.",
  "wall.banner.red": "The red banner is a touch crooked. It looks fine.",
  "wall.mirror.tall": "The standing mirror makes the room look bigger.",
  "wall.mirror.gold": "The gold mirror throws the lamplight back at you.",
  "wall.shelf.jars": "The jars on the shelf hold buttons and dried flowers.",
  "wall.clock": "The clock is two minutes fast, as always.",
  "wall.hanging.plant": "The hanging plant has a new leaf coming.",
};

export function infoLine(key: string): string {
  return INFO_LINES[key] ?? `The ${itemName(key).toLowerCase()} is just where it should be.`;
}

/** The line for a light that has just been switched. */
export function lightLine(key: string, on: boolean): string {
  const name = itemName(key).toLowerCase();
  return on ? `You switch the ${name} on.` : `You switch the ${name} off.`;
}

/** The line for a door or cupboard that has just been opened or closed. */
export function doorLine(key: string, open: boolean): string {
  const name = itemName(key).toLowerCase();
  return open ? `The ${name} opens.` : `The ${name} closes.`;
}

/** The line for a curtain. `key` is a wall opening such as `north:0`. */
export function curtainLine(key: string, closed: boolean): string {
  const side = key.startsWith("west") ? "side" : "front";
  return closed
    ? `You draw the curtain across the ${side} window.`
    : `You open the ${side} window to the night.`;
}

/** The line for a piece that has no interaction, so the tap is not silent. */
export function inertLine(key: string): string {
  return `The ${itemName(key).toLowerCase()} has nothing to switch.`;
}

/** True when a light is on, from the shared switches. */
export function lightIsOn(shared: SharedState, id: string): boolean {
  return !shared.off.includes(id);
}
