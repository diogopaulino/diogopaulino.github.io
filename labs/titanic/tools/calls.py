"""As duas escalas: Cherbourg ao anoitecer de 10 de abril e Queenstown no dia 11. Origem no meio do Titanic fundeado (z = proa, x = bombordo).

Cherbourg: enseada fechada pela grande digue, ancoradouro perto do Fort Central; à terra vão o Nomadic (67,3 × 11,3 m) e o Traffic (53,5 × 10,7 m).
Queenstown: fundeadouro externo de Roches Point, com o farol branco, e os vapores de rodas Ireland e America (1891).
As silhuetas da cidade, dos fortes e dos vapores de rodas são reconstituição; as medidas do Ireland e do America não foram confirmadas.
"""
import math
import random
import numpy as np
from kit import T, R
import fittings as F
import town

PI, TAU = math.pi, math.tau
rnd = random.Random(1011)


def noise(seed):
    g = np.random.default_rng(seed).random((64, 64))
    def f(x, y):
        i, j = math.floor(x), math.floor(y); u, v = x - i, y - j; u, v = u * u * (3 - 2 * u), v * v * (3 - 2 * v); q = lambda a, b: g[a % 64, b % 64]
        return (q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - v) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * v
    return lambda x, y: (f(x, y) + f(x * 2.1 + 7, y * 2.1) * .5 + f(x * 4.3, y * 4.3 + 3) * .25) / 1.75


def headland(K, cx, cz, rx, rz, h, seed, na=200, tilt=.3, a0=0.):
    """Cabo com pasto em cima, falésia de rocha com reentrâncias e pedras soltas na rebentação. Devolve a função de altura do topo."""
    n = noise(seed); m = noise(seed + 1)
    def edge(a):                                                               # ruído em metros do contorno: enseadas largas e gretas estreitas
        x, z = math.cos(a) * rx, math.sin(a) * rz; return .78 + .3 * n(x / 170 + 9, z / 170 + 9) + .09 * m(x / 38 + 9, z / 38 + 9)
    top = lambda x, z: h * (.72 + .5 * n(x / 90 + 5, z / 90 + 5)) * (1 + tilt * math.cos(math.atan2(z, x) - a0) * min(1, math.hypot(x / rx, z / rz)))
    P = lambda a, t: (math.cos(a) * rx * edge(a) * t, math.sin(a) * rz * edge(a) * t)
    A = np.linspace(0, TAU, na + 1); g = []
    for t in np.linspace(0, .84, 9):
        g.append([(cx + x, top(x, z) * (1 - .22 * (t / .84) ** 4), cz + z) for x, z in (P(a, t) for a in A)])
    K.grid('q_field', g, flip=True); rows = [g[-1]]
    for i, (out, k) in enumerate(((3, .86), (5, .66), (10, .5), (13, .32), (20, .17), (27, .06), (38, -.03), (60, -.2))):
        r = []
        for a in A:                                                            # patamares: cada estrato avança ou recua sozinho
            x, z = P(a, .84); q = math.hypot(x, z); o = out + 13 * (m(x / 24 + i * 5, z / 24) - .5) + 7 * (n(x / 9 + i * 3, z / 9) - .5) * (k > 0); f = 1 + max(1.5, o) / q
            r.append((cx + x * f, top(x, z) * .78 * k * (.86 + .3 * m(x / 30 + 3, z / 30 + i)) if k > 0 else k * 25, cz + z * f))
        rows.append(r)
    K.grid('q_rock', rows, flip=True)
    for _ in range(int(na * .6)):                                              # matacões na linha d'água
        a = rnd.random() * TAU; x, z = P(a, .84); f = 1 + rnd.uniform(26, 50) / math.hypot(x, z); x, z = x * f, z * f; s = rnd.uniform(1.2, 4.6)
        ring = lambda y, k: [(cx + x + math.cos(b) * s * k * rnd.uniform(.75, 1.2), y, cz + z + math.sin(b) * s * k * rnd.uniform(.75, 1.2)) for b in np.linspace(0, TAU, 7)[:-1]]
        K.rings('q_rock', [ring(-2, 1.1), ring(.2, 1), ring(s * .45, .72), ring(s * .62, .2)], fill=True)
    def ground(x, z):
        x -= cx; z -= cz; e = edge(math.atan2(z / rz, x / rx)); t = math.hypot(x / rx, z / rz) / e; return top(x, z) * (1 - .22 * (t / .84) ** 4) if t < .83 else math.nan   # nan = fora do pasto
    return ground


