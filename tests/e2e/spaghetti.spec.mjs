// Layer 2: Spaghetti Diagram from the uploaded sample video with two-point calibration. AC-SP-04..06, PRIV-01, AC-CAL-01.
import { test, expect, newArea, samplePath, readStore, truth } from './fixtures.mjs';

test('AC-SP-04 sample video: walking distance within ±5% of the true route; only numbers are stored', async ({ page, request }) => {
  const t = await truth(request);
  const id = await newArea(page, 'CNC cell 3');
  const ft = await samplePath(page, id, 'before');
  const err = (ft - t.walk.trueDistanceFt) / t.walk.trueDistanceFt;
  test.info().annotations.push({ type: 'distance', description: `${ft} ft vs truth ${t.walk.trueDistanceFt} ft (${(err * 100).toFixed(2)}%)` });
  expect(Math.abs(err)).toBeLessThan(0.05);
  const paths = await readStore(page, 'paths');
  expect(paths).toHaveLength(1);
  const json = JSON.stringify(paths[0]);
  expect(json).not.toContain('[Blob');                                   // PRIV-01: no image/video in the path record
  expect(json).not.toMatch(/Uint8|ImageData|data:image|data:video/);
  expect(paths[0].points).toMatch(/^\[Float32Array \d+\]$/);
  expect(paths[0].calibration.ftPerPx).toBeCloseTo(0.05, 6);            // AC-CAL-03: 10 ft / 200 px
  expect((await readStore(page, 'images'))).toHaveLength(0);            // nothing from the video ended up in images
});

test('AC-SP-05 "after" sample video measures the shorter route within ±5%', async ({ page, request }) => {
  const t = await truth(request);
  const id = await newArea(page);
  const ft = await samplePath(page, id, 'after');
  expect(Math.abs(ft - t.walkAfter.trueDistanceFt) / t.walkAfter.trueDistanceFt).toBeLessThan(0.05);
});

test('AC-CAL-01 Done stays disabled until two points ≥ 50 px apart and 1–200 ft', async ({ page }) => {
  const id = await newArea(page);
  await page.goto(`/#/area/${id}/spaghetti`); await page.click('#use-sample-video');
  await page.waitForSelector('#cal-done');
  await expect(page.locator('#cal-done')).toBeDisabled();
  const set = async (sel, v) => { await page.fill(sel, String(v)); await page.dispatchEvent(sel, 'change'); };
  await set('#cal-p1x', 300); await set('#cal-p1y', 200); await set('#cal-p2x', 320); await set('#cal-p2y', 200);
  await expect(page.locator('#cal-done')).toBeDisabled();               // 20 px apart
  await set('#cal-p2x', 500); await expect(page.locator('#cal-done')).toBeEnabled();
  await set('#cal-feet', 500); await expect(page.locator('#cal-done')).toBeDisabled();
  await set('#cal-feet', 10); await expect(page.locator('#cal-done')).toBeEnabled();
});
