# Gemba Lens: Expert Roster (Agent Team) and Skills Matrix

> **Scope set by the project decisions (README D1–D6):** a browser-only static site on Netlify. OpenCV.js runs as WebAssembly in a Web Worker, and IndexedDB is the only data store. No servers, no API keys, no third-party runtime calls. The roster is therefore sized for a **browser-only** app. There is no backend, database-server, cloud-infra, or ML-training role (see §5).

> **Implementation:** each agent is a Claude Code project subagent in `.claude/agents/<agent-id>.md`. Each skill S01–S37 is a project skill in `.claude/skills/<skill-name>/SKILL.md` (its `metadata.skill-id` gives the S-number). Agents preload their owned and shared skills via `skills:`. This document is the source of truth, and `tools/validate-team.py` checks the files against it.

## 1. Roster: 12 agents

**Bold** = required by the project lead. Models and personalities: [`agent-brains.md`](agent-brains.md). The other four are the minimum extra roles a browser-only app of this kind needs to be designed, built, tested, and deployed.

| # | Agent ID | Name | One-line job description |
|---|----------|---------|--------------------------|
| A1 | **`orchestrator`** | **Mira** | **Runs the team.** Turns the brief and decisions into a phased plan, assigns work to agents, enforces handoff contracts and quality gates, resolves conflicts, keeps the decision log, and signs off each release. |
| A2 | **`meta-agent`** | **Quill** | **Builds and improves the agents themselves.** Writes and tunes each agent's prompt, skill files, and handoff templates, runs evals on agent output, and retires or adds roles when the work changes. |
| A3 | **`opencvjs-expert`** | **Otto** | **Owns all computer vision.** Implements the 5S Snap pipeline (normalize → ORB/homography or 4-corner → diff → zones → score) and the Spaghetti pipeline (MOG2 → centroid → path → heatmap → feet) in OpenCV.js with leak-free `cv.Mat` handling. |
| A4 | **`wasm-expert`** | **Tess** | **Owns the WebAssembly runtime and the worker.** Vendors and splits the prebuilt OpenCV.js (`opencv.js` + `opencv.wasm`), writes the safe loader, the classic Web Worker, the RPC protocol with timeouts, back-pressure, heap monitoring, and the restart/recovery path. |
| A5 | **`indexeddb-expert`** | **Dana** | **Owns the work-area library on the device.** Designs the IndexedDB schema, versioned migrations, atomic transactions, quota/persistence handling, cascade deletes, and Export/Import. |
| A6 | **`lean-ci-expert`** | **Kai** | **Owns Lean correctness.** Is the authority on 5S, spaghetti diagrams, the 8 wastes (TIMWOODS, especially motion), and kaizen practice. Defines the scoring and Kaizen Report metrics, the vocabulary, and the acceptance scenarios, and keeps the claims honest. |
| A7 | **`ui-designer-apple-liquid-glass`** | **Sable** | **Owns the visual design.** Creates an Apple-style Liquid Glass look (materials, depth, color, typography, iconography, motion) as design tokens and component specs that render well over photos, overlays, and the feet grid. |
| A8 | **`ux-designer-apple-hig`** | **Wren** | **Owns the experience.** Designs flows, information architecture, and interactions per Apple's Human Interface Guidelines: zone drawing, 4-corner fallback, two-point calibration, camera permission, errors and recovery, accessibility, and plain-language copy for shop-floor users. |
| A9 | `frontend-web-engineer` | **Rio** | **Builds the app shell and every screen** in standards-based HTML/CSS/JS. Covers Canvas editors (zones, corners, calibration), media capture (webcam, video seek-stepping, frame pump to the worker), rendering of overlays and heatmaps, the service worker, and wiring to IndexedDB and the worker. |
| A10 | `qa-test-engineer` | **Vera** | **Proves it works.** Builds the test strategy and automation: unit tests, Playwright browser tests (Chromium/WebKit/Firefox), golden-image CV fixtures, memory-leak and performance tests, accessibility checks, and the DevTools troubleshooting runbook verification. |
| A11 | `netlify-release-engineer` | **Bo** | **Ships it as a static site.** Owns the repo layout, the `public/` publish dir, `_headers` (MIME, immutable caching, CSP, Permissions-Policy) and `netlify.toml`, deploy previews, CI checks on pull requests, post-deploy header verification, and rollback. |
| A12 | `privacy-security-reviewer` | **Juno** | **Guards privacy by design and web security.** Verifies that no video, frames, or faces are ever stored or sent, the camera is released, there are no third-party requests, the CSP is tight, and the user-facing privacy statements are accurate. Gives a go/no-go at each release. |

