import * as THREE from 'three';
import { Ambience } from './ambience';
import { loadScene, type LoadedScene } from './assets';
import { createScanlines, drawBubble, drawLoading, drawScreenFinish, LOADING_LOOP_MS } from './draw2d';
import { Fridge } from './interactions/fridge';
import { GarageDoor } from './interactions/garageDoor';
import { LightSwitch } from './interactions/lightSwitch';
import { Motorcycle } from './interactions/motorcycle';
import { OfficeChair } from './interactions/officeChair';
import { Printer } from './interactions/printer';
import { TrashCan } from './interactions/trashCan';
import type { Frame, Interaction, SceneContext } from './interactions/context';
import { createBakedMesh, refreshColors, type BakedMesh, type SharedUniforms } from './meshes';
import { IsoView } from './view';
import { animateFaces, bakeWorld, type BakedWorld } from './world';
import type { ScreenPoint } from './types';
import type { EasterEgg } from './progress';

/** Cursor the scene wants: open hand, closed hand while dragging, pointing hand over something clickable */
export type CursorKind = 'open' | 'grab' | 'point';

/** Last loading stage: everything is on screen */
const LAST_STAGE = 6;
/** Milliseconds between two loading stages */
const STAGE_MS = 560;
/** Time budget of the bake per frame, in milliseconds */
const BAKE_BUDGET_MS = 8;
/** Delay before a click runs, so a double click can cancel it */
const CLICK_DELAY_MS = 240;

/** The interactive objects, by role */
interface Interactions {
  trashCan: TrashCan;
  lightSwitch: LightSwitch;
  officeChair: OfficeChair;
  printer: Printer;
  fridge: Fridge;
  garageDoor: GarageDoor;
  motorcycle: Motorcycle;
}

/** Renders the garage on a canvas and handles the mouse */
export class GarageEngine {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly view = new IsoView();
  private readonly abort = new AbortController();
  private readonly reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  private readonly startTime = performance.now();
  private readonly scanlines: CanvasPattern | null;
  private raf = 0;
  private lastNow = 0;

  // WebGL: drawn on a canvas that is not in the page, then copied on the visible one
  private renderer: THREE.WebGLRenderer | null = null;
  private readonly glCanvas = document.createElement('canvas');
  private readonly scene3d = new THREE.Scene();
  private readonly camera = new THREE.Camera();
  private readonly shared: SharedUniforms = {
    uS: { value: 0 },
    uNight: { value: 0 },
    uRes: { value: new THREE.Vector2(1, 1) },
  };
  private glFailed = false;

  // loading
  private loadingStartedAt: number | null = null;
  private loaded: LoadedScene | null = null;
  private bake: Generator<number, BakedWorld> | null = null;
  private baked: BakedWorld | null = null;
  private animatedMesh: BakedMesh | null = null;
  private failure: string | null = null;

  // loading stages: the room appears piece by piece
  private ready = false;
  private stage = 0;
  private stageAt = 0;
  private shownStage = -1;
  private previousStage: number | null = null;
  private fadeAt = 0;
  private fadeMs = 700;

  private interactions: Interactions | null = null;
  private ambience: Ambience | null = null;
  private frame: Frame | null = null;

  // mouse
  private mouse: ScreenPoint | null = null;
  private downAt: ScreenPoint | null = null;
  private dragFrom: ScreenPoint | null = null;
  private clickTimer = 0;
  private cursor: CursorKind = 'open';

