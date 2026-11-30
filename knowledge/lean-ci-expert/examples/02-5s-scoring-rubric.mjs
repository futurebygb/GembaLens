// Checks the arithmetic in 02-5s-scoring-rubric.md (run: node <this file>).
import assert from 'node:assert/strict';

// 5S Snap weighted zone score: 12 zones; 3 critical (weight 3), 9 normal (weight 1).
const zones = [
  ...Array.from({ length: 3 }, (_, i) => ({ id: `crit${i}`, w: 3, ok: i !== 0 })),   // 1 critical missing
  ...Array.from({ length: 9 }, (_, i) => ({ id: `z${i}`, w: 1, ok: i >= 2 })),        // 2 normal not OK
];
const snap = Math.round(100 * zones.reduce((s, z) => s + (z.ok ? z.w : 0), 0) / zones.reduce((s, z) => s + z.w, 0));
const okCount = zones.filter((z) => z.ok).length;
const toO1 = (pct) => (pct >= 95 ? 4 : pct >= 85 ? 3 : pct >= 70 ? 2 : pct >= 50 ? 1 : 0);

const audit = { Sort: [3, 2, 3, 4], 'Set in Order': [toO1(snap), 3, 2, 1], Shine: [3, 3, 4, 2], Standardize: [4, 2, 2, 1], Sustain: [3, 2, 1, 2] };
const rows = Object.entries(audit).map(([s, items]) => { const p = items.reduce((a, b) => a + b, 0); return { s, items: items.join(', '), points: `${p}/16`, pct: Math.round((p / 16) * 100) }; });
const total = Object.values(audit).flat().reduce((a, b) => a + b, 0);
console.table(rows);
console.log({ snapScorePct: snap, zonesOk: `${okCount}/12`, totalPoints: `${total}/80`, totalPct: Math.round((total / 80) * 100) });

assert.equal(snap, 72); assert.equal(okCount, 9); assert.equal(toO1(snap), 2);
assert.deepEqual(rows.map((r) => r.pct), [75, 50, 75, 56, 50]);
assert.equal(total, 49); assert.equal(Math.round((total / 80) * 100), 61);
console.log('OK: 5S rubric numbers verified');
