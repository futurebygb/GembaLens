#!/usr/bin/env node
// Run the real 5S Snap pipeline on every image of the evaluation set and record the results.
// usage: node tools/run-5s-eval.mjs            (writes public/samples/eval/results.json)
//
// What "real" means here: headless Chromium loads the site from the local server (which applies
// public/_headers), then, inside the page, uses the app's own modules exactly as the audit screen
// does: decodePhoto() from /js/ui/images.js (EXIF orientation, 1280 px working size), the standard
// re-encoded as JPEG 0.88 like the standard screen stores it, and CvEngine.call('5s:compare') from
// /js/worker/rpc-client.js (the classic Web Worker with the vendored OpenCV.js). Default engine
// options only: no threshold is passed in or tuned here.
// An image whose automatic alignment fails is recorded as alignFailed; its zones count as wrong
// (the app would ask the user to align by hand, which is not automatic accuracy).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { createServer } from '../tests/server/serve.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EVAL = path.join(ROOT, 'public/samples/eval');
const truth = JSON.parse(fs.readFileSync(path.join(EVAL, 'ground-truth.json'), 'utf8'));
const CLASSES = ['ok', 'missing', 'misplaced'];

const server = createServer(); await new Promise((r) => server.listen(0, r));
const base = `http://localhost:${server.address().port}`;
const browser = await chromium.launch();
const page = await browser.newPage();
await page.goto(`${base}/how-it-works.html`);

const runOne = (file) => page.evaluate(async ({ file }) => {
  const { decodePhoto, toJpeg } = await import('/js/ui/images.js');
  const { CvEngine } = await import('/js/worker/rpc-client.js');
  window.__eng ||= new CvEngine();
  const zones = (await (await fetch('/samples/5s-sample-zones.json')).json()).zones;
  const blob = async (u) => (await fetch(u)).blob();
  const std0 = await decodePhoto(await blob('/samples/5s-standard.jpg'));
  const std = await decodePhoto(await toJpeg(std0.canvas, 0.88), Math.max(std0.width, std0.height));
  const aud = await decodePhoto(await blob(`/samples/eval/${file}`));
  const [s, a] = await Promise.all([createImageBitmap(std.canvas), createImageBitmap(aud.canvas)]);
  const t0 = performance.now();
  try {
    const r = await window.__eng.call('5s:compare', { std: s, aud: a, zones }, [s, a]);
    // Result picture: aligned audit photo + zone boxes labelled with the app's verdict.
    const c = new OffscreenCanvas(r.alignedWidth, r.alignedHeight), g = c.getContext('2d');
    g.putImageData(new ImageData(new Uint8ClampedArray(r.alignedPixels), r.alignedWidth, r.alignedHeight), 0, 0);
    const col = { ok: '#1f9d55', missing: '#d64545', misplaced: '#c27c0e' };
    const byId = Object.fromEntries(r.zoneResults.map((z) => [z.zoneId, z]));
    g.font = 'bold 26px sans-serif'; g.lineWidth = 6;
    for (const z of zones) {
      const st = byId[z.id].status; g.strokeStyle = col[st]; g.strokeRect(z.x, z.y, z.w, z.h);
      const label = st === 'misplaced' ? 'OUT OF PLACE' : st.toUpperCase();
      g.fillStyle = col[st]; g.fillRect(z.x, z.y - 36, Math.min(z.w, g.measureText(label).width + 16), 34);
      g.fillStyle = '#fff'; g.fillText(label, z.x + 8, z.y - 10);
    }
    const small = new OffscreenCanvas(800, Math.round(800 * r.alignedHeight / r.alignedWidth));
    small.getContext('2d').drawImage(c, 0, 0, small.width, small.height);
    const out = await small.convertToBlob({ type: 'image/jpeg', quality: 0.8 });
    const b64 = btoa(Array.from(new Uint8Array(await out.arrayBuffer()), (x) => String.fromCharCode(x)).join(''));
    const statuses = Object.fromEntries(zones.map((z) => [z.name, byId[z.id].status]));
    const details = Object.fromEntries(zones.map((z) => [z.name, { changeRatio: byId[z.id].changeRatio, matchScore: byId[z.id].matchScore, offset: byId[z.id].offset }]));
    return { ok: true, statuses, details, score: r.score, alignMethod: r.alignMethod, matches: r.matches, inliers: r.inliers,
      otsu: r.otsu, thresholdUsed: r.thresholdUsed, warnings: r.warnings, ms: Math.round(performance.now() - t0), overlay: b64 };
  } catch (e) {
    return { ok: false, code: e.code || null, message: e.message, ms: Math.round(performance.now() - t0) };
  }
}, { file });

