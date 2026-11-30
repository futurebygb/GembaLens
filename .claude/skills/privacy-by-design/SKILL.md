---
name: privacy-by-design
description: 'Privacy by design for Gemba Lens: prove that no video, frames or faces are stored or sent, data minimization, camera release, honest consent copy.'
when_to_use: Use when touching media, storage schemas, network code or privacy wording, and for every release privacy audit.
user-invocable: false
metadata:
  skill-id: S36
  owner: privacy-security-reviewer
  shared-with:
  - opencvjs-expert
  - frontend-web-engineer
  - indexeddb-expert
  - ux-designer-apple-hig
  source: docs/expert-roster.md
---

# Privacy by design (docs/04 §8)

Invariants (each needs an automated check):
1. No `MediaRecorder` anywhere (grep in CI).
2. The `paths` store schema has no Blob/ImageData/ArrayBuffer-of-pixels fields. A test rejects them.
3. The worker never posts pixel buffers back for storage. Only points, stats and the heatmap grid persist.
4. No requests to any origin but our own (Playwright network assertion). CSP `connect-src 'self'`.
5. Camera tracks are stopped on session end, navigation and `pagehide`.
6. The Spaghetti backdrop is a blank feet grid (D5), so no workplace or person imagery is stored for paths.
7. 5S photos are the user's intentional pictures of a work area. The UI advises taking them without people in frame.

Release audit: run the checks, read the diff for new data flows, verify the privacy copy matches reality, and record go/no-go in `docs/privacy.md`.
