"""Áreas simples e de serviço: Scotland Road, salão geral da terceira classe e biblioteca da segunda."""
import math
import random
import numpy as np
from kit import *
from joinery import *
import furniture as F
import period as P
import steelwork as W
import doors as D
from ornament import smooth
from rooms import side, piano, floor_plain, door_glazed
from rooms2 import opening
from rooms3 import beam, flat_ceiling, drapes, pelmet, pilaster_at, _sash

PI = math.pi
SIGNS = ['THIRD CLASS', 'CREW ONLY', 'SECOND CLASS', 'ENGINE CASING', 'MAIL ROOM', 'E DECK', 'WATERTIGHT DOOR', 'NO SMOKING', 'GENERAL ROOM', 'TO D DECK', 'STEWARDS', 'STARTING PLATFORM', 'REGISTERED MAIL', 'NEW YORK', 'SOUTHAMPTON', 'QUEENSTOWN']


def sign(K, t, x, y, w=.46, z=.012):
    """Placa esmaltada parafusada na parede local."""
    i = SIGNS.index(t); u, v, h = i % 2 / 2, i // 2 / 8, w / 4
    K.box('white', x, y, z / 2, w, h, z, .003); K.quad('placas', (x - w / 2, y - h / 2, z + .001), (x + w / 2, y - h / 2, z + .001), (x + w / 2, y + h / 2, z + .001), (x - w / 2, y + h / 2, z + .001), [(u, .875 - v), (u + .5, .875 - v), (u + .5, 1 - v), (u, 1 - v)])


def poster(K, i, x, y, h=.78, frame='teak'):
    w = h * 2 / 3
    K.quad('cartaz', (x - w / 2, y - h / 2, .016), (x + w / 2, y - h / 2, .016), (x + w / 2, y + h / 2, .016), (x - w / 2, y + h / 2, .016), [(i / 3, 0), ((i + 1) / 3, 0), ((i + 1) / 3, 1), (i / 3, 1)]); K.panel(frame, x - w / 2 - .035, y - h / 2 - .035, w + .07, h + .07, [(0, 0), (0, .026), (.010, .032), (.030, .026), (.038, .014)], fill=False)


def extinguisher(k):
    """Extintor cônico de cobre."""
    k.lathe('copper', [(.0001, 0), (.095, .004), (.10, .02), (.075, .42), (.05, .47), (.028, .50)], 24); k.lathe('brass', [(.034, .50), (.034, .53), (.018, .54), (.018, .565), (.0001, .57)], 14); k.lathe('brass', [(.102, .015), (.106, .022), (.102, .03)], 24)


def bucket(k):
    k.lathe('red_paint', [(.0001, .004), (.085, .004), (.088, 0), (.125, .24), (.131, .245), (.125, .25), (.118, .24), (.08, .012), (.0001, .012)], 22); k.tube('iron', [(.125 * math.cos(a), .24 + .13 * math.sin(a), 0) for a in np.linspace(0, PI, 14)], .005, 5)


def scotland(K):
    """Scotland Road, Convés E: a rua de serviço que corria quase todo o navio por bombordo."""
    X, Z, H = 1.35, 12.0, 2.42; PL = 'plates_white'
    K.expo = 1.0
    K.quad('lino_worn', (-X, 0, Z), (X, 0, Z), (X, 0, -Z), (-X, 0, -Z), [(Z, -X), (Z, X), (-Z, X), (-Z, -X)]); K.colbox(0, -.1, 0, 2 * X, .2, 2 * Z)
    cab = lambda *c: [opening(x, .74, 1.98) for x in c]
    ops = {0: [opening(X, .92, 1.96)], 2: [opening(X, .92, 1.96)], 1: cab(2.3, 5.6, 8.9, 12.2, 17.6, 20.9), 3: cab(3.0, 9.4, 12.4, 16.9, 21.6)}
    kinds = {(3, 12.4): 'estanque', (3, 16.9): 'servico', (3, 3.0): 'servico'}
    for i, L in ((0, 2 * X), (1, 2 * Z), (2, 2 * X), (3, 2 * Z)):
        with side(K, i, X, Z):
            W.bulkhead(K, L, H, PL, ops[i], .96, .075, phase=0 if i in (0, 2) else .5)
            if i in (0, 2):
                D.place(K, 'estanque', X, 0, .92, 1.96)
                for s in (-1, 1):
                    K.box('iron', X + s * .60, 1.18, .05, .10, 2.3, .07, .008)
                continue
            for a, b in [(p, q) for p, q in zip([0] + [o[1] for o in ops[i]], [o[0] for o in ops[i]] + [L]) if q - p > .3]:
                strip(K, 'mahogany', a + .12, b - .12, .92, [(.085, 0), (.110, .006), (.122, .030), (.122, .062), (.108, .085), (.085, .092)]); K.colbox((a + b) / 2, 1, .03, b - a, 2, .10)
                for x in np.arange(a + .45, b - .2, .96):
                    K.box('brass', x, .965, .048, .035, .05, .095, .006)
            for o in ops[i]:
                x = (o[0] + o[1]) / 2; D.place(K, kinds.get((i, round(x, 1)), 'cabine'), x, 0, .73, 1.97)
            for x, t in (((3.95, 'CREW ONLY'), (7.25, 'STEWARDS'), (13.6, 'E DECK'), (17.6, 'SECOND CLASS')) if i == 1 else ((3.0, 'TO D DECK'), (12.4, 'ENGINE CASING'), (16.9, 'MAIL ROOM'), (19.2, 'THIRD CLASS'))):
                sign(K, t, x, 2.13 if any(abs(x - (o[0] + o[1]) / 2) < .1 for o in ops[i]) else 1.72, .44, .016)
    zb = 1.9                                                                    # antepara no meio do corredor, com a porta corrida para o lado
    for s in (-1, 1):
        K.box(PL, s * (X - .20), H / 2, zb, .40, H, .05, .004, col=True); K.box('iron', s * (X - .43), 1.03, zb, .08, 2.06, .19, .010)
        W.rivets(K, 'iron', (s * (X - .43), .1, zb + .096), (s * (X - .43), 2.0, zb + .096), .11, .011); W.rivets(K, 'iron', (s * (X - .43), .1, zb - .096), (s * (X - .43), 2.0, zb - .096), .11, .011, (0, 0, -1))
    K.box(PL, 0, H - .18, zb, 2 * X, .36, .05, .004); K.box('iron', 0, 2.08, zb, 2 * X - .78, .08, .19, .010); K.box('iron', 0, .008, zb, 2 * X - .8, .016, .20, .004)
    K.box('porta_aco', -.10, 2.225, zb + .07, 1.75, .19, .04, .006); K.box('steel', -.1, 2.33, zb + .10, 2.1, .03, .05, .005)
    with K.at(T(0, 0, zb + .025)):
        sign(K, 'WATERTIGHT DOOR', 0, 2.225, .40, .072)
    W.deckhead(K, 'white', X, Z, H, .96, .14, 'x', PL, .13)
    for x, r, m in ((-1.10, .060, 'white'), (-.95, .036, 'white'), (-.85, .024, 'copper'), (.98, .075, 'white'), (.79, .040, 'white')):
        W.pipe(K, m, [(x, H - .235, -Z), (x, H - .235, Z)], r, 2.2, 1.92, 'iron', H)
    for z in (-7.3, 5.4):
        W.valve(K, (.79, H - .235, z), 'z', .035); W.pipe(K, 'white', [(-1.10, H - .235, z + .9), (-1.10, .02, z + .9)], .045, .9)
    for x in (.50, .54, .58):
        W.conduit(K, [(x, H - .155, -Z), (x, H - .155, Z)], .009, 'steel_paint', 99)
    K.proto('gaiola', W.cage_lamp)
    for z in np.arange(-Z + 1.44, Z, 2.88):
        K.put('gaiola', T(0, H - .145, z)); K.lamp(0, H - .36, z, 17, 'ffe6c8', .07)
    K.proto('extintor', extinguisher); K.proto('balde', bucket)
    with side(K, 1, X, Z):
        for x in (10.55, 19.2):
            K.box('red_paint', x, 1.42, .13, .70, .035, .24, .005)
            for q in (-.24, .0, .24):
                K.put('balde', T(x + q, 1.44, .14))
            K.colbox(x, 1.4, .1, .7, .4, .24)
    with side(K, 3, X, Z):
        for x in (7.2, 14.4):
            K.put('extintor', T(x, .95, .17)); K.box('iron', x, .94, .10, .22, .02, .24, .004)
        K.box('teak', 19.2, 1.38, .092, .62, .42, .03, .006); K.box('green_baize', 19.2, 1.38, .109, .55, .35, .004)
        for q, (u, v) in enumerate(((-.17, .06), (.0, .04), (.17, .07), (-.12, -.10), (.1, -.09))):
            K.box('paper', 19.2 + u, 1.38 + v, .113 + q * .0005, .13, .16 if v > 0 else .11, .001)
    with K.at(T(X - .42, 0, -3.6)):                                            # carrinho de roupa suja
        K.box('teak', 0, .30, 0, .52, .03, .86, .006)
        for u in (-.22, .22):
            for v in (-.36, .36):
                with K.at(T(u, .07, v), R('z', PI / 2)):
                    K.lathe('rubber', [(.05, -.014), (.07, -.012), (.07, .012), (.05, .014)], 18); K.lathe('iron', [(.0001, -.018), (.05, -.016), (.05, .016), (.0001, .018)], 14)
                K.box('iron', u, .19, v, .03, .22, .03, .004)
        A = np.linspace(-1, 1, 17); K.grid('linen', [[(x * .25, .33 + .46 * max(0, 1 - abs(x) ** 3.2) ** .5 * max(0, 1 - abs(v) ** 3.4) ** .5 * (1 + .10 * math.sin(x * 7 + v * 4) + .06 * math.sin(v * 13)), v * .41) for v in A] for x in A], flip=True); K.colbox(0, .4, 0, .55, .8, .9)
    with K.at(T(-X + .40, 0, 8.6), R('y', PI / 2)):
        F.trunk(K); K.colbox(0, .3, 0, .95, .6, .55)
    K.spawn = (0, 0, -9.6, 0)
    K.note(0, 1.5, -4.6, 'Scotland Road', 'Apelido da tripulação, tirado de uma rua de Liverpool. Os oficiais preferiam Park Lane, endereço elegante de Londres. O corredor ia da proa à popa e servia a tripulantes e passageiros da terceira classe.')
    K.note(0, 1.5, 1.9, 'Porta na antepara', 'O corredor atravessa uma antepara de aço rebitada. A porta corre em trilho, para o lado, e fecha o vão.')
    K.portal('third', 0, 0, Z - .5, .8, 'Proa · Camarotes da terceira classe'); K.portal('general', 0, 0, -Z + .5, .8, 'Popa · Salão geral da terceira classe')
    K.portal('reception', -X + .5, 0, Z - 3.0, .6, 'Escada de serviço · Recepção do Convés D', spawn=(-10.9, 0, -5.4, PI / 2)); K.portal('engine', -X + .5, 0, Z - 12.4, .6, 'Descer à Praça de Máquinas'); K.portal('mail', -X + .5, 0, Z - 16.9, .6, 'Descer à Sala do Correio')
    K.portal('second', X - .5, 0, 5.6, .6, 'Escada da segunda classe · Biblioteca')


