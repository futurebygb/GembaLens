# 02 — OpenCV.js: What It Is, Which Build, How to Load It, How to Know It Is Ready

> Audience: the agent who writes the OpenCV loader and the Web Worker bootstrap.

## 1. What OpenCV.js is

- OpenCV.js is a JavaScript binding for a **selected subset** of OpenCV functions. It is produced by compiling OpenCV's C++ code with **Emscripten** to **WebAssembly**, and exposing it to JS through **Embind**.
- "Selected subset" matters. A function exists in the browser only if it is in the build's whitelist, `platforms/js/opencv_js.config.py`. If it is not in the whitelist, `cv.someFunction` is `undefined`.

### 1.1 Verified: every function Gemba Lens needs is in the 4.13.0 whitelist

I checked `opencv_js.config.py` at tag `4.13.0` directly:

| Need | Whitelisted symbol(s) | Module |
|------|-----------------------|--------|
| Color conversion | `cvtColor` | imgproc |
| Lighting normalization | `createCLAHE`, class `CLAHE` (`apply`, `setClipLimit`, `setTilesGridSize`, …), `equalizeHist`, `split`, `merge`, `mean`, `meanStdDev`, `normalize` | imgproc / core |
| Smoothing | `GaussianBlur`, `medianBlur` | imgproc |
| Feature detection | class `ORB` (`create`, `setMaxFeatures`, …), `AKAZE`, `BRISK`, base `Feature2D.detectAndCompute` | features2d |
| Matching | `BFMatcher` (`create`), `DescriptorMatcher.match` / `knnMatch` / `radiusMatch`, `drawMatches` | features2d |
| Homography | `findHomography`, `perspectiveTransform`, `getPerspectiveTransform`, `warpPerspective`, `findTransformECC` | calib3d / imgproc / video |
| Differencing | `absdiff`, `threshold`, `countNonZero`, `bitwise_and/or/not` | core / imgproc |
| Morphology | `morphologyEx`, `getStructuringElement`, `erode`, `dilate` | imgproc |
| Contours | `findContours`, `contourArea`, `boundingRect`, `drawContours`, `moments` | imgproc |
| Zone masks and drawing | `fillPoly`, `polylines`, `rectangle`, `circle`, `line` | imgproc |
| Out-of-place search | `matchTemplate`, `minMaxLoc` | imgproc / core |
| Background subtraction | `BackgroundSubtractorMOG2` (constructor + `apply`), `BackgroundSubtractor.getBackgroundImage` | video |
| Heatmap | `applyColorMap`, `GaussianBlur`, `normalize` | imgproc / core |
| Downscale | `resize`, `pyrDown` | imgproc |

