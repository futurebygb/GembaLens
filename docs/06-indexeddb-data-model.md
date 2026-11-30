# 06 — IndexedDB: Data Model, Versions, Transactions, Storage Limits

> Audience: the data/persistence agent. Everything is local to the browser origin (e.g. `https://gembalens.netlify.app`). There is no server.

## 1. IndexedDB essentials (from MDN "Using IndexedDB")

- **Open with a version:** `indexedDB.open('gembalens', 1)`. "The version of the database determines the database schema — the object stores in the database and their structure."
- **Schema changes only happen in `onupgradeneeded`.** It runs when the DB is created or when you open it with a higher version. Creating or deleting object stores or indexes requires a `versionchange` transaction, which only exists inside that handler.
- **Versions are integers.** MDN warns: "values of 2.1 and 2.4 are both rounded to 2. Attempting to upgrade between numbers that round to the same integer will not fire an onupgradeneeded event." Versions can never go down. Opening with a lower version than the stored one fails with `VersionError` (relevant if an old cached build of the app runs after a newer one upgraded the DB).
- **To change a store's keyPath** you must delete and recreate the store, copying the data out first.
- **Transactions:** modes `readonly`, `readwrite`, `versionchange`. "Transactions are tied very closely to the event loop. If you make a transaction and return to the event loop without using it then the transaction will become inactive." Practically: **never `await` non-IndexedDB work (OpenCV, fetch, `createImageBitmap`, `setTimeout`) in the middle of a transaction.** Compute everything first, then open the transaction, issue all requests, and await `complete`.
- **Multi-tab upgrades:** when a newer tab opens a higher version, every older open connection gets a `versionchange` event and must `close()`. Until they do, the new tab's request gets **`blocked`** and the upgrade waits. MDN's example comment: "If you don't do this then the upgrade won't happen until the user closes the tab."
- **Structured clone:** records can contain `Blob`, `File`, `ArrayBuffer`, typed arrays (`Float32Array`), `Date`, `Map`, and nested objects. Images can be stored as `Blob`s directly, with no base64 needed.
- Browsers can be closed at any time: "you cannot rely upon any particular transaction to complete." Keep each logical save in **one** transaction so it is atomic.

## 2. Gemba Lens schema (DB `gembalens`, version 1)

Design principles:
1. **Large binary data lives in its own store (`images`).** Listing audits or paths must never pull megabytes of JPEG into memory (`getAll` loads whole records).
2. **Every record carries `workAreaId`** and is indexed on `[workAreaId, createdAt]` so "library for this work area, newest first" is one index cursor.
3. IDs are `crypto.randomUUID()` strings, which makes them export/merge-friendly.
4. Every record has `schemaVersion` and `createdAt`/`updatedAt` (ms epoch numbers, which index well).

| Store | keyPath | Indexes | Record shape (abridged) |
|-------|---------|---------|-------------------------|
| `workAreas` | `id` | `by_name` (`name`) | `{ id, name, description, location, createdAt, updatedAt, activeStandardId }` |
| `images` | `id` | `by_owner` (`ownerId`) | `{ id, ownerId, kind: 'standard'\|'standardThumb'\|'auditThumb'\|'auditAligned'\|'overlay', blob: Blob, width, height, mime, createdAt }` |
| `standards` | `id` | `by_area_date` (`[workAreaId, createdAt]`) | `{ id, workAreaId, imageId, thumbId, width, height, zones: [{ id, name, shape: 'rect'\|'poly', points: [[x,y],…], weight, tOk, tMatch }], whiteCard: {x,y,w,h}\|null, landmarks: [[x,y]×4]\|null, createdAt }` |
| `audits` | `id` | `by_area_date` (`[workAreaId, createdAt]`), `by_standard` (`standardId`) | `{ id, workAreaId, standardId, createdAt, label, alignMethod: 'orb'\|'manual', homography: number[9], inliers, normalization: 'card'\|'clahe', zoneResults: [{ zoneId, status: 'ok'\|'missing'\|'misplaced', changeRatio, matchScore, offset: [dx,dy]\|null }], score, thumbId, overlayId }` |
| `paths` | `id` | `by_area_date` (`[workAreaId, createdAt]`) | `{ id, workAreaId, createdAt, label, source, sampleFps, frameSize, calibration: { p1, p2, feet, ftPerPx }, points: Float32Array, stats: { distanceFt, rawDistanceFt, durationS, … }, heatmap: { cols, rows, data: Float32Array } }`. **No image fields, by design (privacy).** |
| `reports` | `id` | `by_area_date` (`[workAreaId, createdAt]`) | `{ id, workAreaId, createdAt, title, before: { auditId, pathId }, after: { auditId, pathId }, metrics: { scoreBefore, scoreAfter, distBeforeFt, distAfterFt, deltaFt, deltaPct, cyclesPerDay?, milesPerYear? }, notes }`. **Metrics are snapshotted**, so a report stays valid if a source audit is later deleted. |
| `settings` | `key` | — | `{ key: 'thresholds'\|'lastWorkAreaId'\|'persistRequested', value }` |

### 2.1 Open + upgrade code (one migration per version)

