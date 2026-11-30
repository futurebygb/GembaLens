---
name: opencvjs-api
description: 'OpenCV.js API fluency for Gemba Lens: Mat types, vectors, helper functions, what exists in the 4.13 build and what cannot run in a worker.'
when_to_use: Use when writing or reviewing any code that calls cv.*.
user-invocable: false
metadata:
  skill-id: S06
  owner: opencvjs-expert
  shared-with:
  - wasm-expert
  - qa-test-engineer
  source: docs/expert-roster.md
---

# OpenCV.js API

- Whitelist verified at 4.13.0 (docs/02 §1.1): cvtColor, createCLAHE/CLAHE, GaussianBlur, medianBlur, ORB, AKAZE, BFMatcher, DescriptorMatcher.match/knnMatch, findHomography, perspectiveTransform, getPerspectiveTransform, warpPerspective, findTransformECC, absdiff, threshold, countNonZero, bitwise_*, morphologyEx, getStructuringElement, erode/dilate, findContours, contourArea, boundingRect, drawContours, moments, fillPoly, polylines, matchTemplate, minMaxLoc, BackgroundSubtractorMOG2 (+getBackgroundImage), applyColorMap, normalize, resize, pyrDown, split/merge, mean/meanStdDev.
- **Not available:** estimateAffinePartial2D, the generic Tracker API.
- **DOM-only helpers. Never use them in the worker:** `cv.imread`, `cv.imshow`, `cv.VideoCapture`. In the worker: `cv.matFromImageData(imageData)` or `mat.data.set(imageData.data)` into a preallocated `CV_8UC4` Mat.
- Constructors: `new cv.Mat()`, `new cv.Mat(rows, cols, type)`, `cv.Mat.zeros(r, c, type)` (static, no `new`), `cv.matFromArray(n, 1, cv.CV_32FC2, flat)`, `new cv.ORB(n)`, `new cv.BFMatcher(cv.NORM_HAMMING, false)`, `new cv.CLAHE(clip, new cv.Size(8,8))`, `new cv.BackgroundSubtractorMOG2(500, 16, true)`.
- Vectors: `cv.MatVector`, `cv.KeyPointVector`, `cv.DMatchVector`, `cv.DMatchVectorVector`. `.size()`, `.get(i)` (returns a **new wrapper**: delete it), `.set(i, m)`.
- Value types (no delete): `cv.Size`, `cv.Point`, `cv.Scalar`, `cv.Rect`, results of `cv.moments`, `cv.minMaxLoc`, `cv.mean`, and `KeyPoint`/`DMatch` read from vectors.
- All memory rules: see `wasm-memory-discipline`.
