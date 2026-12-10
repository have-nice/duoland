/**
 * The dollhouse room: patterned floor, two back walls with baseboards, window
 * openings and a doorway, then the furniture from the catalogue, painted in
 * isometric depth order.
 *
 * Geometry comes from `iso.ts` only, so a later second floor or an outdoor
 * strip is another builder that adds a container to `world` — no rewrite.
 */
import { Container, Graphics, Sprite } from "pixi.js";

import { BY_KEY } from "../assets/catalogue";
import type { Placement } from "../assets/layout";
import type { Atlas } from "../assets/manifest";
import {
  BASEBOARD,
  GRID_SIZE,
  TILE_HEIGHT,
  WALL_CAP,
  WALL_HEIGHT,
  cellToScreen,
  depthKey,
  footprintBaseToScreen,
} from "./iso";
import { PALETTE } from "./palette";

type Side = "north" | "west";

const EDGE = (GRID_SIZE * TILE_HEIGHT) / 2; // 384: screen y at the far floor corner

/** A point on the floor edge of a back wall, t = 0..1 along that wall. */
function edgePoint(side: Side, t: number): { x: number; y: number } {
  return side === "north" ? { x: t * EDGE * 2, y: t * EDGE } : { x: -t * EDGE * 2, y: t * EDGE };
}

export class RoomScene {
  readonly world = new Container();
  private readonly walls = new Container();
  private readonly floor = new Container();
  private readonly wallArt = new Container();
  private readonly rugs = new Container();
  /** Sortable: the depth key of every child decides the paint order. */
  private readonly objects = new Container();

  constructor(
    private readonly atlas: Atlas,
    placements: readonly Placement[],
  ) {
    this.world.addChild(this.walls, this.floor, this.wallArt, this.rugs, this.objects);
    for (const layer of [this.wallArt, this.rugs, this.objects]) layer.sortableChildren = true;

    this.buildFloor();
    this.buildWalls();
    this.placeAll(placements);
  }

  /* ----------------------------------------------------------------- floor */

  private buildFloor(): void {
    for (let y = 0; y < GRID_SIZE; y += 1) {
      for (let x = 0; x < GRID_SIZE; x += 1) {
        // A soft change of plank every few tiles keeps the floor from looking
        // like wallpaper without breaking the pattern.
        const key = (x + y) % 7 === 0 ? "floor.wood.dark" : "floor.wood";
        const tile = new Sprite(this.atlas.get(key));
        tile.anchor.set(0.5);
        const centre = cellToScreen(x, y);
        tile.position.set(centre.x, centre.y);
        this.floor.addChild(tile);
      }
    }

    // The dark plate under the house, so the floor does not float in the void.
    const plate = new Graphics();
    plate
      .poly([0, TILE_HEIGHT / 2, EDGE * 2, EDGE + TILE_HEIGHT / 2, 0, EDGE * 2 + TILE_HEIGHT / 2, -EDGE * 2, EDGE + TILE_HEIGHT / 2])
      .fill(PALETTE.plate);
    this.world.addChildAt(plate, 0);
    plate
      .poly([0, TILE_HEIGHT / 2, EDGE * 2, EDGE + TILE_HEIGHT / 2, 0, EDGE * 2 + TILE_HEIGHT / 2, -EDGE * 2, EDGE + TILE_HEIGHT / 2])
      .stroke({ width: 2, color: PALETTE.plateEdge, alpha: 0.9 });
  }

  /* ----------------------------------------------------------------- walls */

