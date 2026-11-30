/* Spaghetti tracking session (MOG2 → shadow drop → morphology → largest/nearest blob → centroid).
 * Classic script for the CV worker: defines self.GLTrack. Owner: Otto (opencvjs-expert).
 * Memory: every Mat/vector/kernel/MOG2 is allocated ONCE in createSession and deleted in dispose().
 * frame() allocates nothing on the Wasm heap except the contour headers it deletes immediately. */
(function (root) {
  function createSession(cv, cfg) {
    var W = cfg.width | 0, H = cfg.height | 0, o = cfg.opts || {};
    if (!(W > 0 && H > 0)) throw new Error('track: bad frame size');
    var warmup = o.warmupFrames == null ? 10 : o.warmupFrames;
    // MOG2's automatic rate is 1/frameCount: early in a clip a person who stops for ~0.5 s would melt into the
    // background. Learn fast during warm-up, then slowly (docs/04 section 3).
    var learnRate = o.learningRate == null ? 0.002 : o.learningRate;
    var minArea = (o.minAreaFrac || 0.0008) * W * H;
    var maxJump = (o.maxJumpFrac || 0.25) * Math.max(W, H);
    var cols = o.heatCols || 64, rows = Math.max(8, Math.round(cols * H / W));
    var frame = new cv.Mat(H, W, cv.CV_8UC4), gray = new cv.Mat(), fg = new cv.Mat(), hier = new cv.Mat();
    var k3 = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(3, 3));
    var k7 = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(7, 7));
    var mog2 = new cv.BackgroundSubtractorMOG2(o.history || 500, o.varThreshold || 16, true);
    var contours = new cv.MatVector();
    var grid = new Float32Array(cols * rows);
    var last = null, disposed = false;
    var s = { width: W, height: H, frameCount: 0, detections: 0, lastForeground: 0 };

    s.frame = function (img, t) {
      if (disposed) throw new Error('track: session disposed');
      frame.data.set(img.data);                          // one copy into the preallocated Mat
      cv.cvtColor(frame, gray, cv.COLOR_RGBA2GRAY);
      cv.GaussianBlur(gray, gray, new cv.Size(3, 3), 0);
      mog2.apply(gray, fg, s.frameCount < warmup ? -1 : learnRate);
      cv.threshold(fg, fg, 200, 255, cv.THRESH_BINARY);  // shadows (127) dropped
      cv.morphologyEx(fg, fg, cv.MORPH_OPEN, k3);
      cv.morphologyEx(fg, fg, cv.MORPH_CLOSE, k7);
      s.lastForeground = cv.countNonZero(fg);            // diagnostics: foreground pixels after cleanup
      cv.findContours(fg, contours, hier, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
      var best = null, bestScore = -Infinity;
      for (var i = 0; i < contours.size(); i++) {
        var c = contours.get(i);                         // new Mat header: delete it
        var a = cv.contourArea(c);
        if (a >= minArea) {
          var m = cv.moments(c, false);
          if (m.m00 > 0) {
            var x = m.m10 / m.m00, y = m.m01 / m.m00;
            // prefer the blob nearest the previous position (within maxJump), then the largest
            var score = a;
            if (last) { var d = Math.hypot(x - last.x, y - last.y); score = d <= maxJump ? 1e9 - d : a - 1e6; }
            if (score > bestScore) { bestScore = score; best = { t: t, x: x, y: y, area: a }; }
          }
        }
        c.delete();
      }
      s.frameCount++;
      if (s.frameCount <= warmup) return null;           // MOG2 is still learning the empty floor
      if (!best) return null;
      last = best; s.detections++;
      var cx = Math.min(cols - 1, Math.max(0, Math.floor(best.x / W * cols)));
      var cy = Math.min(rows - 1, Math.max(0, Math.floor(best.y / H * rows)));
      grid[cy * cols + cx] += 1;                         // time-weighted (samples are evenly spaced)
      return best;
    };

    s.end = function () {
      var heat = cv.matFromArray(rows, cols, cv.CV_32FC1, Array.from(grid));
      var blurred = new cv.Mat();
      try {
        cv.GaussianBlur(heat, blurred, new cv.Size(5, 5), 0);
        return { frames: s.frameCount, detections: s.detections, heatmap: { cols: cols, rows: rows, data: new Float32Array(blurred.data32F) } };
      } finally { heat.delete(); blurred.delete(); }
    };

    s.dispose = function () {
      if (disposed) return; disposed = true;
      [frame, gray, fg, hier, k3, k7, mog2, contours].forEach(function (x) { try { x.delete(); } catch (e) { /* ignore */ } });
    };
    return s;
  }
  root.GLTrack = { createSession: createSession };
})(self);
