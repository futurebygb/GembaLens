// AC-MEM-01: the per-frame video loop leaks nothing. cv.Mat memory lives in the Wasm heap (invisible to
// JS-heap tools), so we assert on the worker's own numbers: cv.HEAP8.length (heap size) and the address of a
// fresh 64-byte malloc (heap-top probe). Both must stay flat across repeated passes over the sample clip.
// Plus the JS heap (CDP) after GC must not grow with the number of frames.
import { test, expect } from './fixtures.mjs';

test('AC-MEM-01 video loop: Wasm heap flat across 5 passes (~1,185 frames); JS heap bounded', async ({ page }) => {
  await page.goto('/index.html#/settings');
  const cdp = await page.context().newCDPSession(page); await cdp.send('Performance.enable');
  const jsHeap = async () => { await page.requestGC(); return (await cdp.send('Performance.getMetrics')).metrics.find((m) => m.name === 'JSHeapUsedSize').value; };
  const runPasses = (passes) => page.evaluate(async (passes) => {
    const { engine } = await import('/js/ui/engine.js');
    const { loadVideo, workSize, pumpVideo } = await import('/js/ui/frame-pump.js');
    const v = document.createElement('video'); v.width = 160; document.body.append(v);
    await loadVideo(v, '/samples/walk-overhead.webm');
    const { w, h } = workSize(v.videoWidth, v.videoHeight);
    const out = []; let frames = 0, ms = 0;
    for (let p = 0; p < passes; p++) {
      await engine.call('track:start', { width: w, height: h });
      let det = 0; const t0 = performance.now();
      frames += await pumpVideo(v, { fps: 10, w, h, onFrame: async (t, bmp) => { if (await engine.call('track:frame', { t, bitmap: bmp }, [bmp])) det++; } });
      ms += performance.now() - t0;
      const d = await engine.call('diag');                               // measured while the session is still open
      await engine.call('track:end');
      out.push({ heapBytes: d.heapBytes, probePtr: d.probePtr, detections: det });
    }
    v.remove();
    return { out, frames, msPerFrame: ms / frames };
  }, passes);
  const warm = await runPasses(1);
  const js0 = await jsHeap();
  const r = await runPasses(5);
  const js1 = await jsHeap();
  const heaps = r.out.map((o) => o.heapBytes), probes = r.out.map((o) => o.probePtr);
  test.info().annotations.push({ type: 'memory', description: JSON.stringify({ frames: r.frames, msPerFrame: +r.msPerFrame.toFixed(1), heapBytes: heaps, probePtr: probes, warmup: warm.out[0], jsHeapGrowthKB: Math.round((js1 - js0) / 1024) }) });
  console.log('memory', JSON.stringify({ frames: r.frames, msPerFrame: +r.msPerFrame.toFixed(1), heapBytes: [...new Set(heaps)], probeMin: Math.min(...probes), probeMax: Math.max(...probes), warmProbe: warm.out[0].probePtr, jsHeapGrowthKB: Math.round((js1 - js0) / 1024) }));
  expect(new Set([warm.out[0].heapBytes, ...heaps]).size).toBe(1);        // the Wasm heap never grew
  expect(Math.max(...probes) - warm.out[0].probePtr).toBeLessThan(256 * 1024); // heap top did not creep (a 1.2 MB/frame leak would move it ~280 MB)
  expect(r.out.every((o) => o.detections > 180)).toBe(true);             // every pass really tracked the person
  expect(js1 - js0).toBeLessThan(8 * 1024 * 1024);                       // JS heap after GC: < 8 MB growth over 5 passes
});

test('AC-WASM-02 a stuck request times out, the worker is terminated and respawned, and work continues', async ({ page }) => {
  await page.goto('/index.html#/settings');
  const r = await page.evaluate(async () => {
    const { CvEngine } = await import('/js/worker/rpc-client.js');
    const e = new CvEngine(); await e.start();
    const b = async (u) => createImageBitmap(await (await fetch(u)).blob());
    const zones = (await (await fetch('/samples/5s-sample-zones.json')).json()).zones;
    let code = null; const s = await b('/samples/5s-standard.jpg'), a = await b('/samples/5s-audit.jpg');
    try { await e.call('5s:compare', { std: s, aud: a, zones }, [s, a], 5); } catch (err) { code = err.code; }
    const s2 = await b('/samples/5s-standard.jpg'), a2 = await b('/samples/5s-audit.jpg');
    const ok = await e.call('5s:compare', { std: s2, aud: a2, zones }, [s2, a2]);
    return { code, restarts: e.restarts, score: ok.score };
  });
  expect(r).toEqual({ code: 'TIMEOUT', restarts: 1, score: 60 });
});

