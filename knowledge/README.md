# Agent knowledge base

Every agent in `.claude/agents/` has its own folder here: `knowledge/<agent-name>/`.
- `docs/`: reference notes taken from the **official documentation**. Quotes are verbatim and every note links its source.
- `examples/`: two or three small, correct worked examples that show what good looks like. Runnable ones were **run and verified** in this repo.

Each agent file has a **"Before you answer"** section: read every file in its knowledge folder first, and prefer it over memory.

| Agent | Sources used |
|---|---|
| [orchestrator](orchestrator/README.md) | Claude Code docs: sub-agents (delegation, parallel, chaining, limits) |
| [meta-agent](meta-agent/README.md) | Claude Code docs: sub-agents and skills (file formats, preloading) |
| [opencvjs-expert](opencvjs-expert/README.md) | docs.opencv.org 4.13.0 tutorials + the JS build whitelist |
| [wasm-expert](wasm-expert/README.md) | webassembly.org, MDN (WebAssembly, Workers, Transferables, OffscreenCanvas, createImageBitmap) |
| [indexeddb-expert](indexeddb-expert/README.md) | MDN IndexedDB + Storage API, Chrome DevTools IndexedDB page |
| [lean-ci-expert](lean-ci-expert/README.md) | Lean Enterprise Institute, ASQ, U.S. EPA |
| [ui-designer-apple-liquid-glass](ui-designer-apple-liquid-glass/README.md) | Apple HIG (Materials, Color, Typography, Accessibility), MDN CSS |
| [ux-designer-apple-hig](ux-designer-apple-hig/README.md) | Apple HIG (Privacy, Sheets, Alerts, Progress, Toolbars, Accessibility) |
| [frontend-web-engineer](frontend-web-engineer/README.md) | MDN (modules, getUserMedia, requestVideoFrameCallback, createImageBitmap, service workers) |
| [qa-test-engineer](qa-test-engineer/README.md) | Playwright docs (fixtures, webServer, Page.requestGC, CDPSession) |
| [netlify-release-engineer](netlify-release-engineer/README.md) | Netlify docs (netlify.toml, headers, caching, large files, HTTPS, deploys) |
| [privacy-security-reviewer](privacy-security-reviewer/README.md) | MDN (getUserMedia, secure contexts, Permissions-Policy, CSP), OWASP cheat sheets |

## Run the examples
You need the split OpenCV pair from `docs/02` §2.4 in a folder (`opencv.js` + `opencv.wasm`):
```bash
OPENCV_DIR=/path/to/split-opencv node tools/run-knowledge-examples.cjs
```
```bash
npm i -D @playwright/test@1.63.0
```
```bash
OPENCV_DIR=/path/to/split-opencv npx playwright test -c knowledge/qa-test-engineer/examples/playwright.config.mjs
```
Pin `@playwright/test` to the same version as the installed `playwright`.

## Verified results (2026-11-30, Chromium 1243, Node 22, split OpenCV from the 4.12 prebuilt)
- `tools/run-knowledge-examples.cjs`: **all browser and Node examples pass** (5S pipeline in a worker, MOG2 tracking with a flat heap, streaming/MIME/memory, worker RPC recovery, IndexedDB upgrades/blocked/versionchange, CSP + Permissions-Policy, privacy scanner, headers lint, file sizes, view transform, seek-stepping pump, glass contrast, Lean arithmetic, agent lint).
- Playwright Test: **5 passed** (including one expected-failure proof for the network guard).

## Real problems these examples caught, and what was fixed
| Found by | Problem | Fix |
|---|---|---|
| opencvjs 01 | In a **worker**, the split build looked for `opencv.wasm` next to the worker script (404, init never finished). A global `Module.locateFile` is ignored by this build. | `split-opencv.py` now honours `self.OPENCV_WASM_URL`. docs/02 §2.4, skill `wasm-emscripten-runtime` |
| opencvjs 01 | Otsu jumped to 72 because of one big change and hid a missing tool | Clamp Otsu to [25, 40]. Skill `change-detection-zones` |
| wasm 02 | Confirmed: `await cv` on a fresh worker spins forever, and the RPC timeout + restart recovers it | Loader deletes `cv.then` and resolves `{ cv }` |
| indexeddb 01 | A fall-through `switch (oldVersion)` ran v2 steps when opening v1, so the real v2 upgrade aborted | One migration function per version. docs/06, skill `indexeddb-schema-migrations` |
| indexeddb 01 | An await inside a transaction gives `TransactionInactiveError` *or* `InvalidStateError`, and the write is lost | Skill `indexeddb-transactions` |
| lean 02 | "9 of 12 OK" was written as 75%; the weighted score is 72% | The report shows both numbers |
| ui 01 | Dark-mode white on bright tint is 2.83:1 | Separate `--tint-fill` token |
| netlify | `/vendor/opencv/*.wasm` may not match nested folders ("inside of a path segment") | Explicit path rule. docs/07, skill `netlify-static-hosting` |
| qa | Playwright `webServer.command` runs with cwd = the config's folder | Documented |
