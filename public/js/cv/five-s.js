/* 5S Snap engine: align the audit photo to the standard, find changed zones, classify each zone
 * OK / missing / out of place, and score (docs/03). Classic script for the CV worker: defines
 * self.GLFiveS. Owner: Otto (opencvjs-expert). Every OpenCV object goes through the scope helper
 * (GLScope.withScope) so it is deleted even when a step throws.
 *
 * v2 zone logic (tuned on public/samples/tune only, see public/samples/tune/TUNING.md):
 *   1. Tool pixels = standard-zone pixels that differ in color from the zone's own backdrop ring
 *      (threshold: Otsu on that zone's ΔE histogram).
 *   2. At home, shape:  NCC (TM_CCOEFF_NORMED, gray) of the standard tool vs the aligned audit,
 *      searched within ±homeShift px. NCC ignores gain and offset, so dim / bright light passes.
 *   3. At home, color:  median ΔE (CIE Lab) over the tool pixels, after a per-zone lighting gain
 *      taken from the backdrop ring around the zone (warm / cool / dim light cancel out).
 *   4. OK only if shape AND color pass (changeRatio < tOk also counts as "shape at home").
 *      Otherwise the standard tool is searched for in the whole aligned photo (color NCC):
 *      found elsewhere → misplaced + offset; same shape but wrong color in the slot → misplaced,
 *      reason 'color-mismatch', no offset; else → missing. */
