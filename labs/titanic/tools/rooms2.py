"""Demais ambientes: recepção, jantar, salão, fumar, Café Parisien, suíte B-52, terceira classe, ginásio, banho turco, piscina, Marconi, ponte e caldeiras."""
import math
import random
import numpy as np
from kit import *
from joinery import *
import furniture as F
import sculpt
import period as P
import steelwork as W
import doors as D
from ornament import smooth
from rooms import side, door_glazed, arched_window, painting, piano, chandelier, crystal_plafon, flare_steps, curved_rail, floor_plain, pedestal_column, lift_gate

PI = math.pi
rnd = random.Random(1912)


def opening(x, w=1.1, h=2.12):
    return (x - w / 2, x + w / 2, 0, h)


def leaded_window(K, x, y, w, h, frame='white', mat='leaded'):
    """Janela de vitral em chumbo iluminada por trás, em moldura almofadada."""
    K.panel(frame, x - w / 2 - .12, y - .12, w + .24, h + .24, [(0, 0), (0, .05), (.03, .07), (.06, .055), (.1, .05), (.12, .02)], fill=False)
    K.quad(mat, (x - w / 2, y, .022), (x + w / 2, y, .022), (x + w / 2, y + h, .022), (x - w / 2, y + h, .022), [(0, 0), (1, 0), (1, 1), (0, 1)])
    K.box(frame, x, y + h / 2, .035, .04, h, .03); K.box(frame, x, y + h * .72, .035, w, .035, .03)


