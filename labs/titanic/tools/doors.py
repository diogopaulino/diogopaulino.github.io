"""Portas que abrem. Cada tipo vira duas folhas em doors.glb, com a dobradiça na origem, base em y = 0 e a frente em +z:
  porta_<tipo>_e  dobradiça à esquerda, a folha cresce para +x        porta_<tipo>_d  dobradiça à direita, cresce para -x
As salas registram os vãos com `place`; `finish` junta folhas vizinhas, acha o portal e constrói o corredor atrás.
uso: python doors.py <pasta de saída>   (grava doors.glb e, a partir dos rooms/*.json, doors.json)"""
import json, math, os, sys
import numpy as np
from kit import *
import joinery as J

PI = math.pi
TH = .044
# tipo: (largura e altura de uma folha, madeira, vidro)
TYPES = {'carvalho': (.80, 2.12), 'mogno': (.80, 2.12), 'branca': (.80, 2.12), 'salao': (1.30, 2.40), 'cabine': (.80, 2.05), 'servico': (.76, 2.0), 'conves': (.80, 1.98), 'estanque': (.90, 1.90), 'turco': (.90, 2.05)}


def knob(k, x, y, s, lever=False):
    """Espelho e maçaneta dos dois lados da folha."""
    for z in (1, -1):
        with k.at(T(x, y, z * TH / 2), R('y', 0 if z > 0 else PI)):
            k.box('brass', 0, .0, .003, .046, .24, .006, .002)
            with k.at(T(0, .03, .006), R('x', PI / 2)):
                k.lathe('brass', [(.017, 0), (.017, .004), (.009, .007), (.009, .026), (.020, .033), (.027, .044), (.027, .053), (.019, .062), (.001, .065)], 20)
            k.box('bakelite', 0, -.055, .0065, .007, .020, .002)


def hinges(k, h, n=3):
    for i in range(n):
        y = .22 + (h - .44) * i / (n - 1); k.cyl('brass', 0, y - .045, TH / 2 + .004, .0075, .09, 10)
        for s in (-1, 1):
            k.sphere('brass', 0, y + s * .049, TH / 2 + .004, .008, 8, 5)


BOL = [(0, 0), (0, .006), (.006, .012), (.016, .012), (.024, .004), (.028, -.006), (.060, -.006), (.078, .002)]
GLZ = [(0, 0), (0, .006), (.006, .011), (.014, .010), (.020, -.004)]


def joined(k, mat, w, h, panels, th=TH):
    """Folha de almofadas: montantes e travessas nas duas faces, cada peça com o seu veio. panels = [(y0, y1, perfil, preenchimento)]."""
    m = .105; z0 = th / 2
    k.box(mat, w / 2, h / 2, 0, w, h, th, 0, faces='xXyY')
    for f in (0, PI):
        with k.at(T(w / 2, 0, 0), R('y', f)):
            for s in (-1, 1):
                k.box(mat, s * (w / 2 - m / 2), h / 2, z0 - .005, m, h, .010, 0, faces='Z')
            ys = [0] + [v for p in panels for v in p[:2]] + [h]
            for a, b in zip(ys[::2], ys[1::2]):
                k.box(mat, 0, (a + b) / 2, z0 - .005, w - 2 * m, b - a, .010, 0, faces='Z')
            for a, b, prof, fill in panels:
                if fill is None:
                    k.panel(mat, -w / 2 + m, a, w - 2 * m, b - a, prof, z=z0)
                else:
                    k.panel(mat, -w / 2 + m, a, w - 2 * m, b - a, prof, z=z0, fill=False)
    for a, b, prof, fill in panels:
        if fill:
            gx, gw = m + .018, w - 2 * m - .036
            k.box(fill, w / 2, (a + b) / 2, 0, gw, b - a - .036, .006, 0, faces='zZ')
    return m


