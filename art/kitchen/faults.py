"""Two pictures for "Fault or choice" on the Chef-1 page, made from public/pictures/recipe-6.webp:
the shade on the face turned green on purpose, and the same room with its shadows lifted.
  python faults.py <public folder>      -> kitchen/green.webp (only the face, with an edge that fades), kitchen/lifted.webp"""
import sys, numpy as np
from PIL import Image, ImageFilter
pub = sys.argv[1]; im = Image.open(pub + '/pictures/recipe-6.webp').convert('RGB'); W, H = im.size
dec = lambda v: np.where(v <= .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4); enc = lambda v: np.where(v <= .0031308, v * 12.92, 1.055 * np.maximum(v, 0) ** (1 / 2.4) - .055)
M1 = np.array([[.4122214708, .5363325363, .0514459929], [.2119034982, .6806995451, .1073969566], [.0883024619, .2817188376, .6299787005]]); M2 = np.array([[.2104542553, .793617785, -.0040720468], [1.9779984951, -2.428592205, .4505937099], [.0259040371, .7827717662, -.808675766]])
lab = lambda x: np.cbrt(dec(x) @ M1.T) @ M2.T; rgb = lambda l: np.clip(enc((l @ np.linalg.inv(M2).T) ** 3 @ np.linalg.inv(M1).T), 0, 1)
box = [int(.575 * W), int(.06 * H), int(.745 * W), int(.50 * H)]; a = np.asarray(im.crop(box), float) / 255; l = lab(a); h, w = l.shape[:2]
y, x = np.mgrid[0:h, 0:w]; x = (x + box[0]) / W; y = (y + box[1]) / H
face = np.clip(1.35 - ((x - .655) / .052) ** 2 - ((y - .275) / .155) ** 2, 0, 1); neck = np.clip(1.2 - ((x - .668) / .036) ** 2 - ((y - .415) / .055) ** 2, 0, 1)
hue = np.degrees(np.arctan2(l[..., 2], l[..., 1])); ch = np.hypot(l[..., 1], l[..., 2]); skin = np.clip((ch - .018) / .03, 0, 1) * np.clip((95 - np.abs(hue - 48)) / 30, 0, 1) * np.clip((l[..., 0] - .16) / .10, 0, 1)
shade = np.clip((.70 - l[..., 0]) / .30, 0, 1); m = np.maximum(face, neck) * skin * shade; m = np.asarray(Image.fromarray((m * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(9)), float) / 255
g = l.copy(); g[..., 1] = l[..., 1] * .2 - .040; g[..., 2] = l[..., 2] * .55 + .020
out = Image.fromarray((np.dstack([rgb(g), np.clip(m * 1.25, 0, 1)]) * 255).astype(np.uint8), 'RGBA'); out.save(pub + '/kitchen/green.webp', quality=86, method=6); print('green', out.size, [round(b / s, 4) for b, s in zip(box, (W, H, W, H))])
s = im.resize((1920, 1080), Image.LANCZOS); l = lab(np.asarray(s, float) / 255); L = l[..., 0]; up = L + .155 * np.exp(-((L - .26) / .24) ** 2) * np.clip(L / .12, 0, 1); k = (up / np.maximum(L, .03))[..., None]
l = np.dstack([up, l[..., 1:] * np.minimum(k, 1.7)]); Image.fromarray((rgb(l) * 255).astype(np.uint8)).save(pub + '/kitchen/lifted.webp', quality=78, method=6)
