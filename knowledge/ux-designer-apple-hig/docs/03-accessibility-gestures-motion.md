# Apple HIG: accessibility for interaction design

Source: [Apple HIG, Accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility)

## Targets and gestures
| Platform | Default control size | Minimum control size |
|---|---|---|
| iOS, iPadOS | 44x44 pt | 28x28 pt |
| macOS | 28x28 pt | 20x20 pt |

- "Support simple gestures for common interactions. … avoid custom multifinger and multihand gestures".
- "**Offer alternatives to gestures.** Make sure your UI's core functionality is accessible through more than one type of physical interaction. … if you use a swipe gesture to dismiss a view, also make a button available".
- "Support mobility-related assistive technologies. Features like VoiceOver, AssistiveTouch, Full Keyboard Access, Pointer Control, and Switch Control offer alternative ways … verify that your app or game supports these technologies, and that your interface elements are appropriately labeled".

## Motion
"When this setting [Reduce Motion] is active, ensure your app or game responds by reducing automatic and repetitive animations, including zooming, scaling, and peripheral motion." Practices: "Tightening animation springs to reduce bounce effects", "Replacing transitions in x-, y-, and z-axes with fades", "Avoiding animating into and out of blurs".

## Color and contrast
WCAG AA values used by Accessibility Inspector: up to 17 pt → 4.5:1; 18 pt → 3:1; bold → 3:1. "Offer visual indicators, like distinct shapes or icons, in addition to color to help people perceive differences in function and changes in state." Red-green and blue-orange pairings are hard for some color-blind people.

## GL application (Canvas tools are the hard part)
- Every drag on the canvas (draw zone, move corner, place a calibration point) has a **non-gesture equivalent**: select a point from a list, then move it with the arrow keys (Shift = 10 px), or type coordinates.
- Every canvas result has a text equivalent: the zone list with statuses, and the path summary "312 ft in 2 min 14 s".
- Respect reduced motion (no spring zoom; fade instead) and reduced transparency (solid surfaces).
- Status uses color + glyph + word.
