---
name: cv-validation-fixtures
description: 'Validate Gemba Lens CV accuracy with golden fixtures: 5S audit photo sets and synthetic overhead walking clips with known distances; threshold tuning reports.'
when_to_use: Use when building test fixtures, measuring CV accuracy, or tuning thresholds.
user-invocable: false
metadata:
  skill-id: S32
  owner: qa-test-engineer
  shared-with:
  - opencvjs-expert
  - lean-ci-expert
  source: docs/expert-roster.md
---

# CV validation and fixtures

- **5S set** (`tests/fixtures/5s/<scene>/`): standard + audits with known truth per zone (ok/missing/misplaced) under lighting variants (daylight, warm LED, flash, ±1 EV), viewpoints (±15°, ±20% scale), and occlusion. Truth lives in `truth.json`.
- **Spaghetti set:** synthetic clips rendered from a known path (blob on a textured floor; known ft/px) and a few real clips with tape-measured routes. Truth: the path polyline + distance.
- Metrics: zone accuracy and confusion matrix. Alignment success rate (auto vs. manual needed). Distance error % (target ≤ 5% synthetic, ≤ 10% real). Heap growth = 0 after warm-up.
- Tuning: sweep `tOk`, `tMatch`, Otsu floor, minArea, MOG2 params, and publish a short report in `tests/reports/`. The orchestrator turns new defaults into a decision.
- Fixtures contain **no people's faces**: use mannequins/blobs or blur before committing.
