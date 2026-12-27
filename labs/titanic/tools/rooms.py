"""Cômodos do Titanic. Cada função monta um ambiente no referencial local:
x = bombordo, y = altura a partir do piso, z = proa. Medidas em metros, das plantas da Harland & Wolff e fotos do Olympic."""
import math
import random
import numpy as np
from kit import *
from joinery import *
import furniture as F
import sculpt

PI = math.pi


def side(K, i, X, Z, x0=None):
    """Referencial de parede: 0 = ré (z = -Z), 1 = bombordo, 2 = vante, 3 = boreste. Origem no canto esquerdo de quem olha."""
    return K.at(*[(T(-X, 0, -Z),), (T(X, 0, -Z), R('y', -PI / 2)), (T(X, 0, Z), R('y', PI)), (T(-X, 0, Z), R('y', PI / 2))][i])


def crystal_plafon(K, r=.17):
    """Plafonier de contas de cristal lapidado das galerias."""
    K.lathe('gold', [(.02, -.04), (r, -.035), (r * 1.1, -.05), (r * 1.12, -.03), (r * 1.0, 0)], 20)
    for j in range(5):
        t = j / 5
        q = r * math.cos(t * PI / 2)
        y = -.06 - r * .75 * math.sin(t * PI / 2)
        n = max(5, int(q * 120))
        for i in range(n):
            a = TAU * i / n
            K.sphere('milkglass' if j % 2 else 'crystal', math.cos(a) * q, y, math.sin(a) * q, .013, 5, 4)
    K.sphere('gold', 0, -.07 - r * .8, 0, .016, 8, 6)


def dome(K, y, cx, cz, rx, rz, H=.85, drum=.42):
    """Cúpula de ferro forjado e vidro: tambor de estuque com dentículos, 24 nervuras, ovais e losangos."""
    ell = lambda r, a, h: (cx + math.cos(a) * rx * r, y + drum + h, cz + math.sin(a) * rz * r)
    hh = lambda r: H * math.sqrt(max(0, 1 - (r * .97) ** 2)) - H * math.sqrt(1 - .97 ** 2)
    seg = 96
    ring = lambda r, h: [ell(r, TAU * i / seg, h) for i in range(seg)]
    K.rings('white', [ring(1.0, 0), ring(1.0, -drum * .45), ring(1.03, -drum * .5), ring(1.03, -drum * .62), ring(1.07, -drum * .72), ring(1.09, -drum * .95), ring(1.12, -drum)])
    for i in range(80):
        a = TAU * i / 80
        p = ell(.985, a, -drum * .28)
        with K.at(T(*p), R('y', -a)):
            K.box('white', 0, 0, 0, .06, .1, .1, .008)
    for i in range(48):
        a = TAU * (i + .5) / 48
        p = ell(1.045, a, -drum * .8)
        with K.at(T(*p), R('y', -a)):
            K.sphere('gold' if i % 4 == 0 else 'white', 0, 0, 0, .036, 7, 5, ex=.6)
    rr = [1.0, .8, .6, .4, .2, .02]
    P_ = [[ell(r, TAU * i / seg, hh(r) + .03) for r in np.linspace(1, .001, 14)] for i in range(seg + 1)]
    K.grid('milkglass_dome', P_, uv=[[(i / 8, j / 3) for j in range(14)] for i in range(seg + 1)], flip=True)
    n = 24
    for i in range(n):
        a = TAU * i / n
        K.tube('wrought', [ell(r, a, hh(r)) for r in np.linspace(1, .2, 9)], .017, 5)
    for r in (.98, .7, .42, .2):
        K.tube('wrought', [ell(r, TAU * i / 72, hh(r)) for i in range(72)], .017 if r < .9 else .03, 5, close=True)
    for i in range(n):
        a0 = TAU * (i + .5) / n
        da = TAU / n
        for rm, rh in ((.84, .115), (.56, .11)):                              # ovais alternadas com losangos
            f = (lambda t: (rm + math.cos(t) * rh, a0 + math.sin(t) * da * .32)) if (i % 2) else (lambda t: (rm + (abs(math.cos(t)) ** 1.6) * math.copysign(1, math.cos(t)) * rh, a0 + (abs(math.sin(t)) ** 1.6) * math.copysign(1, math.sin(t)) * da * .4))
            pts = []
            for k in range(16):
                r, a = f(TAU * k / 16)
                pts.append(ell(r, a, hh(r)))
            K.tube('wrought', pts, .009, 4, close=True)
        K.tube('wrought', [ell(r, a0, hh(r)) for r in (.725, .735)], .02, 4)
        for (r0, r1) in ((.98, .955), (.725, .7), (.45, .42)):
            K.tube('wrought', [ell(r0, a0, hh(r0)), ell(r1, a0, hh(r1))], .009, 4)
        for q in (-1, 1):
            K.tube('wrought', [ell(r, a0 + q * da * w, hh(r)) for r, w in ((.42, .5), (.35, .3), (.29, .3), (.2, .5))], .008, 4)
        K.sphere('gold', *ell(.70, TAU * i / n, hh(.7) - .02), .03, 6, 4)
        K.sphere('gold', *ell(.42, TAU * i / n, hh(.42) - .02), .025, 6, 4)
    K.tube('gold', [ell(.2, TAU * i / 48, hh(.2) - .02) for i in range(48)], .02, 6, close=True)


