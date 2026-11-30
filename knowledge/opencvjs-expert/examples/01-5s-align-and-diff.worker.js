/* Worked example: the 5S Snap pipeline end to end, inside a classic Web Worker.
 *
 * It builds a synthetic "standard" scene with three tools in three zones, then an
 * "audit" photo where tool B is missing, tool C has moved, the camera has shifted
 * (a known homography) and the light is dimmer. It runs:
 *   gray → CLAHE → ORB → BFMatcher.knnMatch + ratio test → findHomography(RANSAC)
 *   → warpPerspective (+ valid mask) → absdiff → threshold → morphology → contours
 *   → per-zone OK / missing / misplaced (matchTemplate) → score
 * and checks the answer against the known truth. Every OpenCV object is deleted.
 * Sources: see ../docs/*.md (OpenCV.js tutorials 4.13.0).
 */
self.OPENCV_WASM_URL = '/vendor/opencv/opencv.wasm'; // worker: wasm URL must be explicit (see wasm-expert docs)
importScripts('/vendor/opencv/opencv.js');

// Thenable-safe readiness (see knowledge/wasm-expert/docs/03-opencv-loading.md).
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

// ---------- synthetic scene (deterministic) ----------
function rng(seed) { return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296); }
const W = 640, H = 480;
const ZONES = { A: [80, 300, 100, 120], B: [270, 300, 100, 120], C: [460, 300, 100, 120] }; // x, y, w, h (standard px)
function drawBackground(ctx) {
  const r = rng(7);
  ctx.fillStyle = '#8a8f96'; ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 260; i++) {           // textured wall/bench: gives ORB corners everywhere
    ctx.fillStyle = `hsl(${Math.floor(r() * 360)},35%,${30 + Math.floor(r() * 45)}%)`;
    ctx.fillRect(r() * W, r() * 280, 6 + r() * 30, 6 + r() * 30);
  }
  ctx.fillStyle = '#5b5f66'; ctx.fillRect(0, 290, W, 190); // shelf
  for (const k of Object.keys(ZONES)) { const [x, y, w, h] = ZONES[k]; ctx.strokeStyle = '#e8d34a'; ctx.lineWidth = 3; ctx.strokeRect(x, y, w, h); }
}
function drawTool(ctx, kind, x, y) {          // distinct patterns so templates are unambiguous
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = '#1d1d1f'; ctx.fillRect(10, 10, 80, 100);
  ctx.fillStyle = kind === 'A' ? '#d7263d' : kind === 'B' ? '#1b998b' : '#f46036';
  if (kind === 'A') for (let i = 0; i < 5; i++) ctx.fillRect(10, 14 + i * 20, 80, 8);
  if (kind === 'B') for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) if ((i + j) % 2) ctx.fillRect(10 + i * 20, 10 + j * 20, 20, 20);
  if (kind === 'C') { ctx.beginPath(); ctx.arc(50, 60, 34, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#fff'; ctx.fillRect(40, 20, 20, 80); }
  ctx.restore();
}
function sceneImageData(audit) {
  const oc = new OffscreenCanvas(W, H), ctx = oc.getContext('2d', { willReadFrequently: true });
  drawBackground(ctx);
  drawTool(ctx, 'A', ...ZONES.A.slice(0, 2));
  if (!audit) { drawTool(ctx, 'B', ...ZONES.B.slice(0, 2)); drawTool(ctx, 'C', ...ZONES.C.slice(0, 2)); }
  else { drawTool(ctx, 'C', 620 - 100 - 10, 170); } // B missing; C moved up onto the bench area
  return ctx.getImageData(0, 0, W, H);
}

// ---------- the pipeline ----------
self.onmessage = async () => {
  const { cv } = await waitForOpenCV();
  const owned = []; const t = (o) => (owned.push(o), o);
  try {
    const std = t(cv.matFromImageData(sceneImageData(false)));
    const audRaw = t(cv.matFromImageData(sceneImageData(true)));
    // Simulate the auditor's phone: camera shift (known homography) + dimmer light.
    const Htrue = t(cv.matFromArray(3, 3, cv.CV_64FC1, [0.96, 0.05, 18, -0.04, 0.97, 12, 0.00004, -0.00003, 1]));
    const aud = t(new cv.Mat());
    cv.warpPerspective(audRaw, aud, Htrue, new cv.Size(W, H), cv.INTER_LINEAR, cv.BORDER_REPLICATE, new cv.Scalar());
    aud.convertTo(aud, -1, 0.75, 8);

    // 1) gray + CLAHE (lighting normalization)
    const clahe = t(new cv.CLAHE(2.0, new cv.Size(8, 8)));
    const g = (m) => { const o = t(new cv.Mat()); cv.cvtColor(m, o, cv.COLOR_RGBA2GRAY); clahe.apply(o, o); return o; };
    const stdG = g(std), audG = g(aud);

    // 2) ORB + BFMatcher(knn, ratio test)
    const orb = t(new cv.ORB(1500));
    const kpS = t(new cv.KeyPointVector()), kpA = t(new cv.KeyPointVector());
    const dS = t(new cv.Mat()), dA = t(new cv.Mat()), none = t(new cv.Mat());
    orb.detectAndCompute(stdG, none, kpS, dS);
    orb.detectAndCompute(audG, none, kpA, dA);
    const bf = t(new cv.BFMatcher(cv.NORM_HAMMING, false));
    const knn = t(new cv.DMatchVectorVector());
    bf.knnMatch(dA, dS, knn, 2);
    const src = [], dst = [];
    for (let i = 0; i < knn.size(); i++) {
      const pair = knn.get(i);
      if (pair.size() >= 2) {
        const m = pair.get(0), n = pair.get(1);
        if (m.distance < 0.75 * n.distance) { const a = kpA.get(m.queryIdx).pt, s = kpS.get(m.trainIdx).pt; src.push(a.x, a.y); dst.push(s.x, s.y); }
      }
      pair.delete();
    }
    // 3) findHomography (RANSAC) audit → standard, with sanity checks
    const nGood = src.length / 2;
    if (nGood < 12) throw new Error('not enough matches: ' + nGood + ' → manual 4-corner fallback');
    const srcM = t(cv.matFromArray(nGood, 1, cv.CV_32FC2, src)), dstM = t(cv.matFromArray(nGood, 1, cv.CV_32FC2, dst));
    const inl = t(new cv.Mat());
    const Hest = t(cv.findHomography(srcM, dstM, cv.RANSAC, 4.0, inl));
    const inliers = cv.countNonZero(inl);
    if (Hest.empty() || inliers < 15 || inliers / nGood < 0.25) throw new Error('bad homography → manual fallback');
    // Check: Hest should undo Htrue → map a test point through Htrue then Hest and get it back.
    const probe = t(cv.matFromArray(4, 1, cv.CV_32FC2, [50, 50, 590, 60, 600, 430, 40, 420]));
    const p1 = t(new cv.Mat()), p2 = t(new cv.Mat());
    cv.perspectiveTransform(probe, p1, Htrue); cv.perspectiveTransform(p1, p2, Hest);
    let reproj = 0; for (let i = 0; i < 8; i++) reproj = Math.max(reproj, Math.abs(p2.data32F[i] - probe.data32F[i]));

    // 4) warp audit into the standard frame + valid mask
    const aligned = t(new cv.Mat()), ones = t(new cv.Mat(H, W, cv.CV_8UC1, new cv.Scalar(255))), valid = t(new cv.Mat());
    cv.warpPerspective(audG, aligned, Hest, new cv.Size(W, H));
    cv.warpPerspective(ones, valid, Hest, new cv.Size(W, H), cv.INTER_NEAREST);
    const k5 = t(cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(5, 5)));
    cv.erode(valid, valid, k5);

    // 5) absdiff → threshold (Otsu with a floor) → morphology → contours
    const a = t(new cv.Mat()), b = t(new cv.Mat());
    cv.GaussianBlur(stdG, a, new cv.Size(5, 5), 0); cv.GaussianBlur(aligned, b, new cv.Size(5, 5), 0);
    const diff = t(new cv.Mat()), bin = t(new cv.Mat());
    cv.absdiff(a, b, diff);
    // Otsu adapts to the image, but clamp it on BOTH sides: when nothing changed it splits noise
    // (too low), and one big high-contrast change elsewhere can push it above a real but
    // moderate change (too high: here Otsu picks ~72 and would miss the missing tool in zone B).
    const otsu = cv.threshold(diff, bin, 0, 255, cv.THRESH_BINARY + cv.THRESH_OTSU);
    const thr = Math.min(Math.max(otsu, 25), 40);
    if (thr !== otsu) cv.threshold(diff, bin, thr, 255, cv.THRESH_BINARY);
    cv.bitwise_and(bin, valid, bin);
    cv.morphologyEx(bin, bin, cv.MORPH_OPEN, k5);
    cv.morphologyEx(bin, bin, cv.MORPH_CLOSE, k5);
    const contours = t(new cv.MatVector()), hier = t(new cv.Mat());
    cv.findContours(bin, contours, hier, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
    let bigContours = 0;
    for (let i = 0; i < contours.size(); i++) { const c = contours.get(i); if (cv.contourArea(c) > 0.001 * W * H) bigContours++; c.delete(); }

    // 6) zones: change ratio → OK, else matchTemplate → misplaced / missing
    const results = {};
    for (const [name, [x, y, w, h]] of Object.entries(ZONES)) {
      const r = new cv.Rect(x, y, w, h);
      const zb = t(bin.roi(r)), zv = t(valid.roi(r));
      const changeRatio = cv.countNonZero(zb) / Math.max(cv.countNonZero(zv), 1);
      let status = 'ok', matchScore = null, offset = null;
      if (changeRatio >= 0.15) {
        const tpl = t(stdG.roi(r));
        const res = t(new cv.Mat());
        cv.matchTemplate(aligned, tpl, res, cv.TM_CCOEFF_NORMED);  // whole frame = generous search window
        const mm = cv.minMaxLoc(res);
        matchScore = +mm.maxVal.toFixed(3);
        offset = [mm.maxLoc.x - x, mm.maxLoc.y - y];
        const moved = Math.hypot(...offset) > 0.25 * Math.max(w, h);
        status = (mm.maxVal >= 0.65 && moved) ? 'misplaced' : 'missing';
      }
      results[name] = { status, changeRatio: +changeRatio.toFixed(3), matchScore, offset };
    }
    const score = Math.round(100 * Object.values(results).filter((z) => z.status === 'ok').length / 3);
    const expected = { A: 'ok', B: 'missing', C: 'misplaced' };
    const ok = Object.entries(expected).every(([k, v]) => results[k].status === v) && reproj < 3 && score === 33;
    postMessage({ ok, details: { matches: nGood, inliers, reprojErrPx: +reproj.toFixed(2), otsu, thresholdUsed: thr, bigContours, zones: results, score } });
  } catch (e) {
    postMessage({ ok: false, details: String(e) });
  } finally {
    for (let i = owned.length - 1; i >= 0; i--) { try { owned[i].delete(); } catch {} }
  }
};
