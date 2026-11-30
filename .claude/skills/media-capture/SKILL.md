---
name: media-capture
description: 'Webcam and video input for the Spaghetti tool: getUserMedia on HTTPS, error handling, deterministic seek-stepping, requestVideoFrameCallback, releasing the camera.'
when_to_use: Use when implementing webcam capture, video upload processing, or the frame pump to the CV worker.
user-invocable: false
metadata:
  skill-id: S29
  owner: frontend-web-engineer
  shared-with:
  - wasm-expert
  - privacy-security-reviewer
  - ux-designer-apple-hig
  source: docs/expert-roster.md
---

# Media capture (docs/04 §2, docs/07 §3)

- `getUserMedia` needs a secure context (HTTPS on Netlify, localhost in dev). Otherwise `navigator.mediaDevices` is undefined.
- Constraints: `{ video: { width:{ideal:1280}, height:{ideal:720}, frameRate:{ideal:30}, facingMode:{ideal:'environment'} }, audio:false }`.
- Errors → copy: NotAllowedError (site settings), NotFoundError (no camera), NotReadableError (in use by another app), OverconstrainedError (use `ideal`), TypeError (insecure context).
- **Upload:** deterministic seek-stepping at `sampleFps` (default 10): set `currentTime`, await `seeked`, `createImageBitmap(video, {resizeWidth, resizeHeight})`, transfer to the worker, **await the reply**, then continue. Cancel support.
- **Webcam:** `requestVideoFrameCallback` (Baseline 2024), with rAF fallback. **Drop frames while the worker is busy.**
- Never use MediaRecorder. Never store frames. On stop or page hide: `stream.getTracks().forEach(t => t.stop())`.
