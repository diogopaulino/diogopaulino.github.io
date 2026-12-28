"""Ornatos entalhados e fundidos: folha de acanto, roseta, frutos, festão, volutas de ferro com espessura, fita e máscara.
Tudo no plano XY com a frente para +z, salvo indicação; k é um Kit."""
import math
import numpy as np
from kit import *

PI = math.pi
unit = lambda v: np.asarray(v, float) / (np.linalg.norm(v) + 1e-12)


def frame(d, n=(0, 0, 1)):
    """Matriz 4x4 com y = direção d e z o mais perto possível de n."""
    y = unit(d); x = np.cross(y, n)
    if np.linalg.norm(x) < 1e-6:
        x = np.cross(y, (1, 0, 0))
    x = unit(x); z = np.cross(x, y)
    m = np.eye(4); m[:3, 0], m[:3, 1], m[:3, 2] = x, y, z
    return m


def leaf(k, mat, L=.1, w=.05, lobes=3, bend=.6, cup=.25, tip=.5, nt=12, ns=4, thick=0, vein=.12):
    """Folha recortada: nasce na origem, cresce em +y, abre em +z. bend = curvatura, tip = ponta que enrola."""
    P = []
    th, y, z = 0., 0., 0.
    ts = np.linspace(0, 1, nt + 1)
    for i, t in enumerate(ts):
        if i:
            th = bend * (t - .15) + tip * max(0, t - .7) * 4
            dl = L / nt; y += math.cos(th) * dl; z += math.sin(th) * dl
        env = math.sin(PI * min(1, .12 + .88 * t) ** .8) ** .75 if t < 1 else 0
        cut = 1 - .34 * abs(math.cos(lobes * PI * t)) ** 1.5 if 0 < t < 1 else 1
        q = w / 2 * max(.03, env) * cut
        row = []
        for s in np.linspace(-1, 1, 2 * ns + 1):
            a = abs(s)
            h = cup * q * a * a - vein * w * (1 - min(1, a * 5)) * (1 - t) * .6 + .07 * w * math.sin(a * PI * 2.2) * (1 - t * .5)
            row.append((s * q, y - math.sin(th) * h + (.10 * L * a * cut if lobes else 0), z + math.cos(th) * h))
        P.append(row)
    P = np.array(P)
    k.grid(mat, P, flip=True)
    if thick:
        B = P - np.array([0, 0, thick]); k.grid(mat, B)
        e = lambda a, b: k.grid(mat, [[p, q] for p, q in zip(a, b)])
        e(P[:, 0], B[:, 0]); e(B[:, -1], P[:, -1]); e(B[0], P[0]); e(P[-1], B[-1])
    return P


def rosette(k, mat, r=.04, petals=8, rows=2, h=.018, nt=5, ns=2):
    """Roseta de pétalas em duas voltas com botão no centro."""
    for j in range(rows):
        n = petals; q = r * (1 - .38 * j)
        for i in range(n):
            a = TAU * (i + .5 * (j % 2)) / n
            with k.at(R('z', a), T(0, r * .12, h * .35 * j)):
                leaf(k, mat, q * .9, q * TAU / n * 1.12, 0, .35 + .35 * j, .5, .35, nt, ns, vein=.2)
    k.sphere(mat, 0, 0, h * .55, r * .2, 8, 5)


def berry(k, mat, x, y, z, r, seg=7, rings=5, sy=1):
    k.sphere(mat, x, y, z, r, seg, rings, sy=sy)


def cluster(k, mat, r=.05, seed=0, leaves=5, fine=1.):
    """Apanhado de frutos e folhas (romã, pera, uvas, rosa) para festões e pingentes."""
    g = np.random.RandomState(seed)
    seg = max(5, int(8 * fine))
    for i in range(leaves):
        a = TAU * i / leaves + g.uniform(-.3, .3)
        with k.at(R('z', a), T(0, r * .35, -.1 * r), R('x', g.uniform(-.1, .35))):
            leaf(k, mat, r * g.uniform(.95, 1.25), r * .8, 3, .5, .3, .5, max(5, int(9 * fine)), max(2, int(3 * fine)))
    kind = seed % 4
    if kind == 0:                                                          # romã com coroa
        k.sphere(mat, 0, 0, r * .3, r * .55, seg + 4, seg)
        for i in range(6):
            with k.at(T(0, 0, r * .8), R('z', TAU * i / 6), R('x', .9)):
                leaf(k, mat, r * .28, r * .2, 0, .2, .2, .2, 3, 1)
    elif kind == 1:                                                        # uvas
        for i in range(int(16 * fine) + 6):
            t = g.rand(); a = g.rand() * TAU; q = r * .5 * math.sqrt(g.rand()) * (1 - .5 * t)
            k.sphere(mat, math.cos(a) * q, r * .5 - t * r * 1.1, r * .2 + r * .3 * g.rand(), r * .17, 6, 4)
    elif kind == 2:                                                        # rosa
        rosette(k, mat, r * .75, 6, 3, r * .55, 4, 2)
    else:                                                                  # peras e maçã
        for a, q in ((.6, .5), (2.6, .46), (4.6, .5)):
            with k.at(T(math.cos(a) * r * .38, math.sin(a) * r * .38, r * .25), R('z', a - PI / 2)):
                k.lathe(mat, [(.001, -r * q), (r * q * .72, -r * q * .6), (r * q * .8, -r * .02), (r * q * .4, r * q * .75), (r * q * .2, r * q * 1.05), (.001, r * q * 1.15)], seg + 1)


