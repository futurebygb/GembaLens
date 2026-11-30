# 08 — Why a Browser CV App Hangs, and How a User Fixes It in Chrome DevTools

> Audience: the agent that builds error handling and the in-app "Help / Reset" page, plus anyone writing user-facing troubleshooting text.

## 1. Failure modes (cause → what the user sees → prevention in code)

| # | Cause | Symptom | Prevention (build this in) |
|---|-------|---------|----------------------------|
| 1 | **OpenCV never "ready"**: the thenable `cv` was `await`ed (doc 02 §3.2), the `.wasm` 404s or has the wrong path, `importScripts` failed, or the CSP blocks Wasm compile | "Loading OpenCV…" forever | Use the robust loader with a **30 s timeout** that shows an error and a Retry button. Show the actual error (404 / CSP) in a details box. |
| 2 | **Stuck or dead worker**: an infinite loop, an uncaught exception inside `onmessage`, a Wasm `abort()`/OOM, or a message that was never answered | Spinner never ends; buttons work but nothing happens | Request/response RPC with **per-request timeouts**. `worker.onerror` + `onmessageerror` reject all pending requests. On timeout: `terminate()` → new worker → re-init → toast "Processing engine restarted." |
| 3 | **Heavy work on the main thread** | Whole page frozen; Chrome "Page unresponsive" dialog | All OpenCV in the worker. Main thread only decodes images and draws. |
| 4 | **Memory leak in the video loop** (undeleted Mats, `contours.get(i)` not deleted, new Mats per frame) | Gets slower and slower, then the worker crashes (`abort`, "memory access out of bounds", "Cannot enlarge memory") or the tab shows "Aw, Snap! Out of memory" | Pre-allocate per session. `try/finally` deletes. Heap-size tripwire in dev (doc 05 §3). Recycle the worker after a session. |
| 5 | **Unbounded frame queue** (posting frames faster than they're processed) | Memory climbs even with perfect `delete()`s; lag grows | Back-pressure: await per frame (upload) or drop while busy (webcam). |
| 6 | **Blocked IndexedDB upgrade**: an old tab is still open with the previous schema version and doesn't close on `versionchange` | New version: "Loading library…" forever (the `open` request fires `blocked`, never `success`) | `db.onversionchange = () => db.close()` in **every** version. Handle `onblocked` with a banner: "Close other Gemba Lens tabs." |
| 7 | **`VersionError`**: an old cached app build opens the DB with a lower version than disk | Library fails to load after a rollback | Never decrement versions. Service worker update flow: prompt to reload when a new version activates. |
| 8 | **Transaction auto-committed early** (an `await` on OpenCV/fetch inside a transaction) | `TransactionInactiveError`; save silently half-done or lost | Compute first, then one transaction (doc 06 §2.2). |
| 9 | **Quota exceeded / evicted data** | Save fails (`QuotaExceededError`); or the library is suddenly empty (Safari 7-day rule, storage pressure) | Catch it, show usage via `navigator.storage.estimate()`, call `persist()`, offer Export. |
| 10 | **Camera stuck**: not released by a previous session, or in use by another app | `NotReadableError`; black video | Always `track.stop()` on end/unload. Show specific error messages (doc 07 §3). |
| 11 | **Stale cached code after deploy** (service worker or old JS calling a new worker protocol) | Weird errors after an update | Version the SW cache and the worker protocol. "Update available, reload" prompt. |

## 2. User-facing fix procedure in Chrome DevTools

Open DevTools: **F12**, or **Ctrl+Shift+I** (Windows/Linux) / **Cmd+Option+I** (Mac), or right-click → **Inspect**.

### 2.1 First, the 30-second fixes
1. **Close other Gemba Lens tabs**, then reload (fixes #6).
2. **Hard reload:** with DevTools open, right-click the reload button → **Empty Cache and Hard Reload** (fixes #1, #11).
3. If the page is fully frozen: Chrome menu → **More tools → Task manager** (Shift+Esc on Windows/Linux). Find the Gemba Lens tab or its dedicated worker, check its **Memory footprint**, and click **End process** (fixes #3, #4). Then reload.

### 2.2 Inspect the saved data (Application panel → IndexedDB)
From Chrome's "View and change IndexedDB data" guide:
1. Click the **Application** tab to open the **Application** panel. Expand **IndexedDB** to see the databases (`gembalens` under the site's origin).
2. Click the database to see its **origin and version number**. A version different from what the app expects explains #6 and #7.
3. Click an object store (`workAreas`, `audits`, `paths`, …) to see its key-value pairs. **Total entries** shows the record count. Click a **Value** to expand it. Click an index (e.g. `by_area_date`) to see records sorted by that index.
4. **The panel does not update in real time.** Click **Refresh** (object store view) or **Refresh database** after the app writes.

### 2.3 Delete data selectively (from the same guide)
- **One record:** select the key-value pair (it highlights blue) → press **Delete** or click **Delete Selected**. Use this for a corrupt audit that crashes the library view.
- **One store:** view the object store → **Clear object store**.
- **Whole database:** view the `gembalens` database → **Delete database**. The app recreates an empty schema on the next load. ⚠ All work areas, standards, audits, paths, and reports are gone. **Export first if the app still loads.**

### 2.4 Nuclear option: Clear site data (Application → Storage)
Application panel → **Storage** (called **Clear storage** in older Chrome versions) shows **usage by type** and the quota. Make sure **IndexedDB** (and **Cache storage** / **Unregister service workers**, if used) are checked → **Clear site data**. This removes all IndexedDB data, caches, and the service worker for the origin and resets the app to a fresh install. It also fixes a broken service worker or stale code.

### 2.5 Diagnose instead of deleting (for developers)
- **Console:** worker errors appear with the worker's filename. Look for `abort(`, `RuntimeError: memory access out of bounds`, `TransactionInactiveError`, `QuotaExceededError`, `VersionError`, `NotReadableError`, wasm MIME warnings, and CSP violations.
- **Sources → Threads:** shows the main thread and `cv-worker.js`. Pause the worker to see if it's stuck in a loop.
- **Memory panel:** select the **worker** in the JS VM instance selector and take heap snapshots before and after a video session. Steadily growing `ArrayBuffer`/Wasm memory between snapshots means a Mat leak (#4) or a frame queue (#5).
- **Performance panel:** long tasks on the main thread mean work belongs in the worker (#3).
- **Network panel:** confirms `opencv_js.wasm` loads with status 200/304, `application/wasm`, and from the disk/memory cache on reload. It also confirms **no third-party requests** (the privacy claim).
- **Application → Service workers:** "Update on reload" and "Unregister" when debugging stale code.

## 3. In-app safety nets to build (so users rarely need DevTools)

1. **Settings → Diagnostics:** OpenCV status/version, worker status (with a "Restart engine" button), DB version, storage `usage/quota`, persistence granted (yes/no).
2. **Export all data** (always visible), and **Reset app** (calls `indexedDB.deleteDatabase('gembalens')` after a typed confirmation, then reloads). That call can itself be `blocked` by other tabs, so handle it the same way as #6.
3. Startup watchdog: if the app isn't interactive within N seconds, show a help card with the steps from §2.1.

## Sources

- Chrome DevTools, *View and change IndexedDB data* — https://developer.chrome.com/docs/devtools/storage/indexeddb
- Chrome DevTools, *Application panel overview / Storage* — https://developer.chrome.com/docs/devtools/application
- Chrome DevTools, *Fix memory problems* — https://developer.chrome.com/docs/devtools/memory-problems
- MDN, Using IndexedDB (version changes in another tab, transaction lifetime) — https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB
- MDN, Storage quotas and eviction criteria — https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria
- MDN, Using Web Workers (terminate, error handling) — https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Using_web_workers
- OpenCV.js, Using OpenCV.js (delete note) — https://docs.opencv.org/4.13.0/d0/d84/tutorial_js_usage.html