```js
const MIGRATIONS = {
  1(db, tx) {
    db.createObjectStore('workAreas', { keyPath: 'id' }).createIndex('by_name', 'name');
    db.createObjectStore('images', { keyPath: 'id' }).createIndex('by_owner', 'ownerId');
    for (const name of ['standards', 'audits', 'paths', 'reports'])
      db.createObjectStore(name, { keyPath: 'id' }).createIndex('by_area_date', ['workAreaId', 'createdAt']);
    tx.objectStore('audits').createIndex('by_standard', 'standardId');
    db.createObjectStore('settings', { keyPath: 'key' });
  },
  // 2(db, tx) { /* next migration */ },
};

export function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('gembalens', 1);
    req.onupgradeneeded = (e) => {
      const db = req.result, tx = req.transaction;              // the versionchange transaction
      // Run exactly the steps in (oldVersion, newVersion]. Avoid a fall-through
      // `switch (oldVersion)`: it also runs later steps when an older build opens the DB.
      for (let v = e.oldVersion + 1; v <= e.newVersion; v++) MIGRATIONS[v](db, tx);
    };
    req.onblocked = () => {
      // another tab still has an older version open
      showBanner('Gemba Lens is open in another tab. Close it to finish updating.');
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => { db.close(); showBanner('A newer version was opened in another tab. Reload this page.'); };
      db.onclose = () => showBanner('Database connection closed by the browser. Reload this page.');
      resolve(db);
    };
    req.onerror = () => reject(req.error);  // VersionError, QuotaExceededError, UnknownError, …
  });
}
```

### 2.2 Write pattern: compute first, then one atomic transaction

```js
// 1) heavy work outside any transaction
const { zoneResults, score, overlayBlob, thumbBlob } = await runAuditInWorker(...);
// 2) one readwrite transaction across all touched stores
const tx = db.transaction(['audits', 'images'], 'readwrite', { durability: 'default' });
tx.objectStore('images').put({ id: thumbId, ownerId: auditId, kind: 'auditThumb', blob: thumbBlob, … });
tx.objectStore('images').put({ id: overlayId, ownerId: auditId, kind: 'overlay', blob: overlayBlob, … });
tx.objectStore('audits').put({ id: auditId, …, thumbId, overlayId });
await new Promise((res, rej) => { tx.oncomplete = res; tx.onerror = tx.onabort = () => rej(tx.error); });
```
- **Cascade delete** of a work area = one `readwrite` transaction over all stores, using the `by_area_date` range `IDBKeyRange.bound([id, 0], [id, Infinity])` and `images.by_owner` for each child.
- Wrap writes in `try/catch` for **`QuotaExceededError`**, and show "Storage is full: export and delete old audits."
- A 1 KB promise wrapper such as the `idb` library is fine. Its main value is making the "don't await other things inside a transaction" rule harder to break.

## 3. Storage limits and eviction (MDN "Storage quotas and eviction criteria")

- **Two modes:** *best-effort* (the default; can be evicted under storage pressure) and *persistent* (evicted only if the user chooses). Request persistence with **`navigator.storage.persist()`**. Chrome, Edge, and Safari decide automatically from engagement, with no prompt. Firefox shows a permission prompt.
- **Quotas:**
  - Chrome/Edge (Chromium): an origin may use **up to 60% of total disk** (both modes).
  - Firefox: best-effort is the smaller of **10% of disk or 10 GiB** (group limit). Persistent is up to 50% of disk (max 8 TiB).
  - Safari (macOS 14 / iOS 17+): about **60% of disk** for browser apps, about 15% for embedded WebViews. Earlier Safari versions used a 1 GiB initial quota with a prompt.
- **Eviction:** under storage pressure, browsers delete whole origins in LRU order, skipping persistent ones. **All of an origin's data is deleted at once** (IndexedDB + Cache API together).
- **Safari proactive eviction:** with tracking prevention on, if the origin has **no user interaction in the last 7 days of browser use**, script-created data (including IndexedDB) is deleted. This is very relevant for a monthly 5S audit on an iPad, and a strong reason for **Export/Import**.
- Check usage with `navigator.storage.estimate()` → `{ usage, quota }` (an estimate, padded for privacy). Show it on a Settings page.

### 3.1 Gemba Lens sizing
| Item | Typical size |
|------|-------------|
| Standard photo (JPEG q0.85, 1600 px) + thumb | ~0.3–0.7 MB |
| Audit (thumb + overlay; **skip storing the full aligned photo by default**) | ~0.1–0.3 MB |
| Path session (5 min at 10 Hz) + heatmap grid | ~50 KB |
| 20 work areas × 50 audits × 0.3 MB | ~300 MB, well within quotas |

### 3.2 Recommendations
1. Call `navigator.storage.persist()` after the user saves their **first** standard (a meaningful engagement moment), and record the result in `settings`.
2. Provide **Export (one `.json` file + images as base64, or a `.zip`)** and **Import** per work area and for everything. Clearing site data, Safari's 7-day rule, or switching devices otherwise loses everything.
3. Never store video or frames (doc 04). The `paths` store has no Blob fields.

## Sources

- MDN, IndexedDB API — https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API
- MDN, Using IndexedDB — https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB
- MDN, IDBDatabase `versionchange` event — https://developer.mozilla.org/en-US/docs/Web/API/IDBDatabase/versionchange_event
- MDN, IDBOpenDBRequest `blocked` event — https://developer.mozilla.org/en-US/docs/Web/API/IDBOpenDBRequest/blocked_event
- MDN, Storage quotas and eviction criteria — https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria
- MDN, `StorageManager.persist()` / `estimate()` — https://developer.mozilla.org/en-US/docs/Web/API/StorageManager
- web.dev, Persistent storage — https://web.dev/articles/persistent-storage
