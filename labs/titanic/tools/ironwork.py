"""Balaustrada da Grande Escadaria do Olympic (foto do Convés dos Botes, 1911): painel de ferro forjado Luís XIV com
ormolu, corrimão de carvalho com friso de louros, pilaretes entalhados, remate em urna de acanto."""
import math
import numpy as np
from kit import *
import ornament as O
import statue as A

PI = math.pi
IRON, GILT = 'wrought', 'gold'
def flat(k, mat, pts, w=.010, d=.013, taper=None, close=False):
    """Ferro chato (4 faces) ao longo de uma curva no plano XY: w = espessura à vista, d = fundo."""
    P = np.asarray(pts, float); n = len(P); V = []; U = np.array([0, 0, 1.])
    for i in range(n):
        a = P[(i - 1) % n] if close or i else P[i]; b = P[(i + 1) % n] if close or i < n - 1 else P[i]
        s = np.cross(U, b - a); s = s / (np.linalg.norm(s) + 1e-9); q = 1. if taper is None else taper[i]
        for u, v in ((-.5, -.5), (-.5, .5), (.5, .5), (.5, -.5)):
            V.append(P[i] + s * u * w * q + U * v * d)
    F = [(i * 4 + c, i * 4 + (c + 1) % 4, (i + 1) % n * 4 + (c + 1) % 4, (i + 1) % n * 4 + c) for i in range(n if close else n - 1) for c in range(4)]
    if not close:
        F += [(3, 2, 1, 0), tuple((n - 1) * 4 + c for c in range(4))]
    k.raw(mat, V, F)


def curve(pts, n):
    """Curva suave com mais pontos onde ela fecha: os olhos das volutas ficam redondos sem gastar triângulo nas retas."""
    C = O.smooth(pts, 420); d = np.diff(C, axis=0); a = np.arctan2(d[:, 1], d[:, 0]); t = np.abs((np.diff(a) + PI) % TAU - PI)
    q = np.concatenate([[0], np.cumsum(np.linalg.norm(d, axis=1) * 2.2 + np.concatenate([[0], t]))]); s = np.linspace(0, q[-1], n + 1)
    return np.stack([np.interp(s, q, C[:, j]) for j in range(3)], 1)


def oval(cx, cy, rx, ry, n=30):
    a = np.linspace(0, TAU, n, endpoint=False); return np.stack([cx + np.cos(a) * rx, cy + np.sin(a) * ry, 0 * a], 1)


def swirl(k, rx, ry, n=9):
    """Miolo do medalhão: folhas de acanto em redemoinho; dos dois lados."""
    for side in (0, PI):
        with k.at(R('y', side)):
            for q, (m, r0, r1, tw, ww) in enumerate(((n, .30, 1.0, .95, .52), (6, .06, .62, 1.3, .62))):
                for i in range(m):
                    a = TAU * (i + .5 * q) / m; P = []
                    for t in np.linspace(0, 1, 6):
                        b = a + tw * t * t; r = r0 + (r1 - r0) * t; w = ww * (math.sin(PI * min(1, .30 + .70 * t)) ** .7) * (1 if int(t * 5) % 2 == 0 else .80)
                        P.append([(math.cos(b + s * w * .62) * rx * r, math.sin(b + s * w * .62) * ry * r, .003 + .006 * q + .011 * math.sin(PI * (.2 + .7 * t)) + (.006 if s == 0 else 0) + .002 * s) for s in (-1, 0, 1)])
                    k.grid(GILT, P)
            k.sphere(GILT, 0, 0, .006, rx * .17, 7, 4)


def rose(k, r, sides=(0, PI), seg=15):
    """Rosa fundida: pétalas em duas voltas esculpidas num disco contínuo."""
    for side in sides:
        with k.at(R('y', side)):
            P = []
            for q, h, tw, c in ((1., .0, 0, .07), (.96, .22, 0, .07), (.74, .38, .25, .06), (.60, .24, .5, .0), (.44, .46, .8, .06), (.22, .40, 1.2, 0), (.10, .52, 1.4, 0)):
                P.append([(math.cos(a + tw * .4) * r * q * (1 + c * math.cos(5 * a + tw * PI)), math.sin(a + tw * .4) * r * q * (1 + c * math.cos(5 * a + tw * PI)), r * h * (1 + .22 * math.cos(5 * a + tw * PI))) for a in np.linspace(0, TAU, seg + 1)])
            k.grid(GILT, P, flip=False); k.poly(GILT, P[-1][:-1])


