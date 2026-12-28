"""Bake de irradiância no Cycles com remoção de ruído (OIDN) e dilatação de bordas."""
import time
import bpy
import numpy as np


def denoise(a):
    """a: HxWx4 float linear."""
    h, w = a.shape[:2]
    src = bpy.data.images.new('dn_src', w, h, float_buffer=True, alpha=True)
    src.pixels.foreach_set(a.astype(np.float32).ravel())
    src.update()
    import tempfile, os
    d = tempfile.mkdtemp()
    src.filepath_raw = d + '/a.exr'; src.file_format = 'OPEN_EXR'; src.save()
    im = bpy.data.images.load(d + '/a.exr')
    sc = bpy.data.scenes.new('dn')
    nt = bpy.data.node_groups.new('dn', 'CompositorNodeTree'); sc.compositing_node_group = nt
    nt.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor')
    i = nt.nodes.new('CompositorNodeImage'); i.image = im
    n = nt.nodes.new('CompositorNodeDenoise')
    c = nt.nodes.new('NodeGroupOutput')
    nt.links.new(i.outputs[0], n.inputs[0]); nt.links.new(n.outputs[0], c.inputs[0])
    sc.render.resolution_x, sc.render.resolution_y = w, h
    sc.render.resolution_percentage = 100
    sc.render.image_settings.file_format = 'OPEN_EXR'
    sc.render.filepath = d + '/b.exr'
    bpy.ops.render.render(write_still=True, scene=sc.name)
    r = bpy.data.images.load(d + '/b.exr')
    o = np.empty(w * h * 4, np.float32); r.pixels.foreach_get(o)
    bpy.data.scenes.remove(sc); bpy.data.node_groups.remove(nt)
    for x in (src, im, r):
        bpy.data.images.remove(x)
    return o.reshape(h, w, 4)


def light_setup(spp, world, strength, bounces):
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.samples = spp
    s.cycles.use_adaptive_sampling = False
    s.cycles.max_bounces = s.cycles.diffuse_bounces = bounces
    s.cycles.glossy_bounces = 1
    s.cycles.caustics_reflective = s.cycles.caustics_refractive = False
    s.cycles.sample_clamp_indirect = 6
    w = bpy.data.worlds.get('bk') or bpy.data.worlds.new('bk')
    s.world = w; w.use_nodes = True
    bg = w.node_tree.nodes['Background']
    bg.inputs[0].default_value = (*world, 1); bg.inputs[1].default_value = strength
    return s


