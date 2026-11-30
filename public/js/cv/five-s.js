/* 5S Snap engine: align the audit photo to the standard, find changed zones, classify each zone
 * OK / missing / out of place, and score (docs/03). Classic script for the CV worker: defines
 * self.GLFiveS. Owner: Otto (opencvjs-expert). Every OpenCV object goes through the scope helper
 * (GLScope.withScope) so it is deleted even when a step throws. */
(function (root) {
  var DEFAULTS = {
    orbFeatures: 3000, ratio: 0.75, ransacPx: 4.0, minGood: 12, minInliers: 15, minInlierRatio: 0.25,
    otsuMin: 25, otsuMax: 45, tOk: 0.12, tMatch: 0.6, movedFrac: 0.25, matchScale: 0.5, claheClip: 2.0,
  };

  function alignError(reason, extra) { var e = new Error(reason); e.name = 'AlignError'; e.code = 'ALIGN_FAILED'; e.details = extra || null; return e; }

  // Gray-world white balance (in place, RGBA): each channel scaled so its mean equals the overall mean.
  function grayWorld(cv, rgba, t) {
    var m = cv.mean(rgba), avg = (m[0] + m[1] + m[2]) / 3;
    var ch = t(new cv.MatVector()); cv.split(rgba, ch);
    for (var i = 0; i < 3; i++) { var c = ch.get(i); c.convertTo(c, -1, avg / Math.max(m[i], 1), 0); ch.set(i, c); c.delete(); }
    cv.merge(ch, rgba);
  }

  // Gray + CLAHE: lighting-normalized single channel used for features and the diff.
  function normGray(cv, rgba, clahe, t) {
    var g = t(new cv.Mat()); cv.cvtColor(rgba, g, cv.COLOR_RGBA2GRAY); clahe.apply(g, g); return g;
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

  function sanity(cv, H, audW, audH, stdW, stdH, t) {
    var corners = t(cv.matFromArray(4, 1, cv.CV_32FC2, [0, 0, audW, 0, audW, audH, 0, audH]));
    var Hm = t(cv.matFromArray(3, 3, cv.CV_64FC1, H)), out = t(new cv.Mat());
    cv.perspectiveTransform(corners, out, Hm);
    var d = out.data32F, q = [[d[0], d[1]], [d[2], d[3]], [d[4], d[5]], [d[6], d[7]]];
    var ratio = quadArea(q) / (stdW * stdH), det = H[0] * H[4] - H[1] * H[3];
    if (!isConvex(q)) return 'The aligned photo would be folded (non-convex).';
    if (ratio < 0.5 || ratio > 2.0) return 'The photos look too different in scale.';
    if (Math.abs(det) < 0.2 || Math.abs(det) > 5) return 'The alignment stretches the photo too much.';
    return null;
  }

  /**
   * p = { std: ImageData, aud: ImageData, zones: [{id,name,x,y,w,h,weight}], manual?: {audPts, stdPts}, opts? }
   * returns { alignMethod, matches, inliers, homography[9], otsu, thresholdUsed, zoneResults[], score, okCount, total, warnings[], aligned: ImageData }
   */
  function compare(cv, p) {
    var o = Object.assign({}, DEFAULTS, p.opts || {});
    var W = p.std.width, Hh = p.std.height, aW = p.aud.width, aH = p.aud.height;
    return root.GLScope.withScope(function (t) {
      var warnings = [];
      var stdRGBA = t(cv.matFromImageData(p.std)), audRGBA = t(cv.matFromImageData(p.aud));
      var audBal = t(audRGBA.clone()), stdBal = t(stdRGBA.clone());
      grayWorld(cv, stdBal, t); grayWorld(cv, audBal, t);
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
      var bad = sanity(cv, al.H, aW, aH, W, Hh, t);
      if (bad) { if (al.method === 'orb') throw alignError(bad, { matches: al.matches, inliers: al.inliers }); warnings.push(bad); }
      var Hm = t(cv.matFromArray(3, 3, cv.CV_64FC1, al.H));

      // 2) warp the audit into the standard frame + a valid-area mask
      var aligned = t(new cv.Mat()), alignedRGBA = t(new cv.Mat());
      cv.warpPerspective(audG, aligned, Hm, new cv.Size(W, Hh), cv.INTER_LINEAR, cv.BORDER_CONSTANT, new cv.Scalar());
      cv.warpPerspective(audRGBA, alignedRGBA, Hm, new cv.Size(W, Hh), cv.INTER_LINEAR, cv.BORDER_CONSTANT, new cv.Scalar(0, 0, 0, 255));
      var ones = t(new cv.Mat(aH, aW, cv.CV_8UC1, new cv.Scalar(255))), valid = t(new cv.Mat());
      cv.warpPerspective(ones, valid, Hm, new cv.Size(W, Hh), cv.INTER_NEAREST, cv.BORDER_CONSTANT, new cv.Scalar(0));
      var k5 = t(cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(5, 5)));
      var k9 = t(cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(9, 9)));
      cv.erode(valid, valid, k9);

      // 3) diff → Otsu clamped on both sides → morphology
      var a = t(new cv.Mat()), b = t(new cv.Mat()), diff = t(new cv.Mat()), bin = t(new cv.Mat());
      cv.GaussianBlur(stdG, a, new cv.Size(5, 5), 0); cv.GaussianBlur(aligned, b, new cv.Size(5, 5), 0);
      cv.absdiff(a, b, diff);
      var otsu = cv.threshold(diff, bin, 0, 255, cv.THRESH_BINARY + cv.THRESH_OTSU);
      var thr = Math.min(Math.max(otsu, o.otsuMin), o.otsuMax);
      if (thr !== otsu) cv.threshold(diff, bin, thr, 255, cv.THRESH_BINARY);
      cv.bitwise_and(bin, valid, bin);
      cv.morphologyEx(bin, bin, cv.MORPH_OPEN, k5);
      cv.morphologyEx(bin, bin, cv.MORPH_CLOSE, k5);

      // half-size copies for the out-of-place search (matchTemplate cost grows with area)
      var sc = o.matchScale, sW = Math.max(1, Math.round(W * sc)), sH = Math.max(1, Math.round(Hh * sc));
      var stdS = t(new cv.Mat()), audS = t(new cv.Mat());
      cv.resize(stdG, stdS, new cv.Size(sW, sH), 0, 0, cv.INTER_AREA); cv.resize(aligned, audS, new cv.Size(sW, sH), 0, 0, cv.INTER_AREA);

      // 4) zones
      var zoneResults = [], wSum = 0, wOk = 0, okCount = 0;
      p.zones.forEach(function (z) {
        var x = Math.max(0, Math.min(W - 1, Math.round(z.x))), y = Math.max(0, Math.min(Hh - 1, Math.round(z.y)));
        var w = Math.max(1, Math.min(W - x, Math.round(z.w))), h = Math.max(1, Math.min(Hh - y, Math.round(z.h)));
        var r = new cv.Rect(x, y, w, h);
        var zb = t(bin.roi(r)), zv = t(valid.roi(r));
        var validPx = cv.countNonZero(zv);
        var changeRatio = cv.countNonZero(zb) / Math.max(validPx, 1);
        var status = 'ok', matchScore = null, offset = null;
        if (validPx < 0.5 * w * h) warnings.push('Zone "' + z.name + '" is partly outside the audit photo.');
        if (changeRatio >= (z.tOk || o.tOk)) {
          // Template = the changed part of the zone in the standard (where the item was), padded.
          var bb = cv.boundingRect(zb), pad = 6;
          var tx = x + bb.x - pad, ty = y + bb.y - pad, tw = bb.width + 2 * pad, th = bb.height + 2 * pad;
          if (bb.width < 16 || bb.height < 16) { tx = x; ty = y; tw = w; th = h; }
          tx = Math.max(0, tx); ty = Math.max(0, ty); tw = Math.min(W - tx, tw); th = Math.min(Hh - ty, th);
          var sr = new cv.Rect(Math.round(tx * sc), Math.round(ty * sc), Math.max(4, Math.round(tw * sc)), Math.max(4, Math.round(th * sc)));
          sr.width = Math.min(sr.width, sW - sr.x); sr.height = Math.min(sr.height, sH - sr.y);
          var tpl = t(stdS.roi(sr)), res = t(new cv.Mat());
          cv.matchTemplate(audS, tpl, res, cv.TM_CCOEFF_NORMED);
          var mm = cv.minMaxLoc(res);
          matchScore = Math.round(mm.maxVal * 1000) / 1000;
          offset = [Math.round(mm.maxLoc.x / sc - tx), Math.round(mm.maxLoc.y / sc - ty)];
          var moved = Math.hypot(offset[0], offset[1]) > o.movedFrac * Math.max(w, h);
          status = (mm.maxVal >= (z.tMatch || o.tMatch) && moved) ? 'misplaced' : 'missing';
          if (status === 'missing') offset = null;
        }
        var wt = Number(z.weight) > 0 ? Number(z.weight) : 1;
        wSum += wt; if (status === 'ok') { wOk += wt; okCount++; }
        zoneResults.push({ zoneId: z.id, status: status, changeRatio: Math.round(changeRatio * 1000) / 1000, matchScore: matchScore, offset: offset });
      });

      // 5) aligned RGBA out (copied before the Mats are deleted)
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
