// Runs inside each header variant (external file, so it also runs under a strict CSP).
(async () => {
  const variant = new URLSearchParams(location.search).get('variant');
  if (!variant) return;                                     // parent mode: nothing to test here
  const out = { variant, isSecureContext: self.isSecureContext };
  try {
    const bytes = await (await fetch('../../wasm-expert/examples/add.wasm')).arrayBuffer();
    const { instance } = await WebAssembly.instantiate(bytes);
    out.wasm = 'ok: add(2,3)=' + instance.exports.add(2, 3);
  } catch (e) { out.wasm = e.name; }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
    out.camera = 'granted';
    stream.getTracks().forEach((t) => t.stop());           // always release the camera
    out.cameraReleased = stream.getTracks().every((t) => t.readyState === 'ended');
  } catch (e) { out.camera = e.name; }
  parent.postMessage({ from: 'child', out }, '*');
})();