def buried(obj, img, size):
    """Fração do hemisfério de cada texel que enxerga costas de face: perto de 1 o texel está enfiado noutra peça e só gravaria preto."""
    s = light_setup(12, (0, 0, 0), 0, 1); undo = []; lights = [o for o in bpy.data.objects if o.type == 'LIGHT' and not o.hide_render]
    for o in lights:
        o.hide_render = True
    for m in bpy.data.materials:
        nt = m.node_tree; out = next((n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'), None) if m.use_nodes else None
        if not out or not out.inputs[0].links:
            continue
        g, e, d, a = (nt.nodes.new(f'ShaderNode{k}') for k in ('NewGeometry', 'Emission', 'BsdfDiffuse', 'AddShader')); old = out.inputs[0].links[0].from_socket
        d.inputs[0].default_value = (1, 1, 1, 1); nt.links.new(g.outputs['Backfacing'], e.inputs[1]); nt.links.new(e.outputs[0], a.inputs[0]); nt.links.new(d.outputs[0], a.inputs[1]); nt.links.new(a.outputs[0], out.inputs[0])
        undo.append((nt, out, old, (g, e, d, a)))
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, use_clear=True, margin=0)
    v = np.empty(size * size * 4, np.float32); img.pixels.foreach_get(v)
    for nt, out, old, ns in undo:
        nt.links.new(old, out.inputs[0])
        for n in ns:
            nt.nodes.remove(n)
    for o in lights:
        o.hide_render = False
    return v.reshape(size, size, 4)[..., 0]


def bake(obj, uvname, size, spp, world=(0, 0, 0), strength=1, bounces=4, dn=True, clean=False):
    s = light_setup(spp, world, strength, bounces)
    img = bpy.data.images.new('bake', size, size, float_buffer=True, alpha=True)
    img.generated_color = (0, 0, 0, 0)
    for m in obj.data.materials:
        nt = m.node_tree
        n = nt.nodes.get('BAKE') or nt.nodes.new('ShaderNodeTexImage')
        n.name = 'BAKE'; n.image = img
        for k in nt.nodes:
            k.select = False
        n.select = True; nt.nodes.active = n
    obj.data.uv_layers.active = obj.data.uv_layers[uvname]
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True); bpy.context.view_layer.objects.active = obj
    b = s.render.bake
    b.use_pass_direct = b.use_pass_indirect = True
    b.use_pass_color = False
    b.margin = max(4, size // 256); b.margin_type = 'EXTEND'
    hid = buried(obj, img, size) > .4 if clean else None
    if clean:
        light_setup(spp, world, strength, bounces)
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, use_clear=True, margin=b.margin)
    a = np.empty(size * size * 4, np.float32); img.pixels.foreach_get(a)
    a = a.reshape(size, size, 4)
    empty = a[..., 3] < .5
    if clean:
        empty |= hid
    if empty.any() and not empty.all():                                  # sem fundo preto: o denoise não escurece as emendas das ilhas
        from scipy import ndimage
        a = a[tuple(ndimage.distance_transform_edt(empty, return_distances=False, return_indices=True))]
    a[..., 3] = 1
    bpy.data.images.remove(img)
    if dn:
        a = denoise(a)
    for m in obj.data.materials:
        n = m.node_tree.nodes.get('BAKE')
        if n:
            m.node_tree.nodes.remove(n)
    return a


