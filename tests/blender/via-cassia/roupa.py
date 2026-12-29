# Traje do provocator Aulo Vétio: tudo medido sobre o corpo e a túnica já simulados.
import sys
sys.path.insert(0, 'tools')
from base import *
import math, numpy as np, bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

R = np.random.default_rng(5)
PI2 = 2 * math.pi
bpy.ops.wm.open_mainfile(filepath=W + '/manto.blend')
S = bpy.context.scene
D = bpy.data.objects
body, rig, tu, ma = D['Corpo'], D['Rig'], D['Tunica'], D['Manto']
for o in D:
    if o.type == 'MESH':
        for m in list(o.modifiers):
            o.modifiers.remove(m)
        o.parent = None


def arr(o):
    return np.array([v.co for v in o.data.vertices])


def smooth(o, it=2, l=.5):
    bm = bmesh.new()
    bm.from_mesh(o.data)
    for _ in range(it):
        bmesh.ops.smooth_vert(bm, verts=bm.verts, factor=l, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    bm.to_mesh(o.data)
    bm.free()


smooth(tu, 3, .4); smooth(ma, 3, .45)
bpy.context.view_layer.update()
dep = bpy.context.evaluated_depsgraph_get
BB, BT, BM_ = (BVHTree.FromObject(x, dep()) for x in (body, tu, ma))
J = {b.name: (np.array(b.head_local), np.array(b.tail_local)) for b in rig.data.bones}
P0 = arr(body)
names = [g.name for g in body.vertex_groups]
BN = set(J)
WB = [{names[g.group]: g.weight for g in v.groups if names[g.group] in BN and g.weight > .001} for v in body.data.vertices]
kd = KDTree(len(P0))
for i, p in enumerate(P0):
    kd.insert(p, i)
kd.balance()

MAT = {}
COR = dict(pele=(.55, .34, .24), la=(.62, .54, .42), manto=(.035, .07, .13), linho=(.5, .42, .32), couro=(.13, .06, .03),
           bronze=(.55, .33, .12), madeira=(.33, .2, .1), lenco=(.38, .09, .04), cabelo=(.09, .065, .05))


def mat(n):
    if n not in MAT:
        q = bpy.data.materials.new(n)
        q.use_nodes = True
        b = q.node_tree.nodes['Principled BSDF']
        b.inputs['Base Color'].default_value = (*COR[n], 1)
        b.inputs['Roughness'].default_value = .35 if n == 'bronze' else .8
        b.inputs['Metallic'].default_value = 1 if n == 'bronze' else 0
        MAT[n] = q
    return MAT[n]


def build(n, V, F, m, UV=None, C=None):
    me = bpy.data.meshes.new(n)
    me.from_pydata(np.asarray(V, float).tolist(), [], F)
    u = me.uv_layers.new(name='UVMap')
    if UV is not None:
        q = np.empty(len(me.loops), int)
        me.loops.foreach_get('vertex_index', q)
        u.data.foreach_set('uv', np.asarray(UV, float)[q].ravel())
    a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    C = np.ones((len(V), 3)) if C is None else np.asarray(C, float)
    a.data.foreach_set('color', np.c_[C, np.ones(len(V))].ravel())
    me.materials.append(mat(m))
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    o = D.new(n, me)
    S.collection.objects.link(o)
    return o


def sw(o, i, w):
    s = sum(w.values()) or 1
    top = sorted(w.items(), key=lambda t: -t[1])[:4]
    for b, x in top:
        if x / s > .004:
            (o.vertex_groups.get(b) or o.vertex_groups.new(name=b)).add([i], x / s, 'REPLACE')


def wbody(o, k=5, only=None):
    for v in o.data.vertices:
        w = {}
        for co, i, d in kd.find_n(v.co, k):
            for b, x in WB[i].items():
                if only and b not in only:
                    continue
                w[b] = w.get(b, 0) + x / (d + .004)
        sw(o, v.index, w or {only[0] if only else 'Spine1': 1})


def rigid(o, b):
    o.vertex_groups.new(name=b).add(range(len(o.data.vertices)), 1, 'REPLACE')


def grid(nu, nv):
    return [(j * nu + i, j * nu + i + 1, (j + 1) * nu + i + 1, (j + 1) * nu + i) for j in range(nv - 1) for i in range(nu - 1)]


def cast(c, d, tree, far=.6):
    h = tree.ray_cast(Vector(c + d * far), Vector(-d), far)
    return far - h[3] if h[0] else None


def frame(ax, ref):
    ax = np.asarray(ax, float)
    ax = ax / np.linalg.norm(ax)
    e = ref - ax * np.dot(ref, ax)
    e = e / np.linalg.norm(e)
    return ax, e, np.cross(ax, e)


def limb(pts, ref, ths, prof, tree=BB, far=.12, med=3):
    """Grade em volta de um membro: raio medido por raio (ray cast) + perfil prof(k, i)."""
    pts = np.asarray(pts, float)
    T = np.gradient(pts, axis=0)
    fr = [frame(t, ref) for t in T]
    Q = np.array([[cast(c, math.cos(t) * fr[k][1] + math.sin(t) * fr[k][2], tree, far) or np.nan for t in ths] for k, c in enumerate(pts)])
    for q in Q:
        q[np.isnan(q)] = np.nanmedian(q)
    closed = abs(ths[-1] - ths[0]) > 5.5
    for _ in range(med):
        Q[1:-1] = (Q[:-2] + 2 * Q[1:-1] + Q[2:]) / 4
        if closed:
            Q[:] = (np.roll(Q, 1, 1) + 2 * Q + np.roll(Q, -1, 1)) / 4
    return np.array([[c + (math.cos(t) * fr[k][1] + math.sin(t) * fr[k][2]) * (Q[k, i] + prof(k, i)) for i, t in enumerate(ths)] for k, c in enumerate(pts)])


def ringmesh(n, G, m, uv=(1, 1), C=None, wrap=True):
    G = np.asarray(G, float)
    nv, nu = G.shape[:2]
    if wrap:
        G = np.concatenate([G, G[:, :1]], 1)
        nu += 1
        C = None if C is None else np.concatenate([C, C[:, :1]], 1)
    UV = np.stack(np.meshgrid(np.linspace(0, uv[0], nu), np.linspace(0, uv[1], nv)), -1).reshape(-1, 2)
    return build(n, G.reshape(-1, 3), grid(nu, nv), m, UV, None if C is None else np.asarray(C).reshape(-1, 3))


def th(n):
    return np.linspace(0, PI2, n, endpoint=False)


def lathe(n, prof, c, ax, ref, m, nu=40, sq=(1, 1)):
    ax, e, f = frame(ax, np.array(ref, float))
    return ringmesh(n, [[np.array(c) + ax * h + e * r * math.cos(t) * sq[0] + f * r * math.sin(t) * sq[1] for t in th(nu)] for r, h in prof], m, (3, 1))


def tube(n, P, r, m, k=8, uv=6):
    P = np.asarray(P, float)
    T = np.gradient(P, axis=0)
    T /= np.linalg.norm(T, axis=1)[:, None]
    up = np.array([.13, .2, .97]) if abs(T[:, 2]).mean() < .8 else np.array([.9, .3, .1])
    G = []
    for p, t, q in zip(P, T, np.broadcast_to(r, (len(P),))):
        a = np.cross(t, up)
        a /= np.linalg.norm(a)
        b = np.cross(t, a)
        G.append([p + q * (math.cos(x) * a + math.sin(x) * b) for x in th(k)])
    return ringmesh(n, G, m, (.3, uv))


def lerp(a, b, t):
    return a + (b - a) * t


FR = np.array([0, -1., 0])

COR.update(preto=(.035, .03, .028), vinho=(.11, .016, .018), sola=(.05, .03, .02), pano=(.045, .045, .048))
sst = lambda x: (lambda k: k * k * (3 - 2 * k))(min(1, max(0, x)))
up3 = np.array([0, 0, 1.])
frand = np.random.default_rng(9)

# ---------------------------------------------------------------- superfície do tronco (ângulo, altura)
NT, NZ = 120, 64
Z0, Z1 = 1.015, 1.500
ZS = np.linspace(Z0, Z1, NZ)
CY = -.03
QT = np.zeros((NZ, NT))
TT = np.linspace(0, PI2, NT, endpoint=False)
PB = arr(body)
WD = [max(w, key=w.get) if w else 'Hips' for w in WB]
torso_ok = {'Hips', 'LHipJoint', 'RHipJoint', 'LowerBack', 'Spine', 'Spine1', 'LeftUpLeg', 'RightUpLeg', 'Neck', 'LeftShoulder', 'RightShoulder'}
fi = [tuple(p.vertices) for p in body.data.polygons if all(WD[i] in torso_ok for i in p.vertices)]
TORSO = BVHTree.FromPolygons([Vector(p) for p in PB], fi)
for j, z in enumerate(ZS):
    for i, t in enumerate(TT):
        QT[j, i] = cast(np.array([0, CY, z]), np.array([math.sin(t), -math.cos(t), 0]), TORSO, .5) or np.nan
    q = QT[j]
    ok = ~np.isnan(q)
    q[:] = np.interp(TT, TT[ok], q[ok], period=PI2)
QT = np.minimum(QT, .235)
for _ in range(12):
    QT[1:-1] = (QT[:-2] + 2 * QT[1:-1] + QT[2:]) / 4
    QT = (np.roll(QT, 1, 1) + 2 * QT + np.roll(QT, -1, 1)) / 4


def rad(t, z):
    a = (t % PI2) / PI2 * NT
    b = min(max((z - Z0) / (Z1 - Z0) * (NZ - 1), 0), NZ - 1.0001)
    i, j = int(a) % NT, int(b)
    x, y = a - int(a), b - j
    i2 = (i + 1) % NT
    return (QT[j, i] * (1 - x) + QT[j, i2] * x) * (1 - y) + (QT[j + 1, i] * (1 - x) + QT[j + 1, i2] * x) * y


def sup(t, z, e):
    r = rad(t, z) + e
    return np.array([math.sin(t) * r, CY - math.cos(t) * r, z])


def nor(t, z):
    a = sup(t + .02, z, 0) - sup(t - .02, z, 0)
    b = sup(t, z + .008, 0) - sup(t, z - .008, 0)
    n = np.cross(a, b)
    return n / np.linalg.norm(n)


def px(x, y):
    """Ponto da referência frontal (pixels) → (ângulo, altura) no tronco."""
    X, z = (x - 515) / 764, 1.085 + (570 - y) * .00140
    t = 0
    for _ in range(14):
        t = math.asin(max(-.98, min(.98, X / rad(t, z))))
    return t, z


BUST = ['Hips', 'LowerBack', 'Spine', 'Spine1', 'LeftShoulder', 'RightShoulder']


def wtorso(o):
    """Couraça semirrígida: dobra só na cintura."""
    for v in o.data.vertices:
        k = sst((v.co.z - 1.08) / .16)
        k2 = sst((v.co.z - 1.22) / .16)
        sw(o, v.index, {'LowerBack': 1 - k, 'Spine': k * (1 - k2), 'Spine1': k * k2})


# ---------------------------------------------------------------- couraça base, com cava e decote
def topo(t):
    """Altura do limite superior: decote na frente e nas costas, sobe para as alças."""
    a = abs((t + math.pi) % PI2 - math.pi)
    lado = math.exp(-((a - math.pi / 2) / .50) ** 2)
    alca = math.exp(-((a - .72) / .24) ** 2) + math.exp(-((a - 2.42) / .26) ** 2)
    return 1.462 + .03 * alca - .150 * lado - .012 * math.exp(-(a / .30) ** 2) + .012 * math.exp(-((a - math.pi) / .5) ** 2)


nv = 46
G = np.array([[sup(t, lerp(1.045, topo(t), j / (nv - 1)), .013 + .003 * (j > nv - 3)) for t in TT] for j in range(nv)])
C = np.ones(G.shape)
o = ringmesh('Couraca', np.concatenate([G, G[-1:] - np.array([0, 0, .002]) - (G[-1:] - np.array([0, CY, 0])) * np.array([.07, .07, 0])]), 'preto', (6, 3))
wtorso(o)


def filete(P, r=.0032, m='bronze', w=wtorso, closed=False):
    P = np.asarray(P, float)
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
    n = max(6, int(d[-1] / .012))
    P = np.stack([np.interp(np.linspace(0, d[-1], n), d, P[:, k]) for k in range(3)], 1)
    o = tube('Filete', P, r, m, 6, d[-1] * 20)
    w(o)
    return o


filete([G[-1, i % NT] + (G[-1, i % NT] - np.array([0, CY, G[-1, i % NT][2]])) * .012 for i in range(NT + 1)], .0036)


def vira(o, n):
    """Garante faces para fora: compara a normal média com a direção esperada (vetor ou um por face)."""
    N_ = np.array([q.normal for q in o.data.polygons])
    if (N_ * np.asarray(n)).sum() < 0:
        o.data.flip_normals()


def rebite(p, n, r=.0058, m='bronze', w=wtorso):
    o = lathe('Rebite', [(.0001, r * .62), (r * .5, r * .5), (r * .88, r * .22), (r, -.001)], p, n, (0, .3, .95), m, 10)
    vira(o, n)
    w(o)


def placa(pts, e, m='preto', borda=True, dome=.004, rb=(), w=wtorso, sfn=sup, nfn=nor, esp=.005, chanfro=.0028):
    """Placa poligonal (θ, z) deitada na superfície, com bisel, espessura e filete na borda."""
    P = np.array(pts, float)
    L_ = []
    for a, b in zip(P, np.roll(P, -1, 0)):
        k = max(2, int(math.hypot((b[0] - a[0]) * .17, b[1] - a[1]) / .009))
        L_ += [a + (b - a) * i / k for i in range(k)]
    L_ = np.array(L_)
    c = L_.mean(0)
    n = len(L_)
    V, F, U, K = [], [], [], []
    rings = [(1., -esp), (1., 0), (.965, .0015)] + [(s, .0015 + dome * (1 - s * s)) for s in (.85, .7, .5, .3, .12)]
    for s, h in rings:
        for q in L_:
            t, z = c + (q - c) * s
            V.append(sfn(t, z, e + h))
            U.append((t * 1.1, z * 6))
            K.append(np.ones(3) * (1 if s < .97 else .75))
    for j in range(len(rings) - 1):
        for i in range(n):
            F.append((j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i))
    F.append(tuple((len(rings) - 1) * n + i for i in range(n)))
    ar = sum(L_[i][0] * L_[(i + 1) % n][1] - L_[(i + 1) % n][0] * L_[i][1] for i in range(n))
    if ar < 0:
        F = [f[::-1] for f in F]
    o = build('Placa', V, F, m, U, K)
    w(o)
    if borda:
        filete([sfn(*(c + (q - c) * .985), e + .0025) for q in np.r_[L_, L_[:2]]], chanfro, w=w)
    for q in rb:
        rebite(sfn(q[0], q[1], e + .0022), nfn(*q), w=w)
    return o


def pol(*a):
    return [px(*q) for q in a]


# placas da frente, na ordem em que se sobrepõem
placa(pol((386, 452), (486, 438), (486, 505), (386, 530), (378, 490)), .0165, rb=pol((398, 512), (474, 494)))
placa(pol((380, 432), (412, 466), (552, 404), (560, 372), (470, 392)), .0205, rb=pol((394, 440), (412, 455), (538, 402)))
placa(pol((428, 296), (470, 300), (552, 306), (566, 330), (548, 362), (414, 416), (388, 398), (400, 345)), .0245, rb=pol((404, 396), (416, 404), (536, 356)))
placa(pol((574, 330), (622, 300), (640, 360), (640, 430), (604, 392)), .0175, 'vinho')
placa(pol((560, 470), (640, 462), (640, 535), (556, 535)), .0165, rb=pol((632, 524),))

# ---------------------------------------------------------------- correias vinho cruzadas
def faixa(pts, w, e, m='vinho', wt=wtorso, sfn=sup, nfn=nor, costura=True, rb=0, uv=9, casco=None):
    """Tira sobre a superfície: pts em (θ, z). Perfil com borda arredondada."""
    if casco is not None:
        P = np.array(pts, float)
        d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
        n = int(d[-1] / .010)
        e0_ = e
        P = np.stack([np.interp(np.linspace(0, d[-1], n), d, P[:, k]) for k in range(3)], 1)
        for _ in range(8):
            P[1:-1] = (P[:-2] + 2 * P[1:-1] + P[2:]) / 4
        Q, N = [], []
        for k_, q in enumerate(P):
            e = e0_ * (1 - .72 * sst((k_ / n - .52) / .30))
            h, m_, _, _ = casco.find_nearest(Vector(q))
            Q.append(np.array(h) + np.array(m_) * e)
            N.append(np.array(m_))
        Q, N = np.array(Q), np.array(N)
        for _ in range(10):
            Q[1:-1] = (Q[:-2] + 2 * Q[1:-1] + Q[2:]) / 4
            N[1:-1] = (N[:-2] + 2 * N[1:-1] + N[2:]) / 4
        N /= np.linalg.norm(N, axis=1)[:, None]
        return tira(Q, N, w, m, wt, d[-1], rb, uv)
    P = np.array(pts, float)
    d = np.r_[0, np.cumsum(np.hypot(np.diff(P[:, 0]) * .17, np.diff(P[:, 1])))]
    n = max(8, int(d[-1] / .011))
    s = np.linspace(0, d[-1], n)
    P = np.stack([np.interp(s, d, P[:, k]) for k in (0, 1)], 1)
    for _ in range(5):
        P[1:-1] = (P[:-2] + 2 * P[1:-1] + P[2:]) / 4
    Q = np.array([sfn(t, z, e) for t, z in P])
    N = np.array([nfn(t, z) for t, z in P])
    return tira(Q, N, w, m, wt, d[-1], rb, uv)


def tira(Q, N, w, m, wt, comp, rb, uv):
    n = len(Q)
    T = np.gradient(Q, axis=0)
    T /= np.linalg.norm(T, axis=1)[:, None]
    B = np.cross(N, T)
    prof = [(-1, -.006), (-1, .0005), (-.93, .0025), (-.80, .0025), (-.76, .0012), (-.72, .0028), (0, .0036), (.72, .0028), (.76, .0012), (.80, .0025), (.93, .0025), (1, .0005), (1, -.006)]
    G = [[q + b * w * u + k * h for u, h in prof] for q, k, b in zip(Q, N, B)]
    C = np.ones((n, len(prof), 3))
    C[:, [4, 8]] = .45
    C[:, [1, 11]] = .7
    o = ringmesh('Faixa', G, m, (.5, comp * uv), C, wrap=False)
    vira(o, np.repeat(N[:-1], len(prof) - 1, 0)[:len(o.data.polygons)] if len(o.data.polygons) == (n - 1) * (len(prof) - 1) else N.mean(0))
    wt(o)
    for i in range(rb):
        k = int((i + .5) / rb * n)
        rebite(Q[k] + N[k] * .0035, N[k], .0048, w=wt)
    return Q, N


R_ = lambda *a: [px(*q) for q in a]
# 1: do ombro direito ao flanco esquerdo; continua nas costas
f1 = R_((430, 284), (470, 306), (520, 330), (573, 356), (622, 400), (640, 440))
faixa(f1 + [(1.75, 1.20), (2.1, 1.24)], .030, .0300, rb=0)
# 2: do ombro esquerdo ao cinto, por dentro da argola
ombro = [sup(*px(573, 356), .0), sup(*px(588, 312), .0), np.array([.104, -.135, 1.47]), np.array([.106, -.085, 1.54]), np.array([.106, -.02, 1.57]), np.array([.104, .05, 1.52]), np.array([.10, .10, 1.44])]
faixa(ombro, .024, .0265, rb=4, casco=BB)
faixa(R_((573, 356), (556, 430), (536, 500), (520, 548)), .027, .0270, rb=4)
# 3: faixa baixa que contorna o flanco
faixa(R_((546, 408), (590, 440), (640, 486)) + [(1.7, 1.13)], .024, .0245, rb=3)
# argola
tq, zq = px(573, 356)
c = sup(tq, zq, .040)
n = nor(tq, zq)
_, e1, e2 = frame(n, up3)
o = tube('Argola', [c + (e1 * math.cos(a) + e2 * math.sin(a)) * .031 for a in np.linspace(0, PI2, 40)], .0046, 'bronze', 10, 2)
wtorso(o)


def sol(c, n, r, w):
    """Medalhão de sol: aro, raios e botão."""
    nr, na = 26, 108
    _, a1, a2 = frame(n, up3)
    G = []
    for j in range(nr):
        q = j / (nr - 1)
        row = []
        for i in range(na):
            a = i / na * PI2
            # roseta de oito pétalas com granulado na orla, à maneira da ourivesaria etrusca
            pet = .46 + .30 * abs(math.cos(a * 4)) ** .7
            pt = max(0, 1 - ((q - .22) / (pet - .22) - .5) ** 2 * 4) * abs(math.cos(a * 4)) ** .5 if .22 < q < pet else 0
            grao = max(0, math.cos(a * 18)) * math.exp(-((q - .88) / .05) ** 2)
            h = .0058 * math.exp(-(q / .16) ** 2) + .0036 * pt + .0034 * grao + .0030 * math.exp(-((q - .97) / .025) ** 2) + .003 - .006 * (q > .99)
            row.append(c + (a1 * math.cos(a) + a2 * math.sin(a)) * r * max(q, .003) + n * h * r / .034)
        G.append(row)
    C = np.array([[np.ones(3) * (.5 if .24 < j / (nr - 1) < .80 and .50 + .30 * abs(math.cos(i / na * PI2 * 4)) ** .7 < j / (nr - 1) else 1) for i in range(na)] for j in range(nr)])
    o = ringmesh('Sol', G, 'bronze', (1, .5), C)
    vira(o, n)
    w(o)


# ---------------------------------------------------------------- cinto e fivela de sol
def sq(t, z, e):
    """Superfície do quadril já com a saia por baixo."""
    r = rad(t, max(z, 1.05)) + .020 + e
    return np.array([math.sin(t) * r, CY - math.cos(t) * r, z])


def nq(t, z):
    return np.array([math.sin(t), -math.cos(t), .05])


rlow = lambda o: rigid(o, 'LowerBack')
faixa([(t, 1.085) for t in np.linspace(0, PI2, 60)], .026, .0145, 'vinho', rlow, sq, nq, rb=0, uv=9)
for t in np.linspace(.32, PI2 - .32, 22):
    rebite(sq(t, 1.085, .018), nq(t, 0), .0050, w=rlow)
for s in (-1, 1):
    filete([sq(t, 1.085 + s * .0265, .0150) for t in np.linspace(0, PI2, 90)], .0022, w=rlow)
sol(sq(px(519, 570)[0], 1.085, .021), nq(px(519, 570)[0], 0), .038, rlow)
# segunda correia, inclinada para o quadril direito
faixa([(.05, 1.066), (-.45, 1.045), (-.95, 1.018), (-1.5, 1.0), (-2.2, 1.0), (-2.9, 1.02)], .017, .0185, 'vinho', rlow, sq, nq)

# ---------------------------------------------------------------- saia: da túnica simulada, barra irregular
T0 = arr(tu)
TA0 = np.array([math.atan2(p[0], -(p[1] + .03)) % PI2 for p in T0])
bm = bmesh.new()
bm.from_mesh(tu.data)
bm.verts.ensure_lookup_table()
bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z > 1.10], context='VERTS')
geom = list(bm.verts) + list(bm.edges) + list(bm.faces)
bmesh.ops.bisect_plane(bm, geom=geom, plane_co=(0, 0, .615), plane_no=(0, .05, -1), clear_outer=True)
for v in bm.verts:
    t = math.atan2(v.co.x, -(v.co.y + .03))
    lim = np.linalg.norm((sq(t, v.co.z, .004) - np.array([0, CY, v.co.z]))[:2])
    k = sst((v.co.z - .93) / .10)
    d = math.hypot(v.co.x, v.co.y + .03)
    if d > lim:
        f = (lim / d) * k + (1 - k)
        v.co.x *= f
        v.co.y = -.03 + (v.co.y + .03) * f