def chandelier(K, r=.42, tiers=3, drop=1.0, m='gold'):
    """Lustre de cristal e ouro: origem no ponto de fixação do teto."""
    K.lathe(m, [(.02, -.09), (.05, -.07), (.13, -.03), (.14, 0)], 20)
    K.tube(m, [(0, -.08, 0), (0, -drop + .05, 0)], .012, 6)
    K.lathe(m, [(.02, -drop - .06), (.07, -drop - .02), (.05, -drop + .04), (.09, -drop + .1), (.03, -drop + .2), (.015, -drop + .3)], 16)
    for t in range(tiers):
        q = r * (1 - t * .3)
        y = -drop + .02 + t * .19
        n = 12 - 3 * t
        K.lathe(m, [(q * .98, y - .012), (q * 1.03, y), (q * .98, y + .014)], 40)
        for i in range(n):
            a = TAU * i / n
            c, s = math.cos(a), math.sin(a)
            K.tube(m, [(c * .05, y + .05, s * .05), (c * q * .55, y - .03, s * q * .55), (c * q, y + .0, s * q), (c * q * 1.06, y + .05, s * q * 1.06)], .007, 5)
            K.lathe('crystal', [(.012, 0), (.04, .014), (.044, .02)], 8, c * q * 1.06, y + .05, s * q * 1.06)
            K.cyl('porcelain', c * q * 1.06, y + .06, s * q * 1.06, .009, .055, 6)
            K.lathe('bulb', [(.004, 0), (.014, .018), (.009, .042), (.001, .06)], 7, c * q * 1.06, y + .115, s * q * 1.06)
        for i in range(int(56 * (q / .42))):
            a = TAU * i / int(56 * (q / .42))
            c, s = math.cos(a) * q, math.sin(a) * q
            L = .05 + .025 * abs(math.sin(a * 6))
            K.lathe('crystal', [(.001, -L), (.009, -L + .012), (.004, -.014), (.001, 0)], 5, c, y - .012, s)
        if t:
            q0 = r * (1 - (t - 1) * .3)
            for i in range(24):
                a = TAU * i / 24
                p0 = np.array([math.cos(a) * q, y, math.sin(a) * q]); p1 = np.array([math.cos(a) * q0, y - .19, math.sin(a) * q0])
                for w in np.linspace(.08, .92, 7):
                    b = p0 + (p1 - p0) * w - np.array([0, .035 * math.sin(PI * w), 0])
                    K.sphere('crystal', *b, .0085, 5, 3)
    for j in range(5):
        q = .1 * (1 - j / 5)
        for i in range(max(3, 12 - 2 * j)):
            a = TAU * i / max(3, 12 - 2 * j)
            K.lathe('crystal', [(.001, -.05), (.009, -.036), (.001, 0)], 5, math.cos(a) * q, -drop - .02 - j * .03, math.sin(a) * q)


def sofa(k, m='velvet_blue', w=1.7):
    for sx in (-1, 1):
        for z in (-.26, .28):
            F.leg(k, 'oak_carved', sx * (w / 2 - .06), z, .3, .03)
        k.tube('oak_carved', [(sx * (w / 2 - .02), .86, -.3), (sx * (w / 2 + .0), .66, -.1), (sx * w / 2, .62, .15), (sx * w / 2, .56, .27)], .03, 7)
        k.rod('oak_carved', (sx * w / 2, .3, .26), (sx * w / 2, .57, .26), .025, 7)
    k.box('oak_carved', 0, .31, 0, w, .08, .6, .012)
    F.cushion(k, m, 0, .34, .02, w - .08, .14, .56)
    with k.at(T(0, .68, -.27), R('x', -.12)):
        k.box('oak_carved', 0, 0, -.03, w, .5, .05, .02)
        k.box(m, 0, 0, .01, w - .14, .38, .07, .03)
        k.tube('oak_carved', [(-w / 2 + w * i / 20, .25 + .05 * math.sin(PI * i / 20) ** 2, -.03) for i in range(21)], .025, 6)


def armchair(k, m='velvet_blue'):
    sofa(k, m, .66)


