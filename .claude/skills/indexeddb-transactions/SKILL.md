---
name: indexeddb-transactions
description: 'Atomic, correct IndexedDB writes for Gemba Lens: compute first then one transaction, cascade deletes, error handling.'
when_to_use: Use when writing any code that saves, updates or deletes library data.
user-invocable: false
metadata:
  skill-id: S17
  owner: indexeddb-expert
  shared-with:
  - frontend-web-engineer
  - qa-test-engineer
  source: docs/expert-roster.md
---

# Transactions and integrity (docs/06 §1–2)

- **Compute first, then write.** Never `await` OpenCV, fetch, `createImageBitmap` or timers inside a transaction, or it auto-commits: a store handle taken before the await throws `TransactionInactiveError`, `tx.objectStore()` after it throws `InvalidStateError`, and the write is lost (proven).
- One logical save = one `readwrite` transaction over every touched store (e.g. `['audits','images']`). Await `oncomplete`, and reject on `onerror`/`onabort`.
- Cascade delete of a work area: one transaction over all stores, using `IDBKeyRange.bound([id, 0], [id, Infinity])` on `by_area_date`, plus `images.by_owner` for each child.
- Lists: iterate `by_area_date` in reverse for newest first. Never `getAll` on `images`.
- Catch `QuotaExceededError` → surface it via `storage-quota-portability` guidance.
- A thin promise wrapper is fine (e.g. the `idb` library, self-hosted). No CDN imports (D1).
