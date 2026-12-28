"""Marcos da Paris de 1901, em metros, base em z = 0.

  python3 marcos.py <pasta bruta> [nomes]

  trocadero   palácio de 1878 (Davioud), demolido em 1935: rotunda, duas torres de 82 m e alas em arco de 430 m
  arco        Arco do Triunfo: 49,5 m de altura, 45 x 22 m, vão central de 29 m
  roda        Grande Roue de 1900: 93 m de diâmetro, 40 cabines
  galeria     Galerie des Machines de 1889: 420 x 115 m, 48 m de altura
  hangar      hangar do Aéro-Club em Saint-Cloud, com as portas de correr abertas
  invalidos   domo dourado dos Inválidos, 107 m
  coracao     Sacré-Cœur ainda em obra, sem o campanário
  carro       Panhard aberto de 1906, do tipo usado para seguir o 14-Bis
"""
import math
import sys

from base import *  # noqa: F403

V = Vector
PED = Mat('d6c7a4', .86, 0, 'pedra')
PEDE = Mat('bda985', .88, 0, 'pedra')
PEDC = Mat('e2d6b8', .84, 0, 'pedra')
TIJ = Mat('b06a4a', .85, 0, 'tijolo')
ZIN = Mat('6d7880', .45, .4, 'zinco')
ARD = Mat('4a4e58', .6, 0, 'zinco')
OURO = Mat('d2a544', .28, 1, 'ouro')
VID = Mat('2a3238', .1, 0, 'vidro')
VIDC = Mat('9fb0b4', .16, 0, 'vidro')
BRONZE = Mat('5d7466', .5, .5, 'aco')
MADV = Mat('6f5a3e', .8, 0, 'pinho')
MADC = Mat('a58a62', .8, 0, 'pinho')
LONA = Mat('cfc4a6', .85, 0, 'seda')
VERM = Mat('7c1f17', .3, 0, 'nada')
PRETO = Mat('141414', .4, 0, 'nada')
FERROV = Mat('6d6a55', .5, .5, 'aco')


def bloco(c, t, mat=PED, rot=0, ch=0.0):
    return cx(c, t, mat, ch, (0, 0, rot) if rot else None, 1)


def arco_vao(c, w, h, prof, mat, moldura=PEDC, rot=0, lados=10, esp=.35):
    """Vão em arco: fundo escuro e aduelas claras em volta. c = centro da soleira, na face."""
    c = V(c)
    r = w / 2
    pts = [(-r, 0)] + [(-r * math.cos(math.pi * k / lados), h - r + r * math.sin(math.pi * k / lados)) for k in range(lados + 1)] + [(r, 0)]
    q = Matrix.Rotation(rot, 4, 'Z')
    obs = [M.novo(nm(), [c + q @ V((x, -.03, z)) for x, z in pts], [tuple(range(len(pts)))], mat, False)]
    fora = [(x * (1 + esp / r), z if i in (0, len(pts) - 1) else h - r + (z - h + r) * (1 + esp / r)) for i, (x, z) in enumerate(pts)]
    vs = [c + q @ V((x, y, z)) for y in (-.04, -.22) for lst in (pts, fora) for x, z in lst]
    n = len(pts)
    fs = []
    for i in range(n - 1):
        fs += [(2 * n + i, 2 * n + i + 1, 3 * n + i + 1, 3 * n + i), (n + i, 3 * n + i, 3 * n + i + 1, n + i + 1), (i, i + 1, 2 * n + i + 1, 2 * n + i)]
    obs.append(M.virar(M.novo(nm(), vs, fs, moldura, False)))
    return obs


def telhado(c, w, d, h, mat=ARD, rot=0, cume=.5):
    c, q = V(c), Matrix.Rotation(rot, 4, 'Z')
    a, b, k = w / 2, d / 2, w / 2 * cume
    vs = [c + q @ V(p) for p in ((-a, -b, 0), (a, -b, 0), (a, b, 0), (-a, b, 0), (-k, 0, h), (k, 0, h))]
    return [M.virar(M.novo(nm(), vs, [(0, 1, 5, 4), (1, 2, 5), (2, 3, 4, 5), (3, 0, 4), (3, 2, 1, 0)], mat, False))]


def galeria(p, w, d, h, n, mat, rot=0, andares=1, rico=True):
    """Corpo de edifício com arcadas dos dois lados. p = centro da base."""
    p, q = V(p), Matrix.Rotation(rot, 4, 'Z')
    obs = [bloco(p + V((0, 0, h / 2)), (w, d, h), mat, rot)]
    hf = h / andares
    for s, r in ((-1, 0), (1, math.pi)):
        for a in range(andares):
            for k in range(n):
                x = -w / 2 + (k + .5) * w / n
                obs += arco_vao(p + q @ V((x, s * d / 2, a * hf + hf * .1)), w / n * .58, hf * .74, 0, VID, PEDC if (k % 2 or not rico) else TIJ, rot + r, 6)
            obs.append(bloco(p + q @ V((0, s * d / 2, (a + 1) * hf - .3)), (w + .4, .7, .5), PEDC, rot))
        for k in range(n + 1):
            obs.append(bloco(p + q @ V((-w / 2 + k * w / n, s * (d / 2 + .1), h / 2)), (w / n * .16, .5, h), PEDC, rot))
    return obs


