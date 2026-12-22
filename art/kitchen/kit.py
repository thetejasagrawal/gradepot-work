"""The toolkit both kitchen scenes are built with (scene.py: the table from above; globe.py: the menu's globe).
Run inside them. One unit is 10 cm. Options: <work folder> [--w 1440] [--spp 64] [--crop x0,y0,x1,y1] [--name test]"""
import bpy, bmesh, sys, os, math, json, random
import numpy as np
from mathutils import Vector, Matrix, noise as mn

args = sys.argv[sys.argv.index('--') + 1:]
WORK = args[0]
opt = lambda n, d: (type(d)(args[args.index('--' + n) + 1]) if '--' + n in args else d)
WIDE, SPP, CROP, NAME = opt('w', 1440), opt('spp', 64), opt('crop', ''), opt('name', 'test')
random.seed(4); rng = np.random.default_rng(4)

for o in list(bpy.data.objects): bpy.data.objects.remove(o)
S = bpy.context.scene
C = bpy.context.collection
def hexlin(s, a=1):
    v = [int(s[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in v) + (a,)

# ---- Materials ------------------------------------------------------------------------------------------------
class Mat:
    """A few short words for building a material"""
    def __init__(s, name, **kw):
        s.m = bpy.data.materials.new(name); s.m.use_nodes = True; s.t = s.m.node_tree; s.n = s.t.nodes; s.b = s.n['Principled BSDF']; s.out = s.n['Material Output']; s.set(**kw)
    def set(s, **kw):
        for k, v in kw.items():
            i = s.b.inputs[{'color': 'Base Color', 'rough': 'Roughness', 'metal': 'Metallic', 'coat': 'Coat Weight', 'coatRough': 'Coat Roughness', 'ior': 'IOR', 'trans': 'Transmission Weight', 'sss': 'Subsurface Weight', 'sssR': 'Subsurface Radius', 'sssS': 'Subsurface Scale', 'sheen': 'Sheen Weight', 'sheenRough': 'Sheen Roughness', 'spec': 'Specular IOR Level', 'glow': 'Emission Strength', 'glowColor': 'Emission Color', 'normal': 'Normal', 'aniso': 'Anisotropic', 'alpha': 'Alpha', 'coatNormal': 'Coat Normal'}[k]]
            if hasattr(v, 'node'): s.t.links.new(v, i)
            else: i.default_value = v
        return s
    def node(s, kind, inputs=None, out=0, **attrs):
        n = s.n.new(kind)
        for k, v in attrs.items(): setattr(n, k, v)
        for k, v in (inputs or {}).items():
            if hasattr(v, 'node'): s.t.links.new(v, n.inputs[k])
            else: n.inputs[k].default_value = v
        s.last = n
        return n.outputs[out]
    def coord(s, kind='Object'): return s.node('ShaderNodeTexCoord', out=0) and s.last.outputs[kind]
    def stretch(s, v, scale, rot=(0, 0, 0), move=(0, 0, 0)): return s.node('ShaderNodeMapping', {'Vector': v, 'Scale': scale, 'Rotation': rot, 'Location': move})
    def noise(s, scale, detail=5, rough=0.55, warp=0, vec=None, seed=0):
        return s.node('ShaderNodeTexNoise', {**({'Vector': vec} if vec else {'Vector': s.coord()}), 'W': seed * 3.7, 'Scale': scale, 'Detail': detail, 'Roughness': rough, 'Distortion': warp}, noise_dimensions='4D')
    def cells(s, scale, vec=None, feature='F1', rand=1, smooth=0): return s.node('ShaderNodeTexVoronoi', {**({'Vector': vec} if vec else {'Vector': s.coord()}), 'Scale': scale, 'Randomness': rand, **({'Smoothness': smooth} if feature == 'SMOOTH_F1' else {})}, feature=feature)
    def ramp(s, f, stops):
        r = s.n.new('ShaderNodeValToRGB'); s.t.links.new(f, r.inputs[0]); e = r.color_ramp.elements
        while len(e) < len(stops): e.new(0.5)
        for el, (p, c) in zip(e, stops): el.position = p; el.color = c if isinstance(c, tuple) else (c, c, c, 1)
        return r.outputs[0]
    def math(s, op, a, b=0.0, c=0.0): return s.node('ShaderNodeMath', {0: a, 1: b, 2: c}, operation=op)
    def mix(s, f, a, b, blend='MIX'):
        n = s.n.new('ShaderNodeMix'); n.data_type = 'RGBA'; n.blend_type = blend
        for i, v in ((0, f), (6, a), (7, b)):
            if hasattr(v, 'node'): s.t.links.new(v, n.inputs[i])
            else: n.inputs[i].default_value = v
        return n.outputs[2]
    def bump(s, h, strength=0.3, distance=0.02, after=None): return s.node('ShaderNodeBump', {'Height': h, 'Strength': strength, 'Distance': distance, **({'Normal': after} if after else {})})
    def picture(s, name, vec, color=True, extension='REPEAT', out=0):
        i = bpy.data.images.load(f'{WORK}/{name}.png', check_existing=True)
        if not color: i.colorspace_settings.name = 'Non-Color'
        return s.node('ShaderNodeTexImage', {'Vector': vec}, out=out, image=i, extension=extension, interpolation='Cubic')
    def tell(s, which):
        """Marks what this is in the mask: 0 the pot's inside, 1 pigment, 2 anything else worth finding"""
        n = s.n.new('ShaderNodeOutputAOV'); n.aov_name = 'ids'; n.inputs['Color'].default_value = tuple(1.0 if i == which else 0.0 for i in range(3)) + (1,); return s
    def surface(s, shader): s.t.links.new(shader, s.out.inputs['Surface']); return s

# ---- Shapes ---------------------------------------------------------------------------------------------------
def add(name, verts, faces, mat=None, smooth=True, uv=None):
    me = bpy.data.meshes.new(name); me.from_pydata([tuple(map(float, v)) for v in verts], [], [tuple(int(i) for i in f) for f in faces]); me.validate()
    if smooth: me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
    if uv is not None:
        l = me.uv_layers.new(name='UV'); idx = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', idx); l.data.foreach_set('uv', np.asarray(uv, np.float32)[idx].ravel())
    o = bpy.data.objects.new(name, me); C.objects.link(o)
    if mat: me.materials.append(mat.m if isinstance(mat, Mat) else mat)
    return o
def grid(n, m, wrap=False): return [(i * m + j, (i + 1) * m + j, (i + 1) * m + (j + 1) % m, i * m + (j + 1) % m) for i in range(n - 1) for j in range(m if wrap else m - 1)]
def lathe(name, profile, mat, seg=192, wobble=0.0, seed=0):
    """Turns a profile of (radius, height) round the upright axis. wobble: hand-made, never quite round"""
    v = []
    for r, z in profile:
        for j in range(seg):
            a = 2 * math.pi * j / seg; k = 1 + wobble * (math.sin(2 * a + seed) + 0.5 * math.sin(3 * a + seed * 2.1)); v.append((r * k * math.cos(a), r * k * math.sin(a), z + wobble * r * 0.8 * math.sin(a + seed)))
    return add(name, v, grid(len(profile), seg, True), mat)
def curve(pts, n):
    """A smooth line through points (Catmull-Rom)"""
    p = [np.array(q, float) for q in pts]; p = [2 * p[0] - p[1]] + p + [2 * p[-1] - p[-2]]; out = []
    for i in range(1, len(p) - 2):
        for t in np.linspace(0, 1, n, endpoint=i == len(p) - 3): out.append(0.5 * (2 * p[i] + (p[i + 1] - p[i - 1]) * t + (2 * p[i - 1] - 5 * p[i] + 4 * p[i + 1] - p[i + 2]) * t ** 2 + (3 * p[i] - p[i - 1] - 3 * p[i + 1] + p[i + 2]) * t ** 3))
    return out
def tube(name, line, radius, mat, seg=12, flat=1.0):
    line = [Vector(p) for p in line]; v = []; up = Vector((0, 0, 1))
    for i, p in enumerate(line):
        d = (line[min(i + 1, len(line) - 1)] - line[max(i - 1, 0)]).normalized(); s = d.cross(up).normalized() if abs(d.z) < 0.98 else Vector((1, 0, 0)); u = s.cross(d); r = radius(i / (len(line) - 1)) if callable(radius) else radius
        for j in range(seg): a = 2 * math.pi * j / seg; v.append(p + s * math.cos(a) * r + u * math.sin(a) * r * flat)
    f = grid(len(line), seg, True); f += [tuple(range(seg))[::-1], tuple(len(v) - seg + j for j in range(seg))]
    return add(name, v, f, mat)
def place(o, x, y, z=0, turn=0, tilt=(0, 0), size=1): o.location = (x, y, z); o.rotation_euler = (tilt[0], tilt[1], turn); o.scale = (size,) * 3 if not isinstance(size, tuple) else size; return o
def bevel(o, w=0.02, seg=3): m = o.modifiers.new('b', 'BEVEL'); m.width = w; m.segments = seg; m.limit_method = 'ANGLE'; return o
def instances(name, protos, places):
    """Many copies of a few small shapes in one mesh. places: (which, matrix)"""
    V, F, k = [], [], 0; shapes = [(np.array([v.co for v in p.data.vertices]), [tuple(f.vertices) for f in p.data.polygons]) for p in protos]
    for w, M in places:
        v, f = shapes[w]; M = np.array(M); V.append(v @ M[:3, :3].T + M[:3, 3]); F += [tuple(i + k for i in q) for q in f]; k += len(v)
    o = add(name, np.concatenate(V), F, protos[0].data.materials[0]); return o
def lump(seed, rough=0.35, sub=2, mat=None):
    bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
    for v in bm.verts: v.co *= 1 + rough * mn.noise(v.co * 1.4 + Vector((seed * 7.1, 0, 0))) + rough * 0.5 * mn.noise(v.co * 3.1 + Vector((0, seed * 3.3, 0)))
    me = bpy.data.meshes.new('lump'); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new('lump', me)
    if mat: me.materials.append(mat.m)
    return o
def fbm(x, y, f, seed, oct=5, fall=0.5):
    s = a = 0; k = 1
    for i in range(oct): s += k * mn.noise(Vector((x * f, y * f, seed * 5.3 + i * 11))); f *= 2.03; k *= fall
    return s
def spin(): return Matrix.Rotation(random.uniform(0, 6.28), 4, Vector((random.gauss(0, 1), random.gauss(0, 1), random.gauss(0, 1))).normalized())

# ---- Light and film -------------------------------------------------------------------------------------------
GROUPS = ('window', 'sun', 'room', 'pan', 'fire')          # lamps in one group are kept in one picture, to be mixed later
def light(kind, name, group, where, at, energy, color=(1, 1, 1), size=(1, 1), angle=0.02):
    d = bpy.data.lights.new(name, kind); d.energy = energy; d.color = color
    if kind == 'AREA': d.shape = 'RECTANGLE'; d.size, d.size_y = size
    if kind == 'SUN': d.angle = angle
    o = bpy.data.objects.new(name, d); C.objects.link(o); o.location = where; o.rotation_euler = (Vector(at) - Vector(where)).to_track_quat('-Z', 'Y').to_euler(); o.lightgroup = group; return o
vl = bpy.context.view_layer
for g in GROUPS: vl.lightgroups.add(name=g)
def film(wide, high):
    """Sets the render up: one picture for each group of lights, a mask of what is what, and the distance"""
    S.render.engine = 'CYCLES'; pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'METAL'; pr.get_devices()
    for dv in pr.devices: dv.use = dv.type == 'METAL'
    S.cycles.device = 'GPU'; S.cycles.samples = SPP; S.cycles.use_adaptive_sampling = True; S.cycles.adaptive_threshold = opt('noise', 0.02); S.cycles.max_bounces = 10; S.cycles.diffuse_bounces = 4; S.cycles.glossy_bounces = 5; S.cycles.transmission_bounces = 8; S.cycles.transparent_max_bounces = 12; S.cycles.caustics_reflective = S.cycles.caustics_refractive = False; S.cycles.sample_clamp_indirect = 6; S.cycles.use_denoising = False; S.cycles.filter_width = 1.35
    S.render.resolution_x, S.render.resolution_y = wide, high; S.render.resolution_percentage = 100; S.view_settings.view_transform = 'Standard'
    if CROP: S.render.use_border = S.render.use_crop_to_border = True; S.render.border_min_x, S.render.border_min_y, S.render.border_max_x, S.render.border_max_y = [float(v) for v in CROP.split(',')]
    vl.cycles.denoising_store_passes = True; a = vl.aovs.add(); a.name = 'ids'; a.type = 'COLOR'
    T = bpy.data.node_groups.new('out', 'CompositorNodeTree'); S.compositing_node_group = T; R = T.nodes.new('CompositorNodeRLayers'); W = T.nodes.new('CompositorNodeOutputFile'); W.directory = WORK; W.file_name = NAME; W.format.file_format = 'OPEN_EXR_MULTILAYER'; W.format.color_depth = '16'
    def keep(name, socket, kind='RGBA'): W.file_output_items.new(kind, name); T.links.new(socket, W.inputs[name])
    for g in GROUPS:
        D = T.nodes.new('CompositorNodeDenoise'); T.links.new(R.outputs['Combined_' + g], D.inputs['Image']); T.links.new(R.outputs['Denoising Albedo'], D.inputs['Albedo']); T.links.new(R.outputs['Denoising Normal'], D.inputs['Normal']); keep(g, D.outputs[0])
    keep('ids', R.outputs['ids']); keep('depth', R.outputs['Denoising Depth'], 'FLOAT')
def shoot():
    if '--save' in args: bpy.ops.wm.save_as_mainfile(filepath=f'{WORK}/{NAME}.blend')
    S.render.filepath = f'{WORK}/{NAME}_plain.png'
    import time; t0 = time.time(); bpy.ops.render.render(write_still=False); print('RENDERED', round(time.time() - t0, 1), 's', len(bpy.data.objects), 'objects')
