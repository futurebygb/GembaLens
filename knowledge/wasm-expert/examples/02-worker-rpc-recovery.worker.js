/* Classic CV worker for example 02 (see 02-worker-rpc-recovery.html).
 * Messages: {id, type, payload} → {id, ok, result|error}
 *   init           → load OpenCV (thenable-safe), reply with build info
 *   mean           → payload.bitmap (transferred ImageBitmap) → OffscreenCanvas → Mat → mean gray
 *   naive-await-cv → the BUG on purpose: `await self.cv` on the thenable Module spins forever
 *                    (unless the safe loader already deleted cv.then, then it settles)
 */
self.OPENCV_WASM_URL = '/vendor/opencv/opencv.wasm'; // must be explicit in a worker (resolves vs worker URL otherwise)
importScripts('/vendor/opencv/opencv.js');

let cv = null;
function waitForOpenCV(timeoutMs = 30000) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('OpenCV init timeout')), timeoutMs);
    const done = (m) => {
      clearTimeout(t);
      if (typeof m.then === 'function' && !(m instanceof Promise)) delete m.then; // defuse the thenable
      resolve({ cv: m });                                                          // never resolve with the module itself
    };
    const c = self.cv;
    if (!c) return reject(new Error('opencv.js not loaded'));
    if (c instanceof Promise) c.then(done, reject);
    else if (typeof c.Mat === 'function') done(c);
    else if (typeof c.then === 'function') c.then(done);
    else c.onRuntimeInitialized = () => done(c);
  });
}

self.onmessage = async ({ data: { id, type, payload } }) => {
  try {
    if (type === 'init') {
      ({ cv } = await waitForOpenCV());
      postMessage({ id, ok: true, result: { hasMat: typeof cv.Mat === 'function', heapMB: cv.HEAP8.length / 1048576 } });
    } else if (type === 'mean') {
      const { bitmap } = payload;
      const oc = new OffscreenCanvas(bitmap.width, bitmap.height);
      const ctx = oc.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(bitmap, 0, 0); bitmap.close();
      const src = cv.matFromImageData(ctx.getImageData(0, 0, oc.width, oc.height));
      const gray = new cv.Mat();
      try { cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY); postMessage({ id, ok: true, result: { meanGray: Math.round(cv.mean(gray)[0]) } }); }
      finally { src.delete(); gray.delete(); }
    } else if (type === 'naive-await-cv') {
      const m = await self.cv;                       // ← never settles: Module.then calls back with Module, a thenable, forever
      postMessage({ id, ok: true, result: 'settled: ' + typeof m.Mat }); // only reachable once cv.then was deleted
    }
  } catch (e) { postMessage({ id, ok: false, error: String(e) }); }
};
