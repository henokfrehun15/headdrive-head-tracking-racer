import { describe, expect, it, vi } from 'vitest';
import { Euler, Matrix4 } from 'three';
import { CameraManager, normalizeCameraError } from '../src/headdrive/CameraManager';
import { calculateNeutralBaseline } from '../src/headdrive/Calibration';
import { ControlMapper } from '../src/headdrive/ControlMapper';
import { estimateHeadPose } from '../src/headdrive/HeadPoseEstimator';
import { InputManager } from '../src/headdrive/InputManager';
import { DEFAULT_CONTROL_SETTINGS, type HeadPose } from '../src/headdrive/types';

const baseline = { roll: 0, pitch: 0, calibratedAt: 1 };
const pose = (roll: number, pitch: number, yaw = 0, timestamp = 2000): HeadPose => ({ roll, pitch, yaw, confidence: 1, timestamp });

function settings(overrides: Partial<typeof DEFAULT_CONTROL_SETTINGS> = {}) {
  return { ...DEFAULT_CONTROL_SETTINGS, deadzone: 0, smoothing: 0, ...overrides };
}

describe('neutral calibration', () => {
  it('uses the median so single-frame jitter cannot shift neutral', () => {
    const samples = Array.from({ length: 11 }, (_, i) => pose(0.1 + (i % 3) * 0.001, -0.05, 0, i));
    samples[0] = pose(0.8, 0.8, 0, 0);
    const result = calculateNeutralBaseline(samples);
    expect(result.roll).toBeCloseTo(0.101, 2);
    expect(result.pitch).toBe(-0.05);
  });

  it('rejects too few samples and unstable neutral poses', () => {
    expect(() => calculateNeutralBaseline([pose(0, 0, 0, 1)])).toThrow(/hold still/i);
    expect(() => calculateNeutralBaseline(Array.from({ length: 12 }, (_, i) => pose(i % 2 ? 0.7 : -0.7, 0, 0, i)))).toThrow(/moved too much/i);
  });
});

describe('head-pose estimation and control mapping', () => {
  it('extracts 3D orientation from the facial transformation matrix', () => {
    const matrix = new Matrix4().makeRotationFromEuler(new Euler(0.12, -0.25, -0.22, 'YXZ'));
    const result = estimateHeadPose(matrix.elements, 1234);
    expect(result?.roll).toBeCloseTo(0.22, 4);
    expect(result?.pitch).toBeCloseTo(0.12, 4);
    expect(result?.yaw).toBeCloseTo(-0.25, 4);
  });

  it('maps head roll to intuitive left/right steering; yaw never affects steering', () => {
    const mapper = new ControlMapper(baseline, settings());
    expect(mapper.map(pose(0.3, 0, 1.4)).steering).toBeLessThan(0);
    mapper.reset();
    expect(mapper.map(pose(-0.3, 0, -1.4)).steering).toBeGreaterThan(0);
    mapper.reset();
    expect(mapper.map(pose(0, 0, 1)).steering).toBe(0);
  });

  it('maps down-pitch to throttle and up-pitch to brake without applying both', () => {
    const mapper = new ControlMapper(baseline, settings());
    const down = mapper.map(pose(0, 0.3));
    expect(down.throttle).toBeGreaterThan(0);
    expect(down.brake).toBe(0);
    mapper.reset();
    const up = mapper.map(pose(0, -0.3));
    expect(up.brake).toBeGreaterThan(0);
    expect(up.throttle).toBe(0);
  });

  it('applies deadzone, smoothing, normalization and clamps movement to the configured limits', () => {
    const deadzone = new ControlMapper(baseline, settings({ deadzone: 0.08 }));
    expect(deadzone.map(pose(0.05, 0.02))).toEqual({ steering: 0, throttle: 0, brake: 0 });
    const smooth = new ControlMapper(baseline, settings({ smoothing: 0.8 }));
    expect(smooth.map(pose(2, 1)).steering).toBeLessThan(1);
    const fast = new ControlMapper(baseline, settings());
    expect(fast.map(pose(2, 1))).toEqual({ steering: -1, throttle: 1, brake: 0 });
  });

  it('decays throttle and steering and applies controlled braking after tracking is lost', () => {
    const mapper = new ControlMapper(baseline, settings());
    const driving = mapper.map(pose(0.35, 0.3));
    const safety = mapper.onFaceLost(0.1);
    expect(safety.throttle).toBeLessThan(driving.throttle);
    expect(Math.abs(safety.steering)).toBeLessThan(Math.abs(driving.steering));
    expect(safety.brake).toBeGreaterThan(0);
    expect(mapper.onFaceLost(3).brake).toBeLessThan(0.001);
  });

  it('immediately clears stale face input and replaces it with neutral steering and fail-safe braking', () => {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    const manager = new InputManager();
    manager.head.setCalibration(baseline);
    manager.head.setPose(pose(0.35, 0.3, 0, performance.now()), true);
    manager.setMode('head');
    manager.head.setPose(pose(0.35, 0.3, 0, performance.now()), true);
    expect(manager.getInput(null).throttle).toBeGreaterThan(0);
    manager.head.failSafe();
    const safeInput = manager.getInput(null);
    expect(safeInput).toMatchObject({ steer: 0, throttle: 0 });
    expect(safeInput.brake).toBeGreaterThan(0);
  });
});

