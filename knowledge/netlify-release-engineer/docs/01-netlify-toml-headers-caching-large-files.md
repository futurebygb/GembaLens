# Netlify: netlify.toml, _headers, caching, large files, deploys

## netlify.toml
Source: [Netlify, File-based configuration](https://docs.netlify.com/build/configure-builds/file-based-configuration/)

- "The netlify.toml is normally stored in the root of your site repository." If it's elsewhere, set the base or package directory.
- `[build]` keys include `base` (base directory), `publish` ("the folder containing the finished files Netlify deploys after running your build command") and `command` ("The instruction Netlify runs to prepare your site's files before deploying them").
- The TOML file wins when "a setting for the same property/redirect/header exists in the UI and the TOML file".
- Deploy contexts: `[context.production]`, `[context.deploy-preview]` ("a deploy generated from a pull request or merge request"), `[context.branch-deploy]`, `[context.<branchname>]` (most specific). `[build]` applies "to all contexts unless the same property key is present in a more specific context."
- Netlify publishes a JSON schema for `netlify.toml`.

## Custom headers
Source: [Netlify, Custom headers](https://docs.netlify.com/manage/routing/headers/)

- Put a `_headers` file "to the publish directory", or use `[[headers]]` with `for` and `[headers.values]` in `netlify.toml`.
- "Custom headers apply only to files Netlify serves from our own backing store." That covers a static site completely.
- "the headers are global for all builds and cannot be scoped for specific branches or deploy contexts."
- "Header field names are case insensitive."
- Wildcards: "Wildcards (*) can be used at any place inside of a path segment to match any character." "Placeholders (:placeholders) can only be used at the start of a path segment". "Wildcards and placeholders cannot be within the same path segment."
- Multi-value: "you can configure multi-value headers by listing multiple headers with the same field name. Netlify will concatenate the values … into a single header", e.g. `cache-control: max-age=0,no-cache,no-store,must-revalidate`.

**GL consequences:**
1. Overlapping rules that both set `Cache-Control` get **concatenated**. Never set `Cache-Control` on `/*`. `examples/01-headers-lint.mjs` proves the conflict on a bad variant.
2. Use an explicit path for the Wasm MIME rule (`/vendor/opencv/4.13.0/opencv.wasm`). The "inside of a path segment" wording makes `/vendor/opencv/*.wasm` uncertain for nested folders. Verify with `curl -sI`.

## Caching
Source: [Netlify, Caching overview](https://docs.netlify.com/build/caching/caching-overview/)

- Default for static assets: `Cache-Control: public, max-age=0, must-revalidate` (with `Netlify-CDN-Cache-Control: public, s-maxage=31536000, must-revalidate` for the CDN).
- "To support atomic deploys, all new deploys invalidate the cache for the given deploy context by default. This automation means that a cached asset may be invalidated despite the cache control headers indicating that the asset should still be considered fresh."

**GL:** versioned vendor files (`/vendor/opencv/<version>/…`) get `public, max-age=31536000, immutable`. App files keep the revalidating default, so a new deploy shows up on the next load.

## Large files
Source: [Netlify, Build troubleshooting tips](https://docs.netlify.com/build/configure-builds/troubleshooting-tips/#large-files-or-sites)

> "Files over 10 MB in size are not well-supported by our CDN and may fail to upload to our system, causing your entire deploy to fail. You should host large content elsewhere, such as YouTube embedded videos."

Measured: the prebuilt single-file `opencv.js` is 10,872,779 bytes (fails `examples/02-check-file-sizes.mjs`). The D4 split pair is `opencv.wasm` 7,985,650 + `opencv.js` 225,268 bytes (passes).

## HTTPS
Source: [Netlify, HTTPS (SSL)](https://docs.netlify.com/manage/domains/secure-domains-with-https/https-ssl/)

> "When you create a new site on Netlify, it's instantly secured at the Netlify-generated URL … If you add a custom domain, we will automatically provision a certificate with Let's Encrypt, enabling HTTPS on your domain."

This is required for `getUserMedia`, service workers and `navigator.storage.persist()`.

## Deploys and rollback
Source: [Netlify, Manage deploys](https://docs.netlify.com/deploy/manage-deploys/manage-deploys-overview/)

- "From the Deploys tab … you can browse any deploy you've ever made and preview it from a unique URL."
- Rollback: "publish one of the previous deploys … Use the Publish Deploy button on the detail page of any successful deploy. This doesn't trigger a new deploy but instead publishes a previous atomic deploy that is still available to you. Rollbacks are instantaneous."
- Locked deploys: "You can lock a deploy by disabling auto publishing … select Lock to stop auto publishing."

## Release checklist
1. `node knowledge/netlify-release-engineer/examples/02-check-file-sizes.mjs public`: every file < 10 MB.
2. `node knowledge/netlify-release-engineer/examples/01-headers-lint.mjs public/_headers`: effective headers correct.
3. On the deploy preview, `curl -sI <preview>/vendor/opencv/4.13.0/opencv.wasm` shows `content-type: application/wasm` and `cache-control: public, max-age=31536000, immutable`.
4. Reload in Chrome: the Wasm comes from the disk/memory cache, and there is no "streaming compile failed" warning.
5. Privacy go from privacy-security-reviewer. Publish. Know which deploy to "Publish Deploy" for rollback.
