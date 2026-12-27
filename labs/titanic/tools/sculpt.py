"""Esculturas por campo de distância (SDF) + marching cubes: querubim, Honra e Glória, Diana, animais do ginásio."""
import math
import numpy as np
from skimage import measure


class Clay:
    def __init__(self, lo, hi, step):
        self.lo, self.step = np.array(lo, float), step
        n = np.ceil((np.array(hi) - lo) / step).astype(int) + 1
        ax = [lo[i] + np.arange(n[i]) * step for i in range(3)]
        X, Y, Z = np.meshgrid(*ax, indexing='ij')
        self.p = np.stack([X, Y, Z], -1).astype(np.float32)
        self.d = np.full(X.shape, 9., np.float32)

    def _u(self, d, k):
        if k <= 0:
            self.d = np.minimum(self.d, d); return
        h = np.clip(.5 + .5 * (self.d - d) / k, 0, 1)
        self.d = self.d * (1 - h) + d * h - k * h * (1 - h)

    def cone(self, a, b, r1, r2, k=.02):
        a, b = np.array(a, np.float32), np.array(b, np.float32)
        ab = b - a
        t = np.clip(((self.p - a) @ ab) / max(1e-9, ab @ ab), 0, 1)
        d = np.linalg.norm(self.p - a - t[..., None] * ab, axis=-1) - (r1 + (r2 - r1) * t)
        self._u(d, k)

    def limb(self, pts, rs, k=.02):
        for i in range(len(pts) - 1):
            self.cone(pts[i], pts[i + 1], rs[i], rs[i + 1], k if i == 0 else min(k, .012))

    def ell(self, c, r, k=.02, cut=False, rot=None):
        q = self.p - np.array(c, np.float32)
        if rot is not None:
            q = q @ np.array(rot, np.float32)
        r = np.array(r, np.float32)
        l0 = np.linalg.norm(q / r, axis=-1)
        l1 = np.linalg.norm(q / (r * r), axis=-1) + 1e-9
        d = l0 * (l0 - 1) / l1
        if cut:
            h = np.clip(.5 - .5 * (self.d + d) / max(k, 1e-6), 0, 1)
            self.d = self.d * (1 - h) - d * h + k * h * (1 - h)
        else:
            self._u(d, k)

    def disp(self, fn):
        self.d = self.d + fn(self.p[..., 0], self.p[..., 1], self.p[..., 2]).astype(np.float32)

    def plane_cut(self, axis, v, keep=1):
        self.d = np.maximum(self.d, (v - self.p[..., axis]) * keep)

    def mesh(self):
        v, f, _, _ = measure.marching_cubes(self.d, 0, spacing=(self.step,) * 3)
        return v + self.lo, f[:, ::-1]


def decimate(v, f, target):
    import bpy
    me = bpy.data.meshes.new('d'); me.from_pydata(v.tolist(), [], f.tolist())
    o = bpy.data.objects.new('d', me); bpy.context.scene.collection.objects.link(o)
    m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, target / max(1, len(f)))
    dg = bpy.context.evaluated_depsgraph_get()
    e = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    a = np.array([p.co[:] for p in e.vertices]); b = [tuple(p.vertices) for p in e.polygons]
    bpy.data.objects.remove(o)
    return a, b


def add(K, mat, clay, target):
    v, f = clay.mesh()
    v, f = decimate(v, f, target)
    v, f = np.asarray(v, float), np.asarray(f)
    if np.einsum('ij,ij->', v[f[:, 0]], np.cross(v[f[:, 1]], v[f[:, 2]])) < 0:
        f = f[:, ::-1]
    K.raw(mat, v, f.tolist())


