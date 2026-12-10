// Phone UI flow (V7 part 2; Rio's R5 on 9c2ae86; spec docs/design/ux/mobile-actions.md). Owner: Vera.
// Runs in the 'pixel-chromium', 'iphone-chromium' and 'iphone-webkit' projects (touch, phone viewport).
// AC-MOB-05 happy path with the action bar only (no hunting for buttons) + toasts in a live region
// AC-MOB-06 storage failures: unavailable (banner + memory mode), one-off write failure (generic copy + details + retry), quota
// AC-MOB-07 align-by-hand hint counts 0 -> 4 and Check zones enables only at 4 of 4 (taps and typed coordinates)
// AC-MOB-08 compact zone list: one panel open at a time, aria-expanded follows
// Not covered: iOS Safari itself (safe-area insets are 0 in emulation; real quota and eviction); say so in reports.
import { readFileSync } from 'node:fs';
import { test, expect, newArea, truth } from './fixtures.mjs';

const UNAVAILABLE = "This browser isn't allowing the app to save. Open it in a normal (non-private) tab.";
const FAILED = "Couldn't save. Your work is still on screen. Try again.";
const QUOTA = 'Storage is full. Export, then delete old audits.';
const NOSAVE = "Results can't be saved in this tab.";
const HINT = (n, extra = '') => `Tap the same 4 corners on both photos to continue (${n} of 4)${extra}`;

/** The button can be tapped right now: inside the viewport without scrolling, at least 44 px tall, in the action bar, and not covered. */
async function expectInReach(page, loc, what) {
  await expect(loc, `${what} present`).toBeVisible();
  const r = await loc.evaluate((el) => {
    const b = el.getBoundingClientRect(), vh = window.innerHeight, vw = window.innerWidth;
    const hit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
    return { top: b.top, bottom: b.bottom, left: b.left, right: b.right, h: b.height, vh, vw, scrollY: window.scrollY,
      covered: !(hit && (hit === el || el.contains(hit))), hitDesc: hit ? `${hit.tagName.toLowerCase()}${hit.id ? '#' + hit.id : ''}.${[...hit.classList].join('.')}` : 'nothing',
      inBar: !!el.closest('.action-bar') };
  });
  const msg = `${what}: ${JSON.stringify(r)}`;
  expect(r.top, `${msg} top inside viewport`).toBeGreaterThanOrEqual(0);
  expect(r.bottom, `${msg} bottom inside viewport (no scrolling needed)`).toBeLessThanOrEqual(r.vh + 0.5);
  expect(r.left, `${msg} left`).toBeGreaterThanOrEqual(0);
  expect(r.right, `${msg} right`).toBeLessThanOrEqual(r.vw + 0.5);
  expect(r.h, `${msg} touch target height`).toBeGreaterThanOrEqual(44);
  expect(r.covered, `${msg} covered by ${r.hitDesc}`).toBe(false);
  expect(r.inBar, `${msg} lives in the action bar`).toBe(true);
}

/** A toast shows the text (aria-hidden, R6) and the same text reached the screen-reader announcer (#live). */
async function expectToast(page, text) {
  const t = page.locator('#toasts .toast');
  await expect(t, `toast "${text}"`).toHaveText(text);
  await expect(t).toHaveAttribute('aria-hidden', 'true');          // R6: visual only; #live is the spoken channel
  await expect(page.locator('#live'), `announcer "${text}"`).toHaveText(text);
}

const openStandard = async (page, id) => { await page.goto(`/#/area/${id}/standard`); await expect(page.locator('#use-sample-standard')).toBeVisible(); };
const toStandardWithSampleZones = async (page, id) => {
  await openStandard(page, id);
  await page.locator('#use-sample-standard').tap(); await expect(page.locator('.editor-canvas')).toBeVisible();
  await page.locator('#use-sample-zones').tap(); await expect(page.locator('.zone-row')).toHaveCount(5);
};

