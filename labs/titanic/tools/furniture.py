"""Móveis e luminárias dos cômodos. Frente dos assentos = +z, origem no chão."""
import math
import random
import numpy as np
from kit import *

rnd = random.Random(12)


def leg(k, m, x, z, h, r=.022, turned=True):
    if turned:
        k.lathe(m, [(r * .7, 0), (r * 1.1, .02), (r * .8, h * .1), (r * 1.3, h * .45), (r * .8, h * .55), (r * 1.25, h * .7), (r * 1.25, h)], 8, x, 0, z)
    else:
        k.box(m, x, h / 2, z, r * 2, h, r * 2, .006)


def cushion(k, m, x, y, z, w, h, d, r=.05):
    """Almofada com topo abaulado."""
    n = 6
    P_ = []
    for i in range(n + 1):
        row = []
        for j in range(n + 1):
            u, v = i / n * 2 - 1, j / n * 2 - 1
            e = (1 - abs(u) ** 6) ** .5 * (1 - abs(v) ** 6) ** .5
            row.append((x + u * w / 2, y + h * (.35 + .65 * e), z + v * d / 2))
        P_.append(row)
    k.grid(m, P_, flip=True)
    k.box(m, x, y + h * .18, z, w, h * .36, d, min(r, h * .17))


def bunk_bed(k, y, w=.64, z0=-.94, z1=.94, blanket='blanket'):
    """Roupa de cama de beliche: colchão, manta assentada sobre ele, dobra do lençol e travesseiro. Topo do colchão em y."""
    def drape(m, a, b, up, hem, rows=22, wr=.004):
        P_ = []
        for i in range(rows + 1):
            z = a + (b - a) * i / rows; row = []
            for j in range(25):
                q = j / 24 * 2 - 1; s_ = min(1, abs(q) / .8)                     # .8 da largura é topo; o resto desce pela lateral
                x = math.copysign(s_ * w / 2, q); d = max(0, abs(q) - .8) / .2
                r = .035 * (1 - math.sqrt(max(0, 1 - max(0, s_ - .86) ** 2 / .0196)))
                yy = y + up - r - d * hem + wr * math.sin(z * 23 + q * 3) * math.sin(q * 5 + z * 7) * (1 - d)
                row.append((x + math.copysign(up * (.5 + .5 * d), q) * (abs(q) > .74), yy, z))
            P_.append(row)
        k.grid(m, P_, flip=True)
    k.box('sheet', 0, y - .07, (z0 + z1) / 2, w, .13, z1 - z0, .03)
    drape(blanket, -.42, z1 + .004, .014, .1)
    drape('sheet', -.5, -.24, .02, .1, 6, .003)
    R_ = []                                                                   # travesseiro: superelipsoide achatado, bicos nos cantos
    for i in range(17):
        t = -math.pi / 2 + math.pi * i / 16; row = []
        for j in range(33):
            a = -math.pi + 2 * math.pi * j / 32; f = lambda c, e: math.copysign(abs(c) ** e, c)
            u, v = f(math.cos(a), .42), f(math.sin(a), .42); rr = math.cos(t) ** .62
            sag = 1 - .2 * math.exp(-((u * rr) ** 2 * 3 + (v * rr) ** 2 * 4))
            row.append((u * rr * .25, y + .048 + math.sin(t) * .062 * (sag if t > 0 else 1), -.71 + v * rr * .165))
        R_.append(row)
    k.grid('sheet', R_, flip=True)


def dining_chair(k):
    """Cadeira do salão de jantar: carvalho entalhado e couro verde."""
    for x in (-.21, .21):
        leg(k, 'oak_carved', x, .2, .43, .026); k.box('oak_carved', x, .5, -.21, .045, 1.0, .045, .008)
        k.box('oak_carved', x, .14, 0, .03, .03, .4)
        k.tube('oak_carved', [(x * 1.12, .66, -.2), (x * 1.18, .68, 0), (x * 1.18, .655, .16)], .022, 6)
        k.box('oak_carved', x * 1.14, .54, .14, .035, .22, .035)
    k.box('oak_carved', 0, .43, 0, .5, .06, .48, .01)
    cushion(k, 'leather_green', 0, .455, .01, .46, .085, .43)
    k.box('oak_carved', 0, .98, -.215, .48, .1, .04, .015)
    k.framed('oak_carved', Kit.arch(.4, .16, 8, .1), [(0, 0), (0, .035), (.02, .035)], 0, 1.0, -.235)
    k.box('oak_carved', 0, .54, -.215, .4, .04, .035)
    with k.at(T(0, .76, -.2)):
        k.box('leather_green', 0, 0, 0, .36, .38, .06, .025)


