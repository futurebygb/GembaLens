// Tiny DOM helpers. Owner: Rio (frontend-web-engineer).
// User text is always set with textContent (never innerHTML): PRIV-06 / OWASP DOM XSS.

/** h('button', { class: 'btn', onclick: fn, 'aria-label': 'x' }, 'Text', childNode) */
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k in el && typeof v !== 'string') el[k] = v;           // e.g. disabled, checked, value as non-string
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  append(el, children);
  return el;
}
export function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}
export const clear = (el) => { while (el.firstChild) el.firstChild.remove(); return el; };
export const $ = (sel, root = document) => root.querySelector(sel);

let liveTimer = null;
/** Announce to screen readers (polite). */
export function announce(text) {
  const live = document.getElementById('live');
  if (!live) return;
  live.textContent = '';
  clearTimeout(liveTimer);
  liveTimer = setTimeout(() => { live.textContent = text; }, 50);
}

/** Banner under the tab bar: { text, kind: 'info'|'warn'|'error', action?: { label, onclick } } */
export function showBanner({ text, kind = 'info', action = null, id = 'main' }) {
  const host = document.getElementById('banners');
  if (!host) return;
  host.querySelector(`[data-banner="${id}"]`)?.remove();
  const b = h('div', { class: `banner banner-${kind}`, role: kind === 'error' ? 'alert' : 'status', 'data-banner': id },
    h('span', { class: 'banner-icon', 'aria-hidden': 'true', text: kind === 'error' ? '!' : kind === 'warn' ? '!' : 'i' }),
    h('span', { class: 'banner-text', text }),
    action ? h('button', { class: 'btn btn-small', onclick: action.onclick, text: action.label }) : null,
    h('button', { class: 'btn btn-small btn-plain', 'aria-label': 'Dismiss', onclick: () => b.remove(), text: 'Close' }));
  host.append(b);
  return b;
}
export function clearBanner(id = 'main') { document.querySelector(`#banners [data-banner="${id}"]`)?.remove(); }

/** Modal dialog (native <dialog>). Resolves with the value of the button pressed (or null on Esc). */
export function dialog({ title, body, buttons = [{ label: 'OK', value: true, kind: 'primary' }], content = null }) {
  return new Promise((resolve) => {
    const dlg = h('dialog', { class: 'sheet glass', 'aria-labelledby': 'dlg-title' },
      h('h2', { id: 'dlg-title', class: 'sheet-title', text: title }),
      body ? h('p', { class: 'sheet-body', text: body }) : null,
      content,
      h('div', { class: 'sheet-actions' }, buttons.map((b) => h('button', {
        class: `btn ${b.kind === 'primary' ? 'btn-primary' : b.kind === 'destructive' ? 'btn-destructive' : ''}`,
        'data-value': String(b.value), onclick: () => { dlg.close(); resolve(b.value); }, text: b.label,
        autofocus: b.autofocus ? true : null,
      }))));
    dlg.addEventListener('cancel', () => resolve(null));
    dlg.addEventListener('close', () => setTimeout(() => dlg.remove(), 0));
    document.body.append(dlg);
    dlg.showModal();
  });
}

export function statusBadge(status) {
  const map = { ok: ['✓', 'OK'], missing: ['✕', 'Missing'], misplaced: ['↔', 'Out of place'] };
  const [icon, label] = map[status] || ['?', status];
  return h('span', { class: `badge badge-${status}` }, h('span', { 'aria-hidden': 'true', text: icon }), ' ', label);
}

export const fmtDate = (ms) => new Date(ms).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
export const fmtFt = (ft, d = 1) => `${Number(ft).toFixed(d)} ft`;
export const minus = '−';
export const fmtSigned = (v, d = 1) => (v > 0 ? '+' : v < 0 ? minus : '') + Math.abs(v).toFixed(d);
export function fmtBytes(n) { if (n == null) return 'unknown'; const u = ['B', 'KB', 'MB', 'GB', 'TB']; let i = 0; while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; } return `${n.toFixed(i ? 1 : 0)} ${u[i]}`; }
export const labelText = (l) => ({ before: 'Before', after: 'After', other: 'Other' }[l] || 'Other');

export function labelPicker(name = 'label', value = 'before') {
  const wrap = h('fieldset', { class: 'segmented' }, h('legend', { text: 'Label' }));
  for (const v of ['before', 'after', 'other']) {
    const id = `${name}-${v}`;
    wrap.append(h('input', { type: 'radio', name, id, value: v, checked: v === value ? true : null }), h('label', { for: id, text: labelText(v) }));
  }
  wrap.getValue = () => wrap.querySelector('input:checked')?.value || 'other';
  return wrap;
}

export function progress(labelText = 'Working…') {
  const bar = h('progress', { max: '100', value: '0' });
  const label = h('span', { class: 'progress-label', text: labelText });
  const el = h('div', { class: 'progress-row', role: 'status', 'aria-live': 'polite' }, label, bar);
  el.set = (pct, text) => { bar.value = Math.max(0, Math.min(100, pct)); if (text) label.textContent = text; };
  el.indeterminate = (text) => { bar.removeAttribute('value'); if (text) label.textContent = text; };
  return el;
}

export function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: filename, class: 'visually-hidden' });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
