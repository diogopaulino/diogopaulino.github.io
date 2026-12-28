"""Trânsito do Neon Rider: sete veículos dos anos 80, sem marca. Uso: python carros.py [saída] [--previa pasta]"""
import math
import sys

from malha import *

TINTA = Mat('f2f2f2', .28, .15, pintura=True)
TETO = Mat('e8e4d8', .34, .05)
PRETO = Mat('0f1013', .5, 0)
FOSCO = Mat('17181b', .85, 0)
FUNDO = Mat('08090a', .9, 0)
BORRACHA = Mat('111113', .82, 0)
CROMO = Mat('b9bec6', .18, 1)
CALOTA = Mat('8b9098', .32, .9)
VIDRO = Mat('0a1016', .05, .15)
FAROL = Mat('fff0cc', .2, 0, 'farol')
LANTERNA = Mat('ff1a12', .3, 0, 'lanterna')
AMBAR = Mat('d9781c', .35, 0)
SETA_E = Mat('ff8a1a', .3, 0, 'seta_e')
SETA_D = Mat('ff8a1a', .3, 0, 'seta_d')
PLACA = Mat('d9a51c', .5, 0, 'placa')
LETRA = Mat('17181c', .6, 0)
JANELA = Mat('ffe6b8', .6, 0, 'janela')
LUMINOSO = Mat('ffb52e', .4, 0, 'janela')
VULTO = Mat('1a1512', .9, 0)
CINZA = Mat('5a5e66', .6, .3)
BAU = Mat('d9d8d2', .55, .05)
REFLET = Mat('c9231c', .4, 0, 'placa')


def roda(x, y, r, larg, calota=CALOTA):
    l = 1 if x > 0 else -1
    obs = [vinco(torno('pneu', [(-larg / 2, r * .62), (-larg / 2, r * .93), (-larg * .36, r), (larg * .36, r), (larg / 2, r * .93), (larg / 2, r * .62)], BORRACHA, 24, (x, y, r)))]
    fora = [(larg * .5, .001), (larg * .52, r * .16), (larg * .40, r * .22), (larg * .36, r * .44), (larg * .50, r * .56), (larg * .48, r * .64)]
    obs.append(vinco(torno('calota', [(l * a, b) for a, b in fora], calota, 24, (x, y, r)), 40))
    for i in range(8):
        a = 2 * math.pi * i / 8
        obs.append(caixa('furo', (x + l * larg * .385, y + math.cos(a) * r * .34, r + math.sin(a) * r * .34), (.02, r * .13, r * .13), FUNDO, rot=(a, 0, 0)))
    return obs


def caixas_de_roda(corpo, eixos, r, largura):
    """Abre os para-lamas e cobre o vão com um forro escuro."""
    forros = []
    for y in eixos:
        cil = torno('corte', [(-largura, .001), (-largura, r * 1.17), (largura, r * 1.17), (largura, .001)], PRETO, 28, (0, y, r))
        mod(corpo, 'BOOLEAN', object=cil, operation='DIFFERENCE', solver='EXACT')
        aplicar(corpo)
        bpy.data.objects.remove(cil)
        forros.append(caixa('forro', (0, y, r), (largura - .38, r * 2.3, r * 1.7), FUNDO))
    mod(corpo, 'BEVEL', width=.012, segments=1, limit_method='ANGLE', angle_limit=math.radians(50))
    mod(corpo, 'WEIGHTED_NORMAL', keep_sharp=False)
    corpo.data.shade_smooth()
    aplicar(corpo)
    return forros


def quad(nome, pts, mat, esp=.008):
    ob = novo(nome, pts, [tuple(range(len(pts)))], mat, liso=False)
    mod(ob, 'SOLIDIFY', thickness=esp, offset=0)
    return virar(aplicar(ob))


