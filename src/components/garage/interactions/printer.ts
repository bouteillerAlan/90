import * as THREE from 'three';
import { createGlowQuad, type GlowMesh, type VoxelMesh } from '../meshes';
import type { Bubble } from '../draw2d';
import type { Interactions, PlacedModel, ScreenPoint, Vec3 } from '../types';
import { addVoxelMesh, requireProp, type Frame, type Hit, type Interaction, type SceneContext } from './context';

const ORANGE: Vec3 = [1, 0.42, 0.05];
const GREEN: Vec3 = [0.25, 1, 0.45];
/** How long the "printed!" bubble stays, in milliseconds */
const BUBBLE_MS = 3500;

/**
 * Order in which a printer lays the voxels: layer by layer, row by row, going back and forth
 * @param model The finished print
 * @returns For each voxel of the model, its rank in the print
 */
function printOrder(model: PlacedModel): number[] {
  const [px, py, pz] = model.position;
  const ranked = model.voxels.map((v, i) => ({ i, x: v.x - px, y: v.y - py, z: v.z - pz }));
  ranked.sort((a, b) => a.z - b.z || a.y - b.y || (a.y & 1 ? b.x - a.x : a.x - b.x));
  const order: number[] = [];
  ranked.forEach((r, rank) => { order[r.i] = rank; });
  return order;
}

/** 3D printer on the desk: prints a tugboat voxel by voxel, then a click makes it hop onto the floor */
export class Printer implements Interaction {
  private readonly print: VoxelMesh;
  /** Voxels of the print in print order */
  private readonly path: Vec3[];
  /** Center of the print's base, the point it hops around */
  private readonly pivot: Vec3;
  private readonly head: VoxelMesh;
  private readonly nozzle: VoxelMesh;
  private readonly led: VoxelMesh;
  private readonly nozzleGlow: GlowMesh;
  private readonly ledGlow: GlowMesh;
  private startedAt: number | null = null;
  private doneAt: number | null = null;
  private hoppedAt: number | null = null;

  /**
   * Build the print, the moving head and the status LED
   * @param config Printer settings from scene.json
   * @param ctx Scene context
   */
  constructor(private readonly config: Interactions['printer'], ctx: SceneContext) {
    const print = requireProp(ctx, config.print);
    const order = printOrder(print.model);
    this.print = addVoxelMesh(ctx, print.model, print.entry.stage, print.entry, order);
    this.print.uniforms.uCount.value = 0;
    this.path = [];
    print.model.voxels.forEach((v, i) => { this.path[order[i]] = [v.x, v.y, v.z]; });
    const { position, size } = print.model;
    this.pivot = [position[0] + size[0] / 2, position[1] + size[1] / 2, position[2]];

    const part = (name: string) => {
      const prop = requireProp(ctx, name);
      return addVoxelMesh(ctx, prop.model, prop.entry.stage, prop.entry);
    };
    this.head = part(config.head);
    this.nozzle = part(config.nozzle);
    this.led = part(config.led);
    // the LED is a thin flat light on the front of the printer base
    this.led.matrix.makeTranslation(...config.ledPosition).multiply(new THREE.Matrix4().makeScale(1, 0.4, 0.9));

    this.nozzleGlow = createGlowQuad(1.25, [1, 0.55, 0.16], 2.5, ctx.shared);
    this.ledGlow = createGlowQuad(1.8, [1, 1, 1], 2.5, ctx.shared);
    this.ledGlow.matrix.makeTranslation(...config.ledGlow);
    ctx.scene.add(this.nozzleGlow, this.ledGlow);
  }

  /**
   * Hit test on the printer once the print is done
   * @param m Screen point
   * @param frame Current frame
   * @returns Hop action or null
   */
  hit(m: ScreenPoint, frame: Frame): Hit {
    if (this.doneAt === null || this.hoppedAt !== null || !frame.view.hitsBox(m, this.config.hitBox)) return null;
    return () => { this.hoppedAt = performance.now(); };
  }

