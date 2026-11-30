# Knowledge: privacy-security-reviewer

Scope: MDN getUserMedia, secure contexts, Permissions-Policy, CSP + OWASP client-side cheat sheets.

**Read every file here before answering** (the agent file `.claude/agents/privacy-security-reviewer.md` says so). Notes quote official sources and link them. Examples were run and verified in this repo on 2026-11-30.

## docs/
- [`01-getusermedia-secure-contexts-permissions-policy.md`](docs/01-getusermedia-secure-contexts-permissions-policy.md): Camera access: getUserMedia, secure contexts, Permissions-Policy (sources: developer.mozilla.org, docs.netlify.com)
- [`02-content-security-policy.md`](docs/02-content-security-policy.md): Content-Security-Policy for a static WebAssembly app (sources: cheatsheetseries.owasp.org, developer.mozilla.org)
- [`03-owasp-client-side-guidance.md`](docs/03-owasp-client-side-guidance.md): OWASP guidance for a client-side app (DOM XSS, IndexedDB, postMessage, third-party JS) (sources: cheatsheetseries.owasp.org)

## examples/
- `01-csp-permissions-policy.child.js`: supporting file
- `01-csp-permissions-policy.headers.json`: supporting file
- `01-csp-permissions-policy.html`: browser example (`node tools/run-knowledge-examples.cjs`)
- `02-fixtures`: fixture folder used by the examples
- `02-privacy-audit.mjs`: Node example (`node <file>`; also run by the runner)
