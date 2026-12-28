"""Elevador da 1ª classe: cabine de mogno com banco, grade pantográfica de latão, porta do saguão e poço com os Conveses A a E.
Origem da cabine: centro do piso, frente (porta) em +z. Origem do poço: piso do Convés A no mesmo eixo.
uso: python elevator.py <pasta de saída>            (elevator.glb e elevator.json)
     python elevator.py --preview arq.png cam...     (cam = x y z tx ty tz fov)"""
import json, math, os, sys
import numpy as np
from kit import *
import joinery as J
import ornament as O
import hull as H
from doors import knob

PI = math.pi
W, D_, HC = 1.54, 1.52, 2.30                                               # cabine
SX, SZ0, SZ1 = .87, -.92, .80                                              # poço: meia largura, fundo, parede da frente
OW, OH = .96, 2.10                                                         # vão da porta
LV = {k: round(H.DECK[k] - H.DECK['A'], 3) for k in 'ABCDE'}
NB, P1, P0 = 9, OW / 8, .024                                               # grade: barras, passo fechada, passo recolhida
ZG, ZL = .715, .905                                                        # plano da grade da cabine e da grade do saguão
RL = .150                                                                  # comprimento das réguas da pantográfica
arc = lambda cx, cy, rx, ry, a, b, n=14: [(cx + rx * math.cos(t), cy + ry * math.sin(t)) for t in np.linspace(a, b, n)]
LETTER = {'A': [[(0, 0), (.5, 1), (1, 0)], [(.19, .36), (.81, .36)]], 'B': [[(.08, 0), (.08, 1), (.45, 1)] + arc(.45, .76, .40, .24, PI / 2, -PI / 2) + [(.08, .52)], [(.45, .52)] + arc(.47, .26, .46, .26, PI / 2, -PI / 2) + [(.08, 0)]],
          'C': [arc(.56, .5, .52, .5, .85, 2 * PI - .85, 26)], 'D': [[(.06, 0), (.06, 1), (.38, 1)] + arc(.38, .5, .56, .5, PI / 2, -PI / 2, 20) + [(.06, 0)]], 'E': [[(.90, 1), (.10, 1), (.10, 0), (.92, 0)], [(.10, .52), (.76, .52)]]}


def letter(k, m, c, x, y, z, h, t=.012):
    """Letra de traço chato e largo; t = meia largura do traço."""
    w = h * .66
    for L in LETTER[c]:
        P_ = [np.array([x - w / 2 + a * w, y + b * h]) for a, b in L]; Q = []
        for i, p in enumerate(P_):
            d0 = P_[i] - P_[i - 1] if i else P_[1] - P_[0]; d1 = P_[i + 1] - P_[i] if i < len(P_) - 1 else d0
            n0, n1 = np.array([-d0[1], d0[0]]) / (np.linalg.norm(d0) + 1e-9), np.array([-d1[1], d1[0]]) / (np.linalg.norm(d1) + 1e-9); q = n0 + n1; q = q / max(.6, float(np.dot(q, n0))); Q.append((p + q * t, p - q * t))
        k.grid(m, [[(*v, z), (*u, z)] for u, v in Q])


def bench(k):
    w = W - .22
    k.box('mahogany', 0, .20, -.50, w, .34, .40, .008, faces='xXyYZ')
    with k.at(T(0, 0, -.30)):
        for i in range(3):
            k.panel('mahogany', -w / 2 + .03 + i * (w - .03) / 3, .06, (w - .03) / 3 - .03, .26, J.PLAIN)
    X_ = np.linspace(-w / 2 + .01, w / 2 - .01, 40); Z_ = np.linspace(-.70, -.285, 15)
    G = [[(x, .375 + .085 * min(1, 9 * min((x - X_[0]) / w, (X_[-1] - x) / w)) ** .5 * min(1, 9 * min((z - Z_[0]) / .42, (Z_[-1] - z) / .42)) ** .5 - .012 * math.exp(-((((x / w * 6) % 1) - .5) ** 2 + ((z + .5) * 5) ** 2) * 30), z) for z in Z_] for x in X_]
    k.grid('velvet_green', G, flip=True)
    Y_ = np.linspace(.47, .92, 13)
    B = [[(x, y, -.715 + .075 * min(1, 9 * min((x - X_[0]) / w, (X_[-1] - x) / w)) ** .5 * min(1, 7 * min((y - .465) / .46, (.925 - y) / .46)) ** .5) for y in Y_] for x in X_]
    k.grid('velvet_green', B)
    k.tube('latao', [(X_[0], .372, -.284), (X_[-1], .372, -.284)], .006, 6)


