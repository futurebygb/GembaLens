// Renders zone names safely and keeps the camera promise.
export function renderZones(ul, zones) {
  ul.replaceChildren(...zones.map((z) => { const li = document.createElement('li'); li.textContent = z.name; return li; }));
}
export function stopCamera(stream) { stream.getTracks().forEach((t) => t.stop()); }
