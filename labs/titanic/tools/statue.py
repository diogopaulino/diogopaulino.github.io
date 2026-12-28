"""Estátuas a partir do corpo do MakeHuman (CC0): esqueleto completo, pose por direção de osso, cabelo em cachos,
panejamento sobre a superfície do corpo e fusão em malha única (remesh por voxel).
Precisa da variável MAKEHUMAN (ver human.py). Eixos: x = esquerda da figura, y = altura, z = frente; metros."""
import json, math
import numpy as np
import human as H

TAU = math.pi * 2
_rig = json.load(open(H.DATA + '/rigs/default.mhskel'))
_w = json.load(open(H.DATA + '/rigs/default_weights.mhw'))['weights']
RIG = _rig['bones']
ORDER = []


def _visit(n):
    if n not in ORDER:
        if RIG[n]['parent']:
            _visit(RIG[n]['parent'])
        ORDER.append(n)


for _n in RIG:
    _visit(_n)
IDX = {n: i for i, n in enumerate(ORDER)}
W = np.zeros((len(H.COORD), len(ORDER)), np.float32)
for _n, _l in _w.items():
    _a = np.array(_l)
    if len(_a) and _n in IDX:
        np.add.at(W, (_a[:, 0].astype(int), IDX[_n]), _a[:, 1])
W[W.sum(1) == 0, IDX['root']] = 1
W /= W.sum(1, keepdims=True)
BODY = H.FACES[H.group_faces('body')]
unit = lambda v: np.asarray(v, float) / (np.linalg.norm(v) + 1e-12)


def rot(axis, a):
    x, y, z = unit(axis); c, s = math.cos(a), math.sin(a); C = 1 - c
    return np.array([[c + x * x * C, x * y * C - z * s, x * z * C + y * s], [y * x * C + z * s, c + y * y * C, y * z * C - x * s], [z * x * C - y * s, z * y * C + x * s, c + z * z * C]])


def between(a, b):
    a, b = unit(a), unit(b); v = np.cross(a, b); s = np.linalg.norm(v)
    return np.eye(3) if s < 1e-8 else rot(v, math.atan2(s, a @ b))


class Figure:
    """Corpo com alvos misturados: mix = [(gênero, idade, músculo, peso, fração)]."""

    def __init__(self, mix, height, extra=()):
        c = H.COORD.copy()
        for g, a, m, w, k in mix:
            H.target(c, f'macrodetails/caucasian-{g}-{a}', k)
            H.target(c, f'macrodetails/universal-{g}-{a}-{m}muscle-{w}weight', k)
        for n, k in extra:
            H.target(c, n, k)
        self.c = c
        v = H.metres(c, c)
        self.k = height / v[np.unique(BODY), 1].max()
        self.rest = v * self.k
        J = {n: self.rest[ix].mean(0) for n, ix in _rig['joints'].items()}
        self.head = np.array([J[RIG[n]['head']] for n in ORDER]); self.tail = np.array([J[RIG[n]['tail']] for n in ORDER])

    def pose(self, spec, root=np.eye(3), at=(0, 0, 0)):
        """spec: {osso: ('to', direção no mundo[, torção]) ou ('rot', eixo no mundo, ângulo) somado ao pai}."""
        R, P = [None] * len(ORDER), np.zeros((len(ORDER), 3))
        for i, n in enumerate(ORDER):
            p = RIG[n]['parent']
            if p is None:
                M, h = np.array(root), self.head[i] + at
            else:
                j = IDX[p]; M, h = R[j], P[j] + R[j] @ (self.head[i] - self.head[j])
            s = spec.get(n)
            for q in ([s] if s and isinstance(s[0], str) else s or []):
                if q[0] == 'to':
                    d = M @ (self.tail[i] - self.head[i]); M = between(d, q[1]) @ M
                    if len(q) > 2:
                        M = rot(q[1], q[2]) @ M
                else:
                    M = rot(q[1], q[2]) @ M
            R[i], P[i] = M, h
        R = np.array(R)
        T = P - np.einsum('ijk,ik->ij', R, self.head)
        self.v = np.einsum('vb,bij,vj->vi', W, R, self.rest, optimize=True) + W @ T
        self.R, self.P = R, P
        self.T = np.array([p + r @ (t - h) for p, r, t, h in zip(P, R, self.tail, self.head)])
        return self

    def bone(self, n, t=0.):
        i = IDX[n]; return self.P[i] * (1 - t) + self.T[i] * t

    def ground(self):
        y = self.v[np.unique(BODY), 1].min()
        for a in (self.v, self.P, self.T):
            a[:, 1] -= y
        return self


def grip(side, k=1.0, thumb=.6):
    """Dedos fechados em torno de um cabo; k = fechamento. Usar com pose(**)."""
    def curl(f, j):
        return f'finger{f}-{j}.{side}'
    return {curl(f, j): ('curl', k * a) for f in range(2, 6) for j, a in ((1, .95), (2, 1.15), (3, .7))} | {curl(1, j): ('curl', thumb * a) for j, a in ((1, .4), (2, .6), (3, .5))}


