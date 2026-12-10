// Spaghetti Diagram: upload a video (always offered) or use the camera → two-point calibration (D6)
// → track in the CV worker → path + heatmap on a blank feet grid (D5) → save numbers only (PRIV-01).
// Owner: Rio (frontend-web-engineer). Flows: docs/design/ux/flows.md sections 2.3-2.4.
import { h, clear, announce, clearBanner, actionBar, toast, labelPicker, progress, fmtFt, fmtDate, labelText, dialog } from './dom.js';
import * as db from '../db/db.js';
import { engine } from './engine.js';
import { calibrationEditor, pointVerb } from './calibration.js';
import { COPY, loadArea, reportSaveFailure, recheckStorage, inMemory, NOT_SAVED_STATUS } from './storage-ui.js';
import { drawPathChart, drawLivePath, css } from './charts.js';
import { loadVideo, workSize, pumpVideo, grab, openCamera, stopStream } from './frame-pump.js';
import '../cv/path-math.js';

const SAMPLE_FPS = 10;
const FOOTNOTE = 'Walking distance shows motion waste for one person. It assumes an overhead camera and a flat floor.';
const PRIVACY = 'Video stays on this device and is never saved. Gemba Lens keeps only a line of dots showing where the person walked.';
const crumbs = (wa, id, last) => h('nav', { class: 'crumbs', 'aria-label': 'Breadcrumb' }, h('a', { href: '#/', text: 'Work areas' }), ' / ', h('a', { href: `#/area/${id}`, text: wa.name }), ' / ', h('span', { 'aria-current': 'page', text: last }));

