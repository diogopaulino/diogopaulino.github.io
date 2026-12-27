"""Ferragens de convés de 1912 em metros. Cada função recebe um FKit e modela na origem do referencial atual (y para cima)."""
import math
import numpy as np
from kit import T, R, S, TAU

PI = math.pi


def arc(cx, cy, r, a0, a1, n):
    return [(cx + r * math.cos(a), cy + r * math.sin(a)) for a in np.linspace(a0, a1, n)]


# ---------------------------------------------------------------- ventilação
def cowl(K, r=.36, h=2.0, mat='white_s'):
    """Ventilador de gola: pescoço, cotovelo de 90° e boca em sino voltada para +z, vermelha por dentro."""
    K.lathe(mat, [(r * 1.25, 0), (r * 1.25, .03), (r * .95, .05), (r * .86, .12), (r * .82, h * .3), (r * .9, h * .3 + .01), (r * .9, h * .3 + .05), (r * .82, h * .3 + .06), (r * .82, h - r * 1.3)], 22)
    y0 = h - r * 1.3; Rb = r * 1.25
    for lv, n, m in ((0, 13, 36), (1, 4, 8)):
        with K.level(lv):
            g = []
            for i in range(n + 1):
                t = i / n; a = PI / 2 * t; rr = r * (.82 + .78 * t ** 2.2)
                c = np.array([0, y0 + Rb * math.sin(a), Rb * (1 - math.cos(a))]); b = np.array([0, -math.sin(a), math.cos(a)])
                g.append([c + np.array([math.cos(u), 0, 0]) * rr + b * -math.sin(u) * rr for u in np.linspace(0, TAU, m + 1)])
            P = np.array(g); du = np.roll(P[:, :-1], -1, 1) - np.roll(P[:, :-1], 1, 1); N = np.cross(np.gradient(P[:, :-1], axis=0), du)
            N /= np.linalg.norm(N, axis=2, keepdims=True); N = np.concatenate([N, N[:, :1]], 1)
            N *= np.sign(np.sum(N[0] * (P[0] - P[0, :-1].mean(0))))
            i0 = max(1, round(n * .3)); inn = [list(q) for q in (P - N * r * .06)[i0:]]          # forro recuado pela normal, para não furar a chapa
            e = np.array(g[-1]); cc = np.array([0, y0 + Rb, Rb])
            for k, o in ((1.03, .02), (1.05, .05), (1.03, .075), (.985, .07)):
                g.append(list(cc + (e - cc) * k + np.array([0, 0, o * r / .36])))
            K.grid(mat, g); K.grid('cowl_in', inn + [g[-1]], flip=True)
            K.poly('dark', inn[0][:-1])
    with K.hi():
        for sx in (-1, 1):                                                   # punhos para girar contra o vento
            K.tube('steel', [(sx * r * .82, h * .42, 0), (sx * r * 1.2, h * .42, 0), (sx * r * 1.2, h * .56, 0), (sx * r * .84, h * .56, 0)], .014, 6)


def sirocco(K, k=1.):
    """Ventilador elétrico Sirocco: caixa em caracol, motor e duto que desce pelo teto."""
    n = 26
    sc = [(k * (.42 + .3 * t) * math.cos(-PI / 2 + TAU * t * .94), k * (.95 + (.42 + .3 * t) * math.sin(-PI / 2 + TAU * t * .94))) for t in np.linspace(0, 1, n)]
    for lv, st in ((0, 1), (1, 4)):
        with K.level(lv):
            p = sc[::st]; w = .27 * k
            K.rings('white_s', [[(-w, y, z) for z, y in p], [(w, y, z) for z, y in p]], fill=True); K.poly('white_s', [(-w, y, z) for z, y in p][::-1])
    K.box('white_s', 0, .3 * k, .5 * k, .5 * k, .62 * k, .5 * k, .02)
    with K.at(T(.27 * k, .95 * k, 0), R('z', -PI / 2)):
        K.lathe('white_s', [(.27 * k, 0), (.27 * k, .05), (.23 * k, .07), (.21 * k, .02)], 20); K.lathe('dark', [(0, .012), (.22 * k, .012)], 16)
    with K.at(T(-.27 * k, .95 * k, 0), R('z', PI / 2)):
        K.lathe('grey', [(.1 * k, 0), (.24 * k, .04), (.25 * k, .4 * k), (.18 * k, .48 * k), (0, .5 * k)], 18)
        with K.hi():
            for a in np.linspace(0, TAU, 9)[:-1]:
                K.box('grey', math.cos(a) * .25 * k, .22 * k, math.sin(a) * .25 * k, .02, .3 * k, .02)
    K.box('white_s', -.5 * k, .36 * k, 0, .42 * k, .72 * k, .34 * k, .02)
    K.box('grey', 0, .03, .1 * k, 1.5 * k, .06, 1.3 * k, .01)


def mushroom(K, r=.24, h=.7):
    K.lathe('white_s', [(r * .62, 0), (r * .62, h * .72), (r * .7, h * .74)], 16)
    K.lathe('white_s', [(r * .7, h * .7), (r * 1.1, h * .72), (r * 1.12, h * .78), (r * .8, h * .93), (0, h)], 18)


def gooseneck(K, r=.09, h=1.1):
    K.tube('white_s', [(0, 0, 0), (0, h * .75, 0)] + [(0, h * .75 + r * 2.6 * math.sin(a), r * 2.6 * (1 - math.cos(a))) for a in np.linspace(.3, PI * 1.02, 8)], r, 12)
    K.lathe('white_s', [(r * 1.7, 0), (r * 1.7, .03), (r, .05)], 12)