def cabine(perfil, larg, afina, base, topo, mat=TINTA, colunas=(), folga=.05):
    """perfil: 4 pontos (y, z): pé do para-brisa, topo, topo traseiro, pé do vigia."""
    def fr(z):
        return 1 - afina * max(0, min(1, (z - base) / (topo - base)))
    p = [(perfil[0][0], perfil[0][1] - .06)] + perfil + [(perfil[3][0], perfil[3][1] - .06)]
    obs = [prisma('cabine', p, larg, mat, .035, 2, topo=lambda y, z: fr(z))]
    a, b, c, d = [Vector((0, y, z)) for y, z in perfil]

    def vidro_transversal(p0, p1, sinal):
        n = Vector((0, p1.z - p0.z, -(p1.y - p0.y))).normalized() * sinal
        q0, q1 = p0.lerp(p1, .09), p0.lerp(p1, .90)
        w0, w1 = larg / 2 * fr(q0.z) - folga, larg / 2 * fr(q1.z) - folga
        obs.append(quad('vidro', [q0 + n * .006 + Vector((-w0, 0, 0)), q0 + n * .006 + Vector((w0, 0, 0)), q1 + n * .006 + Vector((w1, 0, 0)), q1 + n * .006 + Vector((-w1, 0, 0))], VIDRO))
        m0, m1 = p0.lerp(p1, .05), p0.lerp(p1, .94)
        w0, w1 = larg / 2 * fr(m0.z) - folga * .6, larg / 2 * fr(m1.z) - folga * .6
        obs.append(quad('borracha', [m0 + n * .002 + Vector((-w0, 0, 0)), m0 + n * .002 + Vector((w0, 0, 0)), m1 + n * .002 + Vector((w1, 0, 0)), m1 + n * .002 + Vector((-w1, 0, 0))], FOSCO))
    vidro_transversal(a, b, 1)
    vidro_transversal(d, c, -1)
    # Janelas laterais recortadas pelas colunas.
    zb, zt = base + .035, topo - .075
    def borda(p0, p1, z):
        return p0.y + (p1.y - p0.y) * (z - p0.z) / (p1.z - p0.z)
    ini_b, ini_t = borda(a, b, zb) - .07, borda(a, b, zt) - .06
    fim_b, fim_t = borda(d, c, zb) + .07, borda(d, c, zt) + .06
    cortes = [(ini_b, ini_t)] + [(y, y) for y in colunas] + [(fim_b, fim_t)]
    for i in range(len(cortes) - 1):
        (y0b, y0t), (y1b, y1t) = cortes[i], cortes[i + 1]
        f = .022
        for l in (-1, 1):
            xb, xt = l * (larg / 2 * fr(zb) + .004), l * (larg / 2 * fr(zt) + .004)
            obs.append(quad('lateral', [(xb, y0b - (f if i else 0), zb), (xt, y0t - (f if i else 0), zt), (xt, y1t + (f if i < len(cortes) - 2 else 0), zt), (xb, y1b + (f if i < len(cortes) - 2 else 0), zb)], VIDRO, .010))
    return obs


def vao(y, z0, z1, larg, off=.002):
    """Friso escuro das portas."""
    return [caixa('vao', (l * (larg / 2 + off - .004), y, (z0 + z1) / 2), (.010, .009, z1 - z0), FUNDO) for l in (-1, 1)]


def placa(y, z, tras, frase):
    rot = Matrix.Rotation(math.radians(90), 4, 'X')
    if not tras:
        rot = Matrix.Rotation(math.pi, 4, 'Z') @ rot
    s = -1 if tras else 1
    return [caixa('placa', (0, y, z), (.36, .014, .13), PLACA, .006, 1),
            texto('num', frase, .092, LETRA, Matrix.Translation((0, y + s * .009, z)) @ rot, .001)]


def par(fn):
    return [o for l in (-1, 1) for o in (fn(l) if isinstance(fn(0.5), list) else [fn(l)])]


def lados(*itens):
    """itens: (nome, (x, y, z), tamanho, material, chanfro) espelhados em X."""
    out = []
    for nome, (x, y, z), tam, mat, ch in itens:
        for l in (-1, 1):
            m = {SETA_E: SETA_E, SETA_D: SETA_D}.get(mat, mat)
            if mat in (SETA_E, SETA_D):
                m = SETA_D if l > 0 else SETA_E
            out.append(caixa(nome, (l * x, y, z), tam, m, ch, 1))
    return out


