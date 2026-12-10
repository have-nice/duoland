/**
 * The dollhouse room: patterned floor, two back walls with baseboards, window
 * openings and a doorway, then the furniture painted in isometric depth order.
 *
 * The scene is imperative on purpose. React owns the list of placed pieces and
 * calls `setItems`; the scene keeps one sprite per piece, so a drag only moves a
 * sprite and never re-renders the page.
 */
import { Container, Graphics, Sprite, type Texture } from "pixi.js";

import { BY_KEY } from "../assets/catalogue";
import type { Atlas } from "../assets/manifest";
import {
  footprintOf,
  isMirrored,
  liftPixels,
  type PlacedItem,
  depthOf,
} from "../state/room-v2-model";
import {
  BASEBOARD,
  GRID_SIZE,
  TILE_HEIGHT,
  TILE_WIDTH,
  WALL_CAP,
  WALL_HEIGHT,
  cellToScreen,
  footprintBaseToScreen,
  gridToScreen,
  screenToGrid,
} from "./iso";
import {
  noteDepth,
  noteScreen,
  noteSpotFromGrid,
  paperOf,
  type Note,
} from "../state/room-v2-notes";
import { interactionOf } from "../state/room-v2-interactions";
import {
  EMPTY_SHARED,
  allLightsOff,
  isCurtainClosed,
  isLightOn,
  type SharedState,
} from "../state/room-v2-shared";
import { CharacterActor, type CharacterLook } from "./character";
import { PALETTE } from "./palette";
import {
  OPENINGS,
  WINDOW_SILL,
  WINDOW_TOP,
  WINDOWS,
  type WallSide,
} from "./room-shape";

const EDGE = (GRID_SIZE * TILE_HEIGHT) / 2; // 192: screen y at the far floor corner

/** A point on the floor edge of a back wall, t = 0..1 along that wall. */
function edgePoint(side: WallSide, t: number): { x: number; y: number } {
  return side === "north" ? { x: t * EDGE * 2, y: t * EDGE } : { x: -t * EDGE * 2, y: t * EDGE };
}

/** Which container a piece paints into. Wall art is behind everything. */
function layerRank(layer: string): number {
  if (layer === "wall") return 0;
  if (layer === "rug") return 1;
  return 2;
}

export class RoomScene {
  readonly world = new Container();
  private readonly plate = new Container();
  private readonly walls = new Container();
  private readonly floor = new Container();
  private readonly wallArt = new Container();
  private readonly rugs = new Container();
  private readonly objects = new Container();
  /** Characters sort with the furniture, so a sofa can hide them. */
  private readonly actors = new Container();
  /** Sticky notes paint above the furniture they sit on. */
  private readonly notes = new Container();
  /** Warm pools under the lamps, and the dark of a room with every light off. */
  private readonly glow = new Graphics();
  private readonly dim = new Graphics();
  /** Name labels stay above everything, so they never disappear. */
  private readonly labels = new Container();
  private readonly overlay = new Container();
  /** Curtains drawn over the windows; rebuilt when a window is opened. */
  private readonly curtains = new Graphics();

  private readonly grid = new Graphics();
  private readonly highlight = new Graphics();
  private readonly marker = new Graphics();

  private readonly sprites = new Map<string, Sprite>();
  private readonly items = new Map<string, PlacedItem>();
  private readonly characters = new Map<string, CharacterActor>();
  private readonly noteSprites = new Map<string, { root: Container; art: Graphics }>();
  private readonly noteData = new Map<string, Note>();
  private noteSelected: string | null = null;
  private shared: SharedState = { ...EMPTY_SHARED };
  private selectedId: string | null = null;
  private decorate = false;
  private dragging: string | null = null;

  constructor(private readonly atlas: Atlas) {
    this.world.addChild(
      this.plate,
      this.walls,
      this.floor,
      this.wallArt,
      this.rugs,
      this.glow,
      this.objects,
      this.actors,
      this.notes,
      this.dim,
      this.labels,
      this.overlay,
    );
    for (const layer of [this.wallArt, this.rugs, this.objects, this.actors, this.notes]) {
      layer.sortableChildren = true;
    }
    this.walls.addChild(this.curtains);
    this.overlay.addChild(this.grid, this.highlight, this.marker);

    this.buildFloor();
    this.buildWalls();
    this.buildGrid();
  }

  /* ----------------------------------------------------------------- floor */

