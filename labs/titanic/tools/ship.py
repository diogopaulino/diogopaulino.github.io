"""Navio externo do Titanic. build_ship.py importa este arquivo e exporta ship.glb, ship-walk.glb e ship-points.json.

Chapa grande (casco, conveses, casarias, chaminés) usa material próprio e mapa de luz; ferragens usam as cores de fitkit.PAINT."""
import sys, math, random
import numpy as np
sys.path.insert(0, __file__.rsplit('/', 1)[0])
from kit import *
from fitkit import FKit
import fittings as F
import hull as H
from hull import DECK as D, T0, MID, HB

rnd = random.Random(1912)
K = FKit()
Y = lambda h: h - T0
Z = lambda s: MID - s
points = []                                                                   # lugares e objetos com nome, para o app
walk = []                                                                     # quadriláteros de colisão


def mark(kind, name, x, y, z, **k):
    points.append(dict(kind=kind, name=name, p=[round(float(v), 2) for v in (x, y, z)], **k))


def solid(*q):
    """Quadriláteros só de colisão."""
    walk.extend([[tuple(map(float, p)) for p in f] for f in q])


def colbox(x, y0, z, w, h, d, top=True):
    a, b, c, e, y1 = x - w / 2, x + w / 2, z - d / 2, z + d / 2, y0 + h
    solid([(a, y0, c), (b, y0, c), (b, y1, c), (a, y1, c)], [(a, y0, e), (b, y0, e), (b, y1, e), (a, y1, e)],
          [(a, y0, c), (a, y0, e), (a, y1, e), (a, y1, c)], [(b, y0, c), (b, y0, e), (b, y1, e), (b, y1, c)])
    if top:
        solid([(a, y1, c), (b, y1, c), (b, y1, e), (a, y1, e)])


# ---------------------------------------------------------------- casco
AP = 255.5                                                                    # vante do vão da hélice, no cadaste


def skin(mat, lo, hi, nj, s0=0, s1=H.L, off=0, step=1.4):
    """Faixa do costado entre as curvas lo(s) e hi(s), nos dois bordos."""
    for side in (1, -1):
        base = list(np.linspace(0, 1, int((s1 - s0) / step) + 1)); base = sorted(base + [1 - q for q in (.00004, .00016, .0004, .0008, .0014, .0022, .0034, .005)])       # popa redonda: estações mais juntas
        P_ = []
        UV = []
        for t in base:
            row, urow = [], []
            for j in range(nj + 1):
                # as linhas acompanham a roda de proa e o painel de popa
                sg = s0 + (s1 - s0) * t
                hh = lo(sg) + (hi(sg) - lo(sg)) * j / nj
                a, b = max(s0, H.stem(hh)), min(s1, H.sternline(hh))
                if 1.3 < hh < 8.5:
                    b = min(b, AP)                                          # vão da hélice central
                # densidade maior nas pontas
                tt = t
                s = a + (b - a) * tt
                row.append(H.P(s, hh, side, 0) + (np.array([side * off, 0, 0])))
                urow.append((s, hh - H.sheer(s) * min(1, hh / 21)))
            P_.append(row); UV.append(urow)
        K.grid(mat, P_, UV, flip=side < 0)


def dens(t):
    return t


WL = 10.95
skin('hull_red', lambda s: 0.0, lambda s: WL, 20, step=2)
skin('hull_black', lambda s: WL, H.bound, 10, step=2)
skin('gold', lambda s: H.bound(s) - .02, lambda s: H.bound(s) + .13, 1, off=.012, step=2)
skin('hull_white', H.bound, H.top, 3, step=.9)
# fundo chato, quilha e robaletes
for side in (1, -1):
    K.grid('hull_red', [[(0, Y(0), Z(s)), H.P(s, 0, side)] for s in np.linspace(15, 259, 90)], flip=side < 0)
    bk = [(H.P(s, 1.15, side), H.P(s, 1.15, side) + H.normal(s, 1.15, side) * .62) for s in np.linspace(85, 175, 40)]
    K.grid('hull_red', bk); K.grid('hull_red', bk, flip=True)

# ---- vigias ----
ports = []


def port(s, h, r=.17, lit=None):
    ports.append((s, h, r, lit))


def row(h, s0, s1, step, jitter=.35, r=.17, pair=0):
    s = s0
    while s < s1:
        hh = h + H.sheer(s)
        if pair:
            port(s, hh, r); port(s + pair, hh, r)
        else:
            port(s, hh, r)
        s += step * (1 + (rnd.random() - .5) * jitter)


row(22.0, 5.5, 38.5, 3.1); row(22.0, 58.5, 196, 2.35, .25, .19); row(22.0, 240, 267, 2.6)
row(19.15, 11, 90, 3.6); row(19.3, 95, 166, 1.62, .1, .15, .62); row(18.55, 95, 166, 1.62, .1, .15, .62); row(19.15, 168, 262, 3.1)
row(16.2, 11, 255, 2.9); row(13.45, 14, 252, 3.3); row(11.75, 15, 52, 3.4); row(11.75, 214, 250, 3.3)
SEG = [(math.cos(TAU * k / 12), math.sin(TAU * k / 12)) for k in range(12)]
for side in (1, -1):
    for (s, h, r, lit) in ports:
        if H.half(s, h) < .5:
            continue
        n = H.normal(s, h, side)
        p = H.P(s, h, side)
        # referencial do costado
        zc = np.cross([0, 1, 0], n); zc /= np.linalg.norm(zc)
        yc = np.cross(n, zc)
        M = np.eye(4); M[:3, 0] = zc; M[:3, 1] = yc; M[:3, 2] = n; M[:3, 3] = p
        with K.at(M):
            on = rnd.random() < (.62 if h > 15 else .4)
            g = 'port_dark' if not on else 'port_lit' if rnd.random() < .7 else 'win_low'
            with K.hi():
                K.rings('port_rim', [[(r * k * x, r * k * y, d) for x, y in SEG] for k, d in ((1.4, -.01), (1.32, .03), (1.0, .02))]); K.poly(g, [(r * x, r * y, .012) for x, y in SEG])
                if h < 21:                                                   # rigol: pingadeira sobre a vigia
                    K.tube('dark', [(math.cos(a) * r * 1.75, math.sin(a) * r * 1.75, .015) for a in np.radians((20, 55, 90, 125, 160))], .018, 4, caps=False)
            with K.lo():
                K.poly('port_rim', [(r * 1.3 * x, r * 1.3 * y, .012) for x, y in SEG[::2]]); K.poly(g, [(r * 1.02 * x, r * 1.02 * y, .022) for x, y in SEG[::2]])

