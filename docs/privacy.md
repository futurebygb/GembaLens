# Gemba Lens privacy rules and release audit

Owner: Juno (privacy-security-reviewer). These rules are release gates.

## Promise (shown in the app)
"Everything runs in your browser. Photos you choose and the work-area library stay on this device. Video is never saved or sent: Gemba Lens keeps only a line of dots showing where a person walked."

## Rules
| ID | Rule | How it is checked |
|---|---|---|
| PRIV-01 | No video, frame or face is stored. The `paths` store holds numbers only (points, calibration, stats, heatmap grid). | Unit test: the DB API rejects any Blob/ImageData/ArrayBuffer-of-pixels in a path record; browser test reads every stored record after a spaghetti run and finds no Blob in `paths`. |
| PRIV-02 | No data leaves the device. No third-party runtime requests (D1). | Browser test with a same-origin network guard over the full flows; CSP `connect-src 'self'`. |
| PRIV-03 | No `MediaRecorder` in shipped code. | Static audit of `public/**` (sample-making tools live outside `public/`). |
| PRIV-04 | Camera tracks are stopped on Stop, page hide and navigation. | Fake-camera browser test: every track `readyState === 'ended'`. |
| PRIV-05 | The camera is requested only after the user chooses "Use camera". | Browser test. |
| PRIV-06 | User text is rendered with `textContent` (no HTML sinks); no `eval`. | Static audit. |
| PRIV-07 | Headers: CSP without `unsafe-inline`/`unsafe-eval`, `wasm-unsafe-eval` allowed, `Permissions-Policy: camera=(self), microphone=(), geolocation=()`, `nosniff`, `no-referrer`. | `_headers` lint. |
| PRIV-08 | Export files contain only what the user saved (standard photos, audit thumbnails/overlays, numbers). They never contain video. | Test on the exported JSON. |
| PRIV-09 | Memory mode keeps data in JS memory only: never in IndexedDB, localStorage, sessionStorage or the Cache API, never sent over the network, gone on tab close. It covers (a) "Continue without saving" when the library can't open (`session.storageUnavailable`) and (b) session-only work areas (`session.areas`, ids starting `mem-`) and standards (`session.standards`), all in `public/js/ui/storage-ui.js`. A `mem-` area is always in memory mode (`inMemory`, `isSessionArea`; `recheckStorage(id)` returns false for it), so audits, paths and reports for it have no Save button and `db.save*` is never called with a `mem-` id. Spaghetti shows no Save button in this mode. | grep for web storage APIs, `caches.` and `fetch(` in `public/js` (only same-origin `/samples/*` fetches); review of every `db.save*` call site (`standard.js:176`, `audit.js:124`, `spaghetti.js:187`, `report.js:17`); `tests/e2e/mobile-storage.spec.mjs`. |
| PRIV-10 | Error "Details:" lines show only a DOMException/code name (or a short message of at most 80 characters), never user data. The only test hook, `window.__GL_TEST_FAIL_STORAGE`, makes saves fail and exposes nothing. The storage probe (`storageStatus`, `recheckStorage`) writes constant values only to the scratch DB `gembalens-probe` and deletes it in `finally` (`public/js/db/db.js:123-153`); it never touches the real database. `h()` throws on a string `style` (`public/js/ui/dom.js:9`). | Code review of `errName`, `storageStatus`; `.style.setProperty` only (CSSOM, allowed by `style-src 'self'`); no `style=` attributes. |

## Release audit log
| Date | Scope | Decision | Evidence |
|---|---|---|---|
| 2026-12-10 | R6 mobile changes (commit 8d2caf7): session-only areas/standards, recoverable memory mode, storage re-probe, scrollIntoView, 600 ms Cancel guard | GO, conditional on the full Chromium and WebKit suite being green | No new storage/network sinks (grep clean for localStorage, sessionStorage, caches, MediaRecorder, innerHTML, eval, `style=`; scanner clean on `public/js` and `public/css`). Only `fetch` calls are same-origin `/samples/*` (`images.js:50`, `spaghetti.js:52`). Camera released via `stopStream` + `pagehide` (`spaghetti.js:30,35,137,168`). Session-only data is never passed to `db.save*`. |

Note on photos: 5S standard and audit photos are workplace photos the user chooses to save. If a person appears in one, it is stored like any other photo the user saved; the UI asks users to photograph the area without people.

External links on the How it works and Resources pages are plain links the user may click. They are not runtime requests and load nothing on page view.

## Sources
[MDN getUserMedia](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia) · [MDN CSP](https://developer.mozilla.org/en-US/docs/Web/HTTP/CSP) · [MDN Permissions-Policy](https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Permissions-Policy) · [OWASP DOM XSS Prevention](https://cheatsheetseries.owasp.org/cheatsheets/DOM_based_XSS_Prevention_Cheat_Sheet.html)