def plate(k, x, y, s=.023):
    k.box(IRON, x, y, 0, s * 2, s * 2, .016, .002); 
    with k.at(T(x, y, .003)):
        rose(k, s * .92, (0,))
    with k.at(T(x, y, -.003)):
        rose(k, s * .92, (PI,))


def medallion(k, cx, cy, rx, ry, rings=True, buds=True):
    flat(k, IRON, oval(cx, cy, rx, ry, 32), .008, .014, close=True)
    with k.at(T(cx, cy, 0)):
        swirl(k, rx * .84, ry * .90, 9)
    if rings:
        for s in (-1, 1):
            flat(k, IRON, oval(cx, cy + s * (ry + ry * .22), rx * .27, ry * .22, 14), .006, .012, close=True)
    if buds:
        for s in (-1, 1):
            k.sphere(GILT, cx + s * (rx + .010), cy, 0, .0085, 7, 5, sy=1.5)


def garland(k, pts, r, n, side):
    """Festão de louros: anéis de folhas ao longo de uma curva, mais cheio no meio."""
    C = O.smooth(pts, n)
    for i in range(n):
        t = i / (n - 1); d = C[i + 1] - C[i]; q = r * (.62 + .55 * math.sin(PI * min(1, .15 + .8 * t)))
        for a in range(5):
            with k.at(T(*C[i]), O.frame(d), R('y', TAU * (a + .5 * (i % 2)) / 5), T(0, -q * .5, q * .50), R('x', .13)):
                O.leaf(k, GILT, q * 1.9, q * 1.25, 0, .15, -.3, -.25, 3, 1)
        if i % 3 == 1:
            k.sphere(GILT, *(C[i] + np.array([0, 0, math.copysign(q * .75, C[i][2])])), q * .34, 5, 4)


