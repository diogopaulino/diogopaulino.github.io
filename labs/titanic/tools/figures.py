"""Escultura da Grande Escadaria do Olympic (fotos de 1911): o querubim de bronze com a cornucópia-luminária
e o painel "Honra e Glória coroando o Tempo". Cada peça é calculada uma vez e guardada em TITANIC_CACHE."""
import math, os
import numpy as np
from kit import *
import ornament as O
import statue as A

PI = math.pi
unit = O.unit


def cached(name, fn):
    p = os.path.join(os.environ.get('TITANIC_CACHE', '/tmp'), name + '.npz')
    if not os.path.exists(p):
        out = {}
        for m, (v, f) in fn().items():
            n = max(len(q) for q in f); F = np.array([tuple(q) + (-1,) * (n - len(q)) for q in f], np.int32)
            out[m + ':v'], out[m + ':f'] = np.asarray(v, np.float32), F
        np.savez_compressed(p, **out)
    d = np.load(p)
    return {k[:-2]: (d[k], [tuple(int(i) for i in q if i >= 0) for q in d[k[:-2] + ':f']]) for k in d.files if k.endswith(':v')}


def put(K, parts):
    for m, (v, f) in parts.items():
        K.raw(m, v, f)


def shell(P, off):
    """Fecha uma malha em grade [i][j] numa casca: off = deslocamento da face de dentro."""
    P = np.asarray(P, float); Q = P + off; a, b = P.shape[:2]
    v = np.concatenate([P.reshape(-1, 3), Q.reshape(-1, 3)]); n = a * b; f = []
    for i in range(a - 1):
        for j in range(b - 1):
            q = (i * b + j, (i + 1) * b + j, (i + 1) * b + j + 1, i * b + j + 1); f += [q, tuple(n + x for x in q[::-1])]
    for i in range(a - 1):
        for j in (0, b - 1):
            q = (i * b + j, (i + 1) * b + j, n + (i + 1) * b + j, n + i * b + j); f.append(q if j else q[::-1])
    for j in range(b - 1):
        for i in (0, a - 1):
            q = (i * b + j, i * b + j + 1, n + i * b + j + 1, n + i * b + j); f.append(q[::-1] if i else q)
    return v, f


# ---------------------------------------------------------------- querubim
HEAD = ['head', 'temporalis01.L', 'temporalis01.R', 'temporalis02.L', 'temporalis02.R', 'oculi02.L', 'oculi02.R', 'oculi01.L', 'oculi01.R', 'special06.L', 'special06.R', 'neck03']


def scalp(fig, n, face=.35, low=-.42):
    """Pontos bem espalhados no couro cabeludo: (posição, normal, direção no referencial da cabeça)."""
    from mathutils import Vector
    bvh = A.surface(fig, bones=HEAD); M = fig.R[A.IDX['head']]
    f = A.BODY[A.W[:, A.IDX['head']][A.BODY].min(1) > .8]; hd = fig.v[np.unique(f)] @ M; cen = M @ ((hd.max(0) + hd.min(0)) / 2)
    pts, G = [], (1 + 5 ** .5) / 2
    for i in range(n * 2):
        y = 1 - 2 * (i + .5) / (n * 2); a = TAU * i / G; q = math.sqrt(1 - y * y)
        d = np.array([math.cos(a) * q, y, math.sin(a) * q])
        if d[1] < low or (d[2] > face and d[1] < .66 - .25 * abs(d[0])) or (abs(d[0]) > .72 and d[1] < .12 and d[2] > -.30):          # rosto, nuca e orelhas livres
            continue
        w = M @ d; h, nn, _, _ = bvh.ray_cast(Vector(cen + w * .5), Vector(-w))
        if h is not None:
            pts.append((np.array(h), unit(np.array(nn) * .5 + w * .5), d))
    return pts


def hair(fig, m, n=150, r=.03, seed=3, face=.35):
    """Cabeleira de cachos em caracol apoiada no crânio."""
    k = Kit(); g = np.random.RandomState(seed)
    for i, (p, nn, d) in enumerate(scalp(fig, n, face)):
        q = r * g.uniform(.75, 1.2); front = d[2] > .15 and d[1] > .3
        A.curl(k, p + nn * r * (.2 if not front else .32), nn, q, q * .33, g.uniform(1.3, 2.0), g.choice((-1, 1)), g.rand() * TAU, g.uniform(.25, .8))
        k.sphere('x', *(p + nn * r * .05), r * .6, 7, 5)
    m.kit(k)


