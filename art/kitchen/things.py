# Run inside scene.py: everything that is on the table.

# ---- The table ------------------------------------------------------------------------------------------------
PIGMENTS = {  # name: color, what it stands in, where, how wide
    'Ultramarine': ('1420c4', 'stone', (4.42, 1.72), 0.80),
    'Vermilion': ('e02c12', 'china', (4.52, -0.02), 0.56),
    'Sodium amber': ('f79a08', 'brass', (4.18, -1.66), 0.62),
    'Bone white': ('ede3cc', 'iron', (2.80, -2.80), 0.52),
    'Jade': ('0a9a68', 'celadon', (0.52, -2.72), 0.64),
    'Magenta': ('cf0f7c', 'glass', (-0.62, 2.42), 0.56),
    'Soot black': ('0c0b0d', 'cream', (1.18, 2.76), 0.47),
}
SPILLS = [(4.42 - .75, 1.0, .42, '1420c4'), (4.0, 2.75, .30, '1420c4'), (3.92, .42, .24, 'e02c12'), (4.9, -.75, .34, 'e02c12'), (3.5, -2.0, .40, 'f79a08'), (4.75, -2.3, .30, 'f79a08'), (2.2, -2.45, .30, 'ede3cc'), (-.2, -2.35, .34, '0a9a68'), (1.15, -2.3, .22, '0a9a68'), (-.25, 1.75, .36, 'cf0f7c'), (-1.2, 2.75, .22, 'cf0f7c'), (1.75, 2.5, .22, '0c0b0d'), (-1.35, -1.55, .24, 'e02c12'), (3.0, 2.35, .26, 'f79a08'), (-3.35, 1.02, .16, '1420c4'), (3.35, 1.95, .34, '1420c4'), (5.1, .85, .30, '1420c4')]

def tabletop(spills, light=1.0):
    """Oiled walnut, with powder rubbed into it where some was spilled: (x, y, how wide, color)"""
    t = Mat('wood')
    pos = t.coord('Object'); uv = t.stretch(pos, (1 / 13, 1 / 8.4, 1), move=(0.5, 0.5, 0))
    col = t.picture('wood_color', uv); hgt = t.picture('wood_height', uv, False); rgh = t.picture('wood_rough', uv, False)
    fine = t.noise(1, 6, 0.6, vec=t.stretch(pos, (9, 160, 9)))
    col = t.mix(1.0, col, t.ramp(fine, [(0.25, 0.62), (0.7, 1.06)]), 'MULTIPLY'); col = t.mix(1.0, col, (0.62, 0.58, 0.56, 1), 'MULTIPLY')
    dust = t.noise(3.2, 8, 0.72); grit = t.noise(70, 3, 0.7)
    sep = t.node('ShaderNodeSeparateXYZ', {'Vector': pos}); xyz = t.last
    for i, (x, y, r, c) in enumerate(spills):
        r *= 1.25; d = t.node('ShaderNodeVectorMath', {0: pos, 1: (x, y, 0)}, out=1, operation='DISTANCE')
        m = t.math('ADD', t.math('MULTIPLY', d, 1 / r), t.math('MULTIPLY', t.math('SUBTRACT', dust, 0.5), -3.4)); m = t.math('ADD', m, t.math('MULTIPLY', t.math('SUBTRACT', grit, 0.5), -2.2))
        k = t.ramp(m, [(0.30, 0.97), (0.60, 0.62), (1.08, 0.0)]); col = t.mix(k, col, hexlin(c)); rgh = t.mix(k, rgh, (0.95,) * 3 + (1,))
    # flour and dust lying over everything, a little greasy handling near the pan
    film_ = t.ramp(t.noise(1.1, 9, 0.7, seed=3), [(0.50, 0), (0.80, 0.13)]); col = t.mix(film_, col, (0.36, 0.31, 0.25, 1))
    smear = t.ramp(t.noise(2.4, 4, 0.55, 0.6, seed=8), [(0.42, 0.0), (0.62, 1.0)]); rough = t.math('SUBTRACT', rgh, t.math('MULTIPLY', smear, 0.10))
    shy = t.ramp(t.node('ShaderNodeRGBToBW', {'Color': col}), [(0.004, 0.0), (0.02, 0.42)])      # nothing shines down in the gaps
    if light < 1: col = t.mix(1.0, col, (light, light, light, 1), 'MULTIPLY'); shy = 0.04
    t.set(color=col, rough=rough, spec=shy, normal=t.bump(fine, 0.12, 0.010, t.bump(hgt, 0.85, 0.055)))
    return t
add('table', [(-6.5, -4.2, 0), (6.5, -4.2, 0), (6.5, 4.2, 0), (-6.5, 4.2, 0)], [(0, 1, 2, 3)], tabletop(SPILLS))

# ---- Metals, glazes, glass -----------------------------------------------------------------------------------
def copper(name, base='e89a72', tarnish='5a2a1c', hammer=4.6, dirt=0.5):
    m = Mat(name, metal=1.0); p = m.coord()
    big = m.noise(1.6, 7, 0.62, 0.4); drops = m.noise(9, 5, 0.65, 0.8, seed=2); hair = m.noise(1, 4, 0.7, vec=m.stretch(p, (3, 90, 40), (0, 0, 0.6))); hair2 = m.noise(1, 4, 0.7, vec=m.stretch(p, (70, 4, 40), (0, 0, 0.3)))
    k = m.math('ADD', m.math('MULTIPLY', big, 0.65), m.math('MULTIPLY', drops, 0.35)); dark = m.ramp(k, [(0.40, 0.0), (0.50, 0.35 * dirt), (0.66, 1.1 * dirt)])
    c = m.mix(dark, hexlin(base), hexlin(tarnish)); c = m.mix(m.ramp(drops, [(0.60, 0), (0.68, 0.35 * dirt)]), c, hexlin('a4574a'))
    r = m.math('ADD', m.math('MULTIPLY', dark, 0.30), m.ramp(hair, [(0.3, 0.12), (0.75, 0.27)]))
    dents = m.cells(hammer, feature='SMOOTH_F1', smooth=0.35, rand=0.85) if hammer else big
    n = m.bump(dents, 0.85 if hammer else 0.1, 0.075); n = m.bump(m.math('ADD', hair, hair2), 0.10, 0.006, n)
    return m.set(color=c, rough=r, normal=n)
