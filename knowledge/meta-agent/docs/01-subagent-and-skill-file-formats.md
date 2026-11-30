# Claude Code subagent and skill file formats (for the meta-agent)

Sources: [Claude Code, Create custom subagents](https://code.claude.com/docs/en/sub-agents) · [Claude Code, Extend Claude with skills](https://code.claude.com/docs/en/skills) (read 2026-11-30; local CLI 2.1.332)

## Subagent files (`.claude/agents/<name>.md`)
- "Subagent files use YAML frontmatter for configuration, followed by the system prompt in Markdown". "The body becomes the system prompt". Subagents "receive this system prompt plus basic environment details like the working directory, not the Claude Code system prompt."
- "Only `name` and `description` are required. Multi-word field names use camelCase, such as `maxTurns` and `disallowedTools`, and must match the table exactly: Claude Code ignores a field it doesn't recognize without reporting an error."
- Fields we use: `name` ("Unique identifier of at most 256 characters … Names can't contain `:`"), `description` ("When Claude should delegate to this subagent"), `tools` (comma-separated or YAML list; "Inherits every tool available to subagents if omitted"), `disallowedTools`, `model` (`sonnet`, `opus`, `haiku`, `fable`, a full ID, or `inherit`), `skills`, `memory` (`user`, `project`, `local`), `color` (`red`, `blue`, `green`, `yellow`, `purple`, `orange`, `pink`, `cyan`).
- **Files Claude Code skips:** no `name` (treated as documentation); an opening `---` that isn't the first line; a `name` starting with `-`, containing `:` or over 256 chars; a `name` without `description`; YAML that doesn't parse.
- Check: "run `claude plugin validate` against the directory, for example `.claude/agents`". It "doesn't flag a file whose frontmatter parses but has no `name`" (our `tools/validate-team.py` does).
- Live reload: "Claude Code watches `~/.claude/agents/` and `.claude/agents/` … the next delegation uses the updated definition, with no restart needed."

## Preloading skills into subagents
> "The full content of each listed skill is injected into the subagent's context at startup, up to the first 32 distinct names in the list. This field controls which skills are preloaded, not which skills the subagent can access … To prevent a subagent from invoking skills entirely, omit `Skill` from the `tools` list or add it to `disallowedTools`."

"You can't preload skills that set `disable-model-invocation: true`". Observed: preloading applies when the agent runs **as a subagent**, not under `claude --agent <name>` (see knowledge/orchestrator/docs/01).

## Skill files (`.claude/skills/<name>/SKILL.md`)
- "All fields are optional. Only `description` is recommended so Claude knows when to use the skill. A field name must match the table exactly, hyphens included". Fields are lowercase-hyphenated except `when_to_use`.
- `description` + `when_to_use` are "truncated at 1,536 characters in the skill listing". "Put the key use case first".
- `user-invocable: false`: "Claude Code hides it from the `/` menu … Use for background knowledge users shouldn't invoke directly." `disable-model-invocation: true` prevents auto-loading **and** preloading.
- `metadata`: "Free-form YAML map for your own key-value data … Claude Code doesn't act on its contents" (we store `skill-id`, `owner`, `shared-with`).
- Command name: "Frontmatter `name` or the directory name". A name can't contain `<`, `>`, control or zero-width characters, or double spaces.
- "Keep the body itself concise. Once a skill loads, its content stays in context across turns, so every line is a recurring token cost." Put large references in supporting files and link them from `SKILL.md`.
- Outside Claude Code (claude.ai uploads, the Skills API), only `name`, `description`, `license`, `compatibility`, `metadata`, `allowed-tools` are allowed.