def car():
    k = Kit(); hw, hd = W / 2, D_ / 2; M = 'mahogany'; za = -hd - .02
    k.quad('carpet_red', (-hw, .004, hd), (hw, .004, hd), (hw, .004, -hd), (-hw, .004, -hd)); k.box('steel_dark', 0, -.05, 0, W + .06, .10, D_ + .06, 0, faces='xXyzZ'); k.box('latao', 0, .004, hd - .02, W, .012, .06, .002)
    for tr, L in (((T(-hw, 0, -hd),), W), ((T(hw, 0, -hd), R('y', -PI / 2)), D_), ((T(-hw, 0, hd), R('y', PI / 2)), D_)):
        with k.at(*tr):
            back = L == W and tr[0][2, 3] < 0 and len(tr) == 1
            k.quad(M, (0, 0, 0), (L, 0, 0), (L, HC, 0), (0, HC, 0)); J.strip(k, M, 0, L, 0, J.BASE); n = 3 if back else 2; w = (L - .06) / n
            for i in range(n):
                x = .03 + i * w
                k.panel(M, x + .045, .24, w - .09, .60, J.PLAIN)
                if back or i == (0 if tr[0][0, 3] > 0 else 1):
                    k.framed(M, lambda i_, w=w: [(px, py) for px, py in Kit.arch(w - .09, .98, 14)(i_)], [(0, 0), (0, .012), (.012, .020), (.028, .018), (.036, .006)], x + w / 2, 1.02, 0, fillmat='mirror')
                else:
                    k.framed(M, lambda i_, w=w: [(px, py) for px, py in Kit.arch(w - .09, .98, 14)(i_)], [(0, 0), (0, .012), (.012, .020), (.028, .018), (.040, .004), (.075, .004), (.095, .014)], x + w / 2, 1.02, 0)
                with k.at(T(x + w / 2, 2.045, .004)):
                    for a in (-1.15, -.6, 0, .6, 1.15):
                        with k.at(R('z', a)):
                            O.leaf(k, 'mahogany', .095 - .02 * abs(a), .036, 3, .4, .8, .3, 8, 2)
                    O.rosette(k, 'mahogany', .026, 7, 2, .014, 3, 1)
            for x in [.03 + i * w for i in range(n + 1)]:
                k.box(M, min(max(x, .02), L - .02), 1.52, .010, .032, 1.12, .020, .004, faces='xXyYZ')
            J.dado_rail(k, M, 0, L, .90); J.cornice(k, M, 0, L, HC, .62)
    # frente: batentes, verga e fundo da grade
    for s in (-1, 1):
        k.box(M, s * (OW / 2 + hw) / 2, HC / 2, hd - .02, hw - OW / 2, HC, .045, .003); 
    k.box(M, 0, (OH + HC) / 2, hd - .02, OW, HC - OH, .045, .003)
    for y in (.030, OH - .015):
        k.box('latao', 0, y, ZG, OW + .04, .014, .030, .002)
    with k.at(T(0, OH + .10, hd - .043), R('y', PI)):                      # mostrador interno
        a = np.linspace(0, PI, 25); k.poly('porcelain', [(math.cos(t) * .16, math.sin(t) * .10 - .07, .004) for t in a]); k.tube('latao', [(math.cos(t) * .163, math.sin(t) * .103 - .07, .006) for t in a] + [(-.163, -.07, .006)], .006, 6)
        for i, c in enumerate('EDCBA'):
            t = PI - (PI * (.12 + .19 * i)); letter(k, 'bakelite', c, math.cos(t) * .125, math.sin(t) * .076 - .078, .006, .022, .0022)
    # forro: painel de gesso com sanca, luminária de vidro leitoso
    k.quad('white', (-hw, HC, -hd), (hw, HC, -hd), (hw, HC, hd), (-hw, HC, hd))
    with k.at(T(0, HC, 0), R('x', PI / 2)):
        q = [(-hw + .20, -hd + .20, 0), (hw - .20, -hd + .20, 0), (hw - .20, hd - .20, 0), (-hw + .20, hd - .20, 0)][::-1]; k.sweep('white', q, [(0, 0), (0, .012), (-.012, .018), (-.026, .012), (-.032, 0)], close=True, up=(0, 0, 1))
    k.lathe('latao', [(.150, HC - .055), (.158, HC - .045), (.158, HC - .020), (.120, HC - .006), (.10, HC)], 32); k.lathe('milkglass_soft', [(.001, HC - .165), (.06, HC - .155), (.112, HC - .12), (.142, HC - .06), (.148, HC - .05)], 32); k.sphere('latao', 0, HC - .172, 0, .010, 10, 6)
    bench(k)
    # caixa do ascensorista
    with k.at(T(hw - .012, 1.05, .30), R('y', -PI / 2)):
        k.box('latao', 0, 0, .018, .18, .24, .036, .008)
        with k.at(T(0, .02, .036), R('x', PI / 2)):
            k.lathe('latao', [(.072, 0), (.072, .010), (.062, .016), (.030, .018), (.030, .024), (.001, .025)], 32)
        for a in (-.7, 0, .7):
            k.box('bakelite', math.sin(a) * .082, .02 + math.cos(a) * .082, .038, .006, .014, .003)
        for i in range(2):
            k.sphere('bakelite', -.03 + i * .06, -.088, .038, .010, 10, 6)
    return k