def face(c, h, y, z, s, front=1):
    """Feições sobre a cabeça centrada em (h, y, z)."""
    c.ell((h, y + .004 * s, z + .092 * s * front), (.013 * s, .028 * s, .02 * s), .012 * s)            # nariz
    c.ell((h, y - .05 * s, z + .078 * s * front), (.03 * s, .013 * s, .018 * s), .01 * s)               # boca
    c.ell((h, y - .085 * s, z + .062 * s * front), (.026 * s, .02 * s, .024 * s), .02 * s)              # queixo
    for q in (-1, 1):
        c.ell((h + q * .037 * s, y + .022 * s, z + .1 * s * front), (.02 * s, .013 * s, .016 * s), .012 * s, cut=True)
        c.ell((h + q * .037 * s, y + .02 * s, z + .078 * s * front), (.014 * s, .009 * s, .012 * s), .004 * s)


def cherub(K, mat='bronze'):
    """Querubim de bronze do pilarete central, 0,78 m com a tocha; base em y = 0, frente +z."""
    c = Clay((-.3, -.0, -.24), (.3, .8, .26), .0052)
    c.ell((0, .02, 0), (.11, .035, .11), .01)
    c.limb([(-.045, .05, .0), (-.05, .15, .018), (-.045, .27, 0)], [.026, .037, .052], .02)       # perna de apoio
    c.limb([(.05, .06, -.045), (.075, .16, .03), (.045, .27, .005)], [.023, .035, .052], .02)     # perna livre
    c.ell((-.047, .042, .032), (.022, .016, .045), .015); c.ell((.055, .046, -.015), (.02, .016, .042), .015)
    c.ell((0, .29, 0), (.082, .062, .068), .03)
    c.ell((0, .345, .012), (.072, .07, .066), .03)                                               # barriga
    c.ell((0, .425, .0), (.078, .062, .056), .03)
    c.limb([(-.07, .455, 0), (-.125, .52, .01), (-.13, .64, .045)], [.034, .03, .022], .02)       # braço erguido
    c.ell((-.13, .655, .05), (.022, .026, .022), .01)
    c.limb([(.07, .455, 0), (.125, .385, .01), (.09, .315, .075)], [.034, .029, .021], .02)
    c.ell((.083, .308, .083), (.02, .022, .02), .01)
    c.cone((0, .47, 0), (0, .505, .005), .034, .03, .02)
    c.ell((0, .565, .008), (.068, .078, .074), .015)
    for q in (-1, 1):
        c.ell((q * .032, .545, .058), (.026, .024, .02), .015)
    face(c, 0, .565, .008, .78)
    rng = np.random.RandomState(3)                                                               # cachos
    for i in range(46):
        a, b = rng.rand() * 2 * math.pi, .15 + rng.rand() * 1.25
        d = np.array([math.cos(a) * math.cos(b), math.sin(b), math.sin(a) * math.cos(b)])
        if d[2] > .45 and d[1] < .62:
            continue
        c.ell((d[0] * .066, .572 + d[1] * .078, .004 + d[2] * .07), (.018,) * 3, .004)
    pts = [(-.09, .34, .05), (-.02, .29, .083), (.06, .27, .075), (.095, .29, .0), (.05, .3, -.075), (-.03, .31, -.08), (-.085, .34, -.02)]   # panejamento
    c.limb(pts, [.014, .022, .024, .022, .02, .018, .014], .01)
    c.limb([(.09, .3, -.03), (.12, .2, -.06), (.11, .09, -.07)], [.028, .03, .02], .012)
    add(K, mat, c, 9000)
    K.lathe(mat, [(.135, 0), (.14, .012), (.125, .022), (.13, .03), (.1, .035)], 24, 0, -.005, 0)
    for q in (-1, 1):                                                                            # asas
        for i in range(6):
            t = i / 5
            a = math.radians(25 + 95 * t)
            L = .19 - .07 * t
            p0 = np.array([q * .035, .43, -.055])
            p1 = p0 + np.array([q * math.sin(a) * L * .85, math.cos(a) * L, -.05 - .02 * t])
            K.tube(mat, [p0, p0 * .5 + p1 * .5 + np.array([0, .012, -.01]), p1], .014, 6, rs=[.012, .02, .005])
    with K.at(np.array([[1, 0, 0, -.13], [0, 1, 0, .60], [0, 0, 1, .045], [0, 0, 0, 1.]])):       # tocha
        K.lathe(mat, [(.006, 0), (.012, .03), (.012, .08), (.02, .1), (.012, .115), (.03, .15), (.04, .165), (.034, .17)], 14)
        K.lathe('milkglass', [(.03, .165), (.043, .2), (.036, .245), (.016, .285), (.002, .3)], 14, flute=7, fdepth=.12)