  private buildFloor(): void {
    for (let y = 0; y < GRID_SIZE; y += 1) {
      for (let x = 0; x < GRID_SIZE; x += 1) {
        const key = (x + y) % 7 === 0 ? "floor.wood.dark" : "floor.wood";
        const tile = new Sprite(this.atlas.get(key));
        tile.anchor.set(0.5);
        const centre = cellToScreen(x, y);
        tile.position.set(centre.x, centre.y);
        this.floor.addChild(tile);
      }
    }

    // The dark plate under the house, so the floor does not float in the void.
    const outline = [
      0, TILE_HEIGHT / 2,
      EDGE * 2, EDGE + TILE_HEIGHT / 2,
      0, EDGE * 2 + TILE_HEIGHT / 2,
      -EDGE * 2, EDGE + TILE_HEIGHT / 2,
    ];
    const plate = new Graphics().poly(outline).fill(PALETTE.plate);
    plate.poly(outline).stroke({ width: 2, color: PALETTE.plateEdge, alpha: 0.9 });
    this.plate.addChild(plate);
  }

  /* ----------------------------------------------------------------- walls */

  private buildWalls(): void {
    const wall = new Graphics();

    for (const side of ["north", "west"] as const) {
      const a = edgePoint(side, 0);
      const b = edgePoint(side, 1);

      wall
        .poly([a.x, a.y, b.x, b.y, b.x, b.y - WALL_HEIGHT, a.x, a.y - WALL_HEIGHT])
        .fill(PALETTE.wall);

      const rail = WALL_HEIGHT * 0.42;
      wall
        .poly([a.x, a.y - BASEBOARD, b.x, b.y - BASEBOARD, b.x, b.y - rail, a.x, a.y - rail])
        .fill(PALETTE.wallShade);
      wall
        .moveTo(a.x, a.y - rail)
        .lineTo(b.x, b.y - rail)
        .stroke({ width: 3, color: PALETTE.baseboard, alpha: 0.85 });
      wall
        .moveTo(a.x, a.y - rail - 3)
        .lineTo(b.x, b.y - rail - 3)
        .stroke({ width: 1, color: PALETTE.cap, alpha: 0.9 });

      for (let i = 1; i < 12; i += 1) {
        const p = edgePoint(side, i / 12);
        wall
          .moveTo(p.x, p.y)
          .lineTo(p.x, p.y - WALL_HEIGHT)
          .stroke({ width: 1, color: PALETTE.wallStripe, alpha: 0.45 });
      }

      wall
        .poly([a.x, a.y, b.x, b.y, b.x, b.y - BASEBOARD, a.x, a.y - BASEBOARD])
        .fill(PALETTE.baseboard);
      wall
        .moveTo(a.x, a.y - BASEBOARD)
        .lineTo(b.x, b.y - BASEBOARD)
        .stroke({ width: 1, color: PALETTE.baseboardEdge, alpha: 0.9 });

      wall
        .poly([
          a.x, a.y - WALL_HEIGHT,
          b.x, b.y - WALL_HEIGHT,
          b.x, b.y - WALL_HEIGHT + WALL_CAP,
          a.x, a.y - WALL_HEIGHT + WALL_CAP,
        ])
        .fill(PALETTE.cap);
      wall
        .moveTo(a.x, a.y - WALL_HEIGHT)
        .lineTo(b.x, b.y - WALL_HEIGHT)
        .stroke({ width: 1, color: PALETTE.capEdge, alpha: 0.9 });
    }

    this.walls.addChild(wall);

    // Openings come from `room-shape.ts`, the same list the drop rules use.
    for (const opening of OPENINGS) {
      if (opening.kind === "window") {
        this.drawWindow(wall, opening.side, opening.from, opening.to, 44, 88);
      } else {
        this.drawDoorway(wall, opening.side, opening.from, opening.to);
      }
    }
  }

