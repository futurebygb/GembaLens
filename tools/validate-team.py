#!/usr/bin/env python3
"""Validate the Gemba Lens agent team configuration.

Checks .claude/agents/*.md and .claude/skills/*/SKILL.md against
docs/expert-roster.md (the source of truth) and the Claude Code rules for
subagents and skills. Exit code 0 = OK, 1 = problems found.

Usage: python3 tools/validate-team.py   (run from the repository root)
Requires: PyYAML (pip install pyyaml)
"""
import pathlib
import re
import sys

import yaml

ROOT = pathlib.Path(__file__).resolve().parent.parent
ABBR = {'ORC': 'orchestrator', 'META': 'meta-agent', 'CV': 'opencvjs-expert', 'WASM': 'wasm-expert',
        'IDB': 'indexeddb-expert', 'LEAN': 'lean-ci-expert', 'SABLE': 'ui-designer-apple-liquid-glass',
        'WREN': 'ux-designer-apple-hig', 'FE': 'frontend-web-engineer', 'QA': 'qa-test-engineer',
        'REL': 'netlify-release-engineer', 'PRIV': 'privacy-security-reviewer'}
problems = []


def frontmatter(path):
    text = path.read_text(encoding='utf-8')
    if not text.startswith('---\n'):
        problems.append(f'{path}: opening --- must be the first line')
        return {}
    end = text.find('\n---\n', 4)
    try:
        return yaml.safe_load(text[4:end]) or {}
    except yaml.YAMLError as e:
        problems.append(f'{path}: YAML does not parse: {e}')
        return {}


# --- roster (source of truth)
roster = (ROOT / 'docs/expert-roster.md').read_text(encoding='utf-8')
catalog = {}  # skill id -> owner agent
for line in roster.splitlines():
    m = re.match(r'\| (S\d\d) \| [^|]+ \| [^|]+ \| (\w+) \|', line)
    if m:
        catalog[m.group(1)] = ABBR[m.group(2)]
expected = {}  # agent -> set of skill ids (owned + shared)
for line in roster.splitlines():
    m = re.match(r'\| A\d+ (\w+) \(.*?\) \| ([^|]+) \| ([^|]+) \|', line)
    if m:
        expected[ABBR[m.group(1)]] = set(re.findall(r'S\d\d', m.group(2) + m.group(3)))

# --- skills
skills = {}  # name -> (id, owner)
for p in sorted((ROOT / '.claude/skills').glob('*/SKILL.md')):
    fm = frontmatter(p)
    name = fm.get('name', p.parent.name)
    if name != p.parent.name:
        problems.append(f'{p}: name {name!r} differs from directory name')
    if not fm.get('description'):
        problems.append(f'{p}: missing description')
    if len(str(fm.get('description', '')) + str(fm.get('when_to_use', ''))) > 1536:
        problems.append(f'{p}: description + when_to_use exceed 1,536 characters')
    if fm.get('disable-model-invocation') in (True, 'true'):
        problems.append(f'{p}: disable-model-invocation prevents preloading into subagents')
    meta = fm.get('metadata') or {}
    sid, owner = meta.get('skill-id'), meta.get('owner')
    if catalog.get(sid) != owner:
        problems.append(f'{p}: metadata skill-id/owner {sid}/{owner} does not match roster ({catalog.get(sid)})')
    skills[name] = (sid, owner)
missing_ids = set(catalog) - {v[0] for v in skills.values()}
if missing_ids:
    problems.append(f'skills missing for roster ids: {sorted(missing_ids)}')
id2name = {v[0]: k for k, v in skills.items()}

# --- agents
agents = {}
for p in sorted((ROOT / '.claude/agents').glob('*.md')):
    fm = frontmatter(p)
    name = fm.get('name')
    if not name or not fm.get('description'):
        problems.append(f'{p}: name and description are required')
        continue
    if ':' in name or name.startswith('-'):
        problems.append(f'{p}: invalid name {name!r}')
    agents[name] = fm
    listed = fm.get('skills') or []
    if len(listed) > 32:
        problems.append(f'{p}: more than 32 skills (only the first 32 preload)')
    for s in listed:
        if s not in skills:
            problems.append(f'{p}: skill {s!r} does not exist in .claude/skills')
    want = {id2name.get(i) for i in expected.get(name, set())}
    if set(listed) != want:
        problems.append(f'{p}: skills differ from roster: missing {sorted(want - set(listed))}, extra {sorted(set(listed) - want)}')
    tools = str(fm.get('tools') or '')
    has_agent = bool(re.search(r'\bAgent\b', tools)) or not tools
    blocked = 'Agent' in str(fm.get('disallowedTools') or '')
    if name == 'orchestrator':
        if 'Agent' not in tools:
            problems.append(f'{p}: orchestrator must have the Agent tool')
    elif has_agent and not blocked:
        problems.append(f'{p}: experts must not spawn agents (add Agent to disallowedTools)')
# --- brains: model must be opus/sonnet/haiku and match docs/agent-brains.md
brains = {}
for line in (ROOT / 'docs/agent-brains.md').read_text(encoding='utf-8').splitlines():
    m = re.match(r'\| `([\w-]+)` \(.*?\) \| \*\*(\w+)\*\* \| `(\w+)` \|', line)
    if m:
        brains[m.group(1)] = (m.group(2), m.group(3))
for name, fm in agents.items():
    model = fm.get('model')
    if model not in ('opus', 'sonnet', 'haiku'):
        problems.append(f'{name}: model must be opus, sonnet or haiku (got {model!r})')
    if name not in brains:
        problems.append(f'{name}: missing from docs/agent-brains.md')
    elif brains[name][1] != model:
        problems.append(f'{name}: model {model} differs from docs/agent-brains.md ({brains[name][1]})')
    elif f"Your name is **{brains[name][0]}**" not in (ROOT / '.claude/agents' / f'{name}.md').read_text(encoding='utf-8'):
        problems.append(f'{name}: agent file does not state its name {brains[name][0]!r}')
for a in set(ABBR.values()) - set(agents):
    problems.append(f'agent missing: {a}')

if problems:
    print('Team configuration problems:')
    for x in problems:
        print(' -', x)
    sys.exit(1)
print(f'OK: {len(agents)} agents, {len(skills)} skills, wiring matches docs/expert-roster.md')
