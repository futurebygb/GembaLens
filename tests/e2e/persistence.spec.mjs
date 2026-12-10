// Layer 1 + 3: data survives a reload and a new tab; Export → Reset app data → Import round trip. AC-DB-02..05.
import fs from 'node:fs';
import { test, expect, newArea, sampleStandard, sampleAudit, samplePath, readStore } from './fixtures.mjs';

test('AC-DB-02 library survives reload and a second tab; Export, Reset app data and Import restore it', async ({ page, context }) => {
  const id = await newArea(page, 'Persist me');
  await sampleStandard(page, id); await sampleAudit(page, id, 'before'); await sampleAudit(page, id, 'after'); await samplePath(page, id, 'before');
  await page.goto(`/#/area/${id}/report`); await page.click('#save-report'); await page.waitForURL(/#\/report\//);
  const before = Object.fromEntries(await Promise.all(['workAreas', 'standards', 'audits', 'paths', 'reports', 'images'].map(async (s) => [s, (await readStore(page, s)).length])));
  expect(before).toEqual({ workAreas: 1, standards: 1, audits: 2, paths: 1, reports: 1, images: 6 });   // std + thumb, 2 × (audit thumb + overlay)

  await page.reload(); await page.goto('/#/');
  await expect(page.locator('.area-card')).toHaveCount(1);
  await expect(page.locator('.area-card')).toContainText('Persist me');
  await expect(page.locator('.area-card')).toContainText('Last 5S Snap score 100%');
  const tab2 = await context.newPage(); await tab2.goto(`/#/area/${id}`);
  await expect(tab2.locator('.list-row')).toHaveCount(4); await tab2.close();

  await page.goto('/#/settings');
  const reasons = async () => JSON.stringify((await readStore(page, 'audits')).map((a) => [a.id, a.zoneResults.map((z) => [z.zoneId, z.status, z.reason])]).sort());
  const reasonsBefore = await reasons();
  expect(reasonsBefore).toMatch(/changed-missing|found-elsewhere|color-mismatch/);   // AC-5S-V2-02: a not-OK zone carries its reason
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#export-library')]);
  const file = await dl.path(); const exp = JSON.parse(fs.readFileSync(file, 'utf8'));
  expect(exp.format).toBe('gembalens-export'); expect(exp.stores.paths[0].points.__f32.length % 3).toBe(0);
  expect(JSON.stringify(exp.stores.paths)).not.toContain('data:');      // PRIV-08: paths carry no media
  expect(exp.stores.images.every((i) => i.blob.startsWith('data:image/jpeg;base64,'))).toBe(true);

  await page.click('#reset-app-data'); await page.click('dialog button[data-value="true"]');
  await page.waitForLoadState('load'); await page.goto('/#/');
  await expect(page.locator('.empty')).toBeVisible();
  await page.goto('/#/settings');
  await page.setInputFiles('#import-file', file);
  await expect(page.locator('.banner')).toContainText('Imported 1 work areas, 2 audits, 1 paths and 1 reports');
  await page.goto('/#/'); await page.reload();
  await expect(page.locator('.area-card')).toContainText('Last walking distance');
  const pathRec = (await readStore(page, 'paths'))[0]; expect(pathRec.points).toMatch(/Float32Array/);
  expect(await reasons()).toBe(reasonsBefore);       // zone reasons survive export -> reset -> import (IDs kept when there is no conflict)
});

test('AC-DB-03 versionchange: an open tab closes its connection and asks to reload when a newer version opens', async ({ page, context }) => {
  await page.goto('/#/'); await expect(page.locator('#new-area')).toBeVisible();
  const other = await context.newPage(); await other.goto('/#/settings');
  const blocked = await other.evaluate(async () => {
    const m = await import('/js/db/db.js'); let b = false;
    const db = await m.openDB({ version: 2, migrations: { ...m.MIGRATIONS, 2() {} }, onBlocked: () => { b = true; } });
    const v = db.version; db.close(); return { blocked: b, version: v };
  });
  expect(blocked).toEqual({ blocked: false, version: 2 });             // the app tab let go, so no block
  await expect(page.locator('[data-banner="db"]')).toContainText('A newer version was opened in another tab. Reload this page.');
});

test('AC-DB-04 blocked upgrade is reported when another connection does not let go', async ({ page }) => {
  await page.goto('/#/settings');
  const r = await page.evaluate(async () => {
    const m = await import('/js/db/db.js');
    const name = 'gl-blocked-test';
    const old = await new Promise((res) => { const q = indexedDB.open(name, 1); q.onupgradeneeded = () => q.result.createObjectStore('x'); q.onsuccess = () => res(q.result); });
    let blocked = null;
    const p = m.openDB({ name, version: 2, migrations: { 1() {}, 2() {} }, onBlocked: (i) => { blocked = i; setTimeout(() => old.close(), 50); } });
    const db = await p; const v = db.version; db.close();
    return { blocked, version: v };
  });
  expect(r).toEqual({ blocked: { oldVersion: 1, newVersion: 2 }, version: 2 });
});

test('AC-DB-05 opening with an older version than stored gives a friendly VersionError', async ({ page }) => {
  await page.goto('/#/settings');
  const msg = await page.evaluate(async () => {
    const m = await import('/js/db/db.js'); const name = 'gl-version-test';
    (await m.openDB({ name, version: 2, migrations: { 1() {}, 2() {} } })).close();
    try { await m.openDB({ name, version: 1, migrations: { 1() {} } }); return 'opened'; } catch (e) { return `${e.code}: ${e.message}`; }
  });
  expect(msg).toMatch(/^VERSION: This library was saved by a newer version/);
});
