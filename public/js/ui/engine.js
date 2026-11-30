// One shared CV engine for the whole app (OpenCV loads once, D2/D4). Owner: Rio (frontend-web-engineer).
import { CvEngine } from '../worker/rpc-client.js';

const listeners = new Set();
export const engine = new CvEngine({ onStatus: (state, detail) => listeners.forEach((fn) => fn(state, detail)) });
export function onEngineStatus(fn) { listeners.add(fn); fn(engine.state, engine.info); return () => listeners.delete(fn); }
export function engineMessage(state, info) {
  return ({
    idle: 'Vision engine not started',
    loading: 'Loading the vision engine (about 2.5 MB)…',
    restarting: 'Restarting the vision engine…',
    ready: `Vision engine ready${info && info.version ? ` (OpenCV ${info.version})` : ''}`,
    error: "The vision engine didn't start.",
  })[state] || state;
}