export async function renderSpaghetti(root, { id }) {
  const wa = await loadArea(id);
  clear(root);
  if (!wa) { root.append(h('p', { text: 'This work area no longer exists.' })); return; }
  root.append(crumbs(wa, id, 'Walking path'), h('div', { class: 'page-head' }, h('h1', { text: 'Spaghetti Diagram' }),
    h('p', { class: 'lede', text: 'Film one person doing one cycle from above. Gemba Lens draws their walking path and measures the distance in feet.' })));
  recheckStorage(id).catch(() => {});                           // memory mode is not sticky: storage may be back
  let stream = null, objectUrl = null, abort = null, liveStop = null, sampleTruth = null, isSample = false, defaultLabel = 'before';
  const video = h('video', { class: 'video-preview', muted: true, playsinline: true, 'aria-label': 'Video preview' });
  const cleanup = () => {
    if (abort) abort.abort();
    if (liveStop) liveStop();
    stopStream(stream); stream = null;                     // PRIV-04: release the camera
    video.removeAttribute('src'); video.srcObject = null; video.load();
    if (objectUrl) { URL.revokeObjectURL(objectUrl); objectUrl = null; }
    engine.call('track:cancel').catch(() => {});
  };
  window.addEventListener('pagehide', cleanup);

  const body = h('div', { class: 'stack' }); root.append(body);
  const stage = h('div', { class: 'stack' });
  const fileInput = h('input', { type: 'file', accept: 'video/*', id: 'vid-file', class: 'visually-hidden', onchange: () => { const f = fileInput.files[0]; if (f) { objectUrl = URL.createObjectURL(f); defaultLabel = 'before'; fromVideo(objectUrl, false); } } });
  const chooser = h('section', { class: 'card chooser', 'aria-labelledby': 'src-h' },
    h('h2', { id: 'src-h', text: 'Choose a source' }),
    h('p', { class: 'privacy-note', text: PRIVACY }),
    h('div', { class: 'row wrap' },
      h('label', { for: 'vid-file', class: 'btn btn-primary', text: 'Upload a video' }), fileInput,
      h('button', { class: 'btn', id: 'use-sample-video', text: 'Sample video: before', onclick: () => useSample('walk') }),
      h('button', { class: 'btn', id: 'use-sample-video-after', text: 'Sample video: after', onclick: () => useSample('walkAfter') }),
      h('button', { class: 'btn', id: 'use-camera', text: 'Use camera', onclick: () => cameraFlow() })));
  body.append(chooser, stage);

  // ---------------- uploaded / sample video ----------------
  async function useSample(key) {
    const all = await (await fetch('/samples/samples.json')).json(); sampleTruth = all[key]; defaultLabel = key === 'walkAfter' ? 'after' : 'before';
    const webm = video.canPlayType('video/webm; codecs="vp9"');          // WebM/VP9 first; MP4 (H.264) for browsers without it
    fromVideo(`/samples/${sampleTruth.files[webm ? 0 : 1]}`, true);
  }
  async function fromVideo(src, sample) {
    isSample = sample; clear(stage);
    const prog = progress('Reading video…'); prog.indeterminate(); stage.append(h('div', { class: 'card transient' }, prog));
    stage.append(h('figure', { class: 'video-thumb' }, video, h('figcaption', { text: 'Video preview (not saved)' })));   // must be in the document to decode seeked frames
    try { await loadVideo(video, src); } catch (e) { clear(stage); stage.append(errorCard(e.message)); return; }
    const { w, h: hh } = workSize(video.videoWidth, video.videoHeight);
    const frame = new OffscreenCanvas(w, hh);
    try { video.currentTime = Math.min(0.05, video.duration / 2); await new Promise((r) => video.addEventListener('seeked', r, { once: true })); } catch { /* first frame is fine */ }
    frame.getContext('2d').drawImage(video, 0, 0, w, hh);
    calibrate(frame, (cal) => runUpload(cal, w, hh));
  }

  function calibrate(frame, next) {
    stage.querySelectorAll('.transient').forEach((c) => c.remove());
    const done = h('button', { class: 'btn btn-primary', id: 'cal-done', type: 'button', disabled: true, 'aria-describedby': 'action-status', text: 'Done' });
    const bar = actionBar({ status: `${pointVerb()} point 1, then point 2.`, actions: [h('button', { class: 'btn', type: 'button', text: 'Cancel', onclick: () => { cleanup(); clear(stage); fileInput.focus(); } }), done] });
    const ed = calibrationEditor(frame, { onChange: (ok, text) => { done.disabled = !ok; bar.setStatus(ok ? 'Scale ready' : text, !ok); } });
    done.addEventListener('click', () => { const c = ed.get(); if (c) next(c); });
    const card = h('section', { class: 'card', 'aria-labelledby': 'cal-h' }, h('h2', { id: 'cal-h', text: 'Set the scale' }), ed.el,
      isSample && sampleTruth ? h('div', { class: 'row wrap' }, h('button', { class: 'btn', id: 'use-sample-marks', text: "Use the sample's tape marks (10 ft)", onclick: () => { const c = sampleTruth.calibration; ed.set(c.p1, c.p2, c.feet); } })) : null);
    stage.prepend(h('div', { class: 'stack transient' }, card, bar)); announce(`Set the scale: ${pointVerb().toLowerCase()} two floor marks a known distance apart.`);
  }

  async function runUpload(cal, w, hh) {
    stage.querySelectorAll('.transient').forEach((c) => c.remove());
    abort = new AbortController();
    const prog = progress('Tracking… 0%');
    const preview = h('canvas', { class: 'editor-canvas', 'aria-hidden': 'true' }); preview.width = w; preview.height = hh;
    const pctx = preview.getContext('2d');
    const barShownAt = performance.now();
    const bar = actionBar({ status: 'Tracking… 0%', actions: [h('button', { class: 'btn', id: 'cancel-tracking', type: 'button', text: 'Cancel', onclick: () => { if (performance.now() - barShownAt > 600) abort.abort(); } })] });   // the bar replaces "Done" at the same spot: ignore the tail of the tap that started tracking
    const card = h('div', { class: 'stack transient' }, h('section', { class: 'card' }, h('h2', { text: 'Tracking' }), prog, h('div', { class: 'canvas-wrap' }, preview)), bar);
    stage.prepend(card);
    card.scrollIntoView({ block: 'start' });   // WebKit paints video frames only while the (hidden-source) video is near the viewport: keep it within reach while tracking
    const raw = []; const color = css('--path', '#06c');
    try {
      await engine.start(); await engine.call('track:start', { width: w, height: hh });
      await pumpVideo(video, { fps: SAMPLE_FPS, w, h: hh, signal: abort.signal,
        onProgress: (f) => { prog.set(f * 100, `Tracking… ${Math.round(f * 100)}%`); bar.setStatus(`Tracking… ${Math.round(f * 100)}%`); },
        onFrame: async (t, bmp) => {
          pctx.drawImage(video, 0, 0, w, hh);                     // display only, never stored
          const p = await engine.call('track:frame', { t, bitmap: bmp }, [bmp]);
          if (p) raw.push(p);
          drawLivePath(pctx, raw, color);
        } });
      if (abort.signal.aborted) { await engine.call('track:cancel'); clear(stage); announce('Tracking cancelled'); return; }
      const end = await engine.call('track:end');
      finish({ raw, end, cal, w, hh, source: 'upload' });
    } catch (e) {
      engine.call('track:cancel').catch(() => {});
      card.remove(); stage.prepend(errorCard(e.code === 'TIMEOUT' || e.code === 'RESTARTED' ? 'This took too long, so the vision engine was restarted.' : e.code === 'CV_EXCEPTION' ? "Couldn't process this video. Try again." : e.message));
    }
  }

  // ---------------- live camera (optional, layer 3) ----------------
  async function cameraFlow() {
    clear(stage); isSample = false;
    const go = await dialog({ title: 'Record a walking path', body: 'Gemba Lens uses your camera to follow one person walking. It never saves video or faces. It keeps only a line of dots showing where they walked.', buttons: [{ label: 'Continue', value: true, kind: 'primary', autofocus: true }] });
    if (!go) return;
    const prog = progress('Starting camera…'); prog.indeterminate(); const wait = h('div', { class: 'card transient' }, prog); stage.append(wait);
    try { stream = await openCamera(); }
    catch (e) {
      wait.remove();
      stage.append(h('div', { class: 'card error-state', role: 'alert', 'data-camera-error': e.code || 'error' }, h('p', { text: e.message }),
        h('div', { class: 'row wrap' }, e.code === 'NotAllowedError' || e.code === 'NotReadableError' ? h('button', { class: 'btn', text: 'Try again', onclick: cameraFlow }) : null,
          h('label', { for: 'vid-file', class: 'btn btn-primary', text: 'Upload a video instead' }))));
      return;
    }
    wait.remove();
    video.srcObject = stream; video.muted = true; video.playsInline = true;
    const live = h('section', { class: 'card' }, h('h2', { text: 'Camera' }), h('div', { class: 'canvas-wrap' }, video),
      h('p', { class: 'privacy-note', text: PRIVACY }));
    stage.append(live);
    await video.play().catch(() => {});
    await new Promise((r) => (video.readyState >= 2 ? r() : video.addEventListener('loadeddata', r, { once: true })));
    const { w, h: hh } = workSize(video.videoWidth, video.videoHeight);
    live.append(h('div', { class: 'row wrap' },
      h('button', { class: 'btn btn-primary', id: 'freeze-frame', text: 'Set the scale on this view', onclick: () => {
        const frame = new OffscreenCanvas(w, hh); frame.getContext('2d').drawImage(video, 0, 0, w, hh);
        calibrate(frame, (cal) => runLive(cal, w, hh));
      } }),
      h('button', { class: 'btn', id: 'stop-camera', text: 'Stop camera', onclick: () => { stopStream(stream); stream = null; clear(stage); toast('Camera off'); } })));
  }

  async function runLive(cal, w, hh) {
    stage.querySelectorAll('.transient').forEach((c) => c.remove());
    const raw = []; let busy = false, stopped = false, t0 = performance.now(), dropped = 0, handle = 0;
    const chip = h('span', { class: 'rec-chip', role: 'status', text: '● Tracking 0:00' });
    const canvas = new OffscreenCanvas(w, hh);
    const stopBtn = h('button', { class: 'btn btn-destructive', id: 'stop-tracking', text: 'Stop' });
    const card = h('section', { class: 'card transient' }, h('div', { class: 'row' }, chip, stopBtn));
    stage.prepend(card);
    await engine.start(); await engine.call('track:start', { width: w, height: hh });
    let lastSent = -1;
    const tick = () => {
      if (stopped) return;
      const t = (performance.now() - t0) / 1000;
      chip.textContent = `● Tracking ${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
      if (t - lastSent >= 1 / SAMPLE_FPS) {
        if (busy) dropped++;                                    // back-pressure: drop frames while the worker is busy
        else {
          busy = true; lastSent = t;
          const bmp = grab(video, canvas);
          engine.call('track:frame', { t, bitmap: bmp }, [bmp]).then((p) => { if (p) raw.push(p); }, () => {}).finally(() => { busy = false; });
        }
      }
      handle = video.requestVideoFrameCallback ? video.requestVideoFrameCallback(tick) : requestAnimationFrame(tick);
    };
    tick();
    const stop = async () => {
      if (stopped) return; stopped = true; liveStop = null;
      if (video.cancelVideoFrameCallback) video.cancelVideoFrameCallback(handle); else cancelAnimationFrame(handle);
      stopStream(stream); stream = null; video.srcObject = null;          // the browser's camera indicator turns off
      chip.textContent = 'Camera off'; stopBtn.disabled = true; toast('Camera off');
      while (busy) await new Promise((r) => setTimeout(r, 20));
      try { const end = await engine.call('track:end'); stage.querySelectorAll('.card').forEach((c) => c.remove()); finish({ raw, end, cal, w, hh, source: 'webcam', dropped }); }
      catch (e) { stage.append(errorCard(e.message)); }
    };
    liveStop = () => { stopped = true; stopStream(stream); stream = null; };
    stopBtn.addEventListener('click', stop);
  }

  // ---------------- result ----------------
  function finish({ raw, end, cal, w, hh, source }) {
    clear(stage);
    if (raw.length < 5) { stage.append(errorCard('No movement was found. Check that the camera stayed still and that someone walked through the area.')); return; }
    const c = self.GLPathMath.cleanPath(raw, { ftPerPx: cal.ftPerPx });
    const rec = { workAreaId: id, source, sampleFps: SAMPLE_FPS, frameSize: { w, h: hh }, calibration: cal, points: c.points,
      stats: { distanceFt: c.distanceFt, rawDistanceFt: c.rawDistanceFt, durationS: c.durationS, gaps: c.gaps, pointsKept: c.pointsKept, pointsRejected: c.pointsRejected, framesSampled: end.frames },
      heatmap: end.heatmap, sample: isSample };
    const chart = h('canvas', { class: 'chart', role: 'img', 'aria-label': `Walking path on a grid in feet. Distance ${c.distanceFt.toFixed(1)} feet.` });
    const memory = inMemory(id);
    const picker = memory ? null : labelPicker('path-label', defaultLabel);
    const saveBtn = memory ? null : h('button', { class: 'btn btn-primary', id: 'save-path', type: 'button', 'aria-describedby': 'action-status', text: 'Save path', onclick: async () => {
      if (saveBtn.disabled) return;
      saveBtn.disabled = true; saveBtn.textContent = 'Saving…';
      try { const saved = await db.savePath({ ...rec, label: picker.getValue() }); clearBanner('storage'); toast('Walking path saved'); location.hash = `#/area/${id}/path/${saved.id}`; }
      catch (e) {
        const f = reportSaveFailure(e, { retry: () => saveBtn.click(), bar });
        if (f.unavailable) { saveBtn.remove(); picker.closest('.card')?.remove(); bar.setStatus(COPY.noSave); return; }
        saveBtn.disabled = false; saveBtn.textContent = 'Save path'; bar.setStatus(NOT_SAVED_STATUS, true);
      }
    } });
    const bar = actionBar({ status: memory ? COPY.noSave : `Walking distance ${fmtFt(c.distanceFt)}`, actions: saveBtn ? [saveBtn] : [] });
    stage.append(pathResult(rec, chart), picker ? h('div', { class: 'card row wrap' }, picker) : null, bar);
    requestAnimationFrame(() => drawPathChart(chart, rec));
    announce(`Walking distance ${c.distanceFt.toFixed(1)} feet.`);
  }

  function errorCard(text) {
    return h('div', { class: 'card error-state', role: 'alert' }, h('p', { text }),
      h('label', { for: 'vid-file', class: 'btn btn-primary', text: 'Choose another video' }));
  }
  return () => { window.removeEventListener('pagehide', cleanup); cleanup(); };
}

