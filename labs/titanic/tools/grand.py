"""Grande Escadaria de vante, Conveses A e dos Botes, refeita pelas fotos do Olympic de 1911 (guarda-corpo, pilaretes, colunas,
cúpula, relógio). Medidas: poço de 5,0 x 7,8 m, lances laterais de 1,35 m, dez espelhos até o patamar e sete até a galeria."""
import math
import numpy as np
from kit import *
from joinery import *
import joinery as J
import ironwork as I
import ornament as O
import figures
import statue as A_
import furniture as F
import doors as D
import elevator as E
import rooms

PI = math.pi
A, BD, X, Z = 0., 2.9, 8.53, 5.03
CA, CB, B = 2.62, BD + 2.5, -2.75
ZL, YM = 3.1, 1.706                                                       # borda e altura do patamar
W0, W1, W2 = 2.42, 2.5, 3.85                                              # lance central, linha do corrimão interno, parede dos lances
ZT = ZL - 7 * .30                                                         # chegada dos lances na galeria
ZA, UX, BOW = -2.75, 1.98, .46                                            # fundo do poço, pilaretes da sacada curva, barriga
ZO = .95                                                                  # começo da descida para o Convés B
FL, TR = 'lino_grand', 'lino_tread'
DZ, RX, RZ = 1.20, 2.19, 3.55                                             # cúpula


def side(K, i, X=X, Z=Z):
    return K.at(*[(T(-X, 0, -Z),), (T(X, 0, -Z), R('y', -PI / 2)), (T(X, 0, Z), R('y', PI)), (T(-X, 0, Z), R('y', PI / 2))][i])


def bow(x):
    return ZA - BOW * (1 - (x / UX) ** 2)


def deck_cells(y, up, K, mat, col=False):
    """Piso (ou forro) da galeria: tudo menos o poço e a faixa dos lances."""
    q = lambda a, b, c, d: [(a, y, d), (b, y, d), (b, y, c), (a, y, c)]
    cells = []
    for s in (-1, 1):
        for a, b in ((W2, X), (W1, W2)):
            for c, d in ((-Z, ZA), (ZA, ZT), (ZT, Z)):
                if a == W1 and c == ZT:
                    continue
                cells.append((*sorted((s * a, s * b)), c, d))
        cells.append((*sorted((s * UX, s * W1)), -Z, ZA))
    for a, b, c, d in cells:
        K.quad(mat, *(q(a, b, c, d) if up else q(a, b, c, d)[::-1]))
        if col:
            K.colbox((a + b) / 2, y - .12, (c + d) / 2, b - a, .24, d - c)
    xs = np.linspace(-UX, UX, 25)
    for a, b in zip(xs, xs[1:]):
        p = [(a, y, bow(a)), (b, y, bow(b)), (b, y, -Z), (a, y, -Z)]; K.quad(mat, *(p if up else p[::-1]))
        if col:
            K.colquad(*p)


def border(K, pts, y, off=.16, w=.055, close=False):
    """Fita escura do linóleo que acompanha paredes e guarda-corpo."""
    for a, b in ((off, off + w), (off + w + .05, off + w + .062)):
        K.sweep('lino_black', [(p[0], y + .0022, p[-1]) for p in pts], [(a, 0), (b, 0)], close=close)


def tread_flight(K, W, zl, ym, n, run):
    """Lance central com os primeiros degraus em leque; piso claro, focinho de latão e espelho de carvalho com friso."""
    rise = ym / n
    for i in range(n):
        z0 = zl - run * (n - i); y = rise * (i + 1); f = 1.02 * max(0, 1 - i / 4.0) ** 1.7; b = .36 * max(0, 1 - i / 4.6) ** 1.3; ww = W + f; N = 28 if i < 5 else 6; fr = []
        for k in range(N + 1):
            t = -1 + 2 * k / N; fr.append((t * ww, z0 - .02 - (b * (1 - t * t) ** .5 if b > .01 else 0)))
        zb = z0 + run + .03
        G = lambda m, rows, uv=None: K.grid(m, rows, uv=uv, flip=True)
        G(TR, [[(x, y + .0012, z + .062), (x, y + .0012, zb)] for x, z in fr])
        G('oak', [[(x, y, z + .010), (x, y, z + .066)] for x, z in fr], [[(z * .2, x), (z * .2 + .06, x)] for x, z in fr])
        G('brass', [[(x * .995, y + .0026, z + .022), (x * .995, y + .0026, z + .056)] for x, z in fr])
        nose = [(z_, h) for z_, h in ((.010, 0), (.002, -.004), (-.003, -.012), (-.003, -.022), (.003, -.031), (.012, -.034), (.024, -.034))]
        G('oak', [[(x, y + h, z + dz) for dz, h in nose[::-1]] for x, z in fr], [[(h * 1.3 + z * .2, x) for dz, h in nose[::-1]] for x, z in fr])
        G('oak', [[(x, y - rise, z + .024), (x, y - .034, z + .024)] for x, z in fr], [[(0 + i * .37, x), (rise + i * .37, x)] for x, z in fr])
        for s in (-1, 1):
            K.quad('oak', *[(s * ww, y - rise, fr[0][1] + .02), (s * ww, y - rise, zb), (s * ww, y, zb), (s * ww, y, fr[0][1] + .01)][::s])
    K.colquad((-W - 1.0, 0, zl - run * (n + .5)), (W + 1.0, 0, zl - run * (n + .5)), (W + .1, ym, zl - run * .5), (-W - .1, ym, zl - run * .5)); K.colquad((-W - .1, ym, zl - run * .5), (W + .1, ym, zl - run * .5), (W + .1, ym, zl), (-W - .1, ym, zl))


def side_steps(K, x0, x1, z0, y0, n, rise, run, dz):
    """Lance reto com o mesmo acabamento; dz = sentido da subida."""
    L = x1 - x0; c = (x0 + x1) / 2; u = np.linspace(x0, x1, 4)
    for i in range(n):
        z = z0 + dz * run * i; y = y0 + rise * (i + 1); zb = z + dz * (run + .03); fl = dz < 0
        G = lambda m, rows, uv=None: K.grid(m, rows, uv=uv, flip=not fl)
        G(TR, [[(x, y + .0012, z + dz * .042), (x, y + .0012, zb)] for x in u])
        G('oak', [[(x, y, z - dz * .010), (x, y, z + dz * .046)] for x in u], [[(i * .3, x), (i * .3 + .06, x)] for x in u])
        G('brass', [[(x, y + .0026, z + dz * .002), (x, y + .0026, z + dz * .036)] for x in u])
        nose = [(z_, h) for z_, h in ((-.010, 0), (-.018, -.004), (-.023, -.012), (-.023, -.022), (-.017, -.031), (-.008, -.034), (.004, -.034))]
        G('oak', [[(x, y + h, z + dz * d) for d, h in nose[::-1]] for x in u], [[(h * 1.3 + i * .3, x) for d, h in nose[::-1]] for x in u])
        G('oak', [[(x, y - rise, z + dz * .004), (x, y - .034, z + dz * .004)] for x in u], [[(i * .37, x), (rise + i * .37, x)] for x in u])
    y1, zt = y0 + rise * n, z0 + dz * run * n
    K.colquad((x0, y0, z0 - dz * run * .5), (x1, y0, z0 - dz * run * .5), (x1, y1, zt - dz * run * .5), (x0, y1, zt - dz * run * .5)); K.colquad((x0, y1, zt - dz * run * .5), (x1, y1, zt - dz * run * .5), (x1, y1, zt), (x0, y1, zt))


def inset(P, d):
    """Encolhe um polígono convexo (anti-horário) em d."""
    P = np.array(P, float); n = len(P); out = []
    for i in range(n):
        a, b, c = P[i - 1], P[i], P[(i + 1) % n]; u, v = b - a, c - b; u /= np.linalg.norm(u); v /= np.linalg.norm(v)
        n0, n1 = np.array([-u[1], u[0]]), np.array([-v[1], v[0]]); k = n0 + n1; out.append(b + k * d / max(.2, k @ n0))
    return out


def poly_panel(K, mat, P, prof=J.FIELD):
    """Almofada de contorno livre (rampas, tímpanos) no plano XY local."""
    o = jitter(P[0][0], P[0][1], *K.m[:2, 3]); rr = [[(*p, d) for p in inset(P, i)] for i, d in prof]; n = len(P); V, U, F_ = [], [], []
    for r0, r1 in zip(rr, rr[1:]):
        for i in range(n):
            j = (i + 1) % n; q = [np.array(r0[i]), np.array(r0[j]), np.array(r1[j]), np.array(r1[i])]; e = q[1] - q[0]; e = e / np.linalg.norm(e); m = np.array([-e[1], e[0], 0])
            F_.append(tuple(len(V) + t for t in range(4))); V += q; U.append([(p @ m + p[2] + o[0], p @ e + o[1]) for p in q])
    K.raw(mat, V, F_, U); K.raw(mat, rr[-1], [tuple(range(n))], [[(p[0] + o[0], p[1] + o[1]) for p in rr[-1]]])