RIVET = Mat('rivet', metal=1.0, color=hexlin('d98a62'), rough=0.24); RIVET.set(normal=RIVET.bump(RIVET.noise(20, 3), 0.15, 0.01))
COPPER = copper('copper'); INNER = copper('inner copper', 'efa582', '7a3a28', 4.2, 0.42); BRASS = copper('brass', 'e0b45c', '4d3312', 0, 0.55); BRASSBOWL = copper('brass bowl', 'e6b95e', '5a3b14', 7, 0.45)
IRON = Mat('iron', color=(0.018, 0.017, 0.017, 1), rough=0.52, spec=0.5); IRON.set(normal=IRON.bump(IRON.noise(38, 4, 0.6), 0.35, 0.01))
STEEL = Mat('steel', metal=1.0, color=(0.62, 0.62, 0.63, 1), aniso=0.55); STEEL.set(rough=STEEL.math('ADD', STEEL.ramp(STEEL.noise(1, 5, 0.7, vec=STEEL.stretch(STEEL.coord(), (5, 190, 1))), [(0.3, 0.20), (0.7, 0.38)]), STEEL.ramp(STEEL.noise(5, 4, 0.6, 0.6), [(0.45, 0.0), (0.7, 0.16)])), normal=STEEL.bump(STEEL.noise(1, 5, 0.7, vec=STEEL.stretch(STEEL.coord(), (5, 190, 1))), 0.08, 0.004))

def glaze(name, color, speck='2a1a10', edge='6b4a30', rough=0.22, specks=0.62, H=0.5, flow=None):
    m = Mat(name, spec=0.5); p = m.coord(); z = m.node('ShaderNodeSeparateXYZ', {'Vector': p}, out=2)
    c = m.mix(m.ramp(m.noise(3, 5, 0.6), [(0.35, 0.0), (0.7, 0.30)]), hexlin(color), hexlin(flow or color)); c = m.mix(m.ramp(m.noise(46, 2, 0.5, seed=1), [(specks, 0), (specks + 0.03, 0.8)]), c, hexlin(speck))
    top = m.math('ADD', z, m.math('MULTIPLY', m.math('SUBTRACT', m.noise(6, 4), 0.5), 0.05 * H / 0.5)); c = m.mix(m.ramp(m.math('DIVIDE', top, H), [(0.93, 0), (0.985, 0.9)]), c, hexlin(edge))
    return m.set(color=c, rough=m.ramp(m.noise(7, 4, 0.6, seed=4), [(0.3, rough), (0.75, rough + 0.16)]), normal=m.bump(m.noise(5, 3, 0.5, seed=2), 0.12, 0.03), coat=0.35, coatRough=0.08)
GLASS = Mat('glass')
def clear(m, tint=(0.96, 0.98, 0.97, 1), rough=0.02):
    """Glass that lets light through onto what is behind it, without waiting for caustics"""
    g = m.node('ShaderNodeBsdfGlass', {'Color': tint, 'Roughness': rough, 'IOR': 1.47, 'Normal': m.bump(m.noise(3, 2), 0.05, 0.05)}); tr = m.node('ShaderNodeBsdfTransparent', {'Color': tint}); lp = m.node('ShaderNodeLightPath', out=1)
    lp2 = m.last.outputs[1]; return m.surface(m.node('ShaderNodeMixShader', {0: lp2, 1: g, 2: tr}))
clear(GLASS)
WARES = {'stone': glaze('stone', '23262b', '0b0b0c', '5b4632', 0.34, 0.6, 0.62, '3a4048'), 'china': glaze('china', 'e4dfd2', 'b9ab92', 'c9bda2', 0.12, 0.72, 0.42), 'brass': BRASSBOWL, 'iron': glaze('iron bowl', '141314', '2d2a28', '3a2c22', 0.42, 0.58, 0.4), 'celadon': glaze('celadon', '9fb8a2', '4b5a48', '8a6a48', 0.10, 0.70, 0.5, '7fa08c'), 'glass': GLASS, 'cream': glaze('cream', 'd8c6a4', '6b4a2c', '7a5232', 0.2, 0.585, 0.38, 'c9b48c')}

# ---- Powder ---------------------------------------------------------------------------------------------------
def powder(name, color, fleck=0.35):
    m = Mat('powder ' + name, rough=1.0, spec=0.12, sheen=0.35, sheenRough=0.6); c = hexlin(color); lum = max(c[:3])
    deep = tuple(v * 0.62 for v in c[:3]) + (1,); lift = tuple(min(1, v * 1.12 + 0.02 * lum) for v in c[:3]) + (1,)
    k = m.ramp(m.noise(9, 6, 0.7), [(0.32, deep), (0.52, c), (0.74, lift)])
    speck = m.node('ShaderNodeTexVoronoi', {'Vector': m.coord(), 'Scale': 95.0}, out=1); g = m.node('ShaderNodeSeparateXYZ', {'Vector': speck}); k = m.mix(1.0, k, m.ramp(g, [(0.0, 0.66), (0.6, 1.0), (1.0, 1.22)]), 'MULTIPLY')
    n = m.bump(m.noise(15, 9, 0.72), 0.7, 0.045); n = m.bump(m.cells(70), 0.8, -0.012, n); n = m.bump(m.noise(170, 3, 0.8), 0.7, 0.008, n)
    return m.set(color=k, normal=n).tell(1)
POWDER = {n: powder(n, c) for n, (c, *_) in PIGMENTS.items()}
GRAIN = [lump(i, 0.95, 1) for i in range(6)]
def scatter(name, protos, xs, ys, zs, sizes, mat, flat=1.0):
    """Thousands of small copies, each turned its own way"""
    V, F, k = [], [], 0; n = len(xs); which = rng.integers(0, len(protos), n)
    for w, p in enumerate(protos):
        i = np.nonzero(which == w)[0]
        if not len(i): continue
        v = np.array([q.co for q in p.data.vertices]); f = np.array([tuple(q.vertices) for q in p.data.polygons])
        q = rng.normal(size=(len(i), 4)); q /= np.linalg.norm(q, axis=1, keepdims=True); a, b, c, d = q.T
        R = np.stack([1 - 2 * (c * c + d * d), 2 * (b * c - a * d), 2 * (b * d + a * c), 2 * (b * c + a * d), 1 - 2 * (b * b + d * d), 2 * (c * d - a * b), 2 * (b * d - a * c), 2 * (c * d + a * b), 1 - 2 * (b * b + c * c)], -1).reshape(-1, 3, 3)
        W = np.einsum('nij,vj->nvi', R, v) * sizes[i][:, None, None] * np.array([1, 1, flat]); W += np.stack([xs[i], ys[i], zs[i]], -1)[:, None, :]
        F.append((f[None] + (np.arange(len(i)) * len(v))[:, None, None] + k).reshape(-1, 3)); V.append(W.reshape(-1, 3)); k += len(i) * len(v)
    V, F = np.concatenate(V), np.concatenate(F); me = bpy.data.meshes.new(name); me.vertices.add(len(V)); me.vertices.foreach_set('co', V.astype(np.float32).ravel()); me.loops.add(len(F) * 3); me.loops.foreach_set('vertex_index', F.astype(np.int32).ravel()); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(len(F), dtype=np.int32) * 3); me.update(); me.validate()
    me.polygons.foreach_set('use_smooth', np.ones(len(F), bool)); me.materials.append(mat.m); o = bpy.data.objects.new(name, me); C.objects.link(o); return o