def baixo(L, W, zc, perfil, eixos, r, rl):
    corpo = prisma('corpo', perfil, W, TINTA, .045, 3)
    obs = [corpo] + caixas_de_roda(corpo, eixos, r, W)
    obs.append(caixa('assoalho', (0, 0, .27), (W * .86, L * .86, .16), FUNDO))
    for y in eixos:
        for l in (-1, 1):
            obs += roda(l * (W / 2 - rl / 2 - .035), y, r, rl)
    return obs


def seda(taxi=False):
    L, W = 4.55, 1.74
    p = [(2.24, .44), (2.27, .62), (2.22, .78), (1.05, .905), (-1.28, .925), (-2.20, .86), (-2.25, .70), (-2.22, .42), (-2.05, .30), (2.05, .28)]
    obs = baixo(L, W, .9, p, (1.36, -1.34), .315, .19)
    obs += cabine([(1.00, .90), (.38, 1.37), (-.78, 1.375), (-1.34, .915)], 1.56, .13, .905, 1.375, colunas=(-.22,))
    for y in (.72, -.24, -1.02):
        obs += vao(y, .34, .90, W)
    # Para-choques, grade, faróis quadrados duplos e lanternas largas.
    obs += [caixa('pc', (0, 2.29, .50), (1.76, .15, .15), CROMO, .035, 2), caixa('pcb', (0, 2.33, .50), (1.70, .09, .05), PRETO, .015, 1),
            caixa('pct', (0, -2.27, .50), (1.76, .15, .15), CROMO, .035, 2), caixa('pctb', (0, -2.31, .50), (1.70, .09, .05), PRETO, .015, 1),
            caixa('grade', (0, 2.245, .685), (.72, .05, .15), FOSCO, .008, 1)]
    for i in range(5):
        obs.append(caixa('friso', (0, 2.268, .63 + i * .028), (.70, .014, .008), CROMO))
    obs += lados(('mold', (.60, 2.235, .690), (.46, .06, .17), CROMO, .012), ('farol', (.50, 2.262, .690), (.20, .03, .125), FAROL, .012), ('farol', (.71, 2.255, .690), (.19, .03, .125), FAROL, .012),
                 ('pisca', (.835, 2.215, .690), (.05, .08, .13), SETA_D, .010),
                 ('lantm', (.56, -2.222, .705), (.60, .05, .19), PRETO, .012), ('lant', (.60, -2.250, .712), (.40, .02, .145), LANTERNA, .010), ('re', (.355, -2.250, .712), (.07, .02, .145), Mat('d9d9d9', .3), .008),
                 ('seta', (.835, -2.232, .712), (.05, .05, .145), SETA_D, .008),
                 ('ret', (.93, .86, .97), (.17, .08, .12), PRETO, .025), ('mac', (.872, .06, .78), (.02, .15, .03), CROMO, .008), ('mac', (.872, -.86, .78), (.02, .15, .03), CROMO, .008),
                 ('fri', (.873, -.05, .60), (.014, 3.9, .045), PRETO, .005), ('fri', (.878, -.05, .60), (.012, 3.9, .012), CROMO, .003))
    obs += placa(-2.262, .60, True, 'OP 7812') + placa(2.352, .42, False, 'OP 7812')
    obs.append(tubo('escape', [(.50, -1.9, .27), (.50, -2.30, .25)], .026, CALOTA, 10))
    if taxi:
        obs.append(caixa('base', (0, -.15, 1.385), (.52, .17, .03), PRETO, .008, 1))
        obs.append(caixa('luminoso', (0, -.15, 1.465), (.46, .14, .13), LUMINOSO, .03, 2, afunila=(.88, .7)))
        for s in (-1, 1):
            obs.append(texto('taxi', 'TÁXI', .10, LETRA, Matrix.Translation((0, -.15 + s * .066, 1.462)) @ (Matrix.Rotation(math.pi, 4, 'Z') if s > 0 else Matrix.Identity(4)) @ Matrix.Rotation(math.radians(80), 4, 'X'), .004))
    else:
        obs.append(tubo('antena', [(.80, 1.25, .90), (.80, 1.05, 1.55)], .004, CROMO, 5))
    return obs


