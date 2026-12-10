import { ANIMATED, EMISSIVE, effectColor, toEffectVoxel, type EffectVoxel } from './effects';
import { lightAtVoxel, nightRatio, shade, toBytes } from './lighting';
import type { LightSet, ModelEntry, PlacedModel, Rgb } from './types';

/** Stage of an empty cell: higher than any real stage, so faces next to it are always shown */
export const EMPTY = 99;

/**
 * Stage given to the cells of moving models: higher than the last loading stage, so the room keeps the faces
 * they cover and nothing looks cut when they move away
 */
const MOVING = 7;

/** Brightness of the three visible faces of a glowing voxel: top, left (+y) and right (+x) */
const EMISSIVE_FACES: Rgb = [1, 0.85, 0.92];

/** Brightness of the left (+y) and right (+x) faces of a lit voxel, the top gets 1 */
const SIDE_SHADE = { left: 0.62, right: 0.8 };

/** Faces of one mesh, packed as the vertex attributes of the shaders in meshes.ts */
export class FaceBuffer {
  count = 0;
  positions = new Float32Array(4 * 3 * 1024);
  /** Color once every neighbour has appeared */
  colors = new Uint8Array(4 * 3 * 1024);
  /** Color while later neighbours are still hidden (they do not darken the corners yet) */
  earlyColors = new Uint8Array(4 * 3 * 1024);
  /** Stage the face appears at, stage it gets covered at, stage its corners get their final shading at */
  stages = new Uint8Array(4 * 3 * 1024);
  /** Share of the color kept with the lights off */
  night = new Uint8Array(4 * 3 * 1024);

  /**
   * Make room for one more face, doubling the arrays when they are full
   * @returns Nothing
   */
  private grow(): void {
    if ((this.count + 1) * 12 <= this.positions.length) return;
    const bigger = <T extends Float32Array | Uint8Array>(a: T): T => {
      const b = new (a.constructor as new (n: number) => T)(a.length * 2);
      b.set(a);
      return b;
    };
    this.positions = bigger(this.positions);
    this.colors = bigger(this.colors);
    this.earlyColors = bigger(this.earlyColors);
    this.stages = bigger(this.stages);
    this.night = bigger(this.night);
  }

  /**
   * Add a quad
   * @param corners Its four corners in world coordinates
   * @param color Final color
   * @param earlyColor Color while later neighbours are hidden
   * @param stages Appear, covered and final shading stages
   * @param night Share of the color kept with the lights off, as bytes
   * @returns Index of the face, to update its color later
   */
  add(corners: number[][], color: Rgb, earlyColor: Rgb, stages: Rgb, night: Rgb): number {
    this.grow();
    for (let k = 0; k < 4; k++) {
      const o = (this.count * 4 + k) * 3;
      this.positions.set(corners[k], o);
      this.colors.set(color, o);
      this.earlyColors.set(earlyColor, o);
      this.stages.set([stages[0], Math.min(255, stages[1]), Math.min(255, stages[2])], o);
      this.night.set(night, o);
    }
    return this.count++;
  }

  /**
   * Change the color of a face added before
   * @param face Index returned by add
   * @param color New color, used both as final and early color
   * @returns Nothing
   */
  setColor(face: number, color: Rgb): void {
    for (let k = 0; k < 4; k++) {
      const o = (face * 4 + k) * 3;
      this.colors.set(color, o);
      this.earlyColors.set(color, o);
    }
  }
}

/** A face whose color is recomputed every frame */
export interface AnimatedFace {
  face: number;
  voxel: EffectVoxel;
  /** Brightness of this side of the voxel */
  factor: number;
  /** Light received by a lit animated voxel (the platter), null for a glowing one */
  light: Rgb | null;
}

/** Everything the GPU needs, built from the voxels */
export interface BakedWorld {
  /** Every static voxel face */
  room: FaceBuffer;
  /** Faces of animated static voxels (screens, LEDs, platter…) */
  animated: FaceBuffer;
  animatedFaces: AnimatedFace[];
  /** Faces of models that only slide (garage door, trash lid, motorcycle), by model name */
  sliding: Map<string, FaceBuffer>;
}

/** Stage of every cell of the scene, used to know which faces are visible */
class StageGrid {
  private readonly min: [number, number, number];
  private readonly size: [number, number, number];
  private readonly cells: Uint8Array;

