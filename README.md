# HeadDrive — head-controlled browser kart racing

This project adapts the original Turbo Kart Rally directly. The original game's procedural graphics, track, kart physics, collisions, AI, items and race loop remain in place; a local MediaPipe face tracker provides continuous head-tilt driving through its existing input boundary.

## Run

From the project directory, run `npm ci` followed by `npm run dev`, then open the local Vite URL (normally `http://localhost:5173`). Head control requires permission for the user's webcam on `localhost` or a production **HTTPS** site. Choose **Head tracking**, allow the camera and complete the neutral calibration; keyboard/gamepad and touch control remain available.

Build and run automated checks with `npm run build`, `npm test` and `npm run test:browser`. See [Installation](docs/INSTALLATION.md), [game evaluation](docs/GAME_EVALUATION.md), [architecture](docs/ARCHITECTURE.md), [hardware test checklist](docs/TESTING.md) and [third-party license notices](THIRD_PARTY_NOTICES.md). Hardware/device compatibility is **not** claimed until manually verified; the automated webcam uses a fake camera.

The upstream Turbo Kart Rally original is preserved on `main`; HeadDrive implementation is on `feature/headdrive-integration`. The original game is MIT © 2026 BridgeMind. Preserve [LICENSE](LICENSE) and [third-party notices](THIRD_PARTY_NOTICES.md) when redistributing.

---

# Original Turbo Kart Rally project documentation (upstream version)

**An original arcade kart racer built with Three.js.** The upstream standalone source generated procedural meshes, track, sound effects and music; the HeadDrive integration additionally bundles React, the local Face Landmarker model/WASM and Three.js.

The whole game was produced by five Claude Opus 5.5 sub-agents working in parallel from a single prompt, without a single follow-up question. The prompt is reproduced below.

<p align="center">
  <a href="https://bridge-mind.github.io/turbo-kart-rally/"><img src="docs/screenshots/title.jpg" alt="Turbo Kart Rally title screen" width="800"></a>
</p>

<p align="center">
  <a href="https://bridge-mind.github.io/turbo-kart-rally/"><strong>▶ Play it in your browser</strong></a>
</p>

## Play

Open **https://bridge-mind.github.io/turbo-kart-rally/** in a desktop browser with WebGL2 (Chrome, Edge, Firefox or Safari). Click or press Enter on the title screen, choose one of eight racers, pick a class (50cc, 100cc or 150cc) and a lap count, then hit RACE!. A keyboard or a gamepad works.

Race seven AI drivers around Palm Cove Circuit. Drift through corners and release for a mini-turbo. Grab item boxes and fire shells, drop bananas, pop mushrooms, or call down lightning on the field.

## The prompt that built this

This is the complete, verbatim prompt given to Claude Code. Nothing else was specified.

> I need you to launch five opus 5.5 sub-agents and help me build a triple A quality game that is a clone of Mario Kart. What I want you to do is I want you to launch these sub-agents, build the game without asking me any questions at all, and use 3JS to build the game. And once you're done, report back to me.

## How it was built

The orchestrating agent wrote an architecture contract first ([ARCHITECTURE.md](ARCHITECTURE.md)), plus the shared config and event bus, then launched five sub-agents that each owned one slice of the codebase. No sub-agent edited another's files. Each one tested its slice in a real browser against stubs, and the game and UI agent then integrated and play-tested the whole thing.

| Agent | Owns | Delivers |
| --- | --- | --- |
| 1 · World | `track.js`, `environment.js`, `track-textures.js` | Procedural circuit, barriers, boost pads, jump ramps, water, sky, scenery, grandstands, lighting |
| 2 · Driving | `kart.js`, `ai.js`, `input.js` | Arcade kart physics, drift and mini-turbo, AI drivers, keyboard and gamepad input |
| 3 · Items and FX | `items.js`, `effects.js` | Item boxes, roulette and eight items, pooled particle effects |
| 4 · Art and camera | `models.js`, `camera.js` | Karts, drivers, item models, portraits, chase camera |
| 5 · Game and UI | `main.js`, `race.js`, `hud.js`, `menu.js`, `audio.js`, `styles.css` | Game loop, race manager, HUD, menus, results, procedural audio and music |

`src/config.js` (roster, physics tuning, items, difficulty, key bindings) and `src/events.js` (the event bus) were written before the sub-agents started.

## Features


