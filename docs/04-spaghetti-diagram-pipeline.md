# 04 — Tool B: Spaghetti Diagram (Overhead Video/Webcam → Path → Heatmap → Feet)

> Audience: the CV agent (worker), the media agent (video/webcam frame pump), and the UI agent (calibration and visualization).
> Privacy rule (non-negotiable): **only path points are stored. Never video frames, never faces, never thumbnails of people.**

## 1. Pipeline overview

```
frame source ──► (main thread) grab frame as ImageBitmap ──transfer──► (worker)
   uploaded video: seek-step at fixed sample rate                     resize to ~320–480 px wide
   webcam: requestVideoFrameCallback / rAF                            MOG2.apply → fgMask
                                                                      threshold 200 (drop shadows = 127)
                                                                      OPEN + CLOSE + DILATE
                                                                      findContours → biggest blob ≥ minArea
                                                                      moments → centroid (cx, cy)
                                                                      gate + smooth → append {t, x, y}
                                                                      accumulate heatmap grid
                                         ◄── {t,x,y} + live overlay ──┘   (frame buffer reused, never sent back for storage)
end ─► distance_ft = Σ‖pᵢ−pᵢ₋₁‖ × ftPerPx   ─► store path + calibration + heatmap grid in IndexedDB
```

## 2. Reading video frames into a `cv.Mat`

### 2.1 What the official tutorial does (main-thread only)
The 4.13.0 "Getting Started with Videos" tutorial draws the `<video>` into a canvas and copies the pixels:
```js
let src = new cv.Mat(height, width, cv.CV_8UC4);
context.drawImage(video, 0, 0, width, height);
src.data.set(context.getImageData(0, 0, width, height).data);
```
`cv.VideoCapture(videoElement).read(src)` wraps the same thing. The tutorial says the Mat "should be constructed with cv.CV_8UC4 type and same size as the video," and the video element needs explicit `width`/`height`. It also says to "remember to delete src and dst after when stop." Its loop uses `setTimeout(processVideo, 1000/FPS - elapsed)`.

**Do not use `cv.VideoCapture` in Gemba Lens.** It needs the DOM, so it can't run in a worker, and it ties processing to playback speed.

### 2.2 Gemba Lens frame pump (worker-friendly)

**Uploaded video:** deterministic seek-stepping at a fixed sample rate (e.g. 10 fps is plenty for walking). Results are identical on fast and slow machines, and the UI never freezes.
```js
// main thread
video.src = URL.createObjectURL(file); await video.play(); video.pause();
for (let t = 0; t < video.duration; t += 1 / SAMPLE_FPS) {
  video.currentTime = t;
  await new Promise(r => video.addEventListener('seeked', r, { once: true }));
  const bmp = await createImageBitmap(video, { resizeWidth: WORK_W, resizeHeight: WORK_H });
  await worker.request({ type: 'frame', t, bmp }, [bmp]);   // back-pressure: await the reply
  if (cancelled) break;
}
URL.revokeObjectURL(video.src);
```
**Webcam:** `video.requestVideoFrameCallback(cb)` (Baseline 2024: Chrome/Edge 83+, Safari 15.4+, Firefox 132+), with a `requestAnimationFrame` fallback for older browsers. **Drop frames while the worker is busy.** Never queue them, or memory grows without bound (doc 08).

**Worker side:** draw the bitmap into an `OffscreenCanvas` and copy into a **pre-allocated** Mat.
```js
const oc = new OffscreenCanvas(W, H), ctx = oc.getContext('2d', { willReadFrequently: true });
const frame = new cv.Mat(H, W, cv.CV_8UC4);          // allocate ONCE
function onFrame(bmp) {
  ctx.drawImage(bmp, 0, 0); bmp.close();
  frame.data.set(ctx.getImageData(0, 0, W, H).data);
  ...
}
```

## 3. Background subtraction (MOG2)

