"""The shots: where each comes from, how it is developed to a neutral picture, and its hand-drawn masks.

A source is decoded to scene light (ACES2065-1), set to a natural exposure, enlarged a little with Lanczos
and lightly sharpened. Nothing is painted, invented or removed. grade.py then runs the real engine on it.
"""
import json
import math
import sys
from pathlib import Path

import numpy as np
import torch
from PIL import Image, ImageDraw, ImageFilter

WEB = Path(__file__).resolve().parents[2]
ROOT = WEB.parent
sys.path.insert(0, str(ROOT))
from engine.py import color_math as cm, pipeline  # noqa: E402

PLATES = ROOT / "phase0/cc0_plates"
LOOKS = WEB / "src/site/looks"

# ev: exposure in stops. wb: warmer (+) or cooler (-) in mired. Points of masks are shares of the picture.
SHOTS = {
    "desk": dict(file="T01_meridian_05063_1080p", kind="p3pq", ev=1.65, gray=(.41, .45, .46, .85, .7), soft=0.88, credit="Meridian",
        skin=[[(.601,.205),(.612,.165),(.632,.135),(.660,.125),(.690,.140),(.708,.180),(.716,.230),(.727,.262),(.722,.300),(.711,.315),(.704,.355),(.703,.400),(.682,.462),(.668,.468),(.632,.405),(.617,.355),(.609,.318),(.602,.265)]],
        person=[[(.594,.15),(.62,.09),(.66,.08),(.70,.10),(.726,.15),(.730,.27),(.722,.40),(.78,.47),(.84,.53),(.88,.68),(.94,.88),(.93,.93),(.47,.94),(.485,.74),(.52,.56),(.57,.48),(.625,.42),(.60,.33)]]),
    "driver": dict(file="T09_meridian_noir_15189_1080p", kind="p3pq", ev=3.3, soft=0.9, credit="Meridian",
        skin=[[(.522,.12),(.545,.07),(.60,.05),(.67,.06),(.70,.10),(.712,.20),(.710,.32),(.700,.42),(.682,.50),(.650,.575),(.615,.595),(.575,.56),(.540,.47),(.525,.36),(.505,.29),(.508,.235),(.520,.23)]],
        person=[[(.50,.10),(.53,.0),(.70,.0),(.73,.12),(.72,.35),(.695,.47),(.78,.55),(.88,.60),(.93,.80),(.98,1.),(.14,1.),(.30,.85),(.35,.55),(.45,.52),(.53,.43),(.50,.28)]]),
    "welder": dict(file="T03_sparks_06975_1080p", kind="ap0", ev=-0.1, lift=2.2, soft=0.84, credit="Sparks"),
    "dancer": dict(file="T08_nocturne_05063_1080p", kind="p3pq", ev=-0.9, gray=(.18, .10, .27, .55, .42), credit="Nocturne"),
    "tram": dict(file="T11_nocturne_15188_1080p", kind="p3pq", ev=1.9, soft=0.86, gray=(.50, .76, .62, .785, .75), quiet=3.2, sharp=0.12, credit="Nocturne"),
    # for the About page: two rooms of light, from Poly Haven
    "studio": dict(file="P12_cool_blue_studio", kind="plate", ev=-0.9, credit="Poly Haven"),
    "neon": dict(file="P02_indoor_neon_studio", kind="plate", ev=-1.0, credit="Poly Haven"),
}
SOURCES = None  # folder of .npy files made by decode.py


def pq(v):
    m1, m2, c1, c2, c3 = 2610 / 16384, 2523 / 32, 3424 / 4096, 2413 / 128, 2392 / 128
    p = np.clip(v, 0, 1) ** (1 / m2)
    return 10000 * (np.maximum(p - c1, 0) / (c2 - c3 * p)) ** (1 / m1)


def to_log(x):   # an even space for resampling and sharpening: no ringing round a lamp
    return np.log2(np.maximum(x, 0) + 0.002)


def from_log(y):
    return np.maximum(np.exp2(y) - 0.002, 0)


def resize(a, w, h):
    if a.shape[1] == w:
        return a
    return np.stack([np.asarray(Image.fromarray(a[..., c].astype(np.float32), "F").resize((w, h), Image.LANCZOS)) for c in range(3)], -1)


def blur(a, sigma):
    r = max(1, int(math.ceil(sigma * 3)))
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2).astype(np.float32)
    k /= k.sum()
    p = np.pad(a, ((r, r), (0, 0)), mode="reflect")
    a = sum(k[i] * p[i:i + a.shape[0]] for i in range(2 * r + 1))
    p = np.pad(a, ((0, 0), (r, r)), mode="reflect")
    return sum(k[i] * p[:, i:i + a.shape[1]] for i in range(2 * r + 1))


def sharpen(log, sigma, amount):
    """Unsharp mask on lightness only, held inside the light and dark already next to each point: no halos."""
    y = log.mean(-1)
    d = y - blur(y, sigma)
    d = np.sign(d) * np.maximum(np.abs(d) - 0.012, 0)             # leave the finest noise alone
    lo = hi = y
    for ax in (0, 1):
        for s in (-1, 1):
            n = np.roll(y, s, ax)
            lo, hi = np.minimum(lo, n), np.maximum(hi, n)
    out = np.clip(y + amount * d, lo - 0.05, hi + 0.05)
    return log + (out - y)[..., None]