def trocadero():
    """Frente em -Y (Sena). Rotunda no centro."""
    M.limpar(); P = M.Pacote()
    o = []
    R = 29
    o.append(torno([(0, 0), (0, R + 6), (2.4, R + 6), (2.4, R + 5.2), (9.4, R + 5.2), (9.4, R + 6), (10.4, R + 6), (10.4, R + 5), (19, R + 5), (19, R + 6), (20.2, R + 6), (20.2, R), (33, R), (33, R + 1.2), (34.4, R + 1.2), (34.4, R - 1.5)], PED, (0, 0, 0), (0, 0, 1), 64, False, 25))
    n = 34
    for a, (z, h, w) in enumerate(((2.6, 6.2, 2.9), (10.6, 7.8, 3.3))):
        for k in range(n):
            t = math.pi + math.pi * (k + .5) / n * 1.28 - math.pi * .14
            c, s = math.cos(t), math.sin(t)
            rr = R + (5.25 if a == 0 else 5.05)
            o += arco_vao((c * rr, s * rr, z), w, h, 0, VID, (PEDC, TIJ)[a], t + math.pi / 2, 8, .5)
            t2 = t + math.pi / n * .64
            o.append(cil((math.cos(t2) * (rr + .3), math.sin(t2) * (rr + .3), z), (math.cos(t2) * (rr + .3), math.sin(t2) * (rr + .3), z + h * .72), .38, PEDC, 8))
    for k in range(9):
        t = math.pi + math.pi * (k + .5) / 9
        o += arco_vao((math.cos(t) * (R + .05), math.sin(t) * (R + .05), 22.2), 6.2, 9.6, 0, VID, TIJ, t + math.pi / 2, 12, .8)
        for j in (-1, 0, 1):
            t2 = t + j * .05
            o.append(cil((math.cos(t2) * (R + .2), math.sin(t2) * (R + .2), 22.2), (math.cos(t2) * (R + .2), math.sin(t2) * (R + .2), 30.6), .14, PEDC, 5))
        t3 = t + math.pi / 18
        p = V((math.cos(t3) * (R + .9), math.sin(t3) * (R + .9), 0))
        o += [bloco(p + V((0, 0, 28)), (2, 2, 17), PED, t3), bloco(p + V((0, 0, 37.4)), (2.6, 2.6, 1), PEDC, t3)]
        o += [torno([(0, 1.0), (2.6, 1.0), (2.6, 1.3), (5.0, .1), (5.4, 0)], ZIN, p + V((0, 0, 37.9)), (0, 0, 1), 8)]
    dome = [(34.0, R - .6)] + [(34 + 15 * math.sin(a), (R - .8) * math.cos(a) ** .92) for a in [k * 1.571 / 12 for k in range(1, 11)]] + [(49.4, 5.2), (52.6, 5.2), (52.6, 5.8), (53.2, 5.8), (56.4, 1.2), (57, 0)]
    o.append(torno(dome, ZIN, (0, 0, 0), (0, 0, 1), 64, False, 30))
    for k in range(32):
        t = k * 6.2832 / 32
        o.append(M.tubo(nm(), [V((math.cos(t) * (r + .1), math.sin(t) * (r + .1), z)) for z, r in dome[1:11:2]], .22, ZIN, 4))
    for k in range(12):
        t = k * 6.2832 / 12
        o += arco_vao((math.cos(t) * 5.25, math.sin(t) * 5.25, 49.7), 1.5, 2.6, 0, VID, PEDC, t + math.pi / 2, 6, .2)
    o += [cil((0, 0, 57), (0, 0, 59), .3, OURO, 8), torno([(0, .2), (1.2, .9), (2.6, .7), (4.6, .25), (5, 0)], OURO, (0, 0, 58.6), (0, 0, 1), 10)]
    # torres
    for s in (-1, 1):
        c = V((s * 33.5, 4, 0))
        o += [bloco(c + V((0, 0, 33)), (8.6, 8.6, 66)), bloco(c + V((0, 0, 1.5)), (10.4, 10.4, 3), PEDE), bloco(c + V((0, 0, 66.3)), (10.4, 10.4, 1), PEDC), bloco(c + V((0, 0, 35)), (9.2, 9.2, .8), PEDC)]
        for z in (17, 48):
            o.append(bloco(c + V((0, 0, z)), (9.0, 9.0, .6), PEDC))
        for f in range(4):
            r = f * math.pi / 2
            q = Matrix.Rotation(r, 4, 'Z')
            for sx in (-1, 1):
                o.append(bloco(c + q @ V((sx * 3.7, -4.35, 33)), (1.2, .5, 65), PEDC, r))
            for z, h, k in ((4, 10, 1), (20, 12, 2), (38, 8.4, 2), (50, 13.5, 3)):
                for j in range(k):
                    x = (j - (k - 1) / 2) * (6.0 / k)
                    o += arco_vao(c + q @ V((x, -4.32, z)), 6.0 / k * .66, h, 0, VID, TIJ if z > 40 else PEDC, r, 8, .3)
            for sx in (-1, 1):
                o.append(torno([(0, .7), (3, .7), (3, .95), (5.4, .1), (5.6, 0)], ZIN, c + q @ V((sx * 4.4, -4.4, 66.8)), (0, 0, 1), 8))
        o += [torno([(0, 4.6), (1.5, 4.5), (4, 4.0), (6.6, 2.9), (8.4, 1.7), (8.4, 1.9), (10.6, 1.9), (10.6, 2.2), (13, .8), (14.6, 0)], OURO, c + V((0, 0, 66.8)), (0, 0, 1), 16, False, 30), cil(c + V((0, 0, 81)), c + V((0, 0, 84)), .16, OURO, 6)]
    # alas em arco, com pavilhões
    Rw = 172
    for s in (-1, 1):
        cc = V((s * 38, -Rw + 10, 0))
        m = 22
        for k in range(m):
            t = math.pi / 2 - s * (k + .5) / m * 1.02
            p = cc + V((math.cos(t) * Rw, math.sin(t) * Rw, 0))
            rot = t - math.pi / 2
            L = Rw * 1.02 / m + .25
            o += galeria(p, L, 15, 12.5, 2, PED, rot)
            o += [bloco(p + V((0, 0, 1)), (L, 18, 2), PEDE, rot), bloco(p + V((0, 0, 13)), (L, 15.8, .9), PEDC, rot)]
            q = Matrix.Rotation(rot, 4, 'Z')
            vs = [p + q @ V(v) for v in ((-L / 2, -7.4, 13.4), (L / 2, -7.4, 13.4), (L / 2, 7.4, 13.4), (-L / 2, 7.4, 13.4), (-L / 2, -3, 16.4), (L / 2, -3, 16.4), (L / 2, 3, 16.4), (-L / 2, 3, 16.4))]
            o.append(M.virar(M.novo(nm(), vs, [(0, 1, 5, 4), (2, 3, 7, 6), (4, 5, 6, 7), (1, 2, 6, 5), (3, 0, 4, 7)], ZIN, False)))
        for u, w in ((.035, 24), (1.02, 30)):
            t = math.pi / 2 - s * u
            p = cc + V((math.cos(t) * Rw, math.sin(t) * Rw, 0))
            rot = t - math.pi / 2
            o += galeria(p, w, w * .92, 17, 3, PED, rot)
            o += [bloco(p + V((0, 0, 17.6)), (w + 1.4, w * .92 + 1.4, 1.2), PEDC, rot), bloco(p + V((0, 0, 1.2)), (w + 2, w * .92 + 2, 2.4), PEDE, rot)]
            q4 = [(18.2, w * .60), (20, w * .585), (23.4, w * .5), (26, w * .36), (27.4, w * .24), (27.4, w * .28), (28.2, w * .28), (28.2, 0)]
            ob = torno(q4, ZIN, p, (0, 0, 1), 4, False, 20)
            ob.data.transform(Matrix.Translation(p) @ Matrix.Rotation(rot + math.pi / 4, 4, 'Z') @ Matrix.Translation(-p)); ob.data.shade_flat()
            o.append(ob)
    # cascata descendo para o Sena
    for k in range(8):
        o.append(bloco((0, -42 - k * 6, -1.2 - k * 1.3), (22 - k * .3, 6.2, 3.0), PEDC if k % 2 else PED))
        o.append(bloco((0, -42.6 - k * 6, .34 - k * 1.3), (17 - k * .3, 5.2, .08), VIDC))
        for s in (-1, 1):
            o += [bloco((s * 11.4, -42 - k * 6, .4 - k * 1.3), (1.6, 6.2, 2.6), PEDC), torno([(0, .5), (.3, .3), (1, .7), (1.5, .9), (1.6, .7)], PEDC, (s * 11.4, -42 - k * 6, 1.7 - k * 1.3), (0, 0, 1), 8)]
    P.no('trocadero', o)
    P.assar([['trocadero']], 16, 8, False).gravar(SAIDA / 'trocadero.glb')