def wicker_chair(k, m='wicker'):
    """Poltrona de vime de encosto curvo."""
    n = 14
    P_, Q = [], []
    for i in range(n + 1):
        a = math.pi * (i / n) * 1.1 - .05 * math.pi
        x, z = math.cos(a) * .32, -math.sin(a) * .3 + .02
        t = math.sin(max(0, min(math.pi, a)))
        h = .62 + .3 * t ** 1.5
        P_.append([(x, .06, z), (x * 1.05, .4, z * 1.05), (x * 1.16, h, z * 1.2 - .05 * t)])
        Q.append((x * 1.16, h, z * 1.2 - .05 * t))
    k.grid(m, P_); k.grid(m, np.array(P_) * np.array([.93, 1, .93]) + np.array([0, .0, .01]), flip=True)
    k.tube(m, Q, .028, 7)
    k.box(m, 0, .38, .05, .56, .06, .5, .02)
    cushion(k, 'velvet_green' if m == 'wicker' else 'linen', 0, .4, .06, .5, .08, .46)
    k.quad(m, (-.32, .06, .29), (.32, .06, .29), (.29, .38, .3), (-.29, .38, .3))
    for x in (-.27, .27):
        k.cyl(m, x, 0, .26, .02, .1, 6)


def round_table(k, m='wicker', r=.36, h=.7):
    k.lathe(m, [(r * .98, 0), (r, .015), (r, .035), (r * .97, .045), (0, .045)], 24, 0, h - .045, 0)
    k.lathe(m, [(.2, 0), (.19, .03), (.05, .08), (.045, h * .5), (.06, h * .6), (.05, h - .1), (.16, h - .045)], 12)


def club_chair(k, m='leather_red', w='mahogany'):
    """Poltrona capitonê do salão de fumar."""
    cushion(k, m, 0, .28, .04, .54, .18, .56)
    k.box(m, 0, .22, .0, .6, .16, .64, .04)
    n = 12
    A, B = [], []
    for i in range(n + 1):
        a = math.pi * (i / n)
        c, s = math.cos(a), math.sin(a)
        h = .62 + .2 * s ** 2
        z = -s * .36 + .05 if s > .02 else .3
        A.append([(c * .28, .3, -s * .24 + .04), (c * .3, h - .05, -s * .27 + .03)])
        B.append([(c * .4, .14, -s * .36 + .03), (c * .42, h - .05, -s * .39 + .02)])
    k.grid(m, A, flip=True); k.grid(m, B)
    top_ = [((A[i][1][0] + B[i][1][0]) / 2, A[i][1][1] + .02, (A[i][1][2] + B[i][1][2]) / 2) for i in range(n + 1)]
    k.tube(m, [(.36, .6, .3)] + top_ + [(-.36, .6, .3)], .068, 9)
    for sx in (-1, 1):
        k.box(m, sx * .36, .38, .17, .12, .46, .3, .04)
        leg(k, w, sx * .28, .27, .14, .03); leg(k, w, sx * .27, -.26, .14, .03)
    for r_ in range(2):
        for i in range(2, n - 1, 2):
            p = A[i]
            k.sphere('brass', p[0][0] * 1.02, .42 + r_ * .13, p[0][2] - .012, .009, 5, 3)


def table_sq(k, m='mahogany', w=.74, h=.7, top='mahogany'):
    k.box(top, 0, h - .02, 0, w, .04, w, .012); k.box(m, 0, h - .08, 0, w * .88, .09, w * .88, .01)
    for a, b, c, d in ((0, w / 2, w, .02), (0, -w / 2, w, .02), (w / 2, 0, .02, w), (-w / 2, 0, .02, w)):
        k.box(m, a, h + .005, b, c, .03, d, .006)
    for x in (-1, 1):
        for z in (-1, 1):
            leg(k, m, x * w * .38, z * w * .38, h - .08, .03)
    k.box(m, 0, .16, 0, w * .76, .03, .05); k.box(m, 0, .16, 0, .05, .03, w * .76)


