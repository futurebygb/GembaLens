// Lints .claude/agents and .claude/skills against the rules in ../docs/01-*.md (run: node <this file> [dir]).
// No argument: self-test → ./good must be clean, ./bad must trip every rule.
import fs from 'node:fs'; import path from 'node:path'; import assert from 'node:assert/strict'; import { fileURLToPath } from 'node:url';

const AGENT_FIELDS = new Set(['name', 'description', 'tools', 'disallowedTools', 'model', 'permissionMode', 'maxTurns', 'autoCompactWindow', 'skills', 'mcpServers', 'hooks', 'memory', 'background', 'omitClaudeMd', 'effort', 'isolation', 'color', 'initialPrompt', 'experimental']);
function frontmatter(file) {           // tiny YAML subset: scalars and "- item" lists (enough for these files)
  const t = fs.readFileSync(file, 'utf8');
  if (!t.startsWith('---\n')) return { fm: null };
  const end = t.indexOf('\n---', 4), fm = {}; let key = null;
  for (const line of t.slice(4, end).split('\n')) {
    const m = line.match(/^([A-Za-z_][\w-]*):\s*(.*)$/);
    if (m) { key = m[1]; fm[key] = m[2] === '' ? [] : m[2]; } else if (/^\s*-\s+/.test(line) && Array.isArray(fm[key])) fm[key].push(line.replace(/^\s*-\s+/, '').trim());
  }
  return { fm };
}
export function lint(root) {
  const out = [], add = (rule, file, msg) => out.push({ rule, file: path.relative(root, file), msg });
  const skillsDir = path.join(root, '.claude/skills'), agentsDir = path.join(root, '.claude/agents');
  const skills = {};
  for (const d of fs.existsSync(skillsDir) ? fs.readdirSync(skillsDir) : []) {
    const f = path.join(skillsDir, d, 'SKILL.md'); const { fm } = frontmatter(f);
    skills[fm?.name || d] = fm;
    if (!fm?.description) add('skill-description', f, 'description is recommended');
    if (String(fm?.['disable-model-invocation']) === 'true') add('skill-not-preloadable', f, 'disable-model-invocation: true cannot be preloaded into subagents');
    if ((String(fm?.description || '') + String(fm?.when_to_use || '')).length > 1536) add('skill-description-length', f, '> 1,536 chars is truncated');
  }
  for (const a of fs.existsSync(agentsDir) ? fs.readdirSync(agentsDir) : []) {
    const f = path.join(agentsDir, a); const { fm } = frontmatter(f);
    if (!fm) { add('agent-frontmatter', f, 'opening --- must be line 1'); continue; }
    if (!fm.name) add('agent-name', f, 'name is required');
    else if (fm.name.includes(':') || fm.name.startsWith('-') || fm.name.length > 256) add('agent-name', f, `invalid name ${fm.name}`);
    if (!fm.description) add('agent-description', f, 'description is required (file is skipped otherwise)');
    for (const k of Object.keys(fm)) if (!AGENT_FIELDS.has(k)) add('agent-unknown-field', f, `unknown field "${k}" is silently ignored (camelCase?)`);
    for (const s of fm.skills || []) {
      if (!skills[s]) add('agent-missing-skill', f, `skill "${s}" not found`);
      else if (String(skills[s]['disable-model-invocation']) === 'true') add('agent-unpreloadable-skill', f, `skill "${s}" has disable-model-invocation`);
    }
    if ((fm.skills || []).length > 32) add('agent-too-many-skills', f, 'only the first 32 preload');
  }
  return out;
}
const here = path.dirname(fileURLToPath(import.meta.url));
if (process.argv[2]) { const r = lint(process.argv[2]); console.table(r); process.exit(r.length ? 1 : 0); }
const good = lint(path.join(here, 'good')), bad = lint(path.join(here, 'bad'));
assert.deepEqual(good, [], JSON.stringify(good));
const rules = new Set(bad.map((x) => x.rule));
for (const r of ['agent-name', 'agent-description', 'agent-unknown-field', 'agent-missing-skill', 'agent-unpreloadable-skill', 'skill-not-preloadable']) assert.ok(rules.has(r), 'expected ' + r);
console.table(bad);
console.log(`OK: good sample clean; bad sample tripped ${rules.size} rules`);
