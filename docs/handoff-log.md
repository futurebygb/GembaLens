# Hand-off log: Gemba Lens v1 build (2026-11-30)

Owner: Mira (orchestrator). This log records the plan, every expert task, each HANDOFF and how it was routed, the peer reviews, and the decisions taken.

## How this build was actually run (read first)
The orchestrator session did **not** have the `Agent` tool available, so no expert subagents could be spawned. As instructed for that case, the orchestrator carried out each expert's task **in that expert's role**: it followed the expert's agent file, skills and `knowledge/` folder, and edited only the paths that expert owns. "Parallel" waves therefore ran one after another in a single session. The wave structure below is the dependency plan: tasks in the same wave had no dependency on each other and touched disjoint files. The peer reviews were role-based reviews by the same session, each backed by an automated check (tests listed per review), so their results are reproducible rather than opinions. A single model played every role; treat the reviews as a strong self-review, not as independent sign-off.

## Plan (waves and dependencies)
| Wave | Tasks (owner) | Depends on |
|---|---|---|
| 1 Design | W1 flows + states + copy (Wren) · S1 tokens + visual spec (Sable) · K1 Lean wording + metric rules (Kai) · J1 privacy rules (Juno) | D1–D6 |
| 2 Foundations | T1 vendor OpenCV 4.13.0 split + loader + worker + RPC (Tess) · DB1 IndexedDB v1 + export/import + reset (Dana) · B1 netlify.toml + _headers + CI (Bo) · V1 samples + local server (Vera) | 1 (copy, rules) |
| 3 Build L1/L2 engines | O1 5S engine, O2 tracking engine + path math (Otto) | T1 contract, V1 samples |
| 3b Build screens | R1 app shell + 5S + library + settings, R2 spaghetti upload, R3 Kaizen Report + live camera (Rio) | T1, DB1, W1, S1, K1 |
| 4 Test | V2 unit + Chromium e2e: 5S, spaghetti, memory soak, reload persistence, DB upgrade, camera, headers (Vera) | 3, 3b |
| 5 Peer review | Kai (wording/metrics), Juno (privacy), Wren (a11y), Tess (Mat memory), Otto (frame pump), Bo (headers) | 4 |
| 6 Release | README + deploy steps, push (Mira) · production deploy (user) | 5 |

## Wave 1: Design
**Wren (ux-designer-apple-hig)** → `docs/design/ux/flows.md`
```
HANDOFF
status: DONE
summary: IA (hash routes), flows for 5S Snap, Spaghetti (upload always offered; camera optional), Kaizen Report, Settings;
  state inventory (loading OpenCV / working / done / error with a way forward); camera error copy; a11y rules.
contracts: routes #/, #/area/:id[/standard|/audit|/spaghetti|/report], #/report/:id, #/settings; AC-UX-01/02, AC-CAM-01..04, AC-CAL-01
needs:
  - to: frontend-web-engineer  what: implement flows + states exactly  why: build
  - to: qa-test-engineer  what: test AC-UX/CAM/CAL  why: acceptance
```
**Sable (ui-designer-apple-liquid-glass)** → `public/css/tokens.css`, `docs/design/visual/spec.md`
```
HANDOFF
status: DONE
summary: tokens (light/dark, glass for controls only, status color+icon+text, viridis-like heatmap, feet grid), component specs.
needs: - to: frontend-web-engineer  what: build app.css from the spec  why: styling
```
**Kai (lean-ci-expert)** → `docs/lean/wording-and-metrics.md`
```
HANDOFF
status: DONE
summary: "5S Snap score" (never "5S score"), always with "k of n zones OK"; walking distance = motion waste, per clip;
  score change in points; % change for distance; miles/yr only with user volumes; like-for-like warnings (standard, scale > 10%).
needs: - to: frontend-web-engineer  what: use approved copy  why: honest claims
       - to: qa-test-engineer  what: unit-test the metric rules  why: AC-KZ
```
**Juno (privacy-security-reviewer)** → `docs/privacy.md` (PRIV-01..08)
```
HANDOFF
status: DONE
summary: paths numbers-only; no third-party requests; no MediaRecorder; tracks stopped; camera only after user choice; no HTML sinks; strict headers; export has no video.
needs: - to: indexeddb-expert  what: reject pixels in path records  why: PRIV-01
       - to: netlify-release-engineer  what: CSP/Permissions-Policy/nosniff  why: PRIV-07
       - to: qa-test-engineer  what: automate PRIV checks  why: release gate
```
Routing: all four `needs` lists were folded into the Wave 2/3b prompts (pasted contract text: routes, copy, PRIV rules, metric rules).

## Wave 2: Foundations
**Tess (wasm-expert)** → `tools/split-opencv.py`, `public/vendor/opencv/4.13.0/{opencv.js,opencv.wasm,SOURCE.md}`, `public/js/worker/{cv-loader.js,cv-worker.js,rpc-client.js,PROTOCOL.md}`
```
HANDOFF
status: DONE
summary: Official 4.13.0 opencv.js (from opencv-4.13.0-docs.zip, sha256 6336…aa0) split into 225,844 B glue + 8,053,876 B wasm.
  Classic worker, thenable-safe loader, RPC with per-type timeouts and terminate+respawn. Init ≈150 ms locally.
contracts: PROTOCOL.md (init, 5s:compare, track:start/frame/end/cancel, diag); engines must define self.GLFiveS / self.GLTrack.
needs:
  - to: opencvjs-expert  what: implement GLFiveS.compare and GLTrack.createSession to PROTOCOL.md  why: engines
  - to: netlify-release-engineer  what: worker needs 'unsafe-eval' (Embind new Function) → per-path CSP  why: EvalError under strict CSP
risks: found and fixed a self-inflicted bug: a top-level `var cv` in the worker overwrote the global set by opencv.js.
```
Routed: the CSP need became **decision D7** (Mira, with Juno and Bo): strict CSP on documents, `'unsafe-eval'` only in the worker's own CSP.

**Dana (indexeddb-expert)** → `public/js/db/{db.js,portability.js,API.md}`
```
HANDOFF
status: DONE
summary: DB 'gembalens' v1 (workAreas, images, standards, audits, paths, reports, settings), one migration per version,
  onblocked / onversionchange / VersionError / QuotaExceeded handled with typed DBError; cascade delete; persist() after first standard;
  Export/Import JSON (images as data URLs, Float32Array tagged); resetAppData(); assertNoPixels guard on paths.
contracts: API.md
needs: - to: frontend-web-engineer  what: setDBHandlers → banners; Settings export/import/reset  why: UX states
```
**Bo (netlify-release-engineer)** → `netlify.toml`, `public/_headers`, `.github/workflows/ci.yml`
```
HANDOFF
status: DONE (deploy itself not run: no Netlify credentials in this environment)
summary: publish=public, no build; wasm application/wasm + immutable 1y on /vendor/opencv/*; revalidate on app files;
  per-document strict CSP + worker CSP (D7); Permissions-Policy camera=(self); nosniff; no-referrer. CI: unit + Playwright + validate-team.
needs: - to: qa-test-engineer  what: lint _headers as Netlify concatenates them  why: AC-NET
```
**Vera (qa-test-engineer)** → `tests/fixtures/make-samples.py`, `public/samples/*`, `tests/server/serve.mjs`
```
HANDOFF
status: DONE
summary: deterministic samples: 5S standard, audit (camera moved, warmer light, Wrench missing, Tape measure moved), audit-after (all home);
  overhead clips before (70.96 ft true route) and after (22.98 ft), WebM/VP9 + MP4/H.264, samples.json ground truth.
  Local server applies public/_headers and supports HTTP Range.
risks: found that without Range support Chromium cannot seek <video> (first test run saw frozen frames).
needs: - to: frontend-web-engineer  what: frame pump must keep <video> in the DOM, wait for loadeddata, and grab via canvas  why: verified in Chromium
```

