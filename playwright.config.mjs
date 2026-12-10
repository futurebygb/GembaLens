// Playwright Test config for Gemba Lens (Chromium). Owner: Vera (qa-test-engineer).
import { defineConfig, devices } from '@playwright/test';
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: '*.spec.mjs',
  timeout: 180_000,
  workers: 2,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:4173', trace: 'off', acceptDownloads: true },
  webServer: { command: 'node tests/server/serve.mjs 4173', url: 'http://localhost:4173/index.html', reuseExistingServer: !process.env.CI, timeout: 30_000 },
  projects: [
    { name: 'chromium', testIgnore: 'mobile.spec.mjs', use: { ...devices['Desktop Chrome'],
      launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] } } },
    // Phone viewports (touch, mobile user agent, device scale factor) on Chromium. AC-MOB-01..04.
    { name: 'mobile-pixel', testMatch: 'mobile.spec.mjs', use: { ...devices['Pixel 7'] } },
    { name: 'mobile-iphone', testMatch: 'mobile.spec.mjs', use: { ...devices['iPhone 13'], browserName: 'chromium' } },
  ],
});
