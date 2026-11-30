// Layer 3: Kaizen Report before vs. after with the sample files. AC-KZ-06..07.
import { test, expect, newArea, sampleStandard, sampleAudit, samplePath, readStore } from './fixtures.mjs';

test('AC-KZ-06 report: 5S Snap 60% → 100% (+40 points) and walking distance before → after with % change; snapshot survives deletes', async ({ page }) => {
  const id = await newArea(page, 'Kaizen cell');
  await sampleStandard(page, id);
  await sampleAudit(page, id, 'before'); await sampleAudit(page, id, 'after');
  const b = await samplePath(page, id, 'before'); const a = await samplePath(page, id, 'after');
  await page.goto(`/#/area/${id}/report`);
  await page.fill('#cycles-day', '40'); await page.fill('#days-year', '240');
  await page.fill('#n-problem', 'Operator walks to the tool crib and bench every cycle.');
  await page.fill('#n-change', 'Point-of-use tool crib and bench next to the machine.');
  await expect(page.locator('tr[data-kpi="5s"]')).toContainText('+40 points (60% → 100%)');
  const pct = ((a - b) / b * 100);
  const row = await page.textContent('tr[data-kpi="walking"]');
  const shown = Number(/\(\u2212(\d+\.\d)%\)/.exec(row)[1]);                // displayed values are rounded to 0.1 ft
  expect(Math.abs(shown - Math.abs(pct))).toBeLessThan(0.2);
  expect(row).toMatch(/\u2212\d+\.\d ft \(\u2212\d+\.\d%\)/);
  await expect(page.locator('tr[data-kpi="miles"]')).toContainText('miles (at 40 cycles/day × 240 days/yr)');
  await expect(page.locator('.report')).toContainText('Wrench: Missing → OK');
  await page.click('#save-report'); await page.waitForURL(/#\/report\//);
  const reportUrl = page.url();
  const rep = (await readStore(page, 'reports'))[0];
  test.info().annotations.push({ type: 'kaizen', description: `walking ${b} → ${a} ft (${pct.toFixed(1)}%), miles/yr ${rep.metrics.walking.milesPerYear.toFixed(1)}` });
  // delete the source audits/paths: the saved report keeps its numbers (snapshot)
  for (const aud of await readStore(page, 'audits')) await page.evaluate(async (i) => (await import('/js/db/db.js')).deleteAudit(i), aud.id);
  await page.goto(reportUrl); await page.reload();
  await expect(page.locator('tr[data-kpi="5s"]')).toContainText('+40 points');
  await expect(page.locator('.report')).not.toContainText('5S score ');   // Kai: never "5S score" without "Snap"
});
