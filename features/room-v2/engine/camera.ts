/**
 * Camera for Our Room V2: zoom to fit, pan, and zoom at a point.
 *
 * The camera owns the transform of one Pixi container (the world). It stores
 * the screen position of the world origin, so `zoomAt` can keep the pixel under
 * the finger or the cursor still while the zoom changes.
 */
import type { Container } from "pixi.js";

import { clamp } from "./iso";

export type Rect = { x: number; y: number; width: number; height: number };

// The whole house must fit on a phone, and a 24 x 24 room at 64 px tiles is
// wide, so the floor of the zoom range has to go this low.
export const MIN_ZOOM = 0.12;
export const MAX_ZOOM = 4;
/** A little air around the dollhouse when it is fitted to the screen. */
const FIT_MARGIN = 0.94;

export class IsoCamera {
  zoom = 1;
  private origin = { x: 0, y: 0 };
  private viewport = { width: 1, height: 1 };

  constructor(
    private readonly target: Container,
    private readonly bounds: Rect,
    /** Called after every transform change, so the app can render on demand. */
    private readonly onChange?: () => void,
  ) {}

  get fitZoom(): number {
    const safeWidth = Math.max(this.viewport.width, 1);
    const safeHeight = Math.max(this.viewport.height, 1);
    return clamp(
      Math.min(safeWidth / this.bounds.width, safeHeight / this.bounds.height) * FIT_MARGIN,
      MIN_ZOOM,
      MAX_ZOOM,
    );
  }

  setViewport(width: number, height: number, keepView = false): void {
    const wasFitted = this.isFitted();
    this.viewport = { width: Math.max(width, 1), height: Math.max(height, 1) };
    if (keepView && !wasFitted) this.clampOrigin();
    else this.fit();
    this.apply();
  }

  fit(): void {
    this.zoom = this.fitZoom;
    const centreX = this.bounds.x + this.bounds.width / 2;
    const centreY = this.bounds.y + this.bounds.height / 2;
    this.origin = {
      x: this.viewport.width / 2 - centreX * this.zoom,
      y: this.viewport.height / 2 - centreY * this.zoom,
    };
  }

  /** True when the current view equals the fitted view (within a hair). */
  isFitted(): boolean {
    const centreX = this.bounds.x + this.bounds.width / 2;
    const centreY = this.bounds.y + this.bounds.height / 2;
    const fittedOrigin = {
      x: this.viewport.width / 2 - centreX * this.zoom,
      y: this.viewport.height / 2 - centreY * this.zoom,
    };
    return (
      Math.abs(this.zoom - this.fitZoom) < 0.001 &&
      Math.abs(this.origin.x - fittedOrigin.x) < 1 &&
      Math.abs(this.origin.y - fittedOrigin.y) < 1
    );
  }

  screenToWorld(sx: number, sy: number): { x: number; y: number } {
    return { x: (sx - this.origin.x) / this.zoom, y: (sy - this.origin.y) / this.zoom };
  }

  worldToScreen(wx: number, wy: number): { x: number; y: number } {
    return { x: this.origin.x + wx * this.zoom, y: this.origin.y + wy * this.zoom };
  }

  panBy(dx: number, dy: number): void {
    this.origin.x += dx;
    this.origin.y += dy;
    this.clampOrigin();
    this.apply();
  }

  /** Zooms so the world point under (sx, sy) stays under (sx, sy). */
  zoomAt(sx: number, sy: number, factor: number): void {
    const world = this.screenToWorld(sx, sy);
    const next = clamp(this.zoom * factor, MIN_ZOOM, MAX_ZOOM);
    if (next === this.zoom) return;
    this.zoom = next;
    this.origin.x = sx - world.x * this.zoom;
    this.origin.y = sy - world.y * this.zoom;
    this.clampOrigin();
    this.apply();
  }

  zoomBy(factor: number): void {
    this.zoomAt(this.viewport.width / 2, this.viewport.height / 2, factor);
  }

  apply(): void {
    this.target.scale.set(this.zoom);
    this.target.position.set(Math.round(this.origin.x), Math.round(this.origin.y));
    this.onChange?.();
  }

  /** Keeps the middle of the dollhouse inside the viewport. */
  private clampOrigin(): void {
    const centreX = this.bounds.x + this.bounds.width / 2;
    const centreY = this.bounds.y + this.bounds.height / 2;
    const screenX = this.origin.x + centreX * this.zoom;
    const screenY = this.origin.y + centreY * this.zoom;
    this.origin.x += clamp(screenX, 0, this.viewport.width) - screenX;
    this.origin.y += clamp(screenY, 0, this.viewport.height) - screenY;
  }
}
