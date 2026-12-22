"""Makes public/about: each frame of the About page as a black-and-white print, in color, and the order color comes in.

    engine/py/.venv/bin/python web/scripts/pictures/about.py <folder of numbers from decode.py> [out] [names...]

Both prints are what the engine gives back for the same light, so they lie exactly over one another. The order is a small
gray picture: black is where color comes first, white last. It is drawn from the lights in the frame, by hand, below.
"""
import copy
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

sys.dont_write_bytecode = True
import grade  # noqa: E402
import shots  # noqa: E402
from make import put  # noqa: E402

WIDE = 1920                                     # what the sources have
LUMA = np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)

# print: how much red, green and blue make the gray, exposure in stops, how steep the paper is, how far the corners fall
# at: the middle of the upright cut for phones, as a share of the width
# lamps: [x, y, how large, when]: color goes out from each one, `reach` says how fast. tubes: [x0, y0, x1, y1, when]
# things: [when, points...]: what has a time of its own. All places are shares of the picture.
# quality: how lightly the files are pressed. The soft pictures need it, or squares show on their smooth walls.
FRAMES = {
    "studio": dict(look="sodium-dusk-2383", quality=95, print=((.6, .3, .1), -0.35, 2.6, -0.5), at=0.78, reach=0.8,
        lamps=[[x / 1280, y / 720, r / 1280, 0.04 + k * 0.055 if k else 0] for k, (x, y, r) in enumerate((
            (1062, 104, 34), (1147, 87, 39), (1243, 64, 44), (1058, 181, 34), (1144, 168, 40), (1241, 154, 45),
            (1057, 258, 34), (1142, 253, 40), (1240, 243, 47), (1055, 333, 35), (1138, 333, 40), (1239, 331, 48)))],
        things=[[1.15, (0, 0), (.168, 0), (.176, 1), (0, 1)]]),
    "tram": dict(quality=82, print=((.4, .4, .2), 0.2, 2.4, -0.4), at=0.30, reach=1.15,
        lamps=[(.566, .09, .03, 0), (.4, .608, .035, .07), (.734, .608, .035, .11), (.402, .222, .008, .2), (.734, .222, .008, .2)],
        things=[[0.2, (.49, .165), (.645, .165), (.645, .228), (.49, .228)], [0.34, (.145, .60), (.165, .585), (.2, .6), (.222, .7), (.222, .82), (.15, .84), (.143, .72)]]),
    "desk": dict(look="editorial-clean-portrait", quality=82, print=((.5, .4, .1), 0.25, 2.45, -0.5), at=0.505, reach=0.62,
        lamps=[(.285, .525, .03, 0), (.33, .505, .03, 0), (.37, .48, .025, 0)],
        things=[
            [0.95, (0, 0), (.176, 0), (.18, .42), (.135, .47), (0, .49)], [0.88, (.86, 0), (1, 0), (1, .35), (.862, .35)], [0.74, (.465, 0), (.66, 0), (.62, .385), (.458, .375)],
            [0.58, *shots.SHOTS["desk"]["person"][0]], [0.40, *shots.SHOTS["desk"]["skin"][0]]]),
    "neon": dict(look="editorial-clean-portrait", quality=94, print=((.45, .35, .2), 0.0, 2.5, -0.3), at=0.51, reach=0.5,
        tubes=[[x0 / 1280, y0 / 720, x1 / 1280, y1 / 720, k / 13.5] for k, (x0, y0, x1, y1) in enumerate((
            (497, 28, 513, 400), (876, 393, 950, 720), (395, 25, 358, 382), (708, 390, 740, 720), (825, 12, 823, 405), (228, 395, 228, 720), (604, 20, 768, 358),
            (1043, 402, 1046, 720), (406, 385, 404, 720), (915, 0, 1002, 370), (212, 152, 317, 478), (842, 425, 787, 720), (629, 380, 550, 720)))],
        things=[[1, (0, 0), (.166, 0), (.166, 1), (0, 1)], [1, (.874, 0), (1, 0), (1, 1), (.874, 1)]]),
}


def silver(mix, ev, steep, corners):
    """A black-and-white print, from the recipe of Silver Noir: one gray out of three colors, on a steep paper."""
    cook = shots.recipe("silver-noir-enr")
    by = {n["type"]: n for n in cook["graph"]["nodes"]}
    light, paper, edge = by["primary_exposure_balance"], by["film_negative_print"], by["gate_weave_vignette"]
    light["params"].update(exposure_ev=ev, temp_mired=0, tint_duv=0, contrast=1.0, lift_rgb=[0, 0, 0], gamma_rgb=[1, 1, 1])
    paper["params"].update(density_crosstalk_matrix=np.eye(3).tolist(), print_gamma=steep, dmin_base_tint_rgb=[0.005] * 3)
    edge["params"].update(vignette_ev=corners)
    gray = copy.deepcopy(paper)
    gray.update(id="node_gray", type="color_matrix_3x3", label="One gray from three colors", params=dict(matrix=[list(mix)] * 3, preserve_neutral=True))
    cook["graph"]["nodes"] = [light, gray, paper, edge]
    cook["pipeline"]["output_transform"].update(shots.NEUTRAL)
    return cook


