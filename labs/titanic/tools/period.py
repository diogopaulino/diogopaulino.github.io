"""Vocabulário de época modelado a partir das fotos de The Shipbuilder (junho de 1911, domínio público):
móveis Luís XV/XVI, georgianos e jacobinos, talha, gesso, lustres. Frente dos assentos = +z, origem no chão."""
import math
import numpy as np
from kit import *

PI = math.pi


# ---------------------------------------------------------------- utilidades

def spline(p, n=6, close=False):
    """Catmull-Rom com n pontos por trecho."""
    p = np.asarray(p, float)
    m = len(p)
    out = []
    for i in range(m if close else m - 1):
        g = lambda k: p[(i + k) % m] if close else p[min(max(i + k, 0), m - 1)]
        a, b, c, d = g(-1), g(0), g(1), g(2)
        for t in np.linspace(0, 1, n + 1)[:-1]:
            out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t ** 3))
    if not close:
        out.append(p[-1])
    return np.array(out)


def pad(K, m, outline, y0, h, soft=.06, dome=.012, both=False):
    """Estofado de contorno livre no plano XZ: lateral, borda arredondada e topo abaulado."""
    o = np.asarray(outline, float)
    if np.sum(o[:, 0] * np.roll(o[:, 1], -1) - np.roll(o[:, 0], -1) * o[:, 1]) > 0:
        o = o[::-1]
    c = (o.max(0) + o.min(0)) / 2
    R_ = np.abs(o - c).max()
    ring = lambda ins, y: [(c[0] + (q[0] - c[0]) * (1 - ins / R_), y, c[1] + (q[1] - c[1]) * (1 - ins / R_)) for q in o]
    r = min(soft, h * .5)
    seq = [(r * (1 - math.sin(a)), y0 + r * (1 - math.cos(a))) for a in np.linspace(0, PI / 2, 4)] if both else [(0, y0)]
    seq += [(r * (1 - math.cos(a)), y0 + h - r + r * math.sin(a)) for a in np.linspace(0, PI / 2, 5)]
    seq += [(R_ * .45, y0 + h + dome * .7), (R_ * .8, y0 + h + dome)]
    rr = [ring(*q) for q in seq]
    K.rings(m, rr, fill=True)
    if both:
        K.poly(m, rr[0][::-1])


def slab(K, m, outline, th, soft=.02, dome=.01):
    """Estofado vertical (plano XY), espessura th centrada em z = 0, almofadado nas duas faces."""
    with K.at(R('x', PI / 2)):
        pad(K, m, [(p[0], -p[1]) for p in outline], -th / 2, th, soft, dome, True)


def leaf(K, m, p, d, up, L, w, curl=.25):
    """Folha de acanto: nervura central em relevo, ponta recurvada."""
    p, d, up = (np.asarray(q, float) for q in (p, d, up))
    d = d / np.linalg.norm(d); s = np.cross(up, d); s /= np.linalg.norm(s) + 1e-9
    P_ = []
    for t, k, z in ((0, .25, .15), (.3, .95, .5), (.62, .8, .55), (.86, .4, .75), (1, .02, 1.0)):
        c = p + d * L * t + up * (w * .35 * math.sin(PI * min(1, t * 1.05)) + curl * w * z * t)
        P_.append([c - s * w * k * .5, c + up * w * .22 * k, c + s * w * k * .5])
    K.grid(m, P_)


def garland(K, m, pts, up, L=.06, w=.028, step=None, both=True):
    """Festão contínuo de folhas ao longo de uma polilinha."""
    P_ = np.asarray(pts, float)
    seg = np.linalg.norm(np.diff(P_, axis=0), axis=1); cum = np.concatenate([[0], np.cumsum(seg)])
    st = step or L * .62
    up = np.asarray(up, float)
    for i, s in enumerate(np.arange(0, cum[-1] - L * .5, st)):
        q = np.array([np.interp(s, cum, P_[:, k]) for k in range(3)]); e = np.array([np.interp(min(s + .02, cum[-1]), cum, P_[:, k]) for k in range(3)])
        d = e - q
        if np.linalg.norm(d) < 1e-6:
            continue
        d /= np.linalg.norm(d); sd = np.cross(up, d)
        for g in ((-1, 1) if both else ((-1) ** i,)):
            leaf(K, m, q, d + sd * .55 * g, up, L, w)


def volute(K, m, x, y, z, r, a0=0, hand=1, w=.012, turns=1.3, seg=20, plane='xy', leaves=0):
    """Voluta em relevo que engrossa para fora. plane 'xy' (parede) ou 'xz' (teto, relevo para baixo)."""
    pts, rs = [], []
    for t in np.linspace(0, 1, seg):
        a = a0 + hand * t * turns * TAU; q = r * ((1 - t) ** .8 * .92 + .08)
        u, v = math.cos(a) * q, math.sin(a) * q
        pts.append((x + u, y + v, z) if plane == 'xy' else (x + u, y, z + v)); rs.append(w * (.55 + .6 * math.sin(PI * min(1, .15 + t * .85))))
    K.tube(m, pts, w, 6, rs=rs)
    K.sphere(m, *pts[-1], w * 1.35, 7, 4)
    up = (0, 0, 1) if plane == 'xy' else (0, -1, 0)
    for i in range(1, 1 + leaves):
        j = int(i * seg * .45 / max(1, leaves)) + 1
        d = np.array(pts[j + 1]) - np.array(pts[j])
        o = np.array(pts[j]) - np.array((x, y, z))
        leaf(K, m, pts[j], d / np.linalg.norm(d) + o / (np.linalg.norm(o) + 1e-9) * .8, up, r * .55, r * .22)


def rinceau(K, m, x0, x1, y, h, z=.02, plane='xy'):
    """Friso de rinceaux: volutas alternadas com folhagem e florão no centro."""
    n = max(2, round((x1 - x0) / (h * 1.15)))
    s = (x1 - x0) / n
    for i in range(n):
        x = x0 + (i + .5) * s; g = 1 if i % 2 else -1
        with K.at(T(x, y, z) if plane == 'xy' else T(x, z, y)):
            volute(K, m, 0, 0, 0, h * .4, PI / 2 * -g, g, h * .035, 1.35, 16, plane, 3)
            up = (0, 0, 1) if plane == 'xy' else (0, -1, 0)
            for k in range(5):
                a = k * TAU / 5
                leaf(K, m, (0, 0, 0), (math.cos(a), math.sin(a), 0) if plane == 'xy' else (math.cos(a), 0, math.sin(a)), up, h * .15, h * .09)


