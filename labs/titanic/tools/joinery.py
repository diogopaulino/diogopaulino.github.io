"""Marcenaria e forros: paredes apaineladas, colunas, portas, tetos em caixotão, escadas, balaustradas."""
import math
import numpy as np
from kit import *

CORNICE = [(0, 0), (.02, 0), (.03, .03), (.075, .05), (.09, .09), (.13, .12), (.14, .155), (.17, .165), (.17, .2)]
RAIL = [(0, 0), (.018, .005), (.032, .025), (.032, .045), (.02, .06), (0, .065)]
BASE = [(0, 0), (.03, 0), (.03, .14), (.022, .165), (.01, .18), (0, .185)]
FIELD = [(0, 0), (0, .012), (.012, .02), (.03, .018), (.042, .004), (.085, .004), (.12, .016)]
PLAIN = [(0, 0), (0, .01), (.014, .016), (.028, .012), (.034, .002)]


def strip(K, mat, x0, x1, y, prof):
    """Moldura horizontal numa parede local (plano XY, frente +z)."""
    n = len(prof); L = [0]
    for a, b in zip(prof, prof[1:]):
        L.append(L[-1] + math.hypot(b[0] - a[0], b[1] - a[1]))
    K.raw(mat, [(x, y + v, u) for x in (x0, x1) for (u, v) in prof], [(i, n + i, n + i + 1, i + 1) for i in range(n - 1)],
          [((L[i], x0), (L[i], x1), (L[i + 1], x1), (L[i + 1], x0)) for i in range(n - 1)])


def trim(mat):
    """Material entalhado que acompanha a madeira ou o gesso; None quando a sala não leva entalhe."""
    if mat in ('gold', 'plaster_gilt', 'gold_dull'):
        return 'gold_trim'
    for a in ('oak', 'mahogany', 'walnut', 'sycamore'):
        if mat.startswith(a):
            return a + '_trim'
    return 'white_trim' if mat.startswith(('white', 'ceiling', 'plaster')) else None


def carve(K, mat, x0, x1, a, b, row):
    """Faixa entalhada numa parede local: a, b = (relevo, altura) de baixo e de cima; row = nome em TRIM."""
    r0, r1 = TRIM[row]; h = math.hypot(b[0] - a[0], b[1] - a[1]); k = (r1 - r0) / h
    K.raw(mat, [(x0, a[1], a[0]), (x1, a[1], a[0]), (x1, b[1], b[0]), (x0, b[1], b[0])], [(0, 1, 2, 3)], [[(x0 * k, -r1), (x1 * k, -r1), (x1 * k, -r0), (x0 * k, -r0)]])


CORN = [('p', [(0, 0), (.012, 0), (.012, .014), (.014, .016)]), ('leaf', (.014, .016), (.034, .040)), ('p', [(.034, .040), (.037, .042), (.037, .047), (.041, .048)]), ('dentil', (.041, .048), (.041, .078)),
        ('p', [(.041, .078), (.062, .080), (.062, .085), (.065, .086)]), ('egg', (.065, .086), (.094, .118)), ('p', [(.094, .118), (.098, .122), (.126, .124), (.126, .142), (.130, .146)]),
        ('acanthus', (.130, .146), (.168, .190)), ('p', [(.168, .190), (.172, .192), (.172, .200)])]


def cornice(K, mat, x0, x1, y, k=1., gilt=None):
    """Cornija clássica entalhada: folhas d'água, dentículos, óvalos, corona e cimalha de acanto. y = topo; k = escala."""
    t = trim(mat)
    if not t:
        strip(K, mat, x0, x1, y - .2, CORNICE); return
    f = lambda p: (p[0] * k, y - .2 * k + p[1] * k)
    for q in CORN:
        if q[0] == 'p':
            strip(K, mat, x0, x1, 0, [f(p) for p in q[1]])
        else:
            carve(K, trim(gilt) if gilt and q[0] in ('egg', 'leaf') else t, x0, x1, f(q[1]), f(q[2]), q[0])


