# HeadDrive architecture

HeadDrive wraps the original, locally hosted Turbo Kart Rally application. React provides the onboarding, camera setup, calibration and live input controls; the game's Three.js renderer, procedural art, track, AI, collision resolution, race flow, HUD and kart physics continue to come from the original JavaScript modules.

## Continuous control path

```text
MediaDevices video
  → MediaPipe Face Landmarker (local WASM; 15 FPS target)
  → facial transformation matrix → Euler roll/pitch/yaw
  → median neutral calibration → smoothing → deadzone → normalized axes
  → HeadTrackingInputProvider → InputManager
  → original game's per-frame input record → Kart.update() → original physics/rendering
```

The game also keeps its original keyboard/Gamepad controller and accepts unified touch-pedal input. Head mode passes continuous `steer`/`throttle`/`brake` values directly to the kart. On-screen special-action buttons work in head and touch modes: hold **Drift** to charge/activate drifting and tap **Use Item** for one-frame item activation. They invoke the existing game actions without changing kart physics. Head yaw is diagnostic only; shoulder roll controls steering. Downward pitch accelerates; upward pitch brakes.

## Browser and model privacy

Camera permission is requested in the browser, on the user's explicit setup action. `getUserMedia` acquires front/user-facing video by default on mobile and can be constrained to a chosen `deviceId` on devices with multiple cameras. The preview is mirrored for the player; the MediaPipe input is not CSS-mirrored. All inference is local to the same tab/device. There is no backend, telemetry, upload or account. The selected model, `@mediapipe/tasks-vision` WASM and Three.js are served from the local origin. After first loading, service-worker caching can make those static assets reusable offline.

Face orientation is estimated from the Landmarker **facial transformation matrix**, not the translation of the face in the video. The tracker processes a new video frame at most every 67 ms, using `requestVideoFrameCallback` where supported and an animation-frame fallback. The renderer continues its independent game loop. Rendering starts with a 1.5 device-pixel-ratio cap and dynamically lowers resolution when sustained frame times are high, restoring it after a sustained performance recovery; the shadow map is also reduced to 1024² to lower GPU work.

## Neutral calibration and controls

Neutral calibration collects valid face transforms for 1.6 seconds and uses medians of roll and pitch. It requires at least eight face samples; excessive median absolute deviation rejects a moving calibration. The baseline is stored in local browser storage and can be recalibrated. Settings are independent for steering, throttle and braking, with a neutral deadzone and exponential angle smoothing. Pitch full-scale limits are 0.38 radian; roll full-scale is 0.48 radian; all controls are clamped to `[-1, 1]`/`[0, 1]`.

The calibrated control mapper ignores yaw and reverses the camera roll sign at the steering boundary so a left tilt steers left in the kart. A user-reported inverted turn was corrected this way; confirm the direction on each physical camera before racing because sensor/face-transform signs can vary by device. A brief detection dropout (850 ms) reuses the last confirmed pose; after that, throttle and steering decay, followed by a limited-duration low brake pulse. Camera disconnect/tracker errors immediately clear stale pose, throttle and steering and begin the same finite brake pulse. The pulse fades completely to zero (the original kart's reverse input must never be held indefinitely). Explicit camera shutdown, a hidden tab or a tracker failure resets the control state and releases camera tracks. When the browser hides the page, the original game pauses itself while the head provider also neutralizes its controls. An existing neutral baseline is only a starting reference: camera permission, a live face lock and successful tracker initialization are still required; camera failures never silently enable head input.

## Input/game boundary

`src/headdrive/InputManager.ts` translates head, keyboard/gamepad or touch input into a continuous game record. `src/main.js` changes only the single per-frame game-input read to call the adapter. Touch supplies continuous virtual pedals and left/right steering; head mode supplies steering and one accelerator or brake axis. Special-action buttons supply held drift and a one-frame item action. `Kart.update`, track, items, renderer and race systems do not know that a camera exists. The original controller's keyboard/gamepad pause and item edge-trigger behavior stays available through the existing `InputController`.

## Known platform caveats

- Camera access requires HTTPS or `localhost`. A remote mobile phone cannot access a development computer's plain-HTTP LAN URL; test mobile on a genuine HTTPS host or use the phone browser's secure-context tooling.
- Browser/OS camera labels and device IDs are privacy-restricted until permission is granted; the app asks the browser for the list after opening the camera.
- Camera permissions, real sensor orientation, front-camera orientation, transform-matrix signs, WebGL capability, thermal throttling and the physical controls require real devices to verify. The fake-camera automated tests do not establish phone or webcam compatibility.
- The supplied original game is already a demanding procedural 3D WebGL game with shadows, bloom and a large scene. Mobile graphics quality/performance should be benchmarked on actual target hardware before making a performance claim.
