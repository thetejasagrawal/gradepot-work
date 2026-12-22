# Run inside scene.py: the camera, the lights in their groups, and the render.
# A tall window at the upper left, in six panes: soft light, with a cross in its reflections
eye = Vector((-7.6, 5.2, 9.2)); aim = Vector((1.0, -0.2, 0)); f = (aim - eye).normalized(); right = f.cross(Vector((0, 0, 1))).normalized(); up = right.cross(f)
for i in range(3):
    for j in range(2): p = eye + right * (i - 1) * 1.35 + up * (j - 0.5) * 1.85; light('AREA', f'pane {i}{j}', 'window', p, p + f, 250, size=(1.18, 1.66))
# A white card at the lower right turns a little of the window back into the shadows
light('AREA', 'card', 'window', (8.0, -4.2, 6.0), (2.6, -0.6, 0), 95, size=(4, 4))
# Low sun from the right, through leaves outside
sun = Vector((9.0, 3.3, 4.3)); light('SUN', 'sun', 'sun', sun, (0, 0, 0), 5.0, angle=0.022)
SHADE = Mat('shade', color=(0, 0, 0, 1)); d = -sun.normalized(); a1 = d.cross(Vector((0, 0, 1))).normalized(); a2 = a1.cross(d); V, F = [], []
g = random.Random(11)
for i in range(300):
    u, w = g.gauss(-0.4, 3.6), g.gauss(0.6, 1.9)
    if fbm(u * 0.35, w * 0.6, 1, 77, 3) < 0.02: continue
    c = sun * 1.25 + a1 * u + a2 * w + d * g.uniform(-1.5, 1.5); L, W, t = g.uniform(0.35, 0.8), g.uniform(0.10, 0.2), g.uniform(0, 6.28); e1 = a1 * math.cos(t) + a2 * math.sin(t); e2 = -a1 * math.sin(t) + a2 * math.cos(t); k = len(V)
    V += [c + e1 * (math.cos(q) * L * 0.5) + e2 * (math.sin(q) * W * 0.5 * (1 + 0.4 * math.cos(q))) for q in np.linspace(0, 2 * math.pi, 11)[:-1]]; F.append(tuple(range(k, k + 10)))
o = add('leaves outside', V, F, SHADE); o.visible_camera = o.visible_diffuse = o.visible_glossy = o.visible_transmission = False
# The fire: a ring of small flames under the pan
FLAME = Mat('flame', glow=170.0, glowColor=(1, 1, 1, 1), color=(0, 0, 0, 1)); fl = tube('fire', [(1.02 * math.cos(a), 1.02 * math.sin(a), 0.10 + 0.03 * math.sin(a * 24)) for a in np.linspace(0, 2 * math.pi, 120)], 0.05, FLAME, 8); fl.location = (*POT, 0); fl.lightgroup = 'fire'
# The room: a dim sky all round, brighter toward the window
S.world = bpy.data.worlds.new('room'); S.world.use_nodes = True; wt = S.world.node_tree; bg = wt.nodes['Background']; wc = wt.nodes.new('ShaderNodeTexCoord'); dt = wt.nodes.new('ShaderNodeVectorMath'); dt.operation = 'DOT_PRODUCT'; dt.inputs[1].default_value = Vector((-0.62, 0.42, 0.66)); wr = wt.nodes.new('ShaderNodeValToRGB')
wt.links.new(wc.outputs['Generated'], dt.inputs[0]); wt.links.new(dt.outputs['Value'], wr.inputs[0]); wr.color_ramp.elements[0].position = 0.0; wr.color_ramp.elements[0].color = (0.10, 0.10, 0.10, 1); wr.color_ramp.elements[1].position = 1.0; wr.color_ramp.elements[1].color = (1, 1, 1, 1); wt.links.new(wr.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = 0.55; S.world.lightgroup = 'room'

cam = bpy.data.cameras.new('cam'); co = bpy.data.objects.new('cam', cam); C.objects.link(co); S.camera = co; co.location = (0, 0, CAM); cam.sensor_width = 36; cam.lens = 36 * CAM / FRAME[0]; cam.dof.use_dof = True; cam.dof.focus_distance = CAM - 0.62; cam.dof.aperture_fstop = 0.62; cam.dof.aperture_blades = 9
film(WIDE, round(WIDE / 1.6))

# Where things are in the picture, from 0 to 1, y down
from bpy_extras.object_utils import world_to_camera_view as see
bpy.context.view_layer.update()
def spot(x, y, z): p = see(S, co, Vector((x, y, z))); return [round(p.x, 5), round(1 - p.y, 5)]
c0 = spot(*POT, LEVEL); c1 = spot(POT[0] + LR, 0, LEVEL); r0 = spot(*POT, LIFT + 1.24); r1 = spot(POT[0] + 1.91, 0, LIFT + 1.24)
json.dump({'pan': {'at': c0, 'r': round(c1[0] - c0[0], 5), 'rimAt': r0, 'rim': round(r1[0] - r0[0], 5)}, 'bowls': [{'name': n, 'at': spot(x, y, z), 'r': round(spot(x + R_, y, z)[0] - spot(x, y, z)[0], 5), 'color': '#' + PIGMENTS[n][0]} for n, (x, y, z, R_) in PLACES.items()]}, open(f'{WORK}/table.json', 'w'), indent=1)
shoot()
