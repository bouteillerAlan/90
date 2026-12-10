/*
 * Shapes of the garage scene description (src/assets/garage/scene.json) and of the data built from it.
 * Every coordinate is in voxels: x and y lie on the floor, z points up.
 */

export type Vec2 = [number, number];
export type Vec3 = [number, number, number];
export type Rgb = [number, number, number];

/** Axis-aligned box written as [x0, x1, y0, y1, z0, z1] */
export type Box3 = [number, number, number, number, number, number];

/** Animated material of a model, see effects.ts for what each one looks like */
export type EffectSpec =
  | { type: 'code'; seed: number; columns: 'x' | '-y' }
  | { type: 'platter'; center: Vec2 }
  | { type: 'neon' | 'fairy' | 'fan' | 'led' | 'vu' | 'tube' | 'window' | 'bulb' };

export type EffectType = EffectSpec['type'];

/** One object of the room */
export interface ModelEntry {
  name: string;
  /** Path of the .vox file, relative to src/assets/garage */
  file: string;
  /** World position of the model's voxel (0, 0, 0) */
  position: Vec3;
  /** Loading step at which the model appears (0 = first) */
  stage: number;
  /** Moved by an interaction, so it is not merged into the static room */
  dynamic?: boolean;
  effect?: EffectSpec;
}

/** A model used only by an animation (it is not part of the room until something shows it) */
export interface PropEntry {
  name: string;
  file: string;
  position: Vec3;
  stage: number;
  /** Light every voxel as if it stood at this point */
  lightAt?: Vec3;
  /** Ignore the lights and use the model colors as they are */
  emissive?: boolean;
  /** Brightness factor applied to an emissive prop */
  tint?: number;
  /** Name of the light set to use instead of the room lights */
  lighting?: string;
}

export interface PointLight {
  position: Vec3;
  color: Rgb;
  intensity: number;
  /** Quadratic falloff: intensity / (1 + falloff * distance²) */
  falloff: number;
}

export interface LightSet {
  ambient: Rgb;
  /** Weight of the vertical distance in the falloff, above 1 makes lights spread more along the floor */
  heightWeight: number;
  lights: PointLight[];
}

export type FlickerType = 'steady' | 'flame' | 'neon' | 'tube';

/** Soft additive halo drawn over the scene */
export interface GlowEntry {
  position: Vec3;
  /** Radius in voxels */
  radius: number;
  color: Rgb;
  alpha: number;
  flicker: FlickerType;
  stage: number;
  /** Turned off with the light switch */
  switchable?: boolean;
}

export interface Interactions {
  lightSwitch: { hitBox: Box3 };
  garageDoor: {
    models: string[];
    /** Door opening on the wall, as [x0, x1, z0, z1] */
    opening: [number, number, number, number];
    /** World y of the inner face of the wall that holds the door */
    wallY: number;
    /** Highest z a door voxel can reach, the rest slides into the ceiling */
    topZ: number;
    /** How far the door slides up, in voxels */
    travel: number;
  };
  motorcycle: { model: string; pivot: Vec3; leanDegrees: number; exhaust: Vec3; headlight: Vec3; tailLight: Vec3 };
  officeChair: { model: string; axis: Vec2; hitBox: Box3 };
  fridge: {
    door: string;
    hinge: Vec2;
    hitBox: Box3;
    inside: { center: Vec3; size: Vec2 };
    glow: Vec3;
    hat: { model: string; from: Vec3; to: Vec3 };
  };
  printer: {
    print: string;
    head: string;
    nozzle: string;
    led: string;
    durationMs: number;
    park: Vec3;
    ledPosition: Vec3;
    ledGlow: Vec3;
    hitBox: Box3;
    bubble: Vec3;
  };
  trashCan: { lid: string; creature: string; anchor: Vec3; hitRadius: number; rimZ: number };
}

export interface SceneFile {
  models: ModelEntry[];
  props: PropEntry[];
  lighting: { day: LightSet; night: LightSet; [name: string]: LightSet };
  glows: GlowEntry[];
  ambience: { steam: { position: Vec3 }; dust: { count: number; min: Vec3; max: Vec3 } };
  interactions: Interactions;
}

/** A voxel in world coordinates */
export interface Voxel {
  x: number;
  y: number;
  z: number;
  color: Rgb;
}

/** A model or prop with its voxels already moved to world coordinates */
export interface PlacedModel {
  name: string;
  stage: number;
  /** Size of the .vox model, used by effects that depend on the position inside the model */
  size: Vec3;
  position: Vec3;
  voxels: Voxel[];
}

/** A point on the 2D canvas, in CSS pixels */
export interface ScreenPoint {
  x: number;
  y: number;
}
