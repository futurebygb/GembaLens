# Storage quotas, persist(), and Chrome DevTools for IndexedDB

## Quotas and eviction
Source: [MDN, Storage quotas and eviction criteria](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria)

- "Best-effort: this is the way that data is stored by default. Best-effort data persists as long as the origin is below its quota, the device has enough storage space, and the user doesn't choose to delete the data via their browser's settings."
- "Persistent: … Data stored this way is only evicted, or deleted, if the user chooses to, by using their browser's settings."
- Chromium: "an origin can store up to 60% of the total disk size in both persistent and best-effort modes."
- Firefox best-effort: the smaller of "10% of the total disk size" or "10 GiB". Persistent: "up to 50% of the total disk size, capped at 8 TiB".
- Safari (macOS 14 / iOS 17+): browser apps "up to around 60% of total disk", other apps that embed web content "around 15%".
- "Once this limit is reached, browsers throw a QuotaExceededError exception which should be handled by using a try...catch block."
- Eviction: "Browsers use a Least Recently Used (LRU) policy … This eviction mechanism only applies to origins that are not persistent". "When an origin's data is evicted by the browser, all of its data, not parts of it, is deleted at the same time."
- **Safari proactive eviction:** "If an origin has no user interaction, such as click or tap, in the last seven days of browser use, its data created from script will be deleted."
- `navigator.storage.estimate()` "only returns the estimated usage value, not the actual value."

## persist()
Source: [MDN, StorageManager: persist()](https://developer.mozilla.org/en-US/docs/Web/API/StorageManager/persist)

> "requests permission to use persistent storage, and returns a Promise that resolves to true if permission is granted and bucket mode is persistent, and false otherwise."

It is secure-context only. It throws `TypeError` "if obtaining a local storage shelf failed. For example, if the current origin is an opaque origin or if the user has disabled storage." The quotas page adds: "Safari and most Chromium-based browsers … automatically approve or deny the request based on the user's history of interaction with the site and do not show any prompts", while Firefox shows a prompt.

Observed in our headless Chromium example: `persisted() === false`, `estimate().quota ≈ 10 GB` (a sandboxed profile), so don't hard-code quota numbers.

## Chrome DevTools: view and change IndexedDB
Source: [Chrome DevTools, View and change IndexedDB data](https://developer.chrome.com/docs/devtools/storage/indexeddb)

- "Click the **Application** tab to open the **Application** panel. Expand the **IndexedDB** menu to see which databases are available."
- "Click a database to see its origin and version number."
- "Click an object store to see its key-value pairs." **Total entries** is the record count. **Key generator value** is "the next available key".
- "IndexedDB values in the Application panel do not update in real-time. Click **Refresh** when viewing an object store to refresh its data, or view a database and click **Refresh database** to refresh all data."
- Delete one record: select it ("DevTools highlights it blue"), then press **Delete** or click **Delete Selected**.
- Clear a store: **Clear object store**. Delete a database: **Delete database**.
- Delete all: "Open the **Clear storage** pane. Make sure that the **IndexedDB** checkbox is enabled. Click **Clear site data**." (Newer Chrome labels this pane **Storage**.)

**GL:** use these steps in the in-app Help / Diagnostics text (docs/08), and always say "Export first".
