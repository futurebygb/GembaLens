---
name: netlify-static-hosting
description: 'Deploy Gemba Lens as a static Netlify site: publish dir, _headers (application/wasm, immutable caching, CSP, Permissions-Policy), netlify.toml, deploy previews, verification, rollback.'
when_to_use: Use when changing deploy config or headers, preparing a release, or verifying a deploy.
user-invocable: false
metadata:
  skill-id: S34
  owner: netlify-release-engineer
  shared-with:
  - wasm-expert
  - privacy-security-reviewer
  source: docs/expert-roster.md
---

# Netlify static hosting (docs/07)

- `netlify.toml`: `[build] publish = "public"`, `command = ""` (no build). Deploy previews per PR.
- Files over 10 MB are not well supported (they may fail the whole deploy). Our largest file is `opencv.wasm` ≈ 8 MB.
- `public/_headers`:
  - `/vendor/opencv/*` → `Cache-Control: public, max-age=31536000, immutable`. `/vendor/opencv/<version>/opencv.wasm` (explicit path, since `*` matches "inside of a path segment") → `Content-Type: application/wasm`.
  - App files (explicit paths, so `Cache-Control` doesn't collide): `public, max-age=0, must-revalidate` (Netlify's default).
  - `/*` security: `Permissions-Policy: camera=(self), microphone=(), geolocation=()`, `Referrer-Policy: no-referrer`, `X-Content-Type-Options: nosniff`, CSP with `script-src 'self' 'wasm-unsafe-eval'` and `connect-src 'self'` (see `web-security`).
- Netlify compresses automatically (gzip/Brotli). Don't pre-compress.
- Verify after each deploy: `curl -sI https://<site>/vendor/opencv/<v>/opencv.wasm` shows `content-type: application/wasm` and `immutable`. The Wasm loads from cache on reload. No third-party requests.
- Rollback: Netlify "Publish deploy" on the previous deploy. Test it once per release cycle.