  private drawWindow(g: Graphics, side: WallSide, t0: number, t1: number, sill: number, top: number): void {
    const a = edgePoint(side, t0);
    const b = edgePoint(side, t1);

    const quad = (inset: number) => [
      a.x + inset, a.y + inset / 2 - sill,
      b.x - inset, b.y - inset / 2 - sill,
      b.x - inset, b.y - inset / 2 - top,
      a.x + inset, a.y + inset / 2 - top,
    ];

    g.poly(quad(0)).fill(PALETTE.trim);
    g.poly(quad(3)).fill(PALETTE.glassNight);

    const glowA = edgePoint(side, t0 + (t1 - t0) * 0.14);
    const glowB = edgePoint(side, t1 - (t1 - t0) * 0.14);
    g.poly([
      glowA.x, glowA.y - sill + 4,
      glowB.x, glowB.y - sill + 4,
      glowB.x, glowB.y - sill - 16,
      glowA.x, glowA.y - sill - 16,
    ]).fill({ color: PALETTE.glassNightLow, alpha: 0.75 });

    const mid = edgePoint(side, (t0 + t1) / 2);
    g.moveTo(mid.x, mid.y - sill).lineTo(mid.x, mid.y - top).stroke({ width: 2, color: PALETTE.trim });
    const midHeight = sill + (top - sill) / 2;
    const hA = edgePoint(side, t0);
    const hB = edgePoint(side, t1);
    g.moveTo(hA.x, hA.y - midHeight).lineTo(hB.x, hB.y - midHeight).stroke({ width: 2, color: PALETTE.trim });

    g.poly([a.x, a.y - sill, b.x, b.y - sill, b.x, b.y - sill - 3, a.x, a.y - sill - 3]).fill(PALETTE.capEdge);
  }

  private drawDoorway(g: Graphics, side: WallSide, t0: number, t1: number): void {
    const a = edgePoint(side, t0);
    const b = edgePoint(side, t1);
    const height = 78;

    g.poly([a.x, a.y, b.x, b.y, b.x, b.y - height, a.x, a.y - height]).fill(PALETTE.trim);

    const inner = (inset: number) => [
      a.x + inset, a.y + inset / 2,
      b.x - inset, b.y - inset / 2,
      b.x - inset, b.y - inset / 2 - height + inset,
      a.x + inset, a.y + inset / 2 - height + inset,
    ];

    g.poly(inner(4)).fill(PALETTE.doorway);
    g.poly([
      a.x + 8, a.y + 4,
      b.x - 8, b.y - 4,
      b.x - 8, b.y - 4 - height * 0.55,
      a.x + 8, a.y + 4 - height * 0.55,
    ]).fill({ color: PALETTE.doorwayRoom, alpha: 0.55 });
  }

  /* ------------------------------------------------------------------ grid */

  private buildGrid(): void {
    for (let y = 0; y < GRID_SIZE; y += 1) {
      for (let x = 0; x < GRID_SIZE; x += 1) {
        const top = gridToScreen(x, y);
        const right = gridToScreen(x + 1, y);
        const bottom = gridToScreen(x + 1, y + 1);
        const left = gridToScreen(x, y + 1);
        this.grid
          .poly([top.x, top.y, right.x, right.y, bottom.x, bottom.y, left.x, left.y])
          .stroke({ width: 1, color: 0xffffff, alpha: 0.16 });
      }
    }
    this.grid.visible = false;
  }

  setDecorate(on: boolean): void {
    this.decorate = on;
    // Characters never block a drag or a selection in decorate mode.
    this.actors.eventMode = "none";
    this.grid.visible = on;
    this.marker.visible = on;
    this.highlight.visible = on;
    if (!on) this.setHighlight(null, true);
    this.redrawMarker();
  }

  /* ------------------------------------------------------------- furniture */

  setItems(items: readonly PlacedItem[]): void {
    const seen = new Set<string>();

    for (const item of items) {
      if (!BY_KEY[item.key] || !this.atlas.has(item.key)) continue;
      seen.add(item.id);
      this.items.set(item.id, item);

      let sprite = this.sprites.get(item.id);
      if (!sprite) {
        sprite = new Sprite(this.atlas.get(item.key));
        sprite.anchor.set(0.5, 1);
        sprite.label = item.key;
        this.sprites.set(item.id, sprite);
      } else if (sprite.texture !== this.atlas.get(item.key)) {
        sprite.texture = this.atlas.get(item.key);
        sprite.label = item.key;
      }

      this.positionSprite(item, sprite);
      const target = this.containerFor(item.layer);
      if (sprite.parent !== target) target.addChild(sprite);
    }

    for (const [id, sprite] of [...this.sprites]) {
      if (seen.has(id)) continue;
      sprite.removeFromParent();
      sprite.destroy();
      this.sprites.delete(id);
      this.items.delete(id);
    }

    this.redrawMarker();
    this.applyShared();
  }

  private containerFor(layer: string): Container {
    if (layer === "wall") return this.wallArt;
    if (layer === "rug") return this.rugs;
    return this.objects;
  }

