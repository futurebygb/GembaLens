// Video frame pump for the Spaghetti tool. Owner: Rio (frontend-web-engineer). docs/04 section 2.2.
// Verified in Chromium (2026-11-30): (1) the <video> must be attached to the document, (2) wait for
// 'loadeddata', (3) after 'seeked', draw the video into a canvas and transferToImageBitmap():
// a bare createImageBitmap(video) returned a stale first frame. Frames are never stored.

export function workSize(vw, vh, maxW = 640) {
  const w = Math.min(maxW, vw) & ~1; return { w, h: Math.max(2, Math.round(vh * w / vw) & ~1) };
}

export async function loadVideo(video, src) {
  video.muted = true; video.playsInline = true; video.preload = 'auto';
  await new Promise((resolve, reject) => {
    const ok = () => { off(); resolve(); }, bad = () => { off(); reject(new Error("This video format can't be played here. Try an MP4 or WebM file.")); };
    const off = () => { video.removeEventListener('loadeddata', ok); video.removeEventListener('error', bad); };
    video.addEventListener('loadeddata', ok); video.addEventListener('error', bad);
    video.src = src;
  });
  if (!Number.isFinite(video.duration)) {           // some WebM files report Infinity until seeked to the end
    video.currentTime = 1e9; await new Promise((r) => video.addEventListener('durationchange', r, { once: true }));
  }
  if (!video.videoWidth) throw new Error('This video has no picture.');
}

export function seekTo(video, t) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { video.removeEventListener('seeked', done); reject(new Error('The video stopped responding while seeking.')); }, 8000);
    const done = () => { clearTimeout(timer); resolve(); };
    video.addEventListener('seeked', done, { once: true });
    video.currentTime = t;
  });
}

/** Draw the current video frame at the working size into a transferable ImageBitmap. */
export function grab(video, canvas) {
  // Frames sent to the worker must be CPU-backed: GPU-backed bitmaps closed in a worker crash WebKit's cross-thread GPU cache.
  const ctx = canvas.getContext('2d', { willReadFrequently: true }); ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  return canvas.transferToImageBitmap();
}

/**
 * Deterministic seek-stepping at `fps`. onFrame(t, bitmap) must resolve before the next seek
 * (back-pressure: at most one frame in flight). Returns the number of frames sent.
 */
export async function pumpVideo(video, { fps = 10, w, h, onFrame, onProgress = () => {}, signal }) {
  const n = Math.max(1, Math.floor(video.duration * fps));
  const canvas = new OffscreenCanvas(w, h);
  for (let i = 0; i < n; i++) {
    if (signal && signal.aborted) return i;
    const t = i / fps;
    await seekTo(video, t);
    await onFrame(t, grab(video, canvas));
    onProgress((i + 1) / n);
  }
  return n;
}

export const CAMERA_CONSTRAINTS = { video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 }, facingMode: { ideal: 'environment' } }, audio: false };

/** getUserMedia with plain-language errors (docs/design/ux/flows.md section 4). */
export async function openCamera() {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    throw Object.assign(new Error('The camera needs a secure (https) page. Open Gemba Lens from its https address.'), { code: 'insecure' });
  }
  try { return await navigator.mediaDevices.getUserMedia(CAMERA_CONSTRAINTS); }
  catch (e) {
    if (e.name === 'OverconstrainedError') return navigator.mediaDevices.getUserMedia({ video: true, audio: false });
    const msg = {
      NotAllowedError: "Camera access is off for this site. Turn it on in the address bar's site settings, then try again.",
      SecurityError: "Camera access is off for this site. Turn it on in the address bar's site settings, then try again.",
      NotFoundError: 'No camera found. You can upload a video instead.',
      NotReadableError: 'Another app is using the camera. Close it and try again.',
      AbortError: 'Another app is using the camera. Close it and try again.',
    }[e.name] || `The camera could not start (${e.name}).`;
    throw Object.assign(new Error(msg), { code: e.name });
  }
}
export function stopStream(stream) { if (stream) stream.getTracks().forEach((t) => t.stop()); }
