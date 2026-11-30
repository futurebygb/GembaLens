/* Thenable-safe OpenCV.js readiness (classic script; works in a worker and on a page).
 * Owner: Tess (wasm-expert). See docs/02 section 3.3: never resolve a promise with the
 * 4.x Module itself, because it is a thenable whose then() returns itself (endless hang). */
self.waitForOpenCV = function waitForOpenCV(timeoutMs) {
  timeoutMs = timeoutMs || 30000;
  return new Promise(function (resolve, reject) {
    var timer = setTimeout(function () { reject(new Error('OpenCV.js init timed out after ' + timeoutMs + ' ms')); }, timeoutMs);
    function done(mod) {
      clearTimeout(timer);
      if (mod && typeof mod.then === 'function' && !(mod instanceof Promise)) delete mod.then; // defuse the thenable
      self.cv = mod;
      resolve({ cv: mod }); // wrapped: never resolve with the module itself
    }
    var c = self.cv;
    if (!c) return reject(new Error('opencv.js not loaded (check the path / importScripts)'));
    if (c instanceof Promise) c.then(done, reject);
    else if (typeof c.Mat === 'function') done(c);
    else if (typeof c.then === 'function') c.then(done);
    else c.onRuntimeInitialized = function () { done(c); };
  });
};