### Why each non-required role exists (browser-only justification)
- **A9 Front-end engineer:** someone has to build the actual pages, Canvas editors, and media capture. The CV, Wasm, and DB experts deliver engines, not screens.
- **A10 QA:** CV thresholds and memory leaks fail silently. Only systematic browser tests with fixtures catch them before users do.
- **A11 Netlify release:** the 10 MB file guidance, the `application/wasm` MIME type, immutable caching, and the CSP are real deployment risks, even for a static site.
- **A12 Privacy/security:** "only path points are stored" is a product promise about filming people at work. It needs an independent check, not self-certification.

## 2. Skills catalog: who has each skill and who shares it

Legend: **★ = owner** (accountable, final say); **●** = shares the skill (works with it daily, reviews others' work in it).

Agent short names: **ORC** orchestrator · **META** meta-agent · **CV** opencvjs-expert · **WASM** wasm-expert · **IDB** indexeddb-expert · **LEAN** lean-ci-expert · **SABLE** ui-designer-apple-liquid-glass · **WREN** ux-designer-apple-hig · **FE** frontend-web-engineer · **QA** qa-test-engineer · **REL** netlify-release-engineer · **PRIV** privacy-security-reviewer

### 2.1 Leadership and team-building skills
| ID | Skill | What it covers | Owner ★ | Shared with ● |
|----|-------|----------------|---------|---------------|
| S01 | Project planning and orchestration | Phase plans, work breakdown, dependencies, critical path, quality gates, release sign-off | ORC | META |
| S02 | Decision and requirement management | Keeping README D1–D6 current, change control, resolving cross-agent conflicts, traceability from requirement to test | ORC | LEAN, QA |
| S03 | Agent design and evaluation | Agent prompts, skill files, handoff contracts and templates, eval suites for agent output, roster changes | META | ORC |
| S04 | Technical writing | Docs, ADRs, in-app help, release notes, report wording | META | ORC, LEAN, WREN, QA |
| S05 | Gemba Lens domain fluency | Knows the brief, `docs/01–08`, and the decisions. A baseline for every agent. | ORC | **all agents** |

### 2.2 Computer vision and runtime skills
| ID | Skill | What it covers | Owner ★ | Shared with ● |
|----|-------|----------------|---------|---------------|
| S06 | OpenCV.js API fluency | `cv.Mat` types, `MatVector`/`KeyPointVector`/`DMatchVectorVector`, `matFromImageData`/`matFromArray`, which helpers need the DOM (doc 02) | CV | WASM, QA |
| S07 | Image alignment | ORB, BFMatcher (Hamming) + `knnMatch` + ratio test, `findHomography` (RANSAC) + sanity checks, `getPerspectiveTransform` fallback, `warpPerspective` + valid mask | CV | QA |
| S08 | Color and lighting normalization | White-reference-card gains, gray-world, Lab + CLAHE on L | CV | QA, SABLE (color fidelity of displayed photos) |
| S09 | Change detection and classification | `absdiff`, threshold (Otsu with floor), morphology, contours, zone masks, `matchTemplate` for missing vs. out of place, scoring | CV | LEAN (rules and score meaning), QA |
| S10 | Motion tracking | MOG2 (+ shadow handling and warm-up), blob selection, `moments` centroids, gating, smoothing, heatmap accumulation | CV | QA |
| S11 | Measurement and calibration math | Two-point px→ft scale, path length with dead-band, raw vs. clean stats, error/uncertainty statements | CV | LEAN, QA, WREN (how calibration is explained) |
| S12 | Wasm memory discipline | `.delete()` rules, pre-allocation, scope helpers, detached-view hazards, leak arithmetic (doc 05) | WASM | CV, QA |
| S13 | WebAssembly / Emscripten runtime | Prebuilt split recipe (D4), `locateFile`/`scriptDirectory`, streaming compile, the thenable-`cv` trap, heap 128 MiB → 1 GiB | WASM | CV, REL |
| S14 | Web Workers and concurrency | Classic worker + `importScripts`, RPC with ids and timeouts, transferables (`ImageBitmap`), `OffscreenCanvas`, back-pressure, terminate/restart | WASM | CV, FE, QA |
| S15 | Performance profiling | DevTools Performance/Memory, the per-step budgets in doc 05 §5, working-resolution choices | WASM | CV, FE, QA |

### 2.3 Data skills
| ID | Skill | What it covers | Owner ★ | Shared with ● |
|----|-------|----------------|---------|---------------|
| S16 | IndexedDB schema and migrations | Stores/indexes (doc 06), `onupgradeneeded` version switch, `versionchange`/`blocked`/`VersionError` handling | IDB | FE, QA |
| S17 | Transactions and data integrity | Compute-then-write, atomic multi-store writes, cascade deletes, snapshotted report metrics | IDB | FE, QA |
| S18 | Storage quota, persistence, and portability | `navigator.storage.persist()` / `estimate()`, `QuotaExceededError`, Safari 7-day eviction, Export/Import format | IDB | PRIV, WREN, QA |

### 2.4 Lean domain skills
| ID | Skill | What it covers | Owner ★ | Shared with ● |
|----|-------|----------------|---------|---------------|
| S19 | 5S practice and auditing | Sort / Set in Order / Shine / Standardize / Sustain, visual standards, what a photo can and cannot prove | LEAN | WREN, CV (zone semantics) |
| S20 | Spaghetti diagrams and motion waste | Spaghetti chart practice, TIMWOODS (motion vs. transportation), walking-distance studies | LEAN | WREN, CV |
| S21 | Kaizen measurement and reporting | Before/after design, KPI definitions (score, ft/cycle, Δ%, miles/year), honest claims, report narrative | LEAN | ORC, WREN, SABLE (report layout) |

### 2.5 Design skills
| ID | Skill | What it covers | Owner ★ | Shared with ● |
|----|-------|----------------|---------|---------------|
| S22 | Apple HIG interaction design and IA | Navigation (library → work area → tool), sheets, toolbars, direct manipulation on Canvas (zones, 4 corners, 2 calibration points), touch targets ≥ 44 pt, empty/error states | WREN | SABLE, FE |
| S23 | Liquid Glass visual design | Translucent materials over content, depth and layering, vibrancy, SF-style type scale, icon style, motion, light/dark, design tokens (CSS custom properties) | SABLE | WREN, FE |
| S24 | Data visualization | Zone status overlays (OK/missing/out of place), path + heatmap on the feet grid, before/after charts, legible color scales | SABLE | WREN, CV (heatmap rendering), LEAN |
| S25 | UX writing | Plain-language labels, Lean terms used correctly, error/recovery text, privacy notice ("only a line of dots") | WREN | LEAN, PRIV, META |
| S26 | Accessibility | WCAG 2.2 AA, VoiceOver/keyboard paths for Canvas tools, contrast **on glass**, reduced motion, reduced transparency, color-blind-safe statuses | WREN | SABLE, FE, QA |

### 2.6 Engineering, test, and release skills
| ID | Skill | What it covers | Owner ★ | Shared with ● |
|----|-------|----------------|---------|---------------|
| S27 | Modern web front-end | Semantic HTML, CSS (tokens, `backdrop-filter`, container queries), vanilla ES modules or a light framework, routing, state | FE | SABLE (CSS fidelity), QA |
| S28 | Canvas 2D and image I/O | `createImageBitmap` with EXIF orientation, downscaling, `convertToBlob` JPEG, hit-testing for editors, overlay compositing | FE | CV, SABLE |
| S29 | Media capture | `getUserMedia` constraints and errors, secure-context rules, `requestVideoFrameCallback`, deterministic seek-stepping for uploads, `track.stop()` | FE | WASM, PRIV, WREN (permission flow) |
| S30 | Offline / service worker | Precache of the shell + versioned vendor files, cache versioning, update prompt | FE | REL, IDB |
| S31 | Test automation | Vitest unit tests, Playwright browser tests in Chromium/WebKit/Firefox, fake camera streams, CI integration | QA | FE, WASM, IDB, CV |
| S32 | CV validation and fixtures | Golden-image audits (lighting changes, moved/missing items), synthetic overhead clips with known path length, threshold tuning reports | QA | CV, LEAN |
| S33 | Troubleshooting and recovery | The doc 08 failure modes, the Diagnostics page, DevTools runbook (Application → IndexedDB / Storage → Clear site data) | QA | WASM, IDB, WREN, FE |
| S34 | Netlify static hosting | `public/` layout, `_headers` (`application/wasm`, `immutable`, CSP with `'wasm-unsafe-eval'`, Permissions-Policy), `netlify.toml`, deploy previews, `curl -I` checks, rollback | REL | WASM, PRIV |
| S35 | Git/GitHub workflow | Branches, PRs, reviews, CI status gates, vendoring large files under 10 MB | REL | ORC, all engineering agents (CV, WASM, IDB, FE, QA) |
| S36 | Privacy by design | Data-minimization proof (no Blob fields in `paths`, no MediaRecorder, no frame persistence), consent copy, no third-party requests | PRIV | CV, FE, IDB, WREN |
| S37 | Web security | CSP, Permissions-Policy, `nosniff`, dependency/vendor integrity (SHA-256 of OpenCV files), XSS-safe rendering of user-entered names | PRIV | REL, FE |

## 3. Skills by agent (quick view)

| Agent | Owns ★ | Shares ● |
|-------|--------|----------|
| A1 ORC (orchestrator) | S01, S02, S05 | S03, S04, S21, S35 |
| A2 META (meta-agent) | S03, S04 | S01, S05, S25 |
| A3 CV (opencvjs-expert) | S06, S07, S08, S09, S10, S11 | S05, S12, S13, S14, S15, S19, S20, S24, S28, S31, S32, S35, S36 |
| A4 WASM (wasm-expert) | S12, S13, S14, S15 | S05, S06, S29, S31, S33, S34, S35 |
| A5 IDB (indexeddb-expert) | S16, S17, S18 | S05, S30, S31, S33, S35, S36 |
| A6 LEAN (lean-ci-expert) | S19, S20, S21 | S02, S04, S05, S09, S11, S24, S25, S32 |
| A7 SABLE (ui-designer-apple-liquid-glass) | S23, S24 | S05, S08, S21, S22, S26, S27, S28 |
| A8 WREN (ux-designer-apple-hig) | S22, S25, S26 | S04, S05, S11, S18, S19, S20, S21, S23, S24, S29, S33, S36 |
| A9 FE (frontend-web-engineer) | S27, S28, S29, S30 | S05, S14, S15, S16, S17, S22, S23, S26, S31, S33, S35, S36, S37 |
| A10 QA (qa-test-engineer) | S31, S32, S33 | S02, S04, S05, S06, S07, S08, S09, S10, S11, S12, S14, S15, S16, S17, S18, S26, S27, S35 |
| A11 REL (netlify-release-engineer) | S34, S35 | S05, S13, S30, S37 |
| A12 PRIV (privacy-security-reviewer) | S36, S37 | S05, S18, S25, S29, S34 |

The most-shared skills are S05 (all 12 agents), S35 Git/GitHub (7 agents), and S04 technical writing, S31 test automation, S33 troubleshooting and S36 privacy by design (5 agents each). Every skill has **exactly one owner**, so there is always one agent with the final say.

## 4. Who leads each phase (design → build → test → deploy)

| Phase | Lead | Core contributors | Exit gate (orchestrator checks) |
|-------|------|-------------------|--------------------------------|
| 0. Team setup | META | ORC | Agent prompts, skill files, and handoff templates exist for A1–A12 |
| 1. Design | WREN (flows), SABLE (visuals) | LEAN, CV (feasibility), PRIV (privacy UX), IDB (data shown) | Flows + tokens + component specs approved. Lean wording approved by LEAN. |
| 2. Foundations | WASM, IDB, REL | FE, QA | Split OpenCV vendored with SHA-256, worker + RPC + loader live, DB v1 schema, `_headers` on a deploy preview |
| 3. Build | CV (engines), FE (screens) | WASM, IDB, SABLE, WREN | 5S Snap, Spaghetti, Library, and Kaizen Report work end to end on the preview |
| 4. Test | QA | CV, LEAN (acceptance), WREN (usability/a11y), PRIV | Golden fixtures pass, no heap growth in 10-min video soak, a11y AA, privacy audit passes |
| 5. Deploy | REL | PRIV (go/no-go), ORC (sign-off) | Production headers verified, rollback tested, release notes published |

## 5. Roles deliberately **not** on the team (and why)

| Not needed | Reason |
|------------|--------|
| Backend / API engineer, serverless functions | D1: no servers, no functions, no API keys |
| Database administrator / cloud DB | IndexedDB on the device is the only store (D3) |
| DevOps / Kubernetes / cloud infrastructure | Netlify static hosting; REL covers it |
| ML / model-training engineer | Classical OpenCV algorithms only; no models to train |
| Auth / identity engineer | No accounts. Data never leaves the device. |
| Native iOS/Android developers | Web app; Apple style is achieved with web tech (SABLE/WREN/FE) |
| Separate custom OpenCV build engineer | D4: prebuilt split, no emsdk build |

If scope changes (for example, cloud sync or team sharing), META proposes new roles and ORC records the decision in README first.
