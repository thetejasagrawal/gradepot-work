"""Runs the real engine (engine/py) at full quality on a developed shot: every step, halation, grain and masks.

    grade(shot, recipe, wide)   -> as shot, graded, and what the engine measured
    steps(shot, recipe, wide)   -> the seven pictures after 0 to 6 steps
"""
import copy
import sys

sys.dont_write_bytecode = True
import shots  # noqa: E402
from engine.py import color_math as cm, drt, pipeline  # noqa: E402

STEPS = ["primary_exposure_balance", "film_negative_print", "tone_curve", "tetrahedral_warp", "subtractive_saturation", "split_tone"]
LATER = ("optical_halation", "optical_bloom_diffusion", "spectral_grain", "gate_weave_vignette", "semantic_layer")


def run(ap0, cook, masks, **how):
    return pipeline.eval_cook(ap0, cook, input_space="ACES2065-1", masks=masks, return_intermediates=True, **how)


def grade(name, cook, wide=1280, frame=None):
    ap0 = shots.scene(name, wide) if frame is None else frame
    out, info = run(ap0, cook, shots.masks(name, ap0.shape[1], ap0.shape[0]))
    return shots.as_shot(ap0), out, info


def steps(name, cook, wide=1280):
    ap0 = shots.scene(name, wide)
    m = shots.masks(name, ap0.shape[1], ap0.shape[0])
    plain = copy.deepcopy(cook)
    for n in plain["graph"]["nodes"]:
        if n["type"] in LATER:
            n["enabled"] = False
    _, info = run(ap0, plain, m)
    show = cook["pipeline"]["output_transform"]
    gg = cook["adaptation"]["gamut_guardrail"]

    def seen(x):
        return drt.apply_output_transform(drt.apply_gamut_guardrail_ap1(x, method=gg["method"], threshold_pct=gg["threshold_pct"], limit_pct=gg["limit_pct"], power_p=gg["power_p"]), show)
    ids = {n["type"]: n["id"] for n in plain["graph"]["nodes"]}
    pictures = [seen(cm.ap0_to_ap1(ap0))] + [seen(info["node_snapshots"][ids[t]]) for t in STEPS[:5]]
    full, info = run(ap0, cook, m)
    return pictures + [full], info
