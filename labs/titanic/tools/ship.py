"""Gera o navio externo: python tools/ship.py <saida.glb> [--bake N]"""
import sys, math, random
import numpy as np
sys.path.insert(0, __file__.rsplit('/', 1)[0])
from kit import *
import hull as H
from hull import DECK as D, T0, MID, HB

rnd = random.Random(1912)
K = Kit()
Y = lambda h: h - T0
Z = lambda s: MID - s


# ---------------------------------------------------------------- casco
def skin(mat, lo, hi, nj, s0=0, s1=H.L, off=0, step=1.4):
    """Faixa do costado entre as curvas lo(s) e hi(s), nos dois bordos."""
    for side in (1, -1):
        base = list(np.linspace(0, 1, int((s1 - s0) / step) + 1))
        P_ = []
        UV = []
        for t in base:
            row, urow = [], []
            for j in range(nj + 1):
                # as linhas acompanham a roda de proa e o painel de popa
                sg = s0 + (s1 - s0) * t
                hh = lo(sg) + (hi(sg) - lo(sg)) * j / nj
                a, b = max(s0, H.stem(hh)), min(s1, H.sternline(hh))
                # densidade maior nas pontas
                tt = t
                s = a + (b - a) * tt
                row.append(H.P(s, hh, side, 0) + (np.array([side * off, 0, 0])))
                urow.append((s, hh))
            P_.append(row); UV.append(urow)
        K.grid(mat, P_, UV, flip=side < 0)


def dens(t):
    return t


WL = 10.95
skin('hull_red', lambda s: 0.0, lambda s: WL, 26)
skin('hull_black', lambda s: WL, H.bound, 14)
skin('gold', lambda s: H.bound(s) - .02, lambda s: H.bound(s) + .13, 1, off=.012)
skin('hull_white', H.bound, H.top, 4, step=.7)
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
            seg = 14
            a = [(math.cos(TAU * k / seg), math.sin(TAU * k / seg)) for k in range(seg)]
            K.rings('port_rim', [[(r * 1.42 * x, r * 1.42 * y, -.01) for x, y in a], [(r * 1.36 * x, r * 1.36 * y, .028) for x, y in a],
                                 [(r * 1.04 * x, r * 1.04 * y, .028) for x, y in a], [(r * x, r * y, .006) for x, y in a]])
            K.poly('port_lit' if on else 'port_dark', [(r * x, r * y, .006) for x, y in a])

# portalós (portas de embarque) em relevo discreto
for side in (1, -1):
    for (s, h) in ((92.5, 18.9), (95.2, 18.9), (100.5, 15.9), (53, 15.9), (146.5, 15.9), (199, 15.9), (209, 15.9), (204.5, 21.9), (206.5, 21.9)):
        hh = h + H.sheer(s)
        q = [H.P(s + a, hh + b, side, .02) for a, b in ((-.62, -1.05), (.62, -1.05), (.62, 1.05), (-.62, 1.05))]
        for i in range(4):
            K.rod('hull_black' if hh < H.bound(s) else 'hull_white', q[i], q[(i + 1) % 4], .035, 4)


# ---------------------------------------------------------------- paredes com vãos
def wall(mat, fn, a0, a1, y0, y1, wins=(), step=2.4, glass='win_lit', frame='white_s', depth=.09, mull=1, arch=False, back=False):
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
        return (x + nx * d, y, z + nz * d)

    def q(m, a, b, lo, hi, d=0):
        K.quad(m, pt(a, lo, d), pt(b, lo, d), pt(b, hi, d), pt(a, hi, d), [(a, lo), (b, lo), (b, hi), (a, hi)])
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
        K.quad(g, pt(a, yb, d), pt(b, yb, d), pt(b, yt, d), pt(a, yt, d), [(0, 0), (1, 0), (1, 1), (0, 1)])
        K.quad(mat, pt(a, yb, 0), pt(b, yb, 0), pt(b, yb, d), pt(a, yb, d))
        K.quad(mat, pt(a, yt, d), pt(b, yt, d), pt(b, yt, 0), pt(a, yt, 0))
        K.quad(mat, pt(a, yb, 0), pt(a, yb, d), pt(a, yt, d), pt(a, yt, 0))
        K.quad(mat, pt(b, yb, d), pt(b, yb, 0), pt(b, yt, 0), pt(b, yt, d))
        for k in range(1, mull + 1):
            m = a + (b - a) * k / (mull + 1)
            K.rod(frame, pt(m, yb, d + .02), pt(m, yt, d + .02), .022, 4)
        if w[3] > 1.0:
            K.rod(frame, pt(a, yb + w[3] * .68, d + .02), pt(b, yb + w[3] * .68, d + .02), .02, 4)


def side_fn(side, h, inset=0):
    def fn(a):
        s = a if side < 0 else -a
        x = H.half(s, h) - inset
        d = .3
        t = np.array([(H.half(s + d, h) - H.half(s - d, h)), -2 * d])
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


# --- Convés B: janelas quadradas irregulares rentes ao costado
wb = []
s = 60.0
while s < 197:
    wb.append((s, .78 if rnd.random() < .7 else .95, Y(D['B']) + .95, 1.05, lit(.66)))
    s += rnd.choice((1.75, 1.95, 1.95, 2.6))
sidewall('white', D['B'], H.S_SUP, H.S_BEND, Y(D['B']), Y(D['A']), wb)
# --- Convés A: anteparo envidraçado do Titanic (só na metade de vante)
wa = []
s = 68.8
while s < 133:
    wa.append((s, 1.02, Y(D['A']) + 1.12, 1.18, 'win_prom'))
    s += 1.52
