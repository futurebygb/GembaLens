# Gemba Lens: guide for Claude

Gemba Lens is a Lean workplace toolkit that runs **100% in the browser**: **5S Snap** (standard photo + zones → aligned audits → OK / missing / out-of-place → score), **Spaghetti Diagram** (overhead video/webcam → walking path + heatmap in feet; only path points are stored), and a **Kaizen Report** comparing before vs. after. Research and design context lives in [`docs/`](docs/README.md).

## Binding decisions (full table: `docs/README.md`)
D1 static site on Netlify: no servers, functions, API keys or third-party runtime requests · D2 OpenCV.js runs as WebAssembly in a classic Web Worker, never on the main thread · D3 IndexedDB holds the work-area library · D4 the **prebuilt** OpenCV.js split into `opencv.js` + `opencv.wasm` under `public/vendor/opencv/<version>/` (no emsdk build) · D5 the spaghetti backdrop is a blank feet grid · D6 two-point calibration in v1 · D7 strict CSP on pages; only the CV worker's own CSP adds `'unsafe-eval'` (OpenCV.js Embind needs it).

## Run, test, deploy
`npm install` then `npm start` (http://localhost:4173, applies `public/_headers`) · `npm test` (unit + Chromium Playwright) · Netlify publishes `public/` with no build step (`netlify.toml`). Details: `README.md`.

## The team
This repository is built by a team of 12 project subagents (`.claude/agents/`), each preloaded with its skills (`.claude/skills/`) through the `skills:` field. Roles, one-line jobs and the skills matrix are in [`docs/expert-roster.md`](docs/expert-roster.md). Each agent's model (opus / sonnet / haiku), first name and personality are in [`docs/agent-brains.md`](docs/agent-brains.md).

| Agent | Name | Model | Role |
|---|---|---|---|
| `orchestrator` | Mira | opus | Runs the team: plans, dispatches experts, routes handoffs, gates, signs off |
| `meta-agent` | Quill | sonnet | Builds and maintains the agents and skills themselves |
| `opencvjs-expert` | Otto | opus | All computer vision (5S Snap and Spaghetti pipelines) |
| `wasm-expert` | Tess | opus | OpenCV vendoring/loader, Web Worker + RPC, Wasm memory, performance |
| `indexeddb-expert` | Dana | sonnet | On-device library: schema, migrations, transactions, export/import |
| `lean-ci-expert` | Kai | sonnet | 5S, spaghetti diagrams, 8 wastes, kaizen metrics, honest claims |
| `ui-designer-apple-liquid-glass` | Sable | sonnet | Visual design: Liquid Glass tokens and components |
| `ux-designer-apple-hig` | Wren | sonnet | Flows, interactions, accessibility, copy (Apple HIG) |
| `frontend-web-engineer` | Rio | sonnet | App shell, screens, Canvas editors, media capture, service worker |
| `qa-test-engineer` | Vera | sonnet | Tests, CV fixtures and accuracy, leak/perf soaks, runbook checks |
| `netlify-release-engineer` | Bo | haiku | Netlify config and headers, CI, deploy, rollback |
| `privacy-security-reviewer` | Juno | sonnet | Privacy and security audits, release go/no-go |

## Agent knowledge
Each agent has `knowledge/<agent-name>/docs/` (notes from official documentation, with source links) and `knowledge/<agent-name>/examples/` (small verified examples). Every agent file says: **read your whole knowledge folder before answering, and prefer it over memory.** Index and verification results: [`knowledge/README.md`](knowledge/README.md). Run the examples with `OPENCV_DIR=<split opencv> node tools/run-knowledge-examples.cjs`.

## How the team works
- **The orchestrator runs the team.** For any multi-step Gemba Lens work, hand the request to the `orchestrator` subagent, or start a session as it with `claude --agent orchestrator`. When it runs as the main session agent, its `Agent(...)` allowlist limits it to the 11 experts. Its skills are preloaded only when it runs as a subagent; as the main session it loads them with the Skill tool (its prompt says so). Experts always run as subagents, so their skills are preloaded.
- **The orchestrator runs experts in parallel.** Tasks with no dependency on each other, and with no files in common, are dispatched at the same time (several Agent calls in one message). Only truly dependent tasks run in sequence. Typical waves are listed in the `project-orchestration` skill.
- **Agents hand work to each other through the orchestrator.** Experts cannot spawn agents (`Agent` is in their `disallowedTools`). Each expert ends its reply with a `HANDOFF` block (status, summary, artifacts, contracts, `needs:` addressed to other agents, risks). The orchestrator reads it and dispatches the named agents with the relevant contract text. Experts never call each other directly.
- **File ownership keeps parallel work safe.** Each path has one owning agent (map in the `gemba-lens-domain` skill). An agent that needs a change elsewhere requests it in its HANDOFF.
- Nothing ships without the qa-test-engineer's results and the privacy-security-reviewer's go.

## Working rules for everyone (including the main session)
- Follow D1–D6. To change one, record a new decision in `docs/README.md` first.
- Every `cv.Mat` and OpenCV object is `.delete()`d. Per-frame loops allocate nothing (docs/05).
- Never store or transmit video frames or faces. No `MediaRecorder`. Stop camera tracks when done.
- Keep every deployed file under 10 MB (Netlify guidance).
- After changing agents or skills, run `python3 tools/validate-team.py` and `claude plugin validate .claude/agents`. After changing knowledge examples, run `tools/run-knowledge-examples.cjs`.
