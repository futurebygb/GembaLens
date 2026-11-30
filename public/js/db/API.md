# Library data API (`public/js/db/`)

Owner: Dana (indexeddb-expert). Database `gembalens`, version **1** (D3). Schema: docs/06 §2.

| Function | Notes |
|---|---|
| `setDBHandlers({ onBlocked, onVersionChange, onClose })` | UI callbacks. `onVersionChange` fires after this tab closed its connection because another tab opened a newer version. |
| `getDB()` / `closeDB()` / `openDB(opts)` | `openDB` accepts `{ name, version, migrations, onBlocked, onVersionChange }` (used by tests). Errors are `DBError` with `code` `VERSION`, `QUOTA`, `UNAVAILABLE`, `PRIVACY`, `INVALID`, `IMPORT`. |
| `listWorkAreas()`, `getWorkArea(id)`, `createWorkArea({ name, description })`, `updateWorkArea(id, patch)`, `deleteWorkArea(id)` | Delete cascades to standards, audits, paths, reports and their images in one transaction. |
| `saveStandard({ workAreaId, image, thumb, zones, sample })` | `image`/`thumb` = `{ blob, width, height }`; zones `{ id?, name, x, y, w, h, weight }` in standard pixels. Sets the area's `activeStandardId`. |
| `getStandard(id)`, `getActiveStandard(workAreaId)`, `getImage(id)` | |
| `saveAudit({ workAreaId, standardId, label, alignMethod, homography, inliers, matches, zoneResults, zoneNames, score, okCount, total, thumb, overlay })` | Thumb/overlay JPEGs go to `images`. |
| `listAudits(areaId)`, `getAudit`, `deleteAudit` | newest first |
| `savePath({ workAreaId, label, source, sampleFps, frameSize, calibration, points: Float32Array, stats, heatmap })` | **Numbers only.** `assertNoPixels` rejects Blob/ImageData/ImageBitmap, raw buffers, image data URLs and image-like keys (PRIV-01). |
| `listPaths`, `getPath`, `deletePath` | |
| `saveReport({ workAreaId, title, before, after, metrics, notes })` | Metrics are a snapshot. |
| `listReports`, `getReport`, `deleteReport` | |
| `getSetting(key)`, `setSetting(key, value)` | |
| `storageInfo()`, `requestPersistOnce()` | `navigator.storage.estimate()` / `persist()` |
| `resetAppData({ onBlocked })` | Closes this tab's connection and deletes the database. |
| `portability.js`: `exportLibrary()`, `importLibrary(obj)`, `exportFileName()` | JSON with images as data URLs and Float32Arrays as `{ "__f32": [...] }`. Import merges by id in one transaction. |

Migrations: add `MIGRATIONS[2] = (db, tx) => {...}` and bump `DB_VERSION`. Never edit a shipped migration.
