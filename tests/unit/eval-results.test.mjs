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
const res2 = JSON.parse(fs.readFileSync(path.join(EVAL, 'results-v2.json'), 'utf8'));
const cmp = JSON.parse(fs.readFileSync(path.join(EVAL, 'v1-vs-v2.json'), 'utf8'));
const tuningDoc = fs.readFileSync(fileURLToPath(new URL('../../docs/lean/tuning-vs-test.md', import.meta.url)), 'utf8');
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

for (const [label, R] of [['v1', res], ['v2', res2]]) test(`AC-EVAL-02 ${label}: results cover every image and the summary matches its own per-image records`, () => {
  assert.equal(R.perImage.length, truth.images.length);
  let right = 0, total = 0;
  const conf = Object.fromEntries(CLASSES.map((t) => [t, { ok: 0, missing: 0, misplaced: 0, 'not scored': 0 }]));
  for (const r of R.perImage) {
    const t = truth.images.find((i) => i.file === r.file); assert.deepEqual(r.expected, t.expected);
    for (const n of ZONES) { total++; const p = r.alignFailed ? 'not scored' : r.predicted[n]; conf[t.expected[n]][p]++; if (p === t.expected[n]) right++; }
  }
  assert.equal(R.zones, total); assert.equal(R.zonesRight, right); assert.deepEqual(R.confusion, conf);
  const aligned = R.perImage.filter((r) => !r.alignFailed);
  assert.equal(R.scoreMAE, +(aligned.reduce((s, r) => s + Math.abs(r.score - r.expectedScore), 0) / aligned.length).toFixed(2));
});

// ---- AC-EVAL-03: every number on the page is recomputed from the COUNTS in the result files ----
const pct = (n, d) => `${(Math.round((1000 * n) / d) / 10).toFixed(1)}%`;
const span = (k) => { const m = html.match(new RegExp(`data-eval="${k}">([^<]+)<`)); assert.ok(m, `span data-eval="${k}" exists`); return m[1]; };
/** Everything the page shows for one engine version, computed from its result file + ground truth. */
function derive(R) {
  const aligned = R.perImage.filter((r) => !r.alignFailed);
  const zonesAligned = aligned.length * ZONES.length;
  const right = R.perImage.reduce((s, r) => s + (r.alignFailed ? 0 : ZONES.filter((n) => r.predicted[n] === r.expected[n]).length), 0);
  const ms = R.perImage.map((r) => r.ms);
  return {
    accuracy: pct(right, R.perImage.length * ZONES.length), zonesRight: String(right),
    accuracyExcl: pct(right, zonesAligned),
    mae: (Math.round(10 * aligned.reduce((s, r) => s + Math.abs(r.score - r.expectedScore), 0) / aligned.length) / 10).toFixed(1),
    allRight: String(R.perImage.filter((r) => !r.alignFailed && ZONES.every((n) => r.predicted[n] === r.expected[n])).length),
    alignFailures: String(R.perImage.filter((r) => r.alignFailed).length),
    ms: ms.every((x) => Number.isFinite(x)) ? String(Math.round(ms.reduce((a, b) => a + b, 0) / ms.length)) : null,
  };
}

test('AC-EVAL-03 the How it works page (section#test-results) shows numbers computed from the v1 and v2 result files', () => {
  assert.ok(/<section[^>]*id="test-results"/.test(html), 'section#test-results');
  assert.equal(span('images'), String(truth.images.length));
  assert.equal(span('zones'), String(truth.images.length * ZONES.length));
  assert.equal(span('images'), String(res.images)); assert.equal(span('images'), String(res2.images));
  assert.equal(span('zones'), String(res.zones)); assert.equal(span('zones'), String(res2.zones));
  for (const [v, R, C] of [['v1', res, cmp.v1], ['v2', res2, cmp.v2]]) {
    const d = derive(R);
    for (const k of ['accuracy', 'zonesRight', 'accuracyExcl', 'mae', 'allRight', 'alignFailures']) assert.equal(span(`${v}-${k}`), d[k], `${v}-${k}`);
    // Result file's own summary agrees with what was recomputed from the records
    assert.equal(R.zonesRight, Number(d.zonesRight)); assert.equal(R.imagesAllZonesRight, Number(d.allRight)); assert.equal(R.alignFailures, Number(d.alignFailures));
    // v1-vs-v2.json agrees with the result file
    assert.equal(C.zonesRight, R.zonesRight); assert.equal(C.zones, R.zones); assert.equal(C.scoreMAE, R.scoreMAE);
    assert.equal(C.alignFailures, R.alignFailures); assert.equal(C.imagesAllZonesRight, R.imagesAllZonesRight); assert.deepEqual(C.confusion, R.confusion);
    assert.equal(pct(C.zonesRightExcl, C.zonesExcl), span(`${v}-accuracyExcl`));
    assert.equal(C.zonesExcl, R.perImage.filter((r) => !r.alignFailed).length * ZONES.length);
    // Time per photo: page = mean in v1-vs-v2.json; if per-image ms are recorded, also = their rounded mean
    assert.equal(span(`${v}-ms`), String(C.msMean));
    if (d.ms !== null) assert.equal(d.ms, String(C.msMean), `${v} mean of per-image ms`);
  }
  assert.equal(span('conflictZones'), String(cmp.conflictZones.count));
  assert.equal(cmp.conflictZones.zones.length, cmp.conflictZones.count);
  // genuine conflicts: truth says missing, v2 says misplaced (the only such cell of the confusion matrix)
  let conflicts = 0;
  for (const r of res2.perImage) for (const n of ZONES) if (!r.alignFailed && r.expected[n] === 'missing' && r.predicted[n] === 'misplaced') conflicts++;
  assert.equal(conflicts, cmp.conflictZones.count);
  assert.equal(res2.confusion.missing.misplaced, conflicts);
});

