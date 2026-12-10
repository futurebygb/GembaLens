// Two-point calibration editor (D6). Owner: Rio (frontend-web-engineer).
// Spec: knowledge/ux-designer-apple-hig/examples/02-two-point-calibration-interaction.md and docs/design/ux/flows.md.
import { h, clear, announce } from './dom.js';

/**
 * frame: canvas-like source at working size. Returns { el, get(): {p1,p2,feet,ftPerPx}|null, set(p1,p2,feet) }.
 * onChange(valid) fires on every edit.
 */
/** 'Tap' on touch screens, 'Click' otherwise. */
export const pointVerb = () => (window.matchMedia && matchMedia('(pointer: coarse)').matches ? 'Tap' : 'Click');

export function calibrationEditor(frame, { onChange = () => {} } = {}) {
  const W = frame.width, H = frame.height;
  let p1 = null, p2 = null, feet = 10;
  const canvas = h('canvas', { class: 'editor-canvas', tabindex: '0', 'aria-label': `First video frame. ${pointVerb()} two floor marks a known distance apart.` });
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  const msg = h('p', { class: 'field-hint', 'aria-live': 'polite' });
  const pxInfo = h('span', { class: 'card-meta' });
  const field = (label, get, set, attrs = {}) => h('label', { class: 'mini' }, label, h('input', { type: 'number', inputmode: 'decimal', ...attrs, value: get(), onchange: (e) => { set(Number(e.target.value)); update(); } }));
  const fields = h('div', { class: 'row wrap' });
  function buildFields() {
    clear(fields);
    fields.append(
      field('Point 1 X', () => (p1 ? p1[0] : ''), (v) => { p1 = [v, p1 ? p1[1] : 0]; }, { 'aria-label': 'Point 1 X (pixels)', id: 'cal-p1x' }),
      field('Point 1 Y', () => (p1 ? p1[1] : ''), (v) => { p1 = [p1 ? p1[0] : 0, v]; }, { 'aria-label': 'Point 1 Y (pixels)', id: 'cal-p1y' }),
      field('Point 2 X', () => (p2 ? p2[0] : ''), (v) => { p2 = [v, p2 ? p2[1] : 0]; }, { 'aria-label': 'Point 2 X (pixels)', id: 'cal-p2x' }),
      field('Point 2 Y', () => (p2 ? p2[1] : ''), (v) => { p2 = [p2 ? p2[0] : 0, v]; }, { 'aria-label': 'Point 2 Y (pixels)', id: 'cal-p2y' }),
      field('Distance between 1 and 2 (ft)', () => feet, (v) => { feet = v; }, { id: 'cal-feet', step: '0.5', min: '1', max: '200' }));
  }
  function valid() {
    if (!p1 || !p2) return { ok: false, text: `${pointVerb()} point 1, then point 2.` };
    const d = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    if (d < 50) return { ok: false, text: 'Pick marks farther apart for a more accurate scale.' };
    if (!(feet >= 1 && feet <= 200)) return { ok: false, text: 'Enter a distance between 1 and 200 ft.' };
    const edge = [p1, p2].some((p) => p[0] < 0.1 * W || p[0] > 0.9 * W || p[1] < 0.1 * H || p[1] > 0.9 * H);
    return { ok: true, text: edge ? 'Marks near the edge can be distorted by the lens. Use marks nearer the middle if you can.' : `Scale ${(feet / d).toFixed(3)} ft per pixel.` };
  }
  function draw() {
    ctx.drawImage(frame, 0, 0, W, H);
    if (p1 && p2) { ctx.strokeStyle = '#ffd60a'; ctx.lineWidth = 3; ctx.setLineDash([10, 6]); ctx.beginPath(); ctx.moveTo(p1[0], p1[1]); ctx.lineTo(p2[0], p2[1]); ctx.stroke(); ctx.setLineDash([]); }
    [p1, p2].forEach((p, i) => { if (!p) return; ctx.fillStyle = '#0a84ff'; ctx.beginPath(); ctx.arc(p[0], p[1], 11, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke(); ctx.fillStyle = '#fff'; ctx.font = 'bold 14px system-ui'; ctx.fillText(String(i + 1), p[0] - 4, p[1] + 5); });
  }
  function update() {
    draw(); const v = valid(); msg.textContent = v.text;
    pxInfo.textContent = p1 && p2 ? `Line length ${Math.round(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]))} px` : '';
    onChange(v.ok, v.text);
  }
  const toImg = (e) => { const r = canvas.getBoundingClientRect(); return [Math.round((e.clientX - r.left) * W / r.width), Math.round((e.clientY - r.top) * H / r.height)]; };
  let dragIdx = -1;
  canvas.addEventListener('pointerdown', (e) => {
    const q = toImg(e); canvas.setPointerCapture(e.pointerId);
    if (!p1) { p1 = q; announce('Calibration point 1 placed'); }
    else if (!p2) { p2 = q; announce('Calibration point 2 placed'); }
    else { dragIdx = Math.hypot(q[0] - p1[0], q[1] - p1[1]) <= Math.hypot(q[0] - p2[0], q[1] - p2[1]) ? 0 : 1; if (dragIdx === 0) p1 = q; else p2 = q; }
    buildFields(); update();
  });
  canvas.addEventListener('pointermove', (e) => { if (dragIdx < 0) return; const q = toImg(e); if (dragIdx === 0) p1 = q; else p2 = q; update(); });
  canvas.addEventListener('pointerup', () => { if (dragIdx >= 0) { dragIdx = -1; buildFields(); update(); } });
  buildFields(); update();
  const el = h('div', { class: 'stack' },
    h('p', { text: `${pointVerb()} two marks on the floor that you know the distance between, like tape marks or the ends of a row of floor tiles. Then enter that distance.` }),
    h('div', { class: 'canvas-wrap' }, canvas), fields, h('div', { class: 'row wrap' }, msg, pxInfo));
  return {
    el,
    get: () => (valid().ok ? { p1: [...p1], p2: [...p2], feet, ftPerPx: feet / Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) } : null),
    set: (a, b, f) => { p1 = [...a]; p2 = [...b]; feet = f; buildFields(); update(); },
  };
}