def drop(k, mat, L, r=.045, seed=0, fine=1., top=True):
    """Pingente vertical de frutos e folhas: começa em y = 0 e desce até -L."""
    n = max(2, round(L / (r * 1.45)))
    for i in range(n):
        t = i / max(1, n - 1); q = r * (.82 + .3 * math.sin(PI * (.25 + .6 * t)))
        with k.at(T(.12 * r * (-1) ** i, -r - (L - 2 * r) * t, 0)):
            cluster(k, mat, q * (1 if t < .95 else .8), seed + i, 5, fine)
    if top:
        for s in (-1, 1):
            ribbon(k, mat, [(0, 0, .004), (s * r * .7, r * .55, .012), (s * r * 1.15, r * .05, .006), (s * r * .8, -r * .8, .004), (s * r * 1.2, -r * 1.5, .003)], r * .3)


def ribbon(k, mat, pts, w, n=14):
    """Fita ondulada sobre uma curva suave; w = largura."""
    C = smooth(pts, n); m = len(C); P = []
    for i in range(m):
        d = unit(C[min(m - 1, i + 1)] - C[max(0, i - 1)]); s = unit(np.cross(d, (0, 0, 1))); t = i / (m - 1)
        q = w / 2 * (.45 + .55 * math.sin(PI * min(1, .15 + t)) + .1)
        P.append([C[i] - s * q, C[i] + np.array([0, 0, .35 * w]), C[i] + s * q])
    k.grid(mat, P, flip=True); k.grid(mat, np.array(P) - [0, 0, .001])


def smooth(pts, n=24, close=False):
    """Catmull-Rom centrípeta reamostrada em n trechos iguais."""
    P = np.array(pts, float); m = len(P)
    Q = np.vstack([P[-1:], P, P[:2]]) if close else np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]])
    out = []
    for i in range(m if close else m - 1):
        a, b, c, d = Q[i], Q[i + 1], Q[i + 2], Q[(i + 3) % len(Q)] if not close else (np.vstack([P, P, P]))[i + 2]
        for t in np.linspace(0, 1, 9)[:-1]:
            out.append(.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    out.append(P[0] if close else P[-1]); out = np.array(out)
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(out, axis=0), axis=1))])
    s = np.linspace(0, L[-1], n + 1)
    return np.stack([np.interp(s, L, out[:, j]) for j in range(3)], 1)


def bar(k, mat, pts, w=.012, d=.012, taper=None, close=False, up=(0, 0, 1)):
    """Barra de ferro de seção retangular chanfrada (6 lados) ao longo de uma curva no plano XY; w = largura à vista, d = fundo."""
    P = np.asarray(pts, float); n = len(P); V = []
    U = np.asarray(up, float)
    for i in range(n):
        a = P[(i - 1) % n] if close or i else P[i]; b = P[(i + 1) % n] if close or i < n - 1 else P[i]
        s = np.cross(U, b - a); s = s / (np.linalg.norm(s) + 1e-9)
        q = taper[i] if taper is not None else 1.
        for u, v in ((-.5, -.5), (-.5, .22), (-.24, .5), (.24, .5), (.5, .22), (.5, -.5)):
            V.append(P[i] + s * u * w * q + U * v * d * (.5 + .5 * q))
    F = []
    for i in range(n if close else n - 1):
        j = (i + 1) % n
        for c in range(6):
            e = (c + 1) % 6; F.append((i * 6 + c, i * 6 + e, j * 6 + e, j * 6 + c))
    if not close:
        F += [tuple(range(6))[::-1], tuple((n - 1) * 6 + c for c in range(6))]
    k.raw(mat, V, F)


def spiral(cx, cy, r0, r1, a0, turns, hand=1, seg=26, z=0):
    """Pontos de uma voluta logarítmica que vai de r0 a r1."""
    t = np.linspace(0, 1, seg)
    r = r0 * (r1 / r0) ** t; a = a0 + hand * turns * TAU * t
    return np.stack([cx + np.cos(a) * r, cy + np.sin(a) * r, np.full(seg, z)], 1)


def cscroll(p0, p1, r0, r1, side=1, turns=1.15, seg=22, belly=.0):
    """Voluta em C ou S: duas espirais ligadas por uma curva. p0/p1 = centros; r0/r1 = raios."""
    p0, p1 = np.array(p0, float), np.array(p1, float)
    d = p1 - p0; a = math.atan2(d[1], d[0]); n = np.array([-d[1], d[0]]) / np.hypot(*d)
    A = spiral(p0[0], p0[1], r0, r0 * .16, a + side * PI / 2, turns, side, seg)[::-1]
    s1 = side if belly >= 0 else -side
    B = spiral(p1[0], p1[1], r1, r1 * .16, a + s1 * PI / 2, turns, -s1, seg)
    q0, q1 = A[-1][:2], B[0][:2]
    mid = [tuple((q0 + (q1 - q0) * t + n * side * abs(belly) * math.sin(PI * t) * np.hypot(*d))) + (0,) for t in np.linspace(0, 1, 9)[1:-1]]
    C = np.vstack([A, mid, B])
    m = len(C); i = np.arange(m) / (m - 1)
    return C, .5 + .75 * np.sin(PI * i) ** .7


def egg(cx, cy, rx, ry, n=36, k=.0):
    """Contorno de medalhão; k > 0 deixa a base mais estreita."""
    a = np.linspace(0, TAU, n, endpoint=False)
    return np.stack([cx + np.cos(a) * rx * (1 + k * np.sin(a)), cy + np.sin(a) * ry, 0 * a], 1)