def loincloth(fig, m, y0=.50, y1=.335, knot=.35, seed=2):
    """Pano enrolado no quadril: raio lido do corpo por raio, dobras que convergem para o nó no quadril esquerdo."""
    from mathutils import Vector
    from scipy.ndimage import gaussian_filter, maximum_filter
    bvh = A.surface(fig); N, Mx = 160, 44
    c = (fig.bone('upperleg01.L') + fig.bone('upperleg01.R')) / 2
    th = np.linspace(0, TAU, N, endpoint=False); near = np.exp(-((((th - knot + PI) % TAU) - PI) / .75) ** 2)
    top = y0 + .035 * np.cos(th - PI) - .03 * near; bot = y1 - .035 * np.cos(th - PI) * .4 + .055 * near - .02 * np.cos(2 * th)
    t = np.linspace(0, 1, Mx); Y = top[:, None] * (1 - t) + bot[:, None] * t
    rad = np.zeros((N, Mx))
    for i in range(N):
        d = np.array([math.cos(th[i]), 0, math.sin(th[i])])
        for j in range(Mx):
            h, *_ = bvh.ray_cast(Vector((c[0], Y[i, j], c[2]) + d * .5), Vector(-d)); rad[i, j] = .04 if h is None else np.hypot(h[0] - c[0], h[2] - c[2])
    rad = gaussian_filter(maximum_filter(rad, (9, 5), mode=('wrap', 'nearest')), (4, 2.5), mode=('wrap', 'nearest'))
    g = np.random.RandomState(seed)
    fold = np.zeros_like(rad)
    for q in range(11):                                                    # pregas em gomo, mais fundas perto do nó
        s0 = g.rand(); s1 = g.uniform(-.25, .25); a = g.uniform(.5, 1.); wd = g.uniform(.035, .065)
        s = (t[None, :] - (.08 + .84 * ((q + .5) / 11 + .03 * np.sin(2 * th[:, None] + s0 * 9) + .06 * s1 * np.cos(th[:, None] - knot))))
        fold += a * np.exp(-(s / wd) ** 2) * (.45 + .75 * near[:, None] + .25 * np.sin(th[:, None] * 3 + s0 * TAU) ** 2)
    roll = np.exp(-((t[None, :] - .06) / .07) ** 2) * 1.5
    flare = t[None, :] ** 1.6 * (.012 + .016 * np.maximum(0, np.sin(7 * th[:, None] + 1.3 + 2 * np.sin(2 * th[:, None]))) ** 1.5)
    rr = rad + .009 + .0135 * fold + .011 * roll + flare
    Y = Y + t[None, :] ** 3 * .018 * np.sin(7 * th[:, None] + .4)
    P = np.stack([c[0] + np.cos(th)[:, None] * rr, Y, c[2] + np.sin(th)[:, None] * rr], -1); P = np.concatenate([P, P[:1]])
    D = np.stack([np.cos(th), 0 * th, np.sin(th)], -1); D = np.concatenate([D, D[:1]])
    m.add(*shell(P[::-1], -D[::-1][:, None] * .014))
    # nó e pontas soltas no quadril esquerdo
    kd = np.array([math.cos(knot), 0, math.sin(knot)]); i = int(knot / TAU * N) % N
    p = P[i, 12] + kd * .012; k = Kit()
    k.sphere('x', *p, .026, 12, 8, sy=.9)
    side = np.array([-kd[2], 0, kd[0]])
    for q, (u, L, w, ph) in enumerate(((-.35, .17, .085, 0.), (.45, .13, .075, 2.), (.1, .10, .06, 4.))):
        rows = []
        for a in np.linspace(0, 1, 18):
            row = []
            for b in np.linspace(-1, 1, 25):
                w_ = w * (.25 + .85 * a ** .7)
                z = .016 * math.sin(b * 6.5 + ph + a * 1.2) * (.3 + a) + .03 * math.sin(a * 2.4) + .012
                row.append(p + side * (u * .05 * (1 + a) + b * w_ / 2) + kd * z - np.array([0, a * L * (1 - .18 * b * math.sin(ph + 1)), 0]))
            rows.append(row)
        v, f = shell(np.array(rows), -kd * .006); m.add(v, f)
    m.kit(k)

    def hide(v):                                                           # pele coberta pelo pano não precisa existir
        a = np.arctan2(v[:, 2] - c[2], v[:, 0] - c[0]) % TAU; i = (a / TAU * N).astype(int) % N
        return (v[:, 1] < top[i] - .035) & (v[:, 1] > bot[i] + .045) & (np.hypot(v[:, 0] - c[0], v[:, 2] - c[2]) < rad[i].max(1) + .02)
    return hide


