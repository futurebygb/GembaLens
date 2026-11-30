// Layer 3: optional live camera (Chromium fake camera). AC-CAM-01..04, PRIV-04/05.
import { test, expect, newArea } from './fixtures.mjs';

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {                       // count getUserMedia calls and keep every stream
    window.__gum = 0; window.__streams = [];
    const orig = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
    navigator.mediaDevices.getUserMedia = async (c) => { window.__gum++; const s = await orig(c); window.__streams.push(s); return s; };
  });
});

test('AC-CAM-01..03 camera asked only after "Use camera" + Continue; upload stays available; Stop ends every track', async ({ page, context, baseURL }) => {
  await context.grantPermissions(['camera'], { origin: baseURL });
  const id = await newArea(page);
  await page.goto(`/#/area/${id}/spaghetti`);
  await expect(page.locator('label[for="vid-file"]')).toBeVisible();                 // upload option always there
  expect(await page.evaluate(() => window.__gum)).toBe(0);                            // AC-CAM-01
  await page.click('#use-camera');
  const buttons = page.locator('dialog button'); await expect(buttons).toHaveCount(1); await expect(buttons).toHaveText('Continue'); // AC-CAM-02
  expect(await page.evaluate(() => window.__gum)).toBe(0);
  await buttons.click();
  await page.waitForSelector('#freeze-frame');
  expect(await page.evaluate(() => window.__gum)).toBe(1);
  await page.click('#freeze-frame');
  const set = async (sel, v) => { await page.fill(sel, String(v)); await page.dispatchEvent(sel, 'change'); };
  await set('#cal-p1x', 100); await set('#cal-p1y', 200); await set('#cal-p2x', 400); await set('#cal-p2y', 200); await set('#cal-feet', 10);
  await page.click('#cal-done');
  await expect(page.locator('.rec-chip')).toContainText('Tracking');
  await page.waitForTimeout(3000);
  await page.click('#stop-tracking');
  await expect(page.locator('#save-path, .error-state').first()).toBeVisible({ timeout: 20_000 });
  expect(await page.evaluate(() => window.__streams.flatMap((s) => s.getTracks()).map((t) => t.readyState))).toEqual(['ended']); // AC-CAM-03 / PRIV-04
  await expect(page.locator('label[for="vid-file"]')).toBeVisible();
});

test('PRIV-04 leaving the screen while the camera is live stops the camera', async ({ page, context, baseURL }) => {
  await context.grantPermissions(['camera'], { origin: baseURL });
  const id = await newArea(page);
  await page.goto(`/#/area/${id}/spaghetti`); await page.click('#use-camera'); await page.click('dialog button');
  await page.waitForSelector('#freeze-frame');
  await page.click('.tabs a[data-tab="settings"]'); await page.waitForURL(/settings/);
  await expect.poll(() => page.evaluate(() => window.__streams.flatMap((s) => s.getTracks()).map((t) => t.readyState))).toEqual(['ended']);
});

test('AC-CAM-04 a denied camera shows plain-language help and the upload way forward', async ({ page }) => {
  await page.addInitScript(() => { navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('denied', 'NotAllowedError'); }; });
  const id = await newArea(page);
  await page.goto(`/#/area/${id}/spaghetti`); await page.click('#use-camera'); await page.click('dialog button');
  await expect(page.locator('[data-camera-error="NotAllowedError"]')).toContainText("Camera access is off for this site");
  await expect(page.locator('[data-camera-error] label[for="vid-file"]')).toHaveText('Upload a video instead');
});
