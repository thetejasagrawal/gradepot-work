"""Makes the menu's face for Chef-1 out of globe.py's render: mixes its lights, leaves the dark for the words, and
gives it the edge every face of that globe has (the end of the shader in scripts/bake-menu.mjs, in the same numbers).
  Blender -b --factory-startup -P rim.py -- open <in.exr> <work.npz>        (only Blender can read the render)
  python rim.py save <work.npz> wide|tall <out.avif> [--png look.png]"""
import os, re, sys
import numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); GROUPS = ('window', 'sun', 'room', 'pan', 'fire')
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
mix = lambda a, b, t: a + (b - a) * t

def open_(src, out):
    sys.path.insert(0, HERE); from look import load
    g = load(src); px = lambda n: np.stack([g[n][c] for c in 'RGB'], -1).astype(np.float16); np.savez(out, **{n: px(n) for n in (*GROUPS, 'ids')})

# How strongly each group of lights burns, and in what color
LAMPS = {
    'wide': {'sun': (4.0, 2.95, 2.0), 'window': (0.35, 0.75, 1.6), 'room': (0.10, 0.13, 0.22), 'pan': (0.6, 0.55, 0.5), 'fire': (0.20, 0.16, 0.14)},
    'tall': {'sun': (4.4, 3.25, 2.2), 'window': (0.95, 1.75, 3.2), 'room': (0.42, 0.50, 0.70), 'pan': (0.6, 0.55, 0.5), 'fire': (0.20, 0.16, 0.14)},
}
def shoulder(c):                                            # paint.glsl: bright colors roll off without changing hue
    p = np.maximum(c.max(-1, keepdims=True), 1e-4); q = np.where(p < 0.7, p, 0.7 + 0.3 * (1 - np.exp(-(p - 0.7) / 0.3))); return np.maximum(c, 0) * q / p
