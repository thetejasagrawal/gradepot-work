"""Makes public/pictures: the recipe shot after 0 to 6 steps, and each look as shot and graded.

    engine/py/.venv/bin/python web/scripts/pictures/make.py <folder of numbers from decode.py> [out] [names...]

The recipes are src/site/looks/*.cook. The pictures are what the engine gives back: nothing is retouched after it.
"""
import json
import sys
import time
from pathlib import Path

import numpy as np
from PIL import Image

sys.dont_write_bytecode = True
import grade  # noqa: E402
import shots  # noqa: E402

WIDE = 2560
# look: its shot, its recipe, and how hard each file is pressed
LOOKS = {
    "sodium": ("desk", "sodium-dusk-2383", 80),
    "golden": ("dancer", "golden-daylight-400", 92),
    "silver": ("driver", "silver-noir-enr", 85),
    "editorial": ("welder", "editorial-clean-portrait", 76),
    "emerald": ("tram", "neon-emerald-stylized", 82),
}


def put(picture, path, quality, most=350):
    while True:
        shots.save(picture, path, quality)
        size = path.stat().st_size / 1024
        if size <= most or quality <= 70:
            break
        quality -= 3
    print(f"{path.name:24} {round(size):4} KB  quality {quality}  {picture.shape[1]} x {picture.shape[0]}", flush=True)


def small(out):
    """The same pictures at half size, for phones: /pictures/<name>-1280.webp"""
    for path in sorted(out.glob("*.webp")):
        if not path.stem.endswith(("-1280", "-tall")):
            im = Image.open(path).convert("RGB")
            im.resize((1280, round(im.height / 2)), Image.LANCZOS).save(path.with_name(path.stem + "-1280.webp"), quality=80, method=6)


# where the middle of a phone's upright cut is, as a share of the picture's width
UPRIGHT = {"recipe-0": 0.505, "recipe-6": 0.505, "golden": 0.28, "silver": 0.62, "editorial": 0.42, "emerald": 0.30}


def upright(out):
    """Each look cut 4 to 5 for tall screens, nothing resized: /pictures/<name>-tall.webp"""
    for key, x in UPRIGHT.items():
        for name in ((key,) if key.startswith("recipe") else (f"{key}-shot", f"{key}-graded")):
            im = Image.open(out / f"{name}.webp").convert("RGB")
            w = round(im.height * 0.8)
            left = min(im.width - w, max(0, round(im.width * x - w / 2)))
            im.crop((left, 0, left + w, im.height)).save(out / f"{name}-tall.webp", quality=80, method=6)


def five(out):
    """The five colors each look leaves in its picture, and what the same points were as shot: src/site/looks/five.json"""
    def lab(a):
        lin = np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
        lms = np.cbrt(lin @ np.array([[0.4122214708, 0.5363325363, 0.0514459929], [0.2119034982, 0.6806995451, 0.1073969566], [0.0883024619, 0.2817188376, 0.6299787005]]).T)
        return lms @ np.array([[0.2104542553, 0.793617785, -0.0040720468], [1.9779984951, -2.428592205, 0.4505937099], [0.0259040371, 0.7827717662, -0.808675766]]).T
    found = {}
    for look in LOOKS:
        names = ("recipe-0", "recipe-6") if look == "sodium" else (f"{look}-shot", f"{look}-graded")
        before, after = (np.asarray(Image.open(out / f"{n}.webp").convert("RGB").resize((320, 180), Image.BOX)).reshape(-1, 3) / 255 for n in names)
        x = lab(after) * [1, 2.6, 2.6]                                  # hue counts for more than lightness
        mid = [x[np.argmin(x[:, 0])]]
        for _ in range(7):                                              # start from the most different points there are
            mid.append(x[np.argmax(np.min([((x - m) ** 2).sum(1) for m in mid], 0))])
        mid = np.array(mid)
        for _ in range(40):
            mine = np.argmin(((x[:, None] - mid[None]) ** 2).sum(-1), 1)
            mid = np.array([x[mine == k].mean(0) if (mine == k).any() else mid[k] for k in range(len(mid))])
        groups = [dict(share=float((mine == k).mean()), before=before[mine == k].mean(0), after=after[mine == k].mean(0), at=mid[k]) for k in range(len(mid)) if (mine == k).mean() > 0.002]
        while len(groups) > 5:                                          # join the two that are most alike
            _, i, j = min((((groups[i]["at"] - groups[j]["at"]) ** 2).sum(), i, j) for i in range(len(groups)) for j in range(i))
            a, b = groups[i], groups[j]
            n = a["share"] + b["share"]
            groups[j] = {k: (a[k] * a["share"] + b[k] * b["share"]) / n if k != "share" else n for k in a}
            groups.pop(i)
        groups.sort(key=lambda g: g["at"][0])
        found[look] = [dict(share=round(g["share"], 4), shot=[round(float(v), 3) for v in g["before"]], graded=[round(float(v), 3) for v in g["after"]]) for g in groups]
    (shots.LOOKS / "five.json").write_text(json.dumps(found, indent=1))
    return found


def settle(wide=960):
    """What the engine changed in each recipe for its own picture, for scripts/bake-looks.mjs: scripts/pictures/settled.json"""
    found = {}
    for shot, slug, _ in LOOKS.values():
        cook = shots.recipe(slug)
        _, _, info = grade.grade(shot, cook, wide)
        nodes = {}
        for plain, now in zip(cook["graph"]["nodes"], info["adapted_cook"]["graph"]["nodes"]):
            new = {k: v for k, v in now["params"].items() if v is not None and plain["params"].get(k) != v}
            if new and now["type"] not in grade.LATER:
                nodes[now["type"]] = new
        found[slug] = dict(exposure_ev=info["stage0b_report"]["applied_ev"], nodes=nodes)
    (shots.WEB / "scripts/pictures/settled.json").write_text(json.dumps(found, indent=1) + "\n")
    return found


if __name__ == "__main__":
    shots.SOURCES = sys.argv[1]
    out = Path(sys.argv[2]) if len(sys.argv) > 2 else shots.WEB / "public/pictures"
    for look in sys.argv[3:] or LOOKS:
        began = time.time()
        shot, slug, quality = LOOKS[look]
        if look == "sodium":
            made, _ = grade.steps(shot, shots.recipe(slug), WIDE)
            for i, p in enumerate(made):
                put(p, out / f"recipe-{i}.webp", quality)
        else:
            before, after, _ = grade.grade(shot, shots.recipe(slug), WIDE)
            put(before, out / f"{look}-shot.webp", quality)
            put(after, out / f"{look}-graded.webp", quality)
        print(look, round(time.time() - began), "s", flush=True)
    small(out)
    upright(out)
    five(out)
    settle()