  private positionSprite(item: PlacedItem, sprite: Sprite): void {
    const [width, depth] = footprintOf(item);
    const base = footprintBaseToScreen(item.cx, item.cy, width, depth);
    sprite.position.set(base.x, base.y - liftPixels(item));
    sprite.scale.x = isMirrored(item) ? -1 : 1;
    sprite.zIndex = depthOf(item);
  }

  setSelection(id: string | null): void {
    this.selectedId = id;
    this.redrawMarker();
  }

  /** Footprint highlight for the cell a dragged or hovered piece would land on. */
  setHighlight(cells: { x: number; y: number }[] | null, valid = true): void {
    this.highlight.clear();
    if (!this.decorate || !cells || cells.length === 0) return;
    const colour = valid ? 0xffffff : 0xff6b6b;
    for (const cell of cells) this.drawCellDiamond(this.highlight, cell.x, cell.y, colour, valid ? 0.3 : 0.34);
  }

  private drawCellDiamond(g: Graphics, x: number, y: number, colour: number, alpha: number): void {
    const top = gridToScreen(x, y);
    const right = gridToScreen(x + 1, y);
    const bottom = gridToScreen(x + 1, y + 1);
    const left = gridToScreen(x, y + 1);
    g.poly([top.x, top.y, right.x, right.y, bottom.x, bottom.y, left.x, left.y]).fill({
      color: colour,
      alpha,
    });
  }

  private redrawMarker(): void {
    this.marker.clear();
    if (!this.decorate || !this.selectedId) return;
    const item = this.items.get(this.selectedId);
    if (!item) return;
    const [width, depth] = footprintOf(item);
    for (let x = item.cx; x < item.cx + width; x += 1) {
      for (let y = item.cy; y < item.cy + depth; y += 1) {
        this.drawCellDiamond(this.marker, x, y, 0xffd9a0, 0.22);
      }
    }
    const top = gridToScreen(item.cx, item.cy);
    const right = gridToScreen(item.cx + width, item.cy);
    const bottom = gridToScreen(item.cx + width, item.cy + depth);
    const left = gridToScreen(item.cx, item.cy + depth);
    this.marker
      .poly([top.x, top.y, right.x, right.y, bottom.x, bottom.y, left.x, left.y])
      .stroke({ width: 2, color: 0xffd9a0, alpha: 0.9 });
  }

  /* ------------------------------------------------------------- dragging */

  /** Follows the finger or cursor. The caller decides the snapped cell. */
  dragTo(id: string, worldX: number, worldY: number, offsetX: number, offsetY: number, target: PlacedItem): void {
    const sprite = this.sprites.get(id);
    if (!sprite) return;
    this.dragging = id;
    sprite.position.set(worldX - offsetX, worldY - offsetY);
    // Depth follows the cell it would land on, so it slides behind and in front
    // of the right neighbours while it moves.
    sprite.zIndex = depthOf(target);
  }

  endDrag(): void {
    this.dragging = null;
  }

  get draggingId(): string | null {
    return this.dragging;
  }

  /** Puts a sprite back where its item says it belongs. */
  refresh(id: string): void {
    const item = this.items.get(id);
    const sprite = this.sprites.get(id);
    if (item && sprite) {
      this.positionSprite(item, sprite);
      this.redrawMarker();
    }
  }

  /* ------------------------------------------------------------- hit test */

  /**
   * The piece under a world point. Wall art sits behind rugs, rugs behind
   * furniture; inside one layer the nearest (highest depth) piece wins.
   */
  hitTest(worldX: number, worldY: number): string | null {
    let best: { id: string; rank: number } | null = null;

    for (const [id, item] of this.items) {
      const sprite = this.sprites.get(id);
      if (!sprite) continue;
      const bounds = this.spriteBounds(sprite);
      if (
        worldX < bounds.x ||
        worldY < bounds.y ||
        worldX > bounds.x + bounds.width ||
        worldY > bounds.y + bounds.height
      ) {
        continue;
      }
      const rank = layerRank(item.layer) * 1_000_000 + sprite.zIndex;
      if (!best || rank > best.rank) best = { id, rank };
    }

    return best?.id ?? null;
  }

  spriteBounds(sprite: Sprite): { x: number; y: number; width: number; height: number } {
    const texture: Texture = sprite.texture;
    const width = texture.width;
    const height = texture.height;
    return { x: sprite.position.x - width / 2, y: sprite.position.y - height, width, height };
  }

