import * as THREE from 'three';
import { drawHalo } from '../draw2d';
import { createFridgeInside, type VoxelMesh } from '../meshes';
import type { Interactions, ScreenPoint, Vec3 } from '../types';
import {
  addVoxelMesh, easeOut, requireModel, requireProp, type Frame, type Hit, type Interaction, type SceneContext,
} from './context';

/** Widest door angle in radians */
const OPEN_ANGLE = 1.75;

/** Fridge: a click opens the door, a fedora jumps out and lands on the floor, the door closes */
export class Fridge implements Interaction {
  private readonly door: VoxelMesh;
  private readonly inside: THREE.Mesh;
  private readonly hat: VoxelMesh;
  /** Point of the hat that follows the jump: the middle of the brim's underside, at rest */
  private readonly hatAnchor: Vec3;
  private openedAt: number | null = null;
  private hatAt: number | null = null;
  /** Door opening, 0 to 1 */
  private openness = 0;

  /**
   * Build the door, the lit inside and the hat
   * @param config Fridge settings from scene.json
   * @param ctx Scene context
   */
  constructor(private readonly config: Interactions['fridge'], ctx: SceneContext) {
    const doorModel = requireModel(ctx, config.door);
    this.door = addVoxelMesh(ctx, doorModel, doorModel.stage);
    this.inside = createFridgeInside(config.inside.center, config.inside.size, ctx.shared);
    ctx.scene.add(this.inside);
    const hat = requireProp(ctx, config.hat.model);
    this.hat = addVoxelMesh(ctx, hat.model, hat.entry.stage, hat.entry);
    this.hat.visible = false;
    const { position, size } = hat.model;
    this.hatAnchor = [position[0] + Math.floor(size[0] / 2), position[1] + Math.floor(size[1] / 2), position[2]];
  }

  /**
   * Hit test on the fridge
   * @param m Screen point
   * @param frame Current frame
   * @returns Open action or null
   */
  hit(m: ScreenPoint, frame: Frame): Hit {
    if (frame.stage < 6 || this.openedAt !== null || !frame.view.hitsBox(m, this.config.hitBox)) return null;
    return () => { this.openedAt = performance.now(); };
  }

  /**
   * Swing the door and fly the hat
   * @param frame Current frame
   * @returns Nothing
   */
  update(frame: Frame): void {
    let angle = 0;
    if (this.openedAt !== null) {
      const s = (frame.now - this.openedAt) / 1000;
      // open fast, stay open, close; the door wobbles a little on its hinge
      angle = s < 0.5 ? easeOut(s / 0.5) : s < 2.6 ? 1 : 1 - easeOut((s - 2.6) / 0.6);
      angle *= OPEN_ANGLE + 0.05 * Math.sin(s * 9) * Math.exp(-s * 2);
      if (s > 0.45 && this.hatAt === null) this.hatAt = frame.now;
      if (s > 3.3) this.openedAt = null;
    }
    this.openness = Math.max(0, Math.min(1, angle / OPEN_ANGLE));
    const [hx, hy] = this.config.hinge;
    this.door.matrix
      .makeTranslation(hx, hy, 0)
      .multiply(new THREE.Matrix4().makeRotationZ(angle))
      .multiply(new THREE.Matrix4().makeTranslation(-hx, -hy, 0));
    this.inside.visible = angle > 0.02;
    if (this.hatAt !== null) this.updateHat(frame.now);
  }

  /**
   * Hat jump: an arc out of the fridge with a spin, a bounce, then it rests on the floor
   * @param now Current time in milliseconds
   * @returns Nothing
   */
  private updateHat(now: number): void {
    const s = (now - this.hatAt!) / 1000;
    const { from: A, to: B } = this.config.hat;
    let p: Vec3, spin: number, tilt: number;
    if (s < 0.85) {
      const k = s / 0.85;
      p = [A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k, A[2] + (B[2] - A[2]) * k + 9 * Math.sin(Math.PI * k)];
      spin = k * Math.PI * 3;
      tilt = Math.sin(k * Math.PI) * 0.7;
    } else if (s < 1.15) {
      const k = (s - 0.85) / 0.3;
      p = [B[0], B[1], B[2] + 2.2 * Math.sin(Math.PI * k)];
      spin = Math.PI * 3 + k * 0.4;
      tilt = Math.sin(k * Math.PI) * 0.25;
    } else {
      p = B;
      spin = Math.PI * 3 + 0.4;
      const k = Math.min(1, (s - 1.15) / 0.4);
      tilt = Math.sin(k * Math.PI * 2) * 0.08 * (1 - k);
    }
    const [ax, ay, az] = this.hatAnchor;
    this.hat.matrix
      .makeTranslation(p[0], p[1], p[2])
      .multiply(new THREE.Matrix4().makeRotationZ(spin))
      .multiply(new THREE.Matrix4().makeRotationX(tilt))
      .multiply(new THREE.Matrix4().makeTranslation(-ax, -ay, -az));
    this.hat.visible = true;
  }

  /**
   * Paint the cold light coming out of the open fridge
   * @param ctx Target context
   * @param frame Current frame
   * @returns Nothing
   */
  drawFront(ctx: CanvasRenderingContext2D, frame: Frame): void {
    if (this.openness <= 0) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    drawHalo(ctx, frame.view.project(...this.config.glow), frame.view.hw * 22, [200, 225, 255], 0.22 * this.openness);
    ctx.restore();
  }
}