def arco():
    M.limpar(); P = M.Pacote(); o = []
    W, D, H = 44.8, 22.2, 49.5
    vao, alt = 14.6, 29.2
    pw = (W - vao) / 2
    lat, latalt = 8.4, 18.7
    pd = (D - lat) / 2
    for sx in (-1, 1):
        for sy in (-1, 1):
            o.append(bloco((sx * (vao / 2 + pw / 2), sy * (lat / 2 + pd / 2), 17.3), (pw, pd, 34.6)))
            o.append(bloco((sx * (vao / 2 + pw / 2), sy * (lat / 2 + pd / 2), 2.2), (pw + 1.0, pd + 1.0, 4.4), PEDE))
        o.append(bloco((sx * (vao / 2 + pw / 2), 0, (latalt + 34) / 2 + 1), (pw, lat, 34 - latalt + 2)))
        for sy in (-1, 1):      # grupos escultóricos
            g = V((sx * (vao / 2 + pw / 2), sy * (D / 2 + .7), 4.4))
            for k, (dx, h, r) in enumerate(((-2, 6.4, 1.1), (0, 9.4, 1.25), (2, 7.0, 1.1), (-1, 5, 1.0), (1.2, 4.6, 1.0))):
                o.append(torno([(0, r * .9), (h * .35, r), (h * .6, r * .75), (h * .78, r * .9), (h * .86, r * .35), (h * .93, r * .5), (h, 0)], PEDC, g + V((dx, 0, 0)), (0, 0, 1), 9))
            o += [bloco(g + V((0, -sy * .3, 14)), (8.6, .7, 3.6), PEDC)]
            for k in range(9):
                o.append(torno([(0, .45), (1.6, .5), (2.3, .3), (2.9, .3), (3.1, 0)], PEDC, g + V((-3.7 + k * .92, sy * .05, 12.5)), (0, 0, 1), 6))
        o += arco_vao((sx * W / 2, 0, 0), lat, latalt, 0, PRETO, PEDC, sx * math.pi / 2, 14, 1.1) if False else []
    N = 20      # intradorso da abóbada
    r = vao / 2
    zc = alt - r
    vs = []
    for y in (-D / 2, D / 2):
        for k in range(N + 1):
            t = math.pi * k / N
            vs.append((-math.cos(t) * r, y, zc + math.sin(t) * r))
        for k in range(N + 1):
            vs.append((-r + 2 * r * k / N, y, 35))
    n = 2 * (N + 1)
    fs = []
    for k in range(N):
        fs += [(k, k + 1, n + k + 1, n + k), (k, N + 1 + k, N + 2 + k, k + 1), (n + k + 1, n + N + 2 + k, n + N + 1 + k, n + k)]
    o.append(M.novo(nm(), vs, fs, PED, False))
    for sy in (-1, 1):
        for k in range(21):
            t = math.pi * k / 20
            o.append(cx((-math.cos(t) * (r + .8), sy * (D / 2 + .1), zc + math.sin(t) * (r + .8)), (1.5, .5, 1.1), PEDC, .06, (0, t + math.pi / 2 if False else math.pi - t, 0), 1))
        for sx in (-1, 1):
            o.append(torno([(0, .9), (2.4, 1.1), (4, .8), (5.4, .4), (6.4, .5), (7, 0)], PEDC, (sx * 6.6, sy * (D / 2 + .1), 27.6), (sx * -.5, 0, 1), 8))
    o += [bloco((0, 0, 35.6), (W + .6, D + .6, 2.4), PEDC), bloco((0, 0, 37.4), (W + 3.2, D + 3.2, 1.1), PEDC), bloco((0, 0, 42.6), (W - .4, D - .4, 9.4)), bloco((0, 0, 47.6), (W + 1.2, D + 1.2, .9), PEDC), bloco((0, 0, 48.7), (W + .2, D + .2, 1.6), PED)]
    for s in (-1, 1):
        for k in range(60):
            o.append(torno([(0, .28), (.9, .32), (1.4, .18), (1.75, .2), (1.9, 0)], PEDC, (-W / 2 + (k + .5) * W / 60, s * (D / 2 + .34), 34.6), (0, 0, 1), 5))
        for k in range(16):
            o.append(torno([(-.2, 0), (-.2, .95), (.05, 1.0), (.12, .7), (.2, .6), (.2, 0)], PEDC, (-W / 2 + (k + .5) * W / 16, s * (D / 2 - .1), 42.8), (0, s, 0), 14))
            o.append(bloco((-W / 2 + k * W / 16, s * (D / 2), 42.8), (.7, .5, 7.6), PEDC))
        for k in range(8):
            o.append(torno([(-.2, 0), (-.2, .95), (.05, 1.0), (.12, .7), (.2, .6), (.2, 0)], PEDC, (s * (W / 2 - .1), -D / 2 + (k + .5) * D / 8, 42.8), (s, 0, 0), 14))
        for k in range(30):
            o.append(bloco((-W / 2 + (k + .5) * W / 30, s * (D / 2 + 1.1), 36.6), (.55, .9, .5), PED))
    P.no('arco', o)
    P.assar([['arco']], 16, 6, False).gravar(SAIDA / 'arco.glb')


