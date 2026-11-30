# Service worker for offline use

Source: [MDN, Using Service Workers](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API/Using_Service_Workers)

- "To run code using service workers, you'll need to serve your code via HTTPS — Service workers are restricted to running across HTTPS for security reasons." (localhost counts as secure for development.)
- Register:
  ```js
  if ("serviceWorker" in navigator) {
    const registration = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  }
  ```
  A worker at `/js/sw.js` "can only control URLs in (or nested within) the /js/ path by default". **GL:** serve it as `/sw.js` at the root.
- Install: "The install event is the first event that is fired on service worker installation or update … generally used to populate your browser's offline caching capabilities":
  ```js
  self.addEventListener("install", (event) => {
    event.waitUntil(caches.open("v1").then((cache) => cache.addAll(["/", "/index.html", "/app.js"])));
  });
  ```
- Fetch, cache-first with a network fallback:
  ```js
  const cacheFirst = async (request) => (await caches.match(request)) ?? fetch(request);
  self.addEventListener("fetch", (event) => event.respondWith(cacheFirst(event.request)));
  ```
  "Cloning the response is necessary because request and response streams can only be read once."
- Updates: "the new version is installed in the background, but not yet activated. It is only activated when there are no longer any pages loaded that are still using the old service worker." (`Clients.claim()` can bypass this.)
- Delete old caches in `activate`:
  ```js
  const deleteOldCaches = async () => {
    const keep = ["v2"];
    for (const key of await caches.keys()) if (!keep.includes(key)) await caches.delete(key);
  };
  self.addEventListener("activate", (event) => event.waitUntil(deleteOldCaches()));
  ```

## GL rules
- Cache name `gl-shell-<appVersion>`. Precache the app shell plus `/vendor/opencv/<v>/opencv.js` and `opencv.wasm` (~8 MB, fetched once).
- Show "Update available. Reload." when a new worker is waiting. Don't force `skipWaiting` mid-audit.
- The service worker never touches IndexedDB data and never intercepts `blob:` / `mediastream:` URLs.
- After a deploy, if users report stale behaviour, the fix is DevTools → Application → Service workers → Unregister, then reload (docs/08).
