"""Exporta os acessórios com a origem na pega (ou no chão, os que se apoiam). Z = cabo, -Y = frente."""
import bpy, sys, os, math, glob
import numpy as np
from mathutils import Matrix as M, Vector as V
from corpo import pts, grava, cor
from assar import quantiza

R = lambda a, e='Z': M.Rotation(math.radians(a), 4, e)
T = lambda x, y, z: M.Translation((x, y, z))
S = lambda k: M.Scale(k, 4)
LANCA = V((0, -1.17, .97))
ITENS = dict(
    megaphone=('Megaphone_01', R(90) @ T(-.03, 0, .12)),
    sword=('antique_estoc', S(.78) @ T(0, 0, -.06)),
    katana=('antique_katana_01', R(90) @ T(-.012, 0, .08)),
    axe=('wooden_axe_02', S(1.1) @ T(0, -.012, .10)),
    spade=('rusted_spade_01', S(1.16) @ T(0, 0, .503)),
    wrench=('pipe_wrench', S(1.6) @ T(.0, 0, .12)),
    spear=('LANCA', None),
    staff=('wooden_broom', None),
    pickaxe=('picke_dirty_01', R(90) @ S(1.08) @ T(-.005, 0, -.12)),
    ninjato=('5dcc07e2', None),
    ukulele=('Ukulele_01', S(1.15) @ T(0, .012, -.345)),
)


def le(n):
    antes = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath='glb/f6107094.glb' if n == 'LANCA' else f'glb/{n}.glb' if os.path.exists(f'glb/{n}.glb') else glob.glob(f'ph/{n}/*.gltf')[0])
    r = []
    for o in set(bpy.data.objects) - antes:
        if o.type == 'MESH':
            o.data.transform(o.matrix_world)
            o.parent = None
            o.matrix_world = M.Identity(4)
            r.append(o)
        else:
            bpy.data.objects.remove(o)
    return r


