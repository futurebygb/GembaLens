#!/usr/bin/env python3
"""Generate the 5S Snap TUNING set (deterministic, synthetic, drawn by us).

usage: python3 -I tools/make-5s-tune.py [public/samples/tune]

Purpose: thresholds of the 5S engine are tuned ONLY on this set. The separate TEST set
(public/samples/eval, tools/make-5s-eval.py) is never used for tuning.
Scenes are drawn by RANDOM SAMPLING of conditions (seed base 1000+i, different from eval's
100+i / 200+i), not copied from the eval scene list. Drawing code (board, tools, camera, light,
look-alikes, occluders) is reused by exec-ing the definitions of tools/make-5s-eval.py, which is
not modified. Writes tune-NN.jpg and ground-truth.json (same schema as eval).
"""
import json, pathlib, sys
import numpy as np
from PIL import Image, ImageFilter

ROOT = pathlib.Path(__file__).resolve().parent.parent
out = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ROOT / 'public/samples/tune')
out.mkdir(parents=True, exist_ok=True)

# Definitions only: everything of make-5s-eval.py before the eval CASES list (no eval output is written).
src = (ROOT / 'tools/make-5s-eval.py').read_text()
src = src[:src.index('# name, states, camera corners')]
ns = {'__name__': 'make_5s_eval_defs', '__file__': str(ROOT / 'tools/make-5s-eval.py')}
_argv = sys.argv; sys.argv = ['x', str(out)]
exec(compile(src, 'make-5s-eval.py (defs)', 'exec'), ns)
sys.argv = _argv
W, H, NAMES, SPOTS = ns['W'], ns['H'], ns['NAMES'], ns['SPOTS']
scene, camera, light, scale_corners, yaw, pitch = (ns[k] for k in ('scene', 'camera', 'light', 'scale_corners', 'yaw', 'pitch'))

N = 30
SEED = 1000
LIGHTS = ['normal', 'normal', 'normal', 'normal', 'dim', 'very_dim', 'warm', 'cool', 'bright', 'glare', 'glare_big',
          'shadow_diag', 'shadow_band', 'shadow_blob']
LOOK = ['Wrench', 'Screwdriver', 'Hammer']
SPOT_KEYS = list(SPOTS)