def cherub_parts():
    f = A.Figure([('male', 'baby', 'average', 'max', .80), ('male', 'child', 'average', 'max', .20)], .905,
                 [('stomach/stomach-pregnant-incr', .18), ('armslegs/l-upperleg-fat-incr', .8), ('armslegs/r-upperleg-fat-incr', .8), ('armslegs/l-lowerleg-fat-incr', .5), ('armslegs/r-lowerleg-fat-incr', .5),
                  ('armslegs/l-upperarm-fat-incr', .8), ('armslegs/r-upperarm-fat-incr', .8), ('armslegs/l-lowerarm-fat-incr', .6), ('armslegs/r-lowerarm-fat-incr', .6), ('head/head-fat-incr', .5), ('mouth/mouth-angles-up', .7)])
    s = {
        'spine03': ('rot', (0, 0, 1), -.09), 'spine01': ('rot', (0, 0, 1), -.08),
        'neck01': [('rot', (0, 0, 1), -.10), ('rot', (0, 1, 0), -.22)], 'head': [('rot', (1, 0, 0), -.16), ('rot', (0, 1, 0), -.25), ('rot', (0, 0, 1), -.06)],
        'clavicle.L': ('rot', (0, 0, 1), .5), 'shoulder01.L': ('rot', (0, 0, 1), .4),
        'upperarm01.L': ('to', unit((.40, .88, .26)), .4), 'lowerarm01.L': ('to', unit((-.56, .80, .10)), 0), 'wrist.L': ('to', unit((-.25, .93, .20)), .5),
        'upperarm01.R': ('to', unit((-.66, -.36, .36)), 0), 'lowerarm01.R': ('to', unit((.80, .42, .42)), 0), 'wrist.R': ('to', unit((.85, .45, .1)), .3),
        'upperleg01.L': ('to', unit((-.03, -1, .03))), 'lowerleg01.L': ('to', unit((-.05, -1, -.05))), 'foot.L': ('to', unit((.28, -.36, .9))),
        'upperleg01.R': ('to', unit((-.10, -.95, .34))), 'lowerleg01.R': ('to', unit((.10, -1, -.42))), 'foot.R': ('to', unit((-.40, -.52, .78))),
    }
    s.update(A.grip('L', .85)); s.update(A.grip('R', .7))
    A.pose(f, s)
    m = A.Mesh(); hair(f, m); hv, hf = A.fuse(m, .0026, 1, 24000)
    m = A.Mesh(); hide = loincloth(f, m)
    B = A.H.FACES[A.H.group_faces('body', 'helper-l-eye', 'helper-r-eye')]; B = B[~hide(f.v)[B].all(1)]
    u, ix = np.unique(B, return_inverse=True); m.add(f.v[u], ix.reshape(B.shape)); m.add(hv, hf)
    # cornucópia: ponta na mão direita, junto ao peito; boca sob a taça da lâmpada
    hr = (f.bone('finger3-1.R') + f.bone('finger3-3.R')) / 2; hl = (f.bone('finger3-1.L') + f.bone('finger3-3.L') + f.bone('finger1-2.L')) / 3
    cup = np.array([hl[0] - .005, hl[1] + .10, hl[2]])
    k = Kit()
    path = O.smooth([hr + (-.055, -.035, .012), hr, hr + (.055, .075, .012), hl + (.03, -.17, .055), hl, cup], 60)
    t = np.linspace(0, 1, 61); rs = (.008 + .034 * t ** 1.6) * (1 + .07 * np.sin(t * 95)); rs[-4:] *= (1.05, 1.15, 1.25, 1.3)
    k.tube('x', path, .02, 18, rs=rs)
    with k.at(T(*(path[0]))):
        k.sphere('x', 0, 0, 0, .011, 10, 6)
    with k.at(T(*cup)):
        for i in range(9):                                                 # cálice de folhas sob a taça
            with k.at(R('y', TAU * i / 9), T(0, -.03, .034), R('x', .35)):
                O.leaf(k, 'x', .075, .045, 3, .5, .3, .9, 12, 4, thick=.006)
        k.lathe('x', [(.001, -.02), (.035, -.015), (.05, .01), (.066, .025), (.078, .03), (.083, .037), (.083, .046), (.078, .052), (.05, .054), (.001, .054)], 40)
    # base: disco moldurado, relva de folhas e rosas sob os pés
    k.lathe('x', [(.001, -.075), (.172, -.075), (.178, -.068), (.178, -.055), (.166, -.048), (.158, -.034), (.15, -.028), (.13, -.012), (.08, .0), (.001, .002)], 72)
    g = np.random.RandomState(5)
    for i in range(40):
        a = g.rand() * TAU; q = .05 + .085 * math.sqrt(g.rand()); y = -.028 + .03 * (1 - q / .15)
        with k.at(T(math.cos(a) * q, y, math.sin(a) * q), R('y', PI / 2 - a + g.uniform(-.7, .7)), R('x', g.uniform(.5, 1.25))):
            O.leaf(k, 'x', g.uniform(.055, .09), g.uniform(.03, .045), 3, .7, .3, .6, 8, 2, thick=.004)
    for i in range(9):
        a = TAU * i / 9 + .2; q = .118
        with k.at(T(math.cos(a) * q, -.012, math.sin(a) * q), R('y', PI / 2 - a), R('x', -.75)):
            O.rosette(k, 'x', .027, 6, 3, .018)
            k.sphere('x', 0, 0, -.004, .017, 8, 6)
    m.kit(k)
    out = {'bronze': m.arrays()}
    # chama de vidro lapidado
    q = Kit(); seg = 28; P = []; hh = .285
    for j, t in enumerate(np.linspace(0, 1, 27)):
        r = .083 * (math.sin(PI * min(1, .30 + .70 * t) ** 1.0) ** .85) * (1 - .18 * t) if t < 1 else .0005
        row = []
        for i in range(seg + 1):
            a = TAU * i / seg + 1.1 * t; tw = 1 + .07 * abs(math.sin(a * 3.5)) * math.sin(PI * min(1, t * 1.1))
            row.append((cup[0] + math.cos(a) * r * tw + .012 * math.sin(t * 5) * t, cup[1] + .05 + t * hh, cup[2] + math.sin(a) * r * tw))
        P.append(row)
    q.grid('flambeau', P, uv=[[(i / seg * 4, 1 - j / 26) for i in range(seg + 1)] for j in range(27)], flip=False)
    G = q.g['flambeau']; out['flambeau'] = (np.concatenate(G['v']), G['f'])
    cherub_parts.lamp = cup + (0, .16, 0)
    np.save(os.path.join(os.environ.get('TITANIC_CACHE', '/tmp'), 'cherub_lamp.npy'), cherub_parts.lamp)
    return out


