#!/usr/bin/env python3
"""Generate the Gemba Lens sample files (deterministic). Owner: Vera (qa-test-engineer).

usage: python3 -I tests/fixtures/make-samples.py public/samples

Writes:
  5s-standard.jpg      shadow board, every tool home (the 5S Snap standard)
  5s-audit.jpg         same board from a shifted camera, dimmer warmer light,
                       Wrench MISSING, Tape measure OUT OF PLACE (moved to the shelf), rest OK
  5s-audit-after.jpg   after the kaizen: shifted camera, other light, every tool home (all OK)
  5s-sample-zones.json the zones for the standard (standard pixels)
  walk-overhead.webm   synthetic overhead clip: empty floor 1.5 s, then one figure walks
  walk-overhead.mp4    Machine -> Tool crib -> Machine -> Bench -> Machine with short stops
  walk-overhead-after.webm/.mp4  same cycle after the kaizen (crib and bench moved to the machine)
  samples.json         ground truth (zone statuses, calibration marks, true route length)
Everything is drawn: no real people, no faces.
"""
import json, math, pathlib, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

out = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else 'public/samples')
out.mkdir(parents=True, exist_ok=True)
rng = np.random.default_rng(42)

def font(size):
    for p in ('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', '/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf'):
        try: return ImageFont.truetype(p, size)
        except OSError: pass
    return ImageFont.load_default()

# ------------------------------------------------------------------ 5S photos
W, H = 1280, 860
ZONES = [  # name, x, y, w, h
    ('Hammer', 70, 150, 200, 330),
    ('Wrench', 300, 150, 200, 330),
    ('Screwdriver', 530, 150, 200, 330),
    ('Tape measure', 760, 150, 200, 330),
    ('Pliers', 990, 150, 220, 330),
]

def board(seed=7):
    r = np.random.default_rng(seed)
    base = np.zeros((H, W, 3), np.float32) + np.array([196, 160, 118], np.float32)
    base += r.normal(0, 7, (H, W, 1))                       # hardboard grain
    img = Image.fromarray(np.clip(base, 0, 255).astype(np.uint8))
    d = ImageDraw.Draw(img)
    for y in range(20, 560, 34):                             # pegboard holes
        for x in range(18, W, 34):
            d.ellipse((x - 3, y - 3, x + 3, y + 3), fill=(92, 70, 48))
    # header sign and unique stickers (give ORB distinctive corners)
    d.rounded_rectangle((70, 40, 640, 118), 10, fill=(250, 250, 245), outline=(30, 30, 30), width=3)
    d.text((92, 54), 'STATION 3  SHADOW BOARD', font=font(34), fill=(20, 20, 20))
    d.rectangle((700, 40, 820, 118), fill=(220, 40, 40)); d.text((712, 62), '5S', font=font(40), fill='white')
    d.ellipse((860, 30, 960, 130), fill=(245, 245, 245), outline=(20, 20, 20), width=4)
    for k in range(12):
        a = k / 12 * 2 * math.pi; d.line((910 + 38 * math.sin(a), 80 - 38 * math.cos(a), 910 + 44 * math.sin(a), 80 - 44 * math.cos(a)), fill='black', width=3)
    d.line((910, 80, 910, 50), fill='black', width=4); d.line((910, 80, 935, 92), fill='black', width=4)
    d.rectangle((1000, 36, 1210, 122), fill=(40, 90, 170)); d.text((1012, 46), 'CALIBRATED', font=font(24), fill='white'); d.text((1012, 80), 'TOOLS ONLY', font=font(24), fill='white')
    for _ in range(40):                                      # stickers / scuffs
        x, y = int(r.integers(10, W - 40)), int(r.integers(130, 540))
        if any(zx - 10 < x < zx + zw + 10 and zy - 10 < y < zy + zh + 10 for _, zx, zy, zw, zh in ZONES): continue
        c = tuple(int(v) for v in r.integers(30, 230, 3)); s = int(r.integers(8, 26))
        d.rectangle((x, y, x + s, y + int(s * 0.7)), fill=c)
    # shelf with bins and labels
    d.rectangle((0, 560, W, 590), fill=(120, 120, 126)); d.rectangle((0, 590, W, H), fill=(150, 152, 158))
    for i, (col, lab) in enumerate([((30, 110, 200), 'M6 BOLTS'), ((230, 180, 30), 'WASHERS'), ((40, 160, 80), 'RIVETS'), ((200, 60, 60), 'SPARES')]):
        x = 60 + i * 190; d.rectangle((x, 640, x + 160, 760), fill=col, outline=(20, 20, 20), width=3)
        d.rectangle((x + 20, 670, x + 140, 700), fill='white'); d.text((x + 26, 674), lab, font=font(18), fill='black')
    for k in range(60):
        x = int(r.integers(0, W)); y = int(r.integers(600, H)); d.point((x, y), fill=(90, 90, 96))
    # zone labels
    for name, x, y, w, h in ZONES:
        d.rectangle((x, y + h + 8, x + w, y + h + 40), fill=(250, 250, 240), outline=(40, 40, 40))
        d.text((x + 8, y + h + 12), name.upper(), font=font(20), fill='black')
    return img

