# Knowledge: wasm-expert

Scope: webassembly.org + MDN: modules, memory, streaming instantiation, application/wasm, Web Workers, transferables, OffscreenCanvas/ImageBitmap.

**Read every file here before answering** (the agent file `.claude/agents/wasm-expert.md` says so). Notes quote official sources and link them. Examples were run and verified in this repo on 2026-11-30.

## docs/
- [`01-webassembly-modules-and-memory.md`](docs/01-webassembly-modules-and-memory.md): WebAssembly: what it is, modules, instances, memory (sources: developer.mozilla.org, webassembly.org)
- [`02-streaming-instantiation-and-mime.md`](docs/02-streaming-instantiation-and-mime.md): Streaming instantiation and the application/wasm MIME type (sources: <site, developer.mozilla.org)
- [`03-opencv-loading.md`](docs/03-opencv-loading.md): Loading the split prebuilt OpenCV.js in a worker (D4), safely (sources: developer.mozilla.org, docs.opencv.org)
- [`04-workers-transfer-offscreencanvas.md`](docs/04-workers-transfer-offscreencanvas.md): Web Workers, transferables, OffscreenCanvas, ImageBitmap (sources: developer.mozilla.org)

## examples/
- `01-streaming-mime-and-memory.html`: browser example (`node tools/run-knowledge-examples.cjs`)
- `02-worker-rpc-recovery.html`: browser example (`node tools/run-knowledge-examples.cjs`)
- `02-worker-rpc-recovery.worker.js`: supporting file
- `README.md`: what each example shows and its verified result
- `add.wasm`: supporting file