def bevelled(k, mat, w, a, b, m, nx, ny, lead='brass'):
    """Pinázios de latão com vidro bisotado."""
    x0, x1, y0, y1 = m + .018, w - m - .018, a + .018, b - .018
    for i in range(1, nx):
        k.box(lead, x0 + (x1 - x0) * i / nx, (y0 + y1) / 2, 0, .007, y1 - y0, .012, .002, faces='xXzZ')
    for j in range(1, ny):
        k.box(lead, w / 2, y0 + (y1 - y0) * j / ny, 0, x1 - x0, .007, .012, .002, faces='yYzZ')
    for i in range(nx):
        for j in range(ny):
            cx, cy = x0 + (x1 - x0) * (i + .5) / nx, y0 + (y1 - y0) * (j + .5) / ny; q, r = (x1 - x0) / nx / 2 - .004, (y1 - y0) / ny / 2 - .004
            for f in (0, PI):
                with k.at(T(cx, cy, 0), R('y', f)):
                    k.rings('vidro_bisel', [[(-q, -r, .003), (q, -r, .003), (q, r, .003), (-q, r, .003)], [(-q + .014, -r + .014, .0062), (q - .014, -r + .014, .0062), (q - .014, r - .014, .0062), (-q + .014, r - .014, .0062)]])


def leaf_carvalho(k, mat='oak', deco='oak_trim', tp='carvalho', nx=3):
    w, h = TYPES[tp]; yt = h - .13; m = joined(k, mat, w, h, [(.19, .74, BOL, None), (.90, yt, GLZ, 'vidro_porta')]); bevelled(k, mat, w, .90, yt, m, nx, 4)
    for f in (0, PI):                                                      # friso entalhado na travessa do meio e chapa de latão no pé
        with k.at(T(w / 2, 0, 0), R('y', f)):
            if deco:
                J.carve(k, deco, -w / 2 + m, w / 2 - m, (TH / 2 + .0015, .79), (TH / 2 + .0015, .85), 'laurel')
            k.box('brass', 0, .085, TH / 2 + .001, w - .05, .12, .002, 0, faces='xXyYZ')
    knob(k, w - .052, 1.02, 1); hinges(k, h)


def leaf_mogno(k):
    leaf_carvalho(k, 'mahogany', 'mahogany_trim')


def leaf_branca(k):
    leaf_carvalho(k, 'white', 'white_trim')


def leaf_salao(k):
    leaf_carvalho(k, 'white', 'white_trim', 'salao', 4)


def leaf_cabine(k):
    w, h = TYPES['cabine']; joined(k, 'white', w, h, [(.20, .80, BOL, None), (.94, 1.92, BOL, None)]); knob(k, w - .052, 1.0, 1); hinges(k, h)
    k.box('brass', w / 2, 1.62, TH / 2 + .012, .075, .040, .004, .001)                                      # número da cabine


def leaf_servico(k):
    w, h = TYPES['servico']; joined(k, 'white', w, h, [(.17, .60, BOL, None), (.72, 1.20, BOL, None), (1.32, 1.88, BOL, None)]); knob(k, w - .050, .96, 1); hinges(k, h)


def leaf_conves(k):
    """Porta externa de teca do Convés dos Botes, com vigia de latão e soleira alta."""
    w, h = TYPES['conves']; joined(k, 'teak', w, h, [(.17, .86, BOL, None)])
    c, r = 1.44, .165
    for f in (0, PI):
        with k.at(T(w / 2, c, 0), R('y', f), T(0, 0, TH / 2), R('x', PI / 2)):
            k.lathe('brass', [(r + .040, 0), (r + .040, .010), (r + .030, .016), (r + .012, .016), (r, .008), (r - .004, -.012)], 40)
            for i in range(10):
                a = TAU * i / 10; k.sphere('brass', math.cos(a) * (r + .026), .016, math.sin(a) * (r + .026), .0055, 6, 4)
            n = 36; k.poly('vidro_porta', [(math.cos(TAU * i / n) * r, .004, math.sin(TAU * i / n) * r) for i in range(n)][::-1])
    knob(k, w - .055, 1.02, 1); hinges(k, h); k.box('brass', w / 2, .07, TH / 2 + .001, w - .04, .10, .002, 0, faces='xXyYZ')