def silhouette(d, poly_list):                               # painted shadow outline (shadow-board style)
    for kind, pts in poly_list:
        if kind == 'poly': d.polygon(pts, fill=(38, 38, 42))
        elif kind == 'ell': d.ellipse(pts, fill=(38, 38, 42))

def tool_shapes(name, x, y):
    """Return (silhouette shapes, draw function) for a tool whose zone origin is x,y."""
    if name == 'Hammer':
        sil = [('poly', [(x + 85, y + 60), (x + 115, y + 60), (x + 115, y + 310), (x + 85, y + 310)]), ('poly', [(x + 30, y + 20), (x + 170, y + 20), (x + 170, y + 80), (x + 30, y + 80)])]
        def draw(d, ox=0, oy=0):
            d.rectangle((x + 90 + ox, y + 70 + oy, x + 110 + ox, y + 300 + oy), fill=(150, 95, 45))
            for k in range(6): d.line((x + 92 + ox, y + 90 + k * 35 + oy, x + 108 + ox, y + 96 + k * 35 + oy), fill=(110, 65, 30), width=2)
            d.rectangle((x + 40 + ox, y + 28 + oy, x + 160 + ox, y + 72 + oy), fill=(120, 124, 132)); d.rectangle((x + 40 + ox, y + 28 + oy, x + 60 + ox, y + 72 + oy), fill=(90, 92, 100))
        return sil, draw
    if name == 'Wrench':
        sil = [('poly', [(x + 85, y + 50), (x + 115, y + 50), (x + 115, y + 290), (x + 85, y + 290)]), ('ell', (x + 50, y + 10, x + 150, y + 100)), ('ell', (x + 60, y + 250, x + 140, y + 320))]
        def draw(d, ox=0, oy=0):
            d.rectangle((x + 90 + ox, y + 60 + oy, x + 110 + ox, y + 280 + oy), fill=(176, 180, 188))
            d.ellipse((x + 58 + ox, y + 18 + oy, x + 142 + ox, y + 92 + oy), fill=(176, 180, 188)); d.rectangle((x + 88 + ox, y + 14 + oy, x + 112 + ox, y + 52 + oy), fill=(38, 38, 42))
            d.ellipse((x + 68 + ox, y + 258 + oy, x + 132 + ox, y + 312 + oy), fill=(176, 180, 188)); d.ellipse((x + 86 + ox, y + 272 + oy, x + 114 + ox, y + 298 + oy), fill=(60, 62, 70))
            d.text((x + 93 + ox, y + 120 + oy), '1\n9', font=font(16), fill=(40, 40, 40))
        return sil, draw
    if name == 'Screwdriver':
        sil = [('poly', [(x + 75, y + 20), (x + 125, y + 20), (x + 125, y + 150), (x + 75, y + 150)]), ('poly', [(x + 93, y + 150), (x + 107, y + 150), (x + 107, y + 310), (x + 93, y + 310)])]
        def draw(d, ox=0, oy=0):
            d.rounded_rectangle((x + 80 + ox, y + 25 + oy, x + 120 + ox, y + 145 + oy), 12, fill=(215, 40, 40))
            for k in range(4): d.rectangle((x + 84 + ox, y + 40 + k * 25 + oy, x + 116 + ox, y + 50 + k * 25 + oy), fill=(250, 210, 30))
            d.rectangle((x + 96 + ox, y + 145 + oy, x + 104 + ox, y + 300 + oy), fill=(190, 194, 200)); d.polygon([(x + 96 + ox, y + 300 + oy), (x + 104 + ox, y + 300 + oy), (x + 100 + ox, y + 308 + oy)], fill=(120, 120, 128))
        return sil, draw
    if name == 'Tape measure':
        sil = [('poly', [(x + 30, y + 90), (x + 170, y + 90), (x + 170, y + 230), (x + 30, y + 230)])]
        def draw(d, ox=0, oy=0):
            d.rounded_rectangle((x + 35 + ox, y + 95 + oy, x + 165 + ox, y + 225 + oy), 22, fill=(250, 200, 20), outline=(30, 30, 30), width=4)
            d.ellipse((x + 70 + ox, y + 130 + oy, x + 130 + ox, y + 190 + oy), fill=(30, 30, 30)); d.ellipse((x + 92 + ox, y + 152 + oy, x + 108 + ox, y + 168 + oy), fill=(200, 200, 200))
            d.text((x + 66 + ox, y + 196 + oy), '25FT', font=font(18), fill=(20, 20, 20)); d.rectangle((x + 150 + ox, y + 200 + oy, x + 172 + ox, y + 212 + oy), fill=(120, 120, 120))
        return sil, draw
    if name == 'Pliers':
        sil = [('poly', [(x + 70, y + 310), (x + 95, y + 310), (x + 115, y + 120), (x + 95, y + 120)]), ('poly', [(x + 150, y + 310), (x + 125, y + 310), (x + 105, y + 120), (x + 125, y + 120)]), ('poly', [(x + 95, y + 30), (x + 125, y + 30), (x + 128, y + 130), (x + 92, y + 130)])]
        def draw(d, ox=0, oy=0):
            d.polygon([(x + 74 + ox, y + 305 + oy), (x + 92 + ox, y + 305 + oy), (x + 110 + ox, y + 130 + oy), (x + 98 + ox, y + 130 + oy)], fill=(30, 90, 200))
            d.polygon([(x + 146 + ox, y + 305 + oy), (x + 128 + ox, y + 305 + oy), (x + 110 + ox, y + 130 + oy), (x + 122 + ox, y + 130 + oy)], fill=(30, 90, 200))
            d.polygon([(x + 98 + ox, y + 36 + oy), (x + 122 + ox, y + 36 + oy), (x + 124 + ox, y + 132 + oy), (x + 96 + ox, y + 132 + oy)], fill=(150, 154, 162)); d.ellipse((x + 100 + ox, y + 116 + oy, x + 120 + ox, y + 136 + oy), fill=(80, 80, 88))
        return sil, draw