def grand_piano(K, m='mahogany'):
    """Steinway de cauda; teclado em -z."""
    out = [(-.74, -.75), (.74, -.75), (.74, .55), (.70, .95), (.5, 1.2), (.2, 1.28), (-.05, 1.12), (-.2, .8), (-.36, .45), (-.6, .2), (-.74, -.1)]
    pts = []
    n = len(out)
    for i in range(n):                                                       # Catmull-Rom para a curva da cauda
        p0, p1, p2, p3 = (np.array(out[(i + k) % n], float) for k in (-1, 0, 1, 2))
        if i in (0, 1, n - 1):
            pts.append(p1); continue
        for t in np.linspace(0, 1, 7)[:-1]:
            pts.append(.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t ** 2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    R_ = lambda y, s=1.0: [(p[0] * s, y, p[1] * s) for p in pts][::-1]
    K.rings(m, [R_(.62, .97), R_(.62), R_(.98)]); K.poly(m, R_(.62, .97)[::-1]); K.poly('gold', R_(.88))
    for i in range(38):
        x = -.6 + i * .034
        K.rod('brass', (x, .9, -.38), (min(x * .6 + .3, .66), .9, .2 + .95 * (i / 38)), .0015, 3)
    with K.at(T(.74, .985, 0), R('z', math.radians(-38)), T(-.74, 0, 0)):
        K.rings(m, [R_(0), R_(.02)]); K.poly(m, R_(.02)); K.poly(m, R_(0)[::-1])
    K.rod(m, (-.3, .9, .1), (-.02, 1.52, .1), .012)
    for x, z in ((-.6, -.55), (.6, -.55), (.25, .9)):
        K.lathe(m, [(.035, 0), (.05, .04), (.04, .1), (.06, .35), (.075, .55), (.08, .63)], 14, x, 0, z)
    for i in range(52):
        x = -.62 + 1.24 * (i + .5) / 52
        K.box('porcelain', x, .745, -.72, .0225, .02, .15, .001)
        if i % 7 in (0, 1, 3, 4, 5):
            K.box('bakelite', x + .012, .762, -.685, .011, .02, .09, .002)
    K.box(m, 0, .7, -.72, 1.46, .05, .2, .01); K.box(m, 0, 1.12, -.45, .7, .26, .015, .005); K.box('paper', 0, 1.13, -.465, .42, .24, .004)
    K.lathe(m, [(.2, 0), (.05, .06), (.035, .3), (.06, .42), (.2, .44)], 20, 0, 0, -1.25); K.lathe('velvet_red', [(.2, .44), (.2, .48), (0, .5)], 24, 0, 0, -1.25)


def sideboard(K, m='white', w=2.2, top='marble'):
    K.box(m, 0, .46, .0, w, .92, .5, .012, col=True); K.box(top, 0, .94, .01, w + .06, .035, .56, .01)
    with K.at(T(0, 0, .25)):
        for i in range(4):
            K.panel(m, -w / 2 + .05 + i * (w - .1) / 4, .12, (w - .1) / 4 - .04, .7, FIELD)
    for x in (-w * .32, w * .32):
        with K.at(T(x, .955, 0)):
            K.lathe('silver', [(.09, 0), (.1, .01), (.03, .04), (.03, .1), (.14, .16), (.16, .22), (.15, .23), (.12, .18)], 20)
    for i in range(6):
        K.lathe('crystal', [(.03, 0), (.005, .008), (.005, .07), (.034, .1), (.03, .16)], 10, -.35 + i * .14, .955, .05)


def reception(K):
    """Recepção do Convés D: lambris jacobinos brancos, vitrais iluminados, vime, palmeiras e o pé da Grande Escadaria."""
    X, Z, H = 12.2, 6.6, 3.15
    K.expo = .95
    floor_plain(K, 'carpet_red', X, Z)
    for i, L in ((0, 2 * X), (1, 2 * Z), (2, 2 * X), (3, 2 * Z)):
        ops = [opening(X, 2.6, 2.4)] if i == 0 else [opening(X - 5.6, 1.5), opening(X + 5.6, 1.5)] if i == 2 else []
        with side(K, i, X, Z):
            wall(K, L, H, 'white', ops, bay=1.65, pil='white', frieze=.3)
            for j in range(int(L / 1.65) + 1):
                x = (j + .5) * L / round(L / 1.65)
                if x > L or any(o[0] - .9 < x < o[1] + .9 for o in ops) or (i == 2 and abs(x - X) < 4) or i == 0 and abs(x - X) < 2.2:
                    continue
                if i in (1, 3) or j % 2 == 0:
                    with K.at(T(0, 0, .02)):
                        leaded_window(K, x, 1.12, .86, 1.3); K.lamp(x, 1.75, .35, 6, 'ffe2b0', .2)
            if i == 0:
                for q in (-1, 1):
                    door_glazed(K, X + q * .65, 1.3, 2.4, -q, 'milkglass_soft', 'white')
            if i == 2:
                for x in (X - 5.6, X + 5.6):
                    with K.at(T(x, 0, 0)):
                        lift_gate(K, 1.5, 2.12)
    # escada: três lances finais, balaustradas curvas e candelabro
    with K.at(T(0, 0, Z - 3.6)):
        flare_steps(K, 1.55, 1.6, 1.4, 8, .3)
        for sx in (-1, 1):
            curved_rail(K, sx, 1.55, 1.6, 1.4, 8, .3)
        K.box('oak', 0, 1.31, 2.6, 5.4, .18, 2.0); K.quad('lino_stairs', (-2.7, 1.402, 3.6), (2.7, 1.402, 3.6), (2.7, 1.402, 1.62), (-2.7, 1.402, 1.62))
        newel(K, 'oak_carved', 0, .17, -.45, 1.02, .24, finial=False)
        with K.at(T(0, 1.245, -.45)):
            candelabra(K)
    for sx in (-1, 1):
        K.box('white', sx * 2.75, H / 2, Z - 1.0, .12, H, 2.0, .01, col=True)
    with side(K, 2, X, Z):
        K.quad('oak', (X - 2.7, 1.4, .02), (X + 2.7, 1.4, .02), (X + 2.7, H, .02), (X - 2.7, H, .02))
        with K.at(T(X, 2.25, .03)):
            painting(K, 1.7, 1.0)
    coffers(K, 'white', -X, -Z, X, Z, H, 9, 5, .16, .13, fill='ceiling', rose=True)
    K.proto('plafon', lambda k: F.ceiling_lamp(k, .2))
    for i in range(9):
        for j in range(5):
            if (i + j) % 2 == 0:
                x, z = -X + (i + .5) * 2 * X / 9, -Z + (j + .5) * 2 * Z / 5
                K.put('plafon', T(x, H, z)); K.lamp(x, H - .3, z, 26, r=.12)
    for x in (-8.13, -5.42, 5.42, 8.13):
        for z in (-3.96, 1.32):
            column(K, 'white', x, z, H - .12, .15, 'gold', square=.3)
    for x in (-2.71, 2.71):
        column(K, 'white', x, -3.96, H - .12, .15, 'gold', square=.3)
    K.proto('wchair', lambda k: F.wicker_chair(k), (.7, .9, .6)); K.proto('wtable', lambda k: F.round_table(k), (.6, .7, .6)); K.proto('palm', lambda k: F.palm(k, 1.7, 5), (.4, .6, .4))
    spots = [(-10, -4.9), (-6.8, -5), (-10.2, -1.2), (-6.8, -1.6), (-10.1, 2.6), (-6.6, 3.0), (6.8, -5), (10.2, -1.2), (6.8, -1.6), (10.1, 2.6), (6.6, 3.0), (-3.9, -1.6), (3.9, -1.8)]
    for i, (x, z) in enumerate(spots):
        K.put('wtable', T(x, 0, z))
        for q in range(4 if i % 2 else 3):
            K.put('wchair', T(x, 0, z), R('y', q * TAU / (4 if i % 2 else 3) + i * .7), T(0, 0, -.74))
    for x, z in ((-11.6, 6), (11.6, 6), (-11.6, -6), (11.6, -6), (-2.2, -6.1), (2.2, -6.1), (-3.3, 5.6), (3.3, 5.6)):
        K.put('palm', T(x, 0, z), R('y', x + z))
    for z in (-3.6, 4.6):
        for sx in (-1, 1):
            K.ph('sofa_02', T(sx * (X - .5), 0, z), R('y', -sx * PI / 2), col=(1.8, .8, .7))
    with K.at(T(9.6, 0, -4.9), R('y', 2.3)):
        grand_piano(K); K.colbox(0, .5, 0, 1.5, 1, 2)
    K.spawn = (0, 0, -.4, PI)
    K.note(0, 1.2, 2.4, 'Candelabro do Convés D', 'No último andar da escadaria, o querubim dá lugar a um candelabro dourado com velas elétricas.')
    K.note(9.6, .8, -4.9, 'Piano Steinway', 'O quinteto de Wallace Hartley tocava aqui antes e depois do jantar.')
    K.portal('dining', 0, 0, -Z + .5, 1.3, 'Salão de Jantar'); K.portal('staircase', 0, 1.4, Z - 1.2, 1.2, 'Subir a Grande Escadaria', spawn=(0, 0, -3.2, 0))
    K.portal('turkish', -5.6, 0, Z - .5, .9, 'Elevador · Banho Turco'); K.portal('pool', 5.6, 0, Z - .5, .9, 'Elevador · Piscina')
    K.portal('suite', X - .6, 0, -5.9, .7, 'Corredor · Suíte B-52'); K.portal('third', -X + .6, 0, -5.9, .7, 'Scotland Road · Terceira Classe')


def candelabra(K, m='gold'):
    K.lathe(m, [(.12, 0), (.125, .015), (.06, .05), (.035, .1), (.05, .2), (.03, .3), (.055, .42), (.028, .5), (.022, .8), (.05, .84), (.03, .88)], 20, flute=10, fdepth=.06)
    for t, (n, r, y) in enumerate(((10, .34, .52), (6, .22, .74))):
        for i in range(n):
            a = TAU * i / n
            c, s = math.cos(a), math.sin(a)
            K.tube(m, [(c * .03, y - .12, s * .03), (c * r * .45, y - .2, s * r * .45), (c * r * .85, y - .14, s * r * .85), (c * r, y - .02, s * r)], .01, 6)
            K.lathe(m, [(.01, -.02), (.036, 0), (.04, .012)], 12, c * r, y, s * r); K.cyl('porcelain', c * r, y + .01, s * r, .011, .08, 8)
            K.lathe('bulb', [(.004, 0), (.015, .02), (.01, .045), (.001, .065)], 8, c * r, y + .09, s * r)
    K.cyl('porcelain', 0, .88, 0, .012, .09, 8); K.lathe('bulb', [(.004, 0), (.016, .02), (.01, .05), (.001, .07)], 8, 0, .97, 0)
    K.lamp(0, .75, -.45, 16, 'ffd9a0', .2)


def dining(K):
    """Salão de Jantar da Primeira Classe, Convés D: 28 m de boca, estilo jacobino branco."""
    X, Z, H = 13.4, 11.4, 3.2
    K.expo = .95
    floor_plain(K, 'lino_dining', X, Z)
    for i, L in ((0, 2 * X), (1, 2 * Z), (2, 2 * X), (3, 2 * Z)):
        ops = [opening(X, 2.6, 2.4)] if i == 2 else [opening(X - 7, 1.6), opening(X + 7, 1.6)] if i == 0 else []
        with side(K, i, X, Z):
            n = round(L / 1.9)
            wall(K, L, H, 'white', ops, bay=1.9, pil='white', frieze=.32)
            for j in range(n):
                x = (j + .5) * L / n
                if any(o[0] - .8 < x < o[1] + .8 for o in ops):
                    continue
                if i in (1, 3):
                    with K.at(T(0, 0, .02)):
                        for q in (-1, 1):
                            leaded_window(K, x + q * .36, 1.1, .56, 1.45)
                    K.lamp(x, 1.8, .4, 7, 'ffe2b0', .25)
            for o in ops:
                for q in (-1, 1):
                    w = (o[1] - o[0]) / 2
                    door_glazed(K, (o[0] + o[1]) / 2 + q * w / 2, w, o[3], -q, 'milkglass_soft', 'white')
            if i == 0:
                with K.at(T(X, 0, .3)):
                    sideboard(K, 'white', 3.2)
                with K.at(T(X, 2.05, .03)):
                    painting(K, 1.9, 1.0)
    coffers(K, 'white', -X, -Z, X, Z, H, 11, 9, .15, .12, fill='ceiling', rose=True)
    K.proto('plafon', lambda k: F.ceiling_lamp(k, .2))
    for i in range(11):
        for j in range(9):
            if (i + j) % 2 == 0:
                x, z = -X + (i + .5) * 2 * X / 11, -Z + (j + .5) * 2 * Z / 9
                K.put('plafon', T(x, H, z)); K.lamp(x, H - .3, z, 26, r=.12)
    dx, dz = 2 * X / 11, 2 * Z / 9
    for i in (2, 4, 7, 9):
        for j in (1, 3, 6, 8):
            column(K, 'white', -X + i * dx, -Z + j * dz, H - .1, .15, 'gold', square=.32)
    K.proto('chair', lambda k: F.dining_chair(k), (.5, .9, .5))
    for n in (4, 6, 8):
        K.proto(f'table{n}', F.dining_table(n), None)
    for i, x in enumerate((-11.2, -7.3, -3.66, 0, 3.66, 7.3, 11.2)):
        for j, z in enumerate((-8.9, -5.1, -1.3, 2.5, 6.3, 9.2)):
            if (abs(x) < .1 and j == 5):
                continue
            n = 8 if i == 3 or (i in (1, 5) and j % 2) else 6 if (i + j) % 2 else 4
            K.put(f'table{n}', T(x, 0, z)); K.colbox(x, .4, z, 2.4 if n == 8 else 1.2, .8, 1.2)
            K.lamp(x, 1.05, z, 2.2, 'ffb98a', .06)
            if n < 8:
                r = {4: .86, 6: 1.02}[n]
                for q in range(n):
                    a = q * TAU / n
                    K.put('chair', T(x, 0, z), R('y', a + PI), T(0, 0, -r))
            else:
                for q in range(3):
                    for s in (0, PI):
                        K.put('chair', T(x, 0, z), R('y', s), T(-.62 + q * .62, 0, -.92))
                for s in (-1, 1):
                    K.put('chair', T(x, 0, z), R('y', s * PI / 2), T(0, 0, -1.62))
    K.spawn = (0, 0, 10.2, PI)
    K.note(0, .8, 2.5, 'Último jantar', 'Na noite de 14 de abril foram servidos cerca de dez pratos. O salão, com 554 lugares, era o maior ambiente já posto a flutuar.')
    K.portal('reception', 0, 0, Z - .5, 1.3, 'Recepção do Convés D', spawn=(0, 0, -5.2, 0)); K.portal('boiler', 7, 0, -Z + .5, .9, 'Escada de serviço · Caldeiras')
    K.portal('cafe', -7, 0, -Z + .5, .9, 'Escada de ré · Café Parisien')


def lounge(K):
    """Salão da Primeira Classe, Convés A: Luís XV inspirado em Versalhes, carvalho entalhado e veludo verde."""
    X, Z, H = 9.0, 8.4, 3.73
    K.expo = .95
    floor_plain(K, 'carpet_green', X, Z)
    for i, L in ((0, 2 * X), (1, 2 * Z), (2, 2 * X), (3, 2 * Z)):
        ops = [opening(3.0, 1.6)] if i == 2 else []
        with side(K, i, X, Z):
            wall(K, L, H, 'oak', ops, bay=2.1, pil='oak_carved', frieze=.42)
            n = round(L / 2.1)
            for j in range(n):
                x = (j + .5) * L / n
                if i in (1, 3):
                    arched_window(K, x, .95, 1.25, 2.1); 
                    for s in (-1, 1):
                        curtain(K, 'curtain_green', x + s * .92, .1, 3.0, -s * .5, .09)
                    K.lamp(x, 1.9, .8, 5, 'e6eeff', .4)
                elif not any(o[0] - .9 < x < o[1] + .9 for o in ops) and abs(x - X) > 1.6:
                    for s in (-1, 1):
                        with K.at(T(x + s * .78, 1.95, .06)):
                            F.sconce(K, 2)
                        K.lamp(x + s * .78, 2.1, .4, 4, r=.08)
                    if i == 0:
                        K.ph('ornate_mirror_01', T(x, 1.95, .03), S(2.1))
            for o in ops:
                for q in (-1, 1):
                    door_glazed(K, (o[0] + o[1]) / 2 + q * .4, .8, 2.12, -q)
    with side(K, 0, X, Z), K.at(T(X, 0, .02)):                                 # lareira com a Diana de Versalhes
        fireplace(K, 'marble', 1.9, 1.3, .42, surround='marble_red'); K.lamp(0, .3, .8, 10, 'ff8a3a', .1)
        with K.at(T(0, 1.33, .22), S(.62)):
            K.box('bronze', 0, .02, 0, .3, .05, .2, .01); sculpt.venus(K, 'bronze')
        K.panel('gold', -.75, 1.45, 1.5, 1.7, [(0, 0), (0, .03), (.03, .05), (.07, .03), (.08, .02)], fillmat='mirror')
    with side(K, 2, X, Z), K.at(T(X + 3.4, 0, 0)):                             # estante-biblioteca
        K.box('mahogany', 0, 1.35, .2, 2.7, 2.7, .4, .015, col=True)
        for q in range(3):
            K.panel('mahogany', -1.3 + q * .88, .7, .84, 1.85, PLAIN, z=.4, fillmat='night')
            for r in range(5):
                K.box('mahogany', -.88 + q * .88, .9 + r * .34, .4, .74, .02, .02)
                K.ph('book_encyclopedia_set_01', T(-1.19 + q * .88, .74 + r * .34, .36), S(1.05, 1.05, .6))
        K.box('mahogany', 0, 2.76, .22, 2.9, .12, .5, .02)
    coffers(K, 'white', -X, -Z, X, Z, H, 5, 5, .26, .2, fill='ceiling', rose=True)
    K.proto('lustre', lambda k: chandelier(k, .78, 3, 1.05)); K.put('lustre', T(0, H - .02, 0)); K.lamp(0, H - 1.1, 0, 170, r=.5)
    for x in (-5.4 - 1.8, -3.6, 0, 3.6, 7.2):
        for z in (-6.7, -3.36, 0, 3.36, 6.7):
            if x or z:
                K.ph('Chandelier_02' if (abs(x) < 4 and abs(z) < 4) else 'Chandelier_03', T(x, H - (.92 if abs(x) < 4 and abs(z) < 4 else 0), z)); K.lamp(x, H - .75, z, 22, r=.2)
    for x in (-5.4, 5.4):
        for z in (-5.04, 5.04):
            column(K, 'oak_carved', x, z, H - .2, .16, 'gold', square=.32)
    K.proto('table', lambda k: F.table_sq(k, 'mahogany', .72)); K.proto('palm', lambda k: F.palm(k, 1.6, 9), (.4, .6, .4))
    spots = [(-6.4, -2.2), (-6.4, 2.4), (6.4, -2.2), (6.4, 2.4), (-2.9, 3.9), (2.9, 3.9), (-3.0, -.6), (3.0, -.6)]
    for i, (x, z) in enumerate(spots):
        K.ph('round_wooden_table_01', T(x, 0, z), S(.72, .72, .72), col=(.9, .9, .9))
        for q in range(4):
            a = q * PI / 2 + .4 * i
            K.ph('GreenChair_01' if (q + i) % 2 else 'ArmChair_01', T(x, 0, z), R('y', a), T(0, 0, -.95), col=(.6, .9, .6))
        if i % 2:
            K.ph('tea_set_01', T(x, .72, z), R('y', i), S(.8))
        else:
            with K.at(T(x, .72, z)):
                F.lamp_table(K); K.lamp(0, .55, 0, 3, 'ffb98a', .06)
    for sx in (-1, 1):
        K.ph('Sofa_01', T(sx * 2.0, 0, -Z + 2.4), R('y', sx * -1.25), S(1.1), col=(1.5, .8, .7))
        for z in (-6.2, 6.4):
            K.ph('Sofa_01', T(sx * (X - .75), 0, z), R('y', -sx * PI / 2), col=(1.5, .8, .7))
        K.put('palm', T(sx * 8.3, 0, 7.7)); K.put('palm', T(sx * 8.3, 0, -7.7))
    K.spawn = (6.0, 0, Z - 1.3, PI + .5)
    K.note(0, 1.3, -Z + .5, 'Lareira e Diana', 'Lareira de mármore cinza com reprodução da Diana de Versalhes. A estatueta foi refotografada no fundo do mar em 2024.')
    K.note(0, 1.7, 0, 'Eletrolier de 49 luzes', 'O maior lustre do navio, de cristal e bronze dourado, no centro do salão.')
    K.portal('staircase', X - 3.0, 0, Z - .5, 1.0, 'Grande Escadaria · Convés A', spawn=(5.3, 0, -3.9, 0))


def smoking(K):
    """Salão de Fumar, Convés A: georgiano, mogno com madrepérola e vitrais retroiluminados."""
    X, Z, H = 9.0, 7.6, 3.6
    K.expo = 1.1
    floor_plain(K, 'lino_smoke', X, Z)
    for i, L in ((0, 2 * X), (1, 2 * Z), (2, 2 * X), (3, 2 * Z)):
        ops = [opening(X + 5.5, 1.6)] if i == 2 else [opening(3.2, 1.2)] if i == 0 else []
        with side(K, i, X, Z):
            wall(K, L, H, 'mahogany', ops, bay=2.05, pil='mahogany', frieze=.34)
            n = round(L / 2.05)
            for j in range(n):
                x = (j + .5) * L / n
                if any(o[0] - .8 < x < o[1] + .8 for o in ops) or (i == 0 and abs(x - X) < 1.7):
                    continue
                with K.at(T(0, 0, .02)):
                    leaded_window(K, x, 1.15, .95, 1.6, 'mahogany', 'stained')
                K.box('mahogany', x, 2.98, .06, 1.4, .06, .14, .01)            # frontão triangular
                K.raw('mahogany', [(x - .7, 3.0, .03), (x + .7, 3.0, .03), (x, 3.26, .03), (x - .7, 3.0, .12), (x + .7, 3.0, .12), (x, 3.26, .12)], [(3, 4, 5), (0, 3, 5, 2), (1, 2, 5, 4), (0, 1, 4, 3)])
                for q in range(9):                                             # filetes de madrepérola
                    K.box('porcelain', x - .56 + q * .14, 1.0, .03, .05, .012, .006)
                K.lamp(x, 1.9, .45, 7, 'ffd7a0', .3)
            for o in ops:
                w = (o[1] - o[0]) / 2
                for q in (-1, 1):
                    door_glazed(K, (o[0] + o[1]) / 2 + q * w / 2, w, 2.12, -q, 'milkglass_soft', 'mahogany')
    with side(K, 0, X, Z), K.at(T(X, 0, .02)):
        fireplace(K, 'marble', 2.0, 1.35, .45, glow='fire', surround='marble_red'); K.lamp(0, .35, .8, 26, 'ff7a2a', .12)
        with K.at(T(0, 2.25, .03)):
            painting(K, 1.7, 1.15)
        K.ph('mantel_clock_01', T(0, 1.38, .25), S(1.6))
        for s in (-1, 1):
            with K.at(T(s * 1.35, 2.1, .06)):
                F.sconce(K, 2, 'brass')
            K.lamp(s * 1.35, 2.3, .45, 6)
    coffers(K, 'white', -X, -Z, X, Z, H, 6, 5, .24, .2, fill='ceiling', rose=False)
    K.proto('plafon', lambda k: F.ceiling_lamp(k, .24))
    for i in range(6):
        for j in range(5):
            x, z = -X + (i + .5) * 3, -Z + (j + .5) * 3.04
            if (i + j) % 2 == 0:
                K.put('plafon', T(x, H, z)); K.lamp(x, H - .35, z, 26, r=.14)
    for x in (-6, -3, 3, 6):
        for z in (-1.52 * 1, 1.52 * 3):
            column(K, 'mahogany', x, z, H - .2, .15, 'gold', square=.3)
    K.proto('club', lambda k: F.club_chair(k), (.8, .8, .8)); K.proto('table', lambda k: F.table_sq(k, 'mahogany', .74), (.75, .7, .75)); K.proto('cards', cards)
    for i, (x, z) in enumerate([(-7.2, -4.6), (-4.5, -4.2), (4.5, -4.2), (7.2, -4.6), (-7.4, .2), (-4.5, 1.4), (0, 1.0), (4.5, 1.4), (7.4, .2), (-1.6, 4.4), (2.0, 4.6), (-7.2, 5.2)]):
        K.put('table', T(x, 0, z), R('y', i * .1)); K.put('cards', T(x, .72, z), R('y', i))
        for q in range(4 if i % 3 else 3):
            K.put('club', T(x, 0, z), R('y', q * PI / 2 + i * .1), T(0, 0, -.88))
    for s in (-1, 1):
        K.put('club', T(s * 1.6, 0, -Z + 2.2), R('y', s * -1.9))
    K.spawn = (-5.4, 0, Z - 1.3, PI - .5)
    K.note(0, 1.7, -Z + .5, 'Plymouth Harbour', 'Tela de Norman Wilkinson sobre a única lareira a carvão de verdade a bordo. Thomas Andrews, o projetista, foi visto aqui pela última vez.')
    K.portal('staircase', -5.5, 0, Z - .5, 1.0, 'Grande Escadaria · Convés A', spawn=(-5.3, 0, -3.9, 0)); K.portal('cafe', X - 14.8, 0, -Z + .5, .9, 'Café Parisien')


def cards(K):
    """Cinzeiro de latão, copo, garrafa e cartas espalhadas."""
    K.lathe('brass', [(.05, 0), (.06, .01), (.062, .025), (.05, .022), (.04, .008), (0, .008)], 18, .18, .005, .12)
    K.lathe('crystal', [(.03, 0), (.034, .09), (.031, .09), (.028, .012), (0, .012)], 14, -.2, .005, .15)
    K.lathe('bakelite', [(.036, 0), (.038, .15), (.014, .21), (.013, .27), (.017, .275), (.017, .285)], 16, -.1, .005, -.22)
    g = random.Random(5)
    for i in range(14):
        with K.at(T(g.uniform(-.16, .16), .006 + i * .0006, g.uniform(-.1, .1)), R('y', g.uniform(0, 6))):
            K.box('paper', 0, 0, 0, .063, .0006, .089)


def cafe(K):
    """Café Parisien, Convés B, boreste: treliça francesa com hera, vime e janelas para o mar."""
    X, Z, H = 2.9, 9.2, 2.55
    K.expo = 1.35
    K.world, K.wstr = (.62, .76, .92), .9
    floor_plain(K, 'lino_buff', X, Z)
    with side(K, 3, X, Z):                                                     # boreste: grandes janelas
        n = 9
        w = 2 * Z / n
        K.colbox(Z, 1.2, -.1, 2 * Z, 2.6, .2)
        K.quad('white', (0, 0, 0), (2 * Z, 0, 0), (2 * Z, .85, 0), (0, .85, 0)); K.quad('white', (0, 2.2, 0), (2 * Z, 2.2, 0), (2 * Z, H, 0), (0, H, 0))
        for j in range(n):
            K.panel('white', j * w + .16, .12, w - .32, .62, FIELD)
            K.quad('sea_view', (j * w + .1, .85, -.12), ((j + 1) * w - .1, .85, -.12), ((j + 1) * w - .1, 2.2, -.12), (j * w + .1, 2.2, -.12), [(j / n, 0), ((j + 1) / n, 0), ((j + 1) / n, 1), (j / n, 1)])
            K.box('white', j * w + w / 2, 1.525, -.05, .05, 1.35, .06)
            for q in (.25, .75):
                K.box('white', j * w + w * q, 2.02, -.05, w * .48, .03, .04)
        for j in range(n + 1):
            K.box('white', j * w, H / 2, -.02, .2, H, .16, .02)
            trellis(K, 'white', j * w - .1, .1, .2, 2.4, .1, .07, .008)
            ivy(K, max(0, j * w - .18), .4, .36, 2.0, 4, j, .09)
        strip(K, 'white', 0, 2 * Z, .82, RAIL)
    with side(K, 1, X, Z):                                                     # painel de treliça com arcos espelhados
        n = 7
        w = 2 * Z / n; a, b, h = opening(1.5 * w, .90, 2.12)[0], opening(1.5 * w, .90)[1], 2.12
        for u, v, y in ((0, a, 0), (b, 2 * Z, 0), (a, b, h)):
            K.quad('white', (u, y, 0), (v, y, 0), (v, H, 0), (u, H, 0)); K.colbox((u + v) / 2, (y + H) / 2, -.1, v - u, H - y, .2)
        casing(K, 'white', a, b, 0, h, False); door(K, 'white', 1.5 * w, .88, 2.11, glass='bevel')
        for j in range(n):
            x = (j + .5) * w
            K.box('white', j * w, H / 2, .04, .1, H, .08, .01)
            if j == 1:
                for q in (j * w + .1, x + .62):
                    trellis(K, 'white', q, .1, w / 2 - .74, H - .25, .16, .02, .011); ivy(K, q, .2, w / 2 - .74, 2.25, 6, 60 + int(q * 9), .06)
                continue
            trellis(K, 'white', j * w + .1, .1, w - .2, H - .25, .16, .02, .011)
            K.framed('white', K.arch(1.3, 2.1, 18), [(-.09, .03), (-.09, .07), (-.02, .08), (0, .05), (0, .04)], x, .15, 0, fillmat='mirror')
            trellis(K, 'white', x - .62, .2, 1.24, 1.2, .2, .05, .008)
            ivy(K, j * w + .02, .2, .4, 2.25, 5, 20 + j, .06); ivy(K, (j + 1) * w - .42, .2, .4, 2.25, 5, 40 + j, .06)
            if j % 2 == 0:
                with K.at(T(j * w + .0, 1.75, .09)):
                    F.sconce(K, 1, 'brass')
    for i in (0, 2):
        with side(K, i, X, Z):
            wall(K, 2 * X, H, 'white', [opening(X, 1.3)], bay=1.0, frieze=0)
            for q in (-1, 1):
                door_glazed(K, X + q * .325, .65, 2.12, -q, 'milkglass_soft', 'white')
            trellis(K, 'white', .15, .3, 1.7, 2, .18, .03); trellis(K, 'white', 2 * X - 1.85, .3, 1.7, 2, .18, .03)
    K.quad('ceiling', (-X, H, -Z), (X, H, -Z), (X, H, Z), (-X, H, Z))
    for j in range(15):
        K.box('white', 0, H - .07, -Z + (j + .5) * 2 * Z / 15, 2 * X, .14, .1, .012)
    for x in (-1.5, 1.5):
        K.box('white', x, H - .05, 0, .08, .1, 2 * Z, .01)
    K.proto('plafon', lambda k: F.ceiling_lamp(k, .16))
    for j in range(7):
        z = -Z + (j + .5) * 2 * Z / 7
        K.put('plafon', T(0, H, z)); K.lamp(0, H - .25, z, 14, r=.1); K.lamp(-X + .3, 1.5, z, 18, 'dfeaff', .5)
    K.proto('wchair', lambda k: P.cane_chair(k, 'wicker_green', 'linen_stripe', .92), (.6, .9, .6)); K.proto('wtable', lambda k: P.cane_table(k, 'wicker_green', .36), (.7, .7, .7)); K.proto('palm', lambda k: F.palm(k, 1.35, 3), (.4, .6, .4))
    for j in range(7):
        z = -7.6 + j * 2.55
        for x in ((-1.55, 1.6) if j % 2 == 0 else (-1.6,)):
            K.put('wtable', T(x, 0, z)); K.ph('tea_set_01', T(x, .71, z), R('y', j + x), S(.72))
            for q in range(4 if x < 0 else 2):
                K.put('wchair', T(x, 0, z), R('y', q * (PI / 2 if x < 0 else PI) + .5), T(0, 0, -.72))
    for x, z in ((2.4, 8.6), (-2.4, 8.6), (2.4, -8.6), (-2.4, -8.6), (2.45, -3.7), (2.45, 5.1), (2.45, 0)):
        K.put('palm', T(x, 0, z), R('y', x + z))
    K.spawn = (.4, 0, Z - 1.4, PI)
    K.note(-2.2, 1.2, 0, 'Um bulevar em alto-mar', 'Novidade do Titanic: o Olympic não tinha. Os garçons eram franceses e a hera crescia em jardineiras na treliça.')
    K.portal('smoking', 0, 0, Z - .5, .9, 'Salão de Fumar', spawn=(5.6, 0, -6.2, 0)); K.portal('dining', 0, 0, -Z + .5, .9, 'Salão de Jantar', spawn=(-7, 0, -10.2, 0)); K.portal('restaurant', X - .55, 0, -Z + 1.5 * 2 * Z / 7, .7, 'Restaurante à la carte', spawn=(-5.9, 0, 6.9, PI * .6))


def suite(K):
    """Suíte B-52/54/56 (J. Bruce Ismay): sala de estar Luís XVI e quarto."""
    X, Z, H = 4.9, 2.9, 2.7
    K.expo = .84
    floor_plain(K, 'carpet_rose', X, Z)
    for i, L in ((0, 2 * X), (1, 2 * Z), (2, 2 * X), (3, 2 * Z)):
        ops = [opening(X + 2.2, .95, 2.05)] if i == 0 else []
        with side(K, i, X, Z):
            for a, b, fl in (((0, L, 'damask_gold'),) if i == 3 else ((0, L, 'damask_green'),) if i == 1 else ((0, L / 2, 'damask_gold'), (L / 2, L, 'damask_green')) if i == 0 else ((0, L / 2, 'damask_green'), (L / 2, L, 'damask_gold'))):
                with K.at(T(a, 0, 0)):
                    wall(K, b - a, H, 'white', [(o[0] - a, o[1] - a, *o[2:]) for o in ops if a <= o[0] < b], bay=1.25, pil='white', frieze=0, fillmat=fl)
            for o in ops:
                door(K, 'white', (o[0] + o[1]) / 2, .93, 2.04)
            if i == 2:
                for x in (1.3, 3.5, 2 * X - 3.5, 2 * X - 1.3):
                    with K.at(T(0, 0, .03)):
                        window(K, x, .95, .7, 1.15, 'white', 'daylight', 2, 2)
                    for s in (-1, 1):
                        curtain(K, 'curtain_rose' if x < X else 'curtain_red', x + s * .62, .05, 2.4, -s * .4, .07)
                    K.lamp(x, 1.5, .5, 7, 'e8f0ff', .3)
    # divisória com vão amplo entre sala e quarto
    with K.at(T(-.05, 0, -Z), R('y', -PI / 2)):
        wall(K, 2 * Z, H, 'white', [(1.6, 4.2, 0, 2.2)], bay=1.0, frieze=0, fillmat='damask_gold')
    with K.at(T(.12, 0, Z), R('y', PI / 2)):
        wall(K, 2 * Z, H, 'white', [(1.6, 4.2, 0, 2.2)], bay=1.0, frieze=0, fillmat='damask_green')
    for s in (-1, 1):                                                           # forro do vão: ombreiras, verga e soleira
        K.box('white', .035, 1.09, s * 1.285, .3, 2.2, .05, .006)
    K.box('white', .035, 2.175, 0, .3, .05, 2.6, .006); K.box('mahogany', .035, .006, 0, .3, .018, 2.54, .004)
    for z, s in ((-1.3, 1), (1.3, -1)):
        with K.at(T(.12, 0, 0), R('y', PI / 2)):
            curtain(K, 'curtain_rose', -z, .02, 2.2, s * .62 * 1, .03, 5)
    for x0, x1 in ((-X, -.05), (.12, X)):
        coffers(K, 'white', x0, -Z, x1, Z, H, 2, 2, .1, .08, fill='ceiling')
    # sala de estar (boreste local)
    with side(K, 3, X, Z), K.at(T(Z, 0, .02)):
        fireplace(K, 'marble', 1.5, 1.15, .3); K.lamp(0, .3, .7, 6, 'ff9040', .1); K.ph('mantel_clock_01', T(0, 1.18, .18), S(1.35))
        K.panel('gold', -.55, 1.32, 1.1, 1.05, [(0, 0), (0, .03), (.03, .05), (.06, .03), (.07, .02)], fillmat='mirror')
        for s in (-1, 1):
            with K.at(T(s * 1.05, 1.75, .06)):
                F.sconce(K, 2)
            K.lamp(s * 1.05, 1.9, .35, 5)
    K.ph('Chandelier_03', T(-2.5, H, 0)); K.lamp(-2.5, H - .8, 0, 40, r=.25); K.ph('Chandelier_02', T(2.5, H - .92, 0)); K.lamp(2.5, H - .6, 0, 34, r=.25)
    K.ph('round_wooden_table_01', T(-2.4, 0, .1), S(.62, .72, .62), col=(.8, .8, .8)); K.ph('tea_set_01', T(-2.4, .72, .1), S(.8))
    for a, n in ((.3, 'ArmChair_01'), (2.2, 'GreenChair_01'), (4.4, 'ArmChair_01')):
        K.ph(n, T(-2.4, 0, .1), R('y', a), T(0, 0, -1.0), col=(.6, .9, .6))
    K.ph('Sofa_01', T(-2.1, 0, Z - .7), R('y', PI), col=(1.5, .8, .7))
    with K.at(T(-1.0, 0, -Z + .4)):                                            # escrivaninha
        F.table_sq(K, 'mahogany', .8, .74); K.box('paper', 0, .765, .05, .22, .003, .3); K.lathe('brass', [(.04, 0), (.05, .03), (.02, .05)], 12, .25, .76, -.1)
        F.lamp_table(K, 'shade_cream') if False else None
    # quarto
    K.proto('bed', lambda k: F.bed(k, 1.35, 2.05), (1.4, .8, 2.1)); K.put('bed', T(3.7, 0, .3), R('y', -PI / 2))
    for z in (-.85, 1.5):
        K.ph('ClassicNightstand_01', T(X - .35, 0, z), R('y', -PI / 2), S(.9)); K.lamp(X - .4, 1.0, z, 4, 'ffb98a', .06)
        with K.at(T(X - .35, .64, z)):
            F.lamp_table(K)
    with K.at(T(1.6, 0, Z - .32), R('y', PI)):                                  # lavatório de mármore
        K.box('mahogany', 0, .4, 0, 1.0, .8, .5, .012, col=True); K.box('marble', 0, .82, 0, 1.06, .04, .55, .01); K.lathe('porcelain', [(.0, .78), (.12, .8), (.19, .86), (.2, .865)], 24)
        for s in (-1, 1):
            K.tube('silver', [(s * .1, .84, -.2), (s * .1, .95, -.2), (s * .07, .97, -.1)], .012, 8)
            K.panel('mahogany', -.24 + s * .24, .08, .45, .64, FIELD, z=.25)
    K.ph('vintage_suitcase', T(1.3, 0, -2.45), R('y', .15), S(.85)); K.ph('fancy_picture_frame_01', T(-.02, 1.75, -2.1), R('y', -PI / 2), S(1.3)); K.ph('fancy_picture_frame_01', T(.17, 1.7, -2.1), R('y', PI / 2), S(1.2))
    K.spawn = (-2.4, 0, -1.9, 0)
    K.note(-4.4, 1.2, 0, 'Suíte B-52', 'Ocupada por J. Bruce Ismay, presidente da White Star. Com o convés privativo, custava até 870 libras na alta temporada.')
    K.portal('reception', X - 7.1 + 0, 0, -Z + .45, .8, 'Corredor · Recepção', spawn=(10.8, 0, -4.9, -1.2))


def third(K):
    """Camarote de terceira classe, Convés F: pinho esmaltado, beliches de ferro, um lavatório para quatro."""
    X, Z, H = 1.45, 1.9, 2.3
    K.expo = 1.15
    floor_plain(K, 'lino_red', X, Z)
    for i, L in ((0, 2 * X), (1, 2 * Z), (2, 2 * X), (3, 2 * Z)):
        with side(K, i, X, Z):
            op = [opening(X, .78, 1.98)] if i == 0 else []
            if i == 2:                                                         # costado: chapa e cavernas pintadas acima do lambri baixo
                W.bulkhead(K, L, H, 'plates_white', pitch=.74, web=.13, feet=False, phase=.5); W.boards(K, L, .98, 'tabuas', cap=False, col=False)
                K.box('white', L / 2, 1.0, .08, L, .035, .19, .008); W.porthole(K, X, 1.80, .15, z=.012); K.lamp(X, 1.78, .3, 9, 'e2ecff', .15)
            else:
                W.boards(K, L, H, 'tabuas', op, .102, dado=1.18 if i == 0 else None)
            if op:
                door(K, 'white', X, .77, 1.97)
                K.box('white', X - .72, 1.42, .012, .30, .40, .012, .003); K.box('paper', X - .72, 1.42, .020, .26, .36, .004, 0)
    W.deckhead(K, 'white', X, Z, H, .76, .15, 'x', 'plates_white', .16)
    for sx in (-1, 1):                                                         # cantoneiras de madeira nos quatro cantos
        for sz in (-1, 1):
            K.box('white', sx * (X - .012), H / 2, sz * (Z - .012), .034, H, .034, .008)
    for x, r in ((-1.24, .050), (-1.10, .030), (1.20, .062)):
        W.pipe(K, 'white', [(x, H - .235, -Z), (x, H - .235, Z)], r, 1.5, 1.2, 'iron', H)
    W.conduit(K, [(.30, H - .165, -Z), (.30, H - .165, -.05), (.05, H - .165, -.05)], .010, box=9); W.pipe(K, 'white', [(-X + .05, H - .4, Z - .22), (-X + .05, .05, Z - .22)], .024, .9)
    for sx in (-1, 1):
        for lvl in (.38, 1.32):
            with K.at(T(sx * (X - .40), lvl, .24)):
                for z in (-.98, .98):
                    for x in (-.34, .34):
                        K.cyl('white', x, -lvl if lvl < 1 else -.95, z, .018, lvl if lvl < 1 else 1.3, 16); K.sphere('brass', x, .36 if lvl > 1 else -lvl + .012, z, .027 if lvl > 1 else .024, 12, 8)
                    K.tube('white', [(-.34, .32, z), (-.2, .37, z), (0, .39, z), (.2, .37, z), (.34, .32, z)], .013, 8)
                    for x in (-.2, -.1, 0, .1, .2):
                        K.rod('white', (x, 0, z), (x, .38 - abs(x) * .1, z), .0075, 7)
                for x in (-.34, .34):
                    K.box('white', x, .0, 0, .03, .07, 1.96, .005)
                K.box('white', -sx * .35, .13, 0, .025, .14, 1.9, .008)
                F.bunk_bed(K, .17)
            K.colbox(sx * (X - .40), 1, .24, .74, 2, 2)
    with K.at(T(0, 0, Z - .36), R('y', PI)):                                   # lavatório dobrável com espelho, copo e jarra
        K.box('mahogany', 0, .42, 0, .52, .84, .36, .008, col=True)
        with K.at(T(0, 0, .18)):
            K.panel('mahogany', -.22, .08, .44, .62, PLAIN); K.sphere('brass', .15, .45, .02, .014, 12, 8)
        K.box('marble', 0, .855, 0, .56, .03, .42, .008); K.lathe('porcelain', [(.0001, .80), (.09, .81), (.15, .85), (.168, .875), (.180, .878), (.182, .870)], 32, 0, 0, .03)
        K.tube('brass', smooth([(0, .87, -.14), (0, 1.0, -.14), (0, 1.03, -.10), (0, 1.0, -.04)]), .010, 9); K.lathe('porcelain', [(.0001, .87), (.035, .87), (.032, .97), (.028, .97)], 20, .20, 0, -.10)
        K.panel('white', -.19, 1.16, .38, .30, [(0, 0), (0, .018), (.022, .026), (.034, .010)], fillmat='mirror', z=-.10)
    K.ph('vintage_suitcase', T(-.25, 0, -.62), R('y', .4), S(.62)); K.proto('trunk', lambda k: F.trunk(k), (.95, .6, .55)); K.put('trunk', T(.62, 0, -1.35), R('y', PI / 2), S(.62))
    with side(K, 0, X, Z):                                                     # cabideiro, casaco e coletes sobre o beliche
        for x in (.22, .42, 2.45, 2.65):
            K.lathe('brass', [(.020, 0), (.020, .004)], 12, x, 1.66, .012); K.tube('brass', [(x, 1.66, .012), (x, 1.64, .07), (x, 1.68, .085)], .007, 7)
        K.box('white', .32, 1.66, .010, .42, .07, .016, .004); K.box('white', 2.55, 1.66, .010, .42, .07, .016, .004)
        X_ = np.linspace(-.19, .19, 13); Y_ = np.linspace(.82, 1.64, 14)
        K.grid('blanket', [[(.32 + x * (.55 + .5 * min(1, (1.64 - y) / .25)), y, .085 + .035 * math.cos(x * 34) * min(1, (1.64 - y) * 2.4) - .06 * (x / .19) ** 2) for y in Y_] for x in X_])
    K.proto('gaiola', W.cage_lamp); K.put('gaiola', T(0, H - .155, 0)); K.lamp(0, H - .36, 0, 22, r=.06)
    K.spawn = (0, 0, -1.2, 0)
    K.note(0, 1, 1.2, 'Terceira classe', 'Passagem de cerca de 7 libras. Lambri de pinho esmaltado, água corrente e beliches; havia só duas banheiras para mais de 700 pessoas.')
    K.portal('scotland', 0, 0, -Z + .3, .6, 'Escada · Scotland Road', spawn=(0, 0, 10.4, PI))


def pad(K, mat, pts, rs, lo, hi, step=.014, tgt=2500, k=.05):
    c = sculpt.Clay(lo, hi, step)
    c.limb(pts, rs, k)
    sculpt.add(K, mat, c, tgt)


def ride(K, kind):
    """Cavalo e camelo elétricos (Zander, Wiesbaden): corpo estofado em couro sobre coluna e caixa de engrenagens."""
    K.box('iron', 0, .06, 0, .62, .12, .95, .03); K.box('grey_paint', 0, .34, 0, .42, .46, .62, .04)
    for s in (-1, 1):
        with K.at(T(s * .22, .36, .1), R('z', s * -PI / 2)):
            K.lathe('iron', [(.17, 0), (.19, .015), (.19, .05), (.17, .06), (.05, .05), (.05, .07), (0, .075)], 28)
    K.cyl('steel', 0, .55, 0, .06, .42, 18); K.cyl('steel', 0, .55, .2, .035, .4, 14)
    c = sculpt.Clay((-.34, .8, -.72), (.34, 1.5, .85), .014)
    if kind == 'horse':
        c.limb([(0, 1.06, -.5), (0, 1.05, 0), (0, 1.08, .42)], [.2, .19, .19], .1); c.limb([(0, 1.12, .42), (0, 1.3, .62)], [.14, .08], .08)
    else:
        c.limb([(0, 1.05, -.48), (0, 1.02, 0), (0, 1.05, .44)], [.19, .17, .19], .1); c.limb([(0, 1.16, -.34), (0, 1.32, -.4)], [.15, .06], .1); c.limb([(0, 1.16, .34), (0, 1.32, .4)], [.14, .05], .1)
    sculpt.add(K, 'saddle', c, 3600)
    K.box('bakelite', 0, 1.02, .02, .43, .03, .06, .01)
    K.tube('steel', [(-.2, 1.42, .5), (0, 1.36, .56), (.2, 1.42, .5)], .014, 8); K.rod('steel', (0, 1.15, .56), (0, 1.37, .56), .015, 8)
    for s in (-1, 1):
        K.rod('saddle', (s * .21, 1.05, .05), (s * .27, .68, .1), .012, 6); K.tube('steel', [(s * .24, .68, .16), (s * .3, .68, .16), (s * .3, .61, .16), (s * .24, .61, .16)], .008, 6, close=True)


def bicycle(K):
    """Bicicleta ergométrica com mostrador."""
    K.box('iron', 0, .04, 0, .4, .06, 1.2, .02)
    with K.at(T(0, .42, .35), R('z', PI / 2)):
        K.lathe('iron', [(.27, -.03), (.31, -.03), (.31, .03), (.27, .03), (.27, -.03)], 36); K.lathe('steel', [(.04, -.06), (.04, .06)], 14)
        for i in range(8):
            a = TAU * i / 8
            K.rod('steel', (0, 0, 0), (math.cos(a) * .28, 0, math.sin(a) * .28), .009, 6)
    K.tube('grey_paint', [(0, .07, .35), (0, .42, .35), (0, .75, .15), (0, .5, -.15), (0, .07, -.25)], .024, 8); K.rod('grey_paint', (0, .5, -.15), (0, .98, -.3), .022, 8); K.rod('grey_paint', (0, .72, .18), (0, 1.14, .3), .022, 8)
    pad(K, 'saddle', [(0, 1.0, -.38), (0, 1.02, -.2), (0, 1.01, -.08)], [.095, .06, .03], (-.13, .85, -.52), (.13, 1.15, .0), .009, 1200)
    K.tube('steel', [(-.24, 1.1, .1), (-.2, 1.14, .28), (.2, 1.14, .28), (.24, 1.1, .1)], .013, 8)
    for s in (-1, 1):
        K.cyl('bakelite', s * .24, 1.08, .09, .018, .04, 10); K.rod('steel', (s * .07, .42, -.1), (s * .09, .42 + s * .16, -.02), .011, 6); K.box('rubber', s * .14, .42 + s * .16, -.02, .1, .025, .07, .008)
    K.lathe('white', [(.0, 0), (.2, 0), (.22, .02), (.2, .03)], 32) if False else None
    with K.at(T(0, 1.55, .75), R('x', PI / 2)):
        K.lathe('brass', [(.23, -.02), (.25, 0), (.24, .02), (.22, .02)], 36); K.lathe('porcelain', [(.22, .012), (0, .012)], 36)
    K.cyl('grey_paint', 0, 0, .78, .025, 1.32, 10)
    for s, a in ((-1, .4), (1, -1.1)):
        K.rod('bakelite', (0, 1.55, .728), (math.sin(a) * .17, 1.55 + math.cos(a) * .17, .728), .005, 4)


def rower(K):
    K.box('grey_paint', 0, .1, 0, .24, .06, 2.0, .015); K.box('iron', 0, .04, .8, .7, .08, .1, .01); K.box('iron', 0, .04, -.8, .6, .08, .1, .01)
    pad(K, 'saddle', [(-.12, .24, -.2), (.12, .24, -.2)], [.09, .09], (-.26, .1, -.34), (.26, .4, -.06), .01, 900)
    K.box('teak', 0, .3, .62, .5, .3, .03, .01)
    for s in (-1, 1):
        K.tube('steel', [(s * .42, .12, .1), (s * .55, .34, .1), (s * .2, .5, -.05)], .015, 8); K.cyl('teak', s * .18, .5, -.05, .02, .02, 8); K.rod('teak', (s * .2, .5, -.05), (s * .04, .52, -.09), .018, 10)
        K.cyl('brass', s * .42, .1, .12, .045, .28, 14)


def gym(K):
    """Ginásio, Convés dos Botes, boreste: lambri de carvalho branco, piso de linóleo e aparelhos de Wiesbaden."""
    X, Z, H = 2.7, 6.7, 2.75
    K.expo = .85
    floor_plain(K, 'lino_buff', X, Z)
    for i, L in ((0, 2 * X), (1, 2 * Z), (2, 2 * X), (3, 2 * Z)):
        ops = [opening(X, 1.2)] if i == 2 else []
        with side(K, i, X, Z):
            wall(K, L, H, 'white', ops, bay=1.4, pil='white' if i == 1 else None, frieze=0)
            if i == 3:
                for j in range(6):
                    x = (j + .5) * L / 6
                    arched_window(K, x, .85, 1.3, 1.55, 'white'); K.lamp(x, 1.7, .6, 20, 'e6efff', .4)
            if i == 2:
                for q in (-1, 1):
                    door_glazed(K, X + q * .3, .6, 2.12, -q, 'milkglass_soft', 'white')
            if i == 1:                                                         # corte do navio e mapa das rotas
                for x, w, m in ((4.0, 3.0, 'canvas_ship'), (9.4, 2.6, 'canvas_map')):
                    K.panel('oak_carved', x - w / 2, 1.05, w, 1.2, [(0, 0), (0, .06), (.04, .08), (.09, .05), (.1, .03)], fill=False, z=.02)
                    K.quad(m, (x - w / 2 + .1, 1.15, .05), (x + w / 2 - .1, 1.15, .05), (x + w / 2 - .1, 2.15, .05), (x - w / 2 + .1, 2.15, .05), [(0, 0), (1, 0), (1, 1), (0, 1)])
                with K.at(T(6.7, 0, .1)):                                       # aparelho de pesos
                    K.box('teak', 0, 1.2, 0, .5, 2.4, .06, .01)
                    for s in (-1, 1):
                        K.rod('steel', (s * .16, .2, .1), (s * .16, 2.2, .1), .012, 8); K.rod('rubber', (s * .16, 2.2, .14), (s * .16, .9, .14), .006, 6); K.lathe('teak', [(.02, -.06), (.024, 0), (.02, .06)], 10, s * .16, .85, .14)
                        for q in range(5):
                            K.box('iron', s * .16, .3 + q * .055, .1, .14, .05, .08, .008)
    coffers(K, 'white', -X, -Z, X, Z, H, 2, 6, .12, .1, fill='ceiling')
    K.proto('plafon', lambda k: F.ceiling_lamp(k, .18))
    for j in range(6):
        for x in (-1.35, 1.35):
            z = -Z + (j + .5) * 2 * Z / 6
            K.put('plafon', T(x, H, z)); K.lamp(x, H - .3, z, 12, r=.1)
    K.proto('horse', lambda k: ride(k, 'horse'), (.6, 1.3, 1)); K.proto('camel', lambda k: ride(k, 'camel'), (.6, 1.3, 1)); K.proto('bike', bicycle, (.5, 1.2, 1.2)); K.proto('rower', rower, (.8, .5, 2))
    K.put('camel', T(-1.3, 0, 4.0), R('y', PI / 2)); K.put('camel', T(-1.3, 0, 2.2), R('y', PI / 2)); K.put('horse', T(-1.3, 0, .4), R('y', PI / 2))
    K.put('bike', T(-1.4, 0, -2.2), R('y', PI / 2 + .1)); K.put('bike', T(-1.4, 0, -3.5), R('y', PI / 2 - .1)); K.put('rower', T(.9, 0, -4.7), R('y', .1)); K.put('rower', T(1.5, 0, 1.5), R('y', PI))
    with K.at(T(1.3, 0, -1.8)):                                                 # saco de pancadas
        K.rod('steel', (0, H - .1, 0), (0, 1.9, 0), .008); K.lathe('saddle', [(.001, .9), (.13, .95), (.18, 1.15), (.18, 1.55), (.12, 1.82), (.03, 1.9)], 22); K.colbox(0, 1.3, 0, .36, 1, .36)
    K.spawn = (.6, 0, Z - 1.3, PI + .15)
    K.note(-1.3, 1.1, 3.1, 'Camelos elétricos', 'Balançavam por motor para "exercitar o fígado". O instrutor T. W. McCawley recebia os passageiros de flanela branca.')
    K.portal('staircase', 0, 0, Z - .45, .9, 'Grande Escadaria · Convés dos Botes', spawn=(-6.9, 2.9, 3.4, 1.6))


def turkish(K):
    """Sala de repouso do Banho Turco, Convés F: mourisca, azulejo verde-azulado, teca e lanternas."""
    X, Z, H = 4.9, 3.0, 2.7
    K.expo = 1.35
    floor_plain(K, 'tile_floor', X, Z)
    lat = lambda x, y, w, h: (K.panel('teak', x, y, w, h, [(0, .02), (0, .06), (.04, .07), (.05, .04)], fillmat='shade_cream'), trellis(K, 'gold', x + .04, y + .04, w - .08, h - .08, .1, .045, .007))
    for i, L in ((0, 2 * X), (1, 2 * Z), (2, 2 * X), (3, 2 * Z)):
        op = opening(L / 2, 1.0) if i in (1,) else None
        with side(K, i, X, Z):
            for a, b, y0, y1 in ([(0, op[0], 0, H), (op[1], L, 0, H), (op[0], op[1], 2.12, H)] if op else [(0, L, 0, H)]):
                K.quad('tile_turk', (a, y0, 0), (b, y0, 0), (b, y1, 0), (a, y1, 0)); K.colbox((a + b) / 2, H / 2, -.08, b - a, H, .16)
            K.box('teak', L / 2, .1, .02, L, .2, .05, .01) if not op else None
            for y, h in ((.95, .07), (2.2, .1)):
                if op:
                    K.box('teak', op[0] / 2, y, .03, op[0], h, .06, .01); K.box('teak', (op[1] + L) / 2, y, .03, L - op[1], h, .06, .01)
                else:
                    K.box('teak', L / 2, y, .03, L, h, .06, .01)
            for q in range(int(L / .18)):
                x = (q + .5) * .18
                if not op or not op[0] - .1 < x < op[1] + .1:
                    K.framed('gold', K.arch(.13, .2, 8), [(0, .0), (0, .012), (.02, .015)], x, 2.3, .005, fillmat='turk_red')
            if i in (0, 2):
                for x in (1.4, 3.8, 6.0, 8.4):
                    lat(x - .4, 1.15, .8, .85); K.lamp(x, 1.6, .4, 9, 'ffd9a8', .2)
            if op:
                door(K, 'teak', L / 2, 1.0, 2.1)
                a = np.linspace(0, PI, 25)
                K.grid('gold', [[(L / 2 + math.cos(t) * .62 * math.cos(p), 2.15 + math.sin(t) * .5 * math.cos(p) + .0, .02 + .3 * math.sin(p) * math.sin(t)) for p in np.linspace(0, PI / 2, 8)] for t in a])
    K.quad('turk_red', (-X, H + .18, -Z), (X, H + .18, -Z), (X, H + .18, Z), (-X, H + .18, Z))
    for j in range(8):
        x = -X + j * 2 * X / 7
        K.box('teak', x, H + .04, 0, .14, .28, 2 * Z, .015); K.box('gold', x, H - .11, 0, .1, .012, 2 * Z)
        for z in np.arange(-Z + .2, Z, .4):
            K.sphere('gold', x, H - .115, z, .025, 8, 5, sy=.6)
    for z in (-Z, -1, 1, Z):
        K.box('teak', 0, H + .06, z, 2 * X, .22, .12, .012)
    for j in range(7):
        for z in (-2, 0, 2):
            x = -X + (j + .5) * 2 * X / 7
            K.tube('gold', [(x + math.cos(a) * .32, H + .17, z + math.sin(a) * .32) for a in np.linspace(0, TAU, 17)[:-1]], .014, 5, close=True)
            for q in range(8):
                a = TAU * q / 8
                K.rod('gold', (x + math.cos(a) * .1, H + .17, z + math.sin(a) * .1), (x + math.cos(a + .39) * .32, H + .17, z + math.sin(a + .39) * .32), .01, 4)
    for x in (-2.8, 0, 2.8):
        for z in (-1, 1):
            K.lathe('teak', [(.2, 0), (.2, .16), (.15, .2), (.13, .26), (.115, .3), (.115, 2.1), (.14, 2.16), (.16, 2.22), (.13, 2.26), (.22, 2.5), (.24, 2.7)], 8, x, 0, z); K.colbox(x, 1.2, z, .3, 2.4, .3)
            K.lathe('gold', [(.118, 1.0), (.125, 1.02), (.125, 1.06), (.118, 1.08)], 16, x, 0, z); K.lathe('gold', [(.17, 2.2), (.18, 2.22), (.17, 2.25)], 16, x, 0, z)
    K.proto('lantern', turk_lantern)
    for x in (-3.9, -1.4, 1.4, 3.9):
        for z in (-1.9, 0, 1.9):
            if (x < 0) == (z != 0) or z == 0:
                K.put('lantern', T(x, H - .05, z)); K.lamp(x, H - .75, z, 26, 'ffd6a0', .1)
    K.proto('chaise', chaise, (.75, .5, 1.9)); K.proto('dtable', damascus, (.45, .6, .45)); K.proto('deckchair', lambda k: F.deckchair(k), (.7, .5, 1.6))
    for x in (-4.0, -2.1, 2.1, 4.0):
        K.put('chaise', T(x, 0, -Z + 1.05)); K.put('dtable', T(x + .75, 0, -Z + .5))
    for x in (-3.4, -1.4, 1.4, 3.4):
        K.put('deckchair', T(x, 0, Z - 1.15), R('y', PI)); K.put('dtable', T(x + .75, 0, Z - .5))
    with side(K, 3, X, Z), K.at(T(Z, 0, 0)):                                    # bebedouro de mármore
        K.box('marble', 0, .5, .2, .7, 1.0, .4, .03, col=True); K.lathe('marble', [(.05, 1.0), (.2, 1.05), (.26, 1.14), (.24, 1.14), (.16, 1.07), (0, 1.06)], 28, 0, 0, .25); K.framed('gold', K.arch(.6, 1.0, 16), [(-.06, 0), (-.05, .04), (0, .05), (0, .02)], 0, 1.05, 0, fillmat='marble')
        K.tube('gold', [(0, 1.5, .02), (0, 1.52, .16), (0, 1.42, .2)], .014, 8)
    K.spawn = (3.9, 0, 0, -PI / 2)
    K.note(0, 1.2, -2.6, 'Sala de repouso', 'O ambiente mais bem preservado do naufrágio: em 2005 os robôs filmaram azulejos, teca e lanternas ainda no lugar.')
    K.portal('reception', X - .45, 0, 0, .8, 'Elevador · Convés D', spawn=(-5.6, 0, 5.0, PI)); K.portal('pool', -X + .9, 0, 2.2, .7, 'Corredor · Piscina')


def turk_lantern(K):
    K.tube('gold', [(0, .15, 0), (0, -.42, 0)], .006, 5)
    K.lathe('gold', [(.004, -.4), (.05, -.44), (.1, -.52), (.115, -.55)], 12); K.lathe('shade_cream', [(.108, -.55), (.13, -.66), (.1, -.8), (.03, -.88)], 12); K.lathe('gold', [(.035, -.87), (.02, -.9), (.03, -.93), (.002, -.98)], 10)
    for i in range(12):
        a = TAU * i / 12
        K.tube('gold', [(math.cos(a) * r, y, math.sin(a) * r) for r, y in ((.112, -.55), (.134, -.66), (.103, -.8), (.032, -.88))], .005, 4)
    for r, y in ((.134, -.66), (.12, -.74)):
        K.tube('gold', [(math.cos(a) * r, y, math.sin(a) * r) for a in np.linspace(0, TAU, 25)[:-1]], .006, 4, close=True)


def chaise(K):
    for x in (-.3, .3):
        for z in (-.8, .8):
            F.leg(K, 'teak', x, z, .24, .03)
    K.box('teak', 0, .28, 0, .72, .08, 1.86, .015); F.cushion(K, 'curtain_red', 0, .31, .1, .68, .16, 1.6); F.cushion(K, 'curtain_green', 0, .42, -.62, .56, .2, .34)
    with K.at(T(0, .5, -.88), R('x', -.35)):
        K.box('teak', 0, .1, 0, .72, .5, .05, .02); F.cushion(K, 'curtain_red', 0, 0, .06, .6, .36, .08)


def damascus(K):
    """Mesinha damascena oitavada com arcos e embutidos."""
    n = 8
    for i in range(n):
        a = TAU * (i + .5) / n
        with K.at(R('y', a), T(0, 0, .2)):
            w = .166
            K.framed('teak', lambda q: [(p[0], p[1]) for p in K.arch(w - .05, .36, 8)(q)], [(-.005, .0), (0, .012), (.012, .01), (.012, 0)], 0, .02, .0, fillmat='night')
            for s in (-1, 1):
                K.box('teak', s * (w / 2 - .012), .27, 0, .024, .54, .02)
            K.box('teak', 0, .46, 0, w, .17, .02)
            for q in range(5):
                K.box('porcelain', -.055 + q * .0275, .46, .011, .013, .05, .003)
    K.lathe('teak', [(0, .54), (.25, .54), (.26, .555), (.25, .575), (0, .575)], 8); K.lathe('gold', [(.2, .5765), (.21, .578), (.22, .5765)], 24)
    K.lathe('brass', [(.02, .58), (.045, .59), (.06, .62), (.03, .66), (.025, .7), (.03, .71)], 16)


def pool(K):
    """Piscina aquecida, Convés F: tanque de 9,1 x 4,3 m revestido de azulejo, costado com cavernas à mostra, vaus de aço e cabines."""
    X, Z, H = 4.4, 6.4, 3.0; PL = 'plates_white'
    K.expo = 1.0
    px0, px1, pz, D = -2.7, 1.6, 4.55, 1.75
    for a, b, c, d in ((-X, px0, -Z, Z), (px1, X, -Z, Z), (px0, px1, -Z, -pz), (px0, px1, pz, Z)):
        K.quad('tile_floor', (a, 0, d), (b, 0, d), (b, 0, c), (a, 0, c)); K.colbox((a + b) / 2, -.1, (c + d) / 2, b - a, .2, d - c)
    for p, q in (((px0, -pz), (px0, pz)), ((px0, pz), (px1, pz)), ((px1, pz), (px1, -pz)), ((px1, -pz), (px0, -pz))):
        K.quad('tile_pool', (q[0], -D, q[1]), (p[0], -D, p[1]), (p[0], -.16, p[1]), (q[0], -.16, q[1])); K.quad('tile_band', (q[0], -.16, q[1]), (p[0], -.16, p[1]), (p[0], 0, p[1]), (q[0], 0, q[1]), [(0, 0), (0, math.dist(p, q) / .16), (1, math.dist(p, q) / .16), (1, 0)])
        c = ((p[0] + q[0]) / 2, (p[1] + q[1]) / 2); K.colbox(c[0], .5, c[1], abs(p[0] - q[0]) + .05, 1, abs(p[1] - q[1]) + .05)
    K.quad('tile_pool', (px0, -D, pz), (px1, -D, pz), (px1, -D, -pz), (px0, -D, -pz)); K.quad('water', (px0, -.30, pz), (px1, -.30, pz), (px1, -.30, -pz), (px0, -.30, -pz))
    K.sweep('marble', [(px0, 0, -pz), (px0, 0, pz), (px1, 0, pz), (px1, 0, -pz)], [(-.03, -.03), (-.045, -.02), (-.05, 0), (-.045, .03), (-.03, .048), (-.01, .055), (.24, .055), (.262, .048), (.272, .030), (.275, 0)], close=True)
    K.sweep('tile_band', [(px0 - .275, 0, -pz - .275), (px0 - .275, 0, pz + .275), (px1 + .275, 0, pz + .275), (px1 + .275, 0, -pz - .275)], [(.05, .003), (.17, .003)], close=True)
    for i, L in ((0, 2 * X), (1, 2 * Z), (2, 2 * X), (3, 2 * Z)):
        ops = [opening(L - 1.6, 1.0)] if i == 2 else [opening(8.0, .84, 2.05)] if i == 0 else []
        with side(K, i, X, Z):
            if i in (1, 3):
                W.bulkhead(K, L, H, PL, pitch=.92, web=.17, feet=False)
            else:
                W.bulkhead(K, L, H, PL, ops, pitch=1.1, web=.09, feet=False, phase=0 if i == 2 else .5)
            hd = 1.22 if i != 3 else .62                                       # barra de azulejo com roda-meio e rodapé boleado
            for a, b in ([(0, ops[0][0]), (ops[0][1], L)] if ops else [(0, L)]):
                d = .015 if i in (0, 2) else .175 if i == 3 else .03
                K.quad('tile_white', (a, .1, d), (b, .1, d), (b, hd, d), (a, hd, d)); K.quad('tile_band', (a, hd, d + .004), (b, hd, d + .004), (b, hd + .12, d + .004), (a, hd + .12, d + .004), [(0, a / .12), (0, b / .12), (1, b / .12), (1, a / .12)])
                strip(K, 'porcelain', a, b, 0, [(d + .05, 0), (d + .035, .03), (d + .012, .075), (d + .004, .10), (d, .105)]); strip(K, 'porcelain', a, b, hd + .12, [(d, 0), (d + .014, .004), (d + .02, .014), (d + .014, .026), (0, .030)])
            for o in ops:
                door(K, 'white', (o[0] + o[1]) / 2, o[1] - o[0], o[3])
            if i == 3:
                for j in range(6):
                    x = .92 + j * 2 * .914 + .45 - .46
                    W.porthole(K, x, 1.80, .15, z=.012); K.lamp(x, 1.75, .5, 14, 'e4eeff', .16)
                for y, r in ((.95, .030), (1.16, .022)):                       # água quente e fria corridas pelo costado
                    W.pipe(K, 'copper' if y < 1 else PL, [(.2, y, .235), (L - .2, y, .235)], r, 2.4, 0)
    with side(K, 1, X, Z):                                                     # cabines de troca em teca, com persiana e cortina
        n, w0, x0 = 5, 2.0, 1.2
        for j in range(n + 1):
            x = x0 + j * w0
            K.box('teak', x, 1.12, .53, .034, 2.0, 1.0, .004, col=True); K.box('teak', x, 1.06, 1.04, .08, 2.12, .08, .008)
            for s in (-1, 1):
                with K.at(T(x + s * .017, .12, .06 if s < 0 else 1.0), R('y', s * PI / 2)):
                    if (j > 0 or s > 0) and (j < n or s < 0):
                        K.panel('teak', .05, .10, .84, .72, PLAIN); K.panel('teak', .05, .92, .84, .98, PLAIN)
            K.sphere('brass', x, 2.17, 1.04, .040, 14, 9); K.lathe('brass', [(.03, 2.12), (.034, 2.125), (.016, 2.14)], 14, x, 0, 1.04)
        K.box('teak', x0 + n * w0 / 2, 2.05, 1.04, n * w0, .14, .05, .006); K.box('teak', x0 + n * w0 / 2, 2.13, 1.04, n * w0, .03, .12, .008); K.tube('brass', [(x0, 1.93, 1.0), (x0 + n * w0, 1.93, 1.0)], .011, 8)
        for j in range(n):
            x = x0 + j * w0 + w0 / 2
            curtain(K, 'curtain_red', x - .94, .16, 1.93, .92 if j % 2 else 1.7, .97, 9, .05, tie=False)
            K.box('teak', x, .46, .22, 1.92, .035, .40, .008)
            for q in range(5):
                K.box('teak', x, .442, .06 + q * .08, 1.92, .010, .055, .003)
            for q in (-.8, .8):
                K.box('teak', x + q, .22, .24, .045, .44, .34, .006)
            K.panel('teak', x - .25, 1.18, .5, .66, [(0, 0), (0, .02), (.03, .028), (.045, .010)], fillmat='mirror', z=.035)
            for q in (-.62, .62):
                K.lathe('brass', [(.022, 0), (.022, .004)], 12, x + q, 1.62, .04); K.tube('brass', [(x + q, 1.62, .04), (x + q, 1.61, .11), (x + q, 1.66, .13)], .008, 7)
            for q in range(7):
                K.box('teak', x, .018, .30 + q * .09, 1.7, .018, .055, .003)
    W.deckhead(K, 'white', X, Z, H, .92, .22, 'x', PL, .34)
    for x, r in ((-3.35, .085), (-3.10, .045), (2.35, .07)):
        W.pipe(K, 'white', [(x, H - .36, -Z), (x, H - .36, Z)], r, 2.1, 1.84, 'iron', H)
    W.pipe(K, 'brass', [(px1 + .68, H - .30, -Z), (px1 + .68, H - .30, 2.3), (px1 + .68, .95, 2.3), (px1 + .86, .95, 2.3)], .018, 0); W.valve(K, (px1 + .68, 1.30, 2.3), 'x', .018, 'brass'); W.conduit(K, [(.45, H - .235, -Z), (.45, H - .235, Z)], .012)
    for x, z in ((px1 + .55, -2.3), (px1 + .55, 2.3)):
        K.colbox(x, H / 2, z, .24, H, .24); K.lathe('white', [(.17, 0), (.17, .02), (.10, .03), (.085, .05), (.085, H - .30), (.10, H - .28), (.16, H - .26), (.16, H - .22)], 28, x, 0, z)
        for j in range(8):
            K.lathe('white', [(.013, .02), (.013, .032), (.0001, .034)], 6, x + math.cos(j * PI / 4) * .14, 0, z + math.sin(j * PI / 4) * .14)
    K.proto('gaiola', W.cage_lamp)
    for z in (-4.2, -1.4, 1.4, 4.2):
        for x in (-2.7, .2, 2.95):
            K.put('gaiola', T(x, H - .225, z + .0)); K.lamp(x, H - .50, z, 20, r=.08)
    for s in (-1, 1):                                                          # escada de cada cabeceira: corrimãos de latão e degraus de teca
        z = s * (pz - .05)
        for x in (-1.0, -.40):
            K.tube('brass', smooth([(x, .055, z + s * .32), (x, .62, z + s * .33), (x, .90, z + s * .20), (x, .88, z), (x, .55, z - s * .10), (x, 0, z - s * .12), (x, -1.45, z - s * .12)]), .019, 12); K.lathe('brass', [(.045, .055), (.045, .063), (.022, .070)], 18, x, 0, z + s * .32)
        for q in range(6):
            K.box('teak', -.7, -.14 - q * .24, z - s * .10, .58, .032, .15, .008)
    for x, z, r in ((-3.62, -5.3, .5), (-3.62, 4.6, -.3)):                      # boias e toalhas
        K.box('teak', x, .44, z, .42, .035, 1.5, .008); K.colbox(x, .25, z, .42, .5, 1.5)
        for q in (-.6, .6):
            for v in (-.15, .15):
                K.box('teak', x + v, .22, z + q, .05, .44, .05, .006)
        for q in range(3):
            K.box('linen', x, .475 + q * .05, z - .35, .30, .046, .42, .02); K.box('linen', x, .475 + q * .05, z + .2, .30, .046, .42, .02)
    with side(K, 0, X, Z):
        for x in (2.2, 5.4):                                                   # duchas de latão
            K.tube('brass', smooth([(x, 1.0, .06), (x, 2.2, .06), (x, 2.36, .16), (x, 2.36, .42), (x, 2.28, .44)]), .014, 9); K.lathe('brass', [(.012, 2.28), (.03, 2.25), (.11, 2.21), (.11, 2.195), (.0001, 2.195)], 24, x, 0, .44)
            for q in (-.12, .12):
                K.tube('brass', [(x, 1.05, .06), (x + q, 1.05, .06)], .012, 8); K.lathe('brass', [(.02, 0), (.026, .01), (.026, .024), (.0001, .028)], 12, x + q, 1.05, .08)
    K.spawn = (3.0, 0, 5.2, PI + .5)
    K.note(-.5, .6, 0, 'Piscina de água salgada', 'Uma das primeiras a bordo de um navio. Enchida com água do mar e aquecida; o ingresso custava 1 xelim.')
    K.portal('reception', -X + 1.6, 0, Z - .45, .8, 'Elevador · Convés D', spawn=(5.6, 0, 5.0, PI))
    K.portal('turkish', 3.6, 0, -Z + .5, .8, 'Corredor · Banho Turco', spawn=(-4.0, 0, 2.3, PI / 2))


def marconi(K):
    """Sala Marconi, Convés dos Botes: bancada de Phillips e Bride, transmissor de 5 kW e o detector magnético."""
    X, Z, H = 1.9, 1.7, 2.35
    K.expo = .92
    floor_plain(K, 'lino_red', X, Z)
    for i, L in ((0, 2 * X), (1, 2 * Z), (2, 2 * X), (3, 2 * Z)):
        ops = [opening(L - .8, .8, 2.0), opening(.5, .72, 2.0)] if i == 0 else []
        with side(K, i, X, Z):
            W.boards(K, L, H, 'tabuas', ops, .118, dado=.95 if i != 2 else None)
            for o in ops:
                door(K, 'white', (o[0] + o[1]) / 2, o[1] - o[0] - .01, 1.99)
    K.quad('plates_white', (-X, H, -Z), (X, H, -Z), (X, H, Z), (-X, H, Z))
    for z in (-1.35, -.55, .55, 1.35):
        W.beam(K, 'white', (-X, z), (X, z), H, .13, .14)
    W.conduit(K, [(-X + .25, H - .15, -Z), (-X + .25, H - .15, Z - .02), (-X + .25, 1.6, Z - .02)], .010); W.conduit(K, [(.9, H - .15, .5), (.9, H - .15, Z - .02), (.9, 2.08, Z - .02)], .010); W.pipe(K, 'white', [(X - .14, H - .19, -Z), (X - .14, H - .19, Z)], .040, 1.4, 1.1, 'iron', H)
    for g in (-1, 1):
        K.box('white', g * .48, H - .02, 0, .06, .05, .82, .006); K.box('white', 0, H - .02, g * .38, 1.02, .05, .06, .006)
    for g in (-.15, .15):
        K.box('white', g, H - .015, 0, .022, .022, .70, .004)
    K.quad('daylight', (-.45, H - .01, -.35), (.45, H - .01, -.35), (.45, H - .01, .35), (-.45, H - .01, .35)); K.lamp(0, H - .2, 0, 16, 'e6eeff', .3)
    with side(K, 2, X, Z):                                                     # bancada
        K.box('mahogany', 1.7, .74, .36, 3.3, .05, .7, .01, col=True); K.box('green_baize', 1.55, .768, .42, 1.6, .006, .5)
        for x in (.12, 1.1, 2.3, 3.28):
            K.box('mahogany', x, .36, .36, .06, .72, .6, .008)
        for x in (.55, 2.8):
            for q in range(3):
                K.box('mahogany', x, .15 + q * .22, .66, .7, .2, .04, .008); K.sphere('brass', x, .15 + q * .22, .69, .016, 8, 6)
        # manipulador, fones, sintonizador múltiplo, detector magnético
        K.box('bakelite', 1.75, .785, .5, .12, .02, .2, .004); K.rod('brass', (1.75, .82, .42), (1.75, .82, .58), .007, 8); K.lathe('bakelite', [(.006, 0), (.022, .012), (.02, .02), (0, .024)], 14, 1.75, .825, .58); K.sphere('brass', 1.75, .81, .47, .014, 8, 6)
        K.tube('steel', [(1.2 + math.cos(a) * .09, .78 + .01, .5 + math.sin(a) * .09) for a in np.linspace(.2, PI - .2, 12)], .005, 5)
        for s in (-1, 1):
            K.lathe('bakelite', [(.036, 0), (.036, .02), (.015, .026), (0, .026)], 18, 1.2 + s * .09, .772, .5)
        K.box('mahogany', 1.25, .92, .14, .5, .3, .22, .01)
        for q in range(3):
            K.lathe('bakelite', [(.055, 0), (.055, .02), (.02, .03), (.02, .05), (0, .05)], 20, 1.09 + q * .16, 1.075, .14); K.sphere('brass', 1.09 + q * .16, .86, .26, .014, 8, 6)
        K.box('mahogany', 1.85, .9, .14, .42, .26, .2, .01)
        for s in (-1, 1):
            with K.at(T(1.85 + s * .13, .93, .245), R('x', PI / 2)):
                K.lathe('bakelite', [(.075, 0), (.078, .012), (.07, .02), (.02, .02), (.02, .03), (0, .03)], 24)
        K.tube('copper', [(1.72, 1.0, .27), (1.98, 1.0, .27)], .003, 4)
        for q in range(4):                                                     # resistências, bobina de indução e isoladores
            with K.at(T(2.5 + q * .2, .765, .2)):
                K.lathe('porcelain', [(.05, 0), (.05, .02), (.03, .03), (.045, .05), (.03, .07), (.045, .09), (.03, .11), (.045, .13), (.02, .16)], 18); K.sphere('brass', 0, .19, 0, .032, 12, 8)
        K.tube('copper', [(2.5 + .6 * t + .0, 1.42 + math.sin(t * TAU * 16) * .09, .16 + math.cos(t * TAU * 16) * .09) for t in np.linspace(0, 1, 260)], .008, 5)
        for q in (-1, 1):
            K.box('mahogany', 2.8 + q * .33, 1.42, .14, .025, .28, .24, .006)
        K.box('marble', 2.85, 1.85, .03, .7, .42, .04, .008)                   # quadro elétrico
        for q in range(3):
            with K.at(T(2.62 + q * .23, 1.92, .055), R('x', PI / 2)):
                K.lathe('brass', [(.075, 0), (.08, .02), (.07, .03), (.066, .022)], 24); K.lathe('porcelain', [(.066, .02), (0, .02)], 24)
            K.box('copper', 2.62 + q * .23, 1.74, .08, .02, .1, .03, .003); K.cyl('bakelite', 2.62 + q * .23, 1.78, .1, .011, .05, 8)
        for x in (1.3, 1.8):                                                   # dois relógios: hora do navio e Nova York
            with K.at(T(x, 1.75, .03), R('x', PI / 2)):
                K.lathe('brass', [(.12, 0), (.13, .02), (.12, .04), (.11, .035)], 32)
            K.poly('clock', [(x + math.cos(a) * .11, 1.75 + math.sin(a) * .11, .055) for a in np.linspace(0, TAU, 33)[:-1]], [(.5 + math.cos(a) * .5, .5 + math.sin(a) * .5) for a in np.linspace(0, TAU, 33)[:-1]])
        g = random.Random(3)
        for q in range(9):
            with K.at(T(.5 + g.random() * .5, .772 + q * .002, .35 + g.random() * .2), R('y', g.uniform(-.5, .5))):
                K.box('paper', 0, 0, 0, .16, .0015, .21)
        for q in range(3):
            K.rod('rubber', (2.5 + q * .2, .95, .2), (2.6 + q * .1, 1.32, .16), .005, 5); K.rod('rubber', (1.25 + q * .3, 1.08, .06), (1.3 + q * .3, H, .03), .006, 5)
        with K.at(T(.6, .77, .2)):
            F.lamp_table(K, 'shade_cream', .4); K.lamp(0, .55, .1, 6, 'ffcf90', .06)
        K.tube('brass', [(.3, H - .02, .06), (.3, 1.2, .06), (.3, 1.1, .16)], .035, 12)   # tubo pneumático dos telegramas
    K.proto('chair', lambda k: F.dining_chair(k), (.5, .9, .5)); K.put('chair', T(.15, 0, Z - 1.15), R('y', .25))
    with side(K, 1, X, Z), K.at(T(1.0, 0, .2)):
        K.box('mahogany', .1, .95, 0, .9, 1.9, .36, .012, col=True)
        for q in range(4):
            K.box('mahogany', .1, .4 + q * .42, .185, .84, .02, .02); K.ph('book_encyclopedia_set_01', T(-.2, .42 + q * .42, .14), S(1.1, 1.05, .5))
    K.proto('gaiola', W.cage_lamp); K.put('gaiola', T(.9, H - .13, .5)); K.lamp(.9, H - .36, .5, 14, r=.08)
    K.spawn = (-.9, 0, -.9, .2)
    K.note(0, 1, 1.2, 'MGY', 'Indicativo do Titanic. Jack Phillips transmitiu CQD e SOS da 00:15 até cerca de 02:17. A mensagem do Mesaba sobre gelo, recebida às 21:40, não chegou à ponte.')
    K.portal('staircase', X - .8, 0, -Z + .35, .55, 'Grande Escadaria · Convés dos Botes', spawn=(-5.8, 2.9, 3.6, PI)); K.portal('bridge', -X + .5, 0, -Z + .5, .5, 'Alojamento dos oficiais · Ponte')


def bridge(K):
    """Ponte de comando e casa do leme: telégrafos, timão, bitácula e janelas de vante."""
    X, Z, H = 5.2, 2.6, 2.4
    K.expo = .82
    K.world, K.wstr = (.55, .7, .9), .8
    floor_plain(K, 'planks', X, Z)
    with side(K, 2, X, Z):                                                     # frente com nove janelas
        L = 2 * X
        K.colbox(X, 1.2, -.05, L, 2.4, .1)
        K.quad('white', (0, 0, 0), (L, 0, 0), (L, 1.05, 0), (0, 1.05, 0)); K.quad('white', (0, 1.95, 0), (L, 1.95, 0), (L, H, 0), (0, H, 0))
        n = 9
        w = L / n
        for j in range(n):
            K.panel('white', j * w + .1, .12, w - .2, .8, FIELD)
            K.quad('sea_view', (j * w + .08, 1.05, -.1), ((j + 1) * w - .08, 1.05, -.1), ((j + 1) * w - .08, 1.95, -.1), (j * w + .08, 1.95, -.1), [(j / n, .15), ((j + 1) / n, .15), ((j + 1) / n, .95), (j / n, .95)])
            K.panel('teak', j * w + .05, 1.02, w - .1, .96, [(0, 0), (0, .03), (.02, .04), (.05, .03), (.06, -.05)], fill=False)
        for j in range(n + 1):
            K.box('white', j * w, 1.5, -.03, .1, .95, .1, .01)
        K.box('teak', X, 1.02, .08, L, .04, .16, .012)
    for i in (1, 3):                                                           # asas abertas para o convés
        with side(K, i, X, Z):
            W.boards(K, 2 * Z, H, 'tabuas', [opening(Z, .9, 2.0)], .118, dado=1.02)
            door_glazed(K, Z, .9, 2.0, 1, 'daylight', 'teak'); K.lamp(Z, 1.6, .5, 20, 'e6efff', .3)
    with side(K, 0, X, Z):
        W.boards(K, 2 * X, H, 'tabuas', [opening(X - 3.4, .8, 2.0), opening(X + 3.4, .8, 2.0)], .118, dado=1.02)
        for s in (-1, 1):
            door(K, 'teak', X + s * 3.4, .8, 1.98)
        for x in (X - 1.5, X, X + 1.5):
            with K.at(T(0, 0, .02)):
                window(K, x, 1.0, .9, .9, 'teak', 'shade_cream', 2, 1)
        with K.at(T(X + .75, 1.75, .05), R('x', PI / 2)):
            K.lathe('brass', [(.15, 0), (.16, .03), (.15, .05), (.14, .045)], 32)
        K.poly('clock', [(X + .75 + math.cos(a) * .14, 1.75 + math.sin(a) * .14, .1) for a in np.linspace(0, TAU, 33)[:-1]], [(.5 + math.cos(a) * .5, .5 + math.sin(a) * .5) for a in np.linspace(0, TAU, 33)[:-1]])
        for q in range(4):                                                     # telefones de alto-falante
            K.box('mahogany', X - 2.55 + q * .3, 1.45, .06, .22, .34, .1, .01); K.sphere('brass', X - 2.55 + q * .3, 1.5, .12, .045, 14, 8)
    W.deckhead(K, 'white', X, Z, H, .95, .15, 'z', 'plates_white', .16)
    W.conduit(K, [(-X, H - .17, -.02), (X, H - .17, -.02)], .010); W.pipe(K, 'brass', [(-X, H - .20, Z - .42), (X, H - .20, Z - .42)], .016, 0, 1.3, 'iron', H)
    K.proto('gaiola', W.cage_lamp)
    for x in (-3.3, 0, 3.3):
        K.put('gaiola', T(x, H - .16, .06)); K.lamp(x, H - .42, .06, 12, r=.08)
    K.lamp(0, 1.6, Z - .5, 60, 'e6efff', .6)
    K.proto('telegraph', lambda k: F.telegraph(k), (.45, 1.3, .45))
    for x in (-3.9, -2.5, -1.2, 2.5, 3.9):
        K.put('telegraph', T(x, 0, .95), R('y', PI))
    with K.at(T(.6, 0, .55), R('y', PI)):                                       # timão com telemotor
        K.lathe('brass', [(.24, 0), (.24, .03), (.15, .08), (.12, .3), (.1, .7), (.14, .95), (.15, 1.02), (0, 1.1)], 28); K.colbox(0, .7, .1, .9, 1.4, .6)
        with K.at(T(0, 1.02, .22), R('x', PI / 2)):
            K.lathe('teak', [(.36, -.02), (.42, -.028), (.44, 0), (.42, .028), (.36, .02), (.36, -.02)], 48); K.lathe('brass', [(.0, .06), (.07, .05), (.09, 0), (.07, -.05), (.03, -.2)], 24); K.lathe('brass', [(.385, .027), (.4, .031), (.415, .027)], 48)
            for i in range(10):
                a = TAU * i / 10
                c, s = math.cos(a), math.sin(a)
                K.tube('teak', [(c * r, 0, s * r) for r in (.07, .15, .25, .34, .46, .5, .56, .6)], .016, 9, rs=[.018, .014, .021, .014, .015, .022, .018, .006])
    with K.at(T(-.35, 0, .75)):                                                 # bitácula
        K.lathe('teak', [(.24, 0), (.25, .05), (.17, .1), (.15, .5), (.17, .85), (.2, .92)], 24, flute=8, fdepth=.08); K.lathe('brass', [(.2, .92), (.22, .95), (.2, 1.0), (.19, 1.12), (.12, 1.26), (.04, 1.32), (.05, 1.36), (0, 1.4)], 28)
        for s in (-1, 1):
            K.sphere('iron', s * .29, 1.02, 0, .085, 18, 12); K.rod('brass', (s * .18, 1.0, 0), (s * .24, 1.01, 0), .02, 10)
        K.colbox(0, .7, 0, .5, 1.4, .5)
    K.spawn = (0, 0, -1.7, 0)
    K.note(.6, 1, .5, '"Hard a-starboard"', 'Às 23:40 o quartel-mestre Robert Hichens girou este timão por ordem do primeiro oficial William Murdoch. O iceberg estava a poucas centenas de metros.')
    K.portal('staircase', 3.4, 0, -Z + .4, .7, 'Alojamento · Grande Escadaria', spawn=(5.8, 2.9, 3.6, PI)); K.portal('marconi', -3.4, 0, -Z + .4, .7, 'Corredor · Sala Marconi', spawn=(-.6, 0, -.8, .3)); K.portal('deck', X - .4, 0, 0, .7, 'Asa da ponte · Convés dos Botes')


def boiler(K):
    """Sala de Caldeiras 6: caldeiras escocesas de 4,8 m, três fornalhas por frente, carvão, tubulação de vapor e antepara estanque."""
    X, Z, H = 9.6, 7.0, 6.6; M = 'steel_dark'
    K.expo = 2.2
    K.quad('tread', (-X, 0, Z), (X, 0, Z), (X, 0, -Z), (-X, 0, -Z)); K.colbox(0, -.1, 0, 2 * X, .2, 2 * Z)
    R0 = 2.4
    for x in np.arange(-X + 1.2, X, 1.2):                                      # chapas do piso, com parafusos e uma fresta fina entre elas
        K.quad('night', (x - .004, .0015, 1.9), (x + .004, .0015, 1.9), (x + .004, .0015, -1.9), (x - .004, .0015, -1.9))
    for i, L in ((0, 2 * X), (1, 2 * Z), (2, 2 * X), (3, 2 * Z)):
        with side(K, i, X, Z):
            W.bulkhead(K, L, H, M, [opening(X, .92, 1.92)] if i == 2 else [], 1.2, .20, phase=.5 if i != 2 else 0)
            for y in (2.6, 4.9):                                               # escoas horizontais rebitadas
                W.angle(K, M, 0, L, y, .11, .12)
    with side(K, 2, X, Z):                                                      # porta estanque: moldura, guias, volante e sinal
        D.place(K, 'estanque', X, 0, .92, 1.92)
        for s in (-1, 1):
            K.box('iron', X + s * .60, 1.45, .10, .13, 2.9, .12, .01); W.rivets(K, 'iron', (X + s * .60, .1, .16), (X + s * .60, 2.85, .16), .13, .014)
        K.box('iron', X, 2.32, .10, 1.33, .34, .14, .012); W.rivets(K, 'iron', (X - .55, 2.32, .17), (X + .55, 2.32, .17), .13, .014)
        K.box('iron', X, 2.86, .14, .56, .36, .24, .02); K.rod('steel', (X, 3.0, .14), (X, H - .3, .14), .022, 10); W.valve(K, (X + .36, 2.86, .20), 'x', .045)
        K.proto('gaiola', W.cage_lamp); K.box('red_paint', X - .60, 3.35, .05, .24, .24, .10, .02)
        with K.at(T(X - .60, 3.35, .10), R('x', PI / 2)):
            K.lathe('brass', [(.085, 0), (.085, .02), (.072, .028)], 24); K.lathe('ember', [(.070, .02), (.062, .07), (.036, .10), (.0001, .108)], 20)
        K.lamp(X - .60, 3.35, .45, 12, 'ff5a38', .06)
        for x in (X - 1.5, X + 1.5):                                           # porta da carvoeira e montes que vazam dela
            K.box('iron', x, .55, .05, .86, 1.02, .08, .01); W.rivets(K, 'iron', (x - .36, 1.0, .09), (x + .36, 1.0, .09), .09, .012); K.rod('steel', (x - .3, .85, .14), (x + .3, .85, .14), .016, 8)
        K.box('iron', X + 2.35, 1.72, .10, .34, .46, .16, .015); W.gauge(K, X + 2.35, 1.80, .18, .12); K.box('brass', X + 2.35, 1.56, .185, .24, .05, .01, .003)       # indicador Kilroy de alimentação
    K.quad(M, (-X, H, -Z), (X, H, -Z), (X, H, Z), (-X, H, Z))
    for j in range(11):
        W.beam(K, M, (-X, -Z + .64 + j * 1.27), (X, -Z + .64 + j * 1.27), H, .34, .5)
    for x in (-3.0, 3.0):
        K.box(M, x, H - .43, 0, .22, .20, 2 * Z, .01, faces='xXyzZ'); K.lathe(M, [(.20, 0), (.20, .03), (.115, .05), (.115, H - .55), (.20, H - .53)], 22, x, 0, 6.1); K.colbox(x, 1.5, 6.1, .3, 3, .3)
    # caldeiras: três por face, eixo z, dos dois lados do corredor de fogo
    for sz in (-1, 1):
        for x in (-5.6, 0, 5.6) if sz < 0 else (-5.6, 5.6):
            with K.at(T(x, R0 + .55, sz * 3.1), R('y', 0 if sz < 0 else PI)):
                boiler_front(K, R0)
            K.colbox(x, 2, sz * 4.9, 4.7, 5, 3.5)
            K.lamp(x, 1.25, sz * 1.75, 150, 'ff9a4c', .5)
            for s in (-1, 1):                                                  # berço da caldeira
                K.box(M, x + s * 1.5, .42, sz * 3.35, .10, .84, .5, .01); K.box(M, x, .30, sz * 3.18, 3.6, .60, .05, .006)
            W.pipe(K, 'white', [(x - .55, R0 + 2.35, sz * 3.6), (x - .55, H - .92, sz * 3.6), (x - .55, H - .92, sz * 1.2)], .115, 1.3)
            W.valve(K, (x - .55, H - 1.25, sz * 3.6), 'x', .10, 'iron')
    g = random.Random(6)
    heaps = [(-2.8, -4.4, 1.5), (2.8, -4.4, 1.5), (-2.8, 4.9, 1.2), (2.9, 5.0, 1.1), (-8.8, 0, .8), (8.8, .3, .8), (-3.2, -1.3, .60), (3.4, 1.4, .55)]
    for (x, z, r) in heaps:                                                     # carvão: monte cheio por baixo e blocos irregulares em cima
        n = 26; rr = [[(x + math.cos(TAU * i / n) * q * (1 + .1 * math.sin(i * 2.3 + x)), max(0, (r - q)) * .66 + .03 * math.sin(i * 5 + q * 30) * (q < r), z + math.sin(TAU * i / n) * q * (1 + .1 * math.sin(i * 1.7 + z))) for i in range(n)] for q in np.linspace(r * 1.05, .02, 8)]
        K.rings('coal', rr)
        for q in range(int(620 * r)):
            a, d = g.random() * TAU, math.sqrt(g.random()) * r * 1.08; y = max(0, (r - d) * .66); s = (.022 + g.random() ** 3 * .075)
            with K.at(T(x + math.cos(a) * d, y + s * .2, z + math.sin(a) * d), R('y', g.random() * 6), R('x', g.random() * 6)):
                v = np.array([(i, j, k) for i in (-1, 1) for j in (-1, 1) for k in (-1, 1)], float) * s * np.array([1, .7, .85]); v += np.array([[g.uniform(-.35, .35) * s for _ in range(3)] for _ in range(8)])
                K.raw('coal', v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)])
        if r > 1:
            K.colbox(x, .4, z, r * 1.2, .8, r * 1.2)
    K.proto('shovel', shovel); K.proto('barrow', barrow, (.8, .7, 1.4))
    for x, z, a in ((-2.2, .6, .4), (2.0, -.8, 2.2), (6.8, .7, 1.1)):
        K.put('shovel', T(x, .04, z), R('y', a))
    K.put('barrow', T(-1.2, 0, .3), R('y', 1.2)); K.put('barrow', T(3.6, 0, .1), R('y', -1.0))
    for x, a in ((-7.9, .2), (1.75, -.3), (7.4, .1)):                           # ferros do foguista encostados
        for q, w in ((0, .012), (.12, .010)):
            K.rod('iron', (x + q, .02, 2.1 if x != 1.75 else 6.35), (x + q + a, 2.6, 2.9 if x != 1.75 else 6.80), w, 7)
    for x in (-8, 8):                                                           # escada de fuga
        W.ladder(K, x, -Z + .42, 0, H - .1, .42)
    for z, r, m in ((-1.25, .21, 'white'), (1.25, .21, 'white'), (0, .12, 'white'), (.42, .055, 'copper'), (-.42, .045, 'iron')):
        W.pipe(K, m, [(-X, H - .92 if r > .2 else H - .78, z), (X, H - .92 if r > .2 else H - .78, z)], r, 2.4, 3.2, 'iron', H - .36)
    W.conduit(K, [(-X, H - .40, .75), (X, H - .40, .75)], .013, 'iron')
    K.proto('prato', W.shade_lamp)
    for x in (-7, -2.8, 2.8, 7):
        K.rod('iron', (x, H - 1.32, .75), (x, H - .40, .75), .009, 6); K.put('prato', T(x, H - 1.30, .75)); K.lamp(x, H - 1.78, .75, 620, 'ffe0b4', .08)
    K.spawn = (0, 0, 5.2, PI)
    K.note(-5.6, 1.4, -2.6, 'Fornalhas', '159 fornalhas em 29 caldeiras queimavam cerca de 600 toneladas de carvão por dia. Foguistas trabalhavam em turnos de quatro horas.')
    K.note(0, 1.6, 6.2, 'Porta estanque', 'Fechada da ponte por interruptor elétrico logo após a colisão. A Sala 6 inundou em minutos.')
    K.portal('dining', 8, 0, -Z + .9, .8, 'Escada de fuga · Convés D', spawn=(7, 0, -10.2, 0)); K.portal('engine', 0, 0, Z - .6, .9, 'Porta estanque · Praça de Máquinas', spawn=(0, 0, 9.7, PI))