def staircase(K):
    """Grande Escadaria de vante, Conveses A e dos Botes (17,07 x 10,06 m; poço de 6,1 m; projeção de 5,2 m)."""
    A, BD = 0., 2.9
    X, Z = 8.53, 5.03
    CA, CB = 2.62, BD + 2.5                       # forros
    B = -2.75
    zl = 3.1                                      # início do patamar
    ym = 1.706
    W0, W1, W2 = 1.55, 1.72, 3.1                  # meia largura central; faixa dos lances laterais
    K.expo = .84
    xs = (-X, -W2, -W1, W1, W2, X)
    # ---- piso do Convés A (poço dos lances que descem ao B aberto dos dois lados)
    zo = .95
    fl = 'lino_stairs'

    def floor(y, mat, holes, x0=-X, x1=X, z0=-Z, z1=Z, col=True):
        gx = sorted({x0, x1, *[h[0] for h in holes], *[h[1] for h in holes]})
        gz = sorted({z0, z1, *[h[2] for h in holes], *[h[3] for h in holes]})
        for a, b in zip(gx, gx[1:]):
            for c, d in zip(gz, gz[1:]):
                if any(h[0] <= a and h[1] >= b and h[2] <= c and h[3] >= d for h in holes):
                    continue
                K.quad(mat, (a, y, d), (b, y, d), (b, y, c), (a, y, c))
                if col:
                    K.colbox((a + b) / 2, y - .1, (c + d) / 2, b - a, .2, d - c)
    hole = [(-W2, -W1, zo, Z), (W1, W2, zo, Z)]
    floor(A, fl, hole)
    for sx in (-1, 1):                            # testeiras do piso
        for a, b in (((sx * W1, zo), (sx * W2, zo)), ((sx * W2, zo), (sx * W2, Z)), ((sx * W1, Z), (sx * W1, zo))):
            K.quad('oak', (a[0], A - .3, a[1]), (b[0], A - .3, b[1]), (b[0], A, b[1]), (a[0], A, a[1]))
            K.quad('oak', (b[0], A - .3, b[1]), (a[0], A - .3, a[1]), (a[0], A, a[1]), (b[0], A, b[1]))
    # ---- paredes do Convés A
    door = lambda x, w=1.1: (x - w / 2, x + w / 2, 0, 2.12)
    win = lambda x: (x - .5, x + .5, .95, 2.1)
    opsA = {0: [door(3.2, 1.7), door(2 * X - 3.2, 1.7)], 1: [door(2.2, 1.4)], 2: [], 3: [door(2 * Z - 2.2, 1.4)]}
    for i, L in ((0, 2 * X), (1, 2 * Z), (3, 2 * Z)):
        with side(K, i, X, Z):
            wall(K, L, CA, 'oak', opsA[i], bay=1.35, pil='oak_carved', frieze=.0)
            for o in opsA[i]:
                xc = (o[0] + o[1]) / 2
                if i == 0:                        # portas duplas envidraçadas para o corredor
                    for q in (-1, 1):
                        F_ = (o[1] - o[0]) / 2
                        door_glazed(K, xc + q * F_ / 2, F_, 2.12, -q)
                else:
                    for q in (-1, 1):
                        door_glazed(K, xc + q * .35, .7, 2.12, -q, pane='daylight')
    # janelas arqueadas das laterais do Convés A e do Convés dos Botes
    for i in (1, 3):
        for y0 in (0, BD):
            with side(K, i, X, Z):
                for x in ((4.6, 6.4, 8.2) if i == 1 else (2 * Z - 4.6, 2 * Z - 6.4, 2 * Z - 8.2)):
                    arched_window(K, x, y0 + .9, 1.0, 1.35)
    # parede de vante: vestíbulos dos elevadores ladeando o poço
    with side(K, 2, X, Z):
        for a, b in ((0, X - W2), (X + W2, 2 * X)):
            with K.at(T(a, 0, 0)):
                wall(K, b - a, CA, 'oak', [door(b - a - 1.35 if a == 0 else 1.35, 1.5)], bay=1.35, pil='oak_carved', frieze=0)
                with K.at(T((b - a - 1.35) if a == 0 else 1.35, 0, 0)):
                    lift_gate(K, 1.5, 2.12)
        # parede alta do patamar, do B ao forro dos Botes
        a, b = X - W2, X + W2
        K.quad('oak', (a, B, 0), (b, B, 0), (b, CB, 0), (a, CB, 0))
        K.colbox(X, (B + CB) / 2, -.1, 2 * W2, CB - B, .2)
        for q in (-1, 1):
            for (xa, w) in ((.98, .78), (1.98, .95)):
                x = X + q * xa if q > 0 else X - xa - w
                for y, h in ((ym + .2, .62), (ym + .95, 2.35)):
                    K.panel('oak', x, y, w, h, FIELD)
            for xa in (1.88, 3.0):
                with K.at(T(0, ym, 0)):
                    pilaster(K, 'oak_carved', X + q * xa, CB - ym - .2, .17, 'gold')
        strip(K, 'oak', a, b, CB - .2, CORNICE); dent(K, 'oak', a, b, CB - .135)
        strip(K, 'oak', a, b, ym, BASE); strip(K, 'oak', a, b, ym + .88, RAIL)
        with K.at(T(X, ym + .06, .0)):
            sculpt.honour_glory(K)
        # quadro a óleo do patamar inferior
        with K.at(T(X, B + 1.5, .02)):
            painting(K, 1.5, .95)
        for y, h in ((-1.05, .8), (-2.4, .9)):
            for q in (-1, 1):
                K.panel('oak', X + q * 1.9 - .7, y, 1.4, h, FIELD)
    # ---- lance central (10 espelhos), leque nos primeiros degraus, patamar e lances laterais (7 espelhos)
    flare_steps(K, W0, zl, ym, 10, .30)
    K.box('oak', 0, ym - .09, (zl + Z) / 2, 2 * W2, .18, Z - zl, 0, col=True)
    K.quad(fl, (-W2, ym + .003, Z), (W2, ym + .003, Z), (W2, ym + .003, zl + .06), (-W2, ym + .003, zl + .06))
    K.box('brass', 0, ym + .001, zl + .03, 2 * W2, .008, .05)
    r2 = (BD - ym) / 7
    for sx in (-1, 1):
        a, b = sorted((sx * W1, sx * W2))
        steps(K, a, b, zl, ym, 7, r2, .30, -1)
        # espelho lateral e forro do lance
        zt = zl - 7 * .30
        for x, f in ((sx * W1, -sx), (sx * W2, sx)):                             # banzos
            q = [(ym - .26, zl), (BD - .36, zt), (BD, zt), (ym + .02, zl)]
            for x_, g in ((x - .03, -1), (x + .03, 1)):
                p_ = [(x_, u, v) for u, v in q]
                K.quad('oak', *(p_ if g > 0 else p_[::-1]))
            K.quad('oak', *[(x - .03, q[0][0], q[0][1]), (x - .03, q[1][0], q[1][1]), (x + .03, q[1][0], q[1][1]), (x + .03, q[0][0], q[0][1])])
        q = [(a, ym - .24, zl), (b, ym - .24, zl), (b, BD - .34, zt), (a, BD - .34, zt)]
        K.quad('white', *q[::-1])
        n0 = np.array([0, math.cos(math.atan2(BD - ym, 2.1)), math.sin(math.atan2(BD - ym, 2.1))])
        L_ = math.hypot(BD - ym - .1, 2.1)
        with K.at(T((a + b) / 2, ym - .24, zl), R('x', math.atan2(BD - ym - .1, 2.1)), R('x', PI / 2)):
            for j in range(2):
                K.panel('white', -(b - a) / 2 + .12, -L_ + .1 + j * L_ / 2, b - a - .24, L_ / 2 - .16, PLAIN)
        # balaustradas dos lances laterais: lado do poço central
        banister(K, (sx * W1, ym, zl - .02), (sx * W1, BD, zt), newels=(1, 1))
        # corrimão junto à parede externa do lance
        banister(K, (sx * W2, ym, zl - .02), (sx * W2, BD, zt), newels=(0, 1))
        # painel sob o patamar
        K.quad('oak', *[(sx * W0, A, zl), (sx * W0, A, Z), (sx * W0, ym, Z), (sx * W0, ym, zl)][::sx])
        # lance que desce ao B: 8 espelhos até o patamar inferior
        rb = 1.35 / 8
        steps(K, a, b, zo + .02 + 8 * .27, -1.35, 8, rb, .27, -1)
        q = [(sx * W2, B, zo), (sx * W2, B, Z), (sx * W2, A, Z), (sx * W2, A, zo)]
        K.quad('oak', *(q if sx < 0 else q[::-1])); K.colbox(sx * (W2 + .1), -1.4, (zo + Z) / 2, .2, 2.75, Z - zo)
        # guarda-corpo do poço no Convés A
        banister(K, (sx * W2, A, zo), (sx * W2, A, Z - .1), newels=(1, 0))
    K.box('oak', 0, -1.35 - .09, (3.2 + Z) / 2, 2 * W2, .18, Z - 3.2, 0, col=True)
    K.quad(fl, (-W2, -1.347, Z), (W2, -1.347, Z), (W2, -1.347, 3.2), (-W2, -1.347, 3.2))
    steps(K, -W0, W0, 3.2 - 8 * .28, B, 8, 1.4 / 8, .28, 1)
    for sx in (-1, 1):
        banister(K, (sx * W0, B, 3.2 - 8 * .28), (sx * W0, -1.35, 3.2), newels=(1, 1))
    floor(B, fl, [], -W2 - 1.5, W2 + 1.5, -3.2, 1.2)
    K.box('white', 0, A - .24, -1.1, 2 * W2 + 3, .06, 4.2)
    for x in (-W2 - 1.5, W2 + 1.5):
        with K.at(T(x, B, -3.2 if x > 0 else 1.2), R('y', -PI / 2 if x > 0 else PI / 2)):
            wall(K, 4.4, 2.5, 'oak', bay=1.1, frieze=0)
    with K.at(T(-W2 - 1.5, B, -3.2)):
        wall(K, 2 * W2 + 3, 2.5, 'oak', [(W2 + .7, W2 + 2.3, 0, 2.1)], bay=1.2, frieze=0)
        for q in (-1, 1):
            door_glazed(K, W2 + 1.5 + q * .4, .8, 2.1, -q)
    K.lamp(0, B + 2.0, -1.2, 40)
    # ---- balaustradas curvas do lance central
    for sx in (-1, 1):
        curved_rail(K, sx, W0, zl, ym, 10, .30)
    # pilarete central com o querubim de bronze
    zc = zl - 9.0 * .30
    newel(K, 'oak_carved', 0, .17, zc + .02, 1.02, .24, finial=False)
    with K.at(T(0, 1.245, zc + .02), R('y', PI)):
        sculpt.cherub(K)
    # corrimão central baixo, do querubim até o patamar
    banister(K, (0, .171 + .0, zc + .1), (0, ym, zl + .02), newels=(0, 0))
    newel(K, 'oak_carved', 0, ym, zl + .06, .95, .14, finial=False)
    # ---- galeria do Convés dos Botes: poço de contorno curvo
    zt = zl - 7 * .30
    well = well_curve(W2, zt)
    n = len(well)
    # laje: do contorno do poço até as paredes
    for (y, mat, up, xx) in ((BD, fl, True, X), (BD - .3, 'ceiling', False, X)):
        out = [proj(p, xx, Z) for p in well]
        for i in range(n - 1):
            q = [(well[i][0], y, well[i][1]), (well[i + 1][0], y, well[i + 1][1]), (out[i + 1][0], y, out[i + 1][1]), (out[i][0], y, out[i][1])]
            K.quad(mat, *(q if up else q[::-1]))
            if up:
                K.colquad(*q)
        for sx in (-1, 1):                                                    # cantos traseiros e faixas laterais
            q = [(sx * X, y, -Z), (sx * X, y, zt), (sx * W2, y, zt)]
            a, b = sorted((sx * W2, sx * X))
            q = [(a, y, Z), (b, y, Z), (b, y, zt), (a, y, zt)]
            K.quad(mat, *(q if up else q[::-1]))
            if up:
                K.colquad(*q)
    bnd = [(x, BD, z) for x, z in well]
    prof = [(-.12, -.34), (.02, -.36), (.05, -.3), (.05, -.24), (.08, -.2), (.085, -.12), (.11, -.07), (.12, -.02), (.1, .0), (0, .001)]
    K.sweep('oak_carved', bnd[::-1], [(-u, v) for u, v in prof][::-1])
    for i in range(0, len(bnd) - 1):                                          # folhas de acanto da cornija do poço
        for t in np.arange(0, 1, .33):
            p = np.array(bnd[i]) * (1 - t) + np.array(bnd[i + 1]) * t
            d = np.array(bnd[i + 1]) - bnd[i]; nn = np.array([-d[2], 0, d[0]]) / np.linalg.norm(d)
            K.sphere('oak_carved', *(p + nn * -.09 + [0, -.17, 0]), .042, 6, 4, sy=1.5)
    gallery_rail(K, well, BD)
    for sx in (-1, 1):                                                        # guarda do poço ao longo dos lances laterais
        banister(K, (sx * W2, BD, zt), (sx * W2, BD, Z - .06), newels=(0, 0))
        K.quad('oak', *[(sx * W2, BD - .32, zt), (sx * W2, BD - .32, Z), (sx * W2, BD, Z), (sx * W2, BD, zt)][::sx])
    # ---- colunas em pedestal
    cols = [(-W2 - .16, .45), (W2 + .16, .45), (-1.75, -2.55), (1.75, -2.55), (-5.7, -2.55), (5.7, -2.55), (-5.7, .45), (5.7, .45)]
    for x, z in cols:
        pedestal_column(K, x, z, A, CA - .0)
        if abs(x) > 4 or z < 0:
            pedestal_column(K, x, z, BD, CB - BD)
    # ---- forro do Convés A em caixotões brancos com plafoniers
    beams(K, CA, X, Z, well, zt, W2)
    # ---- Convés dos Botes: paredes, forro e cúpula
    for i, L in ((0, 2 * X), (1, 2 * Z), (3, 2 * Z)):
        with side(K, i, X, Z), K.at(T(0, BD, 0)):
            ops = [door(X, 1.6)] if i == 0 else [door(1.5 if i == 1 else 2 * Z - 1.5, 1.3)]
            wall(K, L, CB - BD, 'oak', ops, bay=1.35, pil='oak_carved', frieze=0)
            for o in ops:
                xc, w = (o[0] + o[1]) / 2, (o[1] - o[0]) / 2
                for q in (-1, 1):
                    door_glazed(K, xc + q * w / 2, w, 2.12, -q, pane='daylight' if i else 'milkglass_soft')
    with side(K, 2, X, Z):
        for a, b in ((0, X - W2), (X + W2, 2 * X)):
            with K.at(T(a, BD, 0)):
                wall(K, b - a, CB - BD, 'oak', [door((b - a) / 2, 1.0)], bay=1.35, pil='oak_carved', frieze=0)
                globals()['door'](K, 'oak', (b - a) / 2, 1.0, 2.12)
    dz, dx = 1.62, 0
    rx, rz = 3.72, 2.95
    ceil_ellipse(K, CB, X, Z, dx, dz, rx * 1.12, rz * 1.12)
    dome(K, CB, dx, dz, rx, rz)
    K.proto('lustre', lambda k: chandelier(k, .4, 3, .95))
    K.put('lustre', T(dx, CB + .42 + .68, dz))
    K.proto('plafon', lambda k: crystal_plafon(k))
    for x in np.arange(-7.4, 7.5, 1.85):
        for z in (-4.2, -2.55 - .0):
            K.put('plafon', T(x, CB, z)); K.lamp(x, CB - .22, z, 8, r=.09)
    for x in (-7.4, -5.6, 5.6, 7.4):
        for z in (-.6, 1.6, 3.8):
            K.put('plafon', T(x, CB, z)); K.lamp(x, CB - .22, z, 8, r=.09)
    # ---- mobília
    K.proto('sofa_blue', lambda k: sofa(k), (1.7, .9, .6)); K.proto('arm_blue', lambda k: armchair(k), (.7, .9, .6))
    K.proto('wicker_chair', lambda k: F.wicker_chair(k), (.7, .9, .6)); K.proto('wicker_table', lambda k: F.round_table(k), (.6, .7, .6))
    K.proto('palm', lambda k: F.palm(k, 1.5, 4), (.4, .6, .4))
    for sx in (-1, 1):
        for z in (-.2, 3.4):
            K.put('sofa_blue', T(sx * (X - .48), 0, z), R('y', -sx * PI / 2))
        K.put('arm_blue', T(sx * (X - .5), BD, -2.2), R('y', -sx * PI / 2)); K.put('sofa_blue', T(sx * (X - .48), BD, .6), R('y', -sx * PI / 2))
        K.put('palm', T(sx * 4.35, 0, 4.4)); K.put('palm', T(sx * 7.9, 0, -4.4)); K.put('palm', T(sx * 7.9, BD, 4.4)); K.put('palm', T(sx * 3.7, BD, 4.5))
        K.put('wicker_table', T(sx * 5.0, 0, -3.9))
        for a in (.6, 2.6, 4.7):
            K.put('wicker_chair', T(sx * 5.0, 0, -3.9), R('y', a), T(0, 0, -.72))
    with K.at(T(-4.2, BD, -Z + .42)):
        piano(K, 'oak')
    K.lamp(0, CB + .8, dz, 190, 'ffe2b8', .8)
    K.lamp(.13, 2.16, zc - .05, 9, 'ffd9a8', .05)
    K.world, K.wstr = (.6, .7, .85), .0
    K.spawn = (0, 0, -4.1, 0)
    K.note(0, 0, -.9, 'Querubim de bronze', 'Segura a tocha elétrica no pilarete central. O original do navio nunca foi recuperado; o modelo segue o do Olympic.')
    K.note(0, ym, 3.9, 'Honra e Glória coroando o Tempo', 'Painel de carvalho entalhado por Charles Wilson. À esquerda a Honra escreve numa tábua; à direita a Glória traz a palma. Era um dos 48 relógios escravos do sistema Magneta.')
    K.portal('reception', 0, B, -1.9, 1.3, 'Descer ao Convés D · Recepção', spawn=(0, 0, 1.4, PI))
    K.portal('lounge', X - 3.2, 0, -Z + .5, 1.0, 'Corredor · Salão da Primeira Classe'); K.portal('smoking', -X + 3.2, 0, -Z + .5, 1.0, 'Corredor · Salão de Fumar')
    K.portal('gym', -X + .6, BD, 3.5, .9, 'Ginásio'); K.portal('deck', X - .6, BD, -3.5, .9, 'Convés dos Botes')
    K.portal('bridge', 5.8, BD, Z - .5, .9, 'Alojamento dos oficiais · Ponte'); K.portal('marconi', -5.8, BD, Z - .5, .9, 'Sala Marconi')