bm.to_mesh(tu.data)
bm.free()
T = arr(tu)
TA = np.array([math.atan2(p[0], -(p[1] + .03)) % PI2 for p in T])

# raio da saia por (ângulo, altura), para deitar as pteruges por cima
ZG = np.linspace(.62, 1.05, 24)
SG = np.zeros((24, 72))
for j, z in enumerate(ZG):
    near = np.abs(T[:, 2] - z) < .02
    for i in range(72):
        a = i / 72 * PI2
        m = near & (np.abs((TA - a + math.pi) % PI2 - math.pi) < .10)
        SG[j, i] = np.hypot(T[m, 0], T[m, 1] + .03).max() if m.any() else np.nan
for q in SG:
    ok = ~np.isnan(q)
    q[:] = np.interp(np.arange(72), np.arange(72)[ok], q[ok], period=72)
for _ in range(3):
    SG = np.maximum(SG, (np.roll(SG, 1, 1) + np.roll(SG, -1, 1)) / 2)
for _ in range(5):
    SG[1:-1] = (SG[:-2] + 2 * SG[1:-1] + SG[2:]) / 4
    SG = (np.roll(SG, 1, 1) + 2 * SG + np.roll(SG, -1, 1)) / 4


def ssaia(t, z, e):
    a = (t % PI2) / PI2 * 72
    b = min(max((z - ZG[0]) / (ZG[-1] - ZG[0]) * 23, 0), 22.999)
    i, j = int(a) % 72, int(b)
    x, y = a - int(a), b - j
    r = (SG[j, i] * (1 - x) + SG[j, (i + 1) % 72] * x) * (1 - y) + (SG[j + 1, i] * (1 - x) + SG[j + 1, (i + 1) % 72] * x) * y + e
    return np.array([math.sin(t) * r, CY - math.cos(t) * r, z])