describe('unified game input', () => {
  it('switches among direct head input, existing keyboard actions, and touch controls', () => {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible');
    const manager = new InputManager();
    manager.head.setCalibration(baseline);
    manager.setMode('head');
    manager.head.setPose(pose(0.3, 0.3, 0, performance.now()), true);
    const head = manager.getInput({ getInput: () => ({ steer: 0, throttle: 0, brake: 0 }) });
    expect(head.steer).toBeLessThan(0);
    expect(head.throttle).toBeGreaterThan(0);

    manager.setMode('keyboard');
    const keyboard = manager.getInput({ getInput: () => ({ steer: -1, throttle: 1, brake: 0, drift: true, item: true, lookBack: true }) });
    expect(keyboard).toMatchObject({ steer: -1, throttle: 1, drift: true, item: true, lookBack: true });

    manager.setMode('touch');
    manager.touch.setThrottle(0.75);
    manager.touch.setSteering(-0.5);
    expect(manager.getInput(null)).toMatchObject({ steer: -0.5, throttle: 0.75 });
    manager.setMode('keyboard');
    expect(manager.touch.getControls()).toEqual({ steering: 0, throttle: 0, brake: 0 });
  });

  it('supports held drift and one-frame item activation in head and touch modes', () => {
    const manager = new InputManager();
    manager.setMode('head');
    manager.setDrift(true);
    manager.useItem();
    expect(manager.getInput(null)).toMatchObject({ drift: true, item: true });
    expect(manager.getInput(null)).toMatchObject({ drift: true, item: false });
    manager.setDrift(false);
    manager.setMode('touch');
    manager.useItem();
    expect(manager.getInput(null)).toMatchObject({ drift: false, item: true });
    manager.setMode('keyboard');
    expect(manager.getInput(null)).toMatchObject({ drift: false, item: false });
  });
});

describe('camera permission handling', () => {
  it('turns browser permission failures into actionable feedback', () => {
    const error = normalizeCameraError(new DOMException('Denied', 'NotAllowedError'));
    expect(error.message).toMatch(/permission was denied/i);
  });

  it('reports a denied camera request and stops cleanly', async () => {
    const mediaDevices = navigator.mediaDevices;
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: vi.fn().mockRejectedValue(new DOMException('Denied', 'NotAllowedError')) },
    });
    const camera = new CameraManager(document.createElement('video'));
    await expect(camera.start()).rejects.toThrow(/permission was denied/i);
    expect(camera.active).toBe(false);
    Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: mediaDevices });
  });
});