# ---------------------------------------------------------------- relógio
def clock_wall(K_):
    """Moldura do painel Honra e Glória: pilastras, arco pleno com aduela, tímpano de volutas e festões, frisos de frutos. Base em y = 0."""
    K = Kit(); M, C, TM = 'oak', 'oak_carved', 'oak_trim'; y0 = 1.02; ys = 2.60; ri, ro = .575, .80
    with K_.at(T(0, y0, .020)):
        figures.honour_glory(K_)
    q = lambda i, d: [(-.41 - i, y0 - i, d), (.41 + i, y0 - i, d), (.41 + i, y0 + 1.22 + i, d), (-.41 - i, y0 + 1.22 + i, d)]
    P = [(.110, 0), (.110, .070), (.104, .080), (.092, .084), (.080, .076), (.072, .066), (.030, .060), (.024, .072), (.012, .072), (0, .058), (0, .010)]
    rr = [q(*p) for p in P]; V, F_, U = [], [], []
    for a, b in zip(rr, rr[1:]):
        for i in range(4):
            j = (i + 1) % 4; c = [np.array(a[i]), np.array(a[j]), np.array(b[j]), np.array(b[i])]; ax = i % 2; F_.append(tuple(len(V) + t for t in range(4))); V += c; U.append([(p[1 - ax] + p[2], p[ax]) for p in c])
    K.raw(M, V, F_, U)
    # fundo atrás dos frisos, pilastras laterais
    for s in (-1, 1):
        K.box(M, s * .585, (y0 + ys) / 2 - .05, .012, .150, ys - y0 + .10, .024, 0, faces='xXZ')
        K.proto('friso_frutos', A_.slimmed(lambda k: O.drop(k, C, 1.18, .046, 0, .72), 3400)); K.put('friso_frutos', T(s * .585, y0 + 1.20, .026))
        x = s * .715; w = .155; d = .085
        K.box(M, x, ys / 2 - .08, d / 2, w, ys - .16, d, .004, faces='xXyYZ'); K.box(M, x, .09, d / 2 + .010, w + .04, .18, d + .02, .006, faces='xXyYZ'); K.box(M, x, .20, d / 2 + .006, w + .024, .035, d + .012, .010, faces='xXyYZ')
        with K.at(T(0, 0, d)):
            K.panel(M, x - w / 2 + .022, .27, w - .044, ys - .60, [(0, 0), (0, .004), (.008, .007), (.016, -.004), (.020, -.008)])
        K.proto('capitel_relogio', lambda k: J.cap_leaf(k, C, w)); K.put('capitel_relogio', T(x, ys, d - .055))
    # entablamento
    yb = y0 + 1.335
    strip(K, M, -.66, .66, 0, [(0, yb), (.070, yb), (.070, yb + .012)]); carve(K, TM, -.66, .66, (.072, yb + .012), (.086, yb + .046), 'leaf')
    strip(K, M, -.66, .66, 0, [(.086, yb + .046), (.092, yb + .050), (.092, yb + .056)]); carve(K, TM, -.66, .66, (.094, yb + .056), (.094, yb + .092), 'dentil')
    strip(K, M, -.66, .66, 0, [(.094, yb + .092), (.118, yb + .096), (.118, yb + .104)]); carve(K, TM, -.66, .66, (.118, yb + .104), (.150, yb + .160), 'acanthus')
    strip(K, M, -.66, .66, 0, [(.150, yb + .160), (.156, yb + .164), (.156, yb + .180), (0, yb + .184)])
    # arco
    path = [(math.cos(a), math.sin(a)) for a in np.linspace(0, PI, 49)]; at = lambda r, z: [(c * r, ys + s * r, z) for c, s in path]
    prof = [(ro + .035, 0), (ro + .035, .060), (ro + .026, .078), (ro + .008, .084), (ro - .004, .074), (ro - .012, .062), (ri + .058, .062), (ri + .052, .070), (ri + .044, .070)]
    rows = [at(r, z) for r, z in prof]; ln = np.linspace(0, PI * ro, 49)
    K.grid(M, np.transpose(np.array(rows), (1, 0, 2)), uv=[[(r + z, l) for r, z in prof] for l in ln], flip=False)
    a_, b_ = at(ri + .044, .070), at(ri, .045); r0, r1 = TRIM['egg']; k_ = (r1 - r0) / .05
    K.grid(TM, np.transpose(np.array([a_, b_]), (1, 0, 2)), uv=[[(l * k_, -r0), (l * k_, -r1)] for l in ln * .72], flip=False)
    K.grid(M, np.transpose(np.array([at(ri, .045), at(ri, .008)]), (1, 0, 2)))
    K.poly(M, [(p[0], p[1], .008) for p in at(ri + .01, 0)])
    # aduela
    yk = ys + ri + .115; K.raw(C, [(s * w, y, z) for y, w, z in ((yk - .16, .055, .100), (yk + .15, .085, .130)) for s, z in ((-1, 0), (-1, z), (1, z), (1, 0))], [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (0, 3, 2, 1), (4, 5, 6, 7)])
    with K.at(T(0, yk + .10, .125)):
        K.tube(C, [(0, math.sin(a) * r, math.cos(a) * r) for a, r in zip(np.linspace(-.6, 2.6 * PI, 20), np.linspace(.050, .010, 20))], .020, 8)
        for s in (-1, 1):
            with K.at(T(0, -.02, .020), R('z', PI + s * .22), R('x', .10)):
                O.leaf(K, C, .21, .075, 3, .2, .9, .35, 14, 4)
    # tímpano: volutas, concha e festões
    with K.at(T(0, ys, .010)):
        for s in (-1, 1):
            top = O.spiral(s * .115, .255, .060, .012, PI * .5 if s > 0 else PI * .5, 1.35, -s, 26)[::-1]; end = O.spiral(s * .470, .090, .042, .010, -PI * .5, 1.2, s, 20)
            C_ = I.curve([tuple(p) for p in top[::3]] + [(s * .215, .275, 0), (s * .300, .165, 0), (s * .385, .062, 0)] + [tuple(p) for p in end[::3]], 64); n = len(C_); G = []
            for i in range(n):
                d = C_[min(n - 1, i + 1)] - C_[max(0, i - 1)]; m = np.array([-d[1], d[0], 0]) / (np.linalg.norm(d) + 1e-9); t = i / (n - 1); w = .012 + .042 * math.sin(PI * min(1, max(0, t))) ** .8; r = .010 * abs(math.sin(i * 1.05))
                G.append([C_[i] + m * w * u + np.array([0, 0, z]) for u, z in ((-1, 0), (-1, .045), (-.72, .050), (-.62, .036 - r), (.62, .036 - r), (.72, .050), (1, .045), (1, 0))])
            K.grid(C, G, flip=s < 0)
            for c, r in ((top[0], .024), (end[-1], .020)):
                with K.at(T(c[0], c[1], .046)):
                    O.rosette(K, C, r * 1.5, 7, 2, .014, 4, 1)
            g = O.smooth([(s * .05, .500, .02), (s * .20, .345, .03), (s * .36, .330, .03), (s * .455, .245, .02)], 9)
            for i, p in enumerate(g):
                with K.at(T(*p)):
                    O.cluster(K, C, .040 + .012 * math.sin(PI * i / 9), i + (3 if s > 0 else 0), 4, .5)
            for i in range(7):                                             # folhagem solta no alto
                with K.at(T(s * (.08 + .045 * i), .520 - .010 * i * i, .004), R('z', -s * (.7 + .22 * i)), R('x', .15)):
                    O.leaf(K, C, .11, .055, 3, .4, .8, .3, 9, 3)
        for i in range(9):                                                 # concha
            with K.at(T(0, .235, .020), R('z', (i - 4) * .30), R('x', .12)):
                O.leaf(K, C, .135 - .006 * abs(i - 4), .040, 0, .2, .7, .5, 8, 2)
        O.cluster(K, C, .055, 1, 6, .7)
        with K.at(T(0, .150, .020)):
            O.cluster(K, C, .070, 2, 7, .8)
        for s in (-1, 1):
            for i in range(4):
                with K.at(T(s * (.05 + .05 * i), .075 + .02 * i, .012), R('z', -s * (1.0 + .15 * i)), R('x', .2)):
                    O.leaf(K, C, .10, .05, 3, .4, .9, .3, 9, 3)
    # enjuntas: acanto em voluta
    for s in (-1, 1):
        with K.at(T(s * .70, ys + .70, .004)):
            for (cx, cy, r, h) in ((s * .02, .0, .105, s), (s * .105, -.21, .070, -s), (-s * .16, .10, .070, s)):
                P_ = O.spiral(cx, cy, r, r * .15, PI * .5, 1.6, h, 34, .012); K.tube(C, P_, .012, 7, rs=np.linspace(.015, .006, 34))
                for i in range(2, 24, 3):
                    d = P_[i + 1] - P_[i]
                    for u in (-1, 1):
                        with K.at(T(*P_[i]), O.frame(d), R('z', u * .8), R('x', .2)):
                            O.leaf(K, C, r * (.62 - .014 * i), r * .34, 3, .4, .7, .3, 7, 2)
    # peitoril, avental e base
    K.box(M, 0, y0 - .148, .055, 1.27, .030, .110, .004); K.box(M, 0, y0 - .185, .045, 1.25, .045, .090, 0, faces='xXyZ'); carve(K, TM, -.625, .625, (.092, y0 - .206), (.092, y0 - .166), 'laurel')
    K.box(M, 0, y0 - .218, .052, 1.27, .020, .104, .004)
    K.box(M, 0, (.50 + y0 - .22) / 2, .012, 1.25, y0 - .72, .024, 0, faces='xXZ')
    with K.at(T(0, .645, .024)):
        for s in (-1, 1):
            P_ = I.curve([tuple(p) for p in O.spiral(s * .47, .035, .075, .014, PI * .5, 1.4, s, 26)[::-1][::3]] + [(s * .36, .12, 0), (s * .22, .06, 0), (s * .11, -.03, 0)], 50); K.tube(C, P_ + [0, 0, .012], .02, 8, rs=np.linspace(.008, .026, 51))
            for i in range(8):
                p = P_[14 + i * 4]; d = P_[15 + i * 4] - p
                for u in (-1, 1):
                    with K.at(T(*p), O.frame(d), R('z', u * .75), R('x', .2)):
                        O.leaf(K, C, .085, .045, 3, .4, .8, .3, 8, 3)
            g = O.smooth([(s * .13, .03, .02), (s * .26, -.075, .03), (s * .44, -.095, .02), (s * .56, -.01, .01)], 8)
            for i, p in enumerate(g):
                with K.at(T(*p)):
                    O.cluster(K, C, .030 + .008 * math.sin(PI * i / 8), i + 1, 4, .45)
        with K.at(T(0, .015, .02)):
            O.cluster(K, C, .085, 0, 8, .9)
    K.panel(M, -.60, .22, 1.20, .27, J.PLAIN); strip(K, M, -.80, .80, 0, [(0, 0), (.09, 0), (.09, .13), (.075, .155), (.060, .170), (0, .180)])
    K_.protos.update({n: p for n, p in K.protos.items() if n not in K_.protos}); q = A_.slim(K, {C: 21000})
    for m, G in q.g.items():
        K_.raw(m, np.concatenate(G['v']), G['f'], G['uv'])
    for n, m in K.inst:
        K_.put(n, m)