sidewall('white', D['A'], 67.8, 133.8, Y(D['A']), Y(D['boat']), wa, mull=1)
sidewall('white', D['A'], H.S_SUP, 67.8, Y(D['A']), Y(D['A']) + 1.12, [])
sidewall('white', D['A'], 133.8, 211, Y(D['A']), Y(D['A']) + 1.12, [])
sidewall('white', D['A'], 133.8, 211, Y(D['boat']) - .34, Y(D['boat']), [])
sidewall('white', D['A'], H.S_SUP, 67.8, Y(D['boat']) - .34, Y(D['boat']), [])
sidewall('white', D['B'], H.S_BEND, 211, Y(D['A']) - .3, Y(D['A']), [])
for side in (1, -1):
    for s in np.arange(135.5, 211, 2.55):
        x = H.half(s, D['A']) - .08
        K.box('white', side * x, Y(D['A']) + 1.9, Z(s), .1, 1.6, .13)
    for s in (59.5, 62.4, 65.3):
        K.box('white', side * (H.half(s, D['A']) - .08), Y(D['A']) + 1.9, Z(s), .1, 1.6, .13)
    for s in np.arange(199, 211, 2.6):
        K.box('white', side * (H.half(s, D['B']) - .08), Y(D['B']) + 1.35, Z(s), .1, 2.7, .13)
    # beirais: verdugo do convés dos botes
    K.sweep('white', [H.P(s, D['A'], side) + np.array([0, D['boat'] - D['A'] - .1, 0]) for s in np.linspace(57.2, 205, 90)][::side],
            [(0, 0), (.06, 0), (.06, .14), (0, .14)])


# ---------------------------------------------------------------- conveses
def deck(mat, h, s0, s1, inset=.04, hw=None, step=1.6, hd=None):
    """Tampo de convés entre estações; hd = altura de leitura da meia-boca."""
    n = int((s1 - s0) / step) + 1
    pts = []
    for s in np.linspace(s0, s1, n):
        x = (H.half(s, hd or h) - inset) if hw is None else min(hw, H.half(s, hd or h) - inset)
        y = Y(h + (H.sheer(s) if hd != 'flat' else 0))
        pts.append([(-x, y, Z(s)), (-x * .33, y + .06, Z(s)), (x * .33, y + .06, Z(s)), (x, y, Z(s))])
    uv = [[(p[0], p[2]) for p in r] for r in pts]
    K.grid(mat, pts, uv)


deck('deck', D['B'], .5, H.S_FC + .1)
deck('deck', D['C'], H.S_FC, H.S_WELL + 3)
deck('deck', D['C'], H.S_CEND - 6, H.S_POOP + .1)
deck('deck', D['B'], H.S_POOP, 268.6)
deck('deck', D['B'], H.S_BEND - 6, H.S_CEND)
deck('deck', D['A'], H.S_SUP, 211)
deck('deck', D['boat'], H.S_SUP + .2, 205, hd=D['A'])
# forros vistos de baixo
for (h, a, b) in ((D['boat'] - .06, H.S_SUP, 205), (D['A'] - .06, H.S_BEND - 6, 211)):
    pts = [[(H.half(s, D['A']) - .05, Y(h), Z(s)), (-H.half(s, D['A']) + .05, Y(h), Z(s))] for s in np.linspace(a, b, 60)]
    K.grid('white', pts)

# anteparas transversais das quebras de convés
def bulk(mat, s, h0, h1, wins=(), bow=1, curve=0, hh=None):
    """Antepara transversal; bow=+1 olha para a proa. curve = abaulado para fora."""
    w = min(H.half(s, hh or h1), H.half(s, h0)) - .02

    def fn(a):
        x = -a * bow
        return (x, Z(s) + bow * curve * (1 - (x / w) ** 2)), (0, bow)
    wall(mat, fn, -w, w, Y(h0), Y(h1), wins, step=2)


W = lambda xs, y, w=.8, h=1.0, g=None: [(x, w, y, h, g or lit(.7)) for x in xs]
bulk('white', H.S_FC, D['C'] + .4, D['B'] + .7, W((-7.5, -4.5, 4.5, 7.5), Y(D['C'] + .7) + .95, .75, 1.9, 'door'), -1)
bulk('white', H.S_WELL, D['C'], D['B'] + .1, W((-9, -6, -3, 3, 6, 9), Y(D['C']) + 1.35, .5, .5), 1, 1.1)
bulk('white', H.S_SUP, D['B'], D['A'], W(np.arange(-10.4, 10.5, 1.9), Y(D['B']) + 1.1, .62, .95), 1, 1.3)
bulk('white', H.S_SUP, D['A'], D['A'] + 1.12, (), 1, 1.3)
bulk('white', H.S_SUP + .15, D['boat'] - .4, D['boat'] + 1.15, (), 1, 1.3, hh=D['A'])
deck('deck', D['B'], H.S_WELL - 1, H.S_SUP + 1)
bulk('white', H.S_CEND, D['C'], D['B'] + .1, W((-8, 8), Y(D['C']) + .35, .85, 1.95, 'door'), -1)
bulk('white', H.S_POOP, D['C'] + .4, D['B'] + .7, W((-8, -5, 5, 8), Y(D['C'] + .7) + .95, .75, 1.9, 'door'), 1)
# frente do convés A (camarotes recuados)
bulk('white', H.S_SUP + 5.6, D['A'], D['boat'], W(np.arange(-9, 9.1, 2.25), Y(D['A']) + 1.0, .7, 1.1), 1)


def house(mat, s0, s1, hw, h0, h1, step=2.4, ww=.62, wh=.95, sill=1.0, p=.75, ends=True, roof='roof', doors=(), over=.12, skip=(), gl=None):
    """Casaria: paredes com janelas ritmadas, portas, cornija e teto."""
    for side in (1, -1):
        def fn(a, side=side):
            s = a if side < 0 else -a
            return (side * hw, Z(s)), (side, 0)
        ws = []
        s = s0 + step * .6
        while s < s1 - step * .4:
            dr = next((d for d in doors if abs(d - s) < step * .5), None)
            if dr is not None:
                ws.append((s, .8, Y(h0) + .12, 1.95, 'door'))
            elif not any(a <= s <= b for a, b in skip):
                ws.append((s, ww, Y(h0) + sill, wh, gl or lit(p)))
            s += step
        if side < 0:
            wall(mat, fn, s0, s1, Y(h0), Y(h1), ws)
        else:
            wall(mat, fn, -s1, -s0, Y(h0), Y(h1), [(-w[0], *w[1:]) for w in ws])
    if ends:
        for bow, s in ((1, s0), (-1, s1)):
            def fn(a, bow=bow, s=s):
                return (-a * bow, Z(s)), (0, bow)
            n = max(1, int(hw * 2 / step))
            xs = [(-hw + (i + .5) * 2 * hw / n) for i in range(n)]
            wall(mat, fn, -hw, hw, Y(h0), Y(h1), [(x, ww, Y(h0) + sill, wh, gl or lit(p)) for x in xs])
    if roof:
        K.box(roof, 0, Y(h1) + .05, Z((s0 + s1) / 2), 2 * (hw + over), .1, s1 - s0 + 2 * over)


