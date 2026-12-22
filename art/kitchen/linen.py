"""A square of linen dropped and pushed together, so its folds are real. Saves the points for scene.py.
  Blender -b --factory-startup -P linen.py -- <work folder>"""
import bpy, sys, math, random
import numpy as np
from mathutils import Vector, noise
WORK = sys.argv[sys.argv.index('--') + 1]
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
N, SIDE, TIGHT = 85, 3.3, 0.84
v = []
for i in range(N):
    for j in range(N):
        x, y = (i / (N - 1) - 0.5) * SIDE, (j / (N - 1) - 0.5) * SIDE; v.append((x, y, 0))
f = [(i * N + j, (i + 1) * N + j, (i + 1) * N + j + 1, i * N + j + 1) for i in range(N - 1) for j in range(N - 1)]
me = bpy.data.meshes.new('l'); me.from_pydata(v, [], f); o = bpy.data.objects.new('l', me); bpy.context.collection.objects.link(o)
o.shape_key_add(name='Basis'); k = o.shape_key_add(name='pushed'); k.value = 1.0
for i, p in enumerate(v):
    a = Vector(p); n = noise.noise(a * 1.1 + Vector((3, 1, 0))); m = noise.noise(a * 2.6 + Vector((9, 4, 2)))
    # pushed together along one way more than the other, and lifted into the first hint of folds
    k.data[i].co = (p[0] * TIGHT + 0.10 * m, p[1] * (TIGHT + 0.12) + 0.08 * n, 0.40 + 0.30 * n + 0.04 * m + 0.20 * math.sin(p[0] * 2.6 + p[1] * 1.1 + 1.6 * n))
bpy.context.view_layer.objects.active = o
c = o.modifiers.new('c', 'CLOTH'); s = c.settings; s.quality = 5; s.mass = 0.25; s.tension_stiffness = s.compression_stiffness = 18; s.shear_stiffness = 6; s.bending_stiffness = 4.0; s.tension_damping = s.compression_damping = 8; s.air_damping = 2.5; s.rest_shape_key = o.data.shape_keys.key_blocks['Basis']
c.collision_settings.use_self_collision = True; c.collision_settings.distance_min = 0.012; c.collision_settings.self_distance_min = 0.016; c.collision_settings.collision_quality = 2
bpy.ops.mesh.primitive_plane_add(size=20); g = bpy.context.object; g.modifiers.new('x', 'COLLISION'); g.collision.cloth_friction = 40; g.collision.thickness_outer = 0.008
c.point_cache.frame_end = 46; sc = bpy.context.scene; sc.frame_end = 46
for fr in range(1, 47): sc.frame_set(fr)
e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); p = np.empty(N * N * 3, np.float32); e.data.vertices.foreach_get('co', p); p = p.reshape(-1, 3); 
q = p.reshape(N, N, 3)
for _ in range(3): k = np.pad(q, ((1, 1), (1, 1), (0, 0)), 'edge'); q = 0.4 * q + 0.15 * (k[2:, 1:-1] + k[:-2, 1:-1] + k[1:-1, 2:] + k[1:-1, :-2])     # linen is heavy: no crease sharper than a thread allows
p = q.reshape(-1, 3); p[:, 2] = np.maximum(p[:, 2], 0.004); np.save(f'{WORK}/linen.npy', p); print('LINEN', p.min(0), p.max(0))
