import type * as THREE from 'three';
import { createVoxelMesh, type BakedMesh, type SharedUniforms, type VoxelMesh } from '../meshes';
import type { Bubble } from '../draw2d';
import type { IsoView } from '../view';
import type { PlacedModel, PropEntry, SceneFile, ScreenPoint, Vec3 } from '../types';

/** What the interactions get to build their meshes */
export interface SceneContext {
  scene: THREE.Scene;
  shared: SharedUniforms;
  lighting: SceneFile['lighting'];
  /** Room models by name */
  models: Map<string, PlacedModel>;
  /** Animation props by name, with their scene.json entry */
  props: Map<string, { model: PlacedModel; entry: PropEntry }>;
  /** Meshes of the models that slide, built from baked faces */
  sliding: Map<string, BakedMesh>;
}

/** State of the current frame */
export interface Frame {
  /** Time in milliseconds */
  now: number;
  /** Animation time in seconds (slower when the visitor prefers reduced motion) */
  t: number;
  /** Seconds since the previous frame, at most 0.05 */
  dt: number;
  /** Loading stage currently on screen, -1 before the first one */
  stage: number;
  /** Opacity of the stage that is fading in */
  fade: number;
  /** 0 = lights on, 1 = lights off */
  night: number;
  view: IsoView;
}

/**
 * Result of a hit test: an action to run on click, 'none' when the object is under the mouse but busy,
 * or null when the point misses it
 */
export type Hit = (() => void) | 'none' | null;

/** Something in the garage that reacts to clicks or animates */
export interface Interaction {
  /** Hit test, called on hover (for the cursor) and on click */
  hit?(m: ScreenPoint, frame: Frame): Hit;
  /** Move the 3D meshes, called before the WebGL render */
  update?(frame: Frame): void;
  /** Paint behind the room (seen through openings) */
  drawBehind?(ctx: CanvasRenderingContext2D, frame: Frame): void;
  /** Paint over the room */
  drawFront?(ctx: CanvasRenderingContext2D, frame: Frame): void;
  /** Speech bubble to show, if any */
  bubble?(frame: Frame): Bubble | null;
}

/**
 * Get a room model by name or fail with a clear message
 * @param ctx Scene context
 * @param name Model name from scene.json
 * @returns The model
 */
export function requireModel(ctx: SceneContext, name: string): PlacedModel {
  const model = ctx.models.get(name);
  if (!model) throw new Error(`scene.json: unknown model "${name}"`);
  return model;
}

/**
 * Get an animation prop by name or fail with a clear message
 * @param ctx Scene context
 * @param name Prop name from scene.json
 * @returns The prop and its entry
 */
export function requireProp(ctx: SceneContext, name: string): { model: PlacedModel; entry: PropEntry } {
  const prop = ctx.props.get(name);
  if (!prop) throw new Error(`scene.json: unknown prop "${name}"`);
  return prop;
}

/**
 * Get the sliding mesh of a model or fail with a clear message
 * @param ctx Scene context
 * @param name Model name, marked dynamic in scene.json
 * @returns The mesh
 */
export function requireSliding(ctx: SceneContext, name: string): BakedMesh {
  const mesh = ctx.sliding.get(name);
  if (!mesh) throw new Error(`scene.json: model "${name}" must be dynamic`);
  return mesh;
}

/**
 * Build a free voxel mesh from a model or prop and add it to the scene
 * @param ctx Scene context
 * @param model Voxels in world coordinates
 * @param stage Stage the mesh appears at
 * @param options Lighting options of a prop
 * @param order Order of appearance of each voxel, for meshes that grow
 * @returns The mesh
 */
export function addVoxelMesh(
  ctx: SceneContext,
  model: PlacedModel,
  stage: number,
  options: Pick<PropEntry, 'lightAt' | 'emissive'> = {},
  order?: number[],
): VoxelMesh {
  const mesh = createVoxelMesh(
    model.voxels.map((v, i) => [v.x, v.y, v.z, v.color, order?.[i]]),
    { stage, day: ctx.lighting.day, night: ctx.lighting.night, lightAt: options.lightAt, emissive: options.emissive },
    ctx.shared,
  );
  ctx.scene.add(mesh);
  return mesh;
}

/**
 * Ease out: fast start, slow end
 * @param x Progress, clamped to 0..1
 * @returns Eased progress
 */
export function easeOut(x: number): number {
  const k = Math.max(0, Math.min(1, x));
  return 1 - Math.pow(1 - k, 3);
}

/**
 * Smooth step: slow start and end
 * @param x Progress, clamped to 0..1
 * @returns Eased progress
 */
export function smoothStep(x: number): number {
  const k = Math.max(0, Math.min(1, x));
  return k * k * (3 - 2 * k);
}

/**
 * Distance from a screen point to the projection of a world point
 * @param m Screen point
 * @param view Current view
 * @param p World point
 * @returns Distance in pixels
 */
export function screenDistance(m: ScreenPoint, view: IsoView, p: Vec3): number {
  const [x, y] = view.project(p[0], p[1], p[2]);
  return Math.hypot(m.x - x, m.y - y);
}