def lever():
    """Manivela do ascensorista, com o eixo na origem apontando para +z."""
    k = Kit()
    with k.at(R('x', PI / 2)):
        k.lathe('latao', [(.016, 0), (.016, .022), (.010, .028), (.001, .030)], 18)
    k.tube('latao', [(0, 0, .016), (0, .05, .020), (0, .085, .030)], .0065, 8)
    with k.at(T(0, .085, .026), R('x', PI / 2)):
        k.lathe('bakelite', [(.008, 0), (.013, .008), (.014, .032), (.010, .046), (.001, .050)], 16)
    return k


def needle():
    k = Kit(); k.tube('bakelite', [(0, 0, .009), (0, .078, .009)], .003, 5, rs=[.004, .0012]); k.sphere('latao', 0, 0, .009, .007, 10, 6); return k


def bar(h, deco=False):
    k = Kit(); k.box('latao', 0, h / 2, 0, .013, h, .016, .002)
    for y in ((.04, h - .04) if not deco else (.04, h * .5, h - .04)):
        k.sphere('latao', 0, y, .009, .010, 8, 5)
    return k


def cross(p, h, n):
    """Uma malha da pantográfica entre duas barras: n cruzamentos de réguas; largura p, origem na barra da esquerda."""
    k = Kit(); s = math.sqrt(RL ** 2 - p ** 2); st = (h - .16 - s) / max(1, n - 1)
    for i in range(n):
        y = .08 + i * st
        for a, b, z in (((0, y), (p, y + s), .0035), ((0, y + s), (p, y), -.0035)):
            k.tube('latao', [(a[0], a[1], z), (b[0], b[1], z)], .0042, 5, caps=False)
        k.sphere('latao', p / 2, y + s / 2, 0, .0062, 6, 4)
    return k


def gate(k):
    """Grade fechada do saguão, para os vãos sem cabine."""
    for i in range(NB):
        x = -OW / 2 + i * P1
        for n, p in (('b', bar(OH - .05, True)), ('x', cross(P1, OH - .05, 5))):
            if n == 'b' or i < NB - 1:
                for m, G in p.g.items():
                    with k.at(T(x, .012, ZL)):
                        k.raw(m, np.concatenate(G['v']), G['f'], G['uv'])


