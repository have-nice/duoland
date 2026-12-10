/**
 * Placeholder sprite atlas for Our Room V2.
 *
 * These textures are drawn in code so the isometric layout, camera and depth
 * sort are real before the final art arrives. They are deliberately blocky and
 * are NOT the final furniture: every one is replaced by a CC0 pixel-art pack
 * through `assets/manifest.ts`. No emoji, icon font or plain rectangle is used
 * as a piece of furniture.
 */
import { Texture } from "pixi.js";

import { TILE_HEIGHT, TILE_WIDTH } from "./iso";
import { PALETTE } from "./palette";

export type PlaceholderAtlas = {
  floorLight: Texture;
  floorDark: Texture;
  rug: Texture;
  crate: Texture;
  cabinet: Texture;
};

function canvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
): Texture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("The browser refused a 2D canvas, so the sprites cannot be drawn.");
  ctx.imageSmoothingEnabled = false;
  draw(ctx);
  const texture = Texture.from(canvas);
  texture.source.scaleMode = "nearest";
  return texture;
}

function hex(value: number): string {
  return `#${value.toString(16).padStart(6, "0")}`;
}

function diamond(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number): void {
  ctx.beginPath();
  ctx.moveTo(x + width / 2, y);
  ctx.lineTo(x + width, y + height / 2);
  ctx.lineTo(x + width / 2, y + height);
  ctx.lineTo(x, y + height / 2);
  ctx.closePath();
}

function poly(ctx: CanvasRenderingContext2D, points: number[][], fill: string, alpha = 1): void {
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  points.forEach(([x, y], index) => {
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.globalAlpha = 1;
}

function floorTile(base: number): Texture {
  return canvasTexture(TILE_WIDTH, TILE_HEIGHT, (ctx) => {
    diamond(ctx, 0, 0, TILE_WIDTH, TILE_HEIGHT);
    ctx.fillStyle = hex(base);
    ctx.fill();

    // Plank seams, clipped to the diamond so no pixel spills outside the tile.
    ctx.save();
    diamond(ctx, 0, 0, TILE_WIDTH, TILE_HEIGHT);
    ctx.clip();
    ctx.strokeStyle = hex(PALETTE.floorSeam);
    ctx.globalAlpha = 0.5;
    ctx.lineWidth = 1;
    for (const offset of [4.5, 9.5, 14.5]) {
      ctx.beginPath();
      ctx.moveTo(0, offset);
      ctx.lineTo(TILE_WIDTH, offset);
      ctx.stroke();
    }
    // A short vertical seam gives the planks a staggered joint.
    ctx.beginPath();
    ctx.moveTo(TILE_WIDTH * 0.5, 4);
    ctx.lineTo(TILE_WIDTH * 0.5, 13);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.restore();

    diamond(ctx, 0.5, 0.5, TILE_WIDTH - 1, TILE_HEIGHT - 1);
    ctx.strokeStyle = "rgba(0,0,0,0.18)";
    ctx.lineWidth = 1;
    ctx.stroke();
  });
}

function rugTile(): Texture {
  return canvasTexture(TILE_WIDTH, TILE_HEIGHT, (ctx) => {
    diamond(ctx, 1, 1, TILE_WIDTH - 2, TILE_HEIGHT - 2);
    ctx.fillStyle = hex(PALETTE.rug);
    ctx.fill();
    ctx.save();
    diamond(ctx, 1, 1, TILE_WIDTH - 2, TILE_HEIGHT - 2);
    ctx.clip();
    ctx.strokeStyle = hex(PALETTE.trim);
    ctx.globalAlpha = 0.35;
    for (const offset of [4, 8, 12]) {
      ctx.beginPath();
      ctx.moveTo(0, offset);
      ctx.lineTo(TILE_WIDTH, offset);
      ctx.stroke();
    }
    ctx.restore();
  });
}

/** An isometric box: top face plus two side faces, bottom at the image edge. */
function isoBox(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  bodyHeight: number,
  colours: { top: number; left: number; right: number },
): void {
  const topY = 2;
  const topHeight = width / 2;
  const bodyTop = topY + topHeight;
  const bodyBottom = height - 2;
  const left = (width - width * 0.86) / 2;
  const right = width - left;
  const midX = width / 2;

  poly(ctx, [[midX, topY], [right, topY + topHeight / 2], [midX, bodyTop], [left, topY + topHeight / 2]], hex(colours.top));
  poly(ctx, [[left, topY + topHeight / 2], [midX, bodyTop], [midX, bodyBottom], [left, bodyBottom - topHeight / 2]], hex(colours.left));
  poly(ctx, [[right, topY + topHeight / 2], [midX, bodyTop], [midX, bodyBottom], [right, bodyBottom - topHeight / 2]], hex(colours.right));

  // Plank lines on the box faces.
  ctx.globalAlpha = 0.22;
  ctx.strokeStyle = "#000000";
  ctx.lineWidth = 1;
  for (let y = bodyTop + 8; y < bodyBottom; y += 9) {
    ctx.beginPath();
    ctx.moveTo(left, y - topHeight / 2 + 4);
    ctx.lineTo(midX, y + 4);
    ctx.lineTo(right, y - topHeight / 2 + 4);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = "rgba(0,0,0,0.35)";
  ctx.strokeRect(0.5, 0.5, width - 1, height - 1);
  void bodyHeight;
}

function crateTexture(): Texture {
  return canvasTexture(38, 56, (ctx) => {
    isoBox(ctx, 38, 56, 24, { top: 0xc8a06c, left: 0x7d5c3c, right: 0x9a744c });
  });
}

function cabinetTexture(): Texture {
  return canvasTexture(46, 74, (ctx) => {
    isoBox(ctx, 46, 74, 34, { top: 0xb08a63, left: 0x6b4d33, right: 0x8a6647 });
    // Two door panels on the right face, so the tall box reads as a cupboard.
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = hex(PALETTE.trim);
    ctx.lineWidth = 1;
    ctx.strokeRect(26, 34, 6, 26);
    ctx.strokeRect(34, 38, 6, 24);
    ctx.globalAlpha = 1;
  });
}

let cached: PlaceholderAtlas | null = null;

export function createPlaceholderAtlas(): PlaceholderAtlas {
  if (cached) return cached;
  cached = {
    floorLight: floorTile(PALETTE.floorLight),
    floorDark: floorTile(PALETTE.floorDark),
    rug: rugTile(),
    crate: crateTexture(),
    cabinet: cabinetTexture(),
  };
  return cached;
}

export function destroyPlaceholderAtlas(): void {
  if (!cached) return;
  for (const texture of Object.values(cached)) texture.destroy(true);
  cached = null;
}
