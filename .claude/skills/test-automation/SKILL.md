---
name: test-automation
description: 'Gemba Lens test automation: Vitest unit tests, Playwright browser tests in Chromium/WebKit/Firefox, fake camera, CI integration.'
when_to_use: Use when writing or running tests, setting up the test harness, or adding a CI check.
user-invocable: false
metadata:
  skill-id: S31
  owner: qa-test-engineer
  shared-with:
  - frontend-web-engineer
  - wasm-expert
  - indexeddb-expert
  - opencvjs-expert
  source: docs/expert-roster.md
---

# Test automation

- Dev-only tooling in `package.json` (never shipped): Vitest for pure logic (calibration math, scoring, path cleaning, migrations with fake-indexeddb), and Playwright for real-browser tests.
- Playwright: `webServer` (its `command` runs with cwd = the config's folder) + `baseURL`. Pin `@playwright/test` to the preinstalled `playwright` version. Projects for Chromium, WebKit and Firefox. Pass `--trace off` unless debugging. Working examples: knowledge/qa-test-engineer/examples. Fake camera: Chromium `--use-fake-device-for-media-stream --use-file-for-fake-video-capture=tests/fixtures/walk.y4m`.
- Required browser suites: OpenCV loads in the worker (split pair, `application/wasm`), 5S end-to-end on fixtures, Spaghetti on a synthetic clip, DB upgrade/blocked across two pages, export → clear → import round trip, privacy (no network to other origins, no Blob in `paths`).
- Every test references an acceptance-criterion ID (`AC-…`).
- CI: GitHub Actions on pull requests runs unit + Chromium Playwright. A full 3-browser run happens before release.
