// Phone viewport: the app opens and works on the first try on a phone. AC-MOB-01..04.
// Runs in the 'pixel-chromium', 'iphone-chromium' and 'iphone-webkit' projects (phone viewport, touch, mobile UA).
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test, expect, newArea, truth } from './fixtures.mjs';

const SAMPLES = fileURLToPath(new URL('../../public/samples/', import.meta.url));
const sample = (f) => path.join(SAMPLES, f);

/** Fails when the page is wider than the phone screen (sideways scrolling). Lists the culprits. */
async function expectNoHorizontalOverflow(page, where) {
  const r = await page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const wide = [...document.querySelectorAll('body *')].filter((el) => {
      const b = el.getBoundingClientRect(); if (!b.width) return false;
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { const o = getComputedStyle(p).overflowX; if (o === 'auto' || o === 'scroll' || o === 'hidden') return false; }
      return b.right > vw + 1 && !el.closest('.visually-hidden');
    }).slice(0, 5).map((el) => `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}.${[...el.classList].join('.')} right=${Math.round(el.getBoundingClientRect().right)}`);
    return { vw, sw: document.documentElement.scrollWidth, wide };
  });
  expect(r.sw, `${where}: page width ${r.sw} > screen ${r.vw}; too wide: ${r.wide.join(', ')}`).toBeLessThanOrEqual(r.vw);
  expect(r.wide, `${where}: elements past the right edge`).toEqual([]);
  // controls must not stick out of their card (e.g. a button pushed past the card edge by a wide input)
  const clipped = await page.evaluate(() => [...document.querySelectorAll('.card .btn, .card input:not(.visually-hidden), .card select')].filter((el) => {
    const c = el.closest('.card').getBoundingClientRect(), b = el.getBoundingClientRect();
    return b.width && (b.right > c.right + 1 || b.left < c.left - 1);
  }).map((el) => el.id || el.textContent.trim() || el.name));
  expect(clipped, `${where}: controls outside their card`).toEqual([]);
}

test('AC-MOB-01 every screen fits the phone width and the main navigation is reachable', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#new-area')).toBeVisible();
  await expectNoHorizontalOverflow(page, 'home');
  const id = await newArea(page, 'Phone test area');
  for (const route of [`#/area/${id}`, `#/area/${id}/standard`, `#/area/${id}/audit`, `#/area/${id}/spaghetti`, '#/settings']) {
    await page.goto(`/${route}`); await page.waitForLoadState('networkidle');
    await expectNoHorizontalOverflow(page, route);
  }
  for (const p of ['/how-it-works.html', '/resources.html']) { await page.goto(p); await expectNoHorizontalOverflow(page, p); }
  await page.goto('/');
  // the top bar leaves most of the screen for content
  const bar = await page.locator('.topbar').boundingBox(); const vh = page.viewportSize().height;
  expect(bar.height, `top bar ${bar.height}px of ${vh}px`).toBeLessThanOrEqual(vh * 0.2);
  for (const t of ['Work areas', 'Settings', 'How it works', 'Resources']) await expect(page.locator('.tabs a', { hasText: t })).toBeInViewport();
  // touch targets in the top bar are at least 44 px tall (Apple HIG)
  for (const h of await page.locator('.tabs a').evaluateAll((a) => a.map((x) => x.getBoundingClientRect().height))) expect(h).toBeGreaterThanOrEqual(44);
});

test('AC-MOB-02 photo inputs offer both the phone camera (capture) and the photo library; video input accepts video', async ({ page }) => {
  const id = await newArea(page);
  await page.goto(`/#/area/${id}/standard`);
  await expect(page.locator('#std-file')).toHaveAttribute('accept', 'image/*');
  expect(await page.locator('#std-file').getAttribute('capture')).toBeNull();          // library / files
  await expect(page.locator('#std-camera')).toHaveAttribute('accept', 'image/*');
  await expect(page.locator('#std-camera')).toHaveAttribute('capture', 'environment');  // rear camera
  await expect(page.locator('label[for="std-camera"]')).toBeVisible();
  await expect(page.locator('label[for="std-file"]')).toBeVisible();
  await page.goto(`/#/area/${id}/spaghetti`);
  await expect(page.locator('#vid-file')).toHaveAttribute('accept', 'video/*');
  await expect(page.locator('label[for="vid-file"]')).toBeVisible();
});

test('AC-MOB-03 5S Snap on a phone: upload the standard, take the audit photo with the camera input, see the right result', async ({ page, request }) => {
  const t = await truth(request);
  const zones = (await (await request.get('/samples/5s-sample-zones.json')).json()).zones;
  const id = await newArea(page, 'Station 3 (phone)');
  await page.goto(`/#/area/${id}/standard`);
  await page.setInputFiles('#std-file', sample('5s-standard.jpg'));
  await expect(page.locator('.editor-canvas')).toBeVisible();
  await expectNoHorizontalOverflow(page, 'standard editor');
  for (const [i, z] of zones.entries()) {
    await page.locator('#add-zone').tap();
    const row = page.locator('.zone-row').nth(i);
    await row.locator('input[name="name"]').fill(z.name);
    for (const k of ['x', 'y', 'w', 'h']) { const inp = row.locator(`input[name="${k}"]`); await inp.fill(String(z[k])); await inp.dispatchEvent('change'); }
  }
  await page.locator('#save-standard').tap(); await page.waitForURL(new RegExp(`#/area/${id}$`));
  await page.goto(`/#/area/${id}/audit`);
  await expect(page.locator('#aud-camera')).toHaveAttribute('capture', 'environment');
  await page.setInputFiles('#aud-camera', sample('5s-audit.jpg'));                       // what the phone camera hands back
  await page.waitForSelector('#save-audit', { timeout: 90_000 });
  const rows = await page.$$eval('tr[data-zone-name]', (r) => Object.fromEntries(r.map((x) => [x.dataset.zoneName, x.dataset.status])));
  expect(rows).toEqual(t['5s'].expected);
  await expect(page.locator('.score-num')).toHaveText('60%');
  await expectNoHorizontalOverflow(page, 'audit result');
  await page.locator('#save-audit').tap(); await page.waitForURL(/\/audit\/[^/]+$/);
  await expectNoHorizontalOverflow(page, 'saved audit');
});

test('AC-MOB-04 Spaghetti on a phone: upload a video, set the scale with the number fields, get the walking distance', async ({ page, request }) => {
  const t = await truth(request);
  const id = await newArea(page, 'CNC cell (phone)');
  await page.goto(`/#/area/${id}/spaghetti`);
  await page.setInputFiles('#vid-file', sample(t.walk.files[0]));
  const c = t.walk.calibration;
  const set = async (sel, v) => { const inp = page.locator(sel); await inp.fill(String(v)); await inp.dispatchEvent('change'); };
  await set('#cal-p1x', c.p1[0]); await set('#cal-p1y', c.p1[1]); await set('#cal-p2x', c.p2[0]); await set('#cal-p2y', c.p2[1]); await set('#cal-feet', c.feet);
  await expectNoHorizontalOverflow(page, 'calibration');
  await expect(page.locator('#cal-done')).toBeEnabled();
  await page.locator('#cal-done').tap();
  await page.waitForSelector('#save-path', { timeout: 150_000 });
  const ft = parseFloat(await page.textContent('#distance-ft'));
  expect(Math.abs(ft - t.walk.trueDistanceFt) / t.walk.trueDistanceFt).toBeLessThan(0.05);
  await expectNoHorizontalOverflow(page, 'spaghetti result');
});