def shell(K, m, w, h, z=0):
    """Concha rocaille com raios, no plano XY, base em y = 0."""
    n = 9
    for i in range(n):
        a = PI * (.06 + .88 * i / (n - 1)); L = h * (.72 + .28 * math.sin(a))
        c, s = math.cos(a), math.sin(a)
        K.tube(m, [(0, 0, z), (c * w * .3, s * L * .55, z + h * .16), (c * w * .5, s * L, z + h * .05)], .01, 6, rs=[h * .03, h * .075, h * .05])
    K.sphere(m, 0, 0, z + h * .04, h * .14, 10, 6)


def cartouche(K, m, w, h, z=.02, face=None):
    """Cartela rocaille: concha, volutas em C e folhas; centro liso opcional."""
    if face:
        pts = [(math.cos(a) * w * .27, math.sin(a) * h * .34, z) for a in np.linspace(0, TAU, 25)[:-1]]
        K.poly(face, pts); K.tube(m, [(p[0], p[1], z + .004) for p in pts], h * .025, 6, close=True)
    with K.at(T(0, h * .3, 0)):
        shell(K, m, w * .42, h * .28, z)
    for g in (-1, 1):
        volute(K, m, g * w * .33, h * .16, z, h * .17, PI / 2 + g * .4, -g, h * .03, 1.2, 16, 'xy', 2)
        volute(K, m, g * w * .3, -h * .2, z, h * .15, -PI / 2 - g * .4, g, h * .028, 1.2, 16, 'xy', 2)
        for k in range(3):
            leaf(K, m, (g * w * .1, -h * .34, z), (g * (.4 + k * .5), -1 + k * .35, 0), (0, 0, 1), h * .24, h * .09)
    leaf(K, m, (0, -h * .32, z), (0, -1, 0), (0, 0, 1), h * .3, h * .13)


# ---------------------------------------------------------------- pernas

def cabriole(K, m, x, z, h, dx, dz, s=1.0, gilt=None):
    """Perna cabriolé Luís XV: joelho entalhado, tornozelo fino e pé em voluta."""
    d = math.hypot(dx, dz); dx, dz = dx / d, dz / d
    q = [(0, 1.0, .031), (.022, .9, .036), (.03, .76, .031), (.018, .55, .022), (.0, .34, .0155), (-.006, .18, .013), (.004, .08, .014), (.024, .03, .018), (.034, .012, .012)]
    p = spline([(a, b, c) for a, b, c in q], 2)
    K.tube(m, [(x + dx * a * s, h * b, z + dz * a * s) for a, b, c in p], .02, 9, rs=[c * s for a, b, c in p])
    g = gilt or m
    leaf(K, g, (x + dx * .05 * s, h * .95, z + dz * .05 * s), (dx * .15, -1, dz * .15), (dx, 0, dz), h * .3, .042 * s, .1)
    for k in (-1, 1):
        leaf(K, g, (x + dx * .046 * s, h * .93, z + dz * .046 * s), (dx * .1 - dz * k * .7, -1, dz * .1 + dx * k * .7), (dx, 0, dz), h * .2, .03 * s, .1)


def fluted(K, m, x, z, h, r=.024):
    """Perna Luís XVI: torneada em cone, canelada."""
    K.box(m, x, h - .03, z, r * 2.3, .06, r * 2.3, .004)
    K.lathe(m, [(r * .3, 0), (r * .62, .012), (r * .55, .03), (r * .5, .035), (r * .56, .05), (r * .95, h - .1), (r * .7, h - .09), (r * 1.08, h - .075), (r * .85, h - .06)], 16, x, 0, z, flute=8, fdepth=.12)


def taper(K, m, x, z, h, r0, r1, dx=0, dz=0):
    """Perna quadrada afilada e aberta."""
    q = lambda r, ox, oz, y: [(x + ox + a * r, y, z + oz + b * r) for a, b in ((-1, -1), (-1, 1), (1, 1), (1, -1))]
    K.rings(m, [q(r1, dx, dz, 0), q(r1 * 1.1, dx * .96, dz * .96, h * .06), q(r0, 0, 0, h)]); K.poly(m, q(r1, dx, dz, 0)[::-1])


# ---------------------------------------------------------------- assentos

def shell_seat(K, m, path, normals, ht, y0=.2, roll=.034, th=.05, flare=.05, inner=.36, nails=True, frame=None, wood='mahogany'):
    """Casca estofada contínua de encosto e braços (poltrona em concha, Chesterfield): uma seção por ponto do caminho."""
    P_ = []
    for p, n, h in zip(path, normals, ht):
        f = flare * min(1, (h - .4) / .5)
        cy = h - roll
        sec = [(0, y0), (.012, y0 + (cy - y0) * .3), (.02 + f * .5, y0 + (cy - y0) * .66), (f + roll, cy - roll * .4)]
        sec += [(f + roll * math.cos(a), cy + roll * math.sin(a)) for a in np.linspace(0, PI, 7)]
        sec += [(f - roll - .008, cy - roll * .9), (f * .55 - th, inner + (cy - inner) * .55), (-th * 1.1, inner + (cy - inner) * .2), (-th, inner - .04)]
        P_.append([(p[0] + n[0] * o, y, p[1] + n[1] * o) for o, y in sec])
    P_ = np.array(P_)
    L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P_[:, 6], axis=0), axis=1))]); M = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P_[len(P_) // 2], axis=0), axis=1))])
    K.grid(m, P_, [[(l, k) for k in M] for l in L], flip=True)
    K.poly(m, list(P_[0])[::-1]); K.poly(m, list(P_[-1]))
    if frame:
        for e in (P_[0], P_[-1]):
            K.tube(frame, [tuple(q) for q in e[:12]], .009, 6)
    if nails:
        for e, z in ((P_[0], .004), (P_[-1], .004)):
            q = spline(e[0:10], 3)
            c = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))])
            for s in np.arange(.02, c[-1], .034):
                nail(K, *[np.interp(s, c, q[:, k]) + (z if k == 2 else 0) for k in range(3)])
        q = P_[:, 0]; c = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))])
        nn = np.array([(a[0], 0, a[1]) for a in normals])
        for s in np.arange(.02, c[-1], .036):
            p = [np.interp(s, c, q[:, k]) for k in range(3)]; o = [np.interp(s, c, nn[:, k]) for k in range(3)]
            nail(K, p[0] + o[0] * .004, p[1] + .018, p[2] + o[2] * .004, o)
    return P_


