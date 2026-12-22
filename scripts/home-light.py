"""One shot at 25 exposures, through a fixed table and through the .cook it was made from.
Writes public/data/home-light.json (the two lines, and the other measured numbers on the home page)
and public/data/home-light-{table,cook}.webp (13 pictures each, 3 stops under to 3 over, one above the other;
-480 is the same at half size, for phones).

    "../../15-svg-model/.venv/bin/python" scripts/home-light.py <folder of numbers from scripts/pictures/decode.py>

The shot is the dancer of scripts/pictures/shots.py (Nocturne, Netflix Open Content, CC BY 4.0), read from its HDR source
to scene light, with the look it has on the site, Golden Daylight. For each exposure its light is multiplied by 2^stops
and recorded as 10-bit ARRI LogC3, as a camera would. Then:
  table   the look baked to a 33-point .cube by the real exporter, given the right camera transform
  cook    the look through the real engine, with its scene balance and solver on
What is measured is the OKLab lightness of the middle (median) of the whole picture, 0 black to 1 white.

How much the .cook takes back depends on the shot: `--all` prints it for all five shots of the site. The engine never
brightens a shot so far that its brightest parts are lost, so one with a window or a lamp in it stays dark at the dark
end (the detective), and it leaves a night shot alone at the bright end (the tram, the driver).
"""
import json, sys
import numpy as np, torch
from PIL import Image
sys.dont_write_bytecode = True
from home_engine import HERE, ROOT, apply_cube_tetrahedral, cm, export_cube, parse_cube, pipeline, small, uc
sys.path.insert(0, str(HERE / 'scripts/pictures'))
import shots

shots.SOURCES = sys.argv[1]
SHOT, LOOK = 'dancer', 'golden-daylight-400'
to_camera = torch.linalg.inv(torch.tensor(np.array(cm.M_AWG3_TO_AP0_NP), dtype=torch.float32))

def through(look):
    recipe = shots.recipe(look)
    table, _ = parse_cube(export_cube(recipe, size=33, input_space='ACEScct'))
    def both(ap0, stops):
        log = torch.round(uc.encode_arri_logc3(((ap0 * 2.0 ** stops) @ to_camera.T).clamp(min=0)).clamp(0, 1) * 1023) / 1023
        seen, _ = uc.decode_to_ap0(log, 'ARRI_LogC3_AWG3')
        fixed = apply_cube_tetrahedral(cm.linear_to_acescct(cm.ap0_to_ap1(seen)), table)
        cook, info = pipeline.eval_cook(log, recipe, input_space='ARRI_LogC3_AWG3', return_intermediates=True)
        return fixed.clamp(0, 1), cook.clamp(0, 1), info['stage0b_report']['applied_ev']
    return both

def middle(picture):
    return float(cm.linear_srgb_to_oklab(cm.srgb_to_linear(picture))[..., 0].median())

def measure(shot, look, every):
    lines, light, both = {'stops': [], 'table': [], 'cook': [], 'moved': []}, shots.scene(shot, 480), through(look)
    for i in range(round(6 / every) + 1):
        stops = -3 + i * every
        a, b, moved = both(light, stops)
        for k, v in zip(lines, (stops, middle(a), middle(b), moved)): lines[k].append(round(v, 4))
    return lines

if '--all' in sys.argv:
    for shot, look in (('desk', 'sodium-dusk-2383'), ('dancer', 'golden-daylight-400'), ('driver', 'silver-noir-enr'), ('welder', 'editorial-clean-portrait'), ('tram', 'neon-emerald-stylized')):
        l = measure(shot, look, 1)
        print(f"{shot:7} table {l['table'][0]:.2f} to {l['table'][-1]:.2f}   cook {l['cook'][0]:.2f} to {l['cook'][-1]:.2f}   stops moved {l['moved']}")
    sys.exit()

lines = measure(SHOT, LOOK, 0.25)
print(lines)

SIZES = {'': (960, 540), '-480': (480, 270)}       # twice as sharp as the page shows them, on a desk and on a phone
strips, work, both = {k + s: [] for k in ('table', 'cook') for s in SIZES}, shots.scene(SHOT, 1920), through(LOOK)
for i in range(13):
    a, b, _ = both(work, -3 + i * 0.5)
    for k, p in (('table', a), ('cook', b)):
        for s, (w, h) in SIZES.items(): strips[k + s].append((small(p, h, w).clamp(0, 1).numpy() * 255).round().astype('uint8'))
for k, list_ in strips.items():
    out = HERE / f'public/data/home-light-{k}.webp'
    Image.fromarray(np.concatenate(list_, 0)).save(out, quality=82, method=6)
    print(out.name, out.stat().st_size)

# The color error of 20 looks worked out again from 1 frame and from 15 scenes (gate G0.2, CIEDE2000, median of 49 colors)
g = json.loads((ROOT / 'phase0/reports/g02_identifiability.json').read_text())
falls = [[f['K1']['median_de2000'], f['K15']['median_de2000']] for f in g['films']]
s = g['summary']
json.dump({**lines, 'falls': falls, 'fallsMiddle': [s['K1_median_de2000'], s['K15_median_de2000']],
           'blind': {'cook': 14, 'close': 5, 'table': 1}}, open(HERE / 'public/data/home-light.json', 'w'), separators=(',', ':'))
