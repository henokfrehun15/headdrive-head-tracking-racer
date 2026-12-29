import { DEFAULT_CONTROL_SETTINGS, NEUTRAL_CONTROLS, type ControlSettings, type GameControls, type HeadPose } from './types';
import type { NeutralBaseline } from './Calibration';

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Map roll to steering and pitch to mutually exclusive throttle/brake. Yaw is intentionally ignored. */
export class ControlMapper {
  private filteredRoll = 0;
  private filteredPitch = 0;
  private faceLostSeconds = 0;
  private lastControls: GameControls = { ...NEUTRAL_CONTROLS };

  constructor(
    private baseline: NeutralBaseline | null,
    private settings: ControlSettings = { ...DEFAULT_CONTROL_SETTINGS },
  ) {}

  setBaseline(baseline: NeutralBaseline | null): void {
    this.baseline = baseline;
    this.reset();
  }

  setSettings(settings: ControlSettings): void {
    this.settings = { ...settings };
  }

  reset(): void {
    this.filteredRoll = 0;
    this.filteredPitch = 0;
    this.faceLostSeconds = 0;
    this.lastControls = { ...NEUTRAL_CONTROLS };
  }

  applyEmergencyBrake(): void {
    this.filteredRoll = 0;
    this.filteredPitch = 0;
    this.faceLostSeconds = 0;
    this.lastControls = { steering: 0, throttle: 0, brake: 0.32 };
  }

  map(pose: HeadPose | null, elapsedSeconds = 1 / 30): GameControls {
    if (!pose || pose.confidence < 0.45 || !this.baseline) return this.onFaceLost(elapsedSeconds);

    this.faceLostSeconds = 0;
    const alpha = clamp(1 - this.settings.smoothing, 0.08, 1);
    this.filteredRoll += (pose.roll - this.baseline.roll - this.filteredRoll) * alpha;
    this.filteredPitch += (pose.pitch - this.baseline.pitch - this.filteredPitch) * alpha;
    const deadzone = clamp(this.settings.deadzone, 0, 0.3);
    // The camera/mirrored-preview roll sign is opposite the kart's left/right steering sign.
    const steerAxis = this.axis(this.filteredRoll, deadzone, 0.48);
    const steer = steerAxis === 0 ? 0 : -steerAxis * this.settings.steeringSensitivity;
    // Pitch-down means accelerate. A modest range limits neck movement and prevents runaway input.
    const pitch = this.axis(this.filteredPitch, deadzone, 0.38);
    const down = clamp(Math.max(0, pitch) * this.settings.accelerationSensitivity, 0, 1);
    const up = clamp(Math.max(0, -pitch) * this.settings.brakingSensitivity, 0, 1);
    this.lastControls = {
      steering: clamp(steer, -1, 1),
      throttle: down,
      brake: up,
    };
    return { ...this.lastControls };
  }

  /** A brief tracking dropout decays throttle; once beyond its caller's grace interval, brake gently. */
  onFaceLost(elapsedSeconds = 1 / 30): GameControls {
    const decay = Math.exp(-Math.max(0, elapsedSeconds) * 5);
    this.faceLostSeconds += Math.max(0, elapsedSeconds);
    this.lastControls = {
      steering: this.lastControls.steering * Math.exp(-Math.max(0, elapsedSeconds) * 12),
      throttle: this.lastControls.throttle * decay,
      brake: Math.max(this.lastControls.brake * decay, Math.max(0, 0.32 - this.faceLostSeconds * 0.15)),
    };
    return { ...this.lastControls };
  }

  private axis(value: number, deadzone: number, fullScale: number): number {
    const magnitude = Math.abs(value);
    if (magnitude <= deadzone) return 0;
    return Math.sign(value) * clamp((magnitude - deadzone) / Math.max(0.01, fullScale - deadzone), 0, 1);
  }
}