def cherub(K):
    """Origem no topo do pilarete, frente para +z. Bronze de ~1,0 m; chama a 1,5 m. Devolve o ponto da lâmpada."""
    p = cached('cherub', cherub_parts)
    with K.at(T(0, .075, 0)):
        K.raw('bronze_dark', *A.reduce(*p['bronze'], 50000))
        v, f = p['flambeau']
        K.g.setdefault('flambeau', {'v': [], 'f': [], 'uv': [], 'n': 0})
        lo, hi = v[:, 1].min(), v[:, 1].max(); c = v.mean(0)
        uv = []
        for q in f:
            a = [math.atan2(v[i][2] - c[2], v[i][0] - c[0]) / TAU for i in q]; a = [x + (1 if x < max(a) - .5 else 0) for x in a]
            uv.append([(x, 1 - (v[i][1] - lo) / (hi - lo)) for x, i in zip(a, q)])
        K.raw('flambeau', v, f, uv)
        lamp = np.load(os.path.join(os.environ.get('TITANIC_CACHE', '/tmp'), 'cherub_lamp.npy'))
        w = K.m @ np.array([*lamp, 1.])
    return w[:3]


# ---------------------------------------------------------------- Honra e Glória
def tunic(fig, top, hem, waist, N=150, M=60, pleats=17, seed=3, flare=.035, tilt=(0, 0)):
    """Tubo de pano em volta do corpo, de `top` a `hem` (alturas), já pregueado: ponto de partida da simulação."""
    from mathutils import Vector
    from scipy.ndimage import gaussian_filter1d, maximum_filter1d
    bv = torso(fig)[0]; th = np.linspace(0, TAU, N, endpoint=False); ys = np.linspace(top, hem, M); P = np.zeros((N, M, 3)); g = np.random.RandomState(seed); ph = g.rand(3) * 6
    a_, b_ = (fig.bone('spine01'), (fig.bone('upperleg01.L') + fig.bone('upperleg01.R')) / 2)
    for j, y in enumerate(ys):
        t = min(1, max(0, (a_[1] - y) / (a_[1] - b_[1]))); q = a_ * (1 - t) + b_ * t; rr = []
        for a in th:
            d = Vector((math.cos(a), 0, math.sin(a))); h = bv.ray_cast(Vector((q[0], y, q[2])) + d * .22, -d, .22)[0]
            rr.append(.03 if h is None else math.hypot(h[0] - q[0], h[2] - q[2]))
        k = np.array(rr); k = maximum_filter1d(k, 45 if y < waist else 9, mode='wrap'); k = gaussian_filter1d(k, 4, mode='wrap')
        lo = max(0, (waist - y) / (waist - hem)); pl = np.sin(th * pleats + .8 * np.sin(th * 3 + ph[0])) * (.004 + .009 * min(1, lo * 6)) + .004
        R_ = k + .006 + pl + flare * lo ** 1.2
        P[:, j] = np.stack([q[0] + np.cos(th) * R_, y + tilt[0] * np.cos(th) * (1 - j / M) + tilt[1] * np.sin(th) * (1 - j / M), q[2] + np.sin(th) * R_], 1)
    return P, ys


ARM = [n for n in A.ORDER if n.startswith(('upperarm', 'lowerarm', 'wrist', 'finger', 'metacarpal'))]
HEADS = [n for n in A.ORDER if n.startswith(('head', 'neck', 'oculi', 'eye', 'jaw', 'tongue', 'orbicularis', 'levator', 'risorius', 'oris', 'temporalis', 'special'))]


def torso(fig):
    """BVH e faces do corpo sem os braços: é nele que o vestido encosta."""
    from mathutils.bvhtree import BVHTree
    F = A.BODY[A.W[:, [A.IDX[n] for n in ARM]].sum(1)[A.BODY].max(1) < .5]
    return BVHTree.FromPolygons(fig.v.tolist(), [tuple(map(int, q)) for q in F]), F


def bodice(fig, y0, bareR=False, seed=0):
    """Parte de cima do quíton: segue o tronco com pregas que descem dos ombros até a cintura."""
    F = torso(fig)[1]; w = A.W[:, [A.IDX[n] for n in HEADS]].sum(1); aw = A.W[:, [A.IDX[n] for n in ARM]].sum(1); v = fig.v
    L, R_ = fig.bone('upperarm01.L'), fig.bone('upperarm01.R'); ax = unit((L - R_) * [1, 0, 1]); fr = np.cross(ax, (0, 1, 0)); mid = (L + R_) / 2
    u = (v - mid) @ ax; d = (v - mid) @ fr; half = np.linalg.norm(L - R_) / 2
    neck = mid[1] - .012 + np.maximum(0, np.abs(u) / half - .30) * .10 - np.where(d > 0, .055 * np.exp(-(u / (half * .45)) ** 2), -.01)
    ok = (v[:, 1] > y0 - .03) & (v[:, 1] < neck) & (w < .25) & (aw < .55)
    if bareR:
        ok &= (u > -half * .55 - (v[:, 1] - y0) * -.1) | (v[:, 1] < mid[1] - .075 - .25 * np.maximum(0, -u - half * .2))
    F = F[ok[F].all(1)]; q, ix = np.unique(F, return_inverse=True); ix = ix.reshape(F.shape); p = v[q]
    fn = np.cross(p[ix[:, 1]] - p[ix[:, 0]], p[ix[:, 2]] - p[ix[:, 0]]); n = np.zeros_like(p)
    for c in range(4):
        np.add.at(n, ix[:, c], fn)
    n /= np.linalg.norm(n, axis=1)[:, None] + 1e-9
    me = _sub(p, ix, n, 2); p, ix, n = me
    uu = (p - mid) @ ax; t = np.clip((mid[1] - p[:, 1]) / max(.05, mid[1] - y0), 0, 1)
    ph = np.arctan2(uu - np.sign(uu) * half * .8 * (1 - t), .16) * 34 + 3 * np.sin(p[:, 1] * 40 + seed)
    return p + n * (.0050 + .0014 * np.sin(ph))[:, None], [tuple(map(int, f)) for f in ix]


