/**
 * Pixi bootstrap for Our Room V2.
 *
 * One WebGL canvas, one world container, one camera. React mounts this once and
 * never re-renders it: pan and zoom stay on the renderer, not in the UI tree.
 */
import { Application } from "pixi.js";

import { IsoCamera } from "./camera";
import { roomBounds, screenToGrid } from "./iso";
import { PALETTE } from "./palette";
import { attachCameraControls } from "./pointer";
import { createPlaceholderAtlas } from "./placeholder-atlas";
import { RoomScene } from "./room-scene";

export type RoomV2Handle = {
  destroy: () => void;
  fit: () => void;
  zoomIn: () => void;
  zoomOut: () => void;
  /** Grid cell under a screen point, relative to the canvas. */
  cellAt: (screenX: number, screenY: number) => { x: number; y: number };
};

function targetPixelRatio(): number {
  // The browser's own zoom is already handled by CSS; 2x keeps sprites crisp
  // on a retina phone without a 3x fill rate cost.
  return Math.min(window.devicePixelRatio || 1, 2);
}

export async function mountRoomV2(host: HTMLElement): Promise<RoomV2Handle> {
  const app = new Application();
  await app.init({
    background: PALETTE.void,
    antialias: false,
    autoDensity: true,
    resolution: targetPixelRatio(),
    roundPixels: true,
  });

  const canvas = app.canvas;
  canvas.style.display = "block";
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  canvas.style.touchAction = "none";
  host.appendChild(canvas);

  // The shell is static: draw when the camera or the size changes, not 60
  // times a second. Animations (lamps, characters) will start the ticker later.
  app.ticker.stop();
  const render = () => app.render();

  const atlas = createPlaceholderAtlas();
  const scene = new RoomScene(atlas);
  app.stage.addChild(scene.world);

  const camera = new IsoCamera(scene.world, roomBounds(), render);

  const resize = () => {
    const rect = host.getBoundingClientRect();
    const width = Math.max(1, Math.round(rect.width));
    const height = Math.max(1, Math.round(rect.height));
    app.renderer.resize(width, height);
    camera.setViewport(app.screen.width, app.screen.height, true);
  };

  resize();
  camera.fit();
  camera.apply();

  const observer = new ResizeObserver(resize);
  observer.observe(host);

  // A monitor change or a browser zoom changes devicePixelRatio: rebuild the
  // backing store so pixels stay square and crisp.
  let dprQuery: MediaQueryList | null = null;
  const onDprChange = () => {
    app.renderer.resolution = targetPixelRatio();
    resize();
    watchDpr();
  };
  const watchDpr = () => {
    dprQuery?.removeEventListener("change", onDprChange);
    dprQuery = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    dprQuery.addEventListener("change", onDprChange);
  };
  watchDpr();

  // A background tab keeps the last frame; redraw when it comes back.
  const onVisibility = () => {
    if (!document.hidden) app.render();
  };
  document.addEventListener("visibilitychange", onVisibility);

  const detachControls = attachCameraControls(canvas, camera);

  return {
    destroy: () => {
      observer.disconnect();
      detachControls();
      dprQuery?.removeEventListener("change", onDprChange);
      document.removeEventListener("visibilitychange", onVisibility);
      app.destroy({ removeView: true }, { children: true });
    },
    fit: () => camera.fit(),
    zoomIn: () => camera.zoomBy(1.2),
    zoomOut: () => camera.zoomBy(1 / 1.2),
    cellAt: (screenX, screenY) => {
      const world = camera.screenToWorld(screenX, screenY);
      return screenToGrid(world.x, world.y);
    },
  };
}
