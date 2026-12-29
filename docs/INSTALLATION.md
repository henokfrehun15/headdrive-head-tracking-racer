# Installation, development and deployment

## Requirements

- Node.js 20.19+ or 22.12+ (current machine: Node.js 24.19.0, npm 11.17.0).
- A modern browser with WebGL2. Camera permission requires `localhost` during development or HTTPS in a deployment.
- Optional: a webcam for head control; keyboard and touch control do not require one.

## Install and start locally

From the cloned HeadDrive workspace:

```powershell
npm ci
npm run dev
```

Open the printed local Vite URL (normally `http://localhost:5173`). In Windows PowerShell, if execution policy blocks `npm.ps1`, run the same npm CLI through `npm.cmd` (`npm.cmd ci`, `npm.cmd run dev`).

Choose **Head tracking**, grant browser permission, wait for the local face tracker to find your face, then tap **Calibrate now** and keep your head still while calibration completes. A previously saved baseline does not avoid camera permission or face-tracker startup. Alternatively choose the original keyboard/gamepad mode or direct touch steering and pedal controls.

## Build and tests

```powershell
npm test
npm run test:unit
npm run test:browser
npm run build
npm run preview
```

Vitest runs in jsdom; Playwright launches installed local Chrome with a fake camera; no browser will upload a camera image. Read [TESTING.md](TESTING.md) to understand which capabilities those tests can and cannot verify.

## HTTPS deployment and mobile

Run `npm run build` and publish the generated `dist/` folder to any **HTTPS static host** (for example GitHub Pages, Netlify, Cloudflare Pages, or an HTTPS web-server static root). Configure the host's SPA/static fallback to serve `/index.html` for the root and preserve the `public` assets copied to `dist/`. No application backend/API is required. The MediaPipe model and matching `@mediapipe/tasks-vision` WASM binaries are included locally, not fetched from a third-party runtime/CDN.

On an iPhone or Android phone, open that HTTPS address in the phone's own Safari/Chrome tab, grant the front-facing camera, then calibrate. A phone and desktop browser do not share video; no USB connection is used. **An HTTPS deployment and actual target phone are prerequisites to real mobile camera testing.** Portrait setup and landscape gameplay are responsive; rotation and phone thermals still need the physical checks in [TESTING.md](TESTING.md).

The manifest and optional service worker install the app shell and cache same-origin model/WASM assets on first access. Camera itself still requires OS/browser permission every time it is needed. The service worker requires HTTPS (or local loopback).

## Troubleshooting

- **No camera / insecure context:** use `localhost` or a valid HTTPS origin, not `http://192.168.x.x`; check `navigator.mediaDevices` availability.
- **Denied camera:** allow camera for the origin in browser site settings, then retry; the app never silently begins head mode without a detected/previously calibrated camera.
- **Camera busy:** close video-call/meeting apps and retry; choose another camera in setup.
- **No face indicator:** allow light on the face, keep the full face in frame, sit at a comfortable distance and calibrate again. Avoid interpreting face turning (yaw) as shoulder roll.
- **Slow/blank renderer:** verify WebGL2 and update graphics drivers; turn on the browser's hardware acceleration. A fake-camera/browser test does not diagnose device GPU compatibility.
- **Three.js CDN:** Three.js is installed/bundled from npm in this HeadDrive build. The original source on `main` uses a CDN import map; the working HeadDrive branch's Vite build removes that runtime-CDN dependency.

## Branches and source license

- `main` preserves the untouched upstream Turbo Kart Rally commit.
- `feature/headdrive-integration` contains the HeadDrive application.
- Upstream source: https://github.com/bridge-mind/turbo-kart-rally, MIT © 2026 BridgeMind. Keep the upstream attribution and license in redistributed copies.
- Additional licenses are recorded in [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md).
