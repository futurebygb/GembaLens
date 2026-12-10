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
`FiveSResult = { alignMethod: 'orb'|'manual', matches, inliers, homography: number[9], thresholdUsed, otsu, zoneResults: ZoneResult[], score, okCount, total, warnings: string[] }`.

`ZoneResult` (5S Snap engine v2, `public/js/cv/five-s.js` @ fb63b5b; the worker passes it through unchanged, verified in Chromium):

| field | type | meaning |
|---|---|---|
| `zoneId` | string | the `Zone.id` |
| `status` | `'ok'\|'missing'\|'misplaced'` | the judgment |
| `reason` | `null\|'at-home-structure'\|'found-elsewhere'\|'color-mismatch'\|'changed-missing'` | `null`: ok, the zone barely changed. `'at-home-structure'`: ok, the zone changed but the tool's shape and color are still at home. `'found-elsewhere'`: misplaced, found elsewhere in the photo. `'color-mismatch'`: misplaced, the same shape is in the slot but the color is wrong (look-alike). `'changed-missing'`: missing. |
| `changeRatio` | number 0..1 (3 dp) | changed fraction of the zone's valid pixels |
| `matchScore` | number (3 dp) \| `null` | best color NCC of the whole-photo search; `null` when the zone is ok (no search ran) |
| `offset` | `[dx, dy]` \| `null` | standard-image px from home to where the tool was found. **Set only when `reason === 'found-elsewhere'`**, otherwise `null` |
| `homeScore` | number −1..1 (3 dp) | gray NCC of the standard tool at home (±`homeShift` px). `-1` = not measured (the search window was clipped) |
| `colorDiff` | integer 0..200 | median CIE Lab ΔE over the tool pixels at home after the local lighting gain. `200` = no comparable pixels (or ΔE ≥ 200, clamped) |
| `debug` | object | **only when `opts.debug` is true** (dev/tuning). Raw features, shape not part of the contract: do not use it in the UI or store it |

Alignment failure: `ok: false`, `error.code = 'ALIGN_FAILED'` → the UI offers manual 4-corner alignment.

## Recovery
- Any request that exceeds its timeout rejects with `code: 'TIMEOUT'`; the client then calls `worker.terminate()` (frees the whole Wasm heap), spawns a new worker and re-initializes OpenCV.
- `worker.onerror` / `onmessageerror` reject every pending request.
- Back-pressure: the page awaits each `track:frame` reply before sending the next (upload) or drops frames while busy (webcam).

## Memory contract
Every engine allocates per-session Mats once (`track:start`) and deletes them in `dispose()`. `diag`, `track:start` and `track:end` report `heapBytes` (`cv.HEAP8.length`) and `probePtr` (address of a fresh 64-byte malloc). In a leak-free loop both are unchanged between warm-up and the end of the clip.
