# Apple HIG: Materials and Liquid Glass (and how to do it on the web)

Source: [Apple HIG, Materials](https://developer.apple.com/design/human-interface-guidelines/materials)

> "Apple platforms feature two types of materials: Liquid Glass, and standard materials. Liquid Glass is a dynamic material that unifies the design language across Apple platforms, allowing you to present controls and navigation without obscuring underlying content."

> "Liquid Glass forms a distinct functional layer for controls and navigation elements — like tab bars and sidebars — that floats above the content layer, establishing a clear visual hierarchy between functional elements and content."

> "Don't use Liquid Glass in the content layer. … Instead, use standard materials for elements in the content layer, such as app backgrounds." (Exception: transient controls like sliders and toggles while they're being used.)

> "Use Liquid Glass effects sparingly."

Variants:
- **Regular:** "blurs and adjusts the luminosity of background content to maintain legibility of text and other foreground elements. Most system components use this variant. Use the regular variant when background content might create legibility issues, or when components have a significant amount of text, such as alerts, sidebars, or popovers."
- **Clear:** "highly translucent, which is ideal for prioritizing the visibility of the underlying content … Use this variant for components that float above media backgrounds — such as photos and videos". "Only use clear Liquid Glass for components that appear over visually rich backgrounds."
- Dimming for clear: "If the underlying content is bright, consider adding a dark dimming layer of 35% opacity."
- "Choose materials and effects based on semantic meaning and recommended usage. Avoid selecting a material or effect based on the apparent color it imparts".
- "Help ensure legibility by using vibrant colors on top of materials."
- Appearance changes with system settings: "if people … turn on accessibility settings that reduce transparency or increase contrast".

## Web implementation (MDN)
- `backdrop-filter` ([MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/backdrop-filter)): "lets you apply graphical effects such as blurring or color shifting to the area behind an element. Because it applies to everything behind the element, to see the effect the element or its background needs to be transparent or partially transparent." Values include `blur()`, `brightness()`, `saturate()`.
- `prefers-reduced-transparency` ([MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-transparency)): "used to detect if a user has enabled a setting on their device to reduce the transparent or translucent layer effects". Values `no-preference` / `reduce`. **Experimental and "not Baseline"** (Chrome/Edge 118+), so also provide a solid fallback via `@supports not (backdrop-filter: …)`.

## Gemba Lens decisions (in `../examples/tokens.css`)
- Glass only on the toolbar, tab bar, sheets and the floating capture button. **Never** on photos, zone overlays, the spaghetti feet grid or charts (content layer).
- Default to the **regular** variant (`--glass-fill` 72% white / 74% near-black). The clear variant only for the capture button over the live camera, with a 35% dark dimming layer when the scene is bright.
- Fallback `--glass-solid` under reduced transparency or without `backdrop-filter`.
- Verified: worst-case label contrast on glass is 9.23:1 (light) and 6.47:1 (dark), checked against both black and white backdrops (`../examples/01-glass-toolbar-contrast.html`).
