# 05 — WebAssembly Performance, `cv.Mat` Memory Management, and Web Workers

> Audience: every agent that writes OpenCV code. The rules in §3 are mandatory.

## 1. Why OpenCV.js is fast: WebAssembly in one page

From webassembly.org and MDN ("WebAssembly concepts"):
- WebAssembly (Wasm) is "a low-level assembly-like language with a compact binary format that runs with near-native performance." It is "an effective compilation target for source languages like C, C++, Rust."
- It runs in "a safe, sandboxed execution environment" and enforces "the browser's same-origin and permissions policies."
- Key concepts: **Module** (compiled, stateless code), **Memory** (a resizable `ArrayBuffer` holding the program's linear memory), **Table**, and **Instance** (Module + Memory + imports).
- **Emscripten** is "more than a compiler — it is a full toolchain that emulates a collection of platform APIs the C/C++ code may call," which is how OpenCV's C++ runs unmodified.
- "By itself, WebAssembly cannot currently directly access the DOM; it can only call JavaScript."

What this means for OpenCV.js specifically:
1. **The pixel loops are compiled C++**, not interpreted or JIT'd JS. Typed, ahead-of-time-compiled, with predictable performance (no JIT warm-up or deopt surprises). OpenCV's algorithms (ORB, MOG2, morphology) run slower than native OpenCV but far faster than equivalent hand-written JS. The exact ratio depends on the browser and CPU, so measure it with the budget in §5. The optional `--simd` build adds 128-bit SIMD.
2. **Zero-copy views:** a `cv.Mat`'s pixels live inside the Wasm linear memory. `mat.data` is a `Uint8Array` **view** on that memory, so `mat.data.set(imageData.data)` is one `memcpy`-like copy, with no per-pixel JS.
3. **Compilation cost is paid once.** The browser compiles the ~8 MB module at startup (streaming compilation if served as `application/wasm`, see doc 07). After that, calls are cheap. Do the compile **in the worker**, so even that doesn't block the UI.

## 2. The Emscripten heap and why JS garbage collection doesn't help

- Every `cv.Mat` (and `MatVector`, `KeyPointVector`, `ORB`, `CLAHE`, `BackgroundSubtractorMOG2`, …) is a **C++ object allocated in the Wasm heap**. The JS object you hold is a small handle (an Embind wrapper) pointing to it.
- The JS garbage collector can see the handle but **not** the C++ allocation behind it. When the handle becomes unreachable, the C++ memory is **not freed**. Per Embind's memory-management docs, C++ objects must be released explicitly with `.delete()`. The OpenCV.js tutorial repeats: "You have to call delete method of cv.Mat to free memory allocated in Emscripten's heap."
- The OpenCV.js build starts at **128 MiB** and can grow to **1 GiB** (`TOTAL_MEMORY=128MB`, `WASM_MEM_MAX=1GB`, `ALLOW_MEMORY_GROWTH=1`, verified in `modules/js/CMakeLists.txt` at 4.13.0).

### 2.1 Leak arithmetic for a video loop (why per-frame leaks are fatal)
A 640×480 RGBA frame is 1.2 MB. Leaking **one** temporary RGBA Mat per frame at 10 fps:
- 1.2 MB × 10 fps = 12 MB/s → the 1 GiB cap is hit in **~85 seconds**.
- At 30 fps with three leaked temporaries, it takes **under 10 seconds**.

Symptoms, in order: growing tab memory, then stutter as the heap grows (growth reallocates the `ArrayBuffer`, which also **detaches every existing `mat.data` view**), then `abort(OOM)` / "Cannot enlarge memory arrays" / "RuntimeError: memory access out of bounds," then a dead worker or a frozen page. Wasm memory **never shrinks**, so even after you fix the leak the tab keeps its high-water mark until the worker is terminated.

## 3. Mandatory memory rules

1. **Allocate per-session buffers once, reuse per frame.** Create `frame`, `gray`, `small`, `fg`, kernels, and the MOG2 instance at session start, and pass them as `dst` every frame. Delete them at session end.
2. **Every `new cv.X(...)` and every function that *returns* a Mat or vector gets a matching `.delete()`.** That includes:
   - `contours.get(i)`, `vec.get(i)` on `MatVector`/`DMatchVectorVector` (both return new wrappers),
   - `mat.roi(rect)` (a view, but still a C++ `Mat` header),
   - `cv.findHomography(...)`, `cv.getPerspectiveTransform(...)`, `cv.getStructuringElement(...)`, `cv.matFromArray(...)`, `cv.matFromImageData(...)`, `mat.clone()`.
3. **No delete needed** for value types: `cv.Size`, `cv.Point`, `cv.Scalar`, `cv.Rect`, the result of `cv.moments()`, `cv.minMaxLoc()`, `cv.mean()`, and `DMatch`/`KeyPoint` objects read from vectors.
4. **Use `try … finally`** so an exception doesn't skip the deletes. A scope helper makes this mechanical:

```js
// mat-scope.js
export function withScope(fn) {
  const owned = [];
  const track = (o) => (owned.push(o), o);
  try { return fn(track); }
  finally { for (let i = owned.length - 1; i >= 0; i--) { try { owned[i].delete(); } catch {} } }
}
// usage
const ratio = withScope((t) => {
  const zone = t(cv.Mat.zeros(H, W, cv.CV_8UC1));
  const both = t(new cv.Mat());
  cv.bitwise_and(bin, zone, both);
  return cv.countNonZero(both) / Math.max(cv.countNonZero(zone), 1); // return plain numbers, not Mats
});
```
5. **Never keep a `mat.data` view across calls that may allocate.** Heap growth detaches it. Copy out what you need (`Float32Array.from(...)` / `slice()`), or re-read `mat.data` after the call.
6. **Add a leak tripwire in development.** Log the Wasm heap size every N frames (`cv.HEAP8.length` when the build exports it; otherwise watch the worker's memory in DevTools → Memory or Chrome's Task Manager), and fail a dev assertion if it grows during steady-state processing. A healthy loop's heap size is flat after warm-up.

## 4. Running OpenCV in a Web Worker (so the page never freezes)

### 4.1 Why
The main thread runs layout, paint, input, and your UI. ORB on a 1600 px image or a seek-and-process loop over a video takes hundreds of ms to seconds. If that runs on the main thread, buttons stop responding and Chrome may show "Page unresponsive." Per MDN, a worker "can perform tasks without interfering with the user interface."

### 4.2 Architecture
```
main thread (UI)                                   cv-worker.js (classic dedicated worker)
──────────────────                                 ─────────────────────────────────────────
new Worker('/js/cv-worker.js')                     importScripts('/vendor/opencv/4.13.0/opencv.js', '/js/cv-loader.js')
await rpc('init') ──────────────────────────────►  waitForOpenCV() → postMessage({type:'ready'})
rpc('align', {std: ImageBitmap, aud: ImageBitmap}, [std, aud])  ─► OffscreenCanvas → ImageData → cv.Mat …
◄────────── {H, inliers, zoneResults, overlay: ImageBitmap} (overlay transferred)
rpc('mog2:start', {w,h}) / rpc('mog2:frame', {t, bmp}, [bmp]) / rpc('mog2:end')
worker.terminate()  ← the "panic button": frees the ENTIRE Wasm heap instantly
```
- Use a **classic** worker (`new Worker(url)`), because the OpenCV UMD bundle is loaded with `importScripts`, and MDN notes that `importScripts()` is not available in module workers.
- **Transfer, don't copy:** `postMessage(msg, [bitmap])` or `[imageData.data.buffer]`. Transferable objects move "with a zero-copy operation"; the sender's copy becomes unusable.
- Workers have no DOM, so: no `cv.imread`/`cv.imshow`/`cv.VideoCapture`, no `document.createElement('canvas')`. Use `OffscreenCanvas` + `getImageData` in, and `ImageData` or `OffscreenCanvas.transferToImageBitmap()` out.
- Build a tiny **request/response RPC** (an incrementing `id`, a `Map` of pending promises, a **timeout per request**, and `worker.onerror` + `onmessageerror` rejecting everything pending). This is what makes "stuck worker" detectable (doc 08).

### 4.3 Back-pressure (critical for video)
Never post frames faster than the worker finishes them. For uploaded video, `await` each frame's reply before seeking to the next. For webcam, keep a `busy` flag and **drop** frames while busy. An unbounded queue of 1 MB frames is a memory leak even if every Mat is deleted.

### 4.4 Worker lifecycle
- Create one worker at app start (or lazily on first tool use) and initialize OpenCV once. Initialization takes a few seconds on mid-range phones.
- **Restart strategy:** if a request times out (e.g. 20 s for alignment, 2 s per frame), call `worker.terminate()`, create a new worker, re-init, and show "Processing engine restarted." This also reclaims leaked Wasm memory, because the heap belongs to the worker.
- Optional: after N heavy jobs, proactively recycle the worker to drop the heap's high-water mark.

## 5. Performance budget (starting targets; measure on a mid-range laptop and phone)

| Task | Working size | Target |
|------|--------------|--------|
| OpenCV init (cached) | — | < 1.5 s laptop, < 4 s phone |
| 5S audit end-to-end (ORB 1500 + RANSAC + warp + diff + zones) | 1280–1600 px | < 1.5 s laptop |
| MOG2 frame (apply + morph + contours) | 400 × 300 | < 15 ms → 10 fps processing easily |
| Uploaded 2-min clip at 10 fps sampling | 400 × 300 | < 60 s (seek time dominates) |

## Sources

- WebAssembly home — https://webassembly.org/
- MDN, WebAssembly concepts — https://developer.mozilla.org/en-US/docs/WebAssembly/Guides/Concepts
- MDN, WebAssembly (overview) — https://developer.mozilla.org/en-US/docs/WebAssembly
- MDN, `WebAssembly.instantiateStreaming()` — https://developer.mozilla.org/en-US/docs/WebAssembly/Reference/JavaScript_interface/instantiateStreaming_static
- Emscripten, Embind memory management — https://emscripten.org/docs/porting/connecting_cpp_and_javascript/embind.html#memory-management
- OpenCV.js, Using OpenCV.js (delete note) — https://docs.opencv.org/4.13.0/d0/d84/tutorial_js_usage.html
- OpenCV `modules/js/CMakeLists.txt` @4.13.0 (heap flags) — https://github.com/opencv/opencv/blob/4.13.0/modules/js/CMakeLists.txt
- MDN, Using Web Workers — https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Using_web_workers
- MDN, Transferable objects — https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Transferable_objects
- MDN, OffscreenCanvas — https://developer.mozilla.org/en-US/docs/Web/API/OffscreenCanvas