## Controls
The original game itself uses original procedural racer characters/art and describes itself as a genre homage. HeadDrive retains that game's attribution and MIT license; it does not add third-party franchise art. The bundled MediaPipe task model and WASM package are separately licensed; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
| Action | Keyboard | Gamepad | Head tracking | Touch |
| --- | --- | --- | --- | --- |
| Accelerate | W or Up | A or right trigger | Tilt down | Hold GO |
| Brake / reverse | S or Down | B or left trigger | Tilt up | Hold BRAKE |
| Steer | A and D, or Left and Right | Left stick | Tilt shoulder left/right | ◀ / ▶ |
| Hop / drift | Space | RB or X | Hold DRIFT button | DRIFT button |
| Use item | E, X or Left Shift | LB or Y | Tap USE ITEM button | USE ITEM button |
| Look back | C | Click either stick | — | — |
| Pause | Esc or P | Start | Tap II | — |
| Mute | M | — | — | — |

Hold drift through a corner. Sparks turn blue, then orange, then purple. Release for a bigger boost the longer you held it. Hold accelerate as the countdown reaches GO for a rocket start.

In head and touch modes, the on-screen **DRIFT** button is held through a corner and released to trigger the earned boost; tap **USE ITEM** to activate your current item.

## Run it locally

Install, start, build and test the HeadDrive Vite application:

```bash
npm ci
npm run dev
npm test
npm run test:browser
npm run build
```

Open the localhost URL printed by Vite. Head tracking requires local camera permission from a secure origin (`localhost` in development or HTTPS in a deployment). The original branch `main` contains the unmodified upstream game, which used a CDN import map; the HeadDrive branch bundles Three.js locally through npm.

## Project layout

```
turbo-kart-rally/
├── DEVELOPMENT_PROGRESS.md   HeadDrive implementation, verification and next steps
├── THIRD_PARTY_NOTICES.md    Upstream MIT and bundled-runtime/model notices
├── playwright.config.ts      Local Chromium end-to-end browser tests
├── public/
│   ├── mediapipe/wasm/       Bundled client-side MediaPipe inference runtime
│   ├── models/               Locally served Face Landmarker task model
│   ├── manifest.webmanifest   Installable-app metadata
│   └── sw.js                 Same-origin shell/assets offline cache
├── src/headdrive/            React UI, camera, Face Landmarker, controls and mapping
├── src/main.tsx              Vite/React entry; boots the preserved original game
├── tests/
│   ├── controls.test.ts      Unit and mocked-camera tests
│   └── browser/              Real-Chromium app and fake-camera integration tests
├── package.json              HeadDrive build, test and development scripts
├── tsconfig.json             Strict TypeScript application/test configuration
├── vite.config.ts            Bundled Three.js and Vitest test-runner configuration
├── index.html            entry page and import map
├── ARCHITECTURE.md       contract the five sub-agents built against
├── src/
│   ├── main.js           renderer, post-processing, state machine, game loop
│   ├── config.js         roster, physics tuning, items, difficulty, key bindings
│   ├── events.js         shared event bus
│   ├── track.js          circuit, surfaces, walls, racing line
│   ├── environment.js    sky, lights, water, terrain, scenery
│   ├── kart.js           kart physics
│   ├── ai.js             AI drivers
│   ├── input.js          keyboard and gamepad
│   ├── items.js          item boxes, roulette, items
│   ├── effects.js        particles and bursts
│   ├── models.js         karts, drivers, item models, portraits
│   ├── camera.js         chase camera
│   ├── race.js           laps, positions, countdown, finish
│   ├── hud.js            in-race HUD and results
│   ├── menu.js           title, character select, pause
│   ├── audio.js          Web Audio sound and music
│   └── styles.css        UI styling
├── dev/                  per-module test harnesses the sub-agents used
└── docs/screenshots/     images used in this README
```

Open `window.__game` in the browser console for debug hooks such as `startRace()`, `toFinalLap()`, `finishPlayer()` and `debug.autopilot = true`.
Open `window.__headdrive` to inspect the shared head/keyboard/touch input adapter during local debugging. Camera privacy and connection diagnostics remain visible in the in-game HeadDrive panel.

## Screenshots

| | |
| --- | --- |
| ![Character select](docs/screenshots/character-select.jpg) | ![Racing](docs/screenshots/race.jpg) |
| ![Items and grandstands](docs/screenshots/items.jpg) | ![Results](docs/screenshots/results.jpg) |

## Disclaimer

Turbo Kart Rally is an original, fan-made homage to the kart-racing genre. It is not affiliated with, endorsed by, or associated with Nintendo. All characters, circuits, names, art, music and code in this repository are original.

## License

[MIT](LICENSE) © 2026 BridgeMind
