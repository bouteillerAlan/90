import type { EffectSpec, EffectType, PlacedModel, Rgb } from './types';

/** Effects whose voxels give off their own light */
export const EMISSIVE: ReadonlySet<EffectType> = new Set([
  'code', 'neon', 'fairy', 'fan', 'led', 'vu', 'tube', 'window', 'bulb',
]);

/** Effects whose color changes over time */
export const ANIMATED: ReadonlySet<EffectType> = new Set([
  'code', 'neon', 'fairy', 'fan', 'led', 'vu', 'tube', 'platter',
]);

/** A voxel with an effect and the values the effect reads */
export interface EffectVoxel {
  x: number;
  y: number;
  z: number;
  color: Rgb;
  type: EffectType;
  /** Column inside a screen or VU meter */
  column: number;
  /** Row inside a screen (from the top) or VU meter (from the bottom) */
  row: number;
  /** Number of rows of a screen */
  rows: number;
  /** Seed of the fake code shown on a screen */
  seed: number;
  /** World center of a turntable platter */
  centerX: number;
  centerY: number;
}

const CODE_COLORS: Rgb[] = [[255, 106, 0], [255, 176, 0], [240, 166, 245], [255, 217, 168], [120, 200, 255]];
const SCREEN_BACKGROUND: Rgb = [12, 14, 22];

/**
 * Cheap deterministic hash of three numbers
 * @param a First input
 * @param b Second input
 * @param c Third input
 * @returns A pseudo-random number between 0 and 1
 */
export function hash3(a: number, b: number, c: number): number {
  const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Describe a voxel of a model with an effect, deriving the screen column and row from its place in the model
 * @param model The model in world coordinates
 * @param effect Effect declared for the model in scene.json
 * @param voxel One voxel of the model
 * @returns The voxel with every value its effect needs
 */
export function toEffectVoxel(
  model: PlacedModel, effect: EffectSpec, voxel: PlacedModel['voxels'][number],
): EffectVoxel {
  const lx = voxel.x - model.position[0];
  const ly = voxel.y - model.position[1];
  const lz = voxel.z - model.position[2];
  const out: EffectVoxel = { ...voxel, type: effect.type, column: 0, row: 0, rows: 0, seed: 0, centerX: 0, centerY: 0 };
  if (effect.type === 'code') {
    out.column = effect.columns === 'x' ? lx : model.size[1] - 1 - ly;
    out.row = model.size[2] - 1 - lz;
    out.rows = model.size[2];
    out.seed = effect.seed;
  } else if (effect.type === 'vu') {
    out.column = ly;
    out.row = lz;
  } else if (effect.type === 'platter') {
    out.centerX = model.position[0] + effect.center[0];
    out.centerY = model.position[1] + effect.center[1];
  }
  return out;
}

/**
 * Color of a fake line of code on a monitor
 * @param v Screen voxel
 * @param t Time in seconds
 * @returns The voxel color
 */
function codeColor(v: EffectVoxel, t: number): Rgb {
  // every other row is the gap between two text lines
  if (v.row % 2) return SCREEN_BACKGROUND;
  const line = (v.row >> 1) + Math.floor(t * 0.9 + v.seed * 7);
  // two first columns: line numbers
  if (v.column <= 1) return v.column === 0 && hash3(line, 0, 4) > 0.2 ? [70, 74, 96] : SCREEN_BACKGROUND;
  // blinking cursor on the last line
  if ((v.row >> 1) === (v.rows >> 1) - 1 && v.column === 3 && Math.sin(t * 6) > 0) return [255, 217, 168];
  if (hash3(line, v.seed, 6) < 0.16) return SCREEN_BACKGROUND;
  const indent = 3 + 2 * Math.floor(hash3(line, v.seed, 1) * 3);
  const p = v.column - indent;
  if (p < 0) return SCREEN_BACKGROUND;
  // words of 3 or 4 characters separated by spaces
  const word = Math.floor(p / 5);
  const inWord = p % 5;
  const words = 1 + Math.floor(hash3(line, v.seed, 2) * 4);
  if (word >= words || inWord >= (hash3(line, word, 3) > 0.5 ? 4 : 3)) return SCREEN_BACKGROUND;
  return CODE_COLORS[Math.floor(hash3(line, word + v.seed, 5) * 5)];
}

/**
 * Color of a turntable platter voxel: the record spins, with a moving highlight
 * @param v Platter voxel
 * @param t Time in seconds, or null for the still image
 * @returns The unlit voxel color
 */
function platterColor(v: EffectVoxel, t: number | null): Rgb {
  const dx = v.x + 0.5 - v.centerX;
  const dy = v.y + 0.5 - v.centerY;
  const d = Math.hypot(dx, dy);
  const angle = Math.atan2(dy, dx) - (t === null ? 0 : t * 3.5);
  const TAU = Math.PI * 2;
  const m = ((angle % TAU) + TAU) % TAU;
  let c: Rgb;
  if (d < 2.3) c = d < 0.6 ? [200, 200, 206] : t !== null && m < 1 ? [240, 230, 210] : [255, 106, 0];
  else if (t !== null && m % Math.PI < 0.3) c = [84, 84, 90];
  else c = Math.floor(d * 1.5) % 2 ? [22, 22, 24] : [30, 30, 33];
  return c;
}

/**
 * Current color of a voxel with an effect
 * @param v The voxel
 * @param t Time in seconds, or null for the still image of the platter
 * @returns The color, possibly above 255 before clamping; the platter is not lit yet, the others glow
 */
export function effectColor(v: EffectVoxel, t: number | null): Rgb {
  const time = t ?? 0;
  let q = 1;
  let c = v.color;
  // effects that vary along the model use coarse cells of 2 voxels
  const X = v.x >> 1;
  const Y = v.y >> 1;
  const Z = v.z >> 1;
  switch (v.type) {
    case 'code':
      return codeColor(v, time);
    case 'platter':
      return platterColor(v, t);
    case 'neon':
      q = 0.93 + 0.07 * Math.sin(time * 0.45 + X * 0.14);
      break;
    case 'fairy':
      q = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(time * 1.6 + X * 0.7 + Y * 1.3));
      break;
    case 'fan': {
      // rainbow RGB fan
      const h = time * 0.8 + (v.y + v.z) * 0.25;
      return [128 + 127 * Math.sin(h), 128 + 127 * Math.sin(h + 2.1), 128 + 127 * Math.sin(h + 4.2)];
    }
    case 'led':
      q = hash3(X * 3 + Y, Z, Math.floor(time * (0.8 + ((X + Y + Z) % 4) * 0.5))) > 0.42 ? 1 : 0.13;
      break;
    case 'vu': {
      // 2 bars of 2 voxels with a dark gap, green then yellow then red from the bottom
      if (v.column % 3 === 2) return [30, 30, 32];
      const bounce = Math.abs(Math.sin(time * 5 + Math.floor(v.column / 3) * 1.7)) * (0.6 + 0.4 * Math.sin(time * 1.3));
      const level = (0.25 + 0.75 * bounce) * 6;
      c = v.row >= 5 ? [255, 40, 20] : v.row >= 3 ? [255, 176, 0] : [90, 255, 140];
      q = v.row < level ? 1 : 0.12;
      break;
    }
    case 'tube':
      // the shop light fails for a split second now and then
      q = hash3(Math.floor(time * 10), 1, 1) > 0.985 ? 0.35 : 1;
      break;
    default:
      break;
  }
  return [c[0] * q, c[1] * q, c[2] * q];
}