def solids(me):
    """Faces de peças fechadas e coerentes (caixas, tornos): o volume com sinal diz qual lado é fora. Devolve {face: virar?}
    e, para cascas abertas de giro coerente (almofadas, sancas), {face: casca}: a casca inteira vira ou não vira junta."""
    n = len(me.vertices); co = np.empty(n * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    _, w = np.unique(np.round(co * 2e4).astype(np.int64), axis=0, return_inverse=True); w = w.ravel()
    P = [[w[i] for i in p.vertices] for p in me.polygons]; R = [[co[i] for i in p.vertices] for p in me.polygons]
    par = list(range(w.max() + 1))

    def find(i):
        while par[i] != i:
            par[i] = par[par[i]]; i = par[i]
        return i
    edge = {}
    for f in P:
        for a, b in zip(f, f[1:] + f[:1]):
            if a != b:
                edge[a, b] = edge.get((a, b), 0) + 1; par[find(a)] = find(b)
    bad = {find(a) for (a, b), c in edge.items() if c != 1 or edge.get((b, a)) != 1}
    torn = {find(a) for (a, b), c in edge.items() if c != 1}
    vol = {}
    for f, r in zip(P, R):
        c = find(f[0])
        if c not in bad:
            vol[c] = vol.get(c, 0.) + sum(float(np.dot(r[0], np.cross(r[i], r[i + 1]))) for i in range(1, len(r) - 1))
    return {i: vol[find(f[0])] < 0 for i, f in enumerate(P) if find(f[0]) in vol}, {i: find(f[0]) for i, f in enumerate(P) if find(f[0]) in bad and find(f[0]) not in torn}


def orient(objs, room, far=None, eyes=()):
    """Vira as faces de costas: vale o lado de onde se enxerga mais longe.
    No cômodo, raio que não bate em nada saiu do navio e conta zero; numa peça solta, conta como aberto.
    eyes: pontos por onde se anda e lâmpadas. O lado que enxerga algum deles ganha de um vão fechado, por maior que seja."""
    from mathutils.bvhtree import BVHTree
    t0 = time.time(); V, F, own, fix = [], [], [], []; E_ = eyes
    for o in objs:
        me = o.data if hasattr(o, 'data') else o
        n = len(V); V += [v.co[:] for v in me.vertices]; done, shell = solids(me)
        fix += [(me, i) for i, b in done.items() if b]
        for p in me.polygons:
            if p.index in done:
                F.append(tuple(n + i for i in p.vertices)); continue
            F.append(tuple(n + i for i in p.vertices)); c = p.center.copy()
            pts = [c] if p.area < .004 else [c] + [c.lerp(me.vertices[i].co, .9) for i in list(p.vertices)[:4]]
            wide = []
            if len(E_) and p.area > .5 and len(p.vertices) == 4:           # parede grande coberta de almofadas: só as frestas entre elas enxergam a sala
                q = [me.vertices[i].co for i in p.vertices]; wide = [q[0].lerp(q[1], u).lerp(q[3].lerp(q[2], u), v) for u in np.linspace(.011, .987, 11) for v in np.linspace(.013, .985, 9)]
            own.append((me, p.index, p.normal.copy(), pts, shell.get(p.index), wide))
    if not F:
        return
    T = BVHTree.FromPolygons(V, F); FAR = far or (3. if room else 1.2); flips = {}; miss = 0. if room else FAR * (3 if far else 1); votes = {}
    rnd = np.random.RandomState(5); D = rnd.normal(size=(7, 3)); D /= np.linalg.norm(D, axis=1)[:, None]; D = [tuple(d * .75) for d in D]
    E = np.array(eyes, float).reshape(-1, 3)
    for me, i, n, c, sh, wide in own:
        s = [0., 0.]
        near = E[np.argsort(((E - np.array(c[0])) ** 2).sum(1))[:14]] if len(E) else ()
        for e in near:
            for q in c + wide:                                             # vários pontos: uma viga pode tapar o centro
                u = type(n)(e) - q; k = 0 if u.dot(n) > 0 else 1; L = u.length
                if abs(u.dot(n)) > .03 * L and not s[k] and T.ray_cast(q + n * (.0008 if k == 0 else -.0008), u / L, L)[3] is None:
                    s[k] = 40 * len(c)
            if s[0] and s[1]:                                              # divisória vista dos dois lados: fica como foi modelada
                s = [80 * len(c), 0.]; break
        for k, sg in ((0, 1), (1, -1)) if not s[0] > 40 * len(c) else ():
            m = n * sg
            for a, d in [(c[0] + m * .0008, d) for d in D] if len(c) == 1 else [(q + m * .0008, d) for q in c for d in D[:3]]:
                u = m.copy(); u.x += d[0]; u.y += d[1]; u.z += d[2]
                h = T.ray_cast(a, u.normalized(), 60. if room else FAR)[3]
                s[k] += miss if h is None else min(h, FAR)
        k = 1 / len(c) if len(c) > 1 else 1 / 2.3
        q = c[0]; key = (me.name, *(round(v, 2) for v in n), round(q.dot(n), 3), *(int(v // .7) for v in q)) if sh is None else (me.name, sh)   # faces do mesmo plano, ou da mesma casca, votam juntas
        g = votes.setdefault(key, [0., 0., me, []]); A = me.polygons[i].area + 1e-6
        g[0] += s[0] * k * A; g[1] += s[1] * k * A; g[3].append(i); g.append(A)
    for g in votes.values():
        if g[1] > g[0] * 1.35 + .008 * sum(g[4:]):
            flips.setdefault(g[2], []).extend(g[3])
    for me, i in fix:
        flips.setdefault(me, []).append(i)
    for me, L in flips.items():
        for i in L:
            me.polygons[i].flip()
        me.update()
    print('## orientação', len(F), 'viradas', sum(map(len, flips.values())), f'{time.time() - t0:.0f}s', flush=True)