def roda_grande():
    """Eixo em X; o aro gira no navegador."""
    M.limpar(); P = M.Pacote(); o = []
    H, R = 52, 46.5
    for s in (-1, 1):
        x = s * 9
        for sy in (-1, 1):
            a, b = V((x + s * 5, sy * 22, 0)), V((x, sy * 1.6, H))
            for d in (-1, 1):
                q0, q1 = a + V((0, d * 1.8, 0)), b + V((0, d * .7, 0))
                o.append(vara(q0, q1, .34, FERROV, 4))
            for k in range(12):
                u, v = k / 12, (k + 1) / 12
                p = lambda t, d: (a.lerp(b, t)) + V((0, d * (1.8 - 1.1 * t), 0))
                o += [vara(p(u, -1), p(v, 1), .12, FERROV, 4), vara(p(u, 1), p(v, -1), .12, FERROV, 4)]
        for z in (.28, .55, .8):
            y = 22 - 20.4 * z
            o.append(vara((x + s * 5 * (1 - z), -y, H * z), (x + s * 5 * (1 - z), y, H * z), .22, FERROV, 4))
        o.append(cil((x - 1, 0, H), (x + 1, 0, H), 1.6, FERROV, 16, .1))
    o.append(cil((-10, 0, H), (10, 0, H), .75, ACOE, 16))
    for sx in (-1, 1):
        o += galeria((sx * 14, 0, 0), 9, 52, 7, 2, PED, 0)
        o += telhado((sx * 14, 0, 7), 9.6, 53, 3, ZIN)
    P.no('base', o)
    w = []
    N = 40
    for s in (-1, 1):
        x = s * 5.4
        for r, g in ((R, .3), (R - 5.2, .24)):
            w.append(M.tubo(nm(), [V((x, math.cos(k * 6.28319 / 80) * r, H + math.sin(k * 6.28319 / 80) * r)) for k in range(81)], g, FERROV, 4))
        for k in range(80):
            t0, t1 = k * 6.28319 / 80, (k + 1) * 6.28319 / 80
            ra, rb = (R, R - 5.2) if k % 2 else (R - 5.2, R)
            w.append(vara((x, math.cos(t0) * ra, H + math.sin(t0) * ra), (x, math.cos(t1) * rb, H + math.sin(t1) * rb), .11, FERROV, 4))
        for k in range(80):
            t = k * 6.28319 / 80
            w.append(vara((s * 7.2, math.cos(t) * 1.2, H + math.sin(t) * 1.2), (x, math.cos(t) * (R - 5.2), H + math.sin(t) * (R - 5.2)), .035, ACO, 3))
    for k in range(80):
        t = k * 6.28319 / 80
        for r in (R, R - 5.2):
            w.append(vara((-5.4, math.cos(t) * r, H + math.sin(t) * r), (5.4, math.cos(t) * r, H + math.sin(t) * r), .11, FERROV, 4))
    P.no('aro', w, (0, 0, H))
    c = [bloco((0, 0, -2.6), (8.4, 3.6, 2.8), Mat('6b2a1c', .4), 0, .2), bloco((0, 0, -1.0), (8.8, 4.0, .4), ZIN, 0, .15), bloco((0, 0, -4.1), (8.6, 3.8, .3), ACOE)]
    for sy in (-1, 1):
        for k in range(5):
            c.append(bloco((-3.3 + k * 1.65, sy * 1.81, -2.3), (1.25, .04, 1.3), VID))
        c += [vara((sy * 3.4, 0, -.9), (sy * 3.4, 0, 0), .12, ACOE, 5)]
    P.no('cabine', c)
    P.assar([['base'], ['aro'], ['cabine']], 12, 5, False).gravar(SAIDA / 'roda.glb')


