---
name: performance-profiling
description: Measure and meet Gemba Lens performance budgets with Chrome DevTools Performance/Memory and working-resolution choices.
when_to_use: Use when something feels slow, before a release, or when choosing image/frame working sizes.
user-invocable: false
metadata:
  skill-id: S15
  owner: wasm-expert
  shared-with:
  - opencvjs-expert
  - frontend-web-engineer
  - qa-test-engineer
  source: docs/expert-roster.md
---

# Performance profiling (docs/05 §5)

Budgets (mid-range laptop; phone ≈ 2–3× slower):
| Task | Target |
|---|---|
| OpenCV init (cached) | < 1.5 s (phone < 4 s) |
| 5S audit end to end at 1280–1600 px | < 1.5 s |
| MOG2 frame at 400×300 | < 15 ms |
| 2-min upload at 10 fps sampling | < 60 s |

- Main thread: no long tasks > 50 ms during processing (Performance panel). If you see one, move the work to the worker.
- Worker: time each stage with `performance.now()` and report it in `diag`.
- Memory: heap snapshot of the worker before/after a 10-min soak should be flat.
- Levers in order: downscale first, reuse Mats, lower ORB features, sample fps, `pyrDown`. Avoid `getImageData` on the main thread per frame.