def sample(i):
    r = np.random.default_rng(SEED + i)
    tags = []
    # --- scene states (mostly ok, some missing, some out of place)
    states = {}; spots = {}; free = list(SPOT_KEYS); r.shuffle(free)
    for n in NAMES:
        u = r.random()
        if u < 0.62: states[n] = 'ok'
        elif u < 0.82: states[n] = 'missing'
        elif free: states[n] = 'misplaced'; spots[n] = SPOTS[free.pop()]
        else: states[n] = 'missing'
    states['_spots'] = spots
    # --- hard-case kind (about 1 in 3 images), planned so every kind appears
    hard = [None, None, 'lookalike', None, 'occlusion', None, 'extreme', None, None, 'lookalike', None, 'far'][i % 12]
    lookalike = occluder = None
    if hard == 'lookalike':
        lookalike = LOOK[int(r.integers(len(LOOK)))]; states[lookalike] = 'missing'; spots.pop(lookalike, None)
        tags += ['hard', 'look-alike']
    elif hard == 'occlusion':
        j = lambda v, k=14: int(v + r.integers(-k, k + 1))
        if r.random() < 0.5:
            occluder = ('rag', [(j(40), j(120)), (j(240), j(160)), (j(220), j(330)), (j(30), j(300))])
        else:
            x0, y0 = j(900, 30), j(260, 30); occluder = ('clip', (x0, y0, x0 + 200, y0 + 210))
        tags += ['hard', 'occlusion']
    # --- camera
    s = float(r.uniform(0.82, 1.10)); dx, dy = r.uniform(-14, 14), r.uniform(-12, 12)
    kind = r.choice(['front', 'yaw', 'pitch', 'both'])
    if hard == 'far': s = float(r.uniform(0.58, 0.68)); tags += ['hard', 'distance']
    elif s < 0.88: tags.append('distance')
    elif s > 1.07: tags.append('distance')
    if hard == 'extreme':
        a = float(r.uniform(0.10, 0.13)) * r.choice([-1, 1]); s = min(s, 0.97)
        corners = yaw(a, s) if r.random() < 0.5 else pitch(a, s); tags += ['hard', 'extreme-angle']
    elif kind == 'front': corners = scale_corners(s, dx, dy)
    elif kind == 'yaw': corners = yaw(float(r.uniform(-0.05, 0.05)), s); tags.append('angle')
    elif kind == 'pitch': corners = pitch(float(r.uniform(-0.05, 0.05)), s); tags.append('angle')
    else:
        # yaw and pitch together: add both corner displacements to the straight-on corners
        a, b = float(r.uniform(-0.035, 0.035)), float(r.uniform(-0.035, 0.035))
        base = scale_corners(s)
        corners = [(c[0] + (p[0] - c[0]) + (q[0] - c[0]), c[1] + (p[1] - c[1]) + (q[1] - c[1]))
                   for c, p, q in zip(base, yaw(a, s), pitch(b, s))]
        corners = [(x + dx, y + dy) for x, y in corners]; tags.append('angle')
    # --- light and blur
    lt = str(r.choice(LIGHTS))
    if lt in ('dim', 'very_dim'): tags.append('dim')
    elif lt in ('warm', 'cool', 'bright'): tags.append(lt)
    elif lt.startswith('glare'): tags.append('glare')
    elif lt.startswith('shadow'): tags.append('shadow')
    blur = float(r.choice([0.7, 0.8, 0.9, 1.0, 1.3, 2.0, 2.4], p=[0.2, 0.25, 0.2, 0.1, 0.1, 0.08, 0.07]))
    if blur >= 2.0: tags.append('blur')
    if not tags: tags.append('baseline')
    if states['Hammer'] == 'ok' and r.random() < 0.25:
        states['_nudge'] = {n: (int(r.integers(-6, 7)), int(r.integers(-5, 6))) for n in NAMES if states[n] == 'ok' and r.random() < 0.5}
    return states, lookalike, occluder, corners, lt, blur, tags

truth = {'standard': '../5s-standard.jpg', 'zones': '../5s-sample-zones.json', 'generator': 'tools/make-5s-tune.py',
         'note': 'TUNING set. Synthetic audit photos drawn by tools/make-5s-tune.py (random sampling of conditions, seed base 1000) '
                 'from the sample shadow board. Used only to tune engine thresholds; never used for reported test numbers. '
                 'Statuses: ok = the standard tool is home; missing = the standard tool is not in its zone '
                 '(a look-alike in the slot still counts as missing); misplaced = the standard tool is visible elsewhere in the photo.',
         'images': []}
for i in range(1, N + 1):
    states, la, occ, corners, lt, blur, tags = sample(i)
    title = f'sampled: {lt}, blur {blur}' + (f', look-alike {la}' if la else '') + (f', occluder {occ[0]}' if occ else '')
    img = scene(states, la, occ).filter(ImageFilter.GaussianBlur(blur))
    img = camera(img, corners, 1100 + i)
    a = light(np.asarray(img).astype(np.float32), lt, 1200 + i)
    fname = f'tune-{i:02d}.jpg'
    Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(out / fname, quality=72, optimize=True)
    zones = {n: states[n] for n in NAMES}
    truth['images'].append({'file': fname, 'title': title, 'tags': tags, 'lighting': lt, 'expected': zones,
                            'expectedScore': round(100 * sum(v == 'ok' for v in zones.values()) / len(zones))})
(out / 'ground-truth.json').write_text(json.dumps(truth, indent=2) + '\n')
sizes = [f.stat().st_size for f in sorted(out.glob('tune-*.jpg'))]
cnt = {}
for im in truth['images']:
    for v in im['expected'].values(): cnt[v] = cnt.get(v, 0) + 1
print(N, 'images', round(sum(sizes) / 1e6, 2), 'MB, max', max(sizes) // 1000, 'KB; zone classes', cnt)
