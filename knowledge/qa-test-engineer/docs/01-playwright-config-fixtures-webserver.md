# Playwright Test: fixtures, webServer, baseURL

## Fixtures
Source: [Playwright, Fixtures](https://playwright.dev/docs/test-fixtures)

> "Playwright Test is based on the concept of test fixtures. Test fixtures are used to establish the environment for each test, giving the test everything it needs and nothing else. Test fixtures are isolated between tests."

Built-in fixtures:
| Fixture | Description |
|---|---|
| `page` | "Isolated page for this test run." |
| `context` | "Isolated context for this test run. The page fixture belongs to this context as well." |
| `browser` | "Browsers are shared across tests to optimize resources." |
| `browserName` | "Either chromium, firefox or webkit." |
| `request` | "Isolated APIRequestContext instance for this test run." |

Why fixtures beat hooks: they "encapsulate setup and teardown in the same place", are "reusable between test files", are "on-demand" ("Playwright Test will setup only the ones needed by your test"), are "composable", and are "flexible".

Creating one, with `test.extend()`. Setup goes before `await use(value)` and teardown after it:
```js
export const test = base.extend({
  todoPage: async ({ page }, use) => {
    const todoPage = new TodoPage(page);
    await todoPage.goto();
    await use(todoPage);          // the test runs here
    await todoPage.removeAll();   // teardown
  },
});
```
- **Worker-scoped:** `[async ({ browser }, use, workerInfo) => { … }, { scope: 'worker' }]` is set up once per worker process.
- **Automatic:** "Automatic fixtures are set up for each test/worker, even when the test does not list them directly. To create an automatic fixture, use the tuple syntax and pass { auto: true }."
- **Timeout:** "Fixture is considered to be a part of a test … You can set a separate larger timeout for such a fixture", e.g. `{ timeout: 60000 }`.
- **Options:** `defaultItem: ['Something nice', { option: true }]`, overridable per project in the config.

## webServer + baseURL
Source: [Playwright, Web server](https://playwright.dev/docs/test-webserver)

```js
webServer: { command: 'npm run start', url: 'http://localhost:3000', reuseExistingServer: !process.env.CI },
use: { baseURL: 'http://localhost:3000' },
```
- `reuseExistingServer`: "If true, it will re-use an existing server on the port or url when available … This should be commonly set to !process.env.CI".
- `timeout`: "How long to wait for the process to start up and be available in milliseconds. Defaults to 60000."
- With `baseURL`, `page.goto('/login')` resolves against it ("by using the URL() constructor").
- An array of servers is allowed.

**Observed (this repo):** the `webServer.command` runs with **cwd = the config file's folder**. Our first attempt with a repo-relative path failed with `MODULE_NOT_FOUND`.

## Gemba Lens patterns (proven in `../examples/`)
- An auto fixture `sameOriginOnly` listens to `context.on('request')` (this includes worker requests) and asserts at teardown that no request left the origin. It is proven to catch a violation with an expected-failure test (`test.fail()`).
- `request.get('/vendor/opencv/opencv.wasm')` asserts `content-type: application/wasm` and the `\0asm` magic bytes.
- Use the repo's browser: pin `@playwright/test` to the **same version** as the preinstalled `playwright` (1.63.0 here) so it finds the installed Chromium. Pass `--trace off` unless debugging.
