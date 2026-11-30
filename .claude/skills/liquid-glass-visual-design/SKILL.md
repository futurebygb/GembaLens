---
name: liquid-glass-visual-design
description: Apple-style Liquid Glass visual language for the Gemba Lens web app, expressed as CSS design tokens and component specs.
when_to_use: Use when defining or implementing colors, materials, typography, icons, motion or component styling.
user-invocable: false
metadata:
  skill-id: S23
  owner: ui-designer-apple-liquid-glass
  shared-with:
  - ux-designer-apple-hig
  - frontend-web-engineer
  source: docs/expert-roster.md
---

# Liquid Glass visual design (web implementation)

- **Materials:** translucent layers over content via `backdrop-filter: blur() saturate()` with a tinted fill and hairline highlight border. Glass is for **controls and navigation chrome** (toolbars, tab bar, sheets, floating buttons), never for content like photos, overlays or charts.
- **Hierarchy:** content first. Glass floats above it with soft shadows. At most two glass layers stacked.
- **Type:** system font stack (`-apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, …`). Apple-like scale (Large Title 34, Title 28/22/20, Headline 17 semibold, Body 17, Callout 16, Footnote 13, Caption 12). Don't ship Apple font files.
- **Color:** semantic tokens (`--label`, `--label-secondary`, `--tint` for text/links, **`--tint-fill` for filled buttons**, `--ok/missing/misplaced-bg|fg`) with light and dark values. In dark mode, white on the bright link tint is only 2.83:1, hence the separate fill token (proven in knowledge/ui-designer-apple-liquid-glass/examples/01). Status colors are paired with icons and shapes (never color alone).
- **Motion:** spring-like easing, 200–350 ms. Respect `prefers-reduced-motion`.
- **Fallbacks:** `prefers-reduced-transparency` and no `backdrop-filter` support → solid tinted surfaces. Keep text contrast ≥ 4.5:1 **measured on the worst-case background** behind the glass.
- Icons: simple line icons in the SF Symbols spirit, drawn by us (no Apple assets).
- Deliverables: `public/css/tokens.css` (CSS custom properties) + `docs/design/visual/` component specs.