# ---------------------------------------------------------------- peças da escadaria
def floor_plain(K, mat, X, Z, y=0):
    K.quad(mat, (-X, y, Z), (X, y, Z), (X, y, -Z), (-X, y, -Z)); K.colbox(0, y - .1, 0, 2 * X, .2, 2 * Z)


def door_glazed(K, x, w, h, hand, pane='milkglass_soft', mat='oak'):
    """Folha com almofada baixa e nove vidros bisotados."""
    K.box(mat, x, h / 2, -.06, w - .008, h, .05)
    m = .1
    K.panel(mat, x - w / 2 + m, .16, w - 2 * m, h * .3, FIELD, z=-.034)
    gx, gy, gw, gh = x - w / 2 + m, h * .3 + .28, w - 2 * m, h * .7 - .4
    K.panel(mat, gx, gy, gw, gh, PLAIN, fillmat=pane, z=-.034)
    for i in range(1, 3):
        K.box(mat, gx + gw * i / 3, gy + gh / 2, -.03, .02, gh, .02)
    for j in range(1, 4):
        K.box(mat, x, gy + gh * j / 4, -.03, gw, .02, .02)
    hx = x + hand * (w / 2 - .06)
    K.box('brass', hx, 1.05, -.03, .045, .26, .008, .002)
    K.tube('brass', [(hx, 1.08, -.03), (hx, 1.08, .02), (hx - hand * .1, 1.08, .022)], .009, 6)
    for q in (.25, h - .25):
        K.cyl('brass', x - hand * (w / 2 - .005), q, -.03, .008, .09, 6)
    K.colbox(x, h / 2, -.06, w, h, .1)


