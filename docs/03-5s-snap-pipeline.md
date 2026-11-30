# 03 — Tool A: 5S Snap (Standard Photo → Aligned Audit → Zone Status → Score)

> Audience: the CV agent implementing the 5S pipeline in the worker, and the UI agent building the zone editor and results view.
> All functions below were verified to exist in the OpenCV.js 4.13.0 whitelist (see doc 02).

## 1. Pipeline overview

```
STANDARD (once per work area)                    AUDIT (repeated)
──────────────────────────────                   ─────────────────────────────────────
photo → downscale (≤1600 px long side)           photo → downscale
      → user draws named zones (rect/polygon)          → color normalize (white card or CLAHE)
      → optional: user marks white card ROI            → ORB detect+compute (audit & standard)
      → store image Blob + zones                       → BFMatcher knnMatch + ratio test
                                                       → findHomography(RANSAC) → sanity checks
                                                         └─ fail → MANUAL 4-corner → getPerspectiveTransform
                                                       → warpPerspective audit → standard frame (+ valid mask)
                                                       → absdiff → threshold → morphology → contours
                                                       → per zone: change ratio → OK / matchTemplate → OUT OF PLACE / MISSING
                                                       → score + overlay → save audit
```

Run the whole thing **in the Web Worker** (doc 05). The main thread only decodes images, sends `ImageData`/`ImageBitmap`, and draws results.

## 2. Image intake

- Decode with `createImageBitmap(file, { imageOrientation: 'from-image' })` so phone EXIF rotation is respected. Downscale to a working size (e.g. 1280–1600 px long side). ORB and diffing at 12 MP are slow and waste heap.
- Store the **standard** as a JPEG Blob (`OffscreenCanvas.convertToBlob({ type: 'image/jpeg', quality: 0.85 })`) plus a small thumbnail.
- Coordinates of zones are stored in **standard-image pixel space at working resolution** (or normalized 0–1). Pick one convention and keep it everywhere.

## 3. Color and lighting normalization (required)

Audits happen at different times of day, under different lights, with different phone white balance. Raw `absdiff` would flag the whole image. Use two layers:

### 3.1 White reference card (best, when available)
The user places a white/grey card (or a printed card with a gray patch) in a fixed spot inside the area and marks its ROI once on the standard. For each audit, after alignment, the same ROI lands on the card.

```js
// per-channel gain so the audit card matches the standard card
const stdMean = cv.mean(stdRGB.roi(cardRect));    // [R,G,B,A]
const audMean = cv.mean(audRGB.roi(cardRect));
const ch = new cv.MatVector(); cv.split(audRGB, ch);
for (let i = 0; i < 3; i++) { const c = ch.get(i); c.convertTo(c, -1, stdMean[i] / Math.max(audMean[i], 1), 0); ch.set(i, c); c.delete(); }
cv.merge(ch, audRGB); ch.delete();
```
(Remember that `roi()` returns a Mat view that must also be `.delete()`d. Hold it in a variable.)

### 3.2 CLAHE on the lightness channel (always)
Convert to Lab, equalize **only L** with CLAHE, keep a/b. This evens out local brightness and shadows without inventing colors.

```js
const lab = new cv.Mat(); cv.cvtColor(rgb, lab, cv.COLOR_RGB2Lab);
const planes = new cv.MatVector(); cv.split(lab, planes);
const L = planes.get(0);
const clahe = new cv.CLAHE(2.0, new cv.Size(8, 8));   // clipLimit, tileGridSize
clahe.apply(L, L); planes.set(0, L);
cv.merge(planes, lab);
// …use lab (or L) for diffing…
L.delete(); planes.delete(); clahe.delete(); lab.delete();
```
- `clipLimit` around 2–3 and an 8×8 grid are standard starting points. Expose them in a hidden "advanced" panel for tuning.
- Fallback when there is no card: a **gray-world** white balance (scale each channel so its mean equals the overall mean), then CLAHE.
- Diff on **L plus a weighted a/b** distance (or on CLAHE-gray) rather than raw RGB, so a pure brightness change is not counted as an object change.

## 4. Alignment: ORB + BFMatcher + homography

The audit photo is never taken from exactly the same spot. Align the **audit to the standard** so zones (defined on the standard) fall on the right pixels.

