# Manto vinho preso no ombro direito: tecido franzido na fíbula, caindo atrás do braço.
import sys
sys.path.insert(0, 'tools')
from base import *
import math, numpy as np, bmesh
from mathutils import Vector
bpy.ops.wm.open_mainfile(filepath=W + '/corpo.blend')
S = bpy.context.scene
o = bpy.data.objects['Corpo']
rig = bpy.data.objects['Rig']
bm = bmesh.new()
bm.from_mesh(o.data)
L = bm.verts.layers.deform.active
g = o.vertex_groups['body'].index
bmesh.ops.delete(bm, geom=[v for v in bm.verts if g not in v[L]], context='VERTS')
bm.to_mesh(o.data)
bm.free()
for m in list(o.modifiers):
    o.modifiers.remove(m)
o.modifiers.new('C', 'COLLISION')
o.collision.thickness_outer = .020
o.collision.thickness_inner = .05
o.collision.cloth_friction = 25
NA, NR = 112, 56
a0, a1 = math.radians(-112), math.radians(58)
r1 = 1.24
sl = math.radians(50)
fib = np.array([-.108, -.150, 1.478])
V, Rst = [], []
for j in range(NR + 1):
    for i in range(NA + 1):
        u = i / NA
        a = a0 + (a1 - a0) * u
        kk = min(1, max(0, (u - .05) / .40)); s = r1 * j / NR * (.13 + .87 * kk * kk * (3 - 2 * kk))
        f = (1 - math.cos(a)) / 2
        p = np.array([math.sin(a) * .130, math.cos(a) * .110 - .02, 1.635 - .075 * f ** 1.5])
        k = min(1, max(0, 1 - u / .24)) ** 1.3
        p = p * (1 - k) + (fib + np.array([-.01, 0, .02]) * u) * k
        d = np.array([math.sin(a), math.cos(a), 0])
        zig = (.40 + s * .75 * (a1 - a0)) / 15 * .27 * (1 + math.sin(u * 2 * math.pi * 15))
        V.append(p + d * (s * math.sin(sl) + zig) - np.array([0, 0, s * math.cos(sl)]))
        w = .62 + .85 * (j / NR)
        Rst.append(((u - .5) * w, 0, -s))
F = [(j * (NA + 1) + i, j * (NA + 1) + i + 1, (j + 1) * (NA + 1) + i + 1, (j + 1) * (NA + 1) + i) for j in range(NR) for i in range(NA)]
me = bpy.data.meshes.new('Manto')
me.from_pydata([tuple(map(float, v)) for v in V], [], F)
uv = me.uv_layers.new(name='UVMap')
for p in me.polygons:
    for l, v in zip(p.loop_indices, p.vertices):
        uv.data[l].uv = ((v % (NA + 1)) / NA, (v // (NA + 1)) / NR)
ob = bpy.data.objects.new('Manto', me)
S.collection.objects.link(ob)
g = ob.vertex_groups.new(name='pin')
for j in range(3):
    for i in range(NA + 1):
        w = 1. if (i < 9 and j < 2) or i > NA - 6 else (.6 if j == 0 else 0)
        if w:
            g.add([j * (NA + 1) + i], w, 'REPLACE')
c = ob.modifiers.new('Cl', 'CLOTH')
s = c.settings
q = c.collision_settings
s.quality = 7
s.mass = .42
s.tension_stiffness = 25
s.compression_stiffness = 25
s.shear_stiffness = 8
s.bending_stiffness = .5
s.air_damping = 1.6
s.tension_damping = 8
s.compression_damping = 8
s.vertex_group_mass = 'pin'
s.pin_stiffness = .8
q.collision_quality = 3
q.distance_min = .006
q.use_self_collision = False
q.friction = 18
N = 72
c.point_cache.frame_start = 1
c.point_cache.frame_end = N
S.frame_start = 1
S.frame_end = N
for f in range(1, N + 1):
    S.frame_set(f)
dg = bpy.context.evaluated_depsgraph_get()
n = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
ob.modifiers.clear()
ob.data = n
o.modifiers.clear()
# a túnica simulada entra só pela saia
with bpy.data.libraries.load(W + '/tunica.blend') as (a, b):
    b.objects = ['Tunica']
S.collection.objects.link(b.objects[0])
b.objects[0].modifiers.clear()
print('manto', [round(x, 2) for x in ob.dimensions])
bpy.ops.wm.save_as_mainfile(filepath=W + '/manto.blend')