def trunk(K, w, d, h):
    """Tronco de ventilação com venezianas."""
    K.box('white_s', 0, h / 2, 0, w, h, d, .015); K.box('white_s', 0, h + .04, 0, w + .16, .08, d + .16, .02); K.box('grey', 0, .05, 0, w + .06, .1, d + .06)
    with K.hi():
        for sg, W, off, ry in ((1, w, d / 2, 0), (-1, w, d / 2, PI), (1, d, w / 2, PI / 2), (-1, d, w / 2, -PI / 2)):
            with K.at(R('y', ry), T(0, 0, off)):
                K.box('dark', 0, h * .56, .004, W * .72, h * .56, .01)
                for y in np.arange(h * .3, h * .84, .085):
                    with K.at(T(0, y, .022), R('x', .7)):
                        K.box('white_s', 0, 0, 0, W * .72, .012, .075)


def skylight(K, w, d, h=.55, n=4, lit='dome'):
    """Claraboia de duas águas: braçola, caixilhos de teca e tampas de vidro com barras de latão."""
    K.box('white_s', 0, h * .4, 0, w, h * .8, d, .015); K.box('teak', 0, h * .82, 0, w + .1, .06, d + .1, .01)
    top = h + w * .24
    for sx in (-1, 1):
        a = np.array([sx * w / 2, h * .85, 0]); b = np.array([sx * .05, top, 0])
        K.quad(lit, a + [0, 0, -d / 2 + .06], b + [0, 0, -d / 2 + .06], b + [0, 0, d / 2 - .06], a + [0, 0, d / 2 - .06])
        u = (b - a); L = np.linalg.norm(u); nrm = np.array([sx * u[1], sx * -u[0], 0]) / L
        for i in range(n + 1):
            z = -d / 2 + .06 + (d - .12) * i / n
            K.quad('teak', *[a + [0, 0, z + q] + nrm * .02 for q in (-.05, .05)], *[b + [0, 0, z + q] + nrm * .02 for q in (.05, -.05)])
        with K.hi():
            for q in (.03, .97):
                p = a + u * q + nrm * .025; K.tube('teak', [p + [0, 0, -d / 2 + .05], p + [0, 0, d / 2 - .05]], .03, 4)
            for i in range(n * 5):
                z = -d / 2 + .1 + (d - .2) * (i + .5) / (n * 5)
                K.rod('brass', a + u * .08 + nrm * .05 + [0, 0, z], a + u * .92 + nrm * .05 + [0, 0, z], .007, 4)
    for e in (-1, 1):
        K.poly('white_s', [(-w / 2, h * .85, e * d / 2 - e * .05), (w / 2, h * .85, e * d / 2 - e * .05), (0, top, e * d / 2 - e * .05)])
    K.tube('teak', [(0, top + .01, -d / 2), (0, top + .01, d / 2)], .05, 6)


# ---------------------------------------------------------------- amarração
def bollard(K, k=1.):
    K.box('iron', 0, .05 * k, 0, .52 * k, .1 * k, 1.5 * k, .02)
    for d in (-.45, .45):
        K.lathe('iron', [(.24, .1), (.2, .12), (.165, .18), (.15, .3), (.155, .48), (.2, .56), (.21, .62), (.18, .67), (0, .69)], 18, 0, 0, d * k)
    with K.hi():
        for x in (-.2, .2):
            for z in (-.66, -.2, .2, .66):
                K.lathe('iron', [(.028, 0), (.028, .02), (0, .026)], 6, x * k, .1 * k, z * k)


def fairlead(K, rollers=2):
    """Guia de cabo com roletes na borda do convés (eixo do cabo = x)."""
    L = .36 * rollers + .5
    K.box('iron', 0, .05, 0, .42, .1, L, .02)
    for i in range(rollers):
        z = (i - (rollers - 1) / 2) * .36
        K.lathe('steel', [(.15, .1), (.15, .13), (.1, .18), (.1, .34), (.15, .39), (.15, .42), (0, .44)], 16, 0, 0, z)
    for s in (-1, 1):
        K.tube('iron', [(0, .08, s * (L / 2 - .1)), (0, .36, s * (L / 2 - .08)), (0, .47, s * (L / 2 - .2)), (0, .43, s * (L / 2 - .3))], .06, 8)


def capstan(K, k=1.):
    """Cabrestante elétrico: tambor com nervuras, topo de latão com casas para barras."""
    K.lathe('iron', [(.72 * k, 0), (.72 * k, .06), (.6 * k, .09), (.58 * k, .16), (.46 * k, .2)], 24)
    K.lathe('iron', [(.46 * k, .18), (.38 * k, .32), (.34 * k, .55), (.37 * k, .8), (.47 * k, .96), (.5 * k, 1.0), (.5 * k, 1.12)], 24)
    K.lathe('brass', [(.5 * k, 1.12), (.46 * k, 1.18), (.2 * k, 1.23), (0, 1.24)], 24)
    with K.hi():
        for a in np.linspace(0, TAU, 9)[:-1]:
            with K.at(R('y', a)):
                K.tube('iron', [(.44 * k, .22, 0), (.375 * k, .36, 0), (.35 * k, .55, 0), (.38 * k, .78, 0), (.46 * k, .94, 0)], .03, 5); K.box('dark', .5 * k, 1.06, 0, .012, .07, .09)


def cable_holder(K):
    """Coroa de barbotin do molinete vertical, com freio de cinta e volante."""
    K.lathe('iron', [(1.0, 0), (1.0, .1), (.82, .14), (.8, .34), (.62, .42), (.56, .62), (.72, .78), (.8, .84), (.8, .98), (.5, 1.06), (0, 1.08)], 28)
    with K.hi():
        for a in np.linspace(0, TAU, 11)[:-1]:
            K.box('iron', math.cos(a) * .66, .6, math.sin(a) * .66, .12, .22, .12, .03)
    K.lathe('steel', [(.85, .16), (.87, .16), (.87, .32), (.85, .32)], 28)
    K.tube('iron', [(1.25, 0, 0), (1.25, 1.0, 0)], .05, 8); K.tube('iron', [(1.25 + .3 * math.cos(a), 1.0, .3 * math.sin(a)) for a in np.linspace(0, TAU, 17)[:-1]], .022, 6, close=True)
    for a in (0, PI / 2):
        K.rod('iron', (1.25 - .3 * math.cos(a), 1.0, -.3 * math.sin(a)), (1.25 + .3 * math.cos(a), 1.0, .3 * math.sin(a)), .015, 5)