def angel(hand, write):
    """Figura alada em meio-relevo, 1,02 m; hand = +1 olha para +x. write = Honra (tábua e estilete)."""
    c = Clay((-.36, 0, -.05), (.36, 1.1, .17), .0068)
    q = hand
    c.limb([(-.03 * q, .04, .03), (-.02 * q, .28, .04), (-.02 * q, .52, .03)], [.05, .06, .085], .04)
    c.limb([(.075 * q, .07, .05), (.09 * q, .3, .075), (.02 * q, .52, .04)], [.035, .055, .08], .04)
    c.ell((0, .54, .03), (.105, .1, .07), .04)
    c.ell((.0, .68, .03), (.078, .09, .058), .04)
    c.ell((-.0, .78, .035), (.092, .075, .06), .03)
    for s in (-1, 1):
        c.ell((s * .038, .775, .085), (.034, .034, .03), .02)
    c.cone((.0, .84, .03), (.01 * q, .885, .035), .03, .026, .02)
    c.ell((.02 * q, .935, .04), (.048, .06, .056), .01)
    face(c, .034 * q, .935, .03, .62)
    c.ell((-.02 * q, .96, .02), (.052, .05, .055), .012); c.ell((-.06 * q, .955, .01), (.025, .025, .025), .012)
    if write:
        c.limb([(.085 * q, .81, .04), (.15 * q, .7, .08), (.2 * q, .75, .1)], [.034, .028, .02], .02)
        c.limb([(-.08 * q, .81, .05), (-.03 * q, .69, .11), (.1 * q, .72, .13)], [.034, .028, .019], .02)
    else:
        c.limb([(.085 * q, .81, .04), (.17 * q, .85, .06), (.25 * q, .97, .07)], [.034, .028, .019], .02)
        c.limb([(-.08 * q, .81, .04), (-.15 * q, .69, .06), (-.16 * q, .55, .08)], [.034, .028, .02], .02)
    base = c.d.copy()
    # quíton: saia até os pés com pregas verticais, cinto e barra
    x, y, z = (c.p[..., i] for i in range(3))
    w = .105 + .075 * np.clip((.6 - y) / .6, 0, 1)
    sway = .02 * q * np.sin(y * 4)
    th = np.arctan2(z - .01, x - sway)
    skirt = np.sqrt(((x - sway) / 1.) ** 2 + ((z - .015) / .62) ** 2) - w - .008 * np.sin(th * 17 + y * 6) * np.clip((.66 - y) / .3, 0, 1)
    skirt = np.maximum(skirt * .7, np.maximum(y - .66, .035 - y))
    c._u(skirt.astype(np.float32), .02)
    c.disp(lambda x, y, z: -.0035 * np.sin((x + .3 * y * q) * 95) * ((y > .62) & (y < .84)) * (np.abs(x) < .1))
    c.limb([(-.1, .665, .03), (0, .655, .1), (.1, .665, .03)], [.012, .012, .012], .006)
    c.plane_cut(2, -.02, 1)
    return c


def wing(K, mat, x, y, z, q, L=.5):
    """Asa em leque de penas; q = lado."""
    for row, (n, r, w) in enumerate(((11, 1., .026), (9, .62, .03), (6, .36, .034))):
        for i in range(n):
            t = i / (n - 1)
            a = math.radians(4 + 120 * t ** 1.15)
            l = L * r * (1 - .42 * t)
            d = np.array([q * math.sin(a), math.cos(a), 0])
            p0 = np.array([x, y, z + row * .011])
            K.tube(mat, [p0 + d * l * .15, p0 + d * l * .55 + [0, .01, .012], p0 + d * l], w, 6, rs=[w * .5, w, w * .25])


