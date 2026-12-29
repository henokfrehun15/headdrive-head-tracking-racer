import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { CameraManager } from './CameraManager';
import { calculateNeutralBaseline, type NeutralBaseline } from './Calibration';
import { FaceTracker } from './FaceTracker';
import { headdriveInput } from './bridge';
import './skill-controls.css';
import {
  DEFAULT_CONTROL_SETTINGS,
  type ControlMode,
  type ControlSettings,
  type HeadPose,
} from './types';

type SetupState = 'welcome' | 'calibration' | 'settings' | null;
type CameraState = 'off' | 'requesting' | 'ready' | 'error' | 'disconnected';

const SETTINGS_KEY = 'headdrive-settings';
const BASELINE_KEY = 'headdrive-neutral';

interface GameDebugApi {
  state: string;
  world: { mode: string } | null;
  errors(): string[];
  inputController(): { getInput(): { steer: number; throttle: number; brake: number } } | null;
  startRace(settings?: Record<string, unknown>): void;
  pause(): void;
}

declare global {
  interface Window { __game?: GameDebugApi; __headdrive?: typeof headdriveInput; }
}

function readJson<T>(key: string, fallback: T): T {
  try { return { ...fallback, ...JSON.parse(localStorage.getItem(key) || '{}') }; }
  catch { return fallback; }
}

function readBaseline(): NeutralBaseline | null {
  try {
    const value = JSON.parse(localStorage.getItem(BASELINE_KEY) || 'null') as NeutralBaseline | null;
    return value && Number.isFinite(value.roll) && Number.isFinite(value.pitch) ? value : null;
  } catch { return null; }
}

function explainCameraError(error: unknown): string {
  return error instanceof Error ? error.message : 'Camera setup failed. You can continue with keyboard or touch controls.';
}

function mirrorCamera(video: HTMLVideoElement | null, source: HTMLVideoElement | null): void {
  if (!video || !source || !source.srcObject || video.srcObject === source.srcObject) return;
  video.srcObject = source.srcObject;
  video.muted = true;
  video.playsInline = true;
  void video.play().catch(() => undefined);
}