def chain(K, pts, link=.62, d=.085):
    """Amarra com malhete: elos de 0,62 m alternados ao longo de uma polilinha."""
    P = np.asarray(pts, float); c = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; pitch = link - 2 * d
    n = int(c[-1] / pitch)
    at = lambda t: np.array([np.interp(t, c, P[:, i]) for i in range(3)])
    e = [(math.copysign(min(abs(math.cos(a)) * 1.25, 1), math.cos(a)) * (link / 2 - d / 2), math.sin(a) * link * .28) for a in np.linspace(0, TAU, 15)[:-1]]
    with K.hi():
        for i in range(n):
            a, b = at(i * pitch), at((i + 1) * pitch); u = b - a; u /= np.linalg.norm(u); w = np.cross(u, [0, 1, 0]); w /= np.linalg.norm(w); v = np.cross(w, u); q = w if i % 2 else (v + w * .35) / np.linalg.norm(v + w * .35); m = (a + b) / 2
            K.tube('iron', [m + u * x + q * y for x, y in e], d / 2, 6, close=True); K.rod('iron', m - q * link * .24, m + q * link * .24, d * .32, 5)
    with K.lo():
        K.tube('iron', [P[0], *P[1:-1], P[-1]], .12, 4)


def hall_anchor(K, k=1., shank=True):
    """Âncora sem cepo (patente Hall). Coroa na origem, haste para +y, unhas para ±x dobradas para +z."""
    if shank:
        with K.at(S(k)):
            K.box('iron', 0, 1.5, 0, .34, 2.9, .3, .06); K.tube('iron', [(.24 * math.cos(a), 3.1 + .24 * math.sin(a), 0) for a in np.linspace(0, TAU, 13)[:-1]], .06, 8, close=True)
    with K.at(S(k)):
        K.box('iron', 0, 0, 0, 1.9, .52, .6, .12); K.box('iron', 0, .05, 0, .7, .75, .78, .1)
        for s in (-1, 1):
            g = [[(s * (.62 + dx * w), y, z) for dx, z in ((-1, z0 - .1), (0, z0 + .1), (1, z0 - .1), (0, z0 - .24), (-1, z0 - .1))] for y, w, z0 in ((-.05, .24, .1), (.5, .28, .16), (1.0, .26, .22), (1.45, .15, .27), (1.7, .02, .3))]
            K.grid('iron', g, flip=s < 0)


def anchor_crane(K, reach=5.6, h=3.3):
    """Guindaste da âncora central: coluna, lança inclinada, tirantes e talha. Lança para +z."""
    K.lathe('white_s', [(.52, 0), (.52, .08), (.36, .14), (.3, .5), (.24, h), (.16, h + .12), (0, h + .14)], 18)
    K.box('white_s', 0, 1.0, -.42, .5, .8, .55, .04)
    for sx in (-1, 1):
        K.tube('white_s', [(sx * .2, .75, .2), (sx * .13, 1.95, reach * .55), (sx * .07, 2.95, reach)], .075, 8, rs=[.1, .085, .06]); K.rod('steel', (sx * .1, h, 0), (sx * .07, 3.0, reach), .022, 6)
        with K.at(T(sx * .34, 1.0, -.4), R('z', PI / 2)):
            K.lathe('iron', [(.36, -.03), (.36, .03), (.3, .03), (.3, -.03)], 20)
    with K.hi():
        for t in np.linspace(.15, .9, 6):
            K.rod('white_s', (-.2 + .12 * t, .75 + 2.2 * t, .2 + (reach - .2) * t), (.2 - .12 * t, .75 + 2.2 * t, .2 + (reach - .2) * t), .025, 5)
    with K.at(T(0, 2.95, reach), R('z', PI / 2)):
        K.lathe('iron', [(.2, -.06), (.14, 0), (.2, .06)], 16)
    K.rod('steel', (0, 2.8, reach + .16), (0, 1.35, reach + .16), .016, 5); block(K, (0, 1.2, reach + .16))


def block(K, p, k=1.):
    """Moitão de ferro com gato."""
    with K.at(T(*p), S(k)):
        K.box('iron', 0, 0, 0, .1, .32, .24, .03)
        with K.hi():
            K.tube('steel', [(0, -.16, 0), (0, -.26, 0), (0, -.34, .06), (0, -.42, .02), (0, -.42, -.06), (0, -.34, -.09)], .022, 6)


# ---------------------------------------------------------------- carga
def hatch(K, w, d, h=.76):
    """Escotilha com braçola, três lonas presas por barras e cunhas."""
    K.box('white_s', 0, h / 2, 0, w, h, d, .02); K.box('white_s', 0, h * .55, 0, w + .1, .07, d + .1)
    for lv, n in ((0, 14), (1, 1)):
        with K.level(lv):                                                    # lona com o quadriculado das tábuas por baixo
            xs, zs = np.linspace(-w / 2 - .02, w / 2 + .02, n * 2 + 1), np.linspace(-d / 2 - .02, d / 2 + .02, n + 1)
            f = lambda x, z: h + .07 + (.012 * math.cos(x * 2 * PI / .6) + .03 * (1 - (2 * z / d) ** 2) + .008 * math.sin(x * 5.1 + z * 7.3) if lv == 0 else 0)
            K.grid('tarp', [[(x, f(x, z), z) for z in zs] for x in xs])
    for sx, sz, L in ((0, 1, w), (0, -1, w), (1, 0, d), (-1, 0, d)):
        with K.at(T(sx * (w / 2), 0, sz * (d / 2)), R('y', 0 if sz > 0 else PI if sz < 0 else sx * PI / 2)):
            K.quad('tarp', (-L / 2 - .02, h * .62, .025), (L / 2 + .02, h * .62, .025), (L / 2 + .02, h + .075, .02), (-L / 2 - .02, h + .075, .02))
            K.box('iron', 0, h * .72, .04, L, .06, .014)
            with K.hi():
                for x in np.arange(-L / 2 + .3, L / 2, .6):
                    K.box('iron', x, h * .72, .075, .07, .13, .06); K.box('teak', x + .03, h * .72, .058, .16, .05, .03)
    with K.hi():
        for x in np.linspace(-w * .3, w * .3, 3):
            K.box('iron', x, h + .1, 0, .06, .02, d + .06)


