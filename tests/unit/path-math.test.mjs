// AC-CAL-03, AC-SP-01..03: two-point calibration and path cleaning (Otto's public/js/cv/path-math.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import '../../public/js/cv/path-math.js';
const { ftPerPx, cleanPath } = globalThis.GLPathMath;

let seed = 7; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296 - 0.5);

test('AC-CAL-03 ftPerPx = feet / hypot(dx, dy) in working pixels; bad input throws', () => {
  assert.equal(ftPerPx([100, 330], [300, 330], 10), 0.05);
  assert.equal(ftPerPx([0, 0], [30, 40], 10), 0.2);
  assert.throws(() => ftPerPx([1, 1], [1, 1], 10)); assert.throws(() => ftPerPx([0, 0], [10, 0], 0));
});

test('AC-SP-01 straight walk with 2 px jitter: distance within 3% of truth', () => {
  const raw = []; for (let i = 0; i <= 100; i++) raw.push({ t: i / 10, x: 50 + i * 4 + 2 * rnd(), y: 100 + 2 * rnd() });
  const r = cleanPath(raw, { ftPerPx: 0.05 });                       // truth 400 px × 0.05 = 20 ft
  assert.ok(Math.abs(r.distanceFt - 20) / 20 < 0.03, `distance ${r.distanceFt}`);
  assert.ok(r.rawDistanceFt > r.distanceFt, 'raw (unfiltered) length includes jitter');
  assert.equal(r.points.length, 3 * r.pointsKept);
});

test('AC-SP-02 standing still with jitter adds ~0 ft (dead-band)', () => {
  const raw = []; for (let i = 0; i < 100; i++) raw.push({ t: i / 10, x: 200 + 3 * rnd(), y: 200 + 3 * rnd() });
  assert.ok(cleanPath(raw, { ftPerPx: 0.05 }).distanceFt < 0.3);
});

test('AC-SP-03 a one-frame tracking glitch is rejected by the speed gate; long gaps are not bridged', () => {
  const raw = []; for (let i = 0; i <= 50; i++) raw.push({ t: i / 10, x: 50 + i * 4, y: 100 });
  raw[25] = { t: 2.5, x: 600, y: 300 };                               // 30 ft jump in 0.1 s
  const r = cleanPath(raw, { ftPerPx: 0.05 });
  assert.equal(r.pointsRejected, 1); assert.ok(Math.abs(r.distanceFt - 10) < 0.5, `distance ${r.distanceFt}`);
  const gap = [{ t: 0, x: 0, y: 0 }, { t: 0.1, x: 8, y: 0 }, { t: 5, x: 400, y: 0 }, { t: 5.1, x: 408, y: 0 }];
  assert.equal(cleanPath(gap, { ftPerPx: 0.05, smoothN: 1 }).gaps, 1);
});