test('AC-MOB-05 happy path with the action bar: standard -> audit -> 60%, every main action reachable without scrolling', async ({ page }) => {
  const id = await newArea(page, 'Phone flow');
  await openStandard(page, id);
  await page.locator('#use-sample-standard').tap();
  await expectToast(page, 'Sample photo loaded');
  await page.locator('#use-sample-zones').tap();
  await expectToast(page, '5 zones added');
  await expect(page.locator('#action-status')).toHaveText('5 zones');
  const save = page.locator('#save-standard');
  await expect(save).toBeEnabled();
  await expect(save).toHaveText('Save standard');
  await expectInReach(page, save, 'Save standard');
  await save.tap();
  await page.waitForURL(new RegExp(`#/area/${id}$`));
  await expectToast(page, 'Standard saved');                       // the toast survives the route change
  await page.getByRole('link', { name: 'Run 5S audit' }).tap();
  await page.waitForURL(new RegExp(`#/area/${id}/audit$`));
  await page.locator('#use-sample-audit').tap();
  const saveAudit = page.locator('#save-audit');
  await expect(saveAudit).toBeVisible({ timeout: 90_000 });
  await expect(page.locator('.score-num')).toHaveText('60%');
  await expect(page.locator('#action-status')).toHaveText('5S Snap score 60%');
  await expectInReach(page, saveAudit, 'Save audit');
  await saveAudit.tap();
  await page.waitForURL(/\/audit\/[^/]+$/);
  await expectToast(page, 'Audit saved');
});

test.describe('storage failures', () => {
  test.beforeEach(({ guard }) => { guard.allow(/\[save failed\]|\[db\]/); });   // the app logs the real error name on purpose

  for (const entry of ['probe-on-open', 'first-save-fails']) {
    test(`AC-MOB-06a storage unavailable (${entry}): banner copy, Continue without saving, audit reaches 60% with no Save audit`, async ({ page }) => {
      const id = await newArea(page, 'No storage');
      if (entry === 'probe-on-open') {
        await page.evaluate(() => { window.__GL_TEST_FAIL_STORAGE = 'UnknownError'; });
        await page.evaluate((id) => { location.hash = `#/area/${id}/standard`; }, id);
        await expect(page.locator('#use-sample-standard')).toBeVisible();
        await page.locator('#use-sample-standard').tap(); await page.locator('#use-sample-zones').tap();
      } else {
        await toStandardWithSampleZones(page, id);
        await expect(page.locator('#save-standard')).toHaveText('Save standard');
        await page.evaluate(() => { window.__GL_TEST_FAIL_STORAGE = 'UnknownError'; });
        await page.locator('#save-standard').tap();
      }
      const banner = page.locator('[data-banner="storage"]');
      await expect(banner).toContainText(UNAVAILABLE);
      const save = page.locator('#save-standard');
      await expect(save).toHaveText('Continue without saving');
      await expect(save).toHaveAttribute('data-mode', 'memory');
      await expect(save).toBeEnabled();                                // not stuck on "Saving…", nothing retyped
      await expect(page).toHaveURL(new RegExp(`#/area/${id}/standard$`));
      await expectInReach(page, save, 'Continue without saving');
      await save.tap();
      await page.waitForURL(new RegExp(`#/area/${id}/audit$`));
      await page.locator('#use-sample-audit').tap();
      await expect(page.locator('.score-num')).toHaveText('60%', { timeout: 90_000 });
      await expect(page.locator('#save-audit')).toHaveCount(0);
      await expect(page.locator('.action-status')).toHaveText(NOSAVE);
      await expectInReach(page, page.locator('#another-audit'), 'Run another audit');
      await expect(page.locator('[data-banner="storage"]')).toContainText(UNAVAILABLE);   // still visible on the result screen
    });
  }

  test('AC-MOB-06b a one-off write failure shows the generic copy with "Details: UnknownError", re-enables Save standard, and retry succeeds', async ({ page }) => {
    const id = await newArea(page, 'One-off failure');
    await toStandardWithSampleZones(page, id);
    await page.waitForTimeout(500);                                    // let the screen's own storage probe finish first
    await page.evaluate(() => {
      const real = IDBObjectStore.prototype.put; let fired = false;
      IDBObjectStore.prototype.put = function (v, k) {                 // fail only the first IMAGE record write; the probe and the retry go through
        if (!fired && v && v.ownerId) { fired = true; throw new DOMException('Error preparing Blob/File data to be stored in object store', 'UnknownError'); }
        return real.call(this, v, k);
      };
    });
    await page.locator('#save-standard').tap();
    const banner = page.locator('[data-banner="storage"]');
    await expect(banner).toContainText(FAILED);
    await expect(banner.locator('.banner-details')).toHaveText('Details: UnknownError');
    await expect(banner).toHaveAttribute('role', 'alert');
    await expect(banner).not.toContainText(UNAVAILABLE);               // the probe still works, so this is not "storage unavailable"
    const save = page.locator('#save-standard');
    await expect(save).toHaveText('Save standard');                    // never stuck on "Saving…"
    await expect(save).toBeEnabled();
    await expect(page).toHaveURL(new RegExp(`#/area/${id}/standard$`));
    await expect(page.locator('.zone-row')).toHaveCount(5);            // work still on screen
    await expect(save).toHaveAttribute('data-mode', 'disk');           // healthy probe: NOT memory mode
    await expect(banner.getByRole('button', { name: 'Try again' })).toBeVisible();
    await save.tap();
    await page.waitForURL(new RegExp(`#/area/${id}$`));
    await expectToast(page, 'Standard saved');
    await expect(page.locator('[data-banner="storage"]')).toHaveCount(0);   // cleared by the successful save
  });

  test('AC-MOB-06c QuotaExceededError shows the storage-full copy with details, then saves once space is back', async ({ page }) => {
    const id = await newArea(page, 'Quota');
    await toStandardWithSampleZones(page, id);
    await page.evaluate(() => { window.__GL_TEST_FAIL_STORAGE = 'QuotaExceededError'; });
    await page.locator('#save-standard').tap();
    const banner = page.locator('[data-banner="storage"]');
    await expect(banner).toContainText(QUOTA);
    await expect(banner.locator('.banner-details')).toHaveText(/^Details: (QuotaExceededError|QUOTA)$/);
    await expect(page.locator('#save-standard')).toHaveText('Save standard');
    await expect(page.locator('#save-standard')).toBeEnabled();
    await page.evaluate(() => { delete window.__GL_TEST_FAIL_STORAGE; });
    await page.locator('#save-standard').tap();
    await page.waitForURL(new RegExp(`#/area/${id}$`));
  });
});

