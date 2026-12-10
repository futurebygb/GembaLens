/* Gemba Lens CV worker (CLASSIC dedicated worker; D2). Owner: Tess (wasm-expert).
 * Loads the split OpenCV.js once (D4), then routes RPC messages to the engines written by
 * Otto (opencvjs-expert) in /js/cv/. Contract: PROTOCOL.md next to this file.
 * Pixels arrive as transferred ImageBitmaps and are never stored or posted anywhere except
 * the aligned 5S audit image, which goes back to the page (transferred) for display. */
var OPENCV_VERSION = '4.13.0';
self.OPENCV_WASM_URL = '/vendor/opencv/' + OPENCV_VERSION + '/opencv.wasm'; // explicit: a worker resolves the wasm vs. its own URL
var t0 = Date.now();
importScripts('/vendor/opencv/' + OPENCV_VERSION + '/opencv.js', '/js/worker/cv-loader.js',
  '/js/cv/mat-scope.js', '/js/cv/path-math.js', '/js/cv/five-s.js', '/js/cv/track.js');

var CV = null;            // NOT named `cv`: a top-level `var cv` would overwrite the global set by opencv.js
var ready = null;          // Promise<{cv}>
var track = null;          // the one active tracking session (GLTrack session)
var scratch = null;        // reusable OffscreenCanvas for bitmap → ImageData

var idleSP = null;          // Wasm stack pointer while no C++ frame is live (captured once OpenCV is ready)

function ensureReady() {
  if (!ready) ready = self.waitForOpenCV(30000).then(function (r) {
    CV = r.cv;
    try { if (typeof CV.stackSave === 'function') idleSP = CV.stackSave(); } catch (e) { idleSP = null; }
    return r;
  });
  return ready;
}

/* Turn anything a handler threw into a structured-cloneable { name, code, message, details? }.
 * Emscripten throws a C++ exception (e.g. a failed cv::Exception assertion) as a bare NUMBER: the pointer of the
 * exception object in the Wasm heap. That number means nothing to a user, so it becomes code 'CV_EXCEPTION'.
 * - The OpenCV text comes from cv.exceptionFromPtr (an Embind function registered by the wasm, so it is absent
 *   from opencv.js source but present at runtime in 4.13.0). It goes in details.what (dev diagnostics), capped.
 * - The throw unwinds through Wasm frames without their epilogues, so the Wasm stack pointer drifts down
 *   (measured: 240 B per cvtColor assertion). We reset it to the idle value captured at init; this runs in a
 *   later task, when no C++ frame is live.
 * Errors that already carry a code (ALIGN_FAILED, BAD_ZONE, NO_SESSION, ...) pass through unchanged, with their
 * plain-data `details` (dropped to null if not structured-cloneable). */
function toWireError(err) {
  if (typeof err === 'number' || typeof err === 'bigint') {
    try { if (idleSP !== null) CV.stackRestore(idleSP); } catch (e) { /* ignore */ }
    var what = null;
    try {
      if (CV && typeof CV.exceptionFromPtr === 'function') {
        var x = CV.exceptionFromPtr(Number(err));
        if (x && typeof x.msg === 'string') what = x.msg.replace(/\s+/g, ' ').trim().slice(0, 300);
      }
    } catch (e) { what = null; }
    return { name: 'CvException', code: 'CV_EXCEPTION',
      message: 'OpenCV error inside the vision engine (code ' + String(err) + ')', details: { ptr: Number(err), what: what } };
  }
  var out = { name: (err && err.name) || 'Error', code: (err && err.code) || undefined, message: String((err && err.message) || err) };
  if (err && err.details != null) { try { out.details = structuredClone(err.details); } catch (e) { out.details = null; } }
  return out;
}

