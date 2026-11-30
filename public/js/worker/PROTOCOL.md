# CV worker RPC protocol

Owner: Tess (wasm-expert). Worker: `public/js/worker/cv-worker.js` (classic, D2). Client: `rpc-client.js` (`CvEngine`).

Request `{ id, type, payload }` → reply `{ id, ok: true, result }` or `{ id, ok: false, error: { name, code, message } }`.
Unsolicited: `{ type: 'ready' }`, `{ type: 'fatal', message }`. Bitmaps and pixel buffers are **transferred**, never copied.

| type | payload | result | timeout |
|---|---|---|---|
| `init` | — | `{ version, initMs, heapBytes, features: { orb, mog2, clahe } }` | 45 s |
| `5s:compare` | `{ std: ImageBitmap, aud: ImageBitmap, zones: Zone[], manual?: { audPts: [[x,y]×4], stdPts: [[x,y]×4] }, opts? }` | `FiveSResult` + `alignedWidth, alignedHeight, alignedPixels: ArrayBuffer (RGBA, transferred)` | 40 s |
| `track:start` | `{ width, height, opts? }` | `{ heapBytes, probePtr }` | 10 s |
| `track:frame` | `{ t, bitmap: ImageBitmap }` (bitmap is drawn at the session size) | `{ t, x, y, area } \| null` | 4 s |
| `track:end` | — | `{ frames, heatmap: { cols, rows, data: Float32Array }, heapBytes, probePtr }` | 10 s |
| `track:cancel` | — | `{ cancelled: true }` | 4 s |
| `diag` | — | `{ heapBytes, probePtr, tracking, frames }` | 5 s |

`Zone = { id, name, x, y, w, h, weight }` in standard-image pixels (working resolution).
`FiveSResult = { alignMethod: 'orb'|'manual', matches, inliers, homography: number[9], thresholdUsed, otsu, zoneResults: [{ zoneId, status: 'ok'|'missing'|'misplaced', changeRatio, matchScore, offset: [dx,dy]|null }], score, okCount, total, warnings: string[] }`.
Alignment failure: `ok: false`, `error.code = 'ALIGN_FAILED'` → the UI offers manual 4-corner alignment.

## Recovery
- Any request that exceeds its timeout rejects with `code: 'TIMEOUT'`; the client then calls `worker.terminate()` (frees the whole Wasm heap), spawns a new worker and re-initializes OpenCV.
- `worker.onerror` / `onmessageerror` reject every pending request.
- Back-pressure: the page awaits each `track:frame` reply before sending the next (upload) or drops frames while busy (webcam).

## Memory contract
Every engine allocates per-session Mats once (`track:start`) and deletes them in `dispose()`. `diag`, `track:start` and `track:end` report `heapBytes` (`cv.HEAP8.length`) and `probePtr` (address of a fresh 64-byte malloc). In a leak-free loop both are unchanged between warm-up and the end of the clip.
