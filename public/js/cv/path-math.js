/* Walking-path math (pure JS, no OpenCV): two-point calibration and path cleaning (docs/04 sections 5-6, D6).
 * Classic script usable in the worker (importScripts) and on the page (import as a side effect):
 * defines self.GLPathMath. Owner: Otto (opencvjs-expert). */
(function (root) {
  /** ft per px from two points (working-resolution px) a known distance apart. */
  function ftPerPx(p1, p2, feet) {
    var d = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    if (!(d > 0) || !(feet > 0)) throw new Error('Calibration needs two different points and a positive distance.');
    return feet / d;
  }

  /**
   * raw: [{t, x, y}] detections in time order (frames with no detection are simply absent).
   * Steps: gap split (> maxGapS) → speed gate (> maxSpeedFtS rejected) → moving-average smoothing
   * inside each segment → dead-band summation (moves < deadbandFt are ignored).
   */
  function cleanPath(raw, o) {
    o = o || {};
    var k = o.ftPerPx, maxSpeed = o.maxSpeedFtS || 10, maxGap = o.maxGapS || 1, win = o.smoothN || 5, dead = o.deadbandFt == null ? 0.25 : o.deadbandFt;
    if (!(k > 0)) throw new Error('cleanPath needs ftPerPx');
    var rawDist = 0, i;
    for (i = 1; i < raw.length; i++) rawDist += Math.hypot(raw[i].x - raw[i - 1].x, raw[i].y - raw[i - 1].y) * k;
    // 1) speed gate (relative to the last kept point); re-anchor after 5 consecutive rejections
    var kept = [], rejected = 0, streak = 0;
    for (i = 0; i < raw.length; i++) {
      var p = raw[i], last = kept[kept.length - 1];
      if (last) {
        var dt = Math.max(p.t - last.t, 1e-6), v = Math.hypot(p.x - last.x, p.y - last.y) * k / dt;
        if (v > maxSpeed && dt <= maxGap) { rejected++; streak++; if (streak < 5) continue; }
      }
      streak = 0; kept.push(p);
    }
    // 2) split into segments at gaps longer than maxGap
    var segs = [], cur = [];
    for (i = 0; i < kept.length; i++) {
      if (cur.length && kept[i].t - cur[cur.length - 1].t > maxGap) { segs.push(cur); cur = []; }
      cur.push(kept[i]);
    }
    if (cur.length) segs.push(cur);
    // 3) centered moving average within each segment
    var half = Math.floor(win / 2), smooth = [];
    segs.forEach(function (s) {
      var out = [];
      for (var j = 0; j < s.length; j++) {
        var a = Math.max(0, j - half), b = Math.min(s.length - 1, j + half), sx = 0, sy = 0;
        for (var q = a; q <= b; q++) { sx += s[q].x; sy += s[q].y; }
        out.push({ t: s[j].t, x: sx / (b - a + 1), y: sy / (b - a + 1) });
      }
      smooth.push(out);
    });
    // 4) dead-band distance (no distance is counted across a long gap)
    var dist = 0;
    smooth.forEach(function (s) {
      var anchor = s[0];
      for (var j = 1; j < s.length; j++) {
        var d = Math.hypot(s[j].x - anchor.x, s[j].y - anchor.y) * k;
        if (d >= dead) { dist += d; anchor = s[j]; }
      }
      var endD = Math.hypot(s[s.length - 1].x - anchor.x, s[s.length - 1].y - anchor.y) * k; // tail below the dead-band
      if (endD >= dead / 2) dist += endD;
    });
    var flat = [];
    smooth.forEach(function (s) { s.forEach(function (p) { flat.push(p.t, p.x, p.y); }); });
    return {
      points: new Float32Array(flat),
      distanceFt: dist, rawDistanceFt: rawDist,
      durationS: kept.length ? kept[kept.length - 1].t - kept[0].t : 0,
      pointsKept: kept.length, pointsRejected: rejected, gaps: Math.max(segs.length - 1, 0), segments: segs.length,
    };
  }

  /** Points as [{t,x,y}] from a Float32Array [t,x,y,...]. */
  function unpack(f32) { var a = []; for (var i = 0; i + 2 < f32.length; i += 3) a.push({ t: f32[i], x: f32[i + 1], y: f32[i + 2] }); return a; }

  root.GLPathMath = { ftPerPx: ftPerPx, cleanPath: cleanPath, unpack: unpack };
})(typeof self !== 'undefined' ? self : globalThis);