def hatch():
    L, W = 3.78, 1.60
    p = [(1.86, .42), (1.89, .62), (1.83, .76), (.92, .875), (-1.62, .905), (-1.86, .84), (-1.89, .62), (-1.86, .40), (-1.70, .29), (1.70, .27)]
    obs = baixo(L, W, .9, p, (1.17, -1.18), .285, .165)
    obs += cabine([(.88, .87), (.36, 1.355), (-1.22, 1.365), (-1.72, .90)], 1.45, .11, .885, 1.365, colunas=(-.42,))
    for y in (.60, -.44):
        obs += vao(y, .34, .87, W)
    obs += [caixa('pc', (0, 1.90, .47), (1.63, .14, .17), PRETO, .04, 2), caixa('pct', (0, -1.90, .47), (1.63, .14, .17), PRETO, .04, 2),
            caixa('grade', (0, 1.855, .675), (.84, .05, .13), FOSCO, .008, 1), caixa('emb', (0, 1.885, .675), (.09, .01, .07), CROMO, .01, 1)]
    for i in range(4):
        obs.append(caixa('friso', (0, 1.88, .635 + i * .027), (.82, .012, .007), CINZA))
    obs += lados(('farol', (.565, 1.868, .675), (.25, .04, .14), FAROL, .015), ('pisca', (.735, 1.84, .675), (.07, .08, .14), SETA_D, .010),
                 ('lant', (.655, -1.880, .70), (.22, .03, .20), LANTERNA, .012), ('seta', (.655, -1.885, .775), (.22, .03, .05), SETA_D, .008), ('re', (.52, -1.882, .70), (.05, .02, .19), Mat('d9d9d9', .3), .005),
                 ('ret', (.85, .74, .95), (.16, .08, .11), PRETO, .025), ('mac', (.803, -.24, .76), (.02, .14, .03), PRETO, .008), ('fri', (.803, 0, .57), (.016, 3.1, .055), PRETO, .008))
    obs += placa(-1.905, .66, True, 'GO 3046') + placa(1.978, .46, False, 'GO 3046')
    obs.append(caixa('limpador', (.12, -1.60, 1.06), (.36, .02, .014), PRETO, rot=(-.8, 0, .15)))
    obs.append(tubo('escape', [(-.45, -1.6, .26), (-.45, -1.95, .24)], .022, CALOTA, 10))
    return obs


def esportivo():
    L, W = 4.32, 1.80
    p = [(2.13, .30), (2.17, .44), (2.10, .53), (.95, .74), (-.75, .84), (-1.98, .86), (-2.14, .78), (-2.16, .44), (-2.02, .25), (2.00, .20)]
    obs = baixo(L, W, .8, p, (1.30, -1.26), .312, .225)
    obs += cabine([(.98, .73), (.12, 1.115), (-.56, 1.12), (-1.70, .845)], 1.50, .20, .78, 1.12, colunas=(-.42,), folga=.06)
    obs += vao(.62, .30, .77, W) + vao(-.50, .30, .82, W)
    # Persianas no vigia, aerofólio, entradas laterais e lanterna de fora a fora.
    for i in range(6):
        t = i / 5
        obs.append(caixa('persiana', (0, -.72 - t * .82, 1.093 - t * .205), (1.10 + t * .16, .11, .012), PRETO, .004, 1, (-.05, 0, 0)))
    obs += [caixa('aero', (0, -1.98, 1.03), (1.66, .26, .035), TINTA, .014, 2, (.05, 0, 0)), caixa('pc', (0, 2.12, .34), (1.80, .16, .16), PRETO, .04, 2),
            caixa('saia', (0, 2.06, .215), (1.66, .24, .03), PRETO, .01, 1), caixa('tras', (0, -2.150, .640), (1.62, .03, .20), FOSCO, .01, 1),
            caixa('lant', (0, -2.168, .665), (1.54, .012, .085), LANTERNA, .005, 1), caixa('pct', (0, -2.15, .37), (1.80, .14, .22), PRETO, .04, 2)]
    for i in range(3):
        obs.append(caixa('ripa', (0, -2.176, .640 + i * .025), (1.58, .008, .006), FOSCO))
    obs += lados(('pe', (.68, -1.98, .94), (.05, .16, .17), TINTA, .012), ('farol', (.60, 2.135, .475), (.34, .06, .055), FAROL, .012), ('pisca', (.82, 2.10, .475), (.07, .09, .055), SETA_D, .008),
                 ('seta', (.835, -2.165, .665), (.07, .03, .085), SETA_D, .006), ('ret', (.93, .60, .82), (.18, .10, .10), TINTA, .03),
                 ('ent', (.893, -.72, .60), (.02, .34, .16), FUNDO, .02), ('fri', (.905, 0, .47), (.014, 2.2, .03), PRETO, .005))
    for l in (-1, 1):
        for i in range(3):
            obs.append(caixa('lamina', (l * .902, -.72, .55 + i * .05), (.014, .34, .012), TINTA))
        obs += [tubo('escape', [(l * .52, -1.95, .27), (l * .52, -2.24, .27)], .036, CROMO, 12), tubo('escape', [(l * .62, -1.95, .27), (l * .62, -2.24, .27)], .036, CROMO, 12)]
    obs += placa(-2.225, .50, True, 'NR 0084')
    return obs


