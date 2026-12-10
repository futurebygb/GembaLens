// Gemba Lens on-device library: IndexedDB database 'gembalens' (D3). Owner: Dana (indexeddb-expert).
// Rules (docs/06): one migration function per version; never await non-IDB work inside a
// transaction (compute first, then one atomic transaction); handle blocked / versionchange /
// VersionError / QuotaExceededError; images live in their own store; paths hold numbers only.

export const DB_NAME = 'gembalens';
export const DB_VERSION = 1;
const STORES = ['workAreas', 'images', 'standards', 'audits', 'paths', 'reports', 'settings'];

export const MIGRATIONS = {
  1(db, tx) {
    db.createObjectStore('workAreas', { keyPath: 'id' }).createIndex('by_name', 'name');
    db.createObjectStore('images', { keyPath: 'id' }).createIndex('by_owner', 'ownerId');
    for (const name of ['standards', 'audits', 'paths', 'reports'])
      db.createObjectStore(name, { keyPath: 'id' }).createIndex('by_area_date', ['workAreaId', 'createdAt']);
    tx.objectStore('audits').createIndex('by_standard', 'standardId');
    db.createObjectStore('settings', { keyPath: 'key' });
  },
};

/** Typed error. `code`: QUOTA | STORAGE_UNAVAILABLE | VERSION | UNAVAILABLE | OPEN | ABORT | INVALID | IMPORT | PRIVACY | NOT_FOUND | DELETE,
 *  or the real DOMException name for anything else. `domName` is always the real DOMException name when there was one. */
export class DBError extends Error {
  constructor(message, code, cause) {
    super(message); this.name = 'DBError'; this.code = code; this.cause = cause;
    this.domName = cause && cause.name && cause.name !== 'DBError' ? cause.name : null;
  }
}

const noop = () => {};
let handlers = { onBlocked: noop, onVersionChange: noop, onClose: noop };
let dbPromise = null;

/** Open (and migrate) a database. Exported for tests; the app uses getDB(). */
export function openDB({ name = DB_NAME, version = DB_VERSION, migrations = MIGRATIONS, onBlocked = noop, onVersionChange = noop, onClose = noop } = {}) {
  return new Promise((resolve, reject) => {
    let req;
    try { req = indexedDB.open(name, version); } catch (e) { reject(new DBError('IndexedDB is not available in this browser.', 'UNAVAILABLE', e)); return; }
    req.onupgradeneeded = (e) => {
      const db = req.result, tx = req.transaction;
      // Run exactly the steps in (oldVersion, newVersion]; no fall-through switch.
      for (let v = e.oldVersion + 1; v <= e.newVersion; v++) {
        if (!migrations[v]) { tx.abort(); return; }
        migrations[v](db, tx);
      }
    };
    req.onblocked = (e) => onBlocked({ oldVersion: e.oldVersion, newVersion: e.newVersion });
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = (e) => { db.close(); onVersionChange({ oldVersion: e.oldVersion, newVersion: e.newVersion }); };
      db.onclose = () => onClose();
      resolve(db);
    };
    req.onerror = () => {
      const err = req.error;
      if (err && err.name === 'VersionError') reject(new DBError('This library was saved by a newer version of Gemba Lens. Reload the page to get the newest version.', 'VERSION', err));
      else reject(new DBError('Your library could not be opened: ' + (err && err.message), err && err.name || 'OPEN', err));
    };
  });
}

/** Configure UI callbacks for blocked / versionchange / close. */
export function setDBHandlers(h) { handlers = { ...handlers, ...h }; }

export function getDB() {
  const fl = testFlag();
  if (fl && fl !== 'QuotaExceededError') return Promise.reject(unavailable({ name: fl }));
  if (!dbPromise) {
    dbPromise = openDB({
      onBlocked: (i) => handlers.onBlocked(i),
      onVersionChange: (i) => { dbPromise = null; handlers.onVersionChange(i); },
      onClose: () => { dbPromise = null; handlers.onClose(); },
    }).catch((e) => { dbPromise = null; throw (e instanceof DBError && e.code !== 'VERSION' && e.code !== 'STORAGE_UNAVAILABLE') ? unavailable(e.cause || e) : e; });
  }
  return dbPromise;
}

export function closeDB() { if (dbPromise) { const p = dbPromise; dbPromise = null; return p.then((db) => db.close(), noop); } return Promise.resolve(); }

