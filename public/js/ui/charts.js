// Canvas drawing: zone overlays, the blank feet grid with path + heatmap (D5), report bars.
// Owner: Rio (frontend-web-engineer), styled per Sable's spec (docs/design/visual/spec.md).

export const css = (name, fallback = '#000') => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;

const STATUS_STROKE = { ok: '--ok-stroke', missing: '--missing-stroke', misplaced: '--misplaced-stroke' };
const STATUS_TEXT = { ok: '✓ OK', missing: '✕ Missing', misplaced: '↔ Out of place' };

/** Draw zones (and optional results) on a 2D context whose pixels are standard-image pixels. */
export function drawZones(ctx, zones, results = null, { selectedId = null, scale = 1 } = {}) {
  const byId = results ? new Map(results.map((r) => [r.zoneId, r])) : null;
  ctx.save();
  ctx.lineJoin = 'round';
  const font = Math.max(12, Math.round(15 * scale));
  ctx.font = `600 ${font}px -apple-system, system-ui, sans-serif`;
  for (const z of zones) {
    const r = byId ? byId.get(z.id) : null;
    const color = r ? css(STATUS_STROKE[r.status]) : z.id === selectedId ? css('--tint') : '#ffd60a';
    ctx.lineWidth = 5 * scale; ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.strokeRect(z.x, z.y, z.w, z.h);
    ctx.lineWidth = 3 * scale; ctx.strokeStyle = color; ctx.strokeRect(z.x, z.y, z.w, z.h);
    // label inside the zone (name, then status), clipped to the zone width so neighbours never overlap
    const lines = r ? [z.name || 'Zone', STATUS_TEXT[r.status]] : [z.name || 'Zone'];
    const lh = font + 6 * scale, pad = 6 * scale;
    const tw = Math.min(z.w - 4 * scale, Math.max(...lines.map((l) => ctx.measureText(l).width)) + 2 * pad);
    ctx.save(); ctx.beginPath(); ctx.rect(z.x + 2 * scale, z.y + 2 * scale, Math.max(0, z.w - 4 * scale), lh * lines.length + pad); ctx.clip();
    ctx.fillStyle = 'rgba(0,0,0,0.72)'; ctx.fillRect(z.x + 2 * scale, z.y + 2 * scale, tw, lh * lines.length + pad);
    ctx.fillStyle = '#fff'; lines.forEach((l, i) => ctx.fillText(l, z.x + 2 * scale + pad, z.y + 2 * scale + pad / 2 + font + i * lh));
    ctx.restore();
    if (r && r.status === 'misplaced' && r.offset) {           // arrow from where it was found back to home
      const fx = z.x + r.offset[0] + z.w / 2, fy = z.y + r.offset[1] + z.h / 2, hx = z.x + z.w / 2, hy = z.y + z.h / 2;
      arrow(ctx, fx, fy, hx, hy, color, scale);
      ctx.setLineDash([8 * scale, 6 * scale]); ctx.lineWidth = 2 * scale; ctx.strokeStyle = color;
      ctx.strokeRect(z.x + r.offset[0], z.y + r.offset[1], z.w, z.h); ctx.setLineDash([]);
    }
  }
  ctx.restore();
}
function arrow(ctx, x0, y0, x1, y1, color, s) {
  const a = Math.atan2(y1 - y0, x1 - x0), L = 18 * s;
  ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = 4 * s;
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x1 - L * Math.cos(a - 0.45), y1 - L * Math.sin(a - 0.45)); ctx.lineTo(x1 - L * Math.cos(a + 0.45), y1 - L * Math.sin(a + 0.45)); ctx.closePath(); ctx.fill();
}

// Viridis-like sequential ramp (color-blind safe), t in [0,1].
const RAMP = [[68, 1, 84], [59, 82, 139], [33, 145, 140], [94, 201, 98], [253, 231, 37]];
export function ramp(t) {
  t = Math.max(0, Math.min(1, t)) * (RAMP.length - 1); const i = Math.min(RAMP.length - 2, Math.floor(t)), f = t - i;
  return RAMP[i].map((c, k) => Math.round(c + f * (RAMP[i + 1][k] - c)));
}

/**
 * Walking path on a blank grid in feet (D5).
 * data: { frameSize:{w,h}, calibration:{ftPerPx}, points: Float32Array [t,x,y...], heatmap?: {cols,rows,data} }
 * Canvas is sized by the caller (CSS width); we set the backing store for crisp lines.
 */