# portalós de embarque (Convés D: 1ª classe a vante; Convés E e C: 2ª e 3ª classes) e portas de carvão junto à água
GANG = [(92.6, 18.9, 1.24, 2.1), (95.3, 18.9, 1.24, 2.1), (100.5, 15.9, 1.24, 2.05), (53, 15.9, 1.24, 2.05), (146.5, 15.9, 1.24, 2.05), (199, 15.9, 1.24, 2.05), (209, 15.9, 1.24, 2.05), (204.5, 21.9, 1.2, 2.05), (206.5, 21.9, 1.2, 2.05)]
COAL = [(s, 12.75, .95, .8) for s in np.arange(64, 158, 7.8)]
for side in (1, -1):
    for i, (s, h, w, hh) in enumerate(GANG + COAL):
        hs = h + H.sheer(s); m = 'hull_black' if hs < H.bound(s) else 'hull_white'
        with K.hi():
            q = [H.P(s + a * w / 2, hs + b * hh / 2, side, .03) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
            K.quad(m, *q)
            for a in range(4):
                K.tube(m, [q[a], q[(a + 1) % 4]], .04, 4)
            for b in (-.3, .3):                                              # dobradiças
                K.tube(m, [H.P(s - w / 2, hs + b * hh, side, .07), H.P(s + w * .1, hs + b * hh, side, .07)], .035, 5)
            if i < len(GANG) and w > 1:
                c = H.P(s, hs + hh * .22, side, .05); nn = H.normal(s, hs, side); u = np.cross([0, 1, 0], nn); u /= np.linalg.norm(u); v = np.cross(nn, u)
                K.rings('port_rim', [[c + (u * x + v * y) * r for x, y in SEG] for r in (.24, .16)]); K.poly('port_dark', [c + (u * x + v * y) * .16 + nn * .005 for x, y in SEG])
    for (s, h, r) in ((120, 11.9, .16), (138, 12.1, .13), (152, 11.7, .2), (171, 11.9, .36), (173.5, 11.9, .22), (196, 12.2, .16), (212, 12.4, .13)):            # descargas de água do condensador e das bombas
        n = H.normal(s, h, side); p = H.P(s, h, side)
        K.tube('dark', [p - n * .05, p + n * .16], r, 14); K.tube('iron', [p + n * .1, p + n * .17], r * 1.12, 14)

for (s, n, c) in ((92.6, 'Portaló da 1ª classe (Convés D)', 1), (100.5, 'Portaló da 1ª classe (Convés E)', 1), (53, 'Portaló da 3ª classe, vante (Convés E)', 3), (146.5, 'Portaló de serviço (Convés E)', 0), (199, 'Portaló da 2ª classe (Convés E)', 2), (209, 'Portaló da 3ª classe, ré (Convés E)', 3), (204.5, 'Portaló da 2ª classe (Convés C)', 2)):
    h = next(g[1] for g in GANG if g[0] == s) - 1.02
    for side in (1, -1):
        mark('portalo', n, *H.P(s, h + H.sheer(s), side), side=side, classe=c)


# ---------------------------------------------------------------- paredes com vãos
def wall(mat, fn, a0, a1, y0, y1, wins=(), step=2.4, glass='win_lit', frame='white_s', depth=.09, mull=1, rim=True, hit=True):
    """fn(a) -> (ponto xz, normal xz). wins = [(centro a, largura, y inferior, altura[, material])]."""
    cuts = {a0, a1}
    ws = sorted(w for w in wins if w[0] - w[1] / 2 > a0 + .02 and w[0] + w[1] / 2 < a1 - .02)
    for w in ws:
        cuts |= {w[0] - w[1] / 2, w[0] + w[1] / 2}
    c = sorted(cuts)
    fine = []
    for i in range(len(c) - 1):
        n = max(1, int((c[i + 1] - c[i]) / step + .5))
        fine += [c[i] + (c[i + 1] - c[i]) * k / n for k in range(n)]
    fine.append(c[-1])

    def pt(a, y, d=0):
        (x, z), (nx, nz) = fn(a)
        return np.array((x + nx * d, y, z + nz * d))

    def q(m, a, b, lo, hi, d=0):
        K.quad(m, pt(a, lo, d), pt(b, lo, d), pt(b, hi, d), pt(a, hi, d), [(a, lo), (b, lo), (b, hi), (a, hi)])
    if hit and y1 - y0 > .5:
        k = np.linspace(a0, a1, max(2, int((a1 - a0) / 3) + 1))
        solid(*[(pt(a, y0), pt(b, y0), pt(b, y1), pt(a, y1)) for a, b in zip(k, k[1:])])
    for i in range(len(fine) - 1):
        a, b = fine[i], fine[i + 1]
        w = next((w for w in ws if a >= w[0] - w[1] / 2 - 1e-6 and b <= w[0] + w[1] / 2 + 1e-6), None)
        if not w:
            q(mat, a, b, y0, y1)
            continue
        yb, yt = w[2], w[2] + w[3]
        q(mat, a, b, y0, yb); q(mat, a, b, yt, y1)
        d = -depth
        g = w[4] if len(w) > 4 else glass
        g = g() if callable(g) else g
        if g == 'win_lit' and b - a > .55 and w[3] > .8:                     # cortinas: faixas âmbar nas laterais
            t = (b - a) * (.12 + .16 * rnd.random()); x = [a, a + t, b - t, b]
            for j, m in enumerate(('win_curt', 'win_lit' if rnd.random() < .6 else 'win_low', 'win_curt')):
                q(m, x[j], x[j + 1], yb, yt, d)
        else:
            q(g, a, b, yb, yt, d)
        K.quad(frame, pt(a, yb, 0), pt(b, yb, 0), pt(b, yb, d), pt(a, yb, d))
        K.quad(frame, pt(a, yt, d), pt(b, yt, d), pt(b, yt, 0), pt(a, yt, 0))
        K.quad(frame, pt(a, yb, 0), pt(a, yb, d), pt(a, yt, d), pt(a, yt, 0))
        K.quad(frame, pt(b, yb, d), pt(b, yb, 0), pt(b, yt, 0), pt(b, yt, d))
        with K.hi():
            for k in range(1, mull + 1):
                m = a + (b - a) * k / (mull + 1)
                K.rod(frame, pt(m, yb, d + .02), pt(m, yt, d + .02), .02, 4)
            if w[3] > 1.0:
                K.rod(frame, pt(a, yb + w[3] * .68, d + .02), pt(b, yb + w[3] * .68, d + .02), .018, 4)
            if rim:                                                          # moldura saliente, peitoril e pingadeira
                e = .055
                for (a2, b2, lo, hi, o) in ((a - e, b + e, yb - e, yb, .05), (a - e, b + e, yt, yt + e, .035), (a - e, a, yb, yt, .025), (b, b + e, yb, yt, .025)):
                    q(frame, a2, b2, lo, hi, o)
                    K.quad(frame, pt(a2, hi, 0), pt(b2, hi, 0), pt(b2, hi, o), pt(a2, hi, o)); K.quad(frame, pt(a2, lo, 0), pt(b2, lo, 0), pt(b2, lo, o), pt(a2, lo, o))


def side_fn(side, h, inset=0):
    def fn(a):
        s = a if side < 0 else -a
        x = H.half(s, h) - inset
        d = .3
        n = np.array([2 * d, H.half(s + d, h) - H.half(s - d, h)]); n /= np.linalg.norm(n)
        return (side * x, Z(s)), (side * n[0], n[1] * 1.0)
    return fn


def lit(p=.72):
    return lambda: 'win_lit' if rnd.random() < p else 'win_dim'


def sidewall(mat, h0, s0, s1, y0, y1, wins, **k):
    """Mesma parede nos dois bordos; wins em estações s."""
    for side in (1, -1):
        fn = side_fn(side, h0)
        if side < 0:
            wall(mat, fn, s0, s1, y0, y1, [(w[0], *w[1:]) for w in wins], **k)
        else:
            wall(mat, fn, -s1, -s0, y0, y1, [(-w[0], *w[1:]) for w in wins], **k)


S1 = 61.5                                                                     # até aqui a frente abaulada; daqui para ré, costado


def front_path(h, s0, r=1.6, bulge=1.2, s1=S1):
    """Planta da frente da superestrutura: costado de boreste, canto arredondado, frente abaulada e volta a bombordo."""
    w = lambda s: H.half(s, h) - .02
    P = [(-w(s), Z(s)) for s in np.linspace(s1, s0 + r, 5)]
    for a in np.linspace(0, math.pi / 2, 7)[1:]:
        P.append((-(w(s0 + r) - r * (1 - math.cos(a))), Z(s0 + r) + r * math.sin(a)))
    x0 = -P[-1][0]
    P += [(x, Z(s0) + bulge * (1 - (x / x0) ** 2)) for x in np.linspace(-x0, x0, 15)[1:-1]]
    return np.array(P + [(-x, z) for x, z in P[:11][::-1]])


def front_fn(h, s0, **k):
    P = front_path(h, s0, **k); c = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; c -= c[-1] / 2; L = c[-1]

    def fn(a):
        p = lambda t: np.array([np.interp(t, c, P[:, 0]), np.interp(t, c, P[:, 1])])
        d = p(min(L, a + .15)) - p(max(-L, a - .15)); d /= np.linalg.norm(d)
        q = p(a)
        return (q[0], q[1]), (-d[1], d[0]) if -d[1] * q[0] + d[0] * (q[1] - Z(s0 + 9)) > 0 else (d[1], -d[0])
    return fn, L


def nose(mat, h, s0, y=None, under=False, **k):
    """Piso da ponta de vante, da curva da frente até a estação S1."""
    P = front_path(h, s0, **k); y = Y(h) if y is None else y
    P[:, 0] *= .999
    g = [[(x, y, z), (x, y, Z(S1))] for x, z in P]
    K.grid(mat, g, [[(q[0], q[2]) for q in r] for r in g], flip=under)
    if not under and mat == 'deck':
        solid(*[(a[0], b[0], b[1], a[1]) for a, b in zip(g, g[1:])])


# --- Convés B: janelas quadradas irregulares rentes ao costado
wb = []
s = 63.0
while s < 197:
    wb.append((s, .78 if rnd.random() < .7 else .95, Y(D['B']) + .95, 1.05, lit(.66)))
    s += rnd.choice((1.75, 1.95, 1.95, 2.6))
sidewall('white', D['B'], S1, H.S_BEND, Y(D['B']), Y(D['A']), wb)
# --- Convés A: anteparo envidraçado do Titanic (só na metade de vante)
wa = []
s = 68.8
while s < 133:
    wa.append((s, 1.02, Y(D['A']) + 1.12, 1.18, 'win_prom'))
    s += 1.52
sidewall('white', D['A'], 67.8, 133.8, Y(D['A']), Y(D['boat']), wa, mull=1)
sidewall('white', D['A'], S1, 67.8, Y(D['A']), Y(D['A']) + 1.12, [])
sidewall('white', D['A'], 133.8, 211, Y(D['A']), Y(D['A']) + 1.12, [])
sidewall('white', D['A'], 133.8, 205, Y(D['boat']) - .34, Y(D['boat']), [])
sidewall('white', D['A'], S1, 67.8, Y(D['boat']) - .34, Y(D['boat']), [])
sidewall('white', D['B'], H.S_BEND, 211, Y(D['A']) - .3, Y(D['A']), [])
for side in (1, -1):
    cap = lambda a, b, h, dy, m='teak': K.tube(m, [(side * (H.half(s, h) - .02), Y(h) + dy, Z(s)) for s in np.linspace(a, b, max(2, int((b - a) / 3)))], .05, 6)
    cap(S1, 67.8, D['A'], 1.13); cap(133.8, 211, D['A'], 1.13)
    for s in [*np.arange(135.5, 205, 2.55), 63.2, 65.6]:
        x = H.half(s, D['A']) - .08
        K.box('white_s', side * x, Y(D['A']) + 1.95, Z(s), .1, 1.65, .13)
        with K.hi():
            for e in (-1, 1):                                                # mãos-francesas em arco
                K.tube('white_s', [(side * x, Y(D['A']) + 2.05, Z(s) + e * .04), (side * x, Y(D['A']) + 2.38, Z(s) + e * .12), (side * x, Y(D['A']) + 2.55, Z(s) + e * .42)], .025, 5)
    for s in np.arange(199, 211, 2.6):
        K.box('white_s', side * (H.half(s, D['B']) - .08), Y(D['B']) + 1.35, Z(s), .1, 2.7, .13)
    # beirais: verdugo do convés dos botes e do Convés A
    K.sweep('white_s', [(side * H.half(s, D['A']), Y(D['boat']) - .1, Z(s)) for s in np.linspace(S1, 205, 60)][::side], [(0, 0), (.07, 0), (.07, .16), (0, .16)])
    K.sweep('white_s', [(side * H.half(s, D['B']), Y(D['A']) - .08, Z(s)) for s in np.linspace(S1, 211, 60)][::side], [(0, 0), (.05, 0), (.05, .12), (0, .12)])
    with K.hi():                                                            # tubos de queda e costuras verticais das chapas
        for s in np.arange(66, 196, 9.14):
            for h0, h1, hh in ((D['B'], D['A'], D['B']), (D['A'], D['A'] + 1.1, D['A'])):
                K.box('white_s', side * (H.half(s, hh) + .004), (Y(h0) + Y(h1)) / 2, Z(s), .016, h1 - h0, .1)


# ---------------------------------------------------------------- conveses
def deck(mat, h, s0, s1, inset=.04, hw=None, step=2.4, hd=None, flat=False, holes=(), hit=True):
    """Tampo de convés entre estações; hd = altura de leitura da meia-boca; holes = [(|x|0, |x|1, s0, s1)] nos dois bordos."""
    cs = sorted({s0, s1, *[c for q in holes for c in q[2:]]}); ss = []
    for a, b in zip(cs, cs[1:]):
        ss += list(np.linspace(a, b, max(2, int((b - a) / step) + 1)))[:-1]
    ss.append(cs[-1])
    xs = sorted({c for q in holes for c in q[:2]})
    rows = []
    for s in ss:
        x = (H.half(s, hd or h) - inset) if hw is None else min(hw, H.half(s, hd or h) - inset)
        y = Y(h) + (0 if flat else H.sheer(s))
        half = [min(x, c) for c in xs] + [x]; r = [-c for c in half[::-1]] + [0] + half
        rows.append([(c, y + .06 * (1 - (c / max(x, .1)) ** 2), Z(s)) for c in r])
    n = len(rows[0]); f, uv, V = [], [], [p for r in rows for p in r]
    for i in range(len(ss) - 1):
        for j in range(n - 1):
            m = abs(rows[i][j][0] + rows[i][j + 1][0]) / 2
            if any(a <= m <= b and c <= (ss[i] + ss[i + 1]) / 2 <= d for a, b, c, d in holes):
                continue
            q = (i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j); f.append(q); uv.append([(V[k][0], V[k][2]) for k in q])
            if hit:
                solid([V[k] for k in q])
    K.raw(mat, V, f, uv)


HATCHWAY = (10.35, 11.45, 63.4, 66.6)                                          # vão das escadas A → Convés dos Botes, atrás do passadiço
deck('deck', D['B'], .5, H.S_FC + .1)
deck('deck', D['C'], H.S_FC, H.S_WELL + 1.4)
deck('deck', D['C'], H.S_CEND - 6, H.S_POOP + .1)
deck('deck', D['B'], H.S_POOP, 268.6)
deck('deck', D['B'], H.S_BEND - 6, H.S_CEND)
deck('deck', D['A'], S1, 211, flat=True); nose('deck', D['A'], H.S_SUP)
deck('deck', D['boat'], S1, 205, hd=D['A'], flat=True, holes=[HATCHWAY]); nose('deck', D['A'], H.S_SUP + .1, Y(D['boat']))
nose('deck', D['B'], H.S_WELL, Y(D['B']) + .02, bulge=.9)
# forros vistos de baixo
for (h, a, b) in ((D['boat'] - .07, S1, 205), (D['A'] - .07, H.S_BEND - 6, 211)):
    K.grid('white', [[(H.half(s, D['A']) - .05, Y(h), Z(s)), (0, Y(h), Z(s)), (-H.half(s, D['A']) + .05, Y(h), Z(s))] for s in np.linspace(a, b, 40)])
    with K.hi():                                                            # vaus do forro
        for s in np.arange(a + 1, b, 1.83):
            x = H.half(s, D['A']) - .1; w = 8.6 if h > D['A'] else 9.8
            for sx in (-1, 1):
                K.box('white_s', sx * (x + w) / 2, Y(h) - .06, Z(s), x - w, .11, .07, faces='yzZ')
nose('white', D['A'], H.S_SUP, Y(D['boat']) - .07, under=True)


# anteparas transversais das quebras de convés
def bulk(mat, s, h0, h1, wins=(), bow=1, curve=0, hh=None):
    """Antepara transversal; bow=+1 olha para a proa. curve = abaulado para fora."""
    w = min(H.half(s, hh or h1), H.half(s, h0)) - .02

    def fn(a):
        x = -a * bow
        return (x, Z(s) + bow * curve * (1 - (x / w) ** 2)), (0, bow)
    wall(mat, fn, -w, w, Y(h0), Y(h1), wins, step=2)
    return fn


def put_door(x, y, z, ry, name=None, **k):
    """Porta real sobre a parede; ry = giro da frente (+z) em torno de y."""
    with K.at(T(x, y, z), R('y', ry)):
        F.door(K)
    if name:
        mark('porta', name, x, y, z, ry=round(ry, 3), **k)


W = lambda xs, y, w=.8, h=1.0, g=None: [(x, w, y, h, g or lit(.7)) for x in xs]
sf = H.sheer(H.S_FC); sp = H.sheer(H.S_POOP)
bulk('white', H.S_FC, D['C'] + .2, D['B'] + sf, W((-10.4, -6, -2.2, 2.2, 6, 10.4), Y(D['C'] + sf) + 1.25, .42, .42), -1)
for x, n in ((-8.2, 'Alojamento dos foguistas'), (-4.2, 'Refeitório da tripulação'), (4.2, 'Alojamento dos marinheiros'), (8.2, 'Escada da tripulação')):
    put_door(x, Y(D['C'] + sf) + .03, Z(H.S_FC) - .03, math.pi, n, classe=0)
fn, L = front_fn(D['B'], H.S_WELL, bulge=.9); L = max(a for a in np.linspace(0, L, 200) if abs(fn(a)[0][0]) < H.half(H.MID - fn(a)[0][1], D['C'] + .5) - .06)      # para no costado, sem cobrir a faixa dourada
wall('white', fn, -L, L, Y(D['C']), Y(D['B']) + .1, W((-10.5, -7.4, -4.6, -1.6, 1.6, 4.6, 7.4, 10.5), Y(D['C']) + 1.45, .42, .42), step=1.1)
for x, n, c in ((-6, 'Espaço aberto da 3ª classe', 3), (6, 'Escada da 3ª classe, vante', 3)):
    p, nn = fn(x); put_door(p[0], Y(D['C'] + H.sheer(54)) + .02, p[1] + .03, math.atan2(nn[0], nn[1]), n, classe=c)
fn, L = front_fn(D['A'], H.S_SUP)
wall('white', fn, -L, L, Y(D['B']), Y(D['A']), W(np.arange(-11.4, 11.5, 1.9), Y(D['B']) + 1.05, .66, 1.0), step=1.1)
wall('white', fn, -L, L, Y(D['A']), Y(D['A']) + 1.12, (), step=1.1)
K.tube('teak', [np.array([*fn(a)[0]])[[0, 1, 1]] * [1, 0, 1] + [0, Y(D['A']) + 1.13, 0] for a in np.linspace(-L, L, 44)], .05, 6)
for a in np.linspace(-L * .92, L * .92, 13):                                  # colunas da frente do Convés A
    p, _ = fn(a); K.box('white_s', p[0] * .995, Y(D['A']) + 1.95, p[1] - .08, .12, 1.7, .12)
fb, L = front_fn(D['A'], H.S_SUP + .1)
wall('white', fb, -L, L, Y(D['boat']) - .36, Y(D['boat']) + 1.2, (), step=1.1)
K.tube('teak', [(fb(a)[0][0], Y(D['boat']) + 1.21, fb(a)[0][1]) for a in np.linspace(-L, L, 44)], .055, 6)
bulk('white', H.S_CEND, D['C'], D['B'] + .06, W((-10.6, -5.6, -2.4, 2.4, 5.6, 10.6), Y(D['C']) + 1.35, .42, .42), -1)
for x, n, c in ((-8, 'Entrada da 3ª classe, ré', 3), (8, 'Escada da 3ª classe, ré', 3), (0, 'Enfermaria e serviços', 0)):
    put_door(x, Y(D['C']) + .28, Z(H.S_CEND) - .03, math.pi, n, classe=c)
bulk('white', H.S_POOP, D['C'] + .2, D['B'] + sp, W((-10, -6.2, -2, 2, 6.2, 10), Y(D['C'] + sp) + 1.2, .5, .5), 1)
for x, n in ((-8, 'Salão geral da 3ª classe'), (-4, 'Sala de fumar da 3ª classe'), (4, 'Bar da 3ª classe'), (8, 'Escada da popa')):
    put_door(x, Y(D['C'] + sp) + .03, Z(H.S_POOP) + .03, 0, n, classe=3)
# frente do convés A (camarotes recuados)
bulk('white', H.S_SUP + 5.6, D['A'], D['boat'], W(np.arange(-9, 9.1, 2.25), Y(D['A']) + 1.0, .7, 1.1), 1, hh=D['A'])


lamps = []


def lamp(x, y, z, n=None):
    """Luminária estanque: no teto (n = None) ou na parede (n = normal xz)."""
    if n is None:
        lamps.append((x, y - .2, z))
        with K.at(T(x, y, z), R('x', math.pi / 2)):
            F.cage_lamp(K)
    else:
        lamps.append((x + n[0] * .3, y - .1, z + n[1] * .3))
        with K.at(T(x, y, z), R('y', math.atan2(n[0], n[1]))):
            F.cage_lamp(K)


def house(mat, s0, s1, hw, h0, h1, step=2.4, ww=.62, wh=.95, sill=1.0, p=.75, ends=True, roof='roof', doors=(), over=.12, skip=(), gl=None, trim=True, name=None):
    """Casaria: paredes com janelas ritmadas, portas, corrimão, cornija e teto. doors = estações ou (estação, nome, classe)."""
    ds = [d if isinstance(d, tuple) else (d, None, 0) for d in doors]
    for side in (1, -1):
        def fn(a, side=side):
            s = a if side < 0 else -a
            return (side * hw, Z(s)), (side, 0)
        ws = []
        s = s0 + step * .6
        while s < s1 - step * .4:
            if any(abs(d[0] - s) < step * .5 for d in ds):
                pass
            elif not any(a <= s <= b for a, b in skip):
                ws.append((s, ww, Y(h0) + sill, wh, gl or lit(p)))
            s += step
        for d in ds:
            put_door(side * (hw + .03), Y(h0) + .04, Z(d[0]), side * math.pi / 2, d[1], classe=d[2])
        ws = [w for w in ws if not any(abs(w[0] - d[0]) < .5 + ww / 2 for d in ds)]
        if side < 0:
            wall(mat, fn, s0, s1, Y(h0), Y(h1), ws)
        else:
            wall(mat, fn, -s1, -s0, Y(h0), Y(h1), [(-w[0], *w[1:]) for w in ws])
        if trim:
            K.box('grey', side * (hw + .02), Y(h0) + .12, Z((s0 + s1) / 2), .05, .16, s1 - s0)
            if h1 - h0 > 2:
                cs = [s0 + .2, *[c for d in sorted(ds) for c in (d[0] - .6, d[0] + .6)], s1 - .2]
                for a, b in zip(cs[::2], cs[1::2]):
                    if b - a > .8:
                        K.tube('teak', [(side * (hw + .1), Y(h0) + .98, Z(a)), (side * (hw + .1), Y(h0) + .98, Z(b))], .024, 6)
                        with K.hi():
                            for q in np.arange(a + .3, b, 1.2):
                                K.tube('brass', [(side * hw, Y(h0) + .9, Z(q)), (side * (hw + .08), Y(h0) + .92, Z(q)), (side * (hw + .1), Y(h0) + .97, Z(q))], .012, 5)
    if ends:
        for bow, s in ((1, s0), (-1, s1)):
            def fn(a, bow=bow, s=s):
                return (-a * bow, Z(s)), (0, bow)
            n = max(1, int(hw * 2 / step))
            xs = [(-hw + (i + .5) * 2 * hw / n) for i in range(n)]
            wall(mat, fn, -hw, hw, Y(h0), Y(h1), [(x, ww, Y(h0) + sill, wh, gl or lit(p)) for x in xs])
    if roof:
        K.box(roof, 0, Y(h1) + .05, Z((s0 + s1) / 2), 2 * (hw + over), .1, s1 - s0 + 2 * over)
        a, b, y = hw + over, (s1 - s0) / 2 + over, Y(h1) + .1; c = Z((s0 + s1) / 2); solid([(-a, y, c - b), (a, y, c - b), (a, y, c + b), (-a, y, c + b)])
        if trim:
            for sx in (-1, 1):
                K.tube('white_s', [(sx * (hw + over), Y(h1) + .02, Z(s0 - over)), (sx * (hw + over), Y(h1) + .02, Z(s1 + over))], .045, 5)


bd = D['boat']
house('white', 64.6, 93.6, 6.1, bd, bd + 2.55, 2.3, doors=((66.2, 'Camarote do capitão Smith', 0), (76.5, 'Oficiais', 0), (88.6, 'Sala Marconi', 0)))   # alojamento dos oficiais / Marconi
house('white', 93.6, 105.8, 6.6, bd, bd + 2.7, 2.6, doors=((97.6, 'Entrada da 1ª classe · Grande Escadaria', 1),))             # entrada da Grande Escadaria
house('white', 94.6, 104.8, 5.0, bd + 2.7, bd + 3.5, .95, .7, .5, .16, p=1, gl='win_lit', trim=False)
house('white', 105.8, 121.0, 7.1, bd, bd + 2.7, 1.72, .95, 1.45, .75, p=1, doors=((107, 'Ginásio', 1),), gl='win_lit')   # ginásio
house('white', 121.6, 141.4, 8.3, bd, bd + 1.0, 2.6, .5, .3, .35, p=0)       # teto elevado do salão
house('white', 142.6, 153.6, 5.2, bd, bd + 2.7, 2.4, doors=((145, 'Casa dos maquinistas', 0),))
house('white', 159.6, 168.0, 5.2, bd, bd + 2.6, 2.4, doors=((162.4, 'Entrada da 1ª classe, ré', 1),))           # escadaria de ré
house('white', 160.6, 167.0, 3.7, bd + 2.6, bd + 3.3, .95, .7, .45, .14, p=1, gl='win_lit', trim=False)
house('white', 169.6, 174.8, 3.6, bd, bd + 1.5, 2.6, .5, .3, .35, p=0)       # gaiuta da praça de máquinas
house('white', 176.0, 188.4, 5.4, bd, bd + 2.4, 2.5, doors=((186.4, 'Entrada da 2ª classe', 2),))
house('white', 188.4, 198.6, 7.4, bd, bd + 1.0, 2.6, .5, .3, .35, p=0)       # teto do salão de fumar
house('white', 192.4, 198.4, 3.6, bd + 1.0, bd + 3.7, 2.0)
# cúpulas de vidro das escadarias
for s, hw, ln, h in ((99.7, 3.9, 8.6, bd + 3.6), (163.8, 2.9, 5.0, bd + 3.4)):
    pts = []
    for i in range(13):
        a = math.pi * i / 12
        pts.append([(math.cos(a) * hw, Y(h) + math.sin(a) * 1.35, Z(s) + t * ln / 2) for t in np.linspace(-1, 1, 10)])
    K.grid('dome', pts, flip=True)
    for e in (0, -1):
        K.poly('dome', [p[e] for p in pts])
    for i in range(0, 13, 2):
        K.tube('white_s', pts[i], .04, 5)
    with K.hi():
        for i in range(1, 13, 2):
            K.tube('white_s', pts[i], .022, 4)
    for j in range(10):
        K.tube('white_s', [pts[i][j] for i in range(13)], .035, 5)

# ---------------------------------------------------------------- passadiço e casa do leme
house('white', 61.4, 64.6, 2.9, bd, bd + 2.5, 1.05, .8, .85, 1.05, p=1, gl='win_dim', trim=False)
mark('porta', 'Casa do leme', 2.95, Y(bd), Z(63), ry=1.571, classe=0)


def bridge_fn(a):
    return (a, Z(58.35) + .55 * (1 - (a / 4.6) ** 2)), (0, 1)


wall('white', bridge_fn, -4.6, 4.6, Y(bd) + 1.1, Y(bd) + 2.56, [(x, .86, Y(bd) + 1.32, .98, 'win_dim') for x in np.linspace(-4.0, 4.0, 9)], step=.6, depth=.05, mull=0, hit=False)
wall('white', bridge_fn, -4.6, 4.6, Y(bd), Y(bd) + 1.1, (), step=1)
K.box('roof', 0, Y(bd) + 2.6, Z(60.3), 9.6, .09, 5.2); K.sweep('white_s', [(-4.8, Y(bd) + 2.54, Z(62.8)), (-4.8, Y(bd) + 2.54, Z(57.72)), (4.8, Y(bd) + 2.54, Z(57.72)), (4.8, Y(bd) + 2.54, Z(62.8))], [(0, 0), (.05, 0), (.05, .13), (0, .13)])
for x in (-4.5, 4.5):
    for s in (58.6, 61.2):
        K.box('white_s', x, Y(bd) + 1.27, Z(s), .1, 2.55, .1)
    K.quad('white_s', (x, Y(bd), Z(58.4)), (x, Y(bd), Z(59.9)), (x, Y(bd) + 1.1, Z(59.9)), (x, Y(bd) + 1.1, Z(58.4)))
for x in (-3.3, -2.0, 2.0, 3.3, 0.9):                                        # telégrafos de máquinas, manobra e atracação
    with K.at(T(x, Y(bd) + .06, Z(59.35))):
        F.telegraph(K)
    colbox(x, Y(bd), Z(59.35), .4, 1.2, .4)
mark('telegrafo', 'Telégrafo de máquinas', -2.0, Y(bd) + 1.1, Z(59.35)); mark('telegrafo', 'Telégrafo de máquinas', 2.0, Y(bd) + 1.1, Z(59.35)); mark('telegrafo', 'Telégrafo de atracação', 3.3, Y(bd) + 1.1, Z(59.35))
with K.at(T(0, Y(bd) + .06, Z(60.5))):
    F.wheel(K)
with K.at(T(0, Y(bd) + .06, Z(59.25))):
    F.binnacle(K)
with K.at(T(0, Y(bd) + .06, Z(62.7))):
    F.wheel(K)
colbox(0, Y(bd), Z(60.4), .8, 1.3, .9); colbox(0, Y(bd), Z(59.25), .8, 1.3, .6)
mark('timao', 'Timão do passadiço', 0, Y(bd) + 1.1, Z(60.3)); mark('bitacula', 'Bitácula', 0, Y(bd) + 1.1, Z(59.25))
for side in (1, -1):
    # cabines de asa do passadiço, com luz de navegação no nicho
    x = H.half(60.6, D['A']) - .8
    with K.at(T(side * x, Y(bd), Z(59.7))):
        for a, b in ((-.95, -.95), (-.95, .95), (.95, -.95), (.95, .95)):
            K.box('white_s', a, 1.25, b, .1, 2.5, .1)
        for (bx, bz, w, d) in ((0, .95, 1.9, .05), (0, -.95, 1.9, .05), (side * .95, 0, .05, 1.9)):
            K.box('white_s', bx, .6, bz, w, 1.2, d)
            for q in (-.48, 0, .48):
                K.box('white_s', bx + (q if d < .1 else 0), 1.72, bz + (q if w < .1 else 0), .05, 1.05, .05)
        K.box('win_dim', 0, 1.72, .93, 1.8, 1.0, .015); K.box('win_dim', side * .93, 1.72, 0, .015, 1.0, 1.8); K.box('win_dim', 0, 1.72, -.93, 1.8, 1.0, .015)
        K.box('roof', 0, 2.55, 0, 2.2, .1, 2.2); K.box('white_s', 0, 2.47, 0, 2.1, .08, 2.1)
        K.lathe('white_s', [(.12, 0), (.12, .12), (.05, .16), (.05, .3)], 12, 0, 2.6, 0); K.sphere('lamp_white', 0, 3.0, 0, .09, 10, 6)                 # lâmpada Morse
        with K.at(T(side * 1.12, 1.5, .35)):
            K.box('red' if side > 0 else 'green', side * -.12, 0, -.32, .02, .5, 1.0); K.box('red' if side > 0 else 'green', 0, 0, -.8, .3, .5, .02)
            K.cyl('lamp_red' if side > 0 else 'lamp_green', 0, -.13, -.55, .1, .24, 10); K.cyl('brass', 0, -.18, -.55, .13, .05, 12); K.cyl('brass', 0, .11, -.55, .13, .08, 12, r2=.05)
        if side < 0:
            with K.at(T(-.2, .05, .5)):
                F.telegraph(K, .95)
    colbox(side * x, Y(bd), Z(58.75), 1.9, 2.5, .1); colbox(side * (x + .95), Y(bd), Z(59.7), .1, 2.5, 1.9); colbox(side * x, Y(bd), Z(60.65), 1.9, 2.5, .1)
    mark('cabine', 'Cabine de asa do passadiço', side * x, Y(bd), Z(59.7), side=side)
    for s in np.arange(59, 61, 1.5):
        lamp(side * 4.4, Y(bd) + 2.5, Z(s))

# casaria do Convés A (paredes internas do passeio) com as grandes janelas de bronze
house('white', 62.6, 121, 8.6, D['A'], bd - .06, 2.35, .8, 1.35, .75, p=.8, ends=False, roof=None, doors=((95, 'Camarotes da 1ª classe', 1), (104, 'Grande Escadaria, Convés A', 1)))
house('white', 121, 141.4, 9.6, D['A'], bd - .06, 1.9, 1.15, 1.75, .55, p=1, ends=False, roof=None, gl='win_lit')
house('white', 141.4, 186, 8.4, D['A'], bd - .06, 2.5, .8, 1.35, .75, p=.75, ends=False, roof=None, doors=((162, 'Escadaria de ré, Convés A', 1),))
house('white', 186, 199.5, 9.6, D['A'], bd - .06, 1.9, 1.15, 1.75, .55, p=1, ends=False, roof=None, gl='win_lit', doors=((187, 'Sala de fumar', 1),))
house('white', 199.5, 204.6, 9.0, D['A'], bd - .06, 1.5, 1.1, 1.7, .5, p=1, roof=None, gl='win_lit', doors=((200.4, 'Varanda e Palm Court', 1),))
house('white', 192.2, 214, 9.8, D['B'], D['A'] - .06, 2.2, .7, 1.1, .85, p=.8, roof='roof', doors=((205, 'Entrada da 2ª classe, Convés B', 2), (211, 'Sala de fumar da 2ª classe', 2)))
for sx in (-1, 1):                                                           # degraus entre as larguras das casarias
    for s, a, b in ((121, 8.6, 9.6), (141.4, 9.6, 8.4), (186, 8.4, 9.6), (199.5, 9.6, 9.0)):
        q = [(sx * a, Y(D['A']), Z(s)), (sx * b, Y(D['A']), Z(s)), (sx * b, Y(bd) - .06, Z(s)), (sx * a, Y(bd) - .06, Z(s))]; K.quad('white', *q); solid(q)

# ---------------------------------------------------------------- chaminés
for i, s in enumerate(H.FUNNELS):
    rk = 3.1 / 22.0 * 1.02
    ax, az = 2.9, 3.73
    y0 = Y(bd) + .9
    y1 = 53.3 - T0

    def el(y, k=1.0, n=48):
        c = Z(s) - (y - y0) * rk
        return [(math.cos(TAU * j / n) * ax * k, y + (math.sin(TAU * j / n) * az * k) * .15, c + math.sin(TAU * j / n) * az * k) for j in range(n)]

    def uvloft(mat, yy, k=1.0, inv=False, n=44):
        P_ = [el(y, k, n) for y in yy]
        G = [[P_[a][j % n] for j in range(n + 1)] for a in range(len(yy))]
        U = [[(j / n * 21, y) for j in range(n + 1)] for y in yy]
        K.grid(mat, G, U, flip=not inv)
    uvloft('buff', [y0, y0 + 7.5, y1 - 6.7])
    uvloft('soot', [y1 - 6.7, y1])
    uvloft('soot', [y1, y1 - 5.0], .93, True)
    K.rings('soot', [el(y1, 1.0, 44), el(y1, .93, 44)][::-1])
    K.raw('void', el(y1 - 5.0, .93, 44), [tuple(reversed(range(44)))])
    for yy in (y0 + 3.6, y0 + 7.2, y0 + 10.8, y0 + 14.4, y1 - 6.7, y1 - 3.2, y1 - .12):   # cintas rebitadas
        for lv, n in ((0, 40), (1, 14)):
            with K.level(lv):
                a, b = el(yy - .07, 1.008, n), el(yy + .07, 1.008, n); K.rings('buff_f' if yy < y1 - 6.8 else 'dark', [el(yy - .09, 1.0, n), a, b, el(yy + .09, 1.0, n)])
    # base: caixa de fumaça com braçola e grades do fidley
    K.box('white', 0, Y(bd) + 1.5, Z(s), 6.6, 3.0, 8.6, .1); K.box('white_s', 0, Y(bd) + 3.02, Z(s), 6.8, .07, 8.8, .02)
    colbox(0, Y(bd), Z(s), 6.6, 3.0, 8.6)
    for lv, n in ((0, 40), (1, 12)):
        with K.level(lv):
            K.rings('white_s', [el(Y(bd) + 3.0, 1.09, n), el(Y(bd) + 3.35, 1.07, n), el(Y(bd) + 3.45, 1.0, n)])
    with K.hi():
        for sx in (-1, 1):
            for sz in (-1, 1):
                K.box('dark', sx * 2.75, Y(bd) + 3.07, Z(s) + sz * 3.65, .9, .03, 1.0)
                for q in np.arange(-.4, .41, .1):
                    K.box('grey', sx * 2.75 + q, Y(bd) + 3.09, Z(s) + sz * 3.65, .025, .04, 1.0)
    # tubos de vapor a vante e a ré, com apito
    for sg in (1, -1):
        for dx in ((-.32, .32) if sg > 0 else (0,)):
            pts = [(dx, yy + sg * az * .15, Z(s) - (yy - y0) * rk + sg * (az + .3)) for yy in np.linspace(y0 + 1, y1 - 2.0, 9)]
            K.tube('buff_f', pts[:7], .16, 9); K.tube('dark', pts[6:] + [np.array(pts[-1]) + [0, 2.4, -.33]], .16, 9)
            with K.hi():
                for q in pts[1:]:
                    K.box('buff_f', q[0], q[1], q[2] - sg * .14, .46, .09, .2)
    zc = Z(s) - (y1 - 8 - y0) * rk + az + .75
    for dx in (-.42, 0, .42):                                                # apito triplo de latão em cada chaminé
        K.lathe('brass', [(.05, -.2), (.06, 0), (.15, .1), (.15, .16), (.12, .2), (.15, .24), (.15, .95 if dx else 1.25), (.09, 1.1 if dx else 1.4), (.02, 1.15 if dx else 1.45)], 14, dx, y1 - 7.0, zc)
    K.box('steel', 0, y1 - 7.2, zc - .1, 1.4, .08, .8); K.tube('buff_f', [(0, y1 - 7.2, zc), (0, y1 - 8.2, zc - .05), (0, y1 - 8.6, zc - .5)], .08, 8)
    # estais com esticadores e escada
    yt = y1 - 6.7
    for sx in (-1, 1):
        for a in np.radians((18, 42, 66, 114, 138, 162)):
            p = np.array((sx * abs(math.sin(a)) * ax, yt + math.cos(a) * az * .15, Z(s) - (yt - y0) * rk + math.cos(a) * az))
            q = np.array((sx * (HB - 1.6 if 30 < math.degrees(a) < 150 else 7.4), Y(bd) + .2, Z(s) + math.cos(a) * 15 - 1))
            u = (p - q) / np.linalg.norm(p - q); K.rod('wire', p, q + u * .9, .022, 4)
            with K.hi():
                K.rod('steel', q, q + u * .3, .014, 5); K.tube('steel', [q + u * .3, q + u * .42, q + u * .75, q + u * .9], .03, 6, rs=[.016, .034, .034, .016]); K.box('white_s', *q, .12, .3, .2, .02)
    for dz in (-.2, .2):
        K.tube('steel', [(ax + .12, yy, Z(s) - (yy - y0) * rk + dz) for yy in (y0 + 1.5, y1 - .5)], .02, 5)
    with K.hi():
        for yy in np.arange(y0 + 1.7, y1 - .6, .36):
            c = Z(s) - (yy - y0) * rk
            K.rod('steel', (ax + .12, yy, c - .2), (ax + .12, yy, c + .2), .013, 5)


# ---------------------------------------------------------------- mastros, cesto da gávea e antena
def mast(s0, h0, s1, h1, r0, r1):
    ts = np.linspace(0, 1, 14); pts = [(0, Y(h0 + (h1 - h0) * t), Z(s0 + (s1 - s0) * t)) for t in ts]
    K.tube('mast', pts, r0, 16, rs=[r0 + (r1 - r0) * t ** 1.4 for t in ts])
    return lambda h: np.array([0, Y(h), Z(s0 + (s1 - s0) * (h - h0) / (h1 - h0))])


fm = mast(35.6, D['C'], 43.5, 69.4, .46, .12)
mm = mast(217.6, D['B'], 225.0, 71.5, .46, .12)
for f, hs in ((fm, (30, 37, 45.6, 52, 60)), (mm, (31, 44, 56, 64))):
    for h in hs:                                                             # braçadeiras de ferro
        p = f(h); r = .46 + (.12 - .46) * ((h - 20.5) / 49) ** 1.4; K.lathe('iron', [(r + .01, -.09), (r + .035, -.08), (r + .035, .08), (r + .01, .09)], 18, *p)
    K.lathe('brass', [(.12, 0), (.19, .04), (.19, .1), (.1, .2), (0, .24)], 12, *(f(69.4 if f is fm else 71.5)))
c = fm(37.4) + np.array([0, 0, .95])                                         # cesto da gávea, posto dos vigias
K.lathe('white_s', [(.2, -.25), (.62, 0), (.66, 1.15), (.7, 1.17), (.7, 1.2), (.62, 1.2), (.58, .06), (0, .04)], 24, *c)
with K.hi():
    for a in np.linspace(0, TAU, 9)[:-1]:
        K.tube('iron', [(c[0] + math.cos(a) * .3, c[1] - .55, c[2] + math.sin(a) * .1 - .2), (c[0] + math.cos(a) * .58, c[1], c[2] + math.sin(a) * .58)], .02, 5)
with K.at(T(c[0], c[1] + 2.05, c[2] - .42)):
    F.bell(K, .2)
K.rod('iron', fm(39.6), (c[0], c[1] + 2.05, c[2] - .36), .03, 6)
mark('sino', 'Sino do cesto da gávea', c[0], c[1] + 1.8, c[2] - .42); mark('vigia', 'Cesto da gávea', *c)
with K.at(T(c[0] + .5, c[1] + 1.0, c[2] - .5)):                             # telefone para o passadiço
    K.box('dark', 0, 0, 0, .2, .3, .14, .02); K.lathe('brass', [(.05, .1), (.03, .13), (.06, .2)], 10)
p = fm(46.5) + np.array([0, 0, .7])                                          # luz de topo
K.box('steel', *(p - np.array([0, .3, .25])), .5, .05, .6); K.cyl('lamp_white', *(p - np.array([0, .25, .2])), .16, .4, 12); K.cyl('brass', *(p + np.array([0, .15, -.2])), .19, .08, 12, r2=.08)
with K.hi():                                                                 # escada do mastro de vante
    for h in np.arange(24.4, 45.6, .34):
        q = fm(h); K.box('iron', 0, q[1], q[2] - .47, .4, .03, .03)
for f, ss0, tops in ((fm, 35.6, (36, 50, 60)), (mm, 217.6, (44, 56, 64))):
    ys = lambda s: Y(D['C'] + H.sheer(s)) + 1.2
    for sx in (-1, 1):
        for k in range(6):                                                    # ovéns, com macaco na base
            s = ss0 + 2.0 + k * 1.35; x = H.half(s, D['C']) - .1; q = np.array((sx * x, ys(s), Z(s))); e = f(tops[1] if k < 4 else tops[2]); u = (e - q) / np.linalg.norm(e - q)
            K.rod('wire', e, q + u * .9, .02, 4)
            with K.hi():
                K.tube('steel', [q - [0, .3, 0], q + u * .3, q + u * .4, q + u * .75, q + u * .9], .034, 6, rs=[.016, .016, .034, .034, .016])
        w = [np.array([sx * (H.half(ss0 + 2.0 + k * 1.35, D['C']) - .1), ys(ss0 + 2.0 + k * 1.35), Z(ss0 + 2.0 + k * 1.35)]) for k in (0, 3)]; top_ = f(tops[1])
        for t in np.linspace(.04, .93, 46):                                  # enfrechates
            K.rod('wire', w[0] + (top_ - w[0]) * t, w[1] + (top_ - w[1]) * t, .011, 3)
fy = lambda s: Y(D['B'] + H.sheer(s)) + .05
K.rod('wire', fm(62), (0, fy(1) + 1, Z(1.0)), .022, 4); K.rod('wire', fm(50), (0, fy(14), Z(14.0)), .022, 4)
K.rod('wire', mm(62), (0, fy(262), Z(262)), .022, 4); K.rod('wire', mm(46), (0, Y(bd) + 1, Z(200)), .02, 4)
a, b = fm(65.5), mm(67.5)                                                    # antena Marconi: quatro fios entre espalhadores
A2, B2 = a + (b - a) * .07, b + (a - b) * .22
for pt in (A2, B2):
    K.rod('mast', pt + np.array([-1.3, 0, 0]), pt + np.array([1.3, 0, 0]), .05, 8)
for x in (-1.15, -.4, .4, 1.15):
    pts = [A2 + (B2 - A2) * t + np.array([x, -5.2 * 4 * t * (1 - t) * .55, 0]) for t in np.linspace(0, 1, 14)]
    K.tube('wire', pts, .012, 3); K.rod('wire', pts[4], (x * .2, Y(bd) + 3.6, Z(86)), .012, 3)
    with K.hi():
        for e in (pts[0], pts[-1]):
            K.sphere('teak', *e, .05, 6, 4)
K.lathe('dark', [(.16, 0), (.16, .1), (.07, .16), (.09, .3), (.06, .4), (.08, .5), (0, 1.0)], 12, 0, Y(bd) + 2.65, Z(86))            # isolador de entrada da sala Marconi
for sx in (-1, 1):
    K.rod('wire', a, A2 + np.array([sx * 1.3, 0, 0]), .014, 3); K.rod('wire', b, B2 + np.array([sx * 1.3, 0, 0]), .014, 3)
t0 = fm(26); t1 = t0 + np.array([0, 13.2, -12.5])                            # pau de carga de vante, que embarcou o Renault de Carter
K.tube('mast', [t0 + [0, 0, -.5], t0 + (t1 - t0) * .5, t1], .16, 12, rs=[.13, .19, .1]); K.rod('wire', t1, fm(52), .02, 4); K.rod('wire', t1, t1 - [0, 9, 0], .014, 4); F.block(K, t1 - [0, 9, 0], 1.6)


# ---------------------------------------------------------------- balaustradas
def rail(pts, h=1.08, wires=3, st=1.55, hit=True, cap='teak'):
    """Balaustrada de barras horizontais ao longo de uma polilinha, com corrimão de teca."""
    P_ = np.asarray(pts, float); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P_, axis=0), axis=1))]
    if d[-1] < .3:
        return
    n = max(2, int(d[-1] / st) + 1); q = np.stack([np.interp(np.linspace(0, d[-1], n), d, P_[:, i]) for i in range(3)], 1); up = np.array([0, h, 0])
    with K.hi():                                                             # o material `rail` sai inteiro, sem LOD
        for p in q:
            K.rod('rail', p, p + up, .022, 4)
        for k in range(1, wires + (cap is None)):
            K.tube('rail', q + up * k / wires, .013, 4, caps=False)
        for p in q:
            K.lathe('white_s', [(.05, 0), (.05, .015), (.025, .03)], 6, *p)
    if cap:
        K.tube(cap, q + up, .034, 6, caps=False)
    if hit:
        solid(*[(p, r, r + up, p + up) for p, r in zip(P_, P_[1:])])


