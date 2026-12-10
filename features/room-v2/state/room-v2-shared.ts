/**
 * The room-wide switches both people share.
 *
 * They live in `room_v2_configurations.shared_state` (jsonb, at most 600 bytes),
 * the column the table already has for exactly this. Nothing new is stored: an
 * entry is present only when a switch differs from its default, so a quiet room
 * keeps a tiny object.
 *
 * Pure functions only, so the offscreen check can round-trip the same code.
 */
export type SharedState = {
  /** Object ids whose light is switched off. Lights are on by default. */
  off: string[];
  /** Object ids whose door or cupboard is open. Closed by default. */
  open: string[];
  /** Wall opening keys whose curtain is drawn, e.g. `north:0`. Open by default. */
  curtains: string[];
};

export const EMPTY_SHARED: SharedState = { off: [], open: [], curtains: [] };

/** The 600-byte cap on `shared_state`, kept a little under. */
export const SHARED_LIMIT = 580;

function strings(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const out: string[] = [];
  for (const entry of value) {
    if (typeof entry === "string" && entry.length > 0 && entry.length <= 48) out.push(entry);
  }
  return [...new Set(out)];
}

/** Tolerant read: a half-written or older object still loads a usable room. */
export function parseShared(raw: unknown): SharedState {
  if (!raw || typeof raw !== "object") return { ...EMPTY_SHARED };
  const value = raw as Record<string, unknown>;
  return {
    off: strings(value.off),
    open: strings(value.open),
    curtains: strings(value.cur),
  };
}

/** The compact shape that goes into the database. */
export function serializeShared(state: SharedState): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  if (state.off.length > 0) out.off = [...state.off];
  if (state.open.length > 0) out.open = [...state.open];
  if (state.curtains.length > 0) out.cur = [...state.curtains];
  return out;
}

export function sharedBytes(state: SharedState): number {
  return new TextEncoder().encode(JSON.stringify(serializeShared(state))).length;
}

function without(list: string[], value: string): string[] {
  return list.filter((entry) => entry !== value);
}

/** Adds or removes an id from a switch list. */
function setFlag(list: string[], value: string, on: boolean): string[] {
  if (on) return list.includes(value) ? list : [...list, value];
  return without(list, value);
}

export function withLight(state: SharedState, id: string, on: boolean): SharedState {
  return { ...state, off: setFlag(state.off, id, !on) };
}

export function withDoor(state: SharedState, id: string, open: boolean): SharedState {
  return { ...state, open: setFlag(state.open, id, open) };
}

export function withCurtain(state: SharedState, key: string, closed: boolean): SharedState {
  return { ...state, curtains: setFlag(state.curtains, key, closed) };
}

export function isLightOn(state: SharedState, id: string): boolean {
  return !state.off.includes(id);
}

export function isDoorOpen(state: SharedState, id: string): boolean {
  return state.open.includes(id);
}

export function isCurtainClosed(state: SharedState, key: string): boolean {
  return state.curtains.includes(key);
}

/** True when every light in the room is off, so the room can go dark. */
export function allLightsOff(state: SharedState, lightIds: readonly string[]): boolean {
  return lightIds.length > 0 && lightIds.every((id) => state.off.includes(id));
}
