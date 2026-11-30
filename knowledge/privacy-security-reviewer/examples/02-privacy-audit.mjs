// Static privacy/security checks for Gemba Lens (run: node <this file> [dir]).
// With no argument it self-tests on ./02-fixtures/good (must be clean) and ./02-fixtures/bad
// (must trip every rule). Point it at the repo's public/ folder in CI.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const RULES = [
  { id: 'no-media-recorder', why: 'Privacy: never record video (only path points are stored)', re: /\bMediaRecorder\b/ },
  { id: 'no-html-sinks', why: 'OWASP DOM XSS: use textContent, not HTML sinks, for user text', re: /\.(innerHTML|outerHTML)\s*=|insertAdjacentHTML\s*\(|document\.write(ln)?\s*\(/ },
  { id: 'no-eval', why: 'OWASP: avoid eval/new Function (also blocked by our CSP)', re: /\beval\s*\(|new\s+Function\s*\(/ },
  { id: 'no-third-party-urls', why: 'D1 + OWASP 3rd-party JS: no runtime requests to other origins', re: /["'`]https?:\/\/(?!localhost)[^"'`\s]+/ },
];

export function audit(dir) {
  const findings = [];
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(m?js|html)$/.test(e.name)) {
      fs.readFileSync(p, 'utf8').split('\n').forEach((line, i) => {
        if (/^\s*(\/\/|\*)/.test(line)) return;                  // skip comment lines
        for (const r of RULES) if (r.re.test(line)) findings.push({ rule: r.id, file: path.relative(dir, p), line: i + 1, why: r.why });
      });
    }
  } };
  walk(dir);
  return findings;
}

const here = path.dirname(fileURLToPath(import.meta.url));
const target = process.argv[2];
if (target) {
  const f = audit(target); console.table(f); process.exit(f.length ? 1 : 0);
} else {
  const good = audit(path.join(here, '02-fixtures/good')), bad = audit(path.join(here, '02-fixtures/bad'));
  console.table(bad);
  assert.equal(good.length, 0, 'good fixture must be clean');
  assert.deepEqual([...new Set(bad.map((f) => f.rule))].sort(), RULES.map((r) => r.id).sort(), 'bad fixture must trip every rule');
  console.log(`OK: good fixture clean; bad fixture tripped all ${RULES.length} rules (${bad.length} findings)`);
}