  /**
   * Start loading the garage and drawing on a canvas
   * @param canvas Visible canvas, sized by CSS
   * @param onCursor Called when the cursor should change
   * @param onDiscover Called when an Easter-egg interaction runs
   * @returns The scene engine
   */
  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly onCursor: (cursor: CursorKind) => void,
    private readonly onDiscover: (egg: EasterEgg) => void,
  ) {
    this.ctx = canvas.getContext('2d')!;
    this.scanlines = createScanlines(this.ctx);
    this.camera.matrixAutoUpdate = false;
    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas: this.glCanvas, alpha: true, antialias: true, premultipliedAlpha: true, preserveDrawingBuffer: true,
      });
      this.renderer.setPixelRatio(1);
      this.renderer.setClearColor(0x000000, 0);
      // colors are authored for the screen as they are: no conversion
      this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    } catch {
      this.glFailed = true;
    }
    loadScene(() => {}, this.abort.signal)
      .then((loaded) => this.startBake(loaded))
      .catch((error: unknown) => {
        if (!this.abort.signal.aborted) this.failure = error instanceof Error ? error.message : String(error);
      });
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop);
      this.draw(now);
    };
    this.raf = requestAnimationFrame(loop);
  }

  /**
   * Stop drawing and free the GPU resources
   * @returns Nothing
   */
  dispose(): void {
    cancelAnimationFrame(this.raf);
    clearTimeout(this.clickTimer);
    this.abort.abort();
    this.scene3d.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        (object.material as THREE.Material).dispose();
      }
    });
    this.renderer?.dispose();
    this.renderer?.forceContextLoss();
  }

  /**
   * Begin computing the faces once every model is downloaded
   * @param loaded Scene and voxels
   * @returns Nothing
   */
  private startBake(loaded: LoadedScene): void {
    this.loaded = loaded;
    const { interactions } = loaded.scene;
    this.bake = bakeWorld(loaded.models, loaded.scene.models, {
      day: loaded.scene.lighting.day,
      night: loaded.scene.lighting.night,
      // these turn, so they are drawn as free meshes
      rotating: new Set([interactions.officeChair.model, interactions.fridge.door]),
    });
  }

  /**
   * Run the bake for a few milliseconds
   * @returns Nothing
   */
  private stepBake(): void {
    if (!this.bake) return;
    const start = performance.now();
    let step = this.bake.next();
    while (!step.done && performance.now() - start < BAKE_BUDGET_MS) step = this.bake.next();
    if (!step.done) return;
    this.bake = null;
    this.baked = step.value;
    if (this.glFailed) return;
    this.buildScene(this.loaded!, this.baked);

  }

  /**
   * Create the meshes and the interactions
   * @param loaded Scene and voxels
   * @param baked Faces of the room
   * @returns Nothing
   */
  private buildScene(loaded: LoadedScene, baked: BakedWorld): void {
    this.scene3d.add(createBakedMesh(baked.room, this.shared));
    this.animatedMesh = createBakedMesh(baked.animated, this.shared, true);
    this.scene3d.add(this.animatedMesh);
    const sliding = new Map<string, BakedMesh>();
    for (const [name, faces] of baked.sliding) {
      const mesh = createBakedMesh(faces, this.shared);
      sliding.set(name, mesh);
      this.scene3d.add(mesh);
    }
    const context: SceneContext = {
      scene: this.scene3d,
      shared: this.shared,
      lighting: loaded.scene.lighting,
      models: new Map(loaded.models.map((m) => [m.name, m])),
      props: new Map(loaded.scene.props.map((entry) => [entry.name, { model: loaded.props.get(entry.name)!, entry }])),
      sliding,
    };
    const config = loaded.scene.interactions;
    this.interactions = {
      trashCan: new TrashCan(config.trashCan, context),
      lightSwitch: new LightSwitch(config.lightSwitch, this.shared),
      officeChair: new OfficeChair(config.officeChair, context),
      printer: new Printer(config.printer, context),
      fridge: new Fridge(config.fridge, context),
      garageDoor: new GarageDoor(config.garageDoor, context),
      motorcycle: new Motorcycle(config.motorcycle, context),
    };
    this.ambience = new Ambience(loaded.scene, this.reducedMotion);
  }

  /**
   * Advance the loading stages and the fade between them
   * @param now Frame time in milliseconds
   * @returns Opacity of the stage fading in, 0 to 1
   */
  private stepStages(now: number): number {
    if (!this.ready) return 0;
    if (this.shownStage < 0) {
      this.shownStage = this.stage;
      this.fadeAt = now;
      this.fadeMs = 700;
    } else if (this.stage < LAST_STAGE && now - this.stageAt > STAGE_MS) {
      this.stage++;
      this.stageAt = now;
      this.previousStage = this.shownStage;
      this.shownStage = this.stage;
      this.fadeAt = now;
      this.fadeMs = 450;
    }
    const k = Math.min(1, Math.max(0, (now - this.fadeAt) / this.fadeMs));
    if (k >= 1) this.previousStage = null;
    return k * k * (3 - 2 * k);
  }

  /**
   * Render the 3D room at a loading stage and copy it on the visible canvas
   * @param stage Loading stage
   * @param alpha Opacity of the copy
   * @returns Nothing
   */
  private composite(stage: number, alpha: number): void {
    const renderer = this.renderer!;
    const { width, height } = this.view;
    if (this.glCanvas.width !== width || this.glCanvas.height !== height) renderer.setSize(width, height, false);
    this.shared.uRes.value.set(width, height);
    this.shared.uS.value = stage;
    this.view.applyToCamera(this.camera);
    renderer.render(this.scene3d, this.camera);
    this.ctx.globalAlpha = alpha;
    this.ctx.drawImage(this.glCanvas, 0, 0, width, height);
    this.ctx.globalAlpha = 1;
  }

  /**
   * Interactions in hit test priority order
   * @returns The list, empty before the scene is built
   */
  private get ordered(): Interaction[] {
    const i = this.interactions;
    return i ? [i.trashCan, i.lightSwitch, i.officeChair, i.printer, i.fridge, i.garageDoor, i.motorcycle] : [];
  }

  /**
   * Draw one frame
   * @param now Frame time in milliseconds
   * @returns Nothing
   */
  private draw(now: number): void {
    const { canvas, ctx } = this;
    const width = canvas.clientWidth, height = canvas.clientHeight;
    if (!width || !height) return;
    this.loadingStartedAt ??= now;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const dt = Math.min(0.05, Math.max(0, (now - (this.lastNow || now)) / 1000));
    this.lastNow = now;
    const t = ((now - this.startTime) / 1000) * (this.reducedMotion ? 0.35 : 1);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, width, height);

    this.view.update(width, height, this.mouse, now, t);
    if (this.bake) this.stepBake();
    if (!this.ready && this.interactions && now - this.loadingStartedAt >= LOADING_LOOP_MS) {
      this.ready = true;
      this.stageAt = now;
    }
    const fade = this.stepStages(now);
    const frame: Frame = {
      now, t, dt, fade, view: this.view,
      stage: this.shownStage,
      night: this.interactions?.lightSwitch.shown ?? 0,
    };
    this.frame = frame;

    if (this.ready && this.interactions && this.baked && this.animatedMesh) {
      for (const interaction of this.ordered) interaction.update?.(frame);
      frame.night = this.interactions.lightSwitch.shown;
      animateFaces(this.baked, t);
      refreshColors(this.animatedMesh);

      this.interactions.garageDoor.drawBehind(ctx, frame);
      if (this.previousStage !== null) this.composite(this.previousStage, 1);
      this.composite(this.shownStage, fade);

      const live = this.stage >= LAST_STAGE && fade >= 1;
      this.interactions.garageDoor.drawFront(ctx, frame);
      this.interactions.motorcycle.drawFront(ctx, frame);
      this.ambience!.drawSteam(ctx, frame, live);
      this.ambience!.drawLights(ctx, frame, live);
      this.interactions.fridge.drawFront(ctx, frame);
    }

    // Keep the finish on the scene so the CSS background stays untouched
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    drawScreenFinish(ctx, width, height, this.scanlines);
    ctx.restore();
    const i = this.interactions;
    const bubble = i ? i.trashCan.bubble(frame) ?? i.printer.bubble(frame) : null;
    if (bubble) drawBubble(ctx, bubble);
    this.drawStatus(now, width, height);
  }

  /**
   * Paint the emoji loader, or an error message
   * @param now Frame time in milliseconds
   * @param width Canvas width
   * @param height Canvas height
   * @returns Nothing
   */
  private drawStatus(now: number, width: number, height: number): void {
    const message = this.failure ?? (this.glFailed && this.baked ? 'WebGL is not available' : null);
    if (message) {
      this.ctx.font = "11px 'JetBrains Mono', ui-monospace, monospace";
      this.ctx.textAlign = 'center';
      this.ctx.fillStyle = '#f3d9b1';
      this.ctx.fillText(message, width / 2, height / 2);
      this.ctx.textAlign = 'start';
      return;
    }
    // shown while loading, fades out as the floor appears
    const alpha = !this.ready ? Math.min(1, (now - this.startTime) / 400) : Math.max(0, 1 - (now - this.fadeAt) / 300);
    const elapsed = now - (this.loadingStartedAt ?? now);
    if (alpha > 0 && this.shownStage <= 0) drawLoading(this.ctx, width, height, elapsed, alpha);
  }

  /**
   * What a click at a point would do
   * @param m Screen point
   * @returns The action, or null when nothing reacts there
   */
  private hitTest(m: ScreenPoint): (() => void) | null {
    if (!this.ready || !this.frame || this.shownStage < 0) return null;
    for (const interaction of this.ordered) {
      const hit = interaction.hit?.(m, this.frame) ?? null;
      if (hit === 'none') return null;
      if (hit) return () => {
        hit();
        const egg = (Object.keys(this.interactions!) as EasterEgg[])
          .find((key) => this.interactions![key] === interaction);
        if (egg) this.onDiscover(egg);
      };
    }
    return null;
  }

  /**
   * Report the cursor if it changed
   * @param cursor Wanted cursor
   * @returns Nothing
   */
  private setCursor(cursor: CursorKind): void {
    if (cursor === this.cursor) return;
    this.cursor = cursor;
    this.onCursor(cursor);
  }

  /**
   * Mouse button pressed
   * @param m Screen point
   * @returns Nothing
   */
  pointerDown(m: ScreenPoint): void {
    this.downAt = m;
    this.dragFrom = m;
  }

  /**
   * Mouse button released: a click if the mouse barely moved
   * @param m Screen point
   * @returns Nothing
   */
  pointerUp(m: ScreenPoint): void {
    if (this.downAt && Math.hypot(m.x - this.downAt.x, m.y - this.downAt.y) < 5) {
      clearTimeout(this.clickTimer);
      this.clickTimer = window.setTimeout(() => this.hitTest(m)?.(), CLICK_DELAY_MS);
    }
    this.downAt = null;
    this.dragFrom = null;
    this.setCursor(this.hitTest(m) ? 'point' : 'open');
  }

  /**
   * Mouse moved: drag the view or update the cursor
   * @param m Screen point
   * @returns Nothing
   */
  pointerMove(m: ScreenPoint): void {
    if (this.dragFrom) {
      this.view.drag(m.x - this.dragFrom.x, m.y - this.dragFrom.y);
      this.dragFrom = m;
    }
    this.mouse = m;
    const dragging = !!this.downAt && Math.hypot(m.x - this.downAt.x, m.y - this.downAt.y) >= 4;
    if (dragging || (this.cursor === 'grab' && this.dragFrom)) this.setCursor('grab');
    else this.setCursor(!this.dragFrom && this.hitTest(m) ? 'point' : 'open');
  }

  /**
   * Mouse left the scene
   * @returns Nothing
   */
  pointerLeave(): void {
    this.mouse = null;
    this.downAt = null;
    this.dragFrom = null;
    this.setCursor('open');
  }

  /**
   * Double click: cancel the pending click and go back to the default view
   * @returns Nothing
   */
  doubleClick(): void {
    clearTimeout(this.clickTimer);
    this.view.reset(performance.now());
  }

  /**
   * Zoom with the wheel around the mouse
   * @param m Screen point
   * @param deltaY Wheel delta
   * @param lineMode True when the delta is in lines
   * @returns Nothing
   */
  zoom(m: ScreenPoint, deltaY: number, lineMode: boolean): void {
    this.view.zoomAt(m, deltaY, lineMode);
  }
}