def arched_window(K, x, y, w, h, frame='oak', pane='daylight'):
    with K.at(T(0, 0, .028)):
        _arched_window(K, x, y, w, h, frame, pane)


def _arched_window(K, x, y, w, h, frame, pane):
    fn = K.arch(w, h, 16)
    K.framed(frame, lambda i: [(p[0], p[1]) for p in fn(i)], [(-.13, 0), (-.13, .03), (-.1, .05), (-.05, .045), (-.02, .03), (0, .03), (.0, .008)], x, y, 0, fill=False)
    pts = [(x + p[0], y + p[1], .009) for p in fn(0)]
    K.poly(pane, pts, [(p[0], p[1]) for p in pts])
    yb = h - w / 2
    for q in (-1, 1):
        K.box(frame, x + q * w / 6, y + yb / 2, .02, .022, yb, .025)
    for j in range(1, 4):
        K.box(frame, x, y + yb * j / 3, .02, w, .022, .025)
    for r in (.24, .5):
        K.tube(frame, [(x + math.cos(a) * w * r * .98, y + yb + math.sin(a) * w * r * .98, .02) for a in np.linspace(0, PI, 13)], .012, 5)
    for a in np.linspace(0, PI, 6)[1:-1]:
        K.rod(frame, (x + math.cos(a) * w * .24, y + yb + math.sin(a) * w * .24, .02), (x + math.cos(a) * w * .49, y + yb + math.sin(a) * w * .49, .02), .011, 5)
    K.box(frame, x, y - .15, .05, w + .34, .05, .12, .012)