Not in the whitelist (do **not** plan on them): `estimateAffinePartial2D`, and the legacy `Tracker` API (commented out, see OpenCV issue #21070). `TrackerMIL` exists, but our design does not need a tracker. Centroid-per-frame plus nearest-blob association is enough.

`cv.imread`, `cv.imshow`, `cv.VideoCapture`, `cv.matFromArray`, and `cv.matFromImageData` are **JS helpers** added by OpenCV's `helpers.js`, not C++ functions. **`imread`, `imshow`, and `VideoCapture` use `document` and `HTMLCanvasElement`, so they cannot be used inside a Web Worker.** In the worker, use `cv.matFromImageData(imageData)` or `mat.data.set(imageData.data)` (see `05-webassembly-memory-and-workers.md`).

## 2. Which build to ship

> **Decision D4 (README):** ship the **prebuilt** build **split** into `opencv.js` + `opencv.wasm`, using the recipe in §2.4. Sections 2.2–2.3 (custom emsdk build) are kept for reference only and are **not** the chosen path.

| Option | What you get | Verdict |
|--------|-------------|---------|
| **Prebuilt `opencv.js` from docs.opencv.org/4.13.0/opencv.js** or the release `opencv-4.13.0-docs.zip` | Single file: JS glue plus WASM embedded as **base64**. | Works, but it is **over Netlify's 10 MB guidance** (see below). |
| **npm `@techstark/opencv-js`** (community repackaging; latest `5.0.0-release.1`, 4.x line up to `4.12.0-release.1`) | Same single-file build, with TypeScript types. | Fine for local dev. Same size problem. |
| **Prebuilt, split by us** (§2.4) | `opencv.js` (225 KB glue) + `opencv.wasm` (7.99 MB). Identical code to the prebuilt build. | **✅ Chosen (D4).** |
| Custom build with `build_js.py --disable_single_file --config <our whitelist>` | `opencv.js` + `opencv_js.wasm`, only the modules we need. | Not chosen (needs an emsdk toolchain). |

### 2.1 Measured sizes (prebuilt single-file build)

I downloaded `@techstark/opencv-js@4.12.0-release.1` (a 4.13 binary could not be downloaded from this environment; 4.13 is expected to be similar) and measured it:

| Piece | Bytes | Note |
|-------|-------|------|
| `opencv.js` (single file) | **10,872,779** (~10.4 MiB) | Over Netlify's "files over 10 MB are not well-supported" guidance. |
| …of which base64-encoded WASM | 10,647,536 | Base64 adds ~33%. |
| …decoded WASM binary | **7,985,650** (~7.6 MiB) | What `--disable_single_file` would emit as `.wasm`. |
| …JS glue | 225,243 | |
| `opencv.js` gzip -9 | 3,523,132 | Over-the-wire size if the CDN compresses. |
| `.wasm` gzip -9 | 2,456,902 | |
| Runtime heap (from the build) | 128 MiB initial (`TOTAL_MEMORY=128MB`), grows to max **1 GiB** (`WASM_MEM_MAX=1GB`, `ALLOW_MEMORY_GROWTH=1`) | Leaks eventually hit the 1 GiB ceiling, see doc 05. |

### 2.2 (Reference only, not chosen) Custom build commands (from the official "Build OpenCV.js" tutorial and `build_js.py` at 4.13.0)

```bash
# Inside an activated emsdk environment (Docker image emscripten/emsdk is easiest)
git clone --branch 4.13.0 --depth 1 https://github.com/opencv/opencv.git
emcmake python ./opencv/platforms/js/build_js.py build_js \
  --build_wasm \
  --disable_single_file \
  --config ./gembalens_opencv_js.config.py \
  --cmake_option="-DCMAKE_CXX_STANDARD=17"
# Output: build_js/bin/opencv.js + build_js/bin/opencv_js.wasm
```

- `--disable_single_file`: "Do not merge JavaScript and WebAssembly into one single file." The official docs say this "will reduce total size by writing the WebAssembly code to a dedicated .wasm file which the generated JavaScript file will automatically load."
- `--config`: "Specify configuration file with own list of exported into JS functions." Start from the upstream `opencv_js.config.py` and drop `dnn`, `objdetect`, and `photo` from `makeWhiteList([...])`. Keep `core`, `imgproc`, `video`, `features2d`, and `calib3d`.
- The docs note that Embind requires C++17 or later since Emscripten 4.0.20, hence the `CMAKE_CXX_STANDARD=17` option.
- `--simd` and `--threads` exist, but the docs call SIMD "experimental." Threads need `SharedArrayBuffer`, which requires cross-origin isolation headers (COOP/COEP). **Recommendation: ship the plain WASM build first.** Treat SIMD as an optional later optimization behind `wasm-feature-detect`. The official `--build_loader` option generates a `loader.js` that picks wasm/simd/threads builds automatically.
- (Custom path only.) Commit the built artifacts so the Netlify deploy stays a pure static upload.

### 2.4 ✅ Chosen: split the prebuilt single-file build (D4)

The prebuilt glue contains `var wasmBinaryFile="data:application/octet-stream;base64,…"` followed by `if(!isDataURI(wasmBinaryFile)){wasmBinaryFile=locateFile(wasmBinaryFile)}`. If the data URI is replaced with a file name, Emscripten resolves it **relative to the script's own URL** (`scriptDirectory`; in a worker that is the script's location) and fetches it, with streaming compilation when the MIME type is `application/wasm`.

