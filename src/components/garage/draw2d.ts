import type { IsoView } from './view';
import type { Rgb } from './types';

const FONT = "'JetBrains Mono', ui-monospace, monospace";
const INK = '#15100d';

/**
 * Paint the three visible faces of a voxel on a 2D canvas
 * @param ctx Target context
 * @param px Screen x of the voxel's origin corner
 * @param py Screen y of the voxel's origin corner
 * @param hw Half the voxel width in pixels
 * @param top Fill of the top face, or null
 * @param left Fill of the left (+y) face, or null
 * @param right Fill of the right (+x) face, or null
 * @param seal Stroke each face with its own color to hide the hairline gaps between opaque faces
 * @returns Nothing
 */
export function drawFaces(
  ctx: CanvasRenderingContext2D, px: number, py: number, hw: number,
  top: string | null, left: string | null, right: string | null, seal = false,
): void {
  const hh = hw / 2;
  const face = (fill: string, points: [number, number][]) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.fill();
    if (seal) {
      ctx.strokeStyle = fill;
      ctx.stroke();
    }
  };
  if (left) face(left, [[px - hw, py + hh - hw], [px, py + 2 * hh - hw], [px, py + 2 * hh], [px - hw, py + hh]]);
  if (right) face(right, [[px, py + 2 * hh - hw], [px + hw, py + hh - hw], [px + hw, py + hh], [px, py + 2 * hh]]);
  if (top) face(top, [[px, py - hw], [px + hw, py + hh - hw], [px, py + 2 * hh - hw], [px - hw, py + hh - hw]]);
}

/**
 * Paint a cube of any size at a world position (smoke, steam)
 * @param ctx Target context
 * @param view Current view
 * @param x World x
 * @param y World y
 * @param z World z
 * @param size Edge in voxels
 * @param top Fill of the top face
 * @param left Fill of the left face
 * @param right Fill of the right face
 * @returns Nothing
 */
export function drawCube(
  ctx: CanvasRenderingContext2D, view: IsoView, x: number, y: number, z: number, size: number,
  top: string, left: string, right: string,
): void {
  const [px, py] = view.project(x, y, z);
  drawFaces(ctx, px, py, view.hw * size, top, left, right);
}

/**
 * CSS color from a scaled RGB triple
 * @param color Channels 0 to 255
 * @param factor Brightness factor
 * @param alpha Optional opacity
 * @returns An rgb() or rgba() string
 */
export function cssColor(color: Rgb, factor = 1, alpha?: number): string {
  const [r, g, b] = color.map((q) => Math.min(255, (q * factor) | 0));
  return alpha === undefined ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${alpha})`;
}

/**
 * Paint a soft radial halo centered on a screen point
 * @param ctx Target context, usually in 'lighter' mode
 * @param point Screen center
 * @param radius Radius in pixels
 * @param color Halo color
 * @param alpha Opacity at the center
 * @returns Nothing
 */
export function drawHalo(
  ctx: CanvasRenderingContext2D, point: [number, number], radius: number, color: Rgb, alpha: number,
): void {
  if (alpha <= 0 || radius <= 0) return;
  const [x, y] = point;
  const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
  gradient.addColorStop(0, cssColor(color, 1, alpha));
  gradient.addColorStop(1, cssColor(color, 1, 0));
  ctx.fillStyle = gradient;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

/** A comic speech bubble above something in the scene */
export interface Bubble {
  x: number;
  y: number;
  /** Appearance, 0 to 1 */
  k: number;
  text: string;
}

/**
 * Paint a speech bubble that pops in with a small scale animation
 * @param ctx Target context
 * @param bubble Position, text and appearance
 * @returns Nothing
 */
export function drawBubble(ctx: CanvasRenderingContext2D, bubble: Bubble): void {
  const k = bubble.k;
  const scale = 0.7 + 0.3 * (1 - Math.pow(1 - k, 3));
  ctx.save();
  ctx.globalAlpha = Math.min(1, k * 1.4);
  ctx.translate(Math.round(bubble.x + 14), Math.round(bubble.y - 30));
  ctx.scale(scale, scale);
  ctx.font = `bold 19px ${FONT}`;
  const w = Math.ceil(ctx.measureText(bubble.text).width) + 26, h = 36, x0 = -w / 2, y0 = -h / 2;
  // rounded box with a tail at the bottom left
  const outline = (x: number, y: number, r: number) => {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + 18, y + h);
    ctx.lineTo(x + 6, y + h + 12);
    ctx.lineTo(x + 10, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  };
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  outline(x0 + 3, y0 + 3, 9);
  ctx.fill();
  outline(x0, y0, 9);
  ctx.fillStyle = '#fff6e6';
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = INK;
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(bubble.text, 0, 1);
  ctx.restore();
}

/**
 * Darken the edges of the canvas and add CRT scanlines
 * @param ctx Target context
 * @param width Canvas width
 * @param height Canvas height
 * @param scanlines Repeating scanline pattern
 * @returns Nothing
 */
export function drawScreenFinish(
  ctx: CanvasRenderingContext2D, width: number, height: number, scanlines: CanvasPattern | null,
): void {
  const cx = width / 2, cy = height / 2;
  const inner = Math.min(width, height) * 0.38, outer = Math.max(width, height) * 0.78;
  const vignette = ctx.createRadialGradient(cx, cy, inner, cx, cy, outer);
  vignette.addColorStop(0, 'rgba(21,16,13,0)');
  vignette.addColorStop(1, 'rgba(21,16,13,.85)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);
  if (scanlines) {
    ctx.fillStyle = scanlines;
    ctx.fillRect(0, 0, width, height);
  }
}

/**
 * Create the scanline pattern: one dark line every three pixels
 * @param ctx Context the pattern is used on
 * @returns The pattern, or null if the browser refuses it
 */
export function createScanlines(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  const tile = document.createElement('canvas');
  tile.width = 1;
  tile.height = 3;
  const tileCtx = tile.getContext('2d');
  if (!tileCtx) return null;
  tileCtx.fillStyle = 'rgba(0,0,0,0.2)';
  tileCtx.fillRect(0, 2, 1, 1);
  return ctx.createPattern(tile, 'repeat');
}

/** Duration of one complete loading animation in milliseconds */
export const LOADING_LOOP_MS = 2000;

/**
 * Paint a looping emoji loader in the middle of the canvas
 * @param ctx Target context
 * @param width Canvas width
 * @param height Canvas height
 * @param elapsed Milliseconds since loading started
 * @param alpha Opacity of the animation
 * @returns Nothing
 */
export function drawLoading(
  ctx: CanvasRenderingContext2D, width: number, height: number, elapsed: number, alpha: number,
): void {
  const frames = [
    ['🧙', '', '', '', ''],
    ['🧙', '', '', '', '👹'],
    ['🧙', '🔥', '', '', '👹'],
    ['🧙', '', '🔥', '', '👹'],
    ['🧙', '', '', '', '💥'],
    ['🧙', '', '', '', '💀'],
  ];
  const frame = frames[Math.floor(elapsed / (LOADING_LOOP_MS / frames.length)) % frames.length];
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = '28px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  frame.forEach((emoji, index) => {
    ctx.fillText(emoji, width / 2 + (index - 2) * 32, height / 2);
  });
  ctx.restore();
}
