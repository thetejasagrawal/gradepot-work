"""Chef-1's face of the menu's globe: heaps of pigment, bowls, the pan and a spoon, lying along its lower edge.
  Blender -b --factory-startup -P globe.py -- <work folder> --kind wide|tall [--w 2400] [--spp 64] [--crop ...] [--name test]
The things are the table's own (things.py), laid out again and seen from low down. rim.py makes the menu's picture of it."""
import os, re
HERE = os.path.dirname(os.path.abspath(__file__))
FRAME = (11.0, 11.0 / 1.6); CAM = 17.0
POT = (0.0, 0.0); LIFT = 0.30; LEVEL = LIFT + 0.62
for part in ('kit', 'things'): exec(open(f'{HERE}/{part}.py').read())
KIND = opt('kind', 'wide')
# the globe, in shares of the screen's width, as every face of the menu has it
SHAPE = {k: float(v) for k, v in re.findall(r'(\w+): (-?[\d.]+)', re.search(KIND + r': \{(.*?)\}', open(f'{HERE}/../../scripts/bake-menu.mjs').read())[1])}

# ---- Clear the table. Only the pan is kept, as one thing that can be moved
pot = bpy.data.objects.new('pot', None)
for o in list(C.objects):
    if o.name.split('.')[0] in ('pan', 'pan inside', 'liquid', 'handle', 'plate', 'rivet'):
        if not o.parent: o.parent = pot
    else: bpy.data.objects.remove(o)
C.objects.link(pot)

# ---- The camera. `ground(u, v)` is the place on the table seen at a point of the menu, in screen widths
UNIT, PITCH, AWAY, MID = {'wide': (8.4, 0.54, 22.0, 0.20), 'tall': (4.9, 0.92, 20.0, 1.90)}[KIND]      # how many units the screen is wide, how steeply we look down
SPAN = 2 * SHAPE['side']; TALL = SHAPE['bottom'] - SHAPE['top']
back = Vector((0, -math.cos(PITCH), math.sin(PITCH))); over = Vector((0, math.sin(PITCH), math.cos(PITCH)))
eye = back * AWAY
def ground(u, v, z=0.0):
    ray = Vector((u * UNIT, 0, 0)) + over * (MID - v) * UNIT - back * AWAY
    return eye + ray * ((z - eye.z) / ray.z)
cam = bpy.data.cameras.new('cam'); co = bpy.data.objects.new('cam', cam); C.objects.link(co); S.camera = co
co.location = eye; co.rotation_euler = (math.pi / 2 - PITCH, 0, 0); cam.sensor_width = 36; cam.sensor_fit = 'HORIZONTAL'; cam.lens = 36 * AWAY / (SPAN * UNIT)
cam.shift_y = -((SHAPE['top'] + SHAPE['bottom']) / 2 - MID) / SPAN
rim = lambda u: SHAPE['deep'] - SHAPE['radius'] + math.sqrt(SHAPE['radius'] ** 2 - u * u)
near = ground(0, rim(0) - 0.05 * (1 if KIND == 'wide' else 2.2)); cam.dof.use_dof = True; cam.dof.focus_distance = (near - eye).length; cam.dof.aperture_fstop = {'wide': 0.42, 'tall': 0.55}[KIND]; cam.dof.aperture_blades = 9

# ---- What lies where
SPILL, DUST = [], []                                        # powder rubbed into the wood under each heap, and the heaps themselves
def grains(name, x, y, z, R, k, mat, small=0.0035, far=0.62):
    """Loose powder round a place, thinning out"""
    an = rng.uniform(0, 6.283, k); q = np.abs(rng.normal(0, R * far, k)); w = 1 + 0.35 * np.sin(an * 2 + x * 7) + 0.2 * np.sin(an * 5 + y * 9)
    s = np.minimum(0.034, rng.gamma(1.5, small, k) + 0.0022); scatter(name, GRAIN, x + q * np.cos(an) * w, y + q * np.sin(an) * w, z + s * 0.4, s, mat)
def toe(u, R, wide):
    """How far down the picture a heap can lie with its foot just inside the edge"""
    v = 9
    for a in np.linspace(0, math.pi, 25): x = u + R * wide * math.cos(a) / UNIT; v = min(v, rim(max(-0.7, min(0.7, x))) - 0.005 - R * math.sin(a) * math.sin(PITCH) / UNIT)
    return v
