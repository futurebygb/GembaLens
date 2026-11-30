# Gemba Lens: Research Docs (Index)

## ✅ Project decisions (binding, recorded 2026-11-30)

These decisions override any conflicting recommendation in the docs below.

| # | Decision | Notes / supersedes |
|---|----------|--------------------|
| D1 | **Browser-only, static site on Netlify.** No servers, no serverless functions, no API keys, no third-party runtime requests. | — |
| D2 | **OpenCV.js does all computer vision.** It runs as **WebAssembly inside a (classic) Web Worker**. The main thread never runs OpenCV. | Docs 02, 05 |
| D3 | **IndexedDB holds the work-area library** (work areas, standards and zones, audits, paths, reports). | Doc 06 |
| D4 | **Ship the *prebuilt* OpenCV.js, split into `opencv.js` + `opencv.wasm`.** No custom emsdk build. The split files are committed under a versioned vendor path: `public/vendor/opencv/<version>/opencv.js` and `opencv.wasm`. | **Supersedes** the "custom trimmed build" recommendation in doc 02 §2 and doc 07 §1. Recipe and verification: doc 02 §2.4. |
| D5 | **Spaghetti backdrop = blank grid scaled in feet.** No photo backdrop. | Resolves doc 04 §7. |
| D6 | **Calibration = two-point (v1).** The 4-point floor homography is deferred to a later version. | Doc 04 §6 |
| D7 | **CSP split (recorded 2026-11-30).** HTML documents get a strict CSP (`script-src 'self' 'wasm-unsafe-eval'`, no `unsafe-eval`/`unsafe-inline`). Only the CV worker script (`/js/worker/cv-worker.js`) is served with its own CSP that adds `'unsafe-eval'`, because OpenCV.js 4.13.0's Embind builds functions with `new Function()` (measured: the worker fails with `EvalError` without it). The worker has no DOM and keeps `connect-src 'self'`. | Refines doc 07 §2.2 CSP and PRIV-07. Decided by orchestrator with privacy-security-reviewer + netlify-release-engineer. Test: `tests/unit/headers-lint.test.mjs` AC-NET-03/04. |

