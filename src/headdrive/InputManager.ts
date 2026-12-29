import type { ControlMode, GameControls } from './types';
import { HeadTrackingInputProvider } from './HeadTrackingInput';
import { TouchInputProvider } from './TouchInput';

export interface KeyboardControlSource {
  getInput(): { steer: number; throttle: number; brake: number; drift?: boolean; item?: boolean; lookBack?: boolean };
}

export class InputManager {
  mode: ControlMode = 'keyboard';
  readonly head = new HeadTrackingInputProvider();
  readonly touch = new TouchInputProvider();
  private driftActive = false;
  private itemQueued = false;

  setDrift(active: boolean): void {
    this.driftActive = active;
  }

  useItem(): void {
    this.itemQueued = true;
  }

  setMode(mode: ControlMode): void {
    if (mode !== this.mode) this.head.reset();
    this.mode = mode;
    this.driftActive = false;
    this.itemQueued = false;
    if (mode !== 'touch') this.touch.reset();
  }

  getInput(keyboard: KeyboardControlSource | null): GameControls & { steer: number; drift: boolean; item: boolean; lookBack: boolean } {
    if (this.mode === 'head') {
      const controls = this.head.getControls();
      const item = this.itemQueued;
      this.itemQueued = false;
      return { ...controls, steer: controls.steering, drift: this.driftActive, item, lookBack: false };
    }
    if (this.mode === 'touch') {
      const controls = this.touch.getControls();
      const item = this.itemQueued;
      this.itemQueued = false;
      return { ...controls, steer: controls.steering, drift: this.driftActive, item, lookBack: false };
    }
    const controls = keyboard?.getInput();
    return controls
      ? { steering: controls.steer, steer: controls.steer, throttle: controls.throttle, brake: controls.brake, drift: !!controls.drift, item: !!controls.item, lookBack: !!controls.lookBack }
      : { steering: 0, steer: 0, throttle: 0, brake: 0, drift: false, item: false, lookBack: false };
  }

  reset(): void {
    this.head.reset();
    this.touch.reset();
    this.driftActive = false;
    this.itemQueued = false;
  }
}