def _sub(p, F, n, k):
    """Subdivide quadriláteros k vezes interpolando posição e normal."""
    for _ in range(k):
        E, V, N_, out = {}, list(p), list(n), []

        def mid(*i):
            key = tuple(sorted(i))
            if key not in E:
                E[key] = len(V); V.append(np.mean([V[j] for j in i], 0)); N_.append(np.mean([N_[j] for j in i], 0))
            return E[key]
        for a, b, c, d in F:
            m = mid(a, b, c, d); ab, bc, cd, da = mid(a, b), mid(b, c), mid(c, d), mid(d, a)
            out += [(a, ab, m, da), (ab, b, bc, m), (m, bc, c, cd), (da, m, cd, d)]
        p, n, F = np.array(V), np.array(N_), np.array(out)
    return p, F, n / (np.linalg.norm(n, axis=1)[:, None] + 1e-9)


def settle(fig, P, ys, waist, frames=45, hold=.55, extra=(), wind=(0, 0, 0), bend=.008):
    B = torso(fig)[1]; u = np.unique(B); mp = np.zeros(len(fig.v), int); mp[u] = np.arange(len(u))
    pins = np.zeros(P.shape[:2]); pins[:, 0] = 1; pins[:, 1] = .7
    if waist:
        j = int(np.argmin(abs(ys - waist))); pins[:, j] = hold; pins[:, j - 1] = hold * .6
    Q = A.drape(P, pins, [(fig.v[u], [tuple(map(int, mp[q])) for q in B]), *extra], frames, wind, bend=bend, closed=True)
    Q[..., 1] = np.maximum(Q[..., 1], .004)
    return Q


def tube_faces(P):
    a, b = P.shape[:2]
    return P.reshape(-1, 3), [(i * b + j, i * b + j + 1, (i + 1) % a * b + j + 1, (i + 1) % a * b + j) for i in range(a) for j in range(b - 1)]


def feather(k, mat, L, w, bend=.0, z=0, n=9):
    """Pena: raque saliente, barbas em leve telhado, ponta arredondada; cresce em +y."""
    P = []
    for i, t in enumerate(np.linspace(0, 1, n)):
        q = w / 2 * (min(1, t * 6 + .35) if t < .5 else math.sqrt(max(0, 1 - ((t - .5) / .5) ** 3.2))) + 1e-4; x = bend * L * t * t
        P.append([(x + s * q, t * L, z + .22 * w * (1 - abs(s)) ** 1.4 + (.10 * w if s == 0 else 0)) for s in (-1, -.45, 0, .45, 1)])
    k.grid(mat, P, flip=True)


def wing(k, mat, root, wrist, tip, L=(.05, .10, .20, .34), sd=1, seed=0):
    """Asa em relevo: braço root→wrist→tip e quatro fileiras de penas sobrepostas, das coberteiras às rêmiges."""
    C = O.smooth([root, wrist, tip], 40); g = np.random.RandomState(seed); d0 = math.atan2(-1, -sd * .10); d1 = math.atan2(-1, sd * .12)
    for r, (l, n) in enumerate(((L[3], 13), (L[2], 15), (L[1], 17), (L[0], 19))):
        for i in range(n):
            t = (i + .5 * (r % 2)) / n; p = C[min(40, int(t * 40))]; a = d0 * (1 - t) + d1 * t
            q = l * (.62 + .5 * math.sin(PI * min(1, .25 + .6 * t))); 
            with k.at(T(p[0], p[1], p[2] + .004 * r + .002 * (i % 2)), R('z', a - PI / 2 + g.uniform(-.03, .03)), R('x', .05)):
                feather(k, mat, q, q * (.24 if r == 0 else .30 if r == 1 else .42), sd * -.10, .004 * r)
    k.tube(mat, C + [0, 0, .016], .014, 10, rs=.017 * (1 - .55 * np.linspace(0, 1, 41)))


def bust(fig, m, seed=1, side=0):
    """Cabelo ondulado preso em coque com fita."""
    k = Kit(); g = np.random.RandomState(seed); H_ = fig.R[A.IDX['head']]
    for p, nn, d in scalp(fig, 150, .42, -.35):
        t = unit(np.cross(H_ @ np.array([0, .2, -1.]), nn)); a = -H_[:, 2]; a = unit(a - nn * (a @ nn)); q = .030
        pts = [p + nn * .004 + a * q * (s - .5) + t * .0042 * math.sin(s * 9 + g.rand() * 6) + nn * .004 * math.sin(PI * s) for s in np.linspace(0, 1, 7)]
        k.tube('x', pts, .0055, 6, rs=np.array([.35, .8, 1, 1, .95, .75, .3]) * .0062)
    b = fig.bone('head') * .35 + (fig.bone('head', 1.)) * .65; hd = H_ @ np.array([0, -.10, -1.]); c = b + unit(hd) * .078
    for i in range(16):
        a = TAU * i / 16; u = unit(np.cross(hd, (0, 1, 0))); v = np.cross(unit(hd), u); n = unit(unit(hd) * .6 + (u * math.cos(a) + v * math.sin(a)))
        A.curl(k, c + n * .018, n, .012, .0045, 1.4, 1, g.rand() * 6, .3)
    k.sphere('x', *c, .022, 12, 8); m.kit(k)


