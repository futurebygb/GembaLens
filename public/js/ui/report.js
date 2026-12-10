// Kaizen Report: before vs. after (5S Snap score, walking distance, % change). Owner: Rio (frontend-web-engineer).
// Rules: docs/lean/wording-and-metrics.md section 3 (Kai). Metrics are snapshotted when saved.
import { h, clear, announce, clearBanner, actionBar, toast, fmtDate, fmtFt, labelText, dialog } from './dom.js';
import * as db from '../db/db.js';
import { COPY, loadArea, orFallback, reportSaveFailure, inMemory, NOT_SAVED_STATUS } from './storage-ui.js';
import { computeKaizen, describeWalkingChange, describeScoreChange } from './kaizen-metrics.js';

const FOOTER = 'Numbers are measured from photos and video on this device. Check them at the gemba before acting.';

export async function renderReportBuilder(root, { id }) {
  const wa = await loadArea(id);
  clear(root);
  if (!wa) { root.append(h('p', { text: 'This work area no longer exists.' })); return; }
  const [audits, paths] = await orFallback(() => Promise.all([db.listAudits(id), db.listPaths(id)]), [[], []]);
  root.append(h('nav', { class: 'crumbs', 'aria-label': 'Breadcrumb' }, h('a', { href: '#/', text: 'Work areas' }), ' / ', h('a', { href: `#/area/${id}`, text: wa.name }), ' / ', h('span', { 'aria-current': 'page', text: 'Kaizen Report' })),
    h('div', { class: 'page-head' }, h('h1', { text: 'New Kaizen Report' }), h('p', { class: 'lede', text: 'Compare before and after for this work area.' })));
  if (!audits.length && !paths.length) { root.append(h('div', { class: 'empty' }, h('p', { text: inMemory(id) ? COPY.compare : 'Save at least two 5S audits or two walking paths first (one before, one after).' }))); return; }
  // defaults: oldest "before", newest "after" (lists are newest first)
  const pick = (list, label, newest) => { const l = list.filter((x) => x.label === label); return (newest ? l[0] : l[l.length - 1]) || null; };
  const sel = (name, list, fmt, def) => h('select', { id: name, name }, h('option', { value: '', text: '— none —' }),
    list.map((x) => h('option', { value: x.id, selected: def && def.id === x.id ? true : null, text: `${labelText(x.label)} · ${fmt(x)} · ${fmtDate(x.createdAt)}` })));
  const fa = (a) => `${a.score}% (${a.okCount} of ${a.total} OK)`, fp = (p) => fmtFt(p.stats.distanceFt);
  const f = {
    title: h('input', { id: 'rep-title', value: `Kaizen Report: ${wa.name}`, maxlength: '120' }),
    ba: sel('before-audit', audits, fa, pick(audits, 'before', false)), aa: sel('after-audit', audits, fa, pick(audits, 'after', true)),
    bp: sel('before-path', paths, fp, pick(paths, 'before', false)), ap: sel('after-path', paths, fp, pick(paths, 'after', true)),
    cpd: h('input', { id: 'cycles-day', type: 'number', min: '0', step: '1', inputmode: 'numeric', placeholder: 'optional' }),
    dpy: h('input', { id: 'days-year', type: 'number', min: '0', step: '1', inputmode: 'numeric', placeholder: 'optional' }),
    problem: h('textarea', { id: 'n-problem', rows: '2', maxlength: '1000' }), change: h('textarea', { id: 'n-change', rows: '2', maxlength: '1000' }), next: h('textarea', { id: 'n-next', rows: '2', maxlength: '1000', placeholder: 'Sustain: re-audit with 5S Snap every week.' }),
  };
  const fl = (label, el, hint) => h('label', { class: 'field' }, h('span', { class: 'field-label', text: label }), el, hint ? h('span', { class: 'field-hint', text: hint }) : null);
  const preview = h('div', { class: 'stack' });
  const saveBtn = h('button', { class: 'btn btn-primary', id: 'save-report', type: 'submit', form: 'report-form', 'aria-describedby': 'action-status', text: 'Save report' });
  const bar = actionBar({ status: 'Pick a before and an after', actions: [saveBtn] });
  const form = h('form', { class: 'card stack', id: 'report-form', onsubmit: (e) => e.preventDefault(), oninput: update, onchange: update },
    fl('Title', f.title),
    h('div', { class: 'two-up' }, fl('Before 5S audit', f.ba), fl('After 5S audit', f.aa)),
    h('div', { class: 'two-up' }, fl('Before walking path', f.bp), fl('After walking path', f.ap)),
    h('div', { class: 'two-up' }, fl('Cycles per day', f.cpd, 'Needed for the yearly figure.'), fl('Working days per year', f.dpy)),
    fl('Problem', f.problem), fl('Change made', f.change), fl('Next step (Sustain)', f.next));
  root.append(form, h('h2', { text: 'Preview' }), preview, bar);
  const byId = (list, v) => list.find((x) => x.id === v) || null;
  function current() {
    const input = { beforeAudit: byId(audits, f.ba.value), afterAudit: byId(audits, f.aa.value), beforePath: byId(paths, f.bp.value), afterPath: byId(paths, f.ap.value), cyclesPerDay: f.cpd.value, daysPerYear: f.dpy.value };
    return { input, m: computeKaizen(input) };
  }
  function update() {
    const { input, m } = current(); clear(preview);
    preview.append(reportBody({ title: f.title.value, createdAt: Date.now(), metrics: m, notes: { problem: f.problem.value, change: f.change.value, next: f.next.value } }));
    saveBtn.disabled = !(m.fiveS || m.walking); bar.setStatus(saveBtn.disabled ? 'Pick a before and an after' : 'Ready to save');
    return { input, m };
  }
  saveBtn.addEventListener('click', async () => {
    const { input, m } = update(); saveBtn.disabled = true;
    try {
      const r = await db.saveReport({ workAreaId: id, title: f.title.value || 'Kaizen Report',
        before: { auditId: input.beforeAudit?.id || null, pathId: input.beforePath?.id || null }, after: { auditId: input.afterAudit?.id || null, pathId: input.afterPath?.id || null },
        metrics: m, notes: { problem: f.problem.value, change: f.change.value, next: f.next.value } });
      clearBanner('storage'); toast('Report saved'); location.hash = `#/report/${r.id}`;
    } catch (e) {
      const f = reportSaveFailure(e, { retry: () => saveBtn.click(), bar });
      if (f.unavailable) { saveBtn.remove(); bar.setStatus(COPY.noSave); return; }
      saveBtn.disabled = false; update(); bar.setStatus(NOT_SAVED_STATUS, true);
    }
  });
  update();
}

