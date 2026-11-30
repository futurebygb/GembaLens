---
name: offline-service-worker
description: 'Service worker for Gemba Lens: precache the app shell and versioned OpenCV files, cache versioning, update prompt, offline use.'
when_to_use: Use when adding offline support, changing cached assets, or debugging stale code after a deploy.
user-invocable: false
metadata:
  skill-id: S30
  owner: frontend-web-engineer
  shared-with:
  - netlify-release-engineer
  - indexeddb-expert
  source: docs/expert-roster.md
---

# Offline / service worker (docs/07 §2.4)

- `public/sw.js`, registered from `app.js`. Cache name `gl-shell-<appVersion>`. Precache `index.html`, the JS/CSS modules, icons, and `/vendor/opencv/<v>/opencv.js` + `opencv.wasm`.
- Strategy: app shell is cache-first with background revalidation. Vendor is cache-first (immutable). Navigation falls back to cached `index.html`.
- `activate` deletes old `gl-shell-*` caches. When a new SW is waiting, show "Update available. Reload." (don't force-reload mid-audit).
- The SW never caches or touches IndexedDB data and never intercepts `blob:`/`mediastream:` requests.
- Bump `appVersion` on every release (netlify-release-engineer checks it).
