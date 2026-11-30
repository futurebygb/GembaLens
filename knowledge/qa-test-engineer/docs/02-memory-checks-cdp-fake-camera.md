# Memory checks, CDP metrics, fake camera, Wasm heap

## page.requestGC() + WeakRef
Source: Playwright API docs for `Page.requestGC()` ([class-page](https://playwright.dev/docs/api/class-page); the text below is quoted from the doc comment shipped in `playwright-core` 1.63.0 `types.d.ts`)

> "Request the page to perform garbage collection. Note that there is no guarantee that all unreachable objects will be collected. This is useful to help detect memory leaks. For example, if your page has a large object 'suspect' that might be leaked, you can check that it does not leak by using a WeakRef."

```js
// 1. In your page, save a WeakRef for the "suspect".
await page.evaluate(() => globalThis.suspectWeakRef = new WeakRef(suspect));
// 2. Request garbage collection.
await page.requestGC();
// 3. Check that weak ref does not deref to the original object.
expect(await page.evaluate(() => !globalThis.suspectWeakRef.deref())).toBe(true);
```

## CDPSession (Chromium only)
Source: [Playwright, CDPSession](https://playwright.dev/docs/api/class-cdpsession)

> "The CDPSession instances are used to talk raw Chrome Devtools Protocol: protocol methods can be called with session.send method. protocol events can be subscribed to with session.on method."

```js
const client = await page.context().newCDPSession(page);
await client.send('Performance.enable');
const { metrics } = await client.send('Performance.getMetrics');   // includes JSHeapUsedSize
```

## Important: JS-heap tools do not see Wasm leaks
`cv.Mat` memory lives in the WebAssembly linear memory, not the JS heap. `requestGC`/`WeakRef` and `JSHeapUsedSize` check **JS** objects. To catch **Mat leaks**, assert on the Wasm heap from inside the worker: `cv.HEAP8.length` must be identical after warm-up and after N frames. This is proven in `knowledge/opencvjs-expert/examples/02-*`, where a correct loop stays flat and a leaky loop grows by ~896 MB. Report this number from the worker's `diag` RPC and assert on it in Playwright.

## Fake camera (Chromium)
- Chromium switches `--use-fake-device-for-media-stream` (synthetic camera) and `--use-fake-ui-for-media-stream` (auto-accept the prompt), passed via `launchOptions.args`. These are Chromium flags, not Playwright APIs. Observed working with Chromium 1243. To feed a specific clip, use `--use-file-for-fake-video-capture=<file.y4m|.mjpeg>`.
- Also `context.grantPermissions(['camera'], { origin: baseURL })` (Playwright API).
- `http://localhost` is a secure context, so `getUserMedia` works in tests (proven: `isSecureContext === true`).

## Proven by `../examples/*.spec.mjs` (5 tests, 2026-11-30)
| Test | Asserts |
|---|---|
| opencv.wasm + 5S pipeline | `application/wasm`, magic bytes, zones A ok / B missing / C misplaced |
| leak check | released 32 MB array is collected; a still-referenced one is not |
| CDP heap | JS heap growth < 5 MB after GC across repeated work |
| network guard | expected failure when a page fetches another origin |
| fake camera | secure context, video only, tracks `ended` after `stop()` |

Run:
```bash
npm i -D @playwright/test@1.63.0
```
```bash
OPENCV_DIR=<split opencv folder> npx playwright test -c knowledge/qa-test-engineer/examples/playwright.config.mjs
```