def hall(k, c, y):
    """Trecho do saguão que se vê pela grade em cada convés; a madeira vira tinta branca nos conveses de baixo."""
    M = {'A': 'oak', 'B': 'oak', 'C': 'oak', 'D': 'white', 'E': 'white'}[c]; fl = 'lino_grand' if c in 'ABC' else 'lino_buff'; w, d, h, z0 = 1.5, 2.3, 2.50, SZ1 + .10
    k.quad(fl, (-w, y, z0 + d), (w, y, z0 + d), (w, y, z0), (-w, y, z0)); k.quad('ceiling', (-w, y + h, z0), (w, y + h, z0), (w, y + h, z0 + d), (-w, y + h, z0 + d))
    for tr, L in (((T(w, y, z0 + d), R('y', PI)), 2 * w), ((T(-w, y, z0 + d), R('y', PI / 2)), d), ((T(w, y, z0), R('y', -PI / 2)), d)):
        with k.at(*tr):
            J.wall(k, L, h, M, bay=1.1, frieze=0, col=False)
    k.lathe('milkglass_soft', [(.001, y + h - .15), (.07, y + h - .13), (.12, y + h - .08), (.13, y + h)], 20, 0, 0, z0 + .95)
    with k.at(T(0, y, z0 + d - .03), R('y', PI)):                          # placa do convés
        k.box('latao', 0, 1.62, .010, .34, .34, .02, .006); k.box('porcelain', 0, 1.62, .020, .29, .29, .006, 0, faces='Z'); letter(k, 'bakelite', c, 0, 1.53, .0245, .18, .016)


def shaft():
    k = Kit(); y0, y1 = LV['E'] - .9, 3.1; M = 'plates_white'
    for d, y in LV.items():
        hall(k, d, y)
    for a, b in (((-SX, SZ1), (-SX, SZ0)), ((-SX, SZ0), (SX, SZ0)), ((SX, SZ0), (SX, SZ1))):
        k.quad(M, (a[0], y0, a[1]), (b[0], y0, b[1]), (b[0], y1, b[1]), (a[0], y1, a[1]))
    k.quad('steel_dark', (-SX, y0, SZ1), (SX, y0, SZ1), (SX, y0, SZ0), (-SX, y0, SZ0)); k.quad('steel_dark', (-SX, y1, SZ0), (SX, y1, SZ0), (SX, y1, SZ1), (-SX, y1, SZ1))
    for s in (-1, 1):                                                      # guias em T e cabos
        k.box('steel', s * (SX - .02), (y0 + y1) / 2, -.05, .04, y1 - y0, .10, 0, faces='xXzZ'); k.box('steel', s * (SX - .050), (y0 + y1) / 2, -.05, .05, y1 - y0, .016, 0, faces='xXzZ')
        for y in np.arange(y0 + .6, y1, 1.15):
            k.box('steel_dark', s * (SX - .015), y, -.05, .03, .12, .26, .003)
    for x in (-.06, 0, .06):
        k.rod('steel', (x, y0, SZ0 + .06), (x, y1, SZ0 + .06), .007, 5)
    ys = sorted(LV.values()); names = {v: c for c, v in LV.items()}
    for i, y in enumerate(ys):                                             # frente: batentes, viga do convés e letra
        top = ys[i + 1] if i + 1 < len(ys) else y1; low = y0 if i == 0 else y
        for s in (-1, 1):
            k.quad(M, *[(s * OW / 2, y, SZ1), (s * SX, y, SZ1), (s * SX, y + OH, SZ1), (s * OW / 2, y + OH, SZ1)][::-s])
            k.quad(M, *[(s * OW / 2, y, SZ1), (s * OW / 2, y + OH, SZ1), (s * OW / 2, y + OH, SZ1 + .10), (s * OW / 2, y, SZ1 + .10)][::s])
        k.quad(M, (SX, y + OH, SZ1), (-SX, y + OH, SZ1), (-SX, top, SZ1), (SX, top, SZ1))
        if i == 0:
            k.quad(M, (SX, y0, SZ1), (-SX, y0, SZ1), (-SX, y, SZ1), (SX, y, SZ1))
        k.box('steel_dark', 0, y - .09, SZ1 - .012, 2 * SX, .05, .022, .003, faces='yYz'); k.box('steel_dark', 0, y - .28, SZ1 - .012, 2 * SX, .05, .022, .003, faces='yYz'); k.box('latao', 0, y - .004, SZ1 + .05, OW, .012, .12, .002)
        for j in range(12):
            for yy in (y - .09, y - .28):
                k.sphere('steel_dark', -SX + .08 + j * (2 * SX - .16) / 11, yy, SZ1 - .024, .008, 6, 3)
        with k.at(T(0, y - .245, SZ1 - .012), R('y', PI)):
            if i:
                letter(k, 'bakelite', names[ys[i - 1]], 0, .02, .004, .10, .010)
    return k


