// PRIV-03 / PRIV-06 / D1: static audit of everything we deploy (vendored OpenCV excluded).
// Rules adapted from knowledge/privacy-security-reviewer/examples/02-privacy-audit.mjs (Juno).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PUB = fileURLToPath(new URL('../../public/', import.meta.url));
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const ours = walk(PUB).filter((f) => !f.includes(`${path.sep}vendor${path.sep}`));
const lines = (exts) => ours.filter((f) => exts.some((e) => f.endsWith(e))).flatMap((f) =>
  fs.readFileSync(f, 'utf8').split('\n').map((text, i) => ({ f: path.relative(PUB, f), line: i + 1, text })).filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l.text)));
const find = (exts, re) => lines(exts).filter((l) => re.test(l.text)).map((l) => `${l.f}:${l.line}`);

test('PRIV-03 no MediaRecorder anywhere in shipped code', () => assert.deepEqual(find(['.js', '.html'], /\bMediaRecorder\b/), []));
test('PRIV-06 no HTML sinks (innerHTML, outerHTML, insertAdjacentHTML, document.write)', () =>
  assert.deepEqual(find(['.js', '.html'], /\.(innerHTML|outerHTML)\s*=|insertAdjacentHTML\s*\(|document\.write(ln)?\s*\(/), []));
test('PRIV-06 no eval / new Function in our code', () => assert.deepEqual(find(['.js'], /\beval\s*\(|new\s+Function\s*\(/), []));
test('D1 no third-party URLs in our JavaScript (no runtime requests to other origins)', () =>
  assert.deepEqual(find(['.js'], /["'`]https?:\/\/(?!localhost)/), []));
test('D1 HTML loads scripts, styles, images and frames from our own origin only (plain <a> links are allowed)', () =>
  assert.deepEqual(find(['.html'], /<(script|link|img|iframe|video|source|audio)\b[^>]*(src|href)=["']https?:/i), []));
test('PRIV-07 no inline <script> or style attributes (strict CSP)', () => {
  assert.deepEqual(find(['.html'], /<script(?![^>]*\bsrc=)[^>]*>/i), []);
  assert.deepEqual(find(['.html'], /\sstyle=["']/i), []);
  assert.deepEqual(find(['.js'], /setAttribute\(\s*['"]style['"]/), []);
});
