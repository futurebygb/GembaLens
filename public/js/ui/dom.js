// Tiny DOM helpers. Owner: Rio (frontend-web-engineer).
// User text is always set with textContent (never innerHTML): PRIV-06 / OWASP DOM XSS.

/** h('button', { class: 'btn', onclick: fn, 'aria-label': 'x' }, 'Text', childNode) */
export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'style' && typeof v === 'string') throw new Error('h(): use classes, not a style string (the page CSP blocks inline styles)');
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

/** Banner under the tab bar: { text, kind: 'info'|'warn'|'warning'|'error', details?: string|string[], action?: { label, onclick } } */
export function showBanner({ text, kind = 'info', action = null, id = 'main', details = null }) {
  const host = document.getElementById('banners');
  if (!host) return;
  if (kind === 'warning') kind = 'warn';
  host.querySelector(`[data-banner="${id}"]`)?.remove();
  const lines = [].concat(details || []).map((d) => h('span', { class: 'banner-details', text: d }));
  const b = h('div', { class: `banner banner-${kind}`, role: kind === 'error' ? 'alert' : 'status', 'data-banner': id },
    h('span', { class: 'banner-icon', 'aria-hidden': 'true', text: kind === 'error' ? '!' : kind === 'warn' ? '!' : 'i' }),
    h('span', { class: 'banner-text' }, text, lines),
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

/** Enable/disable with aria-disabled so the button stays focusable (screen readers can read the reason). */
export const isOff = (btn) => btn.getAttribute('aria-disabled') === 'true' || btn.disabled;
export function setOn(btn, on) { if (on) { if (btn.hasAttribute('aria-disabled')) btn.removeAttribute('aria-disabled'); } else if (btn.getAttribute('aria-disabled') !== 'true') btn.setAttribute('aria-disabled', 'true'); }

/** Visible transient status line in the app shell (survives route changes) + screen reader announcement. */
export function toast(text, ms = 4000) {
  announce(text);
  const host = document.getElementById('toasts');
  if (!host) return;
  host.replaceChildren();
  let timer = null, over = false;
  const t = h('p', { class: 'toast', 'aria-hidden': 'true', text, onclick: () => t.remove() });   // announce() above is the one spoken channel
  const arm = () => { clearTimeout(timer); timer = setTimeout(() => { if (over) arm(); else t.remove(); }, ms); };
  t.addEventListener('pointerenter', () => { over = true; }); t.addEventListener('pointerleave', () => { over = false; });
  host.append(t); arm();
}

/**
 * Action bar (docs/design/ux/mobile-actions.md section 1): status text left, buttons right (primary last).
 * Sticky at the bottom on phones, inline on wide screens. `statusId`/`live` let the align hint be the status slot.
 */
const root = document.documentElement;
export function actionBar({ status = '', actions = [], statusId = 'action-status', live = false } = {}) {
  const statusEl = h('p', { class: 'action-status', id: statusId, ...(live ? { role: 'status', 'aria-live': 'polite' } : {}), text: status });
  const el = h('div', { class: 'action-bar', role: 'region', 'aria-label': 'Actions' }, statusEl, h('div', { class: 'action-buttons' }, actions));
  el.statusEl = statusEl;
  el.setStatus = (t, reason = false) => { statusEl.classList.toggle('is-reason', !!reason); if (statusEl.textContent !== t) statusEl.textContent = t; };
  if (typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(() => root.style.setProperty('--action-bar-h', `${el.isConnected && !el.hidden && el.getClientRects().length ? Math.ceil(el.getBoundingClientRect().height) : 0}px`)).observe(el);
  }
  return el;
}
// Hide the bar while the on-screen keyboard is open (visualViewport shrinks by > 150 px).
if (window.visualViewport) {
  const vv = window.visualViewport;
  const check = () => root.classList.toggle('kb-open', vv.scale <= 1.01 && window.innerHeight - vv.height > 150);
  vv.addEventListener('resize', check);
}
