---
name: indexeddb-schema-migrations
description: Gemba Lens IndexedDB schema (DB 'gembalens') and versioned migrations with versionchange/blocked/VersionError handling.
when_to_use: Use when creating or changing object stores/indexes, bumping the DB version, or debugging a DB that won't open.
user-invocable: false
metadata:
  skill-id: S16
  owner: indexeddb-expert
  shared-with:
  - frontend-web-engineer
  - qa-test-engineer
  source: docs/expert-roster.md
---

# IndexedDB schema and migrations (docs/06 §2)

Stores (keyPath `id` unless noted): `workAreas` (idx `by_name`) · `images` (idx `by_owner`; `{ownerId, kind, blob, width, height, mime}`) · `standards`, `audits`, `paths`, `reports` (idx `by_area_date` = `[workAreaId, createdAt]`; audits also `by_standard`) · `settings` (keyPath `key`).
- Big binaries only in `images`. `paths` has **no Blob fields** (privacy). Report metrics are snapshotted.
- IDs `crypto.randomUUID()`. Times are ms-epoch numbers. Every record has `schemaVersion`.
- Upgrades: one function per version, `for (let v = e.oldVersion + 1; v <= e.newVersion; v++) MIGRATIONS[v](db, req.transaction)`. **Not** a fall-through `switch (oldVersion)`, which also runs later steps when an older build opens the DB (proven in knowledge/indexeddb-expert/examples/01). Versions are integers and only go up.
- `req.onblocked` → banner "Close other Gemba Lens tabs". `db.onversionchange = () => { db.close(); banner reload }`. `db.onclose` → banner.
- `VersionError` (old cached build) → "Please reload to update".
- Changing a keyPath = new store + copy + delete the old one inside the upgrade.