def nsaia(t, z):
    return np.array([math.sin(t), -math.cos(t), .15])


SU, SV = 16, 5
zt, zb = 1.03, .625


def cells(w, pre, nu, a, b, x, y, k):
    for q, p, ww in ((b, a, (1 - y) * (1 - x)), ((b + 1) % nu, a, y * (1 - x)), (b, a + 1, (1 - y) * x), ((b + 1) % nu, a + 1, y * x)):
        w[f'{pre}_{q}_{p}'] = w.get(f'{pre}_{q}_{p}', 0) + k * ww


def psaia(co):
    k = sst((1.055 - co[2]) / .05)
    w = {'LowerBack': 1 - k}
    fv = min(max((zt - co[2]) / (zt - zb) * (SV - 1), 0), SV - 1.0001)
    fu = (math.atan2(co[0], -(co[1] + .03)) % PI2) / PI2 * SU
    if k > 0:
        cells(w, 'S', SU, int(fv), int(fu) % SU, fv % 1, fu % 1, k)
    return w


def wsaia(o):
    for v in o.data.vertices:
        sw(o, v.index, psaia(v.co))


def wtira(tc):
    """Cada pteruge acompanha a saia no próprio ângulo, sem torcer na largura."""
    def f(o):
        for v in o.data.vertices:
            sw(o, v.index, psaia((math.sin(tc) * .2, CY - math.cos(tc) * .2, v.co.z)))
    return f


