# Testing and physical-device checklist

## Automated checks

- `npm test`: Vitest unit/browser-API mock tests **and** the local-Chrome Playwright end-to-end suite. `npm run test:unit` runs Vitest alone; `npm run test:browser` runs Chrome alone.
- Unit test coverage: median calibration and unstable/undersampled input; matrix-backed roll/pitch/yaw extraction; steering/throttle/brake signs; yaw independence; deadzone, smoothing and clamping; face-loss braking/decay; input switching; and mocked denied camera permission.
- `npm run test:browser`: Playwright/Chromium end-to-end checks for the original game startup, player race creation, direct touch input switching, denied-camera recovery, local model/WASM/face-landmarker initialization using a generated fake camera and a phone-sized/touch-enabled browser layout. This checks the secure-origin browser API and local inference runtime, **not** physical webcam face detection or phone hardware.
- `npm run build`: strict TypeScript validation and a production Vite build.

## Manual hardware verification — pending

Run this section on each device/browser combination before claiming hardware compatibility. Use the same HTTPS-origin browser tab for both racing and camera permission.

1. **Desktop built-in webcam:** open HeadDrive on Chrome/Edge/Firefox; select Head tracking; allow permission; confirm the camera preview and face-locked indicator; calibrate while looking naturally at the screen.
2. **External USB webcam:** connect two cameras, change Camera in Settings, and confirm the preview and tracking swap without restarting the race.
3. **iPhone Safari:** visit an HTTPS deployment; grant the front camera; check portrait setup, landscape racing, browser background/foreground handling and orientation. Check Safari/iOS version support individually.
4. **Android Chrome:** visit an HTTPS deployment; grant the user-facing camera; rotate portrait↔landscape and verify the preview and landscape gameplay layout.
5. Hold a neutral position: verify all axes return to 0 and the kart coasts rather than drifting or accelerating.
6. Tilt toward the left shoulder: steering meter moves left; kart turns left. Repeat on the right. **If sign differs, flip/adjust the roll sign from a real front-facing camera observation before race use.**
7. Nod down: throttle increases. Tilt head upward: brake increases. Yaw the face without tilting: steering should not change.
8. Combine roll and pitch; ensure steering/throttle remain continuous, capped and smooth. Change each sensitivity, deadzone and smoothing control.
9. Recalibrate with a different seating/screen position; verify the new neutral is saved and takes effect immediately.
10. Move temporarily out of frame for under 850 ms, then leave/cover the camera longer. Verify the grace period, then steering neutralization, throttle decay, controlled brake and warning; confirm no continuing acceleration.
11. Deny/revoke permission, unplug the camera, and start without a camera. Confirm a clear error and recover using the keyboard or touch mode.
12. Switch head → keyboard/gamepad/touch while driving; verify existing keyboard, gamepad and race pause/restart continue working. Hide the preview and verify tracking keeps running.
13. Pause, background the tab, restore the tab, restart a race, and return to the title. Verify the controls neutralize and the video stream/landmarker are released when leaving camera mode/application.
14. Observe FPS and device temperature for a full race on a mid-range phone; reduce processing/render load if needed before advertising mobile performance.

Record each device model, OS version, browser/version, granted camera label, calibration result, roll sign, pitch sign, tracking FPS, game FPS and pass/fail in `DEVELOPMENT_PROGRESS.md`. Physical hardware was not available to the automated test runner.
