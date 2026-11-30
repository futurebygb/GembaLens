# Knowledge: indexeddb-expert

Scope: MDN IndexedDB (open, versions, upgrades, transactions, stores, indexes, Blobs, quotas, persist, blocked, versionchange) + Chrome DevTools IndexedDB.

**Read every file here before answering** (the agent file `.claude/agents/indexeddb-expert.md` says so). Notes quote official sources and link them. Examples were run and verified in this repo on 2026-11-30.

## docs/
- [`01-open-versions-upgrades.md`](docs/01-open-versions-upgrades.md): open(), versions, onupgradeneeded, object stores, indexes (sources: developer.mozilla.org)
- [`02-transactions-blobs-blocked-versionchange.md`](docs/02-transactions-blobs-blocked-versionchange.md): Transactions, Blobs, blocked, versionchange (sources: developer.mozilla.org)
- [`03-quotas-persist-devtools.md`](docs/03-quotas-persist-devtools.md): Storage quotas, persist(), and Chrome DevTools for IndexedDB (sources: developer.chrome.com, developer.mozilla.org)

## examples/
- `01-open-migrate-blobs.html`: browser example (`node tools/run-knowledge-examples.cjs`)
- `02-blocked-versionchange.frame.html`: supporting file
- `02-blocked-versionchange.html`: browser example (`node tools/run-knowledge-examples.cjs`)
