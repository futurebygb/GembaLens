---
name: canvas-image-io
description: 'Canvas 2D and image I/O for Gemba Lens: decoding with EXIF orientation, downscaling, JPEG blobs, editor hit-testing, overlay compositing.'
when_to_use: Use when loading photos, building the zone/corner/calibration editors, or drawing overlays and the feet grid.
user-invocable: false
metadata:
  skill-id: S28
  owner: frontend-web-engineer
  shared-with:
  - opencvjs-expert
  - ui-designer-apple-liquid-glass
  source: docs/expert-roster.md
---

# Canvas 2D and image I/O

- Decode: `createImageBitmap(file, { imageOrientation: 'from-image' })`. Downscale to the working size (long side ≤ 1600 for 5S, 320–480 px wide for tracking) with `resizeWidth/resizeHeight` or a canvas draw.
- Save: `OffscreenCanvas.convertToBlob({ type: 'image/jpeg', quality: 0.85 })` → the `images` store. Make thumbnails ~320 px.
- Coordinates: zones/points are stored in **standard working-resolution pixels**. Convert view ↔ image with one transform (scale + pan + devicePixelRatio).
- Editors: hit-test handles in image space. Snap-free by default. Show a magnifier loupe for precise taps.
- Overlays come from the worker as `ImageBitmap` or as geometry (preferred: draw vectors on the main canvas for crispness).
- Feet grid (D5): drawn from `ftPerPx` and the frame size. Labels in ft.
- Revoke every `URL.createObjectURL` and `close()` every ImageBitmap you own.