def lift_gate(K, w, h):
    """Porta pantográfica do elevador, em bronze, com caixa escura atrás."""
    K.quad('night', (-w / 2, 0, -.15), (w / 2, 0, -.15), (w / 2, h, -.15), (-w / 2, h, -.15))
    n = 9
    for i in range(n + 1):
        x = -w / 2 + w * i / n
        K.box('bronze', x, h / 2, -.05, .02, h, .02)
    for i in range(n):
        for j in range(7):
            for q in (0, 1):
                a, b = -w / 2 + w * i / n, -w / 2 + w * (i + 1) / n
                K.rod('bronze', (a, h * (j + q) / 7, -.045), (b, h * (j + 1 - q) / 7, -.045), .005, 4)
    K.colbox(0, h / 2, -.1, w, h, .1)
    K.box('oak_carved', 0, h + .24, .03, w + .3, .22, .06, .015)
    K.lathe('milkglass', [(.001, -.14), (.07, -.11), (.1, -.03), (.1, 0)], 16, 0, h + .2, .15)


def painting(K, w, h, sea=True):
    K.panel('gold', -w / 2 - .12, -h / 2 - .12, w + .24, h + .24, [(0, 0), (0, .05), (.03, .07), (.07, .05), (.09, .055), (.12, .02)], fillmat='canvas_sea')


def flare_steps(K, W, zl, ym, n, run):
    """Lance central: degraus 0..n-1, com os quatro primeiros em leque curvo."""
    rise = ym / n
    for i in range(n):
        z0 = zl - run * (n - i)
        y = rise * (i + 1)
        f = 1.15 * max(0, 1 - i / 4.0) ** 1.7
        bow = .34 * max(0, 1 - i / 4.5) ** 1.3
        zf = z0 - bow
        ww = W + f
        N = 24
        front = []
        for k in range(N + 1):
            t = -1 + 2 * k / N
            front.append((t * ww, z0 - .02 - bow * (1 - t * t) ** .5 if bow > .01 else z0 - .02))
        back = [(p[0], z0 + run + .02) for p in front]
        K.grid('lino_stairs' if i else 'lino_stairs', [[(p[0], y + .0015, p[1] + .055), (q[0], y + .0015, q[1])] for p, q in zip(front, back)], flip=True)
        K.grid('oak', [[(p[0], y, p[1]), (p[0], y, p[1] + .07)] for p in front], flip=True)
        K.grid('brass', [[(p[0] * .99, y + .003, p[1] + .03), (p[0] * .99, y + .003, p[1] + .062)] for p in front], flip=True)
        K.tube('oak', [(p[0], y - .02, p[1] + .004) for p in front], .021, 8)
        K.grid('oak', [[(p[0], y - rise, p[1] + .03), (p[0], y - .02, p[1] + .03)] for p in front], flip=True)
        for sx in (-1, 1):
            K.quad('oak', *[(sx * ww, y - rise, front[0][1]), (sx * ww, y - rise, z0 + run), (sx * ww, y, z0 + run), (sx * ww, y, front[0][1])][::sx])
    K.colquad((-W - .5, 0, zl - run * n - .2), (W + .5, 0, zl - run * n - .2), (W, ym, zl), (-W, ym, zl))