/** Stub: automatic alignment fails for the FIRST 5s:compare only; later compares (manual points) reach the real worker. */
async function failFirstAlign(page) {
  await page.addInitScript(() => {
    const orig = Worker.prototype.postMessage; let stubbed = 0;
    Worker.prototype.postMessage = function (msg, ...rest) {
      if (msg && msg.type === '5s:compare' && !msg.payload?.manual && stubbed === 0) {
        stubbed++; const id = msg.id;
        setTimeout(() => this.onmessage && this.onmessage({ data: { id, ok: false, error: { message: 'x', code: 'ALIGN_FAILED', details: {} } } }), 20);
        return undefined;
      }
      return orig.call(this, msg, ...rest);
    };
  });
}
async function openManualAlign(page) {
  await failFirstAlign(page);
  const id = await newArea(page, 'Align by hand');
  await toStandardWithSampleZones(page, id);
  await page.locator('#save-standard').tap(); await page.waitForURL(new RegExp(`#/area/${id}$`));
  await page.goto(`/#/area/${id}/audit`);
  await page.locator('#use-sample-audit').tap();
  await expect(page.locator('#check-zones')).toBeVisible({ timeout: 60_000 });
}

test('AC-MOB-07a align by hand: the hint counts 0 -> 4 with the right copy and Check zones enables only at 4 of 4', async ({ page }) => {
  await openManualAlign(page);
  const hint = page.locator('#align-hint'), go = page.locator('#check-zones');
  await expect(hint).toHaveText(HINT(0));
  await expect(hint).toHaveAttribute('aria-live', 'polite');
  await expect(hint).toHaveAttribute('role', 'status');
  await expect(go).toHaveAttribute('aria-describedby', 'align-hint');
  await expect(go).toBeDisabled();
  await expectInReach(page, go, 'Check zones');
  const std = page.locator('canvas[aria-label^="Standard photo"]'), aud = page.locator('canvas[aria-label^="Audit photo"]');
  const spots = [[0.2, 0.25], [0.8, 0.25], [0.8, 0.75], [0.2, 0.75]];
  const tapAt = async (c, [fx, fy]) => { const b = await c.boundingBox(); await c.tap({ position: { x: b.width * fx, y: b.height * fy } }); };
  for (let k = 1; k <= 4; k++) {
    await tapAt(std, spots[k - 1]);
    if (k < 4) await expect(hint).toHaveText(HINT(k - 1, `. Standard ${k}, Audit ${k - 1}.`));   // counts differ: the raw counts are appended
    await tapAt(aud, spots[k - 1]);
    if (k < 4) { await expect(hint).toHaveText(HINT(k)); await expect(go).toBeDisabled(); }
  }
  await expect(hint).toHaveText('Ready: check zones');
  await expect(go).toBeEnabled();
  await expectInReach(page, go, 'Check zones (ready)');
  await go.tap();                                                      // the second compare reaches the real worker
  await expect(page.locator('#save-audit')).toBeVisible({ timeout: 90_000 });
  await expect(page.locator('.score-num')).toBeVisible();
});

