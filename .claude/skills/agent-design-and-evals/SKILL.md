---
name: agent-design-and-evals
description: Design, tune and evaluate the Gemba Lens subagents and skills in .claude/agents and .claude/skills.
when_to_use: Use when adding, changing or retiring an agent or skill, when an agent's output quality drops, or when validating the .claude configuration.
user-invocable: false
metadata:
  skill-id: S03
  owner: meta-agent
  shared-with:
  - orchestrator
  source: docs/expert-roster.md
---

# Agent design and evals

## Formats (Claude Code docs: sub-agents, skills)
- Agent: `.claude/agents/<name>.md`, YAML frontmatter then the system prompt. Required: `name`, `description`. Used here: `tools`, `disallowedTools`, `model`, `skills`, `memory`, `color`. Unknown fields are silently ignored, so spell them exactly (camelCase).
- `skills:` preloads the **full** SKILL.md content at startup (first 32 names only). Skills with `disable-model-invocation: true` cannot be preloaded, so never set it on team skills.
- Skill: `.claude/skills/<name>/SKILL.md`. Frontmatter fields are lowercase-hyphenated (`when_to_use` is the exception). `description` + `when_to_use` are truncated at 1,536 chars, so put the key use first. Keep bodies concise (they stay in context), and move detail into `docs/` or supporting files.
- `Agent(a, b)` in `tools` restricts spawnable types **only** when the agent runs as the main thread (`claude --agent orchestrator`). In a subagent, the list is ignored and nesting depth applies (default 3 levels).

## Team invariants (check after every change)
1. Every agent in `docs/expert-roster.md` has a file, and every skill S01–S37 has a directory.
2. Each agent's `skills:` equals the owned + shared skills in roster §3.
3. Only the orchestrator has the `Agent` tool. Experts list `Agent` in `disallowedTools` (handoffs go through the orchestrator).
4. Frontmatter parses: run `claude plugin validate .claude/agents` and the YAML check in `tools/validate-team.py`.

## Evals
For each agent, keep 2–3 representative task prompts with expected HANDOFF content in `docs/agent-evals.md`. Re-run them after prompt changes and compare.
