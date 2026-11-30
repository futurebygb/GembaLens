// Worked example: before/after spaghetti analysis for one operator cycle (run: node <this file>).
// Scenario, layout coordinates (in feet on the floor plan) and the route are illustrative;
// the arithmetic is what a Kaizen Report must show. See 01-spaghetti-before-after.md.
import assert from 'node:assert/strict';

const BEFORE = { M: [20, 20], T: [44, 4], P: [38, 32], I: [4, 36], W: [8, 10] };   // machine, tool crib, parts rack, inspection, bench
const AFTER  = { M: [20, 20], T: [23, 17], P: [24, 23], I: [14, 24], W: [8, 10] };  // shadow board + point-of-use parts + gauge moved
const ROUTE = ['M', 'T', 'M', 'P', 'M', 'I', 'W', 'M'];                             // one cycle, as traced at the gemba

const legs = (layout) => ROUTE.slice(1).map((to, i) => {
  const a = layout[ROUTE[i]], b = layout[to];
  return { leg: `${ROUTE[i]}→${to}`, ft: Math.hypot(b[0] - a[0], b[1] - a[1]) };
});
const total = (L) => L.reduce((s, l) => s + l.ft, 0);

const before = legs(BEFORE), after = legs(AFTER);
const dBefore = total(before), dAfter = total(after);
const deltaFt = dBefore - dAfter, deltaPct = (deltaFt / dBefore) * 100;

// Annualization ONLY with user-entered volumes (state them in the report):
const cyclesPerDay = 40, daysPerYear = 240, walkFtPerSec = 4.0;               // assumptions shown to the reader
const milesPerYear = (deltaFt * cyclesPerDay * daysPerYear) / 5280;
const hoursPerYear = (deltaFt / walkFtPerSec) * cyclesPerDay * daysPerYear / 3600;

const r1 = (x) => Math.round(x * 10) / 10;
console.table([...before.map((l, i) => ({ leg: l.leg, beforeFt: r1(l.ft), afterFt: r1(after[i].ft) }))]);
console.log({ beforeFtPerCycle: r1(dBefore), afterFtPerCycle: r1(dAfter), deltaFt: r1(deltaFt), deltaPct: r1(deltaPct), milesPerYear: r1(milesPerYear), walkingHoursPerYear: r1(hoursPerYear) });

// The numbers printed in 01-spaghetti-before-after.md must match this run:
assert.equal(r1(dBefore), 165.5);
assert.equal(r1(dAfter), 56.5);
assert.equal(r1(deltaPct), 65.8);
assert.equal(r1(milesPerYear), 198.1);
assert.equal(r1(hoursPerYear), 72.6);
console.log('OK: spaghetti before/after numbers verified');