function pathResult(rec, chart) {
  const s = rec.stats, k = rec.calibration.ftPerPx;
  return h('section', { class: 'card result', 'aria-labelledby': 'path-h' },
    h('h2', { id: 'path-h', text: 'Walking path' }),
    h('div', { class: 'score', role: 'status' }, h('span', { class: 'score-num', id: 'distance-ft', text: fmtFt(s.distanceFt) }),
      h('span', { class: 'score-label' }, h('strong', { text: 'Walking distance' }), h('br'), `per clip · ${s.durationS.toFixed(1)} s tracked`)),
    h('div', { class: 'chart-wrap' }, chart),
    h('p', { class: 'legend' }, h('span', { class: 'legend-ramp', 'aria-hidden': 'true' }), ' Less time → More time'),
    h('dl', { class: 'stats' },
      h('dt', { text: 'Scale' }), h('dd', { class: 'chip', text: `${k.toFixed(3)} ft/px · 2 points (${rec.calibration.feet} ft)` }),
      h('dt', { text: 'Before filtering' }), h('dd', { text: fmtFt(s.rawDistanceFt) }),
      h('dt', { text: 'Points kept / rejected' }), h('dd', { text: `${s.pointsKept} / ${s.pointsRejected}` }),
      h('dt', { text: 'Gaps (person not seen > 1 s)' }), h('dd', { text: String(s.gaps) })),
    h('p', { class: 'footnote', text: FOOTNOTE }));
}