def heap(name, x, y, z, R, peak, mat, seed, scoop=None, base=-0.02, slope=0.86, slump=0.09):
    """A pile that has slid to rest: straight sides, a slumped top, small avalanches, and a bite where a spoon went in"""
    n, m = 150, 380; v = []
    for i in range(n):
        q = i / (n - 1)
        for j in range(m):
            a = 2 * math.pi * j / m; px, py = q * R * math.cos(a), q * R * math.sin(a); ox, oy = px / R, py / R
            lean = 1 - 0.10 * math.cos(a - seed); h = peak * max(0, 1 - q * lean) ** slope
            h += 0.20 * peak * fbm(ox, oy, 1.3, seed) * (1 - q ** 3) - slump * peak * math.exp(-(q / 0.2) ** 2)
            crack = 1 - min(1, abs(fbm(ox, oy, 2.3, seed + 3, 4, 0.6)) * 3.2); h -= 0.045 * peak * crack ** 1.6 * (0.3 + 0.7 * (1 - q))       # small slips
            if scoop:
                sx, sy, sr, sd = scoop; d = math.hypot(ox - sx, oy - sy) / sr + 0.10 * fbm(ox, oy, 5, seed + 9, 4, 0.65); cut = max(0, 1 - d); h -= sd * peak * min(1, cut * 3.4) ** 0.8 * (0.72 + 0.28 * min(1, cut * 1.6))
            h += R * (0.034 * fbm(ox, oy, 3.4, seed + 5, 6, 0.6) + 0.008 * fbm(ox, oy, 15, seed + 6, 3, 0.7)) * (1 if q < 0.97 else 0.4)
            v.append((px, py, max(base, h)))
    o = add(name, v, grid(n, m, True), mat); o.location = (x, y, z); return o
def bowl(x, y, R, H, mat, seed, foot=0.5, fill=0.62, thick=0.045):
    k = lambda u: (foot * R + (R - foot * R) * math.sin(u * math.pi / 2) ** 0.85, H * u ** 1.75)
    outer = [(0.001, 0.01), (foot * R * 0.9, 0.0)] + [k(u) for u in np.linspace(0, 1, 26)]; rim = [(R - thick * 0.12, H + thick * 0.32), (R - thick * 0.5, H + thick * 0.46), (R - thick * 0.88, H + thick * 0.3)]
    inner = [(max(0.001, k(u)[0] - thick), max(thick * 1.4, k(u)[1] + thick * 0.2)) for u in np.linspace(1, 0, 26)] + [(foot * R * 0.5, thick * 1.3), (0.001, thick * 1.3)]
    o = lathe('bowl', outer + rim + inner, mat, 160, 0.006, seed); place(o, x, y, 0, seed)
    u = fill ** (1 / 1.75); return k(u)[0] - thick, H * fill
def ware_of(kind): return {'stone': (0.62, 0.50, 0.55), 'china': (0.42, 0.42, 0.55), 'brass': (0.40, 0.60, 0.5), 'iron': (0.40, 0.55, 0.55), 'celadon': (0.50, 0.46, 0.6), 'glass': (0.44, 0.56, 0.6), 'cream': (0.38, 0.5, 0.55)}[kind]
PLACES = {}
for i, (n, (c, kind, (x, y), R)) in enumerate(PIGMENTS.items()):
    H, foot, fill = ware_of(kind); r, z = bowl(x, y, R, H, WARES[kind], i + 1.3, foot, fill)
    a = math.atan2(POT[1] - y, POT[0] - x) + [0.3, -0.5, 0.2, 0.4, -0.3, 0.5, -0.2][i]
    peak = R * [0.62, 0.55, 0.60, 0.50, 0.58, 0.52, 0.46][i]; heap('heap ' + n, x, y, z, r + 0.015, peak, POWDER[n], i * 3 + 2, (math.cos(a) * 0.45, math.sin(a) * 0.45, 0.50, 0.50) if i in (0, 2, 4) else None); PLACES[n] = (x, y, z + peak * 0.5, R)
    # dust on the rim and inside the wall, clods on the pile
    k = 1100; an = rng.uniform(0, 6.283, k); rr = r + rng.beta(1, 2.4, k) * (R - r) * 0.98; frac = np.clip((rr - r) / max(1e-3, R - r), 0, 1)
    scatter('dusted ' + n, GRAIN, x + rr * np.cos(an), y + rr * np.sin(an), z + frac ** 1.3 * (H - z) + 0.012, rng.gamma(2, 0.0035, k) + 0.002, POWDER[n])
    k = 420; an = rng.uniform(0, 6.283, k); q = np.sqrt(rng.uniform(0.02, 0.95, k)); scatter('clods ' + n, GRAIN, x + q * r * np.cos(an), y + q * r * np.sin(an), z + peak * (1 - q) ** 0.92 * 0.93 + 0.004, np.minimum(0.026, rng.gamma(1.3, 0.0042, k) + 0.003), POWDER[n])
BY = {c: n for n, (c, *_) in PIGMENTS.items()}
for i, (x, y, r, c) in enumerate(SPILLS):
    k = int(4200 * (r / 0.3) ** 1.5); an = rng.uniform(0, 6.283, k); q = np.abs(rng.normal(0, r * 0.62, k)); wob = 1 + 0.35 * np.sin(an * 2 + i) + 0.2 * np.sin(an * 5 + i * 2); px, py = x + q * np.cos(an) * wob, y + q * np.sin(an) * wob
    s = np.minimum(0.03, rng.gamma(1.5, 0.0035, k) + 0.0022); scatter(f'spill {i}', GRAIN, px, py, s * 0.4, s, POWDER[BY[c]])