def panel(k, w, h):
    """Painel de ferro de w x h (x 0..w, y 0..h, frente +z). As pontas têm largura fixa; as volutas do meio esticam."""
    B = .0105; e = (.035, .205, .262); yb, yt = .072, h - .042; cx = w / 2; ym = (yb + yt) / 2; H = yt - yb
    if w < .75:                                                            # painel estreito: só medalhão entre duas barras
        q = min(.085, w / 2 - .035)
        for x in (cx - q, cx + q):
            flat(k, IRON, [(x, .004, 0), (x, h - .004, 0)], B, .013)
            for y in (yb, yt):
                plate(k, x, y)
        for y in (.010, yb, yt):
            flat(k, IRON, [(0, y, 0), (w, y, 0)], B, .012)
        medallion(k, cx, ym, min(.060, q - .018), H * .30); return
    for y, a, b in ((.010, 0, w), (yb, 0, w), (yt, 0, w)):
        flat(k, IRON, [(a, y, 0), (b, y, 0)], B, .012)
    for s in (-1, 1):
        X = lambda u: cx + s * (cx - e[2]) * (1 - u) * 1.; S_ = cx - e[2]
        for x in e:
            x_ = cx + s * (cx - x); flat(k, IRON, [(x_, .004, 0), (x_, h - .004, 0)], B, .013)
            for y in (yb, yt):
                plate(k, x_, y)
        medallion(k, cx + s * (cx - (e[0] + e[1]) / 2), ym, .058, H * .295)
        # volutas: pontos lidos da fotografia (u da barra ao centro, v da barra de baixo à de cima); as espirais guardam a proporção
        g = min(1., H / (S_ * .87)); q = lambda c, r, a: (X(c[0]) - s * r * math.cos(a) * H, yb + c[1] * H + r * math.sin(a) * H, 0)
        up, lo = (.135 * 1., .70), (.19, .335); r0 = .23
        up = (max(.30 * H / S_ * .82, .05), .72); lo = (max(.40 * H / S_ * .82, .06), .315)
        top = [q(up, .23 * f, a) for f, a in zip(np.linspace(.20, 1, 15), np.linspace(PI * 3.0, PI * .5, 15))]                     # olho de cima até o topo
        mid = [(X(up[0] + (.24 * H / S_)), yb + .84 * H, 0), (X(up[0] + (.36 * H / S_)), yb + .60 * H, 0), (X(up[0] + (.27 * H / S_)), yb + .26 * H, 0)]
        bot = [q(lo, .205 * f, a) for f, a in zip(np.linspace(1, .17, 17), np.linspace(-PI * .42, -PI * 3.3, 17))]
        A_ = curve(top + mid + bot, 80); flat(k, IRON, A_, .0095, .013, .45 + .75 * np.sin(PI * np.linspace(0, 1, 81)) ** .6)
        big = [q(lo, .30 * f, a) for f, a in zip(np.linspace(.52, 1, 12), np.linspace(-PI * 2.3, -PI * .5, 12))]
        C = curve(big + [(X(.56), yb + .30 * H, 0), (X(.72), yb + .68 * H, 0), (X(.80), yb + .97 * H, 0)], 56); flat(k, IRON, C, .0095, .013, .5 + .7 * np.linspace(0, 1, 57) ** .5)
        ey = (.60, .78); D_ = curve([q(ey, .125 * f, a) for f, a in zip(np.linspace(.2, 1, 12), np.linspace(-PI * 1.5, PI * .5, 12))] + [(X(.47), yb + .80 * H, 0), (X(.445), yb + .60 * H, 0)], 30)
        flat(k, IRON, D_, .008, .012, .5 + .6 * np.linspace(0, 1, 31) ** .6)
        with k.at(T(X(lo[0] - .205 * H / S_ * .98), yb + .40 * H, 0)):       # botão de folha na voluta
            for a in (0, PI):
                with k.at(R('y', a)):
                    O.leaf(k, GILT, .042, .026, 0, .3, .5, .3, 3, 1)
        for z in (.010, -.010):
            garland(k, [(cx + s * .050, h - .030, z * 1.3), (cx + s * .098, yb + .72 * H, z), (cx + s * .128, yb + .36 * H, z), (cx + s * .205, yb + .06 * H, z * 1.2)], .019, 14, s)
            with k.at(T(cx + s * .045, h - .032, z), R('z', -s * 1.25), R('y', 0 if z > 0 else PI)):
                O.leaf(k, GILT, .082, .034, 0, .5, 1.3, .35, 6, 2)
        # gregas entre as duas barras de baixo
        x0 = cx + s * .115; u = .024
        flat(k, IRON, [(x0, .034, 0), (x0 + s * u * 1.6, .034, 0), (x0 + s * u * 1.6, .056, 0), (x0 + s * u * .7, .056, 0)], .006, .011)
        flat(k, IRON, [(x0 + s * u * 2.6, .026, 0), (x0 + s * u * 4.2, .026, 0), (x0 + s * u * 4.2, .050, 0), (x0 + s * u * 3.2, .050, 0)], .006, .011)
        flat(k, IRON, [(cx + s * .012, h - .014, 0), (cx + s * .10, h - .014, 0), (cx + s * .10, yt, 0)], .007, .011)
    flat(k, IRON, oval(cx, ym, .094, H * .455, 34), .009, .013, close=True)
    medallion(k, cx, ym, .052, H * .30, buds=False)
    for s in (-1, 1):
        flat(k, IRON, oval(cx + s * .073, ym + .008, .017, .021, 12), .005, .011, close=True)
        for z in (0, PI):                                                  # leque de folhas pendente e flores no pé
            with k.at(T(cx, h - .022, 0), R('y', z)):
                for a in (-.55, -.2, .2, .55) if s > 0 else ():
                    with k.at(R('z', PI + a), T(0, 0, .010)):
                        O.leaf(k, GILT, .090 - .02 * abs(a), .020, 0, .15, .6, .3, 4, 1)
            with k.at(T(cx + s * .034, .034, .012 if z == 0 else -.012), R('y', z)):
                rose(k, .020, (0,))
    for z in (0, PI):
        with k.at(T(cx, .046, 0), R('y', z), T(0, 0, .014)):
            O.rosette(k, GILT, .026, 6, 1, .012, 3, 1)
            for a in (.7, -.7):
                with k.at(R('z', a)):
                    O.leaf(k, GILT, .050, .022, 0, .3, .5, .3, 3, 1)


