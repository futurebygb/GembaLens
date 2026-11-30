---
name: decision-management
description: Keep the Gemba Lens decision log (README D1–D6 and later), control changes, and trace requirements to tests.
when_to_use: Use when a request conflicts with a recorded decision, a new decision is needed, or acceptance criteria must be traced to tests.
user-invocable: false
metadata:
  skill-id: S02
  owner: orchestrator
  shared-with:
  - lean-ci-expert
  - qa-test-engineer
  source: docs/expert-roster.md
---

# Decision management

- Binding decisions live at the top of `docs/README.md` (table D1, D2, …). They override every other doc.
- Current: D1 browser-only static Netlify site, no servers/keys/third-party calls · D2 OpenCV.js as Wasm in a classic Web Worker · D3 IndexedDB library · D4 prebuilt OpenCV.js split into `opencv.js` + `opencv.wasm` under `public/vendor/opencv/<version>/` (no emsdk build) · D5 blank feet-grid backdrop · D6 two-point calibration in v1.
- New decision: add a row `Dn | decision | notes/supersedes`, date it, and update any doc that now conflicts (mark the old text "superseded by Dn").
- Never let an agent silently deviate. An expert that disagrees returns `BLOCKED` with a proposal, and the orchestrator decides (or asks the user).
- Traceability: every acceptance criterion gets an ID (e.g. `AC-5S-03`) referenced by at least one test in `tests/`. qa-test-engineer reports coverage per AC.