def crane(K, jib=7.6, lift=.32):
    """Guindaste elétrico Stothert & Pitt: coluna fixa, giro, casa de máquinas, lança dupla e tirantes. Lança para +z."""
    K.lathe('white_s', [(.78, 0), (.78, .07), (.62, .1), (.56, .16), (.54, 1.5), (.72, 1.55), (.72, 1.66), (.6, 1.68)], 26)
    with K.hi():
        for a in np.linspace(0, TAU, 13)[:-1]:
            K.lathe('white_s', [(.035, .07), (.035, .1), (0, .11)], 6, math.cos(a) * .7, 0, math.sin(a) * .7)
        K.lathe('iron', [(.66, 1.68), (.68, 1.69), (.68, 1.74), (.6, 1.75)], 40, flute=40, fdepth=.04)
    with K.at(T(0, 1.76, 0)):
        K.box('white_s', 0, .06, -.2, 1.3, .12, 2.0, .03)
        for sx in (-1, 1):                                                   # cavaletes laterais
            K.rings('white_s', [[(sx * .5, y, z) for z, y in ((-1.0, .1), (.65, .1), (.5, .8), (.12, 2.1), (-.12, 2.1), (-.8, .7))], [(sx * .55, y, z) for z, y in ((-1.0, .1), (.65, .1), (.5, .8), (.12, 2.1), (-.12, 2.1), (-.8, .7))]], fill=True)
            K.poly('white_s', [(sx * .5, y, z) for z, y in ((-1.0, .1), (.65, .1), (.5, .8), (.12, 2.1), (-.12, 2.1), (-.8, .7))][::-1])
        with K.at(T(0, .75, -.3), R('z', PI / 2)):
            K.lathe('iron', [(.3, -.42), (.3, -.38), (.2, -.36), (.2, .36), (.3, .38), (.3, .42)], 20, caps=True); K.lathe('iron', [(.52, .44), (.52, .5)], 30, caps=True)
        K.box('grey', 0, .5, -.95, .7, .62, .55, .05); K.box('white_s', 0, .95, -.95, .8, .05, .65, .01)          # motor e caixa de resistências
        K.box('white_s', -.78, .6, -.35, .32, 1.0, .5, .03)
        with K.hi():
            K.tube('brass', [(-.78, 1.1, -.35), (-.78, 1.3, -.3), (-.7, 1.42, -.3)], .018, 6); K.sphere('dark', -.7, 1.43, -.3, .04, 8, 6)
        c, s = math.cos(lift), math.sin(lift); f = lambda x, u, v: (x, .55 + u * s + v * c, .45 + u * c - v * s)
        for sx in (-1, 1):
            q = lambda u, v, w=.0: f(sx * (.42 - .3 * u / jib) + w, u, v)
            pr = [(0, .0), (jib * .45, -.2), (jib, -.06), (jib, .08), (jib * .45, .22), (0, .16)]
            K.rings('white_s', [[q(u, v, -.025) for u, v in pr], [q(u, v, .025) for u, v in pr]], fill=True); K.poly('white_s', [q(u, v, -.025) for u, v in pr][::-1])
            K.rod('steel', (sx * .5, 2.1, 0), f(sx * .13, jib, .06), .026, 6)
        with K.hi():
            for i in range(9):
                a, b = jib * i / 9, jib * (i + 1) / 9; wa, wb = .42 - .3 * a / jib, .42 - .3 * b / jib
                K.rod('white_s', f(-wa if i % 2 else wa, a, .1), f(wb if i % 2 else -wb, b, .1), .022, 5); K.rod('white_s', f(-wb, b, .1), f(wb, b, .1), .022, 5)
        p = np.array(f(0, jib, .1))
        with K.at(T(*p), R('z', PI / 2)):
            K.lathe('iron', [(.24, -.07), (.18, 0), (.24, .07)], 18)
        K.rod('steel', (0, 2.0, 0), p + [0, .2, 0], .012, 4); K.rod('steel', p + [0, 0, .2], p + [0, -1.6, .2], .014, 4); block(K, p + [0, -1.75, .2]); K.sphere('iron', *(p + [0, -1.5, .2]), .13, 12, 8)


def winch(K):
    """Guincho a vapor de carga."""
    for sx in (-1, 1):
        K.rings('iron', [[(sx * .55, y, z) for z, y in ((-.6, 0), (.6, 0), (.45, .6), (.15, .95), (-.15, .95), (-.45, .6))], [(sx * .62, y, z) for z, y in ((-.6, 0), (.6, 0), (.45, .6), (.15, .95), (-.15, .95), (-.45, .6))]], fill=True)
    with K.at(T(0, .72, 0), R('z', PI / 2)):
        K.lathe('iron', [(.34, -.52), (.34, -.48), (.2, -.46), (.2, .46), (.34, .48), (.34, .52)], 20, caps=True)
        for s in (-1, 1):
            K.lathe('iron', [(.09, s * .55), (.24, s * .78), (.17, s * .95), (.25, s * 1.12), (0, s * 1.13)], 16)
        K.lathe('iron', [(.5, .66), (.5, .73)], 36, flute=36, fdepth=.07, caps=True)
    for sx in (-1, 1):
        with K.at(T(sx * .42, .35, .55), R('x', PI / 2)):
            K.lathe('iron', [(.17, 0), (.17, .5), (.12, .55), (0, .55)], 16)
        K.rod('steel', (sx * .42, .35, .5), (sx * .5, .7, .05), .03, 6)
    K.box('iron', 0, .04, .1, 1.6, .08, 1.9, .01)