# ---------------------------------------------------------------- pteruges vinho com ponteira de bronze
NP = 21
for i in range(NP):
    t = (i + .5) / NP * PI2 + .02
    a = abs((t + math.pi) % PI2 - math.pi)
    L_ = .245 + .055 * (i % 2) + (.05 if a < .16 else 0) + frand.uniform(-.008, .008)
    w = .0225
    dt = lambda z: w / max(.12, np.linalg.norm((ssaia(t, z, 0) - np.array([0, CY, z]))[:2]))
    zt_, zf = 1.065, 1.065 - L_
    pts = [(t - dt(zt_), zt_), (t + dt(zt_), zt_), (t + dt(.85), .85), (t + dt(zf), zf + .028), (t, zf), (t - dt(zf), zf + .028), (t - dt(.85), .85)]
    e = .007 + .0045 * (i % 2)
    wf = wtira(t)
    placa(pts, e, 'vinho', False, .0015, w=wf, sfn=ssaia, nfn=nsaia, esp=.003)
    # ponteira e friso
    tip = [(t - dt(zf) * .93, zf + .045), (t - dt(zf) * .93, zf + .029), (t, zf + .003), (t + dt(zf) * .93, zf + .029), (t + dt(zf) * .93, zf + .045)]
    filete([ssaia(q, z, e + .003) for q, z in tip], .0026, w=wf)
    rebite(ssaia(t, zf + .036, e + .003), nsaia(t, 0), .0050, w=wf)
    for s in (-1, 1):
        filete([ssaia(t + s * dt(z) * .80, z, e + .0022) for z in np.linspace(1.03, zf + .05, 8)], .0011, 'vinho', wf)

