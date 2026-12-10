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
export const session = { storageUnavailable: false, standards: new Map(), names: new Map(), areas: new Map() };
/** `areas` holds session-only work areas ({ id, name }) created while the library can't be opened. They are never written to disk. */
export const isSessionArea = (id) => session.areas.has(id);
/** True when this work area's results can't be saved: storage unavailable, or the area itself exists only in this tab. */
export const inMemory = (id) => session.storageUnavailable || session.areas.has(id);
export const NOT_SAVED_STATUS = 'Not saved. Details at the top of the page.';
const reducedMotion = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
const bannerShown = () => !!document.querySelector('#banners [data-banner="storage"]');

/**
 * Re-probe storage (it can come back, e.g. after the user leaves a private tab policy or frees space).
 * Available again → leave memory mode and remove the storage banner. Still unavailable → keep the (warning) banner.
 * Session-only work areas always stay in memory mode. Returns true when saving to the library is possible.
 */
export async function recheckStorage(id = null) {
  if (id && session.areas.has(id)) return false;
  let st;
  try { st = await db.storageStatus(); } catch { return !session.storageUnavailable; }
  if (st.available) {
    if (session.storageUnavailable) { session.storageUnavailable = false; clearBanner('storage'); }
    return true;
  }
  if (bannerShown()) session.storageUnavailable = true; else showUnavailable('warning');
  return false;
}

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
export function reportSaveFailure(e, { retry = null, bar = null } = {}) {
  console.error('[save failed]', errName(e), e);
  let banner;
  if (e && e.code === 'STORAGE_UNAVAILABLE') { showUnavailable('error'); banner = document.querySelector('#banners [data-banner="storage"]'); }
  else {
    const action = retry ? { label: 'Try again', onclick: () => { clearBanner('storage'); retry(); } } : null;
    const quota = e && e.code === 'QUOTA';
    banner = showBanner({ id: 'storage', kind: 'error', text: quota ? COPY.quota : COPY.failed, details: `Details: ${errName(e)}`, action });
  }
  // The banner sits at the top of the page: on a phone it is off-screen while the action bar is at the bottom.
  if (banner && banner.scrollIntoView) banner.scrollIntoView({ block: 'start', behavior: reducedMotion() ? 'auto' : 'smooth' });
  if (bar) bar.setStatus(NOT_SAVED_STATUS, true);
  return { unavailable: !!(e && e.code === 'STORAGE_UNAVAILABLE'), banner };
}

/** Work area, tolerating an unavailable database (memory mode keeps the screens usable). */
export async function loadArea(id) {
  if (session.areas.has(id)) return session.areas.get(id);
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
  try { return await fn(); } catch (e) {
    if (e && e.code === 'STORAGE_UNAVAILABLE') { if (bannerShown()) session.storageUnavailable = true; else showUnavailable('warning'); return fallback; }
    throw e;
  }
}
