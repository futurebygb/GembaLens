# Gemba Lens visual spec (Liquid Glass, web)

Owner: Sable (ui-designer-apple-liquid-glass). Tokens: [`public/css/tokens.css`](../../../public/css/tokens.css).

## Principles
1. **Glass for controls, never for content.** The tab bar, toolbars, sheets and floating buttons use `.glass`. Photos, the feet grid, charts and tables sit on solid surfaces (`--bg-elevated`).
2. **Legibility first.** Glass uses the "regular" fill (72% light / 74% dark). Body text on glass must reach 4.5:1 against the fill alone; this holds for `--label` on both fills. With reduced transparency or no `backdrop-filter`, glass falls back to `--glass-solid`.
3. **Status = color + icon + text.** OK ✓ green, Missing ✕ red, Out of place ↔ amber. Zone outlines on photos use the `*-stroke` colors at 3 px with a 1 px dark halo so they read on any photo, plus a text label chip.
4. **System type.** SF Pro via the system stack. Body 17 px, footnote 13 px, large title 34 px for screen titles.
5. **Targets ≥ 44 px**, radii 14 (controls) / 18 (cards) / 22 (sheets), spring easing 300 ms, all motion removed under `prefers-reduced-motion`.

## Components
| Component | Spec |
|---|---|
| Tab bar | Top, sticky, `.glass`, pill segments 44 px high, selected = `--tint-fill` text `--on-tint`. |
| Button | Prominent: `--tint-fill` fill, white text. Secondary: tinted text on `--bg-elevated`. Destructive: `--destructive-fill`. Disabled: 40% opacity, `cursor: not-allowed`. |
| Card | `--bg-elevated`, radius 18, 1 px `--separator`, 16 px padding. Thumbnail 16:10 cover. |
| Sheet / dialog | `<dialog>` with `.glass`, radius 22, max-width 560 px, backdrop dimmed 30%. |
| Progress | Native `<progress>` styled 6 px track, tint fill, with a text label beside it (never a bare spinner). |
| Status badge | Pill, `--{status}-bg` / `--{status}-fg`, icon + word. |
| Banner | Full-width under the tab bar, `--glass-solid`, icon + one sentence + action. |
| Score | Large title number + footnote "2 of 3 zones OK". |

## Charts (data visualization)
- **Spaghetti (D5):** blank grid in feet: minor line every 1 ft (`--grid-minor`), major every 5 ft (`--grid-major`) with labels. Path stroke 2.5 px `--path`, start ● green, end ■ red with text labels "Start"/"End".
- **Heatmap:** sequential single-hue-to-warm ramp (viridis-like, color-blind safe), drawn under the path at 65% opacity; cells with zero time are transparent so the grid shows through. A legend reads "Less time → More time".
- **Kaizen bars:** two horizontal bars per KPI, before `--before` gray, after `--after` blue, value labels at the bar end, change text "−109 ft (−65.8%)" next to the pair.

## Sources
[Apple HIG Materials](https://developer.apple.com/design/human-interface-guidelines/materials) · [Apple HIG Color](https://developer.apple.com/design/human-interface-guidelines/color) · [Apple HIG Typography](https://developer.apple.com/design/human-interface-guidelines/typography) · [WCAG 2.2 contrast](https://www.w3.org/TR/WCAG22/#contrast-minimum) · [MDN backdrop-filter](https://developer.mozilla.org/en-US/docs/Web/CSS/backdrop-filter)
