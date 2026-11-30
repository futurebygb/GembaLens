---
name: calibration-measurement
description: Two-point pixel-to-feet calibration and walking-distance math with honest uncertainty statements (D6).
when_to_use: Use when implementing calibration, computing path length or time, or wording measurement caveats.
user-invocable: false
metadata:
  skill-id: S11
  owner: opencvjs-expert
  shared-with:
  - lean-ci-expert
  - qa-test-engineer
  - ux-designer-apple-hig
  source: docs/expert-roster.md
---

# Calibration and measurement (docs/04 §6, D6)

- The user taps two **floor** points a known distance apart and enters `feet`. `ftPerPx = feet / hypot(x2-x1, y2-y1)` in **working-resolution** px (the same resolution the tracker uses).
- `distanceFt = Σ hypot(Δx, Δy) × ftPerPx` over the cleaned, dead-banded series. Also keep `rawDistanceFt`, `durationS`, `gaps`, `pointsKept/Rejected`.
- Validity: camera straight down, flat floor, reference line near the walking area. Show a caveat chip on results.
- Input checks: points ≥ 50 px apart; feet 1–200; warn if the reference line lies near the image edge (lens distortion).
- Kaizen deltas: `deltaFt = before − after`; `deltaPct = deltaFt / before`. Optional: `milesPerYear = deltaFt × cyclesPerDay × daysPerYear / 5280`.
- 4-point floor homography is **v2 only** (not in v1).