bd = D['boat']
house('white', 63.2, 93.6, 6.1, bd, bd + 2.55, 2.3, doors=(68, 84))          # alojamento dos oficiais / Marconi
house('white', 93.6, 105.8, 6.6, bd, bd + 2.7, 2.6, doors=(99,))             # entrada da Grande Escadaria
house('white', 94.6, 104.8, 5.0, bd + 2.7, bd + 3.5, .95, .7, .5, .16, p=1, gl='win_lit')
house('white', 105.8, 121.0, 7.1, bd, bd + 2.7, 1.72, .95, 1.45, .75, p=1, doors=(107,), gl='win_lit')   # ginásio
house('white', 121.6, 141.4, 8.3, bd, bd + 1.0, 2.6, .5, .3, .35, p=0)       # teto elevado do salão
house('white', 142.6, 153.6, 5.2, bd, bd + 2.7, 2.4, doors=(145,))
house('white', 159.6, 168.0, 5.2, bd, bd + 2.6, 2.4, doors=(162,))           # escadaria de ré
house('white', 160.6, 167.0, 3.7, bd + 2.6, bd + 3.3, .95, .7, .45, .14, p=1, gl='win_lit')
house('white', 176.0, 188.4, 5.4, bd, bd + 2.4, 2.5, doors=(178,))
house('white', 188.4, 198.6, 7.4, bd, bd + 1.0, 2.6, .5, .3, .35, p=0)       # teto do salão de fumar
house('white', 192.4, 198.4, 3.6, bd + 1.0, bd + 3.7, 2.0)
# cúpulas de vidro das escadarias
for s, hw, ln, h in ((99.7, 3.9, 8.6, bd + 3.6), (163.8, 2.9, 5.0, bd + 3.4)):
    pts = []
    for i in range(9):
        a = math.pi * i / 8
        pts.append([(math.cos(a) * hw, Y(h) + math.sin(a) * 1.35, Z(s) + t * ln / 2) for t in np.linspace(-1, 1, 9)])
    K.grid('dome', pts, flip=True)
    for i in range(9):
        K.tube('white', pts[i], .035, 4)
    for j in range(9):
        K.tube('white', [pts[i][j] for i in range(9)], .035, 4)
# claraboias e casa do leme
house('white', 60.6, 64.0, 2.9, bd, bd + 2.5, 1.05, .8, .85, 1.05, p=1, gl='win_dim')
for side in (1, -1):
    # cabines de asa do passadiço
    x = H.half(59.6, D['A']) - 1.05
    with K.at(T(side * x, Y(bd), Z(59.8))):
        for a, b in ((-.95, -.95), (-.95, .95), (.95, -.95), (.95, .95)):
            K.box('white', a, 1.25, b, .1, 2.5, .1)
        for i, (bx, bz, w, d) in enumerate(((0, .95, 1.9, .05), (0, -.95, 1.9, .05), (side * .95, 0, .05, 1.9))):
            K.box('white', bx, .6, bz, w, 1.2, d)
        K.box('win_dim', 0, 1.7, .93, 1.7, .85, .02); K.box('win_dim', side * .93, 1.7, 0, .02, .85, 1.7)
        K.box('roof', 0, 2.55, 0, 2.2, .1, 2.2)
        K.cyl('lamp_red' if side > 0 else 'lamp_green', side * 1.1, 1.5, .4, .1, .22, 8)
# cobertura do passadiço de navegação
K.box('roof', 0, Y(bd) + 2.6, Z(60.9), 9.0, .09, 5.2)
for x in (-4.3, -2.2, 0, 2.2, 4.3):
    K.box('white', x, Y(bd) + 1.7, Z(58.5), .09, 1.8, .09)
for x in np.linspace(-3.2, 3.2, 5):                                          # telégrafos
    K.lathe('brass', [(.16, 0), (.07, .08), (.055, .85), (.05, .9)], 10, x, Y(bd), Z(59.7))
    K.lathe('brass', [(.02, 0), (.2, 0), (.2, .16), (.02, .16)], 14, x, Y(bd) + .92, Z(59.7))

# casaria do Convés A (paredes internas do passeio) com as grandes janelas de bronze
house('white', 62.6, 121, 8.6, D['A'], bd - .06, 2.35, .8, 1.35, .75, p=.8, ends=False, roof=None, doors=(95, 104))
house('white', 121, 141.4, 9.6, D['A'], bd - .06, 1.9, 1.15, 1.75, .55, p=1, ends=False, roof=None, gl='win_lit')
house('white', 141.4, 186, 8.4, D['A'], bd - .06, 2.5, .8, 1.35, .75, p=.75, ends=False, roof=None, doors=(162,))
house('white', 186, 199.5, 9.6, D['A'], bd - .06, 1.9, 1.15, 1.75, .55, p=1, ends=False, roof=None, gl='win_lit')
house('white', 199.5, 206, 9.0, D['A'], bd - .06, 1.5, 1.1, 1.7, .5, p=1, roof='roof', gl='win_lit')
house('white', 192.2, 214, 9.8, D['B'], D['A'] - .06, 2.2, .7, 1.1, .85, p=.8, roof='roof', doors=(205,))

# salões e entradas: domo e cumeeiras
for (s0, s1, hw) in ((124, 139, 5.5), (189.6, 192, 3)):
    K.box('roof', 0, Y(bd) + 1.25, Z((s0 + s1) / 2), hw * 2, .4, s1 - s0, .1)