def rail_path(K, pts, h=.92, wood='oak', iron='wrought', curb=.16):
    """Balaustrada sobre polilinha 3D: base, painel de ferro e corrimão contínuos."""
    P_ = np.array(pts, float)
    K.sweep(wood, P_, [(-.055, 0), (-.055, curb), (-.07, curb), (-.07, curb + .03), (.07, curb + .03), (.07, curb), (.055, curb), (.055, 0)])
    handrail(K, wood, P_ + [0, h, 0], .11, .075)
    d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P_[:, [0, 2]], axis=0), axis=1))])
    L = d[-1]
    G = Kit(); grille(G, L, h - curb - .1, curb + .03, iron)
    for m, g in G.g.items():
        v = np.concatenate(g['v'])
        s = np.clip(v[:, 0], 0, L - 1e-6)
        i = np.clip(np.searchsorted(d, s, 'right') - 1, 0, len(P_) - 2)
        t = ((s - d[i]) / (d[i + 1] - d[i]))[:, None]
        p = P_[i] * (1 - t) + P_[i + 1] * t
        tg = P_[i + 1] - P_[i]; tg[:, 1] = 0; tg /= np.linalg.norm(tg, axis=1)[:, None]
        nn = np.stack([-tg[:, 2], 0 * s, tg[:, 0]], 1)
        w = p + nn * v[:, 2:3]; w[:, 1] += v[:, 1]
        K.raw(m, w, g['f'], g['uv'])
    for i in range(len(P_) - 1):
        c = (P_[i] + P_[i + 1]) / 2; e = P_[i + 1] - P_[i]
        with K.at(T(*c), R('y', math.atan2(-e[2], e[0]))):
            K.colbox(0, h / 2, 0, math.hypot(e[0], e[2]), h + .1, .1)


def curved_rail(K, sx, W, zl, ym, n, run):
    """Balaustrada externa do lance central, que abre em voluta até o pilarete."""
    rise = ym / n
    pts = []
    for t in np.linspace(0, 1, 17):
        s = 1 - t
        z = zl - run * n * t
        f = 1.15 * max(0, (t - .62) / .38) ** 1.7
        pts.append((sx * (W + f), rise + (ym - rise) * s if t < 1 else rise, z))
    pts = [(x, max(.17, y), z) for x, y, z in pts]
    pts = pts[::-1]
    if sx < 0:
        rail_path(K, pts)
    else:
        rail_path(K, pts)
    p = pts[0]
    K.box('oak', p[0], .09, p[2] - .06, .34, .18, .34, .02)
    newel(K, 'oak_carved', p[0], .17, p[2] - .06, 1.1, .2)


def well_curve(W2, zt):
    """Contorno do poço no Convés dos Botes: ombros em S e fundo elíptico, de boreste a bombordo."""
    pts = [(-W2, zt)]
    for t in np.linspace(0, 1, 33):
        a = PI + PI * t
        pts.append((math.cos(a) * W2, zt - .55 + math.sin(a) * 2.35))
    pts.append((W2, zt))
    return pts


def proj(p, X, Z):
    """Projeta radialmente um ponto do poço no retângulo externo de ré."""
    cx, cz = 0, 1.0
    dx, dz = p[0] - cx, min(-1e-3, p[1] - cz)
    k = min(X / max(1e-6, abs(dx)), (Z + cz) / max(1e-6, -dz))
    q = [cx + dx * k, cz + dz * k]
    if abs(p[1] - 1.0) < .02:
        q = [math.copysign(X, p[0]), p[1]]
    return q


def gallery_rail(K, well, y):
    pts = [(x, y, z) for x, z in well]
    rail_path(K, pts)
    for i in (0, 9, 17, 25, len(well) - 1):
        if i not in (0, len(well) - 1):
            newel(K, 'oak_carved', pts[i][0], y, pts[i][2], 1.0, .15)


def pedestal_column(K, x, z, y, H):
    """Coluna de carvalho canelada sobre pedestal almofadado (como na gravura de 1912)."""
    w = .3
    K.box('oak', x, y + .06, z, w + .1, .12, w + .1, .015); K.box('oak', x, y + .52, z, w, .84, w, .012)
    K.box('oak', x, y + .96, z, w + .09, .06, w + .09, .015)
    for i in range(4):
        with K.at(T(x, y, z), R('y', i * PI / 2), T(0, 0, w / 2)):
            K.panel('oak_carved', -.11, .2, .22, .62, PLAIN)
    column(K, 'oak', x, z, H - .99, .075, 'gold', 14, y=y + .99, col=False)
    K.colbox(x, y + H / 2, z, w, H, w)


def beams(K, y, X, Z, well, zt, W2):
    """Forro branco do Convés A: vigas acompanhando a estrutura e molduras por tramo."""
    for x in (-5.7, 5.7, -1.75, 1.75):
        z1 = Z if abs(x) > 3 else -1.6
        K.box('white', x, y - .1, (-Z + z1) / 2, .24, .22, z1 + Z, .02)
        K.sweep('oak_carved', [(x - .12, y - .2, -Z), (x - .12, y - .2, z1)][::-1], [(0, 0), (.03, .02), (.05, .07), (.05, .1)])
        K.sweep('oak_carved', [(x + .12, y - .2, -Z), (x + .12, y - .2, z1)], [(0, 0), (.03, .02), (.05, .07), (.05, .1)])
    K.box('white', 0, y - .1, -2.55, 2 * X, .22, .24, .02)
    for sx in (-1, 1):
        K.box('white', sx * (X + W2) / 2, y - .1, .45, X - W2, .22, .24, .02)
    K.proto('plafon_a', lambda k: F.ceiling_lamp(k, .16))
    spots = []
    for x0, x1, z0, z1 in [(-X, -5.82, -Z, -2.67), (-5.58, -1.87, -Z, -2.67), (-1.63, 1.63, -Z, -2.67), (1.87, 5.58, -Z, -2.67), (5.82, X, -Z, -2.67),
                           (-X, -5.82, -2.43, .33), (5.82, X, -2.43, .33), (-X, -5.82, .57, Z), (5.82, X, .57, Z), (-5.58, -3.35, .57, Z), (3.35, 5.58, .57, Z)]:
        nx = max(1, round((x1 - x0) / 1.4)); nz = max(1, round((z1 - z0) / 1.5))
        for i in range(nx):
            for j in range(nz):
                a, b = x0 + (x1 - x0) * i / nx + .08, z0 + (z1 - z0) * j / nz + .08
                w, h = (x1 - x0) / nx - .16, (z1 - z0) / nz - .16
                with K.at(T(a, y + .015, b + h), R('x', PI / 2), S(1, 1, 1)):
                    K.panel('white', 0, 0, w, h, [(0, 0), (0, .02), (.03, .035), (.07, .02), (.1, .0)], fill=False)
                if (i + j) % 2 == 0:
                    K.put('plafon_a', T(a + w / 2, y + .01, b + h / 2)); K.lamp(a + w / 2, y - .24, b + h / 2, 9, r=.08)


