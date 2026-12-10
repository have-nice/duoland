/**
 * Palette for Our Room V2.
 *
 * The furniture is real free pixel art (see `assets/CREDITS.md`); these colours
 * are only for the room shell: walls, skirting, window frames, the void behind
 * the dollhouse and the shadow under the floor plate. They are picked from the
 * art packs so the shell and the furniture belong together.
 */
export const PALETTE = {
  void: 0x14100f,
  wall: 0xd6c4aa,
  wallShade: 0xc4b199,
  wallStripe: 0xcbb89e,
  cap: 0xece0c7,
  capEdge: 0xa08a68,
  baseboard: 0x6e5235,
  baseboardEdge: 0x8a6a49,
  trim: 0xf2e6cd,
  glassNight: 0x2c3a52,
  glassNightLow: 0x4a6280,
  doorway: 0x3a2a20,
  doorwayRoom: 0x6c5744,
  plate: 0x2b211b,
  plateEdge: 0x4a382c,

  // Only used by the code-drawn placeholder atlas (flag off by default).
  floorLight: 0xb98a5a,
  floorDark: 0xa97c4e,
  floorSeam: 0x8a6440,
  rug: 0x8c5a4a,
  shadow: 0x000000,
} as const;
