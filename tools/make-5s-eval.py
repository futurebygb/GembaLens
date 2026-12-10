#!/usr/bin/env python3
"""Generate the 5S Snap evaluation set (deterministic, synthetic, drawn by us).

usage: python3 -I tools/make-5s-eval.py public/samples/eval

Every audit photo is a re-render of the sample shadow board from
tests/fixtures/make-samples.py (same board, same tools, same zones), seen through a
different camera (angle, distance), under different light (dim, warm, cool, glare,
hard shadows), with a known state per zone: ok / missing / misplaced.
Harder cases: a look-alike tool in a slot, partial occlusion, extreme angles, far away.

Writes  eval-NN.jpg  (audit photos)  and  ground-truth.json  (the right answers).
The standard is the existing public/samples/5s-standard.jpg (not regenerated here).
No downloads, no real people, no faces. The 5S engine thresholds are NOT read or
tuned here: this script only draws pictures and writes the answers.
"""
import json, math, pathlib, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = pathlib.Path(__file__).resolve().parent.parent
out = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ROOT / 'public/samples/eval')
out.mkdir(parents=True, exist_ok=True)

# Reuse the board and tool drawings of the sample generator (function definitions only).
src = (ROOT / 'tests/fixtures/make-samples.py').read_text()
src = src[:src.index('std = scene(False)')]
src = src.replace("out.mkdir(parents=True, exist_ok=True)", "")
ns = {'__name__': 'make_samples_defs'}
_argv = sys.argv; sys.argv = ['x', str(out)]
exec(compile(src, 'make-samples.py (defs)', 'exec'), ns)
sys.argv = _argv
W, H, ZONES = ns['W'], ns['H'], ns['ZONES']
board, tool_shapes, silhouette, find_coeffs, font = ns['board'], ns['tool_shapes'], ns['silhouette'], ns['find_coeffs'], ns['font']
ZX = {n: (x, y, w, h) for n, x, y, w, h in ZONES}
NAMES = [z[0] for z in ZONES]

# Places a misplaced tool can end up (board origin for the tool's drawing, i.e. ox/oy offsets).
SPOTS = {
    'shelf_left': (-30, 440), 'shelf_mid': (330, 440), 'shelf_right': (720, 440),
}

def draw_lookalike(d, name, x, y):
    """A different tool of the same kind sitting in the slot (not the standard one)."""
    if name == 'Wrench':   # adjustable wrench: darker, one closed head, wider shaft
        d.rectangle((x + 86, y + 70, x + 114, y + 285), fill=(96, 100, 110))
        d.ellipse((x + 60, y + 22, x + 140, y + 98), fill=(96, 100, 110)); d.rectangle((x + 90, y + 18, x + 110, y + 48), fill=(38, 38, 42))
        d.ellipse((x + 74, y + 262, x + 126, y + 306), fill=(96, 100, 110))
    elif name == 'Screwdriver':  # blue Phillips screwdriver instead of the red flat one
        d.rounded_rectangle((x + 80, y + 30, x + 120, y + 150), 12, fill=(30, 80, 200))
        for k in range(3): d.rectangle((x + 84, y + 50 + k * 30, x + 116, y + 58 + k * 30), fill=(20, 20, 30))
        d.rectangle((x + 97, y + 150, x + 103, y + 290), fill=(190, 194, 200))
    elif name == 'Hammer':  # rubber mallet
        d.rectangle((x + 90, y + 80, x + 110, y + 300), fill=(200, 180, 120))
        d.rounded_rectangle((x + 45, y + 25, x + 155, y + 85), 14, fill=(30, 30, 34))