def edge(h, s0, s1, side, inset=.12, hd=None, step=1.2):
    return [(side * (H.half(s, hd or h) - inset), Y(h + (H.sheer(s) if hd is None else 0)), Z(s)) for s in np.linspace(s0, s1, max(2, int((s1 - s0) / step)))]


def cross(s, h, hw, gaps=(), sh=True, **k):
    """Balaustrada transversal com vãos [(x0, x1)] para as escadas."""
    y = Y(h) + (H.sheer(s) if sh else 0); xs = [-hw, *sorted(c for g in gaps for c in g), hw]
    for a, b in zip(xs[::2], xs[1::2]):
        rail([(x, y, Z(s)) for x in np.linspace(a, b, max(2, int((b - a) / 1.5) + 1))], **k)


both = lambda x, w=.5: ((-x - w, -x + w), (x - w, x + w))
for side in (1, -1):
    rail(edge(D['B'], .9, H.S_FC, side), wires=4); rail(edge(D['B'], H.S_POOP + .3, 268.4, side), wires=4); rail(edge(D['B'], H.S_BEND, H.S_CEND, side), wires=4)
    for a, b in ((105.3, 163.2), (203.8, 205)):                              # onde não há botes
        rail(edge(bd, a, b, side, hd=D['A']))
    for a, b in ((68.6, 79.2), (79.2, 89.5), (89.5, 100.3), (168.3, 178.5), (178.5, 188.6), (188.6, 198.7)):
        rail(edge(bd, a + 4.6, b - 4.6, side, hd=D['A']), st=.8)
    rail(edge(D['A'], 206, 211, side), h=.4, wires=1, hit=False)