# ---------------------------------------------------------------- cúpula
def dome(K, y, cx, cz, rx, rz, H=.98, drum=.40):
    """Anel de carvalho entalhado, cimalhas de estuque e cúpula de vidro com a serralheria da foto: nervuras, ovais e retângulos recortados."""
    seg = 112; al = [TAU * i / seg for i in range(seg)]
    ell = lambda e, h: [(cx + math.cos(a) * (rx + e), y + h, cz + math.sin(a) * (rz + e)) for a in al]
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.roll(np.array(ell(0, 0)), -1, 0) - np.array(ell(0, 0)), axis=1))])

    def ring(mat, pts, row=None):
        P = np.array([ell(e, h) for e, h in pts]); P = np.concatenate([P, P[:, :1]], 1); G = np.transpose(P, (1, 0, 2))
        if row:
            r0, r1 = TRIM[row]; h = math.dist(*pts); reps = max(1, round(L[-1] * (r1 - r0) / h / .5)); k = reps * .5 / L[-1]
            K.grid(mat, G, uv=[[(L[i] * k, -r1), (L[i] * k, -r0)] for i in range(seg + 1)], flip=False)
        else:
            t = [0]
            for a, b in zip(pts, pts[1:]):
                t.append(t[-1] + math.dist(a, b))
            K.grid(mat, G, uv=[[(q, L[i]) for q in t] for i in range(seg + 1)], flip=False)
    ring('oak', [(.16, -.002), (.13, -.03), (.10, -.036)]); ring('oak_trim', [(.10, -.036), (.035, -.012)], 'acanthus'); ring('oak', [(.035, -.012), (.028, -.012), (.022, .0), (.022, .02)])
    ring('white', [(.022, .02), (.012, .024), (.012, .040)]); ring('white_trim', [(.012, .040), (-.010, .075)], 'egg'); ring('white', [(-.010, .075), (-.014, .080), (-.014, .090)]); ring('white_trim', [(-.014, .090), (-.014, .140)], 'dentil')
    ring('white', [(-.014, .140), (-.034, .146), (-.034, .170)]); ring('white_trim', [(-.034, .170), (-.075, .235)], 'acanthus'); ring('white', [(-.075, .235), (-.082, .242), (-.082, .262), (-.050, .270), (-.050, .300)])
    ring('white_trim', [(-.050, .300), (-.066, .326)], 'leaf'); ring('white', [(-.066, .326), (-.080, .334), (-.080, .362), (-.055, .372), (-.055, drum + .02)])
    er, y0 = -.055, y + drum
    P = lambda a, t, d=0: ((lambda ph: (cx + math.cos(a) * (rx + er - d) * math.cos(ph) ** .85 if False else cx + math.cos(a) * (rx + er - d) * math.cos(ph), y0 + (H - d) * math.sin(ph), cz + math.sin(a) * (rz + er - d) * math.cos(ph)))(t * PI / 2))
    nt = 12; ts = np.linspace(0, 1, nt + 1) * .9995
    K.grid('milkglass_dome', [[P(TAU * i / seg, t) for t in ts] for i in range(seg + 1)], uv=[[(i / 8, j / 3) for j in range(nt + 1)] for i in range(seg + 1)], flip=False)
    # serralheria: tubo de 4 faces, pousada a 1,2 cm do vidro
    per = [0]; fa = np.linspace(0, TAU, 721); pr = np.array([(math.cos(a) * rx, math.sin(a) * rz) for a in fa]); s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(pr, axis=0).T))]); n = 24
    ang = lambda u: float(np.interp((u % n) / n * s[-1], s, fa)) + TAU * math.floor(u / n)
    line = lambda q, r=.0085, close=False: K.tube('dome_iron', [P(ang(u), t, .012) for u, t in q], r, 5, close=close, caps=False)
    seg_ = lambda a, b, m=6: [(a[0] + (b[0] - a[0]) * i / m, a[1] + (b[1] - a[1]) * i / m) for i in range(m + 1)]
    for t in (.012, .115):
        line([(i / 4, t) for i in range(4 * n)], .010, True)
    line([(i / 4, .80) for i in range(4 * n)], .012, True)
    for i in range(n):
        line(seg_((i, .0), (i, .80), 12), .0115)
        c = i + .5
        line([(c + .15 * math.cos(a), .064 + .046 * math.sin(a)) for a in np.linspace(0, TAU, 17)[:-1]], .0075, True)
        for q in (-1, 1):
            line([(c + q * .15, .064), (c + q * .36, .064), (c + q * .36, .115)], .006)
        line([(i + .055 * math.cos(a), .40 + .020 * math.sin(a)) for a in np.linspace(0, TAU, 13)[:-1]], .007, True)
        if i % 2 == 0:                                                     # oval com haste
            line([(c + .27 * math.cos(a), .40 + .125 * math.sin(a)) for a in np.linspace(0, TAU, 29)[:-1]], .0085, True)
        else:                                                              # retângulo de cantos recortados
            h, w, r = .125, .27, .06
            pts = []
            for sx, sy, a0 in ((1, 1, PI), (-1, 1, -PI / 2), (-1, -1, 0), (1, -1, PI / 2)):
                arc = [(c + sx * w + math.cos(a0 + e * PI / 2) * r * 1.25, .40 + sy * h + math.sin(a0 + e * PI / 2) * r * .62) for e in (0, .5, 1)]
                pts += arc if (sx, sy) in ((1, 1), (-1, -1)) else arc
            order = sorted(pts, key=lambda p: math.atan2((p[1] - .40) / h, (p[0] - c) / w)); line(order, .0085, True)
        line(seg_((c, .115), (c, .275), 3), .0075); line([(c - .16, .20), (c - .06, .185), (c, .165), (c + .06, .185), (c + .16, .20)], .0065)
        line(seg_((c, .525), (c, .80), 5), .0075)
        for j in range(5):                                                 # pingente de folhas junto à nervura
            t = .74 - .035 * j; w = .11 * (1 - j / 6)
            line([(i - w, t + .012), (i, t - .012), (i + w, t + .012)], .0055)