# ---------------------------------------------------------------- madeira do guarda-corpo
OAK, CARVED, BAND = 'oak', 'oak_carved', 'oak_trim'
RAILTOP = [(-.062, 0), (-.066, .012), (-.066, .022), (-.058, .030), (-.045, .043), (-.020, .052), (.020, .052), (.045, .043), (.058, .030), (.066, .022), (.066, .012), (.062, 0), (-.062, 0)]
HR = .95                                                                  # altura do topo do corrimão


def rail_run(K, pts, h=HR, base=.20, thick=.115, sides=(1, 1), stile=.0):
    """Base, friso e corrimão contínuos por um caminho 3D; o vão entre base e friso recebe o ferro. Devolve (y do vão, altura do vão)."""
    P = np.array(pts, float); t = thick / 2; y1 = h - .052
    prof_b = [(t, 0), (t, base - .035), (t + .012, base - .030), (t + .014, base - .015), (t + .004, base - .006), (t - .008, base), (t - .032, base + .006)]
    K.sweep(OAK, P, [(-u, v) for u, v in prof_b] + [(u, v) for u, v in prof_b[::-1]])
    yf = y1 - .092                                                         # moldura superior, friso de louros e corrimão
    prof_t = [(t - .032, yf - .006), (t - .008, yf), (t + .004, yf + .008), (t + .006, yf + .018), (t - .002, yf + .024)]
    top = [(t - .002, y1 - .012), (t + .008, y1 - .008), (t + .008, y1)]
    for s in (1, -1):
        f = lambda q: [(s * u, v) for u, v in q][::(-1 if s > 0 else 1)]
        K.sweep(OAK, P, f(prof_t)); K.sweep(OAK, P, f(top))
        a, b = (s * (t - .002), yf + .024), (s * (t - .002), y1 - .012)
        K.band(BAND, P, *((b, a) if s > 0 else (a, b)), TRIM['laurel'])
    K.sweep(OAK, P, [(-(t - .032), yf - .006), (t - .032, yf - .006)])
    K.sweep(OAK, P + [0, y1, 0], RAILTOP)
    for a, b in zip(P, P[1:]):
        d = b - a; L = math.hypot(d[0], d[2]); sh = np.eye(4); sh[1, 0] = d[1] / max(L, 1e-6)
        with K.at(T(*a), R('y', math.atan2(-d[2], d[0])), sh):
            K.colbox(L / 2, h / 2 + .05, 0, L, h + .1, .12)
    return base + .006, yf - .006 - base - .006


def bay(K, a, b, base=.20, h=HR, inset=.0, col=True):
    """Tramo reto (plano ou inclinado) entre dois pilaretes, com painel de ferro instanciado."""
    a, b = np.array(a, float), np.array(b, float); y0, hh = rail_run(K, [a, b], h, base); d = b - a; L = math.hypot(d[0], d[2]); sl = d[1] / L
    w = L - .05; key = f'ferro_{round(w * 100)}_{round(hh * 1000)}'
    K.proto(key, A.slimmed(lambda k: panel(k, w, hh), {GILT: 5200, IRON: 3000} if w > .5 else {GILT: 1400}))
    sh = np.eye(4); sh[1, 0] = sl
    with K.at(T(*a), R('y', math.atan2(-d[2], d[0])), sh):
        for x in (.0125, L - .0125):                                        # montantes de madeira junto aos pilares
            K.box(OAK, x, y0 + hh / 2, 0, .025, hh, .062, 0, faces='xXzZ')
        K.put(key, T(.025, y0, 0))


def bend_panel(K, pts, y0, hh, base=None):
    """Painel de ferro dobrado sobre uma polilinha 3D (lances e balcões curvos)."""
    P = np.array(pts, float); d = np.concatenate([[0], np.cumsum(np.hypot(*(np.diff(P[:, [0, 2]], axis=0).T)))]); L = d[-1]
    k = Kit(); panel(k, L - .05, hh); k = A.slim(k, {GILT: 5200, IRON: 3600})
    for m, g in k.g.items():
        v = np.concatenate(g['v']); s = np.clip(v[:, 0] + .025, 0, L - 1e-6); i = np.clip(np.searchsorted(d, s, 'right') - 1, 0, len(P) - 2); t = ((s - d[i]) / (d[i + 1] - d[i]))[:, None]
        N = []
        for j in range(len(P)):
            e = P[min(j + 1, len(P) - 1)] - P[max(j - 1, 0)]; e[1] = 0; e /= np.linalg.norm(e); N.append((-e[2], 0, e[0]))
        N = np.array(N); q = P[i] * (1 - t) + P[i + 1] * t; n = N[i] * (1 - t) + N[i + 1] * t; w = q + n * v[:, 2:3]; w[:, 1] += v[:, 1] + y0
        K.raw(m, w, g['f'], g['uv'])


