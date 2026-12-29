# Third-party notices

HeadDrive builds on the original Turbo Kart Rally browser game and uses the following separately licensed components.

## Turbo Kart Rally

Copyright (c) 2026 BridgeMind. Licensed under MIT. The complete original license and notice are retained in [LICENSE](LICENSE). Upstream repository: https://github.com/bridge-mind/turbo-kart-rally. Original source code, procedural assets, gameplay and physics remain on the `main` branch; see `feature/headdrive-integration` for the HeadDrive modifications.

## MediaPipe Tasks Vision

`@mediapipe/tasks-vision` and the WASM vision runtime are Copyright 2023 Google LLC and licensed under Apache License 2.0. The installed package includes its license in `node_modules/@mediapipe/tasks-vision`; canonical text: https://www.apache.org/licenses/LICENSE-2.0. The package is installed from npm and copied from that package to `public/mediapipe/wasm/` without source changes.

## MediaPipe Face Landmarker task model

`public/models/face_landmarker.task` is downloaded from Google's MediaPipe model-hosting bucket: https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task. Model publisher and upstream documentation: https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker. The model is used locally for face-landmark/orientation estimation; it is not HeadDrive or BridgeMind-authored art. Consult Google's current MediaPipe/model terms and any accompanying model documentation before redistributing the model independently.

## React and Vite

React and React DOM are licensed under MIT: https://github.com/facebook/react/blob/main/LICENSE. Vite is licensed under MIT: https://github.com/vitejs/vite/blob/main/LICENSE. Dependencies and pinned ranges are recorded in `package.json` and `package-lock.json`; their individual licenses are available in the npm packages.

## Three.js

Three.js is licensed under MIT: https://github.com/mrdoob/three.js/blob/dev/LICENSE. The local browser build pins Three.js r170 to preserve compatibility with the original racing game.