D4 was verified on 2026-11-30. Splitting the prebuilt 4.12 build gives `opencv.js` (225,217 B) + `opencv.wasm` (7,985,650 B, under Netlify's 10 MB guidance). The pair loads and initializes in a Chromium Web Worker in ~360 ms (local server), with `opencv.wasm` served as `application/wasm`. ORB, MOG2, CLAHE, `findHomography` and `matFromImageData` are all present.

**Team:** see [`expert-roster.md`](expert-roster.md) for the agent roster and the skills matrix. The agents are implemented as Claude Code project subagents in `.claude/agents/` and skills in `.claude/skills/` (see [`CLAUDE.md`](../CLAUDE.md)). Validate with `python3 tools/validate-team.py`. Each agent's own reference notes and verified examples are in [`knowledge/`](../knowledge/README.md).

**Gemba Lens** is a Lean workplace toolkit that runs **100% in the browser**: OpenCV.js (OpenCV compiled to WebAssembly) for computer vision, IndexedDB for storage, and Netlify as a static host. There is no server and no uploads.

- **Tool A, 5S Snap:** standard photo + named zones → audit photos aligned (ORB + homography, manual 4-corner fallback) → lighting-normalized diff → each zone **OK / missing / out of place** → 5S Snap score.
- **Tool B, Spaghetti Diagram:** overhead video or webcam → background subtraction → person centroid per frame → path + heatmap → feet via two-point calibration. **Only path points are stored.**
- **Kaizen Report:** before vs. after (5S score, walking distance) per work area.

These docs are the shared context for the agent team that will build the app. Each file ends with its sources.

| # | File | Read it if you are building… |
|---|------|------------------------------|
| 01 | [Lean background: 5S, spaghetti diagrams, 8 wastes (TIMWOODS)](01-lean-background.md) | UI wording, scoring, Kaizen Report KPIs |
| 02 | [OpenCV.js: which build, whitelist check, loading and readiness](02-opencvjs-setup-and-loading.md) | the OpenCV loader, the build pipeline |
| 03 | [Tool A: 5S Snap pipeline](03-5s-snap-pipeline.md) | alignment, normalization, diffing, zone classification |
| 04 | [Tool B: Spaghetti Diagram pipeline](04-spaghetti-diagram-pipeline.md) | frame pump, MOG2 tracking, calibration, heatmap, privacy |
| 05 | [WebAssembly speed, `cv.Mat` memory rules, Web Workers](05-webassembly-memory-and-workers.md) | **any OpenCV code** (mandatory rules), the worker/RPC layer |
| 06 | [IndexedDB data model, versions, transactions, storage limits](06-indexeddb-data-model.md) | persistence, migrations, export/import |
| 07 | [Netlify deployment, MIME/caching headers, webcam on HTTPS](07-netlify-deployment-and-webcam.md) | deploy config, `_headers`, camera access |
| 08 | [Why it hangs and how to fix it in Chrome DevTools](08-troubleshooting-hangs-devtools.md) | error handling, Diagnostics page, user help text |
| — | [Expert roster and skills matrix](expert-roster.md) | team structure |
| — | [Agent brains: models, names, personalities](agent-brains.md) | choosing or changing an agent's model |
| — | [UX flows, screens and states](design/ux/flows.md) (Wren) | screens, states, copy, accessibility |
| — | [Visual spec](design/visual/spec.md) (Sable) + `public/css/tokens.css` | styling |
| — | [Lean wording, scoring and Kaizen metrics](lean/wording-and-metrics.md) (Kai) | UI wording, report rules |
| — | [Privacy rules and release audit](privacy.md) (Juno) | release gates PRIV-01..08 |
| — | [Hand-off log of the v1 build](handoff-log.md) (Mira) | who did what, and every hand-off |

## Key findings (the things most likely to bite)

1. **Every function in the brief exists in OpenCV.js 4.13.0.** This was verified against `platforms/js/opencv_js.config.py` at the `4.13.0` tag: `cvtColor`, `createCLAHE`/`CLAHE`, `GaussianBlur`, `ORB`, `BFMatcher` + `knnMatch`, `findHomography`, `warpPerspective`, `getPerspectiveTransform`, `absdiff`, `threshold`, `morphologyEx`, `findContours`, `moments`, `BackgroundSubtractorMOG2`, plus `matchTemplate`, `applyColorMap`, and `findTransformECC`. Not available: `estimateAffinePartial2D` and the generic `Tracker` API. (Doc 02)
2. **`cv.imread` / `cv.imshow` / `cv.VideoCapture` need the DOM, so they can't be used in a Web Worker.** Use `ImageBitmap` → `OffscreenCanvas` → `ImageData` → `cv.matFromImageData` instead. (Docs 02, 04, 05)
3. **`await cv` can hang forever.** In 4.x builds, `cv` is a non-Promise *thenable* whose `then` returns itself. Use the provided loader, which never resolves a promise with the module. (Doc 02 §3)
4. **The prebuilt `opencv.js` is ~10.9 MB (measured), over Netlify's "files over 10 MB are not well-supported" limit.** Per D4, split the prebuilt file into `opencv.js` (~225 KB) + `opencv.wasm` (≈ 8.0 MB, ≈ 2.5 MB gzipped), served from a versioned path with `Cache-Control: immutable` and `Content-Type: application/wasm`. (Docs 02 §2.4, 07)
5. **Every `cv.Mat` must be `.delete()`d.** The Wasm heap starts at 128 MiB and is capped at 1 GiB. One leaked 640×480 RGBA Mat per frame at 10 fps hits the cap in ~85 s. Pre-allocate per session, and use `try/finally` or a scope helper. (Doc 05)
6. **All OpenCV runs in a classic Web Worker** with RPC timeouts. `worker.terminate()` is the universal recovery path, because it also frees the whole Wasm heap. (Docs 05, 08)
7. **IndexedDB:** images go in a separate `images` store, and every record is indexed by `[workAreaId, createdAt]`. Never `await` non-IDB work inside a transaction. Always handle `versionchange` and `blocked`. Request `navigator.storage.persist()`. Provide Export/Import (Safari can wipe data after 7 days without interaction). (Doc 06)
8. **Webcam needs a secure context.** Netlify's HTTPS covers production, and `localhost` covers dev. Stop tracks when done. Only path points are persisted. (Docs 04, 07)
9. **Be honest about Lean scope.** The camera measures *Set in Order / Standardize* compliance and walking distance (**motion** waste). It does not measure a full 5-pillar 5S audit. (Doc 01)

## Open decisions for the team

- ~~Custom build vs. split prebuilt build~~ → **Decided D4: split prebuilt.**
- ~~Spaghetti backdrop~~ → **Decided D5: blank feet grid.**
- ~~Two-point vs. 4-point calibration~~ → **Decided D6: two-point for v1.**
- **File ownership addition (2026-11-30):** `public/samples/**` (sample photos/videos + `samples.json` ground truth) and its generator `tests/fixtures/make-samples.py` are owned by qa-test-engineer.
- *Still open:* default thresholds (`T_ok`, `T_match`, min contour area, MOG2 history/varThreshold) are starting values. v1 tuned them on synthetic samples only (5S: `tOk` 0.12, `tMatch` 0.6, Otsu clamped 25–45; tracking: MOG2 500/16, learning rate 0.002 after a 10-frame warm-up, smoothing 3, dead-band 0.25 ft). Collect a small test set of real audits and clips to tune them.

## Primary sources consulted

- OpenCV.js tutorials 4.13.0: [root](https://docs.opencv.org/4.13.0/d5/d10/tutorial_js_root.html), [Using OpenCV.js](https://docs.opencv.org/4.13.0/d0/d84/tutorial_js_usage.html), [Image Processing](https://docs.opencv.org/4.13.0/d2/df0/tutorial_js_table_of_contents_imgproc.html), [Contours](https://docs.opencv.org/4.13.0/d0/d43/tutorial_js_table_of_contents_contours.html), [Geometric Transformations](https://docs.opencv.org/4.13.0/dd/d52/tutorial_js_geometric_transformations.html), [Videos](https://docs.opencv.org/4.13.0/dd/d00/tutorial_js_video_display.html), [Background Subtraction](https://docs.opencv.org/4.13.0/de/df4/tutorial_js_bg_subtraction.html), [Build OpenCV.js](https://docs.opencv.org/4.13.0/d4/da1/tutorial_js_setup.html). Feature detection/matching is not covered by a JS tutorial in 4.13.0, so the API was confirmed from the [JS whitelist](https://github.com/opencv/opencv/blob/4.13.0/platforms/js/opencv_js.config.py) and the [feature-matching + homography tutorial](https://docs.opencv.org/5.0/py_tutorials/py_features/py_feature_homography/py_feature_homography.html).
- [webassembly.org](https://webassembly.org/), [MDN WebAssembly concepts](https://developer.mozilla.org/en-US/docs/WebAssembly/Guides/Concepts)
- [MDN IndexedDB API](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API), [Using IndexedDB](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB), [Storage quotas and eviction](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria)
- [Chrome DevTools: View and change IndexedDB data](https://developer.chrome.com/docs/devtools/storage/indexeddb)
- [MDN Using Web Workers](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API/Using_web_workers), [MDN getUserMedia](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia)
- [Netlify custom headers](https://docs.netlify.com/manage/routing/headers/), [caching overview](https://docs.netlify.com/build/caching/caching-overview/), [large files](https://docs.netlify.com/build/configure-builds/troubleshooting-tips/#large-files-or-sites)
- Lean: [LEI 5S](https://www.lean.org/lexicon-terms/five-s/), [LEI Spaghetti Chart](https://www.lean.org/lexicon-terms/spaghetti-chart/), [LEI Muda](https://www.lean.org/lexicon-terms/muda-mura-muri/), [ASQ 5S](https://asq.org/quality-resources/five-s-tutorial), [EPA 5S](https://www.epa.gov/sustainability/lean-thinking-and-methods-5s), [Lean Construction Institute 8 Wastes](https://leanconstruction.org/lean-topics/8-wastes-of-lean/)

## Method notes

Research date: 2026-11-30. Official pages were read directly. File sizes, the embedded-Wasm layout, the heap limits, and the thenable `cv` behavior were **measured or inspected** from the `@techstark/opencv-js@4.12.0-release.1` npm build, because the 4.13.0 binary could not be downloaded from the research environment. The whitelist and build flags were checked in OpenCV's source at the `4.13.0` tag. **Re-measure sizes once the team builds its own 4.13.0 artifacts.**