From the 4.13.0 tutorial: `new cv.BackgroundSubtractorMOG2(history = 500, varThreshold = 16, detectShadows = true)`. `apply(image, fgmask, learningRate = -1)` returns an 8-bit mask. MOG2 "selects the appropriate number of gaussian distribution for each pixel" and "provides better adaptability to varying scenes due illumination changes." **"The instance … should be deleted manually."**

Gemba Lens settings and tricks:
- `detectShadows = true`, then `cv.threshold(fg, fg, 200, 255, cv.THRESH_BINARY)`. Shadows are marked **127** in the mask, so this drops them and the centroid isn't pulled toward the shadow.
- **Warm-up:** feed the first ~1–2 s (or a "clear-floor" segment the user selects) before recording points, or start with an empty-scene frame. Otherwise the person standing still at frame 0 becomes "background."
- **Learning rate:** the default (`-1`, auto) is OK. If a worker who stands still for a long time "dissolves" into the background, lower it (e.g. `0.001`) once warmed up.
- **Downscale first** (320–480 px wide). MOG2 cost is per pixel, and walking paths don't need HD.
- `getBackgroundImage` is whitelisted. It yields a person-free background, but it is still a picture of the workplace, so treat it as opt-in (see §7).

## 4. Blob → centroid

```js
cv.morphologyEx(fg, fg, cv.MORPH_OPEN, k3);      // remove speckles
cv.morphologyEx(fg, fg, cv.MORPH_CLOSE, k7);     // merge body parts into one blob
cv.findContours(fg, contours, hier, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
let best = null, bestArea = minArea;              // minArea ≈ 0.3–1% of frame, tune per camera height
for (let i = 0; i < contours.size(); i++) {
  const c = contours.get(i); const a = cv.contourArea(c);
  if (a > bestArea) { const m = cv.moments(c, false); best = { x: m.m10 / m.m00, y: m.m01 / m.m00, a }; bestArea = a; }
  c.delete();                                     // every get(i) returns a Mat that must be deleted
}
```
- `cv.moments` returns a plain object (`m00`, `m10`, `m01`, …). No delete is needed.
- **Choosing the person when there are several blobs:** prefer the blob nearest the previous position (with a max-jump gate), then the largest. One tracked person per session keeps the scope realistic. Say so in the UI.
- For a camera that is **not straight overhead**, use the **bottom-center of `boundingRect`** (approximately the feet, i.e. the floor contact point) instead of the centroid. The centroid of an angled person projects beyond where they actually stand.

## 5. Path cleaning

Raw centroids jitter by a few pixels, and summing jitter inflates distance substantially. Apply in order:
1. **Gap handling:** no blob → no point, and mark a gap. Don't interpolate across gaps longer than ~1 s.
2. **Speed gate:** reject a point if the implied speed exceeds ~10 ft/s. Normal walking is around 4–5 ft/s, so a faster jump is a tracking glitch.
3. **Smoothing:** a moving average or median over 3–5 samples, or a simple constant-velocity Kalman filter.
4. **Dead-band:** only count movement larger than ~0.2–0.3 ft between kept points when summing distance (this suppresses "standing still" jitter).

Keep both the **raw** and the **clean** series' lengths in the record, so the report can state how much filtering was applied.

## 6. Two-point calibration: pixels → feet

1. On a frame, the user clicks two points on the **floor** that are a known distance apart (tape marks, floor tiles, a 10 ft line).
2. The user enters the real distance `D` (ft).
3. `ftPerPx = D / hypot(x2 − x1, y2 − y1)`, computed in **working-resolution** pixel coordinates (the same resolution the tracker uses).
4. `distance_ft = Σ hypot(Δx, Δy) × ftPerPx`.

