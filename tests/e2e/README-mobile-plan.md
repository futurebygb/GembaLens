# Mobile test plan (iPhone + Pixel, WebKit + Chromium)

Status: PLAN only. UI is changing (fixes A, B, C). Final specs get written once Rio's changes land.
Owner: Vera. AC IDs proposed here are new; the existing AC-MOB-01..04 are in `mobile.spec.mjs`.

## 0. Engine reality (updated 2026-12-10)
Real WebKit 26.6 (Playwright build 2359) IS installed (`npx playwright install webkit` + `install-deps webkit`); Chromium unaffected.
In WebKit, `browser.newContext()` (ephemeral) refuses Blob puts with UnknownError "Error preparing Blob/File data to be stored in
object store"; `launchPersistentContext` accepts them. So the default Playwright context is the iPhone private-tab analogue.
Not covered even with real WebKit: iOS Safari itself (7-day eviction, safe-area insets, real quota). Say so in reports.
Before/after of fix A: on 8883633 the ephemeral WebKit save ends in "failed: transaction aborted" with 0 records; on HEAD it saves.

## Done (V7)
- Projects in `playwright.config.mjs`: `pixel-chromium`, `iphone-chromium`, `iphone-webkit` run `mobile*.spec.mjs`; no Chromium-only args on them.
- `mobile.spec.mjs` (AC-MOB-01..04) passes in all three. `mobile-storage.spec.mjs` (AC-MOB-STORE-01..06) passes in all three.
- Still to write after Rio's R5 lands: sections 2, 3 (UI part) and 4 below. Section 3's db-level failure simulation is now covered by
  `window.__GL_TEST_FAIL_STORAGE` (`'QuotaExceededError'` -> code QUOTA; any other name -> STORAGE_UNAVAILABLE) instead of init-script patches;
  keep the init-script variants only as a second check of the UI message.

## 1. Projects to add to playwright.config.mjs
Existing: `chromium` (desktop), `mobile-pixel` (Pixel 7, Chromium), `mobile-iphone` (iPhone 13 UA/viewport on Chromium).
Added (CI must run `npx playwright install --with-deps webkit`; never skip silently):

| Project | Device | Engine | testMatch |
|---|---|---|---|
| iphone-webkit | `devices['iPhone 13']` | webkit | `mobile*.spec.mjs` |
| pixel-chromium | `devices['Pixel 7']` | chromium | `mobile*.spec.mjs` (rename of mobile-pixel) |
| iphone-chromium | `devices['iPhone 13']` + `browserName:'chromium'` | chromium | same (rename of mobile-iphone; keeps coverage when WebKit is missing) |
| pixel-webkit (optional) | Pixel 7 viewport | webkit | only the layout spec |

Notes: the fake-camera launch args are Chromium-only, so do not pass them to WebKit projects. `workers: 2` stays; WebKit
runs the OpenCV worker slower, so keep the 180 s timeout. Phone viewports (iPhone 13 390x664 visible, Pixel 7 412x839)
are the sizes the action bar must be checked at; also add a short-landscape check (844x390).

## 2. Happy path (action bar only) - AC-MOB-05
Uses ONLY the always-visible action bar buttons (no scrolling to find a control). Selectors are provisional; Rio to
confirm ids/roles (prefer `getByRole('button', {name})` inside `getByRole('region'/'toolbar')`).
1. `newArea(page)` -> create work area.
2. Standard screen: tap sample photo (`#use-sample-standard`), then sample zones (`#use-sample-zones`).
3. Tap **Save standard** in the action bar. Expect navigation to `#/area/<id>`, one record in `standards` store (readStore).
4. Tap **Run 5S audit**; tap sample "before" (`#use-sample-audit`); wait for `#save-audit` (<= 60 s on WebKit).
5. Expect score 60 (`.score-num`), zone rows as in `truth(request)`.
6. Sticky bar assertions at every step (AC-MOB-06): bar is `position: sticky/fixed`, `toBeInViewport()` without scrolling,
   not covered by the home indicator (`env(safe-area-inset-bottom)` padding > 0 in WebKit emulation is unreliable, so assert
   bar bottom <= viewport height and button height >= 44), `elementFromPoint` at the button centre returns the button
   (not covered by another layer), and the last content row can still be scrolled clear of the bar.
7. Also run `expectNoHorizontalOverflow` (helper in mobile.spec.mjs; move to fixtures.mjs) on each screen.