def lady(pose_, yaw, top, waist, tilt, seed, wind=(0, 0, 0), pleats=17, hem=.05):
    f = A.Figure([('female', 'young', 'average', 'average', 1.)], 1.08)
    Y = A.rot((0, 1, 0), yaw); D = lambda *a: Y @ unit(a); s = pose_(D, Y); A.pose(f, s, Y)
    h = f.v[np.unique(A.BODY), 1].max(); P, ys = tunic(f, top * h, hem, waist * h, seed=seed, tilt=tilt, pleats=pleats); Q = settle(f, P, ys, waist * h, wind=wind)
    return f, Q, D


def bare(f, Q):
    """Pele à vista: some o que o pano cobre."""
    v = f.v; B = A.H.FACES[A.H.group_faces('body', 'helper-l-eye', 'helper-r-eye')]
    k = A.W[:, [A.IDX[n] for n in A.ORDER if n in ARM or n in HEADS or n.startswith(('foot', 'toe'))]].sum(1)
    return B[(k[B].max(1) > .4) | (v[:, 1] > Q[:, 0, 1].min() - .035)[B].any(1)]


def pose_honour(D, Y):
    X = Y @ np.array([1., 0, 0])
    s = {'spine04': ('rot', X, .05), 'spine02': ('rot', (0, 1, 0), -.18), 'spine01': ('rot', X, .06), 'neck01': ('rot', X, .14), 'head': [('rot', (0, 1, 0), .34), ('rot', X, .10)],
         'clavicle.R': ('rot', D(0, 0, 1), -.10), 'upperarm01.R': ('to', D(-.34, -.80, .34), .2), 'lowerarm01.R': ('to', D(.10, .62, .78)), 'wrist.R': ('to', D(.15, .55, .82)),
         'clavicle.L': ('rot', D(0, 0, 1), .2), 'upperarm01.L': ('to', D(.10, .10, .99)), 'lowerarm01.L': ('to', D(-.12, .42, .90)), 'wrist.L': ('to', D(-.1, .2, .95)),
         'upperleg01.L': ('to', D(.02, -1, -.03)), 'lowerleg01.L': ('to', D(0, -1, -.05)),
         'upperleg01.R': ('to', D(-.10, -.86, .50)), 'lowerleg01.R': ('to', D(0, -1, -.14)), 'foot.R': ('to', D(-.05, -.30, .95))}
    s.update(A.grip('R', .75)); s.update(A.grip('L', .3)); return s


def pose_glory(D, Y):
    X = Y @ np.array([1., 0, 0])
    s = {'spine04': ('rot', D(0, 0, 1), .07), 'spine02': ('rot', (0, 1, 0), .12), 'spine01': ('rot', D(0, 0, 1), -.08), 'neck01': ('rot', X, .10), 'head': [('rot', (0, 1, 0), .30), ('rot', X, .12)],
         'clavicle.R': ('rot', D(0, 0, 1), -.30), 'upperarm01.R': ('to', D(-.28, .02, .95)), 'lowerarm01.R': ('to', D(.12, .10, .98)), 'wrist.R': ('to', D(.2, -.12, .95)),
         'clavicle.L': ('rot', D(0, 0, 1), -.05), 'upperarm01.L': ('to', D(.42, -.80, .22), 0), 'lowerarm01.L': ('to', D(-.62, .30, .72)), 'wrist.L': ('to', D(-.75, .1, .6)),
         'upperleg01.L': ('to', D(.03, -.99, .16)), 'lowerleg01.L': ('to', D(-.02, -1, -.24)), 'foot.L': ('to', D(.15, -.35, .92)),
         'upperleg01.R': ('to', D(-.02, -1, -.02))}
    s.update(A.grip('R', .4)); s.update(A.grip('L', .35)); return s


def swag(k, mat, pts, w, folds=4, z=.014, n=30, m=25, seed=0):
    """Pano solto em relevo: pregas de larguras desiguais que nascem juntas, abrem e morrem na barra ondulada. w = (início, fim)."""
    C = O.smooth(pts, n); P = []; g = np.random.RandomState(seed + int(abs(C[0][0]) * 997)); c = np.sort(g.uniform(.08, .92, folds)); a = g.uniform(.5, 1, folds); wd = g.uniform(.06, .12, folds); dr = g.uniform(-.16, .16, folds)
    for i in range(n + 1):
        t = i / n; d = unit(C[min(n, i + 1)] - C[max(0, i - 1)]); s = unit(np.cross(d, (0, 0, 1))); q = (w[0] * (1 - t) + w[1] * t) * (.35 + .65 * min(1, t * 5) ** .6); row = []
        for u in np.linspace(0, 1, m):
            f = sum(a[e] * math.exp(-((u - c[e] - dr[e] * t) / wd[e]) ** 2) for e in range(folds)); hem = -.018 * math.sin(u * 9 + seed) * max(0, t - .8) * 5
            row.append(C[i] + s * q * (u - .5) + d * hem + np.array([0, 0, z * f * (.55 + .45 * math.sin(PI * min(1, .25 + t))) + z * .9 * math.sin(PI * u) ** .6 - z * .5]))
        P.append(row)
    k.grid(mat, P, flip=True); k.grid(mat, np.array(P) - [0, 0, .004])