def oval_ceiling(K, mat, y, x0, x1, z0, z1, cx, cz, rx, rz, n=112):
    """Forro retangular com abertura elíptica, malha única (vértices compartilhados)."""
    V, F_ = [], []
    an = sorted({round(TAU * i / n, 6) for i in range(n)} | {round(math.atan2(z - cz, x - cx) % TAU, 6) for x in (x0, x1) for z in (z0, z1)})
    for a in an:
        c, s = math.cos(a), math.sin(a); k = min((x1 - cx) / c if c > 1e-9 else ((x0 - cx) / c if c < -1e-9 else 1e9), (z1 - cz) / s if s > 1e-9 else ((z0 - cz) / s if s < -1e-9 else 1e9))
        e = 1 / math.hypot(c / rx, s / rz); k = max(k, e + .001); V += [(cx + c * e, y, cz + s * e), (cx + c * k, y, cz + s * k)]
    m = len(an)
    for i in range(m):
        j = (i + 1) % m; F_.append((2 * i, 2 * j, 2 * j + 1, 2 * i + 1))
    K.raw(mat, V, F_)


# ---------------------------------------------------------------- forros
def big_beam(K, a, b, y, w=.26, h=.30, m='oak', bracket=False):
    """Viga de carvalho com friso entalhado, corda e sofito almofadado; a, b = (x, z), y = forro."""
    a, b = np.array(a, float), np.array(b, float); d = b - a; L = float(np.linalg.norm(d)); t = trim(m)
    with K.at(T(a[0], y, a[1]), R('y', math.atan2(-d[1], d[0]))):
        for f in (0, 1):
            with K.at(T(0, 0, 0), *([] if f else [T(L, 0, 0), R('y', PI)])):
                P = [(w / 2, -h), (w / 2, -h + .020), (w / 2 + .006, -h + .026)]; strip(K, m, 0, L, 0, P); carve(K, t, 0, L, (w / 2 + .006, -h + .026), (w / 2 + .006, -h + .052), 'rope')
                strip(K, m, 0, L, 0, [(w / 2 + .006, -h + .052), (w / 2, -h + .058), (w / 2, -h + .072)]); carve(K, t, 0, L, (w / 2, -h + .072), (w / 2, -.115), 'rinceau')
                strip(K, m, 0, L, 0, [(w / 2, -.115), (w / 2 + .010, -.108), (w / 2 + .010, -.096)]); carve(K, t, 0, L, (w / 2 + .012, -.096), (w / 2 + .052, -.040), 'acanthus'); strip(K, m, 0, L, 0, [(w / 2 + .052, -.040), (w / 2 + .058, -.034), (w / 2 + .058, 0)])
        K.quad(m, (0, -h, w / 2), (0, -h, -w / 2), (L, -h, -w / 2), (L, -h, w / 2), [(w / 2, 0), (-w / 2, 0), (-w / 2, L), (w / 2, L)])
        n = max(1, round(L / 1.2))
        for i in range(n):
            with K.at(T(L * (i + .5) / n, -h, 0), R('x', PI / 2)):
                K.panel(m, -L / n / 2 + .10, -w / 2 + .045, L / n - .20, w - .09, [(0, 0), (0, .006), (.008, .010), (.018, .004), (.024, -.004)])


def coffer_field(K, x0, x1, z0, z1, y, nx, nz, lamp=None, e=8, bw=.16):
    """Caixotões brancos: nervuras molduradas com óvalos entalhados e filete de contas no fundo."""
    dx, dz = (x1 - x0) / nx, (z1 - z0) / nz
    for i in range(1, nx):
        K.box('white', x0 + i * dx, y - .045, (z0 + z1) / 2, bw, .09, z1 - z0, .006, faces='xXyzZ')
    for j in range(1, nz):
        K.box('white', (x0 + x1) / 2, y - .044, z0 + j * dz, x1 - x0, .088, bw, .006, faces='xXyzZ')
    for i in range(nx):
        for j in range(nz):
            a, b, c, d = x0 + i * dx + (bw / 2 if i else 0), x0 + (i + 1) * dx - (bw / 2 if i < nx - 1 else 0), z0 + j * dz + (bw / 2 if j else 0), z0 + (j + 1) * dz - (bw / 2 if j < nz - 1 else 0)
            w, h = b - a, d - c; cx, cz = (a + b) / 2, (c + d) / 2; p = [(-w / 2, -h / 2, 0), (w / 2, -h / 2, 0), (w / 2, h / 2, 0), (-w / 2, h / 2, 0)]
            with K.at(T(cx, y, cz), R('x', PI / 2)):
                K.band('white_trim', p[::-1], (0, .055), (-.034, .018), TRIM['egg'], close=True, up=(0, 0, 1)); K.sweep('white', p[::-1], [(-.034, .018), (-.040, .014), (-.052, .014), (-.056, .001)], close=True, up=(0, 0, 1))
                K.sweep('white', p[::-1], [(-.170, .0), (-.172, .007), (-.182, .007), (-.184, .0)], close=True, up=(0, 0, 1))
            if lamp and (i + j) % 2 == 0:
                K.put(lamp, T(cx, y, cz)); K.lamp(cx, y - .27, cz, e, r=.10)


def basket_lamp(k, r=.175):
    """Luminária do Convés dos Botes: canopla, aro de folhas de bronze dourado, cesta de contas de cristal e bola."""
    k.lathe('gold', [(r * .30, -.085), (r * .34, -.070), (r * .62, -.060), (r * .55, -.040), (r * .70, -.020), (r * .74, 0)], 24)
    k.lathe('gold', [(r * .90, -.112), (r * 1.10, -.104), (r * 1.14, -.092), (r * 1.06, -.078), (r * .30, -.075)], 28)
    for i in range(16):
        with k.at(R('y', TAU * i / 16), T(0, -.088, r * 1.06), R('x', .25)):
            O.leaf(k, 'gold', .038, .034, 0, .3, .8, .35, 4, 1)
    seg = 28; hs = np.linspace(0, PI / 2 * .97, 9)
    P = [[(math.cos(TAU * i / seg) * r * math.cos(t) ** .8, -.105 - r * .95 * math.sin(t), math.sin(TAU * i / seg) * r * math.cos(t) ** .8) for t in hs] for i in range(seg + 1)]
    k.grid('beads', P, uv=[[(i / seg * 4, -j / 8 * 1.25) for j in range(9)] for i in range(seg + 1)], flip=False)
    k.lathe('gold', [(.001, -.105 - r * 1.12), (.013, -.105 - r * 1.07), (.016, -.105 - r * .99), (.030, -.105 - r * .94), (.034, -.105 - r * .90)], 12)


# ---------------------------------------------------------------- janela
def arched_window(K, x, y, w, h, frame='oak', pane='daylight'):
    """Janela em arco com bandeira radial, folhas de vidros pequenos e peitoril; vão recuado 9 cm."""
    fn = K.arch(w, h, 24); D_ = -.09
    ex = lambda i: [(x + p[0], y + p[1]) for p in fn(i)]
    K.rings(frame, [[(*p, d) for p in ex(i)] for i, d in ((-.125, 0), (-.125, .030), (-.112, .042), (-.092, .044), (-.082, .034), (-.040, .028), (-.034, .020), (-.010, .020), (0, .012), (0, D_), (.045, D_), (.050, D_ - .012), (.050, D_ - .03))])
    q = ex(.045); K.poly(pane, [(*p, D_ - .022) for p in q], [((p[0] - x) / w + .5, (p[1] - y) / h) for p in q])
    yb = h - w / 2; z = D_ - .008; b = lambda *a: K.box(frame, *a, 0, faces='xXyYZ')
    b(x, y + yb / 2, z, .050, yb, .032); b(x, y + yb, z, w - .09, .042, .032)
    for s in (-1, 1):
        b(x + s * w * .235, y + yb / 2, z - .004, .018, yb, .022)
        for j in range(1, 4):
            b(x + s * w * .235, y + yb * j / 4, z - .004, w * .40, .018, .022)
    r = w / 2 - .045; arc = lambda f: [(x + math.cos(a) * r * f, y + yb + math.sin(a) * r * f, z) for a in np.linspace(0, PI, 21)]
    I.flat(K, frame, arc(.34), .018, .022); I.flat(K, frame, arc(.68), .016, .022)
    for a in np.linspace(0, PI, 8)[1:-1]:
        I.flat(K, frame, [(x + math.cos(a) * r * .34, y + yb + math.sin(a) * r * .34, z), (x + math.cos(a) * r, y + yb + math.sin(a) * r, z)], .016, .022)
    K.box(frame, x, y - .145, .050, w + .32, .040, .13, .006); K.box(frame, x, y - .185, .030, w + .26, .040, .07, .006)
    for s in (-1, 1):
        K.box('brass', x + s * .012, y + yb * .45, z + .022, .010, .10, .012, .003)


