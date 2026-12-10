// Shared fixtures and flows. Owner: Vera (qa-test-engineer).
// Auto fixture: every test fails if the page or its worker requests another origin (D1, PRIV-02),
// or if the console reports an error (CSP violations show up there).
import { test as base, expect } from '@playwright/test';
export const test = base.extend({
  guard: [async ({ page, baseURL }, use) => {
    const off = [], errors = [], allowed = [];   // guard.allow(/regex/): expected console errors (e.g. the db layer logs real error names)
    const origin = new URL(baseURL).origin;
    page.context().on('request', (r) => { const u = new URL(r.url()); if (/^https?:$/.test(u.protocol) && u.origin !== origin) off.push(r.url()); });
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('pageerror', (e) => errors.push(String(e)));
    await use({ errors, allow: (re) => allowed.push(re) });
    expect(off, 'requests to other origins').toEqual([]);
    expect(errors.filter((e) => !/net::ERR_ABORTED|Failed to load resource/.test(e) && !allowed.some((re) => re.test(e))), 'console errors').toEqual([]);
  }, { auto: true }],
});
export { expect };

export async function newArea(page, name = 'Station 3') {
  await page.goto('/');
  await page.fill('#new-area', name); await page.click('button[type=submit]');
  await page.waitForURL(/#\/area\/[^/]+$/);
  return page.url().split('#/area/')[1];
}
export async function sampleStandard(page, id) {
  await page.goto(`/#/area/${id}/standard`);
  await page.click('#use-sample-standard'); await page.click('#use-sample-zones');
  await page.click('#save-standard'); await page.waitForURL(new RegExp(`#/area/${id}$`));
}
export async function sampleAudit(page, id, which = 'before') {
  await page.goto(`/#/area/${id}/audit`);
  await page.click(which === 'after' ? '#use-sample-audit-after' : '#use-sample-audit');
  await page.waitForSelector('#save-audit', { timeout: 60_000 });
  const rows = await page.$$eval('tr[data-zone-name]', (r) => Object.fromEntries(r.map((x) => [x.dataset.zoneName, x.dataset.status])));
  const score = await page.textContent('.score-num');
  await page.click('#save-audit'); await page.waitForURL(/\/audit\/[^/]+$/);
  return { rows, score };
}
export async function samplePath(page, id, which = 'before') {
  await page.goto(`/#/area/${id}/spaghetti`);
  await page.click(which === 'after' ? '#use-sample-video-after' : '#use-sample-video');
  await page.click('#use-sample-marks'); await page.click('#cal-done');
  await page.waitForSelector('#save-path', { timeout: 120_000 });
  const ft = parseFloat(await page.textContent('#distance-ft'));
  await page.click('#save-path'); await page.waitForURL(/\/path\/[^/]+$/);
  return ft;
}
/** Read every record of a store straight from IndexedDB (what is really persisted). */
export const readStore = (page, store) => page.evaluate((s) => new Promise((res, rej) => {
  const r = indexedDB.open('gembalens'); r.onerror = () => rej(r.error);
  r.onsuccess = () => { const db = r.result; const q = db.transaction(s).objectStore(s).getAll(); q.onsuccess = () => { db.close(); res(q.result.map((x) => JSON.parse(JSON.stringify(x, (k, v) => (v instanceof Blob ? `[Blob ${v.type} ${v.size}]` : ArrayBuffer.isView(v) ? `[${v.constructor.name} ${v.length}]` : v))))); }; };
}), store);
export const truth = async (request) => (await request.get('/samples/samples.json')).json();