# ---------------------------------------------------------------- passadiço
def telegraph(K, h=1.05):
    """Telégrafo de máquinas: coluna de latão, tambor de duas faces brancas e manetes."""
    K.lathe('brass', [(.2, 0), (.2, .03), (.13, .06), (.085, .16), (.075, .3), (.065, h - .1), (.09, h - .04), (.1, h)], 20)
    with K.at(T(0, h + .19, 0), R('z', PI / 2)):
        K.lathe('brass', [(.0, -.1), (.2, -.1), (.235, -.075), (.235, .075), (.2, .1), (0, .1)], 28)
        for s in (-1, 1):
            K.lathe('white_s', [(.0, s * .103), (.18, s * .103)], 24)
            with K.hi():
                for a in np.linspace(0, TAU, 13)[:-1]:
                    K.box('dark', math.cos(a) * .13, s * .1045, math.sin(a) * .13, .006 + .1 * abs(math.cos(a)), .002, .006 + .1 * abs(math.sin(a)))
            K.rod('brass', (0, s * .11, 0), (.1, s * .13, -.33), .014, 8); K.sphere('teak', .1, s * .13, -.35, .034, 10, 8)


def wheel(K, r=.62, spokes=10):
    """Timão com coluna do telemotor."""
    K.lathe('brass', [(.24, 0), (.24, .04), (.16, .08), (.14, .5), (.16, .9), (.19, .98), (.16, 1.2), (.08, 1.26), (0, 1.27)], 22)
    with K.at(T(0, 1.02, .26), R('x', PI / 2)):
        K.tube('teak', [(math.cos(a) * r * .74, 0, math.sin(a) * r * .74) for a in np.linspace(0, TAU, 33)[:-1]], .036, 8, close=True)
        K.lathe('brass', [(0, -.05), (.1, -.04), (.11, .04), (0, .06)], 16)
        with K.hi():
            for i in range(spokes):
                a = TAU * i / spokes
                pr = [(.09, .02), (.2, .016), (.32, .024), (r * .74, .018), (r * .8, .014), (r * .88, .024), (r * .98, .02), (r, .008)]
                P = [(math.cos(a) * q, 0, math.sin(a) * q) for q, _ in pr]; K.tube('teak', P, .02, 7, rs=[w for _, w in pr])


def binnacle(K, h=1.1):
    """Bitácula: coluna de teca, cúpula de latão e esferas compensadoras de Kelvin."""
    K.lathe('teak', [(.28, 0), (.28, .05), (.2, .1), (.17, .4), (.17, h - .25), (.22, h - .12), (.24, h - .1)], 18); K.lathe('brass', [(.24, h - .1), (.25, h - .04), (.24, h + .08), (.17, h + .24), (.07, h + .33), (.05, h + .42), (0, h + .43)], 22)
    for s in (-1, 1):
        K.box('brass', s * .27, h - .06, 0, .12, .03, .05); K.sphere('iron', s * .36, h + .06, 0, .1, 14, 10)


def bell(K, r=.2):
    """Sino de bronze com coroa e badalo; origem no ponto de suspensão."""
    K.lathe('bronze', [(r, -r * 1.95), (r * 1.02, -r * 1.88), (r * .8, -r * 1.55), (r * .62, -r * 1.0), (r * .55, -r * .5), (r * .4, -r * .28), (0, -r * .22)], 26); K.lathe('bronze', [(r * .97, -r * 1.93), (r * .7, -r * 1.4), (r * .5, -r * .5), (0, -r * .35)], 20)
    K.tube('bronze', [(0, -r * .25, 0), (0, 0, 0)], r * .12, 6); K.sphere('iron', 0, -r * 1.8, 0, r * .16, 8, 6); K.rod('iron', (0, -r * .4, 0), (0, -r * 1.7, 0), r * .05, 5)
    K.tube('rope_f', [(0, -r * 1.9, 0), (0, -r * 2.6, .01), (0, -r * 3.4, 0)], .012, 6)


# ---------------------------------------------------------------- convívio
def bench(K, w=1.83):
    """Banco de ripas de teca com pés de ferro fundido; frente para +z."""
    for lv, a, b in ((0, 7, 6), (1, 1, 1)):
        with K.level(lv):
            for i in range(a):
                t = (i + .5) / a; K.box('teak', 0, .43 + .02 * math.cos(t * PI), .24 - .44 * t, w, .028, .4 / a * (.78 if a > 1 else 1.05))
            for i in range(b):
                t = (i + .5) / b; K.box('teak', 0, .5 + .42 * t, -.24 - .1 * t, w, .4 / b * (.75 if b > 1 else 1), .024)
    for x in (-w * .42, 0, w * .42):
        K.tube('iron', [(x, 0, .24), (x, .22, .17), (x, .41, .22), (x, .41, -.2), (x, .62, -.26), (x, .95, -.35)], .022, 6); K.tube('iron', [(x, .4, -.18), (x, .2, -.17), (x, 0, -.28)], .022, 6)
    with K.hi():
        for x in (-w * .47, w * .47):
            K.tube('iron', [(x, .43, .22), (x, .62, .2), (x, .66, .1), (x, .65, -.28)], .02, 6)


def deckchair(K):
    """Espreguiçadeira de bordo: armação de faia, palhinha e apoio de pés."""
    prof = [(-.62, .92), (-.32, .42), (.2, .36), (.42, .4), (1.0, .22)]
    for s in (-1, 1):
        K.tube('teak', [(s * .28, y, z) for z, y in prof], .02, 5); K.tube('teak', [(s * .28, 0, -.5), (s * .28, .38, .16)], .018, 5); K.tube('teak', [(s * .28, 0, .3), (s * .28, .41, -.32)], .018, 5); K.rod('teak', (s * .28, 0, .82), (s * .28, .28, .8), .016, 5); K.box('teak', s * .3, .63, -.18, .07, .022, .52, .008)
        K.rod('teak', (s * .3, .38, .08), (s * .3, .62, .06), .014, 5)
    K.grid('wicker', [[(x, y + .012, z) for x in (-.26, .26)] for z, y in prof[:3]]); K.grid('teak', [[(x, y + .014, z) for x in (-.26, .26)] for z, y in prof[3:]])