## Wave 3: Engines (Otto, opencvjs-expert)
→ `public/js/cv/{mat-scope.js,five-s.js,track.js,path-math.js}`
```
HANDOFF
status: DONE
summary: 5S: gray-world + CLAHE → ORB 3000 + knn ratio 0.75 → RANSAC H with sanity checks (inliers, convexity, area, det) → warp + valid mask
  → absdiff, Otsu clamped 25–45 → morphology → per zone: changeRatio ≥ 0.12 → matchTemplate of the changed patch at half scale
  → misplaced (≥ 0.6 and moved > 25%) else missing. Manual 4-point path. Sample: all 5 zones correct, offset (−40, 470) exact.
  Tracking: preallocated session, MOG2 + shadow drop + open/close + nearest/largest blob, heatmap grid; path math: speed gate,
  gap split, smoothing, dead-band.
contracts: GLFiveS.compare(cv, {std, aud, zones, manual?}) → FiveSResult; GLTrack.createSession(cv, {width, height, opts}); GLPathMath.
needs: - to: wasm-expert  what: route 5s:compare / track:* (done in PROTOCOL.md)  why: worker
       - to: lean-ci-expert  what: confirm "k of n zones OK" + caveats  why: honesty
```
Later fix (from Vera's AC-SP-05 failure, routed back to Otto): MOG2's automatic learning rate absorbed a person who stopped for about 0.5 s early in a clip, which caused a 1.1 s gap and −9.9% distance on the after clip. Fix: auto rate during a 10-frame warm-up, then 0.002, plus a smoothing window of 3 (5 was cutting out-and-back turns). Result: before −1.5%, after −3.5%.

## Wave 3b: Screens (Rio, frontend-web-engineer)
→ `public/index.html`, `public/how-it-works.html`, `public/resources.html`, `public/css/app.css`, `public/js/app.js`, `public/js/ui/*`
```
HANDOFF
status: DONE
summary: hash router with per-view cleanup (stops the camera); Library, work area, standard + zone editor (drag + full keyboard/form),
  audit + results + manual 4-corner fallback, Spaghetti upload/sample/camera + two-point calibration editor + live preview,
  path + heatmap on feet grid, Kaizen Report builder/view/print, Settings (engine, storage, export/import, reset). No innerHTML.
needs: - to: qa-test-engineer  what: e2e for every flow  why: gate
       - to: ux-designer-apple-hig  what: review states and a11y  why: gate
```

## Wave 4: Test (Vera)
→ `package.json`, `playwright.config.mjs`, `tests/unit/*`, `tests/e2e/*`
First run: 26 unit + 21 e2e tests. Failures and where they were routed:
| Failure | Root cause | Routed to | Fix |
|---|---|---|---|
| PRIV-01 unit | guard checked image-like keys only for object values (`thumbnail: 'x'` passed) | Dana | check the key first |
| Save path did nothing (e2e) | the stricter guard rejected `stats.frames` | Rio | renamed to `framesSampled` |
| AC-SP-05 after clip −9.9% | MOG2 auto learning rate | Otto | see Wave 3 |
| AC-NET-02, AC-KZ-06, AC-UX-02, PRIV-04, AC-DB-02 | test bugs (comma in immutable header, rounding, race before photo load, hashchange race, report with no "after") | Vera | fixed tests |

## Wave 5: Peer reviews
| Reviewer | Reviewed | Method | Finding → fix |
|---|---|---|---|
| Kai | all UI copy + Kaizen math | grep for "5S score" without Snap; unit AC-KZ-01..05; e2e AC-KZ-06 | clean; scores in points, distance in ft with sign and % |
| Juno | whole app | PRIV unit audit (no MediaRecorder, sinks, eval, third-party URLs, inline script/style); e2e network guard on every test; paths store inspected; camera tracks `ended`; export has no media | D7 accepted with the worker scoped; no other findings |
| Wren | every screen, light + dark | axe-core WCAG 2.0/2.1/2.2 A+AA (AC-A11Y-01); keyboard zone + calibration tests; visual check | 1 serious: `role="note"` on a `<ul>` broke list semantics → Rio removed it. Zone labels overlapped neighbours → Rio clipped labels inside zones |
| Tess | Otto's engines | read for every `new cv.*`/`get(i)`/`roi()`; memory soak AC-MEM-01; timeout recovery AC-WASM-02 | clean: per-frame path allocates only value types and deletes contour headers |
| Otto | Rio's frame pump | sample-clip accuracy tests | frames grabbed via canvas and transferred; nothing stored |
| Bo | headers | AC-NET-01..08 (unit lint + served headers) | clean |

## Wave 6: Release
README with run/test/deploy steps and this summary. Nothing ships without QA results and privacy go: **QA green, Juno: GO for deploy**, with the open risks listed in README §"Known limits". Production deploy and post-deploy `curl -I` checks are for the user (no Netlify credentials here).

## Post-release: "about:srcdoc" CSP errors in Chrome (2026-11-30)
**Report:** in the live app, Chrome's Console showed two CSP errors whose source is `about:srcdoc`: an inline style blocked by `style-src 'self'` and an inline script blocked by `script-src 'self' 'wasm-unsafe-eval'`.

**Finding: not from Gemba Lens code. No change to the CSP.**
- `public/` (HTML, JS, CSS) has no `iframe`, no `srcdoc`, no inline `<script>`/`<style>`, no `style="..."` attribute, no `setAttribute('style')`, no `innerHTML`/`insertAdjacentHTML`, no `document.write`, no `eval`/`new Function` (the vendored OpenCV only runs inside the worker, which has its own CSP per D7). The only style writes are CSSOM `element.style.width = ...` in `ui/charts.js` and `ui/report.js`, which CSP does not block.
- Loading every page in a clean Chromium with no extensions: one frame only (the page), 0 iframes in the DOM, 0 `securitypolicyviolation` events, 0 console errors.
- The 21 Playwright tests fail on any console error (`tests/e2e/fixtures.mjs`) and cover every flow (5S Snap, Spaghetti, camera, report, settings, help pages); all 21 pass with no CSP errors.

**Likely cause:** a browser extension (password managers, translators, grammar checkers and ad blockers often inject `about:srcdoc` iframes). A `srcdoc` frame inherits the page's CSP, so the extension's inline code is blocked, and the error is harmless to the app. **To confirm:** open the site in an Incognito window with extensions off (or a clean Chrome profile); the errors should be gone. Our strict page CSP stays as it is (D7).

## Course final: 5S evaluation set, test results page, mobile, CV technique table (2026-12-10)
**Honesty note (same as the build session):** the orchestrator had no `Agent` tool in this session, so Mira did each task in the owning expert's role and only in that expert's paths, and the reviews below are role-based checklists backed by automated tests, not separate agent runs.

| Task | Role (owner) | Files | Check |
|---|---|---|---|
| Synthetic eval set: 27 audit photos of the sample board, ground truth per zone | Vera (qa) | `tools/make-5s-eval.py`, `public/samples/eval/eval-*.jpg`, `ground-truth.json` | AC-EVAL-01 |
| Run the real pipeline (Chromium, app's photo intake + CV worker, default options) and record results | Vera (qa) | `tools/run-5s-eval.mjs`, `public/samples/eval/results.json`, `result-*.jpg` | AC-EVAL-02 |
| "Test results" section with accuracy, confusion table, score MAE, two real failures | Rio (frontend), wording Kai (lean) | `public/how-it-works.html` | AC-EVAL-03/04 (page numbers = results.json), axe on the page |
| Phone: camera input (`capture="environment"`) next to the library input for standard and audit photos; compact non-sticky top bar on phones; "Create" button no longer pushed out of its card; route renders isolated per navigation; engine start no longer waits forever for an idle period | Rio (frontend) | `public/js/ui/standard.js`, `public/js/ui/audit.js`, `public/css/app.css`, `public/js/app.js` | AC-MOB-01..04 on Pixel 7 and iPhone 13 viewports (Chromium) |
| Phone projects + spec | Vera (qa) | `playwright.config.mjs`, `tests/e2e/mobile.spec.mjs`, `tests/unit/eval-results.test.mjs` | `npm test` |
| README: who it is for, CV technique → lab → file table, eval summary | Mira | `README.md` | links point at real files |

**Results (recorded run):** 27 images / 135 zones, zone accuracy 60.0% (81/135), 5S Snap score MAE 30.8 points over 26 aligned photos, 1 alignment failure (very distant shot). Thresholds were **not** changed; the weak spots (dim light, glare, hard shadows, out-of-place search) are open items to fix and then check on a *new* test set.
**Reviews:** Juno: the camera input returns a file that is handled exactly like an upload (decoded on the device, the standard stored as before); no new network, storage or media API; eval images have no people → GO. Kai: "5S Snap score", Set in Order limits and the honest-claims rule kept on the page. Wren: axe 0 violations on How it works (light and dark); phone layout checks added. Tess/Otto: no change to `public/js/cv/**` or `public/js/worker/**`.

## Sources
[Claude Code subagents](https://code.claude.com/docs/en/sub-agents) · [Netlify headers](https://docs.netlify.com/manage/routing/headers/) · [OpenCV.js 4.13.0](https://docs.opencv.org/4.13.0/d5/d10/tutorial_js_root.html)

---

# Hand-off log: 5S Snap v2 accuracy work (2026-12-10)

Owner: Mira (orchestrator), running as the main session **with** the Agent tool this time. Every task below was dispatched to a real expert subagent; the HANDOFF blocks are quoted (shortened) from their replies.

Goal: improve 5S Snap accuracy the honest way (tune only on a new, separate tuning set), freeze, then run the existing 27-photo test set exactly once.

## Plan
| Wave | Tasks (owner) | Depends on |
|---|---|---|
| 1 | V1 tuning-set generator + `public/samples/tune/` + tune runner (Vera) · V2 fix/quarantine AC-UX-02 (Vera, 2nd instance, disjoint files) · K1 Lean meaning of the two fixes + plain-words method note (Kai) | none |
| 2 | O1 implement fix (a) structure check and (b) color check in `public/js/cv/five-s.js`, tune on tuning set only (Otto) | V1 |
| 3 | Peer review: T1 memory/perf review of O1 (Tess) · V3 review O1 against the tuning set + freeze check (Vera) | O1 |
| 4 | V4 freeze settings, run the 27-photo test set once, record v2 results (Vera) | 3 |
| 5 | R1 "Test results" v1 vs v2 on How it works (Rio) with copy review (Wren, Kai) | V4, K1 |
| 6 | V5 full `npm test` (Vera) · J1 privacy/security go (Juno) · push (Mira) | 5 |

Separation rule given to every expert: nobody tuning (Otto, Vera in V1/V3) may open `public/samples/eval/**` or the v1 numbers. Only V4 touches the test set, once.

## Wave 1
**K1 Kai (lean-ci-expert)** → `docs/lean/5s-snap-v2-rules.md`, `docs/lean/tuning-vs-test.md`
```
HANDOFF
status: DONE
summary: Different-colored look-alike in a slot = Out of place + reason line, no arrow, no new label. "Found in own spot" is OK
  only if shape matches at home AND color passes AND photo aligned. Plain-words tuning-vs-test paragraph + 5 honesty rules.
contracts: reason "Something is here, but its color doesn't match the standard."; method paragraph between markers in
  tuning-vs-test.md; AC-5S-V2-01..06.
needs: Otto (distinct reason code, color check gates the structure check, lighting-normalized color) · Wren+Rio (reason copy,
  page section) · Mira (sign-off on Out of place, then Kai updates wording-and-metrics.md §2) · Vera (tests, log single run)
risks: label is practitioner judgment; same-color look-alike still passes (known limit); warm light may false-flag color.
```
Routing: Mira **approves Out of place** (decision logged below). Kai's `needs` for Otto pasted into O1's prompt; Rio/Wren items go to wave 5; the §2 wording update goes to Kai in wave 5 alongside the page.

**Decision (Mira, 2026-12-10):** a different-colored look-alike in a slot is reported **Out of place** with a reason line and no arrow. No fourth status.

**V1 Vera (qa-test-engineer)** → `tools/make-5s-tune.py`, `tools/run-5s-eval.mjs` (`--set`, `--options`), `public/samples/tune/`
```
HANDOFF
status: DONE
summary: 30 new synthetic photos (150 zones: 88 ok, 33 missing, 29 misplaced), seed base 1000, randomly sampled conditions;
  eval/ never opened. v1 engine on the TUNE set: 47.3% zones (71/150), score MAE 32.9, 2 align failures (far away).
contracts: python3 -I tools/make-5s-tune.py ; node tools/run-5s-eval.mjs --set tune --options '<json>' (merged over five-s.js DEFAULTS)
needs: Otto - tune with --options sweeps; dim OK zones read changeRatio 0.7-0.9 after good alignment; only 2/29 misplaced found.
risks: tune set may be harder than test set (unknown by design); results.json/overlays in tune/ regenerate each run.
```
Routing: contract + failure patterns + Kai's needs pasted into O1 (Otto).

## Wave 2
(O1 dispatched to Otto, opencvjs-expert, with Vera's tune contract and Kai's rules; see wave 2 result below.)

**V2 Vera (qa-test-engineer)** → `tests/e2e/five-s.spec.mjs`
```
HANDOFF
status: DONE
summary: AC-UX-02 flake root cause: public/css/app.css `.editor { display: grid }` overrides the [hidden] attribute, so the
  empty zone editor (and #add-zone) is visible before the photo loads; the test pressed Add zone with photo === null ->
  TypeError at standard.js:40 -> no zone row. Test now waits for the editor canvas to be sized to the photo (width 1280).
evidence: before 4/30, 0/120, 1/40 failures (workers 2-4); after 180/180; five-s spec x10 40/40; npm test 3/3 green.
needs: Rio - global `[hidden] { display: none !important; }` in app.css; check other hidden-attribute screens.
risks: other tests waiting on visibility inside hidden containers may share the latent race until the CSS fix lands.
```
Routing: fixed, not quarantined. CSS fix dispatched to Rio (R0) now; it touches only app.css, disjoint from Otto's files.

**R0 Rio (frontend-web-engineer)** → `public/css/app.css`, `public/js/ui/standard.js`
```
HANDOFF
status: DONE
summary: global [hidden] { display: none !important } after the base reset; Add zone handler returns early when no photo.
  Audit: only two hidden-attribute uses (zone editor, #use-sample-zones), both in standard.js; other screens unaffected.
evidence: five-s + mobile specs 12/12 on chromium, mobile-pixel, mobile-iphone.
needs: none   risks: rest of e2e not run by Rio (covered by Vera's full run in wave 6).
```
Review: Vera's root-cause analysis (V2) is the review of this fix; full suite re-run is in wave 6.

**O1 Otto (opencvjs-expert)** → `public/js/cv/five-s.js`, `public/samples/tune/TUNING.md`
```
HANDOFF
status: DONE
summary: (a) lighting-robust "tool at home": gray NCC shape match (±16 px) AND median Lab ΔE color check after local lighting
  gain; OK only if both pass. (b) color look-alike -> misplaced, reason 'color-mismatch', offset null. Plus padded whole-photo
  search for moved tools. Tool pixels per zone by Otsu (not tuned). TUNE ONLY: 47.3% -> 82.0% zones, MAE 32.86 -> 1.43.
  eval/ never opened, listed or run.
contracts: zoneResult adds reason, homeScore, colorDiff. New DEFAULTS tHome 0.6, tColor 25, homeShift 16, toolDE 0 (Otsu),
  emptyL 0.5, emptyChroma 12, minAreaRatio 0.5, maxAreaRatio 2.0; matchScale 0.5 -> 0.25.
needs: Mira - maxAreaRatio 2 -> 4? (tune 86.7%) · Mira - tune truth labels look-alike as missing vs Kai's misplaced rule ·
  Tess - PROTOCOL.md fields · Rio - color-mismatch note in UI · Vera - single eval run, stale tune overlays, 5S heap check.
risks: overfitting (30 photos, one board); tMatch fragile upward (76% at 0.72); moved-tool recall 14/29; glare weakest.
```
**Decisions (Mira):**
- **maxAreaRatio stays 2.0.** It would change the documented alignment sanity rule (docs/03), and it is outside the two fixes the user asked for. Logged as a candidate for a later version, to be tested on a fresh set.
- **Ground truth is not edited.** The test set's right answers stay exactly as they were for v1, so v1 vs v2 compare on the same answers. Where Kai's look-alike rule (Out of place) disagrees with a truth label, the zone counts as wrong and the page says so. The tuning set's labels stay as Vera wrote them (Otto already tuned against them).
- Settings are **frozen** as of this entry; no further change to five-s.js DEFAULTS before the test run.

## Wave 3: peer review of O1 (parallel)

**K2 Kai (lean-ci-expert), review of O1** → `docs/lean/wording-and-metrics.md` (§2 updated), `docs/lean/5s-snap-v2-rules.md` (ground-truth conflict note)
```
HANDOFF
status: APPROVED (two non-blocking suggestions)
findings: OK requires colorOk on every path, so dim light cannot rescue a wrong item; color-mismatch has offset null (no arrow);
  moved-but-not-found -> Missing is acceptable (same score; say "not found", not "gone"); dark-gray look-alike -> Missing is a
  known limit; (7, code reading only) whole-photo search could point at a neighbour's identical tool.
contracts: plain-words conflict note for the page (in 5s-snap-v2-rules.md).
needs: Otto (optional, finding 7) · Rio (reason copy, "not found" wording, conflict note + known limits on the page) · Vera.
```
Routing: finding 7 is **deferred** (the sample board has no duplicate tools; changing the engine now would break the freeze) and listed as a known limit. Rio's items go to wave 5.

**T1 Tess (wasm-expert), review of O1** → `public/js/worker/PROTOCOL.md` (ZoneResult table)
```
HANDOFF
status: APPROVED, low-severity follow-ups
summary: real-Chromium harness on sample photos only: no Wasm leak on success, ALIGN_FAILED or mid-loop throw paths
  (HEAP8 flat at 128 MiB, probePtr not rising, 20 loops); all cv functions exist in vendored 4.13.0; ~557 ms median per
  1280x860 audit (laptop budget 1.5 s OK; phones est. 1.8-2.6 s, not measured).
findings (low): five-s.js:40/46 ch.get(i) not scoped; per-zone Mats held until compare() ends (peak heap); no zone input
  validation (raw exception pointer as message); perf: resize before fill at :278; two full-res clones at :222-223.
needs: Otto (scope fixes, nested per-zone scope, validate zones) · Vera (5S leak + throttled timing test) · Tess herself
  (map numeric Emscripten throws to CV_EXCEPTION in cv-worker.js, needs approval) · Mira (who deleted tune overlays?)
```
Routing: the deleted `tune/result-*.jpg` are Vera's runner cleanup from V3 (asked for). Approved as wave 3b, after V3 ends so
Vera's tune reproduction runs on unchanged code: O2 Otto memory/validation hardening **with no change in any verdict**
(checked by re-running the tune set: every zone status must be identical) · T2 Tess CV_EXCEPTION mapping in cv-worker.js.
Perf items deferred (not needed for correctness; listed as open).

**V3 Vera (qa-test-engineer), review of O1** → `tools/run-5s-eval.mjs` (`--out`, `--overlay-prefix`, stale-overlay cleanup), `tests/e2e/memory.spec.mjs` (AC-MEM-02), `tests/e2e/five-s-v2.spec.mjs` (new)
```
HANDOFF
status: APPROVED (tune numbers reproduced 3x: 123/150 = 82.0%, MAE 1.43, 2 align failures, same confusion)
summary: AC-MEM-02: Wasm heap and probe flat over 66 compares. v2 regression tests on tune photos (dim -> OK; colored
  look-alike -> misplaced/color-mismatch/offset null). UI reason line test marked test.fail() until Rio ships it.
  npm test: 30 unit + 35 Chromium e2e green.
contracts: eval run = node tools/run-5s-eval.mjs --set eval --out results-v2.json --overlay-prefix result-v2-
needs: Rio (reason line) · Kai/Mira (eval truth vs v2 look-alike rule) · Mira (eval-results unit test -> results-v2.json)
risks: speed: runner wall-clock ~1.5 s/image incl. decode + overlay encode; ~550 ms per compare in page (matches Otto's
  engine figure, which is the compare call, not the runner).
```
Routing: speed claim clarified (engine call ~0.55-0.6 s; runner 1.5 s includes overlay drawing). Eval truth question already
decided (not edited; mismatch counted wrong and disclosed). Wave 3b dispatched in parallel on disjoint files:
O2 Otto (five-s.js hardening, verdicts must be identical on tune) · T2 Tess (cv-worker.js CV_EXCEPTION) · R1 Rio (audit.js reason line).

## Wave 3b: follow-ups from the reviews (parallel, disjoint files)
**R1 Rio (frontend-web-engineer)** → `public/js/ui/audit.js`
```
HANDOFF
status: DONE
summary: Out of place rows with reason color-mismatch show "Something is here, but its color doesn't match the standard."
  (textContent, linked by aria-describedby); arrow only drawn when offset is set; no "gone"/"empty" Missing copy existed.
evidence: five-s, five-s-v2, mobile specs 16 passed; V2-02 UI test now "expected to fail, but passed" (as intended).
needs: Vera (remove test.fail marker) · Dana (confirm audits store keeps `reason`).
```
Routing: Dana dispatched (D1, read-mostly review of public/js/db/**). Marker removal folded into Vera's V4 task.

**D1 Dana (indexeddb-expert), review of R1** → no changes
```
HANDOFF
status: APPROVED
summary: saveAudit stores zoneResults by structured clone (no whitelist), so reason/homeScore/colorDiff persist; export/import
  round-trip them (AC-DB-02 passes); old audits without reason render with no note; no pixel data newly stored per zone.
needs: Vera - remove stale test.fail at five-s-v2.spec.mjs:55; optional export/import round-trip assertion for `reason`.
risks: zr.debug only when opts.debug; keep dev-only.
```
Routing: both Vera items folded into V4.

**O2 Otto (opencvjs-expert)** → `public/js/cv/five-s.js`, `public/samples/tune/TUNING.md`
```
HANDOFF
status: DONE
summary: Tess's three fixes: helper channel planes in a nested scope; one nested scope per zone; up-front zone check ->
  Error code BAD_ZONE with a readable message. No DEFAULTS or decision logic touched.
evidence: tune run before/after: predicted statuses, scores, zone details, warnings identical for all 30 images (only runAt,
  ms, overlay names differ); 82.0%, MAE 1.43 both. AC-MEM-01/02 heap flat. Temp outputs deleted; eval never touched.
needs: Vera (remove test.fail; BAD_ZONE test) · Rio (optional BAD_ZONE toast) · Tess (BAD_ZONE in PROTOCOL.md, already in T2).
```
**Final freeze (Mira):** `public/js/cv/five-s.js` is frozen at the commit below; this is the version run on the test set.

**T2 Tess (wasm-expert)** → `public/js/worker/cv-worker.js`, `rpc-client.js`, `PROTOCOL.md` (Errors table)
```
HANDOFF
status: DONE
summary: thrown numbers (C++ exceptions) -> {code:'CV_EXCEPTION', message:'OpenCV error inside the vision engine (code <ptr>)',
  details:{ptr, what}}; coded errors (ALIGN_FAILED, BAD_ZONE, NO_SESSION) pass through with plain-data details (EngineError
  now keeps .details). Found + fixed: each C++ exception left the Wasm stack pointer 240 B lower; restored to idle SP.
  Correction to brief: 4.13.0 does have cv.exceptionFromPtr (registered at runtime) - used only for details.what.
evidence: Chromium harness (test-only worker copy) + memory/five-s/five-s-v2/spaghetti specs 14 passed (+ expected-fail now passing).
needs: Rio (friendly CV_EXCEPTION/BAD_ZONE messages, never show details.what) · Vera (AC-WASM-03 e2e; remove test.fail).
risks: ~330 B heap per C++ exception not freed (restart frees it).
```
Routing: BAD_ZONE details are {index, zoneId, key} (from O2). Wave 4 dispatched in parallel: V4 Vera (single test-set run +
test fixes) · R2 Rio (friendly error messages in audit.js). Error-path changes do not affect any verdict.

## Wave 4: the single test-set run

**R2 Rio (frontend-web-engineer)** → `public/js/ui/audit.js`, `public/js/ui/spaghetti.js`
```
HANDOFF
status: DONE
summary: friendly copy for CV_EXCEPTION and BAD_ZONE (zone name via textContent, details.what never shown); other codes get a
  generic message instead of the raw engine text; ALIGN_FAILED unchanged. five-s + mobile specs 12/12.
needs: Vera - stubbed-error test asserting the copy and that details.what is not in the DOM.
risks: other screens still show e.message for DB/import errors (user-readable; left alone).
```
Routing: Vera's error-copy test goes into wave 6 (she is busy with the single test-set run).

**V4 Vera (qa-test-engineer)** → `public/samples/eval/results-v2.json`, `v1-vs-v2.json`, `result-v2-*.jpg`; tests: test.fail removed (five-s-v2), AC-WASM-03 (BAD_ZONE then next call OK, restarts 0), zone `reason` export/import round-trip (persistence)
```
HANDOFF
status: DONE
summary: frozen engine (git diff 7757076 -- public/js/cv/ empty) run ONCE on the 27-photo test set, no --options, no re-run.
  ground-truth.json and v1 results untouched. v1 -> v2: zones 60.0% -> 88.1% (119/135); excl. align failure 62.3% -> 91.5%;
  score MAE 30.77 -> 4.62; all-zones-right images 7 -> 16; align failures 1 -> 1 (eval-27, far away); ~0.50 -> 0.59 s/image.
  Confusion v2 (truth rows ok/missing/misplaced/not scored): ok 100/1/5/4 · missing 0/14/1/1 · misplaced 0/4/5/0.
  By condition v1 -> v2: even light 15/15 -> 15/15, dim 1/20 -> 19/20, glare 3/10 -> 7/10, shadow 7/15 -> 13/15,
  look-alike 9/10 -> 9/10, occlusion 7/10 -> 9/10, extreme angle 5/10 -> 9/10.
  Look-alike label conflict: 1 zone (eval-22 Screwdriver: truth missing, v2 Out of place, counted wrong).
  6 zones misplaced with no offset (only the color rule produces that): 1 conflict + 5 false alarms under glare/shadow.
needs: Mira - page update + pick two failures; then Vera repoints eval-results.test.mjs · optional runner fields (2nd pass).
risks: v2 trades false "Missing" for false color "Out of place" under glare/shadow; only 5/9 moved tools found as moved.
```
**Decisions (Mira):**
- **No second pass** over the test set to record `reason`/`homeScore`/`colorDiff`. The color-mismatch count is derived from the engine rule (a misplaced zone without an offset can only come from the color check), and the page says so.
- **Failure cases for the page:** eval-14 (large glare patch: two tools at home called Out of place by the new color check — the new failure mode v2 introduced) and eval-26 (extreme angle from above + dim: a moved tool not found elsewhere, reported Missing). eval-22 is described in the ground-truth conflict note instead.
- Note for the record: `npm test` was run twice by Vera in V4 (the test suite, not the test set). The test set itself was run once.

## Wave 5: page + README

**J1 Juno (privacy-security-reviewer), release review 9710ee2..54e6ce3**
```
HANDOFF
status: GO (conditional: re-check Rio's how-it-works.html + README rewrite when it lands)
summary: no frames/faces stored or sent; no new network origins; _headers unchanged; error details plain data only,
  details.what never rendered; textContent everywhere; debug never stored; synthetic images have no people/faces/brands,
  no EXIF; no file > 9 MB (largest opencv.wasm ~8 MB), public/ 18 MB.
needs (non-blocking): Rio - map remaining spaghetti.js:104 error codes to fixed copy · Otto - drop zone name from BAD_ZONE
  message · Quill - knowledge gap on worker CSP 'unsafe-eval' and the error details contract.
```
Routing: re-check of the page goes to Juno after R3. Non-blocking hygiene items recorded as open (not in scope; engine stays frozen).

**R3 Rio (frontend-web-engineer)** → `public/how-it-works.html` (Test results v1 vs v2), `public/css/app.css` (`.table-scroll`), `README.md`
```
HANDOFF
status: DONE
summary: section rewritten: what was tested, method (Kai's paragraph verbatim + tuning-set sentence), what changed, v1/v2
  table, two confusion tables, by-condition table, failures eval-14 and eval-26 with images, conflict note, honesty notes +
  data links; v1 failures reduced to a footnote. README: v1 vs v2, method, failures, known limits, AC-UX-02 fixed.
evidence: mobile spec 8/8; no horizontal overflow at 390 and 1280 px (Mira viewed the 390 px screenshot: tables scroll in
  their own region, figures fit).
contracts: data-eval keys v1-*/v2-* (accuracy, zonesRight, accuracyExcl, mae, allRight, alignFailures, ms), images, zones,
  conflictZones; table#confusion-v1/-v2, #eval-compare, #eval-conditions; figure#failure-eval-14/-26.
needs: Vera - update tests/unit/eval-results.test.mjs to these contracts.
```
## Wave 6: reviews of the page + final tests (parallel)
Dispatched: V5 Vera (unit test + stubbed error-copy test + full npm test) · K3 Kai (honesty review of the page) ·
W1 Wren (copy + accessibility review of the page) · J2 Juno (re-check page/README for CSP + claims).

**J2 Juno (privacy-security-reviewer), re-check of a1a50c8**
```
HANDOFF
status: FINAL RELEASE VERDICT GO, no findings
summary: page has no script/style/inline handlers, no external URLs; both images same-origin; CSP unchanged; "nothing is
  uploaded / runs on your device" still true; .md links harmless (served by extension, nosniff applies).
needs (optional): Bo - curl -sI the .md links after deploy to confirm content type.
```

**W1 Wren (ux-designer-apple-hig), review of R3/R2 copy**
```
HANDOFF
status: CHANGES REQUESTED
summary: content honest, arithmetic checked (row sums, diagonals, percents). MUST: (1) correct confusion cells marked by bold
  only -> add visually-hidden "(correct)"; (2) CV_EXCEPTION copy promises "line the photos up by hand" but the card only has
  Try again; (3) BAD_ZONE says "redraw it" but offers only Try again -> "Open standard". SHOULD: headline first, fold/reorder,
  cut duplicates, plainer terms ("right answers"), plain conflict note, data-file list with 44 px targets, shorter alt text,
  next step on the color reason line, row label cleanup, scroll cue.
needs: Rio (apply) · Sable (dark-mode contrast of 13 px footnote/reason text) · Vera (axe + test for "(correct)").
```
Routing: held until Kai's K3 review arrives, then one combined change list goes to Rio (single writer for the page).

**K3 Kai (lean-ci-expert), honesty review of R3**
```
HANDOFF
status: CHANGES REQUESTED (numbers all verified; omissions and wording)
summary: put the v2 trade-off (false Out of place under glare/shadow) next to the gains; eval-14 caption has an unsupported
  causal claim and omits that v1 was also wrong there (20 -> 40, truth 80); conditions table hides weaker rows (distance 14/20);
  explain align-failure counting; conflict affects 1 zone, not "some"; add one-board + same-color look-alike limit;
  README needs the "not a promise" line and the 6 color-check zones.
needs: Rio (corrections 1-15) · Otto (confirm eval-21 wrench colour) · Vera (re-check page vs data).
```
**Merge of W1 + K3 (Mira):** one change list to Rio (R4). Conflicts resolved:
- Method paragraph stays **verbatim** (Kai's approved text; a unit test checks it). Wren's shortening declined.
- Confusion tables stay **visible** (the user asked for them); only the data-file list is restructured, no folding of results.
- Conflict note: Wren's plain wording + Kai's "Version 1 called the same zone OK, which hid the problem."
- eval-21 wrench colour answered from the generator code (darker gray adjustable wrench vs the standard's lighter wrench), so no Otto dispatch.
- Reason line keeps a straight apostrophe (matches tests and docs); "Check it by eye." added.

**R4 Rio (frontend-web-engineer)** → `public/how-it-works.html`, `README.md`, `public/js/ui/audit.js`, `public/js/ui/spaghetti.js`, `public/css/app.css`
```
HANDOFF
status: DONE
summary: applied W1 + K3 merged list: "(correct)" for screen readers on confusion diagonals; honest CV_EXCEPTION copy;
  BAD_ZONE -> "Open standard" link; reason line + "Check it by eye."; headline first; plain words; data-file list with
  44 px targets; alt text matched to the drawn overlays; trade-off bullet; 5 more condition rows; align-failure counting
  note; plain conflict note; README caveat + color-check line. All stable ids/data-eval kept; method paragraph verbatim.
corrections to the brief (checked by Rio against the data, re-verified by Mira in results.json): eval-14 v2 overlay marks
  three zones Out of place (Tape measure correctly); v1 said Missing for FOUR zones on eval-14 (three tools at home), score 20.
needs: Vera - AC-EVAL-03 regex for the new cell markup; five-s-errors spec to the new copy and the "Open standard" link.
risks: AC-MOB-01 failed once under parallel load, passed on re-run and on pre-change code (watch in V5 final runs).
```
Routing: Vera (V5, still running) given the exact test changes.

**V5 Vera (qa-test-engineer)** → `tests/unit/eval-results.test.mjs` (7 tests: every data-eval number recomputed from counts, both confusion tables incl. "(correct)" spans, genuine v2 failure figures, method paragraph verbatim), `tests/e2e/five-s-errors.spec.mjs` (new: stubbed CV_EXCEPTION/BAD_ZONE copy, "Open standard" link, details.what never in the DOM)
```
HANDOFF
status: DONE
evidence: three consecutive full runs on 99ed684: unit 33/33 and e2e 39/39 each time (chromium, mobile-pixel, mobile-iphone);
  no flakes (AC-UX-02, AC-MOB-01 green every run). Mutation check: changed MAE and changed method sentence both fail the test.
needs: Mira - final gate command is `npm run test:unit && npx playwright test --trace off` (npm swallows --trace).
risks: the 12 condition rows are checked by Kai/Rio against v1-vs-v2.json but not pinned by a test yet.
```

## Gate and release (Mira)
- QA results: green (above, plus Mira's own gate run below). Privacy/security: Juno GO (J1 + J2).
- Test set: run once (V4) with the engine frozen at 7757076; ground truth unchanged; thresholds tuned only on public/samples/tune/.
- Open items (not blocking): Tess's perf suggestions; Juno's hygiene items (spaghetti error codes, BAD_ZONE message text);
  Kai's finding 7 (identical tools in two zones); maxAreaRatio for far-away photos; real-phone timing; a fresh test set
  before any further engine change; pin condition rows in a test; Quill: knowledge gaps (worker CSP, error details contract,
  held-out set rule).
- Mira's gate run on 353a063: `npm run test:unit` 33/33 pass; `npx playwright test --trace off` 39 passed (AC-MEM-02: heap flat, ~551 ms per compare). Signed off; pushed to main.

---

# Hand-off log: mobile fixes from a real iPhone test (2026-12-10)

Owner: Mira (orchestrator, main session, Agent tool available). Experts: Wren (UX), Rio (frontend), Dana (IndexedDB),
Tess (WebAssembly), Vera (QA). 5S Snap vision settings are NOT to change (test set no longer unseen).

Problems: (A) "Save standard" fails in an iPhone Chrome incognito tab (WebKit) with "Saving failed: transaction aborted";
(B) main action buried below five zone forms on phones; (C) Align by hand gives no hint why "Check zones" is disabled.

## Plan
| Wave | Tasks (owner) | Depends on |
|---|---|---|
| 1 | D2 root cause + storage fix in public/js/db/** (Dana) · W2 spec: sticky action bar, compact zone list, feedback copy, storage-unavailable flow, align hint (Wren) · V6 WebKit availability + test harness for storage failure (Vera) · T3 iOS WebKit review of worker/loader + check no worker call sits inside a transaction (Tess) | none |
| 2 | R5 build A (UI side: prepare data first, downscale 1600 px JPEG 0.85, friendly message, run audit without saving) + B + C (Rio) | D2 contract, W2 spec |
| 3 | Reviews: Dana reviews Rio's save path · Wren reviews screens · Tess reviews image prep | R5 |
| 4 | V7 Playwright tests iPhone/Pixel (WebKit if available + Chromium), storage failure, align hint; full suite (Vera) | R5 |

## Wave 1
**V6 Vera (qa-test-engineer)** → `tests/e2e/README-mobile-plan.md`
```
HANDOFF
status: DONE (WebKit blocked)
summary: Playwright 1.63.0; `npx playwright install webkit` failed: cdn.playwright.dev and playwright.download.prss.microsoft.com
  refused by the session's network policy (403). Chromium unaffected. Plan written: iphone-webkit / iphone-chromium /
  pixel-chromium projects; happy path via the action bar only; storage failure by addInitScript (open UnknownError, put
  QuotaExceededError/UnknownError, Blob DataCloneError); align hint via ALIGN_FAILED stub; WebKit smoke.
needs: Mira - allow the download host · Rio - stable ids · Wren - exact copy.
risks: injected failures prove handling, not that Safari raises them.
```
Routing: Mira proposed a personal "GembaLens" environment allowing cdn.playwright.dev; the user approved it and this
session moved onto it. Vera resumed to retry the WebKit install.

**W2 Wren (ux-designer-apple-hig)** → `docs/design/ux/mobile-actions.md`
```
HANDOFF
status: DONE
summary: sticky .action-bar at <= 700 px (per-screen table, primary last, aria-disabled + reason in #action-status, safe-area
  padding); compact zone list (button.zone-toggle, one panel open); toasts + announce ("Sample photo loaded", "5 zones added",
  "Standard saved", ...); align hint #align-hint, n = min(std, aud) points, "Ready: check zones"; storage banner (exact
  copy), memory mode "Continue without saving" with in-memory standard; generic failure with "Details: <name>".
needs: Rio (build) · Dana (STORAGE_UNAVAILABLE + probe + original name) · Sable (styling) · Vera (tests) · Quill (HIG note)
risks: existing manualAlign bug: typing only point 4 enables Check zones; iOS dynamic toolbar vs sticky bar untested.
```
Routing: Sable and Quill are outside the team the user named for this job; Rio styles with existing tokens, and the HIG note
is logged as an open item for Quill. Calibration button keeps the label "Done" (AC-CAL-01). Spec goes to Rio with Dana's contract.

**D2 Dana (indexeddb-expert)** → `public/js/db/db.js`, `portability.js`, `API.md`
```
HANDOFF
status: DONE (root cause likely; not reproduced on WebKit yet)
root cause: WebKit private (ephemeral) sessions cannot store Blob/File values in IndexedDB; put() fails with UnknownError
  ("Error preparing Blob/File data to be stored in object store") and the transaction aborts; WebKit leaves tx.error null,
  so the app could only say "transaction aborted". Sources: WebKit bugs 268037, 198278, 188438, 286561, 156347 (read via
  search snippets; bugs.webkit.org pages not reachable from the sandbox).
summary: images stored as { bytes: ArrayBuffer, type, width, height } (converted before the transaction opens); getImage()
  rebuilds a Blob; legacy Blob records still read; no schema bump; export format unchanged. Real DOMException name kept
  (DBError.domName, message, console.error('[db]', ...)). storageStatus() probe on a scratch DB; STORAGE_UNAVAILABLE code;
  test flag window.__GL_TEST_FAIL_STORAGE. Unit 33/33, persistence + five-s 8/8 (Chromium).
needs: Rio (wire UI: storageStatus, STORAGE_UNAVAILABLE, QUOTA, pass Blobs) · Vera (tests 1-5 incl. WebKit) · Quill (note).
risks: updateWorkArea/deleteWithImages not on the probe path; root cause to confirm in WebKit.
```
Routing: Tess's T3 review (wave 1) checks the transaction-await rule independently; Dana's contract + Wren's spec go to Rio (R5).

## Wave 2

**V6 (continued) Vera** — WebKit 26.6 installed (`npx playwright install webkit` + `install-deps`); Chromium unaffected.
```
evidence: WebKit iPhone 13 emulation smoke: OpenCV worker initialises; sample 5s:compare = 60%.
  Raw IndexedDB in WebKit: ephemeral browser.newContext() (private-like): plain object OK, ArrayBuffer OK, Blob FAILS with
  UnknownError "Error preparing Blob/File data to be stored in object store" on the request, transaction aborts, tx.error null.
  launchPersistentContext: Blob OK. => Dana's root cause CONFIRMED in a real WebKit engine.
  The app's Save standard (with Dana's ArrayBuffer fix at HEAD) passed in the ephemeral WebKit context.
needs: Mira - green light for final specs + projects iphone-webkit / pixel-chromium / iphone-chromium.
risks: Linux WebKit is not iOS Safari (safe areas, eviction, device speed not covered).
```
Routing: green light given (V7). Vera first proves the fix with a before/after (pre-fix db.js must fail, fixed one pass) in
the ephemeral WebKit context, then writes the UI flow specs once Rio's R5 lands.

**T3 Tess (wasm-expert), review** → no repo changes
```
HANDOFF
status: DONE
summary: no non-IDB await inside any open transaction (standard.js:107-116, audit.js:109-119, spaghetti.js:186-189, db.js save*).
  Independently reproduced the root cause in ephemeral WebKit 26.6: put({blob}) -> UnknownError "Error preparing Blob/File
  data to be stored in object store"; tx.error null -> "Saving failed: transaction aborted" (the iPhone text); Chromium OK.
  CV runtime fine in WebKit: init 248 ms, sample 5s:compare = 60 (same zones as Chromium), heap flat 128 MiB.
  iOS floor: 16.4 (OffscreenCanvas); imageOrientation 'from-image' only from Safari 17.2 (release notes) -> may throw on 16.4-17.1.
needs: Dana (txDone real error + ArrayBuffer storage — already done in D2) · Rio (images.js: retry createImageBitmap without
  imageOrientation on TypeError; clear "needs iOS 16.4 or newer" message if no OffscreenCanvas) · Vera (WebKit project).
risks: Linux WebKit, not iOS hardware; iOS memory headroom undocumented.
```
Review cross-check: Tess (T3) and Vera (V6) reproduced the failure independently; Dana's D2 fix addresses both needs (a)(b).
Rio's item forwarded to R5 (in progress).

**V7 part 1 Vera (qa-test-engineer)** → `playwright.config.mjs` (pixel-chromium, iphone-chromium, iphone-webkit), `tests/e2e/mobile-storage.spec.mjs` (new, AC-MOB-STORE-01..06), `tests/e2e/fixtures.mjs` (guard.allow), plan README
```
HANDOFF
status: DONE (UI specs pending R5)
before/after proof, real WebKit 26.6: commit 8883633 (before) in an ephemeral context -> Save standard fails "transaction
  aborted", 0 standards / 0 images stored; HEAD ephemeral -> saved, standard 203461 B + thumb 23516 B stored as bytes;
  8883633 persistent (control) -> saves with Blobs.
tests: STORE-01 regression (ephemeral, full UI save, bytes not Blob), 02 persistent control, 03 test flag QUOTA /
  storageStatus unavailable / recovery, 04 real put failure -> STORAGE_UNAVAILABLE, 05 legacy {blob} record reads + export/
  import as bytes, 06 new standard bytes + round trip. 18/18 across the three phone projects; mobile.spec 12/12.
needs: Mira (R5 selectors) · Bo (CI must install WebKit).
risks: Linux WebKit is not iOS Safari.
```
Routing: CI (`.github/workflows/ci.yml`) installs only chromium, so the new iphone-webkit project would fail there.
That file is Bo's (netlify-release-engineer); a one-line change, so Bo is dispatched (B1) even though not in the core five.

**B1 Bo (netlify-release-engineer)** → `.github/workflows/ci.yml`
```
HANDOFF
status: DONE
summary: CI installs `chromium webkit`; test step renamed; timeout 20 -> 30 min (approved by Mira). _headers unchanged
  (headers lint + file-size tests 8/8; largest file 8.05 MB).
needs: README lines saying "Chromium only" are stale (routed to Rio with the README update).
risks: first CI run is the first real check of the WebKit install on ubuntu-latest.
```

## Wave 2 result
**R5 Rio (frontend-web-engineer)** → `public/js/ui/storage-ui.js` (new), `dom.js`, `images.js`, `standard.js`, `audit.js`, `spaghetti.js`, `report.js`, `calibration.js`, `settings.js`, `public/js/app.js`, `public/index.html`, `public/css/app.css`
```
HANDOFF
status: DONE
summary: A: STORAGE_UNAVAILABLE banner (exact copy) + memory mode ("Continue without saving" -> audit runs to 60%, no Save,
  "Results can't be saved in this tab."); QUOTA and generic messages with "Details: <name>"; console.error real name; startup
  warning; storageStatus() probe on the standard screen; stored copy capped 1600 px / JPEG 0.85 (engine input unchanged; sample
  audit from a DB-reloaded standard still 60%); decodePhoto retries without imageOrientation; iOS < 16.4 message.
  B: sticky .action-bar <= 700 px on standard, audit result, align, calibration, tracking, spaghetti result, report; zone count
  + disabled reasons; compact zone list (button.zone-toggle, one open); toasts in #toasts survive route changes.
  C: #align-hint "Tap the same 4 corners on both photos to continue (n of 4)" ... "Ready: check zones"; a point counts only
  when X and Y are filled (typing only point 4 no longer enables Check zones).
  Found + fixed a WebKit bug: tapping Save standard while a name field had focus dropped the click (blur rewrote the button).
evidence: unit 33/33; Playwright 61/61 all projects incl. iphone-webkit; 390x844 screenshots checked (bar visible, y 603-664).
needs: Vera (AC-MOB-01..06 + point-4 test) · Juno (in-memory session store, element.style.setProperty).
risks: no Undo for zone removal; two-button bar wraps to ~92 px; toast role=status + announce may double-read.
```
## Wave 3: reviews + UI tests (parallel)
Dispatched: D3 Dana reviews Rio's save paths + memory store · W3 Wren reviews screens against the spec · T4 Tess reviews
image prep (engine input unchanged) · J3 Juno privacy/security of the new data path · V7 part 2 Vera writes the UI flow specs.

**J3 Juno (privacy-security-reviewer)** → `docs/privacy.md` (PRIV-09 memory mode never persists; PRIV-10 error details, test hook, probe, CSSOM)
```
HANDOFF
status: GO (condition: full Chromium + WebKit suite green on the release candidate)
summary: no frames/faces; images stored are the user's 5S photos only; assertNoPixels still guards paths; memory mode is an
  in-module Map (gone on tab close); probe writes 4 constant bytes to a scratch DB and deletes it; test flag only makes
  writes fail (keep, don't extend); error details are names only, rendered via textContent; no new network; CSP holds
  (CSSOM only); largest file 8.05 MB.
needs: Mira (confirm green suite) · Rio (optional guard in h() against a style string attribute).
```

**D3 Dana (indexeddb-expert), review of R5**
```
HANDOFF
status: CHANGES REQUESTED
summary: wiring matches D2 (Blobs passed; no awaits inside transactions; codes + real names mapped/logged; one-off
  UnknownError with a healthy probe -> "Try again", not memory mode; memory mode never writes; orFallback/loadArea rethrow
  real errors). Findings: (1) session.storageUnavailable is sticky - a transient open failure keeps a normal user in memory
  mode until reload; (2) library + area page call db directly, so when the DB truly can't open memory mode is unreachable by
  normal navigation; (3) fixed in Dana's layer: a full disk after a failed save was reported as "private tab" - now QUOTA;
  (4) probe cost tiny, scratch DB harmless; (5) orFallback should show the banner.
needs: Rio (re-probe + clear flag; library/area page in memory mode; banner in orFallback) · Vera (recovery + one-off tests).
```
Decision (Mira): memory mode must be reachable through normal navigation (the user asked that the audit can still be run
without saving), so the library and area page get a session-only path. Combined fix list goes to Rio (R6) after W3/T4.

**T4 Tess (wasm-expert), review of R5 image prep**
```
HANDOFF
status: CHANGES REQUESTED (small; vision results unchanged)
summary: fresh and reloaded standards decode the same stored JPEG at 1280 px; bitmaps transferred and closed; sample audit
  from a standard reloaded in a fresh document = 60% (same zones) in Chromium, WebKit, iPhone-WebKit. ONE real change: stored
  standard JPEG quality 0.88 -> 0.85, which the engine does see (mean 0.99/255 per value; inliers 920 -> 909; same verdicts).
  Two code comments wrongly say the engine never sees it. Orientation fallback keeps EXIF but catches every error (should be
  TypeError only). Old nits: bmp.close() in finally; close surviving bitmap if one createImageBitmap rejects.
needs: Rio (comments, narrow catch, nits) · Vera (reload-in-fresh-document test, EXIF-6 fallback test) · Otto (optional).
```
**Decision (Mira):** keep the stored standard at **JPEG 0.88** (the size cap of 1600 px stays). The user asked for "~0.85",
but also that the 5S Snap vision behaviour not change; 0.88 is what the published test-set numbers used (tools/run-5s-eval.mjs
re-encodes the standard at 0.88), so the engine input stays exactly as measured. No Otto re-check needed.

**W3 Wren (ux-designer-apple-hig), review of R5** (static: code + Rio's screenshots; no shell in this run)
```
HANDOFF
status: CHANGES REQUESTED
MUST: (1) a failed save's banner appears at the top of the page, off-screen on a phone -> scroll it into view and set the
  bar status "Not saved. Details at the top of the page."; (2) .action-bar lacks the reduced-transparency / no
  backdrop-filter solid fallback.
SHOULD: (3) focus/scroll to the audit result; (4) toast read twice -> aria-hidden visual toast, announce() only;
  (5) shorter align hint copy; (6) move "Align by hand instead" out of the result bar into the card; (7) bar status in
  --label colour, weight 600 for reasons; (8) Remove 36 -> 44 px (+ Undo); (9) focus lost after Cancel; (10) calibration
  "Click" -> Tap/Click helper; (11) breakpoint 700 -> 900 for tablets.
```
**Merge of D3 + T4 + W3 (Mira) -> R6 for Rio.** Accepted: Dana 1, 2, 5; Tess comments, narrow catch, bitmap nits, JPEG 0.88;
Wren MUST 1-2 and SHOULD 3, 4, 6, 7, 8 (44 px; Undo deferred), 9, 10. Declined: Wren 5 (the user specified the exact hint
"Tap the same 4 corners on both photos to continue (0 of 4)"; keep it), Wren 11 (the request is about phones; tablet
breakpoint logged as open). Wren updates the spec to match (W4, docs only, parallel).

**W4 Wren (ux-designer-apple-hig)** → `docs/design/ux/mobile-actions.md` updated to the merged decisions (accepted MUST 1-2,
SHOULD 3, 4, 6-10; Dana's recoverable memory mode + session-only work area "This tab only (not saved)"; declined 5 and 11,
tablet layout listed under Open questions). Docs only.

**V7 part 2 Vera (qa-test-engineer)** → `tests/e2e/mobile-flow.spec.mjs` (draft, AC-MOB-05..10 + 08b), `tests/fixtures/exif6.jpg`, README test lines
```
HANDOFF
status: PARTIAL (drafted against R5; final runs held for R6)
passing in progress runs: AC-MOB-05 happy path to 60% via the bar (all three projects), 06b, 06c, 07a/b align hint 0->4 +
  point-4 bug, 08 one panel open, 09 reload in fresh document = 60%, 10 EXIF-6 fallback.
failing against R5: REAL BUG - action bar sits inside `work`; when a banner pushes `work` below the fold, sticky can't leave
  its parent, so the bar is off-screen and untappable at scrollY 0 (06a on iphone-chromium, iphone-webkit, pixel-chromium);
  06d recovery, 06e banner in viewport, 08b Remove 44 px are R6 targets.
needs: Rio (bar under a full-screen container) · Mira (R6 contract, go for final runs).
```
Routing: the bar-placement bug was added to Rio's running R6 task (SendMessage).

## Wave 4: R6 fixes, then final tests and privacy re-check

**R6 Rio (frontend-web-engineer)** → public/js/app.js; public/js/ui/{dom,storage-ui,library,standard,audit,calibration,spaghetti,report,images}.js; public/css/app.css
```
HANDOFF
status: DONE
summary: Applied the fixes Dana, Tess and Wren asked for in review. Fixed the bar placement: at <=700px `.action-bar` is now
  position:fixed at the bottom of the viewport, and `.view` gets padding-bottom equal to the bar height. Measured on
  iphone-webkit and pixel-chromium at 390x844: bar top 783, bottom 844.
  Dana: recheckStorage re-probes storage, so memory mode is no longer sticky. The library and area pages tolerate
  STORAGE_UNAVAILABLE and offer a session-only work area (`mem-<uuid>`). orFallback shows a banner. getDB is retried once.
  Tess: stored JPEG stays at 0.88 with a 1600px cap; comments fixed; the orientation retry only catches TypeError; bitmaps
  are closed in finally. Wren: a failed save scrolls the banner into view and sets the status to "Not saved. Details at the
  top of the page."; the bar has a solid fallback; focus moves to #res-h; toasts are aria-hidden (#live is the only voice);
  #align-by-hand moved into the Result card; status uses weight 600; Remove is 44px tall; focus returns after Cancel;
  calibration copy uses Tap or Click.
  Side fix: WebKit does not paint frames of a far-offscreen <video>, so runUpload scrolls its card into view. Cancel
  ignores clicks for 600ms because it appears under the finger that tapped Done.
tests: unit 33/33; Playwright 93 passed, 7 failed. All 7 assert R5 behaviour (the toast role=status; "Align by hand instead").
skipped: Undo for Remove (deferred); a second getDB retry.
needs: Vera (update the 7 assertions; add cases for the session area, non-sticky memory mode and the failed-save banner) ·
  Juno (check session.areas/standards stay in memory).
risks: the iOS <17.2 imageOrientation behaviour is unverified; the offscreen-video WebKit quirk was only verified on the
  sample upload; the `.view` padding relies on :has().
```
Routing (Mira): R6 contracts forwarded to Vera (V7 part 2 resumed, final runs approved). J4 Juno dispatched in parallel
(touches only docs/privacy.md) to re-check the new in-memory path. The R6 code waits uncommitted until the suite is green.

**J4 Juno (privacy-security-reviewer)**: R6 re-review of 8d2caf7 → docs/privacy.md (PRIV-09: session-only areas and standards; PRIV-10: recheckStorage and the h() style throw; release audit log)
```
HANDOFF
status: DONE · decision: GO (on condition that the full Chromium + WebKit suite is green)
summary: Session-only areas and standards (`mem-` ids) stay in the session Maps. No db.save* call is reachable for them.
  There is no localStorage, sessionStorage or Cache API use. The probe touches only gembalens-probe and cleans up after
  itself. No inline style or script was added. The camera is still released. No frames, faces or MediaRecorder.
findings: Low: the db.save* functions do not reject `mem-` ids themselves; only the UI guards stop them.
  Info: session-only areas are not exported (correct).
needs: Dana (optional db guard) · Vera (full suite; optionally check that no `mem-` record is persisted).
```
Routing (Mira): D4 Dana dispatched for the db guard (public/js/db/** + unit test; no overlap with Vera's e2e files).

**D4 Dana (indexeddb-expert)** → public/js/db/db.js, API.md, tests/unit/db-privacy.test.mjs
```
HANDOFF
status: DONE
summary: Exported assertPersistable(workAreaId). Before any transaction, saveStandard, saveAudit, savePath, saveReport
  and touch reject `mem-` ids with DBError code INVALID. No schema change. Unit tests: 34/34.
needs: none
```

**V7 part 2 Vera (qa-test-engineer), final** → tests/e2e/mobile-flow.spec.mjs (AC-MOB-05..13, 08b), five-s.spec.mjs:26, tests/fixtures/exif6.jpg, README test lines
```
HANDOFF
status: DONE
runs: run 1 = 109/109 (chromium 31, pixel-chromium 26, iphone-chromium 26, iphone-webkit 26); run 2 = 108/109, with
  1 failure in iphone-webkit mobile.spec AC-MOB-04 (Spaghetti upload): "Page crashed" (intermittent, about 1 in 20).
  0 flaky, 0 skipped; unit 34/34.
needs: Rio: renderArea getImage without orFallback (library.js:84) throws an unhandled DBError if storage fails during load.
  Tess/Rio: investigate the intermittent WebKit page crash during video tracking.
```
Routing (Mira): R7 Rio (library.js fix) and T5 Tess (crash investigation; read-only unless the cause is in the worker/loader) dispatched in parallel.

**R7 Rio (frontend-web-engineer)** → public/js/ui/library.js
```
HANDOFF
status: DONE
summary: Wrapped three unguarded db reads (the area thumbnail, the library card's standard, audit and path reads, and the
  library card thumbnail) in orFallback. A storage failure now skips the thumbnail and shows the banner instead of
  throwing. Unit tests: 34/34. mobile-flow: 48/48.
needs: none (suggests a Vera test that forces the failure at the thumbnail read)
```
Routing (Mira): Vera asked (V8) to remove the 700 ms wait in AC-MOB-12 and to add that test.

**V8/V9 Vera (qa-test-engineer)** → tests/e2e/mobile-flow.spec.mjs
```
HANDOFF
status: DONE
summary: Removed the 700ms wait from AC-MOB-12 (24/24 over 8 repeats x 3 projects). AC-MOB-14 now injects
  STORAGE_UNAVAILABLE only inside getImage (a stack-aware getter on the test flag) and asserts the banner, the screen
  rendering, no unhandled rejection and no console errors. mobile-flow: 51/51.
risks: an unmapped raw IDB request error in getOne would bypass orFallback (open item for Dana).
```
Mira red/green check: with the pre-fix library.js (8c37079), AC-MOB-14 FAILS on pixel-chromium and iphone-webkit (an
unhandled DBError in the console, no banner). With the fix (5c67eb2) it passes on both. The test is proven to catch the bug.
V9 note: Vera's own attempt to swap public/ files was refused by the permission system (outside her ownership). Mira did the check.

**T5 Tess (wasm-expert)**: crash investigation (scratch only, no repo files)
```
HANDOFF
status: DONE
summary: The AC-MOB-04 "Page crashed" is a native WebKit release-assertion abort (SIGILL at libWPEWebKit+0x613999d and
  +0x613a168) in Skia's GPU resource cache. grab() in frame-pump.js makes GPU-backed ImageBitmaps on the main thread;
  the CV worker draws and closes them on another thread. Evidence: a core dump; a minimal reproduction without
  OpenCV/app code (4/6 crash, versus 0/10 with willReadFrequently); AC-MOB-04 3/50 before and 0/50 with the one-line fix.
  Distance is 69.9 ft in every run either way. The Wasm heap stays flat at 128 MiB (no leak), and RSS is normal.
needs: Rio (willReadFrequently in grab()) · Vera (re-run x50; avoid a shared port 4173: reuseExistingServer attached to
  another agent's server and 6 of 10 runs got ECONNREFUSED) · Tess (PROTOCOL.md rule).
```
Routing (Mira): R8 Rio (frame-pump.js) and T6 Tess (PROTOCOL.md) in parallel; then Mira runs the x50 repeat and the final gate alone (no parallel servers).

**T6 Tess** → public/js/worker/PROTOCOL.md: added the "Bitmap contract: CPU-backed only" section (rule, reason, evidence).

**R8 Rio (frontend-web-engineer)** → public/js/ui/frame-pump.js (grab), public/js/ui/images.js (decodePhoto)
```
HANDOFF
status: DONE
summary: Both canvases that feed bitmaps to the worker now use { willReadFrequently: true }: grab() (upload and
  webcam) and decodePhoto (whose canvas becomes the 5s:compare bitmaps). Decode options unchanged. Unit tests 34/34;
  mobile.spec 12/12.
needs: Vera / Mira: a x50 soak of AC-MOB-04 on iphone-webkit.
```
Mira check (engine frozen): the decodePhoto output was hashed with and without willReadFrequently for the three sample
photos in Chromium and WebKit. Every hash is identical, so the 5S engine input is unchanged.

## Gate and release (Mira)
- AC-MOB-04 x50 on iphone-webkit with 1 worker, nothing else running: 50/50 (before the fix: 3/50 crashed).
- Final gate `npm run test:unit && npx playwright test --trace off`, run twice with nothing else running:

  | Project | Run 1 | Run 2 |
  |---|---|---|
  | chromium (desktop) | 31/31 | 31/31 |
  | pixel-chromium | 27/27 | 27/27 |
  | iphone-chromium | 27/27 | 27/27 |
  | iphone-webkit | 27/27 | 27/27 |
  | total (0 flaky, 0 skipped) | 112/112 | 112/112 |

  Unit tests: 34/34 in both runs.
- Juno's GO condition (full Chromium + WebKit suite green) is met. **Released**: main fast-forwarded.
- 5S engine (public/js/cv/**) untouched; tools/run-5s-eval.mjs not run. The decode change was verified pixel-identical.

**Open items**
- No real iPhone or Android device tested. The iPhone results come from Playwright WebKit with an iPhone 13 profile (safe-area insets are 0 there, and real quota and 7-day eviction are not exercised).
- CI's first WebKit run (Bo's workflow change) has not been verified yet.
- Tablet layout (Wren 11; the breakpoint stays at 700 px) and Undo for zone removal are deferred.
- iOS < 17.2 `imageOrientation` behaviour is unverified (the retry only fires on TypeError).
- getOne can reject with a raw unmapped IDB DOMException that orFallback won't catch (Dana, low).
- The Playwright config reuses the server on port 4173 outside CI, so parallel local runs can attach to another run's
  server (Vera/Bo, low).
- Quill: knowledge notes (WebKit Blob in IDB, the WebKit cross-thread GPU bitmap crash, iOS floors). Sable: action bar contrast check.