def tub(K, m='tapestry_green', wood='mahogany', back=.93, arm=.6, r=.33):
    """Poltrona em concha do fumoir (fig. 82): encosto alto em arco que desce contínuo até os braços."""
    n = 30
    L0 = .27; Lc = PI * r
    path, nor, ht = [], [], []
    for i in range(n + 1):
        s = -(L0 + Lc / 2) + (2 * L0 + Lc) * i / n; a = abs(s); g = 1 if s > 0 else -1
        if a > Lc / 2:
            path.append((g * r, a - Lc / 2)); nor.append((g, 0))
        else:
            t = s / r; path.append((math.sin(t) * r, -math.cos(t) * r)); nor.append((math.sin(t), -math.cos(t)))
        u = a / (L0 + Lc / 2)
        q = .5 + .5 * math.cos(PI * min(1, u / .86))
        ht.append(arm + (back - arm) * q ** .85 - .03 * max(0, u - .86) / .14)
    shell_seat(K, m, path, nor, ht, y0=.2, roll=.034, th=.06, flare=.06)
    o = [(math.sin(t) * (r - .055), -math.cos(t) * (r - .055)) for t in np.linspace(-PI / 2, PI / 2, 15)]
    front = [((r - .055) * math.cos(t), .24 + .06 * math.sin(t)) for t in np.linspace(0, PI, 9)]
    pad(K, m, o + front, .3, .16, .05, .02)
    K.grid(m, [[(x, .2, z - .004), (x, .34, z)] for x, z in front], flip=True)
    for k in np.arange(0, 1.001, 1 / 14):
        t = PI * k
        nail(K, (r - .053) * math.cos(t), .216, .242 + .06 * math.sin(t))
    for g in (-1, 1):
        taper(K, wood, g * (r - .04), .22, .21, .024, .014, g * .012, .02); taper(K, wood, g * (r - .1), -.22, .21, .024, .014, g * .03, -.05)


def chesterfield(K, m='tapestry', wood='mahogany', w=1.75, d=.78, h=.84):
    """Sofá de braços e encosto enrolados com pés entalhados (fig. 79)."""
    a, b, c = w / 2 - .1, -d / 2 + .1, .13
    pts = [(-a, d / 2 - .06), (-a, .0), (-a, b + c)] + [(-a + c - c * math.cos(t), b + c - c * math.sin(t)) for t in np.linspace(0, PI / 2, 6)[1:]]
    pts += [(x, b) for x in np.linspace(-a + c, a - c, 9)[1:]]
    pts += [(-p[0], p[1]) for p in pts[:8][::-1]][1:]
    P_ = np.array(pts); nn = []
    for i in range(len(P_)):
        t = P_[min(i + 1, len(P_) - 1)] - P_[max(i - 1, 0)]; t = t / np.linalg.norm(t); nn.append((t[1], -t[0]))
    nn = [(-a_, -b_) if (p[0] * a_ + (p[1] - .1) * b_) < 0 else (a_, b_) for (a_, b_), p in zip(nn, P_)]
    shell_seat(K, m, pts, nn, [h] * len(pts), y0=.2, roll=.075, th=.06, flare=.05, inner=.4)
    for g in (-1, 1):
        for sz in (d / 2 - .1, -d / 2 + .14):
            cabriole(K, wood, g * (w / 2 - .14), sz, .2, g * .6, 1 if sz > 0 else -1, 1.2)
    pad(K, m, _rrect(-a + .055, b + .055, a - .055, d / 2 - .03, .05), .3, .17, .06, .025)
    K.box(m, 0, .27, d / 2 - .07, w - .3, .14, .06, .02)
    K.tube(wood, [(x, .2 - .018 * math.cos(x / (w / 2) * PI * 2), d / 2 - .045) for x in np.linspace(-w / 2 + .14, w / 2 - .14, 21)], .02, 7)


def _rrect(x0, z0, x1, z1, r, n=4):
    o = []
    for cx, cz, a in ((x1 - r, z1 - r, 0), (x0 + r, z1 - r, PI / 2), (x0 + r, z0 + r, PI), (x1 - r, z0 + r, 1.5 * PI)):
        o += [(cx + r * math.cos(a + t), cz + r * math.sin(a + t)) for t in np.linspace(0, PI / 2, n)]
    return o


def _back_shape(kind, w, h):
    """Contorno do encosto (x, y), base em y = 0."""
    if kind == 'oval':
        return [(w / 2 * math.cos(t), h / 2 + h / 2 * math.sin(t)) for t in np.linspace(0, TAU, 29)[:-1]]
    if kind == 'arched':
        return [(-w / 2 * .92, 0), (w / 2 * .92, 0)] + [(w / 2 * math.cos(t) ** (.62) if math.cos(t) > 0 else -w / 2 * (-math.cos(t)) ** .62, h * .62 + h * .38 * math.sin(t) ** .8) for t in np.linspace(0, PI, 17)]
    if kind == 'square':
        return _rrect(-w / 2, 0, w / 2, h, .012, 2)
    p = [(-w * .42, 0), (w * .42, 0), (w * .46, h * .35), (w * .52, h * .72), (w * .46, h * .9), (w * .28, h * .94), (w * .12, h * 1.0), (0, h * 1.02), (-w * .12, h * 1.0), (-w * .28, h * .94), (-w * .46, h * .9), (-w * .52, h * .72), (-w * .46, h * .35)]
    return [tuple(q) for q in spline(p, 3, True)]