def scene(states, lookalike=None, occluder=None):
    img = board(); d = ImageDraw.Draw(img)
    for name, x, y, w, h in ZONES:
        sil, draw = tool_shapes(name, x, y); silhouette(d, sil)
        st = states[name]
        if st == 'ok':
            nud = states.get('_nudge', {}).get(name, (0, 0)); draw(d, ox=nud[0], oy=nud[1])
        elif st == 'misplaced':
            spot = states['_spots'][name]; draw(d, ox=spot[0] - x + 60, oy=spot[1])  # lying on the shelf
        if lookalike and lookalike == name: draw_lookalike(d, name, x, y)
    if occluder:  # a rag / clipboard hanging over part of the board (no people)
        kind, box = occluder
        if kind == 'rag':
            d.polygon(box, fill=(70, 120, 150));
            for k in range(0, 200, 14): d.line((box[0][0], box[0][1] + k, box[1][0], box[1][1] + k), fill=(60, 105, 135), width=3)
        else:
            d.rectangle(box, fill=(235, 232, 220), outline=(60, 60, 60), width=4)
            for k in range(6): d.line((box[0] + 14, box[1] + 30 + k * 26, box[2] - 14, box[1] + 30 + k * 26), fill=(120, 120, 130), width=3)
    return img

def wall(seed, w=W, h=H):
    r = np.random.default_rng(seed)
    a = np.zeros((h, w, 3), np.float32) + np.array([182, 184, 178], np.float32) + r.normal(0, 5, (h, w, 1))
    img = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)); d = ImageDraw.Draw(img)
    for y in range(0, h, 120): d.line((0, y, w, y), fill=(160, 162, 156), width=2)  # block joints
    return img

def camera(img, corners, seed):
    """Project the board through a camera: `corners` = where the board's 4 corners land in the photo."""
    rgba = img.convert('RGBA')
    full = [(0, 0), (W, 0), (W, H), (0, H)]
    warped = rgba.transform((W, H), Image.PERSPECTIVE, find_coeffs(corners, full), Image.BICUBIC, fillcolor=(0, 0, 0, 0))
    bg = wall(seed); bg.paste(warped, (0, 0), warped)
    return bg

def scale_corners(s, dx=0, dy=0):
    cx, cy = W / 2 + dx, H / 2 + dy
    return [(cx + (x - W / 2) * s, cy + (y - H / 2) * s) for x, y in [(0, 0), (W, 0), (W, H), (0, H)]]

def yaw(k, s=1.0):   # camera turned: the far side of the board looks shorter (k>0: right side far)
    (x0, y0), (x1, y1), (x2, y2), (x3, y3) = scale_corners(s)
    a = abs(k)
    if k > 0: return [(x0, y0), (x1 - a * W * 0.5, y1 + a * H), (x2 - a * W * 0.5, y2 - a * H), (x3, y3)]
    return [(x0 + a * W * 0.5, y0 + a * H), (x1, y1), (x2, y2), (x3 + a * W * 0.5, y3 - a * H)]

def pitch(k, s=1.0):  # camera tilted: k>0 seen from below (top edge narrower), k<0 from above (bottom narrower)
    (x0, y0), (x1, y1), (x2, y2), (x3, y3) = scale_corners(s)
    a = abs(k) * W
    if k > 0: return [(x0 + a, y0), (x1 - a, y1), (x2, y2), (x3, y3)]
    return [(x0, y0), (x1, y1), (x2 - a, y2), (x3 + a, y3)]