  /** Cell under a world point, unrounded. */
  cellAt(worldX: number, worldY: number): { x: number; y: number } {
    const grid = screenToGrid(worldX, worldY);
    return { x: grid.x, y: grid.y };
  }

  /** The world point of a piece's anchor, used to keep the grab offset steady. */
  anchorOf(id: string): { x: number; y: number } | null {
    const sprite = this.sprites.get(id);
    return sprite ? { x: sprite.position.x, y: sprite.position.y } : null;
  }

  get tileWidth(): number {
    return TILE_WIDTH;
  }

  /* ------------------------------------------------------------------ notes */

  setNotes(notes: readonly Note[]): void {
    const seen = new Set<string>();
    for (const note of notes) {
      seen.add(note.id);
      this.noteData.set(note.id, note);

      let entry = this.noteSprites.get(note.id);
      if (!entry) {
        const root = new Container();
        const art = new Graphics();
        root.addChild(art);
        this.noteSprites.set(note.id, { root, art });
        this.notes.addChild(root);
        entry = { root, art };
      }

      const screen = noteScreen(note);
      entry.root.position.set(Math.round(screen.x), Math.round(screen.y));
      entry.root.zIndex = noteDepth(note);
      this.drawNoteArt(entry.art, note, note.id === this.noteSelected);
    }

    for (const [id, entry] of [...this.noteSprites]) {
      if (seen.has(id)) continue;
      entry.root.destroy({ children: true });
      this.noteSprites.delete(id);
      this.noteData.delete(id);
    }
  }

  /** A small paper square with a pin, three ink lines and a selection ring. */
  private drawNoteArt(art: Graphics, note: Note, selected: boolean): void {
    const { paper, ink } = paperOf(note.colour);
    art.clear();
    art
      .roundRect(-9, -7, 18, 14, 1.5)
      .fill({ color: paper, alpha: 1 })
      .roundRect(-9, -7, 18, 14, 1.5)
      .stroke({ width: 1, color: 0x000000, alpha: 0.28 });
    // The fold in the bottom corner.
    art.poly([3, 7, 9, 7, 9, 1]).fill({ color: 0xffffff, alpha: 0.35 });
    for (let line = 0; line < 3; line += 1) {
      art
        .moveTo(-6, -3 + line * 4)
        .lineTo(line === 2 ? 1 : 6, -3 + line * 4)
        .stroke({ width: 1, color: ink, alpha: 0.55 });
    }
    if (note.face === "wall") {
      art.circle(0, -7, 1.4).fill({ color: 0xd94f4f, alpha: 0.95 });
    }
    if (selected) {
      art
        .roundRect(-11, -9, 22, 18, 2)
        .stroke({ width: 1, color: 0xfff3d6, alpha: 0.95 });
    }
  }

  setNoteSelection(id: string | null): void {
    if (this.noteSelected === id) return;
    this.noteSelected = id;
    for (const [noteId, entry] of this.noteSprites) {
      const note = this.noteData.get(noteId);
      if (note) this.drawNoteArt(entry.art, note, noteId === id);
    }
  }

  /** The note under a world point, if any. */
  noteAt(worldX: number, worldY: number): string | null {
    let best: { id: string; z: number } | null = null;
    for (const [id, entry] of this.noteSprites) {
      const dx = Math.abs(worldX - entry.root.position.x);
      const dy = Math.abs(worldY - entry.root.position.y);
      if (dx > 12 || dy > 10) continue;
      const z = entry.root.zIndex;
      if (!best || z >= best.z) best = { id, z };
    }
    return best?.id ?? null;
  }

  /** Turns a world point into a note spot: a wall cell above the floor line, or a floor cell. */
  noteSpotAt(worldX: number, worldY: number): { face: "wall" | "floor"; x: number; y: number } {
    const grid = screenToGrid(worldX, worldY);
    return noteSpotFromGrid(grid.x, grid.y);
  }

  /* ------------------------------------------------- shared room switches */

  setSharedState(state: SharedState): void {
    this.shared = state;
    this.applyShared();
  }