const reqP = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const detail = (e) => (e ? `${e.name || 'Error'}${e.message ? ': ' + e.message : ''}` : 'no error detail from the browser');
/** Map any thrown DOMException / DBError to a DBError and log the real name (WebKit often leaves tx.error null). */
export function mapError(e, what = 'Saving') {
  if (e instanceof DBError) return e;
  const name = (e && e.name) || 'AbortError';
  console.error('[db]', name, e && e.message);
  if (name === 'QuotaExceededError') return new DBError(`Storage is full (${detail(e)}). Export your library, then delete old audits.`, 'QUOTA', e);
  if (name === 'VersionError') return new DBError('This library was saved by a newer version of Gemba Lens. Reload the page to get the newest version.', 'VERSION', e);
  return new DBError(`${what} failed: ${detail(e)}`, e && e.name ? e.name : 'ABORT', e);
}
function txDone(tx) {
  return new Promise((res, rej) => {
    let first = null; // first request error: error events bubble from the request to the transaction
    tx.addEventListener('error', (ev) => { if (!first && ev.target && ev.target.error) first = ev.target.error; });
    tx.oncomplete = () => res();
    const fail = () => rej(mapError(tx.error || first || { name: 'AbortError', message: 'transaction aborted (the browser gave no reason)' }));
    tx.onabort = fail;
  });
}

/** Test-only hook (documented in API.md): window.__GL_TEST_FAIL_STORAGE = 'QuotaExceededError' | 'UnknownError' | ... */
const testFlag = () => (typeof globalThis !== 'undefined' && globalThis.__GL_TEST_FAIL_STORAGE) || null;
const unavailable = (cause) => new DBError('This browser is not allowing Gemba Lens to save here. Open it in a normal (non-private) tab.', 'STORAGE_UNAVAILABLE', cause);

/** Compute first; then ONE readwrite transaction. fn(tx) must only issue IDB requests (sync). */
async function writeTx(stores, fn) {
  if (testFlag() === 'QuotaExceededError') throw mapError({ name: 'QuotaExceededError', message: 'simulated' });
  const db = await getDB();
  let tx;
  try { tx = db.transaction(stores, 'readwrite'); } catch (e) { throw mapError(e); }
  const done = txDone(tx);
  try { fn(tx); } catch (e) { try { tx.abort(); } catch { /* already finished */ } await done.catch(noop); throw mapError(e); }
  try { await done; } catch (e) {
    if (e.code !== 'QUOTA' && e.code !== 'INVALID' && e.code !== 'NOT_FOUND') {
      const st = await storageStatus().catch(() => ({ available: true }));
      if (!st.available) throw st.reason === 'QuotaExceededError' ? mapError({ name: 'QuotaExceededError', message: 'storage is full (the probe write was refused too)' }) : unavailable(e.cause || e);   // a full disk is QUOTA, not "private tab"
    }
    throw e;
  }
}

/** Probe: can this context open IndexedDB and write a tiny record + a tiny ArrayBuffer? Uses its own scratch database. */
export async function storageStatus() {
  const estimate = await storageInfo().catch(() => ({ usage: null, quota: null, persisted: false }));
  const fl = testFlag();
  if (fl && fl !== 'QuotaExceededError') return { available: false, reason: fl, estimate };
  if (typeof indexedDB === 'undefined' || !indexedDB) return { available: false, reason: 'NotSupportedError', estimate };
  const name = 'gembalens-probe';
  let db = null;
  try {
    db = await new Promise((res, rej) => {
      let r; try { r = indexedDB.open(name, 1); } catch (e) { rej(e); return; }
      r.onupgradeneeded = () => r.result.createObjectStore('p', { keyPath: 'id' });
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error || { name: 'UnknownError' });
      r.onblocked = () => rej({ name: 'BlockedError' });
    });
    await new Promise((res, rej) => {
      const tx = db.transaction('p', 'readwrite'); let first = null;
      tx.addEventListener('error', (ev) => { if (!first && ev.target && ev.target.error) first = ev.target.error; });
      tx.oncomplete = res; tx.onabort = () => rej(tx.error || first || { name: 'AbortError' });
      const st = tx.objectStore('p');
      st.put({ id: 'small', n: 1 });
      st.put({ id: 'bytes', bytes: new Uint8Array([1, 2, 3, 4]).buffer, type: 'image/jpeg' });
      st.delete('small'); st.delete('bytes');
    });
    return { available: true, reason: null, estimate };
  } catch (e) {
    console.error('[db] storage probe failed', e && e.name, e && e.message);
    return { available: false, reason: (e && e.name) || 'UnknownError', estimate };
  } finally {
    if (db) { db.close(); try { indexedDB.deleteDatabase(name); } catch { /* best effort */ } }
  }
}
export const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2));
const now = () => Date.now();

