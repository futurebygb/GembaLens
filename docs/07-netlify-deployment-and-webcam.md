# 07 — Deploying on Netlify (Static) + Serving OpenCV.js/Wasm + Webcam over HTTPS

> Audience: the build/deploy agent. Constraint: **Netlify static site, no server code.** Everything ships as files in the publish directory.

## 1. The size problem (read this first)

Netlify's build troubleshooting docs: **"Files over 10 MB in size are not well-supported by our CDN and may fail to upload to our system, causing your entire deploy to fail."** A Netlify support answer repeats: "the recommended size for uploading to deploys is no more than 10MB."

| Artifact | Size | Netlify-safe? |
|----------|------|---------------|
| Prebuilt single-file `opencv.js` (measured, 4.12 build) | **10,872,779 bytes** | ❌ Over 10 MB. It may deploy, but it is officially unsupported. |
| Same build split (D4): `opencv.wasm` | **7,985,650 bytes** | ✅ |
| Same build split (D4): `opencv.js` glue | 225,217 bytes | ✅ |
| Custom build without `dnn` / `objdetect` / `photo` | Smaller still (measure after building) | ✅✅ |

**Decision D4: ship the prebuilt build split into two files** (doc 02 §2.4), committed to the repo under a **versioned path**: `/vendor/opencv/4.13.0/opencv.js` + `/vendor/opencv/4.13.0/opencv.wasm`. (A custom trimmed emsdk build was considered and not chosen.)

Rejected alternatives:
- Hot-linking `https://docs.opencv.org/4.13.0/opencv.js`: that is a documentation host, not a CDN with an SLA. It adds a third-party runtime dependency and weakens the "runs from our static site" claim.
- jsDelivr/unpkg of `@techstark/opencv-js`: workable as an emergency fallback only. It's the same over-10 MB single file, and it's another origin.

## 2. Headers: MIME types and caching (`_headers` in the publish dir)

Netlify custom headers go either in a **`_headers` file in the publish directory** or in `[[headers]]` in `netlify.toml`. Paths support `*` wildcards and `:placeholders`. Header names are case-insensitive. Repeated names are concatenated. Custom headers "apply only to files Netlify serves from our own backing store," which covers all of a static site. The headers "are global for all builds and cannot be scoped for specific branches or deploy contexts."

### 2.1 Netlify's default caching
By default Netlify sends `Cache-Control: public, max-age=0, must-revalidate` (with `Netlify-CDN-Cache-Control: public, s-maxage=31536000, must-revalidate` for its own CDN). **Every deploy invalidates the CDN cache** (atomic deploys). With the default, the browser revalidates the 8 MB Wasm on every visit. It usually gets a cheap `304`, but that is still a round trip before the app can start, and it fails offline.

### 2.2 Recommended `_headers`
```
# Versioned OpenCV assets never change → cache for a year, immutable
/vendor/opencv/*
  Cache-Control: public, max-age=31536000, immutable
  Cross-Origin-Resource-Policy: same-origin

/vendor/opencv/4.13.0/opencv.wasm
  Content-Type: application/wasm

# App shell: always revalidate so new deploys show up
/*
  Cache-Control: public, max-age=0, must-revalidate
  Permissions-Policy: camera=(self), microphone=(), geolocation=()
  Referrer-Policy: no-referrer
  X-Content-Type-Options: nosniff
  Content-Security-Policy: default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; img-src 'self' blob: data:; media-src 'self' blob: mediastream:; connect-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'self'
```
Notes:
- **Use an explicit file path for the Wasm MIME rule.** Netlify documents `*` as matching "inside of a path segment", so don't rely on `/vendor/opencv/*.wasm` matching a nested version folder. Verify with `curl -I`. `knowledge/netlify-release-engineer/examples/01-headers-lint.mjs` checks the effective headers.
- **`application/wasm` matters.** `WebAssembly.instantiateStreaming()` (which Emscripten uses for compile-while-downloading) requires the response's `Content-Type` to be `application/wasm`. With a wrong type, Emscripten logs a warning and falls back to download-then-compile, which is slower but still works. Setting it explicitly removes the dependence on Netlify's MIME table.
- **CSP:** compiling Wasm under a CSP needs `'wasm-unsafe-eval'` in `script-src`. Test the CSP in Chrome, Firefox, and Safari before launch. If a browser rejects it, start with `Content-Security-Policy-Report-Only`.
- **Ordering caution:** a request can match multiple rules (`/*` and `/vendor/opencv/*`). Netlify concatenates matching values for the same header, so make sure `/*` doesn't also add a conflicting `Cache-Control` to vendor files. The safer layout is to keep app files under explicit paths (`/index.html`, `/js/*`, `/css/*`) instead of `/*` for `Cache-Control`. **Verify with `curl -I` after the first deploy.**
- **Compression:** Netlify's CDN compresses responses automatically (Brotli and gzip; Netlify announced Brotli at the edge in 2020). Measured gzip sizes: Wasm 7.99 MB → **~2.46 MB**, single-file JS 10.9 MB → ~3.5 MB. Do **not** pre-compress files yourself (a `.wasm.br` served as-is), because Netlify forum threads report double-compression problems.
- **Threads build:** if you ever ship `--threads`, `SharedArrayBuffer` requires cross-origin isolation (`Cross-Origin-Opener-Policy: same-origin` + `Cross-Origin-Embedder-Policy: require-corp`). This is doable in `_headers`, but it is out of scope for v1.

