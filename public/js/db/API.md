# Library data API (`public/js/db/`)

Owner: Dana (indexeddb-expert). Database `gembalens`, version **1** (D3). Schema: docs/06 §2.

| Function | Notes |
|---|---|
| `setDBHandlers({ onBlocked, onVersionChange, onClose })` | UI callbacks. `onVersionChange` fires after this tab closed its connection because another tab opened a newer version. |
| `getDB()` / `closeDB()` / `openDB(opts)` | `openDB` accepts `{ name, version, migrations, onBlocked, onVersionChange }` (used by tests). Errors are `DBError` with `code` `VERSION`, `QUOTA`, `UNAVAILABLE`, `PRIVACY`, `INVALID`, `IMPORT`. |
| `assertPersistable(workAreaId)` | Throws `DBError` code `INVALID` ("session-only") when the id starts with `mem-`. Session-only work areas are never persisted: `saveStandard`, `saveAudit`, `savePath`, `saveReport` (and the internal `touch`) call it first, before any transaction, so they reject with that error. No work-area existence lookup is done. |
| `listWorkAreas()`, `getWorkArea(id)`, `createWorkArea({ name, description })`, `updateWorkArea(id, patch)`, `deleteWorkArea(id)` | Delete cascades to standards, audits, paths, reports and their images in one transaction. |
| `saveStandard({ workAreaId, image, thumb, zones, sample })` | `image`/`thumb` = `{ blob: Blob, width, height }` (the layer does `await blob.arrayBuffer()` itself, before the transaction); zones `{ id?, name, x, y, w, h, weight }` in standard pixels. Sets the area's `activeStandardId`. |
| `getStandard(id)`, `getActiveStandard(workAreaId)`, `getImage(id)` | `getImage` returns `{ id, ownerId, kind, blob: Blob, type, width, height, ... }`: always a Blob on `.blob`, whichever shape is stored. |
| `saveAudit({ workAreaId, standardId, label, alignMethod, homography, inliers, matches, zoneResults, zoneNames, score, okCount, total, thumb, overlay })` | Thumb/overlay JPEGs go to `images`. |
| `listAudits(areaId)`, `getAudit`, `deleteAudit` | newest first |
| `savePath({ workAreaId, label, source, sampleFps, frameSize, calibration, points: Float32Array, stats, heatmap })` | **Numbers only.** `assertNoPixels` rejects Blob/ImageData/ImageBitmap, raw buffers, image data URLs and image-like keys (PRIV-01). |
| `listPaths`, `getPath`, `deletePath` | |
| `saveReport({ workAreaId, title, before, after, metrics, notes })` | Metrics are a snapshot. |
| `listReports`, `getReport`, `deleteReport` | |
| `getSetting(key)`, `setSetting(key, value)` | |
| `storageStatus()` | Probe: `{ available, reason: errorName\|null, estimate: { usage, quota, persisted } }`. Opens a scratch DB `gembalens-probe`, writes a tiny record and a tiny ArrayBuffer, then removes them. |
| `storageInfo()`, `requestPersistOnce()` | `navigator.storage.estimate()` / `persist()` |
| `resetAppData({ onBlocked })` | Closes this tab's connection and deletes the database. |
| `portability.js`: `exportLibrary()`, `importLibrary(obj)`, `exportFileName()` | JSON with images as data URLs and Float32Arrays as `{ "__f32": [...] }`. Import merges by id in one transaction. |

Migrations: add `MIGRATIONS[2] = (db, tx) => {...}` and bump `DB_VERSION`. Never edit a shipped migration.

## Image storage shape (since the iOS private-tab fix; no schema bump)
`images` records are stored as `{ id, ownerId, kind, bytes: ArrayBuffer, type, mime, width, height, createdAt }`. **No Blob is ever put into IndexedDB.** Old records that still hold `{ blob }` keep reading fine (`getImage` passes them through); export writes both as the same JSON (`blob` = data URL), import stores `bytes`. The caller passes a Blob; downscaling (1600 px JPEG 0.85) is the UI's job.

## Errors
Every failure is a `DBError`: `.code`, `.domName` (the real DOMException name, e.g. `UnknownError`, `QuotaExceededError`, `InvalidStateError`), `.cause`, and a message that includes the real name/message. Codes: `QUOTA`, `STORAGE_UNAVAILABLE` (IndexedDB cannot open or write in this context, e.g. a private tab: UI says "This browser isn't allowing the app to save. Open it in a normal (non-private) tab." and still lets the audit run unsaved), `VERSION`, `UNAVAILABLE`, `ABORT` (aborted with no reason given), `INVALID`, `NOT_FOUND`, `IMPORT`, `PRIVACY`, or a DOMException name. Each is also logged as `console.error('[db]', name, message)`. After any non-quota save failure the layer runs the `storageStatus()` probe and upgrades the error to `STORAGE_UNAVAILABLE` if the probe also fails. Exception: if the probe fails with `QuotaExceededError` the error becomes `QUOTA` (a full disk is not a private tab). Also note `getDB()` maps any open failure other than `VERSION` to `STORAGE_UNAVAILABLE`, even a one-off; the layer clears its cached promise, so the next call retries the open and can succeed.

Test hook (the only one): set `window.__GL_TEST_FAIL_STORAGE = 'QuotaExceededError'` to make every save throw `QUOTA`, or any other name (e.g. `'UnknownError'`) to make `getDB()`/`storageStatus()` fail with `STORAGE_UNAVAILABLE`. Unset it to return to normal.

## Root cause of "Saving failed: transaction aborted" in iPhone private tabs
WebKit's private (ephemeral) sessions have no backing store for Blob/File values in IndexedDB, so a `put()` of a record holding a Blob fails with `UnknownError` ("Error preparing Blob/File data to be stored in object store") and the transaction aborts. Our old code showed `tx.error`, which is null on abort in WebKit, so only "transaction aborted" reached the user. Fix: store image bytes as an `ArrayBuffer` (plain structured-clone data, works in private tabs) and rebuild a Blob on read; capture the first request error from the bubbled `error` event. Sources (found via search; the pages themselves could not be opened from this sandbox, so details are from search snippets): WebKit bug 268037 "Error preparing Blob/File data to be stored" in private browsing (https://bugs.webkit.org/show_bug.cgi?id=268037), 198278 "Cannot store blobs in IndexedDB on iOS in Private Browsing mode" (https://bugs.webkit.org/show_bug.cgi?id=198278), 188438 (https://bugs.webkit.org/show_bug.cgi?id=188438), 286561 "Return error when storing blobs in IndexedDB for ephemeral session" (https://bugs.webkit.org/show_bug.cgi?id=286561), 156347 Blob support for the private-browsing backing store (https://www2.webkit.org/show_bug.cgi?id=156347). Not proven on a real device here; ArrayBuffer storing in private mode is the documented workaround pattern, but verify on the iPhone.