def fauteuil(K, m='tapestry', wood='oak_carved', back='violin', w=.56, bw=.5, bh=.5, seat=.44, arms=True, legs='cabriole', gilt=None, tilt=.16, stretcher=False):
    """Poltrona de salão em estrutura entalhada: encosto em moldura, braços com manchettes e cintura recortada."""
    zf, zb = .27, -.24
    o = [(-w / 2, zf - .02), (-w * .25, zf + .012), (0, zf + .022), (w * .25, zf + .012), (w / 2, zf - .02), (w / 2 + .005, .06), (w * .42, zb), (0, zb - .01), (-w * .42, zb), (-w / 2 - .005, .06)]
    o = [tuple(q) for q in spline(o, 3, True)]
    pad(K, m, o, seat - .06, .1, .04, .022)
    n = len(o)
    K.rings(wood, [[(p[0] * 1.03, seat - .13 - .012 * math.cos(math.atan2(p[1], p[0]) * 4), p[1] * 1.03) for p in o][::-1], [(p[0] * 1.045, seat - .09, p[1] * 1.045) for p in o][::-1], [(p[0] * 1.03, seat - .05, p[1] * 1.03) for p in o][::-1], [(p[0] * .98, seat - .045, p[1] * .98) for p in o][::-1]])
    if gilt or legs == 'cabriole':
        with K.at(T(0, seat - .1, zf + .034)):
            for k in (-1, 0, 1):
                leaf(K, gilt or wood, (0, .01, 0), (k * .9, -.5, 0), (0, 0, 1), .055, .026)
    lh = seat - .1
    for g in (-1, 1):
        if legs == 'cabriole':
            cabriole(K, wood, g * (w / 2 - .03), zf - .05, lh, g, 1, 1, gilt); cabriole(K, wood, g * (w * .4), zb + .03, lh, g * .7, -1, .85, gilt)
        else:
            fluted(K, wood, g * (w / 2 - .03), zf - .045, lh); fluted(K, wood, g * (w * .4), zb + .03, lh)
    if stretcher:
        for g in (-1, 1):
            K.tube(wood, [(g * (w / 2 - .03), .12, zf - .05), (g * .05, .15, 0), (g * w * .4, .12, zb + .03)], .009, 6)
        K.sphere(wood, 0, .15, 0, .025, 9, 6)
    with K.at(T(0, seat + .09, zb - .01), R('x', -tilt)):
        s = _back_shape(back, bw, bh)
        slab(K, m, [(p[0] * .93, p[1] * .94 + bh * .03) for p in s], .055, .024, .014)
        K.tube(wood, [(p[0], p[1], 0) for p in s], .02, 8, close=True)
        K.tube(gilt or wood, [(p[0] * .955, p[1] * .96 + bh * .02, .017) for p in s], .006, 5, close=True)
        for g in (-1, 1):
            K.tube(wood, [(g * w * .4, -.13, .02), (g * bw * .4, .03, 0)], .02, 7)
        if back != 'square':
            with K.at(T(0, bh * 1.0, .008)):
                for k in (-1, 1):
                    leaf(K, gilt or wood, (0, 0, .012), (k, .15, 0), (0, 0, 1), .1, .03); leaf(K, gilt or wood, (0, 0, .014), (k * .6, .7, 0), (0, 0, 1), .06, .028)
                K.sphere(gilt or wood, 0, .01, .014, .016, 8, 5)
        else:
            for g in (-1, 1):
                K.sphere(wood, g * bw / 2, bh + .025, 0, .016, 8, 6)
    if arms:
        for g in (-1, 1):
            x = w / 2
            p = spline([(g * bw * .47, seat + .33, zb - .045), (g * (x + .02), seat + .3, -.1), (g * (x + .035), seat + .25, .06), (g * (x + .03), seat + .235, .15), (g * (x + .02), seat + .2, .175), (g * (x + .006), seat + .1, .13), (g * (x - .004), seat - .05, .16)], 4)
            K.tube(wood, p, .017, 8, rs=[.015 + .006 * math.sin(PI * i / len(p)) for i in range(len(p))])
            K.tube(m, [tuple(q + np.array([0, .014, 0])) for q in p[6:13]], .024, 8, rs=[.008, .022, .026, .027, .026, .02, .008])
            with K.at(T(g * (x + .03), seat + .235, .16), R('y', PI / 2)):
                volute(K, wood, 0, 0, 0, .026, 0, -1, .009, 1.1, 10)


def wing_chair(K, m='tapestry', wood='oak_carved', gilt=None):
    """Bergère de orelhas do lounge (fig. 79, primeiro plano): encosto alto com crista entalhada e abas que descem até os braços."""
    w, seat = .62, .42
    o = [tuple(q) for q in spline([(-w / 2, .27), (0, .31), (w / 2, .27), (w / 2, .0), (w * .43, -.25), (0, -.27), (-w * .43, -.25), (-w / 2, 0)], 3, True)]
    pad(K, m, o, seat - .08, .15, .05, .03)
    K.rings(wood, [[(p[0] * 1.03, seat - .16 - .014 * math.cos(math.atan2(p[1], p[0]) * 4), p[1] * 1.03) for p in o][::-1], [(p[0] * 1.05, seat - .11, p[1] * 1.05) for p in o][::-1], [(p[0] * 1.02, seat - .075, p[1] * 1.02) for p in o][::-1]])
    for g in (-1, 1):
        cabriole(K, wood, g * (w / 2 - .03), .23, seat - .13, g, 1, 1.15, gilt); cabriole(K, wood, g * w * .38, -.2, seat - .13, g * .6, -1, 1, gilt)
    bh = .74
    with K.at(T(0, seat - .02, -.25), R('x', -.13)):
        s = _back_shape('violin', w * .98, bh)
        slab(K, m, [(p[0] * .95, p[1] * .96 + bh * .02) for p in s], .07, .03, .016)
        K.tube(wood, [(p[0], p[1], 0) for p in s], .022, 8, close=True)
        with K.at(T(0, bh * 1.01, .012)):
            shell(K, gilt or wood, .12, .06, .01)
            for k in (-1, 1):
                leaf(K, gilt or wood, (k * .05, 0, .012), (k, -.05, 0), (0, 0, 1), .15, .034); volute(K, gilt or wood, k * .21, -.03, .008, .035, PI / 2, -k, .008, 1.1, 12)
        for g in (-1, 1):                                                        # abas
            q = spline([(-.0, .02), (.26, .0), (.44, .02), (.47, .1), (.44, .2), (.3, .235), (.17, .29), (.12, .42), (.12, .56), (.07, .66), (-.0, .7)], 3)
            with K.at(T(g * w * .485, .0, .0), R('y', -PI / 2 + g * .1)):
                slab(K, m, [(a, b) for a, b in q], .045, .02, .008)
                K.tube(wood, [(a, b, 0) for a, b in q[7:-1]], .014, 7)
                volute(K, wood, .445, .15, 0, .036, PI / 2, -1, .011, 1.1, 12)


