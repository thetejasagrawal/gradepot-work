"""Reads the HDR sources as they are, 16-bit and half-float, into plain number files for make.py.

    blender --background --python scripts/pictures/decode.py -- <folder for the numbers>

Blender is only used because its OpenImageIO reads PQ TIFF and OpenEXR files; nothing is converted here.
"""
import os
import sys

import numpy as np
import OpenImageIO as oiio

HERE = os.path.dirname(os.path.abspath(__file__))
RAW = os.path.abspath(os.path.join(HERE, "../../../phase0/torture_suite/raw"))
PLATES = os.path.abspath(os.path.join(HERE, "../../../phase0/cc0_plates/linear_exr"))
SHOTS = {
    RAW: ("T01_meridian_05063_1080p", "T09_meridian_noir_15189_1080p", "T03_sparks_06975_1080p", "T08_nocturne_05063_1080p", "T11_nocturne_15188_1080p"),
    PLATES: ("P12_cool_blue_studio", "P02_indoor_neon_studio"),
}

out = sys.argv[sys.argv.index("--") + 1]
os.makedirs(out, exist_ok=True)
for folder, name in ((folder, name) for folder, names in SHOTS.items() for name in names):
    path = next(os.path.join(folder, f) for f in sorted(os.listdir(folder)) if f.startswith(name) and f.endswith((".tif", ".tiff", ".exr")))
    a = oiio.ImageBuf(path).get_pixels(oiio.FLOAT)[..., :3]
    np.save(os.path.join(out, name + ".npy"), a.astype(np.float32))
    print(name, a.shape, float(a.min()), float(a.max()))
