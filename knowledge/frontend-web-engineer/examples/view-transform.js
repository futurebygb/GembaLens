// One transform between view (CSS px on the canvas element) and image (standard working-res px).
// Zones, corners and calibration points are ALWAYS stored in image px; only drawing uses view px.
export class ViewTransform {
  constructor({ imageW, imageH, viewW, viewH, dpr = 1 }) { Object.assign(this, { imageW, imageH, viewW, viewH, dpr }); this.fit(); }
  fit() { this.scale = Math.min(this.viewW / this.imageW, this.viewH / this.imageH); this.panX = (this.viewW - this.imageW * this.scale) / 2; this.panY = (this.viewH - this.imageH * this.scale) / 2; return this; }
  zoomAt(viewX, viewY, factor) {          // keep the image point under the cursor fixed
    const [ix, iy] = this.toImage(viewX, viewY);
    this.scale = Math.min(Math.max(this.scale * factor, 0.1), 20);
    this.panX = viewX - ix * this.scale; this.panY = viewY - iy * this.scale; return this;
  }
  toImage(vx, vy) { return [(vx - this.panX) / this.scale, (vy - this.panY) / this.scale]; }
  toView(ix, iy) { return [ix * this.scale + this.panX, iy * this.scale + this.panY]; }
  canvasMatrix() { const d = this.dpr; return [this.scale * d, 0, 0, this.scale * d, this.panX * d, this.panY * d]; } // for ctx.setTransform(...)
  clampToImage([x, y]) { return [Math.min(Math.max(x, 0), this.imageW), Math.min(Math.max(y, 0), this.imageH)]; }
}
// Hit-test rectangle-zone handles in IMAGE space; tolerance given in VIEW px (finger-friendly, 22 = half of 44).
export function hitHandle(zones, vt, vx, vy, tolViewPx = 22) {
  const [ix, iy] = vt.toImage(vx, vy), tol = tolViewPx / vt.scale;
  for (const z of zones) {
    const corners = { nw: [z.x, z.y], ne: [z.x + z.w, z.y], sw: [z.x, z.y + z.h], se: [z.x + z.w, z.y + z.h] };
    for (const [name, [cx, cy]] of Object.entries(corners)) if (Math.hypot(ix - cx, iy - cy) <= tol) return { zoneId: z.id, handle: name };
  }
  for (const z of zones) if (ix >= z.x && ix <= z.x + z.w && iy >= z.y && iy <= z.y + z.h) return { zoneId: z.id, handle: 'body' };
  return null;
}