def jacobean_chair(K, m='leather_green', wood='oak_carved'):
    """Poltrona do salão de jantar (prancha II): couro com cravos, encosto em curva dupla, pernas torneadas e travessas."""
    w, d, seat = .56, .5, .45
    for g in (-1, 1):
        x = g * (w / 2 - .03)
        K.box(wood, x, seat - .05, d / 2 - .03, .055, .1, .055, .006); K.box(wood, x, .1, d / 2 - .03, .052, .08, .052, .006)
        K.lathe(wood, [(.016, .14), (.024, .15), (.014, .165), (.026, .2), (.03, .24), (.018, .3), (.014, .315), (.024, .33), (.024, .345)], 14, x, 0, d / 2 - .03)
        K.lathe(wood, [(.014, 0), (.03, .015), (.032, .035), (.02, .055), (.016, .06)], 14, x, 0, d / 2 - .03)
        K.tube(wood, [(x, 0, -d / 2 - .03), (x, .3, -d / 2 + .02), (x, seat, -d / 2 + .02), (x * .98, .75, -d / 2 - .02), (x * .96, .93, -d / 2 - .055)], .024, 8)
        K.lathe(wood, [(.018, 0), (.026, .02), (.02, .08), (.027, .13), (.016, .19), (.022, .22)], 12, x, seat, d / 2 - .06)
        p = spline([(x, .74, -d / 2 - .01), (x * 1.06, .725, -.08), (x * 1.09, .69, .08), (x * 1.08, .7, .18), (x * 1.06, .72, .235)], 4)
        K.tube(wood, p, .024, 8, rs=[.018 + .01 * (i / len(p)) for i in range(len(p))])
        with K.at(T(x * 1.06, .695, .245), R('y', PI / 2)):
            volute(K, wood, 0, 0, 0, .036, PI / 2, -1, .015, 1.05, 12)
        K.box(wood, x, .1, 0, .034, .04, d - .1, .006)
    K.box(wood, 0, .1, .02, w - .1, .04, .034, .006); K.box(wood, 0, .28, d / 2 - .03, w - .1, .07, .022, .008)
    with K.at(T(0, .28, d / 2 - .016)):
        for g in (-1, 1):
            volute(K, wood, g * .11, 0, 0, .03, PI / 2, -g, .007, 1.1, 10)
    pad(K, m, _rrect(-w / 2, -d / 2, w / 2, d / 2 + .01, .03, 3), seat - .06, .11, .035, .02)
    for i in range(17):
        nail(K, -w / 2 + .02 + i * (w - .04) / 16, seat - .045, d / 2 + .012)
    for g in (-1, 1):
        for i in range(13):
            nail(K, g * (w / 2 + .002), seat - .045, -d / 2 + .03 + i * (d - .05) / 12, (g, 0, 0))
    with K.at(T(0, .56, -d / 2 + .015), R('x', -.16)):
        h = .46
        q = [(-w * .47, 0), (w * .47, 0), (w * .47, h * .8), (w * .4, h * .87), (w * .27, h * .86), (w * .13, h * .95), (0, h), (-w * .13, h * .95), (-w * .27, h * .86), (-w * .4, h * .87), (-w * .47, h * .8)]
        q = q[:2] + [tuple(a) for a in spline(q[2:], 3)]
        slab(K, m, q, .07, .025, .014)
        c = np.array(q + [q[0]]); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))])
        for s in np.arange(0, L[-1], .036):
            nail(K, np.interp(s, L, c[:, 0]) * .95, .01 + np.interp(s, L, c[:, 1]) * .96, .037)


# ---------------------------------------------------------------- mesas

def table_louis(K, rx=.5, rz=.42, h=.73, top='mahogany', wood='oak_carved', gilt='gold', stretch=False):
    """Mesa Luís XV de tampo recortado, friso de bronze dourado e pernas cabriolé (fig. 79)."""
    f = lambda t, k=1.0, e=0.0: (math.cos(t) * (rx * (1 + .045 * math.cos(4 * t)) * k + e), math.sin(t) * (rz * (1 + .045 * math.cos(4 * t)) * k + e))
    A = np.linspace(0, TAU, 49)[:-1]
    ring = lambda k, y, e=0: [(f(t, k, e)[0], y, f(t, k, e)[1]) for t in A][::-1]
    K.rings(top, [ring(1, h - .012, -.01), ring(1, h - .004), ring(1, h - .002, -.004), ring(.9, h)], fill=True)
    K.rings(gilt, [ring(1, h - .034, -.004), ring(1, h - .03, .01), ring(1, h - .008, .012), ring(1, h - .001, .003)])
    yl = lambda t: h - .1 - .035 * abs(math.cos(2 * t)) ** 2
    K.rings(wood, [[(f(t, .86)[0], yl(t), f(t, .86)[1]) for t in A][::-1], ring(.9, h - .06), ring(.9, h - .03)])
    for i in range(4):
        t = PI / 4 + i * PI / 2; x, z = f(t, .84)
        cabriole(K, wood, x, z, h - .05, x, z, 1.35, gilt)
        t2 = i * PI / 2; x, z = f(t2, .885)
        with K.at(T(x, h - .085, z), R('y', math.atan2(x, z))):
            shell(K, gilt, .09, .035, 0)
            for g in (-1, 1):
                leaf(K, gilt, (g * .03, 0, .004), (g, .06, 0), (0, 0, 1), .12, .03)
    if stretch:
        for g in (-1, 1):
            K.tube(wood, spline([(-rx * .55 * 1, .16, g * rz * .55), (0, .2, 0), (rx * .55, .16, -g * rz * .55)], 6), .012, 7)
        K.lathe(gilt, [(.03, 0), (.036, .015), (.014, .03), (.02, .06), (.004, .085)], 12, 0, .19, 0)


def table_smoke(K, wood='mahogany'):
    """Mesa do fumoir (fig. 82): tampo quadrado com borda, coluna central, prateleira em trevo e quatro pés afilados."""
    h, w = .7, .76
    K.box(wood, 0, h - .012, 0, w - .03, .02, w - .03)
    for r in range(4):
        with K.at(R('y', r * PI / 2)):
            K.box(wood, 0, h - .004, w / 2 - .012, w, .036, .026, .006); K.box(wood, 0, h - .06, w / 2 - .09, w - .2, .07, .018, .004)
            taper(K, wood, w / 2 - .09, w / 2 - .09, h - .03, .024, .013)
            K.lathe(wood, [(.12, 0), (.126, .008), (.12, .018), (.11, .02), (0, .02)], 20, .105, .2, 0)
    K.lathe(wood, [(.03, .2), (.05, .22), (.03, .27), (.022, .33), (.04, .42), (.055, .48), (.03, .53), (.06, .62), (.08, .66)], 18)


def pedestal_table(K, r=.3, h=.7, wood='mahogany'):
    """Mesinha redonda de tripé georgiano."""
    K.lathe(wood, [(.02, h - .03), (r * .97, h - .024), (r, h - .012), (r * .985, h), (r * .95, h - .006), (0, h - .006)], 36)
    K.lathe(wood, [(.05, .2), (.056, .24), (.026, .29), (.022, .38), (.045, .47), (.03, .55), (.024, .6), (.06, h - .03)], 16)
    for i in range(3):
        a = i * TAU / 3
        p = spline([(.03, .26, .024), (.12, .2, .022), (.21, .08, .017), (.27, .022, .016), (.31, .02, .02)], 4)
        K.tube(wood, [(math.cos(a) * q[0], q[1], math.sin(a) * q[0]) for q in p], .02, 8, rs=[q[2] for q in p])


def writing_desk(K, wood='mahogany'):
    """Escrivaninha dupla do salão de leitura, com escaninho, mata-borrão e luminária."""
    K.box(wood, 0, .73, 0, 1.1, .03, .62, .01); K.box(wood, 0, .665, 0, 1.0, .1, .52, .006)
    for g in (-1, 1):
        K.panel(wood, -.48 + (g + 1) * .245, .63, .47, .075, [(0, 0), (.006, .006), (.014, .002)], z=.26); K.sphere('brass', g * .245, .667, .275, .011, 8, 6)
        for z in (-.22, .22):
            fluted(K, wood, g * .46, z, .64, .024)
    K.box(wood, 0, .82, -.22, .94, .15, .12, .008)
    for i in range(5):
        K.quad('night', (-.44 + i * .178, .77, -.158), (-.28 + i * .178, .77, -.158), (-.28 + i * .178, .87, -.158), (-.44 + i * .178, .87, -.158)); K.box('paper', -.36 + i * .178, .8, -.17, .11, .045, .03)
    K.box('leather_green', 0, .748, .08, .5, .006, .34, .002); K.box('paper', .02, .7525, .08, .22, .003, .3); K.lathe('crystal', [(.028, 0), (.03, .03), (.014, .042)], 10, .32, .745, .0)
    K.rod('bakelite', (.3, .752, .1), (.36, .757, .22), .004)


