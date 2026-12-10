// Main-thread client for the CV worker (ES module). Owner: Tess (wasm-expert).
// Request/response RPC with ids, a timeout per request, and terminate-and-respawn recovery:
// worker.terminate() frees the whole Wasm heap, so it is the universal recovery path (docs/05, 08).

export const TIMEOUTS = { init: 45000, '5s:compare': 40000, 'track:start': 10000, 'track:frame': 4000, 'track:end': 10000, 'track:cancel': 4000, diag: 5000 };

export class EngineError extends Error {
  constructor(message, { code, name, details } = {}) { super(message); this.name = name || 'EngineError'; this.code = code; this.details = details ?? null; }
}

export class CvEngine {
  constructor({ url = '/js/worker/cv-worker.js', onStatus = () => {} } = {}) {
    this.url = url; this.onStatus = onStatus; this.worker = null; this.pending = new Map(); this.nextId = 1;
    this.state = 'idle'; this.info = null; this.restarts = 0; this._init = null;
  }
  _status(state, detail) { this.state = state; try { this.onStatus(state, detail); } catch { /* ignore UI errors */ } }
  _spawn() {
    const w = new Worker(this.url);                       // classic worker: importScripts works
    w.onmessage = (e) => {
      const m = e.data || {};
      if (m.id == null) { if (m.type === 'fatal') this._failAll(new EngineError(m.message, { code: 'INIT_FAILED' })); return; }
      const p = this.pending.get(m.id); if (!p) return;
      this.pending.delete(m.id); clearTimeout(p.timer);
      if (m.ok) p.resolve(m.result); else p.reject(new EngineError(m.error.message, m.error));
    };
    w.onerror = (e) => { e.preventDefault?.(); this._failAll(new EngineError(e.message || 'The vision engine crashed', { code: 'WORKER_ERROR' })); };
    w.onmessageerror = () => this._failAll(new EngineError('Message could not be read', { code: 'MESSAGE_ERROR' }));
    this.worker = w;
  }
  _failAll(err) {
    for (const [, p] of this.pending) { clearTimeout(p.timer); p.reject(err); }
    this.pending.clear();
    if (err.code === 'INIT_FAILED' || err.code === 'WORKER_ERROR') { this._status('error', err.message); this._init = null; }
  }
  /** Load OpenCV once. Resolves with { version, initMs, heapBytes, features }. */
  start() {
    if (this._init) return this._init;
    if (!this.worker) this._spawn();
    this._status('loading');
    this._init = this._send('init', {}, []).then((info) => { this.info = info; this._status('ready', info); return info; },
      (err) => { this._init = null; this._status('error', err.message); throw err; });
    return this._init;
  }
  /** Call a worker method. Rejects with code 'TIMEOUT' (and restarts the engine) if it takes too long. */
  async call(type, payload = {}, transfer = [], timeoutMs) {
    await this.start();
    return this._send(type, payload, transfer, timeoutMs);
  }
  _send(type, payload, transfer, timeoutMs = TIMEOUTS[type] || 20000) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new EngineError(`The vision engine took too long (${type}) and was restarted.`, { code: 'TIMEOUT' }));
        this.restart();
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      try { this.worker.postMessage({ id, type, payload }, transfer); }
      catch (e) { clearTimeout(timer); this.pending.delete(id); reject(new EngineError(String(e.message || e), { code: 'POST_FAILED' })); }
    });
  }
  /** Terminate (frees the whole Wasm heap), respawn and re-initialize. */
  restart() {
    this._failAll(new EngineError('The vision engine was restarted.', { code: 'RESTARTED' }));
    if (this.worker) this.worker.terminate();
    this.worker = null; this._init = null; this.restarts++;
    this._status('restarting');
    return this.start().catch(() => {});
  }
  terminate() { this._failAll(new EngineError('Engine stopped', { code: 'STOPPED' })); this.worker?.terminate(); this.worker = null; this._init = null; this._status('idle'); }
}

/** Copy pixels out of an ImageBitmap-producing source as a transferable bitmap. */
export function toBitmap(source, opts) { return createImageBitmap(source, opts); }