async function getOne(store, id) { const db = await getDB(); return reqP(db.transaction(store).objectStore(store).get(id)); }
async function listByArea(store, workAreaId) {
  const db = await getDB();
  const range = IDBKeyRange.bound([workAreaId, -Infinity], [workAreaId, Infinity]);
  const rows = await reqP(db.transaction(store).objectStore(store).index('by_area_date').getAll(range));
  return rows.reverse(); // newest first
}

// ---------- privacy guard (PRIV-01): path records must contain numbers only ----------
const PIXEL_KEYS = /^(image|images|frame|frames|video|blob|thumb|thumbnail|photo|bitmap|pixels)$/i;
export function assertNoPixels(value, where = 'path') {
  const seen = new Set();
  (function walk(v, key) {
    if (key && PIXEL_KEYS.test(key)) throw new DBError(`Privacy rule: ${where} may not have a "${key}" field.`, 'PRIVACY');
    if (v == null || typeof v !== 'object') { if (typeof v === 'string' && /^data:(image|video)\//.test(v)) throw new DBError(`Privacy rule: ${where}.${key} looks like an image or video.`, 'PRIVACY'); return; }
    if (seen.has(v)) return; seen.add(v);
    const tag = Object.prototype.toString.call(v);
    if (/Blob|File|ImageData|ImageBitmap|Canvas|VideoFrame|MediaStream/.test(tag)) throw new DBError(`Privacy rule: ${where}.${key} may not hold ${tag.slice(8, -1)}.`, 'PRIVACY');
    if (ArrayBuffer.isView(v)) { if (!(v instanceof Float32Array || v instanceof Float64Array)) throw new DBError(`Privacy rule: ${where}.${key} must be a Float32Array of numbers.`, 'PRIVACY'); return; }
    if (v instanceof ArrayBuffer) throw new DBError(`Privacy rule: ${where}.${key} may not hold raw buffers.`, 'PRIVACY');
    for (const k of Object.keys(v)) walk(v[k], k);
  })(value, '');
}

// ---------- work areas ----------
export async function listWorkAreas() {
  const db = await getDB();
  const rows = await reqP(db.transaction('workAreas').objectStore('workAreas').getAll());
  return rows.sort((a, b) => b.updatedAt - a.updatedAt);
}
export const getWorkArea = (id) => getOne('workAreas', id);
export async function createWorkArea({ name, description = '' }) {
  name = String(name || '').trim();
  if (!name) throw new DBError('Give the work area a name.', 'INVALID');
  const rec = { id: uuid(), name: name.slice(0, 60), description: String(description).slice(0, 500), createdAt: now(), updatedAt: now(), activeStandardId: null, schemaVersion: 1 };
  await writeTx('workAreas', (tx) => { tx.objectStore('workAreas').put(rec); }); return rec;
}
export async function updateWorkArea(id, patch) {
  const db = await getDB(); const tx = db.transaction('workAreas', 'readwrite'); const st = tx.objectStore('workAreas');
  const cur = await reqP(st.get(id));                      // IDB request only: the transaction stays active
  if (!cur) { tx.abort(); throw new DBError('Work area not found.', 'NOT_FOUND'); }
  const rec = { ...cur, ...patch, id, updatedAt: now() };
  st.put(rec); await txDone(tx); return rec;
}
/** Cascade delete: the area, its standards, audits, paths, reports and all their images, in one transaction. */
export async function deleteWorkArea(id) {
  const db = await getDB();
  const tx = db.transaction(STORES.filter((s) => s !== 'settings'), 'readwrite');
  const range = IDBKeyRange.bound([id, -Infinity], [id, Infinity]);
  const imgs = tx.objectStore('images');
  const dropImages = (ownerId) => { const r = imgs.index('by_owner').getAllKeys(ownerId); r.onsuccess = () => r.result.forEach((k) => imgs.delete(k)); };
  for (const s of ['standards', 'audits', 'paths', 'reports']) {
    const r = tx.objectStore(s).index('by_area_date').getAllKeys(range);
    r.onsuccess = () => r.result.forEach((k) => { tx.objectStore(s).delete(k); dropImages(k); });
  }
  tx.objectStore('workAreas').delete(id);
  await txDone(tx);
}

// ---------- images ----------
/** Blob -> ArrayBuffer (FileReader fallback for old WebKit). Always call BEFORE opening a transaction. */
export function blobToBytes(blob) {
  if (blob.arrayBuffer) return blob.arrayBuffer();
  return new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => rej(fr.error); fr.readAsArrayBuffer(blob); });
}
/** Stored shape: { id, ownerId, kind, bytes: ArrayBuffer, type, mime, width, height, createdAt } (no Blob: WebKit private tabs refuse Blobs). */
async function imageRec(ownerId, kind, img) {
  if (!img || !(img.blob instanceof Blob)) throw new DBError('Image must be { blob: Blob, width, height }.', 'INVALID');
  const type = img.blob.type || 'image/jpeg';
  return { id: uuid(), ownerId, kind, bytes: await blobToBytes(img.blob), type, mime: type, width: img.width, height: img.height, createdAt: now() };
}
/** Read side: always give the UI a Blob on `.blob`. Legacy records that already hold a Blob pass through. */
export function withBlob(rec) {
  if (!rec) return rec;
  if (rec.blob instanceof Blob) return rec;
  if (rec.bytes) { const { bytes, ...rest } = rec; return { ...rest, blob: new Blob([bytes], { type: rec.type || rec.mime || 'image/jpeg' }) }; }
  return rec;
}
export const getImage = async (id) => (id ? withBlob(await getOne('images', id)) : null);

