# open(), versions, onupgradeneeded, object stores, indexes

## IDBFactory.open()
Source: [MDN, IDBFactory: open()](https://developer.mozilla.org/en-US/docs/Web/API/IDBFactory/open)

```js
open(name)
open(name, version)
```
- version: "Optional. The version to open the database with. If the version is not provided and the database exists, then a connection to the database will be opened without changing its version. If the version is not provided and the database does not exist, then it will be created with version 1."
- Returns "An IDBOpenDBRequest object on which subsequent events related to this request are fired." On success, `result` "is an IDBDatabase object representing the connection".
- `TypeError` "Thrown if the value of version is not a number greater than zero."

## Versions and upgrades
Source: [MDN, Using IndexedDB](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB)

> "The version of the database determines the database schema — the object stores in the database and their structure. If the database doesn't already exist, it is created by the open operation, then an onupgradeneeded event is triggered and you create the database schema in the handler for this event. If the database does exist but you are specifying an upgraded version number, an onupgradeneeded event is triggered straight away, allowing you to provide an updated schema in its handler."

> "Warning: Version numbers are integers, so the values passed are subject to rounding—for example, values of 2.1 and 2.4 are both rounded to 2. Attempting to upgrade between numbers that round to the same integer will not fire an onupgradeneeded event."

> "If you need to change an existing object store (e.g., to change the keyPath), then you must delete the old object store and create it again with the new options. If you need to save that information, you should read it out and save it somewhere else before upgrading the database."

> "To change the "schema" or structure of the database—which involves creating or deleting object stores or indexes—the transaction must be in versionchange mode. This transaction is opened by calling the IDBFactory.open method with a version specified."

## createIndex()
Source: [MDN, IDBObjectStore: createIndex()](https://developer.mozilla.org/en-US/docs/Web/API/IDBObjectStore/createIndex)

> "Note that this method must be called only from a VersionChange transaction mode callback."

- keyPath: "it is possible to create an index with an empty keyPath, and also to pass in a sequence (array) as a keyPath." (**GL:** `['workAreaId', 'createdAt']`)
- options: `unique` ("If true, the index will not allow duplicate values for a single key. Defaults to false."), `multiEntry`, `locale`.
- Exceptions: `ConstraintError` ("an index with the same name already exists"), `InvalidAccessError` (array keyPath with `multiEntry: true`), **`InvalidStateError`** ("The method was not called from a versionchange transaction mode callback, i.e., from inside an onupgradeneeded handler." or "The object store has been deleted."), `SyntaxError`, `TransactionInactiveError`.

## GL migration pattern (proven in `../examples/01-open-migrate-blobs.html`)
```js
const MIGRATIONS = { 1(db, tx) { /* create v1 stores */ }, 2(db, tx) { /* v2 changes */ } };
req.onupgradeneeded = (e) => {
  const db = req.result, tx = req.transaction;               // the versionchange transaction
  for (let v = e.oldVersion + 1; v <= e.newVersion; v++) MIGRATIONS[v](db, tx);
};
```
- **Don't use a fall-through `switch (e.oldVersion)`**. It also runs later steps when an older build opens the DB at an older version. Running the example caught exactly this: the v1 open created v2's store, and the real v2 upgrade then aborted with "An object store with the specified name already exists".
- To add an index to an existing store, use `tx.objectStore('audits').createIndex(...)` with the **upgrade transaction** (`req.transaction`).
- Calling `createIndex` outside an upgrade throws `InvalidStateError` (proven).
