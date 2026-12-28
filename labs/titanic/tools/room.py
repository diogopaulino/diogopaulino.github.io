"""Monta, assa e exporta um cômodo.
uso: python room.py <nome> --preview arq.png x y z tx ty tz fov [amostras]
     python room.py <nome> --bake <pasta> <tamanho> <amostras>
Saídas do bake: <nome>.glb (s_* = lightmap em uv2, v_* = luz por vértice, p_* = móveis, col = colisão),
<nome>.webp (irradiância: raiz(v / escala)) e <nome>.json (instâncias, sondas L0/L1, portais, luzes)."""
import json, math, os, sys, time
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import numpy as np
import bpy
from kit import *
import mats, bakekit
import doors as D
from bakekit import orient

MATS = json.load(open(HERE + '/../assets/mats.json'))
TEXD = HERE + '/../assets/tex/'


class Room(Kit):
    def __init__(self, name):
        super().__init__()
        self.name = name
        self.lamps, self.portals, self.notes = [], [], []
        self.spawn = (0, 0, 0, 0)
        self.doors = []
        self.world, self.wstr, self.expo, self.sun = (0, 0, 0), 0., 1., None
        self.slim = 30000

    def lamp(self, x, y, z, e, c='ffdfbd', r=.06):
        self.lamps.append((*(self.m @ np.array([x, y, z, 1.]))[:3], e, c, r))

    def portal(self, to, x, y, z, w=1., label='', d=.7, spawn=None):
        self.portals.append(dict(to=to, p=[x, y, z], r=w, d=d, label=label, spawn=spawn))

    def note(self, x, y, z, t, b, r=2.4):
        self.notes.append(dict(p=[x, y, z], t=t, b=b, r=r))


def ph(r, n, *ms, col=None, scale=1):
    """Instancia um modelo do Poly Haven (convertido por props.py)."""
    if n not in r.protos:
        d = np.load(f"{os.environ['TITANIC_CACHE']}/{n}.npz")
        k = Kit()
        for key in d.files:
            if key.endswith(':v'):
                m = key[:-2]
                k.raw(m, d[key] * scale, [tuple(map(int, f)) for f in d[m + ':f']], d[m + ':uv'])
        r.protos[n] = (k, col)
    r.put(n, *ms)


Room.ph = ph


def bmats():
    """Materiais do bake. Metal entra como difuso: o que se grava é a irradiância que chega, e metal puro não teria nenhuma."""
    for k, m in MATS.items():
        t = m.get('t')
        p = TEXD + f'{t}_d.webp' if t else None
        if p and not os.path.exists(p):
            p = None
        if 'e' in m and not m.get('r'):
            mats.make(k, m['c'], emit=0 if k in ('bulb',) else m['e'], tex=None)
            if p:
                nt = bpy.data.materials[k].node_tree
                uv = nt.nodes.new('ShaderNodeUVMap'); uv.uv_map = 'UVMap'
                im = nt.nodes.new('ShaderNodeTexImage'); im.image = bpy.data.images.load(p, check_existing=True)
                em = next(n for n in nt.nodes if n.type == 'EMISSION')
                nt.links.new(uv.outputs[0], im.inputs[0]); nt.links.new(im.outputs[0], em.inputs[0])
        else:
            mats.make(k, m['c'], max(.5, m.get('r', .6)), 0, tex=p, scale=1 / m.get('s', 1), alpha=m.get('g', 1))


