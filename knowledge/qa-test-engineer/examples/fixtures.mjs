// Custom fixtures (test.extend): an automatic same-origin network guard for every test.
import { test as base, expect } from '@playwright/test';
export const test = base.extend({
  // Auto fixture: fails the test if the page or its workers talk to any other origin (privacy, D1).
  sameOriginOnly: [async ({ page, baseURL }, use) => {
    const offOrigin = [];
    const origin = new URL(baseURL).origin;
    page.context().on('request', (req) => { const u = new URL(req.url()); if (/^https?:$/.test(u.protocol) && u.origin !== origin) offOrigin.push(req.url()); });
    await use();
    expect(offOrigin, 'requests to other origins').toEqual([]);
  }, { auto: true }],
});
export { expect };