def relief_parts():
    """Painel "Honra e Glória coroando o Tempo" (0,80 x 1,20 m; centro x = 0, base y = 0): figuras em meio-relevo sobre fundo contínuo."""
    M = 'oak_carved'; m = A.Mesh(); D_ = .50; mk = {}; W_, H_ = .82, 1.22
    for who, yaw, px, x0, seed in (('h', 1.05, pose_honour, -.262, 3), ('g', -.62, pose_glory, .232, 8)):
        f, Q, D = lady(px, yaw, .765, .60, (0, 0), seed); top = Q[:, 0, 1].mean(); o = np.array([x0 - Q[:, 5, 0].mean(), .012, .060]); fz = lambda v: np.asarray(v) * [1, 1, D_] + o
        v, fc = tube_faces(Q); v, fc = A.reduce(v, fc, 8500); m.add(fz(v), fc)
        v, fc = bodice(f, top, who == 'h', seed); v, fc = A.reduce(v, fc, 5200); m.add(fz(v), fc)
        B = bare(f, Q); u, ix = np.unique(B, return_inverse=True); v, fc = A.reduce(f.v[u], ix.reshape(B.shape), 8000); m.add(fz(v), fc)
        h = A.Mesh(); bust(f, h, seed); v, fc = h.arrays(); v, fc = A.reduce(v, fc, 4500); m.add(fz(v), fc)
        w = f.v[np.unique(A.BODY), 1].max() * .60; ring = Q[:, int(np.argmin(abs(Q[0, :, 1] - w)))]; k = Kit()
        k.tube('x', ring[::4], .0065, 7, close=True, rs=.0065 + .0015 * np.sin(np.arange(len(ring[::4])) * 1.7)); m.kit(k); m.v[-1] = fz(m.v[-1])
        mk[who] = {n: f.bone(n) * [1, 1, D_] + o for n in ('shoulder01.L', 'shoulder01.R', 'wrist.L', 'wrist.R', 'upperleg01.L', 'upperleg01.R', 'lowerleg01.L', 'lowerleg01.R', 'foot.L', 'foot.R', 'head')}
        np.savez(os.path.join(os.environ.get('TITANIC_CACHE', '/tmp'), f'relief_{who}.npz'), **mk[who])
    v, f = m.arrays(); return {M: (v, f)}