def components(G):
    """Separa as faces de um material em grandes (lightmap) e miúdas (vértice), por peça conectada."""
    v = np.concatenate(G['v'])
    par = np.arange(len(v))

    def find(i):
        while par[i] != i:
            par[i] = par[par[i]]; i = par[i]
        return i
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    a, b = [], []
    for f in G['f']:
        for i in range(1, len(f)):
            a.append(f[0]); b.append(f[i])
    n, lab = connected_components(coo_matrix((np.ones(len(a)), (a, b)), shape=(len(v), len(v))), directed=False)
    big = np.zeros(n, bool)
    for f in G['f']:
        p = v[list(f)]
        L = max(np.linalg.norm(p - np.roll(p, 1, 0), axis=1))
        if L > .42:
            big[lab[f[0]]] = True
    ar = np.zeros(n); nf = np.zeros(n)
    for f in G['f']:                                                       # degraus: faces curtas, mas peça larga demais para luz por vértice
        p = v[list(f)]; c = lab[f[0]]; nf[c] += 1
        ar[c] += np.linalg.norm(np.cross(p[1:-1] - p[0], p[2:] - p[0]), axis=1).sum() / 2
    big |= (ar > .15) & (ar / np.maximum(nf, 1) > .006)
    A, B = [], []
    for i, f in enumerate(G['f']):
        (A if big[lab[f[0]]] else B).append(i)
    return A, B


def sub(G, idx):
    v = np.concatenate(G['v'])
    F = [G['f'][i] for i in idx]
    used = np.unique(np.concatenate([np.array(f) for f in F]))
    mp = np.full(len(v), -1); mp[used] = np.arange(len(used))
    return dict(v=[v[used]], f=[[int(mp[i]) for i in f] for f in F], uv=[G['uv'][i] for i in idx], n=len(used))


def build(name):
    import grand, rooms, rooms2, rooms3, rooms4
    r = Room(name)
    next(getattr(m, name) for m in (grand, rooms3, rooms, rooms2, rooms4) if hasattr(m, name))(r)
    for o in D.finish(r):
        D.backing(r, o, getattr(r, 'hall', 'white'))
    return r


def scene(r, split):
    s = reset()
    bmats()
    st = {}
    nolm = {k for k, m in MATS.items() if 'e' in m or 'g' in m or m.get('m', 0) >= .9}
    for mt, G in r.g.items():
        M = bpy.data.materials.get(mt) or mats.make(mt)
        if split:
            A, B = components(G) if mt not in nolm else ([], range(len(G['f'])))
            for pre, idx in (('s_', A), ('v_', B)):
                if len(idx):
                    st[pre + mt] = link(bpy.data.objects.new(pre + mt, mesh_from(pre + mt, sub(G, idx), M)))
        else:
            st['s_' + mt] = link(bpy.data.objects.new('s_' + mt, mesh_from(mt, G, M)))
    pm = {}
    used = {n for n, _ in r.inst}
    for n in used:
        pm[n] = [(mt, mesh_from(f'p_{n}__{mt}', G, bpy.data.materials.get(mt) or mats.make(mt), 40)) for mt, G in r.protos[n][0].g.items()]
    for n in used:
        orient([me for _, me in pm[n]], False)
    if split or os.environ.get('SLIM'):
        lighten(r, st, pm)
    for i, (n, m) in enumerate(r.inst):
        for mt, me in pm[n]:
            M = bmat(m); L, q, sc = M.decompose(); ok = (M - type(M).LocRotScale(L, q, sc)); ok = max(abs(v) for l in ok for v in l) < 1e-4
            if not ok:                                                     # matriz com cisalhamento (painel de rampa): objeto não guarda, a malha sim
                me = me.copy(); me.transform(M)
            o = link(bpy.data.objects.new(f'i{i}', me))
            if ok:
                o.matrix_world = M
    if r.doors:
        leaves = {n: [mesh_from(f'{n}__{mt}', G, bpy.data.materials.get(mt) or mats.make(mt)) for mt, G in k.g.items()] for n, k in D.protos().items() if any(n.startswith(f"porta_{o['type']}_") for o in r.doors)}
        for L in leaves.values():
            orient(L, False)
        for d in r.doors:
            for n, m in D.leaf_mats(d):
                for me in leaves[n]:
                    o = link(bpy.data.objects.new('i_porta', me)); o.matrix_world = bmat(m)
    for (x, y, z, e, c, rad) in r.lamps:
        l = bpy.data.lights.new('p', 'POINT'); l.energy = e; l.shadow_soft_size = rad; l.color = mats.lin(c)
        o = link(bpy.data.objects.new('p', l)); o.location = b3([(x, y, z)])[0]
    if r.sun:
        d, e, c = r.sun
        l = bpy.data.lights.new('sun', 'SUN'); l.energy = e; l.color = mats.lin(c); l.angle = .02
        o = link(bpy.data.objects.new('sun', l))
        from mathutils import Vector
        o.rotation_euler = Vector(b3([d])[0]).to_track_quat('-Z', 'Y').to_euler()
    eyes = [l[:3] for l in r.lamps] + [(p['p'][0], p['p'][1] + 1.5, p['p'][2]) for p in r.portals + r.notes] + [(r.spawn[0], r.spawn[1] + 1.6, r.spawn[2])]
    orient([o for k, o in st.items() if not k.endswith("coal")], True, eyes=b3(eyes))
    return s, st, pm