def wall(K, L, H, mat, ops=(), bay=1.25, dado=.92, cornice=True, frieze=.32, upper=None, pil=None, fillmat=None, prof=FIELD, cmat=None, col=True, lowmat=None):
    """Parede apainelada de 0 a L. ops = [(x0, x1, y0, y1)] vãos abertos. pil = material das pilastras."""
    ops = sorted(ops)
    lowmat = lowmat or mat
    cap = .2 if cornice else 0
    xs = sorted({0, L, *[o[0] for o in ops], *[o[1] for o in ops]})
    for a, b in zip(xs, xs[1:]):
        o = next((o for o in ops if o[0] <= a + 1e-6 and o[1] >= b - 1e-6), None)
        spans = [(0, H)] if not o else [(0, o[2]), (o[3], H)]
        for y0, y1 in spans:
            if y1 - y0 > .02:
                K.quad(lowmat if y1 < dado + .1 else mat, (a, y0, 0), (b, y0, 0), (b, y1, 0), (a, y1, 0))
                if col:
                    K.colbox((a + b) / 2, (y0 + y1) / 2, -.08, b - a, y1 - y0, .16)
        if o:
            low = o[2] > .05
            ring = lambda i, d: [(a - i, o[2] - (i if low else 0), d), (b + i, o[2] - (i if low else 0), d), (b + i, o[3] + i, d), (a - i, o[3] + i, d)]
            casing(K, mat, a, b, o[2], o[3], low)
            if not low and o[3] + .20 < H - cap:                          # verga entalhada sobre a porta
                t = trim(mat); y = o[3] + .115
                if t and H - cap - y > .16:
                    carve(K, t, a - .11, b + .11, (.012, y), (.012, y + .06), 'laurel')
                    strip(K, mat, a - .13, b + .13, y + .06, [(0, 0), (.022, 0), (.030, .012), (.052, .022), (.055, .034), (0, .036)])
            continue
        n = max(1, round((b - a) / bay))
        w = (b - a) / n
        fz = H - cap - frieze
        for i in range(n):
            x = a + i * w
            m = .075 if pil is None else .16
            if w < .34:
                continue
            K.panel(lowmat, x + m, .26, w - 2 * m, dado - .36, prof)
            if upper is not False:
                K.panel(mat, x + m, dado + .14, w - 2 * m, fz - dado - .22, prof, fillmat=fillmat)
            if frieze > .2:
                K.panel(mat, x + m, fz + .05, w - 2 * m, frieze - .1, PLAIN)
        if pil:
            for i in range(n + 1):
                x = a + i * w
                pilaster(K, pil, x, H - cap, .2, 'gold')
        strip(K, lowmat, a, b, 0, BASE)
        dado_rail(K, lowmat, a, b, dado)
        if frieze > .2:
            strip(K, mat, a, b, fz - .04, RAIL)
    if cornice:
        globals()['cornice'](K, cmat or mat, 0, L, H)


def dado_rail(K, mat, a, b, y):
    """Cimalha do lambril: folha d'água entalhada sob o filete."""
    t = trim(mat)
    if not t:
        strip(K, mat, a, b, y, RAIL); return
    strip(K, mat, a, b, y, [(0, -.034), (.008, -.034), (.008, -.026), (.010, -.024)]); carve(K, t, a, b, (.010, y - .024), (.026, y + .002), 'leaf')
    strip(K, mat, a, b, y, [(.026, .002), (.030, .004), (.040, .012), (.042, .024), (.036, .034), (.020, .042), (0, .046)])


