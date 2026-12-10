// Storage on phones (fix A: Safari private tabs refuse Blobs in IndexedDB). Runs in pixel-chromium, iphone-chromium, iphone-webkit.
// AC-MOB-STORE-01 regression: Save standard in an EPHEMERAL context (browser.newContext(): the private-tab analogue in WebKit)
// AC-MOB-STORE-02 control: same flow in a persistent context
// AC-MOB-STORE-03..06 db layer: simulated failures, legacy {blob} records, export/import bytes, no Blob stored.
// Evidence that this reproduces the bug: on commit 8883633 (before fix A) the ephemeral WebKit run ends in "failed: transaction aborted"
// and stores nothing; real WebKit rejects Blob puts there with UnknownError "Error preparing Blob/File data to be stored in object store".
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { test, expect, newArea } from './fixtures.mjs';

/** Raw read of the standards + images stores (what is really persisted). */
const rawStores = (page) => page.evaluate(async () => {
  const db = await new Promise((r, j) => { const q = indexedDB.open('gembalens'); q.onsuccess = () => r(q.result); q.onerror = () => j(q.error); });
  const all = (s) => new Promise((r) => { const q = db.transaction(s).objectStore(s).getAll(); q.onsuccess = () => r(q.result); });
  const standards = await all('standards'), images = await all('images'); db.close();
  return { standards: standards.length, images: images.map((i) => ({ kind: i.kind, bytes: i.bytes ? i.bytes.byteLength : null, hasBlob: i.blob instanceof Blob, type: i.type || i.mime })) };
});

async function saveStandardViaUi(page) {
  const id = await newArea(page, 'Private tab test');
  await page.goto(`/#/area/${id}/standard`);
  await page.click('#use-sample-standard'); await page.click('#use-sample-zones'); await page.click('#save-standard');
  await page.waitForURL(new RegExp(`#/area/${id}$`), { timeout: 15_000 });
  return id;
}
function expectSaved(raw) {
  expect(raw.standards).toBe(1);
  const kinds = raw.images.map((i) => i.kind).sort();
  expect(kinds).toEqual(['standard', 'standardThumb']);
  for (const i of raw.images) { expect(i.bytes, `${i.kind} bytes`).toBeGreaterThan(1000); expect(i.hasBlob, `${i.kind} must not be stored as Blob`).toBe(false); }
}

test('AC-MOB-STORE-01 Save standard works in an ephemeral (private-tab analogue) context and stores image bytes', async ({ page }) => {
  await saveStandardViaUi(page);          // `page` comes from browser.newContext(): ephemeral, in WebKit it refuses Blob puts
  expectSaved(await rawStores(page));
  const m = await page.evaluate(async () => { const { getActiveStandard, getImage } = await import('/js/db/db.js'); const a = (await (await import('/js/db/db.js')).listWorkAreas())[0];
    const s = await getActiveStandard(a.id); const im = await getImage(s.imageId); return { isBlob: im.blob instanceof Blob, size: im.blob.size, w: im.width }; });
  expect(m.isBlob).toBe(true); expect(m.size).toBeGreaterThan(1000);
});