def scene(audit):
    img = board(); d = ImageDraw.Draw(img)
    for name, x, y, w, h in ZONES:
        sil, draw = tool_shapes(name, x, y); silhouette(d, sil)
        if not audit or audit == 'after': draw(d, ox=2 if name == 'Hammer' and audit else 0)
        elif name == 'Wrench': pass                                      # missing
        elif name == 'Tape measure': draw(d, ox=320 - 760 + 400, oy=470)   # out of place: on the shelf
        elif name == 'Screwdriver': draw(d, ox=3, oy=2)                   # slightly nudged: still OK
        else: draw(d)
    return img

def find_coeffs(dst, src):  # PIL perspective: output (x,y) -> input
    A = []
    for (x, y), (X, Y) in zip(dst, src):
        A.append([x, y, 1, 0, 0, 0, -X * x, -X * y]); A.append([0, 0, 0, x, y, 1, -Y * x, -Y * y])
    return np.linalg.solve(np.array(A, float), np.array(src, float).reshape(8)).tolist()

std = scene(False).filter(ImageFilter.GaussianBlur(0.6))
std_arr = np.asarray(std).astype(np.float32) + rng.normal(0, 2.0, (H, W, 3))
Image.fromarray(np.clip(std_arr, 0, 255).astype(np.uint8)).save(out / '5s-standard.jpg', quality=88)

