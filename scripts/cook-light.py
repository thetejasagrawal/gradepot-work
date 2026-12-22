"""One shot at different exposures, for "It fits itself to the shot" on the .cook page.

The same frame is made darker and brighter by us, 3 stops down to 3 stops up in half stops, and each one is graded
twice by the real engine: with the look's fixed .cube (33 points a side, read the way an editor reads it), and with
the .cook, which looks at the frame first. Three of the thirteen are kept as pictures; the brightness of all of them
is kept as numbers (the mean of the picture, 0 black to 1 white, as shown on a screen).
Run:  engine/py/.venv/bin/python web/scripts/cook-light.py <folder with the .npy sources> <shot> <look file> [out folder] [width]
"""
import json
import sys
from pathlib import Path

sys.dont_write_bytecode = True
WEB = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(WEB / "scripts/pictures"))
sys.path.insert(0, str(WEB / "scripts"))
import home_engine  # noqa: E402,F401
import numpy as np  # noqa: E402
import torch  # noqa: E402
from PIL import Image  # noqa: E402
import shots  # noqa: E402
from engine.export import apply_cube_tetrahedral, export_cube, parse_cube  # noqa: E402
from engine.py import color_math as cm, pipeline  # noqa: E402

shots.SOURCES, shot, slug = sys.argv[1:4]
OUT = Path(sys.argv[4]) if len(sys.argv) > 4 else WEB / "public/data"
WIDE = int(sys.argv[5]) if len(sys.argv) > 5 else 1200
KEEP = {-2.5: 0, 0.0: 1, 2.5: 2}
EVS = [-3 + i / 2 for i in range(13)]
cook = shots.recipe(slug)
lut, _ = parse_cube(export_cube(cook, size=33, input_space="ACEScct"))
ap0 = shots.scene(shot, WIDE)
H, W = ap0.shape[:2]
masks = shots.masks(shot, W, H)
luma = lambda t: float((t * torch.tensor([0.2126, 0.7152, 0.0722])).sum(-1).mean())
light = {"table": [], "cook": [], "moved": []}
for i, ev in enumerate(EVS):
    x = ap0 * 2.0 ** ev
    fixed = apply_cube_tetrahedral(cm.linear_to_acescct(cm.ap0_to_ap1(x)).reshape(-1, 3), lut).reshape(H, W, 3)
    fitted, info = pipeline.eval_cook(x, cook, input_space="ACES2065-1", masks=masks, return_intermediates=True)
    for k, t in (("table", fixed), ("cook", fitted)):
        if ev in KEEP:
            shots.save(t, OUT / f"cook-light-{k}-{KEEP[ev]}.webp", 84)
        light[k].append(round(luma(t), 4))
    light["moved"].append(round(info["stage0b_report"]["applied_ev"], 3))
(OUT / "cook-light.json").write_text(json.dumps({"shot": shot, "look": slug, "stops": EVS, **light}, separators=(",", ":")))
print(shot, slug, light)