# ---- The pan, on its iron stand, over the fire -------------------------------------------------------------------
P = [(0.001, 0.0), (1.18, 0.0), (1.30, 0.05), (1.38, 0.16)] + [(1.38 + 0.44 * u, 0.16 + 1.0 * u) for u in np.linspace(0.04, 1, 24)]
rim = [(1.86 + 0.052 * math.cos(a), 1.19 + 0.052 * math.sin(a)) for a in np.linspace(-0.8 * math.pi, 0.75 * math.pi, 18)]
Q = [(1.79 - 0.44 * u, 1.16 - 0.98 * u) for u in np.linspace(0.02, 1, 40)] + [(1.27, 0.07), (1.16, 0.035), (0.001, 0.03)]
pan = lathe('pan', P + rim, COPPER, 320, 0.0016, 1); place(pan, *POT, LIFT); pan2 = lathe('pan inside', [rim[-1]] + Q, INNER, 320, 0.0016, 1); place(pan2, *POT, LIFT)
def inside(z): return 1.79 - 0.44 * (1.16 - (z - LIFT)) / 0.98
LR = inside(LEVEL) + 0.004
LIQUID = Mat('in the pan', color=(0.35, 0.35, 0.35, 1), rough=0.22, spec=0.5, coat=0.5, coatRough=0.06, glow=1.0, glowColor=(1, 1, 1, 1)).tell(0)
w = LIQUID; LIQUID.set(normal=w.bump(w.noise(2.1, 2, 0.4, 0.8), 0.30, 0.05))
v = [(0, 0, 0)] if False else []; n, m = 60, 200
for i in range(n):
    q = max(1e-3, i / (n - 1))
    for j in range(m): a = 2 * math.pi * j / m; v.append((q * LR * math.cos(a), q * LR * math.sin(a), 0.035 * max(0, (q - 0.955) / 0.045) ** 2))
liquid = add('liquid', v, grid(n, m, True), LIQUID); liquid.location = (*POT, LEVEL); liquid.lightgroup = 'pan'
# splashes and a drying line on the wall above it
k = 260; an = rng.uniform(0, 6.283, k); zz = LEVEL + 0.02 + rng.gamma(1.3, 0.055, k)
# handles: brass loops, riveted
for a0 in (0.62, 0.62 + math.pi):
    pts = [(1.78, -0.36, 1.02), (1.98, -0.37, 1.10), (2.22, -0.29, 1.17), (2.33, 0.0, 1.19), (2.22, 0.29, 1.17), (1.98, 0.37, 1.10), (1.78, 0.36, 1.02)]
    h = tube('handle', curve(pts, 12), lambda u: 0.060 + 0.022 * math.sin(u * math.pi), BRASS, 18); place(h, *POT, LIFT, a0)
    for s in (-1, 1):
        plate = lathe('plate', [(0.001, 0.035), (0.13, 0.03), (0.15, 0.0)], BRASS, 40); plate.parent = h; plate.location = (1.80, s * 0.36, 1.0); plate.rotation_euler = (0, math.pi / 2 - 0.35, 0); plate.scale = (1.2, 0.95, 1)
        for d in (-0.07, 0.07): b = lathe('rivet', [(0.001, 0.030), (0.022, 0.027), (0.040, 0.017), (0.050, 0.004), (0.052, -0.01)], RIVET, 32); b.parent = h; rr = 1.722; b.location = (math.sqrt(rr * rr - (s * 0.36 + d) ** 2), s * 0.36 + d, 1.02); b.rotation_euler = (0, -1.15, math.atan2(s * 0.36 + d, rr))
# iron stand: a ring and four feet reaching out past the pan
place(tube('ring', [(1.15 * math.cos(a), 1.15 * math.sin(a), 0) for a in np.linspace(0, 2 * math.pi, 90)], 0.07, IRON, 12, 0.7), *POT, LIFT - 0.06)
for a in (0.05, 1.62, 3.19, 4.76):
    bar = tube('foot', curve([(0.95, 0, 0.0), (1.35, 0, 0.0), (1.5, 0, -0.04), (1.56, 0, -0.12), (1.58, 0, -0.22)], 8), lambda u: 0.066 - 0.010 * u, IRON, 12, 0.85); place(bar, *POT, LIFT - 0.055, a)

# ---- Board, knife, fruit ----------------------------------------------------------------------------------------
BOARD = Mat('board'); p = BOARD.coord(); uvb = BOARD.stretch(p, (1 / 9, 1 / 5, 1), move=(0.33, 0.62, 0)); bc = BOARD.picture('wood_color', uvb)
bc = BOARD.mix(1.0, bc, (1.5, 1.22, 0.92, 1), 'MULTIPLY'); bc = BOARD.mix(BOARD.ramp(BOARD.noise(1.6, 6, 0.6, seed=2), [(0.45, 0), (0.75, 0.55)]), bc, hexlin('3a2012')); juice = BOARD.ramp(BOARD.noise(1.9, 5, 0.6, 0.5, seed=6), [(0.55, 0), (0.60, 0.45)]); bc = BOARD.mix(juice, bc, hexlin('6a2a10'))
BOARD.set(color=bc, rough=BOARD.math('SUBTRACT', 0.58, BOARD.math('MULTIPLY', juice, 0.7)), normal=BOARD.bump(BOARD.picture('wood_height', uvb, False), 0.6, 0.03), spec=0.45)
def slab(w, h, r, z, mat):
    pts = []
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 1), (-w / 2 + r, -h / 2 + r, 2), (w / 2 - r, -h / 2 + r, 3)): pts += [(cx + r * math.cos((a0 + k / 14) * math.pi / 2), cy + r * math.sin((a0 + k / 14) * math.pi / 2)) for k in range(15)]
    n = len(pts); return bevel(add('slab', [(x, y, 0) for x, y in pts] + [(x, y, z) for x, y in pts], [tuple(range(n))[::-1], tuple(range(n, 2 * n))] + [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)], mat, False), 0.035, 4)
BT, BX, BY_ = -0.17, -4.25, -2.52
board = place(slab(3.3, 2.15, 0.22, 0.24, BOARD), BX, BY_, 0, BT)
def on_board(x, y, z=0.24): c, s = math.cos(BT), math.sin(BT); return BX + x * c - y * s, BY_ + x * s + y * c, z
def fruit(name):
    m = Mat(name, spec=0.5); u = m.node('ShaderNodeUVMap'); c = m.picture(name + '_color', u); wet = m.picture(name + '_wet', u, False)
    return m.set(color=c, rough=m.ramp(wet, [(0, 0.5), (1, 0.16)]), sss=0.35, sssR=(0.9, 0.35, 0.12), sssS=0.09, coat=m.math('MULTIPLY', wet, 0.8), coatRough=0.05, normal=m.bump(m.picture(name + '_height', u, False), 0.75, 0.05))
