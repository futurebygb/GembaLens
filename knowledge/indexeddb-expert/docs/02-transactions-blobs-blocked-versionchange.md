# Transactions, Blobs, blocked, versionchange

## IDBDatabase.transaction()
Source: [MDN, IDBDatabase: transaction()](https://developer.mozilla.org/en-US/docs/Web/API/IDBDatabase/transaction)

```js
transaction(storeNames)
transaction(storeNames, mode)
transaction(storeNames, mode, options)
```
- Modes: `readonly` ("This is the default mode."), `readwrite` ("This should only be used if need to write into the database."), `readwriteflush` ("Force a transaction to flush to disk before delivering the complete event").
- `options.durability`: `"strict"` ("only after verifying that all outstanding changes have been successfully written to a persistent storage medium"), `"relaxed"` ("as soon as all outstanding changes have been written to the operating system … recommended for ephemeral data"), `"default"`.
- Exceptions: `InvalidStateError` (connection closed), `NotFoundError` (store removed), `TypeError` (bad mode), `InvalidAccessError` ("called with an empty list of store names").

**GL:** library data cannot be recomputed, so keep `durability: 'default'` (or `'strict'` for Export/Import). One logical save is one `readwrite` transaction listing every touched store.

## Transaction lifetime
Source: [MDN, Using IndexedDB](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB)

> "Transactions are tied very closely to the event loop. If you make a transaction and return to the event loop without using it then the transaction will become inactive. The only way to keep the transaction active is to make a request on it."

> "Since the user can exit the browser at any time, this means that you cannot rely upon any particular transaction to complete"

Proven in `../examples/01-open-migrate-blobs.html` (Chromium): after `await setTimeout(10)` inside a transaction,
- a store handle taken **before** the await throws **`TransactionInactiveError`** on `put()`;
- `tx.objectStore()` **after** it throws **`InvalidStateError`** (the transaction already finished);
- the record was **not saved**.

**Rule:** compute first (OpenCV, `createImageBitmap`, `convertToBlob`), then open the transaction, issue every request, and await `complete`.

## Blobs
The structured clone algorithm stores `Blob`/`File`/typed arrays natively. Proven: a `Blob` of type `image/jpeg` round-trips with its bytes and type. **GL:** keep Blobs in the separate `images` store so list queries never load images.

## blocked
Source: [MDN, IDBOpenDBRequest: blocked event](https://developer.mozilla.org/en-US/docs/Web/API/IDBOpenDBRequest/blocked_event)

> "The blocked handler is executed when an open connection to a database is blocking a versionchange transaction on the same database."

The event is an `IDBVersionChangeEvent` with `oldVersion` and `newVersion`.

## versionchange
Source: [MDN, IDBDatabase: versionchange event](https://developer.mozilla.org/en-US/docs/Web/API/IDBDatabase/versionchange_event)

> "The versionchange event is fired when a database structure change (upgradeneeded event send on an IDBOpenDBRequest or IDBFactory.deleteDatabase) was requested elsewhere (most probably in another window/tab on the same computer)."

From *Using IndexedDB*: "When you call open() with a greater version than the actual version of the database, all other open databases must explicitly acknowledge the request before you can start making changes to the database (an onblocked event is fired until they are closed or reloaded)" and "If you don't do this then the upgrade won't happen until the user closes the tab."

## Proven event order (`../examples/02-blocked-versionchange.html`)
- Other tab **ignores** versionchange: `main: blocked (1→2)` → (user closes old tab) → `upgradeneeded →v2` → `success v2`.
- Other tab **closes on** versionchange: `frame: versionchange 2→3, closed` → `upgradeneeded →v3` → `success v3`, and **no** `blocked`.

**GL rule:** every build sets `db.onversionchange = () => { db.close(); showReloadBanner(); }` and handles `onblocked` with "Close other Gemba Lens tabs".