def relief_set(k, M='oak_carved', dial=True):
    """Fundo, asas, panos soltos, pedestal com o relógio, globo, coroa de louros e ramo: o cenário das duas figuras."""
    mk = [dict(np.load(os.path.join(os.environ.get('TITANIC_CACHE', '/tmp'), f'relief_{w}.npz'))) for w in 'hg']; h, g = mk; W_, H_ = .82, 1.22
    P = []; r = np.random.RandomState(4)                                    # fundo levemente cinzelado, sobe nas bordas
    for i in range(29):
        P.append([(-W_ / 2 + W_ * i / 28, H_ * j / 42, .004 * math.sin(i * .9 + j * .35) * math.sin(j * .7 - i * .2) + r.uniform(-.0012, .0012)) for j in range(43)])
    k.grid(M, P)
    for s, a in ((-1, h), (1, g)):                                         # asas: uma atrás das costas, outra aberta acima do relógio
        sh = (a['shoulder01.L'] + a['shoulder01.R']) / 2; x = sh[0] - s * -.03
        wing(k, M, (x, .90, .022), (min(.385, max(-.385, x + s * .10)), 1.135, .030), (s * .375, .86, .020), (.055, .10, .20, .40 if s > 0 else .34), s, 3)
        wing(k, M, (x - s * .05, .93, .010), (x - s * .10, 1.13, .014), (s * .055, 1.10, .010), (.04, .07, .12, .17), -s * .9, 5)
    # pedestal, relógio
    cx, cy = -.012, .765
    for w, y0, y1, d in ((.215, 0, .045, .060), (.185, .045, .075, .052), (.215, .575, .60, .070), (.195, .555, .575, .060), (.235, .60, .618, .078)):
        k.box(M, cx, (y0 + y1) / 2, d / 2, w, y1 - y0, d, .006)
    k.raw(M, [(cx + sx * w, y, z) for y, w in ((.075, .060), (.40, .083), (.555, .088)) for sx, z in ((-1, 0), (-1, .046), (1, .046), (1, 0))], [(4 * i + j, 4 * i + j + 1, 4 * i + j + 5, 4 * i + j + 4) for i in range(2) for j in range(3)])
    with k.at(T(cx, .47, .046)):
        for s in (-1, 1):
            for t in np.linspace(.05, 1, 7):
                with k.at(T(s * .062 * t, -.045 * math.sqrt(max(0, 1 - t * t)) + .012, 0), R('z', s * (-1.9 + 1.1 * t)), R('x', .25)):
                    O.leaf(k, M, .034, .020, 0, .3, .4, .3, 5, 2)
        O.drop(k, M, .15, .020, 2, .6)
    with k.at(T(cx, cy, .030), R('x', PI / 2)):
        k.lathe(M, [(.180, -.03), (.180, .012), (.174, .022), (.168, .024), (.162, .034), (.150, .042), (.140, .040), (.136, .030), (.133, .030)], 72)
        k.lathe('brass', [(.134, .028), (.134, .040), (.128, .043), (.124, .038), (.1235, .030)], 72)
    if dial:
        n = 64; A_ = np.linspace(0, TAU, n, endpoint=False); q = .1245
        k.raw('dial', [(cx + math.cos(a) * q, cy + math.sin(a) * q, .062) for a in A_], [tuple(range(n))], [[(.5 + .5 * math.cos(a), .5 + .5 * math.sin(a)) for a in A_]])
        for a, l, w in ((math.radians(90 - 11 * 30 - 20), .058, .008), (math.radians(90 - 240), .088, .006)):          # 11h40
            d = np.array([math.cos(a), math.sin(a), 0]); u = np.array([-d[1], d[0], 0]); c = np.array([cx, cy, .066])
            k.raw('bakelite', [c - d * .014 - u * w * .5, c - d * .014 + u * w * .5, c + d * l * .6 + u * w, c + d * l, c + d * l * .6 - u * w], [(0, 4, 3, 2, 1)])
        with k.at(T(cx, cy, .066), R('x', PI / 2)):
            k.lathe('brass', [(.010, 0), (.009, .005), (.0005, .007)], 16)
    # ramo de palma acima do relógio
    for s in (-1, 1):
        C = O.smooth([(cx + s * .01, .955, .020), (cx + s * .035, 1.03, .030), (cx + s * .02, 1.13, .026)], 16); k.tube(M, C, .004, 6)
        for i in range(2, 16):
            d = C[min(16, i + 1)] - C[i - 1]
            for q in (-1, 1):
                with k.at(T(*C[i]), O.frame(d), R('z', q * .75), R('x', .15)):
                    O.leaf(k, M, .055 * (1 - .03 * i), .014, 0, .3, .2, .3, 5, 1)
    # globo sob o pé da Honra, coroa de louros ao pé do pedestal, chão rochoso
    GX, GZ = -.158, .118; k.sphere(M, GX, .078, GZ, .058, 28, 18, ez=.62)
    for a in (.5, -.6):
        k.tube(M, [(GX + math.cos(t) * .0585 * math.cos(a), .078 + math.sin(t) * .0585, GZ + .0365 * math.cos(t) * math.sin(a) + .001) for t in np.linspace(0, TAU, 40)[:-1]], .0022, 5, close=True)
    for i in range(46):
        a = TAU * i / 46; c = np.array([.088 + .044 * math.cos(a), .118 + .078 * math.sin(a), .118 - .05 * math.sin(a)]); d = np.array([-math.sin(a) * .046, math.cos(a) * .082, 0])
        for q in (-1, 0, 1):
            with k.at(T(*c), O.frame(d), R('z', q * .55), R('x', .3 - .1 * abs(q))):
                O.leaf(k, M, .034, .013, 0, .4, .3, .35, 4, 1)
    B = []
    for i in range(41):
        x = -W_ / 2 + W_ * i / 40; hy = .022 + .008 * math.sin(i * .8) + .005 * math.sin(i * 2.1)
        B.append([(x, 0, .13), (x, hy * .6, .128), (x, hy, .10 + .01 * math.sin(i * 1.3)), (x, hy * 1.15, .05), (x, hy, 0)])
    k.grid(M, B)
    for a, q, x in ((h, 'shoulder01.L', -.01), (g, 'shoulder01.L', .0), (g, 'shoulder01.R', .0)):        # alças do quíton presas no ombro
        p = a[q]; c = (a['shoulder01.L'] + a['shoulder01.R']) / 2; e = p - c
        swag(k, M, [(c[0] + e[0] * .62 + x, p[1] - .125, p[2] + .058), (c[0] + e[0] * .72 + x, p[1] - .055, p[2] + .052), (c[0] + e[0] * .82 + x, p[1] + .012, p[2] + .030), (c[0] + e[0] * .84 + x, p[1] + .026, p[2] - .004)], (.075, .030), 3, .007, 14, 13)
    # panos soltos: manto da Honra sobre o joelho, manto da Glória do quadril ao pedestal
    hp, kn = h['upperleg01.R'], h['lowerleg01.R']
    swag(k, M, [(hp[0] - .10, hp[1] + .045, .125), (hp[0] + .02, hp[1] - .06, .150), (kn[0] + .05, kn[1] + .05, .145), (kn[0] + .055, kn[1] - .12, .110)], (.10, .13), 4, .016)
    swag(k, M, [(hp[0] - .12, hp[1] + .03, .120), (hp[0] - .03, hp[1] + .055, .140), (hp[0] + .075, hp[1] + .035, .125)], (.05, .06), 3, .012)
    gp = (g['upperleg01.L'] + g['upperleg01.R']) / 2
    swag(k, M, [(gp[0] + .13, gp[1] + .015, .110), (gp[0] + .02, gp[1] + .005, .150), (gp[0] - .09, gp[1] + .05, .130), (gp[0] - .135, gp[1] + .02, .095)], (.075, .055), 4, .015)
    swag(k, M, [(gp[0] - .115, gp[1] + .05, .110), (gp[0] - .150, gp[1] - .12, .095), (gp[0] - .125, gp[1] - .33, .080), (gp[0] - .06, gp[1] - .52, .060)], (.045, .085), 3, .018)


def uvplan(k, mats=('oak_carved',)):
    """Projeção única no plano XY: o veio corre inteiro por baixo do entalhe, como numa tábua."""
    for m in mats:
        G = k.g.get(m)
        if G:
            v = np.concatenate(G['v']); G['uv'] = [[(float(v[i][0]), float(v[i][1])) for i in f] for f in G['f']]


def relief(K):
    honour_glory(K)


def honour_glory(K):
    """Painel no plano z = 0, centro x = 0, base y = 0, frente +z."""
    k = Kit(); q = Kit(); relief_set(q); k = A.slim(q, {'oak_carved': 21000}); p = cached('relief', relief_parts); k.raw('oak_carved', *A.reduce(*p['oak_carved'], 41000)); uvplan(k)
    for m, G in k.g.items():
        K.raw(m, np.concatenate(G['v']), G['f'], G['uv'])
