"""Kit de modelagem do lab Titanic (roda no Blender/bpy 5.3, fora do site).

Eixos do construtor = eixos do three.js: x para bombordo, y para cima, z para a proa.
A conversão para o Blender (Z para cima) acontece só em Kit.objects().
"""
import math
import numpy as np

TAU = math.pi * 2
# folha de molduras entalhadas (tex/trim): faixas em metros, de cima para baixo; o desenho se repete a cada 0,5 m
TRIM = {'laurel': (.004, .060), 'egg': (.066, .106), 'acanthus': (.112, .182), 'bead': (.188, .202), 'dentil': (.208, .238), 'key': (.244, .280), 'leaf': (.286, .312),
        'rope': (.318, .334), 'rinceau': (.342, .452), 'reed': (.460, .490)}


def T(x=0, y=0, z=0):
    m = np.eye(4)
    m[:3, 3] = (x, y, z)
    return m


def R(ax, a):
    c, s = math.cos(a), math.sin(a)
    m = np.eye(4)
    i, j = {'x': (1, 2), 'y': (2, 0), 'z': (0, 1)}[ax]
    m[i, i] = c; m[j, j] = c; m[i, j] = -s; m[j, i] = s
    return m


def S(x, y=None, z=None):
    m = np.eye(4)
    m[0, 0] = x; m[1, 1] = x if y is None else y; m[2, 2] = x if z is None else z
    return m


WOOD = ('oak', 'mahogany', 'walnut', 'sycamore', 'teak', 'pine', 'satinwood', 'rosewood')


def wooden(mat):
    return mat.startswith(WOOD) and not mat.endswith('_trim')


def jitter(*p):
    """Deslocamento do veio por peça: tábuas vizinhas nunca repetem o mesmo desenho."""
    h = math.sin(sum(float(v) * k for v, k in zip(p, (127.1, 311.7, 74.7, 53.3)))) * 43758.5453
    return (h - math.floor(h)) * 1.6, (h * 7.31 - math.floor(h * 7.31)) * 1.6


