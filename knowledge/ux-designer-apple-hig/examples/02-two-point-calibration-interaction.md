# Worked example: two-point calibration interaction spec (D6)

Presented as a **sheet** over the first video frame (HIG Sheets: Cancel + Done, no Back). The math is in `knowledge/opencvjs-expert` (`ftPerPx = feet / pixel distance`).

## Steps
1. **Instruction** (sheet, medium detent): "Tap two marks on the floor that you know the distance between, like tape marks or the ends of a floor tile row."
2. **Place point A:** tap → numbered marker **1** with a magnifier loupe under the finger. Drag to adjust.
3. **Place point B:** marker **2**, with a line drawn between 1 and 2 showing the live pixel length (for transparency, small text).
4. **Enter distance:** numeric field "Distance between 1 and 2", unit **ft** (stepper ±0.5), keyboard `inputmode="decimal"`.
5. **Done** (prominent, trailing) → saves `{p1, p2, feet, ftPerPx}`. **Cancel** (leading) → discards.

## Validation (inline, not alerts; HIG: alerts sparingly)
| Condition | Message (key → text) | Done enabled? |
|---|---|---|
| Points < 50 px apart | `cal.tooClose` → "Pick marks farther apart for a more accurate scale." | No |
| Feet outside 1–200 | `cal.range` → "Enter a distance between 1 and 200 ft." | No |
| Line within 10% of the image edge | `cal.edge` → "Marks near the edge can be distorted by the lens. Use marks nearer the middle if you can." | Yes (warning) |

## Accessibility equivalents (HIG: offer alternatives to gestures)
- "Points" list with rows "Point 1 (x 412, y 388)" and "Point 2". Select a row, then use the arrow keys to move 1 px (Shift: 10 px). Coordinates are editable fields.
- VoiceOver: markers are announced "Calibration point 1, at 412 by 388 pixels". The line length is announced on change.
- Reduced motion: no animated loupe zoom.

## After saving
A chip on the results shows "Scale: 0.10 ft/px · 2 points" plus a caveat "Assumes an overhead camera and flat floor". Tapping it reopens this sheet.

## Acceptance criteria
- AC-CAL-01: Done stays disabled until both points are placed ≥ 50 px apart and the distance is 1–200 ft.
- AC-CAL-02: The whole flow can be completed with the keyboard alone.
- AC-CAL-03: The saved `ftPerPx` equals `feet / hypot(Δx, Δy)` in working-resolution px (unit test).
