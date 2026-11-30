---
name: storage-quota-portability
description: 'Browser storage limits, persistence and data portability for Gemba Lens: persist(), estimate(), eviction rules, Export/Import.'
when_to_use: Use when handling storage-full errors, requesting persistent storage, or designing Export/Import and data-loss warnings.
user-invocable: false
metadata:
  skill-id: S18
  owner: indexeddb-expert
  shared-with:
  - privacy-security-reviewer
  - ux-designer-apple-hig
  - qa-test-engineer
  source: docs/expert-roster.md
---

# Storage quota, persistence, portability (docs/06 §3)

- Chromium: up to 60% of disk per origin. Firefox best-effort: min(10% disk, 10 GiB). Safari 17+: about 60% for browsers.
- Eviction is LRU across whole origins (IndexedDB + Cache together). **Safari deletes script-created data after 7 days of browser use without interaction.**
- Call `navigator.storage.persist()` after the first saved standard, and store the result in `settings`. Show `navigator.storage.estimate()` usage/quota in Settings → Diagnostics.
- **Export/Import is required:** per work area and for everything, as a JSON manifest plus images (zip or base64). Import validates `schemaVersion` and remaps IDs on conflict.
- Clear-site-data, the Safari rule, or a device change loses everything without an export. Say so plainly in the UI.
- Sizing: standard ~0.3–0.7 MB, audit ~0.1–0.3 MB, path session ~50 KB.