def slat_bench(k, L=1.9):
    """Banco de teca ripado, encosto curvo e pés de ferro fundido."""
    for i in range(5):
        k.box('teak', 0, .435, -.16 + i * .088, L, .026, .076, .006)
    for y, z in ((.56, -.215), (.66, -.232), (.76, -.252), (.86, -.276)):
        with k.at(T(0, y, z), R('x', -.19)):
            k.box('teak', 0, 0, 0, L, .080, .024, .006)
    for x in (-L / 2 + .16, 0, L / 2 - .16):
        for pts, r in (([(x, 0, .20), (x, .10, .17), (x, .30, .19), (x, .415, .22)], .017), ([(x, 0, -.24), (x, .16, -.17), (x, .40, -.20), (x, .92, -.305)], .017), ([(x, .415, .22), (x, .412, 0), (x, .412, -.20)], .015), ([(x, .20, .175), (x, .27, 0), (x, .22, -.175)], .012)):
            k.tube('iron', smooth(pts), r, 7)


def plain_chair(k, m='teak'):
    """Cadeira simples de teca: assento cavado, travessas curvas, pernas torneadas."""
    A = np.linspace(-1, 1, 11); k.grid(m, [[(x * (.205 - .014 * (1 - z)), .445 - .012 * (1 - x * x) * (1 - z * z), z * .20) for z in A] for x in A], flip=True); k.box(m, 0, .418, 0, .41, .034, .40, .010)
    leg = [(.0001, 0), (.016, .002), (.018, .06), (.021, .22), (.018, .30), (.022, .36), (.020, .41)]
    for x in (-.165, .165):
        k.lathe(m, leg, 12, x, 0, .16); k.tube(m, smooth([(x, 0, -.21), (x, .22, -.175), (x, .44, -.175), (x * 1.04, .90, -.255)]), .017, 9)
        k.rod(m, (x, .16, .16), (x, .17, -.18), .010, 8); k.rod(m, (x, .28, .16), (x, .28, -.175), .010, 8)
    for y in (.20, .30):
        k.rod(m, (-.165, y, .16), (.165, y, .16), .010, 8)
    for y, h in ((.62, .055), (.73, .055), (.855, .095)):
        z = -.175 - (y - .44) * .175; c = lambda u: z - .028 * (1 - u * u)
        k.grid(m, [[(u * .172, y + v, c(u) + .009) for v in np.linspace(-h / 2, h / 2, 3)] for u in A], flip=True); k.grid(m, [[(u * .172, y + v, c(u) - .009) for v in np.linspace(-h / 2, h / 2, 3)] for u in A]); k.grid(m, [[(u * .172, y + h / 2, c(u) + v) for v in (-.009, .009)] for u in A], flip=True)


def plain_table(k, L=1.7, w=.72, m='teak'):
    k.box(m, 0, .735, 0, L, .034, w, .008); k.box(m, 0, .675, 0, L - .16, .085, w - .14, .005)
    for x in (-L / 2 + .11, L / 2 - .11):
        for z in (-w / 2 + .10, w / 2 - .10):
            k.box(m, x, .62, z, .072, .20, .072, .005); k.lathe(m, [(.0001, 0), (.026, .003), (.030, .05), (.020, .075), (.034, .16), (.030, .40), (.022, .46), (.036, .50), (.034, .525)], 14, x, 0, z)