export function drawPathChart(canvas, data, { maxWidth = 900 } = {}) {
  const k = data.calibration.ftPerPx, Wft = data.frameSize.w * k, Hft = data.frameSize.h * k;
  const pad = 36, cssW = Math.min(maxWidth, canvas.parentElement ? canvas.parentElement.clientWidth || maxWidth : maxWidth);
  const pxPerFt = (cssW - 2 * pad) / Wft, cssH = Math.round(Hft * pxPerFt + 2 * pad);
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(cssW * dpr); canvas.height = Math.round(cssH * dpr);
  canvas.style.width = `${cssW}px`; canvas.style.height = `${cssH}px`;
  const ctx = canvas.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = css('--bg-elevated', '#fff'); ctx.fillRect(0, 0, cssW, cssH);
  const X = (ft) => pad + ft * pxPerFt, Y = (ft) => pad + ft * pxPerFt;
  // heatmap (cells with no time stay transparent)
  const hm = data.heatmap;
  if (hm && hm.data && hm.data.length) {
    let max = 0; for (const v of hm.data) if (v > max) max = v;
    if (max > 0) {
      const cw = Wft / hm.cols, ch = Hft / hm.rows;
      ctx.globalAlpha = 0.65;
      for (let r = 0; r < hm.rows; r++) for (let c = 0; c < hm.cols; c++) {
        const v = hm.data[r * hm.cols + c] / max; if (v < 0.04) continue;
        const [R, G, B] = ramp(Math.sqrt(v)); ctx.fillStyle = `rgb(${R},${G},${B})`;
        ctx.fillRect(X(c * cw), Y(r * ch), cw * pxPerFt + 0.5, ch * pxPerFt + 0.5);
      }
      ctx.globalAlpha = 1;
    }
  }
  // grid: minor 1 ft, major 5 ft with labels
  ctx.lineWidth = 1; ctx.font = '12px -apple-system, system-ui, sans-serif'; ctx.fillStyle = css('--label-secondary', '#666');
  for (let f = 0; f <= Wft + 1e-6; f++) { ctx.strokeStyle = css(f % 5 === 0 ? '--grid-major' : '--grid-minor'); ctx.beginPath(); ctx.moveTo(X(f), Y(0)); ctx.lineTo(X(f), Y(Hft)); ctx.stroke(); if (f % 5 === 0) ctx.fillText(`${f}`, X(f) - 4, pad - 8); }
  for (let f = 0; f <= Hft + 1e-6; f++) { ctx.strokeStyle = css(f % 5 === 0 ? '--grid-major' : '--grid-minor'); ctx.beginPath(); ctx.moveTo(X(0), Y(f)); ctx.lineTo(X(Wft), Y(f)); ctx.stroke(); if (f % 5 === 0 && f > 0) ctx.fillText(`${f}`, 6, Y(f) + 4); }
  ctx.fillText('ft', 8, pad - 8);
  // path
  const p = data.points;
  if (p && p.length >= 6) {
    ctx.strokeStyle = css('--path', '#06c'); ctx.lineWidth = 2.5; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(X(p[1] * k), Y(p[2] * k));
    for (let i = 3; i + 2 < p.length; i += 3) ctx.lineTo(X(p[i + 1] * k), Y(p[i + 2] * k));
    ctx.stroke();
    const sx = X(p[1] * k), sy = Y(p[2] * k), ex = X(p[p.length - 2] * k), ey = Y(p[p.length - 1] * k);
    ctx.fillStyle = css('--ok-stroke', 'green'); ctx.beginPath(); ctx.arc(sx, sy, 7, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = css('--missing-stroke', 'red'); ctx.fillRect(ex - 6, ey - 6, 12, 12);
    ctx.font = '600 13px -apple-system, system-ui, sans-serif'; ctx.fillStyle = css('--label', '#000');
    ctx.fillText('Start', sx + 10, sy - 8); ctx.fillText('End', ex + 10, ey + 16);
  }
  return { widthFt: Wft, heightFt: Hft };
}

/** Draw a live path (working px) over the current preview frame. */
export function drawLivePath(ctx, pts, color) {
  if (pts.length < 2) return;
  ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y); for (const q of pts) ctx.lineTo(q.x, q.y); ctx.stroke();
  const l = pts[pts.length - 1]; ctx.fillStyle = color; ctx.beginPath(); ctx.arc(l.x, l.y, 6, 0, Math.PI * 2); ctx.fill(); ctx.restore();
}
