/**
 * The dollhouse shell: floor, two back walls with baseboards and window
 * openings, and a couple of test objects to prove the depth sort.
 *
 * Geometry comes from `iso.ts` only, so a later second floor or an outdoor
 * strip is another builder that adds a container to `world` — no rewrite.
 */
import { Container, Graphics, Sprite, type Texture } from "pixi.js";

import {
  BASEBOARD,
  GRID_SIZE,
  TILE_HEIGHT,
  WALL_CAP,
  WALL_HEIGHT,
  cellFootToScreen,
  cellToScreen,
  depthKey,
} from "./iso";
import { PALETTE } from "./palette";
import type { PlaceholderAtlas } from "./placeholder-atlas";

type Side = "north" | "west";

const EDGE = (GRID_SIZE * TILE_HEIGHT) / 2; // 192: screen y at the far corner of the floor

/** A point on the floor edge of a back wall, t = 0..1 along that wall. */
function edgePoint(side: Side, t: number): { x: number; y: number } {
  const x = side === "north" ? t * EDGE * 2 : -t * EDGE * 2;
  return { x, y: side === "north" ? t * EDGE : t * EDGE };
}

export class RoomScene {
  readonly world = new Container();
  readonly walls = new Container();
  readonly floor = new Container();
  /** Sortable: the depth key of every child decides the paint order. */
  readonly objects = new Container();

  constructor(private readonly atlas: PlaceholderAtlas) {
    this.world.addChild(this.walls, this.floor, this.objects);
    this.objects.sortableChildren = true;
    this.buildFloor();
    this.buildWalls();
    this.addTestObjects();
  }

  /* ----------------------------------------------------------------- floor */

  private buildFloor(): void {
    for (let y = 0; y < GRID_SIZE; y += 1) {
      for (let x = 0; x < GRID_SIZE; x += 1) {
        const texture = (x + y) % 2 === 0 ? this.atlas.floorLight : this.atlas.floorDark;
        const tile = new Sprite(texture);
        tile.anchor.set(0.5);
        const centre = cellToScreen(x, y);
        tile.position.set(centre.x, centre.y);
        this.floor.addChild(tile);
      }
    }

    // A thin outline around the whole floor plate.
    const plate = new Graphics();
    plate
      .poly([0, 0, EDGE * 2, EDGE, 0, EDGE * 2, -EDGE * 2, EDGE])
      .stroke({ width: 1, color: PALETTE.baseboard, alpha: 0.55 });
    this.floor.addChild(plate);
  }

  /* ----------------------------------------------------------------- walls */

