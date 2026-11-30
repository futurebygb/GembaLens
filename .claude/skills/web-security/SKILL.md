---
name: web-security
description: 'Web security for a static Gemba Lens site: CSP with wasm-unsafe-eval, Permissions-Policy, nosniff, vendored-file integrity, XSS-safe rendering.'
when_to_use: Use when changing headers, adding a vendored library, rendering user-entered text, or reviewing a release for security.
user-invocable: false
metadata:
  skill-id: S37
  owner: privacy-security-reviewer
  shared-with:
  - netlify-release-engineer
  - frontend-web-engineer
  source: docs/expert-roster.md
---

# Web security

- CSP (start in `Content-Security-Policy-Report-Only` on previews, then enforce): `default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; img-src 'self' blob: data:; media-src 'self' blob: mediastream:; connect-src 'self'; style-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'`. Without `'wasm-unsafe-eval'`, WebAssembly is blocked.
- `Permissions-Policy: camera=(self), microphone=(), geolocation=()`. `X-Content-Type-Options: nosniff`. `Referrer-Policy: no-referrer`.
- Vendored code: pinned version + SHA-256 in `SOURCE.md`. Re-verify the hash on upgrade. No runtime third-party scripts.
- XSS: user text (work-area names, zone names, notes) is rendered with `textContent`. Imported JSON is schema-validated before writing to IndexedDB.
- Import files are untrusted: size limits, type checks, and no HTML rendering of their contents.
