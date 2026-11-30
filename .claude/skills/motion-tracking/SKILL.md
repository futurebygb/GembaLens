---
name: motion-tracking
description: 'Spaghetti Diagram tracking: MOG2 background subtraction, shadow removal, blob selection, moments centroid, gating, smoothing, heatmap accumulation.'
when_to_use: Use when implementing or tuning person tracking from overhead video/webcam frames.
user-invocable: false
metadata:
  skill-id: S10
  owner: opencvjs-expert
  shared-with:
  - qa-test-engineer
  source: docs/expert-roster.md
---

# Motion tracking (docs/04 §3–5, §7)

- Work at 320–480 px width. Session-scoped, allocated once: frame (CV_8UC4), gray/small, fg, kernels, `mog2 = new cv.BackgroundSubtractorMOG2(500, 16, true)`.
- Per frame: `mog2.apply(small, fg)` → `threshold(fg, fg, 200, 255, BINARY)` (drops shadows = 127) → OPEN 3×3 → CLOSE 7×7 → `findContours(RETR_EXTERNAL)`.
- Choose the blob: area ≥ minArea (0.3–1% of frame). Prefer the one nearest the previous point (within the max-jump gate), else the largest. `m = cv.moments(c)`; `cx = m.m10/m.m00`, `cy = m.m01/m.m00`. For angled cameras use the bottom-center of `boundingRect`.
- Warm-up 1–2 s before recording. If a still worker fades into the background, lower the learning rate (e.g. 0.001) after warm-up.
- Cleaning: gaps (> 1 s, no interpolation) → speed gate (> 10 ft/s rejected) → median/moving average over 3–5 → dead-band 0.2–0.3 ft for distance.
- Heatmap: 64×48 `Float32Array`, +1 per sample (time-weighted). Render: blur → normalize → 8U → `applyColorMap` → blend over the **blank feet grid** (D5).
- One tracked person per session (stated in the UI).