def ceil_ellipse(K, y, X, Z, cx, cz, rx, rz, mat='ceiling'):
    """Forro retangular com abertura elíptica."""
    n = 96
    E = [(cx + math.cos(TAU * i / n) * rx, cz + math.sin(TAU * i / n) * rz) for i in range(n)]
    O = []
    for i in range(n):
        a = TAU * i / n
        c, s = math.cos(a), math.sin(a)
        k = min((X - cx) / c if c > 1e-6 else ((-X - cx) / c if c < -1e-6 else 1e9), (Z - cz) / s if s > 1e-6 else ((-Z - cz) / s if s < -1e-6 else 1e9))
        O.append((cx + c * k, cz + s * k))
    for i in range(n):
        j = (i + 1) % n
        K.quad(mat, (E[i][0], y, E[i][1]), (E[j][0], y, E[j][1]), (O[j][0], y, O[j][1]), (O[i][0], y, O[i][1]))
    for sx in (-1, 1):
        for sz in (-1, 1):
            p = [q for q in O if q[0] * sx > 0 and (q[1] - cz) * sz > 0]
            a = min(p, key=lambda q: abs(q[0] - sx * X) + abs(abs(q[1]) - Z) * .0 - abs(q[1]) * .0 + abs(q[1] - sz * Z) * .0)
            on_x = [q for q in p if abs(abs(q[0]) - X) < 1e-6]; on_z = [q for q in p if abs(abs(q[1]) - Z) < 1e-6]
            if on_x and on_z:
                a = max(on_x, key=lambda q: q[1] * sz); b = max(on_z, key=lambda q: q[0] * sx)
                t = [(a[0], y, a[1]), (sx * X, y, sz * Z), (b[0], y, b[1])]
                K.poly(mat, t if sx * sz > 0 else t[::-1])


def piano(K, wood='mahogany'):
    """Piano vertical Steinway com banqueta; costas na parede, frente +z."""
    K.box(wood, 0, .62, -.08, 1.5, 1.24, .3, .015, col=True); K.box(wood, 0, 1.26, -.06, 1.58, .05, .38, .015)
    K.box(wood, 0, .66, .2, 1.5, .1, .34, .015, col=True)
    for x in (-.68, .68):
        K.lathe(wood, [(.05, 0), (.035, .05), (.055, .2), (.03, .5), (.055, .61)], 14, x, 0, .3)
        K.box(wood, x * 1.04, .78, .18, .07, .14, .3, .015)
    for a in (-.72, .02):
        K.panel(wood, a, .84, .7, .36, FIELD, z=.07)
    K.panel(wood, -.7, .08, 1.4, .46, FIELD, z=.07)
    n = 52
    for i in range(n):
        x = -.62 + 1.24 * (i + .5) / n
        K.box('porcelain', x, .722, .25, 1.24 / n - .0015, .02, .15, .001)
        if i % 7 in (0, 1, 3, 4, 5):
            K.box('bakelite', x + .62 / n, .737, .215, .011, .02, .09, .002)
    K.box(wood, 0, .95, .1, .7, .02, .06); K.box('paper', -.12, 1.07, .1, .22, .28, .004); K.box('paper', .12, 1.07, .1, .22, .28, .004)
    for x in (-.5, .5):
        with K.at(T(x, 1.0, .08)):
            F.sconce(K, 1, 'brass')
    with K.at(T(0, 0, .75)):
        K.lathe(wood, [(.2, 0), (.05, .06), (.035, .3), (.06, .42), (.2, .44)], 20); K.lathe('velvet_red', [(.2, .44), (.2, .48), (0, .5)], 24)


def props_test(K):
    """Mostruário dos modelos importados."""
    K.box('white_matte', 0, -.05, 0, 12, .1, 6); K.box('white_matte', 0, 2, 2, 12, 4, .1)
    N = ['GreenChair_01', 'ArmChair_01', 'Sofa_01', 'sofa_02', 'round_wooden_table_01', 'side_table_01', 'ClassicNightstand_01', 'potted_plant_02']
    for i, n in enumerate(N):
        K.ph(n, T(-4.4 + i * 1.3 + (.3 if i > 2 else 0) + (.5 if i > 3 else 0) - (.3 if i > 4 else 0), 0, 0), R('y', PI))
    for i, n in enumerate(['Chandelier_02', 'Chandelier_03', 'mantel_clock_01', 'ornate_mirror_01', 'fancy_picture_frame_01', 'tea_set_01', 'book_encyclopedia_set_01', 'vintage_suitcase']):
        K.ph(n, T(-4.4 + i * 1.25, 2.6 if i == 1 else 1.7, .8), R('y', PI))
    K.lamp(0, 4, -4, 400, r=.6); K.world, K.wstr = (1, 1, 1), .5
