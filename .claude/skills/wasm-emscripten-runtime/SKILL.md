---
name: wasm-emscripten-runtime
description: 'Vendor and load OpenCV.js per D4: split the prebuilt build into opencv.js + opencv.wasm, safe loader avoiding the thenable-cv hang, streaming compile, heap limits.'
when_to_use: Use when vendoring/upgrading OpenCV.js, writing the loader, or debugging 'Loading OpenCV…' hangs or wasm MIME warnings.
user-invocable: false
metadata:
  skill-id: S13
  owner: wasm-expert
  shared-with:
  - opencvjs-expert
  - netlify-release-engineer
  source: docs/expert-roster.md
---

# WebAssembly / Emscripten runtime (docs/02 §2.4, §3)

- **D4:** download the official prebuilt `opencv.js` (target 4.13.0) and run `python3 -I tools/split-opencv.py opencv.js public/vendor/opencv/4.13.0/`. It replaces the base64 `wasmBinaryFile` data URI with `opencv.wasm`, writes both files, and prints SHA-256s. Record the version + hashes in `public/vendor/opencv/<version>/SOURCE.md`. If the layout changed, the script exits. Never hand-edit the output.
- Expected (4.12 measurement): `opencv.js` ≈ 225 KB, `opencv.wasm` ≈ 7.99 MB (< Netlify's 10 MB guidance), ~2.5 MB gzipped.
- **In a worker, set `self.OPENCV_WASM_URL = '/vendor/opencv/<v>/opencv.wasm'` before `importScripts`.** The glue resolves the wasm relative to the *worker script's* URL (not opencv.js), and this build ignores a global `Module.locateFile`. The split script patches the glue to honour `OPENCV_WASM_URL`. A wrong URL → 404 → "BufferSource argument is empty" → OpenCV never ready. Serve the wasm as `application/wasm` for streaming compile.
- **Thenable trap:** 4.x `cv` has `then()` returning itself, so `await cv` / `resolve(cv)` / returning it from an async function hangs forever. Use `waitForOpenCV()` (docs/02 §3.3): handle Promise / ready / thenable / plain cases, `delete cv.then`, resolve `{ cv }`, 30 s timeout.
- Don't rely on a global `Module` hook (it may be shadowed in the UMD wrapper).
- Heap: `TOTAL_MEMORY=128MB`, max 1 GiB, growth on.
- Verify in a real browser (Playwright). Node can't load the split pair from a file path.