# tasseletes pretos sobre as tiras, assimétricos
AA = lambda x, y: (math.asin(max(-.98, min(.98, (x - 515) / 764 / .185))), 1.085 + (570 - y) * .00125)
wt1 = wtira(AA(560, 650)[0])
placa([AA(468, 590), AA(586, 590), AA(642, 748), AA(468, 658)], .0215, rb=[AA(480, 648), AA(628, 726), AA(572, 604)], w=wt1, sfn=ssaia, nfn=nsaia, chanfro=.0034)
wt2 = wtira(AA(630, 640)[0])
placa([AA(592, 590), AA(640, 592), AA(664, 640), AA(668, 706), AA(640, 664), AA(598, 640)], .0165, rb=[AA(656, 690), AA(604, 632)], w=wt2, sfn=ssaia, nfn=nsaia)
for s, t in ((1, -1.02), (1, -1.38)):
    placa([(t - .15, 1.062), (t + .15, 1.062), (t + .15, .97), (t, .935), (t - .15, .97)], .0165, rb=[(t, .95)], w=wtira(t), sfn=ssaia, nfn=nsaia)

# ---------------------------------------------------------------- mangas curtas desfiadas e gola
for s, zmax in (('Left', .54), ('Right', .34)):
    a, b_ = J[s + 'Arm']
    ts = np.linspace(-.20, zmax, 28)
    pts = np.array([lerp(a, b_, t) for t in ts])
    ph = frand.uniform(0, 6)
    G = limb(pts, FR, th(56), lambda q, i: .008 if s == 'Right' else .009 * min(1, .25 + q / 8) + .020 * (q / 25) ** 1.4 + (.0045 * math.sin(i / 56 * PI2 * 7 + ph + q * .10) + .003 * math.sin(i / 56 * PI2 * 13 + q * .2)) * (.35 + q / 25) + .003 * math.sin(q * .9 + i * .25), far=.082, med=6)
    o = ringmesh('Manga', G, 'pano', (3.2, 1.6))
    o['fio'] = 1
    wbody(o, 6, ['Spine1', s + 'Shoulder', s + 'Arm'])
def alto(x, y):
    h = BB.ray_cast(Vector((x, y, 1.62)), Vector((0, 0, -1)))
    return min(h[0].z if h[0] else 1.4, 1.578 - .040 * max(0, -(y - CY) / math.hypot(x, y - CY + 1e-6)))


PC = 80
TC = th(PC)
RN = np.array([cast(np.array([0, -.03, 1.60]), np.array([math.sin(t), -math.cos(t), 0]), BB, .4) or .07 for t in TC])
RN = np.minimum(RN, .085)
RT = np.array([rad(t, topo(t)) + .045 * abs(math.sin(t)) ** 5 for t in TC])
for _ in range(4):
    RN = (np.roll(RN, 1) + 2 * RN + np.roll(RN, -1)) / 4
G = np.zeros((12, PC, 3))
for j, u in enumerate(np.linspace(0, 1, 12)):
    for i, t in enumerate(TC):
        r_ = lerp(RT[i] + .012, RN[i] + .010, u)
        x, y = math.sin(t) * r_, CY - math.cos(t) * r_
        G[j, i] = (x, y, max(alto(x, y) + .009, topo(t) - .03 if u < .1 else 0))
for _ in range(2):
    G[1:-1] = (G[:-2] + 2 * G[1:-1] + G[2:]) / 4
    G = (np.roll(G, 1, 1) + 2 * G + np.roll(G, -1, 1)) / 4