  /**
   * Create a grid that covers every voxel of the models, with an empty border
   * @param models Models to cover
   */
  constructor(models: PlacedModel[]) {
    const lo = [Infinity, Infinity, Infinity];
    const hi = [-Infinity, -Infinity, -Infinity];
    for (const m of models) for (const v of m.voxels) {
      lo[0] = Math.min(lo[0], v.x); lo[1] = Math.min(lo[1], v.y); lo[2] = Math.min(lo[2], v.z);
      hi[0] = Math.max(hi[0], v.x); hi[1] = Math.max(hi[1], v.y); hi[2] = Math.max(hi[2], v.z);
    }
    this.min = [lo[0] - 1, lo[1] - 1, lo[2] - 1];
    this.size = [hi[0] - lo[0] + 3, hi[1] - lo[1] + 3, hi[2] - lo[2] + 3];
    this.cells = new Uint8Array(this.size[0] * this.size[1] * this.size[2]).fill(EMPTY);
  }

  /**
   * Index of a cell, or -1 outside the grid
   * @param x Cell x
   * @param y Cell y
   * @param z Cell z
   * @returns The index in the cell array
   */
  private index(x: number, y: number, z: number): number {
    const i = x - this.min[0], j = y - this.min[1], k = z - this.min[2];
    if (i < 0 || j < 0 || k < 0 || i >= this.size[0] || j >= this.size[1] || k >= this.size[2]) return -1;
    return (i * this.size[1] + j) * this.size[2] + k;
  }

  /**
   * Stage of the voxel in a cell
   * @param x Cell x
   * @param y Cell y
   * @param z Cell z
   * @returns Its stage, or EMPTY
   */
  get(x: number, y: number, z: number): number {
    const i = this.index(x, y, z);
    return i < 0 ? EMPTY : this.cells[i];
  }

  /**
   * Fill a cell
   * @param x Cell x
   * @param y Cell y
   * @param z Cell z
   * @param stage Stage of the voxel there
   * @returns Nothing
   */
  set(x: number, y: number, z: number, stage: number): void {
    const i = this.index(x, y, z);
    if (i >= 0) this.cells[i] = stage;
  }
}

/** Ambient occlusion of one face: final, early (only earlier neighbours count) and latest neighbour stage */
type Occlusion = [number, number, number];

/**
 * Darken a face by the 8 cells around it, in the plane just outside the face
 * @param stage Stage of the voxel
 * @param around Stage of the cell at offset (a, b) in that plane
 * @returns Final factor, factor before later neighbours appear, and the stage of the latest neighbour
 */
function occlusion(stage: number, around: (a: number, b: number) => number): Occlusion {
  let all = 0;
  let early = 0;
  let latest = 0;
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    if (!a && !b) continue;
    const s = around(a, b);
    if (s >= EMPTY) continue;
    // diagonal neighbours darken less than side ones
    const weight = a && b ? 0.6 : 1;
    all += weight;
    if (s <= stage) early += weight;
    else if (s > latest) latest = s;
  }
  return [Math.max(0.5, 1 - all * 0.07), Math.max(0.5, 1 - early * 0.07), latest];
}

/** Options of the bake */
export interface BakeOptions {
  day: LightSet;
  night: LightSet;
  /** Moving models that are drawn as separate rotating meshes, so they get no faces here */
  rotating: ReadonlySet<string>;
}

/**
 * Compute every visible face of the room with its lighting, step by step so the page stays responsive
 * @param models Room models from scene.json, in world coordinates
 * @param entries Their scene.json entries, in the same order
 * @param options Lights and models to leave out
 * @returns A generator that yields its progress (0 to 1) and returns the baked faces
 */