  private buildWalls(): void {
    const wall = new Graphics();

    for (const side of ["north", "west"] as const) {
      const a = edgePoint(side, 0);
      const b = edgePoint(side, 1);

      // Wall face.
      wall
        .poly([a.x, a.y, b.x, b.y, b.x, b.y - WALL_HEIGHT, a.x, a.y - WALL_HEIGHT])
        .fill(PALETTE.wall);

      // Dado: a slightly darker band below a wooden rail, which stops the tall
      // blank wall from reading as an empty slab.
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

      // Vertical panel seams, still inside the wall face.
      for (let i = 1; i < 12; i += 1) {
        const p = edgePoint(side, i / 12);
        wall
          .moveTo(p.x, p.y)
          .lineTo(p.x, p.y - WALL_HEIGHT)
          .stroke({ width: 1, color: PALETTE.wallStripe, alpha: 0.45 });
      }

      // Baseboard (skirting) along the bottom of the wall.
      wall
        .poly([a.x, a.y, b.x, b.y, b.x, b.y - BASEBOARD, a.x, a.y - BASEBOARD])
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

    // Two windows on the long wall, one on the short wall, and a doorway.
    this.drawWindow(wall, "north", 0.12, 0.26, 58, 118);
    this.drawWindow(wall, "north", 0.58, 0.72, 58, 118);
    this.drawWindow(wall, "west", 0.16, 0.3, 58, 118);
    this.drawDoorway(wall, "west", 0.56, 0.72);
  }

  private drawWindow(g: Graphics, side: Side, t0: number, t1: number, sill: number, top: number): void {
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
    g.poly(quad(3)).fill(PALETTE.glassNight);

    // A lighter band low in the glass reads as lamplight caught in the pane.
    const glowA = edgePoint(side, t0 + (t1 - t0) * 0.14);
    const glowB = edgePoint(side, t1 - (t1 - t0) * 0.14);
    g.poly([
      glowA.x, glowA.y - sill + 4,
      glowB.x, glowB.y - sill + 4,
      glowB.x, glowB.y - sill - 22,
      glowA.x, glowA.y - sill - 22,
    ]).fill({ color: PALETTE.glassNightLow, alpha: 0.75 });

    // Mullions: one vertical, one horizontal, both following the wall skew.
    const mid = edgePoint(side, (t0 + t1) / 2);
    g.moveTo(mid.x, mid.y - sill)
      .lineTo(mid.x, mid.y - top)
      .stroke({ width: 2, color: PALETTE.trim });
    const midHeight = sill + (top - sill) / 2;
    const hA = edgePoint(side, t0);
    const hB = edgePoint(side, t1);
    g.moveTo(hA.x, hA.y - midHeight)
      .lineTo(hB.x, hB.y - midHeight)
      .stroke({ width: 2, color: PALETTE.trim });

    // Sill.
    g.poly([a.x, a.y - sill, b.x, b.y - sill, b.x, b.y - sill - 3, a.x, a.y - sill - 3]).fill(
      PALETTE.capEdge,
    );
  }

  private drawDoorway(g: Graphics, side: Side, t0: number, t1: number): void {
    const a = edgePoint(side, t0);
    const b = edgePoint(side, t1);
    const height = 104;

    g.poly([a.x, a.y, b.x, b.y, b.x, b.y - height, a.x, a.y - height]).fill(PALETTE.trim);

    const inner = (inset: number) => [
      a.x + inset, a.y + inset / 2,
      b.x - inset, b.y - inset / 2,
      b.x - inset, b.y - inset / 2 - height + inset,
      a.x + inset, a.y + inset / 2 - height + inset,
    ];

    g.poly(inner(4)).fill(PALETTE.doorway);
    // Hint of the room behind the door.
    g.poly([
      a.x + 8, a.y + 4,
      b.x - 8, b.y - 4,
      b.x - 8, b.y - 4 - height * 0.55,
      a.x + 8, a.y + 4 - height * 0.55,
    ]).fill({ color: PALETTE.doorwayRoom, alpha: 0.55 });
  }

  /* -------------------------------------------------------------- furniture */

  private placeAll(placements: readonly Placement[]): void {
    for (const placement of placements) {
      const item = BY_KEY[placement.key];
      if (!item) continue;
      if (!this.atlas.has(placement.key)) continue;

      const [width, height] = item.footprint;
      const base = footprintBaseToScreen(placement.cx, placement.cy, width, height);
      const sprite = new Sprite(this.atlas.get(placement.key));
      sprite.label = placement.key;
      sprite.anchor.set(0.5, 1);
      sprite.position.set(base.x, base.y - (placement.lift ?? 0));
      if (placement.flip && item.flip) sprite.scale.x = -1;

      // Wall art and rugs keep their own containers, so a rug never covers a
      // chair and a picture always sits on the wall behind the furniture.
      const layer =
        item.layer === "wall" ? this.wallArt : item.layer === "rug" ? this.rugs : this.objects;
      sprite.zIndex = depthKey(placement.cx + width - 1, placement.cy + height - 1, placement.bias ?? 0);
      layer.addChild(sprite);
    }
  }
}
