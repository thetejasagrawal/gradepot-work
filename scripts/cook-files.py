"""The five files a look leaves as, for the five looks as they are on this site: real sizes in bytes, and how far
each file's color is from the recipe's own. The measuring is phase0/exp_g06_cook_vs_cube.py, unchanged: 1,000 colors,
CIEDE2000. Only the recipes are the site's (src/site/looks). Files are written to a folder that is given, not kept here.
Run:  engine/py/.venv/bin/python web/scripts/cook-files.py <a folder for the files>      writes public/data/cook-files.json
"""
import json
import sys
from pathlib import Path

sys.dont_write_bytecode = True
WEB = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(WEB / "scripts"))
import home_engine  # noqa: E402,F401  stands in for the two libraries that are not needed
from phase0 import exp_g06_cook_vs_cube as g06  # noqa: E402

out = Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
g06.PHASE0_DIR = g06.EXPORTS_DIR = out
LOOKS = {"sodium": "sodium-dusk-2383", "golden": "golden-daylight-400", "silver": "silver-noir-enr", "editorial": "editorial-clean-portrait", "emerald": "neon-emerald-stylized"}
files = {k: WEB / f"src/site/looks/{v}.cook" for k, v in LOOKS.items()}
report = g06.run_host_export_validation({f"{k}.cook": json.loads(p.read_text()) for k, p in files.items()})
page = {}
def count(v):
    """How many numbers a step holds: its settings and its strength"""
    return 0 if isinstance(v, (bool, str)) or v is None else sum(map(count, v.values())) if isinstance(v, dict) else sum(map(count, v)) if isinstance(v, list) else 1
for k, p in files.items():
    r = report["per_recipe"][f"{k}.cook"]
    page[k] = {"cook": {"bytes": p.stat().st_size, "steps": len(json.loads(p.read_text())["graph"]["nodes"]), "numbers": sum(count(n["params"]) + 1 for n in json.loads(p.read_text())["graph"]["nodes"])}, **{n: {"bytes": r[m]["bytes"], "mean": r[m]["mean_de2000"], "p95": r[m]["p95_de2000"], "max": r[m]["max_de2000"]} for n, m in (("dctl", "resolve_dctl"), ("xmp", "lrc_xmp"), ("clf", "ocio_clf"), ("cube", "cube"))}}
    print(k, page[k])
(WEB / "public/data/cook-files.json").write_text(json.dumps(page, separators=(",", ":")))