One-off script (commit it as `tools/split-opencv.py`, run it whenever the vendored OpenCV version changes):
```python
#!/usr/bin/env python3
# usage: python3 -I tools/split-opencv.py opencv.js public/vendor/opencv/<version>/
import re, base64, sys, pathlib, hashlib
src, out = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2]); out.mkdir(parents=True, exist_ok=True)
s = src.read_bytes()
m = re.search(rb'var wasmBinaryFile="(data:application/octet-stream;base64,([A-Za-z0-9+/=]+))"', s)
if not m: sys.exit('embedded wasm not found: build layout changed, inspect the file')
wasm = base64.b64decode(m.group(2)); assert wasm[:4] == b'\0asm', 'not a wasm binary'
js = s[:m.start(1)] + b'opencv.wasm' + s[m.end(1):]
# In a Web Worker the glue resolves the wasm relative to the *worker script* URL
# (scriptDirectory = self.location.href), not relative to opencv.js, and this UMD build
# ignores a global Module.locateFile. Let callers set self.OPENCV_WASM_URL instead.
hook = b'if(!isDataURI(wasmBinaryFile)){wasmBinaryFile=locateFile(wasmBinaryFile)}'
if js.count(hook) != 1: sys.exit('locateFile hook not found exactly once: build layout changed')
js = js.replace(hook, b'if(!isDataURI(wasmBinaryFile)){wasmBinaryFile=(typeof self!=="undefined"&&self.OPENCV_WASM_URL)||locateFile(wasmBinaryFile)}')
(out / 'opencv.wasm').write_bytes(wasm)
(out / 'opencv.js').write_bytes(js)
for f in ('opencv.js', 'opencv.wasm'):
    b = (out / f).read_bytes(); print(f, len(b), 'bytes sha256', hashlib.sha256(b).hexdigest())
```

Rules:
- Source: the official `opencv.js` from the OpenCV release (`opencv-<version>-docs.zip`, or `https://docs.opencv.org/<version>/opencv.js`). Record its version and SHA-256 in `public/vendor/opencv/<version>/SOURCE.md`. Use the **same version** for docs and code. 4.13.0 is the target. If its file layout differs from the 4.12 build tested here, the script exits instead of writing a broken pair.
- Keep `opencv.js` and `opencv.wasm` in the same versioned folder. **In the worker, set the wasm URL explicitly before loading:**
  ```js
  self.OPENCV_WASM_URL = '/vendor/opencv/4.13.0/opencv.wasm';
  importScripts('/vendor/opencv/4.13.0/opencv.js');
  ```
  Without it, a worker in another folder (e.g. `/js/worker/`) requests `/js/worker/opencv.wasm`, gets a 404, and initialization fails with "BufferSource argument is empty". This was found by running `knowledge/opencvjs-expert/examples/01-*` (2026-11-30).
- **Verified 2026-11-30** (4.12 prebuilt): the split pair initialized in a Chromium dedicated worker in ~360 ms. Network showed `opencv.wasm` → 200 `application/wasm`. `cv.ORB`, `cv.BackgroundSubtractorMOG2`, `cv.CLAHE`, `cv.findHomography` and `cv.matFromImageData` were all available. Node.js cannot load the split pair from a file path (its `fetch` rejects file paths), so test in a browser (Playwright) rather than Node.

## 3. Loading opencv.js and knowing when it is ready

### 3.1 What the official tutorial says ("Using OpenCV.js", 4.13.0)

- Synchronous: `<script src="opencv.js"></script>`
- Asynchronous: `<script async src="opencv.js" onload="onOpenCvReady();"></script>`
- **`onload` only means the script was downloaded and executed, not that the WASM runtime is initialized.** The tutorial's complete example uses Emscripten's hook:
  ```js
  var Module = {
    onRuntimeInitialized() { document.getElementById('status').innerHTML = 'OpenCV.js is ready.'; }
  };
  ```
  It also unwraps a possibly-Promise `cv`: `cv = (cv instanceof Promise) ? await cv : cv;`
- The tutorial also notes: "You have to call delete method of cv.Mat to free memory allocated in Emscripten's heap."

### 3.2 Pitfall: `cv` can be a *thenable*, and `await` on it can hang forever

In the 4.x single-file build I inspected, the build is `MODULARIZE=1` with `EXPORT_NAME='cv'`, and the runtime defines:

```js
Module["then"] = function(func) {
  if (calledRun) { func(Module) } else { /* chain onRuntimeInitialized */ }
  return Module;
};
```

So `cv` is a non-Promise object that has a `.then`. If you `await cv`, or `return cv` from an `async` function, or `resolve(cv)`, JavaScript's promise-resolution procedure calls `cv.then(resolve)`. That calls `resolve(Module)` with the same thenable, which calls `.then` again, and so on. **The promise never settles and the UI waits forever.** This is one of the "app hangs on Loading OpenCV…" causes in doc 08.

