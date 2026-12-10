// PRIV-01: the path store accepts numbers only (Dana's assertNoPixels in public/js/db/db.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { assertNoPixels, MIGRATIONS, DB_VERSION } from '../../public/js/db/db.js';

const ok = { workAreaId: 'a', calibration: { p1: [1, 2], p2: [3, 4], feet: 10, ftPerPx: 0.05 }, frameSize: { w: 640, h: 360 },
  points: new Float32Array([0, 1, 2]), stats: { distanceFt: 1 }, heatmap: { cols: 2, rows: 1, data: new Float32Array(2) } };

test('PRIV-01 a numbers-only path record passes', () => assertNoPixels(ok));
test('PRIV-01 Blobs, pixel buffers, image data URLs and image-like fields are rejected', () => {
  for (const bad of [{ ...ok, extra: new Blob(['x']) }, { ...ok, points: new Uint8Array(4) }, { ...ok, heatmap: { data: new ArrayBuffer(8) } },
    { ...ok, note: 'data:image/jpeg;base64,AAAA' }, { ...ok, frame: [1, 2, 3] }, { ...ok, thumbnail: 'x' }, { ...ok, video: null }])
    assert.throws(() => assertNoPixels(bad), (e) => e.code === 'PRIVACY');
});
test('AC-DB-01 one migration function per version up to DB_VERSION', () => {
  for (let v = 1; v <= DB_VERSION; v++) assert.equal(typeof MIGRATIONS[v], 'function');
});

import { saveStandard, saveAudit, savePath, saveReport } from '../../public/js/db/db.js';
test('R6 session-only (mem-) work areas are rejected before any transaction', async () => {
  const isInvalid = (e) => e.name === 'DBError' && e.code === 'INVALID' && /session-only/.test(e.message);
  const id = 'mem-123';
  await assert.rejects(saveStandard({ workAreaId: id, zones: [{ name: 'z' }] }), isInvalid);
  await assert.rejects(saveAudit({ workAreaId: id }), isInvalid);
  await assert.rejects(savePath({ ...ok, workAreaId: id }), isInvalid);
  await assert.rejects(saveReport({ workAreaId: id }), isInvalid);
});
