"""Salões da primeira classe refeitos a partir das fotos de The Shipbuilder (junho de 1911) e do lambril original do Olympic
preservado no White Swan Hotel, em Alnwick: lounge, fumoir, jantar, recepção, restaurante, leitura e suíte."""
import math
import numpy as np
from kit import *
from joinery import *
import furniture as F
import sculpt
import period as P
from rooms import side, door_glazed, painting, floor_plain, flare_steps, curved_rail, lift_gate
from rooms2 import opening, leaded_window, grand_piano, sideboard, candelabra

PI = math.pi


# ---------------------------------------------------------------- arquitetura comum

def lambris(K, L, H, mat, ops=(), dado=.92, frieze=0, corn=True):
    """Parede lisa com rodapé, almofadas baixas, cimalha e friso de rinceaux opcional; os painéis altos entram por cima."""
    wall(K, L, H, mat, ops, bay=1.5, dado=dado, cornice=corn, frieze=0, upper=False)
    if frieze:
        y = H - .2 - frieze
        for a, b in _solid(L, [o for o in ops if o[3] > y]):
            strip(K, mat, a, b, y - .05, RAIL); P.rinceau(K, mat, a + .05, b - .05, y + frieze * .52, frieze * .82, .012)


def _solid(L, ops):
    e = [0]
    for o in sorted(ops):
        e += [o[0], o[1]]
    e += [L]
    return [(e[i], e[i + 1]) for i in range(0, len(e), 2) if e[i + 1] - e[i] > .2]


def beam(K, m, a, b, y, w=.3, h=.24):
    """Viga moldurada entre dois pontos (x, z), topo em y."""
    a, b = np.array(a, float), np.array(b, float); d = b - a; L = np.linalg.norm(d)
    with K.at(T(a[0], y, a[1]), R('y', math.atan2(-d[1], d[0]))):
        K.box(m, L / 2, -h / 2, 0, L, h, w, .012)
        for s in (-1, 1):
            K.box(m, L / 2, -.035, s * (w / 2 + .025), L, .07, .06, .02); K.box(m, L / 2, -h + .03, s * (w / 2 + .008), L, .035, .03, .01)
        n = max(1, round(L / 1.4))
        for i in range(n):
            K.rings(m, [[(x, yy, z) for x, z in ((L * (i + .08) / n + q, -w * .28 + q), (L * (i + .92) / n - q, -w * .28 + q), (L * (i + .92) / n - q, w * .28 - q), (L * (i + .08) / n + q, w * .28 - q))] for q, yy in ((0, -h), (.0, -h - .012), (.02, -h - .012), (.03, -h - .001))])


def pier(K, m, x, z, H, w=.3, dirs=(0, 1, 2, 3), gilt=None, cl=.42, ch=.36):
    """Pilar quadrado entalhado com mísulas que recebem as vigas (fig. 79)."""
    K.colbox(x, H / 2, z, w + .06, H, w + .06)
    K.box(m, x, .16, z, w + .08, .32, w + .08, .014); K.box(m, x, .9, z, w + .05, .06, w + .05, .014); K.box(m, x, H / 2, z, w, H, w, .02)
    for i in range(4):
        with K.at(T(x, 0, z), R('y', i * PI / 2), T(0, 0, w / 2)):
            K.panel(m, -w * .34, .4, w * .68, .42, FIELD); K.panel(m, -w * .34, 1.0, w * .68, H - 1.75, PLAIN)
            for q in (-1, 1):
                P.leaf(K, gilt or m, (0, H - .95, .012), (q * .5, 1, 0), (0, 0, 1), .16, .05); P.leaf(K, gilt or m, (0, 1.12, .012), (q * .5, 1, 0), (0, 0, 1), .12, .04)
            P.leaf(K, gilt or m, (0, H - .95, .014), (0, 1, 0), (0, 0, 1), .22, .06); P.leaf(K, gilt or m, (0, H - .98, .014), (0, -1, 0), (0, 0, 1), .28, .05)
        if i in dirs:
            with K.at(T(x, H, z), R('y', i * PI / 2), T(w / 2, 0, 0)):
                P.console(K, m, cl, ch, w * .5, gilt)


def flat_ceiling(K, X, Z, H, m='ceiling'):
    K.quad(m, (-X, H, -Z), (X, H, -Z), (X, H, Z), (-X, H, Z))


def fireplace_louis(K, m='marble_grey', w=1.75, h=1.18, d=.34, fire='ember'):
    """Lareira Luís XV: vão em arco abatido, ombreiras em voluta e tampo sinuoso (a do lounge sobrevive em Alnwick)."""
    K.colbox(0, h / 2, d / 2, w, h, d)
    n = 20; a, hh, ri = .56, .86, .2
    inn = [(-a, 0)] + [(-a * math.cos(t), hh - ri + ri * math.sin(t) ** .8) for t in np.linspace(0, PI, n)] + [(a, 0)]
    out = [(-w / 2, 0)] + [(-w / 2 * max(-1, min(1, 1.35 * math.cos(t))), min(h, (h - .28) + .28 * min(1, math.sin(t) * 2.2))) for t in np.linspace(0, PI, n)] + [(w / 2, 0)]
    mid = lambda k: [(o[0] + (i[0] - o[0]) * k, o[1] + (i[1] - o[1]) * k) for i, o in zip(inn, out)]
    R_ = [[(p[0], p[1], z) for p in mid(k)][::-1] for k, z in ((0, 0), (0, d * .8), (.2, d * .86), (.72, d * .84), (.8, d * .95), (.92, d * .95), (1, d * .84), (1, d * .2))]
    K.rings(m, R_, close=False)
    for g in (-1, 1):
        with K.at(T(g * (w / 2 - .1), 0, d * .86)):
            K.tube(m, P.spline([(0, 0, .03), (0, .12, .05), (0, .45, .03), (g * .0, .78, .07), (0, h - .07, .1)], 5), .06, 9, rs=list(np.interp(np.linspace(0, 1, 21), [0, .1, .5, .85, 1], [.075, .055, .045, .07, .085])))
            P.volute(K, m, 0, h - .16, .13, .06, PI / 2, -g, .016, 1.2, 14); P.leaf(K, m, (0, h - .24, .11), (0, -1, 0), (0, 0, 1), .32, .09)
    with K.at(T(0, hh + .1, d * .92)):
        P.shell(K, m, .24, .13, .0)
        for g in (-1, 1):
            P.leaf(K, m, (g * .06, 0, .01), (g, -.1, 0), (0, 0, 1), .26, .07); P.volute(K, m, g * .36, -.03, .01, .05, PI / 2, -g, .012, 1.1, 12)
    top = [(w / 2 * 1.06 * t, d + .07 + .045 * math.cos(t * PI * 2) - (.12 if abs(t) == 1 else 0)) for t in np.linspace(-1, 1, 25)]
    o = [(-w / 2 * 1.06, 0)] + top + [(w / 2 * 1.06, 0)]
    c = lambda q: [(p[0] * (1 - q), p[1] - (q * .8 if p[1] > .02 else 0)) for p in o]
    K.rings(m, [[(p[0], y, p[1]) for p in c(q)] for q, y in ((.05, h - .01), (.01, h + .01), (0, h + .03), (.012, h + .05))], fill=True)
    K.quad('night', (-a, 0, d * .22), (a, 0, d * .22), (a, hh, d * .22), (-a, hh, d * .22))
    K.box('iron', 0, .13, d * .5, .7, .05, .22, .01)
    for i in range(12):
        K.rod('iron', (-.33 + i * .06, .1, d * .8), (-.33 + i * .06, .34, d * .82), .008, 6)
    K.rod('brass', (-.36, .34, d * .82), (.36, .34, d * .82), .012, 8)
    for g in (-1, 1):
        K.lathe('brass', [(.03, 0), (.035, .02), (.014, .05), (.02, .2), (.012, .3), (.026, .36), (.001, .4)], 12, g * .38, .03, d * .85)
    rn = np.random.default_rng(3)
    for i in range(16):
        K.sphere(fire if i % 3 else 'coal', -.28 + .56 * rn.random(), .18 + .07 * rn.random(), d * (.4 + .3 * rn.random()), .05, 6, 4, .7)
    K.box('marble', 0, .02, d + .22, w + .1, .04, .5, .01); K.sweep('brass', [(-.8, .04, d + .02), (-.8, .04, d + .4), (.8, .04, d + .4), (.8, .04, d + .02)], [(0, 0), (.015, 0), (.015, .09), (0, .09)])


def arch_mirror(K, w, h, m='oak_carved', fill='mirror'):
    """Espelho de topo em arco com cercadura entalhada; base em y = 0."""
    fn = K.arch(w, h, 18, w * .32)
    K.framed(m, lambda i: fn(i), [(-.2, 0), (-.2, .05), (-.17, .07), (-.13, .06), (-.05, .04), (-.02, .055), (0, .05), (.0, .015)], 0, 0, 0, fill=True, fillmat=fill)
    q = [(p[0], p[1], .062) for p in fn(-.1)]
    P.garland(K, m, q[1:], (0, 0, 1), .09, .042); P.garland(K, m, [q[0]] + q[-1:], (0, 0, 1), .09, .042); P.garland(K, m, [q[1], (q[1][0], .0, .062)], (0, 0, 1), .09, .042)
    for g in (-1, 1):
        P.garland(K, m, [(g * (w / 2 + .1), .02, .062), (g * (w / 2 + .1), h - w * .32, .062)], (0, 0, 1), .09, .042)
        P.volute(K, m, g * w * .4, h - .02, .07, .1, PI / 2, -g, .02, 1.3, 16, 'xy', 3)
    with K.at(T(0, h + .08, .06)):
        P.cartouche(K, m, .5, .34, .01)


def medallion_window(K, x, y, w, h, frame, arch=False, oval=True):
    """Janela do lounge: duas folhas de vidro martelado e bandeira com medalhão oval de vitral."""
    with K.at(T(0, 0, .02)):
        if arch:
            fn = K.arch(w, h, 18)
            K.framed(frame, fn, [(-.12, 0), (-.12, .04), (-.09, .06), (-.04, .05), (0, .035), (0, .006)], x, y, 0, fill=False)
            pts = [(x + p[0], y + p[1], .008) for p in fn(0)]
        else:
            K.panel(frame, x - w / 2 - .12, y - .12, w + .24, h + .24, [(0, 0), (0, .04), (.03, .06), (.08, .05), (.12, .035), (.12, .006)], fill=False)
            pts = [(x - w / 2, y, .008), (x + w / 2, y, .008), (x + w / 2, y + h, .008), (x - w / 2, y + h, .008)]
        K.poly('leaded_oval', pts, [((p[0] - x) / w + .5, (p[1] - y) / h) for p in pts])
        yb = y + h * .7
        K.box(frame, x, (y + yb) / 2, .02, .045, yb - y, .03, .006); K.box(frame, x, yb, .024, w, .05, .036, .006)
        for q in (-.25, .25):
            K.box(frame, x + q * w, (y + yb) / 2, .014, .014, yb - y, .014)
        for j in range(1, 5):
            K.box(frame, x, y + (yb - y) * j / 5, .014, w, .014, .014)
        if oval:
            K.tube(frame, [(x + math.cos(t) * w * .3, y + h * .85 + math.sin(t) * h * .105, .016) for t in np.linspace(0, TAU, 33)[:-1]], .016, 7, close=True)
        K.box(frame, x, y - .15, .05, w + .3, .05, .12, .012)


def pelmet(K, x, y, w, m, d=.14, both=False):
    """Sanefa drapeada com franja."""
    n = 40
    f = lambda t: y - .16 - .07 * abs(math.sin(t * PI * 3)) - .08 * abs(2 * t - 1) ** 3
    A = [(x - w / 2 + w * i / n, d + .012 * math.sin(i * 1.7)) for i in range(n + 1)]
    K.grid(m, [[(a, y, z), (a, (y + f(i / n)) / 2, z + .02), (a, f(i / n), z)] for i, (a, z) in enumerate(A)], flip=True)
    if both:
        K.grid(m, [[(a, y, z - .01), (a, (y + f(i / n)) / 2, z + .01), (a, f(i / n), z - .01)] for i, (a, z) in enumerate(A)])
    K.tube('gold', [(a, f(i / n), z + .004) for i, (a, z) in enumerate(A)], .01, 6)
    for g in (-1, 1):
        K.box(m, x + g * w / 2, (y + f(1)) / 2, d / 2, .012, y - f(1), d)
    K.box('oak_carved', x, y + .02, d / 2, w + .05, .05, d + .04, .012)


def drapes(K, x, y0, y1, w, m):
    for s in (-1, 1):
        curtain(K, m, x + s * (w / 2 + .1), y0, y1, -s * w * .42, .07, 7, .06)
        K.tube('gold', [(x + s * (w / 2 + .12), y0 + (y1 - y0) * .42, .08), (x + s * (w / 2 - .02), y0 + (y1 - y0) * .4, .15), (x + s * (w / 2 - .12), y0 + (y1 - y0) * .43, .09)], .012, 6)


def inlay(K, x, w, y0, y1, z):
    """Filetes e florões de madrepérola embutidos no mogno."""
    a, b = x - w / 2, x + w / 2
    for q in (0, .022):
        for p, r in (((a + q, y0 + q), (b - q, y0 + q)), ((b - q, y0 + q), (b - q, y1 - q)), ((b - q, y1 - q), (a + q, y1 - q)), ((a + q, y1 - q), (a + q, y0 + q))):
            K.box('mop', (p[0] + r[0]) / 2, (p[1] + r[1]) / 2, z, max(.004, abs(p[0] - r[0])), max(.004, abs(p[1] - r[1])), .002)
    for sx, px in ((1, a), (-1, b)):
        for sy, py in ((1, y0), (-1, y1)):
            for k in range(3):
                P.leaf(K, 'mop', (px + sx * .035, py + sy * .035, z), (sx * (1 - k * .5), sy * k * .5, 0), (0, 0, 1), .06, .018, 0)


