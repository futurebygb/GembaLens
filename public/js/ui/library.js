// Library (work areas) and the work-area hub. Owner: Rio (frontend-web-engineer).
import { h, clear, dialog, fmtDate, fmtFt, labelText, announce, showBanner } from './dom.js';
import * as db from '../db/db.js';
import { blobImg } from './images.js';
import { session, loadArea, orFallback, showUnavailable, recheckStorage, isSessionArea } from './storage-ui.js';

export async function renderLibrary(root) {
  const cleanups = [];
  clear(root);
  root.append(h('div', { class: 'page-head' },
    h('h1', { text: 'Work areas' }),
    h('p', { class: 'lede', text: '5S Snap audits and spaghetti diagrams, right in your browser.' })));
  // Storage that can't open must not break the library: show the banner and keep a session-only list.
  let stored = [];
  try { stored = await db.listWorkAreas(); if (session.storageUnavailable) recheckStorage().catch(() => {}); }
  catch (e) { if (!(e && e.code === 'STORAGE_UNAVAILABLE')) throw e; if (!document.querySelector('#banners [data-banner="storage"]')) showUnavailable('warning'); else session.storageUnavailable = true; }
  const areas = [...stored, ...session.areas.values()];
  const form = h('form', { class: 'card create-card', onsubmit: async (e) => {
    e.preventDefault();
    const name = form.querySelector('input').value;
    const sessionOnly = () => {                                   // a work area that lives only in this tab
      const nm = String(name || '').trim().slice(0, 60);
      if (!nm) { showBanner({ text: 'Give the work area a name.', kind: 'error' }); return; }
      const wa = { id: `mem-${crypto.randomUUID()}`, name: nm, createdAt: Date.now() };
      session.areas.set(wa.id, wa); session.names.set(wa.id, wa.name); announce('Work area created for this session only'); location.hash = `#/area/${wa.id}`;
    };
    if (session.storageUnavailable) { sessionOnly(); return; }
    try { const wa = await db.createWorkArea({ name }); location.hash = `#/area/${wa.id}`; }
    catch (err) { if (err && err.code === 'STORAGE_UNAVAILABLE') { showUnavailable('warning'); sessionOnly(); } else showBanner({ text: err.message, kind: 'error' }); }
  } },
  h('label', { for: 'new-area', class: 'field-label', text: areas.length ? 'New work area' : 'Create your first work area' }),
  h('div', { class: 'row' },
    h('input', { id: 'new-area', name: 'name', required: true, maxlength: '60', placeholder: 'e.g. CNC cell 3', autocomplete: 'off' }),
    h('button', { class: 'btn btn-primary', type: 'submit', text: 'Create' })));
  root.append(form);
  if (!areas.length) {
    root.append(h('div', { class: 'empty' },
      h('p', { text: 'No work areas yet. A work area is one place you improve: a cell, a bench or a tool crib.' }),
      h('p', { text: 'Want to look around first? Create a work area, then use the sample files on each tool screen.' })));
    return;
  }
  const grid = h('ul', { class: 'card-grid', 'aria-label': 'Work areas' });
  for (const wa of areas) {
    if (isSessionArea(wa.id)) {
      grid.append(h('li', {}, h('a', { class: 'card area-card', href: `#/area/${wa.id}` },
        h('div', { class: 'thumb thumb-empty', 'aria-hidden': 'true', text: 'This tab only' }),
        h('h2', { class: 'card-title', text: wa.name }),
        h('p', { class: 'card-meta', text: 'Session only: lost when you close this tab.' }))));
      continue;
    }
    const [std, audits, paths] = await orFallback(() => Promise.all([db.getActiveStandard(wa.id), db.listAudits(wa.id), db.listPaths(wa.id)]), [null, [], []]);
    const img = h('img', { class: 'thumb', alt: '', loading: 'lazy' });
    if (std) { const t = await orFallback(() => db.getImage(std.thumbId), null); if (t) cleanups.push(blobImg(img, t.blob)); }
    grid.append(h('li', {}, h('a', { class: 'card area-card', href: `#/area/${wa.id}` },
      std ? img : h('div', { class: 'thumb thumb-empty', 'aria-hidden': 'true', text: 'No standard yet' }),
      h('h2', { class: 'card-title', text: wa.name }),
      h('p', { class: 'card-meta' },
        audits[0] ? `Last 5S Snap score ${audits[0].score}% · ${audits[0].okCount} of ${audits[0].total} zones OK` : 'No audits yet'),
      h('p', { class: 'card-meta' }, paths[0] ? `Last walking distance ${fmtFt(paths[0].stats.distanceFt)}` : 'No walking paths yet'))));
  }
  root.append(grid);
  return () => cleanups.forEach((f) => f());
}