def parts():
    """{nome: (Kit, matriz)}: tudo no referencial da cabine parada no Convés A."""
    out = {'cabine': (car(), np.eye(4)), 'poco': (shaft(), np.eye(4)), 'lever': (lever(), T(W / 2 - .048, 1.07, .30) @ R('y', -PI / 2)), 'needle': (needle(), T(0, OH + .03, D_ / 2 - .043) @ R('y', PI))}
    b, c, lb, lc = bar(OH - .05), cross(P1, OH - .05, 5), bar(OH - .05, True), cross(P1, OH - .05, 5)
    for i in range(NB):
        x = -OW / 2 + i * P1; out[f'gate_bar_{i}'] = (b, T(x, .035, ZG)); out[f'landing_bar_{i}'] = (lb, T(x, .012, ZL))
        if i < NB - 1:
            out[f'gate_x_{i}'] = (c, T(x, .035, ZG)); out[f'landing_x_{i}'] = (lc, T(x, .012, ZL))
    return out


CAR_LAMPS = [(0, HC - .24, 0, 20, 'ffe9cc', .07)]
HALL_LAMPS = [(0, y + 2.30, SZ1 + 1.05, 44, 'ffecd2', .08) for y in LV.values()] + [(0, LV['E'] - .5, -.2, 6, 'ffcf90', .05)]


EYES = dict(cabine=[(0, 1.6, 0), (0, .9, .3), (-.4, 1.9, .3), (.4, 1.9, .3), (0, 1.2, .55), (0, 1.5, 1.6)], poco=[l[:3] for l in HALL_LAMPS] + [(0, y + d, .1 * i) for y in LV.values() for d in (.6, 1.8, -.5) for i in (-3, 3)] + [(0, y + 1.3, SZ1 + .9) for y in LV.values()])


def main(out):
    import pieces, room, bpy
    reset(); room.bmats(); objs = pieces.objects(parts(), EYES); car_ = {n: o for n, o in objs.items() if not n.startswith(('poco', 'landing'))}; rest = {n: o for n, o in objs.items() if n not in car_}
    vis = lambda g, v: [setattr(o, 'hide_render', not v) for o in g.values()]
    vis(rest, False); pieces.lamps(CAR_LAMPS); s1 = pieces.light(car_, 96)                                # cabine só com a própria luz: ela viaja
    for o in [o for o in bpy.data.objects if o.type == 'LIGHT']:
        bpy.data.objects.remove(o)
    vis(car_, False); vis(rest, True); pieces.lamps(HALL_LAMPS); s2 = pieces.light(rest, 64); vis(car_, True)
    pieces.export(out + '/elevator.glb')
    json.dump(dict(scale=dict(car=round(s1, 4), shaft=round(s2, 4)), levels=LV, size=[W, HC, D_], opening=[OW, OH], place=[[x, 0, 6.10] for x in (-1.8, 0, 1.8)],
                   gate=dict(bars=NB, x0=-OW / 2, closed=round(P1, 5), open=P0, rule=RL, z=ZG, y=.035), landing=dict(bars=NB, x0=-OW / 2, closed=round(P1, 5), open=P0, rule=RL, z=ZL, y=.012),
                   lever=dict(axis='z', up=.7, down=-.7), needle=dict(axis='z', A=round(-(.88 - .5) * PI, 4), step=round(.19 * PI, 4)), lamps=[list(map(float, l[:3])) for l in CAR_LAMPS]), open(out + '/elevator.json', 'w'), separators=(',', ':'))
    print('elevator.glb', os.path.getsize(out + '/elevator.glb'), 'escala', s1, s2)


if __name__ == '__main__':
    if sys.argv[1] != '--preview':
        main(sys.argv[1])
    else:
        import room
        r = room.Room('elevator'); r.expo = 1.
        for n, (k, m) in parts().items():
            for mt, G in k.g.items():
                with r.at(m):
                    r.raw(mt, np.concatenate(G['v']), G['f'], G['uv'])
        r.lamps = CAR_LAMPS + HALL_LAMPS; c = [float(x) for x in sys.argv[3:]]
        print('tris', r.tris()); room.preview(r, sys.argv[2], [c[i:i + 7] for i in range(0, len(c), 7)], int(os.environ.get('SPP', 24)))