def perua():
    """Furgão de motor traseiro, saia e blusa, com as janelas em sequência."""
    L, W = 4.40, 1.72
    p = [(2.10, .38), (2.17, .72), (2.13, 1.10), (-2.13, 1.10), (-2.18, .70), (-2.13, .40), (-1.98, .28), (1.96, .28)]
    obs = baixo(L, W, 1.1, p, (1.20, -1.20), .315, .17)
    pt = [(2.12, 1.09), (1.86, 1.66), (1.62, 1.90), (-1.86, 1.92), (-2.07, 1.74), (-2.13, 1.09)]
    base, topo = 1.09, 1.92
    fr = lambda z: 1 - .13 * ((z - base) / (topo - base)) ** 1.6
    obs.append(prisma('teto', pt, W, TETO, .085, 3, topo=lambda y, z: fr(z)))
    zb, zt = 1.19, 1.62
    for i, (y0, y1) in enumerate([(1.60, .98), (.88, .20), (.10, -.58), (-.68, -1.36), (-1.46, -1.92)]):
        for l in (-1, 1):
            xb, xt = l * (W / 2 * fr(zb) + .006), l * (W / 2 * fr(zt) + .006)
            obs.append(quad('janela', [(xb, y0, zb), (xt, y0 - (.10 if i == 0 else 0), zt), (xt, y1 + (.03 if i == 4 else 0), zt), (xb, y1, zb)], VIDRO, .016))
    for x0, x1 in ((-.72, -.03), (.03, .72)):
        obs.append(quad('parabrisa', [(x0, 2.085, 1.19), (x1, 2.085, 1.19), (x1 * .94, 1.893, 1.61), (x0 * .94, 1.893, 1.61)], VIDRO, .016))
    obs.append(quad('vigia', [(-.62, -2.128, 1.20), (.62, -2.128, 1.20), (.57, -2.090, 1.64), (-.57, -2.090, 1.64)], VIDRO, .016))
    obs += vao(.93, .34, 1.09, W) + vao(.15, .34, 1.09, W) + vao(-.63, .34, 1.09, W)
    obs += [caixa('friso', (0, 0, 1.105), (W + .015, 4.20, .022), CROMO, .008, 1), caixa('pc', (0, 2.21, .43), (1.76, .11, .17), TETO, .045, 2), caixa('pct', (0, -2.21, .43), (1.76, .11, .17), TETO, .045, 2),
            vinco(torno('emb', [(0, .001), (0, .15), (-.02, .155)], CROMO, 28, (0, 0, 0), 'x')), caixa('tampat', (0, -2.165, .72), (.92, .02, .34), TINTA, .02, 1)]
    obs[-2].data.transform(Matrix.Translation((0, 2.170, .86)) @ Matrix.Rotation(math.radians(90), 4, 'Z'))
    for l in (-1, 1):
        for nome, raio, mat, dy in (('aro', .125, CROMO, 0), ('farol', .100, FAROL, .012)):
            obs.append(vinco(torno(nome, [(0, .001), (0, raio), (-.05, raio + .006)], mat, 24, (0, 0, 0), 'x')))
            obs[-1].data.transform(Matrix.Translation((l * .59, 2.178 + dy, .78)) @ Matrix.Rotation(math.radians(90), 4, 'Z'))
    obs += lados(('pisca', (.60, 2.155, .955), (.12, .05, .05), SETA_D, .015), ('lant', (.73, -2.165, .80), (.13, .04, .17), LANTERNA, .03), ('seta', (.73, -2.168, .925), (.13, .04, .06), SETA_D, .015),
                 ('ret', (.98, 1.62, 1.30), (.13, .05, .20), PRETO, .02), ('mac', (.872, .98, .98), (.02, .13, .03), CROMO, .008))
    for i in range(6):
        obs += lados(('respiro', (.845, -1.60 - i * .055, 1.76 - i * .0), (.02, .028, .09), FUNDO, .004))
    obs += placa(-2.20, .60, True, 'KB 1957') + placa(2.275, .43, False, 'KB 1957')
    # Bagageiro com caixas.
    for y in (1.0, .2, -.6, -1.4):
        obs.append(tubo('travessa', [(-.62, y, 1.97), (.62, y, 1.97)], .012, CINZA, 6))
    for l in (-1, 1):
        obs.append(tubo('longarina', [(l * .62, 1.1, 1.98), (l * .62, -1.5, 1.98)], .014, CINZA, 6))
    obs += [caixa('caixote', (-.18, -.2, 2.10), (.70, .80, .24), Mat('6b4a2e', .85), .01, 1), caixa('lona', (.25, .62, 2.07), (.52, .62, .18), Mat('32465a', .8), .05, 2)]
    return obs