def lifebuoy(K, r=.38):
    """Boia de cortiça branca com cordão."""
    K.tube('white_s', [(math.cos(a) * r * .78, math.sin(a) * r * .78, 0) for a in np.linspace(0, TAU, 25)[:-1]], r * .2, 10, close=True)
    with K.hi():
        for a in np.arange(4) * PI / 2 + PI / 4:
            with K.at(R('z', a), T(r * .78, 0, 0)):
                K.box('red', 0, 0, 0, r * .42, .06, r * .42)
        K.tube('rope_f', [(math.cos(a) * r * (1.02 + .1 * abs(math.sin(2 * a))), math.sin(a) * r * (1.02 + .1 * abs(math.sin(2 * a))), 0) for a in np.linspace(0, TAU, 33)[:-1]], .009, 5, close=True)


def cage_lamp(K):
    """Arandela estanque com grade: base na parede (z = 0), luz para +z e para baixo."""
    with K.at(R('x', PI / 2)):
        K.lathe('white_s', [(.11, 0), (.11, .03), (.085, .045), (.085, .07)], 16)
        with K.hi():
            K.sphere('lamp_deck', 0, .1, 0, .062, 12, 8, 1.25)
        with K.lo():
            K.box('lamp_deck', 0, .08, 0, .11, .14, .11)
        with K.hi():
            for a in np.arange(4) * PI / 4:
                K.tube('brass', [(math.cos(a) * .085 * math.cos(b), .07 + .125 * math.sin(b), math.sin(a) * .085 * math.cos(b)) for b in np.linspace(0, PI, 9)], .005, 4)
            K.tube('brass', [(math.cos(a) * .075, .12, math.sin(a) * .075) for a in np.linspace(0, TAU, 17)[:-1]], .005, 4, close=True)


def locker(K, w=1.4, d=.6, h=.75):
    K.box('white_s', 0, h / 2, 0, w, h, d, .012); K.box('teak', 0, h + .02, 0, w + .06, .045, d + .06, .012)
    with K.hi():
        for x in (-w * .3, w * .3):
            K.box('brass', x, h - .06, d / 2 + .01, .06, .1, .015)


def door(K, w=.8, h=1.95, wood=True):
    """Porta de convés: almofadas, vigia redonda com aro de latão, soleira e maçaneta. Plano z = 0, frente +z."""
    m = 'door' if wood else 'white_s'
    K.box('white_s', 0, h / 2 + .06, -.02, w + .16, h + .12, .05); K.box('grey', 0, .06, .02, w + .1, .12, .1, .01)
    K.box(m, 0, h / 2 + .1, .012, w, h - .02, .035)
    with K.hi():
        for x in (-w * .24, w * .24):
            K.panel(m, x - w * .19, .2, w * .38, h * .4, ((0, .03), (.02, .04), (.035, .024), (.07, .024), (.09, .034)))
        K.panel(m, -w * .43, h * .52, w * .86, h * .44, ((0, .03), (.02, .04), (.035, .024)))
        with K.at(T(0, h * .76, .055), R('x', PI / 2)):
            K.lathe('brass', [(.12, -.005), (.12, .012), (.155, .016), (.165, 0)], 20)
        K.box('brass', w * .4, h * .5, .035, .05, .2, .012, .004); K.tube('brass', [(w * .4, h * .5, .04), (w * .4, h * .5, .085), (w * .28, h * .5, .085)], .011, 6)
        for y in (.3, h - .2):
            K.box('brass', -w * .5, y, .032, .03, .12, .012)
    with K.at(T(0, h * .76, .05), R('x', PI / 2)):
        K.lathe('win_lit', [(0, .008), (.12, .008)], 14)


def stair(K, a, b, w=.9, mat='white_s'):
    """Escada de convés do pé `a` ao topo `b` (pontos no eixo): banzos, degraus de teca e corrimão. Direção horizontal livre."""
    a, b = np.array(a, float), np.array(b, float); d = b - a; hz = np.array([d[0], 0, d[2]]); L = np.linalg.norm(hz); f = hz / L; s = np.cross([0, 1, 0], f); H = d[1]
    n = max(2, int(round(H / .2)))
    for q in (-1, 1):
        o = s * q * w / 2
        K.quad(mat, a + o, b + o, b + o - [0, .24, 0], a + o - f * -.18 + [0, 0, 0]); K.tube(mat, [a + o + [0, .03, 0], b + o + [0, .03, 0]], .03, 4)
        P = [a + o + f * .05 + [0, .95, 0], b + o + [0, .95, 0], b + o + f * .25 + [0, 1.0, 0]]; K.tube('brass', P, .02, 8)
        for t in np.linspace(.04, 1, max(3, int(L / .9) + 2)):
            K.rod(mat, a + d * t + o, a + d * t + o + [0, .95, 0], .014, 6)
        with K.hi():
            K.tube(mat, [a + o + [0, .5, 0], b + o + [0, .5, 0]], .01, 4)
    for lv in (0, 1):
        with K.level(lv):
            for i in range(1, n + (lv == 0)):
                if lv and i % 2:
                    continue
                p = a + d * (i / n) - f * .06; dep = .24
                c = [p + s * u * w / 2 + f * v * dep / 2 for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
                K.raw('teak', c + [q - [0, .035, 0] for q in c], [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)])
                if lv == 0:
                    K.rod('brass', c[0] + [0, .002, 0], c[1] + [0, .002, 0], .008, 4)
    o = s * w / 2
    return [(a - o, a + o, b + o, b - o), (a - o, b - o, b - o + [0, 1, 0], a - o + [0, 1, 0]), (a + o, b + o, b + o + [0, 1, 0], a + o + [0, 1, 0])]