def casing(K, mat, a, b, y0, y1, low):
    """Guarnição de vão com três planos e um cordão."""
    ring = lambda i, d: [(a - i, y0 - (i if low else 0), d), (b + i, y0 - (i if low else 0), d), (b + i, y1 + i, d), (a - i, y1 + i, d)]
    P = [(.115, 0), (.115, .034), (.108, .042), (.096, .044), (.088, .034), (.080, .026), (.045, .024), (.041, .018), (.012, .016), (.008, .024), (0, .024), (0, -.16)]
    q = [ring(*p) for p in P]; o = jitter(a, y1); V, F, U = [], [], []
    for i in range(len(q) - 1):
        for k in range(4):
            if k == 0 and not low:
                continue
            j = (k + 1) % 4; c = [np.array(q[i][k]), np.array(q[i][j]), np.array(q[i + 1][j]), np.array(q[i + 1][k])]; ax = 0 if k % 2 == 0 else 1
            F.append(tuple(len(V) + t for t in range(4))); V += c; U.append([(p[1 - ax] + p[2] + o[0], p[ax] + o[1]) for p in c])
    K.raw(mat, V, F, U)


def dent(K, mat, a, b, y, s=.085):
    """Os dentículos agora fazem parte da cornija entalhada; mantido para as salas que chamam a peça avulsa."""
    if not trim(mat):
        n = int((b - a) / s)
        for i in range(n if n <= 260 else 0):
            K.box(mat, a + (i + .5) * (b - a) / n, y, .095, s * .5, .035, .03, faces='xXyZ')


def cap_leaf(k, mat, w):
    """Capitel de pilastra: duas coroas de acanto, volutas e ábaco; topo em y = 0, encostado em z = 0."""
    import ornament as O
    H = .22; d = .055
    k.box(mat, 0, -H - .008, d / 2 + .004, w + .024, .016, d + .012, .003, faces='xXyYZ')
    k.quad(mat, (-w / 2, -H, d - .01), (w / 2, -H, d - .01), (w / 2 + .01, -.03, d + .008), (-w / 2 - .01, -.03, d + .008))
    for s in (-1, 1):
        k.quad(mat, *[(s * w / 2, -H, d - .01), (s * w / 2, -H, 0), (s * (w / 2 + .01), -.03, 0), (s * (w / 2 + .01), -.03, d + .008)][::s])
    for n, y, L, q, z in ((3, -H + .002, .115, w / 3.1, d - .012), (2, -H + .004, .175, w / 2.7, d - .016)):
        for i in range(n):
            with k.at(T((i - (n - 1) / 2) * w / n * 1.02, y, z), R('x', .05)):
                O.leaf(k, mat, L, q, 3, .15, 1.6, .3, 9, 3)
    for s in (-1, 1):
        P = [(s * w * .10, -.115, d), (s * w * .30, -.060, d + .014)] + [(s * (w * .47 - math.cos(a) * r), -.058 + math.sin(a) * r, d + .020) for a, r in zip(np.linspace(math.pi * .5, -math.pi * 1.9, 14), np.linspace(.030, .005, 14))]
        k.tube(mat, P, .008, 6, rs=np.linspace(.006, .009, 16))
    k.box(mat, 0, -.012, d / 2 + .012, w + .062, .024, d + .036, .005, faces='xXyYZ')
    with k.at(T(0, -.030, d + .024)):
        O.rosette(k, mat, .020, 6, 1, .010, 3, 1)