def onibus():
    L, W, H = 10.6, 2.5, 3.05
    e = (3.35, -2.35)
    p = [(5.22, .42), (5.30, .95), (5.26, 1.45), (-5.26, 1.45), (-5.30, .95), (-5.24, .42), (-5.05, .34), (5.05, .34)]
    corpo = prisma('corpo', p, W, TINTA, .05, 2)
    obs = [corpo] + caixas_de_roda(corpo, e, .48, W)
    obs.append(caixa('assoalho', (0, 0, .45), (2.1, 9.6, .3), FUNDO))
    for y in e:
        for l in (-1, 1):
            obs += roda(l * 1.07, y, .48, .27)
    # Salão iluminado: fundo de luz, vultos, colunas e teto.
    obs += [caixa('salao', (0, -.05, 2.05), (2.10, 10.0, 1.12), JANELA), prisma('teto', [(5.22, 2.60), (5.10, 2.98), (4.9, 3.05), (-4.95, 3.05), (-5.15, 2.98), (-5.24, 2.60)], W, TETO, .08, 2)]
    obs += [caixa('cinta', (0, 0, 1.50), (W, 10.50, .10), TETO, .01, 1)]
    janelas = [4.62 - i * .98 for i in range(11)]
    for y in janelas:
        obs += lados(('coluna', (1.225, y, 2.08), (.05, .13, 1.10), TETO, .01))
    for i, y in enumerate(janelas[:-1]):
        obs += lados(('trilho', (1.225, y - .49, 2.36), (.03, .90, .035), PRETO, 0), ('encosto', (1.07, y - .30, 1.66), (.02, .46, .30), VULTO, .02))
        for l in (-1, 1):
            if (i * 7 + (3 if l > 0 else 0)) % 5 < 3:
                obs += [loft('cabeca', [(y - .52, 1.98, .02, .10, .10, 2), (y - .49, 1.98, .02, .115, .13, 2), (y - .40, 1.98, .02, .11, .12, 2), (y - .37, 1.98, .02, .08, .08, 2)], VULTO, 10, 0)]
                obs[-1].data.transform(Matrix.Translation((l * 1.075, 0, 0)))
                obs.append(caixa('ombros', (l * 1.07, y - .45, 1.76), (.02, .44, .26), VULTO, .05, 2))
    for s in (1, -1):
        obs += [caixa('fr', (0, s * 5.20, 2.98 - .20), (2.42, .12, .42), TETO, .03, 1), caixa('vidrof', (0, s * 5.215, 2.05), (2.14, .05, 1.0), VIDRO, .03, 2)]
        obs += lados(('col', (1.16, s * 5.17, 2.05), (.18, .16, 1.12), TETO, .04))
    obs.append(caixa('letreiro', (0, 5.268, 2.77), (1.55, .02, .26), LUMINOSO, .01, 1))
    obs.append(texto('destino', 'AV. CENTRAL', .19, LETRA, Matrix.Translation((0, 5.281, 2.765)) @ Matrix.Rotation(math.pi, 4, 'Z') @ Matrix.Rotation(math.radians(90), 4, 'X'), .001))
    obs.append(caixa('letreirot', (.0, -5.268, 2.77), (.62, .02, .24), LUMINOSO, .01, 1))
    obs.append(texto('linha', '1984', .19, LETRA, Matrix.Translation((0, -5.281, 2.765)) @ Matrix.Rotation(math.radians(90), 4, 'X'), .001))
    obs += [caixa('pc', (0, 5.32, .56), (2.52, .16, .26), PRETO, .05, 2), caixa('pct', (0, -5.32, .56), (2.52, .16, .26), PRETO, .05, 2), caixa('grade', (0, 5.30, .98), (1.1, .03, .22), FOSCO, .01, 1),
            caixa('motor', (0, -5.29, 1.08), (1.5, .03, .50), FOSCO, .02, 1)]
    for i in range(6):
        obs.append(caixa('aleta', (0, -5.31, .88 + i * .08), (1.44, .015, .02), CINZA))
    obs += lados(('farol', (.92, 5.29, .98), (.40, .05, .20), FAROL, .02), ('pisca', (1.16, 5.27, 1.25), (.10, .06, .12), SETA_D, .015), ('lant', (1.06, -5.29, 1.02), (.20, .04, .34), LANTERNA, .015),
                 ('seta', (1.06, -5.29, 1.26), (.20, .04, .10), SETA_D, .01), ('alto', (1.10, -5.25, 2.93), (.12, .04, .06), LANTERNA, .01), ('ret', (1.38, 5.20, 2.25), (.12, .10, .36), PRETO, .03),
                 ('faixa', (1.252, 0, 1.12), (.012, 10.4, .20), TETO, .004), ('faixa2', (1.253, 0, .94), (.012, 10.4, .05), TETO, .004))
    obs += vao(3.95 - 1.55, .45, 2.55, W, .012) + vao(3.95 - 2.55, .45, 2.55, W, .012)
    obs += placa(-5.41, .56, True, 'CT 1984')
    return obs