  /** Glow under the lamps that are on, curtains, and the dark of a switched-off room. */
  private applyShared(): void {
    const lights: { id: string; x: number; y: number }[] = [];
    const lightIds: string[] = [];
    this.glow.clear();

    for (const [id, item] of this.items) {
      if (interactionOf(item.key) !== "light") continue;
      lightIds.push(id);
      const sprite = this.sprites.get(id);
      if (sprite) lights.push({ id, x: sprite.position.x, y: sprite.position.y });
    }

    for (const light of lights) {
      if (!isLightOn(this.shared, light.id)) continue;
      const y = light.y - 8;
      this.glow.circle(light.x, y, 30).fill({ color: 0xffc46b, alpha: 0.05 });
      this.glow.circle(light.x, y, 20).fill({ color: 0xffc46b, alpha: 0.07 });
      this.glow.circle(light.x, y, 11).fill({ color: 0xffd89a, alpha: 0.1 });
    }

    this.curtains.clear();
    for (const window of WINDOWS) {
      if (!isCurtainClosed(this.shared, window.key)) continue;
      const a = edgePoint(window.side, window.from);
      const b = edgePoint(window.side, window.to);
      const sill = WINDOW_SILL;
      const top = WINDOW_TOP;
      const inset = 3;
      this.curtains
        .poly([
          a.x + inset, a.y + inset / 2 - sill,
          b.x - inset, b.y - inset / 2 - sill,
          b.x - inset, b.y - inset / 2 - top,
          a.x + inset, a.y + inset / 2 - top,
        ])
        .fill(0xc9a27b);
      const mid = edgePoint(window.side, (window.from + window.to) / 2);
      for (const t of [0.25, 0.5, 0.75]) {
        const p = edgePoint(window.side, window.from + (window.to - window.from) * t);
        this.curtains
          .moveTo(p.x, p.y - sill)
          .lineTo(p.x, p.y - top)
          .stroke({ width: 1, color: 0x9a7554, alpha: 0.6 });
      }
      this.curtains
        .moveTo(mid.x, mid.y - top)
        .lineTo(mid.x, mid.y - sill)
        .stroke({ width: 2, color: 0x8a6746, alpha: 0.5 });
    }

    this.dim.clear();
    if (allLightsOff(this.shared, lightIds)) {
      const half = EDGE * 2;
      this.dim
        .poly([
          0, -WALL_HEIGHT,
          half, EDGE - WALL_HEIGHT,
          0, EDGE * 2 - WALL_HEIGHT,
          -half, EDGE - WALL_HEIGHT,
          0, -WALL_HEIGHT,
        ])
        .fill({ color: 0x1a1630, alpha: 0.34 });
      this.dim
        .poly([
          0, 0,
          half, EDGE,
          0, EDGE * 2,
          -half, EDGE,
          0, 0,
        ])
        .fill({ color: 0x1a1630, alpha: 0.22 });
    }
  }

  /** Window (not the doorway) under a world point, as a shared key. */
  openingAt(worldX: number, worldY: number): string | null {
    for (const window of WINDOWS) {
      const t = window.side === "north" ? worldX / (EDGE * 2) : -worldX / (EDGE * 2);
      if (t < window.from || t > window.to) continue;
      const baseY = t * EDGE * 2 * 0.5;
      const height = baseY - worldY;
      if (height < WINDOW_SILL || height > WINDOW_TOP) continue;
      return window.key;
    }
    return null;
  }

  /* ------------------------------------------------------------ characters */

  /** Adds (or updates the name of) a character. */
  addCharacter(id: string, look: CharacterLook): CharacterActor {
    const existing = this.characters.get(id);
    if (existing) {
      existing.name = look.name;
      return existing;
    }
    const actor = new CharacterActor(this.atlas, look);
    this.characters.set(id, actor);
    this.actors.addChild(actor.sprite);
    this.labels.addChild(actor.label);
    actor.sync();
    return actor;
  }

  removeCharacter(id: string): void {
    const actor = this.characters.get(id);
    if (!actor) return;
    actor.destroy();
    this.characters.delete(id);
  }

  character(id: string): CharacterActor | undefined {
    return this.characters.get(id);
  }

  /** Name labels follow their character and are never depth sorted. */
  syncLabels(): void {
    for (const actor of this.characters.values()) {
      actor.label.visible = true;
    }
  }

  /** One animation frame for every character; true while anyone still moves. */
  tickCharacters(deltaSeconds: number): boolean {
    let moving = false;
    for (const actor of this.characters.values()) {
      if (actor.update(deltaSeconds)) moving = true;
    }
    return moving;
  }

  /** Every cell a character cannot stand on: the furniture footprints. */
  placedItems(): PlacedItem[] {
    return [...this.items.values()];
  }
}
