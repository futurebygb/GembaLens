// Run: node <this file>. Proves the editor math used by zones / 4-corner / calibration tools.
import assert from 'node:assert/strict';
import { ViewTransform, hitHandle } from './view-transform.js';

const vt = new ViewTransform({ imageW: 1600, imageH: 1200, viewW: 800, viewH: 800, dpr: 2 });
assert.equal(vt.scale, 0.5); assert.equal(vt.panX, 0); assert.equal(vt.panY, 100);       // letterboxed fit
for (const p of [[0, 0], [1600, 1200], [800, 600], [123.4, 987.6]]) {                       // round trip
  const back = vt.toImage(...vt.toView(...p)); assert.ok(Math.hypot(back[0] - p[0], back[1] - p[1]) < 1e-9);
}
const before = vt.toImage(400, 400); vt.zoomAt(400, 400, 3); const after = vt.toImage(400, 400);
assert.ok(Math.hypot(before[0] - after[0], before[1] - after[1]) < 1e-9, 'zoom keeps the point under the cursor');
assert.deepEqual(vt.canvasMatrix(), [3, 0, 0, 3, vt.panX * 2, vt.panY * 2]);               // HiDPI aware

const zones = [{ id: 'z1', x: 700, y: 500, w: 200, h: 150 }];
const [hx, hy] = vt.toView(900, 650);                                                      // se corner on screen
assert.deepEqual(hitHandle(zones, vt, hx + 10, hy - 10), { zoneId: 'z1', handle: 'se' });  // within 22 view px
assert.deepEqual(hitHandle(zones, vt, ...vt.toView(800, 575)), { zoneId: 'z1', handle: 'body' });
assert.equal(hitHandle(zones, vt, ...vt.toView(100, 100)), null);
assert.deepEqual(vt.clampToImage([-5, 2000]), [0, 1200]);
console.log('OK: view↔image transform, zoom-at-cursor, HiDPI matrix and handle hit-testing verified');
