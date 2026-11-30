---
name: kaizen-reporting
description: 'Kaizen before/after reporting for Gemba Lens: KPI definitions, honest claims and report narrative.'
when_to_use: Use when building or reviewing the Kaizen Report, defining metrics, or writing improvement claims.
user-invocable: false
metadata:
  skill-id: S21
  owner: lean-ci-expert
  shared-with:
  - orchestrator
  - ux-designer-apple-hig
  - ui-designer-apple-liquid-glass
  source: docs/expert-roster.md
---

# Kaizen reporting (docs/01 §6)

KPIs:
- 5S Snap score % (before/after), with zone counts ok/missing/misplaced, and the zones that changed.
- Walking distance per cycle (ft) before/after, `Δft`, `Δ%`. Optional: miles saved per year = `Δft × cycles/day × days/yr ÷ 5280`, shown only if the user enters cycles/day and days/yr.
- Cycle time (s) if the clip covers exactly one cycle.

Rules:
- Compare like with like: same work area, same standard, same calibration method. Warn otherwise.
- Show the method caveats (alignment method, calibration validity) next to each number.
- Metrics are snapshotted into the report record, so later edits don't change a past report.
- Narrative: problem → change made (free text) → result → next step (Sustain).