  /**
   * Advance the print, move the head and set the LED
   * @param frame Current frame
   * @returns Nothing
   */
  update(frame: Frame): void {
    const { now } = frame;
    // the printer starts when the desk is on screen
    if (frame.stage >= 3 && this.startedAt === null) this.startedAt = now;
    const total = this.path.length;
    const elapsed = this.startedAt === null ? 0 : now - this.startedAt;
    const printed = Math.min(total, Math.floor((total * elapsed) / this.config.durationMs));
    this.print.uniforms.uCount.value = printed;
    if (printed >= total && this.startedAt !== null && this.doneAt === null) this.doneAt = now;
    const printing = this.startedAt !== null && printed < total;

    // the head sits on the voxel being laid, or parks when idle
    const [x, y, zBase] = printing ? this.path[printed] : this.config.park;
    const z = zBase + (printing ? 1 : 0);
    this.head.matrix.makeTranslation(x - 0.5, y - 0.5, z + 1);
    this.nozzle.matrix.makeTranslation(x + 0.25, y + 0.25, z).multiply(new THREE.Matrix4().makeScale(0.5, 0.5, 0.5));
    this.nozzleGlow.matrix.makeTranslation(x + 0.5, y + 0.5, z);
    this.nozzleGlow.uniforms.uA.value = printing ? 0.35 + 0.15 * Math.sin(now * 0.02) : 0;

    // LED: dim before the start, orange while printing, blinking green when done, steady green once taken
    let color = ORANGE, level = 0.9;
    if (this.hoppedAt !== null) { color = GREEN; level = 0.35; }
    else if (this.doneAt !== null) { color = GREEN; level = Math.sin(now * 0.0063) > 0 ? 1 : 0.08; }
    else if (this.startedAt === null) level = 0.3;
    this.led.uniforms.uTint.value.set(color[0] * level + 0.06, color[1] * level + 0.06, color[2] * level + 0.06);
    this.ledGlow.uniforms.uC.value.set(...color);
    this.ledGlow.uniforms.uA.value = level * 0.8;

    if (this.hoppedAt !== null) this.updateHop(now);
  }

  /**
   * The print hops off the bed, over the desk edge, and lands upright on the floor
   * @param now Current time in milliseconds
   * @returns Nothing
   */
  private updateHop(now: number): void {
    const s = (now - this.hoppedAt!) / 1000;
    let dx: number, dz: number, wobble = 0;
    if (s < 0.9) {
      const k = s / 0.9;
      dx = 15 * k;
      dz = -26 * k * k + 6 * Math.sin(Math.PI * Math.min(1, k * 1.25)) * (1 - k);
    } else if (s < 1.2) {
      const k = (s - 0.9) / 0.3;
      dx = 15 + 1.2 * k;
      dz = -26 + 2 * Math.sin(Math.PI * k);
      wobble = Math.sin(k * Math.PI) * 0.18;
    } else {
      const k = Math.min(1, (s - 1.2) / 0.5);
      dx = 16.2;
      dz = -26;
      wobble = Math.sin(k * Math.PI * 3) * 0.06 * (1 - k);
    }
    const [px, py, pz] = this.pivot;
    this.print.matrix
      .makeTranslation(px + dx, py, pz + dz)
      .multiply(new THREE.Matrix4().makeRotationY(wobble))
      .multiply(new THREE.Matrix4().makeTranslation(-px, -py, -pz));
  }

  /**
   * "printed!" bubble for a few seconds after the print ends
   * @param frame Current frame
   * @returns The bubble or null
   */
  bubble(frame: Frame): Bubble | null {
    if (this.doneAt === null) return null;
    const age = frame.now - this.doneAt;
    if (age >= BUBBLE_MS) return null;
    const [x, y] = frame.view.project(...this.config.bubble);
    const k = Math.min(1, age / 140) * Math.min(1, (BUBBLE_MS - age) / 300);
    return { x, y, k: Math.max(0, k), text: 'printed!' };
  }
}
