// AC-EVAL-01..04: the 5S Snap evaluation set, its recorded run, and the "Test results" section
// of the How it works page agree with each other (no hand-typed numbers drifting from the run).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PUB = fileURLToPath(new URL('../../public/', import.meta.url));
const EVAL = path.join(PUB, 'samples/eval');
const truth = JSON.parse(fs.readFileSync(path.join(EVAL, 'ground-truth.json'), 'utf8'));
const res = JSON.parse(fs.readFileSync(path.join(EVAL, 'results.json'), 'utf8'));
const html = fs.readFileSync(path.join(PUB, 'how-it-works.html'), 'utf8');
const CLASSES = ['ok', 'missing', 'misplaced'];
const ZONES = JSON.parse(fs.readFileSync(path.join(PUB, 'samples/5s-sample-zones.json'), 'utf8')).zones.map((z) => z.name);

test('AC-EVAL-01 at least 20 synthetic audit photos, every zone has a known answer, all classes present', () => {
  assert.ok(truth.images.length >= 20, `${truth.images.length} images`);
  const seen = new Set();
  for (const img of truth.images) {
    assert.ok(fs.existsSync(path.join(EVAL, img.file)), img.file);
    assert.ok(fs.statSync(path.join(EVAL, img.file)).size < 1_000_000, `${img.file} < 1 MB`);
    assert.deepEqual(Object.keys(img.expected).sort(), [...ZONES].sort());
    for (const v of Object.values(img.expected)) { assert.ok(CLASSES.includes(v), v); seen.add(v); }
  }
  assert.deepEqual([...seen].sort(), [...CLASSES].sort());
  for (const tag of ['look-alike', 'occlusion', 'extreme-angle', 'dim', 'warm', 'glare', 'shadow', 'distance', 'angle'])
    assert.ok(truth.images.some((i) => i.tags.includes(tag)), `has a ${tag} case`);
});

test('AC-EVAL-02 results.json covers every image and its summary matches its own per-image records', () => {
  assert.equal(res.perImage.length, truth.images.length);
  let right = 0, total = 0;
  const conf = Object.fromEntries(CLASSES.map((t) => [t, { ok: 0, missing: 0, misplaced: 0, 'not scored': 0 }]));
  for (const r of res.perImage) {
    const t = truth.images.find((i) => i.file === r.file); assert.deepEqual(r.expected, t.expected);
    for (const n of ZONES) { total++; const p = r.alignFailed ? 'not scored' : r.predicted[n]; conf[t.expected[n]][p]++; if (p === t.expected[n]) right++; }
  }
  assert.equal(res.zones, total); assert.equal(res.zonesRight, right); assert.deepEqual(res.confusion, conf);
  const aligned = res.perImage.filter((r) => !r.alignFailed);
  assert.equal(res.scoreMAE, +(aligned.reduce((s, r) => s + Math.abs(r.score - r.expectedScore), 0) / aligned.length).toFixed(2));
});

test('AC-EVAL-03 the How it works page shows the recorded numbers', () => {
  const span = (k) => (html.match(new RegExp(`data-eval="${k}">([^<]+)<`)) || [])[1];
  assert.equal(span('images'), String(res.images));
  assert.equal(span('zones'), String(res.zones));
  assert.equal(span('zonesRight'), String(res.zonesRight));
  assert.equal(span('accuracy'), `${(100 * res.zoneAccuracy).toFixed(1)}%`);
  assert.equal(span('mae'), res.scoreMAE.toFixed(1));
  const rows = [...html.matchAll(/<tr><th scope="row">[^<]+<\/th>((?:<td>(?:<strong>)?\d+(?:<\/strong>)?<\/td>){4})<\/tr>/g)]
    .map((m) => [...m[1].matchAll(/(\d+)/g)].map((x) => Number(x[1])));
  assert.deepEqual(rows, CLASSES.map((t) => ['ok', 'missing', 'misplaced', 'not scored'].map((p) => res.confusion[t][p])));
});

test('AC-EVAL-04 the failure cases shown on the page are genuine failures from the run', () => {
  const shown = [...html.matchAll(/src="\/samples\/eval\/(result-\d+\.jpg)"/g)].map((m) => m[1]);
  assert.equal(shown.length, 2);
  for (const f of shown) {
    const r = res.perImage.find((i) => i.overlay === f);
    assert.ok(r && r.wrongZones.length > 0, `${f} is a recorded failure`);
    assert.ok(fs.existsSync(path.join(EVAL, f)));
  }
});
