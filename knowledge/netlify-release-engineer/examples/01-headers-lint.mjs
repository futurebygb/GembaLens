// Lints a Netlify _headers file the way Netlify applies it (run: node <this file> [path/to/_headers]).
// Netlify docs: headers from EVERY matching rule apply; repeated header names are concatenated
// ("collapsed into one header following the HTTP 1.1 specification"). So overlapping
// Cache-Control rules silently produce e.g. "public, max-age=31536000, immutable,public, max-age=0, …".
// With no argument it self-tests on ./_headers (must pass) and a deliberately bad copy (must fail).
import fs from 'node:fs'; import path from 'node:path'; import assert from 'node:assert/strict'; import { fileURLToPath } from 'node:url';

export function parse(text) {
  const rules = []; let cur = null;
  for (const raw of text.split('\n')) {
    if (!raw.trim() || raw.trim().startsWith('#')) continue;
    if (!/^\s/.test(raw)) { cur = { path: raw.trim(), headers: [] }; rules.push(cur); continue; }
    const i = raw.indexOf(':'); cur.headers.push([raw.slice(0, i).trim().toLowerCase(), raw.slice(i + 1).trim()]);
  }
  return rules;
}
// Approximation of Netlify matching: '*' → any characters, ':name' → one segment.
const toRe = (p) => new RegExp('^' + p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/:[A-Za-z_]+/g, '[^/]+') + '$');
export function effective(rules, url) {
  const out = {};
  for (const r of rules) if (toRe(r.path).test(url)) for (const [k, v] of r.headers) out[k] = out[k] ? `${out[k]},${v}` : v;
  return out;
}
export function lint(text, version = '4.13.0') {
  const rules = parse(text), problems = [];
  const wasm = effective(rules, `/vendor/opencv/${version}/opencv.wasm`), js = effective(rules, `/vendor/opencv/${version}/opencv.js`);
  const html = effective(rules, '/index.html'), app = effective(rules, '/js/app.js');
  if (wasm['content-type'] !== 'application/wasm') problems.push('opencv.wasm must be Content-Type: application/wasm');
  for (const [n, h] of [['opencv.wasm', wasm], ['opencv.js', js]]) if (h['cache-control'] !== 'public, max-age=31536000, immutable') problems.push(`${n} Cache-Control must be exactly immutable 1y, got: ${h['cache-control']}`);
  for (const [n, h] of [['/index.html', html], ['/js/app.js', app]]) if (h['cache-control'] !== 'public, max-age=0, must-revalidate') problems.push(`${n} Cache-Control must revalidate, got: ${h['cache-control']}`);
  const csp = html['content-security-policy'] || '';
  if (!csp.includes("'wasm-unsafe-eval'")) problems.push("CSP must allow 'wasm-unsafe-eval' (WebAssembly)");
  if (/unsafe-inline|unsafe-eval'/.test(csp.replace("'wasm-unsafe-eval'", ''))) problems.push("CSP must not contain 'unsafe-inline' or 'unsafe-eval'");
  if (!/connect-src 'self'/.test(csp)) problems.push("CSP connect-src must be 'self' (no third-party requests)");
  if (html['permissions-policy'] !== 'camera=(self), microphone=(), geolocation=()') problems.push('Permissions-Policy must be camera=(self), microphone=(), geolocation=()');
  if (html['x-content-type-options'] !== 'nosniff') problems.push('X-Content-Type-Options: nosniff missing');
  return { problems, sample: { wasm, html } };
}

const here = path.dirname(fileURLToPath(import.meta.url));
if (process.argv[2]) { const r = lint(fs.readFileSync(process.argv[2], 'utf8')); console.log(r.problems.length ? r.problems : 'OK'); process.exit(r.problems.length ? 1 : 0); }
const good = lint(fs.readFileSync(path.join(here, '_headers'), 'utf8'));
assert.deepEqual(good.problems, [], good.problems.join('\n'));
// A common mistake: also putting Cache-Control on /* → concatenated with the vendor rule.
const bad = lint(fs.readFileSync(path.join(here, '_headers'), 'utf8').replace('/*\n', '/*\n  Cache-Control: no-cache\n'));
assert.ok(bad.problems.some((p) => p.includes('opencv.wasm Cache-Control')), 'overlap must be detected');
console.log('effective headers for opencv.wasm:', good.sample.wasm);
console.log('bad variant problems:', bad.problems);
console.log('OK: _headers lint passes; overlapping Cache-Control detected in the bad variant');