def ladder(K, a, b, w=.4, mat='white_s'):
    """Escada de marinheiro vertical."""
    a, b = np.array(a, float), np.array(b, float); s = np.array([w / 2, 0, 0])
    for q in (-1, 1):
        K.tube(mat, [a + s * q, b + s * q], .022, 5)
    with K.hi():
        for t in np.arange(.3, np.linalg.norm(b - a), .3):
            p = a + (b - a) / np.linalg.norm(b - a) * t; K.rod(mat, p - s, p + s, .012, 5)


# ---------------------------------------------------------------- botes e turcos
def boat(K, ln, bm, dp, hull='boat', strakes=9, name=None, canvas=False):
    """Bote trincado de 1912: tábuas sobrepostas, verdugo, bancos, caixas de ar, remos, leme, ganchos e cabo de salvamento."""
    def pt(t, v, inn=0):
        z = (t - .5) * ln; e = abs(2 * t - 1); w = bm / 2 * (1 - e ** 2.7) ** .72; sh = .3 * e ** 2.4; a = v * PI / 2
        x = max(w - inn, w * .3) * math.sin(a) ** .82; y = dp * (1 - math.cos(a)) + sh * v + inn * .6
        return (x, y, z * (1 - .055 * (1 - v)))
    for lv, ns, st in ((0, 30, strakes), (1, 10, 3)):
        with K.level(lv):
            for sx in (1, -1):
                for j in range(st):
                    v0, v1 = j / st, (j + 1) / st; g = []
                    for i in range(ns + 1):
                        a, b = np.array(pt(i / ns, v0)), np.array(pt(i / ns, v1))
                        if lv == 0:
                            b = b + [.016, 0, 0]
                        g.append([(sx * a[0], a[1], a[2]), (sx * b[0], b[1], b[2])] + ([(sx * (b[0] - .016), b[1], b[2])] if lv == 0 else []))
                    K.grid(hull, g, flip=sx > 0)
                K.grid('boat_in', [[(sx * pt(i / ns, v, .03)[0], pt(i / ns, v, .03)[1], pt(i / ns, v, .03)[2]) for v in np.linspace(0, 1, 6 if lv == 0 else 3)] for i in range(ns + 1)], flip=sx < 0)
                g = [np.array(pt(i / ns, 1)) * [sx, 1, 1] for i in range(ns + 1)]; K.tube('teak' if not canvas else hull, g, .045, 8 if lv == 0 else 3)
                if lv == 0:
                    K.tube(hull, [q * [1, 1, 1] + [sx * .03, -.13, 0] for q in g], .022, 6)
                    lp = []
                    for i in range(7 * 12 + 1):                              # cabo de salvamento em sete voltas
                        t = .09 + .82 * i / 84; q = np.array(pt(t, 1 - .06 - .2 * abs(math.sin(PI * i / 12)) ** .8)); lp.append((sx * (q[0] + .035), q[1], q[2]))
                    K.tube('rope_f', lp, .012, 5)
                    for t in np.linspace(.08, .92, 18):                      # cavernas
                        P = [np.array(pt(t, v, .045)) * [sx, 1, 1] for v in np.linspace(.25, .97, 6)]; K.tube('boat_in', P, .016, 4)
    seat = {1.22: 1.0, .96: .78}.get(dp, .42)                                # topo dos bancos sobre a quilha: gente visível da cintura para cima
    vs = math.acos(1 - seat / dp) * 2 / PI if seat < dp else 1; floor = min(.3, seat * .32)
    vf = math.acos(1 - floor / dp) * 2 / PI
    for t in (.2, .32, .44, .56, .68, .8):
        w = pt(t, vs)[0]; K.box('boat_in', 0, seat - .02, (t - .5) * ln, w * 2 - .05, .04, .24)
        with K.hi():                                                         # pé de carneiro do banco
            K.box('boat_in', 0, (seat + floor) / 2 - .02, (t - .5) * ln, .07, seat - floor - .04, .07)
    for lv, n in ((0, 7), (1, 1)):                                           # paineiro: estrado de tábuas no fundo
        with K.level(lv):
            for i in range(n):
                q = (i + .5) / n * 2 - 1; g = []
                for t in np.linspace(.12, .88, 9 if lv == 0 else 4):
                    w = pt(t, vf)[0] * .94; a = q * w; e = w / n * (.86 if n > 1 else 1); g.append([(a - e, floor, (t - .5) * ln), (a + e, floor, (t - .5) * ln)])
                K.grid('boat_in', g, flip=True)
    K.box(hull, 0, -.03, 0, .07, .12, ln * .84)
    if canvas:                                                              # desmontável Engelhardt: fundo de kapok e bordas de lona
        K.box('teak', 0, .02, 0, bm * .5, .16, ln * .8, .04)
        for sx in (-1, 1):
            for z in np.linspace(-ln * .34, ln * .34, 7):
                K.rod('steel', (sx * bm * .38, .2, z), (sx * bm * .44, dp + .05, z + .12), .016, 5)
        return
    for sx in (-1, 1):
        for i, t in enumerate((.26, .38, .5, .62, .74)):                      # bancadas laterais sobre as caixas de ar
            w = pt(t, vs)[0]; K.box('boat_in', sx * (w - .2), seat - .02, (t - .5) * ln, .3, .036, ln * .115)
        with K.hi():
            for t in (.26, .38, .5, .62, .74):
                w = pt(t, .97)[0]; z = (t - .5) * ln
                y = pt(t, 1)[1] + .04; K.box('teak', sx * w, y, z, .07, .05, .34, .01)
                K.tube('steel', [(sx * w, y + .17, z - .075), (sx * w, y + .07, z - .055), (sx * w, y + .03, z), (sx * w, y + .07, z + .055), (sx * w, y + .17, z + .075)], .012, 6)
    with K.hi():
        for i, x in enumerate((-.46, -.38, .4, .48, -.42)):                     # remos sob os bancos, fora do caminho de quem senta
            y = floor + .08 + .05 * (i == 4); L = ln * .36
            K.tube('teak', [(x, y, -L), (x * 1.05, y, L * .55), (x * 1.1, y, L * .72), (x * 1.15, y, L)], .026, 6, rs=[.022, .028, .05, .06])
        K.tube('teak', [(.17, floor + .1, -ln * .34), (.17, floor + .1, ln * .34)], .045, 8, rs=[.05, .035])                       # mastro
        K.tube('canvas', [(-.18, floor + .1, -ln * .2), (-.17, floor + .11, 0), (-.18, floor + .1, ln * .16)], .075, 8, rs=[.05, .08, .05])            # vela enrolada
        K.lathe('teak', [(.0, 0), (.13, 0), (.15, .14), (.13, .3), (.0, .3)], 14, -.3, floor, ln * .26)                    # barril de água
    for e in (-1, 1):                                                        # ganchos das talhas
        K.tube('iron', [(0, .15, e * ln * .4), (0, dp + .08, e * ln * .4)], .025, 6); K.tube('iron', [(math.cos(a) * .06, dp + .14 + math.sin(a) * .06, e * ln * .4) for a in np.linspace(0, TAU, 9)[:-1]], .016, 5, close=True)
    y1 = dp + .28                                                           # roda, cadaste e leme
    K.tube(hull, [(0, -.05, ln * .43), (0, .3, ln * .478), (0, y1, ln * .502)], .04, 6); K.tube(hull, [(0, -.05, -ln * .43), (0, .3, -ln * .478), (0, y1, -ln * .502)], .04, 6)
    K.box(hull, 0, dp * .55, -ln / 2 - .12, .04, dp * .95, .3); K.rod('teak', (0, y1 - .02, -ln / 2 - .08), (0, y1 + .05, -ln / 2 + .85), .025, 6)


