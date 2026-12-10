// AC-5S-ERR-01..03: friendly copy for engine errors on the audit screen (public/js/ui/audit.js, friendlyCompareError).
// No app changes: an init script wraps Worker.prototype.postMessage and answers '5s:compare' with an error reply in the
// RPC envelope {id, ok:false, error:{message, code, details}} (public/js/worker/rpc-client.js). Every other message goes to the real worker.
import { test, expect, newArea, sampleStandard } from './fixtures.mjs';

const SECRET = 'SECRET_cv_what_cv::warpPerspective src.empty() in function xyz';   // must never reach the DOM

async function forceCompareError(page, error) {
  await page.addInitScript((error) => {
    const orig = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (msg, ...rest) {
      if (msg && msg.type === '5s:compare' && window.__forceCompareError) {
        const id = msg.id, e = window.__forceCompareError;
        setTimeout(() => this.onmessage && this.onmessage({ data: { id, ok: false, error: e } }), 20);
        return undefined;                                          // the real worker never sees it
      }
      return orig.call(this, msg, ...rest);
    };
    window.__forceCompareError = error;
  }, error);
}

async function openAudit(page) {
  const id = await newArea(page);
  await sampleStandard(page, id);
  await page.goto(`/#/area/${id}/audit`);
  await page.click('#use-sample-audit');
}

const cases = [
  ['AC-5S-ERR-01 CV_EXCEPTION shows the friendly internal-error copy and hides details.what',
    { message: 'OpenCV exception', code: 'CV_EXCEPTION', details: { what: SECRET } },
    "Couldn't check this photo. Try again. If it keeps happening, take the audit photo again.", 'retry'],
  ['AC-5S-ERR-02 BAD_ZONE (by index) names the zone and says how to fix it',
    { message: 'Zone 2 invalid', code: 'BAD_ZONE', details: { index: 2, what: SECRET } },
    'Zone “Screwdriver” has an invalid size or position. Open the standard and redraw it.', 'standard'],
  ['AC-5S-ERR-03 BAD_ZONE without a findable zone falls back to the generic zone copy',
    { message: 'bad zone', code: 'BAD_ZONE', details: { index: 99, what: SECRET } },
    'A zone has an invalid size or position. Open the standard and redraw it.', 'standard'],
];

for (const [name, error, copy, action] of cases) {
  test(name, async ({ page }) => {
    await forceCompareError(page, error);
    await openAudit(page);
    const alert = page.locator('.error-state[role="alert"]');
    await expect(alert).toBeVisible({ timeout: 60_000 });
    await expect(alert.locator('p')).toHaveText(copy);
    if (action === 'retry') await expect(alert.getByRole('button', { name: 'Try again' })).toBeVisible();
    else {                                                          // BAD_ZONE: retrying cannot help, so the action is a link to the standard
      await expect(alert.getByRole('link', { name: 'Open standard' })).toHaveAttribute('href', /\/standard$/);
      await expect(alert.getByRole('button', { name: 'Try again' })).toHaveCount(0);
    }
    // dev-only details never reach the DOM (text, attributes) or the raw message either
    const dom = await page.evaluate(() => document.documentElement.outerHTML);
    expect(dom).not.toContain('SECRET_cv_what');
    expect(dom).not.toContain('warpPerspective');
    expect(dom).not.toContain('OpenCV exception');
    expect(dom).not.toContain('Zone 2 invalid');
    expect(await page.locator('#save-audit').count()).toBe(0);     // no result was produced
  });
}