G[0, :, 2] = [lerp(topo(t) - .02, G[0, i, 2], abs(math.sin(t)) ** 5) for i, t in enumerate(TC)]
G[:, :, 2] += .004 * np.sin(TC * 11 + np.linspace(0, 3, 12)[:, None]) * np.sin(np.linspace(0, math.pi, 12))[:, None]
wgola = lambda o: wbody(o, 6, ['Spine1', 'LeftShoulder', 'RightShoulder', 'Neck'])
wgola(ringmesh('Peitilho', G, 'pano', (5, 1)))
for camada, (dr, dz, rr) in enumerate(((.030, .012, .015), (.014, .020, .012))):
    H = np.zeros((12, PC, 3))
    cen = []
    for i, t in enumerate(TC):
        r_ = RN[i] + dr + (.022 if camada == 0 else .006) * (.5 + .5 * math.cos(t))
        x, y = math.sin(t) * r_, CY - math.cos(t) * r_
        cen.append((x, y, alto(x, y) + dz * .8))
    cen = np.array(cen)
    for _ in range(6):
        cen = (np.roll(cen, 1, 0) + 2 * cen + np.roll(cen, -1, 0)) / 4
    for j in range(12):
        f = j / 11 * PI2
        for i, t in enumerate(TC):
            q = rr * (1 + .20 * math.sin(5 * t + 1 + 2 * camada + f) + .14 * math.sin(9 * t - f))
            H[j, i] = cen[i] + np.array([math.sin(t), -math.cos(t), 0]) * q * math.cos(f) + up3 * q * 1.05 * math.sin(f)
    wgola(ringmesh('Gola', H, 'pano', (5, .8)))

# ---------------------------------------------------------------- ombreira esquerda em quatro lâminas
a, b_ = J['LeftArm']
sh = np.array(a)
axb = (b_ - a) / np.linalg.norm(b_ - a)
LAM = [(None, None, .030), (.10, .40, .031), (.30, .57, .026), (.48, .74, .021)]
La = np.linalg.norm(b_ - a)
fora = np.array([1, 0, .15])
_, e_, f_ = frame(axb, fora)
RB = np.zeros((40, 31))
for j_, t in enumerate(np.linspace(0, .8, 40)):
    for i_, ph in enumerate(np.linspace(-1.75, 1.75, 31)):
        RB[j_, i_] = cast(sh + axb * La * t, math.cos(ph) * e_ + math.sin(ph) * f_, BB, .2) or .075
RB = np.minimum(RB, .085)
for _ in range(8):
    RB[1:-1] = (RB[:-2] + 2 * RB[1:-1] + RB[2:]) / 4
    RB[:, 1:-1] = (RB[:, :-2] + 2 * RB[:, 1:-1] + RB[:, 2:]) / 4


def rb_(t, ph):
    x, y = min(max(t / .8 * 39, 0), 38.999), min(max((ph + 1.75) / 3.5 * 30, 0), 29.999)
    j_, i_ = int(x), int(y)
    x, y = x - j_, y - i_
    return (RB[j_, i_] * (1 - y) + RB[j_, i_ + 1] * y) * (1 - x) + (RB[j_ + 1, i_] * (1 - y) + RB[j_ + 1, i_ + 1] * y) * x


for k, (t0, t1, folga) in enumerate(LAM):
    G = []
    na = 41
    amp = 1.55 - .10 * k
    for j in range(13):
        v = j / 12
        row = []
        for i in range(na):
            u = i / (na - 1) * 2 - 1
            ph = u * amp
            if k == 0:
                # calota: do alto do trapézio até cobrir o deltoide
                el = lerp(2.25, .02 - .22 * abs(u) ** 2, v)
                hz = math.cos(ph * .92) * e_ + math.sin(ph * .92) * f_
                d_ = math.cos(el) * hz - axb * math.sin(el)
                r = rb_(.05, ph) + folga
                p = sh + axb * .02 + d_ * r * (1 - .10 * max(0, math.sin(el)))
            else:
                tt = lerp(t0, t1 + .09 * abs(u) ** 2.2, v)
                p = sh + axb * La * tt + (math.cos(ph) * e_ + math.sin(ph) * f_) * (rb_(tt, ph) + folga + .007 * v)
            row.append(p)
        G.append(row)
    G = np.array(G)
    lip = G[-1:] - (G[-1:] - (sh + axb * .1)) * .05
    top = G[:1] - np.array([0, 0, .001])
    GG = np.concatenate([G, lip])
    wk = {0: {'LeftShoulder': .75, 'LeftArm': .25}, 1: {'LeftShoulder': .45, 'LeftArm': .55}, 2: {'LeftShoulder': .2, 'LeftArm': .8}, 3: {'LeftArm': 1}}[k]

    def wl(o, wk=wk):
        for v in o.data.vertices:
            sw(o, v.index, dict(wk))
    wl(ringmesh('Lamina', GG, 'preto', (2.2, 1), wrap=False))
    # filete em todo o contorno
    cont = np.concatenate([G[:, 0], G[-1], G[::-1, -1]] + ([G[0, ::-1]] if k == 0 else []))
    filete(cont, .0040, w=wl)
    for i in (3, na // 2, na - 4):
        q = G[-3, i]
        nn = q - (sh + axb * .02)
        nn = nn - axb * np.dot(nn, axb) * .4
        rebite(q, nn / np.linalg.norm(nn), .0062, w=wl)
# correia que prende a ombreira

# ---------------------------------------------------------------- fíbula de sol e nó do manto
NA = 112
MG = arr(ma).reshape(-1, NA + 1, 3)
from scipy.ndimage import gaussian_filter1d as gf
fim = MG[-1, :, 2]
alvo = gf(np.sort(np.stack([np.roll(fim, k) for k in range(-6, 7)]), 0)[6], 11, mode='nearest')
for i in range(NA + 1):
    col = MG[:, i].copy()
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(col, axis=0), axis=1))]
    lim = d[-1]
    dz = fim[i] - alvo[i]
    if dz < 0:
        ab = np.nonzero(col[:, 2] < alvo[i])[0]
        lim = d[ab[0]] if len(ab) else lim
    ext = np.clip(dz, 0, .10)
    s_ = np.linspace(0, lim + ext, len(col))
    for k in range(3):
        MG[:, i, k] = np.interp(s_, d, col[:, k])
    MG[:, i, 2] -= np.maximum(0, s_ - lim)
