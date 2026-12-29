import type { HeadPose } from './types';

export interface NeutralBaseline {
  roll: number;
  pitch: number;
  calibratedAt: number;
}

/** Robust neutral capture: require enough stable face samples, then take medians. */
export function calculateNeutralBaseline(poses: readonly HeadPose[]): NeutralBaseline {
  const valid = poses.filter((pose) => pose.confidence >= 0.45 && Number.isFinite(pose.roll) && Number.isFinite(pose.pitch));
  if (valid.length < 8) throw new Error('Keep your face in view and hold still for the full calibration.');
  const roll = median(valid.map((pose) => pose.roll));
  const pitch = median(valid.map((pose) => pose.pitch));
  const rollSpread = median(valid.map((pose) => Math.abs(pose.roll - roll)));
  const pitchSpread = median(valid.map((pose) => Math.abs(pose.pitch - pitch)));
  if (rollSpread > 0.13 || pitchSpread > 0.13) throw new Error('Your head moved too much. Sit comfortably and try again.');
  return { roll, pitch, calibratedAt: Date.now() };
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}