# ---------------------------------------------------------------- luminárias (origem no teto ou na parede)

def bell_shade(K, x, y, z, L=.13, r=.034):
    """Tulipa alongada de vidro fosco, boca para baixo."""
    K.lathe('milkglass', [(.012, -L), (r * .8, -L * .96), (r, -L * .7), (r * .92, -L * .35), (r * .55, -.012), (.012, 0)], 14, x, y, z)


def cluster(K, n=6, r=.27, m='brass'):
    """Lustre do fumoir (fig. 82): braços recurvados com tulipas alongadas pendentes."""
    K.lathe(m, [(.02, -.12), (.05, -.1), (.085, -.055), (.07, -.035), (.12, -.02), (.13, 0)], 24, flute=12, fdepth=.06)
    K.lathe(m, [(.001, -.24), (.012, -.225), (.03, -.2), (.022, -.17), (.04, -.14), (.03, -.11)], 14)
    bell_shade(K, 0, -.235, 0, .11, .03)
    for i in range(n):
        a = i * TAU / n
        with K.at(R('y', a)):
            p = spline([(.05, -.1, 0), (.11, -.15, 0), (.17, -.1, 0), (.22, -.055, 0), (r, -.09, 0), (r, -.15, 0)], 4)
            K.tube(m, p, .009, 7); leaf(K, m, (.12, -.13, 0), (1, .5, 0), (-.4, 1, 0), .1, .035); volute(K, m, .09, -.075, 0, .03, -PI / 2, 1, .006, 1.1, 12)
            K.lathe(m, [(.02, -.185), (.026, -.165), (.012, -.145)], 12, r, 0, 0); bell_shade(K, r, -.17, 0)


def crown_lamp(K, r=.21, m='bronze'):
    """Plafonier jacobino (prancha II e fig. 77): coroa octogonal vazada de bronze e bojo de cristal lapidado."""
    K.lathe(m, [(r * .55, -.05), (r * 1.0, -.055), (r * 1.06, -.045), (r * 1.0, 0)], 8, caps=False)
    for i in range(8):
        a = i * TAU / 8; b = a + TAU / 8
        p, q = np.array([math.cos(a) * r * 1.04, 0, math.sin(a) * r * 1.04]), np.array([math.cos(b) * r * 1.04, 0, math.sin(b) * r * 1.04])
        K.sphere(m, *(p + [0, -.055, 0]), .013, 8, 5)
        for t in (.22, .5, .78):
            c = p + (q - p) * t; o = c / np.linalg.norm(c)
            leaf(K, m, c + [0, -.045, 0], (0, 1, 0), o, .05, .034, .5); K.lathe(m, [(.001, -.03), (.007, -.018), (.002, 0)], 6, *(c + [0, -.056, 0]))
    K.lathe('milkglass', [(.004, -.19), (r * .3, -.18), (r * .62, -.145), (r * .86, -.095), (r * .93, -.055)], 32, flute=16, fdepth=.12)
    K.lathe(m, [(.001, -.24), (.012, -.225), (.02, -.205), (.034, -.192), (.02, -.18)], 12)


def bowl_electrolier(K, R_=.62, m='gold'):
    """Eletrolier oval do centro do lounge (fig. 79): bacia de cristal com festões de contas e aro dourado."""
    ex, ez = 1.25, .82
    K.lathe(m, [(R_ * .5, -.02), (R_ * .56, -.05), (R_ * .5, -.08), (R_ * .44, 0)], 48, ex=ex, ez=ez)
    y1 = -.36
    K.lathe('milkglass', [(R_ * .1, y1 - .13), (R_ * .5, y1 - .11), (R_ * .82, y1 - .05), (R_ * .95, y1)], 48, ex=ex, ez=ez)
    K.lathe('crystal', [(R_ * .52, -.06), (R_ * .62, -.18), (R_ * .8, -.29), (R_ * .97, y1 + .03)], 48, ex=ex, ez=ez, flute=48, fdepth=.05)
    K.lathe(m, [(R_ * .95, y1 - .035), (R_ * 1.03, y1 - .02), (R_ * 1.04, y1 + .01), (R_ * .99, y1 + .035), (R_ * .95, y1 + .03)], 60, ex=ex, ez=ez)
    K.lathe(m, [(.001, y1 - .24), (.02, y1 - .21), (.04, y1 - .17), (.09, y1 - .14), (.05, y1 - .125)], 18)
    n = 16
    for i in range(n):
        a, b = i * TAU / n, (i + 1) * TAU / n
        p = lambda t, k, y: np.array([math.cos(t) * R_ * k * ex, y, math.sin(t) * R_ * k * ez])
        P0, P1 = p(a, 1.05, y1 - .01), p(b, 1.05, y1 - .01)
        for t in np.linspace(0, 1, 9):
            K.sphere('crystal', *(P0 + (P1 - P0) * t - [0, .085 * math.sin(PI * t), 0]), .011, 6, 4)
        K.lathe('crystal', [(.001, -.09), (.014, -.066), (.005, -.02), (.001, 0)], 6, *(P0 - [0, .015, 0])); leaf(K, m, P0 + [0, .02, 0], (0, 1, 0), P0 * [1, 0, 1] / np.linalg.norm(P0 * [1, 0, 1]), .06, .04)
        Q = p(a, .56, -.06)
        for t in np.linspace(.06, .96, 11):
            c = Q + (P0 - Q) * t; K.sphere('crystal', c[0], c[1] - .05 * math.sin(PI * t), c[2], .009, 5, 3)


