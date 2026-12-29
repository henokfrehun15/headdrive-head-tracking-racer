# HeadDrive development progress

Last updated: 2026-12-29

## Completed

- Evaluated Turbo Kart Rally, Mini Racing and Drift & Drive. The source-code/license/platform comparison is in [docs/GAME_EVALUATION.md](docs/GAME_EVALUATION.md).
- Cloned https://github.com/bridge-mind/turbo-kart-rally into this empty workspace. The untouched upstream commit is retained on `main`; the integration is on `feature/headdrive-integration`.
- Inspected the original `LICENSE`, `ARCHITECTURE.md`, `src/input.js`, `src/kart.js`, `src/main.js`, `src/menu.js` and game loop. `Kart.update()` already consumes continuous `steer`/`throttle`/`brake` values; the adapter preserves original simulation/graphics.
- Added React + TypeScript + Vite around the original JS application, installed dependencies, pinned Three.js r170, acquired the official MediaPipe face-landmarker task model (3,758,596 bytes), and bundled the MediaPipe npm package's browser WASM runtime locally.
- Implemented local webcam selection/start/stop/error handling, MediaPipe GPU-to-CPU fallback, facial transformation-matrix roll/pitch/yaw extraction, 1.6-second median neutral calibration, deadzone/smoothing/sensitivity, keyboard/gamepad/touch input unification, live gauges, mirrored optional preview, preview visibility, safety braking/decay after tracking loss, page-visibility reset, responsive headless onboarding/settings and PWA caching.
- Added a comparison report, architecture/installation/test documentation, third-party notices and this progress log.
- Reversed the head-roll steering sign after the user reported left input steering right; automated mapping assertions cover the corrected direction. Physical camera-specific sign verification is still outstanding.
- Added head/touch in-race **DRIFT** (hold) and **USE ITEM** (tap) controls, adaptive render resolution for sustained slow frames, a 1.5× device-pixel-ratio cap, a 1024² shadow-map cap, and a 15 FPS face-inference limit to reduce workload. Actual device performance still needs measurement.

## Automated verification status

- Environment discovered: Windows, Node.js 24.19.0, npm 11.17.0, Git 2.49.0; local Chrome and Edge executables are present.
- Updated Vitest/jsdom after reviewing advisories: current `npm audit` reports **0 vulnerabilities** (including development dependencies); `npm audit --omit=dev` also reports **0 vulnerabilities**.
- `npm test` after performance/control changes: **PASS**, all **12 Vitest tests** and all **4 Chromium/Playwright tests**. Added checks for held drift and one-frame item activation through head/touch providers and visible in-race controls; fake webcam and local model/WASM initialization still pass.
- `npm run build`: **PASS**, strict TypeScript and production Vite build after changes. Vite reports the 518.22 kB minified Three.js chunk above its 500 kB advisory; gzip transfer size is 132.37 kB.
- `npm audit`: **PASS**, 0 vulnerabilities; `npm audit --omit=dev`: **PASS**, 0 vulnerabilities.
- Physical webcam, iPhone, Android phone, real front-camera transform signs, physical WebGL/mobile GPU, thermal performance and physical portrait/landscape behavior: **not tested**. Automated fake-camera/model startup verifies the browser inference runtime initializes; it does not claim a detected face, real-camera compatibility or phone performance. Complete [docs/TESTING.md](docs/TESTING.md) on target hardware.

## Outstanding work

- Complete the explicit physical webcam/laptop/desktop checklist in [docs/TESTING.md](docs/TESTING.md), including checking roll and pitch signs before head-driven racing and comparing actual FPS/frame pacing before and after the adaptive quality changes.
- Deploy the generated `dist/` folder to an HTTPS static host; physically test Android front-camera Chrome and iPhone Safari from their own browser tabs. Measure real mobile game/vision FPS and thermal performance.
- Vite production warning: the Three.js chunk is 518.22 kB minified (just above its advisory size target; 132.37 kB gzipped). Build succeeds.

## Local test session

- Development server is running at http://127.0.0.1:5189/ for physical webcam testing. Grant camera permission, choose the webcam, calibrate, then verify roll/pitch direction before racing. Use keyboard/gamepad or touch if camera access is unavailable.
- For phone camera testing, deploy `dist/` to HTTPS and open the deployment directly in the phone's browser. Ordinary HTTP over a LAN address is not a secure camera origin.

## Exact next steps

Follow the physical-device checklist in [docs/TESTING.md](docs/TESTING.md), record actual hardware/browser/results, and keep untested camera signs, mobile FPS, and thermals marked unverified until measured. For subsequent development sessions, start with `npm ci`, then `npm run dev`, `npm test`, `npm run build`, and `npm audit`.