def dune(color, u, R, peak, up=0.0, wide=1.0, seed=0):
    """A heap on the table, `up` from the edge, with clods on its slopes and a skirt of loose powder"""
    v = toe(u, R, wide) - up; x, y, _ = ground(u, v); m = POWDER[color]; o = heap('dune ' + color, x, y, 0, R, peak, m, seed, slope=1.18, slump=0.02); o.scale = (wide, 1, 1)
    k = int(2000 * R / 0.6); an = rng.uniform(0, 6.283, k); q = np.sqrt(rng.uniform(0.004, 1.0, k)); s = np.minimum(0.028, rng.gamma(1.4, 0.0042, k) + 0.003)
    scatter('clods', GRAIN, x + q * R * wide * np.cos(an), y + q * R * np.sin(an), peak * (1 - q) ** 1.2 * 0.95 + s * 0.2, s, m)
    grains('skirt', x, y, 0, R * 1.1, int(6000 * R / 0.6), m); SPILL.append((x, y, R * 1.2, PIGMENTS[color][0])); DUST.append((color, u, x, y, R))
def dish(color, u, v, R, peak, seed, turn=0.0):
    """One of the bowls from the table, full to over the top"""
    x, y, _ = ground(u, v); kind = PIGMENTS[color][1]; H, foot, fill = ware_of(kind); H *= R / 0.62; fill = 0.80; r, z = bowl(x, y, R, H, WARES[kind], seed, foot, fill)
    heap('full ' + color, x, y, z, r + 0.015, peak, POWDER[color], seed + 2)
    k = 900; an = rng.uniform(0, 6.283, k); q = np.sqrt(rng.uniform(0.004, 0.98, k)); s = np.minimum(0.028, rng.gamma(1.4, 0.0042, k) + 0.003); scatter('clods', GRAIN, x + q * r * np.cos(an), y + q * r * np.sin(an), z + peak * (1 - q) ** 0.9 * 0.95 + s * 0.3, s, POWDER[color])
    k = 500; an = rng.uniform(0, 6.283, k); q = r + rng.beta(1, 2.4, k) * (R - r); scatter('dusted', GRAIN, x + q * np.cos(an), y + q * np.sin(an), z + np.clip((q - r) / (R - r), 0, 1) ** 1.3 * (H - z) + 0.012, rng.gamma(2, 0.0035, k) + 0.002, POWDER[color])
    grains('spilled', x, y, 0, R * 1.35, 5200, POWDER[color], far=0.72); SPILL.append((x, y - R * 0.5, R * 0.9, PIGMENTS[color][0]))
FALLING = {n: powder(n + ' falling', c) for n, (c, *_) in PIGMENTS.items()}
for m in FALLING.values(): next(n for n in m.n if n.bl_idname == 'ShaderNodeOutputAOV').inputs['Color'].default_value = (0, 0, 1, 1)      # the mask tells it apart
def fallen(k, reach):
    """Powder that has gone over the edge, in the color of the heap it came from"""
    by = {}
    for u, d in zip(rng.uniform(-0.56, 0.56, k), rng.exponential(reach, k)):
        n = min(DUST, key=lambda f: abs(f[1] - u) / f[4] + 0.5 * random.random())[0]; p = ground(u, rim(u) + 0.002 + d); by.setdefault(n, []).append((p.x, p.y))
    for n, at in by.items(): at = np.array(at); s = np.minimum(0.013, rng.gamma(1.3, 0.0024, len(at)) + 0.0016); scatter('falling', GRAIN, at[:, 0], at[:, 1], np.full(len(at), 0.02), s, FALLING[n])
def adrift(k, high):
    """Dust in the air above the heaps, for the light behind to catch"""
    for n, _, x, y, R in list(DUST): m = int(k * R); s = np.minimum(0.009, rng.gamma(1.4, 0.0016, m) + 0.0012); scatter('adrift', GRAIN, x + rng.normal(0, R * 0.9, m), y + rng.normal(0, R * 0.8, m), 0.15 + rng.exponential(high, m), s, POWDER[n])

U, V, A, W, J, M = 'Ultramarine', 'Vermilion', 'Sodium amber', 'Bone white', 'Jade', 'Magenta'
if KIND == 'wide':
    HEAPS = [(J, -0.492, 0.46, 0.40), (U, -0.418, 0.62, 0.66, 0.004), (V, -0.352, 0.44, 0.38, 0, 1.2), (M, -0.268, 0.72, 0.80, 0.003), (V, -0.176, 0.56, 0.50, 0, 1.15), (A, -0.080, 0.76, 0.62, 0, 1.12), (V, 0.006, 0.40, 0.28, -0.002, 1.3), (W, 0.066, 0.50, 0.46, 0.002),
             (U, 0.150, 0.72, 0.60, 0.001, 1.1), (J, 0.228, 0.50, 0.42, 0, 1.2), (M, 0.302, 0.68, 0.76, 0.004), (A, 0.392, 0.58, 0.56, 0.002, 1.1), (V, 0.480, 0.60, 0.60, 0.002),
             (U, -0.128, 0.54, 0.34, 0.034, 1.5), (M, 0.030, 0.50, 0.32, 0.034, 1.6), (V, 0.215, 0.54, 0.40, 0.038, 1.4), (J, -0.330, 0.52, 0.44, 0.040, 1.3)]
    BOWLS = [(U, -0.470, 0.028, 0.92, 0.70), (A, -0.408, 0.108, 0.68, 0.58), (M, 0.338, 0.124, 0.50, 0.44)]
    pot.location = ground(0.525, 0.104, -0.24); pot.scale = (0.80,) * 3; pot.rotation_euler = (0, 0, 1.75)
    SPOON = (-0.402, 0.100, 0.50, 0.55, 0.95, None); FRUIT = [(half(BLOOD, 0.36, 2), -0.318, 0.178, 0.9, (0.62, -0.10), 0.16)]
    AIR, FALL = (1700, 0.42), (2600, 0.010)
