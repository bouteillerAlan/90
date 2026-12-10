import * as THREE from 'three';
import { drawCube, drawHalo } from '../draw2d';
import type { BakedMesh } from '../meshes';
import type { Interactions, ScreenPoint } from '../types';
import { requireModel, requireSliding, type Frame, type Hit, type Interaction, type SceneContext } from './context';

interface Puff {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Life left, 1 to 0 */
  life: number;
  size: number;
  decay: number;
}

const MAX_PUFFS = 220;

/** The R100 GS on its stand: a click starts or stops the engine (shake, exhaust smoke, lights) */
export class Motorcycle implements Interaction {
  private readonly mesh: BakedMesh;
  /** Screen cells covered by the bike, as "a,b" with a = x - y and b = 2 * ((x + y) / 2 - z) */
  private readonly cells = new Set<string>();
  private running = false;
  private toggledAt: number | null = null;
  private puffs: Puff[] = [];
  /** Shake of the current frame, in pixels */
  private jitter: [number, number] = [0, 0];

  /**
   * Find the bike mesh and remember its silhouette for hit tests
   * @param config Motorcycle settings from scene.json
   * @param ctx Scene context
   */
  constructor(private readonly config: Interactions['motorcycle'], ctx: SceneContext) {
    this.mesh = requireSliding(ctx, config.model);
    for (const v of requireModel(ctx, config.model).voxels) {
      this.cells.add(`${Math.round(v.x - v.y)},${Math.round(((v.x + v.y) / 2 - v.z) * 2)}`);
    }
  }

  /**
   * Hit test on the bike's silhouette
   * @param m Screen point
   * @param frame Current frame
   * @returns Engine toggle or null
   */
  hit(m: ScreenPoint, frame: Frame): Hit {
    if (frame.stage < 5) return null;
    const { view } = frame;
    const a = Math.round((m.x - view.ox) / view.hw), b = Math.round(((m.y - view.oy) / view.hw) * 2);
    for (let da = -1; da <= 1; da++) for (let db = -2; db <= 2; db++) {
      if (this.cells.has(`${a + da},${b + db}`)) return () => this.toggle(performance.now());
    }
    return null;
  }

  /**
   * Start or stop the engine
   * @param now Current time in milliseconds
   * @returns Nothing
   */
  private toggle(now: number): void {
    this.running = !this.running;
    this.toggledAt = now;
    if (this.running) for (let i = 0; i < 22; i++) this.puff(true);
  }

  /**
   * Add a puff of exhaust smoke
   * @param big Bigger and faster puff, for the start
   * @returns Nothing
   */
  private puff(big: boolean): void {
    const [x, y, z] = this.config.exhaust;
    this.puffs.push({
      // spread around the muffler tip
      x: x - Math.random() * 0.4, y: y + Math.random() - 0.5, z: z + (Math.random() - 0.5) * 0.6,
      vx: -(0.03 + Math.random() * 0.04) * (big ? 1.8 : 1),
      vy: (Math.random() - 0.3) * 0.03,
      vz: 0.008 + Math.random() * 0.016,
      life: 1, size: (big ? 1.4 : 1) + Math.random() * 0.6, decay: big ? 0.009 : 0.011,
    });
  }

  /**
   * Seconds since the engine was last started or stopped
   * @param now Current time in milliseconds
   * @returns Seconds, very large before the first click
   */
  private sinceToggle(now: number): number {
    return this.toggledAt === null ? 1e9 : (now - this.toggledAt) / 1000;
  }

  /**
   * Screen transform of the bike: leaning on its stand, plus the engine shake
   * @param frame Current frame
   * @returns Pixel space matrix
   */
  private screenTransform(frame: Frame): THREE.Matrix3 {
    const [px, py] = frame.view.project(...this.config.pivot);
    const lean = (this.config.leanDegrees * Math.PI) / 180;
    const [jx, jy] = this.jitter;
    const toPivot = new THREE.Matrix3().makeTranslation(-px, -py);
    // same convention as CanvasRenderingContext2D.rotate on a y-down screen
    const rotate = new THREE.Matrix3().makeRotation(lean);
    const back = new THREE.Matrix3().makeTranslation(px + jx, py + jy);
    return back.multiply(rotate).multiply(toPivot);
  }

  /**
   * Shake the bike while the engine runs and emit smoke
   * @param frame Current frame
   * @returns Nothing
   */
  update(frame: Frame): void {
    const { t, view } = frame;
    const seconds = this.sinceToggle(frame.now);
    const kick = this.toggledAt === null ? 0 : Math.exp(-seconds * 5);
    // idle vibration while running, a kick when it fires up and a shudder when it stops
    const amplitude = (this.running ? 0.22 + 0.06 * Math.sin(t * 2.3) : 0) + kick * (this.running ? 0.9 : 0.5);
    const px = Math.max(0.6, view.hw * 0.5);
    this.jitter = [
      Math.round((Math.sin(t * 47) * 0.4 + Math.sin(t * 29) * 0.3) * amplitude * px * 2) / 2,
      Math.round((Math.sin(t * 61) * 0.6 + Math.sin(t * 23) * 0.4) * amplitude * px * 2) / 2,
    ];
    this.mesh.uniforms.uScreen.value.copy(this.screenTransform(frame));
    if (this.running && Math.random() < 0.6) this.puff(false);
  }

  /**
   * Paint the exhaust smoke and the glow of the lights, leaning with the bike
   * @param ctx Target context
   * @param frame Current frame
   * @returns Nothing
   */
  drawFront(ctx: CanvasRenderingContext2D, frame: Frame): void {
    if (frame.stage < 5) return;
    const { view } = frame;
    const m = this.screenTransform(frame).elements;
    ctx.save();
    // Matrix3 elements are column-major: a, b, _, c, d, _, e, f, _
    ctx.transform(m[0], m[1], m[3], m[4], m[6], m[7]);
    this.puffs = this.puffs.filter((p) => p.life > 0).slice(-MAX_PUFFS);
    for (const p of this.puffs) {
      p.x += p.vx; p.y += p.vy; p.z += p.vz;
      p.vx *= 0.985; p.vz += 0.0004; p.life -= p.decay;
      const a = Math.max(0, Math.min(1, p.life * 1.6)) * Math.min(1, (1 - p.life) * 8) * 0.55;
      const size = p.size * (2.2 - p.life * 1.2);
      drawCube(ctx, view, p.x - size * 0.5, p.y - size * 0.5, p.z - size * 0.5, size,
        `rgba(196,196,204,${a})`, `rgba(120,122,132,${a})`, `rgba(160,162,172,${a})`);
    }
    const seconds = this.sinceToggle(frame.now);
    const lights = this.running ? Math.min(1, seconds * 3) : Math.max(0, 1 - seconds * 4);
    if (lights > 0) {
      ctx.globalCompositeOperation = 'lighter';
      drawHalo(ctx, view.project(...this.config.headlight), view.hw * 14, [255, 236, 190], 0.3 * lights);
      drawHalo(ctx, view.project(...this.config.tailLight), view.hw * 6, [255, 40, 30], 0.35 * lights);
    }
    ctx.restore();
  }
}