def pilaster(K, mat, x, H, w=.2, cap=None, d=.05):
    """Pilastra canelada com base ática e capitel de folhas; o capitel vai instanciado."""
    K.box(mat, x, .09, d / 2, w + .05, .18, d + .02, .006, faces='xXYZ')
    K.box(mat, x, .195, d / 2, w + .036, .03, d + .014, .010, faces='xXyYZ'); K.box(mat, x, .232, d / 2, w + .016, .022, d + .006, .008, faces='xXyYZ')
    n = 5; hc = .24; o = jitter(x, H, *K.m[:2, 3]); P_ = []                 # caneluras côncavas separadas por filetes
    for i in range(n):
        a, b = x - w / 2 + .012 + (w - .024) * i / n, x - w / 2 + .012 + (w - .024) * (i + 1) / n; g = (b - a) * .14
        P_ += [(a, d), (a + g, d)] + [(a + g + (b - a - 2 * g) * t, d - .009 * math.sin(math.pi * t) ** .7) for t in (.2, .5, .8)] + [(b - g, d)]
    P_ = [(x - w / 2, d)] + P_ + [(x + w / 2, d)]; m = len(P_)
    K.raw(mat, [(px, y, pz) for px, pz in P_ for y in (.243, H - hc)], [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(m - 1)],
          [[(P_[i][0] + o[0], .243 + o[1]), (P_[i + 1][0] + o[0], .243 + o[1]), (P_[i + 1][0] + o[0], H - hc + o[1]), (P_[i][0] + o[0], H - hc + o[1])] for i in range(m - 1)])
    for sx in (-1, 1):
        q = [(x + sx * w / 2, .243, 0), (x + sx * w / 2, .243, d), (x + sx * w / 2, H - hc, d), (x + sx * w / 2, H - hc, 0)]
        K.quad(mat, *(q if sx < 0 else q[::-1]))
    key = f'capitel_{mat}_{round(w * 1000)}'
    K.proto(key, lambda k: __import__('statue').slimmed(lambda q: cap_leaf(q, mat, w), 620)(k)); K.put(key, T(x, H, d - .055))


def column(K, mat, x, z, H, r=.17, cap='gold', flute=16, square=0, y=0, col=True):
    """Coluna: base, fuste canelado e capitel jônico simplificado."""
    if col:
        K.colbox(x, y + H / 2, z, r * 2.5, H, r * 2.5)
    if square:
        K.box(mat, x, y + .15, z, square + .06, .3, square + .06, .012)
        K.box(mat, x, y + H / 2, z, square, H, square, .015)
        for i in range(4):
            with K.at(T(x, y, z), R('y', i * math.pi / 2), T(0, 0, square / 2)):
                K.panel(mat, -square * .34, .42, square * .68, H * .3 - .3, PLAIN); K.panel(mat, -square * .34, H * .3 + .2, square * .68, H * .7 - .55, PLAIN)
                if cap:
                    K.framed(cap, lambda i_: [(math.cos(t) * (.05 - i_), math.sin(t) * (.03 - i_ * .6)) for t in np.linspace(0, TAU, 13)[:-1]], [(0, 0), (.0, .012), (.02, .016)], 0, H * .3 + .06, .0)
        K.sweep(mat, [(x - square / 2, y + H - .2, z + square / 2), (x + square / 2, y + H - .2, z + square / 2), (x + square / 2, y + H - .2, z - square / 2), (x - square / 2, y + H - .2, z - square / 2)],
                [(0, 0), (.02, .02), (.05, .06), (.06, .12), (.09, .15), (.09, .2)], close=True)
        return
    K.box(mat, x, y + .06, z, r * 2.7, .12, r * 2.7, .01)
    K.lathe(mat, [(r * 1.3, .12), (r * 1.34, .16), (r * 1.22, .2), (r * 1.06, .22), (r * 1.14, .25), (r, .29)], 28, x, y, z)
    K.lathe(mat, [(r, .29), (r * .98, H * .4), (r * .88, H - .3)], flute * 4, x, y, z, flute=flute * 2, fdepth=.05)
    K.lathe(mat, [(r * .9, H - .3), (r * 1.0, H - .28), (r * .92, H - .25), (r * 1.15, H - .14), (r * 1.3, H - .1)], 28, x, y, z)
    K.box(mat, x, y + H - .05, z, r * 2.8, .1, r * 2.8, .012)
    if cap:
        for i in range(4):
            with K.at(T(x, y + H - .16, z), R('y', math.pi / 4 + i * math.pi / 2)):
                K.tube(cap, [(0, math.sin(a) * q, r * 1.16 + math.cos(a) * q) for a, q in zip(np.linspace(0, 3.4 * math.pi, 14), np.linspace(.055, .01, 14))], .013, 5)
        K.lathe(cap, [(r * 1.02, H - .285), (r * 1.03, H - .275), (r * 1.0, H - .265)], 28, x, y, z)