**Accuracy caveats to show next to the result:**
- A single scale factor is valid only if the camera looks **straight down** at a flat floor, and the reference line is roughly at floor level in the same area as the walking. Wide-angle and phone lenses add barrel distortion toward the edges.
- Better (optional v2): a **4-point floor calibration** (the user clicks a rectangle of known W × L ft). Then `cv.getPerspectiveTransform` maps image → floor plan in feet, and each point is transformed with `cv.perspectiveTransform` before measuring. This removes the "must be perfectly overhead" requirement.
- Tracking a blob's centroid from overhead measures head/shoulder movement, which is a good proxy for walking distance.

## 7. Heatmap and rendering

- Accumulate points into a coarse grid (e.g. 64 × 48, as a `Float32Array`). Each sample adds 1 (time-weighted, because samples are evenly spaced in time). Points with a larger dead-band displacement can also add a small "path" weight.
- Render: grid → `cv.Mat` (CV_32F) → `GaussianBlur` → `normalize` to 0–255 → `convertTo` CV_8U → `applyColorMap(COLORMAP_JET or COLORMAP_TURBO)` → alpha-blend over the backdrop. The path is drawn with `polylines`, plus start/end markers, in feet scale.
- **Backdrop options (privacy):**
  1. (default) A plain grid in feet, i.e. a floor-plan look.
  2. The work area's **5S standard photo** if it shares the viewpoint (it has no people, and the user took it intentionally).
  3. Opt-in: the MOG2 `getBackgroundImage()` (person-free by construction), shown to the user for approval before saving.

## 8. Privacy by design (how to make it true, not just claimed)

- Frames exist only as transient `ImageBitmap`/`ImageData`/`cv.Mat` buffers in memory. The worker reuses one `frame` Mat and never posts pixels back for storage.
- No `MediaRecorder` is used anywhere in the codebase.
- Webcam tracks are stopped as soon as the session ends: `stream.getTracks().forEach(t => t.stop())`. The browser camera indicator turns off, which users can verify themselves.
- The `paths` record schema has **no image fields** (doc 06). Add a unit test asserting that the schema doesn't accept a Blob in `paths`.
- No network calls with data. The app is static and all processing is local, so the "100% in the browser" claim is verifiable in DevTools → Network.
- The UI tells the person being filmed what is stored ("only a line of dots, no video").

## 9. Data stored per session (feeds doc 06)

```js
{
  id, workAreaId, label: 'before' | 'after' | string, createdAt,
  source: 'upload' | 'webcam', sampleFps: 10, frameSize: { w, h },
  calibration: { p1: [x, y], p2: [x, y], feet: 10, ftPerPx },
  points: Float32Array /* [t, x, y, t, x, y, …] clean series, working px */,
  stats: { distanceFt, rawDistanceFt, durationS, gaps, pointsKept, pointsRejected },
  heatmap: { cols: 64, rows: 48, data: Float32Array }
}
```
At 10 Hz for 5 minutes that is 3,000 points × 12 bytes ≈ 36 KB, which is negligible.

## Sources

- OpenCV.js "Getting Started with Videos" (4.13.0) — https://docs.opencv.org/4.13.0/dd/d00/tutorial_js_video_display.html
- OpenCV.js "Background Subtraction" (4.13.0) — https://docs.opencv.org/4.13.0/de/df4/tutorial_js_bg_subtraction.html
- OpenCV.js Video Analysis index — https://docs.opencv.org/4.13.0/de/db6/tutorial_js_table_of_contents_video.html
- OpenCV.js Contours (moments, contourArea, boundingRect) — https://docs.opencv.org/4.13.0/d0/d43/tutorial_js_table_of_contents_contours.html
- Z. Zivkovic, *Improved adaptive Gaussian mixture model for background subtraction* (ICPR 2004), cited by the MOG2 tutorial
- MDN, `getUserMedia()` — https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia
- MDN, `HTMLVideoElement.requestVideoFrameCallback()` — https://developer.mozilla.org/en-US/docs/Web/API/HTMLVideoElement/requestVideoFrameCallback