def curved_bay(K, pts, base=.20, h=HR):
    y0, hh = rail_run(K, pts, h, base); bend_panel(K, pts, y0, hh)
    for p, q in ((pts[0], pts[1]), (pts[-1], pts[-2])):
        p, q = np.array(p, float), np.array(q, float); d = q - p
        with K.at(T(*p), R('y', math.atan2(-d[2], d[0]))):
            K.box(OAK, .0125, y0 + hh / 2, 0, .025, hh, .062, 0, faces='xXzZ')


def post(K, x, y, z, h=1.0, w=.20, yaw=0., cap=True, drops=(0, 1, 2, 3), plinth=.17, col=True, seed=0):
    """Pilarete de carvalho: plinto moldurado, almofadas com pingente de frutos entalhado, capitel moldurado."""
    a = w / 2
    with K.at(T(x, y, z), R('y', yaw)):
        if col:
            K.colbox(0, h / 2, 0, w + .02, h, w + .02)
        sq = lambda e: [(-e, 0, e), (e, 0, e), (e, 0, -e), (-e, 0, -e)]
        K.sweep(OAK, sq(a), [(.022, 0), (.022, plinth - .03), (.016, plinth - .02), (.016, plinth - .008), (.004, plinth), (0, plinth)][::1], close=True)
        y0, y1 = plinth, h - .085
        for i in range(4):
            with K.at(R('y', i * PI / 2), T(0, 0, a)):
                iw = w - .046; H = y1 - y0 - .05
                for x0, x1 in ((-a, -iw / 2), (iw / 2, a)):
                    K.box(OAK, (x0 + x1) / 2, (y0 + y1) / 2, -.004, x1 - x0, y1 - y0, .008, 0, faces='Z')
                for ya, yb in ((y0, y0 + .025), (y1 - .025, y1)):
                    K.box(OAK, 0, (ya + yb) / 2, -.004, iw, yb - ya, .008, 0, faces='Z')
                K.panel(OAK, -iw / 2, y0 + .025, iw, H, [(0, 0), (.004, .004), (.010, .003), (.016, -.010)])
                if i in drops:
                    key = f'pingente_{round(H * 100)}_{seed % 2}'
                    K.proto(key, A.slimmed(lambda k: O.drop(k, CARVED, H - .07, min(.034, iw * .30), seed, .62), 1500)); K.put(key, T(0, y1 - .055, -.008))
        if cap:
            K.sweep(OAK, sq(a), [(0, h - .085), (.006, h - .080), (.006, h - .070), (.016, h - .058), (.026, h - .045), (.030, h - .034), (.030, h - .008), (.024, h), (-a, h)], close=True)


def urn_lo(k):
    A.slimmed(urn, 9000)(k)


def urn(k, m=CARVED):
    """Remate: base quadrada, nó de contas, dois andares de acanto enrolado e domo de escamas (≈ 0,36 m)."""
    k.sweep(m, [(-.085, 0, .085), (.085, 0, .085), (.085, 0, -.085), (-.085, 0, -.085)], [(.0, 0), (.0, .020), (-.010, .026), (-.030, .032), (-.085, .034)], close=True)
    k.lathe(m, [(.060, .032), (.064, .042), (.056, .050), (.040, .058), (.034, .070), (.040, .080), (.046, .086), (.040, .094), (.044, .104), (.060, .120), (.074, .150), (.078, .180), (.074, .205), (.084, .214), (.086, .224), (.078, .230), (.070, .234)], 32)
    for i in range(4):
        with k.at(R('y', PI / 4 + i * PI / 2), T(0, .034, .098), R('x', .15)):
            O.leaf(k, m, .060, .046, 0, -.7, -1.2, .4, 6, 2)
    for i in range(18):
        a = TAU * i / 18; k.sphere(m, math.cos(a) * .046, .087, math.sin(a) * .046, .0075, 6, 4)
    for n, y, r, L, w, o in ((8, .098, .044, .130, .060, 0), (8, .135, .066, .100, .052, .5)):
        for i in range(n):
            with k.at(R('y', TAU * (i + o) / n), T(0, y, r), R('x', .12)):
                O.leaf(k, m, L, w, 3, .25, 1.55, .4, 11, 3)
    for j in range(6):                                                    # escamas do domo
        t = j / 6; r = .072 * math.cos(t * 1.45); y = .232 + .095 * math.sin(t * 1.5); n = max(5, round(18 * math.cos(t * 1.3)))
        for i in range(n):
            a = TAU * (i + .5 * (j % 2)) / n; k.sphere(m, math.cos(a) * r, y, math.sin(a) * r, .0155 * (1 - .35 * t), 6, 4, sy=1.05)
    k.sphere(m, 0, .334, 0, .013, 8, 6)