def door(K, mat, x, w=1.0, h=2.1, hand=1, metal='brass', glass=None, y=0):
    """Registra a porta do vão (plano XY, frente +z); a folha é modelada em doors.py e abre no app."""
    import doors
    doors.place(K, doors.kind(mat, bool(glass)), x, y, w, h)


def coffers(K, mat, x0, z0, x1, z1, y, nx, nz, bw=.18, bh=.16, inner=PLAIN, fill=None, lamp=None, rose=False, ceil=True):
    """Teto: forro, vigas cruzadas e molduras por caixotão."""
    if ceil:
        K.quad(fill or mat, (x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1))
    dx, dz = (x1 - x0) / nx, (z1 - z0) / nz
    for i in range(nx + 1):
        K.box(mat, x0 + i * dx, y - bh / 2, (z0 + z1) / 2, bw, bh, z1 - z0, .012, faces='xXyzZ')
    for j in range(nz + 1):
        K.box(mat, (x0 + x1) / 2, y - bh / 2, z0 + j * dz, x1 - x0, bh * .98, bw, .012)
    for i in range(nx):
        for j in range(nz):
            cx, cz = x0 + (i + .5) * dx, z0 + (j + .5) * dz
            with K.at(T(cx, y, cz), R('x', math.pi / 2)):
                w, h = dx - bw, dz - bw
                K.sweep(mat, [(-w / 2, -h / 2, 0), (w / 2, -h / 2, 0), (w / 2, h / 2, 0), (-w / 2, h / 2, 0)][::-1], [(0, bh * .9), (-.02, bh * .7), (-.05, bh * .55), (-.06, .02), (-.1, -.004)], close=True, up=(0, 0, 1))
                if rose:
                    r = min(w, h) * .3
                    K.tube(mat, [(math.cos(a) * r, math.sin(a) * r, .0) for a in np.linspace(0, TAU, 33)[:-1]], .02, 6, close=True)
                    for q in range(12):
                        a = TAU * q / 12
                        K.sphere(mat, math.cos(a) * r * .62, math.sin(a) * r * .62, 0, .045, 6, 4, ex=1.0)


def scroll(K, mat, x, y, z, r, turns=1.4, a0=0, hand=1, w=.008, seg=22):
    pts = []
    for t in np.linspace(0, 1, seg):
        a = a0 + hand * t * turns * TAU
        q = r * (1 - .82 * t)
        pts.append((x + math.cos(a) * q, y + math.sin(a) * q, z))
    K.tube(mat, pts, w, 4)
    return pts