export async function renderArea(root, { id }) {
  const cleanups = [];
  const wa = await loadArea(id);
  clear(root);
  if (!wa) { root.append(h('p', { text: 'This work area no longer exists.' }), h('a', { href: '#/', class: 'btn', text: 'Back to work areas' })); return; }
  const local = isSessionArea(id);                               // session-only area or unavailable storage: nothing to read from disk
  const [std, audits, paths, reports] = local ? [null, [], [], []] : await orFallback(() => Promise.all([db.getActiveStandard(id), db.listAudits(id), db.listPaths(id), db.listReports(id)]), [null, [], [], []]);
  const memStd = session.standards.get(id) || null, hasStd = !!(std || memStd);
  root.append(h('nav', { class: 'crumbs', 'aria-label': 'Breadcrumb' }, h('a', { href: '#/', text: 'Work areas' }), ' / ', h('span', { 'aria-current': 'page', text: wa.name })));
  root.append(h('div', { class: 'page-head' }, h('h1', { text: wa.name }),
    h('div', { class: 'actions' },
      h('a', { class: 'btn btn-primary', href: `#/area/${id}/audit`, 'aria-disabled': hasStd ? null : 'true', tabindex: hasStd ? null : '-1', text: 'Run 5S audit' }),
      h('a', { class: 'btn btn-primary', href: `#/area/${id}/spaghetti`, text: 'Record walking path' }),
      h('a', { class: 'btn', href: `#/area/${id}/report`, text: 'New Kaizen Report' }))));

  // Standard
  const stdSec = h('section', { class: 'card section', 'aria-labelledby': 'std-h' }, h('h2', { id: 'std-h', text: '5S Snap standard' }));
  if (std) {
    const img = h('img', { class: 'std-preview', alt: `Standard photo for ${wa.name} with ${std.zones.length} zones` });
    const im = await orFallback(() => db.getImage(std.thumbId), null); if (im) cleanups.push(blobImg(img, im.blob));
    stdSec.append(img, h('p', { class: 'card-meta', text: `${std.zones.length} zones: ${std.zones.map((z) => z.name).join(', ')} · set ${fmtDate(std.createdAt)}` }),
      h('a', { class: 'btn', href: `#/area/${id}/standard`, text: 'Replace standard' }));
  } else if (memStd) {
    stdSec.append(h('p', { class: 'card-meta', text: `Standard kept for this session only: ${memStd.zones.length} zones.` }),
      h('a', { class: 'btn', href: `#/area/${id}/standard`, text: 'Replace standard' }));
  } else {
    stdSec.append(h('p', { text: 'Take a photo of the area when it is the way it should be, then mark a zone around each item.' }),
      h('a', { class: 'btn btn-primary', href: `#/area/${id}/standard`, text: 'Set the standard' }));
  }
  root.append(stdSec);

  const list = (title, items, row, emptyText) => {
    const sec = h('section', { class: 'card section' }, h('h2', { text: title }));
    if (!items.length) sec.append(h('p', { class: 'card-meta', text: emptyText }));
    else sec.append(h('ul', { class: 'list' }, items.map(row)));
    return sec;
  };
  root.append(list('5S audits', audits, (a) => h('li', {}, h('a', { href: `#/area/${id}/audit/${a.id}`, class: 'list-row' },
    h('span', { class: `tag tag-${a.label}`, text: labelText(a.label) }),
    h('span', { class: 'list-main', text: `5S Snap score ${a.score}% · ${a.okCount} of ${a.total} zones OK` }),
    h('span', { class: 'list-meta', text: fmtDate(a.createdAt) }))), 'No audits yet.'));
  root.append(list('Walking paths', paths, (p) => h('li', {}, h('a', { href: `#/area/${id}/path/${p.id}`, class: 'list-row' },
    h('span', { class: `tag tag-${p.label}`, text: labelText(p.label) }),
    h('span', { class: 'list-main', text: `Walking distance ${fmtFt(p.stats.distanceFt)} · ${p.stats.durationS.toFixed(1)} s` }),
    h('span', { class: 'list-meta', text: fmtDate(p.createdAt) }))), 'No walking paths yet.'));
  root.append(list('Kaizen Reports', reports, (r) => h('li', {}, h('a', { href: `#/report/${r.id}`, class: 'list-row' },
    h('span', { class: 'list-main', text: r.title }), h('span', { class: 'list-meta', text: fmtDate(r.createdAt) }))), 'No reports yet.'));

  if (local) root.append(h('p', { class: 'card-meta', text: 'This work area exists only in this tab. Nothing here is saved.' }));
  if (session.storageUnavailable && !local) { /* the library can't be opened: no delete */ }
  else root.append(h('section', { class: 'danger-zone' }, h('button', { class: 'btn btn-destructive', text: 'Delete work area', onclick: async () => {
    const ok = await dialog({ title: `Delete "${wa.name}"?`, body: 'This deletes its standard, audits, walking paths and reports from this browser. It can\'t be undone.',
      buttons: [{ label: 'Cancel', value: false, autofocus: true }, { label: 'Delete', value: true, kind: 'destructive' }] });
    if (!ok) return;
    if (local) { session.areas.delete(id); session.standards.delete(id); } else await db.deleteWorkArea(id); announce('Work area deleted'); location.hash = '#/';
  } })));
  return () => cleanups.forEach((f) => f());
}
