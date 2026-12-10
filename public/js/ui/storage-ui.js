// Storage failure copy, memory mode (session-only) and safe loaders. Owner: Rio (frontend-web-engineer).
// Spec: docs/design/ux/mobile-actions.md section 5. Contract: public/js/db/API.md (DBError .code / .domName).
import { showBanner, clearBanner } from './dom.js';
import * as db from '../db/db.js';

export const COPY = {
  unavailable: "This browser isn't allowing the app to save. Open it in a normal (non-private) tab.",   // store.unavailable
  sessionOnly: 'Anything you do here is lost when you close this tab.',                                  // store.sessionOnly
  failed: "Couldn't save. Your work is still on screen. Try again.",                                     // store.failed
  quota: 'Storage is full. Export, then delete old audits.',
  notSaved: "Not saved. Gemba Lens can't store data in this tab.",
  noSave: "Results can't be saved in this tab.",
  compare: 'Open Gemba Lens in a normal tab to compare saved results.',
};

/** Session-only state. `standards` holds { image, thumb, zones, sample } per work area while storage is unavailable. */
export const session = { storageUnavailable: false, standards: new Map(), names: new Map() };

/** Real error name for the "Details:" line: domName, else a non-generic name, else code, else a short message. */
export function errName(e) {
  const generic = (n) => !n || n === 'Error' || n === 'DBError';
  if (e && !generic(e.domName)) return e.domName;
  if (e && !generic(e.name)) return e.name;
  if (e && e.code) return String(e.code);
  return String((e && e.message) || 'unknown').slice(0, 80);
}

export function showUnavailable(kind = 'error') {
  session.storageUnavailable = true;
  showBanner({ id: 'storage', kind, text: COPY.unavailable, details: [COPY.sessionOnly],
    action: kind === 'warning' ? { label: 'Learn more', onclick: () => { location.hash = '#/settings'; } } : null });
}

/** Show the right banner for a failed save. Returns { unavailable } so the caller can switch to memory mode. */
export function reportSaveFailure(e, { retry = null } = {}) {
  console.error('[save failed]', errName(e), e);
  if (e && e.code === 'STORAGE_UNAVAILABLE') { showUnavailable('error'); return { unavailable: true }; }
  const action = retry ? { label: 'Try again', onclick: () => { clearBanner('storage'); retry(); } } : null;
  const quota = e && e.code === 'QUOTA';
  showBanner({ id: 'storage', kind: 'error', text: quota ? COPY.quota : COPY.failed, details: `Details: ${errName(e)}`, action });
  return { unavailable: false };
}

/** Work area, tolerating an unavailable database (memory mode keeps the screens usable). */
export async function loadArea(id) {
  try {
    const wa = await db.getWorkArea(id);
    if (wa) session.names.set(id, wa.name);
    return wa;
  } catch (e) {
    if (e && e.code === 'STORAGE_UNAVAILABLE') {
      if (!session.storageUnavailable) showUnavailable('warning');
      session.storageUnavailable = true;
      return { id, name: session.names.get(id) || 'This work area' };
    }
    throw e;
  }
}
/** Run a db read; on STORAGE_UNAVAILABLE return the fallback instead of throwing. */
export async function orFallback(fn, fallback) {
  try { return await fn(); } catch (e) { if (e && e.code === 'STORAGE_UNAVAILABLE') { session.storageUnavailable = true; return fallback; } throw e; }
}