def slice_(mat, R, z, seed, cut=1.0):
    """A round of fruit. Slightly domed, uneven at the edge; cut < 1 leaves only part of it"""
    n, m = 40, 150; v, uv = [], []
    for i in range(n):
        q = i / (n - 1)
        for j in range(m): a = 2 * math.pi * j / m; e = 1 + 0.012 * math.sin(3 * a + seed); v.append((q * R * e * math.cos(a), q * R * e * math.sin(a), z + 0.012 * fbm(q * math.cos(a), q * math.sin(a), 2, seed) - 0.02 * max(0, q - 0.95) / 0.05)); uv.append((0.5 + 0.489 * q * math.cos(a), 0.5 + 0.489 * q * math.sin(a)))
    for zz, k in ((z * 0.7, 1.012), (z * 0.3, 1.012), (0, 0.985)):
        for j in range(m): a = 2 * math.pi * j / m; e = 1 + 0.012 * math.sin(3 * a + seed); v.append((k * R * e * math.cos(a), k * R * e * math.sin(a), zz)); uv.append((0.5 + 0.4995 * math.cos(a), 0.5 + 0.4995 * math.sin(a)))
    return add('slice', v, grid(n + 3, m, True), mat, uv=uv)
ORANGE, BLOOD = fruit('orange'), fruit('blood')
def half(mat, R, seed):
    top = slice_(mat, R, R * 0.96, seed); skin = lathe('skin', [(0.001, 0)] + [(R * 1.012 * math.sin(a), R * 0.96 - R * 0.96 * math.cos(a) * 1.0) for a in np.linspace(0.1, math.pi / 2, 24)], RIND, 120); skin.parent = top; return top
RIND = Mat('rind', color=hexlin('d9640c'), rough=0.38, sss=0.2, sssS=0.05, sssR=(1, 0.4, 0.1)); RIND.set(normal=RIND.bump(RIND.cells(26, feature='SMOOTH_F1', smooth=0.5), 0.35, 0.02))
place(half(BLOOD, 0.44, 2), *on_board(-0.98, 0.30), 0.7, (0.10, -0.06)); place(slice_(ORANGE, 0.45, 0.09, 1), *on_board(0.05, 0.42), 0.4); place(slice_(BLOOD, 0.42, 0.075, 4), *on_board(0.50, -0.02, 0.29), 1.9, (0.16, -0.12)); place(slice_(ORANGE, 0.43, 0.08, 6), *on_board(0.98, -0.42, 0.27), 2.9, (0.10, -0.13)); place(slice_(BLOOD, 0.41, 0.07, 9), *on_board(-0.10, -0.52), 4.2); place(half(ORANGE, 0.46, 3), *on_board(-1.02, -0.70), 2.4, (-0.05, 0.05))
place(slice_(ORANGE, 0.43, 0.075, 12), -1.80, -1.98, 0.0, 1.1)

HANDLE = Mat('handle', rough=0.34, coat=0.3, coatRough=0.15); hw = HANDLE.noise(1, 6, 0.6, 0.6, vec=HANDLE.stretch(HANDLE.coord(), (2.2, 26, 26))); HANDLE.set(color=HANDLE.ramp(hw, [(0.3, hexlin('6b3a1c')), (0.55, hexlin('a4693a')), (0.8, hexlin('cf9c62'))]), normal=HANDLE.bump(hw, 0.2, 0.01))
def knife():
    """A cook's knife lying flat: a wedge of steel, a bolster, a wooden handle with three pins"""
    L = 2.15; n = 70; v = []
    for i in range(n):
        u = i / (n - 1); spine = 0.225 - 0.055 * u ** 3 - 0.16 * max(0, u - 0.86) ** 1.5 * 8; edge = -0.215 + 0.03 * u + 0.286 * u ** 4.2; spine = max(spine, edge + 0.002)
        for w, z in ((0, 0.024), (0.12, 0.026), (0.72, 0.012), (0.955, 0.0035), (1.0, 0.0005)): v.append((u * L, spine + (edge - spine) * w, 0.03 + z * (1 - 0.35 * u)))
        for w, z in ((1.0, -0.0005), (0.72, -0.012), (0.0, -0.024)): v.append((u * L, spine + (edge - spine) * w, 0.03 + z * (1 - 0.35 * u)))
    b = add('blade', v, grid(n, 8, True) + [tuple(range(8)), tuple(range((n - 1) * 8, n * 8))[::-1]], STEEL); mod = b.modifiers.new('e', 'EDGE_SPLIT'); mod.split_angle = 0.25
    out = [(-0.02, 0.105), (-0.12, 0.115), (-0.35, 0.10), (-0.7, 0.092), (-1.0, 0.105), (-1.18, 0.125), (-1.30, 0.10), (-1.33, 0.0), (-1.27, -0.15), (-1.12, -0.175), (-0.85, -0.11), (-0.5, -0.12), (-0.2, -0.13), (-0.02, -0.125)]
    pts = [(p[0], p[1]) for p in curve([(*q, 0) for q in out], 8)]; m = len(pts); h = add('grip', [(x, y, 0.0) for x, y in pts] + [(x, y, 0.125) for x, y in pts], [tuple(range(m)), tuple(range(m, 2 * m))[::-1]] + [(i, i + m, (i + 1) % m + m, (i + 1) % m) for i in range(m)], HANDLE, True); bevel(h, 0.035, 5); h.parent = b
    bol = slab(0.13, 0.26, 0.03, 0.13, STEEL); bol.parent = b; bol.location = (-0.02, -0.01, 0)
    for x in (-0.25, -0.62, -1.0): q = lathe('pin', [(0.001, 0.129), (0.033, 0.129), (0.037, 0.12)], BRASS, 24); q.parent = b; q.location = (x, -0.01, 0)
    return b
KNIFE = (-1.548, -2.595, 2.967, 0.80)   # where the heel of the blade is, the way the tip points, the size: the blade rests on the board's edge and the butt of the handle on the table, clear of the citrus, the bowls and the words
place(knife(), KNIFE[0], KNIFE[1], 0.128, KNIFE[2], (0, -0.12), KNIFE[3])
def off_knife(xs, ys, by=0.05):
    """Small things that would lie inside the handle, where it is low, are moved to its nearer side"""
    c, s = math.cos(KNIFE[2]), math.sin(KNIFE[2]); dx, dy = xs - KNIFE[0], ys - KNIFE[1]; a, b = dx * c + dy * s, -dx * s + dy * c; w = 0.18 + by
    hit = (a > -1.12) & (a < -0.35) & (np.abs(b) < w); b = np.where(hit, np.where(b < 0, -w, w), b); return KNIFE[0] + a * c - b * s, KNIFE[1] + a * s + b * c