  private buildWalls(): void {
    const wall = new Graphics();

    for (const side of ["north", "west"] as const) {
      const a = edgePoint(side, 0);
      const b = edgePoint(side, 1);

      // Wall face.
      wall
        .poly([
          a.x, a.y,
          b.x, b.y,
          b.x, b.y - WALL_HEIGHT,
          a.x, a.y - WALL_HEIGHT,
        ])
        .fill(PALETTE.wall);

      // Subtle vertical panel seams, still inside the wall face.
      for (let i = 1; i < 8; i += 1) {
        const t = i / 8;
        const p = edgePoint(side, t);
        wall
          .moveTo(p.x, p.y)
          .lineTo(p.x, p.y - WALL_HEIGHT)
          .stroke({ width: 1, color: PALETTE.wallStripe, alpha: 0.5 });
      }

      // Baseboard (skirting) along the bottom of the wall.
      wall
        .poly([
          a.x, a.y,
          b.x, b.y,
          b.x, b.y - BASEBOARD,
          a.x, a.y - BASEBOARD,
        ])
        .fill(PALETTE.baseboard);
      wall
        .moveTo(a.x, a.y - BASEBOARD)
        .lineTo(b.x, b.y - BASEBOARD)
        .stroke({ width: 1, color: PALETTE.baseboardEdge, alpha: 0.9 });

      // Thick, visible wall top.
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

    // Window openings. Two on the long wall, one on the short wall.
    this.drawWindow(wall, "north", 0.16, 0.34, 34, 76);
    this.drawWindow(wall, "north", 0.62, 0.8, 34, 76);
    this.drawWindow(wall, "west", 0.2, 0.36, 34, 76);
    // A doorway with a hint of the next room.
    this.drawDoorway(wall, "west", 0.58, 0.76);
  }

  private drawWindow(
    g: Graphics,
    side: Side,
    t0: number,
    t1: number,
    sill: number,
    top: number,
  ): void {
    const a = edgePoint(side, t0);
    const b = edgePoint(side, t1);

    const quad = (inset: number) => [
      a.x + inset, a.y + inset / 2 - sill,
      b.x - inset, b.y - inset / 2 - sill,
      b.x - inset, b.y - inset / 2 - top,
      a.x + inset, a.y + inset / 2 - top,
    ];

    // Frame, then the glass recessed inside it.
    g.poly(quad(0)).fill(PALETTE.trim);
    g.poly(quad(2)).fill(PALETTE.glassNight);
    // A lighter band low in the glass reads as reflected lamplight.
    const glowA = edgePoint(side, t0 + (t1 - t0) * 0.15);
    const glowB = edgePoint(side, t1 - (t1 - t0) * 0.15);
    g.poly([
      glowA.x, glowA.y - sill + 3,
      glowB.x, glowB.y - sill + 3,
      glowB.x, glowB.y - sill - 14,
      glowA.x, glowA.y - sill - 14,
    ]).fill({ color: PALETTE.glassNightLow, alpha: 0.7 });

    // Mullions: one vertical, one horizontal, both following the wall skew.
    const mid = edgePoint(side, (t0 + t1) / 2);
    g.moveTo(mid.x, mid.y - sill).lineTo(mid.x, mid.y - top).stroke({ width: 1, color: PALETTE.trim });
    const midHeight = sill + (top - sill) / 2;
    const hA = edgePoint(side, t0);
    const hB = edgePoint(side, t1);
    g.moveTo(hA.x, hA.y - midHeight)
      .lineTo(hB.x, hB.y - midHeight)
      .stroke({ width: 1, color: PALETTE.trim });

    // Sill.
    g.poly([
      a.x, a.y - sill,
      b.x, b.y - sill,
      b.x, b.y - sill - 2,
      a.x, a.y - sill - 2,
    ]).fill(PALETTE.capEdge);
  }

  private drawDoorway(g: Graphics, side: Side, t0: number, t1: number): void {
    const a = edgePoint(side, t0);
    const b = edgePoint(side, t1);
    const height = 72;

    g.poly([
      a.x, a.y,
      b.x, b.y,
      b.x, b.y - height,
      a.x, a.y - height,
    ]).fill(PALETTE.trim);

    const inner = (inset: number) => [
      a.x + inset, a.y + inset / 2,
      b.x - inset, b.y - inset / 2,
      b.x - inset, b.y - inset / 2 - height + inset,
      a.x + inset, a.y + inset / 2 - height + inset,
    ];

    g.poly(inner(3)).fill(PALETTE.doorway);
    // Hint of the room behind the door.
    g.poly([
      a.x + 6, a.y + 3,
      b.x - 6, b.y - 3,
      b.x - 6, b.y - 3 - height * 0.55,
      a.x + 6, a.y + 3 - height * 0.55,
    ]).fill({ color: PALETTE.doorwayRoom, alpha: 0.55 });
  }

  /* ----------------------------------------------------------- test pieces */

  private addTestObjects(): void {
    this.addTestPiece("test-cabinet", this.atlas.cabinet, 10, 5, 0);
    this.addTestPiece("test-crate", this.atlas.crate, 7, 12, 0);
    this.addTestPiece("test-crate-front", this.atlas.crate, 13, 15, 0);
  }

  /**
   * A placeholder object with a real footprint, a shadow and a depth key.
   * Later the catalogue supplies the texture, footprint and layer.
   */
  addTestPiece(name: string, texture: Texture, cellX: number, cellY: number, bias: number): Sprite {
    const key = depthKey(cellX, cellY, bias);

    const shadow = new Graphics();
    shadow.ellipse(0, 0, 15, 6).fill({ color: PALETTE.shadow, alpha: 0.26 });
    const foot = cellFootToScreen(cellX, cellY);
    shadow.position.set(foot.x, foot.y - TILE_HEIGHT / 4);
    shadow.zIndex = key - 0.5;
    this.objects.addChild(shadow);

    const sprite = new Sprite(texture);
    sprite.label = name;
    sprite.anchor.set(0.5, 1);
    const centre = cellToScreen(cellX, cellY);
    sprite.position.set(centre.x, centre.y + TILE_HEIGHT / 4);
    sprite.zIndex = key;
    this.objects.addChild(sprite);
    return sprite;
  }
}