test('AC-MOB-07b align by hand: typing only point 4 on each photo does not enable Check zones', async ({ page }) => {
  await openManualAlign(page);
  const hint = page.locator('#align-hint'), go = page.locator('#check-zones');
  await page.locator('summary', { hasText: 'Type the coordinates instead' }).tap();
  const type = async (who, axis, v) => { const inp = page.getByLabel(`${who} point 4 ${axis}`); await inp.fill(String(v)); await inp.dispatchEvent('change'); };
  await type('Standard', 'X', 100);
  await expect(hint).toHaveText(HINT(0));                              // X alone is not a point yet
  await type('Standard', 'Y', 80);
  await expect(hint).toHaveText(HINT(0, '. Standard 1, Audit 0.'));
  await type('Audit', 'X', 100); await type('Audit', 'Y', 80);
  await expect(hint).toHaveText(HINT(1));                              // one pair counted, not "4 of 4" (point 4 alone makes length === 4)
  await expect(go).toBeDisabled();
});

test('AC-MOB-08 compact zone list: one panel open at a time and aria-expanded follows', async ({ page }) => {
  const id = await newArea(page, 'Compact zones');
  await toStandardWithSampleZones(page, id);
  const toggles = page.locator('button.zone-toggle');
  await expect(toggles).toHaveCount(5);
  for (let i = 0; i < 5; i++) { await expect(toggles.nth(i)).toBeVisible(); expect((await toggles.nth(i).boundingBox()).height).toBeGreaterThanOrEqual(44); }
  const panelOf = async (i) => page.locator(`#${await toggles.nth(i).getAttribute('aria-controls')}`);
  const state = async () => Promise.all([0, 1, 2, 3, 4].map(async (i) => [await toggles.nth(i).getAttribute('aria-expanded'), await (await panelOf(i)).isVisible()]));
  await expect.poll(state).toEqual(Array(5).fill(['false', false]));    // everything collapsed after "Use sample zones"
  await toggles.nth(0).tap();
  await expect.poll(state).toEqual([['true', true], ...Array(4).fill(['false', false])]);
  await toggles.nth(2).tap();                                           // opening another closes the first
  await expect.poll(state).toEqual([['false', false], ['false', false], ['true', true], ['false', false], ['false', false]]);
  await expect((await panelOf(2)).locator('input[name="name"]')).toBeVisible();
  await expect((await panelOf(2)).getByRole('button', { name: /^Remove / })).toBeVisible();
  await toggles.nth(2).tap();                                           // tapping the open one closes it
  await expect.poll(state).toEqual(Array(5).fill(['false', false]));
  await page.locator('#add-zone').tap();                                // a new zone opens and the others stay closed
  await expect(toggles).toHaveCount(6);
  await expect(toggles.nth(5)).toHaveAttribute('aria-expanded', 'true');
  expect(await page.locator('button.zone-toggle[aria-expanded="true"]').count()).toBe(1);
  await expect(page.locator('#action-status')).toHaveText('6 zones');
});

