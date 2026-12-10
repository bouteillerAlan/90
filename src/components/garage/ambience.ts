import { drawCube, drawHalo } from './draw2d';
import { hash3 } from './effects';
import type { Frame } from './interactions/context';
import type { FlickerType, SceneFile } from './types';

interface SteamParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  size: number;
}

interface Mote {
  x: number;
  y: number;
  z: number;
  phase: number;
}

/** Atmosphere drawn over the room: lamp halos, steam from the mug and dust in the air */
export class Ambience {
  private steam: SteamParticle[] = [];
  private readonly dust: Mote[] = [];

  /**
   * Scatter the dust motes
   * @param scene Scene description
   * @param reducedMotion True when the visitor prefers less motion
   */
  constructor(private readonly scene: SceneFile, private readonly reducedMotion: boolean) {
    const { count, min, max } = scene.ambience.dust;
    for (let i = 0; i < count; i++) {
      this.dust.push({
        x: min[0] + Math.random() * (max[0] - min[0]),
        y: min[1] + Math.random() * (max[1] - min[1]),
        z: min[2] + Math.random() * (max[2] - min[2]),
        phase: Math.random() * 6,
      });
    }
  }

  /**
   * Paint the steam rising from the mug
   * @param ctx Target context
   * @param frame Current frame
   * @param live True once the room is fully shown
   * @returns Nothing
   */
  drawSteam(ctx: CanvasRenderingContext2D, frame: Frame, live: boolean): void {
    const [sx, sy, sz] = this.scene.ambience.steam.position;
    if (live && Math.random() < (this.reducedMotion ? 0.02 : 0.05)) {
      this.steam.push({
        x: sx + Math.random() * 1.6, y: sy + Math.random() * 1.6, z: sz,
        vx: 0.004, vy: -0.004, vz: 0.007 + Math.random() * 0.004, life: 1, size: 0.7 + Math.random() * 0.5,
      });
    }
    this.steam = this.steam.filter((p) => p.life > 0);
    for (const p of this.steam) {
      p.x += p.vx * 0.15 + Math.sin(frame.t * 0.7 + p.z * 0.4) * 0.004;
      p.y += p.vy * 0.15;
      p.z += p.vz;
      p.life -= 0.0022;
      const a = Math.max(0, Math.min(1, p.life * 1.4)) * Math.min(1, (1 - p.life) * 6) * 0.22;
      drawCube(ctx, frame.view, p.x, p.y, p.z, p.size * (2 - p.life),
        `rgba(230,226,220,${a})`, `rgba(160,158,160,${a})`, `rgba(200,196,196,${a})`);
    }
  }

  /**
   * Paint the lamp halos and the dust, both additive
   * @param ctx Target context
   * @param frame Current frame
   * @param live True once the room is fully shown
   * @returns Nothing
   */
  drawLights(ctx: CanvasRenderingContext2D, frame: Frame, live: boolean): void {
    const { t, view } = frame;
    const flicker: Record<FlickerType, number> = {
      steady: 1,
      flame: 0.9 + 0.1 * Math.sin(t * 13) * Math.sin(t * 5.1),
      neon: 0.96 + 0.04 * Math.sin(t * 0.45),
      tube: hash3(Math.floor(t * 10), 1, 1) > 0.985 ? 0.35 : 1,
    };
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const glow of this.scene.glows) {
      if (frame.stage < glow.stage) continue;
      const fade = glow.stage === frame.stage ? frame.fade : 1;
      const switched = glow.switchable ? 1 - frame.night : 1;
      const alpha = glow.alpha * flicker[glow.flicker] * fade * switched;
      drawHalo(ctx, view.project(...glow.position), view.hw * glow.radius, glow.color, alpha);
    }
    if (live) {
      for (const d of this.dust) {
        d.x += Math.sin(t * 0.3 + d.phase) * 0.02;
        d.y += Math.cos(t * 0.25 + d.phase * 2) * 0.02;
        d.z += Math.sin(t * 0.4 + d.phase * 3) * 0.012;
        const a = 0.12 + 0.25 * Math.max(0, Math.sin(t * 0.8 + d.phase * 5));
        const [x, y] = view.project(d.x, d.y, d.z);
        ctx.fillStyle = `rgba(255,220,170,${a.toFixed(2)})`;
        ctx.fillRect(x, y, 2, 2);
      }
    }
    ctx.restore();
  }
}
