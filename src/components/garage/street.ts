import { drawFaces, drawHalo } from './draw2d';
import { lightAtVoxel, toBytes } from './lighting';
import type { IsoView } from './view';
import type { LightSet, PlacedModel } from './types';

/** A voxel of the street with the colors of its three visible faces */
interface StreetFace {
  x: number;
  y: number;
  z: number;
  top: string | null;
  left: string | null;
  right: string | null;
}

/** Street voxels painted once at a given zoom */
interface Sprite {
  canvas: HTMLCanvasElement;
  unit: number;
  /** Position of the world origin inside the sprite */
  cx0: number;
  cy0: number;
}

interface RainDrop {
  x: number;
  y: number;
  z: number;
  speed: number;
  ground: number;
}

interface Splash {
  x: number;
  y: number;
  z: number;
  start: number;
}

const RAIN_DROPS = 160;

/** The wet street at night, seen through the open garage door */
export class Street {
  private readonly faces: StreetFace[];
  private sprite: Sprite | null = null;
  private rain: RainDrop[] = [];
  private splashes: Splash[] = [];

  /**
   * Light the street voxels and keep only their visible faces
   * @param model Street voxels in world coordinates
   * @param light Street lights
   */
  constructor(model: PlacedModel, light: LightSet) {
    const filled = new Set(model.voxels.map((v) => `${v.x},${v.y},${v.z}`));
    const css = (c: number[]) => `rgb(${c[0]},${c[1]},${c[2]})`;
    this.faces = [];
    for (const v of model.voxels) {
      const top = !filled.has(`${v.x},${v.y},${v.z + 1}`);
      const left = !filled.has(`${v.x},${v.y + 1},${v.z}`);
      const right = !filled.has(`${v.x + 1},${v.y},${v.z}`);
      if (!top && !left && !right) continue;
      const L = lightAtVoxel(light, v.x, v.y, v.z);
      const color: [number, number, number] = [v.color[0] * L[0], v.color[1] * L[1], v.color[2] * L[2]];
      this.faces.push({
        x: v.x, y: v.y, z: v.z,
        top: top ? css(toBytes(color, 1)) : null,
        left: left ? css(toBytes(color, 0.62)) : null,
        right: right ? css(toBytes(color, 0.8)) : null,
      });
    }
    // back to front, so nearer voxels cover farther ones
    this.faces.sort((a, b) => a.x + a.y + a.z - (b.x + b.y + b.z) || a.z - b.z);
  }

  /** Forget the rain, so it starts again from the sky the next time the door opens */
  reset(): void {
    this.rain = [];
    this.splashes = [];
  }