# ---------------------------------------------------------------- chaminés
for i, s in enumerate(H.FUNNELS):
    rk = 3.1 / 22.0 * 1.02
    ax, az = 2.9, 3.73
    y0 = Y(bd) + .9
    y1 = 53.3 - T0
    n = 48

    def el(y, k=1.0, dz=0):
        c = Z(s) - (y - y0) * rk
        return [(math.cos(TAU * j / n) * ax * k, y + (math.sin(TAU * j / n) * az * k) * .15, c + math.sin(TAU * j / n) * az * k) for j in range(n)]
    ys = [y0, y0 + 5, y0 + 10, y0 + 15, y1 - 6.7]
    def uvloft(mat, yy, k=1.0, inv=False):
        P_ = [el(y, k) for y in yy]
        G = [[P_[i][j % n] for j in range(n + 1)] for i in range(len(yy))]
        U = [[(j / n * 21, y) for j in range(n + 1)] for y in yy]
        K.grid(mat, G, U, flip=not inv)
    uvloft('buff', ys)
    uvloft('soot', [y1 - 6.7, y1 - 3.2, y1])
    uvloft('soot', [y1, y1 - 5.0], .93, True)
    K.rings('soot', [el(y1, 1.0), el(y1, .93)][::-1])
    K.raw('void', el(y1 - 5.0, .93), [tuple(reversed(range(n)))])
    for yy in (y0 + 5, y0 + 10, y0 + 15, y1 - 6.7, y1 - 3.2, y1 - .12):
        pts = el(yy, 1.008)
        K.tube('buff' if yy < y1 - 6.8 else 'soot', pts, .055, 5, close=True)
    # base / caixa de fumaça
    K.box('white', 0, Y(bd) + 1.5, Z(s), 6.6, 3.0, 8.6, .1)
    # tubos de vapor a vante e a ré, com apito
    for sg in (1, -1):
        for dx in ((-.32, .32) if sg > 0 else (0,)):
            pts = []
            for yy in np.linspace(y0 + 1, y1 - 2.0, 9):
                pts.append((dx, yy + sg * az * .15, Z(s) - (yy - y0) * rk + sg * (az + .34)))
            K.tube('buff', pts[:7], .17, 8)
            K.tube('soot', pts[6:], .17, 8)
    zc = Z(s) - (y1 - 8 - y0) * rk + az + .75
    if i < 3:
        for dx in (-.35, 0, .35):
            K.lathe('brass', [(.05, 0), (.13, .1), (.13, .75), (.09, .95), (.02, 1.0)], 10, dx, y1 - 7.0, zc)
        K.box('steel', 0, y1 - 7.1, zc, 1.3, .08, .6)
    # escada e estais
    yt = y1 - 6.7
    for sx in (-1, 1):
        for a in np.radians((18, 42, 66, 114, 138, 162)):
            p = (sx * abs(math.sin(a)) * ax, yt - math.cos(a) * az * -.15, Z(s) - (yt - y0) * rk + math.cos(a) * az)
            q = (sx * (HB - 1.6 if 30 < math.degrees(a) < 150 else 7.4), Y(bd) + .2, Z(s) + math.cos(a) * 15 - 1)
            K.rod('wire', p, q, .022, 4)
    for sx in (1,):
        for dz in (-.2, .2):
            K.tube('steel', [(ax + .12, yy, Z(s) - (yy - y0) * rk + dz) for yy in np.linspace(y0 + 1.5, y1 - .5, 6)], .02, 4)
        for yy in np.arange(y0 + 1.7, y1 - .6, .42):
            c = Z(s) - (yy - y0) * rk
            K.rod('steel', (ax + .12, yy, c - .2), (ax + .12, yy, c + .2), .014, 4)

# ---------------------------------------------------------------- mastros e antena
def mast(s0, h0, s1, h1, r0, r1, white_from=None):
    pts = [(0, Y(h0 + (h1 - h0) * t), Z(s0 + (s1 - s0) * t)) for t in np.linspace(0, 1, 14)]
    K.tube('mast', pts, r0, 14, rs=[r0 + (r1 - r0) * t ** 1.4 for t in np.linspace(0, 1, 14)])
    return lambda h: np.array([0, Y(h), Z(s0 + (s1 - s0) * (h - h0) / (h1 - h0))])


fm = mast(35.6, D['C'], 43.5, 69.4, .46, .12)
mm = mast(217.6, D['B'], 225.0, 71.5, .46, .12)
# cesto da gávea
c = fm(37.4) + np.array([0, 0, .95])
K.lathe('white', [(.2, -.25), (.62, 0), (.66, 1.15), (.62, 1.15), (.58, .06), (.1, .04)], 16, *c)
K.lathe('brass', [(.02, .3), (.05, .28), (.09, .1), (.14, 0), (.12, 0)], 12, c[0], c[1] + 1.55, c[2] - .5)    # sino
# luz de topo
p = fm(46.5) + np.array([0, 0, .7])
K.box('steel', *(p - np.array([0, .3, .25])), .5, .05, .6)
K.cyl('lamp_white', *(p - np.array([0, .25, .2])), .16, .4, 10)
for f, ss0, wid, dk, tops in ((fm, 35.6, 1, D['B'], (36, 50, 60)), (mm, 217.6, 1, D['A'] - 2, (44, 56, 64))):
    for sx in (-1, 1):
        for k in range(6):                                                    # ovéns
            s = ss0 + 2.0 + k * 1.35
            x = H.half(s, D['C']) - .1
            K.rod('wire', f(tops[1] if k < 4 else tops[2]), (sx * x, Y(D['C'] + H.sheer(s)) + 1.2, Z(s)), .02, 4)
        for h in np.arange(D['C'] + 3, tops[1] - 3, .55):                    # enfrechates
            t = (h - D['C'] - 1.2) / (tops[1] - D['C'] - 1.2)
            a = [np.array([sx * (H.half(ss0 + 2.0 + k * 1.35, D['C']) - .1), Y(D['C'] + 1.2), Z(ss0 + 2.0 + k * 1.35)]) for k in (0, 3)]
            q = [w + (f(tops[1]) - w) * t for w in a]
            K.rod('wire', q[0], q[1], .011, 3)
K.rod('wire', fm(62), (0, Y(D['B'] + H.sheer(1)) + 1, Z(1.0)), .022, 4)
K.rod('wire', fm(50), (0, Y(D['B'] + H.sheer(14)), Z(14.0)), .022, 4)
K.rod('wire', mm(62), (0, Y(D['B'] + H.sheer(262)), Z(262)), .022, 4)
K.rod('wire', mm(46), (0, Y(bd) + 1, Z(200)), .02, 4)
# antena Marconi: dois pares de fios entre espalhadores
a, b = fm(65.5), mm(67.5)
A2, B2 = a + (b - a) * .07, b + (a - b) * .22
for pt, nm in ((A2, 0), (B2, 1)):
    K.rod('mast', pt + np.array([-1.2, 0, 0]), pt + np.array([1.2, 0, 0]), .05, 6)
for x in (-1.15, -.4, .4, 1.15):
    pts = [A2 + (B2 - A2) * t + np.array([x, -5.2 * 4 * t * (1 - t) * .55, 0]) for t in np.linspace(0, 1, 12)]
    K.tube('wire', pts, .012, 3)
    m = pts[4]
    K.rod('wire', m, (x * .5, Y(bd) + 2.7, Z(83)), .012, 3)
