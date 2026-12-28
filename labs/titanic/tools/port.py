"""Southampton em 10 de abril de 1912 e o RMS Carpathia: port.glb e port-points.json.

Cais: cais 44 da White Star Dock (aberta em 1911, com o nome Ocean Dock só depois de 1922). O Titanic atracou de popa para o fundo da doca,
com bombordo para o cais; por isso a terra fica em +x. Face do cais em x = 0, topo a 4,2 m, z = 0 no meio do navio, proa em +z.
Grupos (prefixo do nó): quay, gang (passarelas e espias, somem na partida), tugs, oceanic, newyork, carpathia.
Medidas: Carpathia 170,1 × 19,7 m; Oceanic 214,6 × 20,8 m; New York 170,7 × 19,2 m; rebocadores da Red Funnel ~ 34,7 m.
uso: python port.py <pasta> [--ao amostras]"""
import math, os, sys, json, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import bpy
from kit import *
from fitkit import FKit, PAINT, GLASS, GLB, paint, glow, corner_normals
from fitbake import merged, clean, split, group, to_mesh, verts, faces, everyone, ao, shaded
import bakekit, mats, town, calls, fittings as F, hull as H

PI = math.pi; OUT = sys.argv[1]; SPP = int(sys.argv[sys.argv.index('--ao') + 1]) if '--ao' in sys.argv else 0
PAINT.update(h_black=(0x14161a, .42, 0), h_red=(0x74281f, .7, 0), h_white=(0xe9e5da, .5, 0), cunard=(0xb23a24, .5, 0), band=(0x0e0e10, .6, 0), buffc=(0xc58b48, .55, 0), rail_s=(0x9aa0a4, .35, 1), ballast=(0x57524a, .95, 0), sleeper=(0x4a3a2a, .95, 0),
             lswr_b=(0x6b3524, .35, 0), lswr_t=(0xd99a6c, .4, 0), lswr_g=(0x3f5a34, .38, 0), corr=(0x8f9691, .7, 0), sign=(0x24323e, .6, 0), setts=(0x77706a, .92, 0), crate=(0x9a7449, .85, 0), trunk_l=(0x5a3a22, .6, 0), trunk_k=(0x20201f, .6, 0), canvas_b=(0x857a5c, .95, 0), brass_b=(0xa8823e, .42, 0),
             plank=(0xb39468, .85, 0), hull_f=(0x15171a, .5, 0), pot=(0xa85f41, .85, 0), sash=(0xcfcab8, .6, 0), blind=(0xcfc3a0, .95, 0), bark=(0x5a4d41, .95, 0), tugred=(0xb8301f, .5, 0), town=(0x8a6a5a, .95, 0), slate=(0x565c63, .8, 0))
GLASS.update(port_warm=(0xffc070, 2.4), q_pane=(0, 0))
rnd = random.Random(44); reset()
G_ = {}                                                                       # nome do grupo → FKit
class TKit(FKit):
    """Cabos e guardas finos (raio até 6,2 cm) saem em malha própria, só com o eixo e o raio (alfa do vértice): o shader dá a grossura e nunca os deixa mais finos que o pixel."""

    def __init__(self):
        super().__init__(); self.thin = {}

    def tube(self, mat, pts, r, seg=8, close=False, caps=True, rs=None):
        i = len(self.prims); super().tube(mat, pts, r, seg, close, caps, rs)
        if rs is None and r <= .062 and mat in PAINT:
            self.thin.update({k: r for k in range(i, len(self.prims))})


KIT = lambda n: G_.setdefault(n, TKit())
pts = dict(gangways=[], zones=[], windows=[], shots=[])
R3 = lambda v: [round(float(x), 2) for x in v]