export function* bakeWorld(
  models: PlacedModel[], entries: ModelEntry[], options: BakeOptions,
): Generator<number, BakedWorld> {
  const grid = new StageGrid(models);
  models.forEach((m, i) => {
    const stage = entries[i].dynamic ? MOVING : m.stage;
    for (const v of m.voxels) grid.set(v.x, v.y, v.z, stage);
  });
  const total = models.reduce((n, m) => n + m.voxels.length, 0);

  const baked: BakedWorld = {
    room: new FaceBuffer(), animated: new FaceBuffer(), animatedFaces: [], sliding: new Map(),
  };
  let done = 0;
  for (let i = 0; i < models.length; i++) {
    const model = models[i];
    const entry = entries[i];
    if (options.rotating.has(model.name)) {
      done += model.voxels.length;
      continue;
    }
    const effect = entry.effect;
    const emissive = !!effect && EMISSIVE.has(effect.type);
    const animated = !!effect && ANIMATED.has(effect.type);
    let target = animated ? baked.animated : baked.room;
    if (entry.dynamic) {
      target = baked.sliding.get(model.name) ?? new FaceBuffer();
      baked.sliding.set(model.name, target);
    }
    const stage = entry.dynamic ? MOVING : model.stage;

    for (const v of model.voxels) {
      if (++done % 4000 === 0) yield done / total;
      const { x, y, z } = v;
      const above = grid.get(x, y, z + 1);
      const left = grid.get(x, y + 1, z);
      const right = grid.get(x + 1, y, z);
      // a face is built when its neighbour appears later (or never), it is hidden again once the neighbour shows
      const top = above > stage, side = left > stage, front = right > stage;
      if (!top && !side && !front) continue;

      const none: Occlusion = [1, 1, 0];
      const ao = [
        top ? occlusion(stage, (a, b) => grid.get(x + a, y + b, z + 1)) : none,
        side ? occlusion(stage, (a, b) => grid.get(x + a, y + 1, z + b)) : none,
        front ? occlusion(stage, (a, b) => grid.get(x + 1, y + a, z + b)) : none,
      ];

      const effectVoxel = effect ? toEffectVoxel(model, effect, v) : null;
      let finals: Rgb[];
      let earlies: Rgb[];
      let night: Rgb = [255, 255, 255];
      let light: Rgb | null = null;
      if (emissive) {
        const color = animated && effectVoxel ? effectColor(effectVoxel, 0.37) : v.color;
        finals = earlies = EMISSIVE_FACES.map((f) => toBytes(color, f));
      } else {
        light = lightAtVoxel(options.day, x, y, z);
        night = nightRatio(light, lightAtVoxel(options.night, x, y, z));
        const base = effectVoxel ? effectColor(effectVoxel, null) : v.color;
        const color = shade(base, light);
        const factors = [1, SIDE_SHADE.left, SIDE_SHADE.right];
        finals = factors.map((f, k) => toBytes(color, f * ao[k][0]));
        // the early color only differs while a later neighbour is still hidden
        earlies = factors.map((f, k) => (ao[k][2] > stage ? toBytes(color, f * ao[k][1]) : finals[k]));
      }

      // moving models appear at their own stage and are never covered
      const stagesOf = (hide: number, k: number): Rgb =>
        entry.dynamic ? [model.stage, 255, 0] : [stage, hide, ao[k][2]];
      const add = (k: number, corners: number[][], hide: number) => {
        const face = target.add(corners, finals[k], earlies[k], stagesOf(hide, k), night);
        if (animated && effectVoxel) {
          const factor = emissive ? EMISSIVE_FACES[k] : [1, SIDE_SHADE.left, SIDE_SHADE.right][k] * ao[k][0];
          baked.animatedFaces.push({ face, voxel: effectVoxel, factor, light });
        }
      };
      if (top) add(0, [[x, y, z + 1], [x + 1, y, z + 1], [x + 1, y + 1, z + 1], [x, y + 1, z + 1]], above);
      if (side) add(1, [[x, y + 1, z + 1], [x + 1, y + 1, z + 1], [x + 1, y + 1, z], [x, y + 1, z]], left);
      if (front) add(2, [[x + 1, y, z + 1], [x + 1, y + 1, z + 1], [x + 1, y + 1, z], [x + 1, y, z]], right);
    }
  }
  return baked;
}

/**
 * Recompute the colors of the animated faces for a moment in time
 * @param baked The baked world
 * @param t Time in seconds
 * @returns Nothing, the animated face buffer is updated in place
 */
export function animateFaces(baked: BakedWorld, t: number): void {
  for (const f of baked.animatedFaces) {
    const color = effectColor(f.voxel, t);
    baked.animated.setColor(f.face, toBytes(f.light ? shade(color, f.light) : color, f.factor));
  }
}