def caminhao():
    L, W = 6.7, 2.2
    p = [(3.28, .50), (3.33, .95), (3.27, 1.36), (2.95, 1.42), (1.72, 1.42), (1.72, .50)]
    corpo = prisma('corpo', p, 2.04, TINTA, .06, 3)
    obs = [corpo] + caixas_de_roda(corpo, (2.42,), .42, 2.04)
    obs += cabine([(3.20, 1.41), (2.88, 2.16), (1.80, 2.18), (1.74, 1.41)], 2.0, .07, 1.41, 2.18, colunas=(2.05,), folga=.07)
    obs += [caixa('chassi', (0, -.6, .72), (.8, 5.2, .22), FUNDO), caixa('bau', (0, -.95, 2.02), (W, 4.72, 2.16), BAU, .03, 1), caixa('base', (0, -.95, .93), (W + .02, 4.76, .08), CINZA, .01, 1)]
    for y in (2.42, -1.85):
        for l in (-1, 1):
            obs += roda(l * .90, y, .42, .25)
    for i in range(9):
        obs += lados(('nervura', (1.106, 1.05 - i * .5, 2.02), (.015, .05, 2.0), CINZA, .004))
    for z in (.965, 3.07):
        obs += [caixa('quina', (0, -3.315, z), (W, .03, .06), CINZA, .008, 1)]
    obs += [caixa('porta', (0, -3.318, 2.02), (.03, .02, 2.05), CINZA)] + lados(('haste', (.28, -3.335, 2.02), (.03, .03, 2.0), CROMO, .008), ('alca', (.20, -3.34, 1.55), (.16, .03, .05), CROMO, .008))
    for i in range(6):
        obs.append(caixa('reflet', (-.90 + i * .36, -3.33, 1.05), (.18, .008, .06), REFLET if i % 2 == 0 else Mat('e8e8e8', .4, 0, 'placa')))
    frase = 'AURORA'
    obs.append(texto('frase', frase, .52, Mat('c0261e', .5), Matrix.Translation((0, -3.325, 2.35)) @ Matrix.Rotation(math.radians(90), 4, 'X'), .002))
    obs.append(texto('sub', 'TRANSPORTES', .23, LETRA, Matrix.Translation((0, -3.325, 1.94)) @ Matrix.Rotation(math.radians(90), 4, 'X'), .002))
    for l in (-1, 1):
        obs.append(texto('ladob', frase, .95, Mat('c0261e', .5), Matrix.Translation((l * 1.116, -.95, 2.15)) @ Matrix.Rotation(l * math.pi / 2, 4, 'Z') @ Matrix.Rotation(math.radians(90), 4, 'X'), .002))
    obs += [caixa('pc', (0, 3.36, .62), (2.08, .14, .24), CROMO, .04, 2), caixa('grade', (0, 3.315, 1.02), (1.05, .04, .30), FOSCO, .01, 1), caixa('pct', (0, -3.30, .60), (2.1, .10, .14), CINZA, .02, 1)]
    for i in range(6):
        obs.append(caixa('friso', (0, 3.34, .90 + i * .05), (1.02, .012, .012), CROMO))
    obs += lados(('farol', (.76, 3.31, 1.02), (.28, .05, .20), FAROL, .02), ('pisca', (.97, 3.27, 1.02), (.08, .08, .20), SETA_D, .01), ('lant', (.88, -3.36, .62), (.26, .03, .11), LANTERNA, .01),
                 ('seta', (.64, -3.36, .62), (.16, .03, .11), SETA_D, .01), ('alto', (.95, -3.33, 3.04), (.10, .02, .05), LANTERNA, .006), ('teto', (.70, 2.90, 2.205), (.08, .06, .05), AMBAR, .015),
                 ('ret', (1.22, 3.0, 1.75), (.08, .12, .34), PRETO, .02))
    obs += vao(2.95, .62, 1.42, 2.04) + vao(1.95, .62, 1.42, 2.04)
    obs += placa(-3.36, .74, True, 'TR 5520')
    return obs