def lighten(r, st, pm):
    """Afina os ornamentos miúdos: gesso, entalhe e móveis repetidos têm mais triângulos do que a tela mostra."""
    if not r.slim:
        return
    n = {}
    for k, _ in r.inst:
        n[k] = n.get(k, 0) + 1

    def cut(o, q, ang):
        if q > .97:
            return o.data
        m = o.modifiers.new('d', 'DECIMATE'); m.ratio = q
        dg = bpy.context.evaluated_depsgraph_get(); dg.update(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); nm = o.data.name; o.data.name = '_'; o.data = me; me.name = nm
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.set_sharp_from_angle(angle=math.radians(ang)); return me
    tri = lambda me: sum(p.loop_total - 2 for p in me.polygons)
    for k, o in st.items():
        t = tri(o.data)
        if k.startswith('v_') and t > r.slim:
            cut(o, (r.slim + .22 * (t - r.slim)) / t, 45)
    for k, L in pm.items():
        t = sum(tri(me) for _, me in L); cap = 950 if n[k] > 100 else 1500 if n[k] > 24 else 2300 if n[k] > 3 else 7000
        if t > cap:
            for i, (mt, me) in enumerate(L):
                o = link(bpy.data.objects.new('_', me)); q = cut(o, cap / t, 45); bpy.data.objects.remove(o); L[i] = (mt, q)
    print('##', r.name, 'enxuto', sum(tri(o.data) for o in st.values()), 'móveis', sum(n[k] * sum(tri(me) for _, me in L) for k, L in pm.items()), flush=True)


def preview(r, out, cams, spp=48, res=(1100, 640)):
    s, st, pm = scene(r, False)
    from mathutils import Vector
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (*r.world, 1); w.node_tree.nodes['Background'].inputs[1].default_value = r.wstr
    for n in ('bulb',):
        for nd in bpy.data.materials[n].node_tree.nodes:
            if nd.type == 'EMISSION':
                nd.inputs[1].default_value = MATS[n]['e']
    if os.environ.get('CULL'):                                             # mostra o que o app veria: faces de costas somem
        for m in bpy.data.materials:
            nt = m.node_tree
            if not m.use_nodes or MATS.get(m.name, {}).get('ds'):
                continue
            o = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL'); b = o.inputs[0].links[0].from_socket
            g = nt.nodes.new('ShaderNodeNewGeometry'); t = nt.nodes.new('ShaderNodeBsdfTransparent'); x = nt.nodes.new('ShaderNodeMixShader')
            nt.links.new(g.outputs['Backfacing'], x.inputs[0]); nt.links.new(b, x.inputs[1]); nt.links.new(t.outputs[0], x.inputs[2]); nt.links.new(x.outputs[0], o.inputs[0])
    cam = bpy.data.cameras.new('c'); co = link(bpy.data.objects.new('c', cam)); s.camera = co; cam.clip_start = .02
    s.cycles.samples = spp; s.cycles.use_denoising = True; s.cycles.max_bounces = 5; s.cycles.sample_clamp_indirect = 5
    s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'; s.view_settings.exposure = math.log2(r.expo)
    for i, c in enumerate(cams):
        bp, bt = Vector(b3([c[:3]])[0]), Vector(b3([c[3:6]])[0])
        co.location = bp; co.rotation_euler = (bt - bp).to_track_quat('-Z', 'Y').to_euler()
        cam.lens_unit = 'FOV'; cam.angle = math.radians(c[6])
        s.render.resolution_x, s.render.resolution_y = [int(v) for v in os.environ.get("RES", f"{res[0]}x{res[1]}").split("x")]
        s.render.filepath = out if len(cams) == 1 else out.replace('.png', f'_{i}.png')
        bpy.ops.render.render(write_still=True)


