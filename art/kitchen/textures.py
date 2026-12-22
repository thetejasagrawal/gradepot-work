"""Everything flat on the kitchen table, made from sums: the wood, the linen's stains, citrus, film, the recipe card.
  python textures.py <work folder> [names...]
Needs numpy, Pillow and torch (used only for fast smooth noise). Nothing is downloaded or photographed."""
import sys, os, math
import numpy as np
import torch, torch.nn.functional as F
from PIL import Image, ImageDraw, ImageFont, ImageFilter

OUT = sys.argv[1]
ASKED = sys.argv[2:]
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(12)

def smooth(t): return t * t * (3 - 2 * t)
def step(a, b, x): return smooth(np.clip((x - a) / (b - a), 0, 1))
def noise(h, w, fy, fx, seed):
    """Smooth random field, about -1 to 1, with fy by fx bumps over the picture"""
    g = torch.Generator().manual_seed(seed)
    n = torch.randn(1, 1, max(4, int(fy) + 4), max(4, int(fx) + 4), generator=g)
    up = F.interpolate(n, size=(int(h * n.shape[2] / max(fy, 1)) + 1, int(w * n.shape[3] / max(fx, 1)) + 1), mode='bicubic', align_corners=False)
    oy, ox = up.shape[2] - h, up.shape[3] - w
    return up[0, 0, oy // 2:oy // 2 + h, ox // 2:ox // 2 + w].numpy().astype(np.float32)
def noise_fit(h, w, fy, fx, seed):
    # for very fine fields, upsampling by more than the picture would waste memory: draw it small and enlarge exactly
    g = torch.Generator().manual_seed(seed)
    n = torch.randn(1, 1, max(4, int(fy)), max(4, int(fx)), generator=g)
    return F.interpolate(n, size=(h, w), mode='bicubic', align_corners=False)[0, 0].numpy().astype(np.float32)
def fbm(h, w, fy, fx, seed, octaves=5, fall=0.5):
    out = np.zeros((h, w), np.float32); a = 1; s = 0
    for o in range(octaves):
        out += a * noise_fit(h, w, fy * 2 ** o, fx * 2 ** o, seed + o * 17); s += a * a; a *= fall
    return out / math.sqrt(s)
def blur(a, r):
    if r < 0.3: return a
    k = int(r * 3) * 2 + 1
    x = torch.arange(k) - k // 2; g = torch.exp(-(x.float() ** 2) / (2 * r * r)); g /= g.sum()
    t = torch.from_numpy(np.ascontiguousarray(a))[None, None].float()
    t = F.conv2d(F.pad(t, (k // 2, k // 2, 0, 0), mode='reflect'), g[None, None, None, :])
    t = F.conv2d(F.pad(t, (0, 0, k // 2, k // 2), mode='reflect'), g[None, None, :, None])
    return t[0, 0].numpy()
def lerp(a, b, t): return a + (b - a) * t
def srgb(x): x = np.clip(x, 0, 1); return np.where(x <= 0.0031308, x * 12.92, 1.055 * x ** (1 / 2.4) - 0.055)
def hexlin(s): v = np.array([int(s[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32); return np.where(v <= 0.04045, v / 12.92, ((v + 0.055) / 1.055) ** 2.4).astype(np.float32)
def save(name, a, linear=True):
    a = srgb(a) if linear else np.clip(a, 0, 1)
    Image.fromarray((a * 255 + 0.5).astype(np.uint8)).save(f'{OUT}/{name}.png', compress_level=3); print(name, a.shape)
def save16(name, a):
    a = (a - a.min()) / (a.max() - a.min()); Image.fromarray((a * 65535).astype(np.uint16)).save(f'{OUT}/{name}.png', compress_level=3); print(name, a.shape)

def wood():
    """Five old walnut boards seen from above, 13 x 8.4 units (10 cm each). Rings are a real distance to a crooked pith."""
    W, H = 5200, 3360
    PX = W / 13.0                       # pixels to a unit
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); x = xx / PX; y = yy / PX
    color = np.zeros((H, W, 3), np.float32); height = np.zeros((H, W), np.float32); rough = np.full((H, W), 0.46, np.float32)
    edges = [0, 1.62, 3.18, 5.02, 6.74, 8.4]
    wander = 0.012 * noise(1, W, 1, 9, 4)[0]
    for k in range(5):
        a, b = int(edges[k] * PX), int(edges[k + 1] * PX); s = slice(a, b); h = b - a
        u = x[s]; v = (y[s] - (edges[k] + edges[k + 1]) / 2)
        big = noise(h, W, 1.3, 3.2, 100 + k * 9); mid = noise_fit(h, W, 5, 16, 101 + k * 9)
        fine = noise_fit(h, W, 60, 26, 102 + k * 9)
        # where the heart of the tree ran, under or beside this board
        v0 = [0.5, -0.25, 0.9, 0.12, -0.6][k]; depth = [0.95, 0.42, 1.5, 0.36, 1.1][k]
        slope = [0.045, -0.055, 0.03, 0.07, -0.05][k]
        V = v - v0 + 0.16 * big + 0.03 * mid; D = depth + slope * (u - 6) + 0.10 * noise(h, W, 0.8, 4.2, 103 + k * 9)
        r = np.sqrt(V * V + D * D) + 0.010 * mid + 0.0025 * fine
        knots = [[(3.1, 0.35, 0.13)], [(8.9, -0.32, 0.10), (1.2, 0.2, 0.05)], [(4.4, -0.5, 0.17), (11.2, 0.45, 0.09)], [(9.9, 0.36, 0.12)], [(2.0, -0.2, 0.09), (7.0, 0.42, 0.06)]][k]
        knot = np.zeros_like(r); core = np.zeros_like(r)
        for kx, ky, kr in knots:
            d = np.sqrt(((u - kx) / 1.35) ** 2 + (v - ky) ** 2) * (1 + 0.06 * mid)
            r = r + 0.34 * kr / 0.12 * np.exp(-(d / (kr * 2.6)) ** 2) * 0.5
            inside = 1 - step(kr * 0.82, kr * 1.12, d)
            ang = np.arctan2(v - ky, (u - kx) / 1.35)
            ring = 0.5 + 0.5 * np.sin(d * 230 + 5 * mid + 1.4 * np.sin(ang * 2 + kx) + 0.8 * fine)
            split = np.exp(-(((ang + 0.35 * np.sin(d * 60) - kx * 2) % math.pi - 1.4) / 0.10) ** 2) * (d < kr * 0.85)       # knots crack as they dry
            core = np.maximum(core, inside * np.clip(0.62 + 0.22 * ring + 0.5 * split + 0.12 * fine, 0, 1)); knot = np.maximum(knot, np.exp(-(d / (kr * 1.9)) ** 2))
        freq = [23, 27, 19, 25, 21][k]
        # ring widths change with the years
        q = r * freq + 1.1 * np.sin(r * 5.1 + k) + 0.5 * np.sin(r * 17.0) + 0.05 * fine
        f = q - np.floor(q)
        late = f ** 2.6 * (1 - step(0.955, 1.0, f))                # dark, dense wood builds up and then stops short
        year = np.floor(q).astype(np.int64); tone = np.sin(year * 12.9898 + k * 7) * 43758.5453; tone = (tone - np.floor(tone)).astype(np.float32)
        late = late * (0.18 + 1.0 * blur(tone, 1.4) ** 1.7)
        streak = noise_fit(h, W, h / 2.2, 34, 104 + k * 9); streak2 = noise_fit(h, W, h / 6, 14, 105 + k * 9)
        fibre = noise_fit(h, W, h / 1.3, W / 90, 109 + k * 9)
        pores = np.clip(noise_fit(h, W, h / 1.7, W / 26, 106 + k * 9) - 0.95, 0, 1.6) * (0.35 + 1.1 * (1 - f))    # open pores: short dark strokes along the grain
        light, dark, deep = hexlin('7a5a43'), hexlin('473021'), hexlin('1a110c')
        t = np.clip(0.30 + 0.13 * [0.6, -0.5, 0.2, -0.9, 0.7][k] + 0.40 * late + 0.10 * streak2 + 0.085 * streak + 0.05 * fibre + 0.14 * big, 0, 1)[..., None]
        c = lerp(light, dark, np.clip(t * 1.5, 0, 1)); c = lerp(c, deep, np.clip(t * 1.7 - 0.85, 0, 1))
        c = c * (1 - 0.55 * np.clip(pores, 0, 1))[..., None]
        c = lerp(c, deep * 0.9, (0.82 * core + 0.30 * knot * (1 - core))[..., None])
        warm = 1 + 0.10 * noise(h, W, 1, 2, 107 + k * 9)
        c = c * np.stack([warm, np.ones_like(warm), 2 - warm], -1) ** 0.6
        color[s] = c * [0.80, 1.04, 0.70, 0.96, 0.84][k]
        # shape: hollow between boards, worn edges, pores sunk, soft wood scrubbed lower than hard
        e = np.minimum(y[s] - edges[k], edges[k + 1] - y[s]) + wander[None, :] * 0.5 + 0.006 * noise_fit(h, W, 20, 60, 108 + k * 9)
        edge = np.clip(1 - e / 0.075, 0, 1)
        hh = 0.35 * late - 0.9 * np.clip(pores, 0, 1.2) + 0.12 * streak - 4.5 * edge ** 2.4 - 13 * (1 - step(0.004, 0.022, e)) + 1.1 * big - 1.2 * knot * (1 - core) + 1.0 * core
        height[s] = hh; rough[s] += 0.10 * np.clip(pores, 0, 1) - 0.06 * late
        gap = 1 - step(0.004, 0.022, e); color[s] = lerp(color[s], hexlin('060302'), (gap * 0.96)[..., None])
        color[s] = lerp(color[s], color[s] * 0.55, (np.exp(-np.clip(e, 0, 9) / 0.05) * (1 - gap) * 0.7)[..., None])
    # ---- a life of use
    old = fbm(H, W, 3, 5, 700, 5); wear = step(0.15, 1.6, fbm(H, W, 5, 7, 710, 6, 0.62) * 0.8 + 0.25)
    color = lerp(color, color * 1.55 + 0.012, (wear * 0.5 * (0.6 + 0.4 * step(-0.5, 1, noise_fit(H, W, H / 2.4, 60, 720))))[..., None])
    oil = step(0.2, 1.4, old); color *= (1 - 0.34 * oil)[..., None]; rough -= 0.12 * oil; rough += 0.09 * wear
    cuts = Image.new('L', (W, H), 0); fineCuts = Image.new('L', (W, H), 0); d1 = ImageDraw.Draw(cuts); d2 = ImageDraw.Draw(fineCuts)
    for i in range(420):
        cx, cy = (rng.normal(9.6, 1.5), rng.normal(5.9, 1.1)) if i < 210 else (rng.normal(3.4, 0.8), rng.normal(2.2, 0.6)) if i < 270 else (rng.uniform(0, 13), rng.uniform(0, 8.4))
        ang = rng.normal(0.62, 0.22) if i < 210 else rng.normal(-0.4, 0.15) if i < 270 else rng.uniform(0, math.pi); L = min(1.3, rng.gamma(2.0, 0.19)); bend = rng.normal(0, 0.06)
        ts = np.linspace(-0.5, 0.5, 13); pts = [((cx + math.cos(ang + bend * t) * L * t) * PX, (cy + math.sin(ang + bend * t) * L * t) * PX) for t in ts]
        force = rng.uniform(40, 200) * rng.uniform(0.4, 1); wide = int(rng.choice([1, 2, 2, 3]))
        for j in range(12): d1.line(pts[j:j + 2], fill=int(force * math.sin(math.pi * (j + 0.8) / 13.6) ** 0.6), width=wide)
    for i in range(1500):
        cx, cy = rng.uniform(0, 13), rng.uniform(0, 8.4); ang = rng.normal(0.1, 0.8); L = rng.gamma(1.6, 0.22); bend = rng.normal(0, 0.5)
        pts = [((cx + math.cos(ang + bend * t) * L * t) * PX, (cy + math.sin(ang + bend * t) * L * t) * PX) for t in np.linspace(-0.5, 0.5, 7)]
        d2.line(pts, fill=int(rng.uniform(25, 130)), width=1)
    cut = blur(np.asarray(cuts, np.float32) / 255, 0.9); thin = blur(np.asarray(fineCuts, np.float32) / 255, 0.5)
    lip = np.clip(np.roll(cut, -3, 0) - cut, 0, 1)
    height += -7 * cut + 2.2 * lip - 1.4 * thin; rough += 0.18 * thin + 0.1 * cut
    color = lerp(color, hexlin('0a0504'), (cut * 0.75)[..., None]); color = color + (thin * 0.05 + lip * 0.05)[..., None] * hexlin('c08a5c')
    # rings left by a glass and a cup, a scorch, dents
    for cx, cy, R, w, p in [(3.35, 4.85, 0.37, 0.017, 0.62), (3.62, 5.02, 0.37, 0.013, 0.34), (10.9, 1.2, 0.46, 0.02, 0.42)]:
        dx, dy = x - cx, y - cy; d = np.sqrt(dx * dx + dy * dy); a = np.arctan2(dy, dx)
        uneven = 0.55 + 0.45 * np.sin(a * 1.0 + cx) + 0.25 * np.sin(a * 3 + 1.3)
        ringy = np.exp(-((d - R - 0.006 * np.sin(a * 5)) / w) ** 2) * np.clip(uneven, 0.05, 1.2) * p + 0.12 * p * (d < R)
        color *= (1 - 0.75 * np.clip(ringy, 0, 1))[..., None]; rough += 0.10 * ringy
    for i in range(130):
        cx, cy, R = rng.uniform(0, 13), rng.uniform(0, 8.4), rng.gamma(2, 0.016)
        x0, x1, y0, y1 = [int(np.clip(v, 0, m)) for v, m in ((cx * PX - R * PX * 4, W), (cx * PX + R * PX * 4, W), (cy * PX - R * PX * 4, H), (cy * PX + R * PX * 4, H))]
        if x1 > x0 and y1 > y0:
            d = np.hypot(x[y0:y1, x0:x1] - cx, y[y0:y1, x0:x1] - cy) / R; height[y0:y1, x0:x1] -= 5 * np.exp(-d * d) * rng.uniform(0.3, 1); color[y0:y1, x0:x1] *= (1 - 0.15 * np.exp(-d * d))[..., None]
    # old spills of oil: round, dark and shiny
    blots = [noise_fit(H, W, 60, 70, 800 + i) for i in range(3)]
    for i in range(26):
        cx, cy, R = rng.uniform(0, 13), rng.uniform(0, 8.4), rng.gamma(2.2, 0.05)
        d = np.hypot((x - cx) * rng.uniform(0.55, 0.9), y - cy) * (1 + 0.22 * np.clip(blots[i % 3], -1.5, 1.5)); m = (1 - step(R * 0.55, R * 1.15, d)) * rng.uniform(0.3, 1)
        color *= (1 - 0.13 * m)[..., None]; rough -= 0.10 * m
    # scuffs: where pans were dragged and water was left, the oil is gone and the wood is pale and grey
    scuff = step(0.75, 2.0, fbm(H, W, 7, 5, 740, 6, 0.66)) * (0.4 + 0.6 * step(-0.2, 1.2, noise_fit(H, W, H / 3, 50, 741)))
    grey = color.mean(-1, keepdims=True) * np.array([1.05, 1.0, 0.93], np.float32) * 1.5 + 0.02
    color = lerp(color, grey, (scuff * 0.45)[..., None]); rough += 0.14 * scuff
    save('wood_color', color * 0.95); save('wood_rough', np.clip(rough + 0.05 * fbm(H, W, 40, 60, 900, 3), 0.2, 0.9), linear=False); save16('wood_height', np.clip(height, -26, 6))

def cells(px, py, seed):
    """Distance to the nearest and second nearest of jittered points on a unit grid, and a random number for each cell"""
    ix, iy = np.floor(px).astype(np.int64), np.floor(py).astype(np.int64)
    f1 = np.full(px.shape, 9, np.float32); f2 = f1.copy(); who = np.zeros(px.shape, np.float32)
    def h(a, b, k): v = np.sin(a * 127.1 + b * 311.7 + k * 74.7 + seed) * 43758.5453; return (v - np.floor(v)).astype(np.float32)
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            cx, cy = ix + dx, iy + dy
            d = np.hypot(cx + 0.15 + 0.7 * h(cx, cy, 1) - px, cy + 0.15 + 0.7 * h(cx, cy, 2) - py).astype(np.float32)
            near = d < f1; f2 = np.where(near, f1, np.minimum(f2, d)); who = np.where(near, h(cx, cy, 3), who); f1 = np.minimum(f1, d)
    return f1, f2, who

def citrus(name, flesh, deep, pale, rind, seed, n=10):
    """One slice of fruit: rind, pith, thin walls, and the drops of juice inside each segment"""
    N = 1100; yy, xx = np.mgrid[0:N, 0:N].astype(np.float32); x = (xx - N / 2) / (N / 2); y = (yy - N / 2) / (N / 2)
    g = np.random.default_rng(seed)
    off = g.normal(0, 0.035, 2); X, Y = x - off[0] * (1 - np.hypot(x, y)), y - off[1] * (1 - np.hypot(x, y))
    R = np.hypot(x, y) / (1 + 0.012 * np.sin(3 * np.arctan2(y, x) + seed) + 0.01 * np.sin(5 * np.arctan2(y, x))); r = np.hypot(X, Y); a = (np.arctan2(Y, X) + math.pi) / (2 * math.pi)
    cuts = np.sort((np.arange(n) + g.uniform(-0.17, 0.17, n)) / n)
    best = np.full((N, N), 9, np.float32); seg = np.zeros((N, N), np.float32); mid = np.zeros((N, N), np.float32); wide = np.zeros((N, N), np.float32)
    bend = 0.006 * noise(N, N, 6, 6, seed + 1)
    for i in range(n):
        c, d = cuts[i], cuts[(i + 1) % n] + (1 if i == n - 1 else 0)
        aa = np.where(a + bend < c, a + bend + 1, a + bend); on = (aa >= c) & (aa < d)
        wall = np.minimum(aa - c, d - aa) * 2 * math.pi * r
        best = np.where(on, wall, best); seg = np.where(on, i, seg); mid = np.where(on, (aa - (c + d) / 2) * 2 * math.pi, mid); wide = np.where(on, (d - c) * math.pi, wide)
    end = 0.872 + 0.012 * np.sin(seg * 3.1); inner = 0.10 + 0.03 * np.sin(seg * 5.3)
    # rounded ends to each segment
    d = np.minimum(np.minimum(best * 1.05, end - r + 0.0 * r), r - inner); corner = np.minimum(best, end - r); d = np.where(corner < 0.05, d - 0.35 * np.clip(0.05 - best, 0, 1) * np.clip(0.06 - (end - r), 0, 1) / 0.06, d)
    pulp = step(0.007, 0.020, d)
    # juice sacs point at the middle, long and thin near it and fat by the rind
    f1, f2, who = cells(mid * r ** 0.55 * 17 + seg * 9 + 0.35 * noise(N, N, 14, 14, seed + 2), (r ** 1.25) * 8.5 + who_shift(seg) + 0.25 * noise(N, N, 9, 9, seed + 3), seed)
    skin = 1 - step(0.02, 0.15, f2 - f1)
    f, dd, pl, ri = hexlin(flesh), hexlin(deep), hexlin(pale), hexlin(rind)
    t = np.clip(0.42 + 0.36 * (who - 0.5) + 0.35 * noise(N, N, 3, 3, seed + 4) * 0.6 - 0.25 * (r - 0.5), 0, 1)
    c = lerp(f, dd, t[..., None]); c = lerp(c, c * 1.35 + pl * 0.20, (skin * 0.34)[..., None]); c *= (0.86 + 0.30 * step(0.0, 0.5, f1))[..., None]
    c = lerp(pl * (0.92 + 0.06 * noise(N, N, 40, 40, seed + 5))[..., None], c, pulp[..., None])
    c = lerp(c, lerp(pl, ri, 0.30), (step(0.90, 0.955, R) * 0.65)[..., None]); c = lerp(c, ri, step(0.952, 0.972, R)[..., None])
    h = pulp * (0.55 + 0.45 * np.clip(1 - f1 * 1.2, 0, 1) - 0.35 * skin) - 0.25 * (1 - pulp) * (r < 0.9) + 0.35 * step(0.9, 0.95, R)
    save(name + '_color', c); save16(name + '_height', h.astype(np.float32)); save(name + '_wet', pulp, linear=False)
def who_shift(seg): return seg * 0.37

def film():
    """Five frames of slide film: perforations cut out, pictures from the site's own CC0 plates"""
    H, FW = 350, 380; n = 6; W = FW * n; im = Image.new('RGB', (W, H), (34, 21, 17)); a = Image.new('L', (W, H), 255); d = ImageDraw.Draw(im); da = ImageDraw.Draw(a)
    root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/landing')
    for i, p in enumerate(['sunset', 'city', 'neon', 'sea', 'autumn', 'forest'][:n]):
        pic = Image.open(f'{root}/{p}.webp').convert('RGB'); w, h = pic.size; k = max(360 / w, 240 / h); pic = pic.resize((int(w * k) + 1, int(h * k) + 1), 3); l, t = (pic.width - 360) // 2, (pic.height - 240) // 2
        im.paste(pic.crop((l, t, l + 360, t + 240)), (i * FW + 10, 55))
        f = ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial Bold.ttf', 15); d.text((i * FW + 30, 332), f'{i + 11}', fill=(214, 150, 40), font=f); d.text((i * FW + 170, 332), 'SAFETY FILM', fill=(214, 150, 40), font=f)
    x = 14
    while x < W:
        for y in (18, 304): da.rounded_rectangle((x, y, x + 20, y + 28), 5, fill=0)
        x += 47.5
    im = im.filter(ImageFilter.GaussianBlur(0.6)); im.putalpha(a.filter(ImageFilter.GaussianBlur(0.6))); im.save(f'{OUT}/film.png'); print('film', im.size)

def card():
    """The recipe, on a card that has been in a kitchen for years: Sodium Dusk in plain words"""
    W, H = 1300, 900; g = np.random.default_rng(5)
    paper = np.ones((H, W, 3), np.float32) * hexlin('d9c9a6'); paper *= (1 + 0.035 * fbm(H, W, 90, 130, 41, 3) + 0.05 * fbm(H, W, 3, 4, 42, 4))[..., None]
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); e = np.minimum(np.minimum(xx, W - xx), np.minimum(yy, H - yy)); paper *= (1 - 0.28 * np.exp(-e / 30) * (1 + 0.6 * fbm(H, W, 12, 18, 43, 3)))[..., None]
    for cx, cy, R, p in [(980, 640, 118, 0.42), (240, 760, 40, 0.3), (1140, 180, 24, 0.35), (700, 830, 15, 0.4)]:
        dd = np.hypot(xx - cx, yy - cy) * (1 + 0.05 * noise(H, W, 8, 10, 44 + int(cx))); m = np.exp(-((dd - R) / 5) ** 2) * p * (0.6 + 0.4 * np.sin(np.arctan2(yy - cy, xx - cx) + cx)) + 0.10 * p * (dd < R)
        paper = lerp(paper, hexlin('5a3216'), np.clip(m, 0, 1)[..., None])
    for y in range(205, H, 74): paper = lerp(paper, hexlin('6f86a8'), (np.exp(-((yy - y) / 1.3) ** 2) * 0.35)[..., None])
    paper = lerp(paper, hexlin('b0413a'), (np.exp(-((yy - 131) / 1.6) ** 2) * 0.5)[..., None])
    ink = Image.new('L', (W, H), 0); path = '/System/Library/Fonts/Supplemental/Bradley Hand Bold.ttf'
    def hand(text, x, y, size):
        f = ImageFont.truetype(path, size)
        for ch in text:
            t = Image.new('L', (size * 2, size * 2), 0); ImageDraw.Draw(t).text((size // 2, size // 3), ch, fill=int(g.uniform(185, 250)), font=f); t = t.rotate(g.normal(0, 2.0), 3)
            ink.paste(255, (int(x) - size // 2, int(y + g.normal(0, 1.6)) - size // 3), t); x += f.getlength(ch) + g.normal(0, 0.8)
    hand('Sodium Dusk', 70, 40, 84)
    for i, l in enumerate(['1. A little more light', '2. Red glow round the lamps', '3. Print it like a film', '4. Bend the highlights', '5. Greens toward pine', '6. Slate in the shadows,', '    amber in the lights', '7. Leave the skin alone!', '8. Grain, a pinch']): hand(l, 80, 148 + i * 74, 58)
    k = np.asarray(ink.filter(ImageFilter.GaussianBlur(0.8)), np.float32) / 255
    paper = lerp(paper, hexlin('161c33'), (np.clip(k * (0.82 + 0.16 * noise(H, W, 60, 90, 47)), 0, 1))[..., None])
    fold = np.exp(-((xx - W * 0.52 + 3 * np.sin(yy / 90)) / 2.6) ** 2); paper *= (1 - 0.30 * fold)[..., None]
    save('card_color', paper)

def swatches():
    """The day's colors tried out on a sheet of heavy paper, one stroke each"""
    W, H = 1400, 990; paper = np.ones((H, W, 3), np.float32) * hexlin('ece6d8'); paper *= (1 + 0.03 * fbm(H, W, 70, 100, 61, 4))[..., None]; yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); g = np.random.default_rng(8)
    ink = Image.new('L', (W, H), 0)
    for i, (n, c) in enumerate([('ultramarine', '1420c4'), ('vermilion', 'e02c12'), ('amber', 'f79a08'), ('jade', '0a9a68'), ('magenta', 'cf0f7c'), ('soot', '0c0b0d')]):
        cx, cy = 250 + (i % 3) * 450, 240 + (i // 3) * 450; a = g.normal(0, 0.07); x = (xx - cx) * math.cos(a) + (yy - cy) * math.sin(a); y = -(xx - cx) * math.sin(a) + (yy - cy) * math.cos(a); y += 12 * np.sin(x / 90 + i)
        hair = noise_fit(H, W, 210, 7, 300 + i); long_ = 168 + 26 * noise_fit(H, W, 120, 3, 320 + i); body = step(82, 70, np.abs(y) + 5 * noise_fit(H, W, 14, 20, 340 + i)); start = step(-172, -160, x + 7 * hair); end = 1 - step(long_ - 95 + 60 * hair, long_ + 45 * hair, x)
        m = np.clip(body * start * end * (0.86 + 0.14 * hair + 0.10 * noise_fit(H, W, 90, 130, 360 + i)), 0, 1); paper = lerp(paper, hexlin(c) * (1 + 0.16 * hair)[..., None], m[..., None])
        ImageDraw.Draw(ink).text((cx - 120, cy + 105), n, fill=215, font=ImageFont.truetype('/System/Library/Fonts/Supplemental/Bradley Hand Bold.ttf', 56))
    paper = lerp(paper, hexlin('2a2a30'), (np.asarray(ink.filter(ImageFilter.GaussianBlur(0.9)), np.float32) / 255 * 0.85)[..., None]); e = np.minimum(np.minimum(xx, W - xx), np.minimum(yy, H - yy)); save('swatches_color', paper * (1 - 0.18 * np.exp(-e / 18))[..., None])

def leaf():
    """Veins of a leaf, u along it and v across, for color and height"""
    H, W = 500, 900; yy, xx = np.mgrid[0:H, 0:W].astype(np.float32); u = xx / W; v = (yy / H - 0.5) * 2
    side = np.abs(v); k = u * 11 - side * 3.2 - 0.6 * side ** 2; f = np.abs(k - np.round(k)); vein = np.exp(-(f / (0.045 * (1.15 - side))) ** 2) * (1 - side ** 3)
    main = np.exp(-(v / (0.045 * (1.25 - u))) ** 2); f1, f2, who = cells(u * 60, v * 17 + u * 3, 3.0); net = np.exp(-((f2 - f1) / 0.10) ** 2) * 0.35
    all_ = np.clip(np.maximum(np.maximum(vein * 0.8, main), net), 0, 1)
    save16('leaf_height', (1 - all_) * (0.7 + 0.3 * np.cos(f * math.pi)) ); save('leaf_vein', all_, linear=False)

ALL = {'wood': wood, 'orange': lambda: citrus('orange', 'e8790c', 'b84a02', 'e9c98a', 'd9660a', 5, 10), 'blood': lambda: citrus('blood', 'b01a16', '4d0410', 'e6b58c', 'cf4a12', 9, 11), 'film': film, 'card': card, 'swatches': swatches, 'leaf': leaf}
if __name__ == '__main__':
    for n in ASKED or ALL: ALL[n]()
