---
name: gemba-lens-domain
description: 'Gemba Lens baseline: what the app is, the binding decisions, repo layout, file ownership and the team handoff protocol. Every agent needs this.'
when_to_use: Use at the start of any Gemba Lens task, when unsure which agent owns a file, or when writing a HANDOFF block.
user-invocable: false
metadata:
  skill-id: S05
  owner: orchestrator
  shared-with:
  - all other agents
  source: docs/expert-roster.md
---

# Gemba Lens domain and team protocol

## Product
Browser-only Lean toolkit for one work area at a time. All CV runs locally; nothing is uploaded.
- **5S Snap:** standard photo + named zones → audit photo aligned (ORB + homography, manual 4-corner fallback) → lighting-normalized diff → each zone OK / missing / out of place → 5S Snap score. (docs/03)
- **Spaghetti Diagram:** overhead video or webcam → MOG2 → person centroid per frame → path + heatmap on a blank feet grid → feet via two-point calibration. **Only path points are stored.** (docs/04)
- **Library + Kaizen Report:** per work area, before vs. after (score, walking distance). (docs/01, 06)

## Binding decisions (docs/README.md)
D1 static Netlify site, no servers/API keys/third-party requests · D2 OpenCV.js Wasm in a classic Web Worker · D3 IndexedDB · D4 prebuilt OpenCV.js split into `opencv.js` + `opencv.wasm` under `public/vendor/opencv/<version>/` · D5 blank feet grid · D6 two-point calibration.

## Repo layout and file ownership (parallel work must stay in your own paths)
| Path | Owner |
|---|---|
| `CLAUDE.md`, `docs/README.md` (decisions/index) | orchestrator |
| `.claude/**`, `tools/validate-team.py`, `docs/agent-evals.md` | meta-agent |
| `public/js/cv/**` | opencvjs-expert |
| `public/js/worker/**`, `public/vendor/opencv/**`, `tools/split-opencv.py` | wasm-expert |
| `public/js/db/**` | indexeddb-expert |
| `docs/lean/**` | lean-ci-expert |
| `public/css/tokens.css`, `docs/design/visual/**` | ui-designer-apple-liquid-glass |
| `docs/design/ux/**` | ux-designer-apple-hig |
| `public/index.html`, `public/js/ui/**`, `public/js/app.js`, `public/css/**` (except tokens), `public/sw.js` | frontend-web-engineer |
| `tests/**`, `package.json` (dev deps only) | qa-test-engineer |
| `public/_headers`, `netlify.toml`, `.github/workflows/**` | netlify-release-engineer |
| `docs/privacy.md` | privacy-security-reviewer |
Need a change in someone else's path? Don't edit it. Request it in your HANDOFF.

## Handoff protocol (all work flows through the orchestrator)
Experts never call each other. Finish your task, then end your reply with:
```
HANDOFF
status: DONE | PARTIAL | BLOCKED
summary: <2–4 lines>
artifacts: <files created/changed>
contracts: <APIs, message shapes, schemas others must follow>
needs:
  - to: <agent-name>  what: <request>  why: <reason>
risks/open questions: <list or none>
```
The orchestrator reads it, routes `needs` to the named agents (in parallel where independent), and passes the relevant contract text along.
