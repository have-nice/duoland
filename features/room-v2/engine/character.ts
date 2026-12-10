/**
 * One character in the dollhouse: sprite, walk cycle and name label.
 *
 * The actor owns a float cell position so movement is smooth, and it reports
 * its depth through the same painter's-order rule as the furniture.
 */
import { Container, Graphics, Sprite, Text } from "pixi.js";

import type { Atlas } from "../assets/manifest";
import type { Facing } from "../state/room-v2-characters";
import { cellToScreen } from "./iso";

export type { Facing };

export type CharacterLook = {
  /** Palette variant cut from the sheet: "a" or "b". */
  variant: "a" | "b";
  name: string;
};

const WALK_FPS = 8;
/** Cells per second. */
const SPEED = 3.2;
/** Feet sit a hair above the diamond centre so the shadow reads right. */
const FOOT_LIFT = 2;
/** How close the partner must get before the walk animation stops. */
const ARRIVE = 0.06;

export class CharacterActor {
  readonly sprite = new Sprite();
  readonly label = new Container();
  private readonly text: Text;
  private readonly backdrop: Graphics;

  private x = 0;
  private y = 0;
  private facing: Facing = "down";
  private path: { x: number; y: number }[] = [];
  private target: { x: number; y: number } | null = null;
  private animTime = 0;
  private frame = 0;
  private moving = false;

  constructor(
    private readonly atlas: Atlas,
    private readonly look: CharacterLook,
  ) {
    this.sprite.anchor.set(0.5, 1);
    this.sprite.texture = this.atlas.get(this.frameKey());

    this.text = new Text({
      text: look.name,
      style: {
        fontFamily: "ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif",
        fontSize: 9,
        fontWeight: "600",
        fill: 0xf6efe6,
        stroke: { color: 0x1a1218, width: 3 },
      },
      resolution: 3,
    });
    this.text.anchor.set(0.5, 1);
    this.backdrop = new Graphics();
    this.label.addChild(this.backdrop, this.text);
    this.drawBackdrop();
  }

  set name(value: string) {
    if (value === this.look.name) return;
    this.text.text = value;
    this.drawBackdrop();
  }

  private drawBackdrop(): void {
    const width = Math.max(18, this.text.width + 8);
    const height = this.text.height + 3;
    this.backdrop
      .clear()
      .roundRect(-width / 2, -height, width, height, 4)
      .fill({ color: 0x14100f, alpha: 0.55 });
  }

  private frameKey(): string {
    return `char.${this.look.variant}.${this.facing}.${this.frame}`;
  }

  get position(): { x: number; y: number } {
    return { x: this.x, y: this.y };
  }

  get isMoving(): boolean {
    return this.moving;
  }

  get direction(): Facing {
    return this.facing;
  }

  /** Jumps straight to a cell, used on load and on a forced resync. */
  place(x: number, y: number, facing: Facing): void {
    this.x = x;
    this.y = y;
    this.facing = facing;
    this.path = [];
    this.target = null;
    this.moving = false;
    this.animTime = 0;
    this.frame = 0;
    this.sync();
  }

  walk(path: { x: number; y: number }[]): void {
    if (path.length === 0) return;
    this.path = [...path];
    this.target = null;
    this.moving = true;
  }

  /** The partner glides to a broadcast position instead of a grid path. */
  glideTo(x: number, y: number, facing: Facing): void {
    this.target = { x, y };
    this.path = [];
    this.facing = facing;
    this.moving = true;
  }

  stop(): void {
    this.path = [];
    this.target = null;
    this.moving = false;
    this.animTime = 0;
    this.frame = 0;
    this.sync();
  }

  /** Advances one frame; returns true while the actor still has to move. */
  update(deltaSeconds: number): boolean {
    const step = SPEED * deltaSeconds;
    let dx = 0;
    let dy = 0;

    if (this.path.length > 0) {
      const next = this.path[0];
      dx = next.x - this.x;
      dy = next.y - this.y;
      const distance = Math.hypot(dx, dy);
      if (distance <= step) {
        this.x = next.x;
        this.y = next.y;
        this.path.shift();
      } else {
        this.x += (dx / distance) * step;
        this.y += (dy / distance) * step;
      }
    } else if (this.target) {
      dx = this.target.x - this.x;
      dy = this.target.y - this.y;
      const distance = Math.hypot(dx, dy);
      if (distance <= ARRIVE || distance <= step) {
        this.x = this.target.x;
        this.y = this.target.y;
        this.target = null;
      } else {
        this.x += (dx / distance) * step;
        this.y += (dy / distance) * step;
      }
    }

    this.moving = this.path.length > 0 || this.target !== null;
    if (this.moving && (dx !== 0 || dy !== 0)) this.facing = facingFromDelta(dx, dy);
    if (this.moving) {
      this.animTime += deltaSeconds;
      this.frame = Math.floor(this.animTime * WALK_FPS) % 4;
    } else {
      this.animTime = 0;
      this.frame = 0;
    }

    this.sync();
    return this.moving;
  }

  /** Puts the sprite, depth and label where the position says. */
  sync(): void {
    const screen = cellToScreen(this.x, this.y);
    this.sprite.position.set(Math.round(screen.x), Math.round(screen.y) + FOOT_LIFT);
    this.sprite.zIndex = Math.round((this.x + this.y) * 10) + 5;
    this.sprite.texture = this.atlas.get(this.frameKey());

    this.label.position.set(Math.round(screen.x), Math.round(screen.y) - 30);
    this.label.zIndex = 0;
  }

  destroy(): void {
    this.sprite.destroy();
    this.label.destroy({ children: true });
    this.text.destroy();
    this.backdrop.destroy();
  }
}

/** The walk direction from a step, chosen by the screen-dominant axis. */
export function facingFromDelta(dx: number, dy: number): Facing {
  if (dx === 0 && dy === 0) return "down";
  // Screen x favours dx - dy, screen y favours dx + dy.
  const screenX = dx - dy;
  const screenY = dx + dy;
  if (Math.abs(screenX) >= Math.abs(screenY)) return screenX > 0 ? "right" : "left";
  return screenY > 0 ? "down" : "up";
}