```js
const orb = new cv.ORB(1500);                         // nfeatures
const kpS = new cv.KeyPointVector(), desS = new cv.Mat();
const kpA = new cv.KeyPointVector(), desA = new cv.Mat();
const none = new cv.Mat();
orb.detectAndCompute(stdGray, none, kpS, desS);
orb.detectAndCompute(audGray, none, kpA, desA);

const bf = new cv.BFMatcher(cv.NORM_HAMMING, false);  // ORB = binary descriptors → Hamming
const knn = new cv.DMatchVectorVector();
bf.knnMatch(desA, desS, knn, 2);                      // query = audit, train = standard

const src = [], dst = [];
for (let i = 0; i < knn.size(); i++) {
  const pair = knn.get(i);
  if (pair.size() >= 2) {
    const m = pair.get(0), n = pair.get(1);
    if (m.distance < 0.75 * n.distance) {             // Lowe ratio test
      const a = kpA.get(m.queryIdx).pt, s = kpS.get(m.trainIdx).pt;
      src.push(a.x, a.y); dst.push(s.x, s.y);
    }
  }
  pair.delete();
}
let H = null;
if (src.length / 2 >= 12) {
  const srcM = cv.matFromArray(src.length / 2, 1, cv.CV_32FC2, src);
  const dstM = cv.matFromArray(dst.length / 2, 1, cv.CV_32FC2, dst);
  const inliers = new cv.Mat();
  H = cv.findHomography(srcM, dstM, cv.RANSAC, 4.0, inliers);   // audit → standard
  const inlierCount = cv.countNonZero(inliers);
  // …sanity checks below… then delete srcM, dstM, inliers
}
// delete orb, bf, knn, kpS, kpA, desS, desA, none
```

### 4.1 Sanity checks (reject a bad H and go to manual)
A RANSAC homography can be "valid" and still wrong. Reject if any of the following is true:
- `H` is empty, or the inlier count is below ~15, or the inlier ratio is below ~25%.
- The audit image's 4 corners, transformed with `cv.perspectiveTransform`, form a **non-convex** or self-intersecting quad.
- The warped-area / standard-area ratio is outside roughly 0.5–2.0 (a huge scale change means it is probably wrong).
- `|det(H[0..1,0..1])|` is near 0 or very large.

Store `alignMethod`, `inliers`, and `H` (9 numbers) with the audit for traceability.

### 4.2 Manual 4-corner fallback
Show the audit and the standard side by side. The user clicks the **same 4 landmarks** (e.g. the corners of a table or shadow board) in both, in the same order.
```js
const srcQ = cv.matFromArray(4, 1, cv.CV_32FC2, auditPts.flat());
const dstQ = cv.matFromArray(4, 1, cv.CV_32FC2, stdPts.flat());
const M = cv.getPerspectiveTransform(srcQ, dstQ);
```
Better UX: the user picks the 4 landmarks on the **standard once**. Those are saved, and in each audit the user only clicks the same 4 on the audit photo. Optionally refine with `cv.findTransformECC` (whitelisted) starting from the manual H.

### 4.3 Warp + valid-area mask
```js
const aligned = new cv.Mat();
cv.warpPerspective(audRGB, aligned, H, new cv.Size(stdW, stdH), cv.INTER_LINEAR, cv.BORDER_CONSTANT, new cv.Scalar());
// valid mask: warp an all-255 image the same way, so the black border is not counted as "change"
const ones = new cv.Mat(audH, audW, cv.CV_8UC1, new cv.Scalar(255));
const valid = new cv.Mat(); cv.warpPerspective(ones, valid, H, new cv.Size(stdW, stdH), cv.INTER_NEAREST);
cv.erode(valid, valid, kernel3);  // shave the interpolated edge
```
`warpPerspective` per the 4.13 docs: `(src, dst, M[3×3 CV_64FC1], dsize, flags=INTER_LINEAR|INTER_NEAREST [+WARP_INVERSE_MAP], borderMode, borderValue)`.

## 5. Change detection: diff → threshold → morphology → contours

