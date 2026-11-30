# Camera access: getUserMedia, secure contexts, Permissions-Policy

## getUserMedia()
Source: [MDN, MediaDevices: getUserMedia()](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia)

- "Secure context: This feature is available only in secure contexts (HTTPS)".
- "prompts the user for permission to use a media input which produces a MediaStream".
- "If the user denies permission, or matching media is not available, then the promise is rejected with NotAllowedError or NotFoundError DOMException respectively."
- "in insecure contexts, navigator.mediaDevices is undefined, preventing access to getUserMedia()". Calling it there gives a `TypeError`.
- "getUserMedia() must always get user permission before opening any media gathering input such as a webcam or microphone."
- "Browsers are required to display an indicator that shows that a camera or microphone is in use".
- "Only a window's top-level document context for a valid origin can even request permission to use getUserMedia(), unless the top-level context expressly grants permission for a given <iframe> to do so using Permissions Policy."
- Constraints: plain values and `ideal` are preferences; "the keywords min, max, and exact … are inherently mandatory". If they can't be met, "the returned promise will be rejected with OverconstrainedError".

## Secure contexts
Source: [MDN, Secure contexts](https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/Secure_Contexts)

> "A secure context is an environment such as a Window or Worker which meets a defined standard of authentication and confidentiality."

Potentially trustworthy: `https`, `wss`, `file` schemes, hosts `127.0.0.0/8`, `::1/128`, and `localhost`. Check with `window.isSecureContext` / `WorkerGlobalScope.isSecureContext`. Netlify serves every site over HTTPS ([Netlify HTTPS](https://docs.netlify.com/manage/domains/secure-domains-with-https/https-ssl/): "When you create a new site on Netlify, it's instantly secured at the Netlify-generated URL").

## Permissions-Policy
Source: [MDN, Permissions-Policy header](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Permissions-Policy)

> "The HTTP Permissions-Policy response header provides a mechanism to allow and deny the use of browser features in a document or within any <iframe> elements in the document."

- Allowlist values: `*`, `self` ("allowed in this document, and in all nested browsing contexts (<iframe>s) in the same origin only"), `src`, origins, and `()` (empty: none). "The values * and () may only be used on their own".
- `camera`: "Controls whether the current document is allowed to use video input devices. The Promise returned by getUserMedia() will reject with a NotAllowedError DOMException if the permission is not allowed."
- `microphone` and `geolocation` work the same way for audio input and location.

## Proven in `../examples/01-csp-permissions-policy.html` (Chromium, fake camera)
| Response header | getUserMedia result |
|---|---|
| `Permissions-Policy: camera=()` | `NotAllowedError` |
| `Permissions-Policy: camera=(self), microphone=(), geolocation=()` | granted; after `track.stop()` every track is `ended` |

**Gemba Lens policy:** `Permissions-Policy: camera=(self), microphone=(), geolocation=()` on every page. Audio is never requested (`audio: false`). Tracks are stopped at session end and on `pagehide`.