export function HeadDriveApp() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const cameraRef = useRef<CameraManager | null>(null);
  const trackerRef = useRef<FaceTracker | null>(null);
  const samplesRef = useRef<HeadPose[]>([]);
  const calibrationStartedRef = useRef(0);
  const startingTrackerRef = useRef<Promise<void> | null>(null);
  const [setup, setSetup] = useState<SetupState>('welcome');
  const [mode, setMode] = useState<ControlMode>('keyboard');
  const [settings, setSettings] = useState<ControlSettings>(() => readJson(SETTINGS_KEY, { ...DEFAULT_CONTROL_SETTINGS }));
  const [baseline, setBaseline] = useState<NeutralBaseline | null>(readBaseline);
  const [cameraState, setCameraState] = useState<CameraState>('off');
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [cameraId, setCameraId] = useState('');
  const [previewVisible, setPreviewVisible] = useState(true);
  const [tracking, setTracking] = useState(false);
  const setupRef = useRef<SetupState>(setup);
  const latestPoseRef = useRef<HeadPose | null>(null);
  const detectedRef = useRef(false);
  const [detected, setDetected] = useState(false);
  const [pose, setPose] = useState<HeadPose | null>(null);
  const [controls, setControls] = useState({ steering: 0, throttle: 0, brake: 0 });
  const [progress, setProgress] = useState(0);
  const [cameraError, setCameraError] = useState('');
  const [gameState, setGameState] = useState('boot');
  setupRef.current = setup;

  const attachTracker = useCallback(async () => {
    if (startingTrackerRef.current) return startingTrackerRef.current;
    if (trackerRef.current) return;
    const video = videoRef.current;
    if (!video) throw new Error('Camera preview is not ready.');
    const tracker = new FaceTracker(video, {
      onPose(nextPose, isDetected) {
        latestPoseRef.current = nextPose;
        detectedRef.current = isDetected;
        headdriveInput.head.setPose(nextPose, isDetected);
        if (nextPose && setupRef.current === 'calibration') samplesRef.current.push(nextPose);
      },
      onError(error) {
        setCameraError(`Face tracking stopped: ${error.message}`);
        setTracking(false);
        setDetected(false);
        detectedRef.current = false;
        latestPoseRef.current = null;
        headdriveInput.head.failSafe();
      },
    });
    trackerRef.current = tracker;
    const pending = tracker.start().then(() => setTracking(true)).catch((error: unknown) => {
      trackerRef.current = null;
      setCameraState('error');
      setCameraError(`Face tracking could not start: ${explainCameraError(error)}`);
      headdriveInput.head.setPose(null, false);
      throw error;
    }).finally(() => { startingTrackerRef.current = null; });
    startingTrackerRef.current = pending;
    await pending;
  }, []);

  const startCamera = useCallback(async (deviceId?: string) => {
    setCameraError('');
    setCameraState('requesting');
    trackerRef.current?.stop();
    trackerRef.current = null;
    try {
      if (!cameraRef.current && videoRef.current) {
        cameraRef.current = new CameraManager(videoRef.current);
        cameraRef.current.addEventListener('disconnected', () => {
          trackerRef.current?.stop();
          setTracking(false);
          setDetected(false);
          detectedRef.current = false;
          latestPoseRef.current = null;
          setCameraState('disconnected');
          setCameraError('Camera disconnected. Reconnect it or switch to keyboard/touch controls.');
          headdriveInput.head.failSafe();
        });
      }
      if (!cameraRef.current) throw new Error('Camera video is not available.');
      await cameraRef.current.start(deviceId || undefined);
      setCameraState('ready');
      const available = await cameraRef.current.listCameras();
      setCameras(available);
      setCameraId(cameraRef.current.deviceId || '');
      await attachTracker();
    } catch (error) {
      setCameraState('error');
      setCameraError(explainCameraError(error));
      setTracking(false);
      setDetected(false);
      detectedRef.current = false;
      latestPoseRef.current = null;
      headdriveInput.head.failSafe();
      trackerRef.current = null;
    }
  }, [attachTracker]);

  const stopCamera = useCallback(() => {
    trackerRef.current?.stop();
    trackerRef.current = null;
    cameraRef.current?.stop();
    cameraRef.current = null;
    headdriveInput.head.reset();
    setTracking(false);
    setDetected(false);
    detectedRef.current = false;
    latestPoseRef.current = null;
    setCameraState('off');
    setPose(null);
  }, []);

  const beginCalibration = useCallback(async () => {
    setSetup('calibration');
    setMode('head');
    headdriveInput.setMode('head');
    setBaseline(null);
    headdriveInput.head.setCalibration(null);
    samplesRef.current = [];
    setProgress(0);
    setCameraError('');
    if (!cameraRef.current?.active || !trackerRef.current) {
      await startCamera(cameraId || undefined);
    }
    calibrationStartedRef.current = cameraRef.current?.active && trackerRef.current ? performance.now() : 0;
  }, [cameraId, startCamera]);

  const switchCamera = useCallback(async (deviceId: string) => {
    setCameraId(deviceId);
    if (mode === 'head') {
      setBaseline(null);
      localStorage.removeItem(BASELINE_KEY);
      headdriveInput.head.setCalibration(null);
      samplesRef.current = [];
      calibrationStartedRef.current = 0;
      setProgress(0);
      setSetup('calibration');
    }
    await startCamera(deviceId);
    if (mode === 'head' && cameraRef.current?.active && trackerRef.current) calibrationStartedRef.current = performance.now();
  }, [mode, startCamera]);

  const chooseMode = useCallback((next: ControlMode) => {
    setMode(next);
    headdriveInput.setMode(next);
    if (next === 'head' && !cameraRef.current?.active) setSetup('calibration');
  }, []);

  const continueToGame = useCallback(async () => {
    if (mode === 'head' && !baseline) {
      setSetup('calibration');
      return;
    }
    if (mode === 'head' && !cameraRef.current?.active) {
      setSetup('calibration');
      await startCamera(cameraId || undefined);
      return;
    }
    setSetup(null);
    document.querySelector<HTMLElement>('.title-screen')?.click();
  }, [baseline, cameraId, mode, startCamera]);

  const updateSetting = useCallback((key: keyof ControlSettings, value: number) => {
    setSettings((current) => {
      const next = { ...current, [key]: value };
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
      headdriveInput.head.setSettings(next);
      return next;
    });
  }, []);

  useEffect(() => {
    headdriveInput.head.setSettings(settings);
    headdriveInput.head.setCalibration(baseline);
    const updateGameState = () => setGameState(document.body.dataset.state || 'boot');
    const timer = window.setInterval(() => {
      updateGameState();
      if (mode === 'head') {
        setControls(headdriveInput.head.getControls());
        setPose(detectedRef.current ? latestPoseRef.current : null);
        setDetected(detectedRef.current);
      } else if (mode === 'touch') {
        setControls(headdriveInput.touch.getControls());
      } else {
        setControls({ steering: 0, throttle: 0, brake: 0 });
      }
      if (setup === 'calibration' && calibrationStartedRef.current) {
        const elapsed = performance.now() - calibrationStartedRef.current;
        setProgress(Math.min(100, Math.round((elapsed / 1600) * 100)));
        if (elapsed >= 1600) {
          calibrationStartedRef.current = 0;
          try {
            const neutral = calculateNeutralBaseline(samplesRef.current);
            setBaseline(neutral);
            localStorage.setItem(BASELINE_KEY, JSON.stringify(neutral));
            headdriveInput.head.setCalibration(neutral);
            setCameraError('');
          } catch (error) {
            setCameraError(explainCameraError(error));
          }
        }
      }
    }, 100);
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') {
        headdriveInput.reset();
        trackerRef.current?.stop();
        trackerRef.current = null;
        setTracking(false);
        setDetected(false);
        detectedRef.current = false;
        latestPoseRef.current = null;
      } else if (cameraRef.current?.active && !trackerRef.current) {
        void attachTracker();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [attachTracker, baseline, mode, settings, setup]);

  useEffect(() => () => {
    trackerRef.current?.stop();
    cameraRef.current?.stop();
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.code === 'Escape' && setup) setSetup(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [setup]);

  const isPlaying = ['intro', 'countdown', 'racing', 'finished', 'paused'].includes(gameState);
  const setTouchButton = (event: PointerEvent<HTMLButtonElement>, action: 'steer' | 'throttle' | 'brake', value: number) => {
    event.preventDefault();
    if (action === 'steer') {
      if (value !== 0) {
        try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* Synthetic test events may not have an active pointer. */ }
      }
      headdriveInput.touch.setSteering(value);
    } else if (action === 'throttle') headdriveInput.touch.setThrottle(value);
    else headdriveInput.touch.setBrake(value);
  };

  const setDriftButton = (event: PointerEvent<HTMLButtonElement>, active: boolean) => {
    event.preventDefault();
    if (active) {
      try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* Synthetic test events may not have an active pointer. */ }
    }
    headdriveInput.setDrift(active);
  };

  return <>
    <video ref={videoRef} className="hd-hidden-video" aria-hidden="true" />
    <header className="hd-topbar">
      <button className="hd-brand" onClick={() => setSetup(setup === 'welcome' ? null : 'welcome')} aria-label="HeadDrive home">
        <span className="hd-brand-mark">HD</span><span>HEAD<span className="hd-accent">DRIVE</span></span>
      </button>
      <div className="hd-top-actions">
        {isPlaying && <span className={`hd-live-state ${mode === 'head' && !detected ? 'is-warning' : ''}`}>
          <i />{mode === 'head' ? (detected ? 'FACE LOCKED' : 'FACE LOST · SAFE BRAKE') : `${mode.toUpperCase()} CONTROL`}
        </span>}
        <button className="hd-icon-button" aria-label="Open settings" onClick={() => setSetup('settings')}>⚙</button>
        {isPlaying && <button className="hd-icon-button" aria-label="Pause race" onClick={() => window.__game?.pause()}>Ⅱ</button>}
      </div>
    </header>

    {!setup && isPlaying && <>
      <section className="hd-mode-switch" aria-label="Control mode">
        {(['head', 'keyboard', 'touch'] as const).map((item) => <button key={item} className={mode === item ? 'selected' : ''} onClick={() => chooseMode(item)}>{item === 'head' ? '◉ Head' : item === 'keyboard' ? '⌨ Keys' : '☝ Touch'}</button>)}
      </section>
      {cameraState === 'ready' && previewVisible && <div className="hd-camera-card">
        <div className="hd-camera-frame"><video className="hd-camera-preview" ref={(node) => mirrorCamera(node, videoRef.current)} autoPlay muted playsInline />
          <span className={`hd-face-indicator ${detected ? 'detected' : ''}`} />
        </div><span className="hd-camera-label">{!tracking ? 'TRACKER OFFLINE' : detected ? 'FACE TRACKING' : 'FINDING FACE'}</span>
        <button className="hd-camera-hide" onClick={() => setPreviewVisible(false)} aria-label="Hide camera preview">×</button>
      </div>}
      {!previewVisible && cameraState === 'ready' && <button className="hd-preview-chip" onClick={() => setPreviewVisible(true)}>◉ Show camera</button>}
      <ControlVisualizer pose={pose} controls={controls} baseline={baseline} mode={mode} />
      {(mode === 'head' || mode === 'touch') && <div className="hd-skill-controls" aria-label="Special skills">
        <button className="hd-skill-drift" aria-label="Hold to drift" onPointerDown={(event) => setDriftButton(event, true)} onPointerUp={(event) => setDriftButton(event, false)} onPointerCancel={(event) => setDriftButton(event, false)}>DRIFT <small>HOLD</small></button>
        <button className="hd-skill-item" aria-label="Use held item" onClick={() => headdriveInput.useItem()}>USE ITEM <small>POWER</small></button>
      </div>}
      {mode === 'touch' && <div className="hd-touch-controls" aria-label="Touch driving controls">
        <div className="hd-touch-steer">
          <button onPointerDown={(event) => setTouchButton(event, 'steer', -1)} onPointerUp={(event) => setTouchButton(event, 'steer', 0)} onPointerCancel={(event) => setTouchButton(event, 'steer', 0)}>◀</button>
          <button onPointerDown={(event) => setTouchButton(event, 'steer', 1)} onPointerUp={(event) => setTouchButton(event, 'steer', 0)} onPointerCancel={(event) => setTouchButton(event, 'steer', 0)}>▶</button>
        </div>
        <div className="hd-touch-pedals">
          <button className="brake" onPointerDown={(event) => setTouchButton(event, 'brake', 1)} onPointerUp={(event) => setTouchButton(event, 'brake', 0)} onPointerCancel={(event) => setTouchButton(event, 'brake', 0)}>BRAKE</button>
          <button className="gas" onPointerDown={(event) => setTouchButton(event, 'throttle', 0.78)} onPointerUp={(event) => setTouchButton(event, 'throttle', 0)} onPointerCancel={(event) => setTouchButton(event, 'throttle', 0)}>GO</button>
        </div>
        <small>Touch pedals · steer</small>
      </div>}
    </>}

    {setup === 'welcome' && <div className="hd-overlay" role="dialog" aria-modal="true" aria-labelledby="hd-welcome-title">
      <div className="hd-welcome-panel">
        <div className="hd-eyebrow"><span /> LOCAL VISION · YOUR CAMERA STAYS HERE</div>
        <h1 id="hd-welcome-title">Race with a<br /><em>new point of view.</em></h1>
        <p>Lean left and right to steer. Nod down to accelerate. The original kart racer stays intact—your movements simply become the controls.</p>
        <div className="hd-control-choice" role="group" aria-label="Choose your controls">
          <button className={mode === 'head' ? 'picked' : ''} onClick={() => chooseMode('head')}><b>◉</b><span><strong>Head tracking</strong><small>Camera · Calibrate first</small></span><i>01</i></button>
          <button className={mode === 'keyboard' ? 'picked' : ''} onClick={() => chooseMode('keyboard')}><b>⌨</b><span><strong>Keyboard</strong><small>WASD · Arrow keys · Gamepad</small></span><i>02</i></button>
          <button className={mode === 'touch' ? 'picked' : ''} onClick={() => chooseMode('touch')}><b>☝</b><span><strong>Touch screen</strong><small>On-screen steering and pedals</small></span><i>03</i></button>
        </div>
        <div className="hd-welcome-buttons">
          {mode === 'head' && <button className="hd-primary-button" onClick={beginCalibration}>Set up camera <span>↗</span></button>}
          {mode !== 'head' && <button className="hd-primary-button" onClick={continueToGame}>Choose racer <span>→</span></button>}
          {mode === 'head' && baseline && <button className="hd-text-button" onClick={continueToGame}>Use saved calibration →</button>}
        </div>
        <div className="hd-privacy-note"><span>▣</span> Face tracking runs on this device. Camera video is never uploaded.</div>
        <button className="hd-close-button" onClick={() => setSetup(null)} aria-label="Close welcome screen">×</button>
      </div>
    </div>}

    {setup === 'calibration' && <div className="hd-overlay" role="dialog" aria-modal="true" aria-labelledby="hd-calibration-title">
      <div className="hd-calibration-panel">
        <div className="hd-calibration-visual">
          <video className={`hd-calibration-video ${cameraState === 'ready' ? 'is-live' : ''}`} ref={(node) => mirrorCamera(node, videoRef.current)} autoPlay muted playsInline aria-label="Mirrored camera preview for calibration" />
          <div className="hd-orbit orbit-a"/><div className="hd-orbit orbit-b"/><div className={`hd-face-icon ${detected ? 'is-detected' : ''}`}>◉</div>
          <span className="hd-orientation-line"/>
          <div className={`hd-detection-pill ${detected ? 'ok' : ''}`}><i/>{detected ? 'FACE IN FRAME' : cameraState === 'requesting' ? 'OPENING CAMERA…' : 'LOOK INTO THE CAMERA'}</div>
        </div>
        <div className="hd-calibration-copy">
          <div className="hd-eyebrow">HEAD TRACKING SETUP · 01 / 01</div>
          <h2 id="hd-calibration-title">Find your<br/><em>neutral position.</em></h2>
          <p>Center your face in the preview. Sit comfortably, look straight ahead, and hold still while we learn your resting position.</p>
          <label className="hd-select-label" htmlFor="hd-camera-select">CAMERA</label>
          <select id="hd-camera-select" value={cameraId} onChange={(event) => void switchCamera(event.target.value)} disabled={!cameras.length}>
            {cameras.length === 0 && <option value="">{cameraState === 'ready' ? 'Default camera' : 'Camera selected automatically'}</option>}
            {cameras.map((camera, index) => <option key={camera.deviceId || index} value={camera.deviceId}>{camera.label || `Camera ${index + 1}`}</option>)}
          </select>
          <div className="hd-calibration-progress"><div><span>CALIBRATION</span><strong>{baseline ? 'READY' : `${progress}%`}</strong></div><i><b style={{ width: `${baseline ? 100 : progress}%` }}/></i></div>
          {cameraError && <p className="hd-error-message" role="alert">{cameraError}</p>}
          <div className="hd-calibration-actions">
            {baseline ? <button className="hd-primary-button" onClick={continueToGame}>Start racing <span>→</span></button>
              : <button className="hd-primary-button" onClick={async () => { samplesRef.current = []; setProgress(0); setCameraError(''); if (!cameraRef.current?.active || !trackerRef.current) await startCamera(cameraId || undefined); calibrationStartedRef.current = cameraRef.current?.active && trackerRef.current ? performance.now() : 0; }}>Calibrate now <span>↗</span></button>}
            <button className="hd-text-button" onClick={() => { stopCamera(); setMode('keyboard'); headdriveInput.setMode('keyboard'); setSetup('welcome'); }}>Use keyboard instead</button>
          </div>
          <div className="hd-privacy-note"><span>▣</span> Processed locally on your device · no video is uploaded</div>
        </div>
        <button className="hd-close-button" onClick={() => setSetup('welcome')} aria-label="Back to setup">×</button>
      </div>
    </div>}

    {setup === 'settings' && <div className="hd-overlay hd-settings-overlay" role="dialog" aria-modal="true" aria-labelledby="hd-settings-title">
      <div className="hd-settings-panel">
        <div className="hd-eyebrow">PERSONALIZE YOUR DRIVE</div><h2 id="hd-settings-title">Control settings</h2>
        {cameras.length > 1 && <><label className="hd-select-label" htmlFor="hd-settings-camera">CAMERA</label><select id="hd-settings-camera" value={cameraId} onChange={(event) => void switchCamera(event.target.value)}>{cameras.map((camera, index) => <option key={camera.deviceId || index} value={camera.deviceId}>{camera.label || `Camera ${index + 1}`}</option>)}</select></>}
        <div className="hd-setting-row"><label htmlFor="steering">Steering response <small>Maximum tilt angle to reach full steering</small></label><span>{settings.steeringSensitivity.toFixed(1)}×</span></div>
        <input id="steering" type="range" min="0.5" max="2" step="0.1" value={settings.steeringSensitivity} onChange={(e) => updateSetting('steeringSensitivity', Number(e.target.value))}/>
        <div className="hd-setting-row"><label htmlFor="acceleration">Acceleration sensitivity <small>Forward nod to accelerate</small></label><span>{settings.accelerationSensitivity.toFixed(1)}×</span></div>
        <input id="acceleration" type="range" min="0.5" max="2" step="0.1" value={settings.accelerationSensitivity} onChange={(e) => updateSetting('accelerationSensitivity', Number(e.target.value))}/>
        <div className="hd-setting-row"><label htmlFor="braking">Braking sensitivity <small>Backward lean to slow down</small></label><span>{settings.brakingSensitivity.toFixed(1)}×</span></div>
        <input id="braking" type="range" min="0.5" max="2" step="0.1" value={settings.brakingSensitivity} onChange={(e) => updateSetting('brakingSensitivity', Number(e.target.value))}/>
        <div className="hd-setting-row"><label htmlFor="deadzone">Neutral deadzone <small>Filters small unintentional movement</small></label><span>{Math.round(settings.deadzone * 100)}%</span></div>
        <input id="deadzone" type="range" min="0" max="0.2" step="0.01" value={settings.deadzone} onChange={(e) => updateSetting('deadzone', Number(e.target.value))}/>
        <div className="hd-setting-row"><label htmlFor="smoothing">Control smoothing <small>Lower latency ←→ steadier controls</small></label><span>{Math.round(settings.smoothing * 100)}%</span></div>
        <input id="smoothing" type="range" min="0.15" max="0.92" step="0.05" value={settings.smoothing} onChange={(e) => updateSetting('smoothing', Number(e.target.value))}/>
        {cameraError && <p className="hd-error-message" role="alert">{cameraError}</p>}
        <div className="hd-settings-bottom">
          <label className="hd-toggle"><input type="checkbox" checked={previewVisible} onChange={(e) => setPreviewVisible(e.target.checked)}/><span>Show camera preview</span></label>
          {mode === 'head' && <button className="hd-text-button" onClick={() => { setSetup('calibration'); setBaseline(null); samplesRef.current = []; calibrationStartedRef.current = 0; }}>Recalibrate ↗</button>}
          {cameraState !== 'ready' && <button className="hd-text-button" onClick={() => void startCamera(cameraId || undefined)}>Enable camera ↗</button>}
          <button className="hd-primary-button" onClick={() => setSetup(null)}>Done <span>→</span></button>
        </div>
        <button className="hd-close-button" onClick={() => setSetup(null)} aria-label="Close settings">×</button>
      </div>
    </div>}
  </>;
}

