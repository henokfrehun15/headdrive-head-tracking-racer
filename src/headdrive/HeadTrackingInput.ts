import { ControlMapper } from './ControlMapper';
import type { NeutralBaseline } from './Calibration';
import { DEFAULT_CONTROL_SETTINGS, NEUTRAL_CONTROLS, type ControlSettings, type GameControls, type HeadPose } from './types';

const FACE_LOSS_GRACE_MS = 850;

export class HeadTrackingInputProvider {
  private pose: HeadPose | null = null;
  private lastPose: HeadPose | null = null;
  private lastSeenAt = 0;
  private detected = false;
  private mapper: ControlMapper;

  constructor() {
    this.mapper = new ControlMapper(null, { ...DEFAULT_CONTROL_SETTINGS });
  }

  setPose(pose: HeadPose | null, detected = Boolean(pose)): void {
    this.detected = detected && pose !== null;
    if (pose && this.detected) {
      this.pose = pose;
      this.lastPose = pose;
      this.lastSeenAt = pose.timestamp;
    }
  }

  setCalibration(baseline: NeutralBaseline | null): void {
    this.mapper.setBaseline(baseline);
  }

  failSafe(): void {
    this.pose = null;
    this.lastPose = null;
    this.detected = false;
    this.lastSeenAt = 0;
    this.mapper.applyEmergencyBrake();
  }

  setSettings(settings: ControlSettings): void {
    this.mapper.setSettings(settings);
  }

  getControls(now = performance.now()): GameControls {
    if (document.visibilityState === 'hidden') return this.reset();
    if (this.lastPose && now - this.lastSeenAt <= FACE_LOSS_GRACE_MS) return this.mapper.map(this.lastPose, 1 / 30);
    if (!this.lastSeenAt || now - this.lastSeenAt > FACE_LOSS_GRACE_MS) this.detected = false;
    return this.mapper.onFaceLost(1 / 30);
  }

  get status(): 'detected' | 'lost' {
    return this.detected && this.pose ? 'detected' : 'lost';
  }

  get latestPose(): HeadPose | null {
    return this.pose;
  }

  reset(): GameControls {
    this.pose = null;
    this.lastPose = null;
    this.detected = false;
    this.mapper.reset();
    return { ...NEUTRAL_CONTROLS };
  }
}