const confusion = Object.fromEntries(CLASSES.map((t) => [t, Object.fromEntries([...CLASSES, 'not scored'].map((p) => [p, 0]))]));
const images = []; let zonesRight = 0, zonesTotal = 0, absErr = 0, scored = 0;
for (const img of truth.images) {
  const r = await runOne(img.file);
  const rec = { file: img.file, title: img.title, tags: img.tags, expected: img.expected, expectedScore: img.expectedScore };
  if (r.ok) {
    Object.assign(rec, { predicted: r.statuses, score: r.score, scoreError: r.score - img.expectedScore, alignMethod: r.alignMethod,
      matches: r.matches, inliers: r.inliers, otsu: r.otsu, thresholdUsed: r.thresholdUsed, warnings: r.warnings, zoneDetails: r.details, ms: r.ms });
    rec.wrongZones = Object.keys(img.expected).filter((n) => img.expected[n] !== r.statuses[n]);
    if (rec.wrongZones.length) {
      rec.overlay = img.file.replace('eval-', 'result-');
      fs.writeFileSync(path.join(EVAL, rec.overlay), Buffer.from(r.overlay, 'base64'));
    }
    for (const n of Object.keys(img.expected)) { confusion[img.expected[n]][r.statuses[n]]++; zonesTotal++; if (img.expected[n] === r.statuses[n]) zonesRight++; }
    absErr += Math.abs(rec.scoreError); scored++;
  } else {
    Object.assign(rec, { alignFailed: true, error: r.message, code: r.code, ms: r.ms, wrongZones: Object.keys(img.expected) });
    for (const n of Object.keys(img.expected)) { confusion[img.expected[n]]['not scored']++; zonesTotal++; }
  }
  images.push(rec);
  console.log(`${img.file}  ${r.ok ? `score ${r.score} (truth ${img.expectedScore})  wrong: ${rec.wrongZones.join(', ') || '-'}` : `ALIGN FAILED: ${r.message}`}`);
}
const browserVersion = browser.version();
await browser.close(); server.close();

const results = {
  generatedBy: 'tools/run-5s-eval.mjs', runAt: new Date().toISOString(), browser: `Chromium ${browserVersion}`,
  engine: 'public/js/cv/five-s.js with its default options (not tuned on this set)',
  images: truth.images.length, zones: zonesTotal,
  zoneAccuracy: +(zonesRight / zonesTotal).toFixed(4), zonesRight,
  alignFailures: images.filter((i) => i.alignFailed).length,
  scoreMAE: scored ? +(absErr / scored).toFixed(2) : null, scoreMAEOver: 'images that aligned automatically',
  imagesAllZonesRight: images.filter((i) => !i.alignFailed && i.wrongZones.length === 0).length,
  byTag: Object.fromEntries([...new Set(images.flatMap((i) => i.tags))].map((tag) => {
    const set = images.filter((i) => i.tags.includes(tag)); const n = set.length * 5;
    const right = set.reduce((k, i) => k + (i.alignFailed ? 0 : 5 - i.wrongZones.length), 0);
    return [tag, { images: set.length, zones: n, zonesRight: right, accuracy: +(right / n).toFixed(3) }];
  })),
  confusion, confusionNote: 'rows = right answer, columns = what the app said',
  perImage: images,
};
fs.writeFileSync(path.join(EVAL, 'results.json'), JSON.stringify(results, null, 2) + '\n');
console.log(`\nzone accuracy ${zonesRight}/${zonesTotal} = ${(100 * zonesRight / zonesTotal).toFixed(1)}%  score MAE ${results.scoreMAE}  align failures ${results.alignFailures}`);
console.log(JSON.stringify(confusion));