# ================================================================ navios de apoio
class Ship:
    """Casco com as linhas de hull.py reescaladas. z: proa em +; y = 0 na linha d'água."""

    def __init__(self, K, L, B, draft, free, sheer=(2.4, 1.4)):
        self.K, self.L, self.B, self.d, self.f, self.sh = K, L, B, draft, free, sheer

    def sheer(self, z):
        t = z / (self.L / 2); return self.sh[0] * max(0, t) ** 2.2 + self.sh[1] * max(0, -t) ** 2.4

    def h(self, y):
        return (y + self.d) * H.T0 / self.d if y < 0 else H.T0 + y * 11.2 / (self.f + max(self.sh))

    def half(self, z, y):
        return H.half((self.L / 2 - z) / self.L * H.L, self.h(y)) * self.B / 28.19

    def P(self, z, y, side=1, off=0.):
        p = np.array([side * self.half(z, y), y, z])
        return p + self.n(z, y, side) * off if off else p

    def n(self, z, y, side=1):
        d = .3; a = self.P(z + d, y, side) - self.P(z - d, y, side); b = self.P(z, y + d, side) - self.P(z, y - d, side); n = np.cross(a, b); n /= np.linalg.norm(n) + 1e-9
        return n if n[0] * side > 0 else -n

    def ends(self, y):
        """z da popa e da proa na altura y."""
        h = self.h(y); return self.L / 2 - H.sternline(h) / H.L * self.L, self.L / 2 - H.stem(h) / H.L * self.L

    def skin(self, mat, lo, hi, nj, n=90, off=0.):
        for side in (1, -1):
            g, uv = [], []
            for i in range(n + 1):
                t = i / n; t = t + .06 * math.sin(2 * TAU * t) / TAU; r, u = [], []
                for j in range(nj + 1):
                    z0 = self.L * (t - .5); y = lo(z0) + (hi(z0) - lo(z0)) * j / nj; a, b = self.ends(y); z = a + (b - a) * t; r.append(self.P(z, y, side) + [side * off, 0, 0]); u.append((z, y - self.sheer(z) * max(0, y) / self.f))
                g.append(r); uv.append(u)
            self.K.grid(mat, g, uv, flip=side > 0)

    def hull(self, boot=.6, white=None):
        top = lambda z: self.f + self.sheer(z)
        self.skin('hull_r', lambda z: -self.d, lambda z: boot, 7); self.skin('hull_b', lambda z: boot, (lambda z: top(z) - white) if white else top, 7)
        if white:
            self.skin('hull_w', lambda z: top(z) - white, top, 2)
        self.skin('rail_w', lambda z: boot - .06, lambda z: boot + .06, 1, 60, .015)
        z0, z1 = self.ends(self.f)
        self.K.grid('c_deck', [[(s * (self.half(z, top(z)) - .05), top(z) - 1.0, z) for s in (-1, 0, 1)] for z in np.linspace(z0 + .3, z1 - .3, 60)], flip=False)
        for s in (-1, 1):
            zs = np.linspace(z0 + .2, z1 - .1, 70); self.K.tube('white_s', [self.P(z, top(z), s) + [0, .05, 0] for z in zs], .09, 6)

    def ports(self, y, z0, z1, step, r=.17, lit=.5, jit=.25):
        K = self.K; z = z0; seg = [(math.cos(TAU * k / 10), math.sin(TAU * k / 10)) for k in range(10)]
        while z < z1:
            yy = y + self.sheer(z) * y / self.f
            for side in (1, -1):
                if self.half(z, yy) < .6:
                    continue
                n = self.n(z, yy, side); u = np.cross([0, 1, 0], n); u /= np.linalg.norm(u); v = np.cross(n, u); c = self.P(z, yy, side); g = 'port_warm' if rnd.random() < lit else 'port_dark'; q = lambda k, d: [c + (u * x + v * w) * r * k + n * d for x, w in seg]
                with K.hi():
                    K.rings('port_rim', [q(1.35, -.01), q(1.28, .03), q(1, .02)]); K.poly(g, q(1, .015))
                with K.lo():
                    K.poly(g, q(1.1, .02)[::2])
            z += step * (1 + (rnd.random() - .5) * jit)

    def house(self, z0, z1, hw, y0, h, step=2.3, lit=.5, deck=.8, rail=True, round_=0., win=(.55, .8), mat='white_s', posts=False):
        """Casaria com janelas, teto de convés com beiral, colunas e balaustrada."""
        K = self.K; L = z1 - z0; zc = (z0 + z1) / 2
        n = 19; arc = [(math.sin(a) * hw, z1 - round_ + math.cos(a) * round_) for a in np.linspace(PI / 2, -PI / 2, n)] if round_ else [(hw, z1), (-hw, z1)]
        pl = [(hw, z0), *arc, (-hw, z0)]; K.rings(mat, [[(x, y, z) for x, z in pl] for y in (y0, y0 + h)])
        d = lambda e: [(hw + e, z0 - e), *[(x * (hw + e) / hw, z + (e if round_ == 0 else e * max(0, (z - z1 + round_) / round_))) for x, z in arc], (-hw - e, z0 - e)]
        K.poly('c_deck', [(x, y0 + h + .1, z) for x, z in d(deck)][::1]); K.rings('white_s', [[(x, y, z) for x, z in d(deck)] for y in (y0 + h - .02, y0 + h + .1)]); K.poly('white_s', [(x, y0 + h - .02, z) for x, z in d(deck)][::-1])
        for s in (-1, 1):
            z = z0 + step * .7; k = 0
            while z < z1 - round_ - .5:
                k += 1
                if k % 7 == 4:
                    K.box('door', s * (hw + .02), y0 + 1.0, z, .06, 1.95, .75, 0)
                    with K.hi():
                        K.box('brass', s * (hw + .06), y0 + 1.0, z + .28, .04, .16, .04)
                else:
                    g = 'win_lit' if rnd.random() < lit else 'win_dim'
                    with K.hi():
                        K.box('white_s', s * (hw + .02), y0 + h * .58, z, .06, win[1] + .14, win[0] + .14)
                    K.box(g, s * (hw + .035), y0 + h * .58, z, .05, win[1], win[0], faces='xX')
                z += step
            if posts:
                for z in np.arange(z0, z1, 3.05):
                    K.box('white_s', s * (hw + deck - .08), y0 + h / 2, z, .09, h, .09)
        if round_:
            for i in range(2, n - 2, 2):                                     # uma vidraça por trecho da curva, no plano dele
                (xa, za), (xb, zb) = arc[i], arc[i + 1]; (xc, zc_), (xd, zd) = arc[i - 1], arc[i]
                for (p, q), (u, v) in (((xc, zc_), (xd, zd)), ((xa, za), (xb, zb))):
                    w = math.hypot(u - p, v - q)
                    if w > .24:
                        with K.at(T((p + u) / 2, y0 + h * .6, (q + v) / 2), R('y', math.atan2(q - v, p - u) * -1)):
                            K.box('win_dim', 0, 0, .02, w - .1, win[1], .03, faces='Z')
        if rail:
            P_ = [(x, y0 + h + .1, z) for x, z in d(deck - .08)]; P_ = P_ + [P_[0]]
            for y in (.36, .72, 1.05):
                K.tube('white_s', np.array(P_) + [0, y, 0], .014 if y < 1 else .03, 4, caps=False)
            with K.hi():
                for a, b in zip(P_, P_[1:]):
                    a, b = np.array(a), np.array(b); m = max(1, int(np.linalg.norm(b - a) / 1.6))
                    for i in range(m):
                        p = a + (b - a) * i / m; K.rod('white_s', p, p + [0, 1.05, 0], .018, 4)

    def funnel(self, z, y0, y1, r, mat, top='band', cap=4., bands=(), rake=.07, ez=1.12, white=None):
        K = self.K; zz = lambda y: z - (y - y0) * rake
        ring = lambda y, k=1., n=36: [(math.cos(a) * r * k, y, zz(y) + math.sin(a) * r * ez * k) for a in np.linspace(0, TAU, n + 1)[:-1]]
        for lv, n in ((0, 40), (1, 14)):
            with K.level(lv):
                K.rings(mat, [ring(y, 1, n) for y in np.linspace(y0, y1 - cap, 5)]); K.rings(top, [ring(y1 - cap, 1.004, n), ring(y1, 1.004, n), ring(y1, .93, n), ring(y1 - 4, .93, n)]); K.poly('dark', ring(y1 - 4, .93, n))
                for y, h_ in bands:
                    K.rings(top, [ring(y - h_, 1.006, n), ring(y + h_, 1.006, n)])
                if white:
                    K.rings('white_s', [ring(white[0], 1.008, n), ring(white[1], 1.008, n)])
        with K.hi():
            for y in np.arange(y0 + 2.6, y1 - .2, 2.7):                        # cintas rebitadas
                K.tube(top if y > y1 - cap else mat, ring(y, 1.004, 40), .035, 4, close=True)
            K.tube(top, ring(y1 - .05, 1.02, 40), .06, 6, close=True)
            for y in np.arange(y0 + .5, y1 - .4, .38):
                K.box('steel', 0, y, zz(y) + r * ez + .1, .36, .025, .025)
        for s in (-.5, .5):                                                  # tubo de vapor e apito
            K.tube(mat, [(s, y, zz(y) + r * ez + .28) for y in (y0, y1 - 5)], .13, 8)
        K.lathe('brass', [(.1, 0), (.16, .1), (.16, .8), (.05, .95)], 10, -.5, y1 - 5, zz(y1 - 5) + r * ez + .28)
        for a in np.radians((25, 60, 120, 155)):
            for s in (-1, 1):
                p = np.array([s * math.sin(a) * r, y1 - cap, zz(y1 - cap) + math.cos(a) * r * ez]); q = np.array([s * (self.B / 2 - 1.6), y0, z + math.cos(a) * 11]); K.rod('dark', p, q, .025, 4)

    def mast(self, z, y0, y1, r=.36, boom=None, rake=.06, shroud=True, mat='mast'):
        K = self.K; f = lambda y: np.array([0, y, z - (y - y0) * rake])
        K.tube(mat, [f(y) for y in np.linspace(y0, y1, 6)], r, 12, rs=np.linspace(r, r * .36, 6)); K.sphere('brass', *f(y1), .12, 8, 6)
        for y in (y0 + (y1 - y0) * .45, y0 + (y1 - y0) * .74):
            K.lathe('iron', [(r * .9, -.1), (r * 1.08, -.08), (r * 1.08, .08), (r * .9, .1)], 12, *f(y))
        if shroud:
            for s in (-1, 1):
                b = [np.array([s * (self.half(z + d, self.f) - .1), self.f + self.sheer(z) + .2, z + d]) for d in (-3.4, -1.9, -.4, 1.1)]; e = f(y0 + (y1 - y0) * .74)
                for q in b:
                    K.rod('dark', e, q, .03, 4)
                with K.hi():
                    for t in np.linspace(.04, .9, 30):
                        K.rod('dark', b[0] + (e - b[0]) * t, b[-1] + (e - b[-1]) * t, .01, 3)
        for s, L_ in (boom or ()):
            a = f(y0 + 2.4); K.tube(mat, [a + [.5 * s, 0, 0], a + [2.2 * s, abs(L_) * .72, L_ * .7]], .15, 8, rs=[.17, .1]); K.rod('dark', a + [2.2 * s, abs(L_) * .72, L_ * .7], f(y0 + (y1 - y0) * .7), .016, 4)
        return f

    def boats(self, zs, x, y, ln=8.4, bm=2.4, out=()):
        """Botes em picadeiros com turcos de radial; `out` = índices já virados para fora."""
        for i, z in enumerate(zs):
            for s in (-1, 1):
                o = (i, s) in out; X = s * (x + (2.3 if o else 0))
                with self.K.at(T(X, y + (1.2 if o else 0), z)):
                    F.boat(LowBoat(self.K), ln, bm, 1.0, strakes=5)
                for q in (-ln * .36, ln * .36):
                    e = s * (x + 1.55); self.K.tube('white_s', [(e, y - .4, z + q), (e, y + 2.3, z + q), (e + s * (.25 if o else -.1), y + 3.0, z + q), (e + s * (.8 if o else -.9), y + 3.35, z + q), (e + s * (1.0 if o else -1.4), y + 3.2, z + q)], .075, 8)
                    self.K.rod('rope_f', (e + s * (.95 if o else -1.35), y + 3.2, z + q), (X, y + (2.3 if o else 1.1), z + q), .025, 4)


class LowBoat:
    """Repassa as primitivas para outro kit só no nível de longe: bote inteiro em ~600 triângulos."""

    def __init__(self, K):
        self.K = K

    def __getattr__(self, n):
        return getattr(self.K, n)

    def level(self, n):
        from contextlib import contextmanager
        K = self.K

        @contextmanager
        def cm():
            o = K.L, K.mute
            K.mute = K.mute or n == 0; K.L = None
            try:
                yield
            finally:
                K.L, K.mute = o
        return cm()

    def hi(self):
        return self.level(0)

    def lo(self):
        return self.level(1)


def lettering(K, S, mat, txt, z0, y, size, side, space=1.2):
    cu = bpy.data.curves.new('t', 'FONT'); cu.body = txt; cu.size = size / .7; cu.space_character = space; cu.resolution_u = 2
    o = link(bpy.data.objects.new('t', cu)); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o)
    v = np.array([p.co[:2] for p in me.vertices]); w = v[:, 0].max()
    K.raw(mat, [S.P(z0 - (a if side > 0 else w - a), y + b + S.sheer(z0), side, .025) for a, b in v], [tuple(p.vertices) for p in me.polygons])


# ---------------------------------------------------------------- RMS Carpathia
K = KIT('carpathia'); C = Ship(K, 170.1, 19.7, 9.4, 8.7, (2.5, 1.5)); C.hull(.7, 1.05)
for y, st, li in ((6.35, 2.7, .75), (3.75, 2.9, .6), (1.9, 6.4, .3)):
    C.ports(y, -74, 74, st, .17, li)
top = lambda z: C.f + C.sheer(z)
for z0, z1 in ((38, 82), (-82, -52)):                                         # amurada branca e balaustradas de proa e popa
    for s in (-1, 1):
        for y in (.4, .75, 1.08):
            K.tube('white_s', [C.P(z, top(z), s, -.12) + [0, y, 0] for z in np.linspace(z0, z1, 24)], .02, 4)
        with K.hi():
            for z in np.linspace(z0, z1, 30):
                K.rod('white_s', C.P(z, top(z), s, -.12), C.P(z, top(z), s, -.12) + [0, 1.08, 0], .02, 4)
C.house(-52, 40, 8.9, 7.7, 2.55, 2.3, .7, .9, posts=True); C.house(-46, 34, 7.6, 10.35, 2.5, 2.2, .6, 1.9, posts=True); C.house(-22, 30, 6.6, 12.95, 2.45, 2.2, .5, 2.6)
C.house(20.5, 27.5, 4.6, 15.5, 2.4, 1.5, .3, .5, round_=2.0, win=(.75, .85))                                                      # casa de navegação
for s in (-1, 1):                                                            # asas do passadiço
    K.box('white_s', s * 7.2, 15.45, 25.4, 5.6, .12, 2.6); K.box('white_s', s * 7.2, 16.0, 26.66, 5.6, 1.1, .06); K.box('white_s', s * 9.95, 16.0, 25.4, .06, 1.1, 2.6); K.box('white_s', s * 9.4, 17.6, 25.4, 1.2, .08, 2.6); K.rod('white_s', (s * 9.9, 16.5, 26.6), (s * 9.9, 17.6, 26.6), .04, 6); K.rod('white_s', (s * 9.9, 16.5, 24.2), (s * 9.9, 17.6, 24.2), .04, 6)
    K.box('red' if s > 0 else 'green', s * 9.99, 16.3, 25.9, .06, .5, 1.2); K.cyl('lamp_red' if s > 0 else 'lamp_green', s * 10.06, 16.15, 26.1, .1, .24, 10)
