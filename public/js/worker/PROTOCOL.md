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

## Errors
Every failure replies `{ id, ok: false, error: { name, code, message, details? } }`; the client rejects with an `EngineError` carrying the same `name`, `code`, `message` and `details` (`null` when absent). `details` is plain data only (dropped to `null` if not structured-cloneable): never Mats, never pixels.

| code | from | meaning / UI action |
|---|---|---|
| `ALIGN_FAILED` | `five-s.js` (`name: 'AlignError'`) | ORB alignment failed or was unreliable. `details`: `{ features?: [std, aud], matches?, inliers? }`. The UI offers manual 4-corner alignment. |
| `BAD_ZONE` | `five-s.js` | A zone is invalid for this photo (e.g. outside the image or too small). `details` per opencvjs-expert's five-s.js. The UI asks the user to fix the zone. Passed through unchanged. |
| `CV_EXCEPTION` | worker (`name: 'CvException'`) | OpenCV threw a C++ exception (Emscripten throws it as a bare number: the exception pointer). `message: 'OpenCV error inside the vision engine (code <ptr>)'`, `details: { ptr, what }` where `what` is the OpenCV text from `cv.exceptionFromPtr` (≤ 300 chars, dev diagnostics only, may be `null`). The worker resets the Wasm stack pointer, so the engine stays usable: no restart needed. A bug in our pipeline, not user error. |
| `NO_SESSION` | worker | `track:frame` / `track:end` without `track:start`. |
| `TIMEOUT` | client | The request exceeded its timeout; the engine was restarted (see Recovery). |
| `RESTARTED` / `STOPPED` | client | Pending requests failed because the engine was restarted / stopped. |
| `INIT_FAILED` / `WORKER_ERROR` / `MESSAGE_ERROR` / `POST_FAILED` | client | OpenCV failed to load / the worker crashed / a reply could not be deserialized / `postMessage` threw (e.g. a detached bitmap). |

Unknown message types reply `name: 'Error'` with no `code`.

## Recovery
- Any request that exceeds its timeout rejects with `code: 'TIMEOUT'`; the client then calls `worker.terminate()` (frees the whole Wasm heap), spawns a new worker and re-initializes OpenCV.
- `worker.onerror` / `onmessageerror` reject every pending request.
- Back-pressure: the page awaits each `track:frame` reply before sending the next (upload) or drops frames while busy (webcam).

## Memory contract
Every engine allocates per-session Mats once (`track:start`) and deletes them in `dispose()`. `diag`, `track:start` and `track:end` report `heapBytes` (`cv.HEAP8.length`) and `probePtr` (address of a fresh 64-byte malloc). In a leak-free loop both are unchanged between warm-up and the end of the clip.