def grille(K, w, h, y0=0, iron='wrought', gold='gold'):
    """Painel de ferro forjado Luís XIV com guirlandas de ormolu; plano XY, x de 0 a w."""
    n = max(1, round(w / .62))
    u = w / n
    for i in range(n):
        cx = (i + .5) * u
        c = y0 + h / 2
        r = min(u, h) * .23
        K.tube(iron, [(cx + math.cos(a) * r * .82, c + math.sin(a) * r * 1.25, 0) for a in np.linspace(0, TAU, 19)[:-1]], .008, 4, close=True)
        for sx in (-1, 1):
            for sy in (-1, 1):
                scroll(K, iron, cx + sx * u * .30, c + sy * h * .25, 0, h * .17, 1.35, math.pi / 2 * (1 - sx) + sy * .6, sx * sy, .007, 16)
            K.tube(iron, [(cx + sx * u * .48, y0, 0), (cx + sx * u * .44, c - h * .1, 0), (cx + sx * u * .48, c, 0), (cx + sx * u * .44, c + h * .1, 0), (cx + sx * u * .48, y0 + h, 0)], .008, 4)
        for q in range(10):                                                   # roseta de ormolu: pétalas e miolo
            a = TAU * q / 10
            d = np.array([math.cos(a), math.sin(a), 0])
            K.tube(gold, [np.array([cx, c, .0]) + d * r * .1, np.array([cx, c, .016]) + d * r * .32, np.array([cx, c, .004]) + d * r * .52], .01, 4, rs=[r * .05, r * .1, r * .02])
        K.sphere(gold, cx, c, .008, r * .13, 7, 5)
        n_ = 13
        for k_ in range(n_):                                                  # guirlanda de folhas
            t = -1 + 2 * k_ / (n_ - 1)
            p = np.array([cx + t * u * .33, y0 + h * .93 - (1 - t * t) * h * .15, .006])
            for v in (-1, 1):
                K.tube(gold, [p, p + np.array([v * .012 + .006 * t, -.016, .006])], .005, 4, rs=[.0065, .002])
        for sx in (-1, 1):                                                    # laços e pingentes
            for k_ in range(5):
                K.sphere(gold, cx + sx * u * .335, y0 + h * (.92 - .06 * k_), .006, .011 - .0014 * k_, 5, 4)
            for sy in (-1, 1):
                K.tube(gold, [(cx + sx * u * .36, c + sy * h * .06, .004), (cx + sx * u * .40, c + sy * h * .13, .01), (cx + sx * u * .37, c + sy * h * .2, .004)], .008, 4, rs=[.003, .012, .003])


def newel(K, mat, x, y, z, h=1.18, w=.17, finial=True):
    """Pilarete de carvalho com remate de abacaxi."""
    K.box(mat, x, y + h / 2, z, w, h, w, .012, col=True)
    K.box(mat, x, y + .09, z, w + .05, .18, w + .05, .012)
    for i in range(4):
        with K.at(T(x, y, z), R('y', i * math.pi / 2), T(0, 0, w / 2)):
            K.panel(mat, -w * .36, .24, w * .72, h * .62, PLAIN)
            for q in range(5):
                K.sphere(mat, 0, .34 + q * h * .1, .004, .022 - q * .002, 6, 4)
    K.box(mat, x, y + h + .02, z, w + .07, .045, w + .07, .012)
    if not finial:
        K.box(mat, x, y + h + .055, z, w - .02, .035, w - .02, .01)
        return
    K.lathe(mat, [(.06, h + .04), (.035, h + .07), (.05, h + .09)], 12, x, y, z)
    K.lathe(mat, [(.05, h + .09), (.078, h + .15), (.07, h + .24), (.03, h + .31), (0, h + .335)], 20, x, y, z, flute=12, fdepth=.12)


def handrail(K, mat, pts, w=.1, h=.07):
    prof = [(-w / 2, -h), (-w / 2, -h * .5), (-w * .42, -h * .15), (-w * .2, 0), (w * .2, 0), (w * .42, -h * .15), (w / 2, -h * .5), (w / 2, -h), (-w / 2, -h)]
    K.sweep(mat, pts, prof)


def banister(K, a, b, wood='oak', h=.92, iron='wrought', newels=(1, 1), curb=.16):
    """Balaustrada reta (horizontal ou inclinada) de a até b."""
    a, b = np.array(a, float), np.array(b, float)
    d = b - a
    L = math.hypot(d[0], d[2])
    ang = math.atan2(-d[2], d[0])
    sl = d[1] / L
    sh = np.eye(4); sh[1, 0] = sl
    with K.at(T(*a), R('y', ang), sh):
        K.box(wood, L / 2, curb / 2, 0, L, curb, .11, 0); K.box(wood, L / 2, curb + .012, 0, L, .03, .14, 0)
        grille(K, L, h - curb - .09, curb + .025, iron)
        prof = [(-.05, 0), (-.055, .03), (-.045, .055), (-.02, .07), (.02, .07), (.045, .055), (.055, .03), (.05, 0), (-.05, 0)]
        K.raw(wood, [(x, h - .07 + v, u) for x in (0, L) for u, v in prof], [(i, i + 1, len(prof) + i + 1, len(prof) + i) for i in range(len(prof) - 1)])
        K.colbox(L / 2, h / 2, 0, L, h, .12)
    for f, p in zip(newels, (a, b)):
        if f:
            newel(K, wood, *p)