# ---- Pomegranate ------------------------------------------------------------------------------------------------
ARIL = Mat('aril', color=hexlin('b30a1c'), rough=0.08, sss=0.55, sssS=0.06, sssR=(1, 0.12, 0.10), coat=0.6, coatRough=0.03, spec=0.6); PITH = Mat('pith', rough=0.6, sss=0.25, sssS=0.05); PITH.set(color=PITH.ramp(PITH.noise(4, 5), [(0.3, hexlin('e8cf9c')), (0.7, hexlin('d8a878'))]), normal=PITH.bump(PITH.noise(9, 4), 0.4, 0.03))
HUSK = Mat('husk', rough=0.36, coat=0.2); HUSK.set(color=HUSK.ramp(HUSK.noise(2.4, 7, 0.65), [(0.3, hexlin('6d0f16')), (0.55, hexlin('a32220')), (0.75, hexlin('c4673a'))]), normal=HUSK.bump(HUSK.noise(16, 5), 0.18, 0.02))
SEED = [lump(20 + i, 0.16, 2) for i in range(4)]
for s in SEED:
    for v in s.data.vertices: v.co.z *= 1.35; v.co.x *= 0.88 - 0.16 * v.co.z / 1.3
def pomegranate(x, y, R, turn):
    c = lathe('husk', [(0.001, 0)] + [(R * math.sin(a), R * 0.9 - R * 0.9 * math.cos(a)) for a in np.linspace(0.1, 1.62, 24)] + [(R * 0.93, R * 0.93), (R * 0.87, R * 0.89)], HUSK, 120, 0.012, 2); place(c, x, y, 0, turn)
    f = lathe('pith', [(0.001, R * 0.80), (R * 0.35, R * 0.78), (R * 0.88, R * 0.885)], PITH, 90); place(f, x, y, 0, turn); xs, ys = [], []; walls = [0.2, 1.25, 2.45, 3.4, 4.6, 5.5]; tries = 0
    while tries < 9000 and len(xs) < 130:
        tries += 1; a = random.uniform(0, 6.283); q = R * math.sqrt(random.uniform(0.02, 0.70)); px, py = q * math.cos(a), q * math.sin(a)
        gap = min(abs((a - w + math.pi) % (2 * math.pi) - math.pi) for w in walls) * q
        if gap < 0.052 or q < R * 0.17: continue
        if all((px - u) ** 2 + (py - w) ** 2 > 0.064 ** 2 for u, w in zip(xs, ys)): xs.append(px); ys.append(py)
    xs, ys = np.array(xs), np.array(ys); k = len(xs); scatter('arils', SEED, x + xs, y + ys, R * 0.86 + 0.10 * (1 - (xs ** 2 + ys ** 2) / R ** 2) * R + rng.normal(0, 0.008, k), rng.normal(0.044, 0.004, k), ARIL)
pomegranate(4.98, -2.98, 0.56, 0.4)
xs = np.array([4.15, 4.02, 4.28, 3.78, 3.62, 4.4, -2.4, -2.36, 3.95]); ys = np.array([-2.78, -2.98, -3.1, -2.72, -3.12, -2.56, -1.65, -2.12, -3.25]); xs, ys = off_knife(xs, ys); scatter('loose arils', SEED, xs, ys, np.full(9, 0.038), rng.normal(0.045, 0.004, 9), ARIL)

# ---- Linen, leaves, card, film, gels -----------------------------------------------------------------------------
LINEN = Mat('linen', rough=0.95, sheen=0.25, spec=0.1); lu = LINEN.node('ShaderNodeUVMap'); wx = LINEN.node('ShaderNodeTexWave', {'Vector': lu, 'Scale': 74.0, 'Distortion': 2.2, 'Detail': 3.0, 'Detail Scale': 3.0}, out=1, bands_direction='X'); wy = LINEN.node('ShaderNodeTexWave', {'Vector': lu, 'Scale': 74.0, 'Distortion': 2.2, 'Detail': 3.0, 'Detail Scale': 3.0}, out=1, bands_direction='Y'); weave = LINEN.math('MULTIPLY', wx, wy)
sx = LINEN.node('ShaderNodeSeparateXYZ', {'Vector': lu}); lx = LINEN.last.outputs[0]; ly = LINEN.last.outputs[1]
stripe = LINEN.math('MAXIMUM', LINEN.ramp(LINEN.math('ABSOLUTE', LINEN.math('SUBTRACT', lx, 0.12)), [(0.0, 1), (0.018, 1), (0.0205, 0)]), LINEN.ramp(LINEN.math('ABSOLUTE', LINEN.math('SUBTRACT', lx, 0.165)), [(0.0, 1), (0.005, 1), (0.0075, 0)]))
lc = LINEN.mix(LINEN.ramp(LINEN.noise(1.6, 6, 0.65), [(0.35, 0), (0.75, 0.5)]), hexlin('b9ae9a'), hexlin('8f8168')); lc = LINEN.mix(LINEN.math('MULTIPLY', stripe, 0.8), lc, hexlin('2a3a5e')); lc = LINEN.mix(LINEN.ramp(LINEN.noise(3.1, 5, 0.6, seed=9), [(0.62, 0), (0.67, 0.6)]), lc, hexlin('b5530e')); lc = LINEN.mix(0.45, lc, LINEN.mix(1.0, lc, LINEN.ramp(weave, [(0.0, 0.35), (0.6, 1.1)]), 'MULTIPLY'))
LINEN.set(color=lc, normal=LINEN.bump(weave, 0.45, 0.010))
if os.path.exists(f'{WORK}/linen.npy'):
    V = np.load(f'{WORK}/linen.npy'); n = int(round(math.sqrt(len(V)))); uvs = [(i / (n - 1), j / (n - 1)) for i in range(n) for j in range(n)]
    o = add('linen', V, grid(n, n), LINEN, uv=uvs); mod = o.modifiers.new('s', 'SOLIDIFY'); mod.thickness = 0.016; mod.offset = 1; mod = o.modifiers.new('u', 'SUBSURF'); mod.levels = mod.render_levels = 1; place(o, -4.85, 2.75, 0.012, 0.35)

def leaves(name, base, vein, back):
    m = Mat(name, spec=0.35, rough=0.52, coat=0.0); u = m.node('ShaderNodeUVMap'); k = m.picture('leaf_vein', u, False); c = m.mix(m.ramp(m.noise(2.2, 5), [(0.35, 0), (0.75, 1)]), hexlin(base), hexlin(back)); c = m.mix(m.math('MULTIPLY', k, 0.30), c, hexlin(vein)); return m.set(color=c, sss=0.12, sssS=0.03, sssR=(0.4, 1, 0.2), normal=m.bump(m.picture('leaf_height', u, False), 0.32, 0.02))
