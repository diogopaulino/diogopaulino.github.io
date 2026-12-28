"""Estrutura naval aparente: anteparas rebitadas, cavernas, vaus, tubulação, conduítes, luminárias de serviço, lambri macho e fêmea."""
import math
import numpy as np
from kit import *
from joinery import strip, casing, RAIL, BASE

PI = math.pi


def studs(K, mat, C, N, r):
    """Cabeças de rebite nos pontos C com normais N: calota de seis lados, 18 triângulos cada."""
    V, F = [], []; A = np.arange(6) * TAU / 6
    for c, n in zip(np.asarray(C, float), np.asarray(N, float)):
        t = np.cross(n, (0, 1, 0) if abs(n[1]) < .9 else (1, 0, 0)); t /= np.linalg.norm(t); d = np.cross(n, t); k = len(V)
        for z, s in ((0, 1.), (r * .55, .72)):
            V += [c + n * z + (t * math.cos(x) + d * math.sin(x)) * r * s for x in A]
        V.append(c + n * r * .8)
        F += [(k + j, k + (j + 1) % 6, k + 6 + (j + 1) % 6, k + 6 + j) for j in range(6)] + [(k + 6 + j, k + 6 + (j + 1) % 6, k + 12) for j in range(6)]
    if V:
        K.raw(mat, V, F)


def rivets(K, mat, a, b, pitch=.075, r=.010, n=(0, 0, 1)):
    """Fiada de cabeças de rebite de a até b; n = normal da chapa."""
    a, b = np.array(a, float), np.array(b, float); q = max(1, int(np.linalg.norm(b - a) / pitch))
    studs(K, mat, [a + (b - a) * (i + .5) / q for i in range(q)], [n] * q, r)


def angle(K, mat, x0, x1, y, h=.075, d=.075, up=1, rv=True):
    """Cantoneira horizontal na parede local, com rebites na aba."""
    t = .010; q = [(0, 0), (d, 0), (d, t * up), (t, t * 1.6 * up), (t, h * up), (0, h * up)]
    strip(K, mat, x0, x1, y, q if up > 0 else q[::-1])
    if rv:
        rivets(K, mat, (x0, y + h * .58 * up, t), (x1, y + h * .58 * up, t), .11, .009)


def frame(K, mat, x, y0, y1, web=.16, bulb=.028, rv=True):
    """Caverna de perfil bulbo na parede local: alma, bulbo e aba rebitada na chapa."""
    P = [(x + .070, 0), (x + .070, .009), (x + .009, .012), (x + .009, web - bulb), (x + bulb * .7, web - bulb * .4), (x + bulb * .6, web), (x - bulb * .2, web + .004), (x - .004, web - bulb * .7), (x - .004, 0)]
    K.grid(mat, [[(px, y0, pz), (px, y1, pz)] for px, pz in P], flip=True)
    if rv:
        rivets(K, mat, (x + .042, y0 + .05, .010), (x + .042, y1 - .05, .010), .14, .009)


def bulkhead(K, L, H, mat='plates_white', ops=(), pitch=.92, web=.12, paint=None, stiff=True, col=True, feet=True, phase=.5):
    """Antepara de aço de 0 a L: chapa, reforços verticais, cantoneiras no pé e no teto, braçola nos vãos."""
    m = paint or mat; ops = sorted(ops); xs = sorted({0, L, *[o[0] for o in ops], *[o[1] for o in ops]})
    for a, b in zip(xs, xs[1:]):
        o = next((o for o in ops if o[0] <= a + 1e-6 and o[1] >= b - 1e-6), None)
        for y0, y1 in ([(0, H)] if not o else [(0, o[2]), (o[3], H)]):
            if y1 - y0 > .02:
                K.quad(mat, (a, y0, 0), (b, y0, 0), (b, y1, 0), (a, y1, 0))
                if col:
                    K.colbox((a + b) / 2, (y0 + y1) / 2, -.08, b - a, y1 - y0, .16)
        if o:
            ring = lambda i, d: [(a - i, o[2] - (i if o[2] > .05 else 0), d), (b + i, o[2] - (i if o[2] > .05 else 0), d), (b + i, o[3] + i, d), (a - i, o[3] + i, d)]
            q = [ring(*p) for p in ((.085, 0), (.085, .012), (.012, .014), (.010, .055), (0, .055), (0, -.16))]
            for i in range(len(q) - 1):
                for k in range(4):
                    if k or o[2] > .05:
                        K.quad(m, q[i][k], q[i][(k + 1) % 4], q[i + 1][(k + 1) % 4], q[i + 1][k])
            for p, r in (((a - .05, max(o[2], .02), .012), (a - .05, o[3] + .05, .012)), ((b + .05, max(o[2], .02), .012), (b + .05, o[3] + .05, .012)), ((a - .05, o[3] + .05, .012), (b + .05, o[3] + .05, .012))):
                rivets(K, m, p, r, .10, .010)
        elif feet:
            angle(K, m, a, b, 0)
    angle(K, m, 0, L, H, up=-1)
    if stiff:
        n = max(1, round(L / pitch)); p = L / n
        for i in range(n):
            x = (i + phase) * p; o = next((o for o in ops if o[0] - .14 < x < o[1] + .10), None)
            frame(K, m, x, .0 if not o else o[3] + .10, H, web) if not o or H - o[3] > .35 else None


