"""Dirigível Nº 6 (1901), 14-Bis (1906) e Demoiselle Nº 20 (1909), em metros, frente em +Y, Z para cima.

  python3 aeronaves.py <pasta bruta>

Medidas:
  Nº 6: invólucro de 33 x 6 m e 630 m³, motor de 4 cilindros e 12 cv refrigerado a água, hélice de 4 m na popa
    ("My Airships", 1904, cap. XIV). Quilha de pinho em seção triangular, 18 m, com cabos de aço de piano.
    O invólucro, o leme de pano e os cabos finos são montados no navegador (src/dirigivel.js).
  14-Bis: 11,5 m de envergadura, corda de 2,5 m, 52 m², 290 kg com piloto, Antoinette V8 de 50 cv.
  Demoiselle: 5,49 m de envergadura, 6,07 m de comprimento, 10,68 m² e 110 kg vazia, Darracq de 2 cilindros.
"""
import math
from base import *  # noqa: F403

V = Vector


def cilindro_motor(p, eixo, r, h, mat=FERRO, aletas=0, topo=LATAO):
    """Cilindro com camisa de latão, cabeçote, vela e porcas."""
    p, e = V(p), V(eixo).normalized()
    obs = [cil(p, p + e * h * .16, r * 1.22, ACO, 18, .004), cil(p + e * h * .14, p + e * h * .86, r, topo, 22, .008)]
    for k in range(aletas):
        a = p + e * h * (.2 + .6 * k / max(1, aletas - 1))
        obs.append(cil(a, a + e * .006, r * 1.35, mat, 20))
    obs += [torno([(0, r * 1.02), (r * .35, r * .9), (r * .6, r * .5), (r * .62, 0)], topo, p + e * h * .86, e, 22),
            cil(p + e * (h * .86 + r * .55), p + e * (h * .86 + r * 1.05), r * .16, Mat('ece7dc', .3), 8), cil(p + e * (h * .86 + r * 1.0), p + e * (h * .86 + r * 1.25), r * .06, LATAO, 6)]
    lado = e.orthogonal().normalized()
    for k in range(6):
        t = k * 1.0472
        q = lado * math.cos(t) + e.cross(lado) * math.sin(t)
        obs.append(cil(p + q * r * 1.12 + e * h * .14, p + q * r * 1.12 + e * (h * .14 + .02), .008, ACO, 6))
    return obs