for sx in (-1, 1):
    K.rod('wire', a, A2 + np.array([sx * 1.2, 0, 0]), .014, 3); K.rod('wire', b, B2 + np.array([sx * 1.2, 0, 0]), .014, 3)
# pau de carga de vante
K.tube('mast', [fm(26), fm(26) + np.array([0, 13.2, -12.5])], .16, 8, rs=[.17, .1])
K.rod('wire', fm(26) + np.array([0, 13.2, -12.5]), fm(52), .02, 4)


# ---------------------------------------------------------------- balaustradas
def rail(pts, h=1.08, wires=3, st=1.55, solid=0):
    """Balaustrada tubular ao longo de uma polilinha."""
    P_ = np.asarray(pts, float)
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P_, axis=0), axis=1))]
    n = max(2, int(d[-1] / st) + 1)
    q = np.stack([np.interp(np.linspace(0, d[-1], n), d, P_[:, i]) for i in range(3)], 1)
    for p in q:
        K.rod('rail', p, p + np.array([0, h, 0]), .022, 4)
    for k in range(1, wires + 1):
        y = h * k / wires
        K.tube('rail' if k < wires else 'teak', q + np.array([0, y, 0]), .014 if k < wires else .034, 4 if k < wires else 6, caps=False)


def edge(h, s0, s1, side, inset=.12, hd=None, step=1.2):
    return [(side * (H.half(s, hd or h) - inset), Y(h + (H.sheer(s) if hd is None else 0)), Z(s)) for s in np.linspace(s0, s1, max(2, int((s1 - s0) / step)))]


for side in (1, -1):
    rail(edge(D['B'], .9, H.S_FC, side), wires=4)
    rail(edge(D['B'], H.S_POOP + .3, 268.4, side), wires=4)
    rail(edge(D['B'], H.S_BEND, H.S_CEND, side), wires=4)
    # vãos dos botes ficam livres no convés dos botes
    for a, b in ((105.3, 163.2), (203.8, 205)):
        rail(edge(bd, a, b, side, hd=D['A']))
    rail(edge(D['A'], 206, 211, side), h=.4, wires=1)
rail([(x, Y(D['B'] + H.sheer(39.7)), Z(39.7)) for x in np.linspace(-12.6, 12.6, 18)])
rail([(x, Y(D['B'] + H.sheer(236.8)), Z(236.9)) for x in np.linspace(-13, 13, 18)])
rail([(x, Y(D['A']), Z(210.9)) for x in np.linspace(-13.9, 13.9, 18)])
rail([(x, Y(D['B']), Z(220.3)) for x in np.linspace(-13.9, 13.9, 18)])
rail([(x, Y(bd), Z(204.9)) for x in np.linspace(-13.9, 13.9, 18)])
for (s0, s1, hw, h) in ((63.4, 93.4, 6, bd + 2.6), (106, 120.8, 7, bd + 2.75), (122, 141, 8.2, bd + 1.05), (142.8, 153.4, 5.1, bd + 2.75)):
    for sx in (-1, 1):
        rail([(sx * hw, Y(h), Z(s0)), (sx * hw, Y(h), Z(s1))], h=.95, wires=2, st=1.8)

# ---------------------------------------------------------------- ferragens de convés
def cowl(x, y, z, r=.36, h=2.2, dirz=1, mat='white_s'):
    """Ventilador de gola: tubo que dobra 90° e abre em boca, pintada de vermelho por dentro."""
    K.lathe(mat, [(r * 1.02, 0), (r * 1.02, .03), (r * .86, .07), (r * .8, .14), (r * .8, h * .3), (r * .84, h * .3 + .015), (r * .84, h * .3 + .05), (r * .8, h * .3 + .065), (r * .8, h * .55)], 32, x, y, z)
    n, Rb = 14, r * 1.15
    P_ = []
    for i in range(n + 1):
        a = math.pi / 2 * i / n
        rr = r * (.8 + .85 * (i / n) ** 2.4)
        c = np.array([x, y + h * .55 + Rb * math.sin(a), z + dirz * Rb * (1 - math.cos(a))])
        b = np.array([0, -math.sin(a), dirz * math.cos(a)])
        P_.append([c + np.array([math.cos(t), 0, 0]) * rr + b * math.sin(t) * rr for t in np.linspace(0, TAU, 33)])
    e = np.array(P_[-1]); m = e.mean(0)                                      # beiço enrolado na boca
    for k, o in ((1.035, 0), (1.05, .02), (1.03, .04), (.985, .03)):
        P_.append(list(m + (e - m) * k + np.array([0, 0, dirz * o]) * r * 2.4))
    K.grid(mat, P_, flip=dirz < 0)
    K.grid('cowl_in', [[np.mean(r_, 0) + (np.array(q) - np.mean(r_, 0)) * .965 for q in r_] for r_ in P_[5:n + 1]] + [P_[-1]], flip=dirz > 0)


rr = random.Random(7)
for (s, hw, h) in ((71, 4.4, bd + 2.6), (80.5, 4.4, bd + 2.6), (86, 3.8, bd + 2.6), (108, 5.4, bd + 2.75), (116.5, 5.4, bd + 2.75), (144, 4, bd + 2.75), (152, 4, bd + 2.75), (178, 4.3, bd + 2.45), (187, 4.3, bd + 2.45)):
    for sx in (-1, 1):
        cowl(sx * hw, Y(h), Z(s), .34 + rr.random() * .14, 1.7 + rr.random() * .7, 1 if rr.random() < .6 else -1)
        K.box('white', sx * (hw - 1.6), Y(h) + .55, Z(s + 1.6), 1.1, 1.1, 1.3, .06)
        K.cyl('white', sx * (hw - 1.6), Y(h) + 1.1, Z(s + 1.6), .42, .5, 32)
for s in (8.5, 16, 31, 240.5, 247, 262):
    for sx in (-1, 1):
        cowl(sx * min(4.6, H.half(s, 23) - 1.2), Y(D['B'] + H.sheer(s)), Z(s), .3, 1.5, 1)


def bollard(x, y, z):
    K.box('iron', x, y + .06, z, .5, .12, 1.5, .03)
    for d in (-.45, .45):
        K.lathe('iron', [(.17, .1), (.14, .16), (.14, .5), (.2, .55), (.2, .6), (.12, .66), (.0, .66)], 12, x, y, z + d)


