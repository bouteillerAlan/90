import { drawHalo } from '../draw2d';
import { Street } from '../street';
import type { Interactions, ScreenPoint } from '../types';
import {
  requireProp, requireSliding, smoothStep, type Frame, type Hit, type Interaction, type SceneContext,
} from './context';
import type { BakedMesh } from '../meshes';

/** Seconds for the roller door to go all the way up or down */
const TRAVEL_SECONDS = 2.4;

/** Roller door on the back wall: a click rolls it up and shows the rainy street */
export class GarageDoor implements Interaction {
  private readonly meshes: BakedMesh[];
  private readonly street: Street;
  private open = false;
  /** Door position, 0 = closed, 1 = open */
  private k = 0;

  /**
   * Find the door meshes and prepare the street
   * @param config Door settings from scene.json
   * @param ctx Scene context
   */
  constructor(private readonly config: Interactions['garageDoor'], ctx: SceneContext) {
    this.meshes = config.models.map((name) => requireSliding(ctx, name));
    // the door slides into the wall above the opening: cut everything above topZ
    for (const mesh of this.meshes) mesh.uniforms.uClipZ.value = config.topZ + 1;
    this.street = new Street(requireProp(ctx, 'street').model, ctx.lighting.street);
  }

  /**
   * Hit test on the door opening
   * @param m Screen point
   * @param frame Current frame
   * @returns Toggle action or null
   */
  hit(m: ScreenPoint, frame: Frame): Hit {
    const [u, v] = frame.view.unprojectOnWall(m, this.config.wallY);
    const [u0, u1, v0, v1] = this.config.opening;
    return u >= u0 && u <= u1 && v >= v0 && v <= v1 ? () => { this.open = !this.open; } : null;
  }

  /**
   * Slide the door
   * @param frame Current frame
   * @returns Nothing
   */
  update(frame: Frame): void {
    const target = this.open ? 1 : 0;
    this.k += Math.sign(target - this.k) * Math.min(Math.abs(target - this.k), frame.dt / TRAVEL_SECONDS);
    if (this.k === 0 && !this.open) this.street.reset();
    const lift = Math.round(smoothStep(this.k) * this.config.travel);
    for (const mesh of this.meshes) mesh.matrix.makeTranslation(0, 0, lift);
  }

  /**
   * Paint the street behind the room while the door is open
   * @param ctx Target context
   * @param frame Current frame
   * @returns Nothing
   */
  drawBehind(ctx: CanvasRenderingContext2D, frame: Frame): void {
    if (frame.stage < 1 || (!this.open && this.k <= 0)) return;
    this.street.draw(ctx, frame.view, this.config.opening, this.config.wallY, frame.now / 1000, frame.dt);
  }

  /**
   * Paint the street light falling on the floor through the open door
   * @param ctx Target context
   * @param frame Current frame
   * @returns Nothing
   */
  drawFront(ctx: CanvasRenderingContext2D, frame: Frame): void {
    const e = smoothStep(this.k);
    if (frame.stage < 1 || e <= 0.01) return;
    const alpha = frame.stage === 1 ? frame.fade : 1;
    const center = (this.config.opening[0] + this.config.opening[1]) / 2;
    const hw = frame.view.hw;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    drawHalo(ctx, frame.view.project(center, 22, 2), hw * 46, [110, 130, 200], 0.1 * e * alpha);
    drawHalo(ctx, frame.view.project(center, 10, 4), hw * 26, [255, 180, 100], 0.06 * e * alpha);
    ctx.restore();
  }
}
