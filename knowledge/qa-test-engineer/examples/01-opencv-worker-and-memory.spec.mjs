import { test, expect } from './fixtures.mjs';

test('opencv.wasm is served as application/wasm and the 5S pipeline passes in a worker', async ({ page, request }) => {
  const res = await request.get('/vendor/opencv/opencv.wasm');
  expect(res.status()).toBe(200);
  expect(res.headers()['content-type']).toBe('application/wasm');
  expect((await res.body()).subarray(0, 4)).toEqual(Buffer.from([0x00, 0x61, 0x73, 0x6d])); // "\0asm"

  await page.goto('/knowledge/opencvjs-expert/examples/01-5s-align-and-diff.html');
  await page.waitForFunction(() => window.__result !== undefined, null, { timeout: 45_000 });
  const r = await page.evaluate(() => window.__result);
  expect(r.ok).toBe(true);
  expect(r.details.zones).toMatchObject({ A: { status: 'ok' }, B: { status: 'missing' }, C: { status: 'misplaced' } });
});

test('leak check: released objects are collected (page.requestGC + WeakRef)', async ({ page }) => {
  await page.goto('/knowledge/qa-test-engineer/examples/static-server.mjs'); // any same-origin page
  // 1) create a big "suspect" and keep only a WeakRef to it, as the Playwright docs show
  await page.evaluate(() => { let suspect = new Uint8Array(32 * 1024 * 1024); globalThis.suspectWeakRef = new WeakRef(suspect); suspect = null; });
  await page.requestGC();
  expect(await page.evaluate(() => !globalThis.suspectWeakRef.deref())).toBe(true);
  // 2) the opposite: a real leak (still referenced) is NOT collected → the test would catch it
  await page.evaluate(() => { globalThis.leaky = new Uint8Array(1024); globalThis.leakRef = new WeakRef(globalThis.leaky); });
  await page.requestGC();
  expect(await page.evaluate(() => !!globalThis.leakRef.deref())).toBe(true);
});

test('Chromium-only heap metric via CDP stays bounded across repeated work', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'CDP is Chromium-only');
  await page.goto('/knowledge/qa-test-engineer/examples/static-server.mjs');
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  const heap = async () => (await cdp.send('Performance.getMetrics')).metrics.find((m) => m.name === 'JSHeapUsedSize').value;
  await page.requestGC(); const before = await heap();
  for (let i = 0; i < 5; i++) await page.evaluate(() => { const a = []; for (let j = 0; j < 1e5; j++) a.push({ j }); return a.length; });
  await page.requestGC(); const after = await heap();
  expect(after - before).toBeLessThan(5 * 1024 * 1024); // < 5 MB growth after GC
});

// Proof that the auto fixture works: this test makes an off-origin request, so the fixture's
// teardown assertion fails it. test.fail() marks that failure as EXPECTED (reported as passing).
test('network guard catches requests to other origins', async ({ page }) => {
  test.fail();
  await page.goto('/knowledge/qa-test-engineer/examples/static-server.mjs');
  await page.evaluate(() => fetch('http://third-party.invalid/pixel.gif').catch(() => {}));
});