def radiator(k, w=1.0, h=.62):
    """Grade de latão do aquecedor sob a janela."""
    k.box('oak', 0, h + .02, .09, w + .08, .035, .22, .008); k.box('oak', 0, .05, .085, w + .04, .10, .19, .006)
    for s in (-1, 1):
        k.box('oak', s * w / 2, h / 2 + .03, .085, .06, h - .06, .19, .006)
    for i in range(19):
        x = -w / 2 + .05 + (w - .10) * i / 18; k.box('brass', x, h / 2 + .04, .165, .008, h - .13, .008, 0, faces='xXZ')
    for y in (.20, h * .5 + .04, h - .10):
        k.box('brass', 0, y, .167, w - .08, .010, .008, 0, faces='yYZ')
    k.box('night', 0, h / 2 + .04, .12, w - .06, h - .10, .01, 0, faces='Z')


# ---------------------------------------------------------------- escadaria
FASCIA = [(.058, .02), (.078, 0), (.078, -.045), (.090, -.055), (.090, -.085), (.074, -.105), (.070, -.215), (.086, -.230), (.086, -.255), (.070, -.275), (.030, -.300), (-.060, -.300)]
R1, R2 = YM / 10, (BD - YM) / 7
nose1 = lambda z: R1 * ((z - (ZL - 3.0)) / .30 + 1) - .085                 # base do corrimão central
nose2 = lambda z: YM + R2 * ((ZL - z) / .30 + 1) - .085                    # base do corrimão dos lances laterais
wide = lambda z: W0 + 1.02 * max(0, 1 - max(0, (z - (ZL - 3.0)) / .30) / 4.0) ** 1.7


def raking_wall(K, s, z0, z1, y0, y1, face, mat='oak', prof=J.PLAIN, n=2, dado=None):
    """Parede num plano x = s com base e topo inclinados: y0(z), y1(z). face = lado da frente (+1/-1 em x)."""
    zs = np.linspace(z0, z1, n + 1); fl = face > 0                         # local: x = z ou -z, frente em +z local
    with K.at(T(s, 0, 0), R('y', face * PI / 2)):
        X_ = lambda z: -z if fl else z
        for a, b in zip(zs, zs[1:]):
            q = [(X_(a), y0(a)), (X_(b), y0(b)), (X_(b), y1(b)), (X_(a), y1(a))]
            q = q[::-1] if fl else q
            K.poly(mat, [(*p, 0) for p in q], [(p[0], p[1]) for p in q])
            if min(y1(a) - y0(a), y1(b) - y0(b)) > .30 and b - a > .3:
                poly_panel(K, mat, inset(q, .09), prof)


def stair_wall(K, s):
    """Parede cheia ao lado do lance (x = ±W2): almofadas altas, lambril inclinado e as duas faces."""
    th = .12; za = ZO; t = trim('oak')
    lin = lambda z: min(BD, nose2(z) + .085 - R2)                          # linha dos pés
    K.colbox(s * (W2 + th / 2), (B + CB) / 2, (za + Z) / 2, th, CB - B, Z - za)
    # face do lance, do piso inclinado ao forro
    zs = [za, 1.60, 2.70, 3.70, Z]; F_ = -s; dd = .86
    y_ = lambda z: YM if z >= ZL else min(BD, YM + R2 * (ZL - z) / .30 + .02)
    raking_wall(K, s * W2, ZL, Z, lambda z: YM, lambda z: YM + dd, F_, n=1); raking_wall(K, s * W2, 1.10, ZL, y_, lambda z: y_(z) + dd, F_, n=2); raking_wall(K, s * W2, za, 1.10, lambda z: BD, lambda z: BD + dd, F_, n=1)
    for a, b in zip(zs, zs[1:]):
        lo = lambda z: y_(z) + dd
        raking_wall(K, s * W2, a, b, lo, lambda z: CB - .20, F_, prof=FIELD, n=1)
    path = [(s * W2, y_(z) + dd, z) for z in (za, 1.10, ZL, Z)]; path = path[::-1] if s > 0 else path
    for pr in ([(-.0, -.034), (-.010, -.030), (-.012, -.022)], [(-.026, .002), (-.030, .004), (-.040, .012), (-.042, .024), (-.036, .034), (-.020, .042), (0, .046)]):
        K.sweep('oak', path, pr)
    K.band(t, path, (-.012, -.022), (-.026, .002), TRIM['leaf'])
    base = [(s * W2, y_(z), z) for z in (za, 1.10, ZL, Z)]; base = base[::-1] if s > 0 else base; K.sweep('oak', base, [(-.030, 0), (-.030, .14), (-.022, .165), (-.010, .18), (0, .185)])
    with K.at(T(s * W2, 0, za if F_ < 0 else Z), R('y', F_ * PI / 2)):
        J.cornice(K, 'oak', 0, Z - za, CB)
    # corrimão de parede
    K.tube('oak', [(s * (W2 - .075), y_(z) + .93 + (.0 if z < ZL else 0), z) for z in (1.15, 2.0, ZL, 3.6)], .026, 10)
    for z in (1.4, 2.3, 3.0):
        K.rod('brass', (s * W2, y_(z) + .88, z), (s * (W2 - .075), y_(z) + .91, z), .009, 6)
    # face externa nos dois conveses, com pilastra na quina
    for y0, H in ((A, CA), (BD, CB - BD)):
        with K.at(T(s * (W2 + th), y0, Z if s > 0 else za), R('y', s * PI / 2)):
            wall(K, Z - za, H, 'oak', bay=1.35, frieze=0, col=False)
        with K.at(T(s * W2 if s > 0 else s * W2 - th, y0, za), R('y', PI)):
            K.quad('oak', (-th, 0, 0), (0, 0, 0), (0, H, 0), (-th, H, 0))
        with K.at(T(s * (W2 + th / 2), y0, za), R('y', PI)):
            J.pilaster(K, 'oak', 0, H, .18)
    # face do lance que desce
    raking_wall(K, s * W2, za, Z, lambda z: -1.36 - .0 if z > 3.12 else -1.35 * (z - za) / 2.17, lambda z: CA if z <= 1.0 else (nose2(z) - .22 if z < ZL else YM - .17), F_, n=3)


