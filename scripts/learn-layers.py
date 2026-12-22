"""Bakes the exploded drawing on the Research page: one chart of colors after each of Sodium Dusk's ten steps, by the
real engine at full quality (halation, grain and both masks too), and how far each step moves the chart.

    PYTHONDONTWRITEBYTECODE=1 ../engine/py/.venv/bin/python scripts/learn-layers.py      (from web/)

Out:  public/data/research-layers.webp        eleven charts, one under the other: as shot, then after each step
      public/data/research-layers-small.webp  the same at half size, for phones
      public/data/research-layers.json        the average move of each step, in Delta E 2000

The chart is 20 colors wide and 12 rows tall: ten round lamps, each far brighter than white, in the dark; seven rows of
hue from light to dark; the ten skin tones of the Monk scale; and a row of grays. The recipe's settings are used as they are written:
nothing is adapted to the chart.
"""
import json
import math

import numpy as np
import torch
from PIL import Image

from home_engine import HERE, LOOK, cm, pipeline
from engine.py import drt

WIDE, TALL, CELL, GAP, ROUND = 20, 12, 40, 5, 5
OUT = HERE / "public/data"


def hue(i, light):
    """The strongest color of one hue that a screen can show at this lightness, a little eased"""
    a = 2 * math.pi * i / WIDE + 0.35
    best = torch.zeros(3)
    for c in np.linspace(0, 0.34, 120):
        rgb = cm.oklab_to_linear_srgb(torch.tensor([light, c * math.cos(a), c * math.sin(a)], dtype=torch.float32))
        if rgb.min() < 0 or rgb.max() > 1:
            break
        best = cm.oklab_to_linear_srgb(torch.tensor([light, 0.86 * c * math.cos(a), 0.86 * c * math.sin(a)], dtype=torch.float32))
    return best


DARK = torch.zeros(3)
rows = [[DARK] * WIDE] * 2
rows += [[hue(i, light) for i in range(WIDE)] for light in np.linspace(0.90, 0.28, 7)]
monk = cm.mst_srgb_tensor()
rows += [[cm.srgb_to_linear(monk[i // 2]) for i in range(WIDE)]] * 2
rows += [[torch.full((3,), float(0.02 * 50 ** (i / (WIDE - 1)))) for i in range(WIDE)]]

# one rounded patch with a little room round it, soft at its edge
y, x = torch.meshgrid(torch.arange(CELL) + 0.5 - CELL / 2, torch.arange(CELL) + 0.5 - CELL / 2, indexing="ij")
half = (CELL - GAP) / 2 - ROUND
far = torch.sqrt(torch.clamp(x.abs() - half, min=0) ** 2 + torch.clamp(y.abs() - half, min=0) ** 2)
patch = torch.clamp(ROUND + 0.5 - far, 0, 1)
frame = torch.zeros((TALL * CELL, WIDE * CELL, 3))
skin = torch.zeros((TALL * CELL, WIDE * CELL))
for r, row in enumerate(rows):
    for i, color in enumerate(row):
        at = (slice(r * CELL, (r + 1) * CELL), slice(i * CELL, (i + 1) * CELL))
        frame[at] = patch[..., None] * color
        if r in (9, 10):
            skin[at] = 1
# the lamps: round, in the two dark rows at the top
Y, X = torch.meshgrid(torch.arange(2 * CELL) + 0.5, torch.arange(WIDE * CELL) + 0.5, indexing="ij")
for i in range(WIDE // 2):
    d = torch.sqrt((X - (2 * i + 1) * CELL) ** 2 + (Y - CELL) ** 2)
    frame[: 2 * CELL] += torch.clamp(CELL * 0.36 + 0.5 - d, 0, 1)[..., None] * hue(2 * i, 0.82) * 5

cook = json.loads(LOOK.read_text())
with torch.no_grad():
    ap0 = cm.rec709_to_ap0(frame)
    _, info = pipeline.eval_cook(ap0, cook, input_space="ACES2065-1", masks={"mask_skin": skin, "mask_background": 1 - skin},
                                 apply_stage0b=False, apply_solver=False, refine_masks=False, return_intermediates=True)
    guard = cook["adaptation"]["gamut_guardrail"]

    def seen(v):
        v = drt.apply_gamut_guardrail_ap1(v, method=guard["method"], threshold_pct=guard["threshold_pct"], limit_pct=guard["limit_pct"], power_p=guard["power_p"])
        return drt.apply_output_transform(v, cook["pipeline"]["output_transform"]).clamp(0, 1)
    charts = [seen(cm.ap0_to_ap1(ap0))] + [seen(info["node_snapshots"][n["id"]]) for n in cook["graph"]["nodes"]]

# how far a step moves the chart: every pixel that lies inside a patch, before and after
inside = patch.repeat(TALL, WIDE) > 0.99
inside[: 2 * CELL] = frame[: 2 * CELL].amax(-1) > 1
moves = [float(cm.delta_e2000_srgb(a[inside], b[inside]).mean()) for a, b in zip(charts, charts[1:])]
only = [float(cm.delta_e2000_srgb(a[inside & (skin > 0)], b[inside & (skin > 0)]).mean()) for a, b in zip(charts, charts[1:])]
for n, m, s in zip(cook["graph"]["nodes"], moves, only):
    print(f"{n['type']:28} {m:6.2f}  on skin {s:6.2f}")
whole = float(cm.delta_e2000_srgb(charts[0][inside], charts[-1][inside]).mean())
print("first to last", round(whole, 2))
(OUT / "research-layers.json").write_text(json.dumps({"wide": WIDE, "tall": TALL, "steps": [n["type"] for n in cook["graph"]["nodes"]], "moves": [round(m, 2) for m in moves], "whole": round(whole, 2)}, separators=(",", ":")))
sheet = Image.fromarray((np.concatenate([c.numpy() for c in charts]) * 255 + 0.5).astype("uint8"))
sheet.save(OUT / "research-layers.webp", quality=74, method=6)
sheet.resize((sheet.width // 2, sheet.height // 2), Image.LANCZOS).save(OUT / "research-layers-small.webp", quality=72, method=6)