def bracket(K, n=3, m='gold', shade='shade_cream', h=.42):
    """Arandela de bronze cinzelado com velas elétricas e cúpulas (fig. 81, 95 e 102)."""
    K.tube(m, spline([(0, -h * .5, .015), (0, -h * .2, .03), (0, 0, .02), (0, h * .28, .03), (0, h * .42, .02)], 4), .014, 8)
    leaf(K, m, (0, -h * .12, .022), (0, -1, 0), (0, 0, 1), h * .42, .055); leaf(K, m, (0, h * .1, .022), (0, 1, 0), (0, 0, 1), h * .34, .05)
    for g in (-1, 1):
        volute(K, m, g * .035, h * .3, .02, .03, -PI / 2, g, .006, 1.1, 12); leaf(K, m, (0, 0, .025), (g, .5, 0), (0, 0, 1), .08, .03)
    for i in range(n):
        x = (i - (n - 1) / 2) * .15; z = .1 if (n % 2 and i == n // 2) else .075
        y = .03 if (n % 2 and i == n // 2) else 0
        K.tube(m, spline([(0, -.08, .025), (x * .4, -.13, z * .8), (x * .95, -.11, z), (x, -.05 + y, z)], 5), .0075, 7)
        K.lathe(m, [(.008, -.05), (.028, -.038), (.03, -.028), (.012, -.022)], 12, x, y, z); K.cyl('porcelain', x, y - .025, z, .0095, .07, 8)
        K.lathe(shade, [(.05, .035), (.046, .05), (.026, .11)], 16, x, y, z)


# ---------------------------------------------------------------- teto e parede

def rib(K, pts, y, w=.045, h=.02, m='plaster', close=False):
    """Nervura de gesso colada ao teto, perfil abaulado."""
    q = [(p[0], y, p[1]) for p in pts]
    if close and np.linalg.norm(np.array(q[0]) - np.array(q[-1])) < 1e-4:
        q = q[:-1]
    K.sweep(m, q, [(w / 2, 0), (w * .34, -h * .8), (0, -h), (-w * .34, -h * .8), (-w / 2, 0)], close)


def nail(K, x, y, z, n=(0, 0, 1), r=.007):
    """Cravo de tapeceiro."""
    n = np.asarray(n, float); n /= np.linalg.norm(n) + 1e-9
    u = np.cross(n, (0, 1, 0) if abs(n[1]) < .9 else (1, 0, 0)); u /= np.linalg.norm(u); v = np.cross(n, u); p = np.array([x, y, z])
    K.raw('brass', [p + n * r * .7] + [p + (u * math.cos(t) + v * math.sin(t)) * r for t in (0, 1.257, 2.513, 3.77, 5.027)], [(0, i, i % 5 + 1) for i in range(1, 6)])


def bead_band(K, pts, y, m='plaster', r=.012, step=.05):
    P_ = np.asarray(pts, float); c = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P_, axis=0), axis=1))])
    for s in np.arange(0, c[-1], step):
        K.sphere(m, np.interp(s, c, P_[:, 0]), y, np.interp(s, c, P_[:, 1]), r, 6, 3)


def ellipse(cx, cz, rx, rz, n=72, a0=0, a1=TAU):
    return [(cx + math.cos(t) * rx, cz + math.sin(t) * rz) for t in np.linspace(a0, a1, n)]


def leaf_frame(K, x0, z0, x1, z1, y, m='plaster', notch=0):
    """Moldura de gesso retangular com faixa de folhas e filetes, cantos recortados em arco."""
    if notch:
        o = []
        for cx, cz, a in ((x1, z1, PI), (x0, z1, 1.5 * PI), (x0, z0, 0), (x1, z0, PI / 2)):
            o += [(cx + notch * math.cos(a + t), cz + notch * math.sin(a + t)) for t in np.linspace(PI / 2, 0, 7)]
    else:
        o = [(x0, z0), (x1, z0), (x1, z1), (x0, z1)]
    o = np.array(o); c = np.array([(x0 + x1) / 2, (z0 + z1) / 2])
    sc = lambda d: c + (o - c) * (1 - d / np.abs(o - c).max(0))
    for d, w in ((0, .05), (.15, .03)):
        rib(K, sc(d), y, w, .02, m, True)
    q = sc(.075); q = np.vstack([q, q[:1]])
    garland(K, m, [(p[0], y - .004, p[1]) for p in q], (0, -1, 0), .085, .042)


def boiserie(K, x, w, y0, y1, m='oak', gilt=None, crest=True, z=.0, fill=None):
    """Painel Luís XV: moldura de topo ondulado, cantos em voluta e concha (fig. 79)."""
    a, h = w / 2, y1 - y0
    L = [(-a, .07), (-a + .05, .06), (-a + .07, 0), (a - .07, 0), (a - .05, .06), (a, .07), (a, h * .5), (a, h - .16), (a - .05, h - .12), (a - .07, h - .06), (a * .45, h - .04), (a * .22, h + .02), (0, h + .035)]
    o = L + [(-p[0], p[1]) for p in L[6:-1][::-1]]
    fn = lambda i: [(p[0] * (1 - i / a), h / 2 + (p[1] - h / 2) * (1 - 2 * i / h)) for p in o]
    K.framed(m, fn, [(0, 0), (0, .018), (.012, .026), (.028, .02), (.036, .006)], x, y0, z, fill=bool(fill), fillmat=fill)
    g = gilt or m
    if crest:
        with K.at(T(x, y1 + .0, z + .018)):
            shell(K, g, min(.2, w * .3), .085, .008)
            for s in (-1, 1):
                leaf(K, g, (s * .06, 0, .01), (s, -.12, 0), (0, 0, 1), min(.2, w * .24), .05); volute(K, g, s * min(.2, w * .27), -.03, .006, .036, PI / 2, -s, .008, 1.1, 12)
        with K.at(T(x, y0 + .02, z + .018)):
            for s in (-1, 1):
                leaf(K, g, (0, .02, .006), (s, .35, 0), (0, 0, 1), min(.16, w * .2), .04)
            leaf(K, g, (0, .02, .008), (0, 1, 0), (0, 0, 1), .1, .045)


def console(K, m, w=.34, h=.3, t=.1, gilt=None):
    """Mísula entalhada entre coluna e viga: avança em +x a partir de x = 0, topo em y = 0."""
    prof = spline([(0, -h), (.02, -h * .7), (w * .22, -h * .42), (w * .5, -h * .36), (w * .72, -h * .3), (w * .9, -h * .12), (w, -.0)], 4)
    A = [(p[0], p[1], t / 2) for p in prof] + [(0, 0, t / 2)]
    K.poly(m, A[::1]); K.poly(m, [(p[0], p[1], -t / 2) for p in A][::-1])
    K.grid(m, [[(p[0], p[1], -t / 2), (p[0], p[1], t / 2)] for p in prof], flip=False)
    g = gilt or m
    for s in (-1, 1):
        with K.at(T(0, 0, s * t / 2), S(1, 1, s)):
            volute(K, g, w * .72, -h * .13, .002, h * .13, -PI / 2, 1, .012, 1.25, 14); volute(K, g, w * .16, -h * .4, .002, h * .15, PI / 2, 1, .013, 1.25, 14)
    leaf(K, g, (.02, -h * .8, 0), (.5, 1, 0), (1, -.4, 0), h * .75, t * .8)