GLASS = {'lyre': (0, .5), 'ship': (.5, .5), 'harbour': (0, 0), 'lute': (.5, 0)}


def painted_window(K, x, y, w, h, kind, frame='mahogany', arch=True, order=True):
    """Vão do fumoir (fig. 82 e 84): vitral pintado, bandeira em leque, colunas geminadas e arco entalhado."""
    u, v = GLASS[kind]
    K.quad('stained', (x - w / 2, y, .015), (x + w / 2, y, .015), (x + w / 2, y + h, .015), (x - w / 2, y + h, .015), [(u, v), (u + .5, v), (u + .5, v + .5), (u, v + .5)])
    K.panel(frame, x - w / 2 - .06, y - .06, w + .12, h + .12, [(0, 0), (0, .06), (.02, .07), (.05, .05), (.06, .02)], fill=False)
    if arch:
        r = w / 2
        fan = [(x + math.cos(t) * r, y + h + .06 + math.sin(t) * r * .8, .015) for t in np.linspace(0, PI, 21)]
        K.poly('leaded_oval', fan, [(.5 + (p[0] - x) / w * .72, .85 + (p[1] - y - h - r * .4) / h * .3) for p in fan])
        for k in (1.0, 1.16):
            K.tube(frame, [(x + math.cos(t) * r * k, y + h + .06 + math.sin(t) * r * .8 * k, .04) for t in np.linspace(0, PI, 21)], .03 if k > 1 else .02, 8)
        P.garland(K, frame, [(x + math.cos(t) * r * 1.08, y + h + .06 + math.sin(t) * r * .8 * 1.08, .04) for t in np.linspace(0, PI, 21)], (0, 0, 1), .08, .05)
        for t in np.linspace(0, PI, 6)[1:-1]:
            K.rod('iron', (x + math.cos(t) * r * .3, y + h + .06 + math.sin(t) * r * .24, .02), (x + math.cos(t) * r, y + h + .06 + math.sin(t) * r * .8, .02), .006, 5)
        K.tube('iron', [(x + math.cos(t) * r * .3, y + h + .06 + math.sin(t) * r * .24, .02) for t in np.linspace(0, PI, 9)], .007, 5)
    if order:
        top = y + h + .02
        for g in (-1, 1):
            for q in (.15, .29):
                cx = x + g * (w / 2 + q)
                K.lathe(frame, [(.055, y - .06), (.06, y - .03), (.045, y), (.042, y + .04), (.036, top - .16), (.045, top - .15), (.04, top - .13), (.058, top - .03), (.07, top)], 16, cx, 0, .09, flute=16, fdepth=.05)
                for k in range(4):
                    a = k * PI / 2 + PI / 4; P.leaf(K, frame, (cx + math.cos(a) * .04, top - .13, .09 + math.sin(a) * .04), (math.cos(a) * .3, 1, math.sin(a) * .3), (math.cos(a), 0, math.sin(a)), .1, .05, .5)
            K.box(frame, x + g * (w / 2 + .22), top + .045, .085, .36, .09, .19, .012); K.box(frame, x + g * (w / 2 + .22), y - .12, .085, .36, .12, .19, .012)
            with K.at(T(x + g * (w / 2 + .22), y - .18, .0), R('y', -PI / 2)):
                P.console(K, frame, .17, .24, .3)


def aedicule(K, x, y, w, h, kind, m='mahogany'):
    """Nicho menor com frontão curvo quebrado (fig. 82, ao lado da lareira)."""
    painted_window(K, x, y, w, h, kind, m, False, False)
    for g in (-1, 1):
        pilaster_at(K, m, x + g * (w / 2 + .13), y - .1, y + h + .12, .11)
        P.volute(K, m, x + g * w * .33, y + h + .26, .1, .075, 0 if g < 0 else PI, g, .022, 1.1, 16)
        K.tube(m, P.spline([(x + g * (w / 2 + .24), y + h + .2, .11), (x + g * w * .52, y + h + .24, .11), (x + g * w * .36, y + h + .33, .11)], 5), .03, 8)
    K.box(m, x, y + h + .16, .07, w + .5, .07, .16, .014); K.box(m, x, y - .14, .07, w + .46, .06, .15, .014)
    with K.at(T(x, y + h + .28, .1)):
        P.shell(K, m, .16, .11, 0)
    P.rinceau(K, m, x - w * .5, x + w * .5, y - .26, .14, .012)


def pilaster_at(K, m, x, y0, y1, w=.12, d=.05):
    K.box(m, x, y0 + .06, d / 2, w + .04, .12, d + .02, .008); K.box(m, x, y1 - .04, d / 2 + .008, w + .05, .08, d + .035, .01)
    q = [(x - w / 2 + t * w, d - .008 * (.5 - .5 * math.cos(t * TAU * 5)) ** .7) for t in np.linspace(0, 1, 21)]
    K.raw(m, [(a, y, z) for a, z in q for y in (y0 + .12, y1 - .08)], [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(20)])
    for g in (-1, 1):
        s = [(x + g * w / 2, y0 + .12, 0), (x + g * w / 2, y0 + .12, d), (x + g * w / 2, y1 - .08, d), (x + g * w / 2, y1 - .08, 0)]
        K.quad(m, *(s if g < 0 else s[::-1]))
    for g in (-1, 0, 1):
        P.leaf(K, m, (x + g * w * .25, y1 - .2, d), (g * .3, 1, .1), (0, 0, 1), .13, .05, .4)


def cloth_table(K, r=.56, n=4, top=None):
    F.dining_table(n)(K)


# ---------------------------------------------------------------- Convés A

def lounge(K):
    """Lounge, Convés A: Luís XV tirado de Versalhes, boiseries e vigas de carvalho, teto de gesso com oval central."""
    X, Z, H = 9.0, 8.4, 3.73
    K.expo = 1.0
    floor_plain(K, 'carpet_lounge', X, Z); flat_ceiling(K, X, Z, H, 'plaster')
    O = 'oak'
    for i, L in ((0, 2 * X), (1, 2 * Z), (2, 2 * X), (3, 2 * Z)):
        ops = [opening(3.0, 1.6)] if i == 2 else [opening(1.4, .95)] if i == 3 else []
        with side(K, i, X, Z):
            lambris(K, L, H, O, ops)
            if i in (1, 3):                                                        # costados: janelas com medalhão, painéis e arandelas
                n = 6; b = L / n
                for j in range(n):
                    x = (j + .5) * b
                    if i == 3 and j == 0:
                        door(K, O, 1.4, .93, 2.11, glass='bevel')
                        with K.at(T(1.4, 2.62, .03)):
                            P.cartouche(K, O, .8, .4, .01)
                        continue
                    if j % 3 == 1:
                        for q in (-.52, .52):
                            medallion_window(K, x + q, 1.05, .84, 2.1, O)
                        drapes(K, x, .95, 3.25, 2.1, 'curtain_green')
                    else:
                        medallion_window(K, x, 1.05, 1.0, 2.2, O, True); drapes(K, x, .95, 3.2, 1.2, 'curtain_green')
                    K.lamp(x, 1.9, .8, 7, 'e6eeff', .4)
                    if j:
                        with K.at(T(j * b, 0, 0)):
                            pilaster_at(K, O, 0, .98, H - .2, .3, .06)
                            with K.at(T(0, 2.05, .07)):
                                P.bracket(K, 3)
                        K.lamp(j * b, 2.2, .4, 4.5, r=.08)
            else:
                xs = [1.0 + .0, 5.2, 6.75, 11.25, 12.8, 14.4, 16.6] if i == 0 else [1.05, 5.0, 6.7, 8.4, 16.9]
                for k, x in enumerate(xs):
                    P.boiserie(K, x, 1.15 if i or k in (0, 6) else 1.1, 1.12, 3.2, O)
                    with K.at(T(x, 2.2, .03)):
                        if k % 2:
                            P.cartouche(K, O, .42, .62, .01)
                        else:
                            P.bracket(K, 3); K.lamp(0, .15, .4, 4.5, r=.08)
            for o in ops:
                if i == 3:
                    continue
                for q in (-1, 1):
                    door_glazed(K, (o[0] + o[1]) / 2 + q * .4, .8, 2.12, -q)
                with K.at(T((o[0] + o[1]) / 2, 2.55, .04)):
                    P.cartouche(K, O, 1.2, .5, .02); P.rinceau(K, O, -.75, .75, -.22, .14, .0)
    with side(K, 0, X, Z), K.at(T(X, 0, .02)):                                     # lareira, espelho em arco e a Diana de Versalhes
        for g in (-1, 1):
            pilaster_at(K, O, g * 1.32, .0, H - .32, .42, .12)
            with K.at(T(g * 1.32, 2.1, .13)):
                P.bracket(K, 3, h=.55)
            K.lamp(g * 1.32, 2.3, .5, 8)
        K.box(O, 0, H - .3, .1, 3.3, .12, .26, .02); P.rinceau(K, O, -1.1, 1.1, H - .5, .2, .02)
        fireplace_louis(K); K.lamp(0, .35, .9, 16, 'ff8a3a', .12)
        with K.at(T(0, 1.32, .02)):
            arch_mirror(K, 1.35, 1.72)
        with K.at(T(0, 1.24, .22), S(.55)):
            K.box('bronze', 0, .02, 0, .3, .05, .2, .01); sculpt.venus(K, 'bronze')
        for g in (-1, 1):
            K.lathe('porcelain_blue', [(.05, 1.23), (.06, 1.25), (.04, 1.28), (.09, 1.42), (.1, 1.5), (.05, 1.6), (.07, 1.64)], 20, g * .55, 0, .2)
    with side(K, 2, X, Z), K.at(T(X + 3.9, 0, 0)):                                 # biblioteca
        m = 'mahogany'
        K.box(m, 0, .5, .24, 3.2, 1.0, .48, .015, col=True); K.box(m, 0, 1.02, .26, 3.3, .05, .56, .014); K.box(m, 0, 2.95, .2, 3.2, .3, .42, .02); K.box(m, 0, 3.12, .22, 3.4, .07, .52, .02)
        P.rinceau(K, m, -1.45, 1.45, 2.95, .2, .42)
        for q in range(4):
            x0 = -1.56 + q * .79
            K.panel(m, x0 + .03, .1, .72, .82, FIELD, z=.48)
            K.quad('night', (x0, 1.05, .06), (x0 + .75, 1.05, .06), (x0 + .75, 2.8, .06), (x0, 2.8, .06)); K.box(m, x0 - .01, 1.92, .21, .04, 1.76, .4, .008)
            for r in range(5):
                K.box(m, x0 + .375, 1.06 + r * .345, .2, .75, .022, .3); K.ph('book_encyclopedia_set_01', T(x0 + .05, 1.07 + r * .345, .14), S(1.08, 1.02, .8))
            K.panel(m, x0, 1.04, .77, 1.78, [(0, .0), (0, .03), (.02, .035), (.045, .02)], fill=False, z=.36)
            for r in range(1, 4):
                K.tube('brass', P.spline([(x0 + .05, 1.04 + r * .44, .375), (x0 + .2, 1.1 + r * .44, .375), (x0 + .385, 1.04 + r * .44, .375), (x0 + .57, 1.1 + r * .44, .375), (x0 + .72, 1.04 + r * .44, .375)], 4), .005, 5)
        K.box(m, 1.6, 1.92, .21, .04, 1.76, .4, .008)
    # vigas, pilares e gesso
    bx, bz = 3.7, 3.5
    for q in (-1, 1):
        beam(K, O, (q * bx, -Z), (q * bx, Z), H + .001, .32, .26); beam(K, O, (-X, q * bz), (X, q * bz), H, .32, .26)
        for r in (-1, 1):
            pier(K, 'oak_carved', q * bx, r * bz, H - .24, .3)
    for x0, x1 in ((-X, -bx), (-bx, bx), (bx, X)):
        for z0, z1 in ((-Z, -bz), (-bz, bz), (bz, Z)):
            a, b, c, d = x0 + .4, x1 - .4, z0 + .4, z1 - .4
            cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
            P.leaf_frame(K, a, c, b, d, H)
            if cx or cz:
                P.leaf_frame(K, a + .42, c + .42, b - .42, d - .42, H, notch=.28)
                for sx in (-1, 1):
                    for k in range(5):
                        t = k * TAU / 5; P.leaf(K, 'plaster', (cx, H - .004, cz), (math.cos(t), 0, math.sin(t)), (0, -1, 0), .3, .13)
            else:                                                                # grande oval: treliça, festões e medalhões
                for rx, rz, w in ((2.75, 2.45, .09), (2.55, 2.27, .035), (1.85, 1.6, .035), (1.72, 1.48, .07)):
                    P.rib(K, P.ellipse(0, 0, rx, rz)[:-1], H, w, .035 if w > .05 else .02, 'plaster', True)
                for k in range(84):
                    for s in (-1, 1):
                        t = k * TAU / 84; u = t + s * .13
                        K.rod('plaster', (math.cos(t) * 1.87, H - .006, math.sin(t) * 1.62), (math.cos(u) * 2.53, H - .006, math.sin(u) * 2.25), .007, 4)
                P.garland(K, 'plaster', [(p[0], H - .012, p[1]) for p in P.ellipse(0, 0, 2.65, 2.36, 90)], (0, -1, 0), .11, .05)
                P.garland(K, 'plaster', [(p[0], H - .008, p[1]) for p in P.ellipse(0, 0, 1.45, 1.22, 70)], (0, -1, 0), .1, .05)
                for k in range(8):
                    t = k * TAU / 8 + PI / 8
                    with K.at(T(math.cos(t) * 2.2, H - .01, math.sin(t) * 1.94), R('y', -t - PI / 2), R('x', PI / 2)):
                        P.cartouche(K, 'plaster', .5, .55, .0)
                for sx in (-1, 1):
                    for sz in (-1, 1):
                        ex, ez = sx * 2.85, sz * 2.62
                        for r in (.36, .3):
                            P.rib(K, P.ellipse(ex, ez, r, r * .7, 28)[:-1], H, .03, .016, 'plaster', True)
                        for k in range(6):
                            t = k * TAU / 6; P.leaf(K, 'plaster', (ex, H - .004, ez), (math.cos(t), 0, math.sin(t)), (0, -1, 0), .17, .08)
    K.proto('eletrolier', lambda k: P.bowl_electrolier(k, .7)); K.put('eletrolier', T(0, H, 0)); K.lamp(0, H - .75, 0, 190, 'ffe6c4', .5)
    K.proto('cluster', lambda k: P.cluster(k, 6, .3, 'gold'))
    for x in (-6.35, 0, 6.35):
        for z in (-5.95, 0, 5.95):
            if x or z:
                K.put('cluster', T(x, H, z)); K.lamp(x, H - .5, z, 62, r=.25)
    # móveis
    K.proto('bergere', lambda k: P.wing_chair(k), (.7, .9, .65)); K.proto('faut', lambda k: P.fauteuil(k), (.62, .8, .6)); K.proto('oval', lambda k: P.fauteuil(k, 'tapestry', 'oak_carved', 'oval', .5, .42, .46, arms=False), (.5, .8, .5))
    K.proto('chester', lambda k: P.chesterfield(k), (1.8, .8, .8)); K.proto('tab', lambda k: P.table_louis(k, .5, .5), (.8, .7, .8)); K.proto('tabl', lambda k: P.table_louis(k, .82, .48, stretch=True), (1.4, .7, .8)); K.proto('palm', lambda k: F.palm(k, 1.6, 9), (.4, .6, .4))
    spots = [(-6.5, -2.0), (-6.4, 1.9), (6.5, -2.0), (6.4, 1.9), (-1.9, 5.8), (2.1, 5.9), (-1.75, -1.1), (1.9, 1.0), (-6.3, 5.9), (6.6, -6.0)]
    for i, (x, z) in enumerate(spots):
        big = i % 3 == 2
        K.put('tabl' if big else 'tab', T(x, 0, z), R('y', .3 * i))
        ch = [('bergere', .95), ('faut', .9), ('oval', .86), ('faut', .92)]
        for q in range(4 if i % 2 else 3):
            n, r = ch[(q + i) % 4]
            K.put(n, T(x, 0, z), R('y', q * TAU / (4 if i % 2 else 3) + .5 * i + .3), T(0, 0, -(r + (.18 if big else 0))))
        if i % 2:
            K.ph('tea_set_01', T(x, .735, z), R('y', i), S(.8))
        else:
            with K.at(T(x, .735, z)):
                F.lamp_table(K); K.lamp(0, .55, 0, 3, 'ffb98a', .06)
    for sx in (-1, 1):
        K.put('chester', T(sx * 2.15, 0, -Z + 2.6), R('y', -sx * 1.2))
        K.put('chester', T(sx * (X - .75), 0, -sx * 5.6), R('y', -sx * PI / 2)); K.put('palm', T(8.35 if sx > 0 else -4.6, 0, 7.75)); K.put('palm', T(sx * 8.35, 0, -7.75))
    K.spawn = (6.0, 0, Z - 1.3, PI + .6)
    K.note(0, 1.3, -Z + .5, 'Lareira e Diana', 'Lareira de mármore com reprodução da Diana de Versalhes. A estatueta foi refotografada no fundo do mar em 2024.')
    K.note(0, 1.7, 0, 'Lambris de Versalhes', 'O mesmo lambril, feito para o navio-irmão Olympic, sobrevive até hoje no hotel White Swan, em Alnwick, na Inglaterra.')
    K.portal('staircase', X - 3.0, 0, Z - .5, 1.0, 'Grande Escadaria · Convés A', spawn=(5.3, 0, -3.9, 0)); K.portal('writing', -X + .6, 0, 7.0, .8, 'Salão de Leitura')


