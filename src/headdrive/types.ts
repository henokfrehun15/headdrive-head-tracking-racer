export interface HeadPose {
  /** Head roll about the camera-forward axis, radians; positive is user's right shoulder. */
  roll: number;
  /** Head pitch, radians; positive is looking down. */
  pitch: number;
  /** Face yaw in radians; shown for diagnostics but not used to steer. */
  yaw: number;
  confidence: number;
  timestamp: number;
}

export interface GameControls {
  steering: number;
  throttle: number;
  brake: number;
}

export interface ControlSettings {
  steeringSensitivity: number;
  accelerationSensitivity: number;
  brakingSensitivity: number;
  deadzone: number;
  smoothing: number;
}

export type ControlMode = 'head' | 'keyboard' | 'touch';

export const DEFAULT_CONTROL_SETTINGS: ControlSettings = {
  steeringSensitivity: 1,
  accelerationSensitivity: 1,
  brakingSensitivity: 1,
  deadzone: 0.07,
  smoothing: 0.68,
};

export const NEUTRAL_CONTROLS: Readonly<GameControls> = Object.freeze({ steering: 0, throttle: 0, brake: 0 });
