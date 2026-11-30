// Served headers, help pages, engine status. AC-NET-08, AC-DOC-01, AC-UX-01.
import { test, expect } from './fixtures.mjs';

test('AC-NET-08 served headers: wasm MIME + immutable, strict page CSP, worker CSP', async ({ request }) => {
  const w = await request.get('/vendor/opencv/4.13.0/opencv.wasm');
  expect(w.headers()['content-type']).toBe('application/wasm');
  expect(w.headers()['cache-control']).toBe('public, max-age=31536000, immutable');
  const html = await request.get('/');
  expect(html.headers()['content-security-policy']).not.toContain("'unsafe-eval'");
  expect((await request.get('/js/worker/cv-worker.js')).headers()['content-security-policy']).toContain("'unsafe-eval'");
});

test('AC-DOC-01 How it works and Resources are linked from the app and list the required links', async ({ page }) => {
  await page.goto('/');
  await page.click('.tabs >> text=How it works');
  for (const t of ['OpenCV.js', 'WebAssembly', 'IndexedDB']) await expect(page.locator('h2', { hasText: t })).toBeVisible();
  await page.click('.tabs >> text=Resources');
  await expect(page.locator('a[href="https://github.com/futurebygb/GembaLens"]')).toBeVisible();
  await expect(page.locator('a[href="https://cvfinal-doc-scanner.netlify.app/guide/"]')).toBeVisible();
  expect(await page.locator('main a[href^="https://"]').count()).toBeGreaterThan(40);
});

test('AC-UX-01 engine status: loading → ready with the OpenCV version, shown in Settings', async ({ page }) => {
  await page.goto('/#/settings');
  await expect(page.locator('#engine-chip')).toHaveAttribute('data-state', 'ready', { timeout: 45_000 });
  await expect(page.locator('#engine-status-detail')).toContainText('OpenCV 4.13.0');
});
