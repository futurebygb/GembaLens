// 5S Snap v2 regression fixtures (AC-5S-V2-01..06 from docs/lean/5s-snap-v2-rules.md), engine level.
// Fixtures are TUNE-set photos (public/samples/tune/, synthetic, no eval images). Otto tuned on these, so they are
// REGRESSION fixtures, not accuracy evidence. Zone order in 5s-sample-zones.json: Hammer, Wrench, Screwdriver, Tape measure, Pliers.
import { test, expect, newArea, sampleStandard } from './fixtures.mjs';

/** Run the real worker on the sample standard vs a sample/tune photo; returns {name: {status, reason, offset}} + score. */
async function compare(page, photo) {
  await page.goto('/index.html#/settings');
  return page.evaluate(async (photo) => {
    const { CvEngine } = await import('/js/worker/rpc-client.js');
    const e = new CvEngine();
    try {
      const zones = (await (await fetch('/samples/5s-sample-zones.json')).json()).zones;
      const bm = async (u) => createImageBitmap(await (await fetch(u)).blob());
      const s = await bm('/samples/5s-standard.jpg'), a = await bm(photo);
      const r = await e.call('5s:compare', { std: s, aud: a, zones }, [s, a]);
      const byId = Object.fromEntries(r.zoneResults.map((z) => [z.zoneId, z]));
      return { score: r.score, zones: Object.fromEntries(zones.map((z) => [z.name, { status: byId[z.id].status, reason: byId[z.id].reason, offset: byId[z.id].offset }])) };
    } finally { e.terminate(); }
  }, photo);
}
const statuses = (r) => Object.fromEntries(Object.entries(r.zones).map(([n, z]) => [n, z.status]));

test('AC-5S-V2-01 + AC-5S-V2-03 very dim photo: tools at home stay OK, the empty Wrench slot is still Missing (tune-20)', async ({ page }) => {
  const r = await compare(page, '/samples/tune/tune-20.jpg');
  expect(statuses(r)).toEqual({ Hammer: 'ok', Wrench: 'missing', Screwdriver: 'ok', 'Tape measure': 'ok', Pliers: 'ok' });
  expect(r.zones.Wrench.reason).toBe('changed-missing');
  expect(r.score).toBe(80);
});

test('AC-5S-V2-01 warm LED photo with every tool home scores 100 (tune-29) and an occluder clip does not break it (tune-16)', async ({ page }) => {
  for (const f of ['tune-29', 'tune-16']) {
    const r = await compare(page, `/samples/tune/${f}.jpg`);
    expect(Object.values(statuses(r)), f).toEqual(['ok', 'ok', 'ok', 'ok', 'ok']);
    expect(r.score, f).toBe(100);
  }
});

test('AC-5S-V2-02 + AC-5S-V2-05 colored look-alike in the Screwdriver slot is Out of place, reason color-mismatch, no offset (no arrow); counts as not OK (tune-02)', async ({ page }) => {
  const r = await compare(page, '/samples/tune/tune-02.jpg');
  expect(r.zones.Screwdriver).toEqual({ status: 'misplaced', reason: 'color-mismatch', offset: null });
  expect(statuses(r)).toMatchObject({ Hammer: 'ok', Wrench: 'missing', 'Tape measure': 'ok', Pliers: 'ok' });
  expect(r.score).toBe(60);                         // 3 of 5 OK: the look-alike is not rescued by "not empty"
});

test('AC-5S-V2-06 shape: several not-OK kinds in one photo give distinct statuses (tune-21: look-alike Hammer, two others elsewhere)', async ({ page }) => {
  const r = await compare(page, '/samples/tune/tune-21.jpg');
  const reasons = Object.values(r.zones).map((z) => z.reason);
  expect(reasons).toContain('color-mismatch');      // the colored look-alike Hammer is flagged, not silently OK
  expect(Object.values(statuses(r)).filter((s) => s !== 'ok').length).toBeGreaterThanOrEqual(2);
});

// The reason line in the UI is not built yet (public/js/ui/audit.js shows only the status badge). test.fail() keeps this
// honest: it passes while the feature is missing and turns red the day it ships, so the marker must then be removed.
test('AC-5S-V2-02 UI: the Out of place row of a color-mismatch zone shows the reason line', async ({ page }) => {
  test.fail(true, 'reason line not implemented in public/js/ui/audit.js yet (needs: frontend-web-engineer)');
  const id = await newArea(page); await sampleStandard(page, id);
  await page.goto(`/#/area/${id}/audit`);
  await page.setInputFiles('#aud-file', 'public/samples/tune/tune-02.jpg');
  await page.waitForSelector('#save-audit', { timeout: 60_000 });
  const row = page.locator('tr[data-zone-name="Screwdriver"]');
  await expect(row).toHaveAttribute('data-status', 'misplaced');
  await expect(row).toContainText("color doesn't match the standard", { timeout: 2000 });
});