def light(a, kind, seed):
    """Lighting on a float RGB array (0..255)."""
    r = np.random.default_rng(seed)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    if kind == 'normal': a = a * np.array([0.97, 0.97, 0.97]) + 4
    elif kind == 'dim': a = a * np.array([0.50, 0.49, 0.46]) + 2
    elif kind == 'very_dim': a = a * np.array([0.33, 0.32, 0.30]) + 1
    elif kind == 'warm': a = a * np.array([1.02, 0.86, 0.64]) + 6
    elif kind == 'cool': a = a * np.array([0.82, 0.92, 1.10]) + 4
    elif kind == 'bright': a = a * 1.22 + 18
    elif kind.startswith('glare'):  # specular hot spot from a lamp: additive, saturating
        gx, gy, rad = {'glare': (0.42, 0.38, 170), 'glare_big': (0.62, 0.42, 260)}[kind]
        g = np.exp(-(((xx - gx * W) ** 2 + (yy - gy * H) ** 2) / (2 * rad ** 2)))
        a = a * 0.95 + (210 * g)[..., None]
    elif kind.startswith('shadow'):  # hard-edged cast shadow (a shelf / a person standing off-frame)
        m = Image.new('L', (W, H), 0); d = ImageDraw.Draw(m)
        if kind == 'shadow_diag': d.polygon([(0, 0), (W * 0.55, 0), (W * 0.30, H), (0, H)], fill=255)
        elif kind == 'shadow_band': d.rectangle((0, 120, W, 300), fill=255)
        elif kind == 'shadow_blob': d.ellipse((W * 0.45, 80, W * 0.85, 560), fill=255)
        m = np.asarray(m.filter(ImageFilter.GaussianBlur(14))).astype(np.float32) / 255
        a = a * (1 - 0.55 * m)[..., None]
    a = a * (0.94 + 0.10 * (xx / W))[..., None]  # gentle falloff
    return a + r.normal(0, 2.5, a.shape)

def ok_all(): return {n: 'ok' for n in NAMES}

def S(**kw):
    s = ok_all(); spots = {}
    for k, v in kw.items():
        n = k.replace('_', ' ').title().replace('Tape Measure', 'Tape measure')
        if isinstance(v, tuple): s[n] = 'misplaced'; spots[n] = SPOTS[v[1]]
        else: s[n] = v
    s['_spots'] = spots
    return s

# name, states, camera corners, light, blur, extras, tags
CASES = [
    ('front, normal light, all home',          S(),                                               scale_corners(1.0, 10, -6),   'normal',   0.7, {}, ['baseline']),
    ('front, wrench missing',                  S(wrench='missing'),                               scale_corners(0.98, -12, 8),  'normal',   0.7, {}, ['baseline']),
    ('slight left turn, tape out of place',    S(tape_measure=('m', 'shelf_left')),               yaw(0.03),                    'normal',   0.8, {}, ['angle']),
    ('slight right turn, dim',                 S(hammer='missing'),                               yaw(-0.035),                  'dim',      0.8, {}, ['angle', 'dim']),
    ('from below, warm light',                 S(pliers=('m', 'shelf_mid')),                      pitch(0.05),                  'warm',     0.8, {}, ['angle', 'warm']),
    ('from above, cool light',                 S(screwdriver='missing', wrench='missing'),        pitch(-0.04),                 'cool',     0.8, {}, ['angle', 'cool']),
    ('close up',                               S(tape_measure='missing'),                         scale_corners(1.10, 0, 10),   'normal',   0.8, {}, ['distance']),
    ('further away',                           S(hammer=('m', 'shelf_right')),                    scale_corners(0.85, 4, -10),  'normal',   0.9, {}, ['distance']),
    ('far away',                               S(wrench='missing', pliers='missing'),             scale_corners(0.74, -8, 6),   'warm',     0.9, {}, ['distance', 'warm']),
    ('dim workshop',                           S(screwdriver=('m', 'shelf_left')),                scale_corners(1.0, 6, 4),     'dim',      0.8, {}, ['dim']),
    ('very dim, all home',                     S(),                                               yaw(0.02),                    'very_dim', 0.9, {}, ['dim']),
    ('warm tungsten light, all home',          S(),                                               pitch(0.03),                  'warm',     0.8, {}, ['warm']),
    ('lamp glare on the board',                S(pliers='missing'),                               scale_corners(1.0, -6, 0),    'glare',    0.8, {}, ['glare']),
    ('large glare patch',                      S(tape_measure=('m', 'shelf_mid')),                yaw(-0.02),                   'glare_big',0.8, {}, ['glare']),
    ('diagonal shadow',                        S(wrench='missing'),                               scale_corners(1.0, 0, -8),    'shadow_diag', 0.8, {}, ['shadow']),
    ('shadow band across the tools',           S(hammer='missing', tape_measure=('m', 'shelf_right')), pitch(0.02),             'shadow_band', 0.8, {}, ['shadow']),
    ('soft shadow blob, all home',             S(),                                               scale_corners(0.95, 10, 0),   'shadow_blob', 0.8, {}, ['shadow']),
    ('overexposed, nudged tools',              S(),                                               scale_corners(1.02, 0, 0),    'bright',   0.8, {'nudge': {'Hammer': (6, 4), 'Pliers': (-5, 3), 'Screwdriver': (4, -5)}}, ['bright']),
    ('two out of place, one missing',          S(wrench=('m', 'shelf_left'), screwdriver=('m', 'shelf_right'), pliers='missing'), yaw(0.025, 0.95), 'cool', 0.8, {}, ['angle', 'cool']),
    ('blurry phone shot',                      S(tape_measure='missing'),                         scale_corners(0.97, 0, 0),    'normal',   2.2, {}, ['blur']),
    # harder cases
    ('HARD look-alike wrench in the wrench slot', S(wrench='missing'),                            scale_corners(1.0, 4, 2),     'normal',   0.8, {'lookalike': 'Wrench'}, ['hard', 'look-alike']),
    ('HARD look-alike screwdriver (blue)',     S(screwdriver='missing'),                          yaw(0.02),                    'warm',     0.8, {'lookalike': 'Screwdriver'}, ['hard', 'look-alike']),
    ('HARD rag partly covering the hammer',    S(),                                               scale_corners(1.0, 0, 0),     'normal',   0.8, {'occluder': ('rag', [(40, 120), (240, 160), (220, 330), (30, 300)])}, ['hard', 'occlusion']),
    ('HARD clipboard over pliers and tape',    S(),                                               pitch(0.02),                  'normal',   0.8, {'occluder': ('clip', (900, 260, 1100, 470))}, ['hard', 'occlusion']),
    ('HARD extreme side angle',                S(wrench='missing'),                               yaw(0.11, 0.95),              'normal',   0.9, {}, ['hard', 'extreme-angle']),
    ('HARD extreme angle from above + dim',    S(pliers=('m', 'shelf_left')),                     pitch(-0.12, 0.95),           'dim',      0.9, {}, ['hard', 'extreme-angle', 'dim']),
    ('HARD very far away',                     S(hammer='missing'),                               scale_corners(0.62, 0, 0),    'normal',   1.0, {}, ['hard', 'distance']),
]