def order(frame, print_, w=640):
    """When color comes to each point, 0 to 1: it goes out from the lamps, and keeps inside the things it falls on."""
    h = round(w * print_.shape[0] / print_.shape[1])
    light = np.asarray(Image.fromarray(print_).resize((w, h), Image.BOX)).astype(np.float32)
    y, x = np.mgrid[0:h, 0:w].astype(np.float32) / w
    tall = h / w
    lamps = [np.hypot(x - lx, y - ly * tall) * frame["reach"] for lx, ly, _, _ in frame.get("lamps", ())]
    if lamps:
        when = np.min([np.maximum(d - r * frame["reach"], 0) + t for d, (_, _, r, t) in zip(lamps, frame["lamps"])], 0)
    else:
        # every tube lights the wall round it, and where two meet the wall is shared
        far = []
        for x0, y0, x1, y1, _ in frame["tubes"]:
            dx, dy = x1 - x0, (y1 - y0) * tall
            k = np.clip(((x - x0) * dx + (y - y0 * tall) * dy) / (dx * dx + dy * dy), 0, 1)
            far.append(np.hypot(x - x0 - k * dx, y - y0 * tall - k * dy))
        share = np.exp(-np.array(far) / 0.012)
        when = (share * np.array([t[4] for t in frame["tubes"]])[:, None, None]).sum(0) / np.maximum(share.sum(0), 1e-30)
    when = when - 0.10 * (light - light.mean())             # a bright place takes color a little sooner than a dark one
    for t, *points in frame["things"]:
        m = Image.new("L", (w * 2, h * 2))
        ImageDraw.Draw(m).polygon([(px * w * 2, py * h * 2) for px, py in points], fill=255)
        m = shots.blur(np.asarray(m.resize((w, h), Image.BOX)).astype(np.float32) / 255, 2.0)
        when = when * (1 - m) + (t + 0.10 * (0.5 - light)) * m
    # follow the edges in the picture (a guided filter), so color does not leak from one thing into the next
    ma, mb = shots.blur(light, 6), shots.blur(when, 6)
    a = (shots.blur(light * when, 6) - ma * mb) / (shots.blur(light * light, 6) - ma * ma + 1e-3)
    when = shots.blur(a, 6) * light + shots.blur(mb - a * ma, 6)
    return np.clip((when - when.min()) / (np.percentile(when, 99.7) - when.min()), 0, 1)


def table(shot, which=1):
    """A shot through one of our looks frozen as a table (public/landing/looks.bin): the same change whatever comes in."""
    n = 17
    t = np.frombuffer((shots.WEB / "public/landing/looks.bin").read_bytes(), np.uint8)[which * n ** 3 * 3:(which + 1) * n ** 3 * 3].reshape(n, n, n, 3) / 255
    at = np.clip(shot, 0, 1) * (n - 1)
    lo = np.minimum(at.astype(int), n - 2)
    f = at - lo
    out = np.zeros_like(shot)
    for k in range(8):
        d = np.array([k & 1, k >> 1 & 1, k >> 2])
        out += np.prod(np.where(d, f, 1 - f), -1, keepdims=True) * t[lo[..., 2] + d[2], lo[..., 1] + d[1], lo[..., 0] + d[0]]
    return out


def cuts(picture, at):
    """The whole frame, and an upright cut of it (4 to 5) for phones, nothing resized: the end of each file's name, and it."""
    h, w = picture.shape[:2]
    tall = round(h * 0.8)
    left = min(w - tall, max(0, round(w * at - tall / 2)))
    return ("", picture), ("-tall", picture[:, left:left + tall])


def save_print(picture, path, frame, most=190):
    """A picture to look at. The upright one may weigh half as much."""
    for end, cut in cuts(picture, frame["at"]):
        whole = shots.torch.from_numpy(np.ascontiguousarray(cut, dtype=np.float32))
        put(whole, path.with_name(f"{path.name}{end}.webp"), frame["quality"], round(most / 2) if end else most)


def save_order(when, path, frame):
    """The order is not looked at but reckoned with, so nothing may be lost: squares would show where color arrives."""
    for end, cut in cuts(when, frame["at"]):
        gray = Image.fromarray(np.uint8(np.round(cut * 255))).convert("RGB")
        gray.save(path.with_name(f"{path.name}{end}.webp"), lossless=True, quality=100, method=6)


if __name__ == "__main__":
    shots.SOURCES = sys.argv[1]
    out = Path(sys.argv[2]) if len(sys.argv) > 2 else shots.WEB / "public/about"
    out.mkdir(exist_ok=True)
    for name in sys.argv[3:] or FRAMES:
        frame = FRAMES[name]
        light = shots.scene(name, WIDE)
        masks = shots.masks(name, light.shape[1], light.shape[0])
        gray = grade.run(light, silver(*frame["print"]), masks)[0].numpy() @ LUMA
        save_print(np.repeat(gray[..., None], 3, -1), out / f"{name}-silver", frame)
        save_order(order(frame, gray), out / f"{name}-order", frame)
        if name == "tram":                       # its color is the one on the Looks page, /pictures/emerald-graded.webp
            save_print(table(shots.as_shot(light).numpy()), out / f"{name}-table", frame)
        else:
            save_print(grade.run(light, shots.recipe(frame["look"]), masks)[0].numpy(), out / f"{name}-color", frame)
