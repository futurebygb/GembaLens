# Media capture and the frame pump

## Webcam: getUserMedia
Source: [MDN, getUserMedia()](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia)

- Secure contexts only. "in insecure contexts, navigator.mediaDevices is undefined".
- Errors: `NotAllowedError` (denied, or blocked by Permissions Policy), `NotFoundError` ("matching media is not available"), `OverconstrainedError` (when using `min`/`max`/`exact`, which "are inherently mandatory"), plus `TypeError` in insecure contexts. Chromium also reports `NotReadableError` when the device is busy.
- Prefer non-mandatory constraints: `video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: { ideal: 'environment' } }`. The rear camera is `facingMode: { exact: "environment" }` if you must require it.
- Release the camera with `stream.getTracks().forEach(t => t.stop())`. Browsers must show an in-use indicator, which disappears when every track has stopped.

## Per-frame callback: requestVideoFrameCallback
Source: [MDN, HTMLVideoElement.requestVideoFrameCallback()](https://developer.mozilla.org/en-US/docs/Web/API/HTMLVideoElement/requestVideoFrameCallback)

"registers a callback function that runs when a new video frame is sent to the compositor. This enables developers to perform efficient operations on each video frame." **Baseline 2024**: Chrome/Edge 83+, Firefox 132+, Safari 15.4+. Use a `requestAnimationFrame` fallback for older browsers. Webcam rule: **drop frames while the worker is busy.**

## ImageBitmap for the worker
Source: [MDN, createImageBitmap()](https://developer.mozilla.org/en-US/docs/Web/API/Window/createImageBitmap)

Accepts `HTMLVideoElement`, `Blob`, `HTMLCanvasElement`, `OffscreenCanvas`, `ImageData`, `VideoFrame`. Options: `imageOrientation: 'from-image'` ("Image oriented according to EXIF orientation metadata, if present (default)"), `resizeWidth`, `resizeHeight`, `resizeQuality`. Downscale **here**, before transfer, to the tracking working size (320–480 px wide).

## Uploaded video: deterministic seek-stepping (proven in `../examples/02-seek-stepping-frame-pump.html`)
```js
for (let i = 0; i < Math.floor(video.duration * fps); i++) {
  video.currentTime = i / fps;
  await new Promise(r => video.addEventListener('seeked', r, { once: true }));
  const bmp = await createImageBitmap(video, { resizeWidth: W, resizeHeight: H });
  await rpc.call('track:frame', { t: i / fps, bitmap: bmp }, [bmp]);   // AWAIT = back-pressure
}
```
Verified: on a 2.08 s clip at 10 fps → 20 frames, never more than 1 in flight, and the measured positions follow the true motion.

**Gotcha (observed):** WebM files written by `MediaRecorder` can report `duration === Infinity`. Seek to a huge time (`currentTime = 1e9`) and wait for `durationchange` before stepping. Phone MP4s normally report a finite duration.

## Images: decode, downscale, save
- Decode photos with `createImageBitmap(file, { imageOrientation: 'from-image' })`, so phone EXIF rotation is respected.
- Save with `OffscreenCanvas.convertToBlob({ type: 'image/jpeg', quality: 0.85 })` (MDN OffscreenCanvas: `convertToBlob()` "Creates a Blob object representing the image contained in the canvas").
- Close every ImageBitmap you own (`bmp.close()`) and revoke every `URL.createObjectURL`.