C.funnel(4, 15.4, 38.6, 2.45, 'cunard', 'band', 4.4, ((30.6, .16), (27.4, .16)))
K.box('white_s', 0, 16.4, 4, 6.6, 2.1, 7.2, .08); K.lathe('white_s', [(2.9, 17.4), (2.7, 17.9), (2.5, 18.0)], 30, 0, 0, 3.8, ez=1.12)
for z, y1, bm in ((58, 45, ((-1, 9), (1, 9), (-1, -8), (1, -8))), (33, 44, ()), (-30, 43.4, ()), (-58, 42.6, ((-1, 8), (1, 8), (-1, -8), (1, -8)))):
    m = C.mast(z, 8.2 if abs(z) > 40 else 15, y1, .36, bm)
    if z == 58:
        with K.at(T(*(m(24) + [0, 0, .7]))):
            K.lathe('white_s', [(.2, -.2), (.55, 0), (.6, 1.05), (.55, 1.05), (.5, .05), (0, .04)], 16)
        K.cyl('lamp_white', *(m(31) + [0, 0, .5]), .14, .34, 10)
    if z == 33:
        K.cyl('lamp_white', *(m(36) + [0, 0, .4]), .14, .34, 10)
for a, b in (((0, 44.4, 55.8), (0, 42.4, -60)), ((0, 44, 56), (0, 12.6, 83)), ((0, 41.5, -60), (0, 11.2, -82))):
    K.rod('dark', a, b, .045, 4)
C.boats((-41, -31.5, -22), 8.3, 13.6, 8.2, 2.3, {(2, -1)}); C.boats((-12, -2.5, 7, 16.5), 7.9, 16.2, 8.2, 2.3, {(0, -1), (2, -1), (3, -1)})
for z, x, h_, r in ((17, 3.4, 3.2, .42), (13.6, -3.6, 3.0, .42), (-6, 3.6, 3.1, .45), (-6, -3.6, 3.1, .45), (-14, 3, 2.8, .4), (-14, -3, 2.8, .4)):
    with K.at(T(x, 15.5, z)):
        F.cowl(K, r, h_)
for z, x in ((-26, 3), (-26, -3), (-38, 3.2), (-38, -3.2), (44, 5), (44, -5), (-56, 4.6), (-56, -4.6)):
    with K.at(T(x, 12.95 if z > -50 and z < 40 else top(z) - 1, z)):
        F.cowl(K, .36, 2.6)
for z, w, d in ((66, 4.6, 5), (50, 5.4, 5.2), (-64, 4.8, 4.6), (-72, 4, 3.4)):
    with K.at(T(0, top(z) - 1, z)):
        F.hatch(K, w, d, .8)
for z in (72, 61, -68):
    for s in (-1, 1):
        with K.at(T(s * 2.8, top(z) - 1, z)):
            F.winch(K)
for z in (76, 56, -60, -76):
    for s in (-1, 1):
        with K.at(T(s * (C.half(z, top(z)) - 1), top(z) - 1, z)):
            F.bollard(K, .9)
for s in (-1, 1):
    with K.at(T(*C.P(77.6, 7.6, s, .2)), R('y', s * 1.36)):                   # âncoras nos escovéns
        F.hall_anchor(K, .85, False)
    lettering(K, C, 'white_s', 'CARPATHIA', 80.4, 6.5, .55, s)
K.tube('white_s', [(0, top(-84) - .5, -84), (0, top(-84) + 5, -86)], .05, 8)
K.rings('hull_r', [[(sx * .18, y, z) for y, z in ((-9, -77.6), (-9, -81), (-1, -81.6), (1, -78.4))] for sx in (-1, 1)], fill=True)
for sx in (-1, 1):
    with K.at(T(sx * 3.6, -5.6, -72.5), R('x', PI / 2)):
        K.lathe('bronze', [(0, -.9), (.4, -.6), (.45, .5), (0, .9)], 14)
    for b in range(3):
        with K.at(T(sx * 3.6, -5.6, -72.5), R('z', TAU * b / 3)):
            K.grid('bronze', [[(u * .55 * math.sin(PI * min(1, .15 + .85 * t)), .4 + 2.1 * t, u * .35 * (1 - t * .5)) for u in (-1, 0, 1)] for t in np.linspace(0, 1, 6)])
# resgate, boreste (−x): portalós abertos com luz dentro, escadas de quebra-peito, redes, cadeira de içar, sacos para crianças e cabos
for z, w in ((-19.5, 1.9), (-6.5, 1.9), (6.5, 1.9), (19.5, 1.9)):           # mesmas marcas em que os botes encostam (ship.js, RESCUE)
    y0, h_ = 3.0, 2.3; c = C.P(z, y0, -1); n = C.n(z, y0 + 1, -1); u = np.cross([0, 1, 0], n); u /= np.linalg.norm(u)
    q = lambda a, y, d=0.: C.P(z, y, -1) + u * a + n * d
    K.quad('port_warm', q(-w / 2, y0, .02), q(w / 2, y0, .02), q(w / 2, y0 + h_, .02), q(-w / 2, y0 + h_, .02))
    for a, b in (((-w / 2, y0), (w / 2, y0)), ((w / 2, y0), (w / 2, y0 + h_)), ((w / 2, y0 + h_), (-w / 2, y0 + h_)), ((-w / 2, y0 + h_), (-w / 2, y0))):
        K.tube('white_s', [q(*a, .05), q(*b, .05)], .07, 6)
    for a in (-w * .28, w * .22):                                              # silhuetas de marinheiros na porta
        K.lathe('dark', [(.13, 0), (.2, .8), (.26, 1.35), (.1, 1.5), (.12, 1.62), (.1, 1.75), (0, 1.8)], 10, *q(a, y0, .1))
    for e in (-1, 1):                                                        # folhas da porta rebatidas
        a = q(e * w / 2, y0, .04); b = a + n * .75 + u * e * .35; K.quad('h_black', a, b, b + [0, h_, 0], a + [0, h_, 0]); K.quad('h_black', a, a + [0, h_, 0], b + [0, h_, 0], b)
    lad = w / 2 + .75
    for e in (-.2, .2):
        K.tube('rope_f', [q(lad + e, y, .1) for y in np.linspace(8.6, .1, 9)], .022, 5)
    for y in np.arange(.3, 8.5, .32):
        K.box('teak', *q(lad, y, .1), .1, .035, .46)
    K.tube('rope_f', [q(-lad, 8.6, .06), q(-lad, 1.2, .3)], .02, 5); K.box('canvas', *q(-lad, 1.0, .32), .5, .55, .5, .1)                   # saco de cinzas usado para içar crianças
for z in (-13, 13):
    g = [C.P(z, y, -1, .08) for y in np.linspace(8.4, .2, 8)]
    for d in np.arange(-1.4, 1.5, .35):
        K.tube('rope_f', [p + [0, 0, d] for p in g], .014, 4)
    for y in np.arange(.4, 8.4, .4):
        K.rod('rope_f', C.P(z - 1.4, y, -1, .08), C.P(z + 1.4, y, -1, .08), .012, 4)

# ---------------------------------------------------------------- Oceanic (White Star) e New York (American Line), amarrados lado a lado no cais 38
K = KIT('oceanic'); O = Ship(K, 214.6, 20.8, 9.9, 9.6, (2.6, 1.6)); O.hull(.8, 1.1)
for y, st in ((7, 3.2), (4.3, 3.4)):
    O.ports(y, -92, 92, st, .18, 0.)
O.house(-62, 58, 8.6, 8.6, 2.6, 3, 0, 1.6, posts=True); O.house(-54, 52, 7.4, 11.3, 2.5, 3, 0, 2.4, posts=True); O.house(44, 50, 4.4, 13.9, 2.5, 1.6, 0, 1, round_=2)
for z in (26, -20):
    O.funnel(z, 13.6, 39.5, 2.6, 'buffc', 'band', 5.5); K.box('white_s', 0, 14.8, z, 6.8, 2.4, 8, .08)
for z in (74, 4, -72):
    O.mast(z, 9 if abs(z) > 60 else 13.8, 50, .4)
O.boats((-44, -34, -8, 2, 12, 38), 8.1, 14.2, 8.6, 2.5)
for s in (-1, 1):
    lettering(K, O, 'brass_b', 'OCEANIC', 101, 7.3, .6, s)
K = KIT('newyork'); N = Ship(K, 170.7, 19.2, 8.6, 8.4, (2.3, 1.5)); N.hull(.7, .9)
for y, st in ((6, 3.1), (3.6, 3.3)):
    N.ports(y, -72, 72, st, .17, 0.)
N.house(-50, 44, 7.8, 7.5, 2.5, 3, 0, 1.6, posts=True); N.house(-40, 36, 6.4, 10.1, 2.4, 3, 0, 2.6); N.house(29, 35, 4.2, 12.6, 2.4, 1.6, 0, 1, round_=2)
for z in (14, -16):
    N.funnel(z, 12.4, 34, 2.4, 'band', 'band', 4, white=(27.4, 29.6)); K.box('white_s', 0, 13.4, z, 6, 2.0, 7, .08)
