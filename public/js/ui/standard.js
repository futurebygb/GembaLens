// 5S Snap: set the standard photo and draw named zones. Owner: Rio (frontend-web-engineer).
// Interaction spec: docs/design/ux/flows.md section 2.2 (drag to draw; full keyboard/form equivalent).
import { h, clear, announce, showBanner } from './dom.js';
import * as db from '../db/db.js';
import { decodePhoto, toJpeg, thumbnail, fetchSample } from './images.js';
import { drawZones } from './charts.js';

export async function renderStandard(root, { id }) {
  const wa = await db.getWorkArea(id);
  clear(root);
  if (!wa) { root.append(h('p', { text: 'This work area no longer exists.' })); return; }
  root.append(h('nav', { class: 'crumbs', 'aria-label': 'Breadcrumb' }, h('a', { href: '#/', text: 'Work areas' }), ' / ', h('a', { href: `#/area/${id}`, text: wa.name }), ' / ', h('span', { 'aria-current': 'page', text: 'Standard' })));
  root.append(h('div', { class: 'page-head' }, h('h1', { text: 'Set the 5S Snap standard' }),
    h('p', { class: 'lede', text: 'Photograph the area the way it should look, with every item in its place and no people in the shot. Then draw a zone around each item.' })));
  const body = h('div', { class: 'stack' }); root.append(body);
  let photo = null, zones = [], selected = null, isSample = false;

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
  const saveBtn = h('button', { class: 'btn btn-primary', id: 'save-standard', disabled: true, text: 'Save standard', onclick: save });
  const sampleZonesBtn = h('button', { class: 'btn', id: 'use-sample-zones', hidden: true, text: 'Use sample zones', onclick: async () => {
    const z = await fetchSample('5s-sample-zones.json'); zones = z.zones.map((q) => ({ ...q, id: crypto.randomUUID() })); selected = null; refresh(); announce(`${zones.length} sample zones added`);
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
      zoneList, saveBtn));
  body.append(editor);

  async function load(blob, sample) {
    try {
      photo = await decodePhoto(blob); isSample = sample; zones = []; selected = null;
      canvas.width = photo.width; canvas.height = photo.height;
      editor.hidden = false; sampleZonesBtn.hidden = !sample; refresh(); canvas.focus();
      announce('Photo loaded. Draw zones around each item.');
    } catch (e) { showBanner({ text: e.message, kind: 'error' }); }
  }
  function addZone(r) {
    const z = { id: crypto.randomUUID(), name: `Zone ${zones.length + 1}`, weight: 1, ...r };
    zones.push(z); selected = z.id; refresh();
    zoneList.querySelector(`[data-zone="${z.id}"] input[name="name"]`)?.select();
    announce(`${z.name} added`);
  }
  function draw() {
    if (!photo) return;
    ctx.drawImage(photo.canvas, 0, 0);
    drawZones(ctx, zones, null, { selectedId: selected, scale: photo.width / 900 });
  }
  function refresh() {
    draw();
    clear(zoneList);
    zones.forEach((z, i) => {
      const num = (name, label, max) => h('label', { class: 'mini' }, label, h('input', { type: 'number', name, inputmode: 'numeric', min: '0', max: String(max), value: String(Math.round(z[name])),
        onchange: (e) => { z[name] = Math.max(0, Math.min(max, Number(e.target.value) || 0)); draw(); } }));
      zoneList.append(h('li', { class: `zone-row${z.id === selected ? ' selected' : ''}`, 'data-zone': z.id, onfocusin: () => { if (selected !== z.id) { selected = z.id; draw(); markSelected(); } } },
        h('label', { class: 'mini grow' }, `Zone ${i + 1} name`, h('input', { name: 'name', value: z.name, maxlength: '60', required: true, oninput: (e) => { z.name = e.target.value; draw(); validate(); } })),
        h('div', { class: 'row wrap' }, num('x', 'X', photo.width), num('y', 'Y', photo.height), num('w', 'W', photo.width), num('h', 'H', photo.height),
          h('label', { class: 'mini' }, 'Weight', h('input', { type: 'number', name: 'weight', min: '1', max: '5', value: String(z.weight), onchange: (e) => { z.weight = Math.max(1, Math.min(5, Number(e.target.value) || 1)); } })),
          h('button', { class: 'btn btn-small btn-plain', 'aria-label': `Remove ${z.name}`, text: 'Remove', onclick: () => { zones = zones.filter((q) => q !== z); if (selected === z.id) selected = null; refresh(); } }))));
    });
    validate();
  }
  function markSelected() { zoneList.querySelectorAll('.zone-row').forEach((li) => li.classList.toggle('selected', li.dataset.zone === selected)); }
  function validate() { saveBtn.disabled = !(zones.length && zones.every((z) => z.name.trim() && z.w >= 8 && z.h >= 8)); }

  // pointer drawing / moving (image coordinates)
  const toImg = (e) => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) * canvas.width / r.width, (e.clientY - r.top) * canvas.height / r.height]; };
  let drag = null;
  canvas.addEventListener('pointerdown', (e) => {
    if (!photo) return; canvas.setPointerCapture(e.pointerId);
    const [x, y] = toImg(e);
    const hit = [...zones].reverse().find((z) => x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h);
    if (hit) { selected = hit.id; drag = { mode: 'move', z: hit, dx: x - hit.x, dy: y - hit.y }; markSelected(); draw(); }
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
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); zones = zones.filter((q) => q !== z); selected = null; refresh(); announce('Zone removed'); }
  });

  async function save() {
    saveBtn.disabled = true; saveBtn.textContent = 'Saving…';
    try {
      const image = { blob: await toJpeg(photo.canvas, 0.88), width: photo.width, height: photo.height };
      const thumb = await thumbnail(photo.canvas);
      await db.saveStandard({ workAreaId: id, image, thumb, zones, sample: isSample });
      db.requestPersistOnce().catch(() => {});
      announce('Standard saved'); location.hash = `#/area/${id}`;
    } catch (e) { showBanner({ text: e.message, kind: 'error' }); saveBtn.disabled = false; saveBtn.textContent = 'Save standard'; }
  }
}