def leaf_estanque(k):
    """Porta de aço com reforços, rebites e volante de aperto."""
    w, h = TYPES['estanque']; r = .10; M = 'porta_aco'
    pts = [(math.cos(a) * r, math.sin(a) * r) for a in np.linspace(0, PI / 2, 6)]
    o = [(w - r + x, h - r + y) for x, y in pts] + [(r - y, h - r + x) for x, y in pts] + [(r - x, r - y) for x, y in pts] + [(w - r + y, r - x) for x, y in pts]
    k.rings(M, [[(x, y, -.012) for x, y in o], [(x, y, .012) for x, y in o]]); k.poly(M, [(x, y, .012) for x, y in o]); k.poly(M, [(x, y, -.012) for x, y in o][::-1])
    c = np.array([w / 2, h / 2])
    for z in (1, -1):
        rim = [np.array(p) + (c - p) / np.linalg.norm(c - p) * .045 for p in o]
        k.tube(M, [(x, y, z * .016) for x, y in rim], .013, 6, close=True)
        for y in (h * .28, h * .5, h * .72):
            k.box(M, w / 2, y, z * .030, w - .16, .055, .036, .004); k.box(M, w / 2, y, z * .050, w - .16, .012, .010, .002)
            for i in range(9):
                k.sphere(M, .11 + (w - .22) * i / 8, y + .042, z * .013, .008, 7, 4); k.sphere(M, .11 + (w - .22) * i / 8, y - .042, z * .013, .008, 7, 4)
        with k.at(T(w * .74, h * .5 + .16, 0), R('y', 0 if z > 0 else PI), T(0, 0, .02)):
            k.tube('steel', [(math.cos(a) * .115, math.sin(a) * .115, .075) for a in np.linspace(0, TAU, 29)[:-1]], .010, 8, close=True)
            for i in range(3):
                a = TAU * i / 3 + .3; k.rod('steel', (0, 0, .068), (math.cos(a) * .115, math.sin(a) * .115, .075), .007, 6)
            with k.at(R('x', PI / 2)):
                k.lathe('steel', [(.030, 0), (.026, .02), (.013, .03), (.013, .07), (.022, .072), (.022, .086), (.001, .090)], 14)
        for i in range(4):                                                 # grampos
            y = .25 + (h - .5) * i / 3; k.box('steel', w - .035, y, z * .026, .11, .034, .020, .004)
    for y in (.30, h - .30):
        k.box('steel', .05, y, .020, .16, .06, .016, .004); k.cyl('steel', -.004, y - .05, .018, .014, .10, 12)


def leaf_turco(k):
    """Folha de teca do Banho Turco: treliça mourisca vazada em cima, almofada com estrela embaixo."""
    w, h = TYPES['turco']; m = joined(k, 'teak', w, h, [(.18, .92, BOL, None), (1.06, 1.93, GLZ, None)])
    for f in (0, PI):
        with k.at(T(w / 2, 0, 0), R('y', f)):
            for y0, y1, n in ((1.09, 1.90, 5),):
                W_ = w - 2 * m - .05; nx = 4; s = W_ / nx; ny = max(1, round((y1 - y0) / s)); sy = (y1 - y0) / ny
                for i in range(nx):
                    for j in range(ny):
                        cx, cy = -W_ / 2 + (i + .5) * s, y0 + (j + .5) * sy; q = [(cx + math.cos(a) * s * (.50 if t % 2 == 0 else .27), cy + math.sin(a) * sy * (.50 if t % 2 == 0 else .27), TH / 2 - .001) for t, a in enumerate(np.linspace(0, TAU, 17)[:-1])]
                        k.tube('teak', q, .0065, 4, close=True)
            q = [(math.cos(a) * (.20 if t % 2 == 0 else .11), .55 + math.sin(a) * (.20 if t % 2 == 0 else .11), TH / 2 + .004) for t, a in enumerate(np.linspace(0, TAU, 17)[:-1])]
            k.tube('brass', q, .006, 6, close=True); k.tube('teak', [(p[0] * 1.3, .55 + (p[1] - .55) * 1.3, p[2]) for p in q], .009, 6, close=True)
            for i in range(9):
                for y in (.09, .99, 1.985):
                    k.sphere('brass', -w / 2 + .06 + (w - .12) * i / 8, y, TH / 2, .010, 8, 4)
    with k.at(T(w - .055, 1.02, TH / 2 + .004), R('x', PI / 2)):
        k.lathe('brass', [(.03, 0), (.03, .004), (.010, .008), (.010, .02)], 16)
    for z in (1, -1):
        k.tube('brass', [(w - .055 + math.cos(a) * .042, .985 + math.sin(a) * .042, z * (TH / 2 + .016)) for a in np.linspace(0, TAU, 25)[:-1]], .0065, 7, close=True)
    hinges(k, h)