def boiler_front(K, r):
    """Frente de caldeira escocesa: costado rebitado em três fiadas, estais, três fornalhas de tubo ondulado, caixas de fumaça, nível e manômetros."""
    M = 'steel_dark'; n = 72
    ring = lambda q, z: [(math.cos(TAU * i / n) * q, math.sin(TAU * i / n) * q, z) for i in range(n)]
    K.rings(M, [ring(r, -3.3), ring(r, -1.70), ring(r + .022, -1.70), ring(r + .022, -.30), ring(r, -.30), ring(r, -.10), ring(r - .03, -.03), ring(r - .10, 0)]); K.rings(M, [ring(r - .10, 0), ring(r - .34, 0), ring(r - .34, .022)]); mouths = ((-1.32, -.95), (0, -1.5), (1.32, -.95))
    plate_holes(K, M, [(math.cos(TAU * i / n) * (r - .34), math.sin(TAU * i / n) * (r - .34)) for i in range(n)], [[(x + math.cos(TAU * i / 40) * .50, y + math.sin(TAU * i / 40) * .50) for i in range(40)] for x, y in mouths], .022)
    def row(q, z, m, s, ax=False, a0=0., a1=TAU):
        A = [a0 + (a1 - a0) * (i + .5) / m for i in range(m)]; W.studs(K, M, [(math.cos(a) * q, math.sin(a) * q, z) for a in A], [(math.cos(a), math.sin(a), 0) if ax else (0, 0, 1) for a in A], s)
    for q in (r - .16, r - .28):
        row(q, 0, 92, .022)
    for z in (-.36, -.48, -.60, -1.42, -1.54):
        row(r + .022, z, 64, .022, True, 0, PI)
    for y, xs in ((.05, (-.45, 0, .45)), (1.45, (-1.35, 1.35)), (1.95, (-.95, .95)), (-.35, (-.62, .62))):      # porcas dos estais
        for x in xs:
            with K.at(T(x, y, .022), R('x', PI / 2)):
                K.lathe(M, [(.075, 0), (.075, .012), (.045, .014), (.045, .045), (.028, .047), (.028, .070), (.0001, .072)], 6)
    A = [TAU * i / 40 for i in range(40)]; cir = lambda q, z: [(math.cos(a) * q, math.sin(a) * q, z) for a in A]
    for j, (x, y) in enumerate(mouths):
        with K.at(T(x, y, .022)):
            K.rings('iron', [cir(q, z) for q, z in ((.66, 0), (.66, .05), (.62, .07), (.62, .11), (.57, .14), (.52, .11), (.505, .04), (.49, -.06), (.505, -.14), (.49, -.24), (.505, -.34), (.49, -.44))]); K.poly('fire', [(math.cos(a) * .5, math.sin(a) * .5, -.42) for a in A])
            for q in range(54):                                                 # leito de brasas sobre a grelha
                K.sphere('ember' if q % 4 else 'coal', -.40 + (q % 9) * .10 + .02 * math.sin(q * 7.7), -.19 + .035 * math.sin(q * 3.1), -.38 + .062 * (q // 9), .058, 6, 4, sy=.7)
            for q in range(9):
                K.box('iron', -.40 + q * .10, -.24, 0, .035, .05, .24, .006)
            K.box('iron', 0, -.285, .10, .98, .05, .10, .01); K.box('iron', 0, .30, .115, .74, .06, .06, .01)
            K.grid('iron', [[(px, -.30 - .24 * t, .13 + .05 * math.sin(t * PI) + .10 * t) for t in np.linspace(0, 1, 6)] for px in np.linspace(-.40, .40, 9)], flip=True); K.rod('steel', (-.16, -.44, .24), (.16, -.44, .24), .012, 7)      # porta do cinzeiro
            op = -1.35 if j != 1 else -.35                                       # porta da fornalha, com respiros e trinco
            with K.at(T(-.40, .04, .15), R('y', op)):
                K.framed('iron', K.arch(.76, .44, 12), [(0, 0), (0, .045), (.02, .055), (.07, .050), (.085, .040)], .39, -.21, 0); K.poly('iron', [(p[0] + .39, p[1] - .21, 0) for p in K.arch(.76, .44, 12)(0)][::-1])
                for q in range(5):
                    K.box('night', .19 + q * .10, .09, .0415, .045, .012, .002, 0, faces='Z')
                K.rod('steel', (.10, -.09, .075), (.68, -.09, .075), .013, 7); K.box('steel', .70, -.09, .06, .05, .09, .05, .008)
                for v in (-.12, .10):
                    K.box('iron', .02, v, .05, .18, .05, .025, .006)
            for q in range(18):
                a = TAU * q / 18; W.studs(K, M, [(math.cos(a) * .72, math.sin(a) * .72, 0)], [(0, 0, 1)], .024)
    for x in (-.86, .86):                                                       # caixas de fumaça com portas, dobradiças e grampos
        with K.at(T(x, .75, .022)):
            K.panel('iron', -.76, -.52, 1.52, 1.10, [(0, 0), (0, .15), (.015, .165), (.05, .165), (.058, .150), (.075, .150), (.083, .165), (.12, .175)]); W.rivets(K, 'iron', (-.64, .50, .175), (.64, .50, .175), .10, .012); W.rivets(K, 'iron', (-.64, -.44, .175), (.64, -.44, .175), .10, .012)
            for v in (-.24, .28):
                K.box('iron', 0, v, .185, 1.30, .07, .022, .006)
            K.rod('steel', (-.02, -.36, .20), (-.02, .40, .20), .014, 8); K.box('steel', .10, .02, .205, .26, .035, .025, .006)
            for q in (-.66, .66):
                for v in (-.24, .28):
                    K.lathe('iron', [(.026, v - .05), (.026, v + .05)], 10, q, 0, .185)
    for x in (-.35, .35):
        W.gauge(K, x, 1.72, .022, .14); K.tube('copper', smooth([(x, 1.58, .05), (x, 1.48, .07), (x + .05, 1.42, .06), (x, 1.36, .04)]), .010, 7)
    for x in (-.075, .075):                                                     # nível d'água com torneiras
        K.cyl('glass', x, 1.12, .11, .012, .34, 12)
        for v in (1.10, 1.47):
            K.box('brass', x, v, .075, .045, .05, .11, .008); K.rod('brass', (x + (.02 if x > 0 else -.02), v, .10), (x + (.09 if x > 0 else -.09), v, .10), .007, 7)
    for x in (-1.95, 1.95):
        W.pipe(K, 'copper', [(x, .20, 0), (x, .20, .20), (x, 1.25, .20), (x * .78, 1.62, .20), (x * .78, 1.62, 0)], .036, .5); W.valve(K, (x, .72, .20), 'x', .034, 'brass')


def plate_holes(K, mat, outer, holes, z):
    """Chapa plana com furos, frente +z."""
    from mathutils import Vector
    from mathutils.geometry import delaunay_2d_cdt
    P_ = [Vector(p) for p in outer]; E = [(i, (i + 1) % len(outer)) for i in range(len(outer))]
    for h in holes:
        b = len(P_); P_ += [Vector(p) for p in h]; E += [(b + i, b + (i + 1) % len(h)) for i in range(len(h))]
    v, _, f, *_ = delaunay_2d_cdt(P_, E, [], 1, 1e-6)
    inside = lambda c, h: sum(((a[1] > c[1]) != (b[1] > c[1])) and c[0] < (b[0] - a[0]) * (c[1] - a[1]) / (b[1] - a[1]) + a[0] for a, b in zip(h, h[1:] + h[:1])) % 2
    F_ = []
    for t in f:
        c = sum((v[i] for i in t), Vector((0, 0))) / len(t)
        if not any(inside(c, h) for h in holes):
            q = [v[i] for i in t]; a = sum(x[0] * y[1] - y[0] * x[1] for x, y in zip(q, q[1:] + q[:1])); F_.append(tuple(t) if a > 0 else tuple(t)[::-1])
    K.raw(mat, [(p[0], p[1], z) for p in v], F_, [[(v[i][0], v[i][1]) for i in t] for t in F_])


def shovel(K):
    K.rod('teak', (0, .03, -.6), (0, .06, .35), .017, 10); K.rod('teak', (-.07, .03, -.62), (.07, .03, -.62), .015, 8)
    K.grid('steel', [[(x, .02 + abs(x) ** 1.6 * .9 + .06 * max(0, (.42 - z)) * .5, z) for z in np.linspace(.34, .72, 6)] for x in np.linspace(-.14, .14, 9)], flip=True)


def barrow(K):
    q = lambda y, s: [(-.32 * s, y, -.45 * s), (.32 * s, y, -.45 * s), (.32 * s, y, .5 * s), (-.32 * s, y, .5 * s)][::-1]
    K.rings('steel', [q(.3, .7), q(.72, 1.05), q(.72, .98), q(.33, .66)], fill=True); K.poly('steel', q(.3, .7)[::-1])
    for s in (-1, 1):
        K.tube('iron', [(s * .1, .22, .75), (s * .22, .3, .3), (s * .3, .45, -.5), (s * .32, .6, -1.05)], .018, 8); K.rod('iron', (s * .25, .34, -.25), (s * .27, 0, -.35), .016, 8)
    with K.at(T(0, .2, .75), R('z', PI / 2)):
        K.lathe('iron', [(.17, -.025), (.2, -.025), (.2, .025), (.17, .025), (.17, -.025)], 28); K.lathe('iron', [(.03, -.1), (.03, .1)], 12)
        for i in range(6):
            K.rod('iron', (0, 0, 0), (math.cos(i * TAU / 6) * .18, 0, math.sin(i * TAU / 6) * .18), .01, 6)
    g = random.Random(4)
    for i in range(70):
        s = .04 + g.random() * .05
        K.sphere('coal', g.uniform(-.26, .26), .6 + g.random() * .16 * (1), g.uniform(-.36, .42), s, 5, 3)


def period_test(K):
    """Banco de provas das peças de época."""
    K.expo = 1.0; floor_plain(K, 'lino_buff', 6, 5); K.quad('white', (-6, 0, -2.2), (6, 0, -2.2), (6, 4, -2.2), (-6, 4, -2.2))
    it = [lambda k: P.wing_chair(k), lambda k: P.fauteuil(k), lambda k: P.tub(k), lambda k: P.fauteuil(k, 'tapestry_rose', 'walnut_light', 'arched', legs='fluted', gilt='gold', stretcher=True), lambda k: P.jacobean_chair(k), lambda k: P.fauteuil(k, 'tapestry', 'mahogany', 'square', bw=.46, bh=.56, legs='fluted'), lambda k: P.fauteuil(k, 'tapestry', 'mahogany', 'oval', bw=.42, bh=.48, arms=False)]
    for i, f in enumerate(it):
        with K.at(T(-3.3 + i * 1.1, 0, .6), R('y', .5)):
            f(K)
    with K.at(T(-2.6, 0, -1.0), R('y', .25)):
        P.chesterfield(K)
    with K.at(T(-.6, 0, -1.0)):
        P.table_louis(K)
    with K.at(T(.7, 0, -1.0), R('y', .4)):
        P.table_smoke(K)
    with K.at(T(1.8, 0, -1.0)):
        P.pedestal_table(K)
    with K.at(T(3.1, 0, -1.0), R('y', -.2)):
        P.writing_desk(K)
    for x, f in ((-3, P.cluster), (-1.6, P.crown_lamp), (.1, P.bowl_electrolier)):
        with K.at(T(x, 2.75, -.8)):
            f(K)
    for x, n in ((1.6, 3), (2.2, 2)):
        with K.at(T(x, 2.3, -2.18)):
            P.bracket(K, n)
    P.boiserie(K, 3.1, 1.0, 1.2, 2.8, 'oak', z=-2.19); 
    with K.at(T(4.2, 2.2, -2.18)):
        P.cartouche(K, 'gold', .6, .7, face='tapestry')
    for x, y, z, e in ((-3, 3.4, 3, 260), (3, 3.4, 3, 200), (0, 3, 1, 60)):
        K.lamp(x, y, z, e, 'fff0dc', .3)
