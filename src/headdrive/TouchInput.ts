import { NEUTRAL_CONTROLS, type GameControls } from './types';

export class TouchInputProvider {
  private state: GameControls = { ...NEUTRAL_CONTROLS };

  getControls(): GameControls {
    return { ...this.state };
  }

  setSteering(value: number): void {
    this.state.steering = Math.max(-1, Math.min(1, value));
  }

  setThrottle(value: number): void {
    this.state.throttle = Math.max(0, Math.min(1, value));
    if (this.state.throttle > 0) this.state.brake = 0;
  }

  setBrake(value: number): void {
    this.state.brake = Math.max(0, Math.min(1, value));
    if (this.state.brake > 0) this.state.throttle = 0;
  }

  reset(): void {
    this.state = { ...NEUTRAL_CONTROLS };
  }
}
