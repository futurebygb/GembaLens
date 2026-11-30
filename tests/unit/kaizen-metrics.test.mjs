// AC-KZ-01..05: Kaizen Report metrics and wording rules (docs/lean/wording-and-metrics.md, Kai).
import test from 'node:test';
import assert from 'node:assert/strict';
import { computeKaizen, describeWalkingChange, describeScoreChange } from '../../public/js/ui/kaizen-metrics.js';

const audit = (id, score, ok, total, std = 's1', statuses = {}) => ({ id, score, okCount: ok, total, standardId: std, alignMethod: 'orb',
  zoneResults: Object.entries(statuses).map(([zoneId, status]) => ({ zoneId, status })), zoneNames: { z1: 'Wrench', z2: 'Tape measure' } });
const path = (d, k = 0.05) => ({ stats: { distanceFt: d }, calibration: { ftPerPx: k } });

test('AC-KZ-01 walking distance change: −109.0 ft (−65.9%) per clip, miles/year only with volumes', () => {
  const m = computeKaizen({ beforePath: path(165.5), afterPath: path(56.5) });
  assert.equal(m.walking.deltaFt, -109); assert.equal(m.walking.deltaPct.toFixed(1), '-65.9');
  assert.equal(describeWalkingChange(m.walking), '−109.0 ft (−65.9%)');
  assert.equal(m.walking.milesPerYear, undefined);
  const y = computeKaizen({ beforePath: path(165.5), afterPath: path(56.5), cyclesPerDay: 40, daysPerYear: 240 });
  assert.equal(y.walking.milesPerYear.toFixed(1), '198.2');           // 109 × 40 × 240 / 5280
});

test('AC-KZ-02 5S Snap score change is in points, never percent', () => {
  const m = computeKaizen({ beforeAudit: audit('a', 60, 3, 5, 's1', { z1: 'missing', z2: 'misplaced' }), afterAudit: audit('b', 100, 5, 5, 's1', { z1: 'ok', z2: 'ok' }) });
  assert.equal(describeScoreChange(m.fiveS), '+40 points (60% → 100%)');
  assert.deepEqual(m.fiveS.changedZones.map((z) => `${z.name}:${z.before}>${z.after}`), ['Wrench:missing>ok', 'Tape measure:misplaced>ok']);
  assert.deepEqual(m.warnings, []);
});

test('AC-KZ-03 like-for-like warnings: different standard, camera scale differs > 10%', () => {
  const m = computeKaizen({ beforeAudit: audit('a', 60, 3, 5, 's1'), afterAudit: audit('b', 80, 4, 5, 's2'), beforePath: path(100, 0.05), afterPath: path(80, 0.06) });
  assert.equal(m.warnings.length, 2);
  assert.match(m.warnings[0], /different standard photos/); assert.match(m.warnings[1], /camera position may have changed/);
  assert.equal(computeKaizen({ beforePath: path(100, 0.05), afterPath: path(80, 0.054) }).warnings.length, 0);  // 8%: OK
});

test('AC-KZ-04 nothing selected → a helpful warning, no metrics', () => {
  const m = computeKaizen({}); assert.equal(m.fiveS, null); assert.equal(m.walking, null); assert.equal(m.warnings.length, 1);
});

test('AC-KZ-05 an increase is shown with a plus sign', () => {
  assert.equal(describeWalkingChange(computeKaizen({ beforePath: path(50), afterPath: path(60) }).walking), '+10.0 ft (+20.0%)');
});
