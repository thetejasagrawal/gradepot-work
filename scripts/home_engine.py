"""The real Python engine (../engine/py), ready to use from a script here."""
import sys, types
from pathlib import Path
import numpy as np, torch

HERE = Path(__file__).resolve().parents[1]
ROOT = HERE.parent
sys.path.insert(0, str(ROOT))
torch.set_num_threads(4)
# Libraries the engine imports but these scripts never use (mixing two looks, checking a file against the schema)
for name, has in {'scipy': [], 'scipy.linalg': ['expm', 'logm'], 'scipy.optimize': ['linear_sum_assignment'], 'jsonschema': ['Draft202012Validator', 'FormatChecker']}.items():
    try:
        __import__(name)
    except ImportError:
        m = types.ModuleType(name)
        m.__path__ = []
        for h in has: setattr(m, h, object)
        sys.modules[name] = m
from engine.py import color_math as cm, nodes, pipeline, uniconvert_t1 as uc
from engine.export import apply_cube_tetrahedral, export_cube, parse_cube

LOOK = HERE / 'src/site/looks/sodium-dusk-2383.cook'

def small(t, h, w):
    return torch.nn.functional.interpolate(t.permute(2, 0, 1)[None], size=(h, w), mode='bilinear', antialias=True, align_corners=False)[0].permute(1, 2, 0)
