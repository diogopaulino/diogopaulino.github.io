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

MATS = json.load(open(HERE + '/../assets/mats.json'))
TEXD = HERE + '/../assets/tex/'


class Room(Kit):
    def __init__(self, name):
        super().__init__()
        self.name = name
        self.lamps, self.portals, self.notes = [], [], []
        self.spawn = (0, 0, 0, 0)
        self.world, self.wstr, self.expo, self.sun = (0, 0, 0), 0., 1., None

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
    for k, m in MATS.items():
        t = m.get('t')
        p = TEXD + f'{t}_d.webp' if t else None
        if p and not os.path.exists(p):
            p = None
        if 'e' in m:
            mats.make(k, m['c'], emit=0 if k in ('bulb',) else m['e'], tex=None)
            if p:
                nt = bpy.data.materials[k].node_tree
                uv = nt.nodes.new('ShaderNodeUVMap'); uv.uv_map = 'UVMap'
                im = nt.nodes.new('ShaderNodeTexImage'); im.image = bpy.data.images.load(p, check_existing=True)
                em = next(n for n in nt.nodes if n.type == 'EMISSION')
                nt.links.new(uv.outputs[0], im.inputs[0]); nt.links.new(im.outputs[0], em.inputs[0])
        else:
            mats.make(k, m['c'], m.get('r', .6) if not m.get('arm') else .5, 0 if m.get('arm') else m.get('m', 0), tex=p, scale=1 / m.get('s', 1), alpha=m.get('g', 1))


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
    import rooms, rooms2, rooms3
    r = Room(name)
    next(getattr(m, name) for m in (rooms3, rooms, rooms2) if hasattr(m, name))(r)
    return r


