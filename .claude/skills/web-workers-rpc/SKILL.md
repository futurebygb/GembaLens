---
name: web-workers-rpc
description: 'Run OpenCV in a classic Web Worker with a request/response RPC: transferables, OffscreenCanvas, timeouts, back-pressure, terminate-and-restart recovery.'
when_to_use: Use when building or calling the CV worker, defining message contracts, or handling stuck/crashed workers.
user-invocable: false
metadata:
  skill-id: S14
  owner: wasm-expert
  shared-with:
  - opencvjs-expert
  - frontend-web-engineer
  - qa-test-engineer
  source: docs/expert-roster.md
---

# Web Workers and RPC (docs/05 §4)

- `new Worker('/js/worker/cv-worker.js')` **classic** (no `type:'module'`). Load with `importScripts('/vendor/opencv/<v>/opencv.js', '/js/worker/cv-loader.js')`.
- RPC envelope: `{id, type, payload}` → `{id, ok, result | error}`. Main side: `Map<id, {resolve, reject, timer}>`. Per-type timeouts (init 30 s, align 20 s, frame 2 s). `onerror`/`onmessageerror` reject all pending requests.
- Contract (owned by wasm-expert, implemented with opencvjs-expert): `init`, `5s:align`, `5s:compare`, `track:start{w,h,mog2}`, `track:frame{t,bitmap}`, `track:end` → `{points, stats, heatmap}`, `diag`.
- **Transfer, don't copy:** `postMessage(msg, [bitmap])`. Worker: `OffscreenCanvas` → `drawImage` → `bitmap.close()` → `getImageData` → `frame.data.set(...)`. Return overlays as `ImageBitmap` (transferred) or compact arrays.
- **Back-pressure:** upload video awaits each frame's reply; webcam drops frames while busy. Never queue.
- **Recovery:** on timeout or crash, `terminate()` → new worker → re-init → toast "Processing engine restarted". This also frees the whole Wasm heap. Optionally recycle the worker after each video session.
- No DOM in the worker: no imread/imshow/VideoCapture/document.