def encode(c): c = np.maximum(c, 0); return np.where(c <= 0.0031308, 12.92 * c, 1.055 * c ** (1 / 2.4) - 0.055)
def blur(a, s):                                             # along a line, for the colors round the edge
    x = np.arange(-int(3 * s), int(3 * s) + 1); k = np.exp(-0.5 * (x / s) ** 2); k /= k.sum(); return np.stack([np.convolve(np.pad(a[:, i], len(x) // 2, 'edge'), k, 'valid') for i in range(a.shape[1])], -1)

def haze(c, w):                                             # the dusty air: what is bright spreads a little
    from PIL import Image, ImageFilter
    lit = np.clip(shoulder(c), 0, 1) ** 1.5; at = lambda s, a: np.stack([np.asarray(Image.fromarray((lit[..., k] * 255).astype(np.uint8)).resize((w // 4, len(c) // 4), Image.BOX).filter(ImageFilter.GaussianBlur(s * w / 4)).resize((w, len(c)), Image.BICUBIC), np.float32) / 255 for k in range(3)], -1) * a
    return at(0.006, 0.10) + at(0.028, 0.16)

def save(src, kind, out, png=None):
    from PIL import Image
    s = {k: float(v) for k, v in re.findall(r'(\w+): (-?[\d.]+)', re.search(kind + r': \{(.*?)\}', open(f'{HERE}/../../scripts/bake-menu.mjs').read())[1])}
    g = np.load(src); c = sum(g[n].astype(np.float32) * np.array(LAMPS[kind][n], np.float32) for n in GROUPS); ids = g['ids'].astype(np.float32); powder = ids[..., 2]
    h, w = c.shape[:2]; one = 2 * s['side'] / w; tall = kind == 'tall'
    x = ((np.arange(w) + 0.5) / w * 2 - 1) * s['side']; y = s['top'] + (np.arange(h) + 0.5) * one; x, y = np.meshgrid(x, y)
    R = s['radius']; px, py = x / R, (y - s['deep'] + R) / R; r = np.hypot(px, py); th = np.arctan2(px, py); out_ = (r - 1) * R
    # dark where the words are; the light lies along the edge and climbs the sides
    if tall: show = np.maximum(smooth(2.07, 2.15, y), smooth(0.05, 0.25, x) * smooth(0.90, 1.35, y)); show = 0.02 + 0.98 * show
    else:
        off = np.hypot(np.maximum(np.abs(x) - 0.275, 0) / 0.120, np.maximum(y - 0.190, 0) / 0.075); show = smooth(0.0, 1.0, off)
        show = 0.012 + 0.988 * np.maximum(show, smooth(0.196, 0.212, y) * np.clip(ids[..., 1], 0, 1)) * smooth(-0.10, 0.09, y + 0.25 * np.maximum(np.abs(x) - 0.3, 0))
        show *= mix(0.62, 1.0, smooth(0.80, 0.97, r))
    show = show * (1 - 0.72 * np.clip(ids[..., 0], 0, 1)); c *= show[..., None]; gray = (c @ np.array([0.2126, 0.7152, 0.0722], np.float32))[..., None]; c = np.maximum(0, gray + (c - gray) * 1.14); c += haze(c, w)
    # the edge takes the color of whatever lies nearest to it, and so does the air outside
    n = 1200; ts = np.linspace(-0.85, 0.85, n) * (0.5 if tall else 1); hue = np.zeros((n, 3))
    for d in np.linspace(0.012, 0.055 if not tall else 0.09, 10):
        i = np.clip(((np.sin(ts) * (R - d) / s['side'] + 1) / 2 * w).astype(int), 0, w - 1); j = np.clip(((s['deep'] - R + np.cos(ts) * (R - d) - s['top']) / one).astype(int), 0, h - 1); hue += np.minimum(c[j, i], 1.5)
    hue = blur(hue, n * 0.034); hue /= hue.max(-1, keepdims=True); hue = mix(hue ** 1.5, np.array([1.0, 0.50, 0.24]), 0.30); hue /= hue.max(-1, keepdims=True)
    rim = np.stack([np.interp(th, ts, hue[:, k]) for k in range(3)], -1)
    away = 0.60 + 0.40 * smooth(0.55, 0.0, np.abs(th)); nz = np.sqrt(1 - np.minimum(r, 0.9999) ** 2); lit = smooth(0.735, 1.0, mix(py, r, 0.34)) if not tall else smooth(s['deep'] - 1.12, s['deep'] + 0.02, y)
    c += rim * ((1 - nz) ** 4 * lit * (0.05 if tall else 0.30) * away)[..., None]; c += mix(rim, 1.0, 0.55) * (np.exp(-np.maximum(-out_, 0) / 0.0022) * 0.55 * away)[..., None]
    c = mix(c, mix(rim, 1.0, 0.62) * 1.7, (np.exp(-(np.maximum(-out_, 0) / (0.0036 if tall else 0.0013)) ** 1.6) * 0.88 * away)[..., None])
    o = np.maximum(out_, 0); room = 0.10 if tall else 0.12
    air = (np.exp(-o / 0.0045) * 0.62 + np.exp(-o / 0.018) * 0.34 + np.exp(-o / 0.050) * 0.12) * away * (1 - smooth(0, room, o)) ** 1.5
    glow = encode(shoulder(rim * 0.86 * air[..., None])); al = np.maximum(glow.max(-1), 1e-4); inside = 1 - smooth(-0.75 * one, 0.75 * one, out_)
    # powder that has fallen past the edge shows against the glow, and thins out
    dust = powder * (1 - inside) * np.exp(-o / 0.030); e = encode(shoulder(c)); d = encode(mix(rim, 1.0, 0.22))
    a2 = al + dust * (1 - al); rgb = (glow * (1 - dust[..., None]) + d * dust[..., None]) / np.maximum(a2, 1e-4)[..., None]
    I = np.concatenate([mix(rgb, e, inside[..., None]), mix(a2, 1.0, inside)[..., None]], -1); im = Image.fromarray((np.clip(I, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA')
    if png: im.save(png)
    if im.width != int(s['width']): im = im.resize((int(s['width']), round(s['width'] * (s['bottom'] - s['top']) / (2 * s['side']))), Image.LANCZOS)
    im.save(out, quality=int(s['quality']), subsampling='4:4:4', speed=3); print(out, im.size, round(os.path.getsize(out) / 1024), 'KB')

if __name__ == '__main__':
    a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    if a[0] == 'open': open_(*a[1:3])
    else: save(*a[1:4], a[a.index('--png') + 1] if '--png' in a else None)