def general(K):
    """Salão geral da terceira classe, Convés C, popa: pinho esmaltado de branco e móveis de teca."""
    X, Z, H = 4.6, 5.6, 2.55
    K.expo = 1.05
    K.quad('planks', (-X, 0, Z), (X, 0, Z), (X, 0, -Z), (-X, 0, -Z), [(Z, -X), (Z, X), (-Z, X), (-Z, -X)]); K.colbox(0, -.1, 0, 2 * X, .2, 2 * Z)
    for i, L in ((0, 2 * X), (1, 2 * Z), (2, 2 * X), (3, 2 * Z)):
        ops = [opening(1.9, 1.24, 2.06)] if i == 2 else [opening(2.0, .84, 2.04)] if i == 0 else []
        with side(K, i, X, Z):
            W.boards(K, L, H, 'tabuas', ops, .112, dado=1.02)
            n = round(L / 1.86)
            for j in range(1, n):
                x = j * L / n
                if not any(o[0] - .2 < x < o[1] + .2 for o in ops):
                    pilaster_at(K, 'white', x, .0, H - .12, .15, .045)
            if i == 1:                                                         # vigias em pares, com aro de latão
                for j in range(n):
                    for q in (-.34, .34):
                        x = (j + .5) * L / n + q; W.porthole(K, x, 1.70, .19, z=.004); K.lamp(x, 1.68, .45, 8, 'e6eeff', .2)
            if i == 3:
                for j in (0, 2, 4):
                    poster(K, j // 2, (j + .5) * L / n, 1.66)
            if i == 0:
                D.place(K, 'cabine', 2.0, 0, .83, 2.03); sign(K, 'E DECK', 2.0, 2.31, .40, .03)
            if i == 2:
                for q in (-1, 1):
                    door_glazed(K, 1.9 + q * .31, .62, 2.05, -q, 'milkglass_soft', 'white')
                sign(K, 'GENERAL ROOM', 1.9, 2.32, .48, .03); poster(K, 1, 4.6, 1.66); poster(K, 0, 8.2, 1.66)
                K.box('teak', 6.45, 1.66, .012, .9, .62, .024, .006); K.box('green_baize', 6.45, 1.66, .026, .82, .54, .004)
                for q, (u, v) in enumerate(((-.26, .1), (-.02, .08), (.24, .1), (-.2, -.14), (.12, -.13))):
                    K.box('paper', 6.45 + u, 1.66 + v, .029 + q * .0006, .2, .26 if v > 0 else .18, .001)
    W.deckhead(K, 'white', X, Z, H, .93, .17, 'x', 'plates_white', .22)
    for x in (-2.0, 2.0):
        K.box('white', x, H - .235, 0, .16, .13, 2 * Z, .008, faces='xXyzZ')
        for z in (-2.8, 2.8):
            K.colbox(x, H / 2, z, .2, H, .2); K.lathe('white', [(.13, 0), (.13, .05), (.085, .08), (.07, .10), (.07, H - .42), (.085, H - .40), (.12, H - .34), (.12, H - .30)], 24, x, 0, z)
    for x, r in ((-X + .20, .05), (-X + .34, .03)):
        W.pipe(K, 'white', [(x, H - .26, -Z), (x, H - .26, Z)], r, 2.2, 1.86, 'iron', H)
    W.conduit(K, [(0, H - .18, -Z), (0, H - .18, Z)], .010, 'steel_paint')
    K.proto('gaiola', W.cage_lamp)
    for x in (-3.2, 0, 3.2):
        for z in (-3.72, 0, 3.72):
            K.put('gaiola', T(x, H - .18, z)); K.lamp(x, H - .42, z, 26, r=.08)
    K.proto('banco', slat_bench, (1.9, .9, .5)); K.proto('cadeira', plain_chair, (.4, .9, .42)); K.proto('mesa', plain_table, (1.7, .76, .72))
    for z in (-3.75, -1.25, 1.25, 3.75):
        K.put('banco', T(X - .36, 0, z), R('y', -PI / 2))
    for z in (-2.9, .2):
        K.put('banco', T(-X + .36, 0, z), R('y', PI / 2))
    for x, z in ((2.0, -2.8), (-2.0, -2.8), (2.0, 2.8)):                       # bancos de costas para as colunas
        for s in (-1, 1):
            K.put('banco', T(x, 0, z + s * .42), R('y', 0 if s > 0 else PI), S(.86, 1, 1))
    g = random.Random(19)
    for x, z, a in ((0, -1.7, .08), (.1, 1.5, -.06), (-2.7, 3.7, 1.62)):
        K.put('mesa', T(x, 0, z), R('y', a))
        for u in (-.42, .42):
            for s in (-1, 1):
                K.put('cadeira', T(x, 0, z), R('y', a), T(u + g.uniform(-.06, .06), 0, s * (.62 + g.random() * .14)), R('y', (PI if s > 0 else 0) + g.uniform(-.22, .22)))
        with K.at(T(x, .752, z), R('y', a)):                                   # canecas, baralho e jornal
            for u, v in ((-.5, .14), (.3, -.18), (.55, .12)):
                K.lathe('porcelain', [(.0001, 0), (.034, .002), (.037, .01), (.037, .085), (.034, .087), (.033, .012), (.0001, .010)], 18, u, 0, v); K.tube('porcelain', [(u + .036 + .024 * math.sin(t), .045 + .026 * math.cos(t), v) for t in np.linspace(.1, PI - .1, 8)], .005, 6)
            for q in range(7):
                with K.at(T(-.15 + .05 * q, .0006 + q * .0004, .05 + g.uniform(-.05, .05)), R('y', g.uniform(-.6, .6))):
                    K.box('paper', 0, 0, 0, .058, .0008, .088)
            K.box('paper', -.24, .003, -.17, .30, .006, .22, .001)
    with K.at(T(-X + .33, 0, 1.95), R('y', PI / 2)):
        piano(K, 'mahogany')
    K.ph('vintage_suitcase', T(3.7, 0, -5.1), R('y', .3), S(.9)); K.proto('trunk', F.trunk, (.95, .6, .55)); K.put('trunk', T(2.6, 0, -5.15), R('y', .06))
    K.spawn = (1.6, 0, 4.4, PI + .35)
    K.note(0, 1.2, 0, 'Salão geral', 'Sala de estar da terceira classe, na popa. Paredes de pinho esmaltadas de branco, bancos, mesas e cadeiras de teca e cartazes da companhia.')
    K.portal('aftwell', X - 1.9, 0, Z - .5, .9, 'Sair ao poço de ré'); K.portal('scotland', -X + 2.0, 0, -Z + .5, .8, 'Descer ao Convés E · Scotland Road', spawn=(0, 0, -10.6, 0))


def bookcase(K, m='mahogany', n=5, w=.80, H=2.4):
    """Estante de portas de vidro com frontão, encostada no plano local XY."""
    L = n * w; x0 = -L / 2
    K.box(m, 0, .44, .23, L + .06, .88, .46, .012, col=True); K.box(m, 0, .905, .25, L + .14, .045, .54, .012); K.colbox(0, 1.4, .18, L, 2.8, .36)
    strip(K, m, x0 - .04, x0 + L + .04, H - .02, [(.34, 0), (.36, .01), (.36, .10), (.38, .11), (.40, .15), (.45, .19), (.46, .23), (.0, .24)]); P.rinceau(K, m, x0 + .1, x0 + L - .1, H + .055, .08, .365)
    for q in range(n):
        a = x0 + q * w; K.panel(m, a + .03, .10, w - .06, .72, FIELD, z=.46); K.sphere('brass', a + (w - .10 if q % 2 == 0 else .10), .50, .485, .013, 10, 7)
        K.quad(m, (a, .92, .05), (a + w, .92, .05), (a + w, H, .05), (a, H, .05))
        for r in range(4):
            y = .925 + r * .365; K.box(m, a + w / 2, y, .18, w, .020, .27, .003); K.ph('book_encyclopedia_set_01', T(a + (.05, .19, .11)[(q * 2 + r) % 3], y + .011, .13), S(1.08, (1.02, .94, 1.0, .9)[(q + 3 * r) % 4], .8))
        K.panel(m, a + .012, .93, w - .024, H - .95, [(0, 0), (0, .03), (.022, .036), (.050, .026), (.056, .010)], fill=False, z=.31)
        for r in range(1, 4):
            K.box(m, a + w / 2, .93 + r * (H - .95) / 4, .33, w - .10, .014, .014, .003)
        K.box(m, a + w / 2, .93 + (H - .95) / 2, .33, .014, H - 1.05, .014, .003)
    for q in range(n + 1):
        K.box(m, x0 + q * w, (H + .92) / 2, .18, .034, H - .92, .32, .006)


def second(K):
    """Biblioteca da segunda classe, Convés C: sicômoro entalhado, lambri de mogno, colunas brancas caneladas (Beesley, 1912), estante a vante."""
    X, Z, H = 4.4, 7.4, 2.78; O, M = 'sycamore', 'mahogany'
    K.expo = .95
    floor_plain(K, 'carpet_green', X, Z); flat_ceiling(K, X, Z, H, 'plaster')
    for i, L in ((0, 2 * X), (1, 2 * Z), (2, 2 * X), (3, 2 * Z)):
        ops = [opening(X, 1.5, 2.12)] if i == 0 else []
        with side(K, i, X, Z):
            wall(K, L, H, O, ops, bay=1.22, dado=.86, frieze=0, upper=False, lowmat=M)
            if i == 0:
                for q in (-1, 1):
                    door_glazed(K, X + q * .375, .75, 2.11, -q, 'milkglass_soft', M)
                for x in (1.0, 2.35, 6.45, 7.8):
                    P.boiserie(K, x, 1.12, 1.02, 2.5, O, None)
                    with K.at(T(x, 1.76, .02)):
                        P.cartouche(K, O, .5, .7, .01)
            elif i == 2:
                for x in (.95, 7.85):
                    P.boiserie(K, x, 1.3, 1.02, 2.5, O, None)
                    with K.at(T(x, 1.8, .03)):
                        P.bracket(K, 2)
                    K.lamp(x, 1.95, .4, 6)
            else:
                n = 5; b = L / n
                for j in range(n):
                    x = (j + .5) * b
                    for q in (-.48, .48):
                        _sash(K, x + q, .94, .80, 1.42, M)
                    drapes(K, x, .84, 2.44, 1.95, 'curtain_green'); pelmet(K, x, 2.42, 2.2, 'curtain_green'); K.lamp(x, 1.7, .8, 13, 'eef2ff', .4)
                for j in range(n + 1):
                    x = min(max(j * b, .20), L - .20); pilaster(K, M, x, H - .20, .20, 'gold')
                    if 0 < j < n:
                        with K.at(T(x, 1.72, .055)):
                            P.bracket(K, 2, h=.36)
                        K.lamp(x, 1.85, .4, 5)
    with side(K, 2, X, Z), K.at(T(X, 0, .02)):
        bookcase(K, M, 6, .84, 2.3); K.lamp(0, 2.35, 1.3, 12, r=.12)
    for x in (-1.9, 1.9):
        beam(K, O, (x, -Z), (x, Z), H, .24, .15)
        for z in (-4.4, 0, 4.4):
            column(K, 'white', x, z, H - .14, .115, 'gold')
    for z in (-4.4, 0, 4.4):
        beam(K, O, (-X, z), (X, z), H, .20, .13)
    for a, b in ((-X, -1.9), (-1.9, 1.9), (1.9, X)):
        for c, d in ((-Z, -4.4), (-4.4, 0), (0, 4.4), (4.4, Z)):
            P.leaf_frame(K, a + .28, c + .26, b - .28, d - .26, H)
    K.proto('crown', lambda k: P.crown_lamp(k, .19, 'brass'))
    for x in (-3.15, 0, 3.15):
        for z in (-5.9, -2.2, 2.2, 5.9):
            K.put('crown', T(x, H, z)); K.lamp(x, H - .42, z, 30, r=.2)
    K.proto('bergere', lambda k: P.wing_chair(k, 'tapestry_green', M), (.7, .9, .65)); K.proto('tub', lambda k: P.tub(k, 'tapestry_green', M, .88), (.75, .8, .7)); K.proto('chair', lambda k: P.fauteuil(k, 'tapestry_green', M, 'square', .48, .4, .46, arms=False, legs='fluted'), (.48, .8, .5))
    K.proto('ped', lambda k: P.pedestal_table(k, .38, .72), (.7, .7, .7)); K.proto('desk', lambda k: P.writing_desk(k), (1.1, .8, .65)); K.proto('palm', lambda k: F.palm(k, 1.5, 4), (.4, .6, .4))
    for s in (-1, 1):                                                          # escrivaninhas junto às janelas
        for z in (-5.92, -2.96, 0, 2.96):
            K.put('desk', T(s * (X - .42), 0, z), R('y', -s * PI / 2)); K.put('chair', T(s * (X - 1.12), 0, z), R('y', s * PI / 2)); K.lamp(s * (X - .45), 1.2, z, 3, 'ffc890', .06)
            with K.at(T(s * (X - .42), .745, z), R('y', -s * PI / 2), T(-.36, 0, .02)):
                F.lamp_table(K, 'shade_cream', .36)
    for i, (x, z) in enumerate(((0, -5.0), (-.2, -2.0), (.2, 2.1), (-.3, 4.7))):
        K.put('ped', T(x, 0, z))
        for q in range(4):
            K.put('tub' if (q + i) % 2 else 'bergere', T(x, 0, z), R('y', q * PI / 2 + .5 + i * .3), T(0, 0, -.96))
        if i % 2:
            K.ph('tea_set_01', T(x, .725, z), R('y', i), S(.62))
        else:
            for q, (u, v, c) in enumerate(((-.1, .06, 'saddle'), (.12, -.05, 'leather_green'), (-.08, .05, 'leather_red'))):
                with K.at(T(x + u, .735 + (.03 if q == 2 else 0), z + v), R('y', q * .8)):
                    K.box(c, 0, 0, 0, .15, .026, .21, .003); K.box('paper', .004, 0, 0, .145, .020, .20, .001)
    for x, z in ((-3.95, 6.95), (3.95, 6.95), (-3.95, -6.95), (3.95, -6.95)):
        K.put('palm', T(x, 0, z), R('y', x))
    K.spawn = (1.3, 0, -6.3, 0)
    K.note(0, 1.5, 6.6, 'Biblioteca da segunda classe', 'Painéis claros de sicômoro, móveis de mogno e colunas brancas caneladas, no estilo Adam. Ficava no Convés C, a ré.')
    K.portal('scotland', 0, 0, -Z + .5, 1.0, 'Escada da segunda classe · Convés E', spawn=(.4, 0, 5.6, -PI / 2))


def strut(K, mat, a, b, sa, sb, r=.03):
    """Coluna fundida de seção retangular chanfrada, de a até b; s = (largura em x, profundidade em z)."""
    def ring(c, s):
        w, d = s[0] / 2, s[1] / 2
        return [(c[0] + x, c[1], c[2] + z) for x, z in ((-w + r, -d), (w - r, -d), (w, -d + r), (w, d - r), (w - r, d), (-w + r, d), (-w, d - r), (-w, -d + r))][::-1]
    K.rings(mat, [ring(a, sa), ring(b, sb)])


def bolts(K, mat, x, y, z, R_, n, r=.035, h=.05):
    for i in range(n):
        a = TAU * (i + .5) / n; K.lathe(mat, [(r, 0), (r, h * .55), (r * .55, h * .58), (r * .55, h), (.0001, h)], 6, x + math.cos(a) * R_, y, z + math.sin(a) * R_)


def shaft(K, mat, x, y, z0, z1, r, n=28):
    """Cilindro maciço ao longo de z, com chanfro."""
    c = min(.02, r * .15); A = [TAU * i / n for i in range(n)]; ring = lambda q, z: [(x + math.cos(a) * q, y + math.sin(a) * q, z) for a in A]
    K.rings(mat, [ring(.001, z1), ring(r - c, z1), ring(r, z1 - c), ring(r, z0 + c), ring(r - c, z0), ring(.001, z0)][::-1])


CYL = ((7.3, 1.23, 0.), (3.0, .69, PI * .5), (-1.3, 1.07, PI * 1.5), (-6.1, 1.23, PI))      # z, raio, ângulo da manivela: BP, AP, MP, BP
CY, TH, CR = .10, .95, 3.55                                                     # eixo, manivela (curso de 1,90 m), biela


def reciprocating(K, m='engine_paint'):
    """Motor alternativo de quatro cilindros e tripla expansão, em escala: 1,37, 2,13 e dois de 2,46 m de diâmetro, curso de 1,90 m."""
    YB, YT = 6.35, 8.95
    for s in (-1, 1):                                                          # jazente
        K.box(m, s * 1.72, -.32, .5, .62, .86, 18.6, .03)
        for q in (-.2, .2):
            W.rivets(K, m, (s * 1.72 + q, .11, -8.6), (s * 1.72 + q, .11, 9.6), .40, .03, (0, 1, 0))
        K.quad('steel_dark', *[(s * 1.42, -1.2, -8.8), (s * 1.42, -1.2, 9.8), (s * 1.42, 0, 9.8), (s * 1.42, 0, -8.8)][::s])
    K.quad('night', (-1.42, -1.2, 9.8), (1.42, -1.2, 9.8), (1.42, -1.2, -8.8), (-1.42, -1.2, -8.8))
    axis = lambda z0, z1, r, x=0, y=CY, mt='steel', n=28: shaft(K, mt, x, y, z0, z1, r, n)
    for i, (z, R_, t) in enumerate(CYL):
        for s in (-1, 1):                                                      # mancais principais e braços da manivela
            axis(z + s * .95 - .42, z + s * .95 + .42, .20); K.box(m, 0, CY - .34, z + s * .95, 2.9, .5, .50, .03); K.box(m, 0, CY + .22, z + s * .95, .74, .26, .46, .05)
            for q in (-.27, .27):
                bolts(K, 'steel', q, CY + .35, z + s * .95, .0001, 1, .045, .10)
            with K.at(T(0, CY, z + s * .40), R('z', t)):
                K.box('steel', 0, TH * .42, 0, .48, TH + .78, .26, .06)
        px, py = -math.sin(t) * TH, CY + math.cos(t) * TH; axis(z - .30, z + .30, .185, px, py)
        yc = py + math.sqrt(CR ** 2 - px ** 2)
        with K.at(T(px, py, z), R('z', math.atan2(px, yc - py))):             # biela com cabeça e pé
            K.tube('steel', [(0, .30, 0), (0, 1.2, 0), (0, CR - .32, 0)], .12, 20, rs=[.145, .125, .100]); K.box('steel', 0, .02, 0, .56, .52, .44, .05); K.box('brass', 0, 0, 0, .50, .10, .47, .02)
            for q in (-.21, .21):
                K.rod('steel', (q, -.34, 0), (q, .36, 0), .04, 10)
            for q in (-1, 1):
                K.box('steel', 0, CR - .12, q * .21, .22, .52, .13, .05)
        K.box('steel', 0, yc, z, .34, .40, .30, .05); axis(z - .36, z + .36, .10, 0, yc); K.box('steel', 0, yc + .05, z, 1.18, .62, .22, .03); K.tube('steel', [(0, yc + .1, z), (0, YB + .1, z)], .105, 22)
        for s in (-1, 1):                                                      # colunas em Y invertido e guias polidas
            for q in (-1, 1):
                strut(K, m, (s * 1.72, .10, z + q * .82), (s * 1.16, 3.6, z + q * .30), (.46, .50), (.40, .46)); K.box(m, s * 1.72, .16, z + q * .82, .62, .12, .70, .02); bolts(K, 'steel', s * 1.72, .22, z + q * .82, .30, 4, .04, .08)
            strut(K, m, (s * 1.18, 3.4, z), (s * .98, YB, z), (.46, 1.0), (.52, 1.15)); K.box('steel', s * .665, 4.1, z, .10, 3.0, .62, .012); K.box(m, s * .80, 4.1, z, .22, 2.9, .44, .02)
            for y in (2.9, 3.7, 4.5, 5.3):
                K.box(m, s * .92, y, z, .30, .10, .72, .015)
            K.rod('steel', (s * 1.5, .5, z - .6), (s * 1.2, 5.9, z - .55), .022, 8)
        J = R_ + .22                                                           # cilindro com camisa, cintas, flanges e tampa
        K.box(m, 0, YB - .06, z, 2.7, .24, max(2.2, 2 * R_ + .3), .03)
        K.lathe(m, [(.0001, YB), (J - .1, YB), (J + .12, YB + .02), (J + .12, YB + .12), (J, YB + .14)], 64, 0, 0, z); K.lathe('lagging', [(J, YB + .14), (J, YT - .16)], 64, 0, 0, z); K.lathe(m, [(J, YT - .16), (J + .12, YT - .14), (J + .12, YT), (J - .06, YT + .04), (J * .55, YT + .16), (.22, YT + .20), (.22, YT + .30), (.0001, YT + .30)], 64, 0, 0, z)
        for y in np.linspace(YB + .5, YT - .5, 4):
            K.lathe('brass', [(J + .001, y - .035), (J + .010, y - .030), (J + .010, y + .030), (J + .001, y + .035)], 64, 0, 0, z)
        bolts(K, 'steel', 0, YT, z, J + .055, round(J * 24), .030, .07); K.lathe('brass', [(.10, .30), (.10, .34), (.05, .36), (.05, .56), (.09, .58), (.0001, .66)], 16, R_ * .5, YT - .14, z)
        for q in (-1, 1):                                                      # torneiras de purga
            W.pipe(K, 'copper', [(q * .5, YB + .02, z + J * .6), (q * .5, YB - .35, z + J * .6), (q * 1.45, YB - .6, z + J * .6), (q * 1.45, .3, z + J * .6)], .024, 2)
        for vz in ((z + J + .36, z - J - .36) if i == 2 else (z + J + .42,)):  # caixa de válvulas, haste, excêntricos e setor
            K.lathe(m, [(.0001, YB - .1), (.42, YB - .1), (.46, YB - .06), (.46, YB + .02), (.38, YB + .04)], 32, 0, 0, vz); K.lathe('lagging', [(.38, YB + .04), (.38, YT - .30)], 32, 0, 0, vz); K.lathe(m, [(.38, YT - .30), (.46, YT - .28), (.46, YT - .18), (.10, YT - .12), (.0001, YT - .12)], 32, 0, 0, vz); bolts(K, 'steel', 0, YT - .18, vz, .42, 12, .024, .05)
            K.rod('steel', (0, YB, vz), (0, 3.95, vz), .055, 14); K.box('steel', 0, 3.80, vz, .22, .34, .18, .03); K.tube('steel', [(math.sin(a) * .62, 3.08 + math.cos(a) * .62, vz) for a in np.linspace(-.72, .72, 9)], .065, 10)
            for q in (-1, 1):
                axis(vz - .10 + q * .15, vz + .10 + q * .15, .36, q * .13, CY + .12, 'brass', 30); K.tube('steel', [(q * .20, CY + .48, vz + q * .11), (q * .40, 3.55, vz + q * .07)], .046, 12)
            K.box(m, 0, 4.55, vz, 1.9, .20, .22, .03)
    axis(-8.7, 9.7, .20); axis(-7.0, 8.6, .075, 1.32, 3.35)                    # eixo principal e eixo de reversão, com braços e servo
    for z, *_ in CYL:
        K.box('steel', 1.0, 3.35, z + 1.55, .70, .10, .09, .02)
    K.lathe(m, [(.0001, 1.5), (.24, 1.5), (.26, 1.55), (.26, 2.55), (.24, 2.6), (.0001, 2.6)], 28, 1.75, 0, 9.0); K.rod('steel', (1.75, 2.6, 9.0), (1.55, 3.35, 8.5), .05, 12)
    for pts, r in (([(-1.75, 10.6, 10.4), (-1.75, 10.6, 3.0), (-1.75, 8.2, 3.0), (-.8, 8.2, 3.0)], .24), ([(1.0, 7.4, 3.0), (2.0, 7.4, 3.0), (2.0, 7.4, -1.3), (1.2, 7.4, -1.3)], .28), ([(-1.3, 7.1, -1.3), (-2.15, 7.1, -1.3), (-2.15, 7.1, -6.1), (-1.4, 7.1, -6.1)], .34), ([(-2.15, 7.1, -1.3), (-2.15, 7.1, 7.3), (-1.4, 7.1, 7.3)], .34)):
        W.pipe(K, 'white', pts, r, 2.4)
    for z in (-3.6, 5.2):
        K.box(m, 0, 5.85, z, 1.7, .22, .5, .03)


def platform(K, x0, x1, z0, z1, y, rails=''):
    """Passadiço de chapa xadrez sobre cantoneiras; rails: lados com guarda-corpo (x X z Z)."""
    K.quad('tread', (x0, y, z1), (x1, y, z1), (x1, y, z0), (x0, y, z0)); K.quad('steel_paint', (x0, y - .012, z0), (x1, y - .012, z0), (x1, y - .012, z1), (x0, y - .012, z1)); K.colbox((x0 + x1) / 2, y - .06, (z0 + z1) / 2, x1 - x0, .12, z1 - z0)
    for z in (z0, z1):
        K.box('steel_paint', (x0 + x1) / 2, y - .055, z, x1 - x0, .11, .05, .004)
    for x in (x0, x1):
        K.box('steel_paint', x, y - .055, (z0 + z1) / 2, .05, .11, z1 - z0, .004)
    for c, p in (('x', [(x0 + .04, y, z0), (x0 + .04, y, z1)]), ('X', [(x1 - .04, y, z0), (x1 - .04, y, z1)]), ('z', [(x0, y, z0 + .04), (x1, y, z0 + .04)]), ('Z', [(x0, y, z1 - .04), (x1, y, z1 - .04)])):
        if c in rails:
            W.handrail(K, p, 1.0, 'steel', r=.019)


def engine(K):
    """Praça de máquinas alternativas, sobre o fundo duplo: os dois motores, plataforma de manobra e passadiços."""
    X, Z, H = 9.6, 11.0, 12.2; EX = 4.9; Y1, Y2 = 3.75, 7.35
    K.expo = 1.15
    for a, b in ((-X, -EX - 1.42), (-EX + 1.42, EX - 1.42), (EX + 1.42, X)):
        K.quad('tread', (a, 0, Z), (b, 0, Z), (b, 0, -Z), (a, 0, -Z)); K.colbox((a + b) / 2, -.1, 0, b - a, .2, 2 * Z)
    for s in (-1, 1):
        for a, b in ((-Z, -8.8), (9.8, Z)):
            K.quad('tread', (s * EX - 1.42, 0, b), (s * EX + 1.42, 0, b), (s * EX + 1.42, 0, a), (s * EX - 1.42, 0, a)); K.colbox(s * EX, -.1, (a + b) / 2, 2.84, .2, b - a)
        with K.at(T(s * EX, 0, 0), S(s, 1, 1)):
            reciprocating(K)
        K.colbox(s * EX, 1.5, .5, 4.1, 3.0, 18.8)
    for i, L in ((0, 2 * X), (1, 2 * Z), (2, 2 * X), (3, 2 * Z)):
        ops = [opening(X, .92, 1.92)] if i == 2 else [opening(X, .84, 1.96)] if i == 0 else []
        with side(K, i, X, Z):
            W.bulkhead(K, L, H, 'plates_white', ops, 1.22, .20, phase=0 if i in (0, 2) else .5)
            for y in (3.6, 7.2, 10.2):
                W.angle(K, 'plates_white', 0, L, y, .12, .13)
            if i == 2:
                D.place(K, 'estanque', X, 0, .92, 1.92)
                for s in (-1, 1):
                    K.box('iron', X + s * .60, 1.45, .10, .13, 2.9, .12, .01); W.rivets(K, 'iron', (X + s * .60, .1, .16), (X + s * .60, 2.85, .16), .13, .014)
                K.box('iron', X, 2.32, .10, 1.33, .34, .14, .012); K.box('iron', X, 2.86, .14, .56, .36, .24, .02); sign(K, 'WATERTIGHT DOOR', X, 2.32, .52, .176)
            if i == 0:
                D.place(K, 'servico', X, 0, .83, 1.95); sign(K, 'CREW ONLY', X, 2.18, .44, .02)
    K.quad('plates_white', (-X, H, -Z), (X, H, -Z), (X, H, Z), (-X, H, Z))
    for j in range(9):
        W.beam(K, 'plates_white', (-X, -Z + 1.22 + j * 2.44), (X, -Z + 1.22 + j * 2.44), H, .42, .7)
    K.quad('daylight', (-2.2, H - .5, -5), (2.2, H - .5, -5), (2.2, H - .5, 5), (-2.2, H - .5, 5)); K.lamp(0, H - 1.0, 0, 520, 'dfe8ff', 1.2)            # claraboia do poço das máquinas
    for z in np.arange(-5, 5.1, 1.25):
        K.box('steel_paint', 0, H - .53, z, 4.4, .07, .05, .004)
    for x in (-2.2, 0, 2.2):
        K.box('steel_paint', x, H - .53, 0, .06, .08, 10, .004)
    n, run = 18, .235; za = 7.4 - (n + .6) * run
    for s in (-1, 1):                                                          # passadiços: nível médio com ponte e escadas, nível alto só visto de baixo
        a, b = sorted((s * 1.15, s * 2.55)); platform(K, a, b, -8.4, 8.6, Y1, 'xXz')
        a, b = sorted((s * (EX + 2.35), s * X)); platform(K, a, b, -10.2, 10.2, Y1, 'x' if s > 0 else 'X')
        a, b = sorted((s * 1.3, s * 2.4)); platform(K, a, b, -9.4, 9.4, Y2, 'x' if s > 0 else 'X')
        for z in (-8.0, -3.8, .6, 5.0, 8.2):
            K.rod('steel_paint', (s * 1.2, Y1 - .06, z), (s * 1.2, Y2 - .1, z), .022, 8); K.rod('steel_paint', (s * 1.35, Y2, z), (s * 1.35, H - .4, z), .022, 8)
        for j in range(n):                                                     # escada íngreme do piso ao passadiço
            K.box('tread', s * .70, Y1 * (j + 1) / (n + 1), 7.4 - (n - j) * run, .76, .03, .24, .004)
        for q in (-.40, .40):
            a, b = np.array([s * .70 + q, -.02, za]), np.array([s * .70 + q, Y1 - .02, 7.4]); d = (b - a) / np.linalg.norm(b - a); u = np.cross((1., 0, 0), d) * .11
            for f in (-.006, .006):
                V = [(p[0] + f, p[1], p[2]) for p in (a - u, b - u, b + u, a + u)]; K.quad('steel_paint', *(V if f < 0 else V[::-1]))
            K.tube('steel', [a + (0, .92, .12), b + (0, .96, 0)], .019, 8)
            for t in (.05, .35, .65, .95):
                p = a + (b - a) * t; K.rod('steel', p, p + (0, .94, 0), .015, 7)
            K.colquad(a, b, b + (0, 1.2, 0), a + (0, 1.2, 0)); K.colquad(b, a, a + (0, 1.2, 0), b + (0, 1.2, 0))
        x0, x1 = s * .70 - .38, s * .70 + .38; K.colquad((x1, 0, za - .15), (x0, 0, za - .15), (x0, Y1, 7.42), (x1, Y1, 7.42))
    platform(K, -1.15, 1.15, 7.4, 8.6, Y1, 'Z')
    for s in (-1, 1):                                                          # plataforma de manobra: volantes de vapor e reversão
        with K.at(T(s * 1.95, 0, -6.3), R('y', -s * PI / 2)):
            K.box('engine_paint', 0, .55, -.05, 1.5, 1.1, .34, .03, col=True); K.box('brass', 0, 1.11, -.05, 1.56, .03, .40, .008)
            for x, r in ((-.42, .36), (.42, .27)):
                with K.at(T(x, 1.05, .24), R('x', PI / 2 - .25)):
                    K.tube('steel', [(math.cos(a) * r, .0, math.sin(a) * r) for a in np.linspace(0, TAU, 41)[:-1]], .020, 9, close=True); K.lathe('brass', [(.0001, .06), (.06, .05), (.07, 0), (.05, -.05), (.03, -.30)][::-1], 18)
                    for q in range(6):
                        K.rod('steel', (0, 0, 0), (math.cos(q * PI / 3) * r, 0, math.sin(q * PI / 3) * r), .011, 7)
            K.lamp(0, 2.2, .9, 9, 'ffe2b8', .06)
    K.proto('telegrafo', lambda k: F.telegraph(k), (.45, 1.3, .45)); K.put('telegrafo', T(-.62, 0, -7.9)); K.put('telegrafo', T(.62, 0, -7.9))
    with K.at(T(0, 0, -9.35)):
        K.box('dial_board', 0, 1.95, 0, 2.6, 1.10, .07, .012); K.panel('brass', -1.33, 1.37, 2.66, 1.16, [(0, 0), (0, .045), (.012, .052), (.035, .045), (.040, .036)], fill=False)
        for s in (-1, 1):
            K.box('steel_paint', s * 1.2, .72, -.02, .08, 1.44, .08, .008); K.colbox(s * 1.2, 1, 0, .2, 2, .2)
        for q in range(5):
            W.gauge(K, -1.02 + q * .51, 2.18, .036, .17); K.tube('copper', smooth([(-1.02 + q * .51, 2.36, -.02), (-1.02 + q * .51, 2.6, -.05), (-1.02 + q * .51, 2.9, -.3), (-1.02 + q * .51, 3.6, -1.5)]), .009, 6)
        for q in range(4):
            W.gauge(K, -.76 + q * .51, 1.76, .036, .14)
        sign(K, 'STARTING PLATFORM', 0, 1.50, .56, .040); K.lamp(0, 2.75, .7, 14, 'ffe2b8', .06)
    K.proto('gaiola', W.cage_lamp); K.proto('prato', W.shade_lamp)
    for z in (-7.4, -2.6, 2.2, 7.0):
        for x, y, p in ((-1.75, Y1, 75), (1.75, Y1, 75), (-1.75, Y2, 90), (1.75, Y2, 90), (-8.9, Y1, 60), (8.9, Y1, 60)):
            K.put('gaiola', T(x, y - .07, z)); K.lamp(x, y - .31, z, p, 'ffe4bc', .07)
        for x in (-8.2, 8.2):
            K.rod('iron', (x, H - 1.2, z), (x, H - .4, z), .010, 6); K.put('prato', T(x, H - 1.2, z)); K.lamp(x, H - 1.72, z, 330, 'ffe4bc', .1)
    for x, r, m in ((-9.2, .16, 'white'), (9.2, .16, 'white'), (-8.95, .07, 'copper'), (8.95, .07, 'copper')):
        W.pipe(K, m, [(x, 2.65, -Z), (x, 2.65, Z)], r, 2.6, 2.44, 'iron', Y1 - .1)
    with side(K, 0, X, Z):                                                     # chaves de boca penduradas
        K.box('teak', X + 2.6, 1.55, .06, 1.6, .16, .04, .006); K.box('teak', X + 2.6, 1.0, .06, 1.6, .10, .04, .006)
        for q in range(6):
            L = .95 - q * .10; x = X + 2.0 + q * .24; K.box('steel', x, 1.62 - L / 2, .10, .045 - q * .003, L, .018, .006); K.sphere('steel', x, 1.62, .10, .055 - q * .004, 14, 8, ez=.25)
    K.spawn = (0, 0, -6.0, 0)
    K.note(0, 1.4, -8.8, 'Plataforma de manobra', 'Volantes, telégrafos e manômetros reunidos entre os dois motores alternativos.')
    K.note(2.0, 1.4, 0, 'Tripla expansão', 'O vapor passava por três pressões em quatro cilindros: um de alta, um de média e dois de baixa. Cada motor girava uma hélice lateral; o vapor que sobrava movia a turbina da hélice central.')
    K.portal('boiler', 0, 0, Z - .6, .9, 'Porta estanque · Caldeiras', spawn=(0, 0, 5.2, PI)); K.portal('scotland', 0, 0, -Z + .5, .8, 'Subir ao Convés E · Scotland Road', spawn=(-.3, 0, -.4, PI / 2))


def sack(k, seed=1, h=.92, r=.27):
    """Saco de lona do correio, cheio de cartas: barriga irregular, dobras no gargalo e corda."""
    f = np.random.default_rng(seed).uniform(0, TAU, 8); L = []
    for t in np.linspace(0, 1, 18):
        b = r * (min(1, t / .07) ** .5) * (1.06 - .25 * t) if t < .74 else r * max(.24, .875 * (1 - (t - .74) / .13 * .76)) if t < .87 else r * (.24 + .22 * ((t - .87) / .13))
        w = 1 if t < .7 else .3
        L.append([(math.cos(a) * b * (1 + w * (.07 * math.sin(2 * a + f[0] + 3 * t) + .05 * math.sin(3 * a + f[1] - 4 * t) + .03 * math.sin(7 * a + f[2] + 9 * t)) + (.10 * math.sin(9 * a) if t > .7 else 0)), t * h - .05 * r * math.cos(a + f[3]) * t, math.sin(a) * b * .86 * (1 + w * (.06 * math.sin(2 * a + f[4]) + .04 * math.sin(5 * a + f[5] + 6 * t)))) for a in np.linspace(0, TAU, 27)[:-1]])
    k.rings('canvas_cloth', L[::-1])
    for q in (-.012, .012):
        k.tube('fringe', [(math.cos(a) * r * .27, h * .87 + q, math.sin(a) * r * .24) for a in np.linspace(0, TAU, 15)[:-1]], .010, 5, close=True)
    k.box('brass', r * .27, h * .87 - .03, 0, .012, .07, .045, .003)


def pigeonholes(K, n, m, w=.21, h=.155, d=.30, y0=.98):
    """Escaninhos de triagem: n colunas, m linhas, com etiquetas e maços de cartas."""
    L = n * w; K.box('teak', 0, y0 - .02, d / 2 + .05, L + .08, .04, d + .22, .006); K.box('teak', 0, y0 + m * h + .015, d / 2, L + .06, .03, d + .03, .005); K.quad('teak', (-L / 2, y0, .02), (L / 2, y0, .02), (L / 2, y0 + m * h, .02), (-L / 2, y0 + m * h, .02)); K.colbox(0, 1, .24, L, 2, .5)
    for i in range(n + 1):
        K.box('teak', -L / 2 + i * w, y0 + m * h / 2, d / 2 + .01, .012 if 0 < i < n else .03, m * h, d, .002)
    for j in range(1, m):
        K.box('teak', 0, y0 + j * h, d / 2 + .01, L, .010, d, .002)
    g = random.Random(n * 7 + m)
    for i in range(n):
        for j in range(m):
            x = -L / 2 + (i + .5) * w; K.box('paper', x, y0 + (j + 1) * h - .012, d + .012, .07, .018, .002)
            for q in range(g.choice((0, 2, 3, 4, 5))):
                K.box('paper' if q % 3 else 'saddle', x + g.uniform(-.02, .02), y0 + j * h + .010 + q * .0085, .05 + d * .45, .13, .0075, .20 + g.uniform(-.02, .03))
    for x in (-L / 2 + .04, L / 2 - .04) + ((0,) if n > 9 else ()):
        for z in (.06, d + .10):
            K.box('teak', x, y0 / 2 - .02, z, .06, y0 - .04, .06, .005)
    K.box('teak', 0, .16, d / 2 + .08, L, .03, .06, .004); K.box('teak', 0, y0 - .085, d + .13, L, .09, .02, .004)


def cage(K, a, b):
    """Painel de tela de losangos com montantes de ferro, de a até b no plano XZ."""
    a, b = np.array(a, float), np.array(b, float); L = np.linalg.norm(b - a); d = (b - a) / L; s = .085
    with K.at(T(a[0], 0, a[1]), R('y', math.atan2(-d[1], d[0]))):
        for x in np.linspace(0, L, max(2, round(L) + 1)):
            K.box('iron', x, 1.09, 0, .045, 2.18, .045, .005)
        for y in (.04, 1.05, 2.16):
            K.box('iron', L / 2, y, 0, L, .045, .035, .005)
        for i in range(-int(2.1 / s), int(L / s) + 1):
            for h in (-1, 1):
                x0 = i * s if h > 0 else L - i * s; u0 = max(0, -i * s); u1 = min(2.1, L - i * s)
                if u1 - u0 > .05:
                    K.rod('iron', (x0 + h * u0, .06 + u0, h * .004), (x0 + h * u1, .06 + u1, h * .004), .0045, 4)
        K.colbox(L / 2, 1.1, 0, L, 2.2, .08)


def mail(K):
    """Sala do correio, convés orlop: triagem em escaninhos, sacos de lona, gaiola do registrado e antepara de aço."""
    X, Z, H = 4.3, 5.0, 2.62; PL = 'plates_white'
    K.expo = 1.05
    K.quad('steel_dark', (-X, 0, Z), (X, 0, Z), (X, 0, -Z), (-X, 0, -Z)); K.colbox(0, -.1, 0, 2 * X, .2, 2 * Z); K.quad('planks', (-2.6, .012, 3.9), (2.6, .012, 3.9), (2.6, .012, -3.6), (-2.6, .012, -3.6), [(3.9, -2.6), (3.9, 2.6), (-3.6, 2.6), (-3.6, -2.6)])
    for i, L in ((0, 2 * X), (1, 2 * Z), (2, 2 * X), (3, 2 * Z)):
        with side(K, i, X, Z):
            W.bulkhead(K, L, H, PL, [opening(1.4, .82, 1.96)] if i == 0 else [], .90, .15)
            if i == 0:
                D.place(K, 'servico', 1.4, 0, .81, 1.95); sign(K, 'MAIL ROOM', 1.4, 2.17, .44, .02)
            if i == 1:
                with K.at(T(4.6, 0, .16)):
                    pigeonholes(K, 20, 8); sign(K, 'NEW YORK', -1.2, 2.31, .40, .33)
            if i == 2:
                with K.at(T(3.0, 0, .16)):
                    pigeonholes(K, 14, 8); sign(K, 'QUEENSTOWN', 0, 2.31, .42, .33)
    W.deckhead(K, 'white', X, Z, H, .90, .18, 'x', PL, .24)
    for x, r in ((-3.7, .07), (-3.5, .035), (3.6, .09)):
        W.pipe(K, 'white', [(x, H - .28, -Z), (x, H - .28, Z)], r, 1.9, 1.8, 'iron', H)
    W.conduit(K, [(.3, H - .19, -Z), (.3, H - .19, Z)], .010, 'steel_paint')
    gx, gz = -1.35, .6                                                         # gaiola do correio registrado, com cadeado
    cage(K, (gx, Z), (gx, gz)); cage(K, (-X, gz), (gx, gz))
    with K.at(T(gx, 0, 1.5), R('y', PI / 2)):
        K.box('brass', 0, 1.05, .05, .09, .11, .035, .008); K.tube('steel', [(-.03, 1.10, .05), (-.03, 1.15, .05), (0, 1.17, .05), (.03, 1.15, .05), (.03, 1.10, .05)], .007, 7); sign(K, 'REGISTERED MAIL', 0, 1.72, .52, .04)
    for q in range(3):
        K.proto(f'saco{q}', lambda k, q=q: sack(k, 3 + q, (.92, .84, 1.0)[q], (.27, .29, .25)[q]), (.5, .9, .5))
    g = random.Random(8)
    for x, z, n, lay in ((-2.9, -1.4, 13, .85), (3.2, -3.9, 9, .66), (-.6, -3.9, 6, .45)):
        for i in range(n):
            a = g.random() * TAU; q = math.sqrt(g.random()) * lay; p = T(x + math.cos(a) * q, .30 + g.random() * .28 if i % 3 == 2 else .012, z + math.sin(a) * q); k = f'saco{g.randrange(3)}'
            K.put(k, p, R('y', a), R('x', PI / 2 - .12), T(0, -.45, 0)) if i % 3 == 2 else K.put(k, p, R('y', a), R('z', g.uniform(-.12, .12)))
        K.colbox(x, .5, z, lay * 1.6, 1.0, lay * 1.6)
    for i in range(6):
        K.put(f'saco{i % 3}', T(-X + .42 + (i % 2) * .5, .01, 1.2 + (i // 2) * .62), R('y', i * 1.3))
    K.proto('mesa', lambda k: plain_table(k, 2.1, .95), (2.1, .76, .95)); K.put('mesa', T(.9, .012, .6), R('y', .03))
    with K.at(T(.9, .764, .6)):                                                # cartas soltas, maços, carimbo e balança
        for q in range(46):
            with K.at(T(g.uniform(-.8, .55), .002 + q * .0009, g.uniform(-.34, .34)), R('y', g.uniform(-1.6, 1.6))):
                K.box('paper' if q % 5 else 'saddle', 0, 0, 0, .145, .0016, .092)
        for x in (-.3, .1, .4):
            K.box('paper', x, .062, .25, .15, .05, .10, .002); K.box('fringe', x, .062, .25, .152, .052, .008)
        K.lathe('mahogany', [(.0001, 0), (.022, .0), (.022, .02), (.012, .035), (.012, .08), (.022, .10), (.018, .125), (.0001, .13)], 16, .72, .0, -.2); K.box('bakelite', .86, .012, -.18, .10, .024, .07, .004)
        K.lathe('iron', [(.0001, 0), (.10, .0), (.11, .012), (.03, .03), (.02, .20), (.0001, .21)], 22, .80, 0, .18); K.rod('brass', (.62, .20, .18), (.98, .20, .18), .007, 8)
        for s in (-1, 1):
            K.lathe('brass', [(.0001, .075), (.07, .078), (.078, .09)], 22, .80 + s * .17, 0, .18)
            for a in (0, TAU / 3, 2 * TAU / 3):
                K.rod('brass', (.80 + s * .17 + math.cos(a) * .072, .088, .18 + math.sin(a) * .072), (.80 + s * .17, .20, .18), .002, 4)
    def stool(k):
        k.lathe('teak', [(.0001, .62), (.15, .62), (.165, .635), (.165, .655), (.15, .668), (.0001, .668)], 28)
        for a in (.4, 1.97, 3.54, 5.11):
            k.tube('teak', [(math.cos(a) * .10, .63, math.sin(a) * .10), (math.cos(a) * .19, 0, math.sin(a) * .19)], .016, 8)
        k.tube('teak', [(math.cos(a) * .158, .22, math.sin(a) * .158) for a in np.linspace(.4, TAU + .4, 5)[:-1]], .009, 6, close=True)
    K.proto('banqueta', stool, (.34, .68, .34)); K.proto('gaiola', W.cage_lamp)
    for x, z in ((.5, 1.7), (3.1, 1.6), (3.0, -.9), (1.3, -.45)):
        K.put('banqueta', T(x, .012, z), R('y', x * 3))
    for x in (-2.4, .8, 3.2):
        for z in (-3.15, .45, 3.15):
            K.put('gaiola', T(x, H - .19, z)); K.lamp(x, H - .44, z, 32, 'ffe4c0', .08)
    K.spawn = (-1.2, 0, -2.2, .7)
    K.note(.9, 1.2, .6, 'Correio Real', 'Cinco funcionários separavam as cartas durante a viagem. Na noite de 14 de abril comemoravam o aniversário de um deles, Oscar Woody. Nenhum sobreviveu.')
    K.note(-2.6, 1.2, 1.4, 'Correio registrado', 'Com a sala alagando, os funcionários começaram pelos sacos registrados e tentaram levar cerca de 200 para os conveses de cima.')
    K.portal('scotland', -X + 1.4, 0, -Z + .5, .8, 'Subir ao Convés E · Scotland Road', spawn=(-.3, 0, -4.9, PI / 2))
