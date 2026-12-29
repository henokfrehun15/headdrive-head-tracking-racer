import { Euler, Matrix4 } from 'three';
import type { HeadPose } from './types';

const transform = new Matrix4();
const rotation = new Matrix4();
const euler = new Euler(0, 0, 0, 'YXZ');

/** Read head orientation from MediaPipe's facial transformation matrix, not face-centre motion. */
export function estimateHeadPose(data: readonly number[], timestamp = performance.now()): HeadPose | null {
  if (data.length !== 16 || data.some((value) => !Number.isFinite(value))) return null;
  transform.fromArray([...data]);
  rotation.extractRotation(transform);
  euler.setFromRotationMatrix(rotation, 'YXZ');
  return {
    // MediaPipe camera-space roll is opposite the driver's shoulder-tilt sign.
    roll: -euler.z,
    pitch: euler.x,
    yaw: euler.y,
    confidence: 1,
    timestamp,
  };
}
