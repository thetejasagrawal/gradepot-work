"""Bakes what the Research page draws, from the project's own results. Numbers only: no titles, no stills.
Run:  ../engine/py/.venv/bin/python scripts/learn-research.py      (from web/)
Out:  public/data/research-films.json    122 films: year, warmth, brightness, palette in OKLab
      public/data/research-results.json  the tests in ../phase0/reports, and the brightness across a hair edge
"""
import copy, glob, json, sys
from pathlib import Path

WEB = Path(__file__).resolve().parents[1]
ROOT = WEB.parent
OUT = WEB / 'public' / 'data'
REPORTS = ROOT / 'phase0' / 'reports'
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / 'phase0'))
read = lambda n: json.loads((REPORTS / f'{n}.json').read_text())

# ---- Films -------------------------------------------------------------------------------
films, stills = [], 0
for f in sorted(glob.glob(str(ROOT / 'phase0/.private_filmgrab_125/*/telemetry.json'))):
    d = json.load(open(f)); s = d['summary']
    if not d['year']:
        continue
    stills += d['stillCount']
    pal = sorted(s['filmPalette'], key=lambda p: p['oklab'][0])
    films.append([d['year'], round(s['meanWarmCoolBalance'], 3), round(s['medianLuma'], 3), round(s['meanChroma'], 4),
                  [[round(v, 3) for v in p['oklab']] + [round(p['coverage'], 3)] for p in pal]])
films.sort(key=lambda f: (f[0], f[1]))
(OUT / 'research-films.json').write_text(json.dumps({'stills': stills, 'films': films}, separators=(',', ':')))
print(len(films), 'films', stills, 'stills')

# ---- One frame against many --------------------------------------------------------------
g02, g03, g04, g06 = read('g02_identifiability'), read('g03_sunset'), read('g04_matting_flicker'), read('g06_cook_vs_cube')
looks = [[round(f[k]['median_de2000'], 2) for k in ('K1', 'K15', 'K35')] + [round(f[k]['wall_leak_pct'], 1) for k in ('K1', 'K15', 'K35')] for f in g02['films']]

# ---- Skin: the ten Monk tones, before and after Sodium Dusk -----------------------------
# the skin test is run again on the look as the site has it now: scripts/learn-skin.py --write, after this one
had = json.loads((OUT / 'research-results.json').read_text()) if (OUT / 'research-results.json').exists() else {}

# ---- By our own measure: how far ahead the .cook was on each of the 20 pictures ---------
own = [[x['winner'], round(x['cook_advantage_margin'], 3)] for x in g06['primary_showdown']]

# ---- Hair: the same test as G0.4, reading brightness by distance from the edge of the hair
import torch, torch.nn.functional as F
import exp_g04_matting_and_flicker as t
from engine.py import color_math as cm, pipeline, sight
sodium = json.loads((ROOT / 'phase0/recipes/sodium-dusk-2383.cook').read_text())
srgb, coarse = t.make_synthetic_backlit_curly_hair_plate(384, 384)
fine, _ = sight.refine_semantic_mask_zero_halo(cm.rec709_to_ap1(cm.srgb_to_linear(srgb)), coarse, radius_at_4k=16, eps=1e-3, color_spill_sigma_oklab=0.085, rim_wrap_px_at_4k=6.0)
play = copy.deepcopy(sodium)
for n in play['graph']['nodes']:
    if n['id'] == 'node_bg_atmosphere':
        n['params'].update(exposure_ev=-0.70, oklch_hue_shift_deg=-25.0, temp_mired=-28.0); n['opacity'] = 1.0
    if n['type'] == 'spectral_grain':
        n['enabled'] = False
with torch.no_grad():
    pics = [srgb] + [pipeline.eval_cook(srgb, play, input_space='sRGB_Display_Inverse_EOTF', masks={'mask_background': 1.0 - m}, apply_stage0b=False, apply_solver=False, refine_masks=False) for m in (coarse, fine)]
# distance outward from the true edge, one pixel at a time (the test's own square dilation)
H = 384
ys, xs = torch.linspace(-1, 1, H).view(H, 1), torch.linspace(-1, 1, H).view(1, H)
a, r = torch.atan2(ys - 0.05, xs), torch.sqrt(xs ** 2 + (ys - 0.05) ** 2)
hair = torch.maximum((r < 0.42 + 0.055 * torch.sin(18 * a) + 0.025 * torch.cos(37 * a)).float(), ((ys > 0.38) & (xs.abs() < 0.68)).float().expand(H, H))
grow = lambda k: F.max_pool2d(hair[None, None], 2 * k + 1, 1, k)[0, 0] > 0.5
above = (ys < 0.2).expand(H, H)          # the hair, not the shoulders
edge = []
for k in range(1, 17):
    ring = grow(k) & ~grow(k - 1) & above
    edge.append([round(float(p[ring].mean()), 4) for p in pics])
print('hair', edge)
hair_ = g04['hair_matting']['curly_hair_backlit_200pct']
c = g03['cases']
(OUT / 'research-results.json').write_text(json.dumps({
    'looks': looks,
    'medians': [g02['summary'][f'K{k}_median_de2000'] for k in (1, 15, 35)],
    'leak': [g02['summary'][f'K{k}_median_wall_leak_pct'] for k in (1, 15, 35)],
    'skin': had.get('skin'),
    'turned': had.get('turned'),
    'own': own,
    'edge': edge,
    'halo': [hair_['naive_coarse_mask_halo_luma_err'], hair_['zero_halo_guided_oklab_luma_err']],
    'light': {
        'sunset': [c['T07_golden_sunset']['bimodality_mired'], c['T07_golden_sunset']['applied_mired']],
        'dusk': [c['T08_blue_hour_twilight']['bimodality_mired'], c['T08_blue_hour_twilight']['applied_mired']],
        'cast': [c['T07b_unimodal_bad_wb_rescue']['applied_mired'], c['T07b_unimodal_bad_wb_rescue']['residual_mired_err']],
        'night': c['T09_low_key_noir']['applied_ev'],
        'dark': [c['T10_slog3_minus2ev_rescue'][k] for k in ('input_key_ev', 'rescued_key_ev', 'target_key_ev')],
    },
}, separators=(',', ':')))