def join(objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    return bpy.context.view_layer.objects.active


def vbake(obj, spp):
    """Irradiância por canto de face. Mede numa cópia com os cantos recuados para dentro da face:
    canto exato costuma estar enterrado na peça vizinha e gravaria preto."""
    s = bpy.context.scene
    me = obj.data
    nl = len(me.loops)
    vi = np.empty(nl, np.int32); me.loops.foreach_get('vertex_index', vi)
    co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)[vi]
    st = np.empty(len(me.polygons), np.int32); me.polygons.foreach_get('loop_start', st)
    ct = np.empty(len(me.polygons), np.int32); me.polygons.foreach_get('loop_total', ct)
    pn = np.empty(len(me.polygons) * 3, np.float32); me.polygons.foreach_get('normal', pn); pn = np.repeat(pn.reshape(-1, 3), ct, 0)
    cen = np.repeat(np.add.reduceat(co, st, 0) / ct[:, None], ct, 0); d = cen - co; L = np.linalg.norm(d, axis=1)[:, None] + 1e-9
    q = co + d / L * np.minimum(L * .3, .05) + pn * .0015
    # quadradinho no centro de cada face: é a referência quando frisos escondem todos os cantos
    np_ = len(st); mid = cen[st] + pn[st] * .0015; t = np.cross(pn[st], np.where(np.abs(pn[st][:, 1:2]) < .9, (0, 1, 0), (1, 0, 0))); t /= np.linalg.norm(t, axis=1)[:, None] + 1e-9
    b = np.cross(pn[st], t); e = np.minimum(np.minimum.reduceat(L[:, 0], st) * .15, .02)[:, None]
    q = np.concatenate([q, np.stack([mid - t * e - b * e, mid + t * e - b * e, mid + t * e + b * e, mid - t * e + b * e], 1).reshape(-1, 3)])
    cp = bpy.data.meshes.new('vb'); cp.from_pydata(q.tolist(), [], [tuple(range(i, i + n)) for i, n in zip(st.tolist(), ct.tolist())] + [tuple(range(nl + 4 * i, nl + 4 * i + 4)) for i in range(np_)])
    for m in me.materials:
        cp.materials.append(m)
    mi = np.empty(len(me.polygons), np.int32); me.polygons.foreach_get('material_index', mi); cp.polygons.foreach_set('material_index', np.concatenate([mi, mi])); cp.update()
    ob = link(bpy.data.objects.new('vb', cp)); ob.matrix_world = obj.matrix_world.copy()
    ob.visible_diffuse = ob.visible_glossy = ob.visible_shadow = False
    a = cp.color_attributes.new('L', 'FLOAT_COLOR', 'CORNER')
    cp.color_attributes.active_color = a
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    s.cycles.samples = spp
    s.render.bake.target = 'VERTEX_COLORS'
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, target='VERTEX_COLORS', use_clear=True)
    s.render.bake.target = 'IMAGE_TEXTURES'
    v = np.empty((nl + 4 * np_) * 4, np.float32); a.data.foreach_get('color', v)
    v = v.reshape(-1, 4)[:, :3].copy(); core = v[nl:].reshape(np_, 4, 3).mean(1); v = v[:nl]
    bpy.data.objects.remove(ob); bpy.data.meshes.remove(cp)
    # canto enfiado em outra peça mede zero e mancharia a face toda: herda parte da luz dos cantos livres
    lum = v.mean(1); fm = np.repeat(np.maximum(np.maximum.reduceat(lum, st), core.mean(1)), ct); ok = lum >= .12 * fm
    fa = np.stack([np.add.reduceat(np.where(ok, v[:, i], 0), st) + core[:, i] for i in range(3)], 1) / (1 + np.add.reduceat(ok.astype(int), st))[:, None]
    v = np.where(ok[:, None], v, v * .2 + np.repeat(fa, ct, 0) * .8).astype(np.float32)
    ck = [i for i, m in enumerate(me.materials) if m and m.name in ('clock', 'clock_face', 'dial')]
    if ck:                                                                 # mostrador: borda sob o aro e centro sob os ponteiros; usa a luz da caixa em volta
        from scipy.spatial import cKDTree
        d = np.isin(np.repeat(mi, ct), ck); g = ~d & (v.mean(1) > .02)
        if d.any() and g.any():
            v[d] = v[g][cKDTree(co[g]).query(co[d], k=min(80, int(g.sum())))[1]].mean(1)
    # média por vértice+normal suaviza o ruído
    nm = np.array([l[:] for l in (c.vector for c in me.corner_normals)])
    key = np.concatenate([vi[:, None], np.round(nm * 4).astype(int)], 1)
    _, inv, cnt = np.unique(key, axis=0, return_inverse=True, return_counts=True)
    inv = inv.ravel()
    acc = np.stack([np.bincount(inv, v[:, i]) for i in range(3)], 1) / cnt[:, None]
    nx = np.arange(nl) + 1; nx[st + ct - 1] = st                           # vizinho seguinte na face
    for _ in range(3):                                                     # três voltas pelas arestas tiram o grão que sobra
        i, j = inv, inv[nx]; w = np.bincount(i, minlength=len(cnt)) + np.bincount(j, minlength=len(cnt))
        n = np.stack([np.bincount(i, acc[j, k], len(cnt)) + np.bincount(j, acc[i, k], len(cnt)) for k in range(3)], 1) / w[:, None]
        acc = acc * .5 + n * .5
    return acc[inv]