def smoking(K):
    """Fumoir, Convés A: georgiano de 1720, mogno com madrepérola, vitrais pintados e lareira a carvão."""
    X, Z, H = 9.0, 7.6, 3.73
    K.expo = 1.45
    floor_plain(K, 'lino_smoke', X, Z); flat_ceiling(K, X, Z, H, 'plaster')
    M = 'mahogany'; fr = .36
    kinds = ['lyre', 'ship', 'harbour', 'lute']
    for i, L in ((0, 2 * X), (1, 2 * Z), (2, 2 * X), (3, 2 * Z)):
        ops = [opening(X + 5.5, 1.6)] if i == 2 else [opening(3.2, 1.2)] if i == 0 else []
        with side(K, i, X, Z):
            lambris(K, L, H, M, ops, frieze=fr)
            if i in (1, 3):
                b = L / 5
                for j in range(5):
                    x = (j + .5) * b
                    if j % 2 == 0:
                        painted_window(K, x, 1.15, .92, 1.42, kinds[(j // 2 + i) % 4]); K.lamp(x, 1.9, .6, 11, 'ffd7a0', .35)
                    else:
                        K.panel(M, x - .85, 1.1, 1.7, 1.95, FIELD); inlay(K, x, 1.34, 1.28, 2.87, .022)
                        with K.at(T(x, 2.1, .03)):
                            P.bracket(K, 3, 'brass', h=.5)
                        K.lamp(x, 2.25, .45, 7)
            else:
                xs = [(5.3, 'a'), (6.65, 'n'), (11.35, 'n'), (12.7, 'a'), (15.2, 'w'), (17.1, 'p')] if i == 0 else [(1.2, 'p'), (3.4, 'w'), (5.6, 'p'), (7.8, 'w'), (10.2, 'p'), (12.2, 'p'), (16.6, 'p')]
                for k, (x, t) in enumerate(xs):
                    if t == 'w':
                        painted_window(K, x, 1.15, .92, 1.42, kinds[k % 4]); K.lamp(x, 1.9, .6, 9, 'ffd7a0', .35)
                    elif t == 'n':
                        aedicule(K, x, 1.45, .55, 1.0, kinds[k * 3 % 4]); K.lamp(x, 1.9, .5, 6, 'ffd7a0', .25)
                    else:
                        w = 1.0 if t == 'p' else .9
                        K.panel(M, x - w / 2, 1.1, w, 1.95, FIELD); inlay(K, x, w - .32, 1.28, 2.87, .022)
                        if t == 'p' and k % 2 == 0:
                            with K.at(T(x, 2.1, .03)):
                                P.bracket(K, 2, 'brass')
                            K.lamp(x, 2.25, .45, 5)
            for o in ops:
                w = (o[1] - o[0]) / 2
                for q in (-1, 1):
                    door_glazed(K, (o[0] + o[1]) / 2 + q * w / 2, w, 2.12, -q, 'milkglass_soft', M)
                with K.at(T((o[0] + o[1]) / 2, 2.55, .04)):
                    P.cartouche(K, M, 1.1, .5, .02)
    with side(K, 0, X, Z), K.at(T(X, 0, .02)):                                     # lareira de mármore branco e o quadro de Norman Wilkinson
        for g in (-1, 1):
            for q in (1.28, 1.52):
                pilaster_at(K, M, g * q, .95, H - .55, .17, .1)
            K.box(M, g * 1.4, .48, .1, .5, .94, .2, .012)
        F_ = lambda y, h: K.box(M, 0, y, .1, 3.3, h, .24, .016)
        F_(H - .5, .1); F_(H - .26, .06); P.rinceau(K, M, -1.55, 1.55, H - .38, .15, .13)
        fireplace(K, 'marble', 2.05, 1.22, .42, glow='fire', surround='marble_red'); K.lamp(0, .35, .85, 34, 'ff7a2a', .12)
        with K.at(T(0, 2.22, .05)):
            painting(K, 1.75, 1.02); P.garland(K, M, [(-1.05, -.62, .03), (-1.05, .62, .03)], (0, 0, 1), .1, .05); P.garland(K, M, [(1.05, -.62, .03), (1.05, .62, .03)], (0, 0, 1), .1, .05)
        K.ph('mantel_clock_01', T(0, 1.25, .24), S(1.5))
    for q in (-1, 1):
        beam(K, M, (q * 3.4, -Z), (q * 3.4, Z), H, .2, .16)
        for z in (-2.6, 2.6):
            with K.at(T(0, 0, 0)):
                K.box(M, q * 3.4, .45, z, .3, .9, .3, .02); K.box(M, q * 3.4, .92, z, .34, .05, .34, .014); K.colbox(q * 3.4, H / 2, z, .34, H, .34)
                K.lathe(M, [(.12, .94), (.125, .98), (.1, 1.02), (.095, 1.1), (.082, H - .62), (.1, H - .6), (.09, H - .56), (.13, H - .4), (.16, H - .34)], 32, q * 3.4, 0, z, flute=24, fdepth=.05)
                for k in range(8):
                    a = k * PI / 4; P.leaf(K, M, (q * 3.4 + math.cos(a) * .085, H - .58, z + math.sin(a) * .085), (math.cos(a) * .4, 1, math.sin(a) * .4), (math.cos(a), 0, math.sin(a)), .2, .075, .5)
                K.box(M, q * 3.4, H - .25, z, .36, .18, .36, .02)
    for x0, x1 in ((-X, -3.5), (-3.3, 3.3), (3.5, X)):                              # laçaria de filete duplo do teto
        n = 3 if x1 - x0 > 6 else 3
        for j in range(n):
            cx, cz = (x0 + x1) / 2, -Z + (j + .5) * 2 * Z / n
            a, b = (x1 - x0) / 2 - .3, Z / n - .12
            for k, w in ((0, .04), (.11, .025)):                                     # moldura de cantos côncavos em filete duplo
                r = .62 + k
                o = []
                for sx, sz, t0 in ((1, 1, PI), (-1, 1, 1.5 * PI), (-1, -1, 0), (1, -1, PI / 2)):
                    o += [(cx + sx * (a - k) + r * math.cos(t0 + t), cz + sz * (b - k) + r * math.sin(t0 + t)) for t in np.linspace(PI / 2, 0, 13)]
                P.rib(K, o, H, w, .016, 'plaster', True)
                for g in (-1, 1):                                                    # laços em ogiva para o florão central
                    P.rib(K, P.spline([(cx + g * (a - k), cz - b * .42), (cx + g * a * .72, cz - b * (.3 - k * .3)), (cx + g * a * (.5 + k * .4), cz), (cx + g * a * .72, cz + b * (.3 - k * .3)), (cx + g * (a - k), cz + b * .42)], 7), H, w, .016)
                    P.rib(K, P.spline([(cx - a * .42, cz + g * (b - k)), (cx - a * (.3 - k * .3), cz + g * b * .74), (cx, cz + g * b * (.56 + k * .4)), (cx + a * (.3 - k * .3), cz + g * b * .74), (cx + a * .42, cz + g * (b - k))], 7), H, w, .016)
            for k, w in ((1, .035), (.88, .022)):
                P.rib(K, P.ellipse(cx, cz, .92 * k, .92 * k, 56)[:-1], H, w, .016, 'plaster', True)
            for q in range(12):
                t = q * TAU / 12; P.leaf(K, 'plaster', (cx + math.cos(t) * .16, H - .003, cz + math.sin(t) * .16), (math.cos(t), 0, math.sin(t)), (0, -1, 0), .3, .1)
    K.proto('cluster', lambda k: P.cluster(k))
    for x in (-6.2, 0, 6.2):
        for z in (-5.05, 0, 5.05):
            K.put('cluster', T(x, H, z)); K.lamp(x, H - .5, z, 66, r=.25)
    K.proto('tub', lambda k: P.tub(k), (.75, .8, .7)); K.proto('table', lambda k: P.table_smoke(k), (.78, .7, .78)); K.proto('cards', _cards)
    for i, (x, z) in enumerate([(-7.1, -4.9), (-5.0, -1.2), (5.0, -1.4), (7.2, -5.0), (-7.4, 1.6), (-5.2, 5.0), (0, .6), (5.0, 4.9), (7.5, 1.6), (-1.7, 4.8), (1.9, -3.0)]):
        K.put('table', T(x, 0, z), R('y', i * .17))
        if i % 2:
            K.put('cards', T(x, .72, z), R('y', i))
        else:
            K.ph('tea_set_01', T(x, .72, z), R('y', i), S(.75))
        for q in range(4 if i % 3 else 3):
            K.put('tub', T(x, 0, z), R('y', q * PI / 2 + i * .17), T(0, 0, -.9))
    for s in (-1, 1):
        K.put('tub', T(s * 1.7, 0, -Z + 2.0), R('y', s * -1.1))
    K.spawn = (-5.4, 0, Z - 1.3, PI - .5)
    K.note(0, 1.7, -Z + .5, 'A última visão de Andrews', 'O projetista Thomas Andrews foi visto aqui pela última vez, parado diante do quadro de Norman Wilkinson. Era a única lareira a carvão de verdade a bordo.')
    K.portal('staircase', -5.5, 0, Z - .5, 1.0, 'Grande Escadaria · Convés A', spawn=(-5.3, 0, -3.9, 0)); K.portal('cafe', X - 14.8, 0, -Z + .5, .9, 'Café Parisien')


def _cards(K):
    from rooms2 import cards
    cards(K)


def writing(K):
    """Salão de Leitura e Escrita, Convés A: georgiano tardio, branco, com a grande janela em arco (fig. 81)."""
    X, Z, H = 6.2, 6.2, 3.73
    K.expo = .92
    floor_plain(K, 'carpet_rest', X, Z); flat_ceiling(K, X, Z, H, 'plaster')
    W = 'white'
    for i, L in ((0, 2 * X), (1, 2 * Z), (2, 2 * X), (3, 2 * Z)):
        ops = [opening(2.2, 1.4)] if i == 2 else []
        with side(K, i, X, Z):
            lambris(K, L, H, W, ops, .8, .22)
            if i == 1:                                                             # janela tripartida
                for x in (3.4, 5.0, 7.4, 9.0):
                    _sash(K, x, 1.0, 1.3, 2.0, W); drapes(K, x, .85, 3.15, 1.35, 'curtain_rose'); K.lamp(x, 1.9, .9, 14, 'eef2ff', .4)
                for x in (1.3, 6.2, 11.1):
                    P.boiserie(K, x, .8, 1.0, 3.05, W, 'plaster_gilt')
            else:
                xs = {0: (1.3, 3.2, 9.2, 11.1), 2: (4.6, 6.6, 8.6, 10.8), 3: (1.5, 4.0, 8.4, 10.9)}[i]
                for k, x in enumerate(xs):
                    K.panel(W, x - .85, .98, 1.7, 2.1, [(0, 0), (0, .02), (.02, .028), (.05, .02), (.06, .004)]); K.panel(W, x - .7, 1.13, 1.4, 1.8, PLAIN, z=.004)
                    if k % 2 == 0 or i == 3:
                        with K.at(T(x, 2.05, .02)):
                            P.bracket(K, 3, h=.55)
                        K.lamp(x, 2.2, .45, 7)
            for o in ops:
                for q in (-1, 1):
                    door_glazed(K, (o[0] + o[1]) / 2 + q * .35, .7, 2.12, -q, 'milkglass_soft', W)
    with side(K, 0, X, Z), K.at(T(X, 0, .02)):
        fireplace(K, 'marble', 1.7, 1.2, .32, surround='marble_grey'); K.lamp(0, .35, .8, 10, 'ff8a3a', .1); K.ph('mantel_clock_01', T(0, 1.24, .2), S(1.6))
        with K.at(T(0, 2.25, .02)):                                                 # espelho oval com raios
            o = lambda k, z: [(math.cos(t) * .5 * k, math.sin(t) * .62 * k, z) for t in np.linspace(0, TAU, 41)[:-1]]
            K.poly('mirror', o(1, .02)); K.tube('plaster_gilt', o(1.04, .03), .035, 8, close=True); P.garland(K, 'plaster_gilt', o(1.12, .02) + o(1.12, .02)[:1], (0, 0, 1), .09, .045)
            with K.at(T(0, .72, .02)):
                P.cartouche(K, 'plaster_gilt', .5, .3)
    for x, z in ((-2.4, 1.2), (2.4, 1.2)):
        column(K, W, x, z, H - .3, .16, 'plaster_gilt')
    beam(K, W, (-X, 1.2), (X, 1.2), H, .4, .3)
    for z0, z1 in ((-Z, 1.0), (1.4, Z)):
        P.leaf_frame(K, -X + .35, z0 + .35, X - .35, z1 - .35, H)
    K.proto('crown', lambda k: P.crown_lamp(k, .2, 'gold'))
    for x, z in ((-3.6, -3.6), (3.6, -3.6), (0, -1.4), (-3.6, 3.7), (3.6, 3.7), (0, 3.7)):
        K.put('crown', T(x, H, z)); K.lamp(x, H - .5, z, 60, r=.25)
        for k in range(8):
            t = k * PI / 4; P.leaf(K, 'plaster', (x + math.cos(t) * .24, H - .004, z + math.sin(t) * .24), (math.cos(t), 0, math.sin(t)), (0, -1, 0), .3, .12); P.volute(K, 'plaster', x + math.cos(t + .39) * .42, H - .008, z + math.sin(t + .39) * .42, .08, t, 1, .012, 1.1, 12, 'xz')
    K.proto('bergere', lambda k: P.wing_chair(k, 'tapestry_rose', 'white'), (.7, .9, .65)); K.proto('tub', lambda k: P.tub(k, 'tapestry_rose', 'mahogany', .86), (.75, .8, .7)); K.proto('desk', lambda k: P.writing_desk(k), (1.1, .8, .65))
    K.proto('chair', lambda k: P.fauteuil(k, 'tapestry_rose', 'mahogany', 'oval', .48, .4, .44, arms=False, legs='fluted'), (.48, .8, .5)); K.proto('ped', lambda k: P.pedestal_table(k), (.5, .7, .5)); K.proto('sofa', lambda k: P.chesterfield(k, 'tapestry_rose'), (1.8, .8, .8))
    for x, z, a in ((-4.6, 4.4, 0), (-1.6, 4.5, 0), (1.6, 4.5, 0), (4.6, 4.4, 0), (-5.2, -.6, PI / 2), (5.0, -.6, -PI / 2)):
        K.put('desk', T(x, 0, z), R('y', a)); K.put('chair', T(x, 0, z), R('y', a), T(0, 0, .72), R('y', PI))
        with K.at(T(x, .745, z), R('y', a), T(-.38, 0, .02)):
            F.lamp_table(K, 'shade_cream')
        K.lamp(x, 1.2, z, 3.5, 'ffc890', .06)
    for x, z, a in ((-1.5, -4.0, .8), (1.5, -4.0, -.8), (-2.9, -2.2, 1.6), (.2, -.5, 2.9), (-.9, -.4, 3.5)):
        K.put('bergere' if a in (.8, -.8) else 'tub', T(x, 0, z), R('y', a))
    K.put('sofa', T(4.9, 0, -3.8), R('y', -PI / 2)); K.put('ped', T(0, 0, -2.0)); K.put('ped', T(-4.7, 0, -4.2)); K.ph('tea_set_01', T(0, .7, -2.0), S(.7)); K.put('tub', T(-4.9, 0, -3.2), R('y', 2.4))
    K.spawn = (3.8, 0, 4.9 - 2.2, PI + .5)
    K.note(5.0, 1.2, -.6, 'Papel timbrado', 'O correio embarcado recebia as cartas escritas aqui. As últimas a chegar ao destino saíram do navio em Queenstown, em 11 de abril.')
    K.portal('lounge', X - 2.2, 0, Z - .5, .9, 'Lounge', spawn=(-7.8, 0, 6.6, PI - .6))


def _sash(K, x, y, w, h, m):
    """Janela de caixilhos georgianos sobre o mar."""
    K.panel(m, x - w / 2 - .1, y - .1, w + .2, h + .2, [(0, 0), (0, .04), (.03, .055), (.08, .04), (.1, .01)], fill=False)
    K.quad('sea_view', (x - w / 2, y, .01), (x + w / 2, y, .01), (x + w / 2, y + h, .01), (x - w / 2, y + h, .01), [(x * .06, 0), ((x + w) * .06, 0), ((x + w) * .06, 1), (x * .06, 1)])
    for i in range(1, 4):
        K.box(m, x - w / 2 + w * i / 4, y + h / 2, .022, .024 if i != 2 else .05, h, .024, .004)
    for j in range(1, 5):
        K.box(m, x, y + h * j / 5, .022, w, .024, .024, .004)


# ---------------------------------------------------------------- Convés B

def restaurant(K):
    """Restaurante à la carte, Convés B: Luís XVI, nogueira clara com ouro, tapete rosa du Barry (fig. 78)."""
    X, Z, H = 6.9, 8.4, 2.95
    K.expo = 1.0
    floor_plain(K, 'carpet_rest', X, Z); flat_ceiling(K, X, Z, H, 'plaster')
    W, G = 'walnut_light', 'plaster_gilt'
    for i, L in ((0, 2 * X), (1, 2 * Z), (2, 2 * X), (3, 2 * Z)):
        ops = [opening(X, 1.7)] if i == 2 else [opening(1.2, .92)] if i == 3 else []
        with side(K, i, X, Z):
            lambris(K, L, H, W, ops, .78)
            if i in (1, 3):
                b = L / 7
                for j in range(7):
                    x = (j + .5) * b
                    if i == 3 and j == 0:
                        door(K, W, 1.2, .90, 2.11, glass='bevel')
                    elif j % 2:
                        for q in (-.5, .5):
                            _sash(K, x + q, .92, .86, 1.55, W)
                        drapes(K, x, .82, 2.6, 2.0, 'curtain_fawn'); pelmet(K, x, 2.68, 2.3, 'curtain_fawn'); K.lamp(x, 1.7, .8, 10, 'eef2ff', .4)
                    else:
                        P.boiserie(K, x, 1.3, .95, 2.55, W, G)
                        with K.at(T(x, 1.85, .03)):
                            P.bracket(K, 3, h=.5)
                        K.lamp(x, 2.0, .45, 7)
            else:
                xs = (1.2, 3.0, 10.8, 12.6) if i == 0 else (1.3, 3.2, 10.6, 12.5)
                for x in xs:
                    P.boiserie(K, x, 1.35, .95, 2.55, W, G)
                    with K.at(T(x, 1.85, .03)):
                        P.cartouche(K, G, .38, .6)
            for o in ops if i == 2 else ():
                for q in (-1, 1):
                    door_glazed(K, (o[0] + o[1]) / 2 + q * .42, .85, 2.12, -q, 'milkglass_soft', W)
    with side(K, 0, X, Z), K.at(T(X, 0, 0)):                                       # bufê de fleur de pêcher e cristaleiras
        K.box(W, 0, .46, .28, 3.0, .92, .56, .014, col=True); K.box('marble_red', 0, .94, .29, 3.1, .04, .62, .014)
        for q in range(4):
            K.panel(W, -1.42 + q * .72, .12, .66, .7, FIELD, z=.56)
            with K.at(T(-1.09 + q * .72, .48, .575)):
                P.cartouche(K, G, .3, .4)
        with K.at(T(0, 1.05, .02)):
            arch_mirror(K, 1.2, 1.3, G)
        for g in (-1, 1):
            K.quad('night', (g * 1.35 - .42, 1.0, .05), (g * 1.35 + .42, 1.0, .05), (g * 1.35 + .42, 2.5, .05), (g * 1.35 - .42, 2.5, .05)); K.panel(W, g * 1.35 - .46, .97, .92, 1.6, [(0, 0), (0, .3), (.03, .32), (.06, .3)], fill=False)
            for r in range(3):
                K.box(W, g * 1.35, 1.0 + r * .48, .17, .82, .02, .26)
                for k in range(5):
                    K.lathe('silver' if (k + r) % 2 else 'porcelain', [(.02, 0), (.04, .02), (.05, .09), (.03, .13), (.036, .15)], 12, g * 1.35 - .32 + k * .16, 1.01 + r * .48, .17)
    for x in (-2.6, 2.6):
        beam(K, W, (x, -Z), (x, Z), H, .22, .16)
        for z in (-5.2, 0, 5.2):
            column(K, W, x, z, H - .15, .13, 'gold', y=0)
            K.tube('gold', [(x + math.cos(a * 1.0) * .135, .4 + a * .09, z + math.sin(a) * .135) for a in np.linspace(0, 24, 90)], .009, 5)
    for x0, x1 in ((-X, -2.6), (-2.6, 2.6), (2.6, X)):
        for j in range(3):
            z0, z1 = -Z + j * 5.6, -Z + (j + 1) * 5.6
            P.leaf_frame(K, x0 + .3, z0 + .12, x1 - .3, z1 - .12, H)
            cx, cz = (x0 + x1) / 2, (z0 + z1) / 2
            for sx in (-1, 1):
                for sz in (-1, 1):
                    P.garland(K, 'plaster', [(p[0], H - .006, p[1]) for p in P.ellipse(cx + sx * (x1 - x0 - .8) / 2, cz + sz * 2.45, (x1 - x0) * .4, 1.9, 30, *((PI, 1.5 * PI) if (sx, sz) == (1, 1) else (1.5 * PI, TAU) if (sx, sz) == (-1, 1) else (.5 * PI, PI) if (sx, sz) == (1, -1) else (0, .5 * PI)))], (0, -1, 0), .085, .04)
    K.proto('cluster', lambda k: P.cluster(k, 6, .26, 'gold'))
    for x in (-4.75, 0, 4.75):
        for z in (-5.6, 0, 5.6):
            K.put('cluster', T(x, H, z)); K.lamp(x, H - .45, z, 46, r=.22)
    K.proto('chair', lambda k: P.fauteuil(k, 'tapestry_rose', W, 'arched', legs='fluted', gilt='gold', stretcher=True), (.6, .8, .55))
    for n in (4, 6):
        K.proto(f'table{n}', F.dining_table(n), None)
    for i, (x, z) in enumerate([(-4.8, -5.8), (-4.8, -2.3), (-4.8, 1.6), (-4.8, 5.4), (4.8, -5.8), (4.8, -2.3), (4.8, 1.6), (4.8, 5.4), (0, -4.2), (-.4, -.6), (.6, 3.0)]):
        n = 6 if i > 7 else 4
        K.put(f'table{n}', T(x, 0, z), R('y', .4 * i)); K.colbox(x, .4, z, 1.2, .8, 1.2); K.lamp(x, 1.05, z, 2.4, 'ffb98a', .06)
        for q in range(n):
            K.put('chair', T(x, 0, z), R('y', .4 * i + q * TAU / n + PI), T(0, 0, -(.92 if n == 4 else 1.08)))
    K.spawn = (0, 0, Z - 1.5, PI)
    K.note(0, 1.2, -Z + .8, 'O restaurante de Gatti', 'Concessão de Luigi Gatti, fora da passagem. Na noite de 14 de abril, a família Widener ofereceu aqui um jantar ao capitão Smith.')
    K.portal('staircase', 0, 0, Z - .5, 1.1, 'Grande Escadaria', spawn=(5.3, 0, -3.9, 0)); K.portal('cafe', -X + .6, 0, Z - 1.2, .7, 'Café Parisien')


def suite(K):
    """Suíte B-52/54/56, de J. Bruce Ismay: sala de estar Luís XVI (fig. 95) e quarto (fig. 98)."""
    X, Z, H = 4.9, 2.9, 2.75
    K.expo = .88
    floor_plain(K, 'carpet_rose', X, Z)
    W, G = 'white', 'plaster_gilt'
    for i, L in ((0, 2 * X), (1, 2 * Z), (2, 2 * X), (3, 2 * Z)):
        ops = [opening(X + 2.2, .95, 2.05)] if i == 0 else []
        with side(K, i, X, Z):
            lambris(K, L, H, W, ops, .78)
            for o in ops:
                door(K, W, (o[0] + o[1]) / 2, .93, 2.04)
            if i == 2:
                for x in (1.3, 3.5, 2 * X - 3.5, 2 * X - 1.3):
                    _sash(K, x, .95, .8, 1.35, W); c = 'curtain_rose' if x < X else 'curtain_green'
                    drapes(K, x, .05, 2.45, .95, c); pelmet(K, x, 2.5, 1.25, c); K.lamp(x, 1.6, .6, 9, 'e8f0ff', .3)
                pan = (2.4, 2 * X - 2.4)
            else:
                pan = {0: (.95, 2.6, 4.1, 8.65), 1: (.9, 2.9, 4.9), 3: (.85, 4.95)}[i]
            for x in pan:
                w = .9 if i == 0 and x > 7 else 1.0 if i != 2 else .7
                P.boiserie(K, x, w, .95, 2.42, W, G)
                if i != 2:
                    with K.at(T(x, 1.75, .02)):
                        P.bracket(K, 2)
                    K.lamp(x, 1.9, .4, 4.2)
    for x, r in ((-.05, -PI / 2), (.12, PI / 2)):
        with K.at(T(x, 0, -Z if r < 0 else Z), R('y', r)):
            wall(K, 2 * Z, H, W, [(1.6, 4.2, 0, 2.2)], bay=1.0, frieze=0, dado=.78, upper=False)
            with K.at(T(2.9, 2.36, .04)):
                P.cartouche(K, G, .7, .26)
    for s in (-1, 1):                                                           # forro do vão: ombreiras, verga e soleira
        K.box(W, .035, 1.09, s * 1.285, .3, 2.2, .05, .006)
    K.box(W, .035, 2.175, 0, .3, .05, 2.6, .006); K.box('mahogany', .035, .006, 0, .3, .018, 2.54, .004)
    with K.at(T(.12, 0, 0), R('y', PI / 2)):
        for z, s in ((-1.3, 1), (1.3, -1)):
            curtain(K, 'curtain_rose', -z, .02, 2.2, s * .62, .03, 7)
        pelmet(K, 0, 2.24, 2.7, 'curtain_rose', .1, True)
    coffers(K, W, -X, -Z, -.05, Z, H + .001, 4, 4, .1, .1, fill='plaster', rose=False)
    K.quad('plaster', (.12, H, -Z), (X, H, -Z), (X, H, Z), (.12, H, Z)); P.leaf_frame(K, .45, -Z + .35, X - .35, Z - .35, H)
    for r in (1.0, .9):
        P.rib(K, P.ellipse(2.5, 0, 1.5 * r, 1.2 * r, 60)[:-1], H, .04, .018, 'plaster', True)
    P.garland(K, 'plaster', [(p[0], H - .006, p[1]) for p in P.ellipse(2.5, 0, 1.42, 1.14, 60)], (0, -1, 0), .08, .04)
    with side(K, 3, X, Z), K.at(T(Z, 0, .02)):
        fireplace(K, 'marble', 1.5, 1.12, .3); K.lamp(0, .3, .7, 9, 'ff9040', .1); K.ph('mantel_clock_01', T(0, 1.16, .18), S(1.35))
        with K.at(T(0, 1.3, .0)):
            arch_mirror(K, .95, .95, G)
    K.proto('crown', lambda k: P.crown_lamp(k, .2, 'gold')); K.put('crown', T(-2.47, H - .02, 0)); K.lamp(-2.47, H - .6, 0, 48, r=.25)
    K.proto('cluster', lambda k: P.cluster(k, 5, .22, 'gold')); K.put('cluster', T(2.5, H, 0)); K.lamp(2.5, H - .55, 0, 42, r=.25)
    K.proto('sq', lambda k: P.fauteuil(k, 'tapestry', 'mahogany', 'square', bw=.46, bh=.56, legs='fluted', gilt='gold'), (.6, .9, .6)); K.proto('sqs', lambda k: P.fauteuil(k, 'tapestry', 'mahogany', 'square', .5, .42, .56, arms=False, legs='fluted', gilt='gold'), (.5, .9, .5))
    with K.at(T(-2.4, 0, .1)):
        P.table_louis(K, .52, .52, .73, 'mahogany', 'mahogany'); K.colbox(0, .4, 0, .8, .8, .8)
    K.ph('tea_set_01', T(-2.4, .735, .1), S(.8))
    for a, n in ((.3, 'sq'), (2.0, 'sqs'), (3.6, 'sq'), (5.0, 'sqs')):
        K.put(n, T(-2.4, 0, .1), R('y', a), T(0, 0, -1.0))
    K.proto('sofa', lambda k: P.chesterfield(k, 'tapestry', 'mahogany', 1.55), (1.6, .8, .8)); K.put('sofa', T(-2.4, 0, Z - .75), R('y', PI))
    with K.at(T(-1.0, 0, -Z + .42)):
        P.writing_desk(K); K.colbox(0, .4, 0, 1.1, .8, .6)
    K.put('sqs', T(-1.0, 0, -Z + 1.15), R('y', PI + .3))
    K.proto('bed', _bed_georgian, (1.4, .9, 2.1)); K.put('bed', T(3.6, 0, .3), R('y', -PI / 2))
    for z in (-.95, 1.55):
        K.ph('ClassicNightstand_01', T(X - .35, 0, z), R('y', -PI / 2), S(.9)); K.lamp(X - .4, 1.0, z, 4, 'ffb98a', .06)
        with K.at(T(X - .35, .64, z)):
            F.lamp_table(K, 'shade_cream')
    with K.at(T(1.35, 0, Z - .34), R('y', PI)):                                    # penteadeira com espelho
        P.table_louis(K, .5, .28, .74, 'marble', 'mahogany')
        with K.at(T(0, .78, -.16)):
            o = [(math.cos(t) * .2, .3 + math.sin(t) * .27, .0) for t in np.linspace(0, TAU, 33)[:-1]]
            K.poly('mirror', o); K.poly('mahogany', [(p[0], p[1], -.02) for p in o][::-1]); K.tube('gold', o, .016, 8, close=True)
            for g in (-1, 1):
                K.lathe('mahogany', [(.02, -.04), (.012, .0), (.014, .28), (.02, .32), (.001, .36)], 10, g * .24, 0, 0)
        for g in (-1, 1):
            K.lathe('crystal', [(.025, .74), (.03, .78), (.01, .83), (.012, .86)], 10, g * .3, 0, .02)
        K.box('silver', .1, .748, .08, .2, .012, .05, .004)
    K.put('sqs', T(1.35, 0, Z - 1.0), R('y', 0))
    with K.at(T(3.75, 0, -Z + .3)):                                                  # cômoda-lavatório
        K.box('mahogany', 0, .42, 0, 1.1, .78, .5, .012, col=True); K.box('marble', 0, .83, 0, 1.16, .035, .56, .01); K.lathe('porcelain', [(.0, .85), (.12, .865), (.19, .93), (.2, .935), (.195, .925)], 28)
        for r in range(3):
            K.panel('mahogany', -.5, .08 + r * .245, 1.0, .22, PLAIN, z=.25)
            for g in (-1, 1):
                K.tube('brass', P.spline([(g * .26 - .05, .2 + r * .245, .262), (g * .26, .17 + r * .245, .285), (g * .26 + .05, .2 + r * .245, .262)], 4), .006, 6)
    K.ph('vintage_suitcase', T(.75, 0, -2.45), R('y', .15), S(.85))
    K.spawn = (-1.5, 0, 1.4, PI + .7)
    K.note(-4.4, 1.2, 0, 'Suíte B-52', 'Ocupada por J. Bruce Ismay, presidente da White Star. Com o convés privativo, custava até 870 libras na alta temporada.')
    K.portal('reception', 2.2, 0, -Z + .45, .8, 'Corredor · Recepção', spawn=(10.8, 0, -4.9, -1.2))


def _bed_georgian(k):
    """Cama de nogueira entalhada com cabeceira em palhinha e colcha de damasco."""
    w, l = 1.35, 2.05
    for z, h, s in ((-l / 2, 1.18, 1), (l / 2, .78, -1)):
        q = [tuple(p) for p in P.spline([(-w / 2, .22), (w / 2, .22), (w / 2, h * .84), (w * .36, h * .9), (w * .18, h * .98), (0, h), (-w * .18, h * .98), (-w * .36, h * .9), (-w / 2, h * .84)], 3, True)]
        with k.at(T(0, 0, z)):
            P.slab(k, 'walnut', q, .05, .015, .003); k.tube('mahogany', [(p[0], p[1], 0) for p in q], .028, 8, close=True)
            for g in (-1, 1):
                k.poly('wicker', [(p[0] * .86, .06 + p[1] * .9, g * .032) for p in q][::g]); k.lathe('mahogany', [(.02, 0), (.034, .03), (.026, .08), (.034, .24)], 12, g * (w / 2 - .02), 0, 0)
            with k.at(T(0, h - .02, .03 * s)):
                P.cartouche(k, 'mahogany', .4, .18, .0)
    k.box('walnut', 0, .33, 0, w - .02, .16, l - .04, .02)
    P.pad(k, 'linen', P._rrect(-w / 2 + .03, -l / 2 + .05, w / 2 - .03, l / 2 - .05, .08), .38, .22, .07, .02)
    P.pad(k, 'velvet_rose', P._rrect(-w / 2 + .005, -l / 2 + .6, w / 2 - .005, l / 2 - .04, .06), .41, .215, .06, .035)
    k.box('linen', 0, .625, -l / 2 + .68, w - .04, .03, .24, .014)
    for g in (-1, 1):
        k.grid('velvet_rose', [[(g * (w / 2 + .004), .56, z), (g * (w / 2 + .03 + .012 * math.sin(z * 26)), .22, z)] for z in np.linspace(-l / 2 + .62, l / 2 - .06, 25)], flip=g < 0)
        with k.at(T(g * w * .23, .66, -l / 2 + .3), R('x', .22)):
            P.pad(k, 'linen', P._rrect(-.27, -.19, .27, .19, .07), 0, .15, .07, .03, True)


# ---------------------------------------------------------------- Convés D

def _cove(K, x, z0, z1, s, y0, y1, r, m='plaster'):
    """Sanca em quarto de elipse que nasce da viga e morre no teto (prancha II)."""
    A = [(x + s * (r - r * math.cos(t)), y0 + (y1 - y0) * math.sin(t)) for t in np.linspace(0, PI / 2, 9)]
    n = max(1, round((z1 - z0) / 1.2))
    K.grid(m, [[(a, y, z0 + (z1 - z0) * k / n) for a, y in A] for k in range(n + 1)], flip=s > 0)
    b = 2.38
    for k in range(int((z1 - z0) / b) + 1):
        z = z0 + k * b
        for g in (-1, 1):
            q = [(a - s * .004, y - .004, z + g * (i / 8) ** 1.4 * .75) for i, (a, y) in enumerate(A)]
            K.tube('white', q, .02, 6)
            q = [(a - s * .004, y - .004, z + g * (1.19 - .32 * math.sin(PI * i / 8))) for i, (a, y) in enumerate(A)]
            K.tube('white', q, .016, 6)


def dining(K):
    """Salão de Jantar, Convés D: 28 m de boca, jacobino branco tirado de Hatfield e Haddon Hall, 532 lugares (prancha II)."""
    X, Z, H = 13.4, 11.4, 3.2
    K.expo = .95
    floor_plain(K, 'lino_dining', X, Z); flat_ceiling(K, X, Z, H, 'plaster')
    for i, L in ((0, 2 * X), (1, 2 * Z), (2, 2 * X), (3, 2 * Z)):
        ops = [opening(X, 2.6, 2.4)] if i == 2 else [opening(X - 7, 1.6), opening(X + 7, 1.6)] if i == 0 else []
        with side(K, i, X, Z):
            lambris(K, L, H, 'white', ops, .92, .2)
            n = round(L / 1.9)
            for j in range(n + 1):
                if not any(o[0] - .2 < j * L / n < o[1] + .2 for o in ops) and not (i == 0 and abs(j * L / n - X) < 1.9):
                    pilaster_at(K, 'white', j * L / n, .0, H - .42, .16, .06)
            for j in range(n):
                x = (j + .5) * L / n
                if any(o[0] - .8 < x < o[1] + .8 for o in ops) or (i == 0 and abs(x - X) < 1.9):
                    continue
                if i in (1, 3):
                    for q in (-1, 1):
                        leaded_window(K, x + q * .37, 1.1, .56, 1.45)
                    K.lamp(x, 1.8, .45, 9, 'ffe2b0', .25)
                else:
                    fn = K.arch(1.1, 1.62, 16); K.framed('white', fn, [(0, 0), (0, .03), (.03, .045), (.08, .03), (.1, .004)], x, 1.06, 0)
                    with K.at(T(x, 1.75, .01)):
                        P.cartouche(K, 'white', .5, .7, .0)
            for o in ops:
                for q in (-1, 1):
                    w = (o[1] - o[0]) / 2
                    door_glazed(K, (o[0] + o[1]) / 2 + q * w / 2, w, o[3], -q, 'milkglass_soft', 'white')
            if i == 0:                                                              # aparador de carvalho com o piano
                with K.at(T(X, 0, .3)):
                    sideboard(K, 'oak_carved', 3.2)
                K.box('oak_carved', X, 1.55, .12, 3.3, 1.2, .2, .02); P.rinceau(K, 'oak_carved', X - 1.55, X + 1.55, 2.3, .22, .22)
                for q in (-1, 0, 1):
                    fn = K.arch(.85, .95, 14); K.framed('oak_carved', fn, [(0, 0), (0, .03), (.03, .04), (.07, .02)], X + q * 1.05, 1.05, .22, fillmat='mirror' if q else None)
    cols = (-5.5, 5.5)
    for x in cols:
        beam(K, 'white', (x, -Z), (x, Z), 2.78, .3, .16)
        K.box('white', x, 2.99, 0, .3, .44, 2 * Z)
        for s in (-1, 1):
            _cove(K, x + s * .15, -Z, Z, s, 2.74, H, .95)
    a = 1.19
    K_ = lambda x: [z for z in np.arange(-Z + 1.9, Z - 1.2, 3.8)]
    for x in cols + (-9.5, 9.5):
        for z in K_(x):
            h = 2.62 if abs(x) < 6 else H
            K.colbox(x, h / 2, z, .3, h, .3)
            K.box('white', x, .1, z, .34, .2, .34, .012); K.lathe('white', [(.14, .2), (.15, .23), (.12, .27), (.105, .32), (.115, .36), (.1, .4), (.094, h - .3), (.11, h - .28), (.1, h - .24), (.13, h - .14), (.17, h - .08)], 28, x, 0, z, flute=16, fdepth=.04)
            K.box('white', x, h - .03, z, .36, .1, .36, .014)
            for k in range(4):
                t = k * PI / 2
                with K.at(T(x, h, z), R('y', t), T(.12, 0, 0)):
                    P.console(K, 'white', .3, .26, .1)
    for cx in [q * 2 * a for q in (-1.5, -.5, .5, 1.5)] + [s * (6.75 + (k + .5) * 2.2) for s in (-1, 1) for k in range(3)]:
        for j in range(-4, 5):
            P.strapwork(K, cx, j * 2 * a, a if abs(cx) < 5 else 1.1, H)
    K.proto('crown', lambda k: P.crown_lamp(k))
    for i, cx in enumerate([q * 2 * a for q in (-1.5, -.5, .5, 1.5)] + [s * (6.75 + (k + .5) * 2.2) for s in (-1, 1) for k in range(3)]):
        for j in range(-4, 5):
            if (i + j) % 2 == 0:
                K.put('crown', T(cx, H, j * 2 * a)); K.lamp(cx, H - .4, j * 2 * a, 30, r=.16)
    K.proto('chair', lambda k: P.jacobean_chair(k), (.55, .9, .55))
    for n in (4, 6, 8):
        K.proto(f'table{n}', F.dining_table(n), None)
    for i, x in enumerate((-11.5, -7.5, -3.6, 0, 3.6, 7.5, 11.5)):
        for j, z in enumerate((-8.9, -5.1, -1.3, 2.5, 6.3, 9.2)):
            if i == 3 and j == 5:
                continue
            n = 8 if i == 3 or (i in (1, 5) and j % 2) else 6 if (i + j) % 2 else 4
            K.put(f'table{n}', T(x, 0, z)); K.colbox(x, .4, z, 2.4 if n == 8 else 1.2, .8, 1.2); K.lamp(x, 1.05, z, 2.2, 'ffb98a', .06)
            if n < 8:
                r = {4: .92, 6: 1.1}[n]
                for q in range(n):
                    K.put('chair', T(x, 0, z), R('y', q * TAU / n + PI), T(0, 0, -r))
            else:
                for q in range(3):
                    for s in (0, PI):
                        K.put('chair', T(x, 0, z), R('y', s), T(-.66 + q * .66, 0, -.98))
                for s in (-1, 1):
                    K.put('chair', T(x, 0, z), R('y', s * PI / 2), T(0, 0, -1.68))
    K.spawn = (0, 0, 10.2, PI)
    K.note(0, .8, 2.5, 'Último jantar', 'Na noite de 14 de abril foram servidos cerca de dez pratos. Era o maior salão já posto a flutuar.')
    K.portal('reception', 0, 0, Z - .5, 1.3, 'Recepção do Convés D', spawn=(0, 0, -5.2, 0)); K.portal('boiler', 7, 0, -Z + .5, .9, 'Escada de serviço · Caldeiras')
    K.portal('cafe', -7, 0, -Z + .5, .9, 'Escada de ré · Café Parisien')


def reception(K):
    """Recepção do Convés D (fig. 77): lambris jacobinos brancos, vime, Axminster, tapeçaria de Aubusson e o pé da Grande Escadaria."""
    X, Z, H = 12.2, 6.6, 3.2
    K.expo = .95
    floor_plain(K, 'carpet_red', X, Z); flat_ceiling(K, X, Z, H, 'plaster')
    for i, L in ((0, 2 * X), (1, 2 * Z), (2, 2 * X), (3, 2 * Z)):
        ops = [opening(X, 2.6, 2.4)] if i == 0 else [opening(X - 5.6, 1.5), opening(X + 5.6, 1.5)] if i == 2 else [opening(.7 if i == 1 else L - .7, .95)]
        with side(K, i, X, Z):
            lambris(K, L, H, 'white', ops, .92, .2)
            n = round(L / 1.65)
            for j in range(n + 1):
                x = j * L / n
                if not any(o[0] - .15 < x < o[1] + .15 for o in ops) and not (i == 2 and abs(x - X) < 3):
                    pilaster_at(K, 'white', x, 0, H - .42, .15, .055)
            for j in range(n):
                x = (j + .5) * L / n
                if any(o[0] - .75 < x < o[1] + .75 for o in ops) or (i == 2 and abs(x - X) < 4) or i == 0 and abs(x - X) < 2.2:
                    continue
                if i in (1, 3) or j % 2 == 0:
                    leaded_window(K, x, 1.12, .86, 1.3); K.lamp(x, 1.75, .4, 8, 'ffe2b0', .2)
                else:
                    fn = K.arch(1.05, 1.6, 16); K.framed('white', fn, [(0, 0), (0, .03), (.03, .045), (.08, .03), (.1, .004)], x, 1.06, 0)
                    with K.at(T(x, 1.75, .01)):
                        P.cartouche(K, 'white', .5, .7)
            if i in (1, 3):
                door(K, 'white', .7 if i == 1 else L - .7, .93, 2.11, glass='bevel')
            if i == 0:
                for q in (-1, 1):
                    door_glazed(K, X + q * .65, 1.3, 2.4, -q, 'milkglass_soft', 'white')
            if i == 2:
                for x in (X - 5.6, X + 5.6):
                    with K.at(T(x, 0, 0)):
                        lift_gate(K, 1.5, 2.12)
    with K.at(T(0, 0, Z - 3.6)):                                                    # escada: lance final, balaustradas e candelabro
        flare_steps(K, 1.55, 1.6, 1.4, 8, .3)
        for sx in (-1, 1):
            curved_rail(K, sx, 1.55, 1.6, 1.4, 8, .3)
        K.box('oak', 0, 1.31, 2.6, 5.4, .18, 2.0); K.quad('lino_stairs', (-2.7, 1.402, 3.6), (2.7, 1.402, 3.6), (2.7, 1.402, 1.62), (-2.7, 1.402, 1.62))
        newel(K, 'oak_carved', 0, .17, -.45, 1.02, .24, finial=False)
        with K.at(T(0, 1.245, -.45)):
            candelabra(K)
    for sx in (-1, 1):
        pier(K, 'oak_carved', sx * 2.85, 4.4, H - .2, .32, (0, 2), cl=.36)
        K.box('white', sx * 2.75, H / 2, Z - 1.0, .12, H, 2.0, .01, col=True)
    beam(K, 'oak', (-3.4, 4.4), (3.4, 4.4), H, .3, .2)
    with side(K, 2, X, Z):
        K.quad('oak', (X - 2.7, 1.4, .02), (X + 2.7, 1.4, .02), (X + 2.7, H, .02), (X - 2.7, H, .02))
        w, h = 2.5, 1.45
        with K.at(T(X, 1.6, .03)):
            K.quad('tapestry_hunt', (-w / 2, 0, .012), (w / 2, 0, .012), (w / 2, h, .012), (-w / 2, h, .012), [(0, 0), (1, 0), (1, 1), (0, 1)]); K.panel('oak_carved', -w / 2 - .08, -.08, w + .16, h + .16, [(0, 0), (0, .05), (.04, .06), (.08, .02)], fill=False)
        K.lamp(X, 2.6, 1.0, 26, r=.2)
    for z0, z1 in ((-Z, -4.0), (-3.9, 1.25), (1.45, Z)):                            # laçaria por vão entre vigas
        nz = max(1, round((z1 - z0) / 2.6)); b = (z1 - z0) / nz / 2
        for i in range(-4, 5):
            for j in range(nz):
                cx, cz = i * 2.7, z0 + (2 * j + 1) * b
                if not (abs(cx) < 3 and cz > 3.0):
                    P.strapwork(K, cx, cz, 1.35, H, w=.045, h=.015, b=b)
    K.proto('crown', lambda k: P.crown_lamp(k))
    for i in range(-4, 5):
        for j, z in enumerate((-5.3, -2.6125, -.0375, 4.02)):
            if (i + j) % 2 == 0 and not (abs(i) < 2 and j == 3):
                K.put('crown', T(i * 2.7, H, z)); K.lamp(i * 2.7, H - .4, z, 38, r=.16)
    for x in (-8.2, 0, 8.2):                                                         # tapetes orientais sobre o Axminster
        w, d, z = (1.9, 1.15, -.9) if x else (2.3, 1.35, .15)
        K.box('fringe', x, .004, z, 2 * w + .14, .008, 2 * d); K.quad('rug', (x - w, .0095, z + d), (x + w, .0095, z + d), (x + w, .0095, z - d), (x - w, .0095, z - d), [(0, 0), (1, 0), (1, 1), (0, 1)])
    for x in (-8.1, -4.05, 4.05, 8.1):
        for z in (-3.96, 1.35):
            K.colbox(x, H / 2, z, .3, H, .3); K.box('white', x, .14, z, .36, .28, .36, .014); K.box('white', x, H / 2, z, .24, H, .24, .02); K.box('white', x, H - .1, z, .4, .1, .4, .02); K.box('white', x, H - .19, z, .32, .06, .32, .014)
            for k in range(4):
                with K.at(T(x, 0, z), R('y', k * PI / 2), T(0, 0, .12)):
                    K.panel('white', -.085, .36, .17, H - .75, PLAIN)
    beam(K, 'white', (-X, 1.35), (-3.0, 1.35), H, .26, .1); beam(K, 'white', (3.0, 1.35), (X, 1.35), H, .26, .1); beam(K, 'white', (-X, -3.96), (X, -3.96), H, .26, .1)
    K.proto('wchair', lambda k: P.cane_chair(k), (.7, .9, .6)); K.proto('wtable', lambda k: P.cane_table(k), (.6, .7, .6)); K.proto('palm', lambda k: F.palm(k, 1.7, 5), (.4, .6, .4)); K.proto('bergere', lambda k: P.wing_chair(k), (.7, .9, .65)); K.proto('chester', lambda k: P.chesterfield(k, 'tapestry_blue'), (1.8, .8, .8))
    spots = [(-10, -4.9), (-6.3, -5.2), (-10.2, -1.2), (-6.2, -1.4), (-10.1, 3.0), (-6.4, 3.4), (6.3, -5.2), (10.2, -1.2), (6.2, -1.4), (10.1, 3.0), (6.4, 3.4), (-3.4, -.9), (3.4, -1.0)]
    for i, (x, z) in enumerate(spots):
        K.put('wtable', T(x, 0, z)); n = 4 if i % 2 else 3
        if i % 3 == 0:
            K.ph('tea_set_01', T(x, .7, z), R('y', i), S(.7))
        for q in range(n):
            K.put('bergere' if (q == 0 and i % 4 == 1) else 'wchair', T(x, 0, z), R('y', q * TAU / n + i * .7), T(0, 0, -.8))
    for x, z in ((-11.6, 6), (11.6, 6), (-2.2, -6.1), (2.2, -6.1), (-3.5, 5.6), (3.5, 5.6)):
        K.put('palm', T(x, 0, z), R('y', x + z))
    for z in (-3.0, 4.7):
        for sx in (-1, 1):
            K.put('chester', T(sx * (X - .6), 0, z), R('y', -sx * PI / 2))
    with K.at(T(9.6, 0, -4.9), R('y', 2.3)):
        grand_piano(K); K.colbox(0, .5, 0, 1.5, 1, 2)
    K.spawn = (3.4, 0, -4.4, PI * 2 - .45)
    K.note(0, 1.2, 2.4, 'Candelabro do Convés D', 'No último andar da escadaria, o querubim dá lugar a um candelabro dourado com velas elétricas.')
    K.note(9.6, .8, -4.9, 'Piano Steinway', 'O quinteto de Wallace Hartley tocava aqui antes e depois do jantar.')
    K.portal('dining', 0, 0, -Z + .5, 1.3, 'Salão de Jantar'); K.portal('staircase', 0, 1.4, Z - 1.2, 1.2, 'Subir a Grande Escadaria', spawn=(0, 0, -3.2, 0))
    K.portal('turkish', -5.6, 0, Z - .5, .9, 'Elevador · Banho Turco'); K.portal('pool', 5.6, 0, Z - .5, .9, 'Elevador · Piscina')
    K.portal('suite', X - .6, 0, -5.9, .7, 'Corredor · Suíte B-52'); K.portal('scotland', -X + .6, 0, -5.9, .7, 'Escada de serviço · Scotland Road', spawn=(-.3, 0, 9.0, PI / 2))


# ---------------------------------------------------------------- Convés F e dos Botes

def _cusp(w, h, n=5, r=None):
    """Arco polilobado mourisco, contorno anti-horário com base em y = 0."""
    a = w / 2; s = h - a * 1.15
    P_ = [(-a, 0), (a, 0), (a, s)]
    for k in range(n):
        t0, t1 = PI * k / n, PI * (k + 1) / n
        p0, p1 = (a * math.cos(t0), s + a * 1.15 * math.sin(t0)), (a * math.cos(t1), s + a * 1.15 * math.sin(t1))
        for t in np.linspace(0, 1, 7)[1:]:
            b = math.sin(PI * t) * a * .13; m = (t0 + t1) / 2
            P_.append((p0[0] + (p1[0] - p0[0]) * t + math.cos(m) * b, p0[1] + (p1[1] - p0[1]) * t + math.sin(m) * b))
    return P_


def _moor_post(K, x, z, H, w=.17):
    """Pilar de teca com entrelaço mourisco nas quatro faces e capitel entalhado (fig. 87)."""
    K.colbox(x, H / 2, z, w + .08, H, w + .08)
    K.box('teak', x, .06, z, w + .1, .12, w + .1, .012); K.box('teak', x, H * .42, z, w, H * .84, w, .012)
    sq = lambda q, y: [(x - q, y, z - q), (x - q, y, z + q), (x + q, y, z + q), (x + q, y, z - q)]
    y1 = H - .5
    K.rings('teak', [sq(w / 2, y1), sq(w / 2 + .03, y1 + .03), sq(w / 2 + .01, y1 + .06), sq(w / 2 + .04, y1 + .15), sq(w / 2 + .055, y1 + .24), sq(w / 2 + .02, y1 + .34), sq(w / 2 + .06, y1 + .42), sq(w / 2 + .11, H)])
    for i in range(4):
        with K.at(T(x, 0, z), R('y', i * PI / 2), T(0, 0, w / 2 + .002)):
            n = int((y1 - .2) / .2)
            for g in (-1, 1):
                K.tube('gold_dull', [(g * w * .32 * math.sin(t * PI), .16 + t * .2, 0) for t in np.linspace(0, n, n * 7 + 1)], .0075, 5)
            for k in range(n):
                P.leaf(K, 'gold_dull', (0, .18 + k * .2, .002), (0, 1, 0), (0, 0, 1), .13, .05, .05)
            for g in (-1, 1):
                K.box('gold_dull', g * (w / 2 - .008), .16 + n * .1, .001, .007, n * .2, .006)
            with K.at(T(0, y1 + .2, .05)):
                P.leaf(K, 'gold_dull', (0, -.06, 0), (0, 1, 0), (0, 0, 1), .16, .1, .1)


def _couch(K):
    """Divã baixo com friso marchetado (fig. 87)."""
    w, l = .74, 1.9
    for x in (-1, 1):
        for z in (-1, 0, 1):
            K.box('teak', x * (w / 2 - .05), .13, z * (l / 2 - .06), .075, .26, .075, .006)
            for q in (-1, 1):
                if abs(z + q) < 2:
                    K.poly('teak', [(x * (w / 2 - .013), .26, z * (l / 2 - .06) + q * .04), (x * (w / 2 - .013), .26, z * (l / 2 - .06) + q * .16), (x * (w / 2 - .013), .15, z * (l / 2 - .06) + q * .04)][::x * q])
    K.box('teak', 0, .33, 0, w, .15, l, .008)
    for r in range(4):
        L = l if r % 2 else w; D = w if r % 2 else l
        with K.at(R('y', r * PI / 2), T(0, .33, D / 2 + .001)):
            n = int(L / .085)
            for i in range(n):
                x = -L / 2 + (i + .5) * L / n
                P.leaf(K, 'mop', (x - .03, .012 * (-1) ** i, 0), (1, .5 * (-1) ** i, 0), (0, 0, 1), .06, .026, 0)
                K.raw('mop', [(x - .02, -.062, .001), (x + .02, -.062, .001), (x, -.042, .001)], [(0, 1, 2)])
            for y in (-.036, .055):
                K.box('mop', 0, y, 0, L - .02, .006, .003)
    P.pad(K, 'couch_red', P._rrect(-w / 2 + .012, -l / 2 + .012, w / 2 - .012, l / 2 - .012, .05), .4, .1, .045, .03)
    with K.at(T(0, .5, -l / 2 + .22)):
        K.tube('couch_red', [(-w / 2 + .05, .06, 0), (-w * .3, .07, 0), (w * .3, .07, 0), (w / 2 - .05, .06, 0)], .09, 14, rs=[.07, .1, .1, .07])


def _camp_chair(K):
    """Cadeira dobrável de teca com assento de lona (fig. 87)."""
    c = P.spline([(0, .98, -.52), (0, .62, -.32), (0, .34, -.1), (0, .3, .1), (0, .36, .34)], 6)
    for s in (-1, 1):
        x = s * .3
        K.tube('teak', [(x, 1.04, -.55), (x, .0, .28)], .021, 8); K.tube('teak', [(x + s * .035, .4, .4), (x + s * .035, .0, -.36)], .021, 8)
        K.tube('teak', P.spline([(x + s * .03, .66, -.34), (x + s * .05, .62, -.08), (x + s * .05, .6, .2), (x + s * .05, .56, .36), (x + s * .05, .5, .4), (x + s * .05, .5, .34)], 5), .024, 8); K.rod('teak', (x + s * .045, .58, .24), (x + s * .035, .28, .18), .016, 8)
    for y, z in ((.02, .27), (.02, -.35), (1.0, -.53), (.37, .37)):
        K.rod('teak', (-.33, y, z), (.33, y, z), .016, 8)
    for f, o in ((True, 0), (False, .006)):
        K.grid('canvas_cloth', [[(x, p[1] - o, p[2]) for p in c] for x in np.linspace(-.27, .27, 5)], flip=f)


def _arab_lamp(K):
    """Lanterna árabe de bronze com vidro (fig. 87)."""
    K.rod('bronze', (0, 0, 0), (0, -.2, 0), .006, 6)
    K.lathe('bronze', [(.012, -.17), (.05, -.2), (.035, -.215), (.09, -.25), (.115, -.265), (.115, -.29), (.1, -.295)][::-1], 16)
    K.lathe('milkglass', [(.092, -.46), (.096, -.29)], 16, caps=False)
    K.lathe('bronze', [(.004, -.56), (.018, -.54), (.03, -.51), (.09, -.485), (.115, -.47), (.115, -.45), (.1, -.445)], 16)
    for i in range(8):
        a = i * PI / 4; K.rod('bronze', (math.cos(a) * .102, -.45, math.sin(a) * .102), (math.cos(a) * .102, -.29, math.sin(a) * .102), .0055, 5)
        for y in (-.29, -.45):
            K.sphere('bronze', math.cos(a) * .117, y, math.sin(a) * .117, .009, 6, 4)
    K.tube('bronze', [(math.cos(a) * .101, -.37, math.sin(a) * .101) for a in np.linspace(0, TAU, 25)[:-1]], .0055, 5, close=True)


def turkish(K):
    """Sala de repouso do Banho Turco, Convés F: árabe do século XVII, azulejos verdes e azuis, vigas douradas e painéis vermelhos (fig. 87)."""
    from rooms2 import damascus
    import doors as D_
    X, Z, H = 4.9, 3.1, 2.8
    K.expo = 1.35
    K.quad('tile_quatre', (-X, 0, Z), (X, 0, Z), (X, 0, -Z), (-X, 0, -Z)); K.colbox(0, -.1, 0, 2 * X, .2, 2 * Z)
    D = .8
    for i, L in ((0, 2 * X), (1, 2 * Z), (2, 2 * X), (3, 2 * Z)):
        op = opening(L / 2, .95, 2.06) if i == 1 else opening(.70, .80, 2.06) if i == 3 else None
        with side(K, i, X, Z):
            spans = [(0, op[0]), (op[1], L)] if op else [(0, L)]
            for a, b in spans:
                K.quad('tile_paisley', (a, D, 0), (b, D, 0), (b, H, 0), (a, H, 0)); K.colbox((a + b) / 2, H / 2, -.08, b - a, H, .16)
                K.box('teak', (a + b) / 2, D / 2, .02, b - a, D, .05); K.box('teak', (a + b) / 2, D + .02, .045, b - a, .05, .1, .01); K.box('teak', (a + b) / 2, .05, .04, b - a, .1, .09, .01)
                n = max(1, round((b - a) / .62))
                for q in range(n):
                    K.panel('teak', a + (q + .5) * (b - a) / n - .24, .16, .48, .54, FIELD, z=.045)
            if op:
                K.quad('tile_paisley', (op[0], 2.06, 0), (op[1], 2.06, 0), (op[1], H, 0), (op[0], H, 0)); K.colbox((op[0] + op[1]) / 2, 2.4, -.08, 1, .68, .16); m = (op[0] + op[1]) / 2; w = op[1] - op[0]; D_.place(K, 'turco', m, 0, w, 2.06)
                for g in (-1, 1):
                    K.box('teak', m + g * (w / 2 + .05), 1.06, .0, .1, 2.12, .13, .012)
                K.box('teak', m, 2.11, .0, w + .2, .1, .13, .012)
            bay = 1.24 if i in (0, 2) else L / 5
            n = round(L / bay); bay = L / n
            for j in range(n + 1):                                                   # pilastras de azulejo escuro com filete de teca
                x = min(max(j * bay, .11), L - .11)
                if op and op[0] - .2 < x < op[1] + .2:
                    continue
                K.quad('tile_band', (x - .11, D + .05, .012), (x + .11, D + .05, .012), (x + .11, H - .3, .012), (x - .11, H - .3, .012), [(0, 0), (1, 0), (1, 7), (0, 7)])
                for g in (-1, 1):
                    K.box('teak', x + g * .118, (D + H) / 2 - .1, .014, .014, H - D - .3, .03, .003)
            for a, b in spans:
                K.quad('tile_band', (a, H - .52, .01), (b, H - .52, .01), (b, H - .3, .01), (a, H - .3, .01), [(0, a / .22), (0, b / .22), (1, b / .22), (1, a / .22)][:1] + [(0, b / .22), (1, b / .22), (1, a / .22)])
            K.box('gold_dull', L / 2, H - .27, .05, L, .06, .1, .012)
            for q in range(int(L / .15)):                                             # cornija de mocárabes
                K.framed('gold_dull', lambda k: _cusp(.13 - 2 * k, .18 - k, 3), [(0, 0), (0, .03), (.014, .034), (.02, .012)], (q + .5) * L / int(L / .15), H - .24, .02, fillmat='turk_red')
            K.box('gold_dull', L / 2, H - .03, .06, L, .06, .12, .012)
            if i in (0, 2):                                                           # muxarabis sobre as vigias
                for j in range(n):
                    if (j % 2 == 0) == (i == 0) or i == 2:
                        x = (j + .5) * bay; w, h, y = .62, .78, 1.42
                        fn = lambda k, w=w, h=h: _cusp(w - 2 * k, h - k)
                        K.poly('shade_amber', [(x + p[0], y + p[1], .016) for p in fn(0)])
                        K.panel('teak', x - w / 2 - .1, y - .08, w + .2, h + .2, [(0, 0), (0, .05), (.02, .06), (.04, .035)], fill=False); K.framed('teak', fn, [(-.05, .035), (-.02, .05), (0, .045), (0, .016)], x, y, 0, fill=False)
                        for q in np.arange(-w / 2 + .03, w / 2, .062):
                            t = min(1, abs(q) / (w / 2)); K.rod('teak', (x + q, y, .026), (x + q, y + h - w * .575 + w * .575 * math.sqrt(1 - t * t), .026), .0065, 5)
                        for q in np.arange(.04, h - .02, .062):
                            u = max(0, (q - (h - w * .575)) / (w * .575)); e = w / 2 * math.sqrt(max(0, 1 - u * u)); K.rod('teak', (x - e, y + q, .026), (x + e, y + q, .026), .0065, 5)
                            for r in np.arange(-w / 2 + .03, w / 2, .062):
                                if abs(r) < e:
                                    K.box('teak', x + r, y + q, .028, .02, .02, .02, .004)
                        K.lamp(x, y + .4, .35, 5, 'ffcf90', .2)
            if i == 1:                                                                 # meia cúpula dourada sobre a porta principal
                m = L / 2
                for g in (-1, 1):
                    P.volute(K, 'teak', m + g * .52, 2.1, .12, .06, PI / 2, -g, .016, 1.1, 12)
                r = .5
                A = np.linspace(0, PI, 25)
                K.grid('gold_dull', [[(m + math.cos(t) * r * math.cos(q), 2.14 + .42 * math.sin(q) ** .8 + (.1 * (q / (PI / 2)) ** 6), .02 + math.sin(t) * r * .75 * math.cos(q)) for q in np.linspace(0, PI / 2, 10)] for t in A], flip=True)
                for t in A[::3]:
                    K.tube('gold', [(m + math.cos(t) * r * 1.01 * math.cos(q), 2.14 + .42 * math.sin(q) ** .8, .02 + math.sin(t) * r * .76 * math.cos(q)) for q in np.linspace(0, 1.4, 8)], .008, 5)
                K.tube('gold', [(m + math.cos(t) * r * 1.03, 2.13, .02 + math.sin(t) * r * .78) for t in A], .02, 8); K.lathe('gold', [(.02, 2.56), (.03, 2.6), (.008, 2.64), (.02, 2.67), (.001, 2.72)], 12, m, 0, .04)
    K.quad('turk_red', (-X, H, -Z), (X, H, -Z), (X, H, Z), (-X, H, Z))
    xs = [-3.7, -2.45, -1.23, 0, 1.23, 2.45, 3.7]; zs = [-1.25, 1.25]                 # grade de vigas douradas com painéis encarnados
    for x in xs:
        beam(K, 'gold_dull', (x, -Z), (x, Z), H, .13 if abs(x) not in (0, 2.45) else .17, .2)
    for z in zs:
        beam(K, 'gold_dull', (-X, z), (X, z), H, .18, .24)
    ex = [-X] + xs + [X]; ez = [-Z] + zs + [Z]
    for a, b in zip(ex, ex[1:]):
        for c, d in zip(ez, ez[1:]):
            cx, cz = (a + b) / 2, (c + d) / 2; u, v = (b - a) / 2 - .1, (d - c) / 2 - .13
            for k, m, w in ((0, 'gold_dull', .05), (.12, 'gold', .014), (.17, 'turk_blue', .02)):
                P.rib(K, [(cx - u + k, cz - v + k), (cx + u - k, cz - v + k), (cx + u - k, cz + v - k), (cx - u + k, cz + v - k)], H, w, .02 if k else .05, m, True)
            for s in (-1, 1):                                                         # nó mourisco
                P.rib(K, [(cx + .16 * math.cos(t + s * PI / 8) * (1 if q % 2 else .6), cz + .16 * math.sin(t + s * PI / 8) * (1 if q % 2 else .6)) for q, t in enumerate(np.arange(16) * PI / 8)], H, .012, .01, 'gold', True)
    K.proto('lamp', _arab_lamp)
    for a, b in zip(ex, ex[1:]):
        for c, d in zip(ez, ez[1:]):
            x, z = (a + b) / 2, (c + d) / 2
            K.put('lamp', T(x, H, z)); K.lamp(x, H - .62, z, 13, 'ffd6a0', .09)
    for x in (-2.45, 0, 2.45):
        for z in zs:
            _moor_post(K, x, z, H - .22)
    K.proto('couch', _couch, (.75, .55, 1.9)); K.proto('dtable', damascus, (.45, .6, .45)); K.proto('camp', _camp_chair, (.7, .7, .9))
    for x in (-4.0, -1.9, 1.9, 4.0):
        K.put('couch', T(x, 0, -Z + 1.1))
        if abs(x) < 2:
            K.put('couch', T(x, 0, Z - 1.1), R('y', PI))
    for x in (-3.0, -.95, .95, 3.0):
        K.put('dtable', T(x, 0, -Z + .5))
    for x, z, r in ((-3.5, .1, 1.2), (-1.0, .2, -1.9), (3.4, .9, -2.3), (.9, -.1, 2.4), (-3.6, 1.8, 2.6)):
        K.put('camp', T(x, 0, z), R('y', r))
    with side(K, 3, X, Z), K.at(T(Z, 0, 0)):                                           # bebedouro de mármore em moldura de azulejo
        K.box('teak', 0, .42, .16, 1.0, .84, .3, .012, col=True); K.panel('teak', -.4, .12, .8, .58, FIELD, z=.31)
        K.quad('tile_band', (-.5, .84, .03), (.5, .84, .03), (.5, 2.3, .03), (-.5, 2.3, .03), [(0, 0), (4, 0), (4, 6), (0, 6)]); K.panel('teak', -.55, .8, 1.1, 1.55, [(0, 0), (0, .08), (.03, .1), (.06, .05)], fill=False)
        fn = lambda k: _cusp(.5 - 2 * k, .95 - k); K.framed('marble', fn, [(-.09, .03), (-.09, .07), (0, .08), (.0, .02)], 0, 1.0, 0, fillmat='marble')
        K.lathe('marble', [(.02, .8), (.05, .84), (.16, .9), (.27, .99), (.28, 1.02), (.25, 1.02), (.14, .95), (0, .93)], 32, 0, 0, .27)
        with K.at(T(0, 1.42, .05)):
            K.sphere('gold', 0, 0, 0, .06, 14, 8, .8); P.shell(K, 'gold', .16, .12, .01)
        K.tube('gold', [(0, 1.38, .06), (0, 1.38, .18), (0, 1.33, .2)], .012, 8)
    with K.at(T(X - .42, 0, -1.7), R('y', -PI / 2)):                                    # penteadeira com espelho oitavado
        K.box('teak', 0, .74, 0, 1.0, .04, .5, .01); K.box('teak', 0, .67, 0, .92, .1, .42, .006); K.colbox(0, .4, 0, 1.0, .8, .5)
        for g in (-1, 1):
            for z in (-.19, .19):
                K.box('teak', g * .43, .33, z, .06, .66, .06, .006)
            K.lathe('teak', [(.018, .76), (.014, .9), (.018, 1.2), (.022, 1.45), (.001, 1.5)], 10, g * .27, 0, -.12)
        o = [(math.cos(t) * .23, 1.13 + math.sin(t) * .32, -.12) for t in np.arange(8) * PI / 4 + PI / 8]
        K.poly('mirror', o); K.poly('teak', [(p[0], p[1], -.14) for p in o][::-1]); K.tube('teak', o, .02, 8, close=True); K.tube('mop', [(p[0], p[1], p[2] + .02) for p in o], .004, 5, close=True)
    K.spawn = (3.9, 0, 0, -PI / 2)
    K.note(0, 1.2, -2.6, 'Sala de repouso', 'O ambiente mais bem preservado do naufrágio: em 2005 os robôs filmaram azulejos, teca e lanternas ainda no lugar.')
    K.portal('reception', X - .45, 0, 0, .8, 'Elevador · Convés D', spawn=(-5.6, 0, 5.0, PI)); K.portal('pool', -X + .6, 0, 2.4, .6, 'Corredor · Piscina', spawn=(3.6, 0, -5.4, 0))


def gym(K):
    """Ginásio, Convés dos Botes, boreste: assoalho corrido, lambri baixo de carvalho, parede branca apilastrada e janelas em arco (fig. 90)."""
    from rooms import arched_window
    from rooms2 import ride, bicycle, rower
    X, Z, H = 2.7, 6.7, 2.85
    K.expo = .8
    K.quad('floor_polish', (-X, 0, Z), (X, 0, Z), (X, 0, -Z), (-X, 0, -Z), [(Z, -X), (Z, X), (-Z, X), (-Z, -X)]); K.colbox(0, -.1, 0, 2 * X, .2, 2 * Z)
    for i, L in ((0, 2 * X), (1, 2 * Z), (2, 2 * X), (3, 2 * Z)):
        ops = [opening(X, 1.2)] if i == 2 else []
        with side(K, i, X, Z):
            wall(K, L, H, 'white', ops, bay=1.34, frieze=0, dado=.95, upper=False)
            for a, b in _solid(L, ops):                                               # lambri baixo de carvalho
                K.quad('oak', (a, 0, .022), (b, 0, .022), (b, .93, .022), (a, .93, .022)); K.box('oak', (a + b) / 2, .95, .05, b - a, .05, .1, .012); K.box('oak', (a + b) / 2, .08, .04, b - a, .16, .05, .01)
                n = max(1, round((b - a) / .67))
                for q in range(n):
                    K.panel('oak', a + (q + .5) * (b - a) / n - .27, .24, .54, .6, FIELD, z=.022)
            n = 6 if i in (1, 3) else 2
            for j in range(n + 1):
                x = min(max(j * L / n, .1), L - .1)
                if not any(o[0] - .15 < x < o[1] + .15 for o in ops):
                    pilaster_at(K, 'white', x, .98, H - .2, .17, .05)
            if i == 3:
                for j in range(6):
                    x = (j + .5) * L / 6
                    arched_window(K, x, 1.12, 1.15, 1.35, 'white'); K.lamp(x, 1.8, .6, 17, 'e6efff', .4)
            if i == 2:
                for q in (-1, 1):
                    door_glazed(K, X + q * .3, .6, 2.12, -q, 'milkglass_soft', 'white')
            if i == 1:                                                         # corte do navio, mapa das rotas e aparelho de pesos
                for x, w, m in ((3.35, 1.9, 'canvas_map'), (7.8, 1.95, 'canvas_ship')):
                    K.panel('oak_carved', x - w / 2, 1.2, w, 1.05, [(0, 0), (0, .06), (.04, .08), (.09, .05), (.1, .03)], fill=False, z=.02)
                    K.quad(m, (x - w / 2 + .1, 1.3, .05), (x + w / 2 - .1, 1.3, .05), (x + w / 2 - .1, 2.15, .05), (x - w / 2 + .1, 2.15, .05), [(0, 0), (1, 0), (1, 1), (0, 1)])
                with K.at(T(5.6, 0, .1)):
                    K.box('teak', 0, 1.2, 0, .5, 2.4, .06, .01)
                    for s in (-1, 1):
                        K.rod('steel', (s * .16, .2, .1), (s * .16, 2.2, .1), .012, 8); K.rod('rubber', (s * .16, 2.2, .14), (s * .16, .9, .14), .006, 6); K.lathe('teak', [(.02, -.06), (.024, 0), (.02, .06)], 10, s * .16, .85, .14)
                        with K.at(T(s * .16, 2.2, .12), R('z', PI / 2)):
                            K.lathe('brass', [(.05, -.012), (.04, 0), (.05, .012)], 18)
                        for q in range(5):
                            K.box('iron', s * .16, .3 + q * .055, .1, .14, .05, .08, .008)
    flat_ceiling(K, X, Z, H, 'white')
    beam(K, 'white', (0, -Z), (0, Z), H, .16, .18)
    for j in range(15):
        z = -Z + (j + .5) * 2 * Z / 15; K.box('white', 0, H - .06, z, 2 * X, .12, .085, .012, faces='zZy')
    K.proto('plafon', lambda k: P.crown_lamp(k, .15, 'brass'))
    for j in range(5):
        for x in (-1.35, 1.35):
            z = -Z + (3 * j + 2) * 2 * Z / 15 - Z / 15 + .45
            K.put('plafon', T(x, H, z)); K.lamp(x, H - .32, z, 9, r=.1)
    K.proto('horse', lambda k: ride(k, 'horse'), (.6, 1.3, 1)); K.proto('camel', lambda k: ride(k, 'camel'), (.6, 1.3, 1)); K.proto('bike', bicycle, (.5, 1.2, 1.2)); K.proto('rower', rower, (.8, .5, 2))
    K.put('camel', T(-1.3, 0, 4.0), R('y', PI / 2)); K.put('camel', T(-1.3, 0, 2.2), R('y', PI / 2)); K.put('horse', T(-1.3, 0, .4), R('y', PI / 2))
    K.put('bike', T(-1.3, 0, -2.2), R('y', PI / 2 + .1)); K.put('bike', T(-1.3, 0, -3.5), R('y', PI / 2 - .1)); K.put('rower', T(.9, 0, -4.7), R('y', .1)); K.put('rower', T(1.5, 0, 1.5), R('y', PI))
    with K.at(T(1.3, 0, -1.8)):                                                 # saco de pancadas
        K.rod('steel', (0, H - .1, 0), (0, 1.9, 0), .008); K.lathe('saddle', [(.001, .9), (.13, .95), (.18, 1.15), (.18, 1.55), (.12, 1.82), (.03, 1.9)], 22); K.colbox(0, 1.3, 0, .36, 1, .36)
    K.spawn = (.6, 0, Z - 1.3, PI + .15)
    K.note(-1.3, 1.1, 3.1, 'Camelos elétricos', 'Balançavam por motor para "exercitar o fígado". O instrutor T. W. McCawley recebia os passageiros de flanela branca.')
    K.portal('staircase', 0, 0, Z - .45, .9, 'Grande Escadaria · Convés dos Botes', spawn=(-6.6, 2.9, -3.5, 1.6))