for z in (56, -2, -54):
    N.mast(z, 8 if abs(z) > 50 else 12.5, 43, .36)
N.boats((-32, -22, -4, 4, 24), 7.4, 12.8, 8, 2.4)
for s in (-1, 1):
    lettering(K, N, 'white_s', 'NEW YORK', 80, 6.4, .55, s)

# ---------------------------------------------------------------- rebocadores da Red Funnel: Vulcan, Neptune, Hector, Ajax, Hercules, Albert Edward
K = KIT('tugs')


def tug(name):
    S = Ship(K, 34.7, 7.4, 3.0, 1.9, (1.6, .6)); S.hull(.35)
    K.tube('rope_f', [S.P(z, 1.75 + S.sheer(z), 1, .1) for z in np.linspace(-16.4, 16.9, 26)] + [S.P(z, 1.75 + S.sheer(z), -1, .1) for z in np.linspace(16.9, -16.4, 26)], .15, 6)
    S.house(-6.5, 6.5, 2.1, .9, 2.1, 1.8, 0, .3, rail=False); S.house(3.4, 6.4, 1.5, 3.1, 2.1, .9, 0, .25, rail=False, round_=1.0, win=(.6, .8))
    S.funnel(-.4, 3.0, 9.6, .82, 'tugred', 'band', 1.5, rake=.05); S.mast(9.4, 1.4, 12.5, .13, shroud=False); S.mast(-11, 1.2, 8, .1, shroud=False)
    for z in (13, -12.4):
        with K.at(T(0, .95 + S.sheer(z), z), S_(.7)):
            F.bollard(K, 1)
    for x in (-1.6, 1.6):
        with K.at(T(x, 3.0, 1.9)):
            F.cowl(K, .22, 1.3)
    K.tube('iron', [(-1.6, 1.0, -8.5), (-1.6, 2.3, -8.5), (0, 2.6, -8.5), (1.6, 2.3, -8.5), (1.6, 1.0, -8.5)], .06, 6)
    for s in (-1, 1):
        lettering(K, S, 'white_s', name, 14.6, 1.2, .3, s)
        for z in (-9, -3, 3, 9):
            K.tube('rope_f', [S.P(z, 1.7, s, .12), S.P(z, .5, s, .16)], .13, 6)


S_ = S
TUGS = [('HECTOR', -36, 104, .5), ('NEPTUNE', -27, 146, .25), ('HERCULES', -38, -94, 2.7), ('VULCAN', -31, -124, 2.9), ('AJAX', -12, 172, -.08)]
for n, x, z, a in TUGS:
    with K.at(T(x, 0, z), R('y', a)):
        tug(n)
for (x, y, z), (a, b, c) in (((-15, 12.9, 131), (-11, 2.4, 160)), ((-17.6, 12.9, 128), (-29, 2.4, 134)), ((-24.5, 11.6, 100), (-32, 2.6, 112)), ((-23, 11.8, -122), (-29, 2.4, -112))):       # cabos de reboque
    p, q = np.array([x, y, z], float), np.array([a, b, c], float); K.tube('rope_f', [p + (q - p) * t - [0, 2.2 * t * (1 - t), 0] for t in np.linspace(0, 1, 10)], .055, 5)

# ================================================================ cais 44
K = KIT('quay'); Y0 = 4.2; ZA, ZB = -190, 214; INL = 74.
z = ZA                                                                        # parede de concreto com capeamento de granito, defensas, escadas e argolas
K.quad('q_stone', (0, -8, ZB), (0, -8, ZA), (0, Y0 - .5, ZA), (0, Y0 - .5, ZB)); K.quad('q_stone', (0, -8, ZB), (0, Y0, ZB), (INL + 60, Y0, ZB), (INL + 60, -8, ZB)); K.box('granite', .62, Y0 - .22, (ZA + ZB) / 2, 1.3, .5, ZB - ZA, .06)
K.grid('q_setts', [[(x, Y0, z) for z in np.linspace(ZA, ZB, 30)] for x in (1.2, 13, 50, INL + 60)])
while z < ZB:
    K.box('sleeper', -.2, 1.4, z + 3, .4, 5.4, .36, .03); K.box('sleeper', -.2, 1.4, z + 9, .4, 5.4, .36, .03)
    with K.hi():
        K.box('dark', .62, Y0 + .035, z, 1.2, .01, .03)
        K.tube('iron', [(-.05, 2.7 + .2 * math.cos(a), z + 6 + .2 * math.sin(a)) for a in np.linspace(0, TAU, 13)[:-1]], .035, 6, close=True)
    z += 12
for z in (-150, -62, 26, 114, 190):
    for e in (-.24, .24):
        K.box('iron', -.06, 1, z + e, .08, 6.4, .05)
    with K.hi():
        for y in np.arange(-2, 4.1, .32):
            K.box('iron', -.1, y, z, .04, .04, .5)
BOL = [(1.5, z) for z in np.arange(-180, 212, 21)]
for x, z in BOL:                                                              # cabeços de ferro fundido
    K.lathe('iron', [(.44, 0), (.42, .06), (.28, .12), (.24, .5), (.36, .64), (.4, .74), (.3, .86), (0, .9)], 20, x, Y0 + .03, z)


def track(x, a, b, g=1.435, flush=True, k=None):
    K = k or KIT('quay')
    for e in (-g / 2, g / 2):
        K.box('rail_s', x + e, Y0 + (.02 if flush else .16), (a + b) / 2, .07, .06 if flush else .14, b - a); K.box('dark', x + e * .93, Y0 + .012, (a + b) / 2, .05, .012, b - a)
    if not flush:
        K.box('ballast', x, Y0 + .02, (a + b) / 2, 3.2, .08, b - a)
        for z in np.arange(a, b, .76 * 2):
            K.box('sleeper', x, Y0 + .08, z, 2.6, .1, .25)


track(8.7, ZA, ZB); track(4.6, ZA, ZB, 4.6); track(56.2, ZA, ZB, flush=False); track(60.4, ZA, ZB, flush=False)

# galpão de passageiros e carga: 213 × 36,5 m, armação metálica, chapa ondulada, galeria no piso superior e lanternim
X0, X1, SA, SB, EV, RG = 14., 50.5, -108., 105., Y0 + 9.6, Y0 + 15.4; bay = (SB - SA) / 30; GAL = Y0 + 4.55; XM = (X0 + X1) / 2
OPEN = {4, 5, 12, 13, 20, 21, 26}                                              # vãos com porta de correr aberta
for i in range(31):
    z = SA + bay * i
    for x in (X0, X0 + 12, X1 - 12, X1):
        K.box('iron', x, (Y0 + EV) / 2, z, .12, EV - Y0, .34); K.box('iron', x - .15, (Y0 + EV) / 2, z, .03, EV - Y0, .3); K.box('iron', x + .15, (Y0 + EV) / 2, z, .03, EV - Y0, .3); K.box('q_stone', x, Y0 + .25, z, .6, .5, .6, .03)
    r = lambda x: EV + (RG - EV) * (1 - abs(x - XM) / (X1 - XM))
    K.tube('iron', [(X0, EV, z), (XM, RG, z), (X1, EV, z)], .11, 4); K.rod('iron', (X0, EV, z), (X1, EV, z), .06, 4)
    with K.hi():                                                             # tesoura do telhado
        xs = np.linspace(X0, X1, 13)
        for a, b in zip(xs[:-1], xs[1:]):
            K.rod('iron', (a, EV, z), (b, r(b), z) if b <= XM else (b, EV, z), .035, 4); b < X1 and K.rod('iron', (b, EV, z), (b, r(b), z), .035, 4)
for i in range(30):
    z0, z1 = SA + bay * i, SA + bay * (i + 1); zc = (z0 + z1) / 2
    for x, s in ((X0, -1), (X1, 1)):
        if i in OPEN and s < 0:
            K.box('q_roof', x + .3, Y0 + 2.25, zc + bay * .62, .06, 4.1, bay * .5)
        else:                                                                # porta de correr de tábuas, com travessas
            K.box('q_wood', x + s * .02, Y0 + 2.2, zc, .08, 4.2, bay - .5)
            with K.hi():
                for y in (.5, 2.2, 3.9):
                    K.box('lswr_g', x + s * .09, Y0 + y, zc, .05, .16, bay - .6)
                for q in np.linspace(-bay * .42, bay * .42, 5):
                    K.box('lswr_g', x + s * .085, Y0 + 2.2, zc + q, .04, 4.0, .1)
        K.box('iron', x + s * .16, Y0 + 4.42, zc, .16, .14, bay)
        # piso superior: galeria envidraçada
        K.box('q_roof', x, GAL + .55, zc, .08, 1.1, bay, faces='xX'); K.box('q_roof', x, EV - .5, zc, .08, 1.1, bay, faces='xX'); K.box('q_pane', x, GAL + 2.35, zc, .05, 2.5, bay - .3, faces='xX')
        for q in np.linspace(-bay / 2 + .15, bay / 2 - .15, 6):
            K.box('white_s', x + s * .05, GAL + 2.35, zc + q, .09, 2.5, .07)
        for y in (1.1, 1.95, 2.8, 3.6):
            K.box('white_s', x + s * .05, GAL + y, zc, .08, .06, bay - .3)
    if i % 2 == 0:
        pts['windows'].append(R3((X0 + .6, GAL + .1, zc)))
