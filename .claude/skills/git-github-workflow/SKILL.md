---
name: git-github-workflow
description: 'Git/GitHub workflow for Gemba Lens: branches, pull requests, reviews, CI gates, vendored files, commit hygiene.'
when_to_use: Use when committing, opening or reviewing a PR, or changing CI.
user-invocable: false
metadata:
  skill-id: S35
  owner: netlify-release-engineer
  shared-with:
  - orchestrator
  - opencvjs-expert
  - wasm-expert
  - indexeddb-expert
  - frontend-web-engineer
  - qa-test-engineer
  source: docs/expert-roster.md
---

# Git/GitHub workflow

- `main` is always deployable (Netlify production). Work happens on short-lived branches → PR → deploy preview → checks → review → squash merge.
- PR checklist: linked task/AC IDs, tests added/updated, the Netlify preview link, screenshots for UI, and a privacy note if data handling changed.
- Required checks: unit + Chromium Playwright, the `_headers` lint, and the agent-config validation (`tools/validate-team.py`).
- Vendored files (`public/vendor/**`) change only with `SOURCE.md` (version + SHA-256) in the same PR. Keep every file < 10 MB.
- Commit messages: imperative subject ≤ 72 chars, body says why.
- Never commit secrets (there should be none: D1), real people's video, or face images.