test.describe('storage failures, review follow-ups', () => {
  test.beforeEach(({ guard }) => { guard.allow(/\[save failed\]|\[db\]/); });

  test('AC-MOB-06d recovery: after storage comes back, re-entering the standard shows Save standard and no banner', async ({ page }) => {
    const id = await newArea(page, 'Recovery');
    await page.evaluate(() => { window.__GL_TEST_FAIL_STORAGE = 'UnknownError'; });
    await page.evaluate((id) => { location.hash = `#/area/${id}/standard`; }, id);
    await expect(page.locator('[data-banner="storage"]')).toContainText(UNAVAILABLE);
    await page.locator('#use-sample-standard').tap();
    await expect(page.locator('#save-standard')).toHaveText('Continue without saving');
    await page.evaluate(() => { delete window.__GL_TEST_FAIL_STORAGE; });     // storage is healthy again
    await page.evaluate((id) => { location.hash = `#/area/${id}`; }, id);
    await page.evaluate((id) => { location.hash = `#/area/${id}/standard`; }, id);
    await page.locator('#use-sample-standard').tap();
    await expect(page.locator('#save-standard')).toHaveText('Save standard');
    await expect(page.locator('#save-standard')).toHaveAttribute('data-mode', 'disk');
    await expect(page.locator('[data-banner="storage"]')).toHaveCount(0);
  });

  test('AC-MOB-06e the error banner is inside the viewport after a failed save on a phone', async ({ page }) => {
    const id = await newArea(page, 'Banner in view');
    await toStandardWithSampleZones(page, id);
    await page.evaluate(() => { window.__GL_TEST_FAIL_STORAGE = 'QuotaExceededError'; });
    await page.locator('#save-standard').tap();
    const banner = page.locator('[data-banner="storage"]');
    await expect(banner).toBeVisible();
    await expect.poll(() => banner.evaluate((el) => { const b = el.getBoundingClientRect(); return b.top >= 0 && b.bottom <= window.innerHeight; }), { message: 'banner fully inside the viewport', timeout: 5000 }).toBe(true);
    await expect(page.locator('.action-status')).toHaveText('Not saved. Details at the top of the page.');
  });
});

test('AC-MOB-09 a standard reloaded in a fresh document still scores the sample audit at 60%', async ({ page, request }) => {
  const id = await newArea(page, 'Fresh document');
  await toStandardWithSampleZones(page, id);
  await page.locator('#save-standard').tap(); await page.waitForURL(new RegExp(`#/area/${id}$`));
  await page.goto('about:blank'); await page.goto(`/#/area/${id}/audit`);    // the standard can only come from IndexedDB now
  await page.locator('#use-sample-audit').tap();
  await expect(page.locator('#save-audit')).toBeVisible({ timeout: 90_000 });
  await expect(page.locator('.score-num')).toHaveText('60%');
  const rows = await page.$$eval('tr[data-zone-name]', (r) => Object.fromEntries(r.map((x) => [x.dataset.zoneName, x.dataset.status])));
  expect(rows).toEqual((await truth(request))['5s'].expected);
});

const EXIF6 = readFileSync(new URL('../fixtures/exif6.jpg', import.meta.url)).toString('base64');
test('AC-MOB-10 decodePhoto applies EXIF orientation 6, also when the browser rejects the imageOrientation option', async ({ page }) => {
  await page.goto('/');
  const out = await page.evaluate(async (b64) => {
    const { decodePhoto } = await import('/js/ui/images.js');
    const jpg = new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type: 'image/jpeg' });
    const look = async () => { const p = await decodePhoto(jpg); return [p.width, p.height]; };
    const r = { native: await look() };
    const real = self.createImageBitmap; let optionCalls = 0;
    self.createImageBitmap = (src, opts) => { if (opts && 'imageOrientation' in opts) { optionCalls++; return Promise.reject(new TypeError("'from-image' is not a valid value")); } return real(src, opts); };
    try { r.fallback = await look(); r.optionCalls = optionCalls; } finally { self.createImageBitmap = real; }
    return r;
  }, EXIF6);
  expect(out.native, 'portrait after orientation 6 (raw pixels are landscape)').toEqual([100, 200]);
  expect(out.optionCalls).toBe(1);                                         // the mock really rejected the option once
  expect(out.fallback, 'old-Safari path (retry without the option) gives the same size').toEqual([100, 200]);
});