def tower(K, x, y, z, h, r0, r1, mat='q_lime', light='lamp_white', stripe=None):
    """Farol: fuste que afina, janelinhas, galeria com guarda, lanterna envidraçada e cúpula."""
    K.lathe(mat, [(r0 * 1.12, -1), (r0 * 1.12, .5), (r0, .7), (r1, h - .5), (r1 + .5, h - .3), (r1 + .5, h), (0, h)], 20, x, y, z)
    if stripe:
        K.lathe(stripe, [(r0 + (r1 - r0) * .5 + .02, h * .45), (r0 + (r1 - r0) * .68 + .02, h * .64)], 20, x, y, z)
    for k in range(int(h / 4)):
        K.box('q_pane', x, y + 2.4 + k * 4, z + r0 + (r1 - r0) * (2.4 + k * 4) / h, .6, 1., .2)
    for v in (.45, .9):
        K.tube('white_s', [(x + (r1 + .42) * math.cos(a), y + h + v, z + (r1 + .42) * math.sin(a)) for a in np.linspace(0, TAU, 15)[:-1]], .03, 3, close=True)
    for a in np.linspace(0, TAU, 13)[:-1]:
        K.rod('white_s', (x + (r1 + .42) * math.cos(a), y + h, z + (r1 + .42) * math.sin(a)), (x + (r1 + .42) * math.cos(a), y + h + .95, z + (r1 + .42) * math.sin(a)), .02, 3)
        K.rod('white_s', (x + r1 * .72 * math.cos(a), y + h, z + r1 * .72 * math.sin(a)), (x + r1 * .72 * math.cos(a), y + h + 2.6, z + r1 * .72 * math.sin(a)), .04, 3)
    K.lathe(light, [(.5, .5), (.7, 1.3), (.5, 2.1)], 10, x, y + h, z); K.lathe('white_s', [(r1 * .8, 2.6), (r1 * .8, 2.8), (r1 * .5, 3.5), (.16, 3.9), (.2, 4.2), (0, 4.4)], 14, x, y + h, z)


