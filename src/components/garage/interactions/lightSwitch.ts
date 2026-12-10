import type { SharedUniforms } from '../meshes';
import type { Interactions } from '../types';
import type { Frame, Hit, Interaction } from './context';

/** Seconds for the lights to fade out or in */
const FADE_SECONDS = 0.45;

/** Wall switch that turns the room lights off and on, with a short fluorescent stutter */
export class LightSwitch implements Interaction {
  private off = false;
  private level = 0;
  /** Darkness as shown, including the stutter, 0 to 1 */
  shown = 0;

  /**
   * Prepare the switch, lights on
   * @param config Switch settings from scene.json
   * @param shared Uniforms shared by every mesh (uNight is driven from here)
   */
  constructor(private readonly config: Interactions['lightSwitch'], private readonly shared: SharedUniforms) {}

  /**
   * Hit test on the switch plate
   * @param m Screen point
   * @param frame Current frame
   * @returns Toggle action or null
   */
  hit(m: { x: number; y: number }, frame: Frame): Hit {
    return frame.view.hitsBox(m, this.config.hitBox) ? () => { this.off = !this.off; } : null;
  }

  /**
   * Fade the lights toward the switch position
   * @param frame Current frame
   * @returns Nothing
   */
  update(frame: Frame): void {
    const target = this.off ? 1 : 0;
    this.level += Math.sign(target - this.level) * Math.min(Math.abs(target - this.level), frame.dt / FADE_SECONDS);
    let shown = this.level;
    // while switching off, the lights flash back on a few times
    if (this.off && shown < 1 && shown > 0.15) {
      shown = Math.min(1, shown + (Math.sin(frame.now * 0.09) > 0.6 ? -0.25 : 0));
    }
    this.shown = shown;
    this.shared.uNight.value = shown;
  }
}