test('AC-MOB-08b the Remove button in an open zone panel is at least 44 px tall and fully on screen', async ({ page }) => {
  const id = await newArea(page, 'Remove size');
  await toStandardWithSampleZones(page, id);
  await page.locator('button.zone-toggle').first().tap();
  const rm = page.locator('.zone-row.open').getByRole('button', { name: /^Remove / });
  await expect(rm).toBeVisible();
  const b = await rm.boundingBox();
  expect(b.height, `Remove height ${b.height}`).toBeGreaterThanOrEqual(44);
  expect(b.width, `Remove width ${b.width}`).toBeGreaterThanOrEqual(44);
});

test.describe('memory mode (R6)', () => {
  test.beforeEach(({ guard }) => { guard.allow(/\[save failed\]|\[db\]/); });

  test('AC-MOB-11 session-only work area: created with storage blocked, standard kept for the session, audit result has no save controls', async ({ page }) => {
    await page.addInitScript(() => { window.__GL_TEST_FAIL_STORAGE = 'UnknownError'; });
    await page.goto('/');
    await expect(page.locator('[data-banner="storage"]')).toContainText(UNAVAILABLE);
    await expect(page.locator('[data-banner="storage"]')).toHaveClass(/banner-warn/);     // warning, not an error
    await expect(page.locator('#new-area')).toBeVisible();                                // no route error
    await page.fill('#new-area', 'Session only'); await page.click('button[type=submit]');
    await page.waitForURL(/#\/area\/mem-[^/]+$/);
    const id = page.url().split('#/area/')[1];
    await expect(page.getByText('This work area exists only in this tab. Nothing here is saved.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Run 5S audit' })).toHaveAttribute('aria-disabled', 'true');
    const setStd = page.getByRole('link', { name: 'Set the standard' });
    await expect(setStd).not.toHaveAttribute('aria-disabled', 'true');
    await setStd.tap();
    await page.waitForURL(new RegExp(`#/area/${id}/standard$`));
    await page.locator('#use-sample-standard').tap(); await page.locator('#use-sample-zones').tap();
    const save = page.locator('#save-standard');
    await expect(save).toHaveText('Continue without saving');
    await save.tap();
    await page.waitForURL(new RegExp(`#/area/${id}/audit$`));
    await page.locator('#use-sample-audit').tap();
    await expect(page.locator('.score-num')).toHaveText('60%', { timeout: 90_000 });
    await expect(page.locator('#save-audit')).toHaveCount(0);
    await expectInReach(page, page.locator('#another-audit'), 'Run another audit');
    await expect(page.getByRole('button', { name: /Delete work area/ })).toHaveCount(0);
  });

  test('AC-MOB-12 memory mode is not sticky: entering the audit screen after storage recovers brings back Save audit and clears the banner', async ({ page }) => {
    const id = await newArea(page, 'Not sticky');
    await toStandardWithSampleZones(page, id);
    await page.locator('#save-standard').tap(); await page.waitForURL(new RegExp(`#/area/${id}$`));
    await expect(page.getByRole('link', { name: 'Run 5S audit' })).toBeVisible();
    await page.evaluate(() => { window.__GL_TEST_FAIL_STORAGE = 'UnknownError'; });
    await page.evaluate((id) => { location.hash = `#/area/${id}/standard`; }, id);
    await expect(page.locator('[data-banner="storage"]')).toContainText(UNAVAILABLE);
    await page.evaluate(() => { delete window.__GL_TEST_FAIL_STORAGE; });
    await page.evaluate((id) => { location.hash = `#/area/${id}/audit`; }, id);
    await page.locator('#use-sample-audit').tap();
    await expect(page.locator('#save-audit')).toBeVisible({ timeout: 90_000 });
    await expect(page.locator('[data-banner="storage"]')).toHaveCount(0);
    await expect(page.locator('.score-num')).toHaveText('60%');
  });

  test('AC-MOB-13 failed save: the bar is fixed at the viewport bottom, the banner is scrolled into view, the status says where the details are', async ({ page }) => {
    const id = await newArea(page, 'Scroll to banner');
    await toStandardWithSampleZones(page, id);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    await expect(page.locator('.action-bar')).toHaveCSS('position', 'fixed');
    await page.evaluate(() => { window.__GL_TEST_FAIL_STORAGE = 'QuotaExceededError'; });
    await page.locator('#save-standard').tap();
    const banner = page.locator('[data-banner="storage"]');
    await expect(banner).toContainText(QUOTA);
    await expect.poll(() => banner.evaluate((el) => { const b = el.getBoundingClientRect(); return b.top >= 0 && b.bottom <= window.innerHeight; })).toBe(true);
    await expect(page.locator('.action-status')).toHaveText('Not saved. Details at the top of the page.');
    await expect(page.locator('.action-status')).toHaveClass(/is-reason/);
    await expect(page.locator('#save-standard')).toBeEnabled();
  });

  test('AC-MOB-14 storage failing ONLY at the thumbnail read (area page and library): warning banner, screen renders, no page error, no unhandled rejection', async ({ page }) => {
    await page.addInitScript(() => { window.__rej = []; window.addEventListener('unhandledrejection', (e) => window.__rej.push(String(e.reason && (e.reason.code || e.reason.name || e.reason)))); });
    const id = await newArea(page, 'Thumb read');
    await toStandardWithSampleZones(page, id);
    await page.locator('#save-standard').tap(); await page.waitForURL(new RegExp(`#/area/${id}$`));
    await expect(page.getByRole('link', { name: 'Run 5S audit' })).toBeVisible();
    // Targeted failure: the db layer reads __GL_TEST_FAIL_STORAGE inside getDB(). This getter reports UnknownError only when the
    // call comes from getImage(), so the work-area / standard / list reads succeed and only the thumbnail read sees the failure.
    // WebKit names no frame for the arrow function `getImage`, so also match its source line (found in db.js at test time).
    const imgLine = readFileSync(new URL('../../public/js/db/db.js', import.meta.url), 'utf8').split('\n').findIndex((l) => l.startsWith('export const getImage')) + 1;
    expect(imgLine, 'found getImage in db.js').toBeGreaterThan(0);
    await page.evaluate((line) => {
      window.__thumbHits = 0; const re = new RegExp(`getImage|db\\.js:${line}:`);
      Object.defineProperty(window, '__GL_TEST_FAIL_STORAGE', { configurable: true, get() { if (re.test(new Error().stack || '')) { window.__thumbHits++; return 'UnknownError'; } return undefined; } });
    }, imgLine);
    const dismiss = () => page.evaluate(() => document.querySelectorAll('#banners .banner').forEach((b) => b.remove()));
    // area page
    await page.evaluate(() => { location.hash = '#/'; }); await dismiss();
    await page.evaluate((id) => { location.hash = `#/area/${id}`; }, id);
    await expect(page.locator('[data-banner="storage"]')).toContainText(UNAVAILABLE);
    await expect(page.getByRole('heading', { level: 1, name: 'Thumb read' })).toBeVisible();           // screen still renders (no route error)
    await expect(page.getByRole('link', { name: 'Run 5S audit' })).toBeVisible();
    const hitsArea = await page.evaluate(() => window.__thumbHits);
    expect(hitsArea, 'the thumbnail read really hit the injected failure on the area page').toBeGreaterThan(0);
    // library (its card reads the thumbnail too)
    await page.evaluate(() => { location.hash = '#/settings'; }); await dismiss();
    await page.evaluate(() => { location.hash = '#/'; });
    await expect(page.locator('#new-area')).toBeVisible();
    await expect(page.getByText('Thumb read').first()).toBeVisible();
    expect(await page.evaluate(() => window.__thumbHits), 'the library also reached a failing getImage').toBeGreaterThan(hitsArea);
    await page.waitForTimeout(300);                       // give a stray rejection time to surface
    expect(await page.evaluate(() => window.__rej), 'unhandled rejections').toEqual([]);
  });
});