class Kit:
    def __init__(self):
        self.g = {}
        self.stack = [np.eye(4)]
        self.col = []
        self.protos = {}
        self.inst = []

    # ---- transformações ----
    def at(self, *ms):
        kit = self
        m = np.eye(4)
        for k in ms:
            m = m @ k

        class Ctx:
            def __enter__(self):
                kit.stack.append(kit.stack[-1] @ m)

            def __exit__(self, *a):
                kit.stack.pop()
        return Ctx()

    @property
    def m(self):
        return self.stack[-1]

    def raw(self, mat, verts, faces, uvs=None):
        """verts Nx3 locais; faces lista de tuplas; uvs por canto (lista de listas) ou None = projeção em metros."""
        v = np.asarray(verts, float).reshape(-1, 3)
        w = v @ self.m[:3, :3].T + self.m[:3, 3]
        flip = np.linalg.det(self.m[:3, :3]) < 0
        G = self.g.setdefault(mat, {'v': [], 'f': [], 'uv': [], 'n': 0})
        o = G['n']
        G['v'].append(w)
        G['n'] += len(v)
        if uvs is None:
            uvs = []
            for f in faces:
                p = v[list(f)]
                n = np.cross(p[1] - p[0], p[-1] - p[0])
                if len(f) > 3 and abs(n).sum() < 1e-12:
                    n = np.cross(p[2] - p[1], p[-1] - p[1])
                a = abs(n)
                if a[1] >= a[0] and a[1] >= a[2]:
                    uvs.append(p[:, [0, 2]])
                elif a[0] >= a[2]:
                    uvs.append(p[:, [2, 1]])
                else:
                    uvs.append(p[:, [0, 1]])
        for f, u in zip(faces, uvs):
            f = [o + i for i in f]
            u = [(float(q[0]), float(q[1])) for q in u]
            if flip:
                f.reverse(); u.reverse()
            G['f'].append(f)
            G['uv'].append(u)

    # ---- primitivas ----
    def box(self, mat, x, y, z, w, h, d, r=0.0, col=False, faces='xXyYzZ'):
        """Caixa centrada em (x, y, z); r = chanfro."""
        a, b, c = w / 2, h / 2, d / 2
        if col:
            self.colbox(x, y, z, w, h, d)
        grain = None
        if wooden(mat):                                                    # veio ao longo da peça
            L = int(np.argmax((w, h * 1.4, d))); o = jitter(x, y, z)

            def grain(P):
                n = np.cross(P[1] - P[0], P[2] - P[0]); q = int(np.argmax(abs(n)))
                ax = [i for i in range(3) if i != q]; k = L if L in ax else (1 if 1 in ax else ax[1]); j = next(i for i in ax if i != k)
                return P[:, [j, k]] + o
        if r <= 0:
            v = [(x + i * a, y + j * b, z + k * c) for i in (-1, 1) for j in (-1, 1) for k in (-1, 1)]
            F = {'x': (0, 1, 3, 2), 'X': (4, 6, 7, 5), 'y': (0, 4, 5, 1), 'Y': (2, 3, 7, 6), 'z': (0, 2, 6, 4), 'Z': (1, 5, 7, 3)}
            V = np.array(v); fs = [F[k] for k in faces]
            self.raw(mat, v, fs, [grain(V[list(f)]) for f in fs] if grain else None)
            return
        r = min(r, a * .98, b * .98, c * .98)
        v = []
        idx = {}
        for i in (-1, 1):
            for j in (-1, 1):
                for k in (-1, 1):
                    for ax in range(3):
                        p = [i * (a - r), j * (b - r), k * (c - r)]
                        p[ax] = (i * a, j * b, k * c)[ax]
                        idx[(i, j, k, ax)] = len(v)
                        v.append((x + p[0], y + p[1], z + p[2]))
        q = []
        q += [tuple(idx[(-1, j, k, 0)] for j, k in ((-1, -1), (-1, 1), (1, 1), (1, -1)))]
        q += [tuple(idx[(1, j, k, 0)] for j, k in ((-1, -1), (1, -1), (1, 1), (-1, 1)))]
        q += [tuple(idx[(i, -1, k, 1)] for i, k in ((-1, -1), (1, -1), (1, 1), (-1, 1)))]
        q += [tuple(idx[(i, 1, k, 1)] for i, k in ((-1, -1), (-1, 1), (1, 1), (1, -1)))]
        q += [tuple(idx[(i, j, -1, 2)] for i, j in ((-1, -1), (-1, 1), (1, 1), (1, -1)))]
        q += [tuple(idx[(i, j, 1, 2)] for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1)))]
        V = np.array(v)
        C = np.array([x, y, z])

        def out(f):
            p = V[list(f)]
            n = np.cross(p[1] - p[0], p[2] - p[0])
            return f if np.dot(n, p.mean(0) - C) > 0 else tuple(reversed(f))
        for i in (-1, 1):
            for j in (-1, 1):
                q.append(out((idx[(i, j, -1, 0)], idx[(i, j, 1, 0)], idx[(i, j, 1, 1)], idx[(i, j, -1, 1)])))
                q.append(out((idx[(-1, i, j, 1)], idx[(1, i, j, 1)], idx[(1, i, j, 2)], idx[(-1, i, j, 2)])))
                q.append(out((idx[(i, -1, j, 0)], idx[(i, 1, j, 0)], idx[(i, 1, j, 2)], idx[(i, -1, j, 2)])))
                for k in (-1, 1):
                    q.append(out((idx[(i, j, k, 0)], idx[(i, j, k, 1)], idx[(i, j, k, 2)])))
        self.raw(mat, v, q, [grain(V[list(f)]) for f in q] if grain else None)

    def lathe(self, mat, prof, seg=16, x=0, y=0, z=0, arc=TAU, flute=0, fdepth=0.0, ex=1, ez=1, caps=False):
        """Revolução em torno de Y. prof = [(raio, altura)...] de baixo para cima."""
        close = abs(arc - TAU) < 1e-6
        n = seg if close else seg + 1
        v, f, uv = [], [], []
        ln = [0]
        for i in range(1, len(prof)):
            ln.append(ln[-1] + math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]))
        rm = max(p[0] for p in prof)
        for (r, h) in prof:
            for k in range(n):
                a = arc * k / seg
                rr = r * (1 - fdepth * abs(math.sin(a * flute / 2))) if flute else r
                v.append((x + math.cos(a) * rr * ex, y + h, z + math.sin(a) * rr * ez))
        for i in range(len(prof) - 1):
            for k in range(seg):
                a, b = i * n + k, i * n + (k + 1) % n
                c, d = b + n, a + n
                f.append((a, d, c, b))
                u0, u1 = arc * k / seg * rm, arc * (k + 1) / seg * rm
                uv.append(((u0, ln[i]), (u0, ln[i + 1]), (u1, ln[i + 1]), (u1, ln[i])))
        if caps and close:
            f.append(tuple(range(n)))
            uv.append([(v[i][0] - x, v[i][2] - z) for i in range(n)])
            o = (len(prof) - 1) * n
            f.append(tuple(o + i for i in reversed(range(n))))
            uv.append([(v[o + i][0] - x, v[o + i][2] - z) for i in reversed(range(n))])
        self.raw(mat, v, f, uv)

    def cyl(self, mat, x, y, z, r, h, seg=16, r2=None, caps=True, ex=1, ez=1):
        r2 = r if r2 is None else r2
        self.lathe(mat, [(r, 0), (r2, h)], seg, x, y, z, caps=caps, ex=ex, ez=ez)

    def sphere(self, mat, x, y, z, r, seg=12, rings=8, sy=1, a0=-90, a1=90, ex=1, ez=1):
        p = [(max(1e-4, r * math.cos(t)), r * sy * math.sin(t)) for t in np.radians(np.linspace(a0, a1, rings + 1))]
        self.lathe(mat, p, seg, x, y, z, ex=ex, ez=ez)

    def tube(self, mat, pts, r, seg=8, close=False, caps=True, rs=None):
        """Tubo ao longo de uma polilinha (referencial de transporte paralelo)."""
        P = np.asarray(pts, float)
        n = len(P)
        tg = np.zeros_like(P)
        for i in range(n):
            a = P[(i - 1) % n] if close or i > 0 else P[i]
            b = P[(i + 1) % n] if close or i < n - 1 else P[i]
            d = b - a
            tg[i] = d / (np.linalg.norm(d) + 1e-12)
        up = np.array([0, 1, 0.]) if abs(tg[0][1]) < .9 else np.array([1., 0, 0])
        nn = np.cross(tg[0], up); nn /= np.linalg.norm(nn)
        v = []
        L = [0]
        for i in range(n):
            if i:
                nn = nn - tg[i] * np.dot(nn, tg[i])
                nn /= np.linalg.norm(nn) + 1e-12
                L.append(L[-1] + np.linalg.norm(P[i] - P[i - 1]))
            bb = np.cross(tg[i], nn)
            rr = rs[i] if rs is not None else r
            for k in range(seg):
                a = TAU * k / seg
                v.append(P[i] + (nn * math.cos(a) + bb * math.sin(a)) * rr)
        f, uv = [], []
        for i in range(n if close else n - 1):
            j = (i + 1) % n
            l0, l1 = L[i], L[j] if j else L[i] + np.linalg.norm(P[0] - P[i])
            for k in range(seg):
                k2 = (k + 1) % seg
                f.append((i * seg + k, i * seg + k2, j * seg + k2, j * seg + k))
                u0, u1 = TAU * r * k / seg, TAU * r * (k + 1) / seg
                uv.append(((u0, l0), (u1, l0), (u1, l1), (u0, l1)))
        if caps and not close:
            f.append(tuple(reversed(range(seg)))); uv.append([(0, 0)] * seg)
            f.append(tuple((n - 1) * seg + k for k in range(seg))); uv.append([(0, 0)] * seg)
        self.raw(mat, v, f, uv)

    def rod(self, mat, a, b, r, seg=6, caps=False):
        self.tube(mat, [a, b], r, seg, caps=caps)

    def quad(self, mat, a, b, c, d, uv=None):
        self.raw(mat, [a, b, c, d], [(0, 1, 2, 3)], [uv] if uv else None)

    def poly(self, mat, pts, uv=None):
        self.raw(mat, pts, [tuple(range(len(pts)))], [uv] if uv else None)

    def rings(self, mat, rings, close=True, fill=False, fillmat=None, mats=None):
        """Liga anéis de mesmo tamanho (cada anel é lista de pontos). Ordem anti-horária vista de fora."""
        n = len(rings[0])
        v = [p for r in rings for p in r]
        f = []
        for i in range(len(rings) - 1):
            for k in range(n if close else n - 1):
                k2 = (k + 1) % n
                f.append((i * n + k, i * n + k2, (i + 1) * n + k2, (i + 1) * n + k))
        self.raw(mat, v, f)
        if fill:
            self.raw(fillmat or mat, rings[-1], [tuple(range(n))])

    def sweep(self, mat, path, prof, close=False, up=(0, 1, 0)):
        """Extrusão de um perfil (u = lateral para fora, v = altura) por um caminho horizontal com esquadria."""
        P = np.asarray(path, float)
        n = len(P)
        U = np.asarray(up, float)
        v, uv = [], []
        L = [0]
        for i in range(1, n):
            L.append(L[-1] + np.linalg.norm(P[i] - P[i - 1]))
        for i in range(n):
            d0 = P[i] - P[i - 1] if (i > 0 or close) else P[i + 1] - P[i]
            d1 = P[(i + 1) % n] - P[i] if (i < n - 1 or close) else P[i] - P[i - 1]
            a = np.cross(d0 / np.linalg.norm(d0), U); a /= np.linalg.norm(a)
            b = np.cross(d1 / np.linalg.norm(d1), U); b /= np.linalg.norm(b)
            k = a + b
            k = k / max(1e-6, np.dot(k, a))
            for (pu, pv) in prof:
                v.append(P[i] + k * pu + U * pv)
        m = len(prof)
        pl = [0]
        for i in range(1, m):
            pl.append(pl[-1] + math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]))
        dv = prof[-1][1] - prof[0][1]; ar = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(prof, list(prof[1:]) + [prof[0]]))
        out = dv > 0 if abs(dv) > .3 * max(1e-9, max(q[1] for q in prof) - min(q[1] for q in prof)) else ar > 0      # a face visível olha para +u
        f = []
        for i in range(n if close else n - 1):
            j = (i + 1) % n
            l0, l1 = L[i], L[j] if j else L[i] + float(np.linalg.norm(P[0] - P[i]))
            for k in range(m - 1):
                q = (i * m + k, i * m + k + 1, j * m + k + 1, j * m + k); w = ((pl[k], l0), (pl[k + 1], l0), (pl[k + 1], l1), (pl[k], l1))        # v ao longo da moldura: é a direção do veio
                f.append(q[::-1] if out else q); uv.append(w[::-1] if out else w)
        self.raw(mat, v, f, uv)

    def band(self, mat, path, a, b, row, close=False, up=(0, 1, 0)):
        """Faixa entalhada (folha trim): a, b = (recuo, altura) das duas bordas do perfil; row = faixa de TRIM, em metros."""
        n0 = self.g.get(mat, {'uv': []}); k = len(n0['uv']); self.sweep(mat, path, [a, b], close, up)
        G = self.g[mat]; h = math.hypot(b[0] - a[0], b[1] - a[1]); r = (row[1] - row[0]) / h
        G['uv'][k:] = [[(q[1] * r, -(row[1] - (row[1] - row[0]) * (q[0] / h if a[1] < b[1] else 1 - q[0] / h))) for q in f] for f in G['uv'][k:]]

    def grid(self, mat, P, uv=None, flip=False):
        """Malha de uma matriz [i][j] de pontos."""
        P = np.asarray(P, float)
        a, b = P.shape[:2]
        f, u = [], []
        for i in range(a - 1):
            for j in range(b - 1):
                q = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)]
                if flip:
                    q.reverse()
                f.append(tuple(x * b + y for x, y in q))
                if uv is not None:
                    u.append([uv[x][y] for x, y in q])
        self.raw(mat, P.reshape(-1, 3), f, u if uv is not None else None)

    # ---- marcenaria (plano XY, frente para +Z) ----
    def panel(self, mat, x, y, w, h, prof=((0, 0), (.0, .02), (.03, .02), (.045, .006), (.09, .006), (.115, .016)), fillmat=None, z=0, fill=True):
        """Painel almofadado: prof = [(recuo da borda, relevo)...]."""
        rr = []
        for (i, d) in prof:
            i = min(i, w / 2 - .002, h / 2 - .002)
            rr.append([(x + i, y + i, z + d), (x + w - i, y + i, z + d), (x + w - i, y + h - i, z + d), (x + i, y + h - i, z + d)])
        fm = fillmat or mat
        if not wooden(mat):
            self.rings(mat, rr, fill=fill, fillmat=fillmat); return
        P = np.array(rr); a, b = jitter(x, y, w, *self.m[:1, 3]); V, F, U = [], [], []
        for i in range(len(P) - 1):                                        # moldura com veio ao longo de cada régua
            for k in range(4):
                j = (k + 1) % 4; q = [P[i, k], P[i, j], P[i + 1, j], P[i + 1, k]]; ax = 0 if k % 2 == 0 else 1
                F.append(tuple(len(V) + t for t in range(4))); V += q; U.append([(c[1 - ax] + c[2] + a * (k + 1), c[ax] + b) for c in q])
        self.raw(mat, V, F, U)
        if fill:
            self.raw(fm, P[-1], [(0, 1, 2, 3)], [[(c[0] + a, c[1] + b) for c in P[-1]]] if wooden(fm) else None)

    @staticmethod
    def arch(w, h, seg=12, rise=None):
        """Contorno de arco pleno (ou abatido, com flecha = rise): função do recuo."""
        rise = w / 2 if rise is None else rise

        def fn(i):
            a = w / 2 - i
            b = rise - i * (rise / (w / 2)) if rise < w / 2 else rise - i
            b = max(b, .001)
            pts = [(-a, i), (a, i)]
            for k in range(seg + 1):
                t = math.pi * k / seg
                pts.append((a * math.cos(t), h - rise + b * math.sin(t)))
            return pts
        return fn

    def framed(self, mat, fn, prof, x=0, y=0, z=0, fill=True, fillmat=None):
        rr = [[(x + p[0], y + p[1], z + d) for p in fn(i)] for (i, d) in prof]
        self.rings(mat, rr, fill=fill, fillmat=fillmat)

    # ---- colisão e instâncias ----
    def colbox(self, x, y, z, w, h, d):
        a, b, c = w / 2, h / 2, d / 2
        v = np.array([(x + i * a, y + j * b, z + k * c) for i in (-1, 1) for j in (-1, 1) for k in (-1, 1)])
        w_ = v @ self.m[:3, :3].T + self.m[:3, 3]
        self.col.append(([*map(tuple, w_)], [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]))

    def colquad(self, a, b, c, d):
        v = np.array([a, b, c, d], float)
        w_ = v @ self.m[:3, :3].T + self.m[:3, 3]
        self.col.append(([*map(tuple, w_)], [(0, 1, 2, 3)]))

    def proto(self, name, build, col=None):
        """Registra um protótipo: build(kit) modela na origem. col = (w, h, d) da caixa de colisão."""
        if name not in self.protos:
            k = Kit()
            build(k)
            self.protos[name] = (k, col)

    def put(self, name, *ms):
        m = self.m
        for k in ms:
            m = m @ k
        self.inst.append((name, m.copy()))
        c = self.protos[name][1]
        if c:
            self.stack.append(m)
            self.colbox(0, c[1] / 2, 0, *c)
            self.stack.pop()

    def tris(self):
        return sum(len(f) - 2 for G in self.g.values() for f in G['f'])


# ---------------------------------------------------------------- Blender

def b3(v):
    v = np.asarray(v)
    return np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1)


def bmat(m):
    from mathutils import Matrix
    C = np.array([[1, 0, 0, 0], [0, 0, -1, 0], [0, 1, 0, 0], [0, 0, 0, 1.]])
    return Matrix((C @ m @ np.linalg.inv(C)).tolist())


def mesh_from(name, G, mat, angle=35):
    import bpy
    v = b3(np.concatenate(G['v']))
    me = bpy.data.meshes.new(name)
    me.from_pydata(v.tolist(), [], G['f'])
    uv = me.uv_layers.new(name='UVMap')
    flat = np.array([c for f in G['uv'] for c in f], np.float32).ravel()
    uv.data.foreach_set('uv', flat)
    me.materials.append(mat)
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    me.validate(clean_customdata=False)
    me.set_sharp_from_angle(angle=math.radians(angle))
    me.update()
    return me


def reset():
    import bpy
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.device = 'CPU'
    s.view_settings.view_transform = 'Standard'
    return s


def link(o, coll=None):
    import bpy
    (coll or bpy.context.scene.collection).objects.link(o)
    return o