test('AC-WASM-03 a bad zone (NaN) is a coded BAD_ZONE error with details; the next call succeeds and nothing restarts', async ({ page }) => {
  await page.goto('/index.html#/settings');
  const r = await page.evaluate(async () => {
    const { CvEngine } = await import('/js/worker/rpc-client.js');
    const e = new CvEngine(); await e.start();
    const b = async (u) => createImageBitmap(await (await fetch(u)).blob());
    const zones = (await (await fetch('/samples/5s-sample-zones.json')).json()).zones;
    const bad = zones.map((z, i) => (i === 2 ? { ...z, x: NaN } : z));
    let err = null; const s = await b('/samples/5s-standard.jpg'), a = await b('/samples/5s-audit.jpg');
    try { await e.call('5s:compare', { std: s, aud: a, zones: bad }, [s, a]); } catch (x) { err = { code: x.code, message: String(x.message), details: x.details }; }
    const s2 = await b('/samples/5s-standard.jpg'), a2 = await b('/samples/5s-audit.jpg');
    const ok = await e.call('5s:compare', { std: s2, aud: a2, zones }, [s2, a2]);
    const out = { err, expectedZoneId: zones[2].id, restarts: e.restarts, score: ok.score };
    e.terminate(); return out;
  });
  expect(r.err.code).toBe('BAD_ZONE');
  expect(r.err.details).toMatchObject({ index: 2, zoneId: r.expectedZoneId, key: 'x' });
  expect(r.restarts).toBe(0);                 // a coded error is not a crash: no worker restart
  expect(r.score).toBe(60);                   // the engine is fine for the next call
});

// AC-MEM-02: 5S Snap compare leaks nothing. Same probes as AC-MEM-01 (cv.HEAP8.length + heap-top malloc address,
// read through the worker's own 'diag'), measured after a warm-up round and after N more rounds over the three sample
// photos (standard vs. audit, vs. after, and the standard against itself). Wasm memory never shrinks, so a leaked
// 1280x~960 RGBA Mat (~4.9 MB) per call would move the heap top by ~hundreds of MB over N rounds.
test('AC-MEM-02 5S compare: Wasm heap flat across 20 rounds x 3 photos; results stay correct', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto('/index.html#/settings');
  const run = (rounds) => page.evaluate(async (rounds) => {
    const { CvEngine } = await import('/js/worker/rpc-client.js');
    window.__memEng ||= new CvEngine();
    const e = window.__memEng;
    const zones = (await (await fetch('/samples/5s-sample-zones.json')).json()).zones;
    const bm = async (u) => createImageBitmap(await (await fetch(u)).blob());
    const scores = [], probes = [], heaps = []; let ms = 0, n = 0;
    for (let i = 0; i < rounds; i++) {
      for (const f of ['5s-audit.jpg', '5s-audit-after.jpg', '5s-standard.jpg']) {
        const s = await bm('/samples/5s-standard.jpg'), a = await bm('/samples/' + f);
        const t0 = performance.now(); const r = await e.call('5s:compare', { std: s, aud: a, zones }, [s, a]); ms += performance.now() - t0; n++;
        if (i === rounds - 1) scores.push(r.score);
      }
      const d = await e.call('diag'); probes.push(d.probePtr); heaps.push(d.heapBytes);
    }
    return { scores, probes, heaps, msPerCompare: ms / n, restarts: e.restarts };
  }, rounds);
  const warm = await run(2);
  const r = await run(20);
  console.log('memory-5s', JSON.stringify({ msPerCompare: Math.round(r.msPerCompare), heapBytes: [...new Set(r.heaps)], warmProbe: warm.probes.at(-1), probeMin: Math.min(...r.probes), probeMax: Math.max(...r.probes), scores: r.scores }));
  test.info().annotations.push({ type: 'memory', description: JSON.stringify({ heapBytes: [...new Set(r.heaps)], warmProbe: warm.probes.at(-1), probeMax: Math.max(...r.probes) }) });
  expect(new Set([...warm.heaps, ...r.heaps]).size).toBe(1);                       // the Wasm heap never grew after the first round
  expect(Math.max(...r.probes) - warm.probes.at(-1)).toBeLessThan(256 * 1024);     // heap top did not creep
  expect(r.scores).toEqual([60, 100, 100]);                                        // still the right answers after 66 compares
  expect(r.restarts).toBe(0);                                                      // no timeout/restart hid a leak
});
