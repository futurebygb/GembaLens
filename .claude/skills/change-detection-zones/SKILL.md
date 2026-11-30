---
name: change-detection-zones
description: '5S Snap change detection and zone classification: absdiff, threshold, morphology, contours, OK/missing/out-of-place rules, score.'
when_to_use: Use when implementing or tuning how zones are judged OK, missing or out of place, or how the 5S Snap score is computed.
user-invocable: false
metadata:
  skill-id: S09
  owner: opencvjs-expert
  shared-with:
  - lean-ci-expert
  - qa-test-engineer
  source: docs/expert-roster.md
---

# Change detection and zone classification (docs/03 §5–7)

Pipeline: GaussianBlur 5×5 both → `absdiff` → threshold: Otsu **clamped to [25, 40]** (`thr = min(max(otsu, 25), 40)`; one large change elsewhere can push Otsu to ~72 and hide a missing tool, proven in knowledge/opencvjs-expert/examples/01) → AND `valid` → MORPH_OPEN 5×5 ellipse → MORPH_CLOSE → `findContours(RETR_EXTERNAL)`, keep area > 0.1% of the image.

Per zone (mask via `fillPoly` / rect ROI):
1. `changeRatio = countNonZero(bin ∧ zone) / countNonZero(zone ∧ valid)`.
2. `changeRatio < tOk` (default 0.15, per-zone editable) → **ok**.
3. Else `matchTemplate(TM_CCOEFF_NORMED)` of the standard's zone patch in the zone bbox expanded 1–2×. If best ≥ `tMatch` (default 0.65) **and** offset > 25% of zone size → **misplaced** (store offset). Otherwise → **missing**.
4. Optional clutter: big contours outside all zones → "unexpected item" markers (not scored).

Score = `round(100 × Σ w·[ok] / Σ w)` (weights default 1). Store `{zoneId, status, changeRatio, matchScore, offset}`.
Known limits to surface in the UI: large rotations, look-alike items, glare.