function bitmapToImageData(bmp, w, h) {
  w = w || bmp.width; h = h || bmp.height;
  if (!scratch || scratch.width !== w || scratch.height !== h) scratch = new OffscreenCanvas(w, h);
  var ctx = scratch.getContext('2d', { willReadFrequently: true });
  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(bmp, 0, 0, w, h);
  bmp.close();
  return ctx.getImageData(0, 0, w, h);
}

function heapProbe() {
  // Heap top probe: a fresh small allocation lands higher when freed memory is not reused (a leak).
  var p = CV._malloc(64); CV._free(p);
  return { heapBytes: CV.HEAP8.length, probePtr: p };
}

var handlers = {
  init: function () {
    return ensureReady().then(function () {
      var info = '';
      try { info = (CV.getBuildInformation && CV.getBuildInformation()) || ''; } catch (e) { info = ''; }
      var m = /OpenCV\s+([\d.]+)/.exec(info);
      return { version: (m && m[1]) || OPENCV_VERSION, initMs: Date.now() - t0, heapBytes: CV.HEAP8.length,
        features: { orb: typeof CV.ORB === 'function', mog2: typeof CV.BackgroundSubtractorMOG2 === 'function', clahe: typeof CV.CLAHE === 'function' } };
    });
  },
  '5s:compare': function (p) {
    return ensureReady().then(function () {
      var std = bitmapToImageData(p.std), aud = bitmapToImageData(p.aud);
      var r = self.GLFiveS.compare(CV, { std: std, aud: aud, zones: p.zones, manual: p.manual || null, opts: p.opts || {} });
      var aligned = r.aligned; delete r.aligned;
      r.alignedWidth = aligned.width; r.alignedHeight = aligned.height; r.alignedPixels = aligned.data.buffer;
      return { result: r, transfer: [aligned.data.buffer] };
    });
  },
  'track:start': function (p) {
    return ensureReady().then(function () {
      if (track) { track.dispose(); track = null; }
      track = self.GLTrack.createSession(CV, { width: p.width, height: p.height, opts: p.opts || {} });
      return heapProbe();
    });
  },
  'track:frame': function (p) {
    if (!track) { if (p.bitmap) p.bitmap.close(); return Promise.reject(Object.assign(new Error('No tracking session'), { code: 'NO_SESSION' })); }
    var img = bitmapToImageData(p.bitmap, track.width, track.height);
    return Promise.resolve(track.frame(img, p.t));
  },
  'track:end': function () {
    if (!track) return Promise.reject(Object.assign(new Error('No tracking session'), { code: 'NO_SESSION' }));
    var out = track.end();          // { heatmap:{cols,rows,data:Float32Array}, frames }
    track.dispose(); track = null;
    var probe = heapProbe();
    out.heapBytes = probe.heapBytes; out.probePtr = probe.probePtr;
    return Promise.resolve({ result: out, transfer: [out.heatmap.data.buffer] });
  },
  'track:cancel': function () { if (track) { track.dispose(); track = null; } return Promise.resolve({ cancelled: true }); },
  diag: function () {
    return ensureReady().then(function () { var d = heapProbe(); d.tracking = !!track; d.frames = track ? track.frameCount : 0; d.lastForeground = track ? track.lastForeground : 0; return d; });
  },
};

self.onmessage = function (e) {
  var msg = e.data || {}, id = msg.id, h = handlers[msg.type];
  if (!h) { postMessage({ id: id, ok: false, error: { name: 'Error', message: 'Unknown message type: ' + msg.type } }); return; }
  var p;
  try { p = h(msg.payload || {}); } catch (err) { p = Promise.reject(err); }
  p.then(function (res) {
    if (res && res.transfer) postMessage({ id: id, ok: true, result: res.result }, res.transfer);
    else postMessage({ id: id, ok: true, result: res });
  }, function (err) {
    postMessage({ id: id, ok: false, error: toWireError(err) });
  });
};
ensureReady().then(function () { postMessage({ type: 'ready' }); }, function (err) { postMessage({ type: 'fatal', message: String(err && err.message || err) }); });
