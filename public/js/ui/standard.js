// 5S Snap: set the standard photo and draw named zones. Owner: Rio (frontend-web-engineer).
// Interaction spec: docs/design/ux/flows.md section 2.2 (drag to draw; full keyboard/form equivalent).
import { h, clear, announce, showBanner, clearBanner, actionBar, toast, setOn, isOff } from './dom.js';
import * as db from '../db/db.js';
import { decodePhoto, storedCopy, thumbnail, fetchSample } from './images.js';
import { drawZones } from './charts.js';
import { session, COPY, loadArea, reportSaveFailure, recheckStorage, inMemory, isSessionArea, NOT_SAVED_STATUS } from './storage-ui.js';

export async function renderStandard(root, { id }) {
  const wa = await loadArea(id);
  clear(root);
  if (!wa) { root.append(h('p', { text: 'This work area no longer exists.' })); return; }
  root.append(h('nav', { class: 'crumbs', 'aria-label': 'Breadcrumb' }, h('a', { href: '#/', text: 'Work areas' }), ' / ', h('a', { href: `#/area/${id}`, text: wa.name }), ' / ', h('span', { 'aria-current': 'page', text: 'Standard' })));
  root.append(h('div', { class: 'page-head' }, h('h1', { text: 'Set the 5S Snap standard' }),
    h('p', { class: 'lede', text: 'Photograph the area the way it should look, with every item in its place and no people in the shot. Then draw a zone around each item.' })));
  const body = h('div', { class: 'stack' }); root.append(body);
  let photo = null, zones = [], selected = null, openId = null, isSample = false, saving = false;

  const fileInput = h('input', { type: 'file', accept: 'image/*', id: 'std-file', class: 'visually-hidden', onchange: () => { if (fileInput.files[0]) load(fileInput.files[0], false); } });
  // Phones: "Take photo" opens the rear camera (capture), "Choose photo" opens the photo library / files.
  const cameraInput = h('input', { type: 'file', accept: 'image/*', capture: 'environment', id: 'std-camera', class: 'visually-hidden', onchange: () => { if (cameraInput.files[0]) load(cameraInput.files[0], false); } });
  const chooser = h('div', { class: 'card chooser' },
    h('label', { for: 'std-camera', class: 'btn btn-primary', text: 'Take photo' }), cameraInput,
    h('label', { for: 'std-file', class: 'btn', text: 'Choose photo' }), fileInput,
    h('button', { class: 'btn', id: 'use-sample-standard', text: 'Use sample photo', onclick: async () => load(await fetchSample('5s-standard.jpg'), true) }),
    h('p', { class: 'card-meta', text: 'The photo stays on this device.' }));
  body.append(chooser);

  const canvas = h('canvas', { class: 'editor-canvas', tabindex: '0', role: 'application', 'aria-label': 'Standard photo. Drag to draw a zone. With a zone selected, arrow keys move it, Shift+arrow moves 10 pixels, Delete removes it.' });
  const ctx = canvas.getContext('2d');
  const zoneList = h('ol', { class: 'zone-list', 'aria-label': 'Zones' });
  const saveBtn = h('button', { class: 'btn btn-primary', id: 'save-standard', type: 'button', 'aria-disabled': 'true', 'aria-describedby': 'action-status', text: 'Save standard', onclick: () => save() });
  const bar = actionBar({ status: 'Add a zone', actions: [saveBtn] }); bar.hidden = true;
  const sampleZonesBtn = h('button', { class: 'btn', id: 'use-sample-zones', hidden: true, text: 'Use sample zones', onclick: async () => {
    const z = await fetchSample('5s-sample-zones.json'); zones = z.zones.map((q) => ({ ...q, id: crypto.randomUUID() })); selected = null; openId = null; refresh();
    toast(zones.length === 1 ? '1 zone added' : `${zones.length} zones added`);
  } });
  const editor = h('div', { class: 'editor', hidden: true },
    h('div', { class: 'canvas-wrap' }, canvas),
    h('div', { class: 'card zone-panel' }, h('h2', { text: 'Zones' }),
      h('p', { class: 'card-meta', text: 'Drag on the photo, or add a zone and type its position.' }),
      h('div', { class: 'row wrap' }, h('button', { class: 'btn', id: 'add-zone', text: 'Add zone', onclick: () => {
        if (!photo) return;
        const w = Math.round(photo.width / 6), hh = Math.round(photo.height / 4);
        addZone({ x: Math.round(photo.width / 2 - w / 2), y: Math.round(photo.height / 2 - hh / 2), w, h: hh });
      } }), sampleZonesBtn),
      zoneList));
  body.append(editor, bar);

  async function load(blob, sample) {
    try {
      photo = await decodePhoto(blob); isSample = sample; zones = []; selected = null; openId = null;
      canvas.width = photo.width; canvas.height = photo.height;
      editor.hidden = false; bar.hidden = false; sampleZonesBtn.hidden = !sample; refresh(); canvas.focus({ preventScroll: true });
      if (sample) toast('Sample photo loaded'); else announce('Photo loaded. Draw zones around each item.');
    } catch (e) { showBanner({ text: e.message, kind: 'error' }); }
  }
  function addZone(r) {
    const z = { id: crypto.randomUUID(), name: `Zone ${zones.length + 1}`, weight: 1, ...r };
    zones.push(z); selected = z.id; openId = z.id; refresh();
    zoneList.querySelector(`[data-zone="${z.id}"] input[name="name"]`)?.select();
    announce(`${z.name} added`);
  }
  function draw() {
    if (!photo) return;
    ctx.drawImage(photo.canvas, 0, 0);
    drawZones(ctx, zones, null, { selectedId: selected, scale: photo.width / 900 });
  }
  const fmtSum = (z) => `${Math.round(z.x)}, ${Math.round(z.y)}, ${Math.round(z.w)}×${Math.round(z.h)}`;
  const probOf = (z) => (!z.name.trim() ? 'Needs a name' : (z.w < 8 || z.h < 8) ? 'Too small' : '');
  function refresh() {
    draw();
    clear(zoneList);
    zones.forEach((z, i) => {
      const num = (name, label, max) => h('label', { class: 'mini' }, label, h('input', { type: 'number', name, inputmode: 'numeric', min: '0', max: String(max), value: String(Math.round(z[name])),
        oninput: (e) => { z[name] = Math.max(0, Math.min(max, Number(e.target.value) || 0)); sync(); }, onchange: (e) => { z[name] = Math.max(0, Math.min(max, Number(e.target.value) || 0)); draw(); sync(); } }));
      const nameEl = h('span', { class: 'zone-name' }), sumEl = h('span', { class: 'zone-sum' }), numEl = h('span', { class: 'zone-num', 'aria-hidden': 'true', text: String(i + 1) });
      const pid = `zone-panel-${z.id}`;
      const toggle = h('button', { type: 'button', class: 'zone-toggle', 'aria-expanded': 'false', 'aria-controls': pid, onclick: () => {
        if (openId === z.id) openId = null; else { openId = z.id; selected = z.id; draw(); }
        markSelected(); if (openId === z.id) li.scrollIntoView({ block: 'nearest' });
      } }, numEl, h('span', { class: 'zone-text' }, nameEl, sumEl), h('span', { class: 'zone-chev', 'aria-hidden': 'true', text: '⌄' }));
      function sync() {
        nameEl.textContent = z.name || 'Unnamed zone';
        const p = probOf(z); sumEl.textContent = p ? `⚠ ${p}` : fmtSum(z); li.classList.toggle('invalid', !!p);
        toggle.setAttribute('aria-label', `Zone ${i + 1}, ${z.name || 'unnamed'}, x ${Math.round(z.x)}, y ${Math.round(z.y)}, ${Math.round(z.w)} by ${Math.round(z.h)}${p ? '. ' + p : ''}`);
        validate();
      }
      const panel = h('div', { class: 'zone-fields', id: pid, role: 'group', 'aria-label': `Zone ${i + 1} details` },
        h('label', { class: 'mini grow' }, `Zone ${i + 1} name`, h('input', { name: 'name', value: z.name, maxlength: '60', required: true, oninput: (e) => { z.name = e.target.value; draw(); sync(); } })),
        h('div', { class: 'row wrap' }, num('x', 'X', photo.width), num('y', 'Y', photo.height), num('w', 'W', photo.width), num('h', 'H', photo.height),
          h('label', { class: 'mini' }, 'Weight', h('input', { type: 'number', name: 'weight', min: '1', max: '5', value: String(z.weight), onchange: (e) => { z.weight = Math.max(1, Math.min(5, Number(e.target.value) || 1)); } })),
          h('button', { type: 'button', class: 'btn btn-small btn-plain', 'aria-label': `Remove ${z.name}`, text: 'Remove', onclick: () => {
            zones = zones.filter((q) => q !== z); if (selected === z.id) selected = null; if (openId === z.id) openId = null; refresh(); announce('Zone removed');
            (zoneList.querySelectorAll('.zone-toggle')[i] || document.getElementById('add-zone'))?.focus();
          } })));
      const li = h('li', { class: 'zone-row', 'data-zone': z.id, onfocusin: () => { if (selected !== z.id) { selected = z.id; draw(); markSelected(); } } }, toggle, panel);
      zoneList.append(li); sync();
    });
    markSelected(); validate();
  }
  function markSelected() {
    zoneList.querySelectorAll('.zone-row').forEach((li) => {
      const id = li.dataset.zone, open = id === openId;
      li.classList.toggle('selected', id === selected); li.classList.toggle('open', open);
      li.querySelector('.zone-toggle').setAttribute('aria-expanded', String(open));
    });
  }
  function problem() {
    if (!zones.length) return 'Add a zone';
    for (const [i, z] of zones.entries()) { if (!z.name.trim()) return `Name zone ${i + 1}`; if (z.w < 8 || z.h < 8) return `Zone ${i + 1} is too small`; }
    return null;
  }
  const memory = () => inMemory(id);
  function validate() {
    if (saving) return;
    const p = problem();
    const label = memory() ? 'Continue without saving' : 'Save standard';
    if (saveBtn.textContent !== label) saveBtn.textContent = label;     // never replace the text node needlessly: WebKit drops a click whose target changed mid-tap
    saveBtn.dataset.mode = memory() ? 'memory' : 'disk';
    setOn(saveBtn, !p);
    bar.setStatus(p || (memory() ? COPY.notSaved : zones.length === 1 ? '1 zone' : `${zones.length} zones`), !!p);
  }
  // Disabled button clicked: move focus to whatever fixes it.
  function focusFix() {
    if (!zones.length) { document.getElementById('add-zone')?.focus(); return; }
    const z = zones.find((q) => !q.name.trim() || q.w < 8 || q.h < 8); if (!z) return;
    selected = z.id; openId = z.id; markSelected();
    zoneList.querySelector(`[data-zone="${z.id}"] input[name="${!z.name.trim() ? 'name' : 'w'}"]`)?.focus();
  }

  // pointer drawing / moving (image coordinates)
  const toImg = (e) => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) * canvas.width / r.width, (e.clientY - r.top) * canvas.height / r.height]; };
  let drag = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (!photo) return; canvas.setPointerCapture(e.pointerId);
    const [x, y] = toImg(e);
    const hit = [...zones].reverse().find((z) => x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h);
    if (hit) { selected = hit.id; openId = hit.id; drag = { mode: 'move', z: hit, dx: x - hit.x, dy: y - hit.y }; markSelected(); draw(); zoneList.querySelector(`[data-zone="${hit.id}"]`)?.scrollIntoView({ block: 'nearest' }); }
    else drag = { mode: 'draw', x0: x, y0: y, r: null };
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return; const [x, y] = toImg(e);
    if (drag.mode === 'move') { drag.z.x = Math.round(Math.max(0, Math.min(photo.width - drag.z.w, x - drag.dx))); drag.z.y = Math.round(Math.max(0, Math.min(photo.height - drag.z.h, y - drag.dy))); draw(); }
    else { drag.r = { x: Math.round(Math.min(x, drag.x0)), y: Math.round(Math.min(y, drag.y0)), w: Math.round(Math.abs(x - drag.x0)), h: Math.round(Math.abs(y - drag.y0)) }; draw(); ctx.setLineDash([10, 6]); ctx.lineWidth = 3; ctx.strokeStyle = '#ffd60a'; ctx.strokeRect(drag.r.x, drag.r.y, drag.r.w, drag.r.h); ctx.setLineDash([]); }
  });
  const end = () => { if (!drag) return; const d = drag; drag = null; if (d.mode === 'draw' && d.r && d.r.w >= 12 && d.r.h >= 12) addZone(d.r); else refresh(); };
  canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('keydown', (e) => {
    const z = zones.find((q) => q.id === selected); if (!z) return;
    const step = e.shiftKey ? 10 : 1, mv = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (mv) { e.preventDefault(); z.x = Math.max(0, Math.min(photo.width - z.w, z.x + mv[0])); z.y = Math.max(0, Math.min(photo.height - z.h, z.y + mv[1])); refresh(); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); zones = zones.filter((q) => q !== z); selected = null; openId = null; refresh(); announce('Zone removed'); }
  });

  function setBusy(on) {
    saving = on;
    if (on) { setOn(saveBtn, false); saveBtn.textContent = 'Saving…'; bar.setStatus('Saving…'); } else validate();
  }
  /** Everything is prepared before the database is touched (no awaits inside the transaction). */
  async function prepare() {
    const img = await storedCopy(photo.canvas);                      // stored copy: <= 1600 px, JPEG 0.88; the audit decodes this stored JPEG, so the engine sees exactly it
    const k = img.scale;
    const image = { blob: img.blob, width: img.width, height: img.height };
    const thumb = await thumbnail(photo.canvas);
    const zs = k < 1 ? zones.map((z) => ({ ...z, x: z.x * k, y: z.y * k, w: z.w * k, h: z.h * k })) : zones;
    return { image, thumb, zones: zs };
  }
  async function save() {
    if (saving) return;
    if (isOff(saveBtn)) { focusFix(); return; }
    setBusy(true);
    let failed = false;
    try {
      const prep = await prepare();
      if (memory() && (isSessionArea(id) || !(await recheckStorage(id)))) {   // re-probe: storage may be back, then this is a normal save
        session.standards.set(id, { ...prep, sample: isSample });
        toast('Standard kept for this session only'); location.hash = `#/area/${id}/audit`; return;
      }
      await db.saveStandard({ workAreaId: id, ...prep, sample: isSample });
      db.requestPersistOnce().catch(() => {});
      clearBanner('storage'); toast('Standard saved'); location.hash = `#/area/${id}`;
    } catch (e) {
      reportSaveFailure(e, { retry: () => save(), bar }); failed = true;
      if (e && e.code === 'STORAGE_UNAVAILABLE') session.storageUnavailable = true;
    } finally { setBusy(false); if (failed) bar.setStatus(NOT_SAVED_STATUS, true); }
  }
  // Early warning: probe storage once when the screen opens (does not block the screen).
  // Also re-probes when memory mode was set earlier: it is not sticky (storage may be back).
  recheckStorage(id).then(() => validate()).catch(() => {});
}