def galeria_maquinas():
    """Eixo comprido em X."""
    M.limpar(); P = M.Pacote(); o = []
    L, W, H = 420, 115, 45
    def perfil(k, n, esc=1.0):
        t = -1 + 2 * k / n
        return t * W / 2 * esc, H * (1 - abs(t) ** 2.35) ** .62 * esc
    n = 24
    for f in range(21):
        x = -L / 2 + L * f / 20
        for e in (1.0, .955):
            o.append(M.tubo(nm(), [V((x, *perfil(k, n, e))) for k in range(n + 1)], .5, FERROV, 4))
        if f < 20:
            g = [[(x + .4 + (L / 20 - .8) * u, *perfil(k, n, .995)) for u in (0, 1)] for k in range(n + 1)]
            ob = pano(g, VIDC if f % 1 == 0 else ZIN, .05); o.append(ob)
            for k in range(1, n):
                y, z = perfil(k, n)
                o.append(vara((x, y, z), (x + L / 20, y, z), .22 if k % 3 else .42, FERROV, 4))
    for s in (-1, 1):
        ps = [perfil(k, n, .99) for k in range(n + 1)]
        o.append(M.virar(M.novo(nm(), [(s * L / 2, y, z) for y, z in ps], [tuple(range(n + 1))], VIDC, False)))
        for k in range(1, n):
            y, z = perfil(k, n)
            o.append(vara((s * (L / 2 + .1), y, 0), (s * (L / 2 + .1), y, z), .3 if k % 2 else .2, FERROV, 4))
        for z in (9, 15, 21, 27, 33, 39):
            y = max(abs(perfil(k, n)[0]) for k in range(n + 1) if perfil(k, n)[1] >= z)
            o.append(vara((s * (L / 2 + .1), -y, z), (s * (L / 2 + .1), y, z), .22, FERROV, 4))
        o += galeria((0, s * (W / 2 + 8), 0), L, 17, 14, 40, PED, 0, 1)
        o.append(bloco((0, s * (W / 2 + 8), 14.4), (L + 1, 18, .8), PEDC)); o += telhado((0, s * (W / 2 + 8), 14.8), L, 18, 3.4, ZIN, 0, .98)
    P.no('galeria', o)
    P.assar([['galeria']], 10, 10, False).gravar(SAIDA / 'galeria.glb')


