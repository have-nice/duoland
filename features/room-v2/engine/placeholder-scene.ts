/**
 * Code-drawn placeholder room, kept behind `USE_PLACEHOLDER_ART`.
 *
 * The real room uses the free pixel-art packs (see `assets/CREDITS.md`). This
 * fallback draws blocky stand-ins so the isometric layout, camera and depth sort
 * can still be checked if the atlas is unavailable. It is never the default view
 * and no piece here is final furniture art.
 */
import { Container, Graphics, Sprite, type Texture } from "pixi.js";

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
import type { PlaceholderAtlas } from "./placeholder-atlas";

type Side = "north" | "west";

const EDGE = (GRID_SIZE * TILE_HEIGHT) / 2;

function edgePoint(side: Side, t: number): { x: number; y: number } {
  return side === "north" ? { x: t * EDGE * 2, y: t * EDGE } : { x: -t * EDGE * 2, y: t * EDGE };
}

export class PlaceholderScene {
  readonly world = new Container();
  private readonly walls = new Container();
  private readonly floor = new Container();
  private readonly objects = new Container();

  constructor(private readonly atlas: PlaceholderAtlas) {
    this.world.addChild(this.walls, this.floor, this.objects);
    this.objects.sortableChildren = true;
    this.buildFloor();
    this.buildWalls();
    this.addPiece("test-cabinet", this.atlas.cabinet, 10, 5);
    this.addPiece("test-crate", this.atlas.crate, 7, 12);
    this.addPiece("test-crate-front", this.atlas.crate, 13, 15);
  }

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
  }

  private buildWalls(): void {
    const wall = new Graphics();
    for (const side of ["north", "west"] as const) {
      const a = edgePoint(side, 0);
      const b = edgePoint(side, 1);
      wall
        .poly([a.x, a.y, b.x, b.y, b.x, b.y - WALL_HEIGHT, a.x, a.y - WALL_HEIGHT])
        .fill(PALETTE.wall);
      wall
        .poly([a.x, a.y, b.x, b.y, b.x, b.y - BASEBOARD, a.x, a.y - BASEBOARD])
        .fill(PALETTE.baseboard);
      wall
        .poly([
          a.x, a.y - WALL_HEIGHT,
          b.x, b.y - WALL_HEIGHT,
          b.x, b.y - WALL_HEIGHT + WALL_CAP,
          a.x, a.y - WALL_HEIGHT + WALL_CAP,
        ])
        .fill(PALETTE.cap);
    }
    this.walls.addChild(wall);
  }

  private addPiece(name: string, texture: Texture, cellX: number, cellY: number): void {
    const sprite = new Sprite(texture);
    sprite.label = name;
    sprite.anchor.set(0.5, 1);
    const base = footprintBaseToScreen(cellX, cellY, 1, 1);
    sprite.position.set(base.x, base.y - TILE_HEIGHT / 2);
    sprite.zIndex = depthKey(cellX, cellY);
    this.objects.addChild(sprite);
  }
}
