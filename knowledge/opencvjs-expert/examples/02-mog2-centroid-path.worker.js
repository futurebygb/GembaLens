/* Worked example: Spaghetti Diagram tracking in a worker, with leak-free per-frame code.
 *
 * Synthetic overhead clip (320×240): textured floor + sensor noise; a dark "person" blob
 * walks a known route after 30 empty warm-up frames. Pipeline per frame:
 *   frame (preallocated CV_8UC4) → gray → MOG2.apply → threshold 200 (drops shadows=127)
 *   → OPEN 3×3 → CLOSE 7×7 → findContours → largest blob ≥ minArea → moments centroid
 * Then: two-point calibration (ft/px) → path length in feet, compared with the truth.
 * Memory proof: the heap size (cv.HEAP8.length) is identical after warm-up and after the
 * run (zero allocations per frame), while a deliberately leaky loop makes it grow.
 */
self.OPENCV_WASM_URL = '/vendor/opencv/opencv.wasm';
importScripts('/vendor/opencv/opencv.js');

function waitForOpenCV() {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('OpenCV init timeout')), 30000);
    const done = (m) => { clearTimeout(t); if (typeof m.then === 'function' && !(m instanceof Promise)) delete m.then; resolve({ cv: m }); };
    const c = self.cv;
    if (c instanceof Promise) c.then(done, reject);
    else if (typeof c.Mat === 'function') done(c);
    else if (typeof c.then === 'function') c.then(done);
    else c.onRuntimeInitialized = () => done(c);
  });
}

const W = 320, H = 240, WARMUP = 30, STEPS = 150;
const ROUTE = [[40, 200], [160, 200], [160, 60], [280, 60], [280, 200]]; // truth, px
function truthAt(i) { // position along the route at walking-step i (constant speed)
  const segs = []; let total = 0;
  for (let k = 1; k < ROUTE.length; k++) { const L = Math.hypot(ROUTE[k][0] - ROUTE[k - 1][0], ROUTE[k][1] - ROUTE[k - 1][1]); segs.push(L); total += L; }
  let d = (i / (STEPS - 1)) * total;
  for (let k = 0; k < segs.length; k++) {
    if (d <= segs[k] || k === segs.length - 1) { const f = Math.min(d / segs[k], 1); return [ROUTE[k][0] + f * (ROUTE[k + 1][0] - ROUTE[k][0]), ROUTE[k][1] + f * (ROUTE[k + 1][1] - ROUTE[k][1])]; }
    d -= segs[k];
  }
}
let seed = 11; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const floor = new OffscreenCanvas(W, H), fctx = floor.getContext('2d');
fctx.fillStyle = '#9aa0a6'; fctx.fillRect(0, 0, W, H);
for (let i = 0; i < 120; i++) { fctx.fillStyle = `rgb(${120 + rnd() * 60 | 0},${120 + rnd() * 60 | 0},${120 + rnd() * 60 | 0})`; fctx.fillRect(rnd() * W, rnd() * H, 4 + rnd() * 16, 4 + rnd() * 16); }
const oc = new OffscreenCanvas(W, H), ctx = oc.getContext('2d', { willReadFrequently: true });
function renderFrame(person) {
  ctx.drawImage(floor, 0, 0);
  if (person) { ctx.fillStyle = '#20242a'; ctx.beginPath(); ctx.ellipse(person[0], person[1], 9, 12, 0, 0, Math.PI * 2); ctx.fill(); }
  const img = ctx.getImageData(0, 0, W, H);
  for (let i = 0; i < img.data.length; i += 4) { const n = (rnd() - 0.5) * 8; img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n; } // sensor noise
  return img;
}