def capital(k, r, m=CARVED, sq=None):
    """Capitel coríntio curto: duas coroas de acanto, volutas nos cantos e ábaco côncavo. Topo em y = 0."""
    H = r * 2.9; k.lathe(m, [(r, -H - .02), (r * 1.12, -H - .012), (r * 1.12, -H), (r * .98, -H + .004), (r * .96, -H * .5), (r * 1.10, -H * .2), (r * 1.25, -H * .12)], 24)
    for n, y, L, w, o in ((8, -H + .004, H * .52, r * .80, 0), (8, -H + .006, H * .82, r * .78, .5)):
        for i in range(n):
            with k.at(R('y', TAU * (i + o) / n), T(0, y, r * (.97 if o == 0 else .95)), R('x', .06)):
                O.leaf(k, m, L, w, 3, .20, 1.7, .35, 8, 2)
    for i in range(4):
        with k.at(R('y', PI / 4 + i * PI / 2)):
            P = [(0, -H * .40, r * 1.0), (0, -H * .24, r * 1.25)] + [(0, -H * .22 + math.sin(a) * q, r * 1.52 + math.cos(a) * q) for a, q in zip(np.linspace(PI * .75, -PI * 2.2, 14), np.linspace(r * .30, r * .05, 14))]
            k.tube(m, P, r * .1, 6, rs=np.linspace(.7, 1.1, 16) * r * .11)
        with k.at(R('y', i * PI / 2), T(0, -H * .13, r * 1.32)):
            O.rosette(k, m, r * .26, 5, 1, r * .1, 3, 1)
    N = 8; ring = []
    for i in range(4):
        for j in range(N):
            t = j / N; a = PI / 4 + i * PI / 2; p, q = np.array([math.cos(a), math.sin(a)]), np.array([math.cos(a + PI / 2), math.sin(a + PI / 2)]); c = p * (1 - t) + q * t
            ring.append(c * r * 2.05 * (1 - .20 * math.sin(PI * t)))
    ring = ring[::-1]
    k.rings(m, [[(c[0] * s, y, c[1] * s) for c in ring] for s, y in ((.86, -H * .13), (.93, -H * .10), (.93, -H * .06), (1, -H * .04), (1, 0))])


def column(K, x, z, y0, y1, r=.082, m=OAK, col=True, cap='capitel'):
    """Coluna lisa de carvalho com êntase, base ática e capitel de folhas."""
    H = y1 - y0
    if col:
        K.colbox(x, (y0 + y1) / 2, z, r * 2.2, H, r * 2.2)
    K.box(m, x, y0 + .020, z, r * 2.75, .040, r * 2.75, .004)
    K.lathe(m, [(r * 1.34, .040), (r * 1.38, .052), (r * 1.34, .066), (r * 1.20, .070), (r * 1.13, .080), (r * 1.18, .090), (r * 1.22, .098), (r * 1.16, .108), (r * 1.06, .112), (r * 1.03, .120), (r, .135)], 28, x, y0, z)
    hc = r * .86 * 2.9
    K.lathe(m, [(r, .135), (r * 1.0, H * .35), (r * .95, H * .65), (r * .86, H - hc - .018)], 28, x, y0, z)
    key = f'{cap}_{round(r * 1000)}'; K.proto(key, A.slimmed(lambda k: capital(k, r * .86), 1100)); K.put(key, T(x, y1, z))