def lamp_table(k, shade='shade_rose', h=.42):
    k.lathe('brass', [(.075, 0), (.08, .012), (.03, .03), (.014, .06), (.02, .12), (.011, .16), (.011, h - .1)], 12)
    k.lathe(shade, [(.115, h - .15), (.07, h)], 16); k.lathe(shade, [(.07, h), (.012, h + .012)], 16)
    k.sphere('bulb', 0, h - .1, 0, .022, 8, 5)


def setting(k, a, r):
    """Um lugar à mesa: prato, talheres, guardanapo e taça."""
    with k.at(R('y', a), T(0, 0, r)):
        k.lathe('porcelain', [(.0, .006), (.075, .006), (.12, .016), (.128, .02), (.12, .017), (.075, .009), (0, .009)], 18)
        k.lathe('porcelain_blue', [(.122, .019), (.108, .0165)], 18)
        for x, w in ((-.155, .012), (-.18, .012), (.155, .014), (.18, .012)):
            k.box('silver', x, .004, 0, w, .004, .19, .001)
        with k.at(T(0, .02, 0)):
            k.lathe('linen', [(.05, 0), (.034, .05), (.002, .13)], 5)
        for x, h, q in ((.13, .15, .03), (.19, .12, .026)):
            k.lathe('crystal', [(.028, 0), (.004, .006), (.004, h * .5), (q * .7, h * .58), (q, h * .8), (q * .86, h)], 10, x, 0, -.15)


def dining_table(n):
    def f(k):
        """Mesa redonda (4 a 6) ou oval (8), toalha de linho até o meio."""
        rx, rz = {4: (.56, .56), 6: (.72, .72), 8: (1.32, .62)}[n]
        k.lathe('linen', [(1.012, .752), (1, .76), (0, .76)], 40, 0, 0, 0, ex=rx, ez=rz)
        # caimento com pregas
        P_ = []
        seg = 72
        for i in range(seg + 1):
            t = TAU * i / seg
            w = math.sin(t * (12 if n < 8 else 16)) * .022
            c, s = math.cos(t), math.sin(t)
            P_.append([(c * rx * 1.012, .752, s * rz * 1.012), (c * (rx * 1.02 + w * .5), .6, s * (rz * 1.02 + w * .5)), (c * (rx * 1.05 + w * 1.5), .42, s * (rz * 1.05 + w * 1.5))])
        k.grid('linen', P_, flip=False)
        for x in ((0,) if n < 8 else (-.6, .6)):
            k.lathe('iron', [(.24, 0), (.22, .04), (.05, .1), (.05, .72)], 12, x, 0, 0)
        with k.at(T(0, .765, 0)):
            if n < 8:
                for i in range(n):
                    setting(k, TAU * i / n, rx - .17)
                with k.at(T(0, 0, 0)):
                    lamp_table(k)
            else:
                for i in range(3):
                    for sz in (0, math.pi):
                        with k.at(R('y', sz), T(-.62 + i * .62, 0, 0)):
                            setting(k, 0, .43)
                for sx in (1, -1):
                    setting(k, sx * math.pi / 2, 1.12)
                for x in (-.45, .45):
                    with k.at(T(x, 0, 0)):
                        lamp_table(k)
            k.lathe('silver', [(.09, 0), (.1, .01), (.02, .03), (.02, .06), (.11, .1), (.12, .12), (.1, .11)], 16, .0 if n == 8 else .2, 0, .0 if n == 8 else .12)
    return f