function bars(label, before, after, unit, change) {
  const max = Math.max(before, after, 1e-9);
  const bar = (cls, v, text) => { const b = h('span', { class: `bar ${cls}` }); b.style.width = `${Math.max(2, (v / max) * 100)}%`; return h('div', { class: 'bar-row' }, h('span', { class: 'bar-label', text }), h('span', { class: 'bar-track' }, b), h('span', { class: 'bar-value', text: `${unit(v)}` })); };
  return h('figure', { class: 'kpi' }, h('figcaption', {}, h('strong', { text: label }), ' ', h('span', { class: 'kpi-change', text: change })),
    bar('bar-before', before, 'Before'), bar('bar-after', after, 'After'));
}

export function reportBody(r) {
  const m = r.metrics, n = r.notes || {};
  const out = h('article', { class: 'card report' }, h('h2', { class: 'report-title', text: r.title }), h('p', { class: 'card-meta', text: fmtDate(r.createdAt) }));
  if (m.warnings.length) out.append(h('ul', { class: 'warnings', 'aria-label': 'Comparison warnings' }, m.warnings.map((w) => h('li', { text: w }))));
  const table = h('table', { class: 'table' }, h('thead', {}, h('tr', {}, ['KPI', 'Before', 'After', 'Change'].map((t) => h('th', { scope: 'col', text: t })))));
  const tb = h('tbody'); table.append(tb);
  if (m.fiveS) {
    const s = m.fiveS;
    tb.append(h('tr', { 'data-kpi': '5s' }, h('th', { scope: 'row', text: '5S Snap score' }), h('td', { text: `${s.scoreBefore}% (${s.okBefore} of ${s.totalBefore} zones OK)` }), h('td', { text: `${s.scoreAfter}% (${s.okAfter} of ${s.totalAfter} zones OK)` }), h('td', { text: describeScoreChange(s) })));
  }
  if (m.walking) {
    const w = m.walking;
    tb.append(h('tr', { 'data-kpi': 'walking' }, h('th', { scope: 'row', text: 'Walking distance (per clip)' }), h('td', { text: fmtFt(w.distBeforeFt) }), h('td', { text: fmtFt(w.distAfterFt) }), h('td', { text: describeWalkingChange(w) })));
    if (w.milesPerYear != null) tb.append(h('tr', { 'data-kpi': 'miles' }, h('th', { scope: 'row', text: 'Walking avoided per year' }), h('td', { text: '' }), h('td', { text: '' }), h('td', { text: `${w.milesPerYear.toFixed(1)} miles (at ${w.cyclesPerDay} cycles/day × ${w.daysPerYear} days/yr)` })));
  }
  out.append(table);
  if (m.fiveS) out.append(bars('5S Snap score', m.fiveS.scoreBefore, m.fiveS.scoreAfter, (v) => `${Math.round(v)}%`, describeScoreChange(m.fiveS)));
  if (m.walking) out.append(bars('Walking distance', m.walking.distBeforeFt, m.walking.distAfterFt, (v) => fmtFt(v), describeWalkingChange(m.walking)));
  if (m.fiveS && m.fiveS.changedZones.length) out.append(h('h3', { text: 'Zones that changed' }), h('ul', {}, m.fiveS.changedZones.map((z) => h('li', { text: `${z.name}: ${statusWord(z.before)} → ${statusWord(z.after)}` }))));
  const caveats = [];
  if (m.fiveS) caveats.push(`5S Snap alignment: before ${m.fiveS.alignBefore === 'manual' ? 'by hand' : 'automatic'}, after ${m.fiveS.alignAfter === 'manual' ? 'by hand' : 'automatic'}. 5S Snap checks Set in Order; Sort, Shine and Sustain need a walk at the gemba.`);
  if (m.walking) caveats.push(`Walking distance uses two-point calibration (before ${m.walking.ftPerPxBefore.toFixed(3)} ft/px, after ${m.walking.ftPerPxAfter.toFixed(3)} ft/px). It assumes an overhead camera and a flat floor, and is per clip (one cycle if each clip covers exactly one cycle).`);
  if (caveats.length) out.append(h('h3', { text: 'Method' }), h('ul', { class: 'caveats' }, caveats.map((c) => h('li', { text: c }))));
  out.append(h('h3', { text: 'Story' }), h('dl', { class: 'narrative' },
    h('dt', { text: 'Problem' }), h('dd', { text: n.problem || '—' }),
    h('dt', { text: 'Change made' }), h('dd', { text: n.change || '—' }),
    h('dt', { text: 'Result' }), h('dd', { text: resultSentence(m) }),
    h('dt', { text: 'Next step (Sustain)' }), h('dd', { text: n.next || '—' })));
  out.append(h('p', { class: 'footnote', text: FOOTER }));
  return out;
}
const statusWord = (s) => ({ ok: 'OK', missing: 'Missing', misplaced: 'Out of place' }[s] || s);
function resultSentence(m) {
  const parts = [];
  if (m.fiveS) parts.push(`5S Snap score ${describeScoreChange(m.fiveS)}`);
  if (m.walking) parts.push(`walking distance ${describeWalkingChange(m.walking)} per clip`);
  return parts.length ? parts.join('; ') + '.' : '—';
}

export async function renderReportView(root, { id }) {
  const r = await db.getReport(id);
  clear(root);
  if (!r) { root.append(h('p', { text: 'This report no longer exists.' }), h('a', { class: 'btn', href: '#/', text: 'Back' })); return; }
  const wa = await db.getWorkArea(r.workAreaId);
  root.append(h('nav', { class: 'crumbs no-print', 'aria-label': 'Breadcrumb' }, h('a', { href: '#/', text: 'Work areas' }), ' / ', wa ? h('a', { href: `#/area/${wa.id}`, text: wa.name }) : 'Deleted area', ' / ', h('span', { 'aria-current': 'page', text: 'Kaizen Report' })),
    reportBody(r),
    h('div', { class: 'row wrap no-print' }, h('button', { class: 'btn btn-primary', text: 'Print', onclick: () => window.print() }),
      h('button', { class: 'btn btn-destructive', text: 'Delete report', onclick: async () => {
        if (await dialog({ title: 'Delete this report?', buttons: [{ label: 'Cancel', value: false, autofocus: true }, { label: 'Delete', value: true, kind: 'destructive' }] })) { await db.deleteReport(r.id); location.hash = wa ? `#/area/${wa.id}` : '#/'; }
      } })));
}