def cesto(c, rx, ry, h, mat=VIME):
    """Cesto de balão: trama em alto-relevo, borda trançada, montantes e fundo de tábua."""
    c = V(c)
    obs, N = [], 72
    def ponto(t, z, k=0.0):
        n = 3.2
        a, b = math.cos(t), math.sin(t)
        f = 1 - .10 * (1 - z / h)
        return c + V((math.copysign(abs(a) ** (2 / n), a) * (rx * f + k), math.copysign(abs(b) ** (2 / n), b) * (ry * f + k), z))
    linhas = int(h / .026)
    vs, fs = [], []
    for j in range(linhas * 2 + 1):
        z = h * j / (linhas * 2)
        for i in range(N):
            s = 1 if (i // 2 + j // 2) % 2 else -1
            vs.append(ponto(i * 6.2832 / N, z, .007 * s * (1 if j % 2 else .1)))
    for j in range(linhas * 2):
        for i in range(N):
            a, b = j * N + i, j * N + (i + 1) % N
            fs.append((a, b, b + N, a + N))
    fora = M.novo(nm('cesto'), vs, fs, mat)
    M.mod(fora, 'SOLIDIFY', thickness=.02, offset=-1)
    obs.append(M.virar(M.aplicar(fora)))
    for z, r in ((h, .032), (h - .05, .018), (.03, .022)):
        for w in (0, 1):
            pts = [ponto(i * 6.2832 / 60, z + r * .5 * math.sin(i * 1.4 + w * 3.14), r * .4 * math.cos(i * 1.4 + w * 3.14)) for i in range(61)]
            obs.append(M.tubo(nm(), pts, r * .72, COURO if z == h else VIMEE, 6))
    for k in range(8):
        t = (k + .5) * 6.2832 / 8
        obs.append(vara(ponto(t, 0, .016), ponto(t, h + .01, .016), .013, VIMEE))
    obs.append(cx(c + V((0, 0, .012)), (rx * 1.7, ry * 1.7, .022), PINHO, .004))
    return obs


def numero6():
    M.limpar()
    P = M.Pacote()
    q, L = [], 18.0
    y0, y1 = -9.0, 9.0
    baia = 20
    def meia(y):
        u = abs(y) / 9
        return .44 * max(.06, 1 - u ** 2.6)
    def topo(y):
        return .28 * (1 - (abs(y) / 9) ** 3)
    def fundo(y):
        return -.52 * max(.03, 1 - (abs(y) / 9) ** 2.4) + .1 * (abs(y) / 9) ** 4
    ys = [y0 + L * k / baia for k in range(baia + 1)]
    A = [V((-meia(y), y, topo(y))) for y in ys]; B = [V((meia(y), y, topo(y))) for y in ys]; C = [V((0, y, fundo(y))) for y in ys]
    for linha in (A, B, C):
        q.append(M.tubo(nm('l'), linha, .021, PINHO, 6))
    fios = []
    for k in range(baia + 1):
        for a, b in ((A[k], B[k]), (B[k], C[k]), (C[k], A[k])):
            if (a - b).length > .1:
                q.append(vara(a, b, .013, PINHO, 5))
        for p in (A[k], B[k], C[k]):
            q.append(cil(p - V((0, .045, 0)), p + V((0, .045, 0)), .031, ALU, 8, .004))
        if k < baia:
            for a, b, c, d in ((A[k], B[k], A[k + 1], B[k + 1]), (B[k], C[k], B[k + 1], C[k + 1]), (C[k], A[k], C[k + 1], A[k + 1])):
                fios += [vara(a, d, .0022, ACO, 3), vara(b, c, .0022, ACO, 3)]
    P.no('quilha', q + fios)
    # cesto, volante do leme e alavancas
    cy = 6.1
    b = cesto((0, cy, -.78), .42, .46, 1.02)
    b += [cil((0, cy + .52, .1), (0, cy + .52, .62), .022, ACO, 10, .003), cil((0, cy + .44, .62), (0, cy + .56, .64), .03, LATAO, 12, .004)]
    b.append(torno([(math.cos(t) * .014, .19 + math.sin(t) * .014) for t in [k * 6.2832 / 8 for k in range(8)]], FREIXO, (0, cy + .41, .63), (0, 1, .15), 36, True, 80))
    for k in range(5):
        t = k * 6.2832 / 5
        b.append(vara((0, cy + .42, .63), (math.cos(t) * .19, cy + .41, .63 + math.sin(t) * .19), .008, LATAO, 6))
    for x, inc in ((-.3, .1), (-.24, -.05), (.3, .08)):
        b += [vara((x, cy + .4, -.2), (x, cy + .4 + inc, .45), .009, ACO, 8), torno([(-.022, 0), (-.016, .018), (0, .023), (.016, .018), (.022, 0)], Mat('201512', .3), (x, cy + .4 + inc, .46), (0, 0, 1), 12)]
    b += [cil((.34, cy + .2, .28), (.34, cy + .28, .28), .075, LATAO, 24, .006), cil((.34, cy + .195, .28), (.34, cy + .2, .28), .062, Mat('f3ecd8', .4), 24)]
    for s in (-1, 1):
        b.append(vara((s * .45, cy - .5, .27), (s * .45, cy + .55, .27), .018, PINHO))
    for s in (-1, 1):
        x = s * .47
        b += [cx((x, cy + .12, -.12), (.2, .24, .34), Mat('cbbd98', .9, 0, 'nada'), .05), cil((x, cy + .12, .05), (x, cy + .12, .12), .035, VIMEE, 8)]
    P.no('cesto', b)
    # motor Buchet de quatro cilindros, ventilador do balonete, tanque de gasolina e lastro de água
    my, mz = -.4, .3
    m = [cx((0, my, mz + .02), (.34, .98, .1), FREIXO, .012), cx((0, my, mz + .17), (.26, .86, .22), ALU, .05), cil((-.16, my, mz + .16), (.16, my, mz + .16), .05, ACO, 14, .006)]
    for k in range(4):
        m += cilindro_motor((0, my - .3 + .2 * k, mz + .27), (0, 0, 1), .072, .34)
        m += [curva([(.07, my - .3 + .2 * k, mz + .55), (.15, my - .3 + .2 * k, mz + .56), (.19, my - .26 + .2 * k, mz + .5)], .018, COBRE, 8, 3)]
        m += [vara((-.11, my - .3 + .2 * k, mz + .2), (-.11, my - .3 + .2 * k, mz + .66), .007, ACO, 6), cx((-.07, my - .3 + .2 * k, mz + .67), (.11, .022, .016), ACO, .004)]
    m += [cil((.2, my - .42, mz + .5), (.2, my + .42, mz + .5), .032, COBRE, 12, .006), curva([(.2, my - .42, mz + .5), (.24, my - .6, mz + .48), (.26, my - .72, mz + .2), (.26, my - .9, mz - .1)], .03, FERRO, 10, 5)]
    m += [cil((-.05, my + .46, mz + .16), (.05, my + .52, mz + .16), .05, ACO, 12), torno([(0, .06), (0, .205), (.035, .215), (.05, .2), (.05, .06)], FERRO, (0, my + .5, mz + .16), (0, 1, 0), 36, True)]
    for k in range(5):
        t = k * 1.2566
        m.append(vara((0, my + .525, mz + .16), (math.cos(t) * .2, my + .525, mz + .16 + math.sin(t) * .2), .016, FERRO, 6))
    # carburador e magneto
    m += [cil((-.2, my + .1, mz + .1), (-.2, my + .1, mz + .3), .045, LATAO, 16, .008), curva([(-.2, my + .1, mz + .3), (-.2, my + .1, mz + .42), (-.12, my, mz + .5)], .02, COBRE, 8, 4), cx((-.2, my - .22, mz + .13), (.09, .15, .13), Mat('5b1f14', .4, .1), .012)]
    # tanque cilíndrico de latão no alto da quilha e radiador
    m += [torno([(-.52, 0), (-.5, .06), (-.42, .11), (-.36, .12), (.36, .12), (.42, .11), (.5, .06), (.52, 0)], LATAO, (0, my + 1.55, .56), (0, 1, 0), 28)]
    m += [cil((0, my + 1.55, .67), (0, my + 1.55, .71), .03, LATAO, 10, .004)]
    for y in (my + 1.3, my + 1.8):
        m.append(torno([(-.012, .124), (.012, .124), (.012, .13), (-.012, .13)], ACO, (0, y, .56), (0, 1, 0), 28, True)); m += [vara((s * .12, y, .56), (s * .36, y, .27), .01, PINHO) for s in (-1, 1)]
    for k in range(16):
        m.append(cx((0, my - 1.05, mz + .06 + k * .024), (.42, .1, .006), COBRE))
    for x in (-.18, -.06, .06, .18):
        m.append(cil((x, my - 1.05, mz + .03), (x, my - 1.05, mz + .46), .012, LATAO, 8))
    m += [cx((0, my - 1.05, mz + .48), (.44, .12, .05), LATAO, .012), cx((0, my - 1.05, mz + .02), (.44, .12, .05), LATAO, .012), curva([(.16, my - 1.0, mz + .47), (.2, my - .7, mz + .62), (.1, my - .4, mz + .72)], .014, COBRE, 8, 4)]
    # ventilador rotativo e a mangueira de pano que sobe para o balonete
    m += [torno([(-.07, .05), (-.07, .21), (.07, .21), (.07, .05)], ALU, (-.1, my + .85, mz + .14), (1, 0, 0), 30, True), cil((-.18, my + .85, mz + .14), (-.02, my + .85, mz + .14), .03, ACO, 10)]
    for k in range(8):
        t = k * .7854
        m.append(cx((-.1, my + .85 + math.cos(t) * .12, mz + .14 + math.sin(t) * .12), (.1, .13, .006), ALU, 0, (t, 0, 0)))
    m.append(curva([(-.1, my + 1.02, mz + .26), (-.12, my + 1.05, mz + .6), (-.06, my + 1.0, 1.4), (0, my + .8, 2.6)], .07, SEDA, 12, 5))
    for s in (-1, 1):
        for y in (-3.4, 3.4):
            m.append(torno([(-.3, 0), (-.29, .05), (-.24, .075), (.24, .075), (.29, .05), (.3, 0)], LATAO, (s * .3, y, -.06), (0, 1, 0), 22))
    m += [cil((0, my - .5, mz + .16), (0, -8.95, .06), .019, ACO, 10)]
    for y in (-2.2, -3.8, -5.4, -7.0, -8.5):
        f = (y - (my - .5)) / (-8.95 - my + .5)
        z = (mz + .16) * (1 - f) + .06 * f
        m += [cx((0, y, z), (.075, .05, .075), LATAO, .01), vara((-meia(y), y, topo(y)), (0, y, z), .008, PINHO, 5), vara((meia(y), y, topo(y)), (0, y, z), .008, PINHO, 5)]
    P.no('motor', m)
    # hélice de 4 m: pás em leque, seda sobre armação
    h = [cil((0, -9.18, 0), (0, -8.95, 0), .07, ACO, 18, .01)]
    for s in (-1, 1):
        grade = []
        for i in range(9):
            r = .35 + 1.65 * i / 8
            w = .1 + .34 * (r / 2) ** 1.2
            tw = math.radians(52 - 30 * (r / 2))
            grade.append([(u * w * math.cos(tw), -9.06 + u * w * math.sin(tw) * s - .02 * (1 - (2 * abs(u)) ** 2) , s * r) for u in (-.5, -.25, 0, .25, .5)])
        h.append(pano(grade, SEDA, .012))
        h += [vara((0, -9.06, 0), (0, -9.06, s * 1.99), .024, ACO, 8, .008), M.tubo(nm(), [V(g[0]) for g in grade], .009, ACO, 5), M.tubo(nm(), [V(g[-1]) for g in grade], .009, ACO, 5), M.tubo(nm(), [V(p) for p in grade[-1]], .009, ACO, 5)]
        for g in grade[::2]:
            h.append(M.tubo(nm(), [V(p) for p in g], .006, ACO, 4))
    P.no('helice', h, (0, -9.06, 0))
    P.assar([['quilha', 'cesto', 'motor'], ['helice']], 32, .7, False).gravar(SAIDA / 'numero6.glb')
    return q, b, m, h


def asa_caixa(xs, y0, corda, z0, vao, mat, diedro=0, curv=.045):
    """Planos de uma célula Hargrave: dois panos arqueados, com nervuras."""
    obs = []
    for z in (z0, z0 + vao):
        g = []
        for x in xs:
            dz = abs(x) * math.tan(diedro)
            g.append([(x, y0 - corda * u, z + dz + curv * corda * math.sin(math.pi * u ** .8) * .8) for u in (0, .08, .2, .35, .5, .65, .8, .92, 1)])
        obs.append(pano(g, mat, .006))
        obs += [M.tubo(nm(), [V(l[0]) for l in g], .017, PINHO, 6), M.tubo(nm(), [V(l[-1]) for l in g], .012, PINHO, 6)]
        n = max(2, int(abs(xs[-1] - xs[0]) / .3))
        for k in range(n + 1):
            x = xs[0] + (xs[-1] - xs[0]) * k / n
            dz = abs(x) * math.tan(diedro)
            obs.append(M.tubo(nm(), [(x, y0 - corda * u, z + dz + curv * corda * math.sin(math.pi * max(u, 1e-6) ** .8) * .8 - .006) for u in (0, .1, .25, .45, .65, .85, 1)], .0075, PINHO, 4))
    return obs


def quatorze():
    M.limpar()
    P = M.Pacote()
    die = math.radians(10)
    corda, vao = 2.5, 1.55
    ya, za = -.25, 1.55      # bordo de ataque das asas e altura do plano de baixo
    T = math.tan(die)
    for lado, s in (('asa_e', -1), ('asa_d', 1)):
        xs = [s * (.42 + (5.75 - .42) * k / 12) for k in range(13)]
        a = asa_caixa(xs, ya, corda, za, vao, SEDA14, die)
        est = [.42, 2.2, 3.97, 5.75]
        for i, x in enumerate(est):
            dz = x * T
            for u in (.02, .5, .97):
                a.append(vara((s * x, ya - corda * u, za + dz + .05 * (u == .5)), (s * x, ya - corda * u, za + vao + dz + .05 * (u == .5)), .016, PINHO, 6))
            if i:
                a.append(pano([[(s * x, ya - corda * u, za + dz + vao * v + (.1 * math.sin(math.pi * u ** .8))) for u in (0, .25, .5, .75, 1)] for v in (0, .33, .66, 1)], SEDA14, .005))
        for i in range(3):
            x0, x1 = est[i], est[i + 1]
            for u in (.02, .97):
                y = ya - corda * u
                a += [vara((s * x0, y, za + x0 * T), (s * x1, y, za + vao + x1 * T), .0022, ACO, 3), vara((s * x1, y, za + x1 * T), (s * x0, y, za + vao + x0 * T), .0022, ACO, 3)]
        a += [curva([(s * 5.4, ya - 1.2, za + 5.4 * T), (s * 5.45, ya - 1.25, za + 5.4 * T - .5), (s * 5.5, ya - 1.5, za + 5.4 * T - .85)], .014, BAMBU, 6, 4)]
        P.no(lado, a)
        # aileron octogonal do voo de novembro, na célula de fora
        xc, zc = s * 4.86, za + 4.86 * T + vao / 2
        g = [cx((xc, ya + .06, zc), (.02, .02, 1.3), ACO)]
        oct_ = [(xc + math.cos(t) * .82, zc + math.sin(t) * .66) for t in [math.radians(22.5 + 45 * k) for k in range(8)]]
        g.append(M.vinco(M.virar(M.aplicar(M.mod(M.novo(nm(), [(xc, ya + .1, zc)] + [(x, ya + .1, z) for x, z in oct_], [(0, k + 1, (k + 1) % 8 + 1) for k in range(8)], SEDA14), 'SOLIDIFY', thickness=.006)))))
        g.append(M.tubo(nm(), [(x, ya + .1, z) for x, z in oct_ + oct_[:1]], .011, PINHO, 5))
        g.append(vara((xc - .82, ya + .1, zc), (xc + .82, ya + .1, zc), .011, PINHO, 5))
        P.no('aileron_' + lado[-1], g, (xc, ya + .1, zc))
    # fuselagem: caixa de pano que afina até a célula da frente
    f = []
    y0, y1 = -.9, 6.35
    def sec(y):
        u = (y - y0) / (y1 - y0)
        return .42 + (.3 - .42) * u, za + .12 + .62 * u, 1.02 * (1 - u) + .56 * u + .0
    st = [y0 + (y1 - y0) * k / 8 for k in range(9)]
    cantos = []
    for y in st:
        w, z, h = sec(y)
        cantos.append([V((-w, y, z)), V((w, y, z)), V((w, y, z + h)), V((-w, y, z + h))])
    for i in range(4):
        f.append(M.tubo(nm(), [c[i] for c in cantos], .018, PINHO, 6))
    for k, c in enumerate(cantos):
        for i in range(4):
            f.append(vara(c[i], c[(i + 1) % 4], .012, PINHO, 5))
    pano_de = 2
    for i in (1, 3, 0, 2):
        c0 = [c for c in cantos[pano_de:]] if i in (1, 3) else [c for c in cantos[pano_de + 1:]]
        f.append(pano([[c[i].lerp(c[(i + 1) % 4], v) + (V((0, 0, 0))) for v in (0, .33, .67, 1)] for c in c0], SEDA14, .006))
    for k in range(pano_de):
        for i in (1, 3):
            a, b = cantos[k], cantos[k + 1]
            f += [vara(a[i], b[(i + 1) % 4], .0022, ACO, 3), vara(b[i], a[(i + 1) % 4], .0022, ACO, 3)]
    for s in (-1, 1):
        y = 3.1
        w, z, h = sec(y)
        inc = math.atan2(.62, y1 - y0)
        mt = Matrix.Translation(V((s * (w + .024), y, z + h * .52))) @ Matrix.Rotation(-inc * -s if s < 0 else inc, 4, 'X') @ Matrix.Rotation(math.pi / 2 * s, 4, 'Z') @ Matrix.Rotation(math.pi / 2, 4, 'X')
        f.append(letras('14 bis', .62, TINTA, mt, .0015))
    P.no('fuselagem', f)
    # célula dianteira: leme e profundor ao mesmo tempo, sobre junta universal
    w, z, h = sec(y1)
    pc = V((0, y1 + .25, z + h * .5))
    c = []
    lw, lh, lc = 1.5, .8, 2.0
    for sz in (-1, 1):
        c.append(pano([[(x, pc.y + .9 - lc * u, pc.z + sz * lh + .07 * math.sin(math.pi * u)) for u in (0, .15, .35, .55, .8, 1)] for x in (-lw, -lw / 2, 0, lw / 2, lw)], SEDA14, .006))
        for y in (pc.y + .9, pc.y - .1, pc.y + .9 - lc):
            c.append(vara((-lw, y, pc.z + sz * lh), (lw, y, pc.z + sz * lh), .015, PINHO, 6))
        for k in range(9):
            x = -lw + lw * 2 * k / 8
            c.append(M.tubo(nm(), [(x, pc.y + .9 - lc * u, pc.z + sz * lh + .07 * math.sin(math.pi * u) - .006) for u in (0, .15, .35, .55, .8, 1)], .007, PINHO, 4))
    for sx in (-1, 1):
        c.append(pano([[(sx * lw, pc.y + .9 - lc * u, pc.z + lh * v) for u in (0, .25, .5, .75, 1)] for v in (-1, -.5, 0, .5, 1)], SEDA14, .006))
    for x in (-lw, 0, lw):
        for y in (pc.y + .88, pc.y - .1, pc.y + .92 - lc):
            c.append(vara((x, y, pc.z - lh), (x, y, pc.z + lh), .013, PINHO, 6))
    for y in (pc.y + .88, pc.y + .92 - lc):
        for a in (-1, 0):
            c += [vara((a * lw, y, pc.z - lh), (a * lw + lw, y, pc.z + lh), .002, ACO, 3), vara((a * lw, y, pc.z + lh), (a * lw + lw, y, pc.z - lh), .002, ACO, 3)]
    c += [cil(pc - V((0, .3, 0)), pc + V((0, .05, 0)), .035, ACO, 12, .005), vara((-lw, pc.y - .1, pc.z), (lw, pc.y - .1, pc.z), .018, PINHO, 6)]
    P.no('canard', c, pc)
    # motor Antoinette V8, cesto e trem de duas rodas
    m = []
    my, mz = -1.95, za + .62
    for s in (-1, 1):
        m += [vara((s * .26, -.6, mz - .16), (s * .26, my - .62, mz - .16), .026, FREIXO, 6), vara((s * .42, -.9, za + .12), (s * .26, my - .55, mz - .16), .016, PINHO, 6), vara((s * .42, -.9, za + 1.14), (s * .2, my - .55, mz - .12), .016, PINHO, 6)]
    m += [cx((0, my, mz), (.26, .84, .22), ALU, .05), cil((0, my - .42, mz + .02), (0, my - .72, mz + .02), .032, ACO, 12, .004), cil((0, my + .42, mz), (0, my + .5, mz), .11, ALU, 24, .01)]
    for s in (-1, 1):
        for k in range(4):
            p = V((s * .08, my - .3 + .2 * k, mz + .08)); e = V((s * .7071, 0, .7071))
            m += cilindro_motor(p, e, .06, .25, FERRO, 0, COBRE)
            m += [curva([p + e * .27 + V((s * .04, 0, -.05)), p + e * .27 + V((s * .12, 0, -.09)), p + e * .22 + V((s * .2, -.05, -.16))], .016, FERRO, 8, 3)]
        m.append(cil((s * .03, my - .4, mz + .3), (s * .03, my + .4, mz + .3), .012, LATAO, 8))
    m += [torno([(-.3, 0), (-.28, .08), (-.2, .12), (.2, .12), (.28, .08), (.3, 0)], LATAO, (0, -.75, za + 1.36), (0, 1, 0), 24)]
    for k in range(14):
        m.append(cx((0, -.42 + .002 * k, za + .2 + k * .03), (.6, .05, .006), COBRE))
    m += [cx((s * .3, -.42, za + .4), (.02, .06, .46), LATAO, .004) for s in (-1, 1)]
    m += cesto((0, .32, za + .02), .36, .38, .92)
    m += [cil((.0, .78, za + .5), (.0, .78, za + 1.02), .016, ACO, 8), torno([(math.cos(t) * .011, .14 + math.sin(t) * .011) for t in [k * 6.2832 / 8 for k in range(8)]], FREIXO, (0, .74, za + 1.04), (0, 1, .4), 30, True, 80), vara((-.3, .6, za + .6), (-.3, .66, za + 1.12), .009, ACO, 6)]
    for s in (-1, 1):
        m += [vara((s * .42, .3, za + .12), (s * .34, -.35, .34), .02, FREIXO, 6), vara((s * .42, -.9, za + .12), (s * .34, -.35, .34), .02, FREIXO, 6), vara((s * .42, -.35, za + .12), (s * .34, -.35, .34), .024, ACO, 8)]
        m += roda((s * .36, -.35, .345), .345, BORR, 32)
        m.append(vara((s * .36, -.35, .345), (0, -.35, za - .1), .0025, ACO, 3))
    m += [cil((-.44, -.35, .345), (.44, -.35, .345), .016, ACO, 10), vara((-.42, 5.0, za + .5), (0, 5.2, .62), .014, BAMBU, 6), vara((.42, 5.0, za + .5), (0, 5.2, .62), .014, BAMBU, 6), curva([(0, 5.2, .62), (0, 5.12, .4), (0, 4.9, .3)], .015, BAMBU, 6, 4)]
    P.no('motor', m)
    h = [cil((0, my - .80, mz + .02), (0, my - .68, mz + .02), .07, ACO, 18, .008)]
    py = my - .74
    for s in (-1, 1):
        h.append(vara((0, py, mz + .02), (0, py, mz + .02 + s * .9), .021, ACO, 8, .014))
        g = []
        for i in range(6):
            r = .62 + .63 * i / 5
            wd = .17 + .08 * math.sin(math.pi * min(1, i / 5 + .25))
            tw = math.radians(34 - 12 * i / 5)
            g.append([(u * wd * math.cos(tw) * 1.5, py + s * u * wd * math.sin(tw) * 1.5, mz + .02 + s * r) for u in (-.5, -.2, .2, .5)])
        h.append(pano(g, ALU, .006))
    P.no('helice', h, (0, py, mz + .02))
    P.assar([[n['nome'] for n in P.nos if n['nome'] != 'helice'], ['helice']], 24, 1.0, False).gravar(SAIDA / 'quatorze.glb')


def demoiselle():
    M.limpar()
    P = M.Pacote()
    a = []
    corda, env = 1.95, 5.49
    ya, za = 1.0, 1.78
    die = math.radians(4)
    def sup(x, u):
        return (x, ya - corda * u, za + abs(x) * math.tan(die) + .1 * corda * math.sin(math.pi * min(1, u) ** .75) * (1 - .15 * u))
    US = (0, .06, .16, .3, .45, .6, .75, .88, 1)
    for s in (-1, 1):
        xs = [s * (.12 + (env / 2 - .12) * k / 10) for k in range(11)]
        a.append(pano([[sup(x, u) for u in US] for x in xs], SEDA, .012))
        for k in range(12):
            x = s * (.12 + (env / 2 - .12) * k / 11)
            a.append(M.tubo(nm(), [V(sup(x, u)) - V((0, 0, .012)) for u in US], .009, BAMBU, 4))
        for u in (.05, .62):
            a.append(M.tubo(nm(), [V(sup(x, u)) - V((0, 0, .026)) for x in xs], .02, FREIXO, 6))
        a.append(M.tubo(nm(), [V(sup(x, 0)) for x in xs], .012, FREIXO, 6))
        a.append(M.tubo(nm(), [V(sup(x, 1)) for x in xs], .004, ACO, 4))
        # radiadores de tubos finos sob a asa
        for k in range(18):
            x = s * (.2 + .013 * k)
            a.append(M.tubo(nm(), [V(sup(x, u)) - V((0, 0, .045)) for u in (.12, .3, .5, .7, .86)], .0045, LATAO, 5))
        for x in (1.35, 2.35):
            for u in (.05, .62):
                a += [vara(V(sup(s * x, u)) - V((0, 0, .02)), (s * .3, ya - 1.0 * u - .3, .62), .0022, ACO, 3), vara(V(sup(s * x, u)), (0, ya - corda * .4, za + .62), .0022, ACO, 3)]
    a.append(vara((0, ya - corda * .4, za + .1), (0, ya - corda * .4, za + .64), .014, BAMBU, 6))
    P.no('asa', a)
    f = []
    tail = V((0, -4.35, 1.42))
    lon = [(V((-.3, .75, .62)), tail + V((-.05, 0, -.05))), (V((.3, .75, .62)), tail + V((.05, 0, -.05))), (V((0, .55, 1.72)), tail + V((0, 0, .08)))]
    n = 6
    st = []
    for k in range(n + 1):
        u = k / n
        st.append([p.lerp(q, u) for p, q in lon])
    for i in range(3):
        f.append(M.tubo(nm(), [s[i] for s in st], .021, BAMBU, 7))
        for s in st[1:-1]:
            f.append(cil(s[i] - V((0, .03, 0)), s[i] + V((0, .03, 0)), .028, ALU, 8, .003))
    for k, s in enumerate(st):
        for i in range(3):
            if k:
                f.append(vara(s[i], s[(i + 1) % 3], .010, BAMBU, 5))
            if k < n:
                t = st[k + 1]
                f += [vara(s[i], t[(i + 1) % 3], .002, ACO, 3), vara(t[i], s[(i + 1) % 3], .002, ACO, 3)]
    f += [vara((s * .3, .75, .62), (s * .22, ya - .1, za + .02), .016, BAMBU, 6) for s in (-1, 1)]
    f += [vara((s * .3, -.25, .74), (s * .22, ya - corda * .62, za + .12), .016, BAMBU, 6) for s in (-1, 1)]
    f += [cx((0, .1, .6), (.56, .02, .02), BAMBU), pano([[(x, .32 - .42 * v, .60 - .07 * math.sin(math.pi * v)) for x in (-.27, 0, .27)] for v in (0, .25, .5, .75, 1)], COURO, .012), vara((.24, .62, .6), (.24, .6, 1.0), .008, ACO, 6), vara((-.24, .62, .6), (-.24, .56, .98), .008, ACO, 6)]
    f += [torno([(-.018, 0), (-.012, .015), (.012, .015), (.018, 0)], Mat('201512', .3), (.24, .6, 1.01), (0, 0, 1), 10)]
    for s in (-1, 1):
        f += [vara((s * .3, .75, .62), (s * .5, .82, .3), .017, FREIXO, 6), vara((s * .3, .05, .66), (s * .5, .82, .3), .014, BAMBU, 6), vara((s * .22, ya - .1, za), (s * .5, .82, .3), .012, BAMBU, 6)]
        f += roda((s * .55, .82, .3), .3, BORR, 28)
    f += [cil((-.58, .82, .3), (.58, .82, .3), .013, ACO, 8), curva([(0, -3.6, 1.28), (0, -3.72, .8), (0, -3.9, .42)], .014, BAMBU, 6, 4), vara((0, -3.2, 1.3), (0, -3.75, .75), .010, BAMBU, 5)]
    f += roda((0, -3.92, .4), .075, FERRO, 0, .03, .05)
    P.no('fuselagem', f)
    m = []
    my, mz = 1.12, za + .02
    m += [cx((0, my, mz), (.2, .26, .2), ALU, .05), cil((0, my + .13, mz), (0, my + .34, mz), .028, ACO, 12, .004)]
    for s in (-1, 1):
        m += cilindro_motor((s * .1, my, mz), (s, 0, 0), .072, .22, FERRO, 7, FERRO)
        m += [curva([(s * .26, my - .02, mz - .07), (s * .28, my - .06, mz - .2), (s * .24, my - .26, mz - .28)], .018, FERRO, 8, 3), curva([(s * .26, my, mz + .08), (s * .16, my - .05, mz + .2), (0, my - .08, mz + .2)], .014, COBRE, 8, 3)]
    m += [cil((0, my - .1, mz + .1), (0, my - .1, mz + .24), .035, LATAO, 14, .006), torno([(-.22, 0), (-.2, .06), (-.14, .085), (.14, .085), (.2, .06), (.22, 0)], LATAO, (0, ya - .75, za + .32), (0, 1, 0), 20)]
    P.no('motor', m)
    hy = my + .32
    h = [cil((0, hy - .05, mz), (0, hy + .06, mz), .07, LATAO, 20, .008)]
    for s in (-1, 1):
        est = []
        g = []
        for i in range(10):
            r = .04 + .96 * i / 9
            wd = .09 + .1 * math.sin(math.pi * min(1, .12 + r * .85)) - .05 * max(0, r - .85) / .15
            tw = math.radians(58 - 38 * r)
            g.append([(s * (u * wd) * math.cos(tw), hy + u * wd * math.sin(tw), mz + s * r) for u in (-.5, -.25, 0, .25, .5)])
        h.append(pano(g, Mat('8a4a22', .28, 0, 'pinho'), .026, 1))
    P.no('helice', h, (0, hy, mz))
    # cauda em cruz, tudo móvel sobre junta universal
    c = []
    ty = tail.y
    def folha(vert):
        pts = [(0, .35), (.62, .3), (1.0, -.15), (.98, -.75), (.55, -1.08), (0, -1.0)]
        full = pts + [(-x, y) for x, y in reversed(pts[1:-1])]
        def p3(x, y, k=0):
            return V((0 if vert else x, ty + y - .1, tail.z + (x if vert else 0))) + V((k if vert else 0, 0, 0 if vert else k))
        ob = M.novo(nm(), [p3(0, -.35)] + [p3(x, y) for x, y in full], [(0, i + 1, (i + 1) % len(full) + 1) for i in range(len(full))], SEDA)
        M.mod(ob, 'SOLIDIFY', thickness=.008)
        r = [M.vinco(M.virar(M.aplicar(ob)))]
        r.append(M.tubo(nm(), [p3(x, y) for x, y in full + full[:1]], .008, BAMBU, 5))
        for x, y in full:
            r.append(vara(p3(0, -.35), p3(x, y), .008, BAMBU, 5))
        return r
    c += folha(False) + folha(True)
    P.no('cauda', c, tail)
    P.assar([[n['nome'] for n in P.nos if n['nome'] != 'helice'], ['helice']], 24, .8, False).gravar(SAIDA / 'demoiselle.glb')


if __name__ == '__main__':
    import sys
    quais = [a for a in sys.argv[1:] if a in ('numero6', 'quatorze', 'demoiselle')] or ['numero6', 'quatorze', 'demoiselle']
    for q_ in quais:
        globals()[q_]()
        import bpy
        for ob in bpy.context.scene.objects:
            if ob.name not in M.MATS: continue
        cam = dict(numero6=((9, 13, 3.2), (0, 1.5, 0), 40), quatorze=((9.5, 11, 3.6), (0, 1.2, 2.2), 38), demoiselle=((4.6, 5.2, 2.2), (0, -.8, 1.3), 38))[q_]
        if '--previa' in sys.argv:
            M.previa(str(SAIDA / f'{q_}.png'), cam[0], cam[1], (1280, 720), 16, cam[2])
