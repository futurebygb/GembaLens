// Image intake and encoding (main thread). Owner: Rio (frontend-web-engineer).
// Photos are decoded with their EXIF orientation and scaled to a working size (docs/03 section 2).
export const WORK_MAX = 1280;
export const STORE_MAX = 1600;
export const OLD_BROWSER = 'This needs iOS 16.4 or newer (or another up-to-date browser).';

/** Open the file as an ImageBitmap with its EXIF orientation applied. */
async function openBitmap(blob) {
  try { return await createImageBitmap(blob, { imageOrientation: 'from-image' }); }
  catch (e) {
    // Retry without the option only when the browser rejects the option itself (TypeError).
    // ASSUMPTION (not verified in this repo): engines that predate the imageOrientation option (believed to be Safari before 17.2; see the
    // Safari 17.2 release notes, https://developer.apple.com/documentation/safari-release-notes/safari-17_2-release-notes, where I could not confirm the line) either reject it
    // with a TypeError or ignore it and apply EXIF orientation themselves. Any other error (corrupt or unsupported file) is final.
    if (!(e instanceof TypeError)) throw e;
    return createImageBitmap(blob);
  }
}

/** File/Blob → { canvas: OffscreenCanvas, width, height } at most WORK_MAX px on the long side. */
export async function decodePhoto(blob, maxSide = WORK_MAX) {
  if (typeof OffscreenCanvas === 'undefined') throw new Error(OLD_BROWSER);
  let bmp;
  try { bmp = await openBitmap(blob); }
  catch { throw new Error("This file can't be opened as a photo. Try a JPEG or PNG."); }
  try {
    const s = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    const width = Math.max(1, Math.round(bmp.width * s)), height = Math.max(1, Math.round(bmp.height * s));
    const canvas = new OffscreenCanvas(width, height);
    // CPU-backed canvas: audit.js turns it into a bitmap for the worker (WebKit cross-thread GPU cache crash). Same pixels, decode unchanged.
    canvas.getContext('2d', { willReadFrequently: true }).drawImage(bmp, 0, 0, width, height);
    return { canvas, width, height };
  } finally { bmp.close(); }
}
/** Copy for storage: long side <= STORE_MAX, JPEG 0.88. The engine DOES see the decoded stored JPEG at its stored size (the
 *  audit decodes it again), so 0.88 is kept equal to the quality the published accuracy numbers were measured with. */
export async function storedCopy(canvas, maxSide = STORE_MAX, quality = 0.88) {
  const s = Math.min(1, maxSide / Math.max(canvas.width, canvas.height));
  let src = canvas;
  if (s < 1) { src = new OffscreenCanvas(Math.round(canvas.width * s), Math.round(canvas.height * s)); src.getContext('2d').drawImage(canvas, 0, 0, src.width, src.height); }
  return { blob: await toJpeg(src, quality), width: src.width, height: src.height, scale: s };
}
export const toJpeg = (canvas, quality = 0.85) => canvas.convertToBlob({ type: 'image/jpeg', quality });
export async function thumbnail(source, maxSide = 360) {
  const w0 = source.width, h0 = source.height, s = Math.min(1, maxSide / Math.max(w0, h0));
  const c = new OffscreenCanvas(Math.round(w0 * s), Math.round(h0 * s));
  c.getContext('2d').drawImage(source, 0, 0, c.width, c.height);
  return { blob: await toJpeg(c, 0.8), width: c.width, height: c.height };
}
export async function fetchSample(name) {
  const r = await fetch(`/samples/${name}`);
  if (!r.ok) throw new Error(`Sample file ${name} could not be loaded.`);
  return name.endsWith('.json') ? r.json() : r.blob();
}
/** Show a stored blob in an <img>; returns a revoke function. */
export function blobImg(img, blob) {
  const url = URL.createObjectURL(blob); img.src = url;
  return () => URL.revokeObjectURL(url);
}
