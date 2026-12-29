"""Cajado e sabre: malhas densas que viram peças leves com normal gravada (assar.py)."""
import bpy, bmesh, sys, os, math
import numpy as np
from mathutils import Matrix as M, Vector as V
from corpo import pts, grava, cor, corta, ilhas

T = lambda x, y, z: M.Translation((x, y, z))
R = lambda a, e='Z': M.Rotation(math.radians(a), 4, e)


def le(f):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=f'glb/{f}.glb')
    obs = [o for o in bpy.data.objects if o.type == 'MESH']
    for o in obs:
        o.data.transform(o.matrix_world)
        o.parent = None
        o.matrix_world = M.Identity(4)
    for o in obs:
        while len(o.data.uv_layers) > 1:
            o.data.uv_layers.remove(o.data.uv_layers[-1])
        if o.data.uv_layers:
            o.data.uv_layers[0].name = 'UV0'
        for c in list(o.data.color_attributes):
            o.data.color_attributes.remove(c)
    for o in list(bpy.data.objects):
        if o.type != 'MESH':
            bpy.data.objects.remove(o)
    return obs


def madeira(obs):
    m = bpy.data.materials.new('madeira')
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    tc = nt.nodes.new('ShaderNodeTexCoord')
    mp = nt.nodes.new('ShaderNodeMapping')
    mp.inputs['Scale'].default_value = (3.2, 3.2, 1.1)
    nt.links.new(tc.outputs['Object'], mp.inputs[0])

    def img(f, nc):
        t = nt.nodes.new('ShaderNodeTexImage')
        t.image = bpy.data.images.load(os.path.abspath(f'ph/rough_wood/{f}.jpg'))
        t.projection = 'BOX'
        t.projection_blend = .35
        if nc:
            t.image.colorspace_settings.name = 'Non-Color'
        nt.links.new(mp.outputs[0], t.inputs[0])
        return t.outputs[0]
    hs = nt.nodes.new('ShaderNodeHueSaturation')
    hs.inputs['Value'].default_value = .55
    hs.inputs['Saturation'].default_value = 1.7
    nt.links.new(img('diff', False), hs.inputs['Color'])
    nt.links.new(hs.outputs[0], b.inputs['Base Color'])
    nt.links.new(img('rough', True), b.inputs['Roughness'])
    for o in obs:
        o.data.materials.clear()
        o.data.materials.append(m)


def cetro():
    obs = le('873f596f')
    a = np.concatenate([pts(o) for o in obs])
    k = 1.95 / (a[:, 0].max() - a[:, 0].min())
    c = (a.min(0) + a.max(0)) / 2
    X = R(-90, 'Y') @ M.Scale(k, 4) @ T(-a[:, 0].min(), -c[1], -c[2])
    for o in obs:
        o.data.transform(X)
    a = np.concatenate([pts(o) for o in obs])
    if a[:, 2].max() < .1:
        raise SystemExit('eixo')
    f = a[(a[:, 2] > 1.12) & (a[:, 2] < 1.32)]
    d = (f.min(0) + f.max(0)) / 2
    print('## pega', f.min(0).round(3), f.max(0).round(3))
    for o in obs:
        o.data.transform(T(-d[0], -d[1], 0))
    # haste mais fina, na medida do punho: encolhe cada fatia em volta do próprio centro
    a = np.concatenate([pts(o) for o in obs])
    zs = np.linspace(0, 1.95, 60)
    cs = np.array([(lambda q: (q.min(0) + q.max(0)) / 2 if len(q) else np.zeros(3))(a[abs(a[:, 2] - z) < .03]) for z in zs])
    for o in obs:
        p = pts(o)
        k = .52 + .36 * np.clip((p[:, 2] - 1.38) / .22, 0, 1)
        for i in (0, 1):
            c = np.interp(p[:, 2], zs, cs[:, i])
            p[:, i] = c + (p[:, i] - c) * k
        grava(o, p)
    cr = [o for o in obs if 'Staff2' in o.name][0]
    md = cr.modifiers.new('d', 'DECIMATE')
    md.ratio = .25
    bpy.context.view_layer.objects.active = cr
    bpy.ops.object.modifier_apply(modifier='d')
    for p in cr.data.polygons:
        p.use_smooth = False
    cor(cr, 'cristal', (.02, .12, .6), .12)
    # a haste vem em blocos de triângulos soltos: sem soldar, a redução abre furos
    h = [o for o in obs if o != cr]
    bpy.ops.object.select_all(action='DESELECT')
    for o in h:
        o.select_set(True)
    bpy.context.view_layer.objects.active = h[0]
    bpy.ops.object.join()
    bm = bmesh.new()
    bm.from_mesh(h[0].data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    print('## bordas soltas', sum(e.is_boundary for e in bm.edges), len(bm.verts))
    bm.to_mesh(h[0].data)
    bm.free()
    for p in h[0].data.polygons:
        p.use_smooth = True
    madeira(h[:1])


def sabre():
    obs = le('d3cfc747')
    for o in list(obs):
        if o.data.materials[0].name.startswith('wire') and o.name != 'Object_14':
            obs.remove(o)
            bpy.data.objects.remove(o)
    X = R(GIRO) @ M.Scale(.00098, 4) @ R(-90, 'X') @ T(-20, -178, -32.4)
    for o in obs:
        o.data.transform(X)


GIRO = float(os.environ.get('GIRO', 90))
for n in sys.argv[1:]:
    globals()[n]()
    os.makedirs('prep', exist_ok=True)
    P = np.concatenate([pts(o) for o in bpy.data.objects if o.type == 'MESH'])
    print('ok', n, P.min(0).round(3), P.max(0).round(3))
    bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(f'prep/{n}.blend'))