(function (root) {
  var DEFAULTS = {
    orbFeatures: 3000, ratio: 0.75, ransacPx: 4.0, minGood: 12, minInliers: 15, minInlierRatio: 0.25,
    otsuMin: 25, otsuMax: 45, tOk: 0.12, tMatch: 0.6, movedFrac: 0.25, matchScale: 0.25, claheClip: 2.0,
    tHome: 0.6, tColor: 25, homeShift: 16, toolDE: 0, emptyL: 0.5, emptyChroma: 12, minAreaRatio: 0.5, maxAreaRatio: 2.0,
  };
  // v2 keys (frozen on the tuning set, 2026-12-10; sweep table in public/samples/tune/TUNING.md):
  //   tHome        min gray NCC of the standard tool vs the audit at home ("shape at home")
  //   tColor       max median ΔE (Lab, after the zone's backdrop-ring lighting gain) on tool pixels ("color at home")
  //   homeShift    px of alignment slack searched for the at-home NCC
  //   toolDE       ΔE from the backdrop that makes a standard pixel a "tool" pixel; 0 = Otsu per zone (default)
  //   emptyL, emptyChroma  an audit slot darker than emptyL × backdrop lightness AND with chroma < emptyChroma looks
  //                like an empty painted outline: never reported as a color look-alike
  //   matchScale   scale of the whole-photo search for a moved tool (tMatch = its min color NCC; movedFrac = min move)
  //   minAreaRatio, maxAreaRatio  alignment sanity bounds (unchanged from v1; docs/03)
  //   debug        dev only: adds zoneResults[i].debug with the raw features

  function alignError(reason, extra) { var e = new Error(reason); e.name = 'AlignError'; e.code = 'ALIGN_FAILED'; e.details = extra || null; return e; }

  // Gray-world white balance (in place, RGBA): each channel scaled so its mean equals the overall mean.
  // Both helpers run in their own nested scope, so the channel planes are freed on return (or throw).
  function grayWorld(cv, rgba) {
    var m = cv.mean(rgba), avg = (m[0] + m[1] + m[2]) / 3;
    root.GLScope.withScope(function (t) {
      var ch = t(new cv.MatVector()); cv.split(rgba, ch);
      for (var i = 0; i < 3; i++) { var c = t(ch.get(i)); c.convertTo(c, -1, avg / Math.max(m[i], 1), 0); ch.set(i, c); }
      cv.merge(ch, rgba);
    });
  }
  // Per-channel gain (in place, 3 or 4 channels; alpha untouched).
  function applyGain(cv, img, g) {
    root.GLScope.withScope(function (t) {
      var ch = t(new cv.MatVector()); cv.split(img, ch);
      for (var i = 0; i < 3; i++) { var c = t(ch.get(i)); c.convertTo(c, -1, g[i], 0); ch.set(i, c); }
      cv.merge(ch, img);
    });
  }

  // Zone geometry must be finite numbers; a NaN/undefined would otherwise reach OpenCV and escape as a
  // raw C++ exception pointer. Throws a normal Error with code 'BAD_ZONE'.
  function checkZones(zones) {
    if (!Array.isArray(zones)) throw zoneError('Zones must be a list.', null);
    zones.forEach(function (z, i) {
      if (!z || typeof z !== 'object') throw zoneError('Zone ' + (i + 1) + ' is not a valid zone.', { index: i });
      ['x', 'y', 'w', 'h'].forEach(function (k) {
        if (typeof z[k] !== 'number' || !isFinite(z[k])) {
          throw zoneError('Zone "' + (z.name || z.id || i + 1) + '" has an invalid ' + k + ' (' + (typeof z[k] === 'string' ? JSON.stringify(z[k]) : String(z[k])) + '); x, y, w and h must be finite numbers.', { index: i, zoneId: z.id, key: k });
        }
      });
    });
  }
  function zoneError(msg, extra) { var e = new Error(msg); e.name = 'ZoneError'; e.code = 'BAD_ZONE'; e.details = extra; return e; }

  // Gray + CLAHE: lighting-normalized single channel used for features and the diff.
  function normGray(cv, rgba, clahe, t) {
    var g = t(new cv.Mat()); cv.cvtColor(rgba, g, cv.COLOR_RGBA2GRAY); clahe.apply(g, g); return g;
  }

  // sRGB 8-bit → linear, and linear RGB → CIE Lab (D65). Plain JS: only zone pixels go through it.
  var LIN = new Float32Array(256);
  for (var li = 0; li < 256; li++) { var cc = li / 255; LIN[li] = cc <= 0.04045 ? cc / 12.92 : Math.pow((cc + 0.055) / 1.055, 2.4); }
  function fLab(v) { return v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116; }
  function lab(r, g, b, out) {
    var X = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047, Y = 0.2126 * r + 0.7152 * g + 0.0722 * b, Z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
    var fx = fLab(X), fy = fLab(Y), fz = fLab(Z);
    out[0] = 116 * fy - 16; out[1] = 500 * (fx - fy); out[2] = 200 * (fy - fz); return out;
  }

  function isConvex(q) {
    var sign = 0;
    for (var i = 0; i < 4; i++) {
      var a = q[i], b = q[(i + 1) % 4], c = q[(i + 2) % 4];
      var z = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
      if (z !== 0) { if (sign === 0) sign = Math.sign(z); else if (Math.sign(z) !== sign) return false; }
    }
    return true;
  }
  function quadArea(q) { var s = 0; for (var i = 0; i < 4; i++) { var a = q[i], b = q[(i + 1) % 4]; s += a[0] * b[1] - b[0] * a[1]; } return Math.abs(s) / 2; }

  function orbHomography(cv, stdG, audG, o, t) {
    var orb = t(new cv.ORB(o.orbFeatures));
    var kpS = t(new cv.KeyPointVector()), kpA = t(new cv.KeyPointVector());
    var dS = t(new cv.Mat()), dA = t(new cv.Mat()), none = t(new cv.Mat());
    orb.detectAndCompute(stdG, none, kpS, dS);
    orb.detectAndCompute(audG, none, kpA, dA);
    if (dS.rows < o.minGood || dA.rows < o.minGood) throw alignError('Not enough detail to match (too few features).', { features: [dS.rows, dA.rows] });
    var bf = t(new cv.BFMatcher(cv.NORM_HAMMING, false));
    var knn = t(new cv.DMatchVectorVector());
    bf.knnMatch(dA, dS, knn, 2);
    var src = [], dst = [];
    for (var i = 0; i < knn.size(); i++) {
      var pair = knn.get(i);
      if (pair.size() >= 2) {
        var m = pair.get(0), n = pair.get(1);
        if (m.distance < o.ratio * n.distance) { var a = kpA.get(m.queryIdx).pt, s = kpS.get(m.trainIdx).pt; src.push(a.x, a.y); dst.push(s.x, s.y); }
      }
      pair.delete();
    }
    var good = src.length / 2;
    if (good < o.minGood) throw alignError('Not enough matching points between the photos.', { matches: good });
    var srcM = t(cv.matFromArray(good, 1, cv.CV_32FC2, src)), dstM = t(cv.matFromArray(good, 1, cv.CV_32FC2, dst));
    var inl = t(new cv.Mat());
    var Hm = t(cv.findHomography(srcM, dstM, cv.RANSAC, o.ransacPx, inl));
    if (Hm.empty()) throw alignError('No consistent alignment was found.', { matches: good });
    var inliers = cv.countNonZero(inl);
    if (inliers < o.minInliers || inliers / good < o.minInlierRatio) throw alignError('The alignment was not reliable enough.', { matches: good, inliers: inliers });
    return { H: Array.from(Hm.data64F), matches: good, inliers: inliers };
  }

  function sanity(cv, H, audW, audH, stdW, stdH, o, t) {
    var corners = t(cv.matFromArray(4, 1, cv.CV_32FC2, [0, 0, audW, 0, audW, audH, 0, audH]));
    var Hm = t(cv.matFromArray(3, 3, cv.CV_64FC1, H)), out = t(new cv.Mat());
    cv.perspectiveTransform(corners, out, Hm);
    var d = out.data32F, q = [[d[0], d[1]], [d[2], d[3]], [d[4], d[5]], [d[6], d[7]]];
    var ratio = quadArea(q) / (stdW * stdH), det = H[0] * H[4] - H[1] * H[3];
    if (!isConvex(q)) return 'The aligned photo would be folded (non-convex).';
    if (ratio < o.minAreaRatio || ratio > o.maxAreaRatio) return 'The photos look too different in scale.';
    if (Math.abs(det) < 0.2 || Math.abs(det) > 5) return 'The alignment stretches the photo too much.';
    return null;
  }

  function clampRect(x, y, w, h, W, H) {
    var x0 = Math.max(0, Math.round(x)), y0 = Math.max(0, Math.round(y));
    var x1 = Math.min(W, Math.round(x + w)), y1 = Math.min(H, Math.round(y + h));
    return { x: x0, y: y0, width: Math.max(1, x1 - x0), height: Math.max(1, y1 - y0) };
  }

  /* Per-zone appearance check at home. All pixel loops are plain JS over zone-sized windows; the Mats
   * it creates are tracked by t (the caller's per-zone scope, deleted when that zone is done). Typed-array views of Mat data are
   * re-read after every OpenCV allocation (heap growth detaches them). */
  function homeCheck(cv, S, r, o, t, k7) {
    var W = S.W, H = S.H, x = r.x, y = r.y, w = r.width, h = r.height;
    // backdrop ring around the zone (outside it), valid pixels only → local lighting gain (linear RGB)
    var m = Math.max(8, Math.round(0.06 * Math.min(w, h)));
    var R = clampRect(x - m, y - m, w + 2 * m, h + 2 * m, W, H);
    var sd = S.stdB.data, ad = S.audB.data, vd = S.valid.data;
    var ss = [0, 0, 0], as = [0, 0, 0], n = 0, i, j, p;
    for (j = R.y; j < R.y + R.height; j++) for (i = R.x; i < R.x + R.width; i++) {
      if (i >= x && i < x + w && j >= y && j < y + h) continue;
      if (!vd[j * W + i]) continue;
      p = (j * W + i) * 3;
      ss[0] += LIN[sd[p]]; ss[1] += LIN[sd[p + 1]]; ss[2] += LIN[sd[p + 2]];
      as[0] += LIN[ad[p]]; as[1] += LIN[ad[p + 1]]; as[2] += LIN[ad[p + 2]]; n++;
    }
    var gain = [1, 1, 1];
    if (n > 50) for (i = 0; i < 3; i++) gain[i] = Math.min(4, Math.max(0.25, ss[i] / Math.max(as[i], 1e-4)));
    var ringLab = lab(ss[0] / Math.max(n, 1), ss[1] / Math.max(n, 1), ss[2] / Math.max(n, 1), [0, 0, 0]);
    var ringAudLab = lab(as[0] / Math.max(n, 1) * gain[0], as[1] / Math.max(n, 1) * gain[1], as[2] / Math.max(n, 1) * gain[2], [0, 0, 0]);

    // tool pixels in the standard: color far from the backdrop ring; OPEN removes pegboard holes / specks
    var N = w * h, sL = new Float32Array(N), sA = new Float32Array(N), sBb = new Float32Array(N), dE = new Uint8Array(N), mk = new Uint8Array(N), tmp = [0, 0, 0];
    var dh = new Float64Array(256);
    for (j = 0; j < h; j++) for (i = 0; i < w; i++) {
      p = ((y + j) * W + x + i) * 3; var q = j * w + i;
      lab(LIN[sd[p]], LIN[sd[p + 1]], LIN[sd[p + 2]], tmp); sL[q] = tmp[0]; sA[q] = tmp[1]; sBb[q] = tmp[2];
      var dl = tmp[0] - ringLab[0], da = tmp[1] - ringLab[1], db = tmp[2] - ringLab[2];
      dE[q] = Math.min(255, Math.round(Math.sqrt(dl * dl + da * da + db * db))); dh[dE[q]]++;
    }
    // threshold: fixed toolDE, or (toolDE <= 0) Otsu on this zone's ΔE-from-backdrop histogram, floored at 10
    var thTool = o.toolDE;
    if (thTool <= 0) {
      var sumAll = 0, k; for (k = 0; k < 256; k++) sumAll += k * dh[k];
      var wB = 0, sumB = 0, best = -1; thTool = 10;
      for (k = 0; k < 255; k++) {
        wB += dh[k]; if (!wB) continue; var wF = N - wB; if (!wF) break;
        sumB += k * dh[k]; var mB = sumB / wB, mF = (sumAll - sumB) / wF, between = wB * wF * (mB - mF) * (mB - mF);
        if (between > best) { best = between; thTool = k; }
      }
      thTool = Math.max(10, thTool);
    }
    for (i = 0; i < N; i++) mk[i] = dE[i] > thTool ? 255 : 0;
    var maskM = t(new cv.Mat(h, w, cv.CV_8UC1));
    maskM.data.set(mk);
    cv.morphologyEx(maskM, maskM, cv.MORPH_OPEN, k7);
    var toolPx = cv.countNonZero(maskM), bb;
    if (toolPx < 0.01 * N) { maskM.setTo(new cv.Scalar(255)); toolPx = N; bb = { x: 0, y: 0, width: w, height: h }; }
    else bb = cv.boundingRect(maskM);
    mk = maskM.data.slice();
    var bx = x + bb.x, by = y + bb.y;

    // shape: gray NCC of the standard tool box within ±homeShift px of home
    var sft = o.homeShift, sr = clampRect(bx - sft, by - sft, bb.width + 2 * sft, bb.height + 2 * sft, W, H);
    var homeScore = -1, dx = 0, dy = 0;
    if (sr.width >= bb.width && sr.height >= bb.height) {
      var tpl = t(S.stdGr.roi(new cv.Rect(bx, by, bb.width, bb.height))), win = t(S.audGr.roi(new cv.Rect(sr.x, sr.y, sr.width, sr.height))), res = t(new cv.Mat());
      cv.matchTemplate(win, tpl, res, cv.TM_CCOEFF_NORMED);
      var mm = cv.minMaxLoc(res);
      if (isFinite(mm.maxVal)) { homeScore = mm.maxVal; dx = sr.x + mm.maxLoc.x - bx; dy = sr.y + mm.maxLoc.y - by; }
    }

    // color: median ΔE over tool pixels (audit shifted by the best home offset, ring-gain corrected)
    sd = S.stdB.data; ad = S.audB.data; vd = S.valid.data;
    var hist = new Uint32Array(201), cnt = 0, aL = 0, aC = 0, sLm = 0, sC = 0;
    for (j = 0; j < h; j++) for (i = 0; i < w; i++) {
      var qq = j * w + i; if (!mk[qq]) continue;
      var X = x + i + dx, Y = y + j + dy; if (X < 0 || Y < 0 || X >= W || Y >= H || !vd[Y * W + X]) continue;
      p = (Y * W + X) * 3;
      lab(LIN[ad[p]] * gain[0], LIN[ad[p + 1]] * gain[1], LIN[ad[p + 2]] * gain[2], tmp);
      var e1 = tmp[0] - sL[qq], e2 = tmp[1] - sA[qq], e3 = tmp[2] - sBb[qq];
      hist[Math.min(200, Math.round(Math.sqrt(e1 * e1 + e2 * e2 + e3 * e3)))]++; cnt++;
      aL += tmp[0]; aC += Math.hypot(tmp[1], tmp[2]); sLm += sL[qq]; sC += Math.hypot(sA[qq], sBb[qq]);
    }
    var colorDiff = 200, half = cnt / 2, acc = 0;
    if (cnt > 0) for (i = 0; i <= 200; i++) { acc += hist[i]; if (acc >= half) { colorDiff = i; break; } }
    cnt = Math.max(cnt, 1);
    return {
      homeScore: homeScore, colorDiff: colorDiff, shift: [dx, dy], bb: { x: bx, y: by, width: bb.width, height: bb.height },
      toolFrac: toolPx / N, thTool: thTool,
      // audit "tool" region lightness relative to its own backdrop, and its chroma (empty painted outline = dark, gray)
      audRelL: (aL / cnt) / Math.max(ringAudLab[0], 1), audChroma: aC / cnt, stdRelL: (sLm / cnt) / Math.max(ringLab[0], 1), stdChroma: sC / cnt,
    };
  }

  /**
   * p = { std: ImageData, aud: ImageData, zones: [{id,name,x,y,w,h,weight}], manual?: {audPts, stdPts}, opts? }
   * returns { alignMethod, matches, inliers, homography[9], otsu, thresholdUsed, zoneResults[], score, okCount, total, warnings[], aligned: ImageData }
   * zoneResults[i] = { zoneId, status: 'ok'|'missing'|'misplaced', reason, changeRatio, matchScore, offset: [dx,dy]|null,
   *                    homeScore, colorDiff }
   */
  function compare(cv, p) {
    var o = Object.assign({}, DEFAULTS, p.opts || {});
    var W = p.std.width, Hh = p.std.height, aW = p.aud.width, aH = p.aud.height;
    checkZones(p.zones);
    return root.GLScope.withScope(function (t) {
      var warnings = [];
      var stdRGBA = t(cv.matFromImageData(p.std)), audRGBA = t(cv.matFromImageData(p.aud));
      var audBal = t(audRGBA.clone()), stdBal = t(stdRGBA.clone());
      grayWorld(cv, stdBal); grayWorld(cv, audBal);
      var clahe = t(new cv.CLAHE(o.claheClip, new cv.Size(8, 8)));
      var stdG = normGray(cv, stdBal, clahe, t), audG = normGray(cv, audBal, clahe, t);

      // 1) homography audit → standard (ORB, or the user's 4 landmarks)
      var al;
      if (p.manual && p.manual.audPts && p.manual.stdPts) {
        var aq = t(cv.matFromArray(4, 1, cv.CV_32FC2, [].concat.apply([], p.manual.audPts)));
        var sq = t(cv.matFromArray(4, 1, cv.CV_32FC2, [].concat.apply([], p.manual.stdPts)));
        var M = t(cv.getPerspectiveTransform(aq, sq));
        al = { H: Array.from(M.data64F), matches: 0, inliers: 4, method: 'manual' };
      } else {
        al = orbHomography(cv, stdG, audG, o, t); al.method = 'orb';
      }
      var bad = sanity(cv, al.H, aW, aH, W, Hh, o, t);
      if (bad) { if (al.method === 'orb') throw alignError(bad, { matches: al.matches, inliers: al.inliers }); warnings.push(bad); }
      var Hm = t(cv.matFromArray(3, 3, cv.CV_64FC1, al.H));

      // 2) warp the audit into the standard frame + a valid-area mask
      var aligned = t(new cv.Mat()), alignedRGBA = t(new cv.Mat());
      cv.warpPerspective(audG, aligned, Hm, new cv.Size(W, Hh), cv.INTER_LINEAR, cv.BORDER_CONSTANT, new cv.Scalar());
      cv.warpPerspective(audRGBA, alignedRGBA, Hm, new cv.Size(W, Hh), cv.INTER_LINEAR, cv.BORDER_CONSTANT, new cv.Scalar(0, 0, 0, 255));
      var ones = t(new cv.Mat(aH, aW, cv.CV_8UC1, new cv.Scalar(255))), valid = t(new cv.Mat());
      cv.warpPerspective(ones, valid, Hm, new cv.Size(W, Hh), cv.INTER_NEAREST, cv.BORDER_CONSTANT, new cv.Scalar(0));
      var k5 = t(cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(5, 5)));
      var k7 = t(cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(7, 7)));
      var k9 = t(cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(9, 9)));
      cv.erode(valid, valid, k9);

      // 3) diff → Otsu clamped on both sides → morphology (changeRatio per zone)
      var a = t(new cv.Mat()), b = t(new cv.Mat()), diff = t(new cv.Mat()), bin = t(new cv.Mat());
      cv.GaussianBlur(stdG, a, new cv.Size(5, 5), 0); cv.GaussianBlur(aligned, b, new cv.Size(5, 5), 0);
      cv.absdiff(a, b, diff);
      var otsu = cv.threshold(diff, bin, 0, 255, cv.THRESH_BINARY + cv.THRESH_OTSU);
      var thr = Math.min(Math.max(otsu, o.otsuMin), o.otsuMax);
      if (thr !== otsu) cv.threshold(diff, bin, thr, 255, cv.THRESH_BINARY);
      cv.bitwise_and(bin, valid, bin);
      cv.morphologyEx(bin, bin, cv.MORPH_OPEN, k5);
      cv.morphologyEx(bin, bin, cv.MORPH_CLOSE, k5);

      // 4) color images for the appearance checks: blurred RGB, audit given the scene-wide gain
      //    (mean of the overlapping area, like a white card covering the whole scene)
      var stdB = t(new cv.Mat()), audB = t(new cv.Mat());
      cv.cvtColor(stdRGBA, stdB, cv.COLOR_RGBA2RGB); cv.cvtColor(alignedRGBA, audB, cv.COLOR_RGBA2RGB);
      cv.GaussianBlur(stdB, stdB, new cv.Size(5, 5), 0); cv.GaussianBlur(audB, audB, new cv.Size(5, 5), 0);
      var ms = cv.mean(stdB, valid), ma = cv.mean(audB, valid);
      applyGain(cv, audB, [0, 1, 2].map(function (c) { return Math.min(4, Math.max(0.25, ms[c] / Math.max(ma[c], 1))); }));
      var stdGr = t(new cv.Mat()), audGr = t(new cv.Mat());
      cv.cvtColor(stdB, stdGr, cv.COLOR_RGB2GRAY); cv.cvtColor(audB, audGr, cv.COLOR_RGB2GRAY);
      var sc = o.matchScale, sW = Math.max(1, Math.round(W * sc)), sH = Math.max(1, Math.round(Hh * sc));
      var stdS = t(new cv.Mat()), audS = t(new cv.Mat()), audP = t(new cv.Mat()), invalid = t(new cv.Mat());
      cv.resize(stdB, stdS, new cv.Size(sW, sH), 0, 0, cv.INTER_AREA);
      // search image: area outside the warp and a border of half a zone get a flat fill (scene mean), so a
      // tool cut off by the photo edge is still found by its visible part (flat fill adds nothing to NCC)
      var fill = new cv.Scalar(ms[0], ms[1], ms[2]);
      cv.bitwise_not(valid, invalid); audB.copyTo(audP); audP.setTo(fill, invalid);
      cv.resize(audP, audS, new cv.Size(sW, sH), 0, 0, cv.INTER_AREA);
      var P = Math.ceil(0.5 * sc * p.zones.reduce(function (m, z) { return Math.max(m, z.w, z.h); }, 0));
      cv.copyMakeBorder(audS, audP, P, P, P, P, cv.BORDER_CONSTANT, fill);
      var S = { W: W, H: Hh, stdB: stdB, audB: audB, valid: valid, stdGr: stdGr, audGr: audGr };

      // 5) zones
      var zoneResults = [], wSum = 0, wOk = 0, okCount = 0;
      // each zone runs in its own nested scope (u): its Mats are freed before the next zone starts
      p.zones.forEach(function (z) { root.GLScope.withScope(function (u) {
        var r = clampRect(z.x, z.y, z.w, z.h, W, Hh), x = r.x, y = r.y, w = r.width, h = r.height;
        var rr = new cv.Rect(x, y, w, h);
        var zb = u(bin.roi(rr)), zv = u(valid.roi(rr));
        var validPx = cv.countNonZero(zv);
        var changeRatio = cv.countNonZero(zb) / Math.max(validPx, 1);
        if (validPx < 0.5 * w * h) warnings.push('Zone "' + z.name + '" is partly outside the audit photo.');
        var hc = homeCheck(cv, S, r, o, u, k7);
        var tOk = z.tOk || o.tOk, tMatch = z.tMatch || o.tMatch;
        var shapeHome = hc.homeScore >= o.tHome, colorOk = hc.colorDiff <= o.tColor;
        var status, reason = null, matchScore = null, offset = null, found = null;
        if ((shapeHome || changeRatio < tOk) && colorOk) {
          status = 'ok'; reason = changeRatio < tOk ? null : 'at-home-structure';
        } else {
          // search the standard tool box in the whole aligned photo (color NCC, reduced size), home excluded
          var bb = hc.bb;
          var tr = clampRect(bb.x * sc, bb.y * sc, Math.max(4, bb.width * sc), Math.max(4, bb.height * sc), sW, sH);
          var tpl = u(stdS.roi(new cv.Rect(tr.x, tr.y, tr.width, tr.height))), res = u(new cv.Mat());
          cv.matchTemplate(audP, tpl, res, cv.TM_CCOEFF_NORMED);
          var ex = o.movedFrac * Math.max(w, h) * sc;
          var hr = clampRect(tr.x + P - ex, tr.y + P - ex, 2 * ex + 1, 2 * ex + 1, res.cols, res.rows);
          var home = u(res.roi(new cv.Rect(hr.x, hr.y, hr.width, hr.height))); home.setTo(new cv.Scalar(-1));
          var mm = cv.minMaxLoc(res);
          matchScore = isFinite(mm.maxVal) ? Math.round(mm.maxVal * 1000) / 1000 : 0;
          found = [Math.round((mm.maxLoc.x - P) / sc - bb.x), Math.round((mm.maxLoc.y - P) / sc - bb.y)];
          if (matchScore >= tMatch) { status = 'misplaced'; reason = 'found-elsewhere'; offset = found; }
          else if (shapeHome && !colorOk && !(hc.audRelL < o.emptyL && hc.audChroma < o.emptyChroma)) { status = 'misplaced'; reason = 'color-mismatch'; }
          else { status = 'missing'; reason = 'changed-missing'; }
        }
        var wt = Number(z.weight) > 0 ? Number(z.weight) : 1;
        wSum += wt; if (status === 'ok') { wOk += wt; okCount++; }
        var zr = { zoneId: z.id, status: status, reason: reason, changeRatio: Math.round(changeRatio * 1000) / 1000, matchScore: matchScore, offset: offset,
          homeScore: Math.round(hc.homeScore * 1000) / 1000, colorDiff: hc.colorDiff };
        if (o.debug) zr.debug = { home: hc.homeScore, dE: hc.colorDiff, sh: hc.shift, tf: hc.toolFrac, th: hc.thTool, aRelL: hc.audRelL, aC: hc.audChroma, sRelL: hc.stdRelL, sC: hc.stdChroma, found: found, fs: matchScore };
        zoneResults.push(zr);
      }); });

      // 6) aligned RGBA out (copied before the Mats are deleted)
      var out = new ImageData(new Uint8ClampedArray(alignedRGBA.data), W, Hh);
      return {
        alignMethod: al.method, matches: al.matches, inliers: al.inliers, homography: al.H,
        otsu: otsu, thresholdUsed: thr, zoneResults: zoneResults,
        score: wSum ? Math.round(100 * wOk / wSum) : 0, okCount: okCount, total: p.zones.length,
        warnings: warnings, aligned: out,
      };
    });
  }
  root.GLFiveS = { compare: compare, DEFAULTS: DEFAULTS };
})(self);
