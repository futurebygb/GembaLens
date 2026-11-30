# Knowledge: qa-test-engineer

Scope: Playwright fixtures, webServer, requestGC/WeakRef, CDPSession, fake camera.

**Read every file here before answering** (the agent file `.claude/agents/qa-test-engineer.md` says so). Notes quote official sources and link them. Examples were run and verified in this repo on 2026-11-30.

## docs/
- [`01-playwright-config-fixtures-webserver.md`](docs/01-playwright-config-fixtures-webserver.md): Playwright Test: fixtures, webServer, baseURL (sources: playwright.dev)
- [`02-memory-checks-cdp-fake-camera.md`](docs/02-memory-checks-cdp-fake-camera.md): Memory checks, CDP metrics, fake camera, Wasm heap (sources: playwright.dev)

## examples/
- `01-opencv-worker-and-memory.spec.mjs`: Playwright Test spec (`npx playwright test -c knowledge/qa-test-engineer/examples/playwright.config.mjs`)
- `02-fake-camera.spec.mjs`: Playwright Test spec (`npx playwright test -c knowledge/qa-test-engineer/examples/playwright.config.mjs`)
- `fixtures.mjs`: supporting file
- `playwright.config.mjs`: supporting file
- `static-server.mjs`: supporting file
