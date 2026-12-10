// Gemba Lens app shell: hash router, engine status chip, DB banners. Owner: Rio (frontend-web-engineer).
import { h, clear, showBanner, clearBanner } from './ui/dom.js';
import { setDBHandlers, getDB } from './db/db.js';
import { engine, onEngineStatus, engineMessage } from './ui/engine.js';
import { renderLibrary, renderArea } from './ui/library.js';
import { renderStandard } from './ui/standard.js';
import { renderAudit, renderAuditView } from './ui/audit.js';
import { renderSpaghetti, renderPathView } from './ui/spaghetti.js';
import { renderReportBuilder, renderReportView } from './ui/report.js';
import { renderSettings } from './ui/settings.js';
import { showUnavailable } from './ui/storage-ui.js';

const ROUTES = [
  [/^#?\/?$/, renderLibrary, 'library'],
  [/^#\/area\/([^/]+)$/, (r, m) => renderArea(r, { id: m[1] }), 'library'],
  [/^#\/area\/([^/]+)\/standard$/, (r, m) => renderStandard(r, { id: m[1] }), 'library'],
  [/^#\/area\/([^/]+)\/audit$/, (r, m) => renderAudit(r, { id: m[1] }), 'library'],
  [/^#\/area\/([^/]+)\/audit\/([^/]+)$/, (r, m) => renderAuditView(r, { id: m[1], auditId: m[2] }), 'library'],
  [/^#\/area\/([^/]+)\/spaghetti$/, (r, m) => renderSpaghetti(r, { id: m[1] }), 'library'],
  [/^#\/area\/([^/]+)\/path\/([^/]+)$/, (r, m) => renderPathView(r, { id: m[1], pathId: m[2] }), 'library'],
  [/^#\/area\/([^/]+)\/report$/, (r, m) => renderReportBuilder(r, { id: m[1] }), 'library'],
  [/^#\/report\/([^/]+)$/, (r, m) => renderReportView(r, { id: m[1] }), 'library'],
  [/^#\/settings$/, renderSettings, 'settings'],
];

const view = document.getElementById('view');
let cleanup = null, seq = 0;

async function route() {
  const my = ++seq;
  if (typeof cleanup === 'function') { try { cleanup(); } catch { /* ignore */ } }   // e.g. stop the camera (PRIV-04)
  cleanup = null;
  const hash = location.hash || '#/';
  const found = ROUTES.find(([re]) => re.test(hash));
  document.querySelectorAll('[data-tab]').forEach((a) => a.setAttribute('aria-current', found && a.dataset.tab === found[2] ? 'page' : 'false'));
  if (!found) { clear(view).append(h('p', { text: 'Page not found.' }), h('a', { class: 'btn', href: '#/', text: 'Go to work areas' })); return; }
  document.documentElement.style.setProperty('--action-bar-h', '0px');
  view.setAttribute('aria-busy', 'true');
  // Each navigation renders into its own container. A slower, older render that finishes late
  // then writes into a detached element instead of replacing the current screen.
  const root = h('div', { class: 'route-root' });
  clear(view).append(root);
  try {
    const c = await found[1](root, hash.match(found[0]));
    if (my === seq) cleanup = c; else if (typeof c === 'function') c();
  } catch (e) {
    console.error(e);
    if (my === seq) clear(root).append(h('div', { class: 'card error-state', role: 'alert' }, h('p', { text: e.message || String(e) }), h('a', { class: 'btn', href: '#/', text: 'Go to work areas' })));
  } finally { if (my === seq) { view.removeAttribute('aria-busy'); const h1 = root.querySelector('h1'); if (h1) { h1.tabIndex = -1; h1.focus({ preventScroll: true }); } else view.focus({ preventScroll: true }); window.scrollTo(0, 0); } }
}

setDBHandlers({
  onBlocked: () => showBanner({ id: 'db', kind: 'warn', text: 'Gemba Lens is open in another tab. Close it to finish updating.' }),
  onVersionChange: () => showBanner({ id: 'db', kind: 'warn', text: 'A newer version was opened in another tab. Reload this page.', action: { label: 'Reload', onclick: () => location.reload() } }),
  onClose: () => showBanner({ id: 'db', kind: 'error', text: 'The browser closed the library connection. Reload this page.', action: { label: 'Reload', onclick: () => location.reload() } }),
});

// engine status chip (D2: OpenCV loads once, in a worker)
const chip = document.getElementById('engine-chip');
onEngineStatus((state, info) => {
  chip.dataset.state = state;
  chip.textContent = { loading: 'Loading engine…', restarting: 'Restarting engine…', ready: 'Engine ready', error: 'Engine error', idle: 'Engine idle' }[state] || state;
  chip.title = engineMessage(state, info);
  if (state === 'error') showBanner({ id: 'engine', kind: 'error', text: "The vision engine didn't start. Check your connection, then try again.", action: { label: 'Restart engine', onclick: () => engine.restart() } });
  else if (state === 'ready') clearBanner('engine');
});

window.addEventListener('hashchange', route);
getDB().catch((e) => (e && e.code === 'STORAGE_UNAVAILABLE' ? new Promise((r) => setTimeout(r, 300)).then(() => getDB()).catch(() => { throw e; }) : Promise.reject(e))).catch((e) => {   // one retry before warning
  if (e && e.code === 'STORAGE_UNAVAILABLE') { console.error('[db]', e.domName || e.message); showUnavailable('warning'); }   // memory mode: the app keeps working unsaved
  else showBanner({ id: 'db', kind: 'error', text: e.message, action: { label: 'Reload', onclick: () => location.reload() } });
});
route();
// Start loading OpenCV in the background after the first screen is up.
// The timeout matters: on a busy page (or a phone) idle callbacks can be postponed indefinitely.
(window.requestIdleCallback || ((f) => setTimeout(f, 300)))(() => engine.start().catch(() => {}), { timeout: 2000 });