def plate(s, wide):
    """A plate comes twice: a sharp picture that stops at white, and a softer one that knows how strong each lamp was.
    The sharp one is taken back to light, and its lamps are lifted by what the other says, up to 6 times."""
    seen = np.asarray(Image.open(PLATES / f"{s['file']}.png").convert("RGB")).astype(np.float32) / 255
    lin = np.where(seen <= 0.04045, seen / 12.92, ((seen + 0.055) / 1.055) ** 2.4)
    more = blur(np.load(Path(SOURCES) / f"{s['file']}.npy").max(-1), 3) / np.maximum(blur(lin.max(-1), 3), 1e-4)
    lin = lin * np.clip(more / np.median(more), 1, 6)[..., None]
    log = resize(to_log(lin), wide, round(wide * lin.shape[0] / lin.shape[1] / 2) * 2)
    return cm.apply_matrix(torch.from_numpy(from_log(log).astype(np.float32)), cm.M_REC709_TO_AP0_NP) * 2.0 ** s["ev"]


def scene(name, wide=1280):
    """The shot as scene light, ACES2065-1, 18% gray at 0.18."""
    s = SHOTS[name]
    if s["kind"] == "plate":
        return plate(s, wide)
    sharp = s.get("sharp", 0.55)
    a = np.load(Path(SOURCES) / f"{s['file']}.npy")
    lin = pq(a) / 100 * 0.36 if s["kind"] == "p3pq" else a.astype(np.float32)
    lin = np.maximum(lin, 0).astype(np.float32)
    if s.get("crop"):
        x0, y0, x1, y1 = s["crop"]
        H, W = lin.shape[:2]
        lin = lin[round(y0 * H):round(y1 * H), round(x0 * W):round(x1 * W)]
    H, W = lin.shape[:2]
    tall = round(wide * H / W / 2) * 2
    log = resize(to_log(lin), wide, tall)
    if s.get("quiet"):
        # night footage: speckled color is evened out over a few points, the drawing in light stays as it is
        y = log.mean(-1, keepdims=True)
        log = y + np.stack([blur(log[..., c] - y[..., 0], s["quiet"] * wide / W) for c in range(3)], -1)
    if sharp:
        log = sharpen(log, 0.62 * wide / W + 0.25, sharp)
    t = torch.from_numpy(from_log(log).astype(np.float32))
    if s["kind"] == "p3pq":
        t = cm.apply_matrix(t, cm.M_P3_TO_AP0_NP)
    elif s.get("lift"):
        # this source stops at 1.0: open the last part of the range so what was white reads as white
        m = t.max(-1, keepdim=True).values
        k = torch.clamp((m - 0.55) / 0.45, 0, 1)
        t = t * (1 + s["lift"] * k * k * (3 - 2 * k))
    t = cm.ap0_to_ap1(t) * 2.0 ** s["ev"]
    if s.get("gray"):
        # white balance: a gray thing in the shot is made gray, by `share` of the way
        x0, y0, x1, y1, share = s["gray"]
        patch = t[round(y0 * tall):round(y1 * tall), round(x0 * wide):round(x1 * wide)].reshape(-1, 3).mean(0)
        t = t * (cm.ap1_luma(patch) / patch) ** share
    if s.get("soft"):
        # these are finished HDR masters: some of their contrast is taken back out, as in a camera original
        t = 0.18 * (torch.clamp(t, min=0) / 0.18 + 1e-4) ** s["soft"]
    return cm.ap1_to_ap0(t)


def masks(name, w, h):
    s = SHOTS[name]
    if not s.get("skin"):
        return None
    out = {}
    for key, polys in (("mask_skin", s["skin"]), ("person", s["person"])):
        im = Image.new("L", (w, h))
        for p in polys:
            ImageDraw.Draw(im).polygon([(x * w, y * h) for x, y in p], fill=255)
        im = im.filter(ImageFilter.GaussianBlur(h * 0.012))
        out[key] = torch.from_numpy(np.asarray(im).astype(np.float32) / 255)
    return {"mask_skin": out["mask_skin"], "mask_background": 1 - out["person"]}


def recipe(slug):
    return json.loads((LOOKS / f"{slug}.cook").read_text())


NEUTRAL = {"drt": "ACES_2.0_CAM", "target_display": "sRGB_100nit", "chroma_compression": 1.0, "highlight_desaturation": 1.05}


def as_shot(ap0):
    """The shot with no steps: only the engine's neutral display transform."""
    from engine.py import drt
    ap1 = cm.ap0_to_ap1(ap0)
    return drt.apply_output_transform(drt.apply_gamut_guardrail_ap1(ap1), NEUTRAL)


def save(t, path, quality=88):
    a = np.clip(t.detach().numpy() * 255, 0, 255)
    rng = np.random.default_rng(7)                                   # half a step of dither, so skies and walls do not band
    a = np.clip(np.floor(a + rng.random(a.shape[:2])[..., None].astype(np.float32)), 0, 255).astype(np.uint8)
    im = Image.fromarray(a)
    im.save(path, quality=quality, **({"method": 6} if str(path).endswith("webp") else {"subsampling": 0}))
    return im