def beam(K, mat, a, b, y, web=.20, knee=.32, rv=False):
    """Vau de perfil bulbo sob o convés entre a e b (x, z), com esquadros nas pontas."""
    a, b = np.array(a, float), np.array(b, float); d = b - a; L = np.linalg.norm(d); bl = .034
    with K.at(T(a[0], y, a[1]), R('y', math.atan2(-d[1], d[0]))):
        P = [(-.075, 0), (-.075, -.010), (-.010, -.013), (-.009, -web + bl), (-bl * .6, -web + bl * .3), (-bl * .5, -web), (bl * .7, -web - .003), (bl * .8, -web + bl * .5), (.006, -web + bl * 1.2), (.006, 0)]
        K.grid(mat, [[(0, py, pz), (L, py, pz)] for pz, py in P])
        if rv:
            rivets(K, mat, (0, -.0105, -.045), (L, -.0105, -.045), .16, .010, (0, -1, 0))
        if knee:
            for x, s in ((0, 1), (L, -1)):
                V = [(x, -web * .5, .007), (x + s * knee, -web * .5, .007), (x + s * knee * .86, -web - .02, .007), (x + s * .05, -web - knee, .007), (x, -web - knee, .007)]
                K.poly(mat, V if s < 0 else V[::-1]); W = [(p[0], p[1], -.007) for p in V]; K.poly(mat, W[::-1] if s < 0 else W)
                e = [(V[2][0], V[2][1]), (V[3][0], V[3][1])]; K.quad(mat, *[(e[0][0], e[0][1], .02), (e[1][0], e[1][1], .02), (e[1][0], e[1][1], -.02), (e[0][0], e[0][1], -.02)][::-s])
                rivets(K, mat, (x + s * .06, -web * .75, .007), (x + s * .06, -web - knee * .8, .007), .07, .010)


def deckhead(K, mat, X, Z, y, pitch=.92, web=.20, axis='x', plate='plates_white', knee=.3):
    """Teto de chapa com vaus de lado a lado."""
    K.quad(plate, (-X, y, -Z), (X, y, -Z), (X, y, Z), (-X, y, Z)); L = Z if axis == 'x' else X; n = max(1, round(2 * L / pitch))
    for i in range(n):
        c = -L + (i + .5) * 2 * L / n; beam(K, mat, *(((-X, c), (X, c)) if axis == 'x' else ((c, -Z), (c, Z))), y, web, knee)


def pipe(K, mat, pts, r, flange=1.8, hang=0, clip='iron', y=None):
    """Tubo com curvas suaves, flanges parafusadas a cada `flange` m e pendurais até a altura y."""
    P = [np.array(p, float) for p in pts]; Q = [P[0]]
    for a, b, c in zip(P, P[1:], P[2:]):
        u, v = (a - b) / np.linalg.norm(a - b), (c - b) / np.linalg.norm(c - b); k = min(3 * r, .45 * np.linalg.norm(a - b), .45 * np.linalg.norm(c - b))
        for t in np.linspace(0, 1, 6):
            Q.append((b + u * k) * (1 - t) ** 2 + 2 * b * t * (1 - t) + (b + v * k) * t ** 2)
    Q.append(P[-1]); K.tube(mat, Q, r, max(10, min(20, int(r * 200))) if r < .15 else 44, caps=True)
    for a, b in zip(P, P[1:]):
        L = np.linalg.norm(b - a); d = (b - a) / L; h = np.array([0, 1, 0]) if abs(d[1]) < .9 else np.array([1, 0, 0]); s = np.cross(h, d); s /= np.linalg.norm(s); h = np.cross(d, s); M = np.eye(4); M[:3, 0], M[:3, 1], M[:3, 2] = s, d, h
        n = int(L / flange) if flange else 0
        for i in range(n):
            M[:3, 3] = a + d * L * (i + .5) / n
            with K.at(M):
                g = r * 1.62; K.lathe(mat, [(r, -.018), (g, -.018), (g, -.002), (g * .985, 0), (g, .002), (g, .018), (r, .018)], max(12, min(24, int(r * 220))) if r < .15 else 48)
                for j in range(8 if r > .06 else 6):
                    t = TAU * j / (8 if r > .06 else 6); K.lathe(clip, [(.0001, -.028), (r * .13, -.028), (r * .13, .028), (.0001, .028)], 6, math.cos(t) * r * 1.33, 0, math.sin(t) * r * 1.33)
        for i in range(int(L / hang) if hang and abs(d[1]) < .3 else 0):
            c = a + d * L * (i + .5) / int(L / hang) + d * .3; M[:3, 3] = c
            with K.at(M):
                K.lathe(clip, [(r + .002, -.018), (r + .010, -.018), (r + .010, .018), (r + .002, .018)], 14)
            K.box(clip, c[0], (c[1] + r + y) / 2, c[2], .026, y - c[1] - r, .010, 0, faces='xXzZ')


