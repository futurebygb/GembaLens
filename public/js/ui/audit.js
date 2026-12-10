// 5S Snap audit: align → zones → score → save; manual 4-corner fallback. Owner: Rio (frontend-web-engineer).
// States per docs/design/ux/flows.md section 3. Wording per docs/lean/wording-and-metrics.md.
import { h, clear, announce, showBanner, statusBadge, labelPicker, progress, fmtDate, labelText, dialog } from './dom.js';
import * as db from '../db/db.js';
import { decodePhoto, toJpeg, thumbnail, fetchSample, blobImg } from './images.js';
import { engine } from './engine.js';
import { drawZones } from './charts.js';

const FOOTNOTE = '5S Snap checks Set in Order against your standard photo. Sort, Shine and Sustain still need a walk at the gemba.';
const crumbs = (wa, id, last) => h('nav', { class: 'crumbs', 'aria-label': 'Breadcrumb' }, h('a', { href: '#/', text: 'Work areas' }), ' / ', h('a', { href: `#/area/${id}`, text: wa.name }), ' / ', h('span', { 'aria-current': 'page', text: last }));

function scoreBlock(r) {
  return h('div', { class: 'score', role: 'status' },
    h('span', { class: 'score-num', text: `${r.score}%` }),
    h('span', { class: 'score-label' }, h('strong', { text: '5S Snap score' }), h('br'), `${r.okCount} of ${r.total} zones OK`));
}
function zoneTable(zones, results) {
  const byId = new Map(results.map((r) => [r.zoneId, r]));
  return h('table', { class: 'table' }, h('caption', { class: 'visually-hidden', text: 'Zone results' }),
    h('thead', {}, h('tr', {}, h('th', { scope: 'col', text: 'Zone' }), h('th', { scope: 'col', text: 'Status' }), h('th', { scope: 'col', text: 'Changed area' }))),
    h('tbody', {}, zones.map((z, i) => {
      const r = byId.get(z.id);
      const note = r && r.status === 'misplaced' && r.reason === 'color-mismatch' ? COLOR_MISMATCH_NOTE : null;
      const noteId = `zr-${i}-${String(z.id).replace(/[^\w-]/g, '')}`;
      return h('tr', { 'data-zone-name': z.name, 'data-status': r ? r.status : '' },
        h('th', { scope: 'row', text: z.name, 'aria-describedby': note ? noteId : null }),
        h('td', {}, r ? statusBadge(r.status) : '—', note ? h('p', { class: 'zone-reason footnote', id: noteId, 'data-reason': 'color-mismatch', text: note }) : null),
        h('td', { text: r ? `${Math.round(r.changeRatio * 100)}%` : '—' }));
    })));
}
const COLOR_MISMATCH_NOTE = "Something is here, but its color doesn't match the standard. Check it by eye.";
function methodNote(r) {
  return r.alignMethod === 'manual' ? 'Aligned by hand (4 landmarks).' : `Aligned automatically: ${r.inliers} of ${r.matches} matching points agreed.`;
}