def hangar():
    """Eixo em Y, boca em +Y. Cabe o Nº 6 cheio: 38 x 11 x 13 m."""
    M.limpar(); P = M.Pacote(); o = []
    L, W, H = 40, 11.5, 11.5
    for s in (-1, 1):
        n = int(L / .3)
        for k in range(n):
            y = -L / 2 + (k + .5) * L / n
            o.append(bloco((s * W / 2, y, H / 2), (.05, L / n - .012, H), MADV if (k * 7) % 5 else MADC))
        for k in range(9):
            y = -L / 2 + k * L / 8
            o += [bloco((s * (W / 2 - .15), y, H / 2), (.22, .22, H), MADC), vara((s * (W / 2 - .15), y, H * .55), (s * (W / 2 + 2.6), y, 0), .09, MADC, 4)]
        for z in (.4, 4, 8, H - .1):
            o.append(bloco((s * (W / 2 - .12), 0, z), (.16, L, .18), MADC))
    n = int(W / .3)
    for k in range(n):
        x = -W / 2 + (k + .5) * W / n
        h = H + 2.8 * (1 - abs(x) / (W / 2))
        o.append(bloco((x, -L / 2, h / 2), (W / n - .012, .05, h), MADV if (k * 5) % 7 else MADC))
    for s in (-1, 1):
        for j in range(20):
            y0, y1 = -L / 2 - .4 + j * (L + .8) / 20, -L / 2 - .4 + (j + 1) * (L + .8) / 20
            o.append(pano([[(s * (W / 2 + .6) * u, y, H + 2.95 - 3.1 * u + .03 * (j % 2)) for u in (0, .5, 1)] for y in (y0, y1 + .05)], ZIN, .03))
    for k in range(9):
        y = -L / 2 + k * L / 8
        o += [vara((-W / 2, y, H), (W / 2, y, H), .09, MADC, 4), vara((-W / 2, y, H), (0, y, H + 2.8), .09, MADC, 4), vara((W / 2, y, H), (0, y, H + 2.8), .09, MADC, 4), vara((0, y, H), (0, y, H + 2.8), .06, MADC, 4), vara((-W / 4, y, H), (-W / 4, y, H + 1.4), .06, MADC, 4), vara((W / 4, y, H), (W / 4, y, H + 1.4), .06, MADC, 4)]
    for s in (-1, 1):       # portas de lona em trilho
        x0 = s * (W / 2 + 2.95)
        o += [pano([[(x0 - 2.9 + 5.8 * u, L / 2 + .3 + .1 * math.sin(u * 22), z) for u in [k / 16 for k in range(17)]] for z in (.2, 4, 8, H)], LONA, .03)]
        for z in (.2, H * .5, H):
            o.append(bloco((x0, L / 2 + .24, z), (5.9, .12, .16), MADC))
        for x in (-2.9, 0, 2.9):
            o.append(bloco((x0 + x, L / 2 + .22, H / 2), (.14, .14, H), MADC))
    o += [bloco((0, L / 2 + .15, H + .25), (W + 12, .3, .35), MADC), bloco((0, 0, .03), (W, L, .08), MADV)]
    # tonéis do gerador de hidrogênio ao lado
    for k in range(5):
        c = V((W / 2 + 6 + (k % 2) * 2.2, -12 + k * 2.4, 0))
        o.append(torno([(0, 0), (0, .8), (.15, .86), (1, .98), (1.85, .86), (2, .8), (2, 0)], MADC, c, (0, 0, 1), 18))
        for z in (.3, .75, 1.3, 1.7):
            o.append(torno([(z - .04, .93), (z + .04, .95), (z + .04, .99), (z - .04, .99)], ACOE, c, (0, 0, 1), 18, True))
        o.append(curva([c + V((0, 0, 2)), c + V((0, 0, 2.6)), c + V((-1.5, 0, 2.7)), c + V((-3, 0, 2.2))], .08, ACO, 6, 4))
    P.no('hangar', o)
    P.assar([['hangar']], 24, 4, False).gravar(SAIDA / 'hangar.glb')


def cupula(c, r, z, h, mat, nerv=16, cor2=None):
    c = V(c)
    p = [(z + h * math.sin(a) , r * math.cos(a) ** .9) for a in [k * 1.4 / 12 for k in range(13)]]
    o = [torno(p, mat, c, (0, 0, 1), 40, False, 40)]
    for k in range(nerv):
        t = k * 6.2832 / nerv
        o.append(M.tubo(nm(), [c + V((math.cos(t) * (q[1] + .1), math.sin(t) * (q[1] + .1), q[0])) for q in p[::2]], r * .022, cor2 or mat, 4))
    return o