cross(39.7, D['B'], 12.0, both(9.6)); cross(236.8, D['B'], 12.9, both(10.6)); cross(210.9, D['A'], 13.8, both(11.7), sh=False); cross(220.35, D['B'], 13.7, both(11.2)); cross(204.9, bd, 13.7, both(6.6), sh=False)
for (s0, s1, hw, h) in ((80.2, 93.4, 6, bd + 2.65), (106, 120.8, 7, bd + 2.8), (122, 141, 8.2, bd + 1.1), (142.8, 153.4, 5.1, bd + 2.8)):
    for sx in (-1, 1):
        rail([(sx * hw, Y(h), Z(s0)), (sx * hw, Y(h), Z(s1))], h=.95, wires=2, st=1.8, cap=None, hit=False)

# ---------------------------------------------------------------- escadas externas
def flight(name, x, sa, ha, sb, hb, w=.95, both_=True, sha=True, shb=True, classe=0):
    for sx in ((-1, 1) if both_ else (1,)):
        a = (sx * x, Y(ha) + (H.sheer(sa) if sha else 0) + .04, Z(sa)); b = (sx * x, Y(hb) + (H.sheer(sb) if shb else 0) + .06, Z(sb))
        solid(*F.stair(K, a, b, w)); mark('escada', name, *a, to=[round(float(v), 2) for v in b], classe=classe)


