---
name: web-frontend
description: Build the Gemba Lens app shell and screens with standards-based HTML/CSS/ES modules, served as static files with no build step.
when_to_use: Use when writing or reviewing app markup, styles, routing, state or UI modules.
user-invocable: false
metadata:
  skill-id: S27
  owner: frontend-web-engineer
  shared-with:
  - ui-designer-apple-liquid-glass
  - qa-test-engineer
  source: docs/expert-roster.md
---

# Web front-end

- No build step (D1/D4): `public/` is the Netlify publish dir. Native ES modules (`<script type="module">`). No runtime CDN imports. Any library is vendored into `public/vendor/` with its version and license.
- Structure: `public/index.html`, `public/js/app.js` (bootstrap, hash router `#/library`, `#/area/:id/5s`, …), `public/js/ui/**` (screen modules), `public/css/` (tokens from ui-designer + components).
- State: a small store module. Persistence through `public/js/db/**` (indexeddb-expert's API). CV through the worker RPC client (wasm-expert's contract). Never import OpenCV on the main thread.
- Semantic HTML first (`button`, `dialog`, `nav`, `form`). Components follow `docs/design/` specs and tokens exactly.
- Escape all user text (work-area and zone names): use `textContent`, never `innerHTML`.
- Responsive from 360 px phone to desktop. Tablet landscape is a primary target.