test('AC-MOB-STORE-02 control: same flow in a persistent context', async ({ browserName, playwright, baseURL }, testInfo) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gl-persist-'));
  const { defaultBrowserType, launchOptions, ...ctxOpts } = testInfo.project.use;
  const ctx = await playwright[browserName].launchPersistentContext(dir, { ...ctxOpts, baseURL });
  try { const page = ctx.pages()[0] || await ctx.newPage(); await saveStandardViaUi(page); expectSaved(await rawStores(page)); }
  finally { await ctx.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

const DB = '/js/db/db.js', PORT_ = '/js/db/portability.js';
/** In-page helpers (CSP forbids eval, so they are installed with an init script): window.__mkImg(), window.__stdArgs(workAreaId). */
const prep = (page) => page.addInitScript(() => {
  window.__mkImg = async () => { const c = document.createElement('canvas'); c.width = 64; c.height = 48; const x = c.getContext('2d');
    x.fillStyle = '#39c'; x.fillRect(0, 0, 64, 48); x.fillStyle = '#fc3'; x.fillRect(8, 8, 30, 20);
    return { blob: await new Promise((r) => c.toBlob(r, 'image/png')), width: 64, height: 48 }; };
  window.__stdArgs = async (workAreaId) => ({ workAreaId, image: await window.__mkImg(), thumb: await window.__mkImg(), zones: [{ name: 'Z1', x: 2, y: 2, w: 20, h: 20 }] });
});

test('AC-MOB-STORE-03 simulated storage failures: QuotaExceededError -> QUOTA; UnknownError -> STORAGE_UNAVAILABLE', async ({ page, guard }) => {
  guard.allow(/^\[db\] QuotaExceededError simulated/);    // the db layer logs the real error name on purpose
  await prep(page); await page.goto('/'); await expect(page.locator('#new-area')).toBeVisible();
  const r = await page.evaluate(async ([DB]) => {
    const m = await import(DB); const wa = await m.createWorkArea({ name: 'Sim' });
    const args = await window.__stdArgs(wa.id);
    const out = {};
    globalThis.__GL_TEST_FAIL_STORAGE = 'QuotaExceededError';
    try { await m.saveStandard(args); out.quota = 'resolved'; } catch (e) { out.quota = e.code; }
    globalThis.__GL_TEST_FAIL_STORAGE = 'UnknownError';
    const st = await m.storageStatus(); out.unknownStatus = { available: st.available, reason: st.reason };
    delete globalThis.__GL_TEST_FAIL_STORAGE;
    out.healthy = (await m.storageStatus()).available;
    const ok = await m.saveStandard(args); out.recovered = !!ok.id;     // recovery once the flag is cleared
    return out;
  }, [DB]);
  expect(r.quota).toBe('QUOTA');
  expect(r.unknownStatus).toEqual({ available: false, reason: 'UnknownError' });
  expect(r.healthy).toBe(true); expect(r.recovered).toBe(true);
});

test('AC-MOB-STORE-04 a real write failure that is not quota is reported as STORAGE_UNAVAILABLE when the probe also fails', async ({ page }) => {
  await prep(page); await page.goto('/'); await expect(page.locator('#new-area')).toBeVisible();
  const r = await page.evaluate(async ([DB]) => {
    const m = await import(DB); const wa = await m.createWorkArea({ name: 'Sim2' });
    const args = await window.__stdArgs(wa.id);
    const real = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (v, k) { if (v && v.bytes) { const e = new DOMException('Error preparing Blob/File data to be stored in object store', 'UnknownError'); throw e; } return real.call(this, v, k); };
    globalThis.__GL_TEST_FAIL_STORAGE = 'UnknownError';        // make the probe fail too: the layer must call it "storage unavailable"
    let code = null; try { await m.saveStandard(args); } catch (e) { code = e.code; }
    IDBObjectStore.prototype.put = real; delete globalThis.__GL_TEST_FAIL_STORAGE;
    return { code };
  }, [DB]);
  expect(r.code).toBe('STORAGE_UNAVAILABLE');
});

test('AC-MOB-STORE-05 legacy {blob} image records still read as a Blob and survive export -> delete -> import byte for byte', async ({ browserName, playwright, baseURL }, testInfo) => {
  // Legacy records hold a Blob, which an ephemeral WebKit context cannot store, so seed them in a persistent context.
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gl-legacy-'));
  const { defaultBrowserType, launchOptions, ...ctxOpts } = testInfo.project.use;
  const ctx = await playwright[browserName].launchPersistentContext(dir, { ...ctxOpts, baseURL });
  try {
    const page = ctx.pages()[0] || await ctx.newPage(); await prep(page); await page.goto('/'); await expect(page.locator('#new-area')).toBeVisible();
    const r = await page.evaluate(async ([DB, PORT_]) => {
      const m = await import(DB), p = await import(PORT_); const db = await m.getDB();
      const { blob, width, height } = await window.__mkImg();
      const orig = Array.from(new Uint8Array(await blob.arrayBuffer()));
      await new Promise((res, rej) => { const tx = db.transaction('images', 'readwrite');
        tx.objectStore('images').put({ id: 'legacy-1', ownerId: 'o', kind: 'standard', blob, mime: 'image/png', width, height, createdAt: 1 }); tx.oncomplete = res; tx.onerror = tx.onabort = () => rej(tx.error); });
      const got = await m.getImage('legacy-1'); const out = { legacyIsBlob: got.blob instanceof Blob, legacySame: Array.from(new Uint8Array(await got.blob.arrayBuffer())).join() === orig.join() };
      const dump = JSON.parse(JSON.stringify(await p.exportLibrary()));
      await new Promise((res) => { const tx = db.transaction('images', 'readwrite'); tx.objectStore('images').delete('legacy-1'); tx.oncomplete = res; });
      out.deleted = (await m.getImage('legacy-1')) == null;
      await p.importLibrary(dump);
      const back = await m.getImage('legacy-1'); out.roundTrip = Array.from(new Uint8Array(await back.blob.arrayBuffer())).join() === orig.join();
      out.type = back.blob.type;
      const raw = await new Promise((res) => { const q = db.transaction('images').objectStore('images').get('legacy-1'); q.onsuccess = () => res(q.result); });
      out.importedStoredAsBytes = !!raw.bytes && !(raw.blob instanceof Blob);
      return out;
    }, [DB, PORT_]);
    expect(r).toEqual({ legacyIsBlob: true, legacySame: true, deleted: true, roundTrip: true, type: 'image/png', importedStoredAsBytes: true });
  } finally { await ctx.close(); fs.rmSync(dir, { recursive: true, force: true }); }
});

test('AC-MOB-STORE-06 a newly saved standard stores bytes and no Blob, and export/import keeps the bytes', async ({ page }) => {
  await prep(page); await page.goto('/'); await expect(page.locator('#new-area')).toBeVisible();
  const r = await page.evaluate(async ([DB, PORT_]) => {
    const m = await import(DB), p = await import(PORT_); const wa = await m.createWorkArea({ name: 'Bytes' });
    const args = await window.__stdArgs(wa.id);
    const orig = Array.from(new Uint8Array(await args.image.blob.arrayBuffer())).join();
    const s = await m.saveStandard(args); const db = await m.getDB();
    const raw = await new Promise((res) => { const q = db.transaction('images').objectStore('images').get(s.imageId); q.onsuccess = () => res(q.result); });
    const out = { bytes: raw.bytes instanceof ArrayBuffer, noBlob: !(raw.blob instanceof Blob), same: Array.from(new Uint8Array(raw.bytes)).join() === orig };
    const dump = JSON.parse(JSON.stringify(await p.exportLibrary()));
    await new Promise((res) => { const tx = db.transaction('images', 'readwrite'); tx.objectStore('images').delete(s.imageId); tx.oncomplete = res; });
    await p.importLibrary(dump); const back = await m.getImage(s.imageId);
    out.importSame = Array.from(new Uint8Array(await back.blob.arrayBuffer())).join() === orig; return out;
  }, [DB, PORT_]);
  expect(r).toEqual({ bytes: true, noBlob: true, same: true, importSame: true });
});