BAY, SAGE = leaves('bay', '33421a', '8f9a55', '4f5a24'), leaves('sage', '5d7058', 'a9b69a', '74866a')
def leaf_(L, W, mat, seed, curl=0.25, point=1.0):
    n, m = 44, 21; v, uv = [], []; g = random.Random(seed); tw = g.uniform(-0.25, 0.25); ph = g.uniform(0, 6)
    for i in range(n):
        u = i / (n - 1); w = W * (math.sin(math.pi * u ** (0.82 * point)) ** 0.85 + 0.012)
        for j in range(m):
            s = j / (m - 1) * 2 - 1; y = s * w; z = curl * L * (0.5 * (u - 0.45) ** 2 * 1.6) + abs(s) ** 1.6 * w * 0.35 + 0.05 * W * math.sin(u * 17 + ph + s * 2) * abs(s) + tw * y * u
            v.append((u * L, y + 0.06 * L * math.sin(u * 2.4 + ph), z)); uv.append((u, 0.5 + 0.5 * s))
    return add('leaf', v, grid(n, m), mat, uv=uv)
STEM = Mat('stem', color=hexlin('4a4a22'), rough=0.6)
def sprig(x, y, z, turn, L, mat, k, seed, size):
    g = random.Random(seed); e = bpy.data.objects.new('sprig', None); C.objects.link(e); line = curve([(0, 0, 0.03), (L * 0.35, 0.05 * L * g.uniform(-1, 1), 0.07), (L * 0.7, 0.10 * L * g.uniform(-1, 1), 0.09), (L, 0.16 * L * g.uniform(-1, 1), 0.10)], 10); s = tube('stem', line, lambda u: 0.016 * (1 - 0.6 * u), STEM, 8); s.parent = e
    for i in range(k):
        u = 0.12 + 0.86 * i / (k - 1); p = line[int(u * (len(line) - 1))]; side = 1 if i % 2 else -1; l = size * (1.15 - 0.55 * u) * g.uniform(0.85, 1.15); o = leaf_(l, l * 0.24, mat, seed * 50 + i, 0.5); o.parent = e; o.location = p; o.rotation_euler = (side * g.uniform(0.1, 0.5), -g.uniform(0.05, 0.35), side * g.uniform(0.5, 0.95) * (1 - 0.5 * u))
    return place(e, x, y, z, turn)
for x, y, z, a, s, k in ((-4.05, 1.95, 0.10, 0.5, 0.78, 1), (-3.72, 1.62, 0.13, -0.7, 0.70, 2), (-4.62, 1.42, 0.02, 2.6, 0.66, 3), (-1.55, -1.35, 0.01, 0.3, 0.62, 5), (3.25, 3.05, 0.01, 1.1, 0.70, 6)): place(leaf_(s, s * 0.23, BAY, k, 0.3), x, y, z, a, (0.08 * (k % 3 - 1), -0.05))
sprig(-5.35, 1.75, 0.16, 0.62, 1.55, SAGE, 9, 3, 0.55); sprig(-2.75, -1.98, 0.27, 2.86, 1.05, SAGE, 7, 8, 0.36)

CARD = Mat('card', rough=0.86, spec=0.25); cu = CARD.node('ShaderNodeUVMap'); CARD.set(color=CARD.picture('card_color', cu), normal=CARD.bump(CARD.noise(30, 5, 0.6), 0.12, 0.01))
def sheet(name, w, h, mat, bend, n=60, m=44, uv=True):
    v, u_ = [], []
    for i in range(n):
        for j in range(m): a, b = i / (n - 1), j / (m - 1); v.append(((a - 0.5) * w, (b - 0.5) * h, bend(a, b))); u_.append((a, b))
    return add(name, v, grid(n, m), mat, uv=u_)
card = sheet('card', 1.62, 1.12, CARD, lambda a, b: 0.02 + 0.17 * abs(a - 0.52) ** 1.1 + 0.05 * max(0, a - 0.8) * b * 6 + 0.004 * math.sin(b * 9 + a * 4)); place(card, -2.75, 2.68, 0.0, 0.13); mod = card.modifiers.new('s', 'SOLIDIFY'); mod.thickness = 0.008

PAPER = Mat('paper', rough=0.9, spec=0.2); pu = PAPER.node('ShaderNodeUVMap'); PAPER.set(color=PAPER.picture('swatches_color', pu), normal=PAPER.bump(PAPER.noise(16, 6, 0.65), 0.35, 0.02))
paper = sheet('paper', 1.95, 1.38, PAPER, lambda a, b: 0.012 + 0.10 * max(0, 0.25 - a) ** 1.5 + 0.22 * max(0, a - 0.75) ** 1.6 + 0.10 * max(0, 0.2 - b) ** 1.3); place(paper, -1.62, 1.72, 0.0, -0.12); mod = paper.modifiers.new('s', 'SOLIDIFY'); mod.thickness = 0.007
FILM = Mat('film'); fu = FILM.node('ShaderNodeUVMap'); fc = FILM.picture('film', fu, extension='CLIP'); fa = FILM.last.outputs[1]
sheer = FILM.node('ShaderNodeBsdfTransparent', {'Color': FILM.mix(1.0, fc, (1.0, 1.0, 1.0, 1), 'MULTIPLY')}); body = FILM.node('ShaderNodeBsdfPrincipled', {'Base Color': FILM.mix(1.0, fc, (0.55, 0.55, 0.55, 1), 'MULTIPLY'), 'Roughness': 0.16, 'Coat Weight': 0.6, 'Coat Roughness': 0.04}); half_ = FILM.node('ShaderNodeMixShader', {0: 0.62, 1: sheer, 2: body}); hole = FILM.node('ShaderNodeBsdfTransparent'); FILM.surface(FILM.node('ShaderNodeMixShader', {0: fa, 1: hole, 2: half_}))
def strip(pts, seed, wide=0.35):
    line = [Vector(p) for p in curve(pts, 26)]; v, uv = [], []; tot = sum((line[i + 1] - line[i]).length for i in range(len(line) - 1)); s = 0; m = 9
    for i, p in enumerate(line):
        d = (line[min(i + 1, len(line) - 1)] - line[max(i - 1, 0)]).normalized(); side = Vector((-d.y, d.x, 0)).normalized(); tw = 0.25 * math.sin(i / len(line) * 5 + seed)
        for j in range(m): a = j / (m - 1) - 0.5; v.append(p + side * a * wide + Vector((0, 0, a * tw * wide + 0.10 * (a * 2) ** 2 * wide))); uv.append((s / (wide * 380 / 350 * 6) + seed * 0.17, j / (m - 1)))
        if i < len(line) - 1: s += (line[i + 1] - line[i]).length
    return add('film', v, grid(len(line), m), FILM, uv=uv)
FILM.t.nodes  # the strip repeats its six frames
for nd in FILM.t.nodes:
    if nd.type == 'TEX_IMAGE': nd.extension = 'REPEAT'