## 3. Storage-failure simulation (fix A) - AC-MOB-07
Goal: reproduce "Save standard fails in iPhone private tab" without real private mode. `addInitScript`, per test, before
`goto`; works in both engines because it patches the JS API surface, not the browser.
Variants (parametrise, same assertions):
- `open-fails`: `indexedDB.open = () => { const r = {}; setTimeout(() => { r.error = new DOMException('The operation failed for reasons unrelated to the database itself', 'UnknownError'); r.onerror?.({target: r, preventDefault(){}}); }, 0); return r; }` (older Safari private mode behaviour).
- `put-quota`: wrap `IDBObjectStore.prototype.put` and `.add` so that when `window.__failStore === 'images'` (or any) they throw `new DOMException('Quota', 'QuotaExceededError')` synchronously. Variant: tx abort via `setTimeout(() => tx.abort())` to check the `onabort` path.
- `put-unknown`: same with name `UnknownError` (what Safari private tabs historically raised; "Error preserving..." messages).
- `blob-fail`: make `IDBObjectStore.prototype.put` reject Blob values only (Safari private tabs historically could not store Blobs): throw `DataCloneError` when `arguments[0]?.blob instanceof Blob`.
- Toggle live with `page.evaluate(() => window.__failStore = 'images')` so the app boots, the user builds the standard, then Save fails (matches the real symptom).
Assertions: no unhandled rejection / console error beyond the expected one (the `guard` fixture fails on console errors, so
the test opts out with a narrow allowlist for the injected message only); a visible, friendly, non-technical message in a
live region (`role=alert`/`status`) naming the cause and a next step; the action bar re-enables ("Save standard" not stuck
busy); work not lost (zones and photo still on screen); no raw `DOMException` text or stack in DOM (same SECRET trick as
five-s-errors.spec.mjs); then clear the flag and Save succeeds (recovery). If fix A adds an in-memory fallback, add:
standard usable for the session, a banner "not saved on this device", and Export offered.
Evidence caveat: these prove the app's handling of the errors, not that Safari raises them; flag that in the report.

## 4. Align-by-hand hint 0 -> 4 (fix C) - AC-MOB-08
Force automatic alignment to fail with the same stub as `five-s-errors.spec.mjs` (`forceCompareError`): wrap
`Worker.prototype.postMessage`; for `msg.type === '5s:compare'` reply `{id, ok:false, error:{message:'x', code:'ALIGN_FAILED', details:{}}}` via
`this.onmessage` after 20 ms; everything else goes to the real worker (so `init` still loads OpenCV).
Flow: seed a saved standard (`sampleStandard`), open audit, load sample "before", the compare is stubbed to ALIGN_FAILED,
the app shows the manual 4-corner mode.
- Hint shows "0 of 4" (exact copy: ask Wren/Rio) before any tap; tap the 4 landmarks one by one on the audit canvas
  (use `locator.click({position})` at canvas-relative coordinates so it works with touch emulation; for iPhone projects
  use `page.touchscreen.tap`) and assert the hint reads 1, 2, 3, 4 of 4 after each, with an `aria-live` update.
- After 4: hint changes to a done state and the "Align" / continue action in the bar enables; before 4 it is disabled.
- Undo/reset returns to 0 (if the UI offers it). Taps outside the canvas do not count. A 5th tap does not make 5.
- Then let the real worker run: remove the stub (`window.__forceCompareError = null`), use the manual points through `5s:align`
  and expect a score (not a fixed number; manual alignment on the sample gives >= the audit threshold, record the actual value).
- Auto-align success path (no stub): hint is absent or hidden.

## 5. WebKit smoke (separate small spec, runs in iphone-webkit when available) - AC-MOB-09
`/how-it-works.html` loads, `opencv.wasm` served with `application/wasm` (`request.get`), CvEngine init completes in the
worker (Settings -> Diagnostics shows OpenCV version / worker "ready"), 5S audit on samples reaches `#save-audit`.
Also assert `WebAssembly` + `OffscreenCanvas` + `createImageBitmap` exist (Safari 16.4+ worker support), since the app depends on them.

## 6. Reporting
Each run states: project, engine, whether WebKit really ran, per-AC pass/fail, and "WebKit unavailable" when so. Never mark
an iPhone-WebKit AC as passed from an emulated Chromium run.