function ControlVisualizer({ pose, controls, baseline, mode }: { pose: HeadPose | null; controls: { steering: number; throttle: number; brake: number }; baseline: NeutralBaseline | null; mode: ControlMode }) {
  const roll = pose && baseline ? Math.max(-1, Math.min(1, (pose.roll - baseline.roll) / 0.48)) : 0;
  const pitch = pose && baseline ? Math.max(-1, Math.min(1, (pose.pitch - baseline.pitch) / 0.38)) : 0;
  return <div className="hd-visualizer">
    <div className="hd-vis-heading"><span>LIVE INPUT</span><b>{mode === 'head' ? (pose ? `${Math.round(pose.confidence * 100)}% TRACK` : 'NO FACE') : mode.toUpperCase()}</b></div>
    <div className="hd-tilt-readout"><span>ROLL <b>{pose ? `${(roll * 100).toFixed(0)}%` : '—'}</b></span><span>PITCH <b>{pose ? `${(pitch * 100).toFixed(0)}%` : '—'}</b></span></div>
    <Meter label="STEERING" value={controls.steering} signed/>
    <Meter label="ACCELERATE" value={controls.throttle}/>
    <Meter label="BRAKE" value={controls.brake}/>
  </div>;
}

function Meter({ label, value, signed = false }: { label: string; value: number; signed?: boolean }) {
  const normalized = Math.max(-1, Math.min(1, value));
  const style = signed
    ? { left: `${50 + Math.min(0, normalized) * 50}%`, width: `${Math.abs(normalized) * 50}%` }
    : { width: `${Math.max(0, normalized) * 100}%` };
  return <div className="hd-meter"><div className="hd-meter-label"><span>{label}</span><b>{signed ? `${Math.round(Math.abs(value) * 100)}%` : `${Math.round(value * 100)}%`}</b></div><div className={`hd-meter-track ${signed ? 'is-signed' : ''}`}><i style={style}/></div></div>;
}