export async function renderPathView(root, { id, pathId }) {
  const [wa, p] = await Promise.all([db.getWorkArea(id), db.getPath(pathId)]);
  clear(root);
  if (!wa || !p) { root.append(h('p', { text: 'This walking path no longer exists.' }), h('a', { class: 'btn', href: `#/area/${id}`, text: 'Back' })); return; }
  const chart = h('canvas', { class: 'chart', role: 'img', 'aria-label': `Walking path on a grid in feet. Distance ${p.stats.distanceFt.toFixed(1)} feet.` });
  root.append(crumbs(wa, id, `Path ${fmtDate(p.createdAt)}`),
    h('div', { class: 'page-head' }, h('h1', { text: `Walking path · ${labelText(p.label)}` }), h('p', { class: 'lede', text: `${fmtDate(p.createdAt)} · ${p.source === 'webcam' ? 'Live camera' : 'Uploaded video'}` })),
    pathResult(p, chart),
    h('button', { class: 'btn btn-destructive', text: 'Delete walking path', onclick: async () => {
      if (await dialog({ title: 'Delete this walking path?', body: 'Saved Kaizen Reports keep their numbers.', buttons: [{ label: 'Cancel', value: false, autofocus: true }, { label: 'Delete', value: true, kind: 'destructive' }] })) { await db.deletePath(p.id); location.hash = `#/area/${id}`; }
    } }));
  requestAnimationFrame(() => drawPathChart(chart, p));
}