def rails(K):
    K.proto('urn', I.urn_lo)
    urn = lambda x, y, z, s=1.: K.put('urn', T(x, y, z), S(s))
    zn, xn, wn, xr = 2.95, 2.43, .27, W0 - .07
    for s in (-1, 1):
        # pilarete do patamar com urna
        I.post(K, s * xn, YM - .02, zn, 1.14, wn, drops=(0, 1, 2, 3)); urn(s * xn, YM + 1.12, zn, 1.12)
        # lance lateral, dois painéis; o poste da coluna recebe o topo
        pt = lambda z: (s * W1, nose2(z), z)
        I.bay(K, pt(zn - wn / 2), pt(ZT + .10))
        # galeria reta com colunas
        for z in (ZT, -.88, ZA):
            I.post(K, s * W1, BD, z, 1.0, .20, drops=(1, 3) if z != ZA else (0, 1, 2, 3)); I.column(K, s * W1, z, BD + 1.0, CB - .30, .080); K.colbox(s * W1, BD + .6, z, .22, 1.2, .22)
        I.bay(K, (s * W1, BD, ZT - .10), (s * W1, BD, -.78)); I.bay(K, (s * W1, BD, -.98), (s * W1, BD, ZA + .10))
        a, b = (s * (W1 - .10), BD, ZA), (s * (UX + .12), BD, ZA); I.bay(K, a, b); I.post(K, s * UX, BD, ZA, 1.06, .24); urn(s * UX, BD + 1.06, ZA, 1.05)
        # lance central: trecho reto, montante e curva aberta até o pilarete do pé
        rp = lambda z: (s * (wide(z) - .07), nose1(z), z)
        zm = 1.62; I.bay(K, rp(zn - wn / 2), rp(zm + .05)); I.post(K, rp(zm)[0], nose1(zm) - .06, zm, 1.035, .10, cap=False, plinth=.20, col=False, drops=(1, 3))
        pts = [rp(z) for z in np.linspace(zm - .05, .30, 15)] + [(s * (wide(.10) - .17), nose1(.21), .205)]
        I.curved_bay(K, pts); xb, zb = s * (wide(.10) - .04), .16
        I.post(K, xb, 0, zb, 1.10, .25); urn(xb, 1.10, zb, 1.1)
        # banzo externo do lance até o piso, e o que fecha o vão da escada que desce
        q = [(p[0] + s * .064, p[1] + .03, p[2]) for p in pts]; top = q; bot = [(p[0], 0 if p[2] < ZO else -.32, p[2]) for p in q]
        K.grid('oak', [[b_, t_] for b_, t_ in zip(bot, top)], [[(p[1], i * .11), (0, i * .11)] for i, p in enumerate(q)], flip=s < 0)
        raking_wall(K, s * (W0 + .005), .98, zn, lambda z: -1.36 if z > 3.1 else -1.35 * (z - ZO) / 2.17 - .02, lambda z: nose1(z) + .03, s, n=3)
        raking_wall(K, s * (W0 + .005), zn, Z, lambda z: -1.36, lambda z: YM - .17, s, n=2)
    # corrimão do meio, do querubim ao patamar
    zc = .34; hc = 1.02
    rp = lambda z: (0, nose1(z), z); zm = 1.66
    I.post(K, 0, YM - .02, 2.95, 1.08, .16, plinth=.20, drops=(2,))
    I.bay(K, rp(2.87), rp(zm + .05)); I.post(K, 0, nose1(zm) - .06, zm, 1.035, .10, cap=False, plinth=.20, col=False, drops=(1, 3)); I.bay(K, rp(zm - .05), rp(zc + .21))
    # pilarete do querubim
    y0 = R1 - .01
    I.post(K, 0, y0, zc, hc, .42, plinth=.20); K.colbox(0, y0 + 1.1, zc, .44, 2.2, .44)
    with K.at(T(0, y0 + hc, zc), R('y', PI)):
        lp = figures.cherub(K)
    K.lamp(*lp, 11, 'ffd9a8', .06)
    # sacada curva em três painéis
    xs = lambda t: -UX + .12 + (2 * UX - .24) * t; mk = (0, .335, .665, 1)
    for i, (a, b) in enumerate(zip(mk, mk[1:])):
        ea, eb = (.05 / 4 if i else 0), (.05 / 4 if i < 2 else 0)
        I.curved_bay(K, [(xs(t), BD, bow(xs(t))) for t in np.linspace(a + ea, b - eb, 9)])
    for t in mk[1:3]:
        x = xs(t); I.post(K, x, BD, bow(x), .99, .10, cap=False, plinth=.20, yaw=math.atan2(-(bow(x + .01) - bow(x - .01)), .02), col=False, drops=(0, 2))


def fascia(K):
    """Testeira moldurada do poço e dos lances, com friso entalhado."""
    xs = np.linspace(-UX, UX, 25)
    path = [(-W1, BD, ZT), (-W1, BD, ZA), (-UX, BD, ZA)] + [(x, BD, bow(x)) for x in xs[1:-1]] + [(UX, BD, ZA), (W1, BD, ZA), (W1, BD, ZT)]
    for P in (path, [(W1, nose2(ZT + .0) + 0, ZT), (W1, nose2(2.95), 2.95)], [(-W1, nose2(2.95), 2.95), (-W1, nose2(ZT), ZT)]):
        K.sweep('oak', P, FASCIA); K.band('oak_trim', P, (.0725, -.205), (.0755, -.115), TRIM['rinceau'])


def stairs(K):
    tread_flight(K, W0, ZL, YM, 10, .30)
    for a, b, c in ((-W0, W0, ZL + .03), (-W2, -W0, ZL - .01), (W0, W2, ZL - .01)):
        K.quad(TR, (a, YM + .0012, Z), (b, YM + .0012, Z), (b, YM + .0012, c), (a, YM + .0012, c))
    K.colbox(0, YM - .1, (2.95 + Z) / 2, 2 * W2, .2, Z - 2.95)
    K.quad('white', (-W2, YM - .17, 2.95), (W2, YM - .17, 2.95), (W2, YM - .17, Z), (-W2, YM - .17, Z))
    # forro do lance central
    za, ya, yb = 1.0, nose1(1.0) - .28, YM - .17
    q = [(-W0, ya, za), (W0, ya, za), (W0, yb, 2.95), (-W0, yb, 2.95)]; K.quad('white', *q)
    K.quad('white', (W0, -.24, za), (-W0, -.24, za), (-W0, ya, za), (W0, ya, za))
    for s in (-1, 1):
        a, b = sorted((s * W1, s * W2)); side_steps(K, a, b, ZL, YM, 7, R2, .30, -1)
        c, d = nose2(ZL) - .285, nose2(1.0) - .285; q = [(a, c, ZL), (b, c, ZL), (b, d, 1.0), (a, d, 1.0)]; K.quad('white', *q[::-1])
        K.quad('white', *[(a, CA, 1.0), (b, CA, 1.0), (b, d, 1.0), (a, d, 1.0)][::-1]); K.quad('oak', (b, YM - .17, ZL - .01), (a, YM - .17, ZL - .01), (a, YM, ZL - .01), (b, YM, ZL - .01))
        L_ = math.hypot(d - c, 2.1)
        with K.at(T((a + b) / 2, c, ZL), R('x', math.atan2(d - c, 2.1)), R('x', PI / 2)):
            for j in range(2):
                K.panel('white', -(b - a) / 2 + .10, -L_ + .08 + j * L_ / 2, b - a - .20, L_ / 2 - .16, J.PLAIN)
        side_steps(K, a, b, ZO + .02 + 8 * .27, -1.35, 8, 1.35 / 8, .27, -1)
        K.colbox(s * (W0 + .02), -.9, (ZO + Z) / 2, .06, 1.75, Z - ZO)
    # patamar inferior e lance ao Convés B
    for a, b, c in ((-W0, W0, 3.23), (-W2, -W0, 3.13), (W0, W2, 3.13)):
        K.quad(TR, (a, -1.348, Z), (b, -1.348, Z), (b, -1.348, c), (a, -1.348, c))
    K.colbox(0, -1.45, (3.13 + Z) / 2, 2 * W2, .2, Z - 3.13)
    side_steps(K, -W0, W0, 3.2 - 8 * .28, B, 8, 1.4 / 8, .28, 1)
    for s in (-1, 1):
        raking_wall(K, s * W0, .96, 3.2, lambda z: B + 1.4 * (z - .96) / 2.24, lambda z: -.24 if z <= 1.0 else ya + (yb - ya) * (z - 1.0) / 1.95 if z < 2.95 else yb, -s, n=2)
        f = lambda z: B + 1.4 * (z - .96) / 2.24 + .90; K.tube('oak', [(s * (W0 - .07), f(z), z) for z in (.9, 3.2)], .026, 10)
    # saguão do Convés B
    E_ = W2 + 1.5
    K.quad(FL, (-E_, B, 1.2), (E_, B, 1.2), (E_, B, -3.2), (-E_, B, -3.2)); K.colbox(0, B - .1, -1.0, 2 * E_, .2, 4.4); K.quad('white', (-E_, A - .24, -3.2), (E_, A - .24, -3.2), (E_, A - .24, 1.2), (-E_, A - .24, 1.2))
    for x in (-E_, E_):
        with K.at(T(x, B, -3.2 if x > 0 else 1.2), R('y', -PI / 2 if x > 0 else PI / 2)):
            wall(K, 4.4, 2.51, 'oak', bay=1.1, frieze=0)
    with K.at(T(-E_, B, -3.2)):
        o = (E_ - .85, E_ + .85, 0, 2.12); wall(K, 2 * E_, 2.51, 'oak', [o], bay=1.2, frieze=0)
        for q in (-1, 1):
            D.place(K, 'carvalho', E_ + q * .425, 0, .85, 2.12)
    for s in (-1, 1):
        with K.at(T(E_ if s > 0 else -W0, B, 1.2), R('y', PI)):
            wall(K, E_ - W0, 2.51, 'oak', bay=1.4, frieze=0)
    for x in (-3.4, 0, 3.4):
        K.put('cesta', T(x, A - .24, -1.4)); K.lamp(x, A - .52, -1.4, 38, r=.09)
    K.put('cesta', T(0, YM - .17, 4.1)); K.lamp(0, YM - .46, 4.1, 34, r=.09)