def mirrored(K, fn):
    """Folha com dobradiça à direita: espelha em x."""
    with K.at(S(-1, 1, 1)):
        fn(K)


# ---------------------------------------------------------------- registro nas salas
def kind(mat, glazed=False):
    if mat.startswith('oak'):
        return 'carvalho'
    if mat.startswith(('mahogany', 'walnut')):
        return 'mogno'
    if mat.startswith('white'):
        return 'branca' if glazed else 'cabine'
    if mat.startswith('teak'):
        return 'conves'
    if mat.startswith(('steel', 'plates', 'iron')):
        return 'estanque'
    return 'servico'


def place(K, tp, x, y, w, h, z=-.055):
    """Vão no plano local XY (frente +z): x = centro, y = soleira, w x h = abertura."""
    if getattr(K, 'name', '') == 'turkish' and tp == 'conves':
        tp = 'turco'
    if tp == 'branca' and w > 1.0:
        tp = 'salao'
    m = K.m; p = m @ np.array([x, y, z, 1.]); n = m[:3, :3] @ np.array([0, 0, 1.]); ax = m[:3, :3] @ np.array([1., 0, 0])
    K.doors.append(dict(type=tp, p=p[:3], n=n, ax=ax, w=w, h=h))


def finish(K):
    """Junta folhas vizinhas num vão só, liga ao portal mais próximo e devolve a lista."""
    D = getattr(K, 'doors', []); out = []
    for d in D:
        for o in out:
            s = np.dot(d['p'] - o['p'], o['ax'])
            if o['n1'] == 1 and o['type'] == d['type'] and np.dot(o['n'], d['n']) > .99 and abs(np.dot(d['p'] - o['p'], o['n'])) < .03 and abs(d['p'][1] - o['p'][1]) < .02 and abs(abs(s) - (o['w'] + d['w']) / 2) < .05:
                o['p'] = (o['p'] + d['p']) / 2; o['w'] += d['w']; o['n1'] = 2; break
        else:
            out.append(dict(d, n1=1))
    K.doors = []
    for o in out:
        best = -1; bd = 1.7
        for i, q in enumerate(K.portals):
            e = np.array(q['p']) - o['p']; r = math.hypot(e[0], e[2])
            if abs(e[1]) < 1.2 and r < bd:
                best, bd = i, r
        o['portal'] = best; o['leaves'] = o['n1']; o['yaw'] = math.atan2(o['n'][0], o['n'][2]); K.doors.append(o)
    return K.doors