test('AC-EVAL-03 the confusion tables (confusion-v1, confusion-v2) match the result files: 3 rows x 4 cells', () => {
  for (const [id, R] of [['confusion-v1', res], ['confusion-v2', res2]]) {
    const t = html.match(new RegExp(`<table[^>]*id="${id}"[\\s\\S]*?</table>`));
    assert.ok(t, id);
    const body = t[0].match(/<tbody>([\s\S]*?)<\/tbody>/)[1];
    const rows = [...body.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map((m) => m[1]);
    assert.equal(rows.length, 3, `${id} rows`);
    const labels = ['OK', 'Missing', 'Out of place'];
    rows.forEach((row, i) => {
      assert.ok(new RegExp(`<th scope="row">${labels[i]}\\b`).test(row), `${id} row ${i} label`);
      const cellRe = /<td>(<strong>)?(\d+)(<span class="visually-hidden"> \(correct\)<\/span>)?(?:<\/strong>)?<\/td>/g;
      const found = [...row.matchAll(cellRe)];
      const cells = found.map((m) => Number(m[2]));
      assert.equal(cells.length, 4, `${id} row ${i} cells`);
      // only the diagonal cell is bold and carries the screen-reader "(correct)" text (not colour/bold alone)
      found.forEach((m, c) => { const diag = c === i; assert.equal(!!m[1], diag, `${id} r${i}c${c} bold only on diagonal`); assert.equal(!!m[3], diag, `${id} r${i}c${c} "(correct)" only on diagonal`); });
      assert.deepEqual(cells, ['ok', 'missing', 'misplaced', 'not scored'].map((p) => R.confusion[CLASSES[i]][p]), `${id} row ${i}`);
    });
  }
});

test('AC-EVAL-04 the two failure figures show real v2 failures and their images exist', () => {
  for (const [fig, n] of [['failure-eval-14', 14], ['failure-eval-26', 26]]) {
    const m = html.match(new RegExp(`<figure id="${fig}">[\\s\\S]*?</figure>`));
    assert.ok(m, fig);
    const src = m[0].match(/<img[^>]*src="([^"]+)"/)[1];
    assert.equal(src, `/samples/eval/result-v2-${n}.jpg`);
    assert.ok(fs.existsSync(path.join(PUB, src)), `${src} exists`);
    const r = res2.perImage.find((i) => i.file === `eval-${n}.jpg`);
    assert.ok(r, `eval-${n} in results-v2.json`);
    assert.equal(r.overlay, `result-v2-${n}.jpg`);
    assert.ok(Array.isArray(r.wrongZones) && r.wrongZones.length > 0, `eval-${n} has wrongZones`);
    for (const z of r.wrongZones) assert.notEqual(r.predicted[z], r.expected[z], `${z} really differs from truth`);
  }
});

test("AC-EVAL-05 Kai's method paragraph on the page equals the one in docs/lean/tuning-vs-test.md", () => {
  const between = (src) => { const m = src.match(/<!-- method-paragraph -->([\s\S]*?)<!-- \/method-paragraph -->/); assert.ok(m, 'markers present'); return m[1]; };
  const norm = (t) => t.replace(/<\/?p[^>]*>/g, ' ').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
  const page = norm(between(html)), doc = norm(between(tuningDoc));
  assert.ok(page.length > 400, 'non-trivial paragraph');
  assert.equal(page, doc);
});
