---
name: project-orchestration
description: 'Plan and run the Gemba Lens agent team: phase plans, work breakdown, parallel dispatch of experts, quality gates and release sign-off.'
when_to_use: Use when planning a phase, splitting a feature into expert tasks, deciding what can run in parallel, or checking a phase exit gate.
user-invocable: false
metadata:
  skill-id: S01
  owner: orchestrator
  shared-with:
  - meta-agent
  source: docs/expert-roster.md
---

# Project orchestration

## Phases and exit gates (docs/expert-roster.md §4)
| Phase | Lead | Exit gate |
|---|---|---|
| 0 Team setup | meta-agent | Agents, skills and handoff template exist and load |
| 1 Design | ux-designer-apple-hig, ui-designer-apple-liquid-glass | Flows + tokens + component specs approved; Lean wording approved by lean-ci-expert |
| 2 Foundations | wasm-expert, indexeddb-expert, netlify-release-engineer | Split OpenCV vendored with SHA-256; worker + RPC + loader; DB v1; `_headers` on a deploy preview |
| 3 Build | opencvjs-expert (engines), frontend-web-engineer (screens) | 5S Snap, Spaghetti, Library, Kaizen Report work end to end on the preview |
| 4 Test | qa-test-engineer | Golden fixtures pass; no heap growth in a 10-min video soak; WCAG 2.2 AA; privacy audit passes |
| 5 Deploy | netlify-release-engineer | Production headers verified; rollback tested; privacy go; orchestrator sign-off |

## Dispatch rules
1. Break work into tasks that each have **one owning agent**, a clear input, a clear deliverable (file paths), and acceptance criteria.
2. Tasks with no dependency between them run **in parallel**: issue all of those Agent calls in the **same message**.
3. Dependent tasks run in sequence. Pass the upstream agent's HANDOFF block into the downstream agent's prompt (agents start with a fresh context and see nothing else).
4. Parallel tasks must touch **disjoint files**. Use the file-ownership map in `gemba-lens-domain`. If two tasks need the same file, sequence them.
5. Keep prompts self-contained: goal, relevant decisions (D1–D6), file paths, acceptance criteria, and what to return.
6. At most ~6 experts in flight at once (the hard limit is 20). Each returned report costs context, so ask for concise HANDOFF blocks.

## Typical parallel waves
- **Design:** ux-designer-apple-hig ‖ ui-designer-apple-liquid-glass ‖ lean-ci-expert (vocabulary/metrics) ‖ privacy-security-reviewer (privacy UX), then a reconciliation pass.
- **Foundations:** wasm-expert ‖ indexeddb-expert ‖ netlify-release-engineer ‖ qa-test-engineer (harness).
- **Build:** opencvjs-expert (5S engine) ‖ opencvjs-expert (Spaghetti engine, a separate instance) ‖ frontend-web-engineer (screens against agreed RPC/DB contracts).
- **Verify:** qa-test-engineer ‖ privacy-security-reviewer ‖ lean-ci-expert (acceptance) ‖ ux-designer-apple-hig (usability/a11y review).