def resolve(fig, spec):
    """Converte ('curl', a) em rotação em torno do eixo transversal da mão, medido no repouso."""
    out = {}
    for n, s in spec.items():
        if s[0] == 'curl':
            sd = n[-1]; i = IDX[n]
            d = fig.tail[i] - fig.head[i]
            across = fig.head[IDX[f'finger5-1.{sd}']] - fig.head[IDX[f'finger2-1.{sd}']]
            if n.startswith('finger1'):
                across = np.cross(d, fig.head[IDX[f'finger4-1.{sd}']] - fig.head[i])
                out[n] = ('local', across, s[1])
            else:
                palm = fig.head[IDX[f'wrist.{sd}']] - fig.head[IDX[f'finger3-1.{sd}']]
                th = fig.tail[IDX[f'finger1-2.{sd}']] - fig.head[IDX[f'finger3-1.{sd}']]
                ax = np.cross(d, th) ; ax = across * np.sign(across @ ax)
                out[n] = ('local', ax, s[1])
        else:
            out[n] = s
    return out


def pose(fig, spec, root=np.eye(3)):
    spec = resolve(fig, spec)
    # duas passadas: rotações locais precisam da matriz do pai já resolvida
    M = {}
    full = {}
    for n in ORDER:
        p = RIG[n]['parent']; R0 = np.array(root) if p is None else M[p]
        L = spec.get(n); L = [L] if L and isinstance(L[0], str) else (L or []); q = []
        R1 = R0
        for s in L:
            if s[0] == 'local':
                ax = R1 @ unit(s[1]); q.append(('rot', ax, s[2])); R1 = rot(ax, s[2]) @ R1
            elif s[0] == 'to':
                i = IDX[n]; d = R1 @ (fig.tail[i] - fig.head[i]); R1 = between(d, s[1]) @ R1
                if len(s) > 2:
                    R1 = rot(s[1], s[2]) @ R1
                q.append(s)
            else:
                R1 = rot(s[1], s[2]) @ R1; q.append(s)
        M[n] = R1; full[n] = q
    return fig.pose({k: v for k, v in full.items() if v}, root).ground()


# ---------------------------------------------------------------- malhas
class Mesh:
    def __init__(self):
        self.v, self.f, self.n = [], [], 0

    def add(self, v, f):
        v = np.asarray(v, float).reshape(-1, 3)
        self.f += [tuple(int(i) + self.n for i in q) for q in f]; self.v.append(v); self.n += len(v)
        return self

    def arrays(self):
        return np.concatenate(self.v), self.f

    def kit(self, k, skip=()):
        for m, g in k.g.items():
            if m not in skip:
                self.add(np.concatenate(g['v']), g['f'])
        return self


def body_mesh(fig, m=None, groups=('body',)):
    m = m or Mesh(); f = H.FACES[H.group_faces(*groups)]; u, i = np.unique(f, return_inverse=True)
    return m.add(fig.v[u], i.reshape(f.shape))


def fuse(m, voxel=.004, smooth=2, tris=40000, factor=.5):
    """Funde tudo numa superfície única e reduz. Devolve (v, f) nos eixos do kit."""
    import bpy
    v, f = m.arrays() if isinstance(m, Mesh) else m
    me = bpy.data.meshes.new('fu'); me.from_pydata(v.tolist(), [], f); me.validate()
    o = bpy.data.objects.new('fu', me); bpy.context.scene.collection.objects.link(o)
    r = o.modifiers.new('r', 'REMESH'); r.mode = 'VOXEL'; r.voxel_size = voxel; r.adaptivity = 0
    if smooth:
        s = o.modifiers.new('s', 'SMOOTH'); s.iterations = smooth; s.factor = factor
    ev = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); nm = bpy.data.meshes.new_from_object(ev); nm.calc_loop_triangles(); n = len(nm.loop_triangles)
    o.modifiers.clear(); o.data = nm
    if tris and n > tris:
        d = o.modifiers.new('d', 'DECIMATE'); d.ratio = tris / n
        ev = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); nm = bpy.data.meshes.new_from_object(ev)
    V = np.empty(len(nm.vertices) * 3); nm.vertices.foreach_get('co', V); V = V.reshape(-1, 3)
    F = [tuple(p.vertices) for p in nm.polygons]
    bpy.data.objects.remove(o); print('## fusão', n, '->', len(F), flush=True)
    return V, F


def surface(fig, groups=('body',), bones=None):
    """BVH do corpo posado, para apoiar cabelo e pano; bones = só a pele presa a esses ossos."""
    from mathutils.bvhtree import BVHTree
    f = H.FACES[H.group_faces(*groups)]
    if bones:
        f = f[W[:, [IDX[b] for b in bones]].sum(1)[f].min(1) > .5]
    return BVHTree.FromPolygons(fig.v.tolist(), [tuple(map(int, q)) for q in f])


