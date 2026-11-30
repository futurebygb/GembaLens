# Gemba Lens

A Lean workplace toolkit that runs **100% in your browser**. Nothing is uploaded: OpenCV.js (WebAssembly) does the computer vision in a background worker, and IndexedDB keeps your library on your device.

- **5S Snap:** take a standard photo and draw a zone around each item. Later audit photos are lined up with the standard automatically (or by hand from 4 landmarks), and each zone comes back **OK**, **Missing** or **Out of place**, with a **5S Snap score**.
- **Spaghetti Diagram:** upload an overhead video (or use a live camera) and click two floor marks a known distance apart (two-point calibration). You get the walking path and a heatmap on a blank grid in feet, plus the **walking distance**. Only the path points are stored, never video.
- **Kaizen Report:** before vs. after for a work area: 5S Snap score (points), walking distance (ft and %), and optionally miles per year. It prints cleanly.
- **Library:** work areas, standards, audits, paths and reports survive reloads. **Export** / **Import** a backup file, and **Reset app data**.
- **How it works** (`/how-it-works.html`) explains OpenCV.js, WebAssembly and IndexedDB in plain words. **Resources** (`/resources.html`) lists every link the project relies on, including the [GitHub repo](https://github.com/futurebygb/GembaLens) and the [guide](https://cvfinal-doc-scanner.netlify.app/guide/).

Binding decisions D1–D7 are in [`docs/README.md`](docs/README.md).

## Try it without a camera
Sample files live in `public/samples/` and each tool screen has buttons for them:

| File | What it is |
|---|---|
| `5s-standard.jpg` + `5s-sample-zones.json` | A shadow board with 5 tools: the standard and its zones |
| `5s-audit.jpg` | Same board, camera moved, dimmer and warmer light. **Wrench missing, Tape measure moved to the shelf** (expected 5S Snap score 60%) |
| `5s-audit-after.jpg` | After the kaizen: every tool home, different camera and light (expected 100%) |
| `walk-overhead.webm` / `.mp4` | Synthetic overhead clip (no real people): empty floor for 1.5 s, then one figure walks Machine → Tool crib → Machine → Bench → Machine. True route **70.96 ft**. Tape crosses 10 ft apart for calibration |
| `walk-overhead-after.webm` / `.mp4` | Same cycle after the crib and bench moved to the machine. True route **22.98 ft** |
| `samples.json` | Ground truth used by the tests |

Walkthrough: create a work area → **Set the standard** → *Use sample photo* → *Use sample zones* → Save → **Run 5S audit** → *Sample audit photo: before* → Save. Then **Record walking path** → *Sample video: before* → *Use the sample's tape marks (10 ft)* → Done → Save. Repeat with the "after" samples, then open **New Kaizen Report**.

Regenerate the samples (needs Python with Pillow + NumPy, and ffmpeg with libvpx/libx264): `npm run samples`.

## Run locally
```bash
npm install          # dev tools only (Playwright Test, axe-core); the app has no runtime dependencies
npm start            # http://localhost:4173 — serves public/ with the same headers as Netlify (public/_headers)
```
`http://localhost` is a secure context, so the live camera works locally too. Any static server works, but it must serve `.wasm` as `application/wasm` and support HTTP Range requests (needed to seek in videos).

## Test
```bash
npm test             # = npm run test:unit (node:test) + npm run test:e2e (Playwright, Chromium)
```
Results on 2026-11-30 (this container, headless Chromium from Playwright 1.63.0):

| Check | Result |
|---|---|
| Unit tests (headers lint, file sizes + SHA-256, privacy audit, Kaizen metrics, path math, DB privacy guard) | **26 / 26 pass** |
| Browser tests (5S, Spaghetti, memory, persistence, DB upgrade, camera, report, headers, help pages, a11y) | **21 / 21 pass**, 0 flaky, 72 s |
| 5S Snap with the samples | Hammer, Screwdriver and Pliers OK · Wrench **Missing** · Tape measure **Out of place** (found at exactly the moved offset −40, +470 px) · **60%**, 922 of 1,063 matches agreed · after photo **100%** · manual 4-corner path gives the same result |
| Spaghetti with the samples | before **69.9–70.2 ft** vs 70.96 ft true (−1.5% to −1.1%) · after **22.2 ft** vs 22.98 ft (−3.5%) · Kaizen Report −68.4% (truth −67.6%) |
| Video-loop memory check | 5 passes over the clip = **1,185 frames**: Wasm heap stayed at **134,217,728 bytes** (never grew), heap-top probe stayed within 20 KB of its warm-up value, JS heap +11 KB after GC, ~36 ms per frame including seeking |
| Reload persistence | Work area, standard, 2 audits, path, report and 6 images survive `reload()` and show in a second tab; Export → Reset app data → Import restores them |
| IndexedDB robustness | versionchange closes the old tab's connection and shows "Reload this page"; a blocked upgrade is reported; an older app version gets a friendly VersionError |
| Engine recovery | a request that times out terminates and respawns the worker; the next request succeeds |
| OpenCV init | ≈150 ms in the worker (local server) |
| Privacy | No off-origin request in any test (network guard on every test); `paths` records hold numbers only; no images from video; camera tracks `ended` after Stop and after leaving the screen; camera asked only after "Use camera" + "Continue" |
| Accessibility | axe-core WCAG 2.0/2.1/2.2 A+AA: **0 violations** on every screen in light and dark |

## Deploy to Netlify
The site is static: no build step, no functions, no environment variables, no API keys (D1).

1. In Netlify: **Add new site → Import an existing project → GitHub → `futurebygb/GembaLens`**, branch `main`.
2. Netlify reads `netlify.toml`: **publish directory `public`**, **build command empty**. Leave both as they are.
3. Deploy. Every file is under 10 MB (largest: `opencv.wasm`, 8.05 MB; whole site 9.2 MB).
4. Verify the headers on the deploy URL:
   ```bash
   curl -sI https://<your-site>.netlify.app/vendor/opencv/4.13.0/opencv.wasm | grep -iE 'content-type|cache-control'
   #   content-type: application/wasm
   #   cache-control: public, max-age=31536000, immutable
   curl -sI https://<your-site>.netlify.app/ | grep -iE 'content-security-policy|permissions-policy'
   curl -sI https://<your-site>.netlify.app/js/worker/cv-worker.js | grep -i content-security-policy   # the only policy with 'unsafe-eval' (D7)
   ```
5. Open the site, check that the "Engine ready" chip turns green, and run the sample walkthrough. DevTools → Network should show only your own origin.
6. **Rollback:** Netlify → Deploys → pick the previous deploy → **Publish deploy**.

Alternative without Git: `npx netlify-cli deploy --dir=public --prod`.

Caching: `/vendor/opencv/4.13.0/*` is immutable for a year, so a new OpenCV version must go in a new versioned folder (`tools/split-opencv.py`, see `public/vendor/opencv/4.13.0/SOURCE.md`). App files always revalidate.

## Project layout
```
public/                      the whole site (Netlify publish dir)
  index.html, how-it-works.html, resources.html, _headers, favicon.svg
  css/tokens.css (design tokens) · css/app.css
  js/app.js (router) · js/ui/* (screens, editors, charts, frame pump, Kaizen metrics)
  js/worker/* (classic CV worker, loader, RPC client, PROTOCOL.md)
  js/cv/* (5S engine, tracking engine, path math, Mat scope helper)
  js/db/* (IndexedDB v1, export/import, API.md)
  vendor/opencv/4.13.0/ (opencv.js + opencv.wasm, split per D4, SOURCE.md with SHA-256)
  samples/ (sample photos, videos, ground truth)
tests/unit, tests/e2e, tests/server/serve.mjs, tests/fixtures/make-samples.py
tools/split-opencv.py · netlify.toml · .github/workflows/ci.yml
docs/ (research, decisions D1–D7, design, Lean rules, privacy, hand-off log)
```

## Who did what (expert summary)
The team and its roles are defined in `.claude/agents/` and [`docs/expert-roster.md`](docs/expert-roster.md). **Honesty note:** in this build session the orchestrator could not spawn subagents (no `Agent` tool was available), so Mira carried out each expert's task in that expert's role, using their agent file, skills and knowledge folder, and editing only their owned paths. The peer reviews were role-based reviews backed by automated tests. The full log is in [`docs/handoff-log.md`](docs/handoff-log.md).

| Expert | What they delivered |
|---|---|
| **Mira** (orchestrator) | Plan and waves, routing of every hand-off, decision **D7** (CSP split), the `public/samples/**` ownership note, gates, README, hand-off log |
| **Wren** (UX, Apple HIG) | Flows, routes, state inventory (loading OpenCV / working / done / error with a way forward), camera and calibration interactions, copy (`docs/design/ux/flows.md`); a11y review |
| **Sable** (visual, Liquid Glass) | Tokens (light/dark, glass for controls only, status color + icon + text, heatmap ramp, feet grid) and component spec (`public/css/tokens.css`, `docs/design/visual/spec.md`) |
| **Kai** (Lean/CI) | "5S Snap score" wording and limits, walking distance = motion waste, Kaizen rules (points vs %, per clip, like-for-like warnings, miles/yr only with user volumes) (`docs/lean/`); wording and metrics review |
| **Juno** (privacy/security) | PRIV-01..08 (`docs/privacy.md`), CSP review that led to D7, release audit → **GO** |
| **Tess** (WebAssembly) | Official OpenCV 4.13.0 split into `opencv.js` + `opencv.wasm`, `tools/split-opencv.py`, thenable-safe loader, classic worker, RPC with timeouts and terminate-and-respawn, heap probes (`public/js/worker/`, `public/vendor/`); memory review of Otto's engines |
| **Otto** (OpenCV.js) | 5S engine (normalize → ORB → homography with sanity checks → diff → zones → score; manual 4-corner path) and tracking engine (MOG2, blob, centroid, heatmap) plus path math (`public/js/cv/`); review of Rio's frame pump |
| **Dana** (IndexedDB) | DB `gembalens` v1 with migrations, blocked/versionchange/VersionError/quota handling, cascade delete, `persist()`, numbers-only guard for paths, Export/Import, Reset app data (`public/js/db/`) |
| **Rio** (frontend) | App shell and every screen: library, standard and zone editor, audit and manual alignment, Spaghetti upload + live camera + calibration, charts, Kaizen Report, Settings, help pages (`public/index.html`, `public/js/ui/`, `public/css/app.css`) |
| **Vera** (QA) | Sample generator and samples, header-aware local server with Range support, 26 unit + 21 Chromium tests (including memory soak, persistence, DB upgrade, camera, a11y) |
| **Bo** (Netlify) | `netlify.toml`, `public/_headers` (wasm MIME, immutable caching, CSPs, Permissions-Policy), CI workflow; header review |

**Hand-offs (all routed through Mira):**
1. Wren, Sable, Kai and Juno → Rio: flows and copy, tokens, approved wording, privacy rules. Juno → Dana: numbers-only paths. Juno → Bo: security headers. Kai → Vera: metric unit tests.
2. Tess → Otto: the RPC contract (`PROTOCOL.md`), which Otto's engines implement.
3. Tess → Bo, via Mira: Embind needs `'unsafe-eval'` → decision **D7** (worker-only CSP), agreed with Juno.
4. Vera → Otto: the ground-truth samples used to tune the engines.
5. Vera → Rio: the video must stay in the DOM, wait for `loadeddata`, and grab frames via a canvas. Vera's own server gained Range support.
6. Tess, Dana and Otto → Rio: worker API, DB API and engine results, used by the screens.
7. Vera → Dana: the PRIV-01 guard missed image-like keys with primitive values → fixed. Vera → Rio: `stats.frames` tripped the stricter guard → renamed.
8. Vera → Otto: the after clip measured −9.9% → MOG2 learning-rate and smoothing fix → −3.5%.
9. Wren → Rio: list semantics (axe) and overlapping zone labels → fixed.
10. Kai, Juno, Tess, Otto and Bo → Mira: reviews clean → Juno GO → release.

## Known limits (v1)
- CV thresholds are tuned on **synthetic** samples only. Real shop-floor photos and clips (glare, rotated tools, look-alike items, several people, angled cameras) need a tuning set. Two-point calibration assumes an overhead camera and a flat floor (D6).
- Tested in Chromium only. Safari and Firefox (WebM/MP4 playback, `requestVideoFrameCallback`, CSP in workers) are untested here. Playwright's Chromium cannot decode H.264, so the MP4 samples are untested in this environment (the app uses WebM wherever the browser supports VP9).
- Live camera tested with Chromium's fake camera only, not a real overhead camera.
- No service worker yet (no offline mode).
- The Netlify deploy itself and the post-deploy header check were not run from this environment (no Netlify credentials).
