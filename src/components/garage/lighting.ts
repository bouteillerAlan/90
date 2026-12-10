import type { LightSet, Rgb } from './types';

/**
 * Light received at a point: ambient plus every point light with a quadratic falloff
 * @param set Lights to add up
 * @param x World x of the point
 * @param y World y of the point
 * @param z World z of the point
 * @returns Red, green and blue light factors (1 = color as authored)
 */
export function lightAt(set: LightSet, x: number, y: number, z: number): Rgb {
  let r = set.ambient[0];
  let g = set.ambient[1];
  let b = set.ambient[2];
  for (const light of set.lights) {
    const dx = x - light.position[0];
    const dy = y - light.position[1];
    const dz = z - light.position[2];
    const k = light.intensity / (1 + light.falloff * (dx * dx + dy * dy + dz * dz * set.heightWeight));
    r += light.color[0] * k;
    g += light.color[1] * k;
    b += light.color[2] * k;
  }
  return [r, g, b];
}

/**
 * Light received at the center of a voxel
 * @param set Lights to add up
 * @param x Voxel x
 * @param y Voxel y
 * @param z Voxel z
 * @returns Red, green and blue light factors
 */
export function lightAtVoxel(set: LightSet, x: number, y: number, z: number): Rgb {
  return lightAt(set, x + 0.5, y + 0.5, z + 0.5);
}

/**
 * Apply light to a color and pull it slightly toward grey, which keeps the night palette cohesive
 * @param color Authored color, 0 to 255
 * @param light Light factors from lightAt
 * @returns The lit color, not clamped
 */
export function shade(color: Rgb, light: Rgb): Rgb {
  const r = color[0] * light[0];
  const g = color[1] * light[1];
  const b = color[2] * light[2];
  const luminance = r * 0.3 + g * 0.59 + b * 0.11;
  return [r * 0.88 + luminance * 0.12, g * 0.88 + luminance * 0.12, b * 0.88 + luminance * 0.12];
}

/**
 * Scale a color and convert it to bytes, truncating like the 2D canvas did in the original scene
 * @param color Color to scale
 * @param factor Brightness factor
 * @returns Integer color, each channel at most 255
 */
export function toBytes(color: Rgb, factor: number): Rgb {
  return [
    Math.min(255, (color[0] * factor) | 0),
    Math.min(255, (color[1] * factor) | 0),
    Math.min(255, (color[2] * factor) | 0),
  ];
}

/**
 * How much a lit voxel keeps of its daytime color once the room lights are off
 * @param day Daytime light factors at the voxel
 * @param night Night light factors at the voxel
 * @returns Per channel ratio as a byte (255 = unchanged)
 */
export function nightRatio(day: Rgb, night: Rgb): Rgb {
  return [0, 1, 2].map((i) => Math.max(0, Math.min(255, Math.round((255 * night[i]) / Math.max(1e-3, day[i]))))) as Rgb;
}