for s in (6, 13, 27, 35.5, 243, 254, 264.5):
    for sx in (-1, 1):
        bollard(sx * (H.half(s, 23.2) - .95), Y(D['B'] + H.sheer(s)) + .02, Z(s))


def capstan(x, y, z, k=1):
    K.lathe('iron', [(.62 * k, 0), (.62 * k, .12), (.42 * k, .16), (.36 * k, .55 * k), (.42 * k, .92 * k), (.5 * k, .98 * k), (.5 * k, 1.12 * k), (.3 * k, 1.2 * k), (0, 1.2 * k)], 18, x, y, z, flute=8, fdepth=.05)


fy = lambda s: Y(D['B'] + H.sheer(s)) + .05
for sx in (-1, 1):
    capstan(sx * 2.6, fy(19), Z(19), 1.15); capstan(sx * 4.6, fy(30.5), Z(30.5), .9)
    capstan(sx * 5.4, fy(245), Z(245), .9); capstan(sx * 3.4, fy(259), Z(259), .9)
    # amarras
    for k in range(34):
        with K.at(T(sx * (1.55 + .25 * k / 34), fy(8 + k * .32) + .05, Z(8 + k * .32)), R('y', .1 * sx), R('z', (k % 2) * math.pi / 2)):
            K.tube('iron', [(math.cos(a) * .1, 0, math.sin(a) * .2) for a in np.linspace(0, TAU, 9)[:-1]], .035, 5, close=True)
    # âncora de costado
    p = H.P(6.3, 21.9, sx, .22)
    with K.at(T(*p), R('y', sx * 1.32), S(1.0)):
        K.box('iron', 0, .35, 0, .3, 2.2, .3, .05)
        K.box('iron', 0, -.75, 0, 2.0, .5, .55, .1)
        for dx in (-.85, .85):
            K.box('iron', dx, -.15, .05, .28, 1.35, .42, .1)
# guindaste e âncora central de proa
K.tube('white', [(0, fy(11), Z(11)), (0, fy(11) + 3.6, Z(11))], .2, 10)
K.tube('white', [(0, fy(11) + 3.4, Z(11)), (0, fy(11) + 4.4, Z(4.6))], .13, 8)
K.rod('wire', (0, fy(11) + 3.6, Z(13)), (0, fy(11) + 4.4, Z(4.6)), .02, 4)
with K.at(T(0, fy(6) + .3, Z(5.2))):
    K.box('iron', 0, 0, 0, .35, .35, 3.0, .05); K.box('iron', 0, 0, 1.5, 2.4, .5, .5, .1)
# quebra-mar em V
for sx in (-1, 1):
    K.quad('white', (0, fy(27.8), Z(26.2)), (sx * 8.6, fy(30), Z(30.6)), (sx * 8.6, fy(30) + .75, Z(30.6)), (0, fy(27.8) + .95, Z(26.2)))
    K.quad('white', (0, fy(27.8) + .95, Z(26.25)), (sx * 8.6, fy(30) + .75, Z(30.65)), (sx * 8.6, fy(30), Z(30.65)), (0, fy(27.8), Z(26.25)))


def hatch(s, w, d, h, tarp='tarp'):
    y = Y(h + H.sheer(s))
    K.box('white', 0, y + .35, Z(s), w, .7, d, .04)
    K.box(tarp, 0, y + .74, Z(s), w + .08, .1, d + .08, .03)
    for i in range(5):
        K.box('teak', -w / 2 + (i + .5) * w / 5, y + .81, Z(s), .1, .05, d)


hatch(23.2, 5.2, 4.4, D['B']); hatch(44.8, 6.4, 5.2, D['C']); hatch(50.6, 6.0, 3.6, D['C'])
hatch(226.5, 5.6, 4.6, D['C']); hatch(233, 5.2, 3.6, D['C']); hatch(241.5, 4.4, 3.4, D['B'])


def crane(x, h, s, ang, jib=8.2):
    y = Y(h + H.sheer(s))
    K.cyl('white_s', x, y, Z(s), .62, .5, 16); K.cyl('white_s', x, y + .5, Z(s), .33, 3.0, 12)
    with K.at(T(x, y + 1.5, Z(s)), R('y', ang)):
        K.box('white_s', 0, .2, -.5, 1.15, 1.0, 1.2, .05)
        for dx in (-.34, .34):
            K.rod('white_s', (dx, .1, .3), (dx * .4, 3.0, jib), .055, 5); K.rod('white_s', (dx, 1.9, 0), (dx * .4, 3.1, jib), .035, 5)
            for t in np.linspace(.1, .9, 7):
                K.rod('white_s', (dx * (1 - .6 * t), .1 + 2.9 * t, .3 + (jib - .3) * t), (dx * (1 - .6 * t), 1.9 + 1.2 * t, jib * t), .02, 4)
        K.rod('wire', (0, 3.05, jib), (0, 1.0, jib), .015, 4); K.box('iron', 0, .9, jib, .16, .3, .12, .03)


for sx in (-1, 1):
    crane(sx * 10.2, D['C'], 52.0, math.pi * (.0) + sx * .15)
    crane(sx * 10.6, D['A'], 208.6, math.pi - sx * .2)
    crane(sx * 10.6, D['B'], 219.0, math.pi - sx * .25)
    crane(sx * 9.4, D['B'], 239.2, sx * .3)
# ponte de atracação na popa
sb = 257.0
for x in np.linspace(-8.5, 8.5, 7):
    K.box('white', x, fy(sb) + 1.3, Z(sb - .8), .1, 2.6, .1); K.box('white', x, fy(sb) + 1.3, Z(sb + .8), .1, 2.6, .1)
K.box('deck', 0, fy(sb) + 2.65, Z(sb), 18.4, .1, 2.2)
for dz in (-1.05, 1.05):
    rail([(x, fy(sb) + 2.7, Z(sb) + dz) for x in np.linspace(-9.1, 9.1, 12)], wires=3)
for x in (-1.6, 1.6):
    K.lathe('brass', [(.16, 0), (.06, .1), (.05, .85), (.2, .9), (.2, 1.06), (.02, 1.06)], 12, x, fy(sb) + 2.7, Z(sb))