def audit_photo(kind, moved, gains, fname, seed):
    r2 = np.random.default_rng(seed)
    a_img = scene(kind).filter(ImageFilter.GaussianBlur(0.8))
    corners = [(0, 0), (W, 0), (W, H), (0, H)]
    a_img = a_img.transform((W, H), Image.PERSPECTIVE, find_coeffs(corners, moved), Image.BICUBIC, fillcolor=(60, 60, 60))
    a = np.asarray(a_img).astype(np.float32) * np.array(gains, np.float32) + 6
    yy, xx = np.mgrid[0:H, 0:W]; a *= (0.92 + 0.12 * (xx / W))[..., None]   # light falloff left to right
    a += r2.normal(0, 2.5, a.shape)
    Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(out / fname, quality=86)

# camera moved (known perspective change), dimmer warmer light
audit_photo(True, [(38, 22), (W - 12, -18), (W + 20, H - 30), (-26, H + 14)], [0.88, 0.84, 0.74], '5s-audit.jpg', 1)
audit_photo('after', [(-20, 30), (W + 16, 10), (W - 24, H + 12), (14, H - 20)], [0.95, 0.97, 1.04], '5s-audit-after.jpg', 2)

zones = [{'id': f'z{i+1}', 'name': n, 'x': x, 'y': y, 'w': w, 'h': h, 'weight': 1} for i, (n, x, y, w, h) in enumerate(ZONES)]
(out / '5s-sample-zones.json').write_text(json.dumps({'width': W, 'height': H, 'zones': zones}, indent=2) + '\n')

# ------------------------------------------------------------------ overhead walking clip
VW, VH, FPS, PX_PER_FT = 640, 360, 15, 20.0
CAL = [(100, 330), (300, 330)]                                         # tape crosses 10 ft apart
STATIONS = {'Machine': (6, 9), 'Tool crib': (26, 4), 'Bench': (20, 14)}
ROUTE = ['Machine', 'Tool crib', 'Machine', 'Bench', 'Machine']
DWELL = {1: 1.5, 2: 1.0, 3: 1.0}                                       # seconds stopped at route index
SPEED, WARMUP, TAIL = 4.0, 1.5, 1.0                                    # ft/s, s, s

def floor(stations):
    r = np.random.default_rng(3)
    f = np.zeros((VH, VW, 3), np.float32) + np.array([168, 170, 166], np.float32)
    f += r.normal(0, 6, (VH, VW, 1)); f = np.clip(f, 0, 255).astype(np.uint8)
    img = Image.fromarray(f).filter(ImageFilter.GaussianBlur(1.2)); d = ImageDraw.Draw(img)
    for xx in range(0, VW, 80): d.line((xx, 0, xx, VH), fill=(150, 152, 148), width=1)  # slab joints
    d.rectangle((10, 120, 80, 240), fill=(70, 110, 160), outline=(30, 30, 30), width=3); d.text((14, 124), 'CNC', font=font(16), fill='white')
    cx, cy = stations['Tool crib'][0] * PX_PER_FT, stations['Tool crib'][1] * PX_PER_FT
    d.rectangle((cx + 20, cy - 60, cx + 90, cy + 60), fill=(140, 140, 150), outline=(30, 30, 30), width=3); d.text((cx + 24, cy - 56), 'CRIB', font=font(14), fill='white')
    bx, by = stations['Bench'][0] * PX_PER_FT, stations['Bench'][1] * PX_PER_FT
    d.rectangle((bx - 40, by + 20, bx + 80, by + 72), fill=(150, 110, 70), outline=(30, 30, 30), width=3); d.text((bx - 30, by + 32), 'BENCH', font=font(16), fill='white')
    d.line((0, 260, 340, 260), fill=(235, 200, 40), width=5)                                   # aisle line
    for (cx, cy) in CAL:
        d.line((cx - 10, cy, cx + 10, cy), fill=(250, 250, 250), width=4); d.line((cx, cy - 10, cx, cy + 10), fill=(250, 250, 250), width=4)
    d.text((180, 336), '10 ft', font=font(14), fill=(255, 255, 255))
    return img