def lobby(K):
    """Passagens laterais e saguão dos três elevadores, à vante do poço."""
    z0, z1, L = Z + 2.10, Z + 4.60, 6.2; H = CA; xa, xb = 4.2, 5.9
    K.quad(FL, (-L, A, z1), (L, A, z1), (L, A, z0), (-L, A, z0)); K.colbox(0, -.1, (z0 + z1) / 2, 2 * L, .2, z1 - z0)
    for s in (-1, 1):
        a, b = sorted((s * xa, s * xb)); K.quad(FL, (a, A, z0), (b, A, z0), (b, A, Z), (a, A, Z)); K.colbox((a + b) / 2, -.1, (Z + z0) / 2, b - a, .2, z0 - Z)
        K.quad('ceiling', (a, H - .12, Z), (b, H - .12, Z), (b, H - .12, z0), (a, H - .12, z0))
        for x, w in ((a, PI / 2), (b, -PI / 2)):
            with K.at(T(x, 0, z0 if w > 0 else Z), R('y', w)):
                wall(K, z0 - Z, H - .12, 'oak', bay=1.05, frieze=0)
        K.put('cesta', T((a + b) / 2, H - .12, (Z + z0) / 2)); K.lamp((a + b) / 2, H - .42, (Z + z0) / 2, 18, r=.09)
        with K.at(T(s * L, 0, z1 if s < 0 else z0), R('y', -s * PI / 2)):
            wall(K, z1 - z0, H, 'oak', bay=1.25, frieze=0)
    with K.at(T(L, 0, z1), R('y', PI)):                                    # parede de vante: portas dos corredores e quadro
        ops = [(L - 4.6 - .8, L - 4.6 + .8, 0, 2.12), (L + 4.6 - .8, L + 4.6 + .8, 0, 2.12)]; wall(K, 2 * L, H, 'oak', ops, bay=1.3, frieze=0, pil='oak')
        for o in ops:
            for q in (-1, 1):
                D.place(K, 'carvalho', (o[0] + o[1]) / 2 + q * .4, 0, .8, 2.12)
        for q in (-1, 1):
            K.put('sofa_blue', T(L + q * 1.15, 0, .42))
    with K.at(T(-L, 0, z0)):                                               # parede dos elevadores
        ops = [(L - xb, L - xa, 0, H - .14), (L + xa, L + xb, 0, H - .14)] + [(L + 1.8 * i - .50, L + 1.8 * i + .50, 0, 2.12) for i in (-1, 0, 1)]
        wall(K, 2 * L, H, 'oak', ops, bay=.95, frieze=0)
        for i in (-1, 0, 1):
            x = L + 1.8 * i
            K.box('brass', x, 2.38, .012, .30, .13, .02, .004); K.box('milkglass_soft', x, 2.38, .023, .25, .085, .004)
            K.box('brass', x + .70, 1.15, .010, .09, .15, .016, .004); K.sphere('bakelite', x + .70, 1.15, .018, .016, 12, 6)
    # poços: caixa escura contínua acima e abaixo do convés
    for i in (-1, 0, 1):
        x = 1.8 * i; w = .893; za, zb = Z + .12, z0 - .16; y0, y1 = -2.7, 2.62
        for q in ([(x - w, y0, zb), (x - w, y0, za), (x - w, y1, za), (x - w, y1, zb)], [(x + w, y0, za), (x + w, y0, zb), (x + w, y1, zb), (x + w, y1, za)], [(x - w, y0, za), (x + w, y0, za), (x + w, y1, za), (x - w, y1, za)]):
            K.quad('steel_dark', *q[::-1])
        K.colbox(x, 1.2, zb + .05, 1.02, 2.4, .08)
        if i:                                                              # o vão do meio recebe a grade que abre, de elevator.glb
            K.put('grade', T(x, 0, 6.10))
    coffer_field(K, -L, L, z0, z1, H, 7, 2, 'cesta', 17)
    K.quad('ceiling', (-L, H, z0), (L, H, z0), (L, H, z1), (-L, H, z1))
    K.portal('elevator', 0, 0, z0 + .75, .85, 'Elevador · Conveses A a E')


def staircase(K):
    K.expo, K.slim = 1.0, 0
    K.proto('cesta', basket_lamp)
    K.proto('sofa_blue', lambda k: rooms.sofa(k), (1.7, .9, .6)); K.proto('arm_blue', lambda k: rooms.armchair(k), (.7, .9, .6)); K.proto('aquecedor', radiator)
    K.proto('grade', E.gate)
    K.proto('palm', lambda k: F.palm(k, 1.5, 4), (.4, .6, .4)); K.proto('wicker_chair', lambda k: F.wicker_chair(k), (.7, .9, .6)); K.proto('wicker_table', lambda k: F.round_table(k), (.6, .7, .6))
    # ---- piso do Convés A
    zc = 1.0
    for a, b, c, d in ((-X, X, -Z, ZO), (-X, -W2, ZO, Z), (W2, X, ZO, Z)):
        K.quad(FL, (a, A, d), (b, A, d), (b, A, c), (a, A, c)); K.colbox((a + b) / 2, A - .12, (c + d) / 2, b - a, .24, d - c)
    for s in (-1, 1):
        a, b = sorted((s * W1, s * W2)); K.quad('oak', (a, -.24, ZO), (b, -.24, ZO), (b, 0, ZO), (a, 0, ZO)); K.box('brass', (a + b) / 2, .002, ZO - .03, b - a, .006, .05, 0, faces='Y')
        K.quad('white', (a, -.24, zc), (b, -.24, zc), (b, -.24, .9), (a, -.24, .9))
    # ---- paredes do Convés A
    door = lambda x, w: (x - w / 2, x + w / 2, 0, 2.12); xd = 5.33
    with side(K, 0):
        ops = [door(X - xd, 1.7), door(X + xd, 1.7)]; wall(K, 2 * X, CA, 'oak', ops, bay=1.35, pil='oak', frieze=0)
        for o in ops:
            for q in (-1, 1):
                D.place(K, 'carvalho', (o[0] + o[1]) / 2 + q * .425, 0, .85, 2.12)
        with K.at(T(X, 1.30, .02)):
            rooms.painting(K, 1.5, .95)
        with K.at(T(0, BD, 0)):
            wall(K, 2 * X, CB - BD, 'oak', [], bay=1.35, pil='oak', frieze=0)
    wz = (-3.6, -1.75, .10, 1.95, 3.80)
    for i in (1, 3):
        loc = lambda z: z + Z if i == 1 else Z - z
        with side(K, i):
            for y0, H in ((A, CA), (BD, CB - BD)):
                zs = wz if y0 == A else wz[1:]; ops = [(loc(z) - .5, loc(z) + .5, .86, .86 + 1.42) for z in zs]
                if y0 == BD:
                    ops.append(door(loc(-3.5), 1.5))
                with K.at(T(0, y0, 0)):
                    window_wall(K, 2 * Z, H, ops, [loc(z) for z in zs])
                    for z in zs:
                        arched_window(K, loc(z), .86, 1.0, 1.42); K.put('aquecedor', T(loc(z), 0, .02), S(1, .95, 1))
                    if y0 == BD:
                        for q in (-1, 1):
                            D.place(K, 'carvalho', loc(-3.5) + q * .375, 0, .75, 2.12)
    # ---- parede de vante: passagens dos elevadores (A) e portas dos oficiais (Botes)
    with side(K, 2):
        for a, b in ((0, X - W2 - .12), (X + W2 + .12, 2 * X)):
            L = b - a; pa = (X - 5.9, X - 4.2) if a == 0 else (X + 4.2 - a, X + 5.9 - a); pb = (X - 5.8 if a == 0 else X + 5.8 - a)
            with K.at(T(a, 0, 0)):
                wall(K, L, CA, 'oak', [(pa[0], pa[1], 0, 2.34)], bay=1.35, pil='oak', frieze=0)
            with K.at(T(a, BD, 0)):
                wall(K, L, CB - BD, 'oak', [door(pb, .85)], bay=1.35, pil='oak', frieze=0); D.place(K, 'carvalho', pb, 0, .85, 2.12)
        # parede do relógio
        a, b = X - W2, X + W2
        K.quad('oak', (a, B, 0), (b, B, 0), (b, CB, 0), (a, CB, 0)); K.colbox(X, (B + CB) / 2, -.1, 2 * W2, CB - B, .2)
        with K.at(T(X, YM, 0)):
            clock_wall(K); H = CB - YM; hc = H - .20
            for q in (-1, 1):
                J.pilaster(K, 'oak', q * 1.06, H - .20, .24); J.pilaster(K, 'oak', q * 3.72, H - .20, .20)
                x0, x1 = sorted((q * 1.20, q * 3.60)); w = (x1 - x0) / 2
                for j in range(2):
                    K.panel('oak', x0 + j * w + .06, .27, w - .12, .56, J.PLAIN); K.panel('oak', x0 + j * w + .06, 1.05, w - .12, hc - 1.16, FIELD)
                strip(K, 'oak', x0, x1, 0, J.BASE); J.dado_rail(K, 'oak', x0, x1, .92)
            J.cornice(K, 'oak', -W2, W2, H)
        with K.at(T(X, B + 1.95, .02)):
            rooms.painting(K, 1.5, .95)
        for q in (-1, 1):
            K.panel('oak', X + q * 2.0 - .8, -1.08, 1.6, 2.3, FIELD)
    for s in (-1, 1):
        stair_wall(K, s)
    stairs(K); lobby(K); fascia(K); rails(K)
    # ---- galeria
    deck_cells(BD, True, K, FL, True)
    deck_cells(CA, False, K, 'ceiling')
    # colunas do Convés A sob a galeria, com consoles
    for s in (-1, 1):
        for z in (ZT - .12, -.88, ZA):
            I.column(K, s * (W1 + .16), z, 0, CA, .085)
        I.column(K, s * 1.98, ZA - .16, 0, CA, .085)
        for z in (-2.75, .95 - .0):
            I.column(K, s * 5.7, z - .1, 0, CA, .085); I.column(K, s * 5.7, z - .1, BD, CB - .30, .085)
    # ---- forros
    bw = .26; x1, z1 = W1 + bw / 2, ZA - bw / 2
    for s in (-1, 1):
        big_beam(K, (s * W1, -Z), (s * W1, Z), CB, bw)
        a, b = sorted((s * x1, s * X)); K.quad('ceiling', (a, CB, -Z), (b, CB, -Z), (b, CB, Z), (a, CB, Z))
        coffer_field(K, a, b, ZA + bw / 2, ZO, CB, 3, 2, 'cesta', 15); a, b = sorted((s * (W2 + .12), s * X)); coffer_field(K, a, b, ZO, Z, CB, 3, 2, 'cesta', 15)
        a, b = sorted((s * x1, s * W2)); coffer_field(K, a, b, ZO, Z, CB, 1, 2)
        big_beam(K, (s * x1, ZA), (s * X, ZA), CB, bw)
        a, b = sorted((s * x1, s * X)); coffer_field(K, a, b, -Z, z1, CB, 3, 1, 'cesta', 15)
        a, b = sorted((s * (W1 + .10), s * X)); coffer_field(K, a, b, -Z, ZO, CA, 3, 3, 'cesta', 14); a, b = sorted((s * (W2 + .12), s * X)); coffer_field(K, a, b, ZO, Z, CA, 2, 2, 'cesta', 14)
    big_beam(K, (-W1, ZA), (W1, ZA), CB, bw); K.quad('ceiling', (-x1, CB, -Z), (x1, CB, -Z), (x1, CB, z1), (-x1, CB, z1)); coffer_field(K, -W1 + bw / 2, W1 - bw / 2, -Z, z1, CB, 3, 1, 'cesta', 15)
    coffer_field(K, -W1 - .10, W1 + .10, -Z, ZA - BOW - .10, CA, 3, 1, 'cesta', 14)
    oval_ceiling(K, 'white', CB, -W1 + bw / 2, W1 - bw / 2, ZA + bw / 2, Z, 0, DZ, RX + .16, RZ + .16)
    dome(K, CB, 0, DZ, RX, RZ)
    K.proto('lustre', lambda k: rooms.chandelier(k, .4, 3, .95)); K.put('lustre', T(0, CB + .40 + .80, DZ))
    K.lamp(0, CB + .75, DZ, 330, 'fff0d8', .8)
    # ---- fitas do piso
    for y in (A, BD):
        border(K, [(-X, -Z), (X, -Z), (X, Z), (-X, Z)][::-1], y, .34, .06, True)
    # ---- mobília
    for s in (-1, 1):
        r = R('y', -s * PI / 2)
        for y in (A, BD):
            for z in (-.82, 1.02, 2.88):
                K.put('arm_blue', T(s * (X - .62), y, z), r, R('y', .25 * (1 if z > 1 else -1)))
            K.put('palm', T(s * (X - .42), y, Z - .42))
        K.put('sofa_blue', T(s * (W2 + .55), A, 3.0), R('y', s * PI / 2)); K.put('sofa_blue', T(s * (W2 + .55), BD, 3.0), R('y', s * PI / 2))
        K.put('palm', T(s * 3.1, A, -Z + .42)); K.put('wicker_table', T(s * 6.7, BD, -.8))
    with K.at(T(-4.4, BD, -Z + .46)):
        rooms.piano(K, 'oak')
    K.spawn = (0, 0, -4.1, 0)
    K.portal('reception', 0, B, -2.55, 1.0, 'Descer ao Convés D · Recepção', spawn=(0, 0, 1.4, PI))
    K.portal('lounge', xd, 0, -Z + .5, 1.0, 'Corredor · Salão da Primeira Classe'); K.portal('smoking', -xd, 0, -Z + .5, 1.0, 'Corredor · Salão de Fumar')
    K.portal('gym', -X + .6, BD, -3.5, .9, 'Ginásio'); K.portal('deck', X - .6, BD, -3.5, .9, 'Convés dos Botes')
    K.portal('bridge', 5.8, BD, Z - .5, .9, 'Alojamento dos oficiais · Ponte'); K.portal('marconi', -5.8, BD, Z - .5, .9, 'Sala Marconi')