flight('Escada do castelo de proa', 9.6, 43.0, D['C'], 39.9, D['B'])
flight('Escada do poço de proa', 9.0, 51.3, D['C'], 54.0, D['B'], shb=False)
flight('Escada do Convés dos Botes', 10.9, 66.6, D['A'], 63.5, D['boat'], sha=False, shb=False, classe=1)
flight('Escada da 2ª classe', 6.6, 208.2, D['A'], 204.95, D['boat'], sha=False, shb=False, classe=2)
flight('Escada da 2ª classe, Convés B', 11.7, 214.1, D['B'], 210.95, D['A'], shb=False, classe=2)
flight('Escada do poço de ré', 11.2, 223.5, D['C'], 220.4, D['B'], classe=3)
flight('Escada do tombadilho', 10.6, 233.8, D['C'], 236.8, D['B'], classe=3)
for sx in (-1, 1):                                                           # braçola e guarda do vão no Convés dos Botes
    rail([(sx * 10.35, Y(bd) + .05, Z(63.6)), (sx * 10.35, Y(bd) + .05, Z(66.6)), (sx * 11.45, Y(bd) + .05, Z(66.6)), (sx * 11.45, Y(bd) + .05, Z(63.6))], st=.8)
    F.ladder(K, (sx * 6.1, Y(D['B']) + .1, Z(56.75)), (sx * 6.1, Y(D['A']) + 1.2, Z(56.75))); mark('escada', 'Escada de marinheiro para o Convés A', sx * 6.1, Y(D['B']) + .05, Z(56.2), to=[sx * 6.1, round(Y(D['A']) + .05, 2), round(Z(59.2), 2)], classe=0)

