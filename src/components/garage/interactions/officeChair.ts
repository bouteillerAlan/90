import * as THREE from 'three';
import type { VoxelMesh } from '../meshes';
import type { Interactions, ScreenPoint } from '../types';
import { addVoxelMesh, requireModel, type Frame, type Hit, type Interaction, type SceneContext } from './context';

/** Length of a spin in milliseconds */
const SPIN_MS = 1700;

/** Office chair: a click spins the seat two turns on its gas lift, it stops facing the desk again */
export class OfficeChair implements Interaction {
  private readonly mesh: VoxelMesh;
  private angle = 0;
  private spin: { start: number; from: number; to: number } | null = null;

  /**
   * Build the seat mesh
   * @param config Chair settings from scene.json
   * @param ctx Scene context
   */
  constructor(private readonly config: Interactions['officeChair'], ctx: SceneContext) {
    const model = requireModel(ctx, config.model);
    this.mesh = addVoxelMesh(ctx, model, model.stage);
  }

  /**
   * Hit test on the chair
   * @param m Screen point
   * @param frame Current frame
   * @returns Spin action or null
   */
  hit(m: ScreenPoint, frame: Frame): Hit {
    if (frame.stage < 3 || !frame.view.hitsBox(m, this.config.hitBox)) return null;
    return () => {
      // add two turns to where the current spin ends, so quick clicks keep it going
      const base = this.spin ? this.spin.to : Math.round(this.angle / (2 * Math.PI)) * 2 * Math.PI;
      this.spin = { start: performance.now(), from: this.angle, to: base + 4 * Math.PI };
    };
  }

  /**
   * Turn the seat
   * @param frame Current frame
   * @returns Nothing
   */
  update(frame: Frame): void {
    if (this.spin) {
      const k = Math.min(1, (frame.now - this.spin.start) / SPIN_MS);
      this.angle = this.spin.from + (this.spin.to - this.spin.from) * (1 - Math.pow(1 - k, 3));
      if (k >= 1) this.spin = null;
    }
    const [ax, ay] = this.config.axis;
    this.mesh.matrix
      .makeTranslation(ax, ay, 0)
      .multiply(new THREE.Matrix4().makeRotationZ(this.angle))
      .multiply(new THREE.Matrix4().makeTranslation(-ax, -ay, 0));
  }
}