def backing(K, o, mat='white', depth=1.25):
    """Trecho de corredor atrás do vão: piso, lambril, forro e uma luz, para a porta aberta não dar no vazio."""
    w, h = o['w'], o['h']; W_, H_ = w + .5, h + .16
    with K.at(T(*o['p']), R('y', o['yaw']), T(0, 0, -.105)):
        fl = {'estanque': 'steel_dark', 'conves': 'planks'}.get(o['type'], 'lino_buff')
        K.quad(fl, (-W_ / 2, 0, 0), (W_ / 2, 0, 0), (W_ / 2, 0, -depth), (-W_ / 2, 0, -depth)); K.quad('ceiling', (-W_ / 2, H_, -depth), (W_ / 2, H_, -depth), (W_ / 2, H_, 0), (-W_ / 2, H_, 0))
        K.colbox(0, -.1, -depth / 2, W_, .2, depth); K.colbox(0, H_ / 2, -depth - .05, W_, H_, .1)
        for s in (-1, 1):
            K.colbox(s * (W_ / 2 + .05), H_ / 2, -depth / 2, .1, H_, depth)
            q = [(s * w / 2, 0, 0), (s * W_ / 2, 0, 0), (s * W_ / 2, H_, 0), (s * w / 2, H_, 0)]; K.quad(mat, *(q if s < 0 else q[::-1]))
        K.quad(mat, (-w / 2, H_, 0), (w / 2, H_, 0), (w / 2, h, 0), (-w / 2, h, 0))
        for tr, L in (((T(-W_ / 2, 0, -depth),), W_), ((T(W_ / 2, 0, -depth), R('y', -PI / 2)), depth), ((T(-W_ / 2, 0, 0), R('y', PI / 2)), depth)):
            with K.at(*tr):
                if o['type'] in ('estanque', 'conves'):
                    K.quad('plates_white', (0, 0, 0), (L, 0, 0), (L, H_, 0), (0, H_, 0)); continue
                K.quad(mat, (0, 0, 0), (L, 0, 0), (L, H_, 0), (0, H_, 0)); n = max(1, round(L / .7)); q = L / n
                for i in range(n):
                    K.panel(mat, i * q + .07, .24, q - .14, .58, J.PLAIN); K.panel(mat, i * q + .07, .98, q - .14, H_ - 1.2, J.PLAIN)
                J.strip(K, mat, 0, L, 0, J.BASE); J.strip(K, mat, 0, L, .88, J.RAIL)
        K.lathe('milkglass_soft', [(.001, -.10), (.05, -.085), (.085, -.045), (.095, 0)], 18, 0, H_, -depth * .5); K.lathe('brass', [(.10, -.012), (.106, 0)], 18, 0, H_, -depth * .5)
        K.lamp(0, H_ - .16, -depth * .5, 5, r=.08)


def world(o):
    return T(*o['p']) @ R('y', o['yaw'])


def leaf_mats(o):
    """Matrizes das folhas fechadas: [(nó, matriz)]; a folha é escalada para o vão."""
    w0, h0 = TYPES[o['type']]; n = o['leaves']; lw = o['w'] / n; sc = S(lw / w0, o['h'] / h0, 1); M = world(o)
    out = [(f"porta_{o['type']}_e", M @ T(-o['w'] / 2, 0, 0) @ sc)]
    if n == 2:
        out.append((f"porta_{o['type']}_d", M @ T(o['w'] / 2, 0, 0) @ sc))
    return out


def protos():
    out = {}
    for t in TYPES:
        fn = globals()['leaf_' + t]; a = Kit(); fn(a); b = Kit(); mirrored(b, fn); out[f'porta_{t}_e'], out[f'porta_{t}_d'] = a, b
    return out


def entry(o, l=None):
    r = lambda v, k=4: round(float(v), k)
    e = dict(portal=int(o['portal']), p=[r(v) for v in o['p']], yaw=r(o['yaw']), type=o['type'], w=r(o['w'], 3), h=r(o['h'], 3), leaves=int(o['leaves']))
    if l is not None:
        e['l'] = l
    return e


def main(out):
    import pieces, room
    s = reset(); room.bmats(); P = protos(); objs = pieces.objects({n: (k, np.eye(4)) for n, k in P.items()})
    pieces.occlusion([[o for n, o in objs.items() if n.startswith(p + '__')] for p in P])
    pieces.export(out + '/doors.glb'); print('doors.glb', os.path.getsize(out + '/doors.glb'), {n: k.tris() for n, k in P.items()})


if __name__ == '__main__':
    main(sys.argv[1])