# ---------------------------------------------------------------- ventilação
def on(x, h, s, fn, *a, ry=0, sh=False, box=None, **k):
    y = Y(h) + (H.sheer(s) if sh else 0) + .04
    with K.at(T(x, y, Z(s)), R('y', ry)):
        fn(K, *a, **k)
    if box:
        colbox(x, y, Z(s), *box)


rr = random.Random(7); PI = math.pi
for (s, hw, h) in ((82.6, 4.6, bd + 2.6), (91.5, 4.4, bd + 2.6), (107.2, 5.4, bd + 2.75), (117.6, 5.4, bd + 2.75), (144, 4.2, bd + 2.75), (152.6, 4.2, bd + 2.75), (177.4, 4.5, bd + 2.45), (187.6, 4.5, bd + 2.45)):
    for sx in (-1, 1):
        on(sx * hw, h, s, F.cowl, .36 + rr.random() * .14, 1.8 + rr.random() * .7, ry=0 if rr.random() < .6 else PI)
for (s, x, h, k, ry) in ((85.4, 4.3, bd + 2.6, 1.15, 0), (108.9, 4.6, bd + 2.75, 1.3, PI), (115.4, 4.4, bd + 2.75, 1.2, 0), (146.2, 3.6, bd + 2.75, 1.25, 0), (150.8, 3.7, bd + 2.75, 1.2, PI), (178.9, 4.2, bd + 2.45, 1.15, 0), (124.4, 6.6, bd + 1.05, 1.2, 0), (138.4, 6.6, bd + 1.05, 1.2, PI)):
    for sx in (-1, 1):
        on(sx * x, h, s, F.sirocco, k, ry=ry + (PI if sx < 0 else 0))
for (s, x, h, w, d, hh) in ((88.4, 4.5, bd + 2.6, 1.1, 1.3, 1.0), (112.6, 5.2, bd + 2.75, 1.0, 1.6, 1.1), (127.6, 6.5, bd + 1.05, 1.3, 1.6, 1.1), (135, 6.5, bd + 1.05, 1.3, 1.6, 1.1), (156.6, 2.4, bd, 1.6, 1.6, 2.1), (191, 5.8, bd + 1.05, 1.1, 1.4, 1.0), (196.4, 5.6, bd + 1.05, 1.1, 1.4, 1.0)):
    for sx in (-1, 1):
        on(sx * x, h, s, F.trunk, w, d, hh, box=(w, hh, d) if h == bd else None)
for (s, x, h) in ((84, 2.2, bd + 2.6), (90, 2.3, bd + 2.6), (119.4, 3, bd + 2.75), (129, 4.5, bd + 1.05), (133, 4.5, bd + 1.05), (143.6, 2.2, bd + 2.75), (185.4, 3, bd + 2.45), (194.2, 5.9, bd + 1.05)):
    for sx in (-1, 1):
        on(sx * x, h, s, F.mushroom, .22 + rr.random() * .06, .6 + rr.random() * .2)
for s in (4.6, 9.4, 14.4, 33.6, 38.4, 243.4, 249.8, 253.6, 262.4):
    for sx in (-1, 1):
        on(sx * (H.half(s, 23.2) - 1.5 if s > 6 else 1.2), D['B'], s, F.gooseneck, .08, 1.0, sh=True, ry=PI / 2 * sx)
for (s, x, r, h) in ((29, 3.9, .34, 2.0), (33.4, 3.9, .34, 2.0), (244.6, 4.4, .34, 1.9), (252, 4.6, .32, 1.8), (43, 4.6, .4, 2.4), (229.8, 4.6, .4, 2.4)):
    for sx in (-1, 1):
        on(sx * x, D['C'] if 40 < s < 54 or 221 < s < 236 else D['B'], s, F.cowl, r, h, sh=True, box=(.8, 1.6, .8))
# claraboias
for (s, x, h, w, d, n) in ((84.2, 0, bd + 2.6, 2.0, 3.0, 3), (90.4, 0, bd + 2.6, 1.8, 3.2, 3), (113, 0, bd + 2.75, 0, 0, 0), (118.4, 0, bd + 2.75, 2.2, 3.4, 4), (125.5, 0, bd + 1.05, 3.2, 3.4, 4), (134.8, 0, bd + 1.05, 3.2, 3.4, 4), (172.2, 0, bd + 1.55, 5.4, 4.6, 6), (190.5, 0, bd + 1.05, 2.6, 2.6, 3)):
    if n and not any(abs(s - f) < 4.4 + d / 2 for f in H.FUNNELS):
        on(x, h, s, F.skylight, w, d, .5, n)

# ---------------------------------------------------------------- castelo de proa: âncoras, molinetes e amarras
for sx in (-1, 1):
    s, h = 10.8, 18.35 + H.sheer(10.8); n = H.normal(s, h, sx); u = np.cross([0, 1, 0], n); u /= np.linalg.norm(u); v = np.cross(n, u); M = np.eye(4); M[:3, 0], M[:3, 1], M[:3, 2], M[:3, 3] = u, v, n, H.P(s, h, sx)
    with K.at(M):                                                            # escovém com gola fundida e âncora lateral de 7,9 t
        with K.at(R('x', PI / 2)):
            K.lathe('iron', [(.98, -.05), (.96, .1), (.82, .16), (.68, .08), (.62, -.2), (.6, -.9)], 26); K.lathe('dark', [(.62, -.6), (0, -.6)], 16)
        with K.at(T(0, -.62, .22), S(1.02)):
            F.hall_anchor(K, 1.0, False); K.box('iron', 0, .75, -.12, .36, 1.3, .32, .06)
    mark('ancora', 'Âncora lateral, 7,9 t', *H.P(s, h, sx, .4))
    p0 = (sx * 1.75, fy(20.2) + .28, Z(18.9)); p1 = (sx * 2.7, fy(13.4) + .12, Z(13.4))
    F.chain(K, [p0, (sx * 2.0, fy(17.6) + .12, Z(17.6)), p1])
    with K.at(T(sx * 2.75, fy(13.0), Z(12.9))):                               # boca do escovém no convés
        K.lathe('iron', [(.72, 0), (.72, .16), (.56, .24), (.44, .1), (.42, -.3)], 22, ez=1.3); K.lathe('dark', [(.44, .02), (0, .02)], 16, ez=1.3)
    with K.at(T(sx * 2.35, fy(16.2), Z(16.2)), R('y', sx * .17)):             # mordedouro da amarra
        K.box('iron', 0, .06, 0, .8, .12, 1.0, .02); K.box('iron', -.32, .3, 0, .14, .42, .8, .03); K.box('iron', .32, .3, 0, .14, .42, .8, .03); K.tube('steel', [(-.42, .52, .2), (.42, .52, .2)], .05, 8); K.tube('iron', [(.42, .5, .2), (.7, .8, .2)], .03, 6)
    on(sx * 1.75, D['B'], 20.2, F.cable_holder, sh=True, box=(2, 1.1, 2)); on(sx * 4.3, D['B'], 19.4, F.capstan, 1.15, sh=True, box=(1.2, 1.4, 1.2)); on(sx * 5.4, D['B'], 23.0, F.capstan, .95, sh=True, box=(1, 1.2, 1))
    mark('molinete', 'Molinete da amarra', sx * 1.75, fy(20.2) + .8, Z(20.2)); mark('cabrestante', 'Cabrestante de proa', sx * 4.3, fy(19.4) + 1, Z(19.4))
    for s in (5.4, 15.2, 25.0, 36.4):
        on(sx * (H.half(s, 23.2) - 1.05), D['B'], s, F.bollard, 1.0, sh=True, ry=sx * .22 if s < 20 else 0, box=(.6, .75, 1.6))
    for s in (3.2, 8.4, 17.8, 28.4):
        x, z = H.half(s, 23.2) - .32, Z(s); on(sx * x, D['B'], s, F.fairlead, 2 if s > 5 else 1, sh=True, ry=sx * math.atan2(H.half(s + 1, 23.2) - H.half(s - 1, 23.2), 2) * -1)
# poço da âncora central e guindaste de 15 t
yb = fy(6.6)
K.box('dark', 0, yb + .03, Z(5.6), 1.5, .03, 3.6); K.rings('white_s', [[(x, yb + y, Z(5.6) + z) for x, z in ((-.85, -1.95), (.85, -1.95), (.85, 1.95), (-.85, 1.95))] for y in (0, .3)]); K.rings('white_s', [[(x, yb + y, Z(5.6) + z) for x, z in ((-.76, -1.85), (.76, -1.85), (.76, 1.85), (-.76, 1.85))] for y in (.3, 0)])
with K.at(T(0, yb + .36, Z(6.4)), R('x', PI / 2), R('z', PI / 2 * 0), S(1.24)):
    F.hall_anchor(K)
on(0, D['B'], 9.4, F.anchor_crane, 5.4, 3.4, sh=True, box=(.9, 3.3, 1.2)); mark('ancora', 'Âncora central, 15,7 t', 0, yb + .8, Z(5.6)); mark('guindaste', 'Turco da âncora central', 0, yb + 1.5, Z(9.4))
for lv, n in ((0, 12), (1, 3)):                                              # quebra-mar em V com escoras
    with K.level(lv):
        for sx in (-1, 1):
            g = [[(sx * 8.8 * t, fy(24.4 + 3.4 * t) + y, Z(24.4 + 3.4 * t)) for y in (0, 1.0 - .2 * t)] for t in np.linspace(0, 1, n + 1)]; K.grid('white', g, flip=sx > 0); K.grid('white', [[q + np.array([0, 0, -.03]) for q in r] for r in np.array(g)], flip=sx < 0)
            K.tube('white_s', [r[1] for r in g], .05, 6)
            if lv == 0:
                for t in np.linspace(.08, .95, 8):
                    q = np.array((sx * 8.8 * t, fy(24.4 + 3.4 * t), Z(24.4 + 3.4 * t))); K.poly('white_s', [q, q + [0, .85, 0], q + [0, 0, -.7]]); K.poly('white_s', [q, q + [0, 0, -.7], q + [0, .85, 0]])
for sx in (-1, 1):
    solid([(0, fy(24.4), Z(24.4)), (sx * 8.8, fy(27.8), Z(27.8)), (sx * 8.8, fy(27.8) + 1, Z(27.8)), (0, fy(24.4) + 1, Z(24.4))])
K.box('white', 0, fy(37.4) + 1.1, Z(37.6), 2.6, 2.2, 1.9, .03); K.box('roof', 0, fy(37.4) + 2.24, Z(37.6), 2.8, .08, 2.1); colbox(0, fy(37.4), Z(37.6), 2.6, 2.2, 1.9)   # gaiuta da escada da tripulação
put_door(0, fy(38.6), Z(38.58), PI, 'Descida para o alojamento da tripulação', classe=0)
with K.at(T(0, fy(34.4) + 1.75, Z(34.55))):                                  # sino de proa, no mastro
    F.bell(K, .24)
K.rod('iron', (0, fy(34.4) + 1.75, Z(34.5)), fm(26.7), .035, 6); mark('sino', 'Sino do castelo de proa', 0, fy(34.4) + 1.4, Z(34.55))
for s, h, z1 in ((.9, 5.4, .2), (268.2, 6.6, 270.6)):                          # paus de bandeira
    K.tube('white_s', [(0, fy(s), Z(s)), (0, fy(s) + h, Z(z1))], .055, 8, rs=[.065, .04]); K.sphere('brass', 0, fy(s) + h, Z(z1), .09, 10, 8)

# ---------------------------------------------------------------- carga
for i, (s, w, d, h) in enumerate(((31.0, 4.0, 3.4, D['B']), (45.6, 6.4, 5.0, D['C']), (50.4, 5.4, 2.4, D['C']), (226.6, 5.6, 4.6, D['C']), (232.6, 5.2, 3.4, D['C']), (241.6, 4.4, 3.4, D['B']))):
    on(0, h, s, F.hatch, w, d, sh=True, box=(w, .84, d)); mark('escotilha', f'Escotilha {i + 1}', 0, Y(h + H.sheer(s)) + .9, Z(s))