def slivers(me, N, lim=1.7):
    """Faces cujas ilhas no lightmap têm menos de `lim` texels de largura: sem amostra confiável, vão para luz por vértice."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    nl, np_ = len(me.loops), len(me.polygons)
    uv = np.empty(nl * 2, np.float32); me.uv_layers['LM'].uv.foreach_get('vector', uv); uv = uv.reshape(-1, 2).astype(float) * N
    vi = np.empty(nl, np.int64); me.loops.foreach_get('vertex_index', vi)
    st = np.empty(np_, np.int64); me.polygons.foreach_get('loop_start', st)
    n = np.empty(np_, np.int64); me.polygons.foreach_get('loop_total', n)
    face = np.repeat(np.arange(np_), n)
    co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = np.round(co.reshape(-1, 3)[vi] * 1e4)
    _, key = np.unique(np.concatenate([co, np.round(uv * 20)], 1), axis=0, return_inverse=True); key = key.ravel()
    k, lab = connected_components(coo_matrix((np.ones(nl), (face, np_ + key)), shape=(np_ + key.max() + 1,) * 2), directed=False)
    isl = lab[:np_]; li = isl[face]
    nx = np.arange(nl) + 1; nx[st + n - 1] = st
    area = np.bincount(isl, np.abs(np.bincount(face, uv[:, 0] * uv[nx, 1] - uv[nx, 0] * uv[:, 1], np_)) / 2, k)
    ext = np.zeros(k)
    for a in np.linspace(0, math.pi, 12, endpoint=False):
        d = uv @ (math.cos(a), math.sin(a)); lo = np.full(k, 1e9); hi = np.full(k, -1e9)
        np.minimum.at(lo, li, d); np.maximum.at(hi, li, d); ext = np.maximum(ext, hi - lo)
    w = area / np.maximum(ext, 1e-6)
    return (w < lim)[isl]


def shed(S_, thin):
    """Separa as faces marcadas num objeto à parte, sem lightmap e já refinado."""
    if not thin.any():
        return None
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='DESELECT'); bpy.ops.object.mode_set(mode='OBJECT')
    S_.data.polygons.foreach_set('select', thin); S_.data.update()
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_mode(type='FACE'); bpy.ops.mesh.separate(type='SELECTED'); bpy.ops.object.mode_set(mode='OBJECT')
    T_ = next(o for o in bpy.context.selected_objects if o is not S_)
    T_.data.uv_layers.remove(T_.data.uv_layers['LM']); refine(T_.data)
    return T_


def refine(me, step=.4):
    """Corta tiras longas a cada `step` metros: com vértices só nas pontas, a tira inteira herdaria a sombra dos cantos."""
    import bmesh
    bm = bmesh.new(); bm.from_mesh(me)
    todo = {}
    for e in bm.edges:
        c = math.ceil(e.calc_length() / step) - 1
        if c > 0:
            todo.setdefault(min(c, 60), []).append(e)
    for c, es in todo.items():
        bmesh.ops.subdivide_edges(bm, edges=[e for e in es if e.is_valid], cuts=c, use_grid_fill=False)
    bm.to_mesh(me); bm.free()


def set_color(me, v):
    a = me.color_attributes.new('Color', 'BYTE_COLOR', 'CORNER')
    c = np.ones((len(v), 4), np.float32); c[:, :3] = np.clip(v, 0, 1)
    a.data.foreach_set('color', c.ravel())
    me.color_attributes.active_color = a
    me.color_attributes.render_color_index = me.color_attributes.find('Color')          # é este índice que o exportador glTF usa


ICO = np.array([(x, y, z) for x in (-1, 0, 1) for y in (-1, 0, 1) for z in (-1, 0, 1) if (x, y, z) != (0, 0, 0)], float)
ICO /= np.linalg.norm(ICO, axis=1)[:, None]


def bake_room(r, out, N, spp):
    t0 = time.time()
    os.makedirs(out, exist_ok=True)
    s, st, pm = scene(r, True)
    log = lambda *a: print('##', r.name, f'{time.time() - t0:.0f}s', *a, flush=True)
    big = [o for k, o in st.items() if k.startswith('s_')]
    ns = {k: [m.name for m in o.data.materials] for k, o in st.items()}
    S_ = join(big)
    import bmesh
    bm = bmesh.new(); bm.from_mesh(S_.data); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-4); bm.to_mesh(S_.data); bm.free()      # faces vizinhas do mesmo plano viram uma ilha só, sem emenda na luz
    S_.data.set_sharp_from_angle(angle=math.radians(35))
    small = [o for k, o in st.items() if k.startswith('v_')]
    S_.data.uv_layers.new(name='LM'); S_.data.uv_layers.active = S_.data.uv_layers['LM']
    for turn in range(4):                                                  # tira as lascas e desdobra de novo: o espaço delas vira resolução nas paredes
        bpy.ops.object.select_all(action='DESELECT'); S_.select_set(True); bpy.context.view_layer.objects.active = S_
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.smart_project(angle_limit=math.radians(50), island_margin=2.2 / N, margin_method='FRACTION')
        bpy.ops.object.mode_set(mode='OBJECT')
        thin = slivers(S_.data, N); T_ = shed(S_, thin); log('uv', turn, 'lascas', int(thin.sum()), 'de', len(thin))
        if T_:
            small.append(T_)
        if thin.sum() < .04 * len(thin):
            break
    if os.environ.get('REUSE') and os.path.exists(f'{out}/{r.name}.json'):               # mesma malha, mesmo desdobramento: aproveita o lightmap
        scale = json.load(open(f'{out}/{r.name}.json'))['scale']
        bakekit.light_setup(spp, r.world, r.wstr, 5)
    else:
        a = bakekit.bake(S_, 'LM', N, spp, world=r.world, strength=r.wstr, bounces=5, clean=True)[..., :3]
        log('lightmap', a.max(), np.percentile(a, 99))
        scale = float(max(.5, np.percentile(a, 99.7)))
        from PIL import Image
        enc = np.clip(np.sqrt(np.clip(a / scale, 0, 1)) * 255 + .5, 0, 255).astype(np.uint8)[::-1]
        Image.fromarray(enc).save(f'{out}/{r.name}.webp', quality=88, method=6)
    if small:
        V_ = join(small)
        c = vbake(V_, max(16, spp // 2))
        set_color(V_.data, np.sqrt(np.clip(c / scale, 0, 1)))
        log('vertices', len(c))
    # sondas nos móveis: esferas de 26 direções acima de cada instância
    probes = []
    if r.inst or r.doors:
        K2 = Kit(); P0 = []
        for n, m in r.inst:
            zs = np.concatenate([np.concatenate(g['v']) for g in r.protos[n][0].g.values()])
            top = zs[:, 1].max(); bot = zs[:, 1].min(); mid = zs[:, 0].min() / 2 + zs[:, 0].max() / 2
            p = m @ np.array([mid if mid > .3 else 0, (min(top * .8, 1.1) if bot > -.2 else bot - .12), .16 if mid > .3 else .0, 1.])
            if m[1, 1] < .6:                                    # peça tombada: a sonda fica acima dela, não dentro da pilha
                p = m @ np.array([0, top / 2, 0, 1.]); p[1] += .5
            P0.append(p)
        for d in r.doors:
            P0.append(D.world(d) @ np.array([0, 1.2, .45, 1.]))
        for c in P0:
            for d in ICO:                                       # pequenas facetas soltas voltadas para cada direção
                u = np.cross(d, (0, 1, 0) if abs(d[1]) < .9 else (1, 0, 0)); u /= np.linalg.norm(u); w = np.cross(d, u)
                p = c[:3] + d * .16
                K2.raw('white_matte', [p + (u + w) * .01, p + (w - u) * .01, p - (u + w) * .01, p + (u - w) * .01], [(0, 1, 2, 3)])
        po = link(bpy.data.objects.new('probe', mesh_from('probe', K2.g['white_matte'], bpy.data.materials['white_matte'])))
        nn = np.array([p.normal[:] for p in po.data.polygons]).reshape(-1, 26, 3)
        c = vbake(po, max(64, spp)).reshape(-1, 26, 4, 3).mean(2)
        bpy.data.objects.remove(po)
        nn = np.stack([nn[..., 0], nn[..., 2], -nn[..., 1]], -1)
        L0 = np.median(c, 1)
        lum = c.mean(-1)
        L1 = 3 * np.einsum('kij,ki->kj', nn, lum) / 26 / np.maximum(lum.mean(1), 1e-4)[:, None]
        ln = np.linalg.norm(L1, axis=1); L1 *= (np.minimum(ln, .85) / np.maximum(ln, 1e-6))[:, None]
        L0 = c.mean(1)
        probes = [[*map(lambda q: round(float(q), 4), (*L0[i], *L1[i]))] for i in range(len(L0))]
        log('sondas', len(probes))
    # oclusão própria dos móveis
    for o in list(bpy.data.objects):
        if o.name.startswith('i') or o.type == 'LIGHT':
            bpy.data.objects.remove(o)
    keep = [o for o in bpy.data.objects if o.type == 'MESH']
    for o in keep:
        o.hide_render = True
    w = bpy.data.worlds['bk']; w.node_tree.nodes['Background'].inputs[0].default_value = (1, 1, 1, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 1
    P_ = []
    for n, L_ in pm.items():
        ob = [link(bpy.data.objects.new(f'p_{n}__{mt}', me)) for mt, me in L_]
        s.cycles.max_bounces = s.cycles.diffuse_bounces = 1
        for o in ob:
            o.data.color_attributes and None
            c = vbake(o, 24)
            set_color(o.data, np.clip(np.sqrt(np.clip(c, 0, 1)), 0, 1))
        for o in ob:
            o.hide_render = True
        P_ += ob
    log('móveis')
    # colisão
    V, F = [], []
    for v, f in r.col:
        F += [tuple(len(V) + i for i in q) for q in f]; V += v
    me = bpy.data.meshes.new('col'); me.from_pydata(b3(V).tolist(), [], F); co = link(bpy.data.objects.new('col', me))
    for m in list(bpy.data.materials):
        if m.use_nodes:
            m.node_tree.nodes.clear()
    # separa de novo por material
    for o in [S_] + ([V_] if small else []):
        pre = 's_' if o is S_ else 'v_'
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.separate(type='MATERIAL'); bpy.ops.object.mode_set(mode='OBJECT')
        for q in bpy.context.selected_objects:
            mt = q.data.materials[q.data.polygons[0].material_index].name if len(q.data.polygons) else 'x'
            q.name = pre + mt; q.data.name = pre + mt
    for o in bpy.data.objects:
        o.hide_render = False; o.select_set(o.type == 'MESH')
    bpy.ops.export_scene.gltf(filepath=f'{out}/{r.name}.glb', export_format='GLB', use_selection=True, export_yup=True, export_materials='EXPORT', export_image_format='NONE',
                              export_animations=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False)
    inst = {}
    for (n, m), p in zip(r.inst, probes):
        q = inst.setdefault(n, dict(m=[], l=[]))
        q['m'] += [round(float(x), 4) for x in m.T.ravel()]; q['l'] += p
    j = f'{HERE}/../assets/rooms/{r.name}.json'
    notes = json.load(open(j))['notes'] if os.path.exists(j) else r.notes                 # os textos são editados à mão no JSON
    if r.doors:
        dp = f'{out}/doors.json'; dj = json.load(open(dp)) if os.path.exists(dp) else {}
        dj[r.name] = [D.entry(o, p) for o, p in zip(r.doors, probes[len(r.inst):])]; json.dump(dj, open(dp, 'w'), separators=(',', ':'))
    json.dump(dict(scale=round(scale, 4), expo=r.expo, spawn=r.spawn, portals=r.portals, notes=notes, lamps=[[*map(lambda x: round(float(x), 2), l[:4]), l[4]] for l in r.lamps],
                   inst=inst), open(f'{out}/{r.name}.json', 'w'), separators=(',', ':'), ensure_ascii=False)
    log('ok', r.tris(), 'tris', len(r.inst), 'instâncias')


if __name__ == '__main__':
    a = sys.argv[1:]
    r = build(a[0])
    print('##', r.name, 'tris', r.tris(), 'protos', {n: k.tris() for n, (k, _) in r.protos.items()}, 'inst', len(r.inst))
    if a[1] == '--preview':
        c = [float(x) for x in a[3:]]
        spp = 40
        if len(c) % 7 == 1:
            spp = int(c.pop())
        preview(r, a[2], [c[i:i + 7] for i in range(0, len(c), 7)], spp)
    else:
        bake_room(r, a[2], int(a[3]), int(a[4]))
