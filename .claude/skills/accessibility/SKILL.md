---
name: accessibility
description: Accessibility for Gemba Lens to WCAG 2.2 AA, including Canvas tools, glass contrast, reduced motion/transparency and color-blind-safe status.
when_to_use: Use when designing, building or testing any UI, especially Canvas editors, overlays and glass surfaces.
user-invocable: false
metadata:
  skill-id: S26
  owner: ux-designer-apple-hig
  shared-with:
  - ui-designer-apple-liquid-glass
  - frontend-web-engineer
  - qa-test-engineer
  source: docs/expert-roster.md
---

# Accessibility (WCAG 2.2 AA)

- Canvas tools need non-pointer paths: keyboard to add/move zone handles (arrow keys, Shift for ×10), a list view of zones with editable coordinates and names, and an equivalent for the 4-corner and calibration points.
- Every Canvas result has a text alternative: a zone status list, path summary ("312 ft in 2 min 14 s"), and a heatmap top-3 dwell areas.
- Contrast ≥ 4.5:1 text, ≥ 3:1 UI. Check on glass over the busiest backgrounds. Provide `prefers-reduced-transparency` and `prefers-contrast` styles.
- `prefers-reduced-motion`: no spring/parallax.
- Status never by color alone. Focus visible. Targets ≥ 24×24 CSS px (we design 44).
- Live regions announce long-task progress and completion. Dialogs and sheets trap focus correctly.
- Test with axe (automated) + VoiceOver (Safari) + keyboard-only.