else:
    HEAPS = [(J, -0.480, 0.38, 0.26), (U, -0.385, 0.46, 0.36, 0.004, 1.1), (M, -0.255, 0.46, 0.36, 0.002, 1.15), (A, -0.095, 0.58, 0.44, 0.004, 1.15), (V, 0.055, 0.42, 0.30, 0, 1.2), (W, 0.158, 0.32, 0.24), (U, 0.275, 0.62, 0.60, 0.006, 1.1), (M, 0.440, 0.58, 0.56, 0.004), (J, 0.170, 0.44, 0.40, 0.085, 1.2), (A, 0.395, 0.50, 0.40, 0.150, 1.2)]
    BOWLS = [(V, 0.262, 1.915, 0.54, 0.46), (A, 0.330, 1.225, 0.58, 0.48), (J, 0.470, 1.030, 0.62, 0.46), (U, 0.180, 1.745, 0.32, 0.28)]
    pot.location = ground(0.520, 1.610); pot.scale = (0.80,) * 3; pot.rotation_euler = (0, 0, 1.35)
    SPOON = (0.190, 1.440, 1.75, 0.0, 0.04, A); FRUIT = [(half(BLOOD, 0.34, 2), 0.420, 1.945, 0.9, (0.4, -0.10), 0.10), (slice_(ORANGE, 0.36, 0.07, 4), 0.200, 1.215, 0.4, (0.05, 0), 0.0)]
    AIR, FALL = (1500, 0.42), (1800, 0.018)
for i, h in enumerate(HEAPS): dune(*h, seed=i * 4 + 3)
for i, f in enumerate(BOWLS): dish(*f, i * 5 + 1)
u, v, turn, z, rise, load = SPOON; p = ground(u, v); o = spoon(p.x, p.y, turn, BRASS, 0.25, 1.15, load, 3); o.location.z = z; o.rotation_euler[1] = -rise
for o, u, v, turn, tilt, z in FRUIT: p = ground(u, v); place(o, p.x, p.y, z, turn, tilt)
adrift(*AIR); fallen(*FALL)
far = ground(0, SHAPE['top'] - 0.05).y + 6
# the pan holds paint, and the wood is darker than the table's: only things catch the light here
w = LIQUID; paint = w.ramp(w.noise(0.55, 3, 0.5, 3.2), [(0.34, hexlin('1420c4')), (0.44, hexlin('cf0f7c')), (0.52, hexlin('e02c12')), (0.60, hexlin('f79a08')), (0.72, hexlin('cf0f7c'))]); LIQUID.set(color=paint, glowColor=paint, rough=0.55, spec=0.08, coat=0.0)
next(n for n in LIQUID.n if n.bl_idname == 'ShaderNodeOutputAOV').inputs['Color'].default_value = (0, 0, 0, 1)            # here the first mask is the wood
add('table', [(-13, -8, 0), (13, -8, 0), (13, far, 0), (-13, far, 0)], [(0, 1, 2, 3)], tabletop(SPILL, 0.13).tell(0))

# ---- Light, from behind and from under the edge
right = Vector((1, 0, 0))
light('SUN', 'behind', 'sun', (1.3, 7.0, 3.0), (0, 0, 0), 4.0, angle=0.035)
light('SUN', 'behind left', 'window', (-6.0, 5.0, 2.6), (0, 0, 0), 2.6, angle=0.06)
light('AREA', 'sky', 'room', (0, 7.0, 7.5), (0, 0, 0), 260, size=(12, 3))
EDGE = Mat('edge', glow=60.0, glowColor=(1, 1, 1, 1), color=(0, 0, 0, 1)); us = np.linspace(-0.62, 0.62, 90)
line = tube('edge', [ground(u, rim(max(-0.60, min(0.60, u))) + (0.012 if KIND == 'wide' else 0.030)) + Vector((0, 0, 0.10)) for u in us], 0.05, EDGE, 8); line.lightgroup = 'fire'; line.visible_camera = line.visible_shadow = False
S.world = bpy.data.worlds.new('dark'); S.world.use_nodes = True; S.world.node_tree.nodes['Background'].inputs[1].default_value = 0.0
film(WIDE, round(WIDE * TALL / SPAN)); shoot()
