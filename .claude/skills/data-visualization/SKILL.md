---
name: data-visualization
description: 'Visual encoding of Gemba Lens results: zone status overlays, path + heatmap on the blank feet grid, before/after charts.'
when_to_use: Use when designing or rendering overlays, the spaghetti path/heatmap, or report charts.
user-invocable: false
metadata:
  skill-id: S24
  owner: ui-designer-apple-liquid-glass
  shared-with:
  - ux-designer-apple-hig
  - opencvjs-expert
  - lean-ci-expert
  source: docs/expert-roster.md
---

# Data visualization

- **Zone overlay:** outline + label chip per zone. Status uses color **and** icon: ok ✓, missing ⊘, misplaced ↗ with an arrow from the found position to home.
- **Spaghetti (D5):** blank grid in feet (1 ft minor, 5 ft major lines, labeled axes) and a scale bar. Path as a polyline (time can be encoded as a subtle gradient), plus start/end markers. Heatmap under the path with a colorblind-safe sequential map (prefer TURBO/viridis-like over JET) and a legend in "seconds".
- **Report:** before/after paired bars or slope chart for score and ft/cycle. Δ labeled with its sign and %. Gridlines are quiet and numbers are direct-labeled.
- Charts are drawn with Canvas/SVG locally. No third-party chart CDNs (D1).
- Always show units (ft, s, %) and sample size or caveat.
