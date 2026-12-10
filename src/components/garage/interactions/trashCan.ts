import type { BakedMesh, VoxelMesh } from '../meshes';
import type { Bubble } from '../draw2d';
import type { Interactions, ScreenPoint } from '../types';
import {
  addVoxelMesh, requireProp, requireSliding, screenDistance, smoothStep,
  type Frame, type Hit, type Interaction, type SceneContext,
} from './context';

/** Seconds the whole gag lasts */
const DURATION = 2.45;

/** Trash can: a click lifts the lid, a small creature pops up, says hey and dives back */
export class TrashCan implements Interaction {
  private readonly lid: BakedMesh;
  private readonly creature: VoxelMesh;
  private startedAt: number | null = null;
  /** Seconds since the click */
  private seconds = 0;
  /** How far the creature is out, 0 to 1 */
  private rise = 0;

  /**
   * Find the lid and build the creature
   * @param config Trash can settings from scene.json
   * @param ctx Scene context
   */
  constructor(private readonly config: Interactions['trashCan'], ctx: SceneContext) {
    this.lid = requireSliding(ctx, config.lid);
    const creature = requireProp(ctx, config.creature);
    this.creature = addVoxelMesh(ctx, creature.model, creature.entry.stage, creature.entry);
    this.creature.uniforms.uTint.value.setScalar(creature.entry.tint ?? 1);
    // only what pokes out of the can is seen
    this.creature.uniforms.uClipBelowZ.value = config.rimZ;
    this.creature.visible = false;
  }

  /**
   * Hit test around the can
   * @param m Screen point
   * @param frame Current frame
   * @returns Start action, 'none' while the gag plays, or null
   */
  hit(m: ScreenPoint, frame: Frame): Hit {
    const near = screenDistance(m, frame.view, this.config.anchor) < frame.view.hw * this.config.hitRadius;
    if (frame.stage < 6 || !near) return null;
    return this.startedAt !== null ? 'none' : () => { this.startedAt = performance.now(); };
  }

  /**
   * Lift the lid and move the creature
   * @param frame Current frame
   * @returns Nothing
   */
  update(frame: Frame): void {
    let lift = 0;
    this.rise = 0;
    if (this.startedAt !== null) {
      const s = (this.seconds = (frame.now - this.startedAt) / 1000);
      this.rise = s < 1.75 ? smoothStep((s - 0.05) / 0.35) : 1 - smoothStep((s - 1.75) / 0.35);
      lift = this.rise * 10;
      // the lid falls back with a small bounce
      if (s > 2.1 && s < 2.4) lift = Math.sin(((s - 2.1) / 0.3) * Math.PI) * 1.2;
      if (s > DURATION) this.startedAt = null;
    }
    this.lid.matrix.makeTranslation(0, 0, lift);
    this.creature.visible = this.rise > 0;
    this.creature.matrix.makeTranslation(0, 0, Math.round(this.rise * 10));
  }

  /**
   * "hey!" bubble while the creature is out
   * @param frame Current frame
   * @returns The bubble or null
   */
  bubble(frame: Frame): Bubble | null {
    const s = this.seconds;
    if (this.startedAt === null || s <= 0.4 || s >= 1.8) return null;
    const k = Math.min(1, (s - 0.4) / 0.14) * (s > 1.62 ? Math.max(0, (1.8 - s) / 0.18) : 1);
    const [x, y] = this.config.anchor;
    const [px, py] = frame.view.project(x - 0.5, y - 0.5, 6 + this.rise * 10 + 12);
    return { x: px, y: py, k, text: 'hey!' };
  }
}