truth = {'standard': '../5s-standard.jpg', 'zones': '../5s-sample-zones.json', 'generator': 'tools/make-5s-eval.py',
         'note': 'Synthetic audit photos drawn by tools/make-5s-eval.py from the sample shadow board. '
                 'Statuses: ok = the standard tool is home; missing = the standard tool is not in its zone '
                 '(a look-alike in the slot still counts as missing); misplaced = the standard tool is visible elsewhere in the photo.',
         'images': []}
for i, (title, states, corners, lt, blur, extra, tags) in enumerate(CASES, 1):
    if extra.get('nudge'): states['_nudge'] = extra['nudge']
    img = scene(states, extra.get('lookalike'), extra.get('occluder')).filter(ImageFilter.GaussianBlur(blur))
    img = camera(img, corners, 100 + i)
    a = light(np.asarray(img).astype(np.float32), lt, 200 + i)
    fname = f'eval-{i:02d}.jpg'
    Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(out / fname, quality=82, optimize=True)
    zones = {n: states[n] for n in NAMES}
    truth['images'].append({'file': fname, 'title': title, 'tags': tags, 'lighting': lt,
                            'expected': zones, 'expectedScore': round(100 * sum(v == 'ok' for v in zones.values()) / len(zones))})
(out / 'ground-truth.json').write_text(json.dumps(truth, indent=2) + '\n')
tot = 0
for f in sorted(out.glob('eval-*.jpg')): tot += f.stat().st_size
print(len(CASES), 'images', round(tot / 1e6, 2), 'MB')