def palm(k, h=1.7, seed=1, pot='porcelain', n=13):
    """Palmeira kentia em vaso."""
    g = random.Random(seed)
    k.lathe(pot, [(.12, 0), (.16, .03), (.21, .3), (.225, .33), (.205, .33), (.19, .29), (0, .28)], 18)
    k.lathe('soil', [(.195, .285), (0, .3)], 12)
    for i in range(n):
        a = TAU * i * .382 + g.random() * .3
        up = .55 + .45 * (i / n)
        L_ = h * (.5 + .32 * g.random())
        reach = .28 + .5 * (1 - i / n)
        pts = []
        for t in np.linspace(0, 1, 9):
            r = reach * L_ * t ** 1.3
            y = .3 + L_ * up * (t * 1.25 - .55 * t ** 2.6)
            pts.append(np.array([math.cos(a) * r, y, math.sin(a) * r]))
        k.tube('leaf', pts, .006, 4, rs=np.linspace(.011, .003, 9))
        side = np.array([-math.sin(a), 0, math.cos(a)])
        for j in range(3, 9):
            for sub in (0, .5):
                if j + sub > 8:
                    continue
                q = pts[j] if not sub else (pts[j] + pts[min(8, j + 1)]) / 2
                d = pts[min(8, j + 1)] - pts[j - 1]; d /= np.linalg.norm(d)
                ll = .34 * math.sin(math.pi * min(1, (j + sub - 2) / 7.2)) ** .6 + .06
                for s in (-1, 1):
                    v = side * s * .8 + d * .6; v /= np.linalg.norm(v)
                    e = q + v * ll + np.array([0, -.45 * ll, 0])
                    m = q + v * ll * .5 + np.array([0, .02, 0])
                    w = d * .014
                    k.raw('leaf', [q - w * .4, m - w, e, m + w, q + w * .4], [(0, 1, 2, 3, 4)])


def ceiling_lamp(k, r=.2, m='brass'):
    """Plafonier de ormolu com cristal leitoso. Origem no teto."""
    k.lathe(m, [(.02, -.03), (r * .5, -.02), (r * 1.08, -.035), (r * 1.12, -.02), (r * 1.05, 0)], 24)
    k.lathe('milkglass', [(.002, -.03 - r * .55), (r * .5, -.03 - r * .46), (r * .85, -.03 - r * .22), (r, -.035)], 24)
    k.lathe(m, [(.002, -.07 - r * .55), (.016, -.055 - r * .55), (.02, -.03 - r * .54)], 10)


def sconce(k, n=2, m='gold', shade='shade_cream'):
    """Arandela: placa e braços com velas elétricas. Origem na parede, frente +z."""
    k.framed(m, lambda i: [(math.cos(t) * (.055 - i), math.sin(t) * (.12 - i)) for t in np.linspace(0, TAU, 17)[:-1]], [(0, 0), (.0, .015), (.02, .022)])
    for i in range(n):
        x = (i - (n - 1) / 2) * .22
        k.tube(m, [(0, -.03, .02), (x * .5, -.08, .07), (x, -.03, .12), (x, .02, .12)], .009, 6)
        k.lathe(m, [(.012, .02), (.032, .035), (.03, .045)], 10, x, 0, .12)
        k.cyl('porcelain', x, .045, .12, .01, .07, 6)
        k.lathe(shade, [(.062, .09), (.034, .18)], 12, x, 0, .12)


def bed(k, w=1.2, l=2.0, m='brass', cover='velvet_rose'):
    for z, h in ((-l / 2, 1.3), (l / 2, .95)):
        for x in (-w / 2, w / 2):
            k.cyl(m, x, 0, z, .024, h, 10); k.sphere(m, x, h + .03, z, .045, 10, 7)
        for y in (.36, h - .1):
            k.rod(m, (-w / 2, y, z), (w / 2, y, z), .016, 8)
        for i in range(1, 8):
            x = -w / 2 + w * i / 8
            k.rod(m, (x, .36, z), (x, h - .1, z), .008, 6)
        k.tube(m, [(math.cos(a) * w * .28, h - .1 + math.sin(a) * .16, z) for a in np.linspace(0, math.pi, 13)], .012, 7)
    k.box('white', 0, .3, 0, w - .06, .1, l - .06)
    cushion(k, 'linen', 0, .34, 0, w - .04, .24, l - .08)
    cushion(k, cover, 0, .4, .22, w + .02, .21, l - .52)
    k.quad(cover, (w / 2 + .012, .47, l / 2 - .06), (w / 2 + .012, .47, -l / 2 + .5), (w / 2 + .03, .2, -l / 2 + .5), (w / 2 + .03, .2, l / 2 - .06))
    k.quad(cover, (-w / 2 - .012, .47, -l / 2 + .5), (-w / 2 - .012, .47, l / 2 - .06), (-w / 2 - .03, .2, l / 2 - .06), (-w / 2 - .03, .2, -l / 2 + .5))
    for x in ((-w * .22, w * .22) if w > 1.3 else (0,)):
        cushion(k, 'linen', x, .55, -l / 2 + .27, .56, .15, .36)


