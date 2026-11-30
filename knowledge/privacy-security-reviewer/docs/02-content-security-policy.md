# Content-Security-Policy for a static WebAssembly app

## What CSP is for (MDN)
Source: [MDN, Content Security Policy (CSP)](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CSP)

- "This is mainly used as a defense against cross-site scripting (XSS) attacks". It also helps against clickjacking and helps ensure pages load over HTTPS.
- "By controlling resource loads, a CSP can provide a defense in depth against XSS, protecting the website even if sanitization fails."
- `default-src` "sets a fallback policy for all resources whose directives are not explicitly listed."
- "Warning: Developers should avoid 'unsafe-inline', because it defeats much of the purpose of having a CSP."
- "if a CSP contains either a default-src or a script-src directive, then eval() and similar APIs will not be allowed to execute."
- "CSP can be deployed in report-only mode. The policy is not enforced, but any violations are sent to the reporting endpoint". "If both a Content-Security-Policy-Report-Only header and a Content-Security-Policy header are present in the same response, both policies are honored."

## WebAssembly and CSP
Source: [MDN, CSP script-src](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Content-Security-Policy/script-src)

> "The 'wasm-unsafe-eval' source expression controls WebAssembly execution. If a page has a CSP header and 'wasm-unsafe-eval' isn't specified in the script-src directive, WebAssembly is blocked from loading and executing on the page."

**Proven** (`../examples/01-csp-permissions-policy.html`): `script-src 'self'` → `WebAssembly.instantiate` throws `CompileError`. `script-src 'self' 'wasm-unsafe-eval'` → the module runs.

## OWASP CSP Cheat Sheet
Source: [OWASP, Content Security Policy Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Content_Security_Policy_Cheat_Sheet.html)

- "Send a Content-Security-Policy HTTP response header from your web server. Using a header is the preferred way and supports the full CSP feature set. Send it in all HTTP responses, not just the index page."
- Report-Only "is often used as a precursor to utilizing CSP in blocking mode ("fail closed")".
- With a `<meta>` tag you lose "framing protections, sandboxing, or a CSP violation logging endpoint".
- "DO NOT use X-Content-Security-Policy or X-WebKit-CSP."
- Use `object-src 'none'`, restrict `base-uri`, and use `frame-ancestors` ("restricts the URLs that can embed the requested resource"; it "doesn't fallback to the default-src directive" and is ignored in a `<meta>` tag).
- Sample policy: `default-src 'self'; frame-ancestors 'self'; form-action 'self';`

## Gemba Lens CSP (set in Netlify `_headers`, as a header)
```
default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self'; img-src 'self' blob: data:;
media-src 'self' blob: mediastream:; connect-src 'self'; style-src 'self'; object-src 'none';
base-uri 'self'; frame-ancestors 'none'
```
Roll it out as `Content-Security-Policy-Report-Only` on deploy previews first, then enforce. No inline scripts (put JS in files), no `eval`, no third-party origins.
