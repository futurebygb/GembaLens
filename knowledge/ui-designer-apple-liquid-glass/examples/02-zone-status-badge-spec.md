# Component spec example: Zone status badge + overlay label

What a good component spec from Sable looks like. Measurements use tokens from `tokens.css`; every color pair is contrast-checked in `01-glass-toolbar-contrast.html`.

## Purpose
Show a 5S Snap zone's result on the aligned photo (overlay label) and in the results list (badge). This is the **content layer**, so **no glass**.

## Anatomy
`[glyph] [label]`, in a pill. Glyph and label are always both present: status is never conveyed by color alone (HIG Color / Accessibility).

| Status | Glyph | Label (copy key) | Fill / text tokens | Contrast (light / dark) |
|---|---|---|---|---|
| OK | ✓ | `zone.status.ok` → "OK" | `--ok-bg` / `--ok-fg` | 6.39 / 8.81 |
| Missing | ⊘ | `zone.status.missing` → "Missing" | `--missing-bg` / `--missing-fg` | 6.66 / 8.53 |
| Out of place | ↗ | `zone.status.misplaced` → "Out of place" | `--misplaced-bg` / `--misplaced-fg` | 6.61 / 8.81 |

## Layout
- Height 24 px (list) / 28 px (overlay); padding 4 × 10 px; radius 999 px; gap 6 px.
- Type: `--text-footnote` (13 px) semibold. Never below 11 pt (HIG minimum).
- Overlay label: anchored to the zone's top-left corner, 6 px inset, flips inside when near the image edge. The zone outline is 2 px in the status text color, plus a 1 px white outer stroke so it reads on any photo.
- Out of place: a 2 px arrow from the found position to the home zone, with the same color and a ↗ glyph at the start.

## States
Default · Focused (2 px focus ring in `--tint`, 2 px offset) · Selected (list row background `--fill`).

## Accessibility
- List row: `role="listitem"`, accessible name "Torque wrench: Missing". The glyph is `aria-hidden`.
- The overlay has a text alternative: the results list is always available next to or below the image.
- Reduced motion: no pulsing on "Missing". Use a static outline only.

## Don'ts
- No glass behind badges or overlays (HIG: "Don't use Liquid Glass in the content layer").
- Don't reuse the red `--missing-*` colors for destructive buttons, because the same color would mean two things.