def invalidos():
    M.limpar(); P = M.Pacote(); o = []
    o += [bloco((0, 0, 15), (56, 56, 30)), bloco((0, 0, 30.4), (58, 58, 1.2), PEDC)] 
    for f in range(4):
        q = Matrix.Rotation(f * math.pi / 2, 4, 'Z')
        for a in range(2):
            for k in range(7):
                o += arco_vao(q @ V((-21 + k * 7, -28, 2 + a * 14)), 2.8, 9, 0, VID, PEDC, f * math.pi / 2, 6, .4)
                o.append(cil(q @ V((-24.5 + k * 7, -28.6, 1 + a * 14)), q @ V((-24.5 + k * 7, -28.6, 13.4 + a * 14)), .75, PEDC, 10))
    o.append(torno([(31, 17.5), (33, 17.5), (33, 16), (49, 16), (49, 17.4), (50.4, 17.4), (50.4, 14.6), (58, 14.6), (58, 15.4), (59, 15.4), (59, 13)], PED, (0, 0, 0), (0, 0, 1), 48, False, 25))
    for k in range(24):
        t = (k + .5) * 6.2832 / 24
        e = V((math.cos(t), math.sin(t), 0))
        if k % 2:
            o += arco_vao(e * 16.05 + V((0, 0, 35)), 2.7, 11, 0, VID, PEDC, t + math.pi / 2, 8, .35)
            o += arco_vao(e * 14.65 + V((0, 0, 51.4)), 1.9, 5, 0, VID, PEDC, t + math.pi / 2, 8, .3)
        for d in (-.07, .07):
            u = V((math.cos(t + d), math.sin(t + d), 0))
            if not k % 2:
                o.append(cil(u * 17 + V((0, 0, 33)), u * 17 + V((0, 0, 48.6)), .7, PEDC, 10))
    o += cupula((0, 0, 0), 13.6, 58.6, 19, Mat('8d8a7c', .5, .3, 'zinco'), 12, OURO)
    for k in range(12):
        t = (k + .5) * 6.2832 / 12
        for j in (.25, .55, .85):
            a = j * 1.4
            o.append(torno([(0, 1.1 - j * .5), (.25, .9 - j * .5), (.3, 0)], OURO, V((math.cos(t) * 13.7 * math.cos(a) ** .9, math.sin(t) * 13.7 * math.cos(a) ** .9, 58.6 + 19 * math.sin(a))), (math.cos(t) * math.cos(a), math.sin(t) * math.cos(a), math.sin(a)), 8))
    o.append(torno([(76, 3.6), (77.6, 3.6), (77.6, 2.7), (86, 2.4), (86, 3.2), (87, 3), (91, 1.4), (101, .3), (107, 0)], OURO, (0, 0, 0), (0, 0, 1), 16, False, 30))
    P.no('domo', o)
    P.assar([['domo']], 14, 6, False).gravar(SAIDA / 'invalidos.glb')


def coracao():
    M.limpar(); P = M.Pacote(); o = []
    BR = Mat('ece6d6', .8, 0, 'pedra')
    o += [bloco((0, 0, 14), (34, 80, 28), BR), bloco((0, -38, 8), (38, 12, 16), BR), bloco((0, 0, 3), (52, 84, 6), PEDC)]
    for s in (-1, 1):
        for y in (-20, 8):
            o.append(torno([(24, 5.6), (36, 5.4), (36, 6), (37, 5.8), (42, 5), (47, 3.4), (50, 1.4), (51, 1.2), (53, 0)], BR, (s * 14, y, 0), (0, 0, 1), 20, False, 30))
            for k in range(8):
                t = k * .7854
                o += arco_vao((s * 14 + math.cos(t) * 5.55, y + math.sin(t) * 5.55, 27), 1.7, 7, 0, VID, PEDC, t + math.pi / 2, 6, .25)
    o.append(torno([(26, 11.4), (44, 11.2), (44, 12.4), (45.6, 12.2), (52, 11.4), (60, 9.2), (68, 5.8), (72, 3.2), (72, 3.6), (77, 3.2), (80, 1.6), (83, 0)], BR, (0, -6, 0), (0, 0, 1), 32, False, 30))
    for k in range(20):
        t = k * 6.2832 / 20
        o += arco_vao((math.cos(t) * 11.4, -6 + math.sin(t) * 11.4, 30), 2.0, 10, 0, VID, PEDC, t + math.pi / 2, 6, .3)
    for k in range(3):
        o += arco_vao((-10 + k * 10, -44, 1), 6, 12, 0, VID, PEDC, 0, 10, .7)
    for z in range(0, 40, 5):       # andaimes da obra
        for a, b in (((-9, 34), (9, 34)), ((9, 34), (9, 50)), ((9, 50), (-9, 50)), ((-9, 50), (-9, 34))):
            o.append(vara((*a, z), (*b, z), .16, MADC, 4))
    for a in ((-9, 34), (9, 34), (9, 50), (-9, 50), (0, 34), (0, 50)):
        o.append(vara((*a, 0), (*a, 41), .2, MADC, 4))
    o.append(bloco((0, 42, 13), (12, 12, 26), BR))
    P.no('coracao', o)
    P.assar([['coracao']], 12, 8, False).gravar(SAIDA / 'coracao.glb')