def deckchair(k):
    """Espreguiçadeira de teca com assento de palhinha."""
    for x in (-.29, .29):
        k.tube('teak', [(x, .3, .95), (x, .34, .2), (x, .36, -.1), (x, .92, -.62)], .018, 5)
        k.rod('teak', (x, 0, .8), (x, .32, .55), .018, 5); k.rod('teak', (x, 0, -.42), (x, .36, -.05), .018, 5)
        k.tube('teak', [(x * 1.06, .56, -.3), (x * 1.08, .57, 0), (x * 1.06, .55, .22)], .02, 5); k.rod('teak', (x * 1.06, .34, .15), (x * 1.06, .56, .15), .014, 5)
    k.grid('wicker', [[(x, .335, z) for z in np.linspace(.95, .55, 3)] for x in (-.27, .27)], flip=True)
    k.grid('wicker', [[(x, .36, .5), (x, .37, -.08), (x, .9, -.6)] for x in (-.27, .27)], flip=True)
    k.grid('wicker', [[(x, .35, .5), (x, .36, -.08), (x, .89, -.61)] for x in (-.27, .27)])


def telegraph(k, m='brass'):
    """Telégrafo de máquinas: coluna, tambor de mostrador duplo e manetes."""
    k.lathe(m, [(.19, 0), (.19, .02), (.1, .06), (.065, .12), (.055, .5), (.07, .84), (.09, .9)], 20)
    with k.at(T(0, 1.08, 0), R('z', math.pi / 2)):
        k.lathe(m, [(.02, -.11), (.2, -.11), (.215, -.1), (.215, .1), (.2, .11), (.02, .11)], 32)
    for sx in (-1, 1):
        with k.at(T(sx * .112, 1.08, 0), R('y', sx * math.pi / 2)):
            k.poly('porcelain', [(math.cos(a) * .185, math.sin(a) * .185, .002) for a in np.linspace(0, TAU, 33)[:-1]])
            for i in range(9):
                a = math.radians(-30 + i * 30)
                k.quad('bakelite', *[(math.cos(a + da) * r, math.sin(a + da) * r, .004) for da, r in ((-.02, .07), (-.02, .18), (.02, .18), (.02, .07))][::-1])
            k.lathe('gold', [(.03, 0), (.03, .02), (0, .03)], 12)
        k.tube(m, [(sx * .14, 1.08, 0), (sx * .145, 1.28, .05), (sx * .145, 1.38, .08)], .012, 6)
        k.cyl('mahogany', sx * .145, 1.36, .085, .018, .1, 8)


def suitcase(k, w=.62, h=.4, d=.2, m='saddle'):
    k.box(m, 0, h / 2, 0, w, h, d, .02)
    for x in (-w * .3, w * .3):
        k.box('bakelite', x, h / 2, 0, .03, h + .006, d + .006)
    for x in (-w * .18, w * .18):
        k.box('brass', x, h * .78, d / 2 + .004, .03, .05, .01)
    k.tube('bakelite', [(-.07, h, 0), (-.05, h + .04, 0), (.05, h + .04, 0), (.07, h, 0)], .01, 6)


def trunk(k):
    k.box('teak', 0, .3, 0, .95, .6, .55, .02)
    for x in (-.47, -.16, .16, .47):
        k.box('pine', x, .3, 0, .05, .62, .57, .008)
    for y in (.04, .4, .58):
        k.box('brass', 0, y, 0, .97, .025, .565)
    k.box('brass', 0, .42, .285, .1, .12, .01)