def orient(objs, room):
    """Vira as faces de costas: vale o lado de onde se enxerga mais longe.
    No cômodo, raio que não bate em nada saiu do navio e conta zero; numa peça solta, conta como aberto."""
    from mathutils.bvhtree import BVHTree
    t0 = time.time(); V, F, own = [], [], []
    for o in objs:
        me = o.data if hasattr(o, 'data') else o
        n = len(V); V += [v.co[:] for v in me.vertices]
        for p in me.polygons:
            F.append(tuple(n + i for i in p.vertices)); c = p.center.copy()
            pts = [c] if p.area < .004 else [c] + [c.lerp(me.vertices[i].co, .9) for i in list(p.vertices)[:4]]
            own.append((me, p.index, p.normal.copy(), pts))
    if not F:
        return
    T = BVHTree.FromPolygons(V, F); FAR = 3. if room else 1.2; flips = {}; miss = 0. if room else FAR; votes = {}
    rnd = np.random.RandomState(5); D = rnd.normal(size=(7, 3)); D /= np.linalg.norm(D, axis=1)[:, None]; D = [tuple(d * .75) for d in D]
    for me, i, n, c in own:
        s = [0., 0.]
        for k, sg in ((0, 1), (1, -1)):
            m = n * sg
            for a, d in [(c[0] + m * .0008, d) for d in D] if len(c) == 1 else [(q + m * .0008, d) for q in c for d in D[:3]]:
                u = m.copy(); u.x += d[0]; u.y += d[1]; u.z += d[2]
                h = T.ray_cast(a, u.normalized(), 60. if room else FAR)[3]
                s[k] += miss if h is None else min(h, FAR)
        k = 1 / len(c) if len(c) > 1 else 1 / 2.3
        q = c[0]; key = (me.name, *(round(v, 2) for v in n), round(q.dot(n), 3), *(int(v // .7) for v in q))   # faces do mesmo plano votam juntas
        g = votes.setdefault(key, [0., 0., me, []]); A = me.polygons[i].area + 1e-6
        g[0] += s[0] * k * A; g[1] += s[1] * k * A; g[3].append(i); g.append(A)
    for g in votes.values():
        if g[1] > g[0] * 1.35 + .008 * sum(g[4:]):
            flips.setdefault(g[2], []).extend(g[3])
    for me, L in flips.items():
        for i in L:
            me.polygons[i].flip()
        me.update()
    print('## orientação', len(F), 'viradas', sum(map(len, flips.values())), f'{time.time() - t0:.0f}s', flush=True)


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
    for i, (n, m) in enumerate(r.inst):
        for mt, me in pm[n]:
            o = link(bpy.data.objects.new(f'i{i}', me)); o.matrix_world = bmat(m)
    for (x, y, z, e, c, rad) in r.lamps:
        l = bpy.data.lights.new('p', 'POINT'); l.energy = e; l.shadow_soft_size = rad; l.color = mats.lin(c)
        o = link(bpy.data.objects.new('p', l)); o.location = b3([(x, y, z)])[0]
    if r.sun:
        d, e, c = r.sun
        l = bpy.data.lights.new('sun', 'SUN'); l.energy = e; l.color = mats.lin(c); l.angle = .02
        o = link(bpy.data.objects.new('sun', l))
        from mathutils import Vector
        o.rotation_euler = Vector(b3([d])[0]).to_track_quat('-Z', 'Y').to_euler()
    orient(list(st.values()), True)
    return s, st, pm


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
    """Irradiância por canto de face, gravada em atributo de cor float."""
    s = bpy.context.scene
    me = obj.data
    a = me.color_attributes.new('L', 'FLOAT_COLOR', 'CORNER')
    me.color_attributes.active_color = a
    bpy.ops.object.select_all(action='DESELECT'); obj.select_set(True); bpy.context.view_layer.objects.active = obj
    s.cycles.samples = spp
    s.render.bake.target = 'VERTEX_COLORS'
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, target='VERTEX_COLORS', use_clear=True)
    s.render.bake.target = 'IMAGE_TEXTURES'
    v = np.empty(len(me.loops) * 4, np.float32); a.data.foreach_get('color', v)
    v = v.reshape(-1, 4)[:, :3]
    # média por vértice+normal suaviza o ruído
    vi = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', vi)
    nm = np.array([l[:] for l in (c.vector for c in me.corner_normals)])
    key = np.concatenate([vi[:, None], np.round(nm * 4).astype(int)], 1)
    _, inv, cnt = np.unique(key, axis=0, return_inverse=True, return_counts=True)
    inv = inv.ravel()
    acc = np.stack([np.bincount(inv, v[:, i]) for i in range(3)], 1) / cnt[:, None]
    me.color_attributes.remove(a)
    return acc[inv]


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
    S_.data.uv_layers.new(name='LM'); S_.data.uv_layers.active = S_.data.uv_layers['LM']
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(50), island_margin=2.2 / N, margin_method='FRACTION')
    bpy.ops.object.mode_set(mode='OBJECT')
    log('uv', len(S_.data.polygons))
    if os.environ.get('REUSE') and os.path.exists(f'{out}/{r.name}.json'):               # mesma malha, mesmo desdobramento: aproveita o lightmap
        scale = json.load(open(f'{out}/{r.name}.json'))['scale']
        s.cycles.max_bounces = s.cycles.diffuse_bounces = 5
    else:
        a = bakekit.bake(S_, 'LM', N, spp, world=r.world, strength=r.wstr, bounces=5)[..., :3]
        log('lightmap', a.max(), np.percentile(a, 99))
        scale = float(max(.5, np.percentile(a, 99.7)))
        from PIL import Image
        enc = np.clip(np.sqrt(np.clip(a / scale, 0, 1)) * 255 + .5, 0, 255).astype(np.uint8)[::-1]
        Image.fromarray(enc).save(f'{out}/{r.name}.webp', quality=88, method=6)
    small = [o for k, o in st.items() if k.startswith('v_')]
    if small:
        V_ = join(small)
        c = vbake(V_, max(16, spp // 2))
        set_color(V_.data, np.sqrt(np.clip(c / scale, 0, 1)))
        log('vertices', len(c))
    # sondas nos móveis: esferas de 26 direções acima de cada instância
    probes = []
    if r.inst:
        K2 = Kit()
        for n, m in r.inst:
            zs = np.concatenate([np.concatenate(g['v']) for g in r.protos[n][0].g.values()])
            top = zs[:, 1].max(); bot = zs[:, 1].min()
            c = m @ np.array([0, (min(top * .8, 1.1) if bot > -.2 else bot - .12), .0, 1.])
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
    json.dump(dict(scale=round(scale, 4), expo=r.expo, spawn=r.spawn, portals=r.portals, notes=r.notes, lamps=[[*map(lambda x: round(float(x), 2), l[:4]), l[4]] for l in r.lamps],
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