def faz(nome):
    fonte, X = ITENS[nome]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    obs = le(fonte)
    if nome == 'spear':
        w = next(o for o in obs if o.data.materials[0].name == 'Wood')
        p = pts(w)
        c = p.mean(0)
        d = np.linalg.svd(p - c, full_matrices=False)[2][0]
        if d[2] < 0:
            d = -d
        q = V(d).rotation_difference(V((0, 0, 1))).to_matrix().to_4x4()
        X = q @ M.Translation(-V(c))
        zmin = min((X @ v.co).z for v in w.data.vertices)
        X = T(0, 0, -zmin * 1.05) @ S(1.05) @ X
    if nome == 'ninjato':
        lam = pts(next(o for o in obs if 'Blade_0' in o.name)).mean(0)
        cabo = pts(next(o for o in obs if 'Handle' in o.name))
        pega = (cabo.min(0) + cabo.max(0)) / 2
        q = V(lam - pega).rotation_difference(V((0, 0, 1))).to_matrix().to_4x4()
        X = S(.76) @ q @ M.Translation(-V(pega))
        for m in bpy.data.materials:
            b = m.node_tree.nodes['Principled BSDF']
            c, r, me = {'Handle': ((.012, .012, .014), .72, 0), 'Strips': ((.05, .05, .055), .6, 0), 'Ring': ((.10, .085, .06), .42, 1),
                        'GaurdDesign': ((.30, .19, .07), .38, 1), 'Metal': ((.35, .33, .30), .35, 1)}.get(m.name, ((.33, .345, .36), .27, 1))
            for i in ('Base Color', 'Roughness', 'Metallic'):
                for l in list(b.inputs[i].links):
                    m.node_tree.links.remove(l)
            b.inputs['Base Color'].default_value = (*c, 1)
            b.inputs['Roughness'].default_value = r
            b.inputs['Metallic'].default_value = me
    if nome == 'staff':
        for o in list(obs):
            if 'handle' not in o.name:
                obs.remove(o)
                bpy.data.objects.remove(o)
        X = M.Diagonal((1.12, 1.12, 1.3, 1)) @ T(0, 0, .041)
    for o in obs:
        o.data.transform(X)
    if nome == 'ninjato':
        # a lâmina original tem fio serrilhado: refaz com seção de seis lados e ponta em cunha
        velha = [o for o in obs if 'Blade' in o.name]
        P = np.concatenate([pts(o) for o in velha])
        x0, x1 = P[:, 0].min(), P[:, 0].max()
        y0, y1 = P[:, 1].min(), P[:, 1].max()
        z0, z1 = P[:, 2].min(), P[:, 2].max()
        print('## lamina', P.min(0), P.max(0))
        eixo = 0 if x1 - x0 > y1 - y0 else 1
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        L, e = max(x1 - x0, y1 - y0) * .42, .0032
        sec = [(L, -e * .8), (L, e * .8), (-L * .25, e), (-L, .0002), (-L, -.0002), (-L * .25, -e)]
        v = []
        for z, corte in ((z0, 0), (z1 - .05, 0), (z1, 1)):
            for a, b in sec:
                zz = z - (.0 if not corte else (L - a) * -.0 + (a + L) * .55)
                w = (a, b * (.25 if corte else 1))
                v.append((cx + (w[0] if eixo == 0 else w[1]), cy + (w[1] if eixo == 0 else w[0]), zz))
        f = [tuple(k * 6 + i for i in (j, (j + 1) % 6)) + tuple((k + 1) * 6 + i for i in ((j + 1) % 6, j)) for k in (0, 1) for j in range(6)]
        f += [tuple(range(5, -1, -1)), tuple(range(12, 18))]
        me = bpy.data.meshes.new('lamina')
        me.from_pydata(v, [], f)
        l = bpy.data.objects.new('lamina', me)
        bpy.context.scene.collection.objects.link(l)
        me.materials.append(velha[0].data.materials[0])
        bpy.context.view_layer.objects.active = l
        md = l.modifiers.new('b', 'BEVEL')
        md.width = .0004
        md.segments = 2
        md.harden_normals = True
        for w in me.polygons:
            w.use_smooth = True
        bpy.ops.object.modifier_apply(modifier='b')
        bm = __import__('bmesh').new()
        bm.from_mesh(me)
        __import__('bmesh').ops.recalc_face_normals(bm, faces=bm.faces)
        bm.to_mesh(me)
        for o in velha:
            obs.remove(o)
            bpy.data.objects.remove(o)
        obs.append(l)
    if nome == 'staff':
        cu = bpy.data.curves.new('gancho', 'CURVE')
        cu.dimensions = '3D'
        cu.bevel_depth = .0055
        cu.bevel_resolution = 4
        s = cu.splines.new('BEZIER')
        P = [(0, .0, 1.55), (0, -.012, 1.68), (0, -.02, 1.80), (0, -.10, 1.86), (0, -.17, 1.80), (0, -.155, 1.755), (0, -.125, 1.77)]
        s.bezier_points.add(len(P) - 1)
        for b, c in zip(s.bezier_points, P):
            b.co = c
            b.handle_left_type = b.handle_right_type = 'AUTO'
        g = bpy.data.objects.new('gancho', cu)
        bpy.context.scene.collection.objects.link(g)
        me = bpy.data.meshes.new_from_object(g.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        bpy.data.objects.remove(g)
        g = bpy.data.objects.new('gancho', me)
        for f in me.polygons:
            f.use_smooth = True
        bpy.context.scene.collection.objects.link(g)
        cor(g, 'ferro', (.03, .028, .026), .5, 1.)
        obs.append(g)
        for z in (1.56, 1.66):
            bpy.ops.mesh.primitive_torus_add(major_radius=.0185, minor_radius=.0035, major_segments=32, minor_segments=8, location=(0, -.004, z))
            a = bpy.context.object
            bpy.ops.object.shade_smooth()
            bpy.ops.object.transform_apply(location=True, scale=True)
            cor(a, 'ferro', (.03, .028, .026), .5, 1.)
            obs.append(a)
        l = le('Lantern_01')
        for o in l:
            t = sum(len(p.vertices) - 2 for p in o.data.polygons)
            if t > 12000:
                bpy.context.view_layer.objects.active = o
                md = o.modifiers.new('d', 'DECIMATE')
                md.ratio = 12000 / t
                bpy.ops.object.modifier_apply(modifier='d')
            o.data.transform(T(0, -.163, 1.755 - .294 * .92 + .004) @ R(90) @ S(.92))
        obs += l
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=10, radius=.011, location=(0, -.163, 1.755 - .294 * .92 + .092 * .92))
        ch = bpy.context.object
        ch.scale = (1, 1, 1.9)
        bpy.ops.object.transform_apply(location=True, scale=True)
        cor(ch, 'chama', (1, .6, .2))
        obs.append(ch)
    for im in bpy.data.images:
        lado = 1024 if nome == 'staff' or 'arm' in im.name or 'rough' in im.name else 2048
        if im.size[0] > lado:
            im.scale(lado, lado)
    for o in bpy.data.objects:
        o.select_set(o in obs)
    bpy.context.view_layer.objects.active = obs[0]
    f = os.path.abspath(f'out/{nome}.glb')
    bpy.ops.export_scene.gltf(filepath=f, export_format='GLB', use_selection=True, export_yup=True, export_image_format='WEBP', export_image_quality=84, export_animations=False,
                              export_tangents=False)
    quantiza(f)
    P = np.concatenate([pts(o) for o in obs])
    print('ok', nome, os.path.getsize(f) // 1024, 'KB', P.min(0).round(3), P.max(0).round(3), [m.name for m in bpy.data.materials])


for n in sys.argv[1:] or ITENS:
    faz(n)
