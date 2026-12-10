// Layer 1: 5S Snap end to end with the sample photos. AC-5S-01..04, AC-UX-02.
import { test, expect, newArea, sampleStandard, sampleAudit, readStore, truth } from './fixtures.mjs';

test('AC-5S-01 sample audit: Wrench missing, Tape measure out of place, others OK, score 60%', async ({ page, request }) => {
  const t = await truth(request);
  const id = await newArea(page); await sampleStandard(page, id);
  const { rows, score } = await sampleAudit(page, id, 'before');
  expect(rows).toEqual(t['5s'].expected);
  expect(score).toBe('60%');
  await expect(page.locator('.score-label')).toContainText('3 of 5 zones OK');
  await expect(page.locator('.footnote')).toContainText('Sort, Shine and Sustain still need a walk at the gemba');
  const audits = await readStore(page, 'audits');
  expect(audits).toHaveLength(1); expect(audits[0].alignMethod).toBe('orb'); expect(audits[0].inliers).toBeGreaterThan(100);
});

test('AC-5S-02 "after" sample (all tools home, different camera and light) scores 100%', async ({ page }) => {
  const id = await newArea(page); await sampleStandard(page, id);
  const { rows, score } = await sampleAudit(page, id, 'after');
  expect(Object.values(rows).every((s) => s === 'ok')).toBe(true); expect(score).toBe('100%');
});

test('AC-5S-03 manual 4-corner alignment works (fallback path)', async ({ page, request }) => {
  const id = await newArea(page); await sampleStandard(page, id);
  await page.goto(`/#/area/${id}/audit`); await page.click('#use-sample-audit');
  await page.waitForSelector('#save-audit', { timeout: 60_000 });
  await page.click('text=Align by hand instead');
  await page.click('summary');
  // Landmarks: the 4 corners of the header sign / clock area, computed from the known camera move in the generator.
  const std = [[70, 40], [1210, 36], [1210, 590], [0, 590]];
  const aud = await page.evaluate(async (std) => {
    const { CvEngine } = await import('/js/worker/rpc-client.js');
    const e = new CvEngine(); const b = async (u) => createImageBitmap(await (await fetch(u)).blob());
    const zones = (await (await fetch('/samples/5s-sample-zones.json')).json()).zones;
    const s = await b('/samples/5s-standard.jpg'), a = await b('/samples/5s-audit.jpg');
    const r = await e.call('5s:compare', { std: s, aud: a, zones }, [s, a]); e.terminate();
    const m = r.homography; const det = (a, b, c, d) => a * d - b * c;
    // invert H (audit→standard) to map standard landmarks into the audit photo
    const [a0, a1, a2, a3, a4, a5, a6, a7, a8] = m;
    const inv = [det(a4, a5, a7, a8), -det(a1, a2, a7, a8), det(a1, a2, a4, a5), -det(a3, a5, a6, a8), det(a0, a2, a6, a8), -det(a0, a2, a3, a5), det(a3, a4, a6, a7), -det(a0, a1, a6, a7), det(a0, a1, a3, a4)];
    return std.map(([x, y]) => { const w = inv[6] * x + inv[7] * y + inv[8]; return [Math.round((inv[0] * x + inv[1] * y + inv[2]) / w), Math.round((inv[3] * x + inv[4] * y + inv[5]) / w)]; });
  }, std);
  const inputs = page.locator('.coords input');
  const all = [...std, ...aud];
  for (let i = 0; i < 8; i++) { await inputs.nth(2 * i).fill(String(all[i][0])); await inputs.nth(2 * i).dispatchEvent('change'); await inputs.nth(2 * i + 1).fill(String(all[i][1])); await inputs.nth(2 * i + 1).dispatchEvent('change'); }
  await page.click('#check-zones');
  await page.waitForSelector('#save-audit', { timeout: 60_000 });
  await expect(page.locator('.card-meta', { hasText: 'Aligned by hand' })).toBeVisible();
  const rows = await page.$$eval('tr[data-zone-name]', (r) => Object.fromEntries(r.map((x) => [x.dataset.zoneName, x.dataset.status])));
  expect(rows).toEqual((await truth(request))['5s'].expected);
});

test('AC-UX-02 zones can be created and named with the keyboard only', async ({ page }) => {
  const id = await newArea(page);
  await page.goto(`/#/area/${id}/standard`); await page.click('#use-sample-standard');
  // Do not wait for #add-zone to be visible: .editor { display: grid } overrides [hidden], so the empty editor
  // is visible before the photo has decoded and Add zone then throws on photo === null (app bug, see HANDOFF).
  // The canvas is resized to the photo only once load() has finished.
  await expect(page.locator('.editor-canvas')).toHaveJSProperty('width', 1280);
  await page.focus('#add-zone'); await page.keyboard.press('Enter');
  await page.keyboard.type('Torque wrench');
  const name = page.locator('.zone-row input[name="name"]').first();
  await expect(name).toHaveValue('Torque wrench');
  await page.focus('.editor-canvas'); await page.keyboard.press('Shift+ArrowRight');
  await expect(page.locator('.zone-row input[name="x"]').first()).toHaveValue(String(Math.round(1280 / 2 - Math.round(1280 / 6) / 2) + 10));
  await expect(page.locator('#save-standard')).toBeEnabled();
});