def steps(K, x0, x1, z0, y0, n, rise, run, dirz=-1, tread='lino_stairs', wood='oak', flare=0.0, nose='brass'):
    """Lance reto: sobe de z0 na direção dirz."""
    for i in range(n):
        z = z0 + dirz * run * i
        y = y0 + rise * (i + 1)
        f = flare * max(0, 1 - i / 3.2) ** 2
        a, b = x0 - f, x1 + f
        zf, zb = z - dirz * .025, z + dirz * run
        K.box(wood, (a + b) / 2, y - rise / 2 - .02, z + dirz * .012, b - a, rise - .04, .024)
        K.box(wood, (a + b) / 2, y - .02, (zf + zb) / 2, b - a, .04, abs(zb - zf), .008)
        K.quad(tread, *([(a + .1, y + .002, zb), (a + .1, y + .002, zf + dirz * .06), (b - .1, y + .002, zf + dirz * .06), (b - .1, y + .002, zb)] if dirz < 0 else
                        [(a + .1, y + .002, zf + dirz * .06), (a + .1, y + .002, zb), (b - .1, y + .002, zb), (b - .1, y + .002, zf + dirz * .06)]))
        K.box(nose, (a + b) / 2, y - .002, zf + dirz * .035, b - a - .2, .008, .045, .002)
    # rampa de colisão
    y1 = y0 + rise * n
    zt = z0 + dirz * run * n
    K.colquad((x0, y0, z0 - dirz * .15), (x1, y0, z0 - dirz * .15), (x1, y1, zt), (x0, y1, zt))


def curtain(K, mat, x, y0, y1, w, z=.05, folds=6, depth=.05, tie=True):
    """Cortina presa de um lado; x = borda externa, w com sinal para dentro."""
    P_ = []
    ys = np.linspace(y1, y0, 12)
    for i in range(folds * 6 + 1):
        t = i / (folds * 6)
        row = []
        for y in ys:
            v = (y - y0) / (y1 - y0)
            k = 1.0 if not tie else (.42 + .58 * min(1, abs(v - .42) / .5) ** .8)
            row.append((x + w * t * k, y, z + depth * (.5 + .5 * math.sin(t * folds * TAU)) * (.7 + .3 * (1 - v))))
        P_.append(row)
    K.grid(mat, P_, flip=w > 0); K.grid(mat, np.array(P_) - np.array([0, 0, .004]), flip=w < 0)


def fireplace(K, mat, w=1.7, h=1.25, d=.3, hearth='iron', glow='ember', surround='marble_red'):
    """Lareira: consoles, friso entalhado, fogo elétrico."""
    K.colbox(0, h / 2, d / 2, w, h, d)
    for sx in (-1, 1):
        K.box(mat, sx * (w / 2 - .13), h * .43, d * .5, .24, h * .86, d, .015)
        with K.at(T(sx * (w / 2 - .13), 0, d)):
            K.panel(mat, -.075, .2, .15, h * .5, PLAIN)
            K.tube(mat, [(0, h * .74 + math.sin(a) * r, .01 + math.cos(a) * r * .5) for a, r in zip(np.linspace(0, 3 * math.pi, 14), np.linspace(.08, .015, 14))], .03, 6)
    K.box(mat, 0, h * .86, d * .5, w, h * .16, d, .012)
    for i in range(13):
        K.sphere(mat, -w * .36 + i * w * .06, h * .86 - .03 * math.sin(math.pi * i / 12), d + .005, .026, 6, 4)
    K.box(mat, 0, h + .0, d * .5 + .03, w + .16, .055, d + .12, .02)
    K.box(surround, 0, h * .39, d * .28, w - .5, h * .78, d * .3)
    K.box('night', 0, h * .3, d * .44, w * .42, h * .56, .02)
    for i in range(9):
        K.rod(hearth, (-w * .19 + i * w * .0475, .08, d * .52), (-w * .19 + i * w * .0475, h * .34, d * .56), .008, 5)
    for i in range(7):
        K.sphere(glow, -w * .15 + i * w * .05, .16 + .03 * (i % 2), d * .48, .055, 7, 5)
    K.box('brass', 0, .04, d + .12, w * .62, .08, .03, .01)