// ---------- session-only guard ----------
/** `mem-` ids are session-only work areas and must never be persisted (checked before any await or transaction). */
export function assertPersistable(workAreaId) {
  if (typeof workAreaId === 'string' && workAreaId.startsWith('mem-')) throw new DBError('This work area is session-only and cannot be saved to the library.', 'INVALID');
}

// ---------- standards ----------
/** image/thumb: { blob, width, height }. zones: [{ id, name, x, y, w, h, weight }] */
export async function saveStandard({ workAreaId, image, thumb, zones, sample = false }) {
  assertPersistable(workAreaId);
  if (!zones || !zones.length) throw new DBError('Add at least one zone.', 'INVALID');
  const id = uuid(), img = await imageRec(id, 'standard', image), th = await imageRec(id, 'standardThumb', thumb); // bytes ready before the transaction
  const rec = { id, workAreaId, imageId: img.id, thumbId: th.id, width: image.width, height: image.height,
    zones: zones.map((z) => ({ id: z.id || uuid(), name: String(z.name).slice(0, 60), x: Math.round(z.x), y: Math.round(z.y), w: Math.round(z.w), h: Math.round(z.h), weight: Number(z.weight) || 1 })),
    whiteCard: null, landmarks: null, sample, createdAt: now(), schemaVersion: 1 };
  await writeTx(['standards', 'images', 'workAreas'], (tx) => {
    tx.objectStore('images').put(img); tx.objectStore('images').put(th); tx.objectStore('standards').put(rec);
    const wa = tx.objectStore('workAreas'); const g = wa.get(workAreaId);
    g.onsuccess = () => { if (g.result) wa.put({ ...g.result, activeStandardId: id, updatedAt: now() }); };
  });
  return rec;
}
export const getStandard = (id) => getOne('standards', id);
export async function getActiveStandard(workAreaId) {
  const wa = await getWorkArea(workAreaId);
  return wa && wa.activeStandardId ? getStandard(wa.activeStandardId) : null;
}

// ---------- audits ----------
export async function saveAudit(a) {
  assertPersistable(a.workAreaId);
  const id = uuid();
  const th = a.thumb ? await imageRec(id, 'auditThumb', a.thumb) : null, ov = a.overlay ? await imageRec(id, 'overlay', a.overlay) : null;
  const rec = { id, workAreaId: a.workAreaId, standardId: a.standardId, createdAt: now(), label: a.label || 'other',
    alignMethod: a.alignMethod, homography: a.homography, inliers: a.inliers, matches: a.matches, normalization: 'clahe',
    zoneResults: a.zoneResults, zoneNames: a.zoneNames || {}, score: a.score, okCount: a.okCount, total: a.total,
    thumbId: th ? th.id : null, overlayId: ov ? ov.id : null, sample: !!a.sample, schemaVersion: 1 };
  await writeTx(['audits', 'images', 'workAreas'], (tx) => {
    if (th) tx.objectStore('images').put(th); if (ov) tx.objectStore('images').put(ov);
    tx.objectStore('audits').put(rec); touch(tx, a.workAreaId);
  });
  return rec;
}
export const listAudits = (workAreaId) => listByArea('audits', workAreaId);
export const getAudit = (id) => getOne('audits', id);
export const deleteAudit = (id) => deleteWithImages('audits', id);

