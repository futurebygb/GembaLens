# Claude Code subagents: delegation, parallelism, context (for the orchestrator)

Source: [Claude Code docs, Create custom subagents](https://code.claude.com/docs/en/sub-agents) (read 2026-11-30, Claude Code 2.1.332 in this environment)

## Fresh context: the most important fact for writing prompts
> "Each subagent starts with a fresh, isolated context window. It doesn't see your conversation history, the skills you've already invoked, or the files Claude has already read. Claude composes a delegation message that summarizes the task, and the subagent works from there."

A non-fork subagent starts with: its own system prompt, the **task message** you write, the CLAUDE.md files, a git status snapshot, and its **preloaded skills** (the `skills:` field).
**So every dispatch prompt must be self-contained:** goal, decisions D1–D6 that matter, contract text from earlier HANDOFFs (pasted, not referenced), file paths, acceptance criteria, and "end with a HANDOFF block".

## Parallel and chained work
- "**Run parallel research.** For independent investigations, spawn multiple subagents to work simultaneously … Each subagent explores its area independently, then Claude synthesizes the findings."
- "When subagents complete, their results return to your main conversation. Running many subagents that each return detailed results can consume significant context". So ask for **concise** HANDOFF blocks.
- "**Chain subagents.** For multi-step workflows, ask Claude to use subagents in sequence. Each subagent completes its task and returns results to Claude, which then passes relevant context to the next subagent." This is exactly our handoff routing.
- Background: "With nothing configured, a subagent other than web-fetch that Claude spawns from your main conversation starts in the background."

## Limits
- Concurrency: "By default, when 20 subagents are running in a session, spawning another with the Agent tool fails with `Concurrent subagent limit reached`, and the error tells Claude not to retry." (Configurable with `CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS`.) **GL:** keep about 6 in flight.
- Nesting: "By default, a subagent can spawn subagents of its own, up to three layers below the main conversation." Run from the main conversation, the orchestrator is layer 1 and the experts are layer 2.

## Restricting who can be spawned
> "When an agent runs as the main thread with `claude --agent`, it can spawn subagents using the Agent tool. To restrict which subagent types it can spawn, use `Agent(agent_type)` syntax in the `tools` field."

> "The `Agent(agent_type)` allowlist syntax applies only to an agent running as the main thread with `claude --agent`. In a subagent definition, listing `Agent` in `tools` lets that subagent spawn subagents of its own while the depth limit allows it, but any type list inside the parentheses is ignored."

> "If you omit `Agent` from the `tools` list entirely, the agent can't spawn any subagents with the Agent tool." (Our experts also list `Agent` in `disallowedTools`.)

## Skills when running as the main thread
Observed in this repo (2026-11-30): with `claude --agent orchestrator`, the agent's `skills:` were **not** preloaded, so the orchestrator prompt tells it to load `gemba-lens-domain`, `project-orchestration` and `decision-management` with the Skill tool first. As a subagent, preloading worked (verified with netlify-release-engineer: exactly its 6 skills).

## Invoking the team
- Natural language: "Use the orchestrator subagent to …"
- @-mention: `@"orchestrator (agent)" …`
- Session-wide: `claude --agent orchestrator`, or `{"agent": "orchestrator"}` in `.claude/settings.json`.