def route_points(stations):
    pts = [stations[n] for n in ROUTE]; samples = []           # (t, x_ft, y_ft, heading)
    t = WARMUP; length = 0.0
    for i in range(1, len(pts)):
        (x0, y0), (x1, y1) = pts[i - 1], pts[i]; L = math.hypot(x1 - x0, y1 - y0); length += L
        hd = math.atan2(y1 - y0, x1 - x0); n = int(round(L / SPEED * FPS))
        for k in range(n): f = k / n; samples.append((x0 + f * (x1 - x0), y0 + f * (y1 - y0), hd))
        dw = DWELL.get(i, 0)
        for k in range(int(dw * FPS)): samples.append((x1, y1, hd))
    samples.append((pts[-1][0], pts[-1][1], 0.0))
    return samples, length

STATIONS_AFTER = {'Machine': (6, 9), 'Tool crib': (9, 4), 'Bench': (10, 13)}   # kaizen: point-of-use crib and bench

def render_clip(stations, stem, seed):
    base_floor = floor(stations); walk, true_len = route_points(stations)
    frames_dir = out / '.frames'; frames_dir.mkdir(exist_ok=True)
    n_warm, n_tail = int(WARMUP * FPS), int(TAIL * FPS)
    seq = [None] * n_warm + walk + [None] * n_tail                     # None = empty floor (person left)
    r = np.random.default_rng(seed)
    for i, s in enumerate(seq):
        img = base_floor.copy(); d = ImageDraw.Draw(img)
        if s is not None:
            x, y, hd = s[0] * PX_PER_FT, s[1] * PX_PER_FT, s[2]
            # overhead figure: shoulders ellipse across the walking direction + head (no face)
            c, si = math.cos(hd), math.sin(hd); hw, hl = 16, 8
            poly = [(x + (-si * hw * math.cos(a) + c * hl * math.sin(a)), y + (c * hw * math.cos(a) + si * hl * math.sin(a))) for a in np.linspace(0, 2 * math.pi, 24)]
            d.polygon(poly, fill=(40, 60, 110)); d.ellipse((x - 8, y - 8, x + 8, y + 8), fill=(35, 30, 28))
        a = np.asarray(img).astype(np.float32) + r.normal(0, 2.0, (VH, VW, 1))
        Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(frames_dir / f'f{i:04d}.png')
    common = ['ffmpeg', '-y', '-loglevel', 'error', '-framerate', str(FPS), '-i', str(frames_dir / 'f%04d.png')]
    subprocess.run(common + ['-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '36', '-row-mt', '1', '-pix_fmt', 'yuv420p', '-an', str(out / f'{stem}.webm')], check=True)
    subprocess.run(common + ['-c:v', 'libx264', '-crf', '26', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', str(out / f'{stem}.mp4')], check=True)
    for p in frames_dir.iterdir(): p.unlink()
    frames_dir.rmdir()
    return {'files': [f'{stem}.webm', f'{stem}.mp4'], 'width': VW, 'height': VH, 'fps': FPS,
            'calibration': {'p1': CAL[0], 'p2': CAL[1], 'feet': 10.0}, 'pxPerFt': PX_PER_FT,
            'stations': stations, 'route': ROUTE, 'trueDistanceFt': round(true_len, 2), 'emptyFloorSeconds': WARMUP,
            'durationS': round(len(seq) / FPS, 2)}

walk_before = render_clip(STATIONS, 'walk-overhead', 5)
walk_after = render_clip(STATIONS_AFTER, 'walk-overhead-after', 6)

truth = {
    '5s': {'standard': '5s-standard.jpg', 'audit': '5s-audit.jpg', 'auditAfter': '5s-audit-after.jpg', 'zones': '5s-sample-zones.json',
           'expected': {'Hammer': 'ok', 'Wrench': 'missing', 'Screwdriver': 'ok', 'Tape measure': 'misplaced', 'Pliers': 'ok'},
           'expectedScore': 60, 'expectedScoreAfter': 100},
    'walk': walk_before,
    'walkAfter': walk_after,
}
(out / 'samples.json').write_text(json.dumps(truth, indent=2) + '\n')
for f in sorted(out.iterdir()): print(f.name, f.stat().st_size)