FROTA = dict(seda=seda, taxi=lambda: seda(True), hatch=hatch, esportivo=esportivo, perua=perua, onibus=onibus, caminhao=caminhao)

if __name__ == '__main__':
    saida = sys.argv[1] if len(sys.argv) > 1 else '../../../labs/neon-rider/assets'
    if '--previa' in sys.argv:
        pasta = sys.argv[sys.argv.index('--previa') + 1]
        limpar()
        x = -9.0
        TINTA.cor = linear('9c1f22')
        for nome, fn in FROTA.items():
            larg = 2.9 if nome in ('onibus', 'caminhao') else 2.4
            for ob in fn():
                ob.data.transform(Matrix.Translation((x + larg / 2, 0, 0)))
            x += larg + .5
        previa(f'{pasta}/carros-tras.png', (2, -15.5, 4.2), (-.3, 0, .9), (1500, 560), 10, 42, 2.2)
        previa(f'{pasta}/carros-frente.png', (-3, 15.5, 3.6), (-.3, 0, .9), (1500, 560), 10, 42, 2.2)
        sys.exit()
    pac = Pacote()
    for nome, fn in FROTA.items():
        limpar()
        MATS.clear()
        obs = fn()
        pac.no(nome, obs)
        pac.no(nome + '_longe', aliviar(obs, 900, .14))
    for no in pac.nos:
        pac.assar([[no['nome']]], raios=28, alcance=1.1)
    pac.gravar(saida + '/carros.glb')