def carro():
    M.limpar(); P = M.Pacote(); o = []
    for s in (-1, 1):
        o += [cx((s * .4, 0, .62), (.08, 3.1, .1), PRETO, .01), curva([(s * .4, 1.75, .56), (s * .4, 1.35, .47), (s * .4, .95, .58)], .025, ACOE, 6, 4), curva([(s * .4, -.75, .58), (s * .4, -1.2, .47), (s * .4, -1.65, .58)], .025, ACOE, 6, 4)]
        o += [pano([[(s * (.62 + .22 * u), y, z) for u in (0, .5, 1)] for y, z in ((1.9, .72), (1.75, .9), (1.4, .97), (1.05, .86), (.85, .62), (.6, .5), (-.4, .5), (-.6, .62), (-.85, .9), (-1.2, 1.0), (-1.55, .92), (-1.8, .7))], VERM, .02)]
        o += [cil((s * .5, 1.95, .95), (s * .5, 2.12, .95), .12, LATAO, 18, .02), cil((s * .5, 2.12, .95), (s * .5, 2.13, .95), .1, VIDC, 18), cil((s * .72, .72, 1.15), (s * .72, .72, 1.4), .055, LATAO, 10, .01)]
    o += [cx((0, 1.25, .92), (.62, 1.1, .5), VERM, .06), cx((0, 1.86, .9), (.66, .14, .62), LATAO, .03), cx((0, 1.94, .9), (.54, .02, .5), PRETO)]
    for k in range(11):
        o.append(cx((0, 1.955, .68 + k * .045), (.54, .01, .012), LATAO))
    o += [cx((0, .68, .96), (1.0, .05, .7), VERM, .02), cx((0, .1, .72), (1.05, 1.1, .12), MADC, .01), cx((0, -.85, .78), (1.15, 1.2, .3), VERM, .06)]
    for y in (-.18, -1.05):
        o += [cx((0, y, .98), (1.06, .52, .2), COURO, .07), cx((0, y - .28, 1.28), (1.1, .16, .56), COURO, .07, (.16, 0, 0)), cx((0, y - .36, 1.26), (1.16, .05, .62), VERM, .03, (.16, 0, 0))]
        for s in (-1, 1):
            o.append(cx((s * .53, y, 1.12), (.1, .5, .16), COURO, .04))
    o += [vara((.28, .62, .9), (.28, .28, 1.32), .02, LATAO, 8), torno([(math.cos(t) * .016, .2 + math.sin(t) * .016) for t in [k * 6.2832 / 8 for k in range(8)]], FREIXO, (.28, .27, 1.33), (0, -.72, .7), 30, True, 80)]
    for k in range(4):
        t = k * 1.571
        o.append(vara((.28, .275, 1.325), V((.28, .27, 1.33)) + V((math.cos(t) * .2, math.sin(t) * .14, math.sin(t) * .144)), .009, LATAO, 5))
    o += [vara((.62, .5, .7), (.66, .42, 1.15), .012, LATAO, 6), vara((.7, .42, .7), (.74, .34, 1.12), .012, LATAO, 6)]
    P.no('corpo', o)
    r = []
    c = V((0, 0, 0))
    rr = .42
    r.append(torno([(math.cos(t) * .045, rr - .045 + math.sin(t) * .045) for t in [k * 6.2832 / 10 for k in range(10)]], Mat('cfc8b8', .75, 0, 'borracha'), c, (1, 0, 0), 32, True, 80))
    r.append(torno([(-.035, .3), (-.035, .345), (.035, .345), (.035, .3)], VERM, c, (1, 0, 0), 32, True))
    for k in range(12):
        t = k * 6.2832 / 12
        r.append(vara((0, math.cos(t) * .05, math.sin(t) * .05), (0, math.cos(t) * .31, math.sin(t) * .31), .022, VERM, 6, .016))
    r += [cil((-.08, 0, 0), (.08, 0, 0), .075, LATAO, 14, .015)]
    P.no('roda', r)
    P.assar([['corpo'], ['roda']], 20, 1, False).gravar(SAIDA / 'carro.glb')


TUDO = dict(trocadero=trocadero, arco=arco, roda=roda_grande, galeria=galeria_maquinas, hangar=hangar, invalidos=invalidos, coracao=coracao, carro=carro)
CAM = dict(trocadero=((110, -210, 90), (0, -10, 20), 32), arco=((52, -70, 40), (0, 0, 24), 35), roda=((90, 80, 50), (0, 0, 50), 28), galeria=((260, -210, 110), (0, 0, 10), 30),
           hangar=((22, 46, 14), (0, 6, 5), 32), invalidos=((90, -120, 70), (0, 0, 50), 32), coracao=((70, -110, 60), (0, 0, 35), 32), carro=((3.6, 4.6, 2.2), (0, 0, .8), 40))
if __name__ == '__main__':
    for k in [a for a in sys.argv[1:] if a in TUDO] or list(TUDO):
        TUDO[k]()
        if '--previa' in sys.argv:
            M.previa(str(SAIDA / f'{k}.png'), *CAM[k][:2], (960, 600), 12, CAM[k][2], 40 if k != 'carro' else 1)