def valve(K, p, axis='x', r=.05, mat='iron', wheel='red_paint'):
    """Registro de volante sobre um tubo de raio r."""
    with K.at(T(*p), *( () if axis == 'x' else (R('y', PI / 2),))):
        K.sphere(mat, 0, 0, 0, r * 1.8, 14, 9); K.lathe(mat, [(r * 1.1, r), (r * 1.1, r * 2.2), (r * .6, r * 2.4), (r * .22, r * 2.5), (r * .22, r * 4.6)], 12)
        A = np.linspace(0, TAU, 21)[:-1]; K.tube(wheel, [(math.cos(a) * r * 1.9, r * 4.4, math.sin(a) * r * 1.9) for a in A], r * .20, 6, close=True)
        for i in range(4):
            K.rod(wheel, (0, r * 4.4, 0), (math.cos(i * PI / 2) * r * 1.9, r * 4.4, math.sin(i * PI / 2) * r * 1.9), r * .13, 5)


def conduit(K, pts, r=.011, mat='steel_paint', box=2.4):
    """Conduíte de luz com caixas de passagem redondas."""
    K.tube(mat, pts, r, 6); P = [np.array(p, float) for p in pts]
    for a, b in zip(P, P[1:]):
        L = np.linalg.norm(b - a)
        for i in range(int(L / box)):
            c = a + (b - a) * (i + .5) / int(L / box); K.box(mat, *c, .07, .05, .07, .012)


def cage_lamp(k, glow='milkglass'):
    """Luminária de antepara ou de teto com vidro e grade de latão; topo em y = 0."""
    k.lathe('brass', [(.10, 0), (.10, -.012), (.082, -.030), (.080, -.042)], 24); k.lathe(glow, [(.070, -.036), (.072, -.075), (.056, -.125), (.028, -.150), (.001, -.156)], 20)
    for i in range(6):
        a = TAU * i / 6; k.tube('brass', [(math.cos(a) * q, y, math.sin(a) * q) for q, y in ((.080, -.038), (.084, -.085), (.066, -.140), (.032, -.168), (0, -.174))], .0042, 5)
    k.tube('brass', [(math.cos(a) * .084, -.088, math.sin(a) * .084) for a in np.linspace(0, TAU, 25)[:-1]], .0042, 5, close=True)


def shade_lamp(k):
    """Refletor esmaltado de porão: prato de ferro, lâmpada nua."""
    k.rod('iron', (0, 0, 0), (0, -.30, 0), .008, 6); k.lathe('iron', [(.03, -.26), (.05, -.30), (.06, -.31), (.20, -.375), (.205, -.385)], 24); k.lathe('white', [(.20, -.384), (.06, -.318), (.001, -.312)], 24); k.sphere('bulb', 0, -.375, 0, .034, 12, 8)


def boards(K, L, H, mat='tabuas', ops=(), w=.108, base='white', cap=True, dado=None, col=True):
    """Lambri macho e fêmea (canal em V no relevo da textura), rodapé e cimalha."""
    ops = sorted(ops); xs = sorted({0, L, *[o[0] for o in ops], *[o[1] for o in ops]})
    for a, b in zip(xs, xs[1:]):
        o = next((o for o in ops if o[0] <= a + 1e-6 and o[1] >= b - 1e-6), None); u = max(1, round((b - a) / w)) * .1125
        for y0, y1 in ([(0, H)] if not o else [(0, o[2]), (o[3], H)]):
            if y1 - y0 < .02:
                continue
            K.quad(mat, (a, y0, 0), (b, y0, 0), (b, y1, 0), (a, y1, 0), [(0, y0), (u, y0), (u, y1), (0, y1)])
            if col:
                K.colbox((a + b) / 2, (y0 + y1) / 2, -.08, b - a, y1 - y0, .16)
        if o:
            casing(K, base, a, b, o[2], o[3], o[2] > .05)
        else:
            strip(K, base, a, b, 0, BASE)
            if dado:
                strip(K, base, a, b, dado, RAIL)
    if cap:
        strip(K, base, 0, L, H - .09, [(0, 0), (.014, .002), (.020, .022), (.030, .046), (.052, .066), (.060, .072), (.060, .090)])