def window(K, x, y, w, h, frame, pane='daylight', nx=2, ny=3, arch=0, z=0):
    """Caixilho com pinázios; pane emissivo atrás."""
    K.panel(frame, x - w / 2 - .08, y - .08, w + .16, h + .16, [(0, 0), (0, .03), (.03, .045), (.07, .03), (.08, .0), (.08, -.05)], fillmat=pane, z=z, fill=False)
    K.quad(pane, (x - w / 2, y, z - .05), (x + w / 2, y, z - .05), (x + w / 2, y + h, z - .05), (x - w / 2, y + h, z - .05), [(0, 0), (1, 0), (1, 1), (0, 1)])
    for i in range(1, nx):
        K.box(frame, x - w / 2 + w * i / nx, y + h / 2, z - .035, .025, h, .03)
    for j in range(1, ny):
        K.box(frame, x, y + h * j / ny, z - .035, w, .025, .03)


def trellis(K, mat, x0, y0, w, h, step=.17, z=.02, t=.014):
    """Treliça diagonal francesa."""
    n = int((w + h) / step)
    for i in range(n + 1):
        c = i * step
        for sgn in (1, -1):
            pts = []
            for u in ((max(0, c - h), min(c, h)), (min(c, w), max(0, c - w))):
                pts.append(u)
            (xa, ya), (xb, yb) = pts
            if sgn < 0:
                xa, xb = w - xa, w - xb
            if abs(xa - xb) < .03:
                continue
            K.rod(mat, (x0 + xa, y0 + ya, z + (.0 if sgn > 0 else t)), (x0 + xb, y0 + yb, z + (.0 if sgn > 0 else t)), t, 4)


def ivy(K, x0, y0, w, h, n, seed=1, z=.05):
    import random
    g = random.Random(seed)
    for s in range(max(1, int(w / .55))):
        x, y = x0 + g.random() * w, y0
        pts = [(x, y, z)]
        a = math.pi / 2
        while y < y0 + h * (.6 + .4 * g.random()) and len(pts) < 24:
            a += (g.random() - .5) * 1.1
            a = max(.5, min(2.6, a))
            x = min(x0 + w, max(x0, x + math.cos(a) * .12)); y += math.sin(a) * .12
            pts.append((x, y, z + g.random() * .03))
        K.tube('trunk', pts, .005, 4)
        for p in pts:
            for q in range(max(1, n)):
                b = g.random() * TAU
                r = .03 + g.random() * .035
                c = np.array(p) + np.array([(g.random() - .5) * .16, (g.random() - .5) * .14, .015 + g.random() * .05])
                u = np.array([math.cos(b), math.sin(b), (g.random() - .5) * .7]) * r
                v = np.array([-math.sin(b), math.cos(b), (g.random() - .5) * .7]) * r
                K.raw('leaf_ivy', [c - u * .5, c + v * .8 - u * .2, c + u * .5 + v * .55, c + u * 1.3, c + u * .5 - v * .55, c - v * .8 - u * .2], [(0, 5, 4, 3, 2, 1)])
