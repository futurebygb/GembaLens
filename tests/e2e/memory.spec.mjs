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
