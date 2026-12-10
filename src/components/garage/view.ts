import type * as THREE from 'three';
import type { Box3, ScreenPoint } from './types';

/** Screen extent of the room in half voxels: a = x - y, b = (x + y) / 2 - z */
const RANGE_A: [number, number] = [-200, 200];
const RANGE_B: [number, number] = [-80, 211];

/** Zoom level of the reset view */
export const DEFAULT_ZOOM = 1.15;
const ZOOM_MIN = 0.9;
const ZOOM_MAX = 5.5;

/** Depth range of the orthographic camera, in x + y + z */
const DEPTH_NEAR = -100;
const DEPTH_FAR = 700;

/**
 * Isometric view of the garage: one voxel is `unit` pixels wide, x goes down-right, y down-left and z up.
 * Shared by the WebGL camera and the 2D overlay so both line up to the pixel.
 */
export class IsoView {
  /** Canvas size in CSS pixels */
  width = 0;
  height = 0;
  /** Pixels per voxel at zoom 1 */
  base = 1;
  /** Pixels per voxel */
  unit = 2;
  /** Half of unit */
  hw = 1;
  /** Screen position of the world origin */
  ox = 0;
  oy = 0;
  zoom = DEFAULT_ZOOM;
  pan: ScreenPoint = { x: 0, y: 0 };
  /** Mouse position, smoothed, used for a slight parallax */
  private smooth: ScreenPoint = { x: 0, y: 0 };
  private tween: { start: number; zoom0: number; zoom1: number; pan0: ScreenPoint; pan1: ScreenPoint } | null = null;

  /**
   * Update the view for a new frame
   * @param width Canvas width
   * @param height Canvas height
   * @param mouse Mouse position over the canvas, or null
   * @param now Frame time in milliseconds
   * @param t Animation time in seconds
   * @returns Nothing
   */
  update(width: number, height: number, mouse: ScreenPoint | null, now: number, t: number): void {
    this.width = width;
    this.height = height;
    const spanA = (RANGE_A[1] - RANGE_A[0] + 2) / 2, spanB = (RANGE_B[1] - RANGE_B[0] + 2) / 2;
    this.base = Math.min((width * 0.94) / spanA, (height * 0.94) / spanB);
    if (this.tween) this.stepTween(now);
    this.unit = Math.max(2, Math.round(this.base * this.zoom));
    this.hw = this.unit / 2;
    const mx = mouse ? mouse.x / width - 0.5 : 0;
    const my = mouse ? mouse.y / height - 0.5 : 0;
    this.smooth.x += (mx - this.smooth.x) * 0.04;
    this.smooth.y += (my - this.smooth.y) * 0.04;
    const centerA = (RANGE_A[0] + RANGE_A[1]) / 2;
    this.ox = Math.round(width / 2 - centerA * this.hw + this.pan.x - this.smooth.x * 16);
    // the room floats gently up and down
    this.oy = Math.round(this.originY(this.unit) + this.pan.y - this.smooth.y * 10 + Math.sin(t * 0.5) * 2);
  }

  /**
   * Vertical position of the origin that centers the room, before pan and parallax
   * @param unit Pixels per voxel
   * @returns The y in pixels
   */
  private originY(unit: number): number {
    return this.height * 0.5 - (((RANGE_B[0] + RANGE_B[1]) / 2) * unit) / 2;
  }

  /**
   * Advance the reset animation
   * @param now Frame time in milliseconds
   * @returns Nothing
   */
  private stepTween(now: number): void {
    const tw = this.tween!;
    const k = Math.min(1, (now - tw.start) / 900);
    const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
    this.zoom = tw.zoom0 + (tw.zoom1 - tw.zoom0) * e;
    this.pan.x = tw.pan0.x + (tw.pan1.x - tw.pan0.x) * e;
    this.pan.y = tw.pan0.y + (tw.pan1.y - tw.pan0.y) * e;
    if (k >= 1) this.tween = null;
  }

  /**
   * Animate back to the default zoom and position
   * @param now Current time in milliseconds
   * @returns Nothing
   */
  reset(now: number): void {
    this.tween = { start: now, zoom0: this.zoom, zoom1: DEFAULT_ZOOM, pan0: { ...this.pan }, pan1: { x: 0, y: 0 } };
  }