```js
cv.GaussianBlur(stdL, stdL, new cv.Size(5, 5), 0);   // suppress sensor noise / JPEG blocks
cv.GaussianBlur(audL, audL, new cv.Size(5, 5), 0);
const diff = new cv.Mat(); cv.absdiff(stdL, audL, diff);
const bin = new cv.Mat();
cv.threshold(diff, bin, 0, 255, cv.THRESH_BINARY + cv.THRESH_OTSU);  // or a fixed 25–40 on 8-bit
cv.bitwise_and(bin, valid, bin);
const k = cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(5, 5));
cv.morphologyEx(bin, bin, cv.MORPH_OPEN, k);    // remove speckles
cv.morphologyEx(bin, bin, cv.MORPH_CLOSE, k);   // fill holes in objects
const contours = new cv.MatVector(), hier = new cv.Mat();
cv.findContours(bin, contours, hier, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
// keep contours with contourArea > minArea (e.g. 0.1% of image); draw them in the overlay
```
- **Otsu caveat:** if almost nothing changed, Otsu still splits the noise into two classes. Clamp the threshold with a minimum (e.g. `max(otsu, 20)`): run Otsu, read the returned threshold value, and re-threshold if it is too low.
- Small residual misalignment creates thin edge lines. The OPEN step and a minimum contour area handle most of this. A 3–5 px dilation of the *standard's* edges as an "ignore" mask is a further option.

## 6. Per-zone classification

For each zone, build a mask (`cv.fillPoly` for polygons, or an ROI for rectangles).

1. `changeRatio = countNonZero(bin ∧ zoneMask) / countNonZero(zoneMask ∧ valid)`
2. If `changeRatio < T_ok` (start at 0.12–0.20, tunable per zone) → **OK**.
3. Otherwise, decide **missing** vs **out of place**: take the zone's patch from the *standard* (normalized) and `cv.matchTemplate` it (`TM_CCOEFF_NORMED`) inside a search window in the aligned audit (the zone's bbox expanded by ~1–2× its size, clipped to the image). Get the best score and location with `cv.minMaxLoc`.
   - Best score ≥ `T_match` (start at ~0.6–0.7) **and** the location is offset from the home position by more than ~25% of zone size → **OUT OF PLACE** (store `offset` so the UI can draw an arrow from the found position to home).
   - Else → **MISSING**.
4. Optional **Sort/clutter** check: large contours that do not overlap any zone → "unexpected item" markers (not part of the score by default).

Limitations to state in the UI and report: rotation-heavy moves (an item rotated 90° away from home) may defeat template matching. Look-alike items can be confused. Glare and reflections on shiny tools can trigger false "change." Each zone's thresholds should be editable.

## 7. Score

`score = round(100 × Σ w_i·[status_i = OK] / Σ w_i)`, with default weights of 1. Store per-zone `{zoneId, status, changeRatio, matchScore, offset}` so the report can show *which* items drive the score, not just the number.

## 8. Memory hygiene checklist for this pipeline

Every one of these must be deleted in a `finally`: `src/dst/gray/lab` Mats, `MatVector`s from `split` and `findContours` (and every `contours.get(i)` / `planes.get(i)`), `KeyPointVector`s, descriptor Mats, `DMatchVectorVector` and each `knn.get(i)`, `ORB`, `BFMatcher`, `CLAHE`, `H`, the `inliers`, `valid`, and `kernel` Mats, and every `.roi()` view. See doc 05 for a `using`-style helper that makes this hard to get wrong.

## Sources

- OpenCV.js Image Processing index (4.13.0): color spaces, geometric transformations, thresholding, smoothing, morphology, contours, histograms (CLAHE), template matching — https://docs.opencv.org/4.13.0/d2/df0/tutorial_js_table_of_contents_imgproc.html
- Geometric Transformations (warpPerspective / getPerspectiveTransform signatures) — https://docs.opencv.org/4.13.0/dd/d52/tutorial_js_geometric_transformations.html
- Morphological ops — https://docs.opencv.org/4.13.0/d4/d76/tutorial_js_morphological_ops.html
- Thresholding — https://docs.opencv.org/4.13.0/d7/dd0/tutorial_js_thresholding.html
- Contours — https://docs.opencv.org/4.13.0/d0/d43/tutorial_js_table_of_contents_contours.html
- Feature Matching + Homography (algorithm reference; Python tutorial, same API) — https://docs.opencv.org/5.0/py_tutorials/py_features/py_feature_homography/py_feature_homography.html
- Whitelist confirming ORB / BFMatcher / knnMatch / findHomography / createCLAHE / matchTemplate in JS — https://github.com/opencv/opencv/blob/4.13.0/platforms/js/opencv_js.config.py