export async function renderAudit(root, { id }) {
  const wa = await db.getWorkArea(id); const std = wa && await db.getActiveStandard(id);
  clear(root);
  if (!wa) { root.append(h('p', { text: 'This work area no longer exists.' })); return; }
  root.append(crumbs(wa, id, 'New audit'), h('div', { class: 'page-head' }, h('h1', { text: 'Run a 5S Snap audit' })));
  if (!std) { root.append(h('div', { class: 'empty' }, h('p', { text: 'Set the standard photo first.' }), h('a', { class: 'btn btn-primary', href: `#/area/${id}/standard`, text: 'Set the standard' }))); return; }
  const stdImg = await db.getImage(std.imageId);
  const stdPhoto = await decodePhoto(stdImg.blob, Math.max(std.width, std.height));
  let audit = null, isSample = false, cancelled = false;

  const body = h('div', { class: 'stack' }); root.append(body);
  const fileInput = h('input', { type: 'file', accept: 'image/*', id: 'aud-file', class: 'visually-hidden', onchange: () => fileInput.files[0] && start(fileInput.files[0], false) });
  // Phones: the camera input opens the rear camera (capture); the file input opens the photo library / files.
  const cameraInput = h('input', { type: 'file', accept: 'image/*', capture: 'environment', id: 'aud-camera', class: 'visually-hidden', onchange: () => cameraInput.files[0] && start(cameraInput.files[0], false) });
  const chooser = h('div', { class: 'card chooser' },
    h('p', { text: 'Take the audit photo from about the same spot as the standard.' }),
    h('label', { for: 'aud-camera', class: 'btn btn-primary', text: 'Take audit photo' }), cameraInput,
    h('label', { for: 'aud-file', class: 'btn', text: 'Choose audit photo' }), fileInput,
    std.sample ? h('button', { class: 'btn', id: 'use-sample-audit', text: 'Sample audit photo: before', onclick: async () => start(await fetchSample('5s-audit.jpg'), true, 'before') }) : null,
    std.sample ? h('button', { class: 'btn', id: 'use-sample-audit-after', text: 'Sample audit photo: after', onclick: async () => start(await fetchSample('5s-audit-after.jpg'), true, 'after') }) : null);
  let defaultLabel = 'after';
  body.append(chooser);
  const work = h('div', { class: 'stack' }); body.append(work);

  async function start(blob, sample, label = 'after') {
    clear(work); isSample = sample; defaultLabel = label;
    try { audit = await decodePhoto(blob); } catch (e) { showBanner({ text: e.message, kind: 'error' }); return; }
    run(null);
  }
  // Friendly copy for engine errors. `details.what` (CV_EXCEPTION) is dev-only and never shown.
  function friendlyCompareError(e) {
    if (e.code === 'TIMEOUT' || e.code === 'RESTARTED') return 'This took too long, so the vision engine was restarted.';
    if (e.code === 'CV_EXCEPTION') return "Couldn't check this photo. Try again. If it keeps happening, take the audit photo again.";
    if (e.code === 'BAD_ZONE') {
      const d = e.details || {};
      const z = (d.zoneId && std.zones.find((q) => q.id === d.zoneId)) || (Number.isInteger(d.index) ? std.zones[d.index] : null);
      const name = z && typeof z.name === 'string' && z.name.trim() ? z.name.trim() : '';
      return name ? `Zone “${name}” has an invalid size or position. Open the standard and redraw it.`
        : 'A zone has an invalid size or position. Open the standard and redraw it.';
    }
    return 'Something went wrong while checking the photo. Try again.';
  }
  async function run(manual) {
    clear(work); cancelled = false;
    const prog = progress(engine.state === 'ready' ? 'Aligning photo…' : 'Preparing engine…'); prog.indeterminate();
    const cancel = h('button', { class: 'btn', text: 'Cancel', onclick: () => { cancelled = true; clear(work); announce('Audit cancelled'); } });
    work.append(h('div', { class: 'card' }, prog, cancel)); announce('Checking the audit photo');
    try {
      await engine.start(); prog.indeterminate(manual ? 'Checking zones…' : 'Aligning photo and checking zones…');
      const [s, a] = await Promise.all([createImageBitmap(stdPhoto.canvas), createImageBitmap(audit.canvas)]);
      const r = await engine.call('5s:compare', { std: s, aud: a, zones: std.zones, manual }, [s, a]);
      if (cancelled) return;
      showResult(r);
    } catch (e) {
      if (cancelled) return;
      clear(work);
      if (e.code === 'ALIGN_FAILED') manualAlign(e.message);
      else work.append(h('div', { class: 'card error-state', role: 'alert' },
        h('p', { text: friendlyCompareError(e) }),
        e.code === 'BAD_ZONE'
          ? h('a', { class: 'btn btn-primary', href: `#/area/${id}/standard`, text: 'Open standard' })
          : h('button', { class: 'btn btn-primary', text: 'Try again', onclick: () => run(manual) })));
    }
  }

  function showResult(r) {
    clear(work);
    const canvas = h('canvas', { class: 'result-canvas', role: 'img', 'aria-label': `Aligned audit photo with zone results. ${r.okCount} of ${r.total} zones OK.` });
    canvas.width = r.alignedWidth; canvas.height = r.alignedHeight;
    const ctx = canvas.getContext('2d');
    ctx.putImageData(new ImageData(new Uint8ClampedArray(r.alignedPixels), r.alignedWidth, r.alignedHeight), 0, 0);
    drawZones(ctx, std.zones, r.zoneResults, { scale: r.alignedWidth / 900 });
    const picker = labelPicker('audit-label', defaultLabel);
    const saveBtn = h('button', { class: 'btn btn-primary', id: 'save-audit', text: 'Save audit', onclick: async () => {
      saveBtn.disabled = true; saveBtn.textContent = 'Saving…';
      try {
        const oc = new OffscreenCanvas(canvas.width, canvas.height); oc.getContext('2d').drawImage(canvas, 0, 0);
        const overlay = { blob: await toJpeg(oc, 0.82), width: oc.width, height: oc.height };
        const thumb = await thumbnail(oc);
        const rec = await db.saveAudit({ workAreaId: id, standardId: std.id, label: picker.getValue(), alignMethod: r.alignMethod, homography: r.homography,
          inliers: r.inliers, matches: r.matches, zoneResults: r.zoneResults, zoneNames: Object.fromEntries(std.zones.map((z) => [z.id, z.name])),
          score: r.score, okCount: r.okCount, total: r.total, thumb, overlay, sample: isSample });
        announce('Audit saved'); location.hash = `#/area/${id}/audit/${rec.id}`;
      } catch (e) { showBanner({ text: e.message, kind: 'error' }); saveBtn.disabled = false; saveBtn.textContent = 'Save audit'; }
    } });
    work.append(h('section', { class: 'card result', 'aria-labelledby': 'res-h' },
      h('h2', { id: 'res-h', text: 'Result' }), scoreBlock(r),
      h('div', { class: 'canvas-wrap' }, canvas),
      h('p', { class: 'card-meta', text: methodNote(r) }),
      r.warnings.length ? h('ul', { class: 'warnings' }, r.warnings.map((w) => h('li', { text: w }))) : null,
      zoneTable(std.zones, r.zoneResults),
      h('p', { class: 'footnote', text: FOOTNOTE }),
      h('div', { class: 'row wrap' }, picker, saveBtn,
        r.alignMethod === 'orb' ? h('button', { class: 'btn btn-plain', text: 'Align by hand instead', onclick: () => manualAlign(null) }) : null)));
    announce(`5S Snap score ${r.score} percent. ${r.okCount} of ${r.total} zones OK.`);
  }

  function manualAlign(reason) {
    clear(work);
    const pts = { std: [], aud: [] };
    const mk = (which, photo, label) => {
      const c = h('canvas', { class: 'pick-canvas', tabindex: '0', 'aria-label': `${label}. Click the 4 landmarks in order.` });
      c.width = photo.width; c.height = photo.height;
      const ctx = c.getContext('2d');
      const paint = () => { ctx.drawImage(photo.canvas, 0, 0); pts[which].forEach((p, i) => { ctx.fillStyle = '#0a84ff'; ctx.beginPath(); ctx.arc(p[0], p[1], 14, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = 'bold 18px system-ui'; ctx.fillText(String(i + 1), p[0] - 5, p[1] + 6); }); };
      c.addEventListener('click', (e) => { if (pts[which].length >= 4) pts[which] = []; const r = c.getBoundingClientRect(); pts[which].push([Math.round((e.clientX - r.left) * c.width / r.width), Math.round((e.clientY - r.top) * c.height / r.height)]); paint(); fields(); });
      paint(); c.paint = paint; return c;
    };
    const cs = mk('std', stdPhoto, 'Standard photo'), ca = mk('aud', audit, 'Audit photo');
    const coordBox = h('div', { class: 'row wrap coords' });
    const go = h('button', { class: 'btn btn-primary', id: 'check-zones', disabled: true, text: 'Check zones', onclick: () => run({ stdPts: pts.std, audPts: pts.aud }) });
    function fields() {
      clear(coordBox);
      for (const which of ['std', 'aud']) for (let i = 0; i < 4; i++) {
        const p = pts[which][i] || ['', ''];
        const inp = (k) => h('input', { type: 'number', 'aria-label': `${which === 'std' ? 'Standard' : 'Audit'} point ${i + 1} ${k ? 'Y' : 'X'}`, value: String(p[k]), onchange: (e) => { if (!pts[which][i]) pts[which][i] = [0, 0]; pts[which][i][k] = Number(e.target.value) || 0; (which === 'std' ? cs : ca).paint(); go.disabled = !(pts.std.length === 4 && pts.aud.length === 4); } });
        coordBox.append(h('label', { class: 'mini' }, `${which === 'std' ? 'Standard' : 'Audit'} ${i + 1}`, inp(0), inp(1)));
      }
      go.disabled = !(pts.std.length === 4 && pts.aud.length === 4);
    }
    fields();
    work.append(h('section', { class: 'card' },
      h('h2', { text: 'Align by hand' }),
      reason ? h('p', { role: 'alert', text: "We couldn't line up this photo with the standard automatically." }) : null,
      h('p', { text: 'Click the same 4 landmarks, in the same order, on both photos (for example the 4 corners of the board).' }),
      h('div', { class: 'two-up' }, h('figure', {}, cs, h('figcaption', { text: 'Standard' })), h('figure', {}, ca, h('figcaption', { text: 'Audit' }))),
      h('details', {}, h('summary', { text: 'Type the coordinates instead' }), coordBox), go));
  }
}

export async function renderAuditView(root, { id, auditId }) {
  const cleanups = [];
  const [wa, a] = await Promise.all([db.getWorkArea(id), db.getAudit(auditId)]);
  clear(root);
  if (!wa || !a) { root.append(h('p', { text: 'This audit no longer exists.' }), h('a', { class: 'btn', href: `#/area/${id}`, text: 'Back' })); return; }
  const std = await db.getStandard(a.standardId);
  const zones = std ? std.zones : Object.entries(a.zoneNames || {}).map(([zid, name]) => ({ id: zid, name }));
  const img = h('img', { class: 'result-img', alt: `Audit photo with zone results: ${a.okCount} of ${a.total} zones OK` });
  const ov = await db.getImage(a.overlayId); if (ov) cleanups.push(blobImg(img, ov.blob));
  root.append(crumbs(wa, id, `Audit ${fmtDate(a.createdAt)}`),
    h('div', { class: 'page-head' }, h('h1', { text: `5S Snap audit · ${labelText(a.label)}` }), h('p', { class: 'lede', text: fmtDate(a.createdAt) })),
    h('section', { class: 'card result' }, scoreBlock(a), img, h('p', { class: 'card-meta', text: methodNote(a) }), zoneTable(zones, a.zoneResults), h('p', { class: 'footnote', text: FOOTNOTE }),
      h('button', { class: 'btn btn-destructive', text: 'Delete audit', onclick: async () => {
        if (await dialog({ title: 'Delete this audit?', body: 'Saved Kaizen Reports keep their numbers.', buttons: [{ label: 'Cancel', value: false, autofocus: true }, { label: 'Delete', value: true, kind: 'destructive' }] })) { await db.deleteAudit(a.id); location.hash = `#/area/${id}`; }
      } })));
  return () => cleanups.forEach((f) => f());
}