def cottage(K, x, y, z, ry, w=11., d=6., h=3., floors=1):
    """Casa caiada com telhado de ardósia, chaminés nas empenas e janelas de guilhotina."""
    H = h * floors; t = H + d / 2 * .8; n = max(3, int(w / 2.6)) | 1
    with K.at(T(x, y, z), R('y', ry)):
        for zz, a in ((0, 0), (-d, PI)):
            with K.at(T(-w / 2 if a == 0 else w / 2, 0, zz), R('y', a)):
                holes = []
                for f in range(floors):
                    for i in range(n):
                        c = (i + .5) * w / n; holes.append((c - .5, c + .5, .05, 2.1, 'd') if f == 0 and i == n // 2 else (c - .5, c + .5, f * h + .9, f * h + 2.3, 'w'))
                town.wall(K, 'q_lime', w, H, holes, deep=.2, arch=0, kind=1, head=None)
        for s in (-1, 1):
            K.poly('q_lime', [(s * w / 2, 0, 0), (s * w / 2, 0, -d), (s * w / 2, H, -d), (s * w / 2, t, -d / 2), (s * w / 2, H, 0)]); town.chimney(K, s * (w / 2 - .5), t - .6, -d / 2, .8, .7, 1.7, 2, 'q_lime')
        town.slates(K, (-w / 2 - .2, H - .1, .3), (w / 2 + .2, H - .1, .3), (w / 2 + .2, t, -d / 2), (-w / 2 - .2, t, -d / 2)); town.slates(K, (-w / 2 - .2, H - .1, -d - .3), (w / 2 + .2, H - .1, -d - .3), (w / 2 + .2, t, -d / 2), (-w / 2 - .2, t, -d / 2))


def stonewall(K, pts, top, h=1.3, w=.6):
    for (a, b), (c, d) in zip(pts[:-1], pts[1:]):
        m = max(1, int(math.dist((a, b), (c, d)) / 14))
        for i in range(m):
            p, q = [(a + (c - a) * t, b + (d - b) * t) for t in (i / m, (i + 1) / m)]; u = np.array([q[1] - p[1], 0, p[0] - q[0]], float); u *= w / 2 / np.linalg.norm(u)
            if math.isnan(top(*p) + top(*q)):
                continue
            A, B = np.array([p[0], top(*p) - .4, p[1]]), np.array([q[0], top(*q) - .4, q[1]]); H = np.array([0, h + .4, 0])
            K.quad('q_rock', A - u, B - u, B - u + H, A - u + H); K.quad('q_rock', A + u, B + u, B + u + H, A + u + H); K.quad('q_rock', A - u + H, B - u + H, B + u + H, A + u + H)


def fort(K, x, z, rx, rz, h, y=0., tiers=2, ports=22, roof=True):
    """Forte de granito sobre a digue: planta oval, casamatas em arco, cordão, parapeito com canhoneiras, quartel e mastro de sinais."""
    E = lambda a, k=1.: (x + rx * k * math.cos(a), z + rz * k * math.sin(a)); A = np.linspace(0, TAU, ports * 2 + 1)
    ring = lambda k, yy: [(E(a, k)[0], y + yy, E(a, k)[1]) for a in A[:-1]]
    K.rings('q_rock', [ring(1.26, -6), ring(1.18, 1), ring(1.06, 3.2)]); K.rings('q_stone', [ring(1.05, 2.6), ring(1.0, 3.4), ring(.985, h)]); K.rings('q_ashlar', [ring(1.02, h), ring(1.02, h + .5), ring(.99, h + .5)]); K.rings('q_stone', [ring(.99, h + .5), ring(.99, h + 2.), ring(.93, h + 2.), ring(.93, h + .4)]); K.poly('q_stone', ring(.93, h + .4)[::-1])
    for i in range(ports):
        a = (i + .5) * TAU / ports; px, pz = E(a); nx, nz = math.cos(a) / rx, math.sin(a) / rz; ry = math.atan2(nx, nz)
        for f in range(tiers):
            with K.at(T(px, y + 4.6 + f * (h - 4) / tiers, pz), R('y', ry)):
                w = 1.5; P = [(-w, 0)] + [(-w * math.cos(b), 1.6 + w * math.sin(b)) for b in np.linspace(0, PI, 8)] + [(w, 0)]
                K.poly('dark', [(p, q, .06) for p, q in P]); K.tube('q_ashlar', [(p, q, .06) for p, q in P], .22, 4)
                if rnd.random() < .3:
                    K.box('port_warm', 0, 1.5, .12, 1., 1.1, .05)
    if roof:
        cottage(K, x + rx * .12, y + h + .4, z + rz * .3, .2, min(rx, rz) * 1.1, 8, 3.2, 2); K.tube('white_s', [(x - rx * .4, y + h, z), (x - rx * .4, y + h + 17, z)], .16, 5); K.tube('white_s', [(x - rx * .4, y + h + 12, z - 3.4), (x - rx * .4, y + h + 12, z + 3.4)], .09, 4)


def digue(K, x, z0, z1, h=8.):
    """A grande digue de Cherbourg: enrocamento, muralha de granito inclinada, passadiço e parapeito do lado do mar."""
    n = noise(4); Z = np.linspace(z0, z1, int((z1 - z0) / 16)); X = lambda z: x - ((z - (z0 + z1) / 2) / 900) ** 2 * 60
    for s in (1, -1):
        g = []
        for i, z in enumerate(Z):
            g.append([(X(z) + s * (17 + 3 * n(i * .7, 1)), -6, z), (X(z) + s * (11.5 + 3.4 * n(i * .9, 5)), .4 + 1.5 * n(i * 1.3, 9), z), (X(z) + s * (7.4 + 1.6 * n(i * 1.1, 13)), 1.9 + 1.3 * n(i * 1.7, 17), z), (X(z) + s * 6.2, 2.6, z)])
        K.grid('q_rock', g, flip=s < 0); K.grid('q_stone', [[(X(z) + s * 6.2, 2.2, z), (X(z) + s * 4.6, h, z)] for z in Z], flip=s < 0)
    K.grid('granite', [[(X(z) - 4.7, h, z), (X(z) + 4.7, h, z)] for z in Z]); K.grid('q_stone', [[(X(z) - 4.6, h, z), (X(z) - 4.6, h + 2.4, z), (X(z) - 3.4, h + 2.4, z), (X(z) - 3.4, h, z)] for z in Z])
    for z in np.arange(z0, z1, 130):
        K.tube('iron', [(X(z) + 3.6, h, z), (X(z) + 3.6, h + 4.4, z)], .09, 4); K.lathe('lamp_deck', [(.05, 4.3), (.42, 4.6), (.42, 5.2), (0, 5.5)], 6, X(z) + 3.6, h, z)
    return X


def nomadic(K, S, letter, name, traffic=False):
    """Barco auxiliar da White Star: casco preto com filete, salão envidraçado, tijupá aberto com bancos, passadiço à frente da chaminé ocre."""
    k = S.L / 67.3; S.hull(.35, .55); S.ports(1.55, -26 * k, 26 * k, 3.1, .15, .75)
    S.house(-22 * k, 21 * k, S.B * .40, 3.3, 2.5, 1.9, .85, .55, round_=2.4, win=(1.0, 1.0), posts=True)
    if not traffic:
        S.house(-12 * k, 15 * k, S.B * .27, 5.9, 2.3, 1.8, .7, 1.5, round_=1.6, win=(.8, .9), posts=True)
    y = 5.9 if traffic else 8.3; b = 12 * k
    S.house(b - 4, b + 1.5, 2.3, y, 2.3, 1.2, .5, .5, round_=1.1, win=(.8, .85)); K.box('teak', 0, y + 3.0, b + 1.3, 9.4, .9, .07); K.box('teak', 0, y + 2.45, b, 9.4, .08, 1.6)   # asa do passadiço
    S.funnel(0, y - .4, y + 10.4 * k + 1, 1.45, 'buff_f', 'band', 2.7, rake=.03, ez=1.25); S.mast(24 * k, 3.4, 19 * k + 2, .17, shroud=False); S.mast(-23 * k, 3.4, 17 * k + 2, .15, shroud=False)
    for z in (-9 * k, -15 * k):
        for s in (-1, 1):
            with K.at(T(s * S.B * .33, y + (.05 if traffic else -2.4), z), R('y', PI / 2 * s)):
                F.bench(K, 3.4)
    for z in (-10 * k,) if traffic else (-7, -14):
        for s in (-1, 1):
            with K.at(T(s * 3.1, y + .5, z)):
                F.boat(K, 6.4, 1.9, .8, strakes=5, canvas=True)
    for x, z in ((1.7, 5), (-1.7, 5), (1.7, -5), (-1.7, -5)):
        with K.at(T(x, y, z * k)):
            F.cowl(K, .26, 1.5)
    for s in (-1, 1):
        letter(K, S, 'white_s', name, S.L / 2 - 2.6, 2.3, .42, s)
        for z in np.linspace(-20, 20, 7) * k:
            K.tube('rope_f', [S.P(z, 2.5, s, .13), S.P(z, 1.1, s, .2)], .16, 6)
    K.lathe('lamp_white', [(0, -.12), (.12, 0), (0, .12)], 8, 0, 15 * k + 2, 24 * k)


def paddler(K, S, letter, name):
    """Vapor de rodas de Queenstown: chaminé alta, caixas das rodas com leque de venezianas, convés corrido cheio de gente."""
    S.hull(.3, .5); S.ports(1.3, -15, 15, 2.8, .13, .1); S.house(-16, -4, 2.3, 2.5, 2.2, 1.7, .1, .5, win=(.7, .8)); S.house(4.5, 9, 1.9, 2.5, 2.2, 1.5, .1, .4, round_=1., win=(.7, .8))
    S.funnel(1.2, 2.4, 13.6, .82, 'band', 'band', 1.2, rake=.05); S.mast(14, 2.6, 15, .13, shroud=False)
    K.box('white_s', 0, 5.7, 3.6, 9.8, .1, 2.2); [K.tube('white_s', [(-4.9, 5.75 + v, q), (4.9, 5.75 + v, q)], .025, 3) for v in (.45, .95) for q in (2.55, 4.65)]; K.box('teak', 0, 6.35, 4.6, 2.2, 1.2, .08)
    for s in (-1, 1):
        x0, x1 = s * (S.B / 2 - .25), s * (S.B / 2 + 2.3); r = 3.35; A = np.linspace(0, PI, 17); arc = lambda k, x: [(x, 1.0 + r * k * math.sin(a), 1 + r * k * 1.05 * math.cos(a)) for a in A]
        K.rings('hull_b', [arc(1, x0), arc(1, x1)], close=False); K.rings('white_s', [arc(1.0, x1 + s * .02), arc(.9, x1 + s * .02)], close=False); K.poly('white_s', arc(.9, x1)); K.poly('brass_b', [(x1 + s * .05, 1.0 + .85 * math.sin(a), 1 + .85 * math.cos(a)) for a in A])
        for a in np.linspace(.12, PI - .12, 15):
            c, q = math.cos(a), math.sin(a); K.rod('hull_f', (x1 + s * .03, 1 + .95 * q, 1 + .95 * c), (x1 + s * .03, 1 + 2.9 * q, 1 + 2.95 * c), .1, 3)
        K.box('white_s', (x0 + x1) / 2, .95, 1, 2.6, .22, 13); K.lathe('dark', [(0, -.2), (2.5, -.2), (2.5, .2), (0, .2)], 12, 0, -9, 0)
        for z in np.linspace(-17, -5, 5):
            with K.at(T(s * 2.75, 2.5, z), R('y', PI / 2 * s)):
                F.bench(K, 2.2)
        letter(K, S, 'white_s', name, S.L / 2 - 2, 1.5, .34, s)
        P = [S.P(z, S.f + S.sheer(z), s, -.12) for z in np.linspace(-20, 20, 21)]
        for v in (.4, .75, 1.05):
            K.tube('white_s', [p + [0, v, 0] for p in P], .025, 3)
        for p in P:
            K.rod('white_s', p, p + [0, 1.05, 0], .022, 3)


def plank(K, x0, x1, y0, y1, z, w=1.5):
    """Prancha entre o barco auxiliar e a porta do casco, com corrimão."""
    K.quad('case_w', (x0, y0, z - w / 2), (x1, y1, z - w / 2), (x1, y1, z + w / 2), (x0, y0, z + w / 2)); K.quad('case_w', (x0, y0 - .1, z - w / 2), (x1, y1 - .1, z - w / 2), (x1, y1 - .1, z + w / 2), (x0, y0 - .1, z + w / 2))
    for q in (-w / 2, w / 2):
        [K.tube('white_s', [(x0, y0 + v, z + q), (x1, y1 + v, z + q)], .025, 4) for v in (.5, 1.)]; [K.rod('white_s', (x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z + q), (x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + 1, z + q), .025, 4) for t in (0, .33, .66, 1)]


def build(kit, Ship, letter, pts):
    # ---- Cherbourg
    K = kit('nomadic')
    with K.at(T(-20.9, 0, 22)):
        nomadic(K, Ship(K, 67.3, 11.3, 2.4, 3.2, (1.3, .7)), letter, 'NOMADIC')
    plank(K, -16.8, -13.9, 5.9, 6.6, 30)
    with K.at(T(20.6, 0, -34), R('y', PI)):
        nomadic(K, Ship(K, 53.5, 10.7, 2.1, 3.1, (1.1, .6)), letter, 'TRAFFIC', True)
    plank(K, 16.6, 13.9, 5.9, 6.3, -40)
    pts['cherbourg'] = [dict(name='Convés do Nomadic', x=[-24.6, -17.4], y=8.32, z=[-1, 18], n=46, face=1.571), dict(name='Popa do Nomadic', x=[-24, -18], y=5.92, z=[-2, 10], n=26, face=1.571), dict(name='Convés do Traffic', x=[17.6, 23.6], y=5.92, z=[-50, -22], n=58, face=-1.571)]
    K = kit('cherbourg'); X = digue(K, -640, -1850, 1850); fort(K, -640, 60, 62, 88, 15, 0, 2, 26); fort(K, X(-1850) - 4, -1850, 50, 60, 13, 0, 2, 20); fort(K, X(1850) - 4, 1850, 50, 60, 13, 0, 2, 20); tower(K, -650, 15, 90, 11, 2.2, 1.5); tower(K, X(-1850), 13, -1850, 16, 2.4, 1.6)
    pol = lambda r, a: (r * math.sin(a), r * math.cos(a)); face = lambda a: a + PI
    for i, a in enumerate(np.arange(1.42, 2.62, .036)):                        # cidade em anfiteatro atrás do cais
        for j in range(5):
            if rnd.random() < (.94 - j * .13):
                r = 1980 + j * 46 + rnd.uniform(-10, 10); x, z = pol(r, a + rnd.uniform(-.006, .006)); town.row(K, x, z, face(a) + rnd.uniform(-.1, .1), rnd.choice((11, 13, 14)), 3.2 + j * 3.4)
    for a in np.arange(1.40, 2.64, .012):                                      # cais, lampiões acesos e enrocamento
        (x, z), (u, v) = pol(1930, a), pol(1930, a + .012); K.quad('q_stone', (x, -5, z), (u, -5, v), (u, 3.4, v), (x, 3.4, z)); (p, q), (s, t) = pol(2010, a), pol(2010, a + .012); K.quad('q_setts', (x, 3.4, z), (u, 3.4, v), (s, 3.6, t), (p, 3.6, q))
        K.lathe('lamp_deck', [(.05, 5.6), (.8, 6.2), (.8, 7), (0, 7.6)], 5, x * 1.004, 0, z * 1.004); K.rod('iron', (x * 1.004, 3.4, z * 1.004), (x * 1.004, 5.8, z * 1.004), .1, 3)
    for a, h, sp in ((1.76, 24, 0), (2.18, 30, 1)):
        x, z = pol(2085, a); town.church(K, x, z, face(a), h, 30, 6, scaffold=False)
    for a in (1.58, 1.64, 2.42, 2.48, 2.54):
        x, z = pol(1965, a); town.shed(K, x, z, face(a), 66, 30, 3, 8, y=3.4)
    for a, l in ((1.86, 260), (1.97, 210)):                                    # molhes da entrada do porto de comércio, com faróis
        for r in np.arange(1930 - l, 1930, 12):
            x, z = pol(r, a); K.box('q_stone', x, 0, z, 9, 8.4, 13)
        x, z = pol(1930 - l, a); tower(K, x, 4.2, z, 9, 1.5, 1.1, light='lamp_red' if l > 230 else 'lamp_green')
    g = []; n = noise(33); cx, cz = pol(2820, 2.04)                             # Montagne du Roule, 117 m, com o forte no topo
    for i, t in enumerate(np.linspace(0, 1, 15)):
        g.append([(cx + math.sin(b) * 520 * t * (.8 + .4 * n(math.cos(b) * 2 + 4, math.sin(b) * 2 + 4)), 117 * (1 - (max(0, t - .22) / .78) ** (.9 if math.cos(b - 2.04 - PI) > .2 else 1.5)) * (1 - .12 * n(i, b * 5)) if t < 1 else -4, cz + math.cos(b) * 520 * t * (.8 + .4 * n(math.cos(b) * 2 + 4, math.sin(b) * 2 + 4))) for b in np.linspace(0, TAU, 61)])
    K.grid('q_rock', g[4:]); K.grid('q_field', g[:5])
    fx, fz = cx + (0 - cx) * .025, cz + (0 - cz) * .025; fort(K, fx, fz, 74, 40, 10, 111, 1, 22)
    # ---- Queenstown
    K = kit('tenders')
    with K.at(T(-19.6, 0, 38)):
        paddler(K, Ship(K, 44, 6.7, 1.9, 2.2, (1.3, .7)), letter, 'IRELAND')
    with K.at(T(19.8, 0, -28), R('y', PI)):
        paddler(K, Ship(K, 44, 6.7, 1.9, 2.2, (1.3, .7)), letter, 'AMERICA')
    plank(K, -16.6, -13.9, 5.8, 6.4, 42); plank(K, 16.8, 13.9, 5.8, 6.3, -32)
    for x, z, a in ((-31, 74, .7), (-27, 4, 2.4), (30, 30, -.5), (34, -72, 1.9)):   # botes das vendedoras de renda
        with K.at(T(x, .35, z), R('y', a)):
            F.boat(K, 5.2, 1.6, .7, strakes=5); [K.box('canvas_b', rnd.uniform(-.3, .3), .25, q, .7, .35, .5, .05) for q in (-1., .9)]
    pts['queenstown'] = [dict(name='Convés do Ireland', x=[-21.6, -17.5], y=4.82, z=[22.6, 33.4], n=34, face=1.571), dict(name='Proa do Ireland', x=[-21, -18.2], y=2.7, z=[48, 54], n=12, face=1.571), dict(name='Convés do America', x=[17.8, 21.8], y=4.82, z=[-23.4, -12.6], n=34, face=-1.571)]
    K = kit('queenstown'); H = headland(K, -200, -1560, 280, 670, 27, 7, 260, a0=1.4)              # Roches Point: farol branco de 1835, casas dos faroleiros, muros
    lx, lz = -150, -1075; tower(K, lx, H(lx, lz) - 1, lz, 14.5, 3.0, 2.1); K.lathe('red', [(2.25, 13.9), (2.55, 14.2), (2.55, 14.5)], 20, lx, H(lx, lz) - 1, lz)
    for x, z, a, w, f in ((-176, -1090, .15, 15, 2), (-200, -1096, .05, 13, 1), (-228, -1104, -.1, 12, 1), (-168, -1150, .4, 12, 1), (-262, -1150, .2, 14, 1), (-300, -1180, -.2, 11, 1)):
        cottage(K, x, H(x, z) - .5, z, a, w, 6.4, 2.9, f)
    ring = [(-128, -1086), (-150, -1062), (-190, -1072), (-246, -1086), (-250, -1118), (-184, -1118), (-128, -1112), (-128, -1086)]; stonewall(K, ring, H); [stonewall(K, p, H) for p in ([(-250, -1118), (-330, -1200)], [(-184, -1118), (-196, -1280)], [(-128, -1112), (-60, -1200)], [(-330, -1200), (-196, -1210), (-70, -1205)])]
    H = headland(K, 330, 1640, 430, 560, 52, 15, 260, .25, 3.6)                              # a outra ponta da barra, com o forte e o povoado
    for i in range(16):
        x, z = 330 + rnd.uniform(-250, 200), 1300 + rnd.uniform(-50, 120)
        while math.isnan(H(x, z)):
            z += 15
        cottage(K, x, H(x, z) - .8, z, PI + rnd.uniform(-.5, .5), rnd.uniform(9, 15), 6, 2.9, rnd.choice((1, 1, 2)))
    fort(K, 470, 1330, 60, 34, 9, H(470, 1330) - 5, 1, 18); x, z = 210, 1352; town.church(K, x, z, PI + .2, 14, 17, H(x, z) - 1)
    for i in range(5):
        a = -.2 + i * .55; stonewall(K, [(330 + math.cos(a) * 60, 1400 + math.sin(a) * 40), (330 + math.cos(a) * 300, 1400 + math.sin(a) * 170)], H)
    for i in range(6):
        x = 120 + i * 80; stonewall(K, [(x, 1290), (x + 30, 1420)], H)
