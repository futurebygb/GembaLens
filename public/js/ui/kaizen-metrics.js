// Kaizen Report metrics (pure functions, unit-tested in node). Owner: Rio (frontend-web-engineer);
// rules and wording approved by Kai (lean-ci-expert), docs/lean/wording-and-metrics.md section 3.

/**
 * input: { beforeAudit, afterAudit, beforePath, afterPath, cyclesPerDay?, daysPerYear? }
 * audits: { id, score, okCount, total, standardId, alignMethod, zoneResults:[{zoneId,status}], zoneNames:{id:name} }
 * paths:  { id, stats:{ distanceFt }, calibration:{ ftPerPx } }
 */
export function computeKaizen({ beforeAudit = null, afterAudit = null, beforePath = null, afterPath = null, cyclesPerDay = null, daysPerYear = null } = {}) {
  const warnings = [];
  let fiveS = null, walking = null;
  if (beforeAudit && afterAudit) {
    const sameStandard = beforeAudit.standardId === afterAudit.standardId;
    if (!sameStandard) warnings.push('The two audits use different standard photos, so their 5S Snap scores are not like for like.');
    const before = new Map(beforeAudit.zoneResults.map((z) => [z.zoneId, z.status]));
    const names = { ...(beforeAudit.zoneNames || {}), ...(afterAudit.zoneNames || {}) };
    const changedZones = afterAudit.zoneResults.filter((z) => before.has(z.zoneId) && before.get(z.zoneId) !== z.status)
      .map((z) => ({ zoneId: z.zoneId, name: names[z.zoneId] || z.zoneId, before: before.get(z.zoneId), after: z.status }));
    fiveS = {
      scoreBefore: beforeAudit.score, scoreAfter: afterAudit.score, deltaPoints: afterAudit.score - beforeAudit.score,
      okBefore: beforeAudit.okCount, okAfter: afterAudit.okCount, totalBefore: beforeAudit.total, totalAfter: afterAudit.total,
      alignBefore: beforeAudit.alignMethod, alignAfter: afterAudit.alignMethod, sameStandard, changedZones,
    };
  }
  if (beforePath && afterPath) {
    const b = beforePath.stats.distanceFt, a = afterPath.stats.distanceFt;
    const kb = beforePath.calibration.ftPerPx, ka = afterPath.calibration.ftPerPx;
    const scaleDiffPct = Math.abs(ka - kb) / kb * 100;
    const sameScale = scaleDiffPct <= 10;
    if (!sameScale) warnings.push('The camera position may have changed between clips (the scale differs by more than 10%). Compare with care.');
    walking = { distBeforeFt: b, distAfterFt: a, deltaFt: a - b, deltaPct: b > 0 ? (a - b) / b * 100 : null, ftPerPxBefore: kb, ftPerPxAfter: ka, scaleDiffPct, sameScale };
    const c = Number(cyclesPerDay), d = Number(daysPerYear);
    if (c > 0 && d > 0) { walking.cyclesPerDay = c; walking.daysPerYear = d; walking.milesPerYear = (b - a) * c * d / 5280; }
    if (b <= 0) warnings.push('The before path has no walking distance, so a percentage change cannot be computed.');
  }
  if (!fiveS && !walking) warnings.push('Pick a before and an after 5S audit, or a before and an after walking path.');
  return { fiveS, walking, warnings };
}

/** "−109.0 ft (−65.8%)" */
export function describeWalkingChange(w) {
  const sign = (v) => (v > 0 ? '+' : v < 0 ? '−' : '');
  const ft = `${sign(w.deltaFt)}${Math.abs(w.deltaFt).toFixed(1)} ft`;
  return w.deltaPct == null ? ft : `${ft} (${sign(w.deltaPct)}${Math.abs(w.deltaPct).toFixed(1)}%)`;
}
/** "+20 points (60% → 80%)" — percentage points are never called percent. */
export function describeScoreChange(f) {
  const sign = f.deltaPoints > 0 ? '+' : f.deltaPoints < 0 ? '−' : '';
  return `${sign}${Math.abs(f.deltaPoints)} points (${f.scoreBefore}% → ${f.scoreAfter}%)`;
}