g = lambda x: EV + (RG - EV) * (1 - abs(x - XM) / (X1 - XM))
for a, b in ((X0 - 1.6, XM), (X1 + 1.6, XM)):                                   # telhas onduladas (textura) com emendas
    K.quad('q_roof', *[(x, (g(x) if X0 <= x <= X1 else EV - .5) + .16, z) for x, z in ((a, SA - 1), (a, SB + 1), (b, SB + 1), (b, SA - 1))], [(SA, 0), (SB, 0), (SB, 20), (SA, 20)])
K.box('q_pane', XM, RG + .9, (SA + SB) / 2, 4.6, 1.2, SB - SA - 8, faces='xX')
for sx in (-1, 1):
    K.quad('q_roof', *[(XM + sx * x, y, z) for x, y, z in ((3.0, RG + 1.35, SA + 3), (3.0, RG + 1.35, SB - 3), (0, RG + 2.3, SB - 3), (0, RG + 2.3, SA + 3))])
    for z in np.arange(SA + 4, SB - 3, 2.6):
        K.box('white_s', XM + sx * 2.32, RG + .9, z, .08, 1.2, .1)
K.box('inner_floor', XM, GAL - .1, (SA + SB) / 2, X1 - X0, .2, SB - SA)
for z, s in ((SA, -1), (SB, 1)):                                             # oitões de chapa com janelões e letreiro
    K.quad('q_roof', (X0, Y0 + 4.5, z), (X1, Y0 + 4.5, z), (X1, EV, z), (X0, EV, z)); K.poly('q_roof', [(X0, EV, z), (X1, EV, z), (XM, RG, z)])
    for x in np.linspace(X0 + 3.4, X1 - 3.4, 6):
        K.box('q_wood', x, Y0 + 2.2, z, 4.6, 4.3, .1); 
        with K.at(T(x, 0, z + s * .02), R('y', 0 if s > 0 else PI)):
            for u in (-1.2, 0, 1.2):
                town.pane(K, u - .58, u + .58, GAL + 1.15, GAL + 3.55, .04, 0)
            K.box('white_s', 0, GAL + 1.08, .08, 3.8, .12, .16); K.box('white_s', 0, GAL + 3.62, .06, 3.8, .12, .12)
    K.box('sign', XM, EV + 1.2, z + s * .1, 15, 1.5, .08)


def sign(K, txt, size, x, y, z, ry=0, mat='white_s'):
    cu = bpy.data.curves.new('t', 'FONT'); cu.body = txt; cu.size = size / .7; cu.space_character = 1.15; cu.resolution_u = 2; cu.align_x = 'CENTER'
    o = link(bpy.data.objects.new('t', cu)); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o)
    with K.at(T(x, y, z), R('y', ry)):
        K.raw(mat, [(p.co[0], p.co[1], 0) for p in me.vertices], [tuple(p.vertices) for p in me.polygons])


sign(K, 'WHITE STAR LINE', .85, XM, EV + .85, SB + .24, 0); sign(K, 'WHITE STAR LINE', .85, XM, EV + .85, SA - .24, PI)
for z, t in ((-72, 'SECOND CLASS'), (40.6, 'FIRST CLASS'), (81.5, 'THIRD CLASS')):
    K.box('sign', X0 - .2, GAL - .62, z, .08, .7, 6.4); sign(K, t, .4, X0 - .34, GAL - .8, z, -PI / 2)
K.box('sign', X0 - .2, GAL - .62, 4, .08, .7, 5.0); sign(K, 'BERTH 44', .42, X0 - .34, GAL - .8, 4, -PI / 2)

# guindastes elétricos de meio pórtico, na borda do cais
for z, a in ((-150, .5), (-104, -.35), (-36, .3), (14, -.25), (112, .2), (152, -.4)):
    for sz in (-2.4, 2.4):
        for x in (2.3, 6.9):
            K.tube('grey', [(x, Y0 + .5, z + sz), (x + (4.6 - x) * .25, Y0 + 7.6, z + sz * .8)], .17, 6, rs=[.2, .15]); K.box('iron', x, Y0 + .3, z + sz, .4, .5, 1.1, .04)
        K.rod('grey', (2.4, Y0 + 2.6, z + sz), (6.8, Y0 + 2.6, z + sz), .08, 6); K.rod('grey', (2.4, Y0 + 2.6, z + sz), (6.2, Y0 + 7.4, z + sz * .8), .06, 5)
    for x in (2.6, 6.6):
        K.rod('grey', (x, Y0 + 2.6, z - 2.4), (x, Y0 + 2.6, z + 2.4), .08, 6)
    K.box('grey', 4.6, Y0 + 7.8, z, 4.4, .4, 4.6, .03); K.lathe('iron', [(1.4, 0), (1.4, .35), (1.15, .4)], 22, 4.6, Y0 + 8, z)
    with K.at(T(4.6, Y0 + 8.4, z), R('y', a)):
        K.box('lswr_b', .6, 1.4, 0, 3.6, 2.6, 2.4, .04); K.box('q_pane', -1.22, 1.9, 0, .06, 1.0, 1.8); K.box('q_pane', -.2, 1.9, 1.22, 1.2, .9, .05); K.box('q_pane', -.2, 1.9, -1.22, 1.2, .9, .05); K.box('slate', .6, 2.78, 0, 4.0, .12, 2.8, .03)
        rt, tip = np.array([-.9, .5, 0]), np.array([-8.6, 15.5, 0]); C4 = [np.array([x, y, s * .62]) for x, y in ((0, 0), (.7, .5)) for s in (-1, 1)]; f = lambda i, t: rt + (tip - rt) * t + C4[i] * (1 - .8 * t)
        for i in range(4):
            K.tube('grey', [f(i, 0), f(i, 1)], .075, 5)
        with K.hi():
            for j in range(13):
                for p, q in ((0, 1), (1, 3), (3, 2), (2, 0)):
                    K.rod('grey', f(p, j / 13), f(q, (j + 1) / 13), .028, 4)
        K.rod('dark', tip, tip - [0, 13.5, 0], .025, 4); K.sphere('iron', *(tip - [0, 13.4, 0]), .22, 10, 8); F.block(K, tip - [0, 13.8, 0]); K.rod('dark', (1.6, 3, 0), tip, .03, 4); K.lathe('iron', [(.4, -.08), (.3, 0), (.4, .08)], 14, *tip)

# trem de passageiros da LSWR (barco-trem de Waterloo) na plataforma do lado de terra
K.box('q_stone', 53.0, Y0 + .42, -34, 3.0, .84, 190, .04); K.box('granite', 54.3, Y0 + .86, -34, .5, .06, 190)
for z in np.arange(-124, 60, 12.2):
    K.tube('lswr_g', [(52.6, Y0 + .84, z), (52.6, Y0 + 4.2, z)], .09, 8); K.tube('lswr_g', [(51, Y0 + 4.4, z), (52.6, Y0 + 3.7, z), (54.4, Y0 + 4.7, z)], .05, 5)
K.quad('q_roof', (50.6, Y0 + 4.75, 60), (54.7, Y0 + 5.05, 60), (54.7, Y0 + 5.05, -126), (50.6, Y0 + 4.75, -126), [(0, 0), (0, 4), (186, 4), (186, 0)])


def wheel(x, y, z, r, sp=10, mat='lswr_g', rim='rail_s'):
    with K.at(T(x, y, z), R('z', PI / 2)):
        K.lathe(rim, [(r * .88, -.05), (r, -.06), (r, .05), (r * 1.05, .06), (r * 1.05, .08), (r * .88, .08)], 24); K.lathe(mat, [(0, -.07), (r * .16, -.07), (r * .16, .07), (0, .07)], 10)
        for a in np.linspace(0, TAU, sp + 1)[:-1]:
            K.rod(mat, (0, 0, 0), (math.cos(a) * r * .9, 0, math.sin(a) * r * .9), .03, 4)


def coach(z, L=17., first=False):
    """Carro de compartimentos: caixa marrom, painéis salmão, portas, estribos, teto claro."""
    x, y = 56.2, Y0 + 1.15; w = 2.7
    K.box('lswr_b', x, y + .55, z, w, 1.1, L, .04); K.box('lswr_t', x, y + 1.55, z, w - .02, .95, L - .02); K.box('lswr_b', x, y + 2.1, z, w, .16, L)
    prof = [(math.cos(a) * w / 2 * 1.02, 2.16 + math.sin(a) * .42) for a in np.linspace(0, PI, 9)]; K.rings('corr', [[(x + a, y + b, z + s * L / 2) for a, b in prof] for s in (-1, 1)], close=False); [K.poly('lswr_b', [(x + a, y + b, z + s * L / 2) for a, b in prof][::s]) for s in (-1, 1)]
    n = int(L / 2.1)
    for s in (-1, 1):
        for i in range(n):
            zc = z - L / 2 + (i + .5) * L / n
            for dz, ww in ((-.66, .44), (0, .5), (.66, .44)):
                K.box('win_dim', x + s * (w / 2 + .005), y + 1.52, zc + dz, .02, .74, ww)
            K.box('lswr_b', x + s * (w / 2 + .01), y + 1.1, zc - .36, .02, 1.9, .03); K.box('lswr_b', x + s * (w / 2 + .01), y + 1.1, zc + .36, .02, 1.9, .03); K.box('brass', x + s * (w / 2 + .04), y + .9, zc + .28, .04, .04, .14)
        K.box('sleeper', x + s * (w / 2 + .1), y - .1, z, .3, .05, L - .6)
    K.box('dark', x, y - .2, z, 1.9, .3, L - .4)
    for b in (-L * .34, L * .34):
        for d in (-1.2, 1.2):
            for s in (-.72, .72):
                wheel(x + s, Y0 + .7, z + b + d, .5, 8, 'dark')
        K.box('dark', x, Y0 + .75, z + b, 1.9, .3, 3.2, .03)
    for e in (-1, 1):
        for s in (-.86, .86):
            K.tube('iron', [(x + s, y - .15, z + e * L / 2), (x + s, y - .15, z + e * (L / 2 + .45))], .09, 8)
            with K.at(T(x + s, y - .15, z + e * (L / 2 + .47)), R('x', PI / 2)):
                K.lathe('iron', [(0, -.03), (.22, -.03), (.22, .03), (0, .03)], 14)