### 2.3 `netlify.toml` (minimal)
```toml
[build]
  publish = "public"
  command = ""            # pure static: no build step; OpenCV artifacts are committed

# SPA-style fallback only if the app uses client-side routes
[[redirects]]
  from = "/*"
  to = "/index.html"
  status = 200
```
(Static files that exist are served before this rewrite. Netlify doesn't apply a 200 rewrite over an existing file unless you force it, so `/vendor/...` keeps working.)

### 2.4 Offline and fast repeat loads (recommended)
A small **service worker** that precaches the app shell plus the versioned OpenCV files (Cache API) makes the second launch instant and lets audits run on a shop floor with bad Wi-Fi. Version the cache name with the app build. Delete old caches in `activate`. Service workers also require HTTPS (or localhost).

## 3. Webcam access (`getUserMedia`) and HTTPS

- `getUserMedia()` is available **only in secure contexts**: HTTPS, `localhost`, or `file:`. On plain HTTP, **`navigator.mediaDevices` is `undefined`**, so calling it throws a `TypeError`. **Netlify serves every site over HTTPS by default** (`*.netlify.app` and custom domains with automatic Let's Encrypt certificates), so production is fine. For local dev use `http://localhost` (a secure context). Avoid opening via a LAN IP over HTTP when testing on a phone. Use the deploy preview URL instead.
- The browser **always asks permission** at least the first time. It must show a recording indicator. Only a top-level document, or an iframe given `allow="camera"` / a matching **Permissions-Policy** (`camera=(self)` above), can ask.
- Errors to handle with user-friendly messages:
  - `NotAllowedError`: the user or policy denied access. Show "Allow camera in the address-bar icon → Site settings."
  - `NotFoundError`: no camera.
  - `NotReadableError`: the camera is in use by another app or tab (Teams/Zoom), or a hardware error.
  - `OverconstrainedError`: the constraints can't be met. Use `ideal`, not `exact`.
  - `TypeError`: insecure context (`navigator.mediaDevices` undefined).
- Suggested constraints: `{ video: { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 }, facingMode: { ideal: 'environment' } }, audio: false }`. Downscale for processing anyway (doc 04).
- **Stop the tracks** when done (`stream.getTracks().forEach(t => t.stop())`). This releases the camera and turns off the indicator, which is part of the privacy promise.
- Video **upload** needs no permission and no secure-context requirement, but the app runs on HTTPS anyway.

## 4. Deploy checklist

- [ ] `public/vendor/opencv/4.13.0/opencv.js` and `opencv.wasm`, each < 10 MB, committed
- [ ] `public/_headers` present in the **publish** dir (not the repo root, unless the root is the publish dir)
- [ ] After deploy: `curl -sI https://<site>/vendor/opencv/4.13.0/opencv.wasm` shows `content-type: application/wasm`, `cache-control: …immutable`, and `content-encoding: br` or `gzip` when requested with `Accept-Encoding`
- [ ] Chrome DevTools → Network: the Wasm is served from the cache on reload. Console: no "wasm streaming compile failed" warning
- [ ] Webcam works on the HTTPS deploy URL on desktop Chrome, Android Chrome, and iOS Safari
- [ ] Lighthouse/DevTools: no requests to third-party origins (privacy claim)

## Sources

- Netlify, Custom headers — https://docs.netlify.com/manage/routing/headers/
- Netlify, Caching overview (default Cache-Control, deploy invalidation) — https://docs.netlify.com/build/caching/caching-overview/
- Netlify, Build troubleshooting: large files — https://docs.netlify.com/build/configure-builds/troubleshooting-tips/#large-files-or-sites
- Netlify Support Forums, max object size — https://answers.netlify.com/t/what-is-the-maximum-allowed-object-size/145182
- Netlify blog, Brotli at the edge — https://www.netlify.com/blog/2020/05/20/gain-instant-performance-boosts-as-brotli-comes-to-netlify-edge/
- Netlify, HTTPS (automatic TLS) — https://docs.netlify.com/manage/domains/secure-domains-with-https/https-ssl/
- MDN, `getUserMedia()` — https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia
- MDN, Secure contexts — https://developer.mozilla.org/en-US/docs/Web/Security/Secure_Contexts
- MDN, `WebAssembly.instantiateStreaming()` — https://developer.mozilla.org/en-US/docs/WebAssembly/Reference/JavaScript_interface/instantiateStreaming_static
- MDN, CSP `script-src` (`'wasm-unsafe-eval'`) — https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/script-src