def window_wall(K, L, H, ops, wins, bay=1.35):
    """Parede com janelas em arco: painéis lisos entre pilastras e o vão curvo recortado pela própria guarnição."""
    edge = sorted([0, L] + [v for o in ops for v in o[:2]]); mat = 'oak'
    doors = [o for o in ops if o[2] < .05]; W_ = [o for o in ops if o[2] > .05]
    cuts = sorted([(o[0] - .20, o[1] + .20, o) for o in ops]); x = 0; spans = []
    for a, b, o in cuts:
        spans.append((x, max(x, a))); x = b
    spans.append((x, L))
    K.colbox(L / 2, H / 2, -.08, L, H, .16) if not doors else [K.colbox((a + b) / 2, H / 2, -.08, b - a, H, .16) for a, b in ((0, doors[0][0]), (doors[0][1], L))]
    for a, b in spans:
        if b - a < .02:
            continue
        K.quad(mat, (a, 0, 0), (b, 0, 0), (b, H, 0), (a, H, 0)); c = (a + b) / 2; w = b - a
        if w > .34 and w < .75:
            J.pilaster(K, mat, c, H - .20, .20)
        elif w >= .75:
            K.panel(mat, a + .08, .26, w - .16, .56, J.PLAIN); K.panel(mat, a + .08, 1.05, w - .16, H - 1.36, FIELD); strip(K, mat, a, b, 0, J.BASE); J.dado_rail(K, mat, a, b, .92)
    for a, b, o in cuts:
        c = (a + b) / 2; w, h, y0 = o[1] - o[0], o[3] - o[2], o[2]
        if y0 < .05:
            K.quad(mat, (a, 0, 0), (o[0], 0, 0), (o[0], H, 0), (a, H, 0)); K.quad(mat, (o[1], 0, 0), (b, 0, 0), (b, H, 0), (o[1], H, 0)); K.quad(mat, (o[0], h, 0), (o[1], h, 0), (o[1], H, 0), (o[0], H, 0)); J.casing(K, mat, o[0], o[1], 0, h, False)
            J.carve(K, 'oak_trim', o[0] - .10, o[1] + .10, (.012, h + .12), (.012, h + .18), 'laurel'); continue
        K.quad(mat, (a, 0, 0), (b, 0, 0), (b, y0, 0), (a, y0, 0)); K.panel(mat, a + .05, .26, b - a - .10, .44, J.PLAIN); strip(K, mat, a, b, 0, J.BASE)
        for s in (-1, 1):
            q = [(c + s * w / 2, y0), (c + s * (b - a) / 2, y0), (c + s * (b - a) / 2, H), (c + s * w / 2, H)]; yb = y0 + h - w / 2
            K.quad(mat, *[(c + s * w / 2, y0, 0), (c + s * (b - a) / 2, y0, 0), (c + s * (b - a) / 2, yb, 0), (c + s * w / 2, yb, 0)][::s])
            arc = [(c + s * math.cos(t) * w / 2, yb + math.sin(t) * w / 2, 0) for t in np.linspace(0, PI / 2, 13)]; e = c + s * (b - a) / 2
            P = [(e, yb, 0), (e, H, 0), (c, H, 0)] + arc[::-1]; V = np.array(P); n = len(V)
            K.raw(mat, V, fan(V, s))
    J.cornice(K, mat, 0, L, H)


def fan(V, s):
    """Triangula o canto entre o arco e a quina: V = [lado, quina, topo, arco do alto à imposta]."""
    n = len(V); F_ = [(1, 2, 3)]
    for i in range(3, n - 1):
        F_.append((1, i, i + 1))
    F_.append((1, n - 1, 0))
    F_ = [f if (V[f[1]][0] - V[f[0]][0]) * (V[f[2]][1] - V[f[0]][1]) - (V[f[1]][1] - V[f[0]][1]) * (V[f[2]][0] - V[f[0]][0]) > 0 else f[::-1] for f in F_]
    return F_