for i in range(8):
    coach(-112 + i * 18.1)


def loco(z):
    """4-4-0 classe T9 de Drummond, com tênder, em verde da LSWR."""
    x, y = 56.2, Y0 + .16
    with K.at(T(x, y + 2.35, z), R('x', PI / 2)):
        K.lathe('lswr_g', [(0, -3.3), (.72, -3.3), (.72, 2.4), (0, 2.4)], 28); K.lathe('dark', [(.74, 2.4), (.78, 2.45), (.78, 3.6), (.7, 3.7), (0, 3.72)], 28)
        for q in (-3.2, -1.6, 0, 1.4, 2.35):
            K.lathe('brass_b', [(.735, q - .03), (.745, q), (.735, q + .03)], 28)
    K.lathe('dark', [(.34, 0), (.26, .12), (.24, .75), (.32, .85), (.32, .95), (.2, .95)], 20, x, y + 3.02, z + 3.0); K.lathe('brass_b', [(.4, 0), (.36, .2), (.34, .45), (.2, .6), (0, .64)], 18, x, y + 3.0, z + .5); K.lathe('brass_b', [(.18, 0), (.14, .4), (.07, .55)], 12, x, y + 3.0, z - 2.3)
    K.box('lswr_g', x, y + 2.1, z - 2.9, 1.5, 2.0, 1.6, .06); K.box('lswr_g', x, y + 2.7, z - 4.3, 2.3, 2.3, 1.4, .03); K.box('dark', x, y + 3.95, z - 4.4, 2.5, .08, 2.0, .03); K.box('lswr_b', x, y + 1.22, z - .4, 2.4, .12, 9.4); K.box('red', x, y + .95, z + 4.4, 2.4, .42, .12, .02)
    for s in (-1, 1):
        for q, r in ((2.0, .95), (-1.05, .95)):
            wheel(x + s * .76, y + .97, z + q - 1.2, 1.0, 16); K.rings('lswr_g', [[(x + s * e, y + .97 + math.sin(a) * 1.14, z + q - 1.2 + math.cos(a) * 1.14) for a in np.linspace(.2, PI - .2, 11)] for e in (.9, 1.2)], close=False)
        for q in (2.9, 4.5):
            wheel(x + s * .76, y + .54, z + q - .6, .54, 9)
        K.rod('steel', (x + s * .95, y + .8, z + .8), (x + s * .95, y + .8, z - 2.25), .06, 6); K.box('dark', x + s * .8, y + .9, z + 3.1, .5, .6, 1.1, .05)
    zt = z - 8.4; K.box('lswr_g', x, y + 1.95, zt, 2.4, 1.35, 5.4, .05); K.box('coal', x, y + 2.8, zt + .6, 1.9, .5, 3.6, .12); K.box('lswr_b', x, y + 1.2, zt, 2.4, .16, 5.6); sign(K, 'LSWR', .42, x - 1.22, y + 1.8, zt, -PI / 2, 'brass_b'); sign(K, 'LSWR', .42, x + 1.22, y + 1.8, zt, PI / 2, 'brass_b')
    for s in (-.76, .76):
        for q in (-1.9, -.6, .8, 2.0):
            wheel(x + s, y + .56, zt + q, .56, 9)