strip([(-4.55, 0.98, 0.30), (-4.0, 1.42, 0.06), (-3.35, 1.62, 0.04), (-2.7, 1.88, 0.12), (-2.0, 2.02, 0.10), (-1.45, 1.86, 0.32)], 1); strip([(3.05, 3.55, 0.05), (3.35, 2.85, 0.04), (3.25, 2.25, 0.12), (3.0, 2.0, 0.34)], 2)

def gel(name, color):
    m = Mat(name); g = m.node('ShaderNodeBsdfGlossy', {'Roughness': 0.09, 'Normal': m.bump(m.noise(1.4, 3, 0.5, 0.5), 0.25, 0.06)}); tr = m.node('ShaderNodeBsdfTransparent', {'Color': color}); fr = m.node('ShaderNodeFresnel', {'IOR': 1.38}); return m.surface(m.node('ShaderNodeMixShader', {0: fr, 1: tr, 2: g}))
def curl(lift, a0, wave): return lambda a, b: 0.02 + lift * max(0, (a * math.cos(a0) + b * math.sin(a0))) ** 2 + wave * math.sin(a * 5 + b * 3)
for i, (c, x, y, a, l, d) in enumerate((((1.0, 0.60, 0.02, 1), -2.02, 1.96, 0.42, 0.40, 2.6), ((1.0, 0.045, 0.40, 1), -1.38, 1.78, -0.22, 0.34, 2.0), ((0.02, 0.58, 1.0, 1), -1.58, 1.34, 0.55, 0.46, 1.2))):
    g = sheet(f'gel {i}', 0.92, 0.74, gel(f'gel {i}', c), curl(l, d, 0.012)); place(g, x, y, 0.05 + 0.03 * i, a)

# ---- Spoons -------------------------------------------------------------------------------------------------------
def spoon(x, y, turn, mat, R, L, load=None, seed=0):
    b = lathe('spoon', [(0.001, 0.0)] + [(R * math.sin(a), R * 0.62 * (1 - math.cos(a))) for a in np.linspace(0.1, math.pi / 2, 16)] + [(R + 0.018, R * 0.62 + 0.006), (R + 0.004, R * 0.62 + 0.016)] + [((R - 0.022) * math.sin(a), R * 0.62 + 0.012 - (R - 0.022) * 0.6 * math.cos(a)) for a in np.linspace(math.pi / 2, 0.05, 16)] + [(0.001, 0.03)], mat, 72)
    pts = [(R * 0.98, 0, R * 0.62 + 0.004), (R + 0.3, 0, R * 0.62 + 0.05), (R + L * 0.6, 0, R * 0.62 + 0.02), (R + L, 0, 0.05)]; v = []; line = curve(pts, 12)
    for i, p in enumerate(line):
        u = i / (len(line) - 1); w = 0.062 + 0.022 * math.sin(u * 3.1) + 0.02 * u; w *= 1 if u < 0.93 else math.sqrt(max(0.02, 1 - ((u - 0.93) / 0.07) ** 2))
        for sy, sz in ((-1, 0), (-0.8, 0.018), (0.8, 0.018), (1, 0), (0.8, -0.012), (-0.8, -0.012)): v.append((p[0], sy * w, p[2] + sz))
    h = add('stalk', v, grid(len(line), 6, True), mat); h.parent = b; place(b, x, y, 0, turn)
    if load: heap('spoonful', x, y, R * 0.60, R * 0.94, R * 0.62, POWDER[load], seed + 40)
    return b
spoon(-1.02, -1.92, 3.30, BRASS, 0.23, 0.95, 'Vermilion', 1).rotation_euler[1] = -0.045; spoon(3.12, 2.42, 0.95, BRASS, 0.20, 1.1, 'Sodium amber', 2); spoon(-3.62, 1.26, 2.86, BRASS, 0.18, 1.1, 'Ultramarine', 5)

# ---- Small things ---------------------------------------------------------------------------------------------------
PEPPER = Mat('pepper', rough=0.6); PEPPER.set(color=PEPPER.ramp(PEPPER.noise(5, 3), [(0.3, hexlin('0f0b08')), (0.7, hexlin('3a2a1c'))]), normal=PEPPER.bump(PEPPER.cells(30), 0.8, 0.01)); CORN = [lump(60 + i, 0.18, 3) for i in range(4)]
def near(cx, cy, s, k): return cx + rng.normal(0, s, k), cy + rng.normal(0, s * 0.7, k)
xs, ys = [np.concatenate(q) for q in zip(near(-1.7, -1.55, 0.36, 14), near(-0.3, -3.05, 0.28, 13), near(-5.0, -1.15, 0.2, 5), near(2.1, 3.05, 0.22, 6), (rng.uniform(-5.4, -0.8, 5), rng.uniform(-1.2, 1.0, 5)))]; xs, ys = off_knife(xs, ys); k = len(xs); scatter('pepper', CORN, xs, ys, np.full(k, 0.026), rng.normal(0.027, 0.003, k), PEPPER)
SALT = Mat('salt', color=(0.86, 0.86, 0.86, 1), rough=0.16, trans=0.55, ior=1.5, spec=0.5); cube = add('cube', [(x, y, z) for z in (-1, 1) for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))], [(0, 3, 2), (0, 2, 1), (4, 5, 6), (4, 6, 7), (0, 1, 5), (0, 5, 4), (1, 2, 6), (1, 6, 5), (2, 3, 7), (2, 7, 6), (3, 0, 4), (3, 4, 7)], SALT, False); cube.location = (0, 0, -9)
xs, ys = [np.concatenate(q) for q in zip(near(-2.00, -3.00, 0.16, 260), near(-2.00, -3.00, 0.34, 120), near(-1.2, -2.95, 0.16, 170), (rng.uniform(-5.4, 5.4, 200), rng.uniform(-3.3, 3.3, 200)))]; k = len(xs); s = np.minimum(0.013, rng.gamma(2.2, 0.0019, k) + 0.0022); sa = scatter('salt', [cube], xs, ys, s * 0.7, s, SALT); sa.data.polygons.foreach_set('use_smooth', np.zeros(len(sa.data.polygons), bool))
CRUMB = Mat('crumb', rough=0.9, sss=0.1, sssS=0.02); CRUMB.set(color=CRUMB.ramp(CRUMB.noise(8, 4), [(0.3, hexlin('6a3d18')), (0.7, hexlin('c99a5a'))]))
xs, ys = [np.concatenate(q) for q in zip(near(-3.3, -1.45, 0.4, 70), near(-1.6, 0.75, 0.5, 30), (rng.uniform(-5.4, 5.4, 170), rng.uniform(-3.3, 3.3, 170)))]; xs, ys = off_knife(xs, ys); k = len(xs); s = np.minimum(0.035, rng.gamma(1.6, 0.005, k) + 0.003); scatter('crumbs', GRAIN, xs, ys, s * 0.6, s, CRUMB)
