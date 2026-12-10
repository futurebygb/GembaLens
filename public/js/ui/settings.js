// Settings: engine status, storage, Export / Import, Reset app data. Owner: Rio (frontend-web-engineer).
import { h, clear, announce, showBanner, dialog, fmtBytes, download } from './dom.js';
import * as db from '../db/db.js';
import { exportLibrary, importLibrary, exportFileName } from '../db/portability.js';
import { engine, onEngineStatus, engineMessage } from './engine.js';

export async function renderSettings(root) {
  clear(root);
  root.append(h('div', { class: 'page-head' }, h('h1', { text: 'Settings' })));
  // engine
  const engLine = h('p', { id: 'engine-status-detail', role: 'status' });
  const off = onEngineStatus((s, info) => { engLine.textContent = engineMessage(s, info) + (s === 'ready' && info ? ` · started in ${info.initMs} ms` : ''); });
  root.append(h('section', { class: 'card section' }, h('h2', { text: 'Vision engine' }), engLine,
    h('p', { class: 'card-meta', text: 'OpenCV.js runs as WebAssembly in a background worker, so the page stays responsive.' }),
    h('button', { class: 'btn', id: 'restart-engine', text: 'Restart engine', onclick: () => { engine.restart(); announce('Restarting the vision engine'); } })));
  // storage
  const st = await db.storageInfo();
  root.append(h('section', { class: 'card section' }, h('h2', { text: 'Storage on this device' }),
    h('p', { text: `Using ${fmtBytes(st.usage)} of ${fmtBytes(st.quota)} available.` }),
    h('p', { text: st.persisted ? 'Persistent storage is on: the browser will not clear your library to free space.' : 'Persistent storage is off: the browser may clear your library if the device runs low on space. Export a copy from time to time.' }),
    h('p', { class: 'card-meta', id: 'storage-help', text: "If saving fails, open Gemba Lens in a normal (non-private) tab. Private tabs can block the app from saving." }),
    h('p', { class: 'card-meta', text: 'Safari can delete site data after 7 days without a visit. Export is your backup.' })));
  // export / import
  const importInput = h('input', { type: 'file', accept: 'application/json,.json', id: 'import-file', class: 'visually-hidden', onchange: async () => {
    const file = importInput.files[0]; if (!file) return;
    try { const counts = await importLibrary(JSON.parse(await file.text())); showBanner({ text: `Imported ${counts.workAreas} work areas, ${counts.audits} audits, ${counts.paths} paths and ${counts.reports} reports.`, kind: 'info' }); announce('Import finished'); }
    catch (e) { showBanner({ text: e instanceof SyntaxError ? "This file isn't a Gemba Lens export." : e.message, kind: 'error' }); }
    importInput.value = '';
  } });
  root.append(h('section', { class: 'card section' }, h('h2', { text: 'Back up and move your library' }),
    h('p', { text: 'Export saves every work area, standard photo, audit, walking path and report into one file. Video is never included, because it is never saved.' }),
    h('div', { class: 'row wrap' },
      h('button', { class: 'btn btn-primary', id: 'export-library', text: 'Export library', onclick: async (e) => {
        e.target.disabled = true;
        try { const data = await exportLibrary(); download(new Blob([JSON.stringify(data)], { type: 'application/json' }), exportFileName()); announce('Export ready'); }
        catch (err) { showBanner({ text: err.message, kind: 'error' }); }
        e.target.disabled = false;
      } }),
      h('label', { for: 'import-file', class: 'btn', text: 'Import library' }), importInput)));
  // reset
  root.append(h('section', { class: 'card section danger-zone' }, h('h2', { text: 'Reset app data' }),
    h('p', { text: 'Deletes all work areas, photos, audits, walking paths and reports from this browser.' }),
    h('button', { class: 'btn btn-destructive', id: 'reset-app-data', text: 'Reset app data', onclick: async () => {
      const ok = await dialog({ title: 'Delete everything?', body: "Delete all work areas, photos, audits, paths and reports from this browser? This can't be undone. Export first if you want a copy.",
        buttons: [{ label: 'Cancel', value: false, autofocus: true }, { label: 'Delete everything', value: true, kind: 'destructive' }] });
      if (!ok) return;
      try {
        await db.resetAppData({ onBlocked: () => showBanner({ text: 'Gemba Lens is open in another tab. Close it to finish deleting.', kind: 'warn', id: 'reset' }) });
        location.hash = '#/'; location.reload();
      } catch (e) { showBanner({ text: e.message, kind: 'error' }); }
    } })));
  return off;
}
