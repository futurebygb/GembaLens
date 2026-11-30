---
name: wasm-memory-discipline
description: 'Mandatory cv.Mat / Emscripten heap memory rules: delete everything, preallocate per session, scope helpers, detached views, leak tripwires.'
when_to_use: Use whenever writing, reviewing or testing code that creates OpenCV objects, especially per-frame loops.
user-invocable: false
metadata:
  skill-id: S12
  owner: wasm-expert
  shared-with:
  - opencvjs-expert
  - qa-test-engineer
  source: docs/expert-roster.md
---

# Wasm memory discipline (docs/05 §2–3). These rules are mandatory.

- C++ objects live in the Wasm heap (128 MiB initial → 1 GiB max). JS GC does **not** free them. Call `.delete()` on every Mat, MatVector, KeyPointVector, DMatchVector(Vector), ORB, BFMatcher, CLAHE and MOG2.
- Objects that also need delete: `vec.get(i)`, `mat.roi(r)`, `mat.clone()`, and return values of `findHomography`, `getPerspectiveTransform`, `getStructuringElement`, `matFromArray`, `matFromImageData`.
- Objects that don't: Size, Point, Scalar, Rect, moments/minMaxLoc/mean results, KeyPoint/DMatch values.
- **Per-frame loops:** allocate once per session and pass as `dst`. Zero `new` per frame. Delete everything at session end.
- Wrap work in `withScope(t => …)` (track + delete in `finally`), and return plain numbers/arrays, never Mats.
- Never hold `mat.data` across calls that may allocate (heap growth detaches views). Copy out with `.slice()`.
- Leak math: one leaked 640×480 RGBA Mat at 10 fps hits 1 GiB in ~85 s. Wasm memory never shrinks, so recover with `worker.terminate()`.
- Dev tripwire: `cv.HEAP8.length` must be identical after warm-up and after N frames (proven flat in knowledge/opencvjs-expert/examples/02; a leaky loop grew ~896 MB). JS-heap tools (`requestGC`, `JSHeapUsedSize`) do **not** see Wasm leaks.