self.onmessage = async () => {
  const { cv } = await waitForOpenCV();
  // ---- session-scoped allocations (created once, deleted once) ----
  const frame = new cv.Mat(H, W, cv.CV_8UC4), gray = new cv.Mat(), fg = new cv.Mat(), hier = new cv.Mat();
  const k3 = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(3, 3));
  const k7 = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(7, 7));
  const mog2 = new cv.BackgroundSubtractorMOG2(500, 16, true);
  const contours = new cv.MatVector();
  const minArea = 0.003 * W * H;
  try {
    const track = (img) => {
      frame.data.set(img.data);
      cv.cvtColor(frame, gray, cv.COLOR_RGBA2GRAY);
      mog2.apply(gray, fg);
      cv.threshold(fg, fg, 200, 255, cv.THRESH_BINARY);
      cv.morphologyEx(fg, fg, cv.MORPH_OPEN, k3);
      cv.morphologyEx(fg, fg, cv.MORPH_CLOSE, k7);
      cv.findContours(fg, contours, hier, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
      let best = null, bestArea = minArea;
      for (let i = 0; i < contours.size(); i++) {
        const c = contours.get(i);
        const a = cv.contourArea(c);
        if (a > bestArea) { const m = cv.moments(c, false); if (m.m00 > 0) { best = [m.m10 / m.m00, m.m01 / m.m00]; bestArea = a; } }
        c.delete();                                     // every get(i) is a new Mat
      }
      return best;
    };
    for (let i = 0; i < WARMUP; i++) track(renderFrame(null));   // learn the empty floor
    const heapAfterWarmup = cv.HEAP8.length;
    const pts = [], errs = [];
    for (let i = 0; i < STEPS; i++) {
      const truth = truthAt(i), p = track(renderFrame(truth));
      if (p) { pts.push(p); errs.push(Math.hypot(p[0] - truth[0], p[1] - truth[1])); }
    }
    const heapAfterRun = cv.HEAP8.length;

    // Two-point calibration: two floor marks 200 px apart are known to be 20 ft apart.
    const ftPerPx = 20 / Math.hypot(260 - 60, 0);
    // Path cleaning: dead-band 0.25 ft between kept points, then sum.
    let dist = 0, last = pts[0];
    for (const p of pts.slice(1)) { const d = Math.hypot(p[0] - last[0], p[1] - last[1]) * ftPerPx; if (d >= 0.25) { dist += d; last = p; } }
    let truthPx = 0; for (let k = 1; k < ROUTE.length; k++) truthPx += Math.hypot(ROUTE[k][0] - ROUTE[k - 1][0], ROUTE[k][1] - ROUTE[k - 1][1]);
    const truthFt = truthPx * ftPerPx;

    // Counter-example: a leaky loop (new Mat per frame, never deleted) grows the heap.
    const before = cv.HEAP8.length; const leaked = [];
    for (let i = 0; i < 200; i++) leaked.push(new cv.Mat(H * 4, W * 4, cv.CV_8UC4)); // ~1.2 MB each
    const leakyGrowthMB = (cv.HEAP8.length - before) / 1048576;
    leaked.forEach((m) => m.delete());

    const meanErr = errs.reduce((s, e) => s + e, 0) / errs.length;
    const distErrPct = Math.abs(dist - truthFt) / truthFt * 100;
    const ok = pts.length >= STEPS * 0.95 && meanErr < 2 && distErrPct < 5 && heapAfterRun === heapAfterWarmup && leakyGrowthMB > 50;
    postMessage({ ok, details: { tracked: `${pts.length}/${STEPS}`, meanCentroidErrPx: +meanErr.toFixed(2), ftPerPx, distanceFt: +dist.toFixed(1), truthFt: +truthFt.toFixed(1), distErrPct: +distErrPct.toFixed(2), heapFlat: heapAfterRun === heapAfterWarmup, heapMB: heapAfterRun / 1048576, leakyLoopHeapGrowthMB: Math.round(leakyGrowthMB) } });
  } catch (e) {
    postMessage({ ok: false, details: String(e) });
  } finally {
    [frame, gray, fg, hier, k3, k7, mog2, contours].forEach((o) => o.delete());
  }
};
