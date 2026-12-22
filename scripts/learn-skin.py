"""The skin test of phase0 (exp_g04, part 2) once more, on the Sodium Dusk this site shows (src/site/looks): ten Monk
skin tones beside a dark wall through the whole engine, and how far each hue turns. Reads phase0 and engine, writes
nothing there. With --write the rows go into public/data/research-results.json, as `skin` (how far) and `turned` (how far
and which way: minus is redder, plus is yellower). Run it again whenever that recipe changes.

    PYTHONDONTWRITEBYTECODE=1 ../engine/py/.venv/bin/python scripts/learn-skin.py [--write] [recipe.cook]
"""
import copy, json, sys
from pathlib import Path
import torch

HERE = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(HERE.parent))
from engine.py import color_math as cm, pipeline  # noqa: E402

asked = [a for a in sys.argv[1:] if a != "--write"]
path = Path(asked[0]) if asked else HERE / "src/site/looks/sodium-dusk-2383.cook"
cook = json.loads(path.read_text())
display = json.dumps(cook).count("sRGB_100nit") > 0
for n in cook["graph"]["nodes"]:
    if n["type"] == "spectral_grain":
        n["enabled"] = False
tones = cm.mst_srgb_tensor()
wall = cm.ap1_to_ap0(torch.tensor([0.045] * 3))
out = []
for i in range(10):
    lin = cm.srgb_to_linear(tones[i])
    hue = float(cm.oklab_to_oklch(cm.linear_srgb_to_oklab(lin.unsqueeze(0)))[0, 2])
    frame = torch.zeros((24, 24, 3)); frame[:, :12] = cm.rec709_to_ap0(lin); frame[:, 12:] = wall
    skin = torch.zeros((24, 24)); skin[:, :12] = 1
    with torch.no_grad():
        g = pipeline.eval_cook(frame, copy.deepcopy(cook), input_space="ACES2065-1", masks={"mask_skin": skin, "mask_background": 1 - skin},
                               apply_stage0b=False, apply_solver=True, refine_masks=False)
    row = []
    for back in (lambda v: cm.bt1886_to_linear(v, 2.4), cm.srgb_to_linear):
        lab = cm.linear_srgb_to_oklab(back(g[:, :12].reshape(-1, 3)))
        d = float(cm.oklab_to_oklch(lab)[:, 2].mean()) - hue
        row.append(round((d + 180) % 360 - 180, 3))
    out.append({"tone": i + 1, "bt1886": row[0], "srgb": row[1], "shown": [round(float(v), 4) for v in g[:, :12].reshape(-1, 3).mean(0)]})
print(path, "sRGB" if display else "BT.1886")
for o in out: print(o)
if "--write" in sys.argv:
    file = HERE / "public/data/research-results.json"
    data = json.loads(file.read_text())
    data["turned"] = [o["srgb" if display else "bt1886"] for o in out]
    data["skin"] = [abs(v) for v in data["turned"]]
    file.write_text(json.dumps(data, separators=(",", ":")))
    print("wrote", data["turned"])
