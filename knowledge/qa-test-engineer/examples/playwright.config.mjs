// Playwright Test config for the QA examples (see ../docs/01-playwright-config-fixtures.md).
import { defineConfig, devices } from '@playwright/test';
export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.mjs',
  timeout: 60_000,
  reporter: 'list',
  use: { baseURL: 'http://localhost:4173', trace: 'off' },
  webServer: {                                   // docs: command, url, reuseExistingServer, timeout
    command: 'node static-server.mjs',          // runs with cwd = this config's folder
    url: 'http://localhost:4173/knowledge/qa-test-engineer/examples/static-server.mjs',
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] }, // Chromium fake camera
      },
    },
  ],
});
