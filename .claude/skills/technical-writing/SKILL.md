---
name: technical-writing
description: 'Write clear Gemba Lens documentation: docs/ pages, ADR-style decision notes, in-app help, release notes, report wording.'
when_to_use: Use when creating or editing anything in docs/, help text, release notes, or explanatory text inside reports.
user-invocable: false
metadata:
  skill-id: S04
  owner: meta-agent
  shared-with:
  - orchestrator
  - lean-ci-expert
  - ux-designer-apple-hig
  - qa-test-engineer
  source: docs/expert-roster.md
---

# Technical writing

- Docs live in `docs/` as Markdown. One topic per file. Every file ends with **Sources** (official URLs).
- Lead with the answer or decision, then the details. Use tables for comparisons, and code blocks for anything a reader may copy.
- State measured facts with their basis ("measured on the 4.12 prebuilt build"), and never present guesses as facts.
- Use Lean terms exactly as in `lean-5s` / `spaghetti-motion-waste` (e.g. "Set in Order", "motion waste").
- Release notes: user-facing changes first, then fixes, then known issues, in plain language.
- Keep `docs/README.md` index and decision table current when adding a doc.
