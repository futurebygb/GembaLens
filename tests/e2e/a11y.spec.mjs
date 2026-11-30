// Wren's accessibility review, automated: axe-core (WCAG 2.0/2.1/2.2 A + AA rules) on every main screen.
// bypassCSP is needed only so the test can inject axe; the app itself runs under its normal CSP in every other spec.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { test as base, expect } from '@playwright/test';
import { newArea, sampleStandard, sampleAudit, samplePath } from './fixtures.mjs';

const AXE = fs.readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const test = base.extend({ context: async ({ browser, baseURL }, use) => { const c = await browser.newContext({ baseURL, bypassCSP: true }); await use(c); await c.close(); } });

async function audit(page, label) {
  await page.addScriptTag({ content: AXE });
  const r = await page.evaluate(() => window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } }));
  const v = r.violations.map((x) => `${label}: ${x.id} (${x.impact}) × ${x.nodes.length}: ${x.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(' | ')}`);
  return v;
}

test('AC-A11Y-01 no WCAG A/AA violations on library, area, audit result, path result, report, settings and help pages', async ({ page }) => {
  const all = [];
  for (const scheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme: scheme });
    const id = await newArea(page, `A11y ${scheme}`);
    await sampleStandard(page, id); await sampleAudit(page, id, 'before'); all.push(...await audit(page, `${scheme} audit view`));
    await samplePath(page, id, 'before'); all.push(...await audit(page, `${scheme} path view`));
    await page.goto(`/#/area/${id}/report`); await page.waitForSelector('#save-report'); all.push(...await audit(page, `${scheme} report builder`));
    await page.goto(`/#/area/${id}`); await page.waitForSelector('.list-row'); all.push(...await audit(page, `${scheme} area`));
    await page.goto('/#/'); await page.waitForSelector('.area-card'); all.push(...await audit(page, `${scheme} library`));
    await page.goto('/#/settings'); await page.waitForSelector('#export-library'); all.push(...await audit(page, `${scheme} settings`));
    for (const p of ['/how-it-works.html', '/resources.html']) { await page.goto(p); all.push(...await audit(page, `${scheme} ${p}`)); }
  }
  expect(all).toEqual([]);
});
