"""What each step of Sodium Dusk does, for the drawings over the picture on the home page.
Reads src/site/looks/sodium-dusk-2383.cook and the seven pictures in src/site/pictures.js (STEPS).
Writes public/data/home-recipe.json.

    "../../15-svg-model/.venv/bin/python" scripts/home-recipe.py

Every drawing is three lines of POINTS points, before and after its step, in a box 0 to 1 across and up:
  exposure     how much of the picture is at each brightness, in red, green and blue (square root of the count),
               from the real pictures before and after
  film print   the color of his face from dark to bright: its red, green and blue, stops in (across) against stops
               out (up), LOW to HIGH, by this step alone
  tone         the same for a grey, through film print and then tone
  hue          the color circle: 72 colors of one lightness and strength, before and after this step alone. The middle is gray,
               the box is 0.30 of OKLab wide, and 24 of the colors are points of light ("wheel": from, to, and both colors)
  density      how strong a color is (across, 0 to 0.16 in OKLab) against how much deeper this step makes it (up, enlarged:
               the most is under one percent of lightness), for blue, red and yellow
  split tone   the two colors this step's line in the file pulls the shadows and the lights toward, on the same circle, from
               gray in the middle. Directions and their two strengths are the file's; the distance is enlarged, so that the
               stronger reaches four fifths of the way to the ring. (What a gray in the shadows really moves is much less
               than what one in the lights moves: the engine holds deep blacks back.)
Places are points in the picture, as shares of its width and height, with their real color before and after.
"""
import json, math
import numpy as np, torch
from PIL import Image
from home_engine import HERE, LOOK, cm, nodes

POINTS = 73
PLACES = [  # exposure, film print, tone, hue, density, split tone (its shadow, and its light)
    [[0.20, 0.60]], [[0.634, 0.27]], [[0.325, 0.505]], [], [[0.634, 0.27]], [[0.42, 0.78], [0.535, 0.60]],
]
look = json.loads(LOOK.read_text())
node = {n['type']: n for n in look['graph']['nodes']}
def step(name, x): return nodes.apply_node(x, node[name], context={}, point_color_only=True)

files = [f'/pictures/recipe-{k}.webp' for k in range(7)]      # STEPS in src/site/pictures.js
pictures = [np.asarray(Image.open(HERE / ('public' + f)).convert('RGB').resize((960, 540), Image.LANCZOS), dtype=np.float32) / 255 for f in files]

def place(k, u, v):
    y, x = int(v * 540), int(u * 960)
    return [round(float(c), 4) for c in pictures[k][y - 4:y + 5, x - 4:x + 5].reshape(-1, 3).mean(0)]
places = [[{'u': u, 'v': v, 'from': place(k, u, v), 'to': place(k + 1, u, v)} for u, v in ps] for k, ps in enumerate(PLACES)]

def tidy(lines): return [[[round(float(a), 4), round(float(b), 4)] for a, b in l] for l in lines]
def counts(p):
    out = []
    for c in range(3):
        h, _ = np.histogram(p[..., c], bins=POINTS, range=(0, 1))
        h = np.convolve(np.pad(h.astype(float), 4, mode='edge'), np.array([1, 2, 3, 4, 5, 4, 3, 2, 1]) / 25, 'valid')
        out.append(np.sqrt(h / h.sum()))
    return np.array(out)
before, after = counts(pictures[0]), counts(pictures[1])
top = max(before.max(), after.max())
across = np.linspace(0, 1, POINTS)
draw = {'exposure': [tidy([zip(across, l / top) for l in h]) for h in (before, after)]}