K.tube('mast', [(0, fy(268), Z(268.3)), (0, fy(268) + 6.6, Z(270.6))], .06, 8)
K.tube('mast', [(0, fy(.8), Z(.9)), (0, fy(.8) + 5.4, Z(.2))], .05, 8)
# plataforma da bússola
for x in (-1.1, 1.1):
    for z in (-1.1, 1.1):
        K.rod('white', (x * 1.5, Y(bd) + 1.4, Z(130) + z * 1.5), (x, Y(bd) + 4.4, Z(130) + z), .06, 6)
K.box('teak', 0, Y(bd) + 4.45, Z(130), 2.6, .1, 2.6)
rail([(-1.25, Y(bd) + 4.5, Z(130) - 1.25), (1.25, Y(bd) + 4.5, Z(130) - 1.25), (1.25, Y(bd) + 4.5, Z(130) + 1.25), (-1.25, Y(bd) + 4.5, Z(130) + 1.25), (-1.25, Y(bd) + 4.5, Z(130) - 1.25)], .95, 2)
K.lathe('brass', [(.22, 0), (.18, .9), (.24, 1.0), (.2, 1.25), (0, 1.35)], 14, 0, Y(bd) + 4.5, Z(130))


def bench(x, y, z, ry=0):
    with K.at(T(x, y, z), R('y', ry)):
        for i in range(5):
            K.box('teak', 0, .44, -.2 + i * .1, 1.8, .03, .075)
        for i in range(5):
            K.box('teak', 0, .55 + i * .1, .27 + i * .025, 1.8, .075, .03)
        for dx in (-.75, 0, .75):
            K.box('iron', dx, .22, 0, .05, .44, .45); K.box('iron', dx, .7, .33, .05, .6, .05)


for s in np.arange(108, 162, 6.5):
    for sx in (-1, 1):
        hw = 7.1 if s < 121 else 8.3 if s < 141.5 else 5.2
        bench(sx * (hw + .55), Y(bd) + .07, Z(s), sx * -math.pi / 2 + math.pi)
for s in np.arange(243, 256, 3.2):
    for sx in (-1, 1):
        bench(sx * 7, fy(s) + .02, Z(s), sx * math.pi / 2)

# ---------------------------------------------------------------- hélices, leme e linhas de eixo
def prop(x, h, s, r, blades, hand=1):
    y = Y(h)
    K.lathe('bronze', [(0, -.9), (.32, -.75), (.5, -.2), (.55, .4), (.5, .9)], 18, 0, 0, 0) if False else None
    with K.at(T(x, y, Z(s)), R('x', -math.pi / 2)):
        K.lathe('bronze', [(0.02, -1.25), (.3, -1.0), (.5, -.4), (.56, .2), (.5, .8)], 20)
    for b in range(blades):
        with K.at(T(x, y, Z(s)), R('z', TAU * b / blades)):
            P_ = []
            for i in range(9):
                t = i / 8
                rad = .4 + (r - .4) * t
                w = r * .34 * math.sin(math.pi * min(1, .12 + .86 * t ** .8)) ** .7 + .1
                tw = hand * math.radians(58 - 36 * t)
                rowp = []
                for u in np.linspace(-1, 1, 7):
                    c = u * w
                    rowp.append((c * math.cos(tw), rad - .08 * r * u * u * t, c * math.sin(tw) - .16 * t * r * .5))
                P_.append(rowp)
            K.grid('bronze', P_); K.grid('bronze', np.array(P_) + np.array([0, 0, -.05]), flip=True)


for sx in (-1, 1):
    prop(sx * 5.9, 4.9, 252.0, 3.58, 3, sx)
    pts = [(sx * (4.0 + 1.9 * t), Y(4.9), Z(222 + 28.6 * t)) for t in np.linspace(0, 1, 12)]
    K.tube('hull_red', pts, 1, 18, rs=[.3 + .75 * math.sin(min(1, t * 1.6) * math.pi / 2) * (1 - .45 * ss) for t, ss in zip(np.linspace(0, 1, 12), np.linspace(0, 1, 12) ** 3)])
    K.grid('hull_red', [[(sx * .3, Y(5.6), Z(s)), (sx * 5.7, Y(5.1), Z(s + 1.5))] for s in (241, 245, 249)])
    K.grid('hull_red', [[(sx * .3, Y(4.9), Z(s)), (sx * 5.7, Y(4.7), Z(s + 1.5))] for s in (241, 245, 249)], flip=True)
prop(0, 4.9, 257.6, 2.59, 3)
# leme: perfil da prancha de 1911
rud = [(260.2, .6), (262.2, .9), (264.4, 3.2), (265.4, 7), (265.0, 10.5), (262.6, 14.2), (261.6, 17.4), (260.2, 17.4)]
for x, fl in ((.2, False), (-.2, True)):
    pts = [(x, Y(h), Z(s)) for s, h in rud]
    K.poly('hull_red', pts if fl else pts[::-1])
K.rings('hull_red', [[(.2, Y(h), Z(s)) for s, h in rud], [(-.2, Y(h), Z(s)) for s, h in rud]])

# ---------------------------------------------------------------- interior visível na fratura
for h in ('A', 'B', 'C', 'D', 'E', 'F', 'G', 'tank'):
    a, b = 122, 162
    P_ = [[(-(H.half(s, D[h]) - .15), Y(D[h]), Z(s)), (H.half(s, D[h]) - .15, Y(D[h]), Z(s))] for s in np.linspace(a, b, 14)]
    K.grid('inner_floor', P_); K.grid('inner', np.array(P_) - np.array([0, .16, 0]), flip=True)
for x in (-9.2, -4.4, 4.4, 9.2):
    for hs, he in (('C', 'B'), ('D', 'C'), ('E', 'D'), ('B', 'A')):
        for d in (0, .06):
            q = [[(x + d, Y(D[hs]), Z(s)), (x + d, Y(D[he]) - .16, Z(s))] for s in (123, 161)]
            K.grid('inner', q, flip=d > 0)
for s in (124, 160):
    for d, f in ((0, False), (.1, True)):
        q = [[(-HB + .3, Y(h), Z(s + d)), (HB - .3, Y(h), Z(s + d))] for h in (1.6, 9, 17, 26)]
        K.grid('inner', q, flip=f)
for x in (-9, -3, 3, 9):                                                       # caldeiras Scotch junto à fratura
    for s in (131, 151):
        with K.at(T(x, Y(4.6), Z(s)), R('x', math.pi / 2)):
            K.cyl('iron', 0, -3, 0, 2.4, 6, 24)

# ---------------------------------------------------------------- luminárias de convés
lamps = []


