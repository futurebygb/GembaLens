---
name: image-alignment
description: 'Align a 5S audit photo to the standard photo: ORB + BFMatcher knnMatch + ratio test + RANSAC homography with sanity checks, manual 4-corner fallback, warp with valid mask.'
when_to_use: Use when implementing, tuning or testing audit-to-standard alignment in 5S Snap.
user-invocable: false
metadata:
  skill-id: S07
  owner: opencvjs-expert
  shared-with:
  - qa-test-engineer
  source: docs/expert-roster.md
---

# Image alignment (docs/03 §4)

1. Grayscale both images at working size (long side 1280–1600 px).
2. `orb = new cv.ORB(1500)`; `detectAndCompute(gray, new cv.Mat(), kp, des)` for the audit and the standard.
3. `bf = new cv.BFMatcher(cv.NORM_HAMMING, false)`; `bf.knnMatch(desAudit, desStd, knn, 2)`. Keep `m` if `m.distance < 0.75 * n.distance`.
4. ≥ 12 good matches → `H = cv.findHomography(srcAudit, dstStd, cv.RANSAC, 4.0, inlierMask)` (audit → standard).
5. **Reject H** if: empty; inliers < 15 or ratio < 25%; warped audit corners (`cv.perspectiveTransform`) not convex; area ratio outside 0.5–2.0; degenerate determinant. Then fall back.
6. **Manual fallback:** the user taps 4 landmarks on the audit, matching 4 landmarks saved on the standard → `cv.getPerspectiveTransform(srcQ, dstQ)`. Optional refine: `cv.findTransformECC`.
7. `cv.warpPerspective(audit, aligned, H, stdSize, cv.INTER_LINEAR, cv.BORDER_CONSTANT, new cv.Scalar())`. Warp an all-255 mask the same way (`INTER_NEAREST`), then erode it 3 px → `valid` mask.
8. Store `alignMethod`, `inliers`, `homography` (9 numbers) on the audit.
Delete: orb, bf, knn (+ each `knn.get(i)`), keypoint vectors, descriptors, point Mats, inlierMask, H after use.
