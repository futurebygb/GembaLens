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

export class DBError extends Error { constructor(message, code, cause) { super(message); this.name = 'DBError'; this.code = code; this.cause = cause; } }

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
  if (!dbPromise) {
    dbPromise = openDB({
      onBlocked: (i) => handlers.onBlocked(i),
      onVersionChange: (i) => { dbPromise = null; handlers.onVersionChange(i); },
      onClose: () => { dbPromise = null; handlers.onClose(); },
    }).catch((e) => { dbPromise = null; throw e; });
  }
  return dbPromise;
}

export function closeDB() { if (dbPromise) { const p = dbPromise; dbPromise = null; return p.then((db) => db.close(), noop); } return Promise.resolve(); }

const reqP = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
function txDone(tx) {
  return new Promise((res, rej) => {
    tx.oncomplete = () => res();
    const fail = () => {
      const e = tx.error;
      if (e && e.name === 'QuotaExceededError') rej(new DBError('Storage is full. Export your library, then delete old audits.', 'QUOTA', e));
      else rej(new DBError('Saving failed: ' + (e ? e.message : 'transaction aborted'), e ? e.name : 'ABORT', e));
    };
    tx.onerror = fail; tx.onabort = fail;
  });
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
    if (v == null || typeof v !== 'object') { if (typeof v === 'string' && /^data:(image|video)\//.test(v)) throw new DBError(`Privacy rule: ${where}.${key} looks like an image or video.`, 'PRIVACY'); return; }
    if (seen.has(v)) return; seen.add(v);
    const tag = Object.prototype.toString.call(v);
    if (/Blob|File|ImageData|ImageBitmap|Canvas|VideoFrame|MediaStream/.test(tag)) throw new DBError(`Privacy rule: ${where}.${key} may not hold ${tag.slice(8, -1)}.`, 'PRIVACY');
    if (key && PIXEL_KEYS.test(key)) throw new DBError(`Privacy rule: ${where} may not have a "${key}" field.`, 'PRIVACY');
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
  const db = await getDB(); const tx = db.transaction('workAreas', 'readwrite');
  tx.objectStore('workAreas').put(rec); await txDone(tx); return rec;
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
export const getImage = (id) => (id ? getOne('images', id) : Promise.resolve(null));
const imageRec = (ownerId, kind, img) => ({ id: uuid(), ownerId, kind, blob: img.blob, width: img.width, height: img.height, mime: img.blob.type || 'image/jpeg', createdAt: now() });

// ---------- standards ----------
/** image/thumb: { blob, width, height }. zones: [{ id, name, x, y, w, h, weight }] */
export async function saveStandard({ workAreaId, image, thumb, zones, sample = false }) {
  if (!zones || !zones.length) throw new DBError('Add at least one zone.', 'INVALID');
  const id = uuid(), img = imageRec(id, 'standard', image), th = imageRec(id, 'standardThumb', thumb);
  const rec = { id, workAreaId, imageId: img.id, thumbId: th.id, width: image.width, height: image.height,
    zones: zones.map((z) => ({ id: z.id || uuid(), name: String(z.name).slice(0, 60), x: Math.round(z.x), y: Math.round(z.y), w: Math.round(z.w), h: Math.round(z.h), weight: Number(z.weight) || 1 })),
    whiteCard: null, landmarks: null, sample, createdAt: now(), schemaVersion: 1 };
  const db = await getDB(); const tx = db.transaction(['standards', 'images', 'workAreas'], 'readwrite');
  tx.objectStore('images').put(img); tx.objectStore('images').put(th); tx.objectStore('standards').put(rec);
  const wa = tx.objectStore('workAreas'); const g = wa.get(workAreaId);
  g.onsuccess = () => { if (g.result) wa.put({ ...g.result, activeStandardId: id, updatedAt: now() }); };
  await txDone(tx); return rec;
}
export const getStandard = (id) => getOne('standards', id);
export async function getActiveStandard(workAreaId) {
  const wa = await getWorkArea(workAreaId);
  return wa && wa.activeStandardId ? getStandard(wa.activeStandardId) : null;
}

// ---------- audits ----------
export async function saveAudit(a) {
  const id = uuid();
  const th = a.thumb ? imageRec(id, 'auditThumb', a.thumb) : null, ov = a.overlay ? imageRec(id, 'overlay', a.overlay) : null;
  const rec = { id, workAreaId: a.workAreaId, standardId: a.standardId, createdAt: now(), label: a.label || 'other',
    alignMethod: a.alignMethod, homography: a.homography, inliers: a.inliers, matches: a.matches, normalization: 'clahe',
    zoneResults: a.zoneResults, zoneNames: a.zoneNames || {}, score: a.score, okCount: a.okCount, total: a.total,
    thumbId: th ? th.id : null, overlayId: ov ? ov.id : null, sample: !!a.sample, schemaVersion: 1 };
  const db = await getDB(); const tx = db.transaction(['audits', 'images', 'workAreas'], 'readwrite');
  if (th) tx.objectStore('images').put(th); if (ov) tx.objectStore('images').put(ov);
  tx.objectStore('audits').put(rec); touch(tx, a.workAreaId);
  await txDone(tx); return rec;
}
export const listAudits = (workAreaId) => listByArea('audits', workAreaId);
export const getAudit = (id) => getOne('audits', id);
export const deleteAudit = (id) => deleteWithImages('audits', id);

// ---------- paths (numbers only: PRIV-01) ----------
export async function savePath(p) {
  const rec = { id: uuid(), workAreaId: p.workAreaId, createdAt: now(), label: p.label || 'other', source: p.source, sampleFps: p.sampleFps,
    frameSize: p.frameSize, calibration: p.calibration, points: p.points, stats: p.stats, heatmap: p.heatmap, sample: !!p.sample, schemaVersion: 1 };
  assertNoPixels(rec);
  const db = await getDB(); const tx = db.transaction(['paths', 'workAreas'], 'readwrite');
  tx.objectStore('paths').put(rec); touch(tx, p.workAreaId); await txDone(tx); return rec;
}
export const listPaths = (workAreaId) => listByArea('paths', workAreaId);
export const getPath = (id) => getOne('paths', id);
export const deletePath = (id) => deleteWithImages('paths', id);

// ---------- reports (metrics snapshotted) ----------
export async function saveReport(r) {
  const rec = { id: uuid(), workAreaId: r.workAreaId, createdAt: now(), title: String(r.title || 'Kaizen Report').slice(0, 120),
    before: r.before, after: r.after, metrics: r.metrics, notes: r.notes || {}, schemaVersion: 1 };
  const db = await getDB(); const tx = db.transaction(['reports', 'workAreas'], 'readwrite');
  tx.objectStore('reports').put(rec); touch(tx, r.workAreaId); await txDone(tx); return rec;
}
export const listReports = (workAreaId) => listByArea('reports', workAreaId);
export const getReport = (id) => getOne('reports', id);
export const deleteReport = (id) => deleteWithImages('reports', id);

function touch(tx, workAreaId) {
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
export async function setSetting(key, value) { const db = await getDB(); const tx = db.transaction('settings', 'readwrite'); tx.objectStore('settings').put({ key, value }); await txDone(tx); }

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

export const _internals = { STORES, reqP, txDone };
