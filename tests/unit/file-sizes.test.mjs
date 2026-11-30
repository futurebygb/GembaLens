// AC-NET-07: every deployed file is under Netlify's 10 MB guidance; vendored OpenCV matches SOURCE.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const PUB = fileURLToPath(new URL('../../public/', import.meta.url));
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));

test('AC-NET-07 every file in public/ is < 10 MB', () => {
  const files = walk(PUB); const big = files.filter((f) => fs.statSync(f).size >= 10 * 1000 * 1000);
  assert.deepEqual(big, []);
  const total = files.reduce((s, f) => s + fs.statSync(f).size, 0);
  console.log(`public/: ${files.length} files, ${(total / 1e6).toFixed(2)} MB total`);
});

test('AC-WASM-01 vendored opencv.js / opencv.wasm match the SHA-256 in SOURCE.md (D4)', () => {
  const dir = path.join(PUB, 'vendor/opencv/4.13.0');
  const src = fs.readFileSync(path.join(dir, 'SOURCE.md'), 'utf8');
  for (const f of ['opencv.js', 'opencv.wasm']) {
    const sha = crypto.createHash('sha256').update(fs.readFileSync(path.join(dir, f))).digest('hex');
    assert.ok(src.includes(sha), `${f} sha256 ${sha} recorded in SOURCE.md`);
  }
  assert.deepEqual([...fs.readFileSync(path.join(dir, 'opencv.wasm')).subarray(0, 4)], [0, 0x61, 0x73, 0x6d]);
});
