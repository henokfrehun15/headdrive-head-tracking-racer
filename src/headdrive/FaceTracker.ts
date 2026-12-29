import { FaceLandmarker, FilesetResolver, type FaceLandmarkerResult } from '@mediapipe/tasks-vision';
import { estimateHeadPose } from './HeadPoseEstimator';
import type { HeadPose } from './types';

export interface FaceTrackerOptions {
  onPose(pose: HeadPose | null, detected: boolean): void;
  onError(error: Error): void;
}

/** Local WASM/GPU Face Landmarker; video frames and landmark data never leave the browser. */
export class FaceTracker {
  private landmarker: FaceLandmarker | null = null;
  private active = false;
  private lastFrameAt = -1;
  private lastProcessAt = 0;
  private callbackFrame: number | null = null;
  private useVideoFrameCallback = false;

  constructor(private readonly video: HTMLVideoElement, private readonly options: FaceTrackerOptions) {}

  async start(): Promise<void> {
    if (this.active) return;
    const fileset = await FilesetResolver.forVisionTasks('/mediapipe/wasm');
    try {
      this.landmarker = await FaceLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: '/models/face_landmarker.task', delegate: 'GPU' },
        runningMode: 'VIDEO',
        numFaces: 1,
        outputFaceBlendshapes: false,
        outputFacialTransformationMatrixes: true,
        minFaceDetectionConfidence: 0.55,
        minFacePresenceConfidence: 0.55,
        minTrackingConfidence: 0.55,
      });
    } catch {
      this.landmarker = await FaceLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: '/models/face_landmarker.task', delegate: 'CPU' },
        runningMode: 'VIDEO',
        numFaces: 1,
        outputFaceBlendshapes: false,
        outputFacialTransformationMatrixes: true,
        minFaceDetectionConfidence: 0.55,
        minFacePresenceConfidence: 0.55,
        minTrackingConfidence: 0.55,
      });
    }
    this.active = true;
    this.useVideoFrameCallback = 'requestVideoFrameCallback' in this.video;
    this.schedule();
  }

  stop(): void {
    this.active = false;
    if (this.callbackFrame !== null) {
      if (this.useVideoFrameCallback && 'cancelVideoFrameCallback' in this.video) this.video.cancelVideoFrameCallback(this.callbackFrame);
      else cancelAnimationFrame(this.callbackFrame);
      this.callbackFrame = null;
    }
    this.landmarker?.close();
    this.landmarker = null;
    this.lastFrameAt = -1;
  }

  private schedule(): void {
    if (!this.active) return;
    if (this.useVideoFrameCallback && 'requestVideoFrameCallback' in this.video) {
      this.callbackFrame = this.video.requestVideoFrameCallback((now) => this.process(now));
    } else {
      this.callbackFrame = requestAnimationFrame((now) => this.process(now));
    }
  }

  private process(now: number): void {
    if (!this.active) return;
    try {
      if (this.video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && now - this.lastProcessAt >= 67) {
        const frameTime = this.video.currentTime;
        if (frameTime !== this.lastFrameAt) {
          this.lastFrameAt = frameTime;
          this.lastProcessAt = now;
          const result = this.landmarker!.detectForVideo(this.video, now);
          const pose = firstPose(result, now);
          this.options.onPose(pose, pose !== null);
        }
      }
    } catch (error) {
      this.active = false;
      this.options.onError(error instanceof Error ? error : new Error('Face tracking stopped unexpectedly.'));
      return;
    }
    this.schedule();
  }
}

export function firstPose(result: FaceLandmarkerResult, timestamp: number) {
  const matrix = result.facialTransformationMatrixes?.[0];
  return matrix ? estimateHeadPose(matrix.data, timestamp) : null;
}