def davit_base(K):
    """Quadro do turco Welin de dupla ação: placas laterais, cremalheira e fuso com manivela. +x para fora."""
    K.box('white_s', 0, .05, 0, 1.75, .1, .62, .015)
    pr = ((-.85, .1), (.85, .1), (.8, .34), (.45, .52), (-.45, .52), (-.8, .34))
    for d in (-.2, .2):
        K.rings('white_s', [[(x, y, d - .025) for x, y in pr], [(x, y, d + .025) for x, y in pr]], fill=True); K.poly('white_s', [(x, y, d - .025) for x, y in pr][::-1])
    K.box('iron', 0, .13, 0, 1.6, .05, .16)
    with K.hi():
        for x in np.arange(-.76, .78, .075):
            K.box('iron', x, .165, 0, .035, .04, .16)
        for x in (-.78, .78):
            for z in (-.26, .26):
                K.lathe('white_s', [(.035, 0), (.035, .03), (0, .036)], 6, x, .1, z)
    K.tube('steel', [(-1.05, .62, 0), (.85, .62, 0)], .036, 8); K.box('iron', -.86, .5, 0, .1, .36, .2, .02)
    K.tube('iron', [(-1.05, .62, 0), (-1.1, .62, 0), (-1.1, .92, .0), (-1.28, .92, 0)], .02, 6)


def davit_arm(K):
    """Braço do turco: setor dentado que rola na cremalheira e braço curvo com a ponta sobre o bote (posição recolhida)."""
    rq = .55
    n = 22; a0, a1 = math.radians(195), math.radians(345)
    o = [(math.cos(a) * rq, .74 + math.sin(a) * rq) for a in np.linspace(a0, a1, n)]; i = [(math.cos(a) * rq * .8, .74 + math.sin(a) * rq * .8) for a in np.linspace(a0, a1, n)]
    for z0, z1 in ((-.07, .07),):
        g = [[(p[0], p[1], z0), (p[0], p[1], z1), (q[0], q[1], z1), (q[0], q[1], z0), (p[0], p[1], z0)] for p, q in zip(o, i)]
        K.grid('white_s', g)
    with K.hi():
        for a in np.linspace(a0, a1, 24):
            with K.at(T(math.cos(a) * (rq + .015), .74 + math.sin(a) * (rq + .015), 0), R('z', a)):
                K.box('iron', 0, 0, 0, .05, .03, .15)
    K.tube('white_s', [(o[0][0] * .9, o[0][1], 0), (0, .86, 0), (o[-1][0] * .9, o[-1][1], 0)], .075, 8); K.tube('white_s', [(0, .3, 0), (0, .9, 0)], .07, 8)
    pts = np.array([(0, .72, 0), (.05, 1.25, 0), (.03, 1.85, 0), (-.12, 2.4, 0), (-.42, 2.82, 0), (-.8, 3.0, 0), (-1.0, 2.94, 0)], float); rs = [.15, .14, .125, .11, .095, .08, .07]
    q = np.vstack([2 * pts[0] - pts[1], pts, 2 * pts[-1] - pts[-2]]); P, Rr = [], []
    for k in range(1, len(q) - 2):                                           # Catmull-Rom
        for t in np.linspace(0, 1, 5, endpoint=k == len(q) - 3):
            P.append(.5 * (2 * q[k] + (q[k + 1] - q[k - 1]) * t + (2 * q[k - 1] - 5 * q[k] + 4 * q[k + 1] - q[k + 2]) * t * t + (3 * q[k] - q[k - 1] - 3 * q[k + 1] + q[k + 2]) * t ** 3)); Rr.append(rs[k - 1] + (rs[k] - rs[k - 1]) * t)
    K.tube('white_s', P, .1, 12, rs=Rr)
    block(K, (-1.0, 2.68, 0), 1.0)
    with K.hi():                                                             # cunho e volta do cabo
        K.box('iron', .19, 1.3, 0, .05, .06, .34, .015); K.tube('rope_f', [(.2 + .02 * math.cos(a * 3), 1.3 + .05 * math.sin(a), .1 * math.cos(a)) for a in np.linspace(0, TAU, 17)[:-1]], .02, 5, close=True)
        K.tube('rope_f', [(-.98, 2.8, .05), (-.55, 2.78, .1), (-.02, 2.2, .13), (.14, 1.35, .08)], .012, 5)
