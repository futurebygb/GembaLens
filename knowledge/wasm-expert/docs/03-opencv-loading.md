# Loading the split prebuilt OpenCV.js in a worker (D4), safely

Sources: [Using OpenCV.js (4.13.0)](https://docs.opencv.org/4.13.0/d0/d84/tutorial_js_usage.html), [MDN, Using Web Workers: importScripts](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Using_web_workers#importing_scripts_and_libraries), and the observed behaviour of the prebuilt build (`@techstark/opencv-js@4.12.0-release.1`), verified by the examples in this folder.

## The facts
1. The official tutorial waits with `Module.onRuntimeInitialized` and unwraps "the promise-typed cv object" with `cv = (cv instanceof Promise) ? await cv : cv;`.
2. In the 4.x prebuilt build, `cv` is **not** a Promise. It is the Emscripten Module with `Module.then = function (func) { … func(Module) …; return Module; }`. Awaiting it, returning it from an async function, or `resolve(cv)` re-enters `then` forever. The thread spins in microtasks and never answers messages. **Proven:** `../examples/02-worker-rpc-recovery.html` hangs a fresh worker this way, and the RPC timeout recovers it.
3. The UMD wrapper declares `var Module` inside its own function scope, so a **global** `Module = { locateFile, onRuntimeInitialized }` is ignored in this build.
4. With the D4 split, the glue resolves the wasm path via `scriptDirectory`. **In a worker `scriptDirectory` is the worker script's URL**, not the URL of `opencv.js`. A worker at `/js/worker/cv-worker.js` therefore requests `/js/worker/opencv.wasm` (404) and init fails. **Fix:** `tools/split-opencv.py` (docs/02 §2.4) patches the glue to honour `self.OPENCV_WASM_URL`.
5. `importScripts()` "is not available in module workers" ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Using_web_workers)), so the CV worker is a **classic** worker.

## The loader (use exactly this pattern)
```js
// cv-worker.js (classic worker)
self.OPENCV_WASM_URL = '/vendor/opencv/4.13.0/opencv.wasm';   // before importScripts
importScripts('/vendor/opencv/4.13.0/opencv.js');

function waitForOpenCV(timeoutMs = 30000) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('OpenCV init timeout')), timeoutMs);
    const done = (m) => {
      clearTimeout(t);
      if (typeof m.then === 'function' && !(m instanceof Promise)) delete m.then; // defuse the thenable
      resolve({ cv: m });                                                          // wrap: never resolve(m)
    };
    const c = self.cv;
    if (!c) return reject(new Error('opencv.js not loaded'));
    if (c instanceof Promise) c.then(done, reject);          // newer MODULARIZE builds
    else if (typeof c.Mat === 'function') done(c);           // already initialized
    else if (typeof c.then === 'function') c.then(done);     // 4.x thenable Module
    else c.onRuntimeInitialized = () => done(c);
  });
}
```
After `delete m.then`, even a naive `await self.cv` settles (proven in example 02, step 2).

## Symptoms → cause
| Console / behaviour | Cause |
|---|---|
| "Loading OpenCV…" forever, no errors, worker unresponsive | Thenable awaited (fact 2) |
| `wasm streaming compile failed: … HTTP status code is not ok` then `BufferSource argument is empty` | Wasm URL wrong (fact 4) or file missing |
| `wasm streaming compile failed` then `falling back to ArrayBuffer instantiation` and it works | Wrong MIME type, so slower startup (doc 02) |
| `CompileError … wasm-unsafe-eval` / CSP violation | CSP lacks `'wasm-unsafe-eval'` |
