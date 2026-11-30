---
name: lighting-normalization
description: 'Normalize color and lighting between 5S standard and audit photos: white reference card gains, gray-world fallback, Lab + CLAHE on L.'
when_to_use: Use when audit diffs are polluted by lighting/white-balance changes, or when implementing the normalization step.
user-invocable: false
metadata:
  skill-id: S08
  owner: opencvjs-expert
  shared-with:
  - qa-test-engineer
  - ui-designer-apple-liquid-glass
  source: docs/expert-roster.md
---

# Lighting normalization (docs/03 §3)

- **White card (preferred):** the card ROI is marked once on the standard. After alignment the same ROI lands on the card. Per-channel gain `g_c = meanStd_c / max(meanAudit_c, 1)`, applied with `split` → `convertTo(c, -1, g_c, 0)` → `merge`.
- **Gray-world fallback:** scale each channel so its mean equals the mean of the three channel means.
- **Always:** RGB → Lab, `CLAHE(clipLimit 2–3, tiles 8×8)` on **L only**, keep a/b. Diff on L (plus weighted a/b), never raw RGB.
- Record `normalization: 'card' | 'clahe'` on the audit.
- Display: show the **original** photos to users. Normalized images are for analysis/overlays only, so colors in the UI stay truthful.
- `roi()` returns a Mat header: hold it and delete it.
