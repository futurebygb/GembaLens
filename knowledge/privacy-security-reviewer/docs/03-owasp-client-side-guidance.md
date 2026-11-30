# OWASP guidance for a client-side app (DOM XSS, IndexedDB, postMessage, third-party JS)

## DOM-based XSS
Source: [OWASP, DOM based XSS Prevention Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/DOM_based_XSS_Prevention_Cheat_Sheet.html)

- Dangerous HTML methods: `element.innerHTML = …`, `element.outerHTML = …`, `document.write(…)`, `document.writeln(…)`.
- "The most fundamental safe way to populate the DOM with untrusted data is to use the safe assignment property textContent." `element.textContent = untrustedData;  //does not execute code`
- "GUIDELINE #1 - Untrusted data should only be treated as displayable text".
- "element.setAttribute is only safe for a limited number of attributes. Dangerous attributes include any attribute that is a command execution context, such as onclick or onblur."
- "It is always a bad idea to use a user-controlled input in dangerous sources such as eval."

**GL:** work-area names, zone names, notes and imported JSON are untrusted. Render them with `textContent` only.

## Client-side databases (IndexedDB)
Source: [OWASP, HTML5 Security Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/HTML5_Security_Cheat_Sheet.html)

- "The current standard for client-side structured storage is IndexedDB".
- "A user or process with access to the browser profile can read or modify stored data; do not assume IndexedDB provides confidentiality. Avoid storing session tokens, credentials, or other secrets there."
- "A single Cross-Site Scripting vulnerability can read or write any data in IndexedDB; treat its contents as untrusted input on read."
- "Apply the same input validation and output encoding rules to data coming from IndexedDB as you would to data coming from the network."

## postMessage (also applies to worker messages)
Same source:
- "When posting a message, explicitly state the expected origin as the second argument to postMessage rather than *" (for windows and iframes).
- "Perform input validation on the data attribute".
- "Both pages should only interpret the exchanged messages as data. Never evaluate passed messages as code (e.g. via eval()) or insert it to a page DOM (e.g. via innerHTML)".

**GL:** the CV worker is same-origin and dedicated. Still, validate RPC message `type` against an allowlist and never render worker output as HTML.

## Third-party JavaScript
Source: [OWASP, Third Party JavaScript Management Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Third_Party_Javascript_Management_Cheat_Sheet.html)

Three risks: "The loss of control over changes to the client application, The execution of arbitrary code on client systems, The disclosure or leakage of sensitive information to 3rd parties." Defenses include "in-house script mirroring (to prevent alterations by 3rd parties), sub-resource integrity (to enable browser-level interception) and secure transmission". "Subresource Integrity will ensure that only the code that has been reviewed is executed."

**GL:** D1 already requires vendoring (in-house mirroring). Record the SHA-256 of `opencv.js` / `opencv.wasm` in `SOURCE.md` and re-verify on upgrade. The scanner in `../examples/02-privacy-audit.mjs` flags any runtime URL to another origin.

## Release audit checklist (evidence required for each)
1. Scanner clean on `public/` (`node …/02-privacy-audit.mjs public`): no MediaRecorder, no HTML sinks, no eval, no third-party URLs.
2. Playwright: no network request leaves the origin during a full 5S + Spaghetti session.
3. Headers on the deploy preview: CSP (with `'wasm-unsafe-eval'`, no `'unsafe-inline'`), `Permissions-Policy: camera=(self), microphone=(), geolocation=()`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`.
4. The `paths` schema has no image/Blob fields, and a test proves that a Blob is rejected.
5. Camera tracks end after a session (`readyState === 'ended'`).
6. Privacy copy in the UI matches the above. Record go/no-go in `docs/privacy.md`.