loco(44.4)
for i, z in enumerate((-160, -152.4, -144.8, 128, 135.6, 143.2, 176)):           # vagões abertos e fechados na linha do cais
    x, y = 8.7, Y0 + .1; m = ('lswr_b', 'grey', 'lswr_b')[i % 3]
    K.box('dark', x, y + 1.0, z, 2.0, .26, 6.0); [wheel(x + s, y + .5, z + q, .48, 8, 'dark') for s in (-.74, .74) for q in (-1.6, 1.6)]
    if i % 2:
        K.box(m, x, y + 2.25, z, 2.4, 2.3, 5.8, .03); K.box('corr', x, y + 3.46, z, 2.6, .12, 6.0, .04); [K.box('lswr_g', x + s * 1.22, y + 2.2, z, .05, 2.0, 1.7) for s in (-1, 1)]
    else:
        K.rings(m, [[(x + a, y + b, z + c) for a, c in ((-1.2, -2.9), (1.2, -2.9), (1.2, 2.9), (-1.2, 2.9))] for b in (1.1, 2.1)]); K.rings(m, [[(x + a, y + b, z + c) for a, c in ((-1.12, -2.8), (1.12, -2.8), (1.12, 2.8), (-1.12, 2.8))] for b in (2.1, 1.2)]); K.box(('coal', 'canvas_b')[i % 4 // 2], x, y + 1.7, z, 2.2, .8, 5.5, .15)

# bagagem, carroças, carrinhos de mão, tonéis, automóveis e postes
def trunk(x, y, z, a, k):
    """Baú de viagem de 1912: couro ou lona, tampa reta ou abaulada, ripas de faia, cantoneiras de latão, fecho e alças."""
    q = int(k * 9973); m = ('case_b', 'case_k', 'case_c', 'case_b', 'case_c')[q % 5]; dome = .16 if q % 3 == 0 else .03; W, H, D = 1., .44, .56; t = 'trunk_l' if m != 'case_b' else 'trunk_k'
    with K.at(T(x, y, z), R('y', a), S(k)):
        K.box(m, 0, H / 2 + .02, 0, W, H, D)
        arc = [(D / 2 * math.cos(v), H + .03 + .08 + dome * math.sin(v)) for v in np.linspace(0, PI, 9)]; ring = [(D / 2, H + .03)] + arc + [(-D / 2, H + .03)]
        K.rings(m, [[(u, yy, zz) for zz, yy in ring] for u in (-W / 2, W / 2)], close=False)
        for u in (-W / 2, W / 2):
            K.poly(m, [(u, yy, zz) for zz, yy in ring])
        for u in (-.32, .32):                                                 # ripas que abraçam a tampa e o corpo
            P = [(D / 2 + .012, .03)] + [(zz * 1.045, yy + .012) for zz, yy in ring[1:-1]] + [(-D / 2 - .012, .03)]; K.rings('case_w', [[(u + e, yy, zz) for zz, yy in P] for e in (-.032, .032)], close=False)
            with K.hi():
                [K.rings('case_w', [[(u + e, yy, zz) for zz, yy in P], [(u + e, yy - (.012 if 0 < i < len(P) - 1 else 0), zz * (1 if 0 < i < len(P) - 1 else .97)) for i, (zz, yy) in enumerate(P)]], close=False) for e in (-.032, .032)]
        for s in (-1, 1):
            K.box('case_w', 0, .13, s * (D / 2 + .008), W, .05, .02); K.box(t, 0, H + .025, s * D / 2, W + .012, .035, .02)
            for u in (-1, 1):
                for v in (.05, H + .02):
                    K.box('brass_b', u * (W / 2 - .03), v, s * (D / 2 - .03), .075, .07, .075)
            with K.hi():
                K.tube(t, [(s * (W / 2 + .004), .3, -.09), (s * (W / 2 + .035), .33, -.05), (s * (W / 2 + .035), .33, .05), (s * (W / 2 + .004), .3, .09)], .013, 5)
        K.box('brass_b', 0, H + .01, D / 2 + .012, .11, .13, .02)
        for u in (-.2, .2):
            K.box('brass_b', u, H + .02, D / 2 + .012, .035, .1, .016)
        if q % 2:                                                            # etiqueta da companhia
            K.box('white_s', .13, .27, D / 2 + .004, .16, .1, .004); K.box('red', .13, .295, D / 2 + .007, .13, .03, .003)


def dray(x, z, a, load=True):
    with K.at(T(x, Y0 + .05, z), R('y', a)):
        [K.box('case_w', u, .95, 0, .29, .07, 3.8) for u in np.linspace(-.75, .75, 6)]; [K.box('teak', 0, .87, q, 1.9, .1, .12) for q in (-1.6, 0, 1.6)]; [wheel(s * 1.0, .5 if q > 0 else .62, q, .5 if q > 0 else .62, 12, 'tugred', 'iron') for s in (-1, 1) for q in (-1.3, 1.35)]; [K.tube('teak', [(s * .5, .85, 1.9), (s * .42, .95, 4.4)], .04, 6) for s in (-1, 1)]
        K.box('sign', 0, 1.35, -1.85, 1.8, .7, .05)
        if load:
            for i in range(7):
                trunk(rnd.uniform(-.4, .4), 1.0 + .6 * (i // 4), -1.3 + (i % 4) * .8, rnd.uniform(-.15, .15), rnd.uniform(.85, 1.05))


for x, z, a in ((11.6, 30, .05), (11.4, -58, 3.1), (11.8, -20, 1.4), (11.2, 92, .1)):
    dray(x, z, a)
for zc, n in ((39.5, 26), (55, 18), (-67, 16), (-88, 12), (72, 14)):
    for i in range(n):
        up = i % 5 == 4; j = i - (i + 1) // 5 if not up else i - i // 5 - 1; k = rnd.uniform(.78, 1.05)
        trunk(10.6 + j % 3 * 1.12 + rnd.uniform(-.07, .07), Y0 + .02 + (.62 if up else 0), zc - 3.4 + j // 3 * .86 + rnd.uniform(-.06, .06), rnd.choice((0, 0, PI)) + rnd.uniform(-.14, .14), k if not up else .8)
for i in range(26):
    s = rnd.uniform(.7, 1.3); z = rnd.choice((-128, -118, 118, 164, 196)) + rnd.uniform(-5, 5)
    with K.at(T(rnd.uniform(10.8, 13), Y0 + s * .5 + .03, z), R('y', rnd.uniform(0, .4))):
        K.box('case_w', 0, 0, 0, s, s, s)
        for e in (-1, 1):                                                    # engradado: sarrafos nas doze arestas e uma travessa por face
            for g in (-1, 1):
                K.box('case_w', 0, e * s * .46, g * s * .5, s * 1.04, s * .1, .035); K.box('case_w', g * s * .5, e * s * .46, 0, .035, s * .1, s * 1.04); K.box('case_w', e * s * .46, 0, g * s * .505, s * .1, s * .84, .03); K.box('case_w', g * s * .505, 0, e * s * .46, .03, s * .84, s * .1)
            K.rod('dark', (-s * .3, e * s * .36, s * .525), (s * .3, e * s * .36, s * .525), .006, 3)
for i in range(16):
    bx, bz = 11 + (i % 4) * .72, -134 + (i // 4) * .74; K.lathe('case_w', [(.24, .03), (.26, 0), (.31, .2), (.335, .45), (.31, .7), (.26, .9), (.24, .87), (0, .87)], 18, bx, Y0 + .02, bz); [K.lathe('dark', [(r0, v - .025), (r0 + .008, v), (r0, v + .025)], 18, bx, Y0 + .02, bz) for v, r0 in ((.05, .275), (.24, .318), (.66, .318), (.85, .275))]
for z in np.arange(-178, 210, 28):                                             # postes de arco voltaico
    K.tube('lswr_g', [(12.2, Y0, z), (12.2, Y0 + 7.4, z), (11.8, Y0 + 8.2, z), (10.8, Y0 + 8.4, z)], .08, 8, rs=[.13, .07, .05, .04]); K.lathe('q_pane', [(.05, 0), (.24, -.14), (.22, -.42), (0, -.5)], 14, 10.8, Y0 + 8.36, z); K.lathe('iron', [(.3, -.02), (.12, .12), (0, .16)], 12, 10.8, Y0 + 8.36, z)

# armazéns, câmara fria, hotel, igrejas e casario: tools/town.py
town.build(KIT, sign, lambda k, *a: track(*a, k=k))
# Cherbourg e Queenstown: tools/calls.py
CALLS_ = ('nomadic', 'cherbourg', 'tenders', 'queenstown'); cpts = {}
calls.build(KIT, Ship, lettering, cpts)

# cais 38 (Test Quay) mais adiante, com o Oceanic por dentro e o New York por fora
K.quad('q_stone', (47, -8, 700), (47, -8, 300), (47, Y0, 300), (47, Y0, 700)); K.quad('q_stone', (47, -8, 300), (47 + 200, -8, 300), (47 + 200, Y0, 300), (47, Y0, 300)); K.grid('q_setts', [[(x, Y0, z) for z in np.linspace(300, 700, 12)] for x in (47, 120, 247)])
for z in np.arange(310, 700, 26):
    K.lathe('iron', [(.4, 0), (.24, .12), (.24, .5), (.38, .7), (0, .85)], 12, 48.6, Y0, z)
# fundo da doca e cais 46/47 do outro lado da bacia (122 m de largura), com galpões simples
WX = -122.
K.quad('q_stone', (WX, -8, ZA), (0, -8, ZA), (0, Y0, ZA), (WX, Y0, ZA)); K.box('granite', WX / 2, Y0 - .22, ZA - .6, -WX, .5, 1.3, .05)
K.quad('q_stone', (WX, -8, 330), (WX, Y0, 330), (WX, Y0, ZA), (WX, -8, ZA)); K.quad('q_stone', (WX - 190, -8, 330), (WX - 190, Y0, 330), (WX, Y0, 330), (WX, -8, 330)); K.box('granite', WX - .6, Y0 - .22, 70, 1.3, .5, 520, .05)
K.grid('q_setts', [[(x, Y0, z) for z in np.linspace(ZA, 330, 20)] for x in (WX - 190, WX - 60, WX - 1.2)]); K.grid('q_setts', [[(x, Y0, z) for z in (ZA - 170, ZA - 60, ZA - 1.2)] for x in np.linspace(WX - 190, INL + 60, 10)])
for z in np.arange(ZA + 6, 328, 12):
    K.box('sleeper', WX + .2, 1.4, z, .4, 5.4, .4, 0)
for z in (-130, -20, 40, 130, 250):                                           # guindastes do outro lado, em silhueta
    for sx in (-2.3, -6.9):
        for sz in (-2.2, 2.2):
            K.rod('grey', (WX + sx, Y0, z + sz), (WX - 4.6 + (sx + 4.6) * .7, Y0 + 7.8, z + sz * .8), .16, 5)
    K.box('grey', WX - 4.6, Y0 + 8, z, 4.4, .4, 4.4, 0); K.box('lswr_b', WX - 5, Y0 + 9.9, z, 3.4, 2.6, 2.4, 0)
    for e in (-.6, .6):
        K.tube('grey', [(WX - 4, Y0 + 9, z + e), (WX + 4.4, Y0 + 23.6, z + e * .3)], .14, 5)
    K.rod('dark', (WX - 6.4, Y0 + 11.3, z), (WX + 4.4, Y0 + 23.6, z), .04, 4)
MOOR = dict(oceanic=(34.2, 0, 455), newyork=(13.0, 0, 452))

# ================================================================ passarelas e espias (somem quando o navio larga)
K = KIT('gang'); QX = 16.0                                                    # o navio fica com o eixo em x = −16 neste referencial


def hullx(z, y):
    return H.half(H.MID - z, y + H.T0) - QX


def gangway(name, a, b, w, cls, roofed=False):
    """Passarela de a (terra) a b (navio): tabuleiro de tábuas, travessas, guardas com lona e apoio de rodas."""
    a, b = np.array(a, float), np.array(b, float); d = b - a; L = np.linalg.norm(d); f = np.array([d[0], 0, d[2]]); f /= np.linalg.norm(f); s = np.cross([0, 1, 0], f)
    K.quad('plank', a - s * w / 2, a + s * w / 2, b + s * w / 2, b - s * w / 2); K.quad('plank', a + s * w / 2 - [0, .08, 0], a - s * w / 2 - [0, .08, 0], b - s * w / 2 - [0, .08, 0], b + s * w / 2 - [0, .08, 0])
    for t in np.arange(.4, L, .45):
        p = a + d * t / L + [0, .02, 0]; q = [p + s * u * w / 2 + f * v * .025 for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; K.quad('teak', *q)
    for e in (-1, 1):
        o = s * e * w / 2; K.tube('grey', [a + o - [0, .16, 0], b + o - [0, .16, 0]], .1, 6)
        for t in np.linspace(0, 1, max(3, int(L / 1.7))):
            K.rod('white_s', a + d * t + o, a + d * t + o + [0, 1.1, 0], .025, 5)
        for y in (.55, 1.1):
            K.tube('white_s', [a + o + [0, y, 0], b + o + [0, y, 0]], .03, 5)
        K.quad('canvas', a + o + [0, .1, 0], b + o + [0, .1, 0], b + o + [0, 1.0, 0], a + o + [0, 1.0, 0]); K.quad('canvas', b + o * 1.01 + [0, .1, 0], a + o * 1.01 + [0, .1, 0], a + o * 1.01 + [0, 1.0, 0], b + o * 1.01 + [0, 1.0, 0])
    if roofed:
        for e in (-1, 1):
            for t in np.linspace(.02, .98, 6):
                K.rod('white_s', a + d * t + s * e * w / 2, a + d * t + s * e * w / 2 + [0, 2.5, 0], .03, 5)
        K.quad('canvas', *[p + s * e * (w / 2 + .15) + [0, 2.5, 0] for p, e in ((a, -1), (a, 1), (b, 1), (b, -1))]); K.quad('canvas', *[p + s * e * (w / 2 + .15) + [0, 2.49, 0] for p, e in ((b, -1), (b, 1), (a, 1), (a, -1))])
    if a[1] > Y0 + 1:                                                        # torre com rodas junto ao galpão
        for u in (-1, 1):
            for v in (.12, .45):
                p = a + d * v + s * u * w / 2; K.rod('grey', p - [0, .1, 0], (p[0], Y0 + .3, p[2] + u * .5), .07, 6)
    pts['gangways'].append(dict(name=name, classe=cls, a=R3(a), b=R3(b), w=w))


y1 = 18.9 - 1.02 + H.sheer(94) - H.T0; y3f = 15.9 - 1.02 + H.sheer(53) - H.T0; y3a = 15.9 - 1.02 + H.sheer(209) - H.T0; y2 = 21.9 - 1.02 + H.sheer(205.5) - H.T0
gangway('1ª classe, portaló do Convés D', (X0 + .1, GAL + .05, 41.9), (hullx(41.9, y1 + .5), y1 + .03, 41.9), 2.0, 1, True); gangway('1ª classe, portaló do Convés D (ré)', (X0 + .1, GAL + .05, 39.2), (hullx(39.2, y1 + .5), y1 + .03, 39.2), 1.3, 1)
gangway('2ª classe, portaló do Convés C', (X0 + .1, GAL + .05, -70), (hullx(-70, y2 + .5), y2 + .03, -70), 1.5, 2, True)
gangway('3ª classe, vante, Convés E', (6.4, Y0 + .1, 81.5), (hullx(81.5, y3f + .5), y3f + .03, 81.5), 1.4, 3); gangway('3ª classe, ré, Convés E', (6.4, Y0 + .1, -74.5), (hullx(-74.5, y3a + .5), y3a + .03, -74.5), 1.4, 3)
gangway('Tripulação e serviço, Convés E', (5.6, Y0 + .1, -12), (hullx(-12, 4.9), 15.9 - 1.02 - H.T0 + .03, -12), 1.2, 0)
for zs, ys, zb, n in ((131, 12.6, 211, 2), (127, 12.4, 169, 2), (120, 12, 85, 2), (76, 7.4, 106, 1), (-104, 9, -159, 2), (-118, 11.6, -180, 2), (-110, 10, -75, 2)):      # espias de proa, través e popa
    zb = min(BOL, key=lambda q: abs(q[1] - zb))[1]
    for i in range(n):
        a = np.array([hullx(zs, ys) + .1, ys + .25 * i, zs]); b = np.array([1.5, Y0 + .45 + .1 * i, zb]); L = np.linalg.norm(b - a); K.tube('rope_f', [a + (b - a) * t - [0, L * .06 * 4 * t * (1 - t) * .5, 0] for t in np.linspace(0, 1, 12)], .05, 5)

# ================================================================ pontos para a multidão e enquadramentos (referencial do cais)
pts['frame'] = dict(ship_axis_x=-QX, quay_top=Y0, bow='+z', land='+x'); pts['moor'] = {k: list(v) for k, v in MOOR.items()}; pts['tugs'] = [dict(name=n, p=[x, 0, z], ry=a) for n, x, z, a in TUGS]
pts['zones'] = [dict(name='Despedida na borda do cais', x=[2.2, 7.4], z=[-100, 34], n=260, face=-1.571), dict(name='Despedida, proa', x=[2.2, 7.4], z=[46, 78], n=70, face=-1.571), dict(name='Ponta do cais 44, corrida final', x=[2, 40], z=[178, 210], n=220, face=-1.571),
                dict(name='Fila da 3ª classe, vante', x=[6.8, 13], z=[79, 84], n=60, face=-1.571), dict(name='Fila da 3ª classe, ré', x=[6.8, 13], z=[-77, -72], n=60, face=-1.571), dict(name='Carregadores e bagagem', x=[10, 13], z=[26, 58], n=36, face=0), dict(name='Plataforma do trem', x=[51.8, 54], y=Y0 + .86, z=[-120, 50], n=120, face=1.571), dict(name='Galeria do galpão', x=[14.4, 16], y=GAL + .02, z=[-104, 100], n=160, face=-1.571)]
pts['shots'] = [dict(name='O navio visto do cais, de baixo', T=-4200, p=[11.6, 6.0, 104], t=[-14, 16, 40], fov=56), dict(name='Chegada do trem e galpão', T=-3600, p=[70, 9.5, 82], t=[38, 7, -30], fov=44), dict(name='Passarela da 1ª classe', T=-2400, p=[7.5, 7.2, 58], t=[4, 9.6, 38], fov=46),
                dict(name='Fila da 3ª classe', T=-1500, p=[11.5, 6.0, 90], t=[0, 6.2, 80], fov=48), dict(name='Do alto, navio e cais inteiros', T=-600, p=[-166, 60, 300], t=[-12, 8, 20], fov=44), dict(name='Largando: rebocadores e lenços', T=60, p=[5.0, 7.2, -128], t=[-14, 13, 40], fov=50)]

# ================================================================ exportação
BIG = {'q_stone', 'q_brick', 'q_roof', 'q_wood', 'q_setts', 'q_slate', 'q_ashlar', 'q_road', 'q_board', 'q_win', 'q_row', 'q_field', 'q_rock', 'q_lime', 'case_b', 'case_k', 'case_c', 'case_w', 'granite', 'hull_b', 'hull_r', 'hull_w', 'c_deck', 'rail_w'}
PORT, TOWN, CALLS = GLB(), GLB(), GLB(); total = {}                                      # a cidade vai em arquivo próprio e chega depois do cais
fitm = mats.make('fit', 'b8b4aa')
ONLY = sys.argv[sys.argv.index('--only') + 1].split(',') if '--only' in sys.argv else None      # para revisar um grupo sem refazer o resto
for name, K in G_.items():
    if ONLY and name not in ONLY:
        continue
    lod = 1 if name in ('oceanic', 'newyork', 'tugs') else 0; G = TOWN if name in ('town', 'north', 'west', 'south') else CALLS if name in CALLS_ else PORT
    big = {}
    for m in sorted({p[0] for p in K.prims if p[0] in BIG}):
        it = [p[:3] for p in split(K, lambda i, q: q == m, lod)]
        if it:
            V, F_, U = clean(*merged(it)); key = {'rail_w': 'hull_w', 'granite': 'q_stone'}.get(m, m); big.setdefault(key, []).append((V, F_, U))
    fit_ = group(K, lambda i, m: m in PAINT and i not in K.thin, lod, paint); o = to_mesh(name, *fit_[:2], None, fitm); bakekit.orient([o], False)
    a = None
    if SPP and G is PORT:
        occ = [to_mesh(f'{name}_{k}', *merged(v)[:2], None, fitm) for k, v in big.items() if k not in ('q_setts',)]; a = ao(o, SPP, [q for q in everyone(o) if q not in occ]); [bpy.data.objects.remove(q) for q in occ]
    V, F_, n, c = shaded(o.data, fit_[2], a, .55); bpy.data.objects.remove(o); t = G.add(f'{name}__fit', 'fit', V[F_].reshape(-1, 3), n.reshape(-1, 3), None, c); total[name] = t
    if K.thin:
        P_, N_, C_ = [], [], []
        for r in sorted({r for i, r in K.thin.items() if K.prims[i][1] in (None, lod)}):
            V, F_, c = group(K, lambda i, m: K.thin.get(i) == r, lod, lambda m: np.r_[paint(m)[:3], r / .0625]); n = corner_normals(V, F_, 180.).reshape(-1, 3)
            P_.append(V[F_].reshape(-1, 3) - n * r); N_.append(n); C_.append(np.repeat(c, 3, 0))
        total[name] += G.add(f'{name}__line', 'line', np.concatenate(P_), np.concatenate(N_), None, np.concatenate(C_))
    for k, it in big.items():
        V, F_, U = merged(it)
        if k in ('q_win', 'q_row'):                                                # texturas com lado de cima: v cresce para baixo no glTF
            U = U * [1, -1] + [0, 1]
        U = np.round(U * 256) / 256                                                # comprime melhor; erro de 2 mm
        if k.startswith('hull'):
            q, inv = np.unique(np.round(V * 200).astype(np.int64), axis=0, return_inverse=True); V2 = np.zeros((len(q), 3)); V2[inv.ravel()] = V; V, F_ = V2, inv.ravel()[F_]
        total[name] += G.add(f'{name}__{k}', k, V[F_].reshape(-1, 3), corner_normals(V, F_, 40.).reshape(-1, 3), U.reshape(-1, 2))
    if any(p[0] in GLASS for p in K.prims):
        V, F_, C_ = group(K, lambda i, m: m in GLASS, lod, glow); total[name] += G.add(f'{name}__glass', 'glass', V[F_].reshape(-1, 3), corner_normals(V, F_, 35.).reshape(-1, 3), None, np.repeat(C_, 3, 0))
    print(name, total[name], flush=True)
S_ = []; col = []                                                             # espuma na linha d'água do Carpathia: faixa com alfa no vértice
for side in (1, -1):
    z0, z1 = C.ends(.3); zs = z0 + (z1 - z0) * (.5 - .5 * np.cos(np.linspace(0, PI, 70)))
    q = [[C.P(z, .3, side) + np.array([side * d, 0, (d * .6 if z > 82 else -d * .8 if z < -78 else 0)]) for z in zs] for d in (-.25, .5, 3.4)]
    for i in range(69):
        for j, (a, b) in enumerate(((1., .85), (.85, 0.))):
            for e, f in ((0, 0), (1, 0), (1, 1), (0, 0), (1, 1), (0, 1)):
                S_.append(q[j + f][i + e]); col.append([1, 1, 1, b if f else a])
S_ = np.array(S_); S_[:, 1] = .42; col = np.array(col); f = np.cross(S_[1::3] - S_[::3], S_[2::3] - S_[::3])[:, 1] < 0
for a in (S_, col):
    a[1::3][f], a[2::3][f] = a[2::3][f].copy(), a[1::3][f].copy()
total['foam'] = PORT.add('carpathia__foam', 'foam', S_, np.tile([[0., 1, 0]], (len(S_), 1)), S_[:, [0, 2]], col)
PORT.save(OUT + '/port-raw.glb'); TOWN.save(OUT + '/town-raw.glb'); CALLS.save(OUT + '/calls-raw.glb'); json.dump(cpts, open(OUT + '/calls-points.json', 'w'), ensure_ascii=False, separators=(',', ':')); json.dump(pts, open(OUT + '/port-points.json', 'w'), ensure_ascii=False, separators=(',', ':')); print('total', sum(total.values()), total)