for i, (x, h, s, a, jib, sh) in enumerate(((9.6, D['C'], 48.2, .06, 7.6, True), (10.9, D['A'], 207.0, PI - .1, 7.2, False), (10.7, D['B'], 217.2, PI - .12, 7.2, True), (9.2, D['B'], 239.6, .16, 7.0, True))):
    for sx in (-1, 1):
        if i == 0:                                                           # no poço de proa a lança descansa para ré
            a = PI
        on(sx * x, h, s, F.crane, jib, .3, ry=sx * a if a < 3 else PI - sx * (PI - a), sh=sh, box=(1.5, 3, 1.6)); mark('guindaste', 'Guindaste elétrico de carga', sx * x, Y(h) + 1.8, Z(s))
for sx in (-1, 1):
    on(sx * 3.4, D['C'], 41.9, F.winch, sh=True, box=(2.2, 1.2, 1.9))

# ---------------------------------------------------------------- popa: ponte de atracação e tombadilho
sb = 257.0; yb = fy(sb) + 2.7
for x in np.linspace(-8.6, 8.6, 7):
    for dz in (-.95, .95):
        K.tube('white_s', [(x, fy(sb), Z(sb) + dz), (x, yb - .05, Z(sb) + dz)], .055, 8)
    with K.hi():
        K.rod('white_s', (x, fy(sb) + .1, Z(sb) - .95), (x, yb - .1, Z(sb) + .95), .014, 5); K.box('white_s', x, yb - .12, Z(sb), .08, .14, 2.2)
K.box('deck', 0, yb - .05, Z(sb), 18.4, .1, 2.3); K.box('white', 0, yb - .115, Z(sb), 18.4, .03, 2.3); a, c = 9.2, 1.15; solid([(-a, yb, Z(sb) - c), (a, yb, Z(sb) - c), (a, yb, Z(sb) + c), (-a, yb, Z(sb) + c)])
rail([(-7.6, yb, Z(sb) + 1.08), (9.1, yb, Z(sb) + 1.08), (9.1, yb, Z(sb) - 1.08), (-9.1, yb, Z(sb) - 1.08), (-9.1, yb, Z(sb) + 1.08), (-8.7, yb, Z(sb) + 1.08)], wires=3)
solid(*F.stair(K, (-8.15, fy(254) + .03, Z(253.0)), (-8.15, yb, Z(255.9)), .8)); mark('escada', 'Escada da ponte de atracação', -8.15, fy(254), Z(253), to=[-8.15, round(yb, 2), round(Z(256.8), 2)], classe=0)
for x, n in ((-2.4, 'Telégrafo de máquinas, popa'), (2.4, 'Telégrafo de atracação, popa')):
    with K.at(T(x, yb, Z(sb))):
        F.telegraph(K)
    colbox(x, yb, Z(sb), .4, 1.2, .4); mark('telegrafo', n, x, yb + 1.1, Z(sb))
with K.at(T(0, yb, Z(sb) - .3)):
    F.wheel(K)
with K.at(T(0, yb, Z(sb) + .65)):
    F.binnacle(K)
K.box('white_s', 4.4, yb + .55, Z(sb) + .7, .5, 1.1, .4, .03); K.lathe('brass', [(.07, 0), (.05, .1), (.09, .24)], 12, 4.4, yb + 1.1, Z(sb) + .7)          # telefone para o passadiço
mark('timao', 'Timão de emergência da popa', 0, yb + 1, Z(sb) - .1); mark('telefone', 'Telefone da ponte de popa', 4.4, yb + 1.2, Z(sb) + .7)
for sx in (-1, 1):
    on(sx * 5.2, D['B'], 247.0, F.capstan, .95, sh=True, box=(1, 1.2, 1)); on(sx * 3.4, D['B'], 260.6, F.capstan, .95, sh=True, box=(1, 1.2, 1)); mark('cabrestante', 'Cabrestante de popa', sx * 5.2, fy(247) + 1, Z(247))
    for s in (242.4, 251.6, 259.6, 264.6):
        on(sx * (H.half(s, 23.2) - 1.05), D['B'], s, F.bollard, 1.0, sh=True, box=(.6, .75, 1.6))
    for s in (246.6, 255.4, 262.4):
        on(sx * (H.half(s, 23.2) - .32), D['B'], s, F.fairlead, 2, sh=True)
K.box('white', 0, fy(250) + .55, Z(250.2), 2.6, 1.1, 2.2, .03); K.box('teak', 0, fy(250) + 1.12, Z(250.2), 2.8, .06, 2.4, .01); colbox(0, fy(250), Z(250.2), 2.6, 1.1, 2.2)       # gaiuta do servomotor do leme

# ---------------------------------------------------------------- plataforma da bússola
zc = Z(130); y0 = Y(bd) + 1.1; y1 = Y(bd) + 4.6
for x in (-1.1, 1.1):
    for z in (-1.1, 1.1):
        K.rod('white_s', (x * 1.5, y0, zc + z * 1.5), (x, y1 - .1, zc + z), .06, 8)
for q in ((-1, -1, 1, -1), (1, -1, 1, 1), (1, 1, -1, 1), (-1, 1, -1, -1)):
    K.rod('white_s', (q[0] * 1.6, y0 + .3, zc + q[1] * 1.6), (q[2] * 1.15, y1 - .3, zc + q[3] * 1.15), .02, 5)
K.box('teak', 0, y1 - .05, zc, 2.7, .1, 2.7, .02); a = 1.35; solid([(-a, y1, zc - a), (a, y1, zc - a), (a, y1, zc + a), (-a, y1, zc + a)])
rail([(-.35, y1, zc - 1.27), (-1.27, y1, zc - 1.27), (-1.27, y1, zc + 1.27), (1.27, y1, zc + 1.27), (1.27, y1, zc - 1.27), (.35, y1, zc - 1.27)], .95, 3, .85, cap='brass')
F.ladder(K, (0, y0, zc - 1.75), (0, y1 + .3, zc - 1.42)); mark('escada', 'Escada da plataforma da bússola', 0, y0, zc - 2.1, to=[0, round(y1, 2), round(zc - .9, 2)], classe=0)
with K.at(T(0, y1, zc)):
    F.binnacle(K, 1.15)
mark('bitacula', 'Bússola padrão', 0, y1 + 1.2, zc)

# ---------------------------------------------------------------- passeio: bancos, espreguiçadeiras, boias, armários
def bench(x, y, s, ry):
    with K.at(T(x, y, Z(s)), R('y', ry)):
        F.bench(K)
    colbox(x, y, Z(s), .5 if abs(math.sin(ry)) > .7 else 1.8, .45, 1.8 if abs(math.sin(ry)) > .7 else .5); mark('banco', 'Banco de convés', x, y + .45, Z(s), ry=round(ry, 3))


for s in np.arange(109.6, 158, 6.6):
    for sx in (-1, 1):
        hw = 7.1 if s < 121 else 8.3 if s < 141.5 else 5.2 if s < 153.6 else 4.0
        bench(sx * (hw + .5), Y(bd) + .06, s, sx * PI / 2)
for s in (178.6, 182.0):
    for sx in (-1, 1):
        bench(sx * 5.95, Y(bd) + .06, s, sx * PI / 2)
for s in (243.8, 246.4, 249.0, 251.6):
    for sx in (-1, 1):
        bench(sx * 7.6, fy(s), s, sx * PI / 2)
for s in (216.0, 218.4):
    for sx in (-1, 1):
        bench(sx * 6, fy(s), s, PI)
for s0, s1 in ((70, 92), (108, 119), (143, 160), (166, 184)):                  # espreguiçadeiras do Convés A, de costas para a casaria
    for s in np.arange(s0, s1, 1.05):
        for sx in (-1, 1):
            if rr.random() < .22:
                continue
            with K.at(T(sx * 9.95, Y(D['A']) + .05, Z(s)), R('y', sx * PI / 2 + (rr.random() - .5) * .16)):
                F.deckchair(K)
        if int(s) % 4 == 0:
            mark('espreguicadeira', 'Espreguiçadeira do passeio', 9.95, Y(D['A']) + .4, Z(s), ry=1.571); mark('espreguicadeira', 'Espreguiçadeira do passeio', -9.95, Y(D['A']) + .4, Z(s), ry=-1.571)
for side in (1, -1):
    for s, x, h in ((67.8, 6.14, bd), (92.2, 6.14, bd), (119.6, 7.14, bd), (152.4, 5.24, bd), (167, 5.24, bd), (185, 5.44, bd), (213, 9.84, D['B'])):
        with K.at(T(side * (x + .07), Y(h) + 1.55 + (H.sheer(s) if h < bd else 0), Z(s)), R('y', side * PI / 2)):
            F.lifebuoy(K)
    for s, x, h in ((71.6, 6.1, bd), (84.2, 6.1, bd), (103.6, 6.6, bd), (164.6, 5.2, bd), (180.4, 5.4, bd)):
        with K.at(T(side * (x + .42), Y(h) + .05, Z(s)), R('y', side * PI / 2)):
            F.locker(K)
        colbox(side * (x + .42), Y(h), Z(s), .6, .8, 1.4); mark('armario', 'Armário de coletes e cobertores', side * (x + .42), Y(h) + .8, Z(s))
    for s, x in ((74.4, 6.1), (117.8, 7.1), (147.6, 5.2), (183.8, 5.4)):        # hidrantes
        with K.at(T(side * x, Y(bd) + .05, Z(s)), R('y', side * PI / 2)):
            K.tube('red', [(0, 0, .12), (0, .75, .12)], .045, 8); K.box('brass', 0, .8, .14, .12, .14, .14, .02); K.tube('brass', [(0, .8, .2), (0, .78, .34)], .035, 8); K.tube('red', [(math.cos(a) * .09, .95, .14 + math.sin(a) * .09) for a in np.linspace(0, TAU, 11)[:-1]], .012, 5, close=True)
    with K.hi():
        for s in np.arange(60, 204, 7.4):                                    # embornais e trincanizes
            K.box('dark', side * (H.half(s, D['A']) - .1), Y(bd) + .06, Z(s), .1, .02, .5)

# ---------------------------------------------------------------- hélices, leme e linhas de eixo
def prop(x, h, s, r, blades, hand=1, hub=.56):
    """Hélice de bronze: cubo com capa e pás aparafusadas, com passo e espessura."""
    y = Y(h)
    with K.at(T(x, y, Z(s)), R('x', -PI / 2)):
        K.lathe('bronze', [(0.02, -1.35), (.2, -1.2), (.34, -.9), (hub * .9, -.45), (hub, .1), (hub * .95, .8)], 24)
    for b in range(blades):
        with K.at(T(x, y, Z(s)), R('z', TAU * b / blades)):
            for lv, nr, nu in ((0, 14, 8), (1, 6, 3)):
                with K.level(lv):
                    fr, bk = [], []
                    for i in range(nr + 1):
                        t = i / nr; rad = hub * .7 + (r - hub * .7) * t; w = r * .36 * math.sin(PI * min(1, .13 + .85 * t ** .82)) ** .62 + .02; tw = hand * math.radians(60 - 38 * t); th = .13 * (1 - t) + .018
                        f_, b_ = [], []
                        for u in np.linspace(-1, 1, nu + 1):
                            c = u * w; e = th * max(0, 1 - u * u) ** .5; q = np.array((c * math.cos(tw), rad - .07 * r * u * u * t, c * math.sin(tw) - .16 * t * r * .5)); n = np.array((-math.sin(tw), 0, math.cos(tw)))
                            f_.append(q + n * e); b_.append(q - n * e)
                        fr.append(f_); bk.append(b_)
                    K.grid('bronze', fr); K.grid('bronze', bk, flip=True)
            with K.hi():
                for a in np.linspace(0, TAU, 9)[:-1]:
                    K.sphere('bronze', math.cos(a) * .27, hub * .95, math.sin(a) * .27, .045, 6, 4)