# In stops from middle grey: a skin tone through film print, and a grey through film print and then tone
LOW, HIGH = -6.0, 4.0
stops = torch.linspace(LOW, HIGH, POINTS)
grey = (0.18 * 2 ** stops)[:, None].expand(-1, 3)
box = lambda s: (s - LOW) / (HIGH - LOW)
out = lambda x: box(torch.log2(x.clamp(min=1e-6) / 0.18)).numpy()
printed = step('film_negative_print', grey)
toned = step('tone_curve', printed)
face = cm.srgb_to_linear(torch.tensor(places[1][0]['from'], dtype=torch.float32))
face = face / (0.18 * 2 ** ((face * torch.tensor([0.2126, 0.7152, 0.0722])).sum() / 0.18).log2())
skin = grey * face[None]
each = lambda x: tidy([zip(across, out(x)[:, c]) for c in range(3)])
draw['print'] = [each(skin), each(step('film_negative_print', skin))]
draw['tone'] = [each(printed), each(toned)]

# The color circle
def lab(x): return cm.ap1_to_oklab(x.clamp(min=0))
def ap1(l): return cm.oklab_to_ap1(torch.tensor(l, dtype=torch.float32)).clamp(min=0)
def warped(count, strength=0.12, light=0.72):
    turn = np.linspace(0, 2 * np.pi, count + 1)
    x = ap1(np.stack([np.full(count + 1, light), strength * np.cos(turn), strength * np.sin(turn)], -1))
    return lab(x).numpy(), lab(step('tetrahedral_warp', x)).numpy()
circle = lambda v: v[:, 1:] / 0.30 + 0.5
draw['hue'] = [tidy([circle(v)] * 3) for v in warped(POINTS - 1)]
seen = lambda v: cm.linear_to_srgb(cm.oklab_to_linear_srgb(torch.tensor(v)).clamp(0, 1)).numpy()
wheel = [[[round(float(n), 4) for n in part] for part in row] for row in list(zip(*(f(v) for f in (circle, seen) for v in warped(24))))[:24]]

# Deeper where it is stronger
fall = []
ramp = np.linspace(0, 0.12, POINTS)               # as strong as all three stay inside what a screen can show
for hue in (264, 29, 80):
    a = math.radians(hue)
    x = cm.oklab_to_ap1(torch.tensor(np.stack([np.full(POINTS, 0.6), ramp * math.cos(a), ramp * math.sin(a)], -1), dtype=torch.float32))
    p = node['subtractive_saturation']['params']
    v = cm.oklab_to_oklch(cm.ap1_to_oklab(nodes.node_subtractive_saturation(x, p))).numpy()
    fall.append((v[:, 1], 0.6 - v[:, 0]))
deepest = max(d.max() for _, d in fall)
draw['density'] = [tidy([zip(ramp / 0.16, np.zeros(POINTS)) for _ in fall]), tidy([zip(c / 0.16, d / deepest) for c, d in fall])]

# Two colors pulled apart: from the shadows' color through gray to the lights' color
at = {k: node['split_tone']['params'][k] for k in ('shadow_hue_oklch_deg', 'shadow_chroma', 'highlight_hue_oklch_deg', 'highlight_chroma')}
two = [at['shadow_hue_oklch_deg'], at['highlight_hue_oklch_deg']]
size = max(at['shadow_chroma'], at['highlight_chroma']) / (0.8 * 0.4)
ends = [[c / size * math.cos(math.radians(h)), c / size * math.sin(math.radians(h))] for h, c in zip(two, (at['shadow_chroma'], at['highlight_chroma']))]
along = np.linspace(-1, 1, POINTS)
apart = [[0.5 + abs(v) * ends[int(v > 0)][0], 0.5 + abs(v) * ends[int(v > 0)][1]] for v in along]
draw['split'] = [tidy([[[0.5, 0.5]] * POINTS] * 3), tidy([apart] * 3)]

(HERE / 'public/data/home-recipe.json').write_text(json.dumps({'draw': draw, 'places': places, 'stops': [LOW, HIGH], 'two': two, 'wheel': wheel}, separators=(',', ':')))
print((HERE / 'public/data/home-recipe.json').stat().st_size, 'bytes')
for k, p in zip(draw, places): print(k, p)
print('ends of split', apart[0], apart[-1], 'deepest', deepest)
print('exposure', node['primary_exposure_balance']['params'], 'knee', node['tone_curve']['params'].get('shoulder_knee_ev'), 'sat', node['subtractive_saturation']['params']['global_sat'])
print('split', node['split_tone']['params'])