def porthole(K, x, y, r=.15, glow='daylight', mat='brass', z=.0, deep=.0):
    """Vigia com aro de latão, parafusos de orelha e vidro."""
    with K.at(T(x, y, z), R('x', PI / 2)):
        K.lathe(mat, [(r, -.02), (r, .012), (r + .010, .026), (r + .026, .030), (r + .036, .022), (r + .040, .012), (r + .068, .010), (r + .070, 0)], 40)
        for i in range(10):
            a = TAU * (i + .5) / 10; K.lathe(mat, [(.009, .008), (.009, .015), (.005, .018), (.0001, .018)], 6, math.cos(a) * (r + .054), 0, math.sin(a) * (r + .054))
        for a in (.6, .6 + PI):
            K.lathe(mat, [(.014, .010), (.014, .050), (.020, .054), (.020, .070), (.0001, .074)], 10, math.cos(a) * (r + .030), 0, math.sin(a) * (r + .030))
    K.poly(glow, [(x + math.cos(a) * r, y + math.sin(a) * r, z + .004) for a in np.linspace(0, TAU, 41)[:-1]], [(.5 + math.cos(a) * .5, .5 + math.sin(a) * .5) for a in np.linspace(0, TAU, 41)[:-1]])


def handrail(K, pts, h=.95, mat='steel', post=1.3, mid=True, r=.017):
    """Guarda-corpo de tubo com montantes e bola de latão."""
    P = [np.array(p, float) for p in pts]; U = np.array([0, h, 0]); K.tube(mat, [p + U for p in P], r, 8)
    if mid:
        K.tube(mat, [p + U * .52 for p in P], r * .72, 6)
    for i, (a, b) in enumerate(zip(P, P[1:])):
        n = max(1, round(np.linalg.norm(b - a) / post))
        for j in range(n + (i == len(P) - 2)):
            c = a + (b - a) * j / n; K.rod(mat, c, c + U, r, 8)
            for q in (1., .52) if mid else (1.,):
                K.sphere(mat, *(c + U * q), r * 1.75, 10, 7)
        K.colquad(a, b, b + U * 1.1, a + U * 1.1); K.colquad(b, a, a + U * 1.1, b + U * 1.1)


def ladder(K, x, z, y0, y1, w=.42, mat='steel', face='z', hoops=False):
    """Escada marinheiro vertical."""
    with K.at(T(x, 0, z), *( () if face == 'z' else (R('y', PI / 2),))):
        for s in (-1, 1):
            K.box(mat, s * w / 2, (y0 + y1) / 2, 0, .012, y1 - y0, .05, 0, faces='xXzZ')
        for i in range(int((y1 - y0) / .30)):
            K.rod(mat, (-w / 2, y0 + .28 + i * .30, 0), (w / 2, y0 + .28 + i * .30, 0), .011, 7)


def gauge(K, x, y, z=0, r=.11):
    """Manômetro de caixa de latão; plano XY, frente +z."""
    with K.at(T(x, y, z), R('x', PI / 2)):
        K.lathe('brass', [(r, 0), (r * 1.06, .012), (r * 1.06, .045), (r * .97, .056), (r * .90, .050), (r * .90, .040)], 30)
    n = 28; K.poly('porcelain', [(x + math.cos(TAU * i / n) * r * .91, y + math.sin(TAU * i / n) * r * .91, z + .040) for i in range(n)])
    for i in range(11):
        a = -PI * .25 + i * PI * 1.5 / 10; q = 1 if i % 5 == 0 else .6; c, s = math.cos(a), math.sin(a); u, v = r * .82, r * (.82 - .16 * q); t = .0022
        K.quad('bakelite', (x + c * v + s * t, y + s * v - c * t, z + .0415), (x + c * u + s * t, y + s * u - c * t, z + .0415), (x + c * u - s * t, y + s * u + c * t, z + .0415), (x + c * v - s * t, y + s * v + c * t, z + .0415))
    a = 1.9; K.tube('bakelite', [(x - math.cos(a) * r * .2, y - math.sin(a) * r * .2, z + .045), (x + math.cos(a) * r * .72, y + math.sin(a) * r * .72, z + .045)], .003, 4, rs=[.0045, .0015]); K.sphere('brass', x, y, z + .045, r * .07, 8, 5)
