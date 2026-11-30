---
name: troubleshooting-recovery
description: 'Why Gemba Lens can hang and how to recover: failure modes, in-app Diagnostics, and the Chrome DevTools runbook (Application → IndexedDB, Storage → Clear site data).'
when_to_use: Use when debugging hangs or crashes, building the Diagnostics/Reset page, or writing user help for recovery.
user-invocable: false
metadata:
  skill-id: S33
  owner: qa-test-engineer
  shared-with:
  - wasm-expert
  - indexeddb-expert
  - ux-designer-apple-hig
  - frontend-web-engineer
  source: docs/expert-roster.md
---

# Troubleshooting and recovery (docs/08)

Failure modes → prevention: thenable-cv init hang (safe loader + 30 s timeout) · stuck worker (RPC timeouts → terminate/restart) · main-thread CV (worker only) · Mat leaks (memory rules) · frame queue (back-pressure) · blocked DB upgrade (`onversionchange` close + `onblocked` banner) · VersionError · early auto-commit · quota/eviction · camera stuck · stale cached code.

In-app safety nets: Settings → **Diagnostics** (OpenCV version/status, worker status + "Restart engine", DB version, storage usage/quota, persistence), **Export all**, **Reset app** (`deleteDatabase` with typed confirmation, handles `blocked`), startup watchdog help card.

User runbook (Chrome): close other tabs → **Empty Cache and Hard Reload** → Task manager (Shift+Esc) End process → DevTools **Application → IndexedDB → gembalens** (check version, Refresh, Delete Selected / Clear object store / Delete database) → **Application → Storage → Clear site data** (last resort; export first).
QA verifies every runbook step against the current build each release.
