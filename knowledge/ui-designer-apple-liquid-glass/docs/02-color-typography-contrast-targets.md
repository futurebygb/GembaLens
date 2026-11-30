# Apple HIG: color, typography, contrast, target sizes

## Color
Source: [Apple HIG, Color](https://developer.apple.com/design/human-interface-guidelines/color)

- "Avoid using the same color to mean different things. Use color consistently throughout your interface, especially when you use it to help communicate information like status or interactivity."
- "Make sure all your app's colors work well in light, dark, and increased contrast contexts."
- "Test your app's color scheme under a variety of lighting conditions. … In bright surroundings, colors look darker and more muted." (This matters on a shop floor.)
- "Avoid relying solely on color to differentiate between objects, indicate interactivity, or communicate essential information. … you can use text labels or glyph shapes".
- Dynamic system colors are "semantically defined by its purpose, rather than its appearance". "Avoid redefining the semantic meanings".
- On Liquid Glass: "Apply color sparingly to the Liquid Glass material, and to symbols or text on the material. … To emphasize primary actions, apply color to the background rather than to symbols or text." "If your app features colorful backgrounds or visually rich content, prefer a monochromatic appearance for toolbars and tab bars".

## Typography
Source: [Apple HIG, Typography](https://developer.apple.com/design/human-interface-guidelines/typography)

| Platform | Default size | Minimum size |
|---|---|---|
| iOS, iPadOS | 17 pt | 11 pt |
| macOS | 13 pt | 10 pt |

- "Minimize the number of typefaces you use".
- "Consider using the built-in text styles. … Using text styles with the system fonts also ensures support for Dynamic Type and larger accessibility type sizes".
- Text styles: Large Title, Title 1–3, Headline, Body, Callout, Subhead, Footnote, Caption 1–2. (The size table depends on the Dynamic Type setting, so use the "Large" default for the web base and scale with `rem`.)

## Contrast and target size
Source: [Apple HIG, Accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility)

| Text size | Text weight | Minimum contrast ratio |
|---|---|---|
| Up to 17 pts | All | 4.5:1 |
| 18 pts | All | 3:1 |
| All | Bold | 3:1 |

"If your app supports Dark Mode, make sure to check the minimum contrast in both light and dark appearances."

| Platform | Default control size | Minimum control size |
|---|---|---|
| iOS, iPadOS | 44x44 pt | 28x28 pt |
| macOS | 28x28 pt | 20x20 pt |

## GL tokens (verified in `../examples/01-glass-toolbar-contrast.html`)
| Pair | Light | Dark |
|---|---|---|
| Label on glass (worst-case backdrop) | 9.23 | 6.47 |
| White on `--tint-fill` (primary button) | 5.57 | 5.80 |
| `--tint` text on page `--bg` | 4.99 | 7.42 |
| Status badge text/bg (ok, missing, misplaced) | 6.39 / 6.66 / 6.61 | 8.81 / 8.53 / 8.81 |

**Lesson caught by the check:** in dark mode the bright link tint `rgb(64 156 255)` behind white text is only **2.83:1**. Use a separate `--tint-fill` for button backgrounds. Status is always color + glyph + word (✓ OK, ⊘ Missing, ↗ Out of place).