  /**
   * Move the view by a mouse drag
   * @param dx Horizontal move in pixels
   * @param dy Vertical move in pixels
   * @returns Nothing
   */
  drag(dx: number, dy: number): void {
    this.tween = null;
    this.pan.x += dx;
    this.pan.y += dy;
  }

  /**
   * Zoom around the mouse, keeping the point under it in place
   * @param at Mouse position
   * @param deltaY Wheel delta
   * @param lineMode True when the wheel delta is in lines instead of pixels
   * @returns Nothing
   */
  zoomAt(at: ScreenPoint, deltaY: number, lineMode: boolean): void {
    this.tween = null;
    const before = this.unit;
    this.zoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, this.zoom * Math.exp(-deltaY * (lineMode ? 0.05 : 0.004))));
    const after = Math.max(2, Math.round(this.base * this.zoom));
    if (after === before) return;
    const k = after / before;
    const nox = at.x - (at.x - this.ox) * k;
    const noy = at.y - (at.y - this.oy) * k;
    const centerA = (RANGE_A[0] + RANGE_A[1]) / 2;
    this.pan.x += nox - this.ox + (centerA * (after - before)) / 2;
    this.pan.y += noy - this.oy - (this.originY(after) - this.originY(before));
  }

  /**
   * Screen position of a world point
   * @param x World x
   * @param y World y
   * @param z World z
   * @returns Pixel coordinates
   */
  project(x: number, y: number, z: number): [number, number] {
    return [this.ox + (x - y) * this.hw, this.oy + ((x + y) * 0.5 - z) * this.hw];
  }

  /**
   * Screen position of a point on the wall plane y = wallY, written as (x, z) on that wall
   * @param u World x
   * @param v World z
   * @param wallY World y of the wall plane
   * @returns Pixel coordinates
   */
  projectOnWall(u: number, v: number, wallY: number): [number, number] {
    return this.project(u, wallY, v);
  }

  /**
   * Point of the wall plane y = wallY under a screen point
   * @param m Screen point
   * @param wallY World y of the wall plane
   * @returns World x and z on that wall
   */
  unprojectOnWall(m: ScreenPoint, wallY: number): [number, number] {
    const u = (m.x - this.ox) / this.hw + wallY;
    return [u, (u + wallY) / 2 - (m.y - this.oy) / this.hw];
  }

  /**
   * Write the camera projection that matches project()
   * @param camera Camera whose matrices are set by hand
   * @returns Nothing
   */
  applyToCamera(camera: THREE.Camera): void {
    const { hw, ox, oy, width: w, height: h } = this;
    const range = DEPTH_FAR - DEPTH_NEAR;
    // depth grows with x + y + z, the side facing the viewer
    camera.projectionMatrix.set(
      (2 * hw) / w, (-2 * hw) / w, 0, (2 * ox) / w - 1,
      -hw / h, -hw / h, (2 * hw) / h, 1 - (2 * oy) / h,
      -2 / range, -2 / range, -2 / range, 1 + (2 * DEPTH_NEAR) / range,
      0, 0, 0, 1,
    );
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  }

  /**
   * Whether a screen point falls on the outline of a world box
   * @param m Screen point
   * @param box World box
   * @returns True when the point is inside the box's screen silhouette
   */
  hitsBox(m: ScreenPoint, box: Box3): boolean {
    const points: [number, number][] = [];
    for (const x of [box[0], box[1]]) for (const y of [box[2], box[3]]) for (const z of [box[4], box[5]]) {
      points.push(this.project(x, y, z));
    }
    const hull = convexHull(points);
    for (let i = 0; i < hull.length; i++) {
      const a = hull[i], c = hull[(i + 1) % hull.length];
      if ((c[0] - a[0]) * (m.y - a[1]) - (c[1] - a[1]) * (m.x - a[0]) < 0) return false;
    }
    return true;
  }
}

/**
 * Convex hull of 2D points (monotone chain)
 * @param points Points to wrap
 * @returns Hull corners in order
 */
function convexHull(points: [number, number][]): [number, number][] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: number[], a: number[], b: number[]) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: [number, number][] = [];
  const upper: [number, number][] = [];
  for (const p of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  for (const p of sorted.reverse()) {
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}