for j in range(MG.shape[0]):
    for i in range(NA + 1):
        p = MG[j, i]
        if j < 4 or p[2] > 1.44:
            continue
        t = math.atan2(p[0], -(p[1] - CY))
        if abs((t + math.pi) % PI2 - math.pi) < 1.3:
            continue
        lim = (ssaia(t, max(p[2], .63), .056) if p[2] < 1.03 else sup(t, p[2], .050))
        r0, r1_ = math.hypot(p[0], p[1] - CY), math.hypot(lim[0], lim[1] - CY)
        if r0 < r1_:
            f = r1_ / max(r0, .02)
            MG[j, i, 0] *= f
            MG[j, i, 1] = CY + (p[1] - CY) * f
for _ in range(3):
    MG[1:-1] = (MG[:-2] + 2 * MG[1:-1] + MG[2:]) / 4
for j in range(14):
    k = 1 - j / 14
    for _ in range(int(14 * k)):
        MG[j, 6:-1] = (MG[j, 5:-2] + 2 * MG[j, 6:-1] + MG[j, 7:]) / 4
M = MG.reshape(-1, 3)
ma.data.vertices.foreach_set('co', M.ravel())
ma.data.update()
c = MG[0:3, 0:9].reshape(-1, 3).mean(0)
n = np.array([-.28, -.90, .34])
n /= np.linalg.norm(n)
sol(c + n * .022, n, .035, lambda o: rigid(o, 'Spine1'))

# ---------------------------------------------------------------- braçadeiras de couro escuro
for s in ('Left', 'Right'):
    a, b_ = J[s + 'ForeArm']
    ts = np.linspace(.30, .96, 44)

    def bp(q, i):
        v = q / 43
        ph = (i / 40 * PI2 + math.pi) % PI2 - math.pi
        d = v - (.42 + .20 * abs(ph) / 1.2)
        v2 = v - (.72 + .16 * abs(ph) / 1.2)
        ridge = lambda x: .0028 * sst(.5 + x / .05)
        return .0050 + .0035 * (v < .06 or v > .94) + (ridge(-d) if abs(ph) < 1.75 else 0) + (ridge(-v2) if abs(ph) < 1.75 else 0) + .0025 * math.exp(-(v / .12) ** 2)
    ref = np.array([.9 if s == 'Left' else -.9, -.35, 0])
    G = limb([lerp(a, b_, t) for t in ts], ref, th(40), bp, med=5)
    wfn = lambda o, s=s: wbody(o, 4, [s + 'ForeArm', s + 'Hand'])
    wfn(ringmesh('Bracadeira', G, 'preto', (2, 1.6)))
    for q in (1, 42):
        filete(np.r_[G[q], G[q][:1]] + 0, .0026, 'bronze', wfn)
    for q, i in ((6, 4), (6, 36), (18, 0), (30, 5), (30, 35), (38, 0)):
        p = G[q][i]
        cc = lerp(a, b_, ts[q])
        rebite(p, (p - cc) / np.linalg.norm(p - cc), .0046, w=wfn)

# ---------------------------------------------------------------- sandálias altas
for s in ('Left', 'Right'):
    sg = 1 if s == 'Left' else -1
    foot = PB[[i for i, w in enumerate(WD) if w in (s + 'Foot', s + 'ToeBase')]]
    low = foot[foot[:, 2] < .045][:, :2]
    c2 = low.mean(0)
    # sola: contorno do pé alargado
    an = th(64)
    rr = np.array([max(((p - c2) @ np.array([math.cos(t), math.sin(t)])) / max(.25, 1) for p in low) for t in an])
    hull = np.array([c2 + np.array([math.cos(t), math.sin(t)]) * 0 for t in an])
    from scipy.spatial import ConvexHull
    H = low[ConvexHull(low).vertices]
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.r_[H, H[:1]], axis=0), axis=1))]
    H = np.stack([np.interp(np.linspace(0, d[-1], 64, endpoint=False), d, np.r_[H[:, k], H[:1, k]]) for k in (0, 1)], 1)
    for _ in range(4):
        H = (np.roll(H, 1, 0) + 2 * H + np.roll(H, -1, 0)) / 4
    N2 = np.roll(H, -1, 0) - np.roll(H, 1, 0)
    N2 = np.stack([N2[:, 1], -N2[:, 0]], 1) / np.linalg.norm(N2, axis=1)[:, None]
    if (N2 * (H - c2)).sum() < 0:
        N2 = -N2
    G = []
    for sc, off, z in ((.02, 0, -.018), (.97, .004, -.018), (1, .009, -.016), (1, .009, -.008), (1, .0075, -.007), (1, .009, -.006), (1, .009, .002), (1, .006, .004), (.95, 0, .0035), (.02, 0, .0035)):
        G.append([np.array([*(c2 + (h - c2) * sc + n_ * off), z]) for h, n_ in zip(H, N2)])
    wf = lambda o, s=s: wbody(o, 5, [s + 'Foot', s + 'ToeBase'])
    wf(ringmesh('Sola', G, 'couro', (5, 1), np.ones((10, 64, 3)) * .6))
    # tiras sobre o pé: arcos presos na sola
    TBf = BB
    toe, heel = low[:, 1].min(), low[:, 1].max()
    cx = lambda y: low[np.abs(low[:, 1] - y) < .02][:, 0].mean()
    wx = lambda y: np.ptp(low[np.abs(low[:, 1] - y) < .02][:, 0]) / 2

    def arco(y0, y1, w, lift=.0):
        G = []
        c0 = np.array([cx(y0), y0, .012])
        for q in np.linspace(-1, 1, 5):
            row = []
            for t in np.linspace(-.12, math.pi + .12, 34):
                k = math.sin(max(0, min(math.pi, t)))
                y = lerp(y0, y1, k) + q * w
                c_ = np.array([cx(y0), y, .012])
                d_ = np.array([math.cos(t), 0, math.sin(t)])
                r = cast(c_, d_, TBf, .16)
                r = (r if r else wx(y0)) + .0035 + .0012 * (abs(q) < .8)
                row.append(c_ + d_ * r)
            G.append(row)
        G = np.array(G)
        for _ in range(3):
            G[:, 1:-1] = (G[:, :-2] + 2 * G[:, 1:-1] + G[:, 2:]) / 4
        wf(ringmesh('TiraPe', G, 'couro', (2.4, .3), np.ones(G.shape) * .9, wrap=False))
    L_ = heel - toe
    for f, g_ in ((.22, .24), (.33, .37), (.44, .50), (.55, .63)):
        arco(toe + L_ * f, toe + L_ * g_, .0075)
    # calcanhar
    for z in (.030, .062):
        G = []
        cc = np.array([cx(heel - .06), heel - .075, z])
        for q in np.linspace(-1, 1, 4):
            row = []
            for t in np.linspace(-.35, math.pi + .35, 30):
                d_ = np.array([math.cos(t), math.sin(t), 0])
                r = cast(cc + up3 * q * .009, d_, BB, .16) or .05
                row.append(cc + up3 * q * .009 + d_ * (r + .004))
            G.append(row)
        wf(ringmesh('Contraforte', G, 'couro', (2, .3), np.ones((4, 30, 3)) * .8, wrap=False))
    # canela: haste frontal e anéis com fivela
    k, a = J[s + 'Leg']
    wc = lambda o, s=s: wbody(o, 4, [s + 'Leg', s + 'Foot'])
    TH_ = np.linspace(-.16, .16, 7)
    wc(ringmesh('Haste', limb([lerp(k, a, t) for t in np.linspace(.20, 1.02, 40)], FR, TH_, lambda q, i: .0042 + .0012 * (0 < i < 6)), 'couro', (.4, 5), wrap=False))
    for t, w in ((.215, .030), (.37, .026), (.54, .024), (.70, .022), (.865, .021), (.985, .020)):
        h = w / 2 / np.linalg.norm(a - k)
        cs = [lerp(k, a, t + d_ * h) for d_ in (-1, -.98, -.75, 0, .75, .98, 1)]
        G = limb(cs, FR, th(44), lambda q, i: [.001, .0050, .0064, .0070, .0064, .0050, .001][q], med=2)
        wc(ringmesh('Anel', G, 'couro', (3, .3)))
        if t < .8:
            ph = .42 * sg
            _, e_, f_ = frame(a - k, FR)
            c_ = lerp(k, a, t)
            d_ = math.cos(ph) * e_ + math.sin(ph) * f_
            r = (cast(c_, d_, BB, .12) or .05) + .0100
            sd = np.cross((a - k) / np.linalg.norm(a - k), d_)
            up_ = (k - a) / np.linalg.norm(a - k)
            q4 = [(-1, -1), (1, -1), (1, 1), (-1, 1), (-1, -1)]
            P = []
            for (x0, y0), (x1, y1) in zip(q4[:-1], q4[1:]):
                P += [(lerp(x0, x1, u), lerp(y0, y1, u)) for u in np.linspace(0, 1, 6)[:-1]]
            P.append((-1, -1))
            filete([c_ + d_ * r + sd * x * .0125 + up_ * y * w * .62 for x, y in P], .0021, w=wc)
            filete([c_ + d_ * (r + .001) + sd * x * .0125 for x in np.linspace(-1, 1, 6)], .0015, w=wc)