def lamp(x, y, z, ny=0):
    lamps.append((x, y, z))
    K.lathe('brass', [(.09, .1), (.1, .0), (.07, -.02)], 8, x, y, z)
    K.sphere('lamp_deck', x, y - .03, z, .075, 8, 5)


for sx in (-1, 1):
    for s in np.arange(59, 210, 4.6):
        lamp(sx * 11.7, Y(bd) - .2, Z(s))
    for s in np.arange(200, 212, 4):
        lamp(sx * 11.7, Y(D['A']) - .2, Z(s))
    for (s0, s1, hw) in ((64, 105, 6.75), (107, 121, 7.25), (143, 153.5, 5.35), (160, 168, 5.35), (177, 188, 5.55)):
        for s in np.arange(s0 + 1.2, s1, 6.4):
            lamp(sx * (hw + .05), Y(bd) + 2.3, Z(s))
    for s, h, d in ((39.9, 22.9, -.15), (54.0, 22.9, 1.3), (220.6, 22.9, -.15), (236.6, 22.9, .15)):
        lamp(sx * 6.2, Y(h + H.sheer(s)), Z(s) + d); lamp(sx * 1.6, Y(h + H.sheer(s)), Z(s) + d)
    lamp(sx * 4, fy(257) + 2.4, Z(257))
    lamp(sx * 3, Y(bd) + 2.45, Z(60.4))

# ---------------------------------------------------------------- protótipos: botes e turcos
def boat_shell(k, ln, bm, dp, white='boat', strakes=9):
    """Bote de casco trincado: tábuas sobrepostas, bancos, cintas e remos."""
    ns = 36

    def pt(t, v, inn=0):
        z = (t - .5) * ln
        e = abs(2 * t - 1)
        w = bm / 2 * (1 - e ** 2.7) ** .72
        sh = .3 * e ** 2.4
        a = v * math.pi / 2
        x = max(w - inn, w * .3) * math.sin(a) ** .82
        y = dp * (1 - math.cos(a)) * 1.0 + sh * v + inn * .6
        z2 = z * (1 - .055 * (1 - v))
        return (x, y, z2)
    for sx in (1, -1):
        for j in range(strakes):
            v0, v1 = j / strakes, (j + 1) / strakes
            P_ = []
            for i in range(ns + 1):
                a, b = np.array(pt(i / ns, v0)), np.array(pt(i / ns, v1))
                b = b + np.array([.014, 0, 0])
                P_.append([(sx * a[0], a[1], a[2]), (sx * b[0], b[1], b[2])])
            k.grid(white, P_, flip=sx > 0)
        P_ = [[(sx * pt(i / ns, v, .03)[0], pt(i / ns, v, .03)[1], pt(i / ns, v, .03)[2]) for v in np.linspace(0, 1, 6)] for i in range(ns + 1)]
        k.grid('boat_in', P_, flip=sx < 0)
        g = [np.array(pt(i / ns, 1)) * np.array([sx, 1, 1]) for i in range(ns + 1)]
        k.tube('boat', g, .045, 10)
        lp = []                                                              # cabo de salvamento em festão: sete voltas presas ao verdugo
        for i in range(7 * 18 + 1):
            t = .09 + .82 * i / 126; q = np.array(pt(t, 1 - .06 - .2 * abs(math.sin(math.pi * i / 18)) ** .8))
            lp.append((sx * (q[0] + .035), q[1], q[2]))
        k.tube('rope', lp, .011, 8)
    for t in (.2, .32, .44, .56, .68, .8):
        w = pt(t, .72)[0]
        k.box('boat_in', 0, dp * .62, (t - .5) * ln, w * 2 - .05, .04, .24)
    for x in (-.35, -.15, .2, .4):
        k.rod('teak', (x, dp * .7, -ln * .34), (x * 1.2, dp * .72, ln * .32), .025, 5)
    k.box('hull_red' if False else 'boat', 0, -.03, 0, .06, .12, ln * .86)
    k.box('boat', 0, dp * .55, -ln / 2 - .1, .04, dp * .9, .32)


K.proto('boat', lambda k: boat_shell(k, 9.14, 2.77, 1.22))
K.proto('cutter', lambda k: boat_shell(k, 7.68, 2.18, .96, strakes=8))


def collaps(k):
    boat_shell(k, 8.36, 2.44, .55, 'canvas', 4)


K.proto('collapsible', collaps)


def davit_base(k):
    k.box('white', 0, .14, 0, .5, .28, 1.0, .03)
    for d in (-.16, .16):
        k.rings('white', [[(x, y, d) for x, y in ((-.75, .1), (.75, .1), (.5, .75), (-.45, .75))], [(x, y, d + .05) for x, y in ((-.75, .1), (.75, .1), (.5, .75), (-.45, .75))]], fill=True)
    k.tube('white', [(-.5, .95, 0), (1.0, .95, 0)], .05, 8)


def davit_arm(k):
    """Turco Welin: quadrante dentado + braço curvo. Origem no eixo, +x para fora do navio."""
    pts = [(0, .1, 0), (-.18, .9, 0), (-.2, 1.7, 0), (.02, 2.45, 0), (.5, 2.95, 0), (1.05, 3.05, 0), (1.45, 2.85, 0)]
    p = np.array(pts, float); rs = [.15, .14, .13, .115, .1, .085, .07]; q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    P_, R_ = [], []
    for i in range(1, len(q) - 2):                                           # Catmull-Rom: arco contínuo, sem quinas
        for t in np.linspace(0, 1, 6, endpoint=i == len(q) - 3):
            P_.append(tuple(.5 * (2 * q[i] + (q[i + 1] - q[i - 1]) * t + (2 * q[i - 1] - 5 * q[i] + 4 * q[i + 1] - q[i + 2]) * t * t + (3 * q[i] - q[i - 1] - 3 * q[i + 1] + q[i + 2]) * t ** 3)))
            R_.append(rs[i - 1] + (rs[i] - rs[i - 1]) * t)
    k.tube('white', P_, .1, 14, rs=R_)
    q = [(math.cos(a) * .55, .5 + math.sin(a) * .55, 0) for a in np.radians(np.linspace(180, 360, 25))]
    k.tube('white', q + [q[0]], .06, 10)
    k.cyl('iron', 1.45, 2.5, 0, .1, .3, 18)


K.proto('davit_base', davit_base); K.proto('davit_arm', davit_arm)
