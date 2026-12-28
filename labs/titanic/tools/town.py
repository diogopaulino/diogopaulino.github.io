"""Southampton atrás do cais 44, em abril de 1912: docas da LSWR, armazéns, câmara fria, hotel e cidade.

Cada fachada é parede de tijolo com vão aberto: ombreira funda, caixilho, vidro recuado, peitoril e verga em arco abatido.
Nada de caixa com janela pintada. Medidas típicas da época: andar de armazém 3,4 m, vão 4 m, casa geminada 4,7 m de testada.
Referências: South Western Hotel (John Norton, 1872, segundo império francês), International Cold Storage (1901),
galpões de trânsito dos cais 38 a 41, torre inacabada de St Mary (a agulha só ficou pronta em 1914) e a agulha de St Michael.
"""
import math
import random
import numpy as np
from kit import T, R

PI, TAU = math.pi, math.tau
rnd = random.Random(1912)


def wall(K, mat, L, H, holes, deep=.24, y0=0., sill='granite', head='brick_f', arch=.16, kind=0, n=4):
    """Parede no plano z = 0 (x de 0 a L, frente para +z). holes: (x0, x1, y0, y1, tipo) com tipo 'w' janela, 'd' porta de tábuas,
    'b' arco cego, 'o' vão escuro. O topo do vão é um arco abatido de altura arch × largura; kind é a coluna da textura de janelas."""
    xs = sorted({0., L, *(h[0] for h in holes), *(h[1] for h in holes)}); ys = sorted({y0, H, *(h[2] for h in holes), *(h[3] for h in holes)})
    inside = lambda x, y: any(h[0] < x < h[1] and h[2] < y < h[3] for h in holes)
    for a, b in zip(ys[:-1], ys[1:]):
        run = None
        for c, d in zip(xs[:-1], xs[1:]):
            if inside((c + d) / 2, (a + b) / 2):
                if run is not None:
                    K.quad(mat, (run, a, 0), (c, a, 0), (c, b, 0), (run, b, 0)); run = None
            elif run is None:
                run = c
        if run is not None:
            K.quad(mat, (run, a, 0), (L, a, 0), (L, b, 0), (run, b, 0))
    for x0, x1, a, b, k in holes:
        w = x1 - x0; r = arch * w; s = b - r
        top = [(x0 + w * i / n, s + r * math.sin(PI * i / n) ** .8) for i in range(n + 1)] if r > .02 else [(x0, b), (x1, b)]
        for (p, q), (u, v) in zip(top[:-1], top[1:]):                          # tijolo sobre o arco e intradorso
            if r > .02:
                K.quad(mat, (p, q, 0), (u, v, 0), (u, b, 0), (p, b, 0))
            K.quad(mat, (p, q, 0), (p, q, -deep), (u, v, -deep), (u, v, 0))
        e = .24                                                             # aduelas da verga, um dedo à frente da parede
        if head:
            mid = (x0 + x1) / 2
            out = [(mid + (p - mid) * (1 + .22 / w), q + e) for p, q in top]
            for i in range(len(top) - 1):
                K.quad(head, (*top[i], .025), (*top[i + 1], .025), (*out[i + 1], .025), (*out[i], .025))
        for x in (x0, x1):
            K.quad(mat, (x, a, 0), (x, a, -deep), (x, s, -deep), (x, s, 0))
        if sill and k != 'd':
            K.box(sill, (x0 + x1) / 2, a - .07, -.02, w + .24, .14, .3 if k == 'b' else .34, faces='xXYZ')
        z = -deep
        face = lambda m, zz: K.poly(m, [(x0, a, zz), (x1, a, zz)] + [(p, q, zz) for p, q in top[::-1]])
        if k == 'b':
            face(mat, z * .55); continue
        if k == 'o':
            face('dark', z); continue
        if k == 'd':
            face('q_wood', z)
            for t in (.18, .5, .82):
                K.box('iron', (x0 + x1) / 2, a + (s - a) * t, z + .03, w, .14, .04, faces='yYZ')
            K.box('dark', (x0 + x1) / 2, (a + s) / 2, z + .02, .04, s - a, .03, faces='xXZ'); continue
        pane(K, x0, x1, a, b, z, kind)


def pane(K, x0, x1, a, b, z, kind=0):
    """Janela inteira num quadro só: colunas 0 armazém (ferro, 4 × 4), 1 guilhotina de casa, 2 vitrine, 3 guilhotina alta; linhas = vidro limpo, persiana, cortina, meio aberta."""
    u, v = kind / 4, rnd.choice((0, 0, 1, 2, 3)) / 4; K.quad('q_win', (x0, a, z), (x1, a, z), (x1, b, z), (x0, b, z), [(u + .004, v + .004), (u + .246, v + .004), (u + .246, v + .246), (u + .004, v + .246)])


def cornice(K, L, y, z=0., mat='granite', big=1., teeth=True):
    for i, (h, d) in enumerate(((.14, .10), (.12, .20), (.16, .34))):
        K.box(mat, L / 2, y + .07 + i * .14 * big, z + d * big / 2 - .05, L + d * big, h * big, d * big + .1, faces='xXyYZ')
    if teeth:
        for x in np.arange(.3, L, .62):
            K.box('brick_f', x, y - .1, z + .07, .2, .22, .16, faces='xXyZ')


def slates(K, a, b, c, d):
    """Água de telhado de a-b (beiral) a d-c (cumeeira), com uv em metros ao longo da água."""
    a, b, c, d = (np.array(p, float) for p in (a, b, c, d)); u = (b - a) / np.linalg.norm(b - a); w = d - a; w = w - u * (w @ u); w /= np.linalg.norm(w)
    K.quad('q_slate', a, b, c, d, [(float((p - a) @ u), float((p - a) @ w)) for p in (a, b, c, d)])


def chimney(K, x, y, z, w=1.1, d=.6, h=2., pots=3, mat='q_brick'):
    K.box(mat, x, y + h / 2, z, w, h, d, faces='xXzZ'); K.box('brick_f', x, y + h - .32, z, w + .14, .16, d + .14); K.box('brick_f', x, y + h, z, w + .2, .2, d + .2)
    for i in range(pots):
        q = x + (i - (pots - 1) / 2) * w / pots; g = rnd.uniform(.55, 1.05); K.lathe('pot', [(.15, 0), (.115, g - .1), (.16, g - .04), (.1, g)], 6, q, y + h + .1, z)


def pipe(K, x, y0, y1, z=.09):
    K.tube('dark', [(x, y0, z), (x, y1, z)], .07, 4, caps=False); K.box('dark', x, y1 + .12, z + .03, .3, .3, .22, faces='xXZ')


def shaft(K, x, y, z, h, r=1.9, sides=8, mat='q_brick'):
    """Chaminé de fábrica: base quadrada, fuste oitavado que afina, cintas de ferro, coroa em balanço e escada."""
    K.box(mat, x, y + 2.6, z, r * 2.5, 5.2, r * 2.5, faces='xXzZ'); K.box('granite', x, y + 5.3, z, r * 2.7, .3, r * 2.7)
    t = r * .62; P = [(r * 1.08, 5.4), (r, 6.2), (t, h - 2.4), (t + .16, h - 2.2), (t + .16, h - 1.9), (t + .04, h - 1.8), (t + .1, h - .9), (t + .38, h - .6), (t + .38, h - .1), (t + .2, h), (t - .2, h), (t - .24, h - 1.5)]
    K.lathe(mat, P, sides, x, y, z)
    for k in np.linspace(.15, .92, 9):
        q = 6.2 + (h - 9) * k; K.lathe('iron', [(r + (t - r) * k + .05, q - .05), (r + (t - r) * k + .05, q + .05)], sides, x, y, z)
    for s in (-.19, .19):
        K.rod('iron', (x + s, y + 5, z + r * 1.0 + .16), (x + s, y + h - 1, z + t + .2), .02, 3)


