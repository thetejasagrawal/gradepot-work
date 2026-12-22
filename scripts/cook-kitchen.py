"""What the bench on the .cook page needs (public/data/cook-*): for each of the five looks

    cook-plate-<look>.webp   the shot as scene light, before any step, packed so that 8 bits are enough
    cook-mask-<look>.webp    where the skin is (red) and where the background is (green), as the engine refined it
    cook-kitchen.json        the steps as the engine fitted them to this shot, and how far it moved the exposure first

The shots are developed by scripts/pictures/shots.py; every number comes out of the engine (../engine/py).
Run:  engine/py/.venv/bin/python web/scripts/cook-kitchen.py <folder with the decoded .npy sources> [look ...]
Packing: v = (x^1.18 / (x^1.18 + 0.88^1.18)) ^ (1 / 2.2) for each of the three channels, ACEScg. figures/cook/grade.js undoes it.
"""
import json
import sys
from pathlib import Path

sys.dont_write_bytecode = True
WEB = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(WEB / "scripts/pictures"))
import numpy as np  # noqa: E402
from PIL import Image  # noqa: E402
import shots  # noqa: E402
import grade  # noqa: E402
from engine.py import sight  # noqa: E402

shots.SOURCES = sys.argv[1]
OUT = WEB / "public/data"
PAIR = {"sodium": ("desk", "sodium-dusk-2383"), "golden": ("dancer", "golden-daylight-400"), "silver": ("driver", "silver-noir-enr"), "editorial": ("welder", "editorial-clean-portrait"), "emerald": ("tram", "neon-emerald-stylized")}
WIDE = 1600
TEST = Path(sys.argv[1]).parent.parent / "cook/kitchen"
TEST.mkdir(parents=True, exist_ok=True)

kept = []
refine = sight.refine_semantic_mask_zero_halo
def keep(*a, **k):
    r = refine(*a, **k)
    kept.append(r)
    return r
sight.refine_semantic_mask_zero_halo = keep

book = OUT / "cook-kitchen.json"
data = json.loads(book.read_text()) if book.exists() else {}
for look in sys.argv[2:] or PAIR:
    shot, slug = PAIR[look]
    kept.clear()
    cook = shots.recipe(slug)
    _, out, info = grade.grade(shot, cook, WIDE)
    x = np.maximum(info["ap1_after_stage0b"].numpy(), 0) ** 1.18
    v = (x / (x + 0.88 ** 1.18)) ** (1 / 2.2) * 255
    noise = np.random.default_rng(3).random(v.shape[:2])[..., None]
    Image.fromarray(np.clip(np.floor(v + noise), 0, 255).astype(np.uint8)).save(OUT / f"cook-plate-{look}.webp", quality=97 if look == "golden" else 91, method=6)
    row = {"w": v.shape[1], "h": v.shape[0], "ev": round(info["stage0b_report"]["applied_ev"], 3), "mired": round(info["stage0b_report"]["applied_mired"], 2), "slug": slug}
    if kept and any(n.get("mask_ref") for n in cook["graph"]["nodes"]):
        skin, ground = kept[0][0].numpy(), kept[1][0].numpy() + 0.15 * kept[1][1].numpy()
        m = np.stack([skin, ground, ground * 0], -1)
        Image.fromarray(np.clip(m * 255 + 0.5, 0, 255).astype(np.uint8)).resize((800, 450), Image.BOX).save(OUT / f"cook-mask-{look}.webp", quality=88, method=6)
        row["mask"] = 1
    row["nodes"] = [{"type": n["type"], "id": n["id"], "opacity": round(n["opacity"], 4), "blend": n.get("blend_mode", "normal"), "mask": n.get("mask_ref"), "params": n["params"]} for n in info["adapted_cook"]["graph"]["nodes"]]
    row["show"] = info["adapted_cook"]["pipeline"]["output_transform"]
    row["guard"] = info["adapted_cook"]["adaptation"]["gamut_guardrail"]
    data[look] = row
    # what the engine makes of it without grain, to hold the page's picture against (scripts/cook-check.mjs)
    for n in cook["graph"]["nodes"]:
        n["enabled"] = n["type"] != "spectral_grain"
    clean = grade.grade(shot, cook, WIDE)[1]
    Image.fromarray(np.clip(clean.numpy() * 255 + 0.5, 0, 255).astype(np.uint8)).save(TEST / f"{look}.png")
    print(look, shot, row["ev"], row["mired"], len(row["nodes"]), (OUT / f"cook-plate-{look}.webp").stat().st_size // 1024, "KB", flush=True)
def tidy(v):
    return round(v, 5) if isinstance(v, float) else {k: tidy(w) for k, w in v.items()} if isinstance(v, dict) else [tidy(w) for w in v] if isinstance(v, list) else v
book.write_text(json.dumps(tidy(data), separators=(",", ":")))
