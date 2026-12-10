// Export / Import of the whole library as one JSON file. Owner: Dana (indexeddb-expert).
// Safari may delete site data after 7 days without use, and clearing site data deletes the
// library, so Export/Import is the user's backup (docs/06 section 3).
import { getDB, DBError, assertNoPixels, blobToBytes, withBlob, _internals } from './db.js';
const { STORES, reqP, txDone, writeTx } = _internals;
export const EXPORT_FORMAT = 'gembalens-export';

const blobToDataURL = (blob) => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => rej(fr.error); fr.readAsDataURL(blob); });
async function dataURLToBlob(url) {
  const m = /^data:([^;,]+)?(;base64)?,(.*)$/s.exec(url);
  if (!m || !m[2]) throw new DBError('Bad image in the import file.', 'IMPORT');
  const bin = atob(m[3]); const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: m[1] || 'application/octet-stream' });
}
// Typed arrays → tagged plain arrays (JSON-safe) and back.
const enc = (v) => (v instanceof Float32Array ? { __f32: Array.from(v) } : Array.isArray(v) ? v.map(enc) : v && typeof v === 'object' && !(v instanceof Blob) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) : v);
const dec = (v) => (v && typeof v === 'object' && Array.isArray(v.__f32) ? Float32Array.from(v.__f32) : Array.isArray(v) ? v.map(dec) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, dec(x)])) : v);

/** Read everything (one readonly transaction), then encode images outside the transaction. */
export async function exportLibrary() {
  const db = await getDB();
  const tx = db.transaction(STORES, 'readonly');
  const reads = Object.fromEntries(STORES.map((s) => [s, reqP(tx.objectStore(s).getAll())]));
  const data = {}; for (const s of STORES) data[s] = await reads[s];
  await txDone(tx);
  const images = [];
  // Export format is unchanged (images as data URLs on `blob`); both stored shapes (bytes / legacy Blob) export the same way.
  for (const img of data.images) { const { blob } = withBlob(img); const { bytes, ...rest } = img; images.push({ ...rest, blob: await blobToDataURL(blob) }); }
  return { format: EXPORT_FORMAT, version: 1, exportedAt: new Date().toISOString(), app: 'Gemba Lens',
    stores: { ...Object.fromEntries(STORES.filter((s) => s !== 'images').map((s) => [s, data[s].map(enc)])), images } };
}

export function exportFileName(d = new Date()) { return `gembalens-library-${d.toISOString().slice(0, 10)}.json`; }

/** Merge an export into this library (records with the same id are replaced). */
export async function importLibrary(obj) {
  if (!obj || obj.format !== EXPORT_FORMAT || !obj.stores) throw new DBError("This file isn't a Gemba Lens export.", 'IMPORT');
  if (obj.version > 1) throw new DBError('This export was made by a newer version of Gemba Lens.', 'IMPORT');
  const s = obj.stores;
  // 1) decode everything first (no transaction open yet)
  const decoded = {};
  for (const name of STORES) {
    const rows = Array.isArray(s[name]) ? s[name] : [];
    decoded[name] = name === 'images' ? await Promise.all(rows.map(async (r) => { const { blob, ...rest } = r; const b = await dataURLToBlob(blob); return { ...rest, bytes: await blobToBytes(b), type: b.type, mime: b.type }; })) : rows.map(dec);
  }
  decoded.paths.forEach((p) => assertNoPixels(p));
  decoded.settings = decoded.settings.filter((r) => r.key !== 'persistRequested');
  // 2) one atomic write
  await writeTx(STORES, (tx) => { for (const name of STORES) for (const r of decoded[name]) tx.objectStore(name).put(r); });
  return Object.fromEntries(STORES.map((n) => [n, decoded[n].length]));
}