def honour_glory(K, wood='oak_carved'):
    """Painel "Honour and Glory crowning Time": base em y = 0, centro x = 0, frente +z; 1,56 x 2,42 m."""
    from joinery import scroll, PLAIN
    W, H = 1.02, 1.9
    fn = K.arch(W, H, 20)
    K.framed(wood, lambda i: [(p[0], p[1] + .28) for p in fn(i)], [(-.11, 0), (-.11, .05), (-.085, .07), (-.05, .065), (-.03, .045), (-.012, .05), (0, .03), (0, -.035)], fill=True)
    for a in np.linspace(0, math.pi, 27):                                                        # óvulos da arquivolta
        K.sphere(wood, math.cos(a) * (W / 2 + .042), .28 + H - W / 2 + math.sin(a) * (W / 2 + .042), .062, .02, 7, 5)
    for s in (-1, 1):                                                                             # pilastras compósitas
        x = s * (W / 2 + .19)
        K.box(wood, x, .15, .05, .24, .3, .1, .012); K.box(wood, x, .33, .045, .2, .06, .09, .012)
        P_ = [(x - .08 + .16 * i / 24, .045 + .026 - .011 * (.5 - .5 * math.cos(math.tau * i / 24 * 5)) ** .7) for i in range(25)]
        K.raw(wood, [(a, y, b) for a, b in P_ for y in (.36, 1.52)], [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(24)])
        K.box(wood, x, .94, .02, .165, 1.16, .05)
        for h in np.linspace(.62, 1.42, 9):                                                       # festão de frutas
            K.sphere(wood, x + .015 * math.sin(h * 40), h, .078, .024 + .008 * math.sin(h * 9), 7, 5)
        K.box(wood, x, 1.55, .05, .2, .05, .1, .012)
        for r in range(2):
            for i in range(5):                                                                    # folhas de acanto
                a = (i - 2) * .32
                K.tube(wood, [(x + a * .22, 1.58 + r * .06, .08), (x + a * .3, 1.64 + r * .06, .105), (x + a * .36, 1.67 + r * .06, .135)], .02, 5, rs=[.018, .021, .008])
        for v in (-1, 1):
            scroll(K, wood, x + v * .085, 1.755, .11, .05, 1.5, math.pi / 2, v, .013, 18)
        K.sphere(wood, x, 1.745, .115, .036, 10, 8, sy=1.15); 
        for v in (-1, 1):
            for i in range(3):
                K.tube(wood, [(x + v * .03, 1.735, .11), (x + v * (.075 - i * .008), 1.75 + .018 * i, .115)], .011, 5, rs=[.013, .005])
        K.box(wood, x, 1.84, .06, .27, .045, .14, .012)
    K.box(wood, 0, .15, .03, W + .02, .3, .06, .01)
    K.panel(wood, -W / 2 + .05, .05, W - .1, .19, PLAIN, z=.06)
    for s in (-1, 1):                                                                             # grifos sentados, simplificados
        K.tube(wood, [(s * .36, .09, .08), (s * .3, .12, .09), (s * .24, .2, .09), (s * .2, .215, .1)], .02, 7, rs=[.026, .03, .02, .014])
        scroll(K, wood, s * .1, .145, .07, .055, 1.4, 0, s, .01, 16)
    # entablamento e coroamento
    K.sweep(wood, [(W / 2 + .36, 2.3, .0), (W / 2 + .36, 2.3, .1), (-W / 2 - .36, 2.3, .1), (-W / 2 - .36, 2.3, .0)][::-1], [(0, 0), (.015, .02), (.02, .05), (.06, .08), (.07, .12), (.07, .14), (-.1, .14)])
    for s in (-1, 1):                                                                             # tímpanos
        for i in range(6):
            t = i / 5
            K.tube(wood, [(s * (.6 - .05 * t), 1.98 + .05 * i, .02), (s * (.47 + .02 * i), 2.12 + .025 * i, .04)], .016, 5, rs=[.02, .008])
        scroll(K, wood, s * .56, 2.17, .04, .07, 1.5, 0, s, .012, 18)
        K.box(wood, s * .7, 2.08, .02, .02, .4, .04)
    K.quad(wood, (-W / 2 - .3, 1.86, .012), (W / 2 + .3, 1.86, .012), (W / 2 + .3, 2.3, .012), (-W / 2 - .3, 2.3, .012))
    # figuras, estípite e relógio
    for s, wr in ((-1, True), (1, False)):
        c = angel(-s, wr)
        with K.at(np.array([[1, 0, 0, s * .27], [0, 1, 0, .31], [0, 0, 1, -.02], [0, 0, 0, 1.]])):
            add(K, wood, c, 11000)
            wing(K, wood, s * .05, .74, .0, s, .52)
            wing(K, wood, -s * .0, .78, -.008, -s, .34)
            if wr:
                K.box(wood, .19, .76, .125, .15, .2, .018, .006)
                K.sphere(wood, -.05, .06, .11, .062, 14, 10)
            else:
                for i in range(9):
                    t = i / 8
                    K.tube(wood, [(-.24 + .01 * i, .92 + .03 * i, .08), (-.3 + .02 * i, 1.0 + .036 * i, .09)], .008, 4, rs=[.01, .003])
                    K.tube(wood, [(-.24 + .01 * i, .92 + .03 * i, .08), (-.17 + .008 * i, .99 + .036 * i, .09)], .008, 4, rs=[.01, .003])
                K.tube(wood, [(-.1 + math.cos(a) * .065, .09 + math.sin(a) * .065, .12) for a in np.linspace(0, math.tau, 17)[:-1]], .016, 6, close=True)
    K.box(wood, 0, .34, .055, .2, .08, .11, .01)
    K.raw(wood, [(sx * w, y, z) for y, w in ((.38, .055), (1.0, .095)) for sx, z in ((-1, 0), (-1, .1), (1, .1), (1, 0))], [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6)])
    for h in np.linspace(.5, .93, 6):
        K.sphere(wood, 0, h, .105, .03 - .02 * abs(h - .72), 8, 6)
    K.box(wood, 0, 1.02, .055, .24, .04, .12, .01)
    from kit import R, T
    with K.at(T(0, 1.2, .0), R('x', math.pi / 2)):
        K.lathe('gold', [(.175, 0), (.175, .1), (.16, .125), (.145, .118), (.14, .1)], 40)
    K.poly('clock', [(math.cos(a) * .142, 1.2 + math.sin(a) * .142, .114) for a in np.linspace(0, math.tau, 41)[:-1]], [(.5 + math.cos(a) * .5, .5 + math.sin(a) * .5) for a in np.linspace(0, math.tau, 41)[:-1]])
    for a, l, w in ((math.radians(90 - 5.67 * 0 - (11 + 40 / 60) * 30), .075, .008), (math.radians(90 - 40 * 6), .115, .005)):
        d = np.array([math.cos(a), math.sin(a), 0]); n = np.array([-d[1], d[0], 0])
        K.quad('bakelite', *(np.array([0, 1.2, .118]) + x for x in (-d * .02 - n * w, d * l - n * w * .3, d * l + n * w * .3, -d * .02 + n * w)))
    for i in range(14):                                                                          # coroa de louros sobre o relógio
        a = math.radians(20 + 140 * i / 13)
        K.sphere(wood, math.cos(a) * .2, 1.2 + math.sin(a) * .2, .06, .022, 6, 4)


def venus(K, mat, target=9000):
    """Estatueta de Diana (1 m de altura; usar com S())."""
    c = angel(1, False)
    add(K, mat, c, target)


def camel(K):
    """Camelo elétrico do ginásio: cela de couro sobre mecanismo."""
    pass