Also in that build, the UMD wrapper does `if (typeof Module === 'undefined') var Module = {}; return cv(Module);` inside a function scope. The `var` is hoisted, so a **global** `var Module = { onRuntimeInitialized }` may be ignored depending on the build. Don't rely on the global `Module` hook. Use the returned `cv` object instead.

### 3.3 Robust loader (works with Promise-style, thenable-style, and already-ready builds)

```js
// cv-loader.js: usable on the main thread AND inside a classic worker
function waitForOpenCV(timeoutMs = 30000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('OpenCV.js init timed out')), timeoutMs);
    const done = (mod) => {
      clearTimeout(timer);
      self.cv = mod;
      if (mod && typeof mod.then === 'function' && !(mod instanceof Promise)) delete mod.then; // defuse the thenable
      resolve({ cv: mod }); // wrap: never resolve with the module itself
    };
    const c = self.cv;
    if (!c) return reject(new Error('opencv.js not loaded (check path / importScripts)'));
    if (c instanceof Promise) c.then(done, reject);              // newer MODULARIZE builds
    else if (typeof c.Mat === 'function') done(c);               // already initialized
    else if (typeof c.then === 'function') c.then(done);         // thenable Module (4.x builds)
    else c.onRuntimeInitialized = () => done(c);                 // plain Module object
  });
}
```

Usage inside the worker:

```js
// cv-worker.js (CLASSIC worker; importScripts is not available in module workers)
importScripts('/vendor/opencv/4.13.0/opencv.js', '/js/cv-loader.js');
let cv;
waitForOpenCV().then(({ cv: m }) => { cv = m; postMessage({ type: 'ready', version: cv.getBuildInformation?.().match(/OpenCV ([\d.]+)/)?.[1] }); })
               .catch((e) => postMessage({ type: 'fatal', message: String(e) }));
```

- With the split build (D4), the main-thread glue looks for `opencv.wasm` next to `opencv.js`, but **inside a worker it looks next to the worker script**. Always set `self.OPENCV_WASM_URL` (see §2.4). In a worker, `locateFile` can be supplied if the path differs. Keep the two files in the same folder.
- Show a determinate UI state: "Downloading OpenCV (≈2.5–3.5 MB compressed)…" → "Initializing…" → "Ready." Surface the timeout as an error with a "Reload" button. Never show an endless spinner.

## 4. Core API patterns the team will use everywhere

```js
const src = cv.matFromImageData(imageData);           // RGBA, CV_8UC4
const gray = new cv.Mat();
cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY);
const kernel = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(5, 5));
cv.morphologyEx(mask, mask, cv.MORPH_OPEN, kernel);
const pts = cv.matFromArray(4, 1, cv.CV_32FC2, [x0,y0, x1,y1, x2,y2, x3,y3]);
// Mats, MatVectors, KeyPointVectors, DMatchVector(Vector)s, ORB, BFMatcher, CLAHE, MOG2 must be .delete()d.
// cv.Size, cv.Point, cv.Scalar, cv.Rect, and the object returned by cv.moments() are plain JS values (no delete).
```

## Sources

- OpenCV.js Tutorials index (4.13.0) — https://docs.opencv.org/4.13.0/d5/d10/tutorial_js_root.html
- Using OpenCV.js (4.13.0) — https://docs.opencv.org/4.13.0/d0/d84/tutorial_js_usage.html
- Build OpenCV.js (4.13.0) — https://docs.opencv.org/4.13.0/d4/da1/tutorial_js_setup.html
- Whitelist at tag 4.13.0 — https://github.com/opencv/opencv/blob/4.13.0/platforms/js/opencv_js.config.py
- Build script at 4.13.0 — https://github.com/opencv/opencv/blob/4.13.0/platforms/js/build_js.py
- Emscripten link flags at 4.13.0 — https://github.com/opencv/opencv/blob/4.13.0/modules/js/CMakeLists.txt
- Emscripten memory management (Embind) — https://emscripten.org/docs/porting/connecting_cpp_and_javascript/embind.html#memory-management
- npm `@techstark/opencv-js` — https://www.npmjs.com/package/@techstark/opencv-js
- Netlify, large files — https://docs.netlify.com/build/configure-builds/troubleshooting-tips/#large-files-or-sites
