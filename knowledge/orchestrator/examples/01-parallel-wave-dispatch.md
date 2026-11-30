# Worked example: planning and dispatching the Foundations wave in parallel

**Request:** "Start building: get OpenCV running in the worker, the database, and Netlify deploy previews."

## 1. Plan (dependencies and file ownership)
| Task | Owner | Inputs | Deliverables (owned paths only) | Depends on | AC |
|---|---|---|---|---|---|
| F1 Vendor + loader + worker RPC | wasm-expert | D4, docs/02 §2.4, docs/05 | `tools/split-opencv.py`, `public/vendor/opencv/4.13.0/*`, `public/js/worker/*`, `PROTOCOL.md` | — | AC-F1: `init` replies < 5 s in Chromium; wasm served `application/wasm` |
| F2 DB v1 + API | indexeddb-expert | D3, docs/06 | `public/js/db/*`, `API.md` | — | AC-F2: migrations per version; blocked/versionchange handled |
| F3 netlify.toml + `_headers` + CI | netlify-release-engineer | D1, docs/07 | `netlify.toml`, `public/_headers`, `.github/workflows/*` | — | AC-F3: headers-lint passes; preview deploys |
| F4 Test harness | qa-test-engineer | docs/08, knowledge/qa examples | `tests/*`, `package.json` (dev) | — | AC-F4: `npx playwright test` runs in CI |
| F5 Worker ↔ DB smoke screen | frontend-web-engineer | contracts from F1 + F2 | `public/index.html`, `public/js/app.js` | **F1, F2** | AC-F5: page shows OpenCV ready + DB version |

F1–F4 touch **disjoint paths** and have no dependency between them, so they go out **in one message**. F5 waits for the F1/F2 contracts.

## 2. Dispatch: one message, four Agent calls (abridged prompts)
> **to wasm-expert:** Goal: vendor OpenCV 4.13.0 per D4 and stand up the classic CV worker. Use the recipe in docs/02 §2.4 exactly. Set `self.OPENCV_WASM_URL` before `importScripts` (worker resolves the wasm relative to its own URL). Implement `cv-loader.js` (thenable-safe, 30 s timeout) and `rpc-client.js` (ids, per-type timeouts, terminate+respawn). Publish the message contract in `public/js/worker/PROTOCOL.md`. Only edit: `tools/split-opencv.py`, `public/vendor/opencv/**`, `public/js/worker/**`. Done when AC-F1 passes in Chromium. End with a HANDOFF block; put the RPC contract in `contracts:`.

> **to indexeddb-expert:** Goal: DB `gembalens` v1 per docs/06 §2, with one migration function per version (not a fall-through switch). Handle `onblocked`, `onversionchange`, `VersionError`, `QuotaExceededError` with typed errors. Expose the data API in `public/js/db/API.md`. Only edit `public/js/db/**`. End with HANDOFF; API in `contracts:`.

> **to netlify-release-engineer:** Goal: `netlify.toml` (publish `public`, no build), `public/_headers` per docs/07 (explicit wasm path rule), and a GitHub Actions PR check running `01-headers-lint.mjs`, `02-check-file-sizes.mjs` and `tools/validate-team.py`. Only edit your paths. End with HANDOFF including the preview URL pattern.

> **to qa-test-engineer:** Goal: Playwright harness in `tests/` modelled on `knowledge/qa-test-engineer/examples` (same-origin auto fixture, fake camera project). `@playwright/test` pinned to the preinstalled version. A smoke test may be `test.fixme` until F5 lands. End with HANDOFF.

## 3. When they return
- Collect the four HANDOFF blocks. Check each AC. Note any `needs:` items.
- Dispatch F5 to frontend-web-engineer **with the pasted RPC and DB contracts** (the expert can't see the other HANDOFFs).
- In parallel, send qa-test-engineer a follow-up: "un-fixme the smoke test against F5's page".
- Gate: all ACs green, privacy reviewer quick check of `_headers` → Foundations done. Log it in project memory.