for sx in (-1, 1):
    prop(sx * 5.9, 4.9, 252.0, 3.58, 3, sx, .62)
    pts = [(sx * (4.0 + 1.9 * t), Y(4.9), Z(222 + 28.6 * t)) for t in np.linspace(0, 1, 12)]
    K.tube('hull_red', pts, 1, 20, rs=[.3 + .75 * math.sin(min(1, t * 1.6) * PI / 2) * (1 - .45 * t ** 3) for t in np.linspace(0, 1, 12)])
    K.grid('hull_red', [[(sx * .3, Y(5.6), Z(s)), (sx * 5.7, Y(5.1), Z(s + 1.5))] for s in (241, 245, 249)]); K.grid('hull_red', [[(sx * .3, Y(4.9), Z(s)), (sx * 5.7, Y(4.7), Z(s + 1.5))] for s in (241, 245, 249)], flip=True)
prop(0, 4.9, 257.6, 2.59, 3, 1, .5)
ah = [WL * j / 20 for j in range(21) if 1.3 < WL * j / 20 < 8.5]; q = lambda s, h, sd: H.P(s, h, sd)                # fecha o vão: face de vante, soleira e arco
K.grid('hull_red', [[q(AP, h, sd) for sd in (-1, 1)] for h in ah]); K.grid('hull_red', [[q(AP, h, sd) for sd in (-1, 1)] for h in ah], flip=True)
for h, h2 in ((ah[0], ah[0] - WL / 20), (ah[-1], ah[-1] + WL / 20)):
    g = [q(AP, h, -1), q(AP, h, 1), q(259.5, h2, 1), q(259.5, h2, -1)]; K.quad('hull_red', *g); K.quad('hull_red', *g[::-1])
with K.at(T(0, Y(4.9), Z(255.9)), R('x', -PI / 2)):
    K.lathe('hull_red', [(.95, .5), (.8, 0), (.55, -.45), (.3, -.6)], 20)
K.box('hull_red', 0, Y(8.7), Z(259.72), .42, 17.2, .5, .03)
rud = [(260.02, .6), (262.2, .9), (264.4, 3.2), (265.4, 7), (265.0, 10.5), (262.6, 14.2), (261.6, 17.4), (260.02, 17.4)]                    # leme: perfil da prancha de 1911
for x, fl in ((.2, False), (-.2, True)):
    pts = [(x, Y(h), Z(s)) for s, h in rud]; K.poly('hull_red', pts if fl else pts[::-1])
K.rings('hull_red', [[(.2, Y(h), Z(s)) for s, h in rud], [(-.2, Y(h), Z(s)) for s, h in rud]])
for h in (2.2, 4.8, 7.4, 10, 12.6, 15.2):                                    # governaduras
    K.tube('hull_red', [(0, Y(h) - .3, Z(260.0)), (0, Y(h) + .3, Z(260.0))], .34, 12)
    with K.hi():
        for x in (-.24, .24):
            K.box('hull_red', x, Y(h), Z(261.6), .06, .28, 3.0)

# ---------------------------------------------------------------- interior visível na fratura (s 122–162)
FR0 = len(K.prims)
a, b = 122, 162; HD = [('boat', 'A'), ('A', 'B'), ('B', 'C'), ('C', 'D'), ('D', 'E'), ('E', 'F'), ('F', 'G'), ('G', 'tank')]
for h in ('A', 'B', 'C', 'D', 'E', 'F', 'G', 'tank'):
    P_ = [[(-(H.half(s, D[h]) - .15), Y(D[h]), Z(s)), (H.half(s, D[h]) - .15, Y(D[h]), Z(s))] for s in np.linspace(a, b, 14)]
    if h in ('F', 'G'):                                                      # praça de caldeiras e de máquinas: vão central aberto
        for sx in (-1, 1):
            K.grid('inner_floor', [[(sx * 11.2, *q[0][1:]), (sx * abs(q[0][0]), *q[0][1:])] for q in P_]); K.grid('inner', [[(sx * 11.2, q[0][1] - .16, q[0][2]), (sx * abs(q[0][0]), q[0][1] - .16, q[0][2])] for q in P_], flip=True)
        continue
    K.grid('inner_floor', P_); K.grid('inner', np.array(P_) - np.array([0, .16, 0]), flip=True)
    with K.hi():                                                            # vaus, longarinas e tubulação sob cada convés
        for s in np.arange(127, 156, 1.83):
            x = H.half(s, D[h]) - .3; K.box('grey', 0, Y(D[h]) - .29, Z(s), 2 * x, .24, .1)
        for x, r, m in ((-7.6, .09, 'copper'), (-7.2, .05, 'grey'), (3.1, .07, 'rust'), (3.4, .05, 'copper'), (8.2, .12, 'white_s'), (-2.4, .04, 'dark')):
            K.tube(m, [(x, Y(D[h]) - .5, Z(s)) for s in (a + 1, 141, b - 1)], r, 7)
for i, (up_, lo_) in enumerate(HD[1:6]):                                      # camarotes: divisórias, portas, beliches e lavatórios
    yf, yc = Y(D[lo_]), Y(D[up_]) - .16; m = ('panel', 'cabin', 'cabin', 'white_s', 'white_s')[i]
    for x in (-9.2, -4.4, 4.4, 9.2):
        for d in (0, .06):
            K.grid(m, [[(x + d, yf, Z(s)), (x + d, yc, Z(s))] for s in np.arange(123, 162, 6)], flip=d > 0)
    for s in np.arange(127, 156, 3.05):
        for x0, x1 in ((-13.6, -9.2), (-9.2, -4.4), (4.4, 9.2), (9.2, 13.6)):
            for d in (0, .06):
                K.quad(m, *[(x, y, Z(s + d)) for x, y in (((x0, yf), (x1, yf), (x1, yc), (x0, yc)) if d else ((x1, yf), (x0, yf), (x0, yc), (x1, yc)))])
            with K.hi():
                xa = x0 + .5 if x0 < 0 else x1 - .5
                for y in (.4, 1.35):
                    K.box('teak', xa, yf + y, Z(s + 1.5), .8, .1, 1.9, .02); K.box('canvas', xa, yf + y + .11, Z(s + 1.5), .74, .13, 1.84, .04)
                    K.box('blue' if i > 1 else 'red', xa, yf + y + .19, Z(s + 1.7), .77, .05, 1.3, .02)
                K.box('white_s', x1 - .4 if x0 < 0 else x0 + .4, yf + .8, Z(s + .4), .5, .1, .4, .03); K.box('door', x1 - .06 if x0 < 0 else x0 + .06, yf + 1, Z(s + 2.2), .05, 1.95, .75)
for s in (124, 160):                                                         # anteparas estanques
    for d, f in ((0, False), (.1, True)):
        K.grid('inner', [[(-(H.half(s, h) - .2), Y(h), Z(s + d)), (H.half(s, h) - .2, Y(h), Z(s + d))] for h in (1.6, 9, 17, 26)], flip=f)
for x in (-8.6, -2.9, 2.9, 8.6):                                               # caldeiras Scotch da praça 1, com frentes de fornalha
    with K.at(T(x, Y(4.9), Z(131.5)), R('x', PI / 2)):
        K.lathe('iron', [(0, -3), (2.35, -3), (2.4, -2.9), (2.4, 2.9), (2.35, 3), (0, 3)], 30)
        with K.hi():
            for q in (-2, -.7, .7, 2):
                K.lathe('steel', [(2.4, q - .06), (2.44, q - .05), (2.44, q + .05), (2.4, q + .06)], 30)
            for u, w in ((-1.3, -.5), (0, -1.1), (1.3, -.5)):
                for e in (-3.02, 3.02):
                    K.lathe('dark', [(.5, e - .04), (.52, e + .04)], 16, u, 0, w, caps=True)
    K.tube('iron', [(x, Y(7.2), Z(131.5)), (x * .6, Y(10.4), Z(131.5)), (0, Y(13.6), Z(131.5))], .8, 14)
for sx in (-1, 1):                                                           # máquinas alternativas: colunas, cilindros, virabrequim
    x = sx * 5.6
    for j, (s, r) in enumerate(((146.6, 1.25), (150.4, 1.35), (154.4, 1.75), (158.6, 1.75))):
        K.lathe('green', [(0, 0), (r + .12, 0), (r + .12, .2), (r, .25), (r, 2.2), (r + .12, 2.25), (r + .12, 2.45), (0, 2.5)], 24, x, Y(9.4), Z(s))
        for dx in (-1.5, 1.5):
            K.tube('green', [(x + dx * 1.25, Y(2.2), Z(s)), (x + dx, Y(5.6), Z(s)), (x + dx * .8, Y(9.4), Z(s))], .34, 8, rs=[.5, .34, .4])
        K.rod('steel', (x, Y(9.4), Z(s)), (x, Y(6.4), Z(s)), .16, 10); K.tube('steel', [(x, Y(6.4), Z(s)), (x + .8 * math.cos(j * 1.9), Y(3.2) + .8 * math.sin(j * 1.9), Z(s))], .2, 8); K.box('steel', x, Y(3.2), Z(s), .7, 1.9, .5, .05)
    K.tube('steel', [(x, Y(3.2), Z(144.6)), (x, Y(3.2), Z(161))], .34, 12)
    K.tube('white_s', [(x, Y(12.2), Z(145)), (x, Y(12.2), Z(160))], .3, 10); K.tube('copper', [(sx * 2.2, Y(12.8), Z(126)), (sx * 2.2, Y(12.8), Z(158))], .26, 10)
    with K.hi():                                                             # passadiços de grade
        for h in (6.2, 9.2):
            K.box('grey', x + sx * 2.7, Y(h), Z(152.5), .8, .04, 16); K.rod('steel', (x + sx * 2.35, Y(h) + 1, Z(145)), (x + sx * 2.35, Y(h) + 1, Z(160)), .02, 5)
        for j in range(26):                                                  # carvão nas carvoeiras
            K.sphere('coal', sx * (11.4 + rr.random() * 1.6), Y(2.2 + rr.random() * 2.2), Z(126 + rr.random() * 12), .3 + rr.random() * .5, 6, 4)
FR1 = len(K.prims)

# ---------------------------------------------------------------- luminárias de convés
for sx in (-1, 1):
    for s in np.arange(62, 210, 4.6):
        if s < 204.5:
            lamp(sx * 11.7, Y(bd) - .28, Z(s))
    for s in np.arange(200, 210, 4):
        lamp(sx * 11.7, Y(D['A']) - .28, Z(s))
    for (s0, s1, hw) in ((64.6, 93.6, 6.1), (93.6, 105.8, 6.6), (107, 121, 7.1), (143, 153.5, 5.2), (160, 168, 5.2), (177, 188, 5.4)):
        for s in np.arange(s0 + 2.0, s1, 6.4):
            lamp(sx * (hw + .02), Y(bd) + 2.2, Z(s), (sx, 0))
    for s, h, d in ((39.8, 22.7, -1), (54.05, 22.8, 1), (220.55, 22.8, -1), (236.6, 22.7, 1)):
        for x in (6.2, 1.6):
            z = Z(s) + d * .06 if s != 54.05 else front_fn(D['B'], H.S_WELL, bulge=.9)[0](sx * x)[0][1] + .04
            lamp(sx * x, Y(h + H.sheer(s)) - .2, z, (0, d))
    lamp(sx * 4, fy(257) + 2.52, Z(257)); lamp(sx * 3, Y(bd) + 2.5, Z(60.4))

# ---------------------------------------------------------------- protótipos: botes e turcos
for n_, fn_ in (('boat', lambda k: F.boat(k, 9.14, 2.77, 1.22)), ('cutter', lambda k: F.boat(k, 7.68, 2.18, .96, strakes=8)), ('collapsible', lambda k: F.boat(k, 8.36, 2.44, .55, 'canvas', 4, canvas=True)), ('davit_base', F.davit_base), ('davit_arm', F.davit_arm)):
    k_ = FKit(); fn_(k_); K.protos[n_] = (k_, None)
for n, st in H.BOATS.items():                                                # turcos e botes na lista de lugares
    for side in (1, -1):
        x = side * (H.half(st, D['A']) - .75); num = n if side < 0 else n + 1
        mark('bote', f'Bote {num}', side * (H.half(st, D['A']) - 1.7), Y(bd) + .75, Z(st), n=num)
        for dz in (-3.9, 3.9):
            colbox(x, Y(bd), Z(st) + dz, 1.75, 2.2, .6)
            mark('turco', f'Turco Welin do bote {num}', x, Y(bd) + .9, Z(st) + dz, n=num)