def curl(k, p, n, r=.026, w=.0085, turns=1.7, hand=1, a0=0., lift=.35, mat='x'):
    """Cacho em caracol: espiral cônica assentada na cabeça; n = normal da pele."""
    n = unit(n); u = unit(np.cross(n, (0, 1, .13))); v = np.cross(n, u)
    pts, rs = [], []
    N = int(11 * turns)
    for i in range(N + 1):
        t = i / N; a = a0 + hand * t * turns * TAU; q = r * (1 - .86 * t)
        pts.append(np.asarray(p) + (u * math.cos(a) + v * math.sin(a)) * q + n * (r * lift * t + w * .4)); rs.append(w * (.75 + .5 * math.sin(math.pi * min(1, t * 1.15)) ) * (1 - .25 * t))
    k.tube(mat, pts, w, 7, rs=rs)


def reduce(v, f, tris):
    """Redução por colapso de arestas, preservando a forma."""
    import bpy
    me = bpy.data.meshes.new('rd'); me.from_pydata(np.asarray(v).tolist(), [], f); me.validate(); me.calc_loop_triangles(); n = len(me.loop_triangles)
    o = bpy.data.objects.new('rd', me); bpy.context.scene.collection.objects.link(o)
    if n > tris:
        d = o.modifiers.new('d', 'DECIMATE'); d.ratio = tris / n
    nm = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    V = np.empty(len(nm.vertices) * 3); nm.vertices.foreach_get('co', V); F = [tuple(p.vertices) for p in nm.polygons]
    bpy.data.objects.remove(o)
    return V.reshape(-1, 3), F


def slim(k, budget):
    """Kit com menos triângulos: budget = total, ou {material: triângulos}. O veio é projetado de novo em metros."""
    from kit import Kit
    n = {m: sum(len(f) - 2 for f in g['f']) for m, g in k.g.items()}; tot = sum(n.values()); o = Kit()
    for m, g in k.g.items():
        t = budget.get(m, n[m]) if isinstance(budget, dict) else n[m] * min(1, budget / tot)
        if t >= n[m] * .98:
            o.g[m] = g; continue
        o.raw(m, *reduce(np.concatenate(g['v']), g['f'], int(t)))
    return o


def slimmed(fn, budget):
    """Construtor de protótipo já reduzido."""
    from kit import Kit

    def build(k):
        q = Kit(); fn(q); q = slim(q, budget); k.g.update(q.g)
    return build


def drape(cloth, pins, colliders, frames=60, wind=(0, 0, 0), mass=.25, bend=.02, gap=.004, closed=False, stiff=20, gravity=1.):
    """Simula o pano (Blender cloth) sobre os corpos. cloth = grade [i][j] de pontos; pins = máscara 0-1. Devolve a grade assentada."""
    import bpy
    s = bpy.context.scene; P = np.asarray(cloth, float); a, b = P.shape[:2]
    B = lambda v: np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1)
    s.gravity = (0, 0, -9.81 * gravity); s.frame_start, s.frame_end = 1, frames
    objs = []
    for v, f in colliders:
        me = bpy.data.meshes.new('co'); me.from_pydata(B(np.asarray(v)).tolist(), [], f); o = bpy.data.objects.new('co', me); s.collection.objects.link(o)
        o.modifiers.new('c', 'COLLISION'); o.collision.thickness_outer = gap; o.collision.cloth_friction = 12; objs.append(o)
    f = [(i * b + j, (i + 1) % a * b + j, (i + 1) % a * b + j + 1, i * b + j + 1) for i in range(a if closed else a - 1) for j in range(b - 1)]
    me = bpy.data.meshes.new('cl'); me.from_pydata(B(P.reshape(-1, 3)).tolist(), [], f); o = bpy.data.objects.new('cl', me); s.collection.objects.link(o); objs.append(o)
    g = o.vertex_groups.new(name='pin')
    for i, w in enumerate(np.asarray(pins).ravel()):
        if w > 0:
            g.add([i], float(w), 'REPLACE')
    m = o.modifiers.new('cloth', 'CLOTH'); c = m.settings
    c.quality = 7; c.mass = mass; c.tension_stiffness = c.compression_stiffness = stiff; c.shear_stiffness = 5; c.bending_stiffness = bend; c.air_damping = 1.5
    c.vertex_group_mass = 'pin'
    k = m.collision_settings; k.collision_quality = 3; k.distance_min = gap; k.use_self_collision = True; k.self_distance_min = gap * .8; k.self_friction = 3
    if any(wind):
        bpy.ops.object.effector_add(type='WIND'); w = bpy.context.object; w.field.strength = float(np.linalg.norm(wind)); w.field.flow = 0
        from mathutils import Vector
        w.rotation_euler = Vector(B(np.array([wind]))[0]).to_track_quat('Z', 'Y').to_euler(); objs.append(w)
    m.point_cache.frame_end = frames
    for fr in range(1, frames + 1):
        s.frame_set(fr)
    ev = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    v = np.empty(len(ev.vertices) * 3); ev.vertices.foreach_get('co', v); v = v.reshape(-1, 3)
    for q in objs:
        bpy.data.objects.remove(q)
    s.frame_set(1)
    return np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1).reshape(P.shape)