// ---------- paths (numbers only: PRIV-01) ----------
export async function savePath(p) {
  assertPersistable(p.workAreaId);
  const rec = { id: uuid(), workAreaId: p.workAreaId, createdAt: now(), label: p.label || 'other', source: p.source, sampleFps: p.sampleFps,
    frameSize: p.frameSize, calibration: p.calibration, points: p.points, stats: p.stats, heatmap: p.heatmap, sample: !!p.sample, schemaVersion: 1 };
  assertNoPixels(rec);
  await writeTx(['paths', 'workAreas'], (tx) => { tx.objectStore('paths').put(rec); touch(tx, p.workAreaId); }); return rec;
}
export const listPaths = (workAreaId) => listByArea('paths', workAreaId);
export const getPath = (id) => getOne('paths', id);
export const deletePath = (id) => deleteWithImages('paths', id);

// ---------- reports (metrics snapshotted) ----------
export async function saveReport(r) {
  assertPersistable(r.workAreaId);
  const rec = { id: uuid(), workAreaId: r.workAreaId, createdAt: now(), title: String(r.title || 'Kaizen Report').slice(0, 120),
    before: r.before, after: r.after, metrics: r.metrics, notes: r.notes || {}, schemaVersion: 1 };
  await writeTx(['reports', 'workAreas'], (tx) => { tx.objectStore('reports').put(rec); touch(tx, r.workAreaId); }); return rec;
}
export const listReports = (workAreaId) => listByArea('reports', workAreaId);
export const getReport = (id) => getOne('reports', id);
export const deleteReport = (id) => deleteWithImages('reports', id);

function touch(tx, workAreaId) {
  assertPersistable(workAreaId);
  const wa = tx.objectStore('workAreas'); const g = wa.get(workAreaId);
  g.onsuccess = () => { if (g.result) wa.put({ ...g.result, updatedAt: now() }); };
}
async function deleteWithImages(store, id) {
  const db = await getDB(); const tx = db.transaction([store, 'images'], 'readwrite');
  tx.objectStore(store).delete(id);
  const imgs = tx.objectStore('images'); const r = imgs.index('by_owner').getAllKeys(id);
  r.onsuccess = () => r.result.forEach((k) => imgs.delete(k));
  await txDone(tx);
}

// ---------- settings ----------
export async function getSetting(key, fallback = null) { const r = await getOne('settings', key); return r ? r.value : fallback; }
export async function setSetting(key, value) { await writeTx('settings', (tx) => { tx.objectStore('settings').put({ key, value }); }); }

// ---------- storage ----------
export async function storageInfo() {
  const s = navigator.storage;
  const est = s && s.estimate ? await s.estimate().catch(() => ({})) : {};
  const persisted = s && s.persisted ? await s.persisted().catch(() => false) : false;
  return { usage: est.usage ?? null, quota: est.quota ?? null, persisted };
}
/** Ask for persistent storage once, after the first saved standard (docs/06 section 3.2). */
export async function requestPersistOnce() {
  if (!navigator.storage || !navigator.storage.persist) return false;
  if (await getSetting('persistRequested')) return navigator.storage.persisted();
  const granted = await navigator.storage.persist().catch(() => false);
  await setSetting('persistRequested', { at: now(), granted });
  return granted;
}

// ---------- Reset app data ----------
/** Deletes the whole database. onBlocked fires if another tab keeps it open. */
export async function resetAppData({ onBlocked = noop } = {}) {
  await closeDB();
  await new Promise((resolve, reject) => {
    const r = indexedDB.deleteDatabase(DB_NAME);
    r.onsuccess = () => resolve();
    r.onerror = () => reject(new DBError('Could not delete app data: ' + (r.error && r.error.message), 'DELETE', r.error));
    r.onblocked = () => onBlocked();
  });
}

export const _internals = { STORES, reqP, txDone, writeTx };