# ---------------------------------------------------------------- pele: tira só o que está coberto
bm = bmesh.new()
bm.from_mesh(body.data)
L = bm.verts.layers.deform.active
kill = []
for v in bm.verts:
    q = {names[i]: w for i, w in v[L].items() if names[i] in BN}
    d = max(q, key=q.get) if q else 'Hips'
    z = v.co.z
    fora_ = abs(v.co.x) > .118 and z > 1.40
    if (fora_ and d in ('Spine1', 'LeftShoulder', 'RightShoulder', 'Neck')) or (d in ('LeftArm', 'RightArm') and z > 1.415) or d in ('Hips', 'LHipJoint', 'RHipJoint', 'LowerBack', 'Spine') or (d == 'Spine1' and z < 1.43) or (d.endswith('UpLeg') and z > .80):
        kill.append(v)
bmesh.ops.delete(bm, geom=kill, context='VERTS')
bm.to_mesh(body.data)
bm.free()

# ---------------------------------------------------------------- nós de física
bpy.context.view_layer.objects.active = rig
rig.select_set(True)
bpy.ops.object.mode_set(mode='EDIT')
eb = rig.data.edit_bones


def bone(n, p):
    b = eb.new(n)
    b.head = Vector(p)
    b.tail = Vector(p) + Vector((0, 0, .03))


CU, CV = 9, 8
ms = np.linspace(.17, 1, CV)
for j, v in enumerate(ms):
    for i in range(CU):
        r, a = v * 56, i / (CU - 1) * NA
        # média de uma vizinhança: o nó fica no meio das pregas
        r_, a_ = int(round(r)), int(round(a))
        bone(f'M_{i}_{j}', MG[max(0, r_ - 1):r_ + 2, max(0, a_ - 5):a_ + 6].reshape(-1, 3).mean(0))
for j in range(SV):
    z = zt + (zb - zt) * j / (SV - 1)
    for i in range(SU):
        p = ssaia(i / SU * PI2, z, -.012)
        bone(f'S_{i}_{j}', p)
bpy.ops.object.mode_set(mode='OBJECT')


def reweight(o, fn):
    base = [{o.vertex_groups[g.group].name: g.weight for g in v.groups} for v in o.data.vertices]
    new = [fn(v, b) for v, b in zip(o.data.vertices, base)]
    o.vertex_groups.clear()
    for i, w in enumerate(new):
        sw(o, i, w)


def wm(v, b):
    j, i = divmod(v.index, NA + 1)
    r = j / 56
    k = sst((r - .10) / .14)
    w = {n: x * (1 - k) for n, x in b.items()}
    fv = min(max((r - ms[0]) / (ms[1] - ms[0]), 0), CV - 1.0001)
    fu = min(i / NA * (CU - 1), CU - 1.0001)
    if k > 0:
        cells(w, 'M', CU, int(fv), int(fu), fv % 1, fu % 1, k)
    return w


wbody(ma, 6, ['Spine1', 'LeftShoulder', 'RightShoulder'])
reweight(ma, wm)
tu.vertex_groups.clear()
wsaia(tu)


def paint(o, C, m):
    a = o.data.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    a.data.foreach_set('color', np.c_[C, np.ones(len(C))].ravel())
    o.data.materials.clear()
    o.data.materials.append(mat(m))


d = np.clip((.80 - T[:, 2]) / .2, 0, 1)[:, None]
paint(tu, 1 + d * np.array([.9, .7, .45]), 'pano')
d = np.clip((.70 - M[:, 2]) / .30, 0, 1)[:, None]
paint(ma, 1 + d * np.array([.35, .55, .40]), 'manto')
paint(body, np.ones((len(body.data.vertices), 3)), 'pele')
for n in ('Eyes', 'Eyelashes'):
    o = D[n]
    o.vertex_groups.clear()
    rigid(o, 'Head')
for o in (tu, ma, body):
    o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons))
MAT['manto'].node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.13, .012, .016, 1)
print('triângulos', sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in D if o.type == 'MESH'), 'ossos', len(rig.data.bones))
bpy.ops.wm.save_as_mainfile(filepath=W + '/traje.blend')