  /**
   * Paint the street voxels for a zoom level
   * @param unit Pixels per voxel
   * @returns The sprite
   */
  private paint(unit: number): Sprite {
    const hw = unit / 2;
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const f of this.faces) {
      const a = f.x - f.y, b = (f.x + f.y) / 2 - f.z;
      a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b);
    }
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil((a1 - a0 + 2) * hw) + 4;
    canvas.height = Math.ceil((b1 - b0 + 2) * hw) + 4;
    const ctx = canvas.getContext('2d')!;
    const cx0 = Math.round(-(a0 - 1) * hw) + 2, cy0 = Math.round(-(b0 - 1) * hw) + 2;
    ctx.lineWidth = hw < 2.5 ? 0.6 : 1;
    ctx.lineJoin = 'round';
    for (const f of this.faces) {
      drawFaces(ctx, cx0 + (f.x - f.y) * hw, cy0 + ((f.x + f.y) * 0.5 - f.z) * hw, hw, f.top, f.left, f.right, true);
    }
    return { canvas, unit, cx0, cy0 };
  }

  /**
   * Paint the street, its lights and the rain, clipped to the door opening
   * @param ctx Target context
   * @param view Current view
   * @param opening Door opening as [x0, x1, z0, z1] on the wall
   * @param wallY World y of the wall plane
   * @param seconds Time in seconds
   * @param dt Seconds since the previous frame
   * @returns Nothing
   */
  draw(
    ctx: CanvasRenderingContext2D, view: IsoView, opening: [number, number, number, number], wallY: number,
    seconds: number, dt: number,
  ): void {
    const { hw } = view;
    if (!this.sprite || this.sprite.unit !== view.unit) this.sprite = this.paint(view.unit);
    const [u0, u1, v0, v1] = opening;
    const corners = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([u, v]) => view.projectOnWall(u, v, wallY));
    const left = Math.min(...corners.map((c) => c[0])) - 2, top = Math.min(...corners.map((c) => c[1])) - 2;
    const width = Math.max(...corners.map((c) => c[0])) - left + 4;
    const height = Math.max(...corners.map((c) => c[1])) - top + 4;

    ctx.save();
    ctx.beginPath();
    corners.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
    ctx.clip();
    ctx.fillStyle = '#05060a';
    ctx.fillRect(left, top, width, height);
    ctx.drawImage(this.sprite.canvas, Math.round(view.ox - this.sprite.cx0), Math.round(view.oy - this.sprite.cy0));

    ctx.globalCompositeOperation = 'lighter';
    // street lamp up the road and the light of the garage spilling out
    drawHalo(ctx, view.project(150, -30, 0), hw * 70, [255, 186, 110], 0.1 + 0.015 * Math.sin(seconds * 0.7));
    drawHalo(ctx, view.project(171, -4, 2), hw * 34, [255, 200, 140], 0.06);
    this.drawRain(ctx, view, u0, u1, seconds, dt);
    ctx.globalCompositeOperation = 'source-over';
    // cold night tint
    ctx.fillStyle = 'rgba(40,50,80,0.12)';
    ctx.fillRect(left, top, width, height);
    ctx.restore();
  }

  /**
   * Move and paint the rain streaks and their splashes
   * @param ctx Target context
   * @param view Current view
   * @param u0 Left edge of the opening
   * @param u1 Right edge of the opening
   * @param seconds Time in seconds
   * @param dt Seconds since the previous frame
   * @returns Nothing
   */
  private drawRain(
    ctx: CanvasRenderingContext2D, view: IsoView, u0: number, u1: number, seconds: number, dt: number,
  ): void {
    const { hw } = view;
    while (this.rain.length < RAIN_DROPS) this.rain.push({ x: 0, y: 0, z: -1, speed: 0, ground: 0 });
    ctx.strokeStyle = 'rgba(170,190,230,0.32)';
    ctx.lineWidth = Math.max(1, hw * 0.35);
    for (const d of this.rain) {
      if (d.z < 0) {
        // new drop somewhere in front of the opening, landing on the road or on the sidewalk
        d.y = -1 - Math.random() * 40;
        const u = u0 - 6 + Math.random() * (u1 - u0 + 12);
        d.x = u + d.y - 4;
        d.ground = d.y < -20 ? -1 : 2;
        d.z = (d.y < -20 ? 0 : 2) + 20 + Math.random() * 70;
        d.speed = 90 + Math.random() * 40;
      }
      d.z -= d.speed * dt;
      d.x -= 6 * dt;
      if (d.z <= d.ground) {
        if (Math.random() < 0.6) this.splashes.push({ x: d.x, y: d.y, z: d.ground + 0.5, start: seconds });
        d.z = -1;
        continue;
      }
      const a = view.project(d.x, d.y, d.z), b = view.project(d.x + 0.6, d.y, d.z + 5);
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.stroke();
    }
    this.splashes = this.splashes.filter((s) => seconds - s.start < 0.35);
    ctx.lineWidth = 1;
    for (const s of this.splashes) {
      const k = (seconds - s.start) / 0.35, [x, y] = view.project(s.x, s.y, s.z);
      ctx.strokeStyle = `rgba(190,205,240,${(0.35 * (1 - k)).toFixed(2)})`;
      ctx.beginPath();
      ctx.ellipse(x, y, hw * (0.6 + 2.2 * k), hw * (0.3 + 1.1 * k), 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}
