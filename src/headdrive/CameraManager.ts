export type CameraStatus = 'idle' | 'requesting' | 'ready' | 'error' | 'disconnected';

export class CameraManager extends EventTarget {
  private stream: MediaStream | null = null;
  private currentDeviceId: string | null = null;
  private video: HTMLVideoElement;

  constructor(video: HTMLVideoElement) {
    super();
    this.video = video;
  }

  async listCameras(): Promise<MediaDeviceInfo[]> {
    if (!navigator.mediaDevices?.enumerateDevices) throw new Error('This browser does not support camera discovery.');
    return (await navigator.mediaDevices.enumerateDevices()).filter((device) => device.kind === 'videoinput');
  }

  async start(deviceId?: string): Promise<MediaStream> {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera access requires HTTPS or localhost in a supported browser.');
    this.stop();
    this.dispatchEvent(new Event('requesting'));
    try {
      const video: MediaTrackConstraints = deviceId
        ? { deviceId: { exact: deviceId }, width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 24, max: 30 } }
        : { facingMode: { ideal: 'user' }, width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 24, max: 30 } };
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: false, video });
      const track = this.stream.getVideoTracks()[0];
      this.currentDeviceId = track?.getSettings().deviceId || deviceId || null;
      if (track) track.addEventListener('ended', this.onEnded, { once: true });
      this.video.srcObject = this.stream;
      this.video.muted = true;
      this.video.playsInline = true;
      await this.video.play();
      await this.listCameras();
      this.dispatchEvent(new Event('ready'));
      return this.stream;
    } catch (error) {
      this.stop();
      this.dispatchEvent(new Event('error'));
      throw normalizeCameraError(error);
    }
  }

  get deviceId(): string | null {
    return this.currentDeviceId;
  }

  get active(): boolean {
    return this.stream?.getVideoTracks().some((track) => track.readyState === 'live') ?? false;
  }

  stop(): void {
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    this.currentDeviceId = null;
    this.video.srcObject = null;
  }

  private onEnded = (): void => {
    this.stream?.getTracks().forEach((track) => track.stop());
    this.stream = null;
    this.currentDeviceId = null;
    this.video.srcObject = null;
    this.dispatchEvent(new Event('disconnected'));
  };
}

export function normalizeCameraError(error: unknown): Error {
  if (error instanceof DOMException) {
    if (error.name === 'NotAllowedError' || error.name === 'SecurityError') return new Error('Camera permission was denied. Allow camera access in your browser settings, then try again.');
    if (error.name === 'NotFoundError' || error.name === 'DevicesNotFoundError') return new Error('No camera was found. Connect a webcam or switch to keyboard/touch controls.');
    if (error.name === 'NotReadableError' || error.name === 'TrackStartError') return new Error('The camera is busy in another app. Close other camera apps and try again.');
    if (error.name === 'OverconstrainedError') return new Error('That camera is unavailable. Choose a different camera.');
  }
  return error instanceof Error ? error : new Error('Camera could not be started.');
}