def warehouse(K, x, z, ry, W, D, floors=4, gables=2, fh=3.5, name=None, sign=None, y=4.2, bays=None, stone='granite'):
    """Armazém vitoriano de tijolo: empenas para a frente, pilastras, portas de carga com pau de carga em cada andar e telhado de ardósia."""
    gw = W / gables; per = bays or max(3, round(gw / 3.6)); H = floors * fh + .9; bw = gw / per; pitch = .62
    ph = gw / 2 * pitch
    def front(L, face, doors):
        holes = []; n = round(L / bw)
        for i in range(n):
            c = (i + .5) * L / n; mid = doors and i % per == per // 2
            for f in range(floors):
                yb = .5 + f * fh
                if mid:
                    holes.append((c - 1.05, c + 1.05, yb if f else .02, yb + 2.7, 'd'))
                elif f == 0 and face == 0 and i % 2 == 0:
                    holes.append((c - 1.15, c + 1.15, .02, 2.95, 'd'))
                else:
                    holes.append((c - .68, c + .68, yb + .85, yb + 2.55, 'w' if rnd.random() < .93 else 'b'))
        wall(K, 'q_brick', L, H, [] if face == 2 else holes)
        for i in range(n + 1):
            q = min(max(i * L / n, .22), L - .22); K.box('q_brick', q, H / 2 - .3, .07, .44, H - .6, .16, faces='xXZ')
        if face == 2:
            return
        K.box(stone, L / 2, .22, .08, L + .1, .44, .2, faces='xXYZ')
        for f in range(1, floors):
            K.box(stone, L / 2, .32 + f * fh, .05, L, .16, .14, faces='yYZ')
        cornice(K, L, H - .5, mat=stone, teeth=face == 0)
        for i in range(0, n + 1, per):
            pipe(K, min(max(i * L / n + .35, .5), L - .5), .3, H - .7, .2)
    with K.at(T(x, y, z), R('y', ry)):
        for k, (L, off, a) in enumerate(((W, (-W / 2, 0, 0), 0), (D, (W / 2, 0, 0), PI / 2), (W, (W / 2, 0, -D), PI), (D, (-W / 2, 0, -D), -PI / 2))):
            with K.at(T(*off), R('y', a)):
                front(L, k, k in (0, 2))
                if k in (0, 2):
                    for g in range(gables):
                        c = (g + .5) * gw; top = H + ph
                        K.poly('q_brick', [(c - gw / 2, H, 0), (c + gw / 2, H, 0), (c + .5, top + .3, 0), (c - .5, top + .3, 0)])
                        for s in (-1, 1):                                       # capeamento de pedra da empena
                            a_, b_ = np.array([c + s * gw / 2, H + .12, -.05]), np.array([c + s * .4, top + .42, -.05]); K.quad(stone, a_ + [0, 0, .2], b_ + [0, 0, .2], b_ + [0, 0, -.3], a_ + [0, 0, -.3]); K.quad(stone, a_ + [0, 0, .2], b_ + [0, 0, .2], b_ + [0, -.2, .2], a_ + [0, -.2, .2])
                        K.box(stone, c, top + .5, -.05, 1.1, .3, .5)
                        cy = H + ph * .42; ring = [(c + .62 * math.cos(q), cy + .62 * math.sin(q)) for q in np.linspace(0, TAU, 17)]; o = [(c + .86 * math.cos(q), cy + .86 * math.sin(q)) for q in np.linspace(0, TAU, 17)]
                        for i in range(16):
                            K.quad(stone, (*ring[i], .06), (*ring[i + 1], .06), (*o[i + 1], .06), (*o[i], .06))
                        if k:
                            continue
                        K.poly('dark', [(a_, b_, .02) for a_, b_ in ring[:-1]])
                        for q in (0, PI / 2):
                            K.box('sash', c, cy, .035, 1.2 if q == 0 else .06, .06 if q == 0 else 1.2, .02, faces='Z')
                        d = (per // 2 + .5) * bw + g * gw                       # pau de carga, roldana e corrente sobre a coluna de portas
                        K.box('iron', d, H - .15, .75, .16, .26, 1.7); K.rod('dark', (d, H - .3, 1.45), (d, H - 3.4, 1.45), .02, 4); K.box('iron', d, H - .42, 1.45, .2, .3, .2); K.rod('iron', (d, H - 1.2, .05), (d, H - .25, 1.0), .04, 4)
                        for f in range(1, floors):
                            K.box('plank', d, .46 + f * fh, .45, 2.3, .08, .8); K.rod('iron', (d - .95, .4 + f * fh, .8), (d - .95, -.4 + f * fh, .1), .03, 4); K.rod('iron', (d + .95, .4 + f * fh, .8), (d + .95, -.4 + f * fh, .1), .03, 4)
        for g in range(gables):
            c = -W / 2 + (g + .5) * gw; top = H + ph
            for s in (-1, 1):
                slates(K, (c + s * gw / 2, H, -.1), (c + s * gw / 2, H, -D + .1), (c, top, -D + .1), (c, top, -.1))
                for q in np.arange(-5, -D + 3, -7.4):                          # claraboias de ferro
                    m = c + s * gw * .25; yy = H + ph * .5; e = np.array([-s * gw / 2, ph, 0]); e /= np.linalg.norm(e); nn = np.array([s * ph, gw / 2, 0]); nn /= np.linalg.norm(nn)
                    p = np.array([m, yy, q]) + nn * .12; A = [p + e * u + np.array([0, 0, v]) for u, v in ((-1.1, -.8), (1.1, -.8), (1.1, .8), (-1.1, .8))]; K.quad('q_pane', *A)
                    for i in range(4):
                        K.tube('sash', [A[i], A[(i + 1) % 4]], .05, 4, caps=False)
                    K.tube('sash', [p - e * 1.1, p + e * 1.1], .025, 3)
            K.tube('pot', [(c, top + .05, -.3), (c, top + .05, -D + .3)], .13, 6)
            for q in (-D * .25, -D * .7):
                K.lathe('lead', [(.42, 0), (.42, .7), (.7, .75), (.05, 1.25), (0, 1.25)], 10, c, top - .1, q)
            if g:
                K.box('lead', c - gw / 2, H + .06, -D / 2, .5, .08, D - .4, faces='Y')
        if gables > 1:
            chimney(K, -W / 2 + gw, H - .2, -D * .5, 1.6, .7, ph + 1.6, 4)
        if name and sign:
            for g in range(gables):
                K.box('sign', -W / 2 + (g + .5) * gw, H - 1.05 - fh * .02, .17, gw * .86, .82, .06); sign(name if isinstance(name, str) else name[g % len(name)], .5, -W / 2 + (g + .5) * gw, H - 1.27 - fh * .02, .22)


def shed(K, x, z, ry, W, D, spans=2, h=7.4, sign=None, name=None, y=4.2, post='iron'):
    """Galpão de trânsito: esqueleto de ferro, paredes de tábua e chapa, portas de correr, faixa de vidro e lanternins ventilados."""
    with K.at(T(x, y, z), R('y', ry)):
        sw = W / spans
        for zz, s in ((0, 1), (-D, -1)):                                        # empenas
            for g in range(spans):
                c = -W / 2 + (g + .5) * sw; a, b = c - sw / 2, c + sw / 2; t = h + sw * .27
                K.quad('q_board', (a, 0, zz), (b, 0, zz), (b, 4.6, zz), (a, 4.6, zz)); K.quad('q_pane', (a, 4.6, zz), (b, 4.6, zz), (b, 5.9, zz), (a, 5.9, zz)); K.poly('q_roof', [(a, 5.9, zz), (b, 5.9, zz), (b, h, zz), (c, t, zz), (a, h, zz)])
                for q in np.linspace(a + .1, b - .1, 9):
                    K.box('white_s', q, 5.25, zz + s * .03, .07, 1.3, .06)
                for yy in (4.6, 5.25, 5.9):
                    K.box('white_s', c, yy, zz + s * .04, sw, .1, .08)
                K.box('q_wood', c, 2.15, zz + s * .12, 4.6, 4.2, .1); K.box('iron', c, 4.36, zz + s * .16, 9.6, .14, .14); [K.box('lswr_g', c, yy, zz + s * .19, 4.6, .15, .05) for yy in (.4, 2.15, 3.9)]
                for e in (-1, 1):
                    K.box('white_s', *((np.array([c + e * sw / 4, (h + t) / 2 + .05, zz + s * .12])).tolist()), .01, .01, .01)
                    p, q = np.array([c + e * sw / 2, h + .02, zz + s * .14]), np.array([c, t + .02, zz + s * .14]); K.quad('white_s', p, q, q + [0, .34, 0], p + [0, .34, 0])
                if sign and name and g == spans // 2:
                    K.box('sign', c, h - .55, zz + s * .1, sw * .7, .9, .06)
                    with K.at(T(c, h - .82, zz + s * .15), R('y', 0 if s > 0 else PI)):
                        sign(name, .55, 0, 0, 0)
        n = max(3, round(D / 6.4)); bz = D / n
        for xx, s in ((-W / 2, -1), (W / 2, 1)):                                 # laterais: portas de correr alternadas, trilho e vidro corrido
            for i in range(n):
                q = -(i + .5) * bz; K.box('iron', xx + s * .06, h / 2, -i * bz, .2, h, .26); K.box('q_board', xx, 2.2, q, .1, 4.4, bz - .3, faces='xX')
                if i % 2:
                    K.box('q_wood', xx + s * .16, 2.15, q + .7, .08, 4.2, bz * .72, faces='xXyYzZ'); [K.box('lswr_g', xx + s * .22, yy, q + .7, .05, .15, bz * .72) for yy in (.4, 2.15, 3.9)]; K.box('lswr_g', xx + s * .22, 2.15, q + .7, .05, 4.0, .12)
                K.box('q_pane', xx, 5.25, q, .06, 1.3, bz - .2, faces='xX')
                for u in np.linspace(-bz / 2 + .2, bz / 2 - .2, 6):
                    K.box('white_s', xx + s * .05, 5.25, q + u, .06, 1.3, .06, faces='xXzZ')
                K.box('q_roof', xx, (5.9 + h) / 2, q, .06, h - 5.9, bz, faces='xX')
            for yy, m in ((4.45, 'iron'), (4.62, 'white_s'), (5.9, 'white_s')):
                K.box(m, xx + s * .08, yy, -D / 2, .14, .12, D)
            K.tube('dark', [(xx + s * .3, h - .02, 0), (xx + s * .3, h - .02, -D)], .1, 6); [K.tube('dark', [(xx + s * .3, h - .1, -v), (xx + s * .2, h - .6, -v), (xx + s * .2, .1, -v)], .06, 5) for v in np.arange(0, D + 1, bz * 3)]
        for g in range(spans):
            c = -W / 2 + (g + .5) * sw; t = h + sw * .27
            for s in (-1, 1):
                a, b = (c + s * (sw / 2 + (.5 if (s < 0 and g == 0) or (s > 0 and g == spans - 1) else 0)), h - (.12 if (s < 0 and g == 0) or (s > 0 and g == spans - 1) else 0)), (c, t + .1); L = math.dist(a, b)
                K.quad('q_roof', (*a, .5), (*a, -D - .5), (*b, -D - .5), (*b, .5), [(0, 0), (D + 1, 0), (D + 1, L), (0, L)])
                m = lambda k, zz: (a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k + .06, zz)
                for i in range(1, n, 2):                                        # chapas de vidro no telhado
                    A = [m(.35, -i * bz), m(.35, -i * bz - 2.2), m(.8, -i * bz - 2.2), m(.8, -i * bz)]; K.quad('q_win', *A, [(.004, .004), (.246, .004), (.246, .246), (.004, .246)])
            K.box('q_wood', c, t + .55, -D / 2, 1.5, .9, D - 5, faces='xXzZ')
            for v in np.arange(3, D - 3, .9):
                for s in (-1, 1):
                    K.quad('grey', (c + s * .78, t + .2, -v), (c + s * .78, t + .2, -v - .8), (c + s * .9, t + .95, -v - .8), (c + s * .9, t + .95, -v))
            for s in (-1, 1):
                K.quad('q_roof', (c + s * 1.15, t + .95, -2), (c + s * 1.15, t + .95, -D + 2), (c, t + 1.5, -D + 2), (c, t + 1.5, -2), [(0, 0), (D, 0), (D, 1.3), (0, 1.3)])


def coldstore(K, x, z, ry, sign, y=4.2):
    """International Cold Storage, 1901: seis andares quase cegos, arcos falsos entre pilastras, tanques no telhado e casa de máquinas."""
    W, D, H = 104., 40., 24.
    with K.at(T(x, y, z), R('y', ry)):
        for L, off, a in ((W, (-W / 2, 0, 0), 0), (D, (W / 2, 0, 0), PI / 2), (W, (W / 2, 0, -D), PI), (D, (-W / 2, 0, -D), -PI / 2)):
            with K.at(T(*off), R('y', a)):
                n = round(L / 5.2); b = L / n; holes = []
                for i in range(n):
                    c = (i + .5) * b; holes.append((c - 1.3, c + 1.3, .02, 3.4, 'd') if i % 3 == 1 else (c - .6, c + .6, 1.4, 3.1, 'w'))
                    holes.append((c - 1.75, c + 1.75, 5.2, 18.4, 'b'))
                    holes.append((c - 1.3, c - .25, 19.6, 21.2, 'w')); holes.append((c + .25, c + 1.3, 19.6, 21.2, 'w'))
                wall(K, 'q_brick', L, H, holes if a != PI and a != PI / 2 else [], deep=.34, arch=.3, kind=1)
                if a == PI or a == PI / 2:
                    continue
                for i in range(n):
                    c = (i + .5) * b                                             # janelinhas dentro do arco cego
                    for f in (7.4, 11, 14.6):
                        pane(K, c - .4, c + .4, f - .5, f + .5, -.16, 1); K.box('granite', c, f - .56, -.12, .95, .12, .16, faces='YZ')
                for i in range(n + 1):
                    q = min(max(i * b, .4), L - .4); K.box('q_brick', q, H / 2, .12, .8, H, .3, faces='xXZ'); K.box('granite', q, 4.35, .16, 1., .3, .42); K.box('granite', q, H - 1.6, .16, 1., .3, .42)
                K.box('granite', L / 2, 4.35, .06, L, .24, .2, faces='yYZ'); K.box('granite', L / 2, .3, .16, L + .2, .6, .4, faces='xXYZ'); cornice(K, L, H - 1.2, .1, big=1.7)
                K.box('q_brick', L / 2, H + .35, -.15, L, .9, .4); K.box('granite', L / 2, H + .85, -.15, L + .2, .16, .6)
        K.quad('lead', (-W / 2, H, 0), (W / 2, H, 0), (W / 2, H, -D), (-W / 2, H, -D))
        for i, xx in enumerate((-34, -8, 22, 40)):                              # casas dos elevadores e tanques de salmoura
            K.box('q_brick', xx, H + 2.2, -D * .5, 7, 4.4, 8, faces='xXzZ'); slates(K, (xx - 3.9, H + 4.4, -D / 2 + 4.4), (xx - 3.9, H + 4.4, -D / 2 - 4.4), (xx, H + 6.8, -D / 2 - 4.4), (xx, H + 6.8, -D / 2 + 4.4)); slates(K, (xx + 3.9, H + 4.4, -D / 2 + 4.4), (xx + 3.9, H + 4.4, -D / 2 - 4.4), (xx, H + 6.8, -D / 2 - 4.4), (xx, H + 6.8, -D / 2 + 4.4))
            [K.poly('q_brick', [(xx - 3.5, H + 4.4, q), (xx + 3.5, H + 4.4, q), (xx, H + 6.6, q)]) for q in (-D / 2 + 4, -D / 2 - 4)]
            K.lathe('rust', [(0, 3.2), (2.3, 3.2), (2.3, 6.2), (2.45, 6.25), (0, 7.1)], 20, xx + 10, H, -D * .32); [K.rod('iron', (xx + 10 + u, H, -D * .32 + v), (xx + 10 + u, H + 3.2, -D * .32 + v), .12, 5) for u in (-1.5, 1.5) for v in (-1.5, 1.5)]
        K.box('sign', 0, H + 2.7, -.6, 62, 2.6, .12); sign('INTERNATIONAL COLD STORAGE & ICE Co. LTD', 1.5, 0, H + 2.05, -.52)
        for q in np.arange(-29, 30, 5.8):
            K.rod('iron', (q, H + .8, -.7), (q, H + 4, -.7), .06, 4); K.rod('iron', (q, H + 3.6, -.75), (q, H + .1, -3.2), .05, 4)
    c, s = math.cos(ry), math.sin(ry); f = lambda a, b: (x + a * c + b * s, z - a * s + b * c)
    warehouse(K, *f(W / 2 + 12, -6), ry, 18, 30, 2, 1, 4.4, y=y); shaft(K, *(lambda p: (p[0], y, p[1]))(f(W / 2 + 13, -42)), 46, 2.3)


def hotel(K, x, z, ry, sign, y=4.2):
    """South Western Hotel: tijolo e pedra de Portland, pavilhões de canto, mansarda com lucarnas, gradis de ferro e bandeira."""
    W, D, H, fl = 74., 22., 23.4, 5
    def side(L, main, front=True):
        n = max(3, round(L / 3.7)); b = L / n; holes = []
        for i in range(n):
            c = (i + .5) * b; holes.append((c - 1.05, c + 1.05, .9 if not (main and i == n // 2) else .05, 4.7, 'w' if not (main and i == n // 2) else 'd'))
            for f in range(1, fl):
                yb = 5.5 + (f - 1) * 4.4; holes.append((c - .66, c + .66, yb + .85, yb + 3.35 - f * .12, 'w'))
        wall(K, 'q_brick', L, H, holes if front else [], deep=.3, arch=.36, kind=3, head='granite')
        if not front:
            return cornice(K, L, H - .7, .05, 'q_ashlar', 2.1, False)
        for i in range(n):
            c = (i + .5) * b
            for f in range(1, fl):                                           # moldura de pedra; frontão no andar nobre
                yb = 5.5 + (f - 1) * 4.4; tp = yb + 3.35 - f * .12
                [K.box('q_ashlar', c + s * .84, (yb + .85 + tp) / 2, .05, .3, tp - yb - .75, .12, faces='xXZ') for s in (-1, 1)]; K.box('q_ashlar', c, tp + .32, .1, 2.1, .24, .28)
                if f == 1:
                    K.poly('q_ashlar', [(c - 1.1, tp + .44, .22), (c + 1.1, tp + .44, .22), (c, tp + 1.05, .22)]); K.quad('q_ashlar', (c - 1.1, tp + .44, .22), (c, tp + 1.05, .22), (c, tp + 1.05, 0), (c - 1.1, tp + .44, 0)); K.quad('q_ashlar', (c, tp + 1.05, .22), (c + 1.1, tp + .44, .22), (c + 1.1, tp + .44, 0), (c, tp + 1.05, 0))
                    K.box('q_ashlar', c, yb + .62, .45, 2.2, .16, .9)            # sacada com gradil
                    for u in np.linspace(-1.02, 1.02, 7):
                        K.rod('iron', (c + u, yb + .7, .86), (c + u, yb + 1.55, .86), .02, 3)
                    K.tube('iron', [(c - 1.05, yb + 1.55, .1), (c - 1.05, yb + 1.55, .86), (c + 1.05, yb + 1.55, .86), (c + 1.05, yb + 1.55, .1)], .025, 4)
        K.box('q_ashlar', L / 2, .45, .1, L + .2, .9, .3, faces='xXYZ')
        for yy, h in ((5.2, .5), (9.9, .22), (14.3, .22), (18.7, .22)):
            K.box('q_ashlar', L / 2, yy, .1, L + .1, h, .3, faces='yYZ')
        for q in np.arange(.35, H - .6, .62):                                  # cunhais alternados
            for xx, s in ((0, 1), (L, -1)):
                w = 1. if int(q / .62) % 2 else .66; K.box('q_ashlar', xx + s * w / 2, q, .05, w, .56, .14, faces='xXyYZ')
        cornice(K, L, H - .7, .05, 'q_ashlar', 2.1, False)
        for q in np.arange(.4, L, 1.2):
            K.box('q_ashlar', q, H - .75, .32, .3, .42, .5, faces='xXyZ')
    def mansard(xa, xb, za, zb, base, h, cut, dorm=3.7, crest=True):
        c = [(xa, za), (xb, za), (xb, zb), (xa, zb)]; e = [(xa + cut, za - cut), (xb - cut, za - cut), (xb - cut, zb + cut), (xa + cut, zb + cut)]
        for i in range(4):
            j = (i + 1) % 4; slates(K, (c[i][0], base, c[i][1]), (c[j][0], base, c[j][1]), (e[j][0], base + h, e[j][1]), (e[i][0], base + h, e[i][1]))
        K.poly('lead', [(p, base + h, q) for p, q in e]); K.box('lead', (xa + xb) / 2, base + h, (za + zb) / 2, xb - xa - 2 * cut + .4, .3, za - zb - 2 * cut + .4)
        if crest:
            for i in range(4):
                p, q = np.array([e[i][0], base + h + .15, e[i][1]]), np.array([e[(i + 1) % 4][0], base + h + .15, e[(i + 1) % 4][1]]); n = int(np.linalg.norm(q - p) / 1.1)
                [K.tube('iron', [p + [0, v, 0], q + [0, v, 0]], .025, 3) for v in (.1, .75)]
                for k in range(n + 1):
                    m = p + (q - p) * k / max(1, n); K.rod('iron', m, m + [0, 1.05 if k % 2 else .75, 0], .018, 3)
        for za_, s, r in ((za, 1, 0), (zb, -1, PI)):
            n = int((xb - xa - 2) / dorm)
            for i in range(n):
                xx = xa + 1 + (i + .5) * (xb - xa - 2) / n
                with K.at(T(xx, base + .5, za_ - s * .35), R('y', r)):               # lucarna: caixa de pedra, janela e frontão curvo
                    K.box('q_ashlar', 0, 1.25, -.7, 1.7, 2.5, 1.7, faces='xXZ'); pane(K, -.5, .5, .35, 2.15, .17, 1)
                    K.poly('q_ashlar', [(1.1 * math.cos(a), 2.5 + .75 * math.sin(a), .22) for a in np.linspace(0, PI, 7)])
                    for a, b in zip(np.linspace(0, PI, 7)[:-1], np.linspace(0, PI, 7)[1:]):
                        K.quad('lead', *[(1.14 * math.cos(q), 2.5 + .79 * math.sin(q), v) for q, v in ((a, .3), (b, .3), (b, -1.6), (a, -1.6))])
    with K.at(T(x, y, z), R('y', ry)):
        for L, off, a, m in ((W, (-W / 2, 0, 0), 0, True), (D, (W / 2, 0, 0), PI / 2, False), (W, (W / 2, 0, -D), PI, False), (D, (-W / 2, 0, -D), -PI / 2, False)):
            with K.at(T(*off), R('y', a)):
                side(L, m, a <= 0)
        mansard(-W / 2 + 9, W / 2 - 9, 0, -D, H + .3, 5.2, 1.9)
        for s in (-1, 1):                                                   # pavilhões de canto mais altos
            xa, xb = (-W / 2 - .7, -W / 2 + 9.3) if s < 0 else (W / 2 - 9.3, W / 2 + .7)
            K.box('q_brick', (xa + xb) / 2, H + 1.6, -D / 2, xb - xa, 3.4, D + 1.4, faces='xXzZ')
            for zz, r in ((.72, 0), (-D - .72, PI)):
                [K.box('q_ashlar', (xa + xb) / 2 + q, H + 2.75, zz, 1.7, .3, .2) for q in (-2.6, 0, 2.6)]
                with K.at(T((xa + xb) / 2, 0, zz), R('y', r)):
                    [pane(K, q - .55, q + .55, H + .65, H + 2.55, .02, 3) for q in (-2.6, 0, 2.6)]
            K.box('q_ashlar', (xa + xb) / 2, H + 3.4, -D / 2, xb - xa + .8, .5, D + 2.2); mansard(xa, xb, .7, -D - .7, H + 3.6, 7.2, 2.5, 3.2)
        for xx in np.linspace(-W / 2 + 12, W / 2 - 12, 7):
            chimney(K, xx, H + 4.2, -D * .5, 2.4, .9, 4.4, 6)
        with K.at(T(-W / 2, 0, .3)):                                           # pórtico de colunas com terraço
            for q in (-4.2, -1.8, 1.8, 4.2):
                K.lathe('q_ashlar', [(.42, 0), (.42, .3), (.3, .42), (.27, 3.6), (.36, 3.75), (.42, 3.95)], 14, W / 2 + q, .15, 2.6)
            K.box('q_ashlar', W / 2, 4.4, 1.5, 10, .7, 3.2); K.box('granite', W / 2, .08, 1.9, 10.6, .3, 3.8)
            for q in np.linspace(-4.7, 4.7, 20):
                K.lathe('q_ashlar', [(.09, 0), (.05, .12), (.1, .34), (.05, .6), (.08, .7)], 7, W / 2 + q, 4.75, 2.95)
            K.box('q_ashlar', W / 2, 5.55, 2.95, 10, .16, .3)
        K.box('sign', 0, 5.2, .33, 30, .74, .06); sign('SOUTH WESTERN HOTEL', .62, 0, 4.98, .4)
        K.lathe('white_s', [(.09, 0), (.05, 11), (.12, 11.1), (0, 11.3)], 6, 0, H + 5.6, -D / 2)
        fx = [(.1 + .5 * i, 10.6 - .02 * i * i * .2, .14 * math.sin(i * .9)) for i in range(8)]
        for i in range(7):
            (a, b, c), (d, e, f) = fx[i], fx[i + 1]; K.quad('red', (a, H + 5.6 + b, -D / 2 + c), (d, H + 5.6 + e, -D / 2 + f), (d, H + 5.6 + e - 1.7, -D / 2 + f), (a, H + 5.6 + b - 1.7, -D / 2 + c))


def terrace(K, x, z, ry, n=10, floors=2, y=4.2, shop=False, wall_='q_brick', near=True):
    """Casas geminadas: janela de sacada, porta com bandeira, chaminé em cada parede-meia, telhado corrido com degraus de altura."""
    w, D, fh = 4.7, 8.4, 2.95; H = floors * fh + .35; t = H + D / 2 * .72
    with K.at(T(x, y, z), R('y', ry)):
        for zz, a in ((0, 0), (-D, PI)):
            with K.at(T(-n * w / 2 if zz == 0 else n * w / 2, 0, zz), R('y', a)):
                holes = []
                for i in range(n):
                    c = i * w
                    if shop and zz == 0:
                        holes += [(c + .35, c + 3.1, .75, 2.5, 'w'), (c + 3.4, c + 4.35, .05, 2.5, 'd')]
                    else:
                        holes += [(c + .7, c + 2.4, .8, 2.45, 'w'), (c + 3.2, c + 4.15, .12, 2.5, 'd')]
                    for f in range(1, floors):
                        holes += [(c + .95, c + 2.05, f * fh + .75, f * fh + 2.35, 'w'), (c + 3.15, c + 4.05, f * fh + .75, f * fh + 2.35, 'w')]
                wall(K, wall_, n * w, H, holes, deep=.14, arch=0, kind=1, head='granite')
                for i in range(n):
                    c = i * w
                    if shop and zz == 0:                                      # tabuleta e toldo listrado
                        K.box(rnd.choice(('sign', 'lswr_g', 'oxide', 'blue')), c + w / 2, 2.85, .14, w - .3, .5, .2)
                        if rnd.random() < .6:
                            for k in range(9):
                                a_, b_ = c + .3 + k * .45, c + .3 + (k + 1) * .45; K.quad('canvas' if k % 2 else 'red', (a_, 2.62, .25), (b_, 2.62, .25), (b_, 2.05, 1.5), (a_, 2.05, 1.5))
                    elif zz == 0 and near:                                     # sacada de três faces
                        P = [(c + .55, 0), (c + .95, .62), (c + 2.15, .62), (c + 2.55, 0)]
                        for (p, q), (u, v) in zip(P[:-1], P[1:]):
                            K.quad('q_brick', (p, .1, q), (u, .1, v), (u, .85, v), (p, .85, q)); K.quad('q_win', (p, .85, q), (u, .85, v), (u, 2.4, v), (p, 2.4, q), [(.254, .254), (.496, .254), (.496, .496), (.254, .496)]); K.quad('white_s', (p, 2.4, q), (u, 2.4, v), (u, 2.6, v), (p, 2.6, q)); K.quad('granite', (p, .8, q * 1.06), (u, .8, v * 1.06), (u, .92, v * 1.06), (p, .92, q * 1.06))
                        K.poly('q_slate', [(p, 2.6, q * 1.15) for p, q in P[1:3]] + [(P[3][0], 2.95, 0), (P[0][0], 2.95, 0)])
                    if i % 2:
                        pipe(K, c + .15, 0, H - .3)
                K.box('white_s', n * w / 2, H - .08, .12, n * w, .2, .26); K.tube('dark', [(0, H, .3), (n * w, H, .3)], .06, 5)
        for s, off in ((-1, 0), (1, 0)):
            xx = s * n * w / 2; K.poly(wall_, [(xx, 0, 0), (xx, 0, -D), (xx, H, -D), (xx, t, -D / 2), (xx, H, 0)])
        slates(K, (-n * w / 2 - .15, H - .02, .3), (n * w / 2 + .15, H - .02, .3), (n * w / 2 + .15, t, -D / 2), (-n * w / 2 - .15, t, -D / 2)); slates(K, (-n * w / 2 - .15, H - .02, -D - .3), (n * w / 2 + .15, H - .02, -D - .3), (n * w / 2 + .15, t, -D / 2), (-n * w / 2 - .15, t, -D / 2))
        K.tube('pot', [(-n * w / 2, t + .04, -D / 2), (n * w / 2, t + .04, -D / 2)], .11, 5)
        for i in range(0, n + 1, 1 if near else 2):
            chimney(K, -n * w / 2 + i * w, t - .9, -D / 2 + .1, .55, 1.3, 2.1, 1); K.lathe('pot', [(.14, 0), (.1, .62), (.14, .75)], 5, -n * w / 2 + i * w, t + 1.3, -D / 2 - .4)


def row(K, x, z, ry, n=14, y=4.2):
    """Quadra distante de casas geminadas: fachada pela textura "casario" (8 casas diferentes por repetição), telhado e chaminés de verdade."""
    w, D, H = 4.7, 8.2, 6.25; t = H + D / 2 * .74; o = rnd.randrange(8) / 8
    with K.at(T(x, y, z), R('y', ry)):
        L = n * w / 2; u = n / 8
        for zz, s, v in ((0, 1, .5), (-D, -1, 0)):
            K.quad('q_row', (-L * s, 0, zz), (L * s, 0, zz), (L * s, H, zz), (-L * s, H, zz), [(o, v), (o + u, v), (o + u, v + .5), (o, v + .5)])
            slates(K, (-L * s, H - .04, zz + s * .3), (L * s, H - .04, zz + s * .3), (L * s, t, -D / 2), (-L * s, t, -D / 2))
        for s in (-1, 1):
            K.poly('q_brick', [(s * L, 0, 0), (s * L, 0, -D), (s * L, H, -D), (s * L, t, -D / 2), (s * L, H, 0)])
        for i in range(0, n + 1, 2):
            K.box('q_brick', -L + i * w, t + .3, -D / 2 + .1, .55, 2.1, 1.4, faces='xXYzZ'); [K.lathe('pot', [(.16, 0), (.14, .75)], 4, -L + i * w, t + 1.3, -D / 2 + q) for q in (-.3, .5)]


def church(K, x, z, ry, tower=26., spire=34., y=4.2, scaffold=False, mat='q_ashlar'):
    """Igreja gótica: torre com contrafortes, sineira de arcos ogivais, pináculos e agulha oitavada com lucarnas."""
    a = 7.6
    lancet = lambda K, x0, x1, y0, y1, m='dark': (K.poly(m, [(x0, y0, .03), (x1, y0, .03), (x1, y1 - (x1 - x0), .03), ((x0 + x1) / 2 + (x1 - x0) * .28, y1 - (x1 - x0) * .4, .03), ((x0 + x1) / 2, y1, .03), ((x0 + x1) / 2 - (x1 - x0) * .28, y1 - (x1 - x0) * .4, .03), (x0, y1 - (x1 - x0), .03)]),
                                                  [K.tube('q_ashlar', [(p, q, .07) for p, q in ((x0, y0), (x0, y1 - (x1 - x0)), ((x0 + x1) / 2 - (x1 - x0) * .28, y1 - (x1 - x0) * .4), ((x0 + x1) / 2, y1), ((x0 + x1) / 2 + (x1 - x0) * .28, y1 - (x1 - x0) * .4), (x1, y1 - (x1 - x0)), (x1, y0))], .1, 5)])
    with K.at(T(x, y, z), R('y', ry)):
        for k in range(4):
            with K.at(R('y', k * PI / 2), T(0, 0, a / 2)):
                K.quad(mat, (-a / 2, 0, 0), (a / 2, 0, 0), (a / 2, tower, 0), (-a / 2, tower, 0)); [lancet(K, s - .8, s + .8, tower - 8.4, tower - 1.8) for s in (-1.5, 1.5)]; lancet(K, -1, 1, tower * .38, tower * .56)
                for q in np.arange(tower - 8, tower - 3, .5):
                    [K.box('grey', s, q, .06, 1.5, .1, .1) for s in (-1.5, 1.5)]
                for yy in (tower * .33, tower - 9.4, tower - .6):
                    K.box(mat, 0, yy, .1, a + .5, .3, .3)
                for i in range(8):
                    K.box(mat, -a / 2 + (i + .5) * a / 8, tower + .5, -.15, a / 16, 1., .3)
                for s in (-1, 1):                                             # contrafortes escalonados e pináculo
                    for h, d in ((tower * .5, 1.5), (tower * .8, 1.), (tower - 1, .6)):
                        K.box(mat, s * (a / 2 - .5), h / 2, d / 2, 1., h, d, faces='xXYZ')
                K.lathe(mat, [(.55, 0), (.55, 1.8), (.7, 1.9), (.4, 2.4), (.04, 5.4), (0, 5.4)], 8, a / 2 - .2, tower, -.2)
        n = 8; r = a * .47; cut = spire if not scaffold else spire * .3
        K.lathe(mat, [(r, 0), (r * (1 - cut / spire) + .02, cut)] + ([(0, cut)] if not scaffold else []), n, 0, tower + .2, 0)
        if not scaffold:
            K.lathe('brass', [(.05, 0), (.05, 1.4), (.22, 1.5), (0, 1.8)], 8, 0, tower + spire, 0)
            for k in range(4):
                with K.at(R('y', k * PI / 2), T(0, tower + spire * .14, r * .8)):
                    K.box(mat, 0, 1.1, -.4, 1.2, 2.2, 1.4, faces='xXZ'); lancet(K, -.35, .35, .3, 2.1); [K.quad(mat, (s * .8, 2.1, .4), (0, 3.7, .4), (0, 3.7, -1.4), (s * .8, 2.1, -1.4)) for s in (-1, 1)]; K.poly(mat, [(-.8, 2.1, .32), (.8, 2.1, .32), (0, 3.7, .32)])
        else:                                                               # andaimes da agulha de St Mary, em obra em 1912
            q = a * .62; top = cut + 4
            for i in range(5):
                for s, c in ((i, 0), (i, 1), (0, i), (4, i)):
                    px, pz = (-q + s * q / 2, -q if c == 0 else q) if (s, c) in ((i, 0), (i, 1)) else (-q if s == 0 else q, -q + c * q / 2)
                    K.rod('sleeper', (px, tower - 3, pz), (px, tower + top, pz), .07, 4)
            for yy in np.arange(tower - 2, tower + top, 2.1):
                K.tube('sleeper', [(-q, yy, -q), (q, yy, -q), (q, yy, q), (-q, yy, q)], .055, 4, close=True)
                [K.box('plank', 0, yy + .08, s * (q - .3), 2 * q, .05, .7) for s in (-1, 1)]
        L, w = 32., 13.                                                      # nave com naves laterais, janelas ogivais e telhado alto
        with K.at(T(0, 0, -a / 2 - L)):
            for s in (-1, 1):
                with K.at(T(s * w / 2, 0, L / 2), R('y', s * PI / 2)):
                    K.quad(mat, (-L / 2, 0, 0), (L / 2, 0, 0), (L / 2, 8.4, 0), (-L / 2, 8.4, 0))
                    for i in range(6):
                        c = -L / 2 + (i + .5) * L / 6; lancet(K, c - .95, c + .95, 2.2, 7.4, 'q_pane'); K.box(mat, c + L / 12, 3.6, .5, .8, 7.2, 1.1, faces='xXYZ')
                slates(K, (s * (w / 2 + .4), 8.2, -.2), (s * (w / 2 + .4), 8.2, L + .2), (0, 16.4, L + .2), (0, 16.4, -.2))
            [K.poly(mat, [(-w / 2, 0, q), (w / 2, 0, q), (w / 2, 8.4, q), (0, 16.4, q), (-w / 2, 8.4, q)]) for q in (0, L)]


def tree(K, x, z, h=11., y=4.2, seed=0):
    """Plátano de rua em abril: copa rala, galho a galho, com os primeiros brotos."""
    g = random.Random(seed)
    def limb(p, d, L, r, n):
        q = [p]
        for _ in range(3):
            d = d + np.array([g.gauss(0, .13), g.gauss(.05, .08), g.gauss(0, .13)]); d /= np.linalg.norm(d); q.append(q[-1] + d * L / 3)
        if r > .062:
            K.tube('bark', q, r, 5 if r > .12 else 4, caps=False, rs=np.linspace(r, r * .62, 4))
        else:
            K.tube('bark', [q[0], q[3]], r, 3, caps=False)
        if n:
            for k in range(4 if n > 2 else 3):
                e = q[2 if k == 0 else 3]; a = TAU * (k / 3 + g.random() * .3); s = np.cross(d, [math.cos(a), .2, math.sin(a)]); s /= np.linalg.norm(s) + 1e-9
                limb(e, d * .75 + s * g.uniform(.45, .85), L * g.uniform(.6, .82), r * .55, n - 1)
    limb(np.array([x, y - .1, z]), np.array([0, 1., 0]), h * .36, h * .022, 4)


def wagon(K, x, z, ry=0, kind=0, y=4.2):
    """Vagão de carga da LSWR: 5,5 m, dois eixos, aberto com carvão ou fechado de tábuas."""
    with K.at(T(x, y + .1, z), R('y', ry)):
        body = ('lead', 'oxide', 'lswr_b', 'grey')[kind % 4]
        K.box('dark', 0, .82, 0, 2.1, .26, 5.4); [K.box('dark', s * .95, .82, e * 2.95, .3, .3, .5) for s in (-.85, .85) for e in (-1, 1)]
        for e in (-1.35, 1.35):
            for s in (-.72, .72):
                with K.at(T(s, .47, e), R('z', PI / 2)):
                    K.lathe('iron', [(.47, -.06), (.47, .06), (.32, .02), (0, .06)], 10)
            K.rod('steel', (-.8, .47, e), (.8, .47, e), .06, 6); [K.box('dark', s * .98, .6, e, .1, .36, .8) for s in (-1, 1)]
        if kind % 2 == 0:
            for s in (-1, 1):
                K.box(body, s * 1.12, 1.5, 0, .08, 1.1, 5.2); K.box(body, 0, 1.5, s * 2.6, 2.3, 1.1, .08)
                for q in (-2.5, -1.3, -.6, .6, 1.3, 2.5):
                    K.box('dark', s * 1.18, 1.5, q, .05, 1.1, .08)
            P = [[(u, 1.75 + .42 * math.cos(u * 1.3) * math.cos(v * .55) + rnd.uniform(-.07, .07), v) for v in np.linspace(-2.5, 2.5, 6)] for u in np.linspace(-1.06, 1.06, 4)]; K.grid('coal', P)
        else:
            K.box(body, 0, 2.05, 0, 2.3, 2.2, 5.2); K.rings('grey', [[(1.25 * math.cos(a), 3.1 + .38 * math.sin(a), e) for a in np.linspace(0, PI, 7)] for e in (-2.75, 2.75)], close=False)
            for s in (-1, 1):
                K.box('dark', s * 1.165, 2.0, 0, .04, 2.0, 1.6); [K.box(body, s * 1.18, 2.0, q, .06, 1.9, .72) for q in (-.38, .38)]


def cargo(K, x, z, kind=0, y=4.2):
    """Carga no pátio: caixotes sob lona, barris em pirâmide, pranchas empilhadas ou sacos, como nas fotos das docas."""
    with K.at(T(x, y, z), R('y', rnd.uniform(-.12, .12) + (PI / 2 if rnd.random() < .3 else 0))):
        if kind == 0:                                                        # caixotes
            for i in range(rnd.randint(3, 6)):
                for j in range(2):
                    h = 0
                    for _ in range(rnd.randint(1, 3)):
                        a = rnd.uniform(.75, 1.1); b = rnd.uniform(.7, 1.); K.box('case_w', i * 1.2 + rnd.uniform(-.06, .06), h + a / 2, j * 1.15 + rnd.uniform(-.06, .06), b, a, b, faces='xXYzZ'); K.box('sleeper', i * 1.2, h + a * .5, j * 1.15, b + .05, .1, b + .05, faces='xXzZ'); h += a
        elif kind == 1:                                                      # barris deitados em três fiadas
            n = rnd.randint(5, 8)
            for f in range(3):
                for i in range(n - f):
                    with K.at(T((i + f / 2) * .66, .33 + f * .56, 0), R('x', PI / 2)):
                        K.lathe('case_w', [(0, -.45), (.26, -.45), (.33, 0), (.26, .45), (0, .45)], 9); [K.lathe('dark', [(.285, q - .03), (.3, q), (.285, q + .03)], 9) for q in (-.33, .33)]
        elif kind == 2:                                                      # madeira serrada com ripas entre as camadas
            for f in range(5):
                for j in range(4):
                    K.box('case_w', rnd.uniform(-.15, .15), .16 + f * .3, j * .36, rnd.uniform(4.2, 5.4), .24, .32, faces='xXYzZ')
        else:                                                                # monte sob lona amarrada
            L, w, h = rnd.uniform(3, 5), rnd.uniform(1.8, 2.4), rnd.uniform(1.4, 2.1)
            P = [[(u * L / 2 * (1 + .05 * math.sin(v * 9)), h * max(0, 1 - max(abs(u), abs(v)) ** 7) * rnd.uniform(.9, 1.04), v * w / 2 * (1 + .06 * math.sin(u * 8))) for v in np.linspace(-1, 1, 7)] for u in np.linspace(-1, 1, 9)]; K.grid('tarp', P)


def signal(K, x, z, h=8.5, y=4.2, arms=2):
    K.lathe('white_s', [(.17, 0), (.1, h), (.2, h + .05), (0, h + .6)], 6, x, y, z)
    for i in range(arms):
        yy = y + h - .7 - i * 1.7; K.box('red', x + .75, yy, z + .14, 1.3, .3, .04); K.box('white_s', x + 1.1, yy, z + .165, .12, .3, .02); K.box('dark', x - .2, yy, z + .14, .3, .5, .1)
    for s in (-.18, .18):
        K.rod('iron', (x + s, y + .3, z - .25), (x + s, y + h - .8, z - .2), .015, 3)
    for v in np.arange(.5, h - 1, .4):
        K.rod('iron', (x - .18, y + v, z - .24), (x + .18, y + v, z - .24), .01, 3)


def telegraph(K, P, h=9., y=4.2):
    """Linha telegráfica: postes, travessas com isoladores e quatro fios em catenária."""
    for x, z in P:
        K.lathe('bark', [(.14, 0), (.09, h), (0, h + .12)], 6, x, y, z)
        for v in (h - .5, h - 1.1):
            K.box('sleeper', x, y + v, z, 2.2, .1, .1); [K.lathe('white_s', [(.05, 0), (.05, .1), (0, .16)], 4, x + q, y + v + .05, z) for q in (-1, -.55, .55, 1)]
    for (a, b), (c, d) in zip(P[:-1], P[1:]):
        L = math.dist((a, b), (c, d))
        for v in (h - .35, h - .95):
            for q in (-1, 1):
                K.tube('dark', [(a + q + (c - a) * t, y + v - 4 * t * (1 - t) * L * .02, b + (d - b) * t) for t in np.linspace(0, 1, 6)], .008, 3, caps=False)


def build(kit, sign, track):
    """Monta tudo no referencial do cais (x para terra, z para a proa, topo a 4,2 m)."""
    Y = 4.2
    rise = lambda z: max(0., (-z - 400) * .05)                               # a cidade sobe devagar para o norte
    # ---- atrás do galpão: ruas das docas, desvios, armazéns e a câmara fria
    K = kit('town')
    for x0, x1, z0, z1, m in ((74, 326, -330, 214, 'q_setts'), (-312, 420, -860, -330, 'q_road')):
        K.grid(m, [[(x, Y - .03 + rise(z), z) for z in np.linspace(z0, z1, 25)] for x in np.linspace(x0, x1, 10)])
    K.quad('q_stone', (134, -8, 214), (134, Y, 214), (326, Y, 214), (326, -8, 214)); K.box('granite', 230, Y - .2, 213.4, 192, .5, 1.3); K.quad('q_stone', (326, -8, 214), (326, Y, 214), (326, Y, -330), (326, -8, -330)); K.box('granite', 325.4, Y - .2, -58, 1.3, .5, 544)
    hill = lambda x, z: Y - .1 + rise(z) + 13 * max(0, (-z - 860) / 900) ** .8 * (1 + .5 * math.sin(x * .004 + 1) + .3 * math.sin(x * .011 + z * .006)) - 30 * max(0, (abs(x - 54) - 366) / 500) ** 2
    K.grid('q_field', [[(x, hill(x, z), z) for z in np.linspace(-1900, -855, 16)] for x in np.linspace(-900, 1000, 24)])
    S = lambda *a: sign(K, *a)
    F = -PI / 2                                                              # fachada para a água
    warehouse(K, 80, -146, F, 62, 26, 3, 5, 3.5, ('L. & S. W. R.', 'DOCKS', 'BONDED STORES', 'DOCKS', 'L. & S. W. R.'), S)
    warehouse(K, 82, -58, F, 58, 28, 4, 4, 3.5, ('WINE & SPIRIT', 'BONDED VAULTS', 'H. M. CUSTOMS', 'WAREHOUSE B'), S)
    shed(K, 80, 32, F, 72, 26, 4, 7.4, S, 'WAREHOUSE A')
    warehouse(K, 81, 108, F, 56, 26, 3, 4, 3.6, ('UNION-CASTLE', 'MAIL S.S. Co.', 'SHIP STORES', 'PROVISIONS'), S)
    shed(K, 82, 176, F, 50, 28, 3, 7.4, S, 'HARLAND & WOLFF')
    coldstore(K, 150, 30, F, S)
    warehouse(K, 150, -96, F, 70, 36, 5, 4, 3.6, ('GRAIN STORE',), S); shaft(K, 140, Y, -176, 38, 1.8); shaft(K, 196, Y, -132, 44, 2.1); shaft(K, 206, Y, 150, 36, 1.7)
    warehouse(K, 156, 146, F, 52, 30, 3, 3, 3.6)
    for x, k in ((112, 0), (116.4, 1), (120.8, 2)):
        track(K, x, -320, 206)
        z = -300 + k * 37
        while z < 190:
            for i in range(rnd.randint(4, 9)):
                if z < 190:
                    wagon(K, x, z, 0, rnd.randint(0, 3)); z += 6.7
            z += rnd.uniform(24, 60)
    for z in (-250, -120, 10, 130):
        signal(K, 125, z)
    telegraph(K, [(109, z) for z in range(-320, 220, 45)])
    for z in np.arange(-315, 205, 9.5):                                      # carga ao longo dos desvios e entre os armazéns
        for x in (74.5, 104.5, 131):
            if rnd.random() < .5:
                cargo(K, x + rnd.uniform(-1, 1), z, rnd.randint(0, 3))
    # ---- fundo da doca e a cidade ao norte
    N = kit('north'); S = lambda *a: sign(N, *a)
    shed(N, -76, -246, 0, 74, 34, 4, 7.4, S, 'BERTH 45'); shed(N, 26, -248, 0, 60, 34, 3, 7.4, S, 'IMPORT GOODS')
    warehouse(N, -30, -300, 0, 66, 28, 4, 4, 3.5, ('SOUTHAMPTON', 'DOCKS', 'GENERAL', 'STORES'), S); warehouse(N, 58, -306, 0, 48, 26, 3, 3, 3.5); warehouse(N, -118, -312, 0, 52, 26, 3, 3, 3.6); shaft(N, 8, Y, -330, 40, 1.9)
    hotel(N, 122, -372, -.32, S)
    for i, (x, z, a, n, f, sh) in enumerate(((-170, -378, .04, 12, 2, 0), (-100, -384, 0, 13, 3, 1), (-34, -388, -.03, 12, 2, 1), (28, -396, -.06, 11, 3, 1), (-190, -424, .1, 12, 2, 0), (-120, -432, .02, 14, 2, 0), (-46, -438, 0, 14, 3, 0), (30, -446, -.05, 13, 2, 0), (104, -452, -.1, 13, 3, 0),
                                           (182, -432, -.5, 12, 2, 0), (230, -398, -.7, 12, 2, 0),
                                           (264, -428, -.6, 10, 2, 0))):
        terrace(N, x, z, a, n, f, Y + rise(z), bool(sh), near=z > -430)
    for j in range(15):                                                      # ruas paralelas subindo o morro
        for i in range(10):
            x, z = -276 + i * 74 + (j % 3) * 9, -482 - j * 25 - (14 if j % 2 else 0)
            if (abs(x + 8) > 44 or z < -520 or z > -462) and (abs(x - 210) > 46 or z < -580 or z > -505) and (abs(x + 196) > 44 or z < -580 or z > -505):
                row(N, x, z, rnd.uniform(-.03, .03), rnd.choice((12, 13, 14, 14)), Y + rise(z))
    church(N, -8, -468, .1, 27, 36, Y + rise(-468) - .4); church(N, 210, -520, -.2, 38, 34, Y + rise(-520) - .4, True); church(N, -196, -520, .2, 20, 26, Y + rise(-520) - .4)
    for x, z in [(-200 + i * 17 + rnd.uniform(-3, 3), -352 + rnd.uniform(-5, 5)) for i in range(17)] + [(rnd.uniform(110, 190), rnd.uniform(-345, -335)) for _ in range(6)]:
        tree(N, x, z, rnd.uniform(9, 13), Y, int(x * 7 + z))
    for x in np.arange(-120, 92, 11):
        if rnd.random() < .6:
            cargo(N, x, -224 + rnd.uniform(-9, 9), rnd.randint(0, 3))
    telegraph(N, [(x, -346) for x in range(-210, 100, 42)])
    # ---- cais 46 e 47, do outro lado da bacia
    W = kit('west'); S = lambda *a: sign(W, *a)
    for z, t in ((-26, 'BERTH 46'), (130, 'BERTH 47'), (286, 'BERTH 48')):
        shed(W, -146, z - 1, 0, 34, 140, 1, 8.6)                                # lado comprido para a água
        W.box('sign', -128.7, Y + 7.4, z - 71, .1, 1., 9); S(t, .6, -128.6, Y + 7.1, z - 71, PI / 2)
    warehouse(W, -196, -110, PI / 2, 70, 30, 3, 5, 3.5); warehouse(W, -196, 10, PI / 2, 84, 30, 4, 6, 3.5); shed(W, -196, 120, PI / 2, 80, 30, 4, 7.6); warehouse(W, -198, 226, PI / 2, 64, 30, 3, 4, 3.6); shaft(W, -236, Y, -50, 42, 2.); shaft(W, -240, Y, 170, 34, 1.7)
    for i, z in enumerate(np.arange(-170, 300, 7.2)):
        if rnd.random() < .5:
            wagon(W, -182, z, 0, rnd.randint(0, 3))
    for z in np.arange(-180, 290, 10):
        if rnd.random() < .55:
            cargo(W, -172 + rnd.uniform(-2, 2), z, rnd.randint(0, 3))
    track(W, -182, -186, 326)
    # ---- cais 38 a 41, rio abaixo
    E = kit('south'); S = lambda *a: sign(E, *a)
    for z, t in ((410, 'BERTH 38'), (526, 'BERTH 39'), (642, 'BERTH 40')):
        shed(E, 78, z + 50, 0, 34, 100, 1, 7.4); E.box('sign', 60.7, Y + 6.6, z, .1, .9, 8); S(t, .55, 60.6, Y + 6.35, z, F)
    warehouse(E, 128, 380, F, 70, 30, 4, 5, 3.5); warehouse(E, 130, 480, F, 84, 30, 3, 6, 3.6); shed(E, 128, 590, F, 80, 30, 4, 7.4); shaft(E, 176, Y, 430, 40, 1.9)
    for z in np.arange(330, 690, 7.2):
        if rnd.random() < .55:
            wagon(E, 108, z, 0, rnd.randint(0, 3))
    track(E, 108, 310, 700); telegraph(E, [(104, z) for z in range(312, 700, 45)])
