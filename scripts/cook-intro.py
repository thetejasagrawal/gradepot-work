"""What the opening of the .cook page is made of:

    public/data/cook-file.webp   the Sodium Dusk shot after 0 to 6 steps and, last, where the skin is: eight small
                                 pictures (320 x 180), one under the other. The letters of the file take their color from them
    public/data/cook-cube.txt    33 x 33 rows of Sodium Dusk's own .cube, as they stand in the file: every red and
                                 green there is, at one blue

Run:  engine/py/.venv/bin/python web/scripts/cook-intro.py <the folder cook-files.py wrote to>
"""
import sys
from pathlib import Path

from PIL import Image

WEB = Path(__file__).resolve().parents[1]
W, H, BLUE = 320, 180, 12
steps = [Image.open(WEB / f"public/pictures/recipe-{i}-1280.webp").convert("RGB").resize((W, H), Image.LANCZOS) for i in range(7)]
skin = Image.open(WEB / "public/data/cook-mask-sodium.webp").convert("RGB").split()[0].resize((W, H), Image.BOX)
strip = Image.new("RGB", (W, H * 8))
for i, picture in enumerate([*steps, Image.merge("RGB", (skin,) * 3)]):
    strip.paste(picture, (0, H * i))
strip.save(WEB / "public/data/cook-file.webp", quality=82, method=6)

rows = [line for line in (Path(sys.argv[1]) / "sodium.cube").read_text().splitlines() if line[:1].isdigit() or line[:1] == "-"]
assert len(rows) == 33 ** 3
(WEB / "public/data/cook-cube.txt").write_text("\n".join(rows[BLUE * 33 * 33:(BLUE + 1) * 33 * 33]))