def strapwork(K, cx, cz, a, y, m='plaster', w=.04, h=.017, b=None):
    """Laçaria jacobina em baixo-relevo (prancha II e fig. 77): octógono central, fitas retas e círculos nos cantos. Módulo 2a × 2b."""
    b = b or a
    q = min(a, b); r = q * .44
    for k, u in ((1, w), (.84, w * .6)):
        rib(K, [(cx + r * k * math.cos(t + PI / 8), cz + r * k * math.sin(t + PI / 8)) for t in np.arange(8) * PI / 4], y, u, h, m, True)
    e = r * .38
    R1, R2 = q * .5, q * .38
    for sx, sz in ((1, 0), (-1, 0), (0, 1), (0, -1)):                               # fitas duplas até o módulo vizinho
        for g in (-1, 1):
            p = (cx + sx * r * .93 + abs(sz) * g * e, cz + sz * r * .93 + abs(sx) * g * e)
            f = (cx + sx * a + abs(sz) * g * e, cz + sz * b + abs(sx) * g * e)
            rib(K, [p, f], y, w, h, m)
    for sx in (-1, 1):
        for sz in (-1, 1):
            c = (cx + sx * a, cz + sz * b); t0 = math.atan2(-sz, -sx) - PI / 4
            for rr, u in ((R1, w), (R2, w * .6)):
                rib(K, [(c[0] + rr * math.cos(t0 + t), c[1] + rr * math.sin(t0 + t)) for t in np.linspace(0, PI / 2, 9)], y, u, h, m)
            d = np.array([sx, sz]) / 2 ** .5; o = np.array([cx, cz]) + d * r * .93; f = np.array(c) - d * R1; n = np.array([-d[1], d[0]]) * e * .6
            for g in (-1, 1):
                rib(K, [tuple(o + n * g), tuple(f + n * g)], y, w * .7, h, m)
            for v in (-.6, 0, .6):
                t = t0 + PI / 4 + v; leaf(K, m, (c[0] + .02 * math.cos(t), y - .002, c[1] + .02 * math.sin(t)), (math.cos(t), 0, math.sin(t)), (0, -1, 0), R2 * .72, R2 * .24, .05)


def cane_chair(K, m='wicker', pad_='velvet_green', back=.98):
    """Poltrona de vime da recepção (fig. 77): espaldar em gola, braços planos enrolados, saia trançada e pernas finas."""
    w, seat = .62, .37
    zf, zb = .3, -.28
    T_ = spline([(-w / 2 - .03, .62, .3), (-w / 2 - .045, .64, .12), (-w / 2 - .035, .68, -.12), (-w / 2 + .01, .82, -.3), (-w * .3, back - .03, -.37), (0, back, -.39), (w * .3, back - .03, -.37), (w / 2 - .01, .82, -.3), (w / 2 + .035, .68, -.12), (w / 2 + .045, .64, .12), (w / 2 + .03, .62, .3)], 5)
    B = spline([(-w / 2, .33, .29), (-w / 2, .33, .12), (-w / 2, .33, -.12), (-w / 2 + .03, .33, -.24), (-w * .28, .33, -.28), (0, .33, -.29), (w * .28, .33, -.28), (w / 2 - .03, .33, -.24), (w / 2, .33, -.12), (w / 2, .33, .12), (w / 2, .33, .29)], 5)
    n = len(T_)
    out = [[tuple(b + (t - b) * k) for k in (0, .5, .72)] for t, b in zip(T_, B)]
    K.grid(m, out, flip=True); K.grid(m, [[tuple(np.array(p) * [.95, 1, .95] + [0, 0, .008]) for p in q] for q in out])
    K.tube(m, [q[2] for q in out], .009, 6)
    for i in range(0, n - 1):                                                        # faixa vazada em losangos sob a gola
        for g in ((0, 1), (1, 0)):
            p = B[i + g[0]] + (T_[i + g[0]] - B[i + g[0]]) * .72; K.rod(m, tuple(p), tuple(T_[i + g[1]]), .0045, 4)
    K.tube(m, T_, .02, 8, rs=[.028 - .009 * math.sin(PI * i / (n - 1)) for i in range(n)])
    for g in (-1, 1):
        K.tube(m, spline([(g * (w / 2 + .03), .62, .3), (g * (w / 2 + .02), .56, .335), (g * (w / 2), .45, .31), (g * (w / 2), .33, .3)], 4), .02, 8)
        for z in (zf - .01, zb + .03):
            x = g * (w / 2 - (.01 if z > 0 else .05))
            K.tube(m, [(x, .34, z), (x, .16, z), (x + g * .012, .0, z + (.012 if z > 0 else -.02))], .017, 8, rs=[.02, .017, .013])
    o = _rrect(-w / 2, zb + .01, w / 2, zf, .05, 3)
    sk = lambda i, p: .235 + .05 * math.cos(math.atan2(p[1], p[0]) * 4)
    K.rings(m, [[(p[0], sk(i, p), p[1]) for i, p in enumerate(o)][::-1], [(p[0] * 1.01, .36, p[1] * 1.01) for p in o][::-1]])
    K.tube(m, [(p[0], sk(i, p), p[1]) for i, p in enumerate(o)], .01, 6, close=True)
    pad(K, pad_, _rrect(-w / 2 + .03, zb + .04, w / 2 - .03, zf, .05, 3), .35, .1, .04, .025)
    with K.at(T(0, .44, -.2), R('x', -.2)):
        slab(K, pad_, [tuple(p) for p in spline([(-w * .26, 0), (w * .26, 0), (w * .27, .24), (w * .16, .36), (-w * .16, .36), (-w * .27, .24)], 3, True)], .06, .025, .012)


def cane_table(K, m='wicker', r=.34, h=.7):
    """Mesa redonda de vime com tampo claro e saia trançada (fig. 77)."""
    K.lathe('table_top', [(r - .01, h - .012), (r, h - .004), (r - .012, h), (0, h)], 36)
    ring = lambda q, y: [(q * math.cos(t), y, q * math.sin(t)) for t in np.linspace(0, TAU, 37)[:-1]]
    K.tube(m, ring(r, h - .012), .016, 8, close=True); K.tube(m, ring(r * .9, h - .17), .01, 6, close=True); K.tube(m, ring(r * .62, .2), .01, 6, close=True)
    K.lathe(m, [(r * .9, h - .17), (r * .95, h - .03)], 36, caps=False)
    for i in range(36):
        t = i * TAU / 36; K.rod(m, (r * .62 * math.cos(t), .2, r * .62 * math.sin(t)), (-r * .62 * math.cos(t), .2, -r * .62 * math.sin(t)), .004, 4) if i < 18 and i % 3 == 0 else None
    for i in range(4):
        t = i * PI / 2 + .4; c, q = math.cos(t), math.sin(t)
        K.tube(m, [(c * r * .86, h - .03, q * r * .86), (c * r * .74, .3, q * r * .74), (c * r * .82, 0, q * r * .82)], .015, 8)
