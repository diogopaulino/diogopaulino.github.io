"""Mobiliário urbano do Neon Rider. Uso: python rua.py [saída] [--previa pasta]

A origem fica no pé da peça. Peças de calçada olham para -X (a pista) e o jogo
gira 180 graus as do outro lado.
"""
import math
import random
import sys

from malha import *

FERRO = Mat('2b2f36', .5, .6)
FERRO_CLARO = Mat('6e757e', .45, .7)
CONCRETO = Mat('77757a', .85, 0)
PRETO = Mat('121317', .6, 0)
CROMO = Mat('b9bec6', .22, 1)
SODIO = Mat('ffc27a', .4, 0, 'lampada')
LEITOSA = Mat('fff1d6', .4, 0, 'lampada')
LUZ = Mat('ffe9c4', .5, 0, 'janela')
VERDE = Mat('1fe07a', .4, 0, 'lampada')
APAGADO = Mat('1a1210', .4, 0)
FIBRA = Mat('e8641c', .35, 0)
FIBRA_IN = Mat('2a53b8', .4, 0)
VERM = Mat('a3161c', .45, 0)
BRANCO = Mat('dcd8cf', .5, 0)
MADEIRA = Mat('6b4a2e', .8, 0)
FOLHA = Mat('2e5a34', .6, 0)
FOLHA2 = Mat('3f7440', .6, 0)
TRONCO = Mat('5b5148', .9, 0)
CASCO = Mat('17171d', .35, .1)
NEON = Mat('ffffff', .3, 0, 'neon')
ETIQ = Mat('f4efe2', .5, 0)
AZUL = Mat('27508f', .4, 0)


def poste():
    """Poste de avenida com braço sobre a pista."""
    obs = [caixa('base', (0, 0, .28), (.34, .34, .56), FERRO, .03, 1),
           tubo('mastro', [(0, 0, .5), (0, 0, 7.6), (-.35, 0, 8.55), (-1.15, 0, 9.0), (-2.3, 0, 9.12)], .08, FERRO, 10, 4, [.095, .070, .055, .045, .040]),
           caixa('cabeca', (-2.62, 0, 9.12), (.92, .30, .13), FERRO, .05, 2), caixa('lente', (-2.64, 0, 9.045), (.70, .22, .03), SODIO, .01, 1)]
    obs.append(tubo('anel', [(0, 0, 3.4), (0, 0, 3.5)], .105, FERRO_CLARO, 10))
    return obs


def suzuranto():
    """Luminária do bairro japonês: globos ovais pendentes em arcos."""
    obs = [caixa('base', (0, 0, .30), (.36, .36, .60), VERM, .05, 2), tubo('mastro', [(0, 0, .5), (0, 0, 5.7)], .055, VERM, 10, 0, [.075, .05]),
           tubo('ponta', [(0, 0, 5.7), (0, 0, 6.0)], .03, VERM, 8, 0, [.05, .005])]

    def globo(x, y, z, r):
        g = torno('globo', [(-r * 1.35, .001), (-r * 1.25, r * .45), (-r * .8, r * .85), (0, r), (r * .8, r * .82), (r * 1.2, r * .42), (r * 1.3, .001)], LEITOSA, 14, (0, 0, 0), 'z')
        g.data.transform(Matrix.Translation((x, y, z)))
        c = vinco(torno('capa', [(r * 1.12, r * .52), (r * 1.42, r * .30), (r * 1.55, .001)], VERM, 14, (0, 0, 0), 'z'))
        c.data.transform(Matrix.Translation((x, y, z)))
        return [g, c]
    for s in (-1, 1):
        obs.append(tubo('arco', [(0, 0, 5.2), (0, s * .45, 5.72), (0, s * .95, 5.62), (0, s * 1.05, 5.30)], .022, VERM, 8, 5))
        obs += globo(0, s * 1.05, 5.02, .19)
        obs.append(tubo('arco2', [(0, 0, 4.55), (0, s * .30, 4.95), (0, s * .58, 4.88), (0, s * .64, 4.62)], .020, VERM, 8, 5))
        obs += globo(0, s * .64, 4.36, .165)
    obs += globo(0, 0, 6.14, .20)
    return obs


def orelhao():
    """Telefone público em casca de ovo."""
    casca, dentro = [], []
    for i in range(9):
        v = i / 8
        linha, linha2 = [], []
        for j in range(13):
            a = math.radians(-128 + j * 256 / 12)
            e = math.radians(-46 + v * 134)
            r = .50
            x, y, z = math.cos(e) * math.cos(a) * r, math.cos(e) * math.sin(a) * r * .92, 1.62 + math.sin(e) * r * 1.22
            linha.append((x + .10, y, z))
            linha2.append((x * .955 + .10, y * .955, 1.62 + (z - 1.62) * .955))
        casca.append(linha)
        dentro.append(linha2)
    obs = [painel('casca', casca, FIBRA, .02, 1), painel('dentro', dentro, FIBRA_IN, .004, 1),
           tubo('mastro', [(.42, 0, 0), (.42, 0, 1.2), (.50, 0, 1.75)], .05, FERRO, 10, 3), caixa('fone', (.42, 0, 1.52), (.15, .24, .36), PRETO, .03, 2),
           caixa('visor', (.335, 0, 1.60), (.02, .15, .07), LUZ, .005, 1), tubo('monofone', [(.34, .15, 1.44), (.31, .16, 1.55), (.34, .15, 1.67)], .022, PRETO, 8, 4)]
    return obs


def banca():
    """Banca de jornal aberta, com revistas e letreiro."""
    obs = [caixa('piso', (0, 0, .06), (2.3, 3.6, .12), CONCRETO, .02, 1), caixa('fundo', (1.06, 0, 1.30), (.08, 3.5, 2.4), AZUL, .01, 1),
           caixa('teto', (-.15, 0, 2.58), (2.75, 3.8, .14), FERRO_CLARO, .05, 2), caixa('forro', (0, 0, 2.485), (1.9, 3.3, .03), LUZ)]
    for s in (-1, 1):
        obs += [caixa('lat', (0, s * 1.72, 1.30), (2.1, .07, 2.4), AZUL, .01, 1), tubo('pe', [(-1.05, s * 1.70, 0), (-1.05, s * 1.70, 2.55)], .035, FERRO, 6)]
    rng = random.Random(7)
    cores = ['b83a2e', 'e0b23c', '2f6fa8', 'e9e2d0', '3a8a5a', '8a3a86', 'd8692e', '1f2b48']
    for lin in range(4):
        obs.append(caixa('prat', (.86 - lin * .0, 0, .52 + lin * .47), (.30, 3.3, .025), FERRO, .005, 1))
        for i in range(13):
            obs.append(caixa('rev', (.84, -1.50 + i * .25, .70 + lin * .47), (.02, .20, .28), Mat(rng.choice(cores), .5), rot=(0, .22, 0)))
    obs += [caixa('balcao', (-.70, .3, .50), (.55, 2.1, .80), AZUL, .02, 1), caixa('pilha', (-.72, .75, .97), (.42, .50, .14), BRANCO, .01, 1), caixa('pilha', (-.72, -.05, .95), (.42, .50, .10), Mat('d8c9a0', .8), .01, 1),
            caixa('letreiro', (-1.50, 0, 2.72), (.06, 2.9, .36), LUZ, .02, 1)]
    obs.append(texto('nome', 'REVISTAS', .26, VERM, Matrix.Translation((-1.535, 0, 2.71)) @ Matrix.Rotation(-math.pi / 2, 4, 'Z') @ Matrix.Rotation(math.pi / 2, 4, 'X'), .002))
    return obs


def ponto():
    """Abrigo de ônibus com painel luminoso."""
    obs = [caixa('teto', (.10, 0, 2.52), (1.75, 4.2, .09), FERRO, .03, 2), caixa('luz', (.10, 0, 2.465), (.12, 3.6, .02), LUZ),
           caixa('banco', (.42, -.35, .47), (.42, 2.4, .06), MADEIRA, .02, 1), caixa('painelm', (.15, 1.92, 1.32), (1.2, .16, 2.0), FERRO, .03, 1)]
    for y in (-1.95, 0, 1.95):
        obs.append(tubo('pe', [(.72, y, 0), (.72, y, 2.5)], .04, FERRO, 8))
    for y in (-1.3, .5):
        obs.append(caixa('apoio', (.42, y, .23), (.30, .05, .44), FERRO))
    for s, cor in ((-1, 'ff5a7a'), (1, '5ad0ff')):
        obs.append(caixa('anuncio', (.15, 1.92 + s * .084, 1.35), (1.04, .01, 1.76), Mat(cor, .4, 0, 'janela'), .01, 1))
        obs.append(caixa('faixaa', (.15, 1.92 + s * .092, .80), (1.04, .008, .30), PRETO))
        obs.append(vinco(torno('sol', [(0, .001), (0, .30), (.01, .30)], Mat('fff2c0', .4, 0, 'janela'), 24, (0, 0, 0), 'x')))
        obs[-1].data.transform(Matrix.Translation((.15, 1.92 + s * .092, 1.55)) @ Matrix.Rotation(math.pi / 2, 4, 'Z'))
    return obs


def semaforo():
    """Coluna com braço projetado e dois grupos focais; o verde fica aceso."""
    obs = [caixa('base', (0, 0, .2), (.40, .40, .4), FERRO, .03, 1), tubo('coluna', [(0, 0, .3), (0, 0, 5.4), (-.4, 0, 5.95), (-1.2, 0, 6.1), (-6.2, 0, 6.25)], .09, FERRO, 10, 4, [.11, .09, .08, .07, .05])]

    def foco(x, z):
        o = [caixa('anteparo', (x, 0, z), (.62, .03, 1.28), PRETO, .02, 1), caixa('caixa', (x, -.12, z), (.34, .22, 1.0), PRETO, .03, 1)]
        for i, m in enumerate((VERDE, APAGADO, APAGADO)):
            zz = z - .32 + i * .32
            o.append(vinco(torno('lente', [(0, .001), (0, .11)], m, 16, (0, 0, 0), 'x')))
            o[-1].data.transform(Matrix.Translation((x, -.245, zz)) @ Matrix.Rotation(-math.pi / 2, 4, 'Z'))
            o.append(painel('aba', [[(x + math.cos(a) * .125, -.23, zz + math.sin(a) * .125) for a in (0, .8, 1.57, 2.34, 3.14)], [(x + math.cos(a) * .125, -.40, zz + math.sin(a) * .125) for a in (.15, .8, 1.57, 2.34, 2.99)]], PRETO, .008, 1))
        return o
    return obs + foco(-6.0, 5.55) + foco(-2.6, 5.45) + foco(0, 3.0)


def pessoa(semente, guarda=None, casaco='3a3f52', calca='1c1e28', passo=.22):
    """Pedestre com proporção humana; o corpo é fundido por voxel e reduzido."""
    M = Mat(casaco, .75)
    partes = []

    def membro(pts, raios):
        partes.append(tubo('m', pts, .05, M, 8, 3, raios))
    membro([(0, 0, .92), (0, .01, 1.12), (0, .015, 1.32), (0, .01, 1.46)], [.155, .145, .175, .085])
    for l in (-1, 1):
        f = l * passo
        membro([(l * .085, 0, .92), (l * .095, f * .55, .50), (l * .095, f * (1.0 if f > 0 else 1.25), .10)], [.092, .066, .048])
        if guarda and l == 1:
            membro([(.19, 0, 1.40), (.25, .02, 1.14), (.16, .22, 1.22)], [.062, .050, .036])
        else:
            membro([(l * .19, 0, 1.40), (l * .245, -f * .25, 1.13), (l * .235, -f * .55 + .04, .88)], [.062, .050, .036])
    # Aba do casaco.
    partes.append(torno('aba', [(1.02, .165), (.72, .205), (.70, .001)], M, 14, (0, 0, 0), 'z'))
    bpy.ops.object.select_all(action='DESELECT')
    for p in partes:
        p.select_set(True)
    bpy.context.view_layer.objects.active = partes[0]
    bpy.ops.object.join()
    c = partes[0]
    mod(c, 'REMESH', mode='VOXEL', voxel_size=.022, use_smooth_shade=True)
    mod(c, 'SMOOTH', factor=.5, iterations=4)
    aplicar(c)
    reduzir(c, 900)
    MATS[c.name] = M
    baixo = linear(calca)

    def cor(pos, nor, at):
        pos, nor, at = recortar(pos, nor, at, [lambda p: p[:, 2] - .70])
        z = np.repeat(pos.reshape(-1, 3, 3).mean(1)[:, 2], 3)
        at[z < .70, :3] = baixo
        return pos, nor, at
    obs = [c]
    pele = Mat(['c68e62', '8a5a3a', 'e2b48c', '6a4129'][semente % 4], .6)
    cab = Mat(['120c08', '241710', '3b2616', '0d0d10'][semente % 4], .6)
    obs.append(loft('cabeca', [(-.085, 1.61, .04, .06, .06, 2.2), (-.05, 1.61, .075, .10, .10, 2.2), (.03, 1.60, .078, .11, .12, 2.2), (.09, 1.59, .05, .08, .10, 2.2)], pele, 10, 1))
    obs.append(loft('cabelo', [(-.105, 1.63, .045, .06, .07, 2.2), (-.055, 1.635, .085, .095, .11, 2.2), (.02, 1.65, .086, .085, .03, 2.2), (.075, 1.665, .06, .055, .01, 2.2)], cab, 10, 1))
    for l in (-1, 1):
        f = l * passo * (1.0 if l * passo > 0 else 1.25)
        obs.append(caixa('sapato', (l * .095, f + .05, .045), (.09, .25, .09), PRETO, .03, 1))
    if guarda:
        g = Mat(guarda, .35, 0)
        cx, cy, z0 = .12, .20, 2.02
        verts, faces, n, anels = [(cx, cy, z0 + .20)], [], 8, 3
        for a in range(1, anels + 1):
            t = a / anels
            for k in range(n * 2):
                ang = math.pi * k / n
                r = .58 * t * (1 if k % 2 == 0 else .94)
                verts.append((cx + math.cos(ang) * r, cy + math.sin(ang) * r, z0 + .20 - .24 * t ** 1.9 + (0 if k % 2 == 0 else .02 * t)))
        m = n * 2
        faces += [(0, 1 + k, 1 + (k + 1) % m) for k in range(m)]
        for a in range(anels - 1):
            faces += [(1 + a * m + k, 1 + (a + 1) * m + k, 1 + (a + 1) * m + (k + 1) % m, 1 + a * m + (k + 1) % m) for k in range(m)]
        gc = novo('guarda', verts, faces, g)
        mod(gc, 'SOLIDIFY', thickness=.008)
        obs.append(vinco(virar(aplicar(gc)), 30))
        obs.append(tubo('haste', [(cx, cy, 1.18), (cx, cy, z0 + .27)], .010, CROMO, 6))
    return obs, {c.name: cor}


def palmeira():
    """Palmeira de avenida: estipe anelado e folhas com folíolos."""
    rng = random.Random(4)
    alt = 7.4
    pts, raios = [], []
    for i in range(12):
        t = i / 11
        pts.append((.25 * t * t, .10 * math.sin(t * 2), alt * t))
        raios.append(.19 - .07 * t + (.05 if i == 0 else 0) + (.02 if i > 9 else 0))
    obs = [tubo('estipe', pts, .15, TRONCO, 9, 0, raios), tubo('palmito', [(.25, .09, alt - .05), (.26, .09, alt + .75)], .10, FOLHA2, 8, 0, [.125, .06])]
    topo = Vector((.26, .09, alt + .55))
    n = 17
    for i in range(n):
        az = i * 2.399 + rng.random() * .3
        ergue = 1.15 - 1.55 * (i / n) + rng.random() * .15
        comp = 2.5 + rng.random() * .5
        d = Vector((math.cos(az), math.sin(az), 0))
        lado = Vector((-d.y, d.x, 0))
        verts, faces = [], []
        m = 15
        eixo = []
        for k in range(m + 1):
            t = k / m
            h = math.sin(ergue) * comp * t - 1.55 * t ** 2.2 * (1.0 if ergue > 0 else .7)
            eixo.append(topo + d * (math.cos(ergue * .8) * comp * t * (1 - .18 * t * t)) + Vector((0, 0, h)))
        for k in range(m):
            p, q = eixo[k], eixo[k + 1]
            t = (k + .5) / m
            larg = .62 * math.sin(math.pi * min(1, .16 + t * .86)) + .05
            tang = (q - p).normalized()
            for s in (-1, 1):
                pt = p + lado * (s * larg) + tang * (larg * .55) - Vector((0, 0, larg * .55))
                b = len(verts)
                verts += [p, p.lerp(q, .62), pt]
                faces.append((b, b + 1, b + 2) if s > 0 else (b, b + 2, b + 1))
        f = novo('folha', verts, faces, FOLHA if i % 3 else FOLHA2, liso=False)
        obs.append(f)
        obs.append(tubo('nervo', eixo[::3], .015, FOLHA2, 4, 0, [.022 - .003 * j for j in range(len(eixo[::3]))]))
    return obs


def miudos():
    """Peças presas aos prédios."""
    ar = [caixa('corpo', (0, 0, 0), (.62, .80, .52), BRANCO, .03, 1), caixa('grelha', (-.315, -.12, 0), (.02, .48, .44), PRETO, .01, 1),
          caixa('sup', (.0, .30, -.29), (.66, .04, .05), FERRO), caixa('sup', (.0, -.30, -.29), (.66, .04, .05), FERRO)]
    ar.append(vinco(torno('helice', [(0, .03), (0, .17), (-.01, .18), (-.01, .03)], FERRO_CLARO, 14, (0, 0, 0), 'x', True)))
    ar[-1].data.transform(Matrix.Translation((-.325, -.12, 0)))
    agua = [vinco(torno('tanque', [(0, .001), (0, 1.05), (.08, 1.12), (1.35, 1.12), (1.45, 1.05), (1.70, .35), (1.74, .001)], AZUL, 18, (0, 0, .9), 'z'))]
    agua += [caixa('viga', (0, y, .82), (2.3, .12, .16), FERRO) for y in (-.6, .6)]
    agua += [tubo('pe', [(x, y, 0), (x, y, .8)], .06, FERRO, 6) for x in (-.9, .9) for y in (-.6, .6)]
    antena = [tubo('mastro', [(0, 0, 0), (0, 0, 3.2)], .022, FERRO_CLARO, 5), tubo('boom', [(0, -.9, 2.9), (0, .9, 2.9)], .014, FERRO_CLARO, 4)]
    for i in range(8):
        antena.append(tubo('el', [(-.55 + i * .04, -.85 + i * .24, 2.9), (.55 - i * .04, -.85 + i * .24, 2.9)], .008, FERRO_CLARO, 4))
    antena.append(tubo('el', [(-.4, .3, 2.2), (.4, .3, 2.2)], .010, FERRO_CLARO, 4))
    return dict(ar=ar, agua=agua, antena=antena)


def lixeira():
    return [vinco(torno('corpo', [(.25, .001), (.25, .20), (.95, .24), (.97, .24), (.97, .20), (.60, .19)], Mat('b8581c', .5), 14, (0, 0, 0), 'z')), tubo('pe', [(.24, 0, 0), (.24, 0, 1.05)], .025, FERRO, 6)]


def fita():
    """VHS colecionável: caixa, janela, carretéis, etiqueta e fio de luz."""
    obs = [caixa('corpo', (0, 0, 0), (1.30, .19, .72), CASCO, .035, 2), caixa('rebaixo', (0, -.092, .03), (1.02, .02, .40), Mat('0c0c10', .3), .02, 1),
           caixa('etiqueta', (0, -.100, -.02), (.34, .02, .30), ETIQ, .02, 1), caixa('listra', (0, -.112, .06), (.34, .004, .05), Mat('ff3d8b', .4, 0, 'neon')), caixa('listra', (0, -.112, .00), (.34, .004, .03), Mat('ffffff', .4, 0, 'neon')),
           caixa('lomb', (0, 0, .365), (1.0, .13, .012), ETIQ, .004, 1), caixa('tampa', (0, .02, -.34), (1.26, .17, .07), Mat('24242c', .4), .015, 1)]
    for s in (-1, 1):
        for y, sinal in ((-.102, 1), (.092, -1)):
            obs.append(vinco(torno('carretel', [(0, .05), (0, .135), (.012, .135), (.012, .05)], BRANCO, 18, (0, 0, 0), 'x', True)))
            obs[-1].data.transform(Matrix.Translation((s * .335, y, .03)) @ Matrix.Rotation(math.pi / 2, 4, 'Z'))
            for k in range(6):
                a = k * math.pi / 3
                obs.append(caixa('dente', (s * .335 + math.cos(a) * .055, y, .03 + math.sin(a) * .055), (.03, .02, .014), BRANCO, rot=(0, -a, 0)))
    x, z = .69, .40
    obs.append(tubo('halo', [(-x, 0, -z), (x, 0, -z), (x, 0, z), (-x, 0, z), (-x, 0, -z)], .018, NEON, 6))
    return obs


PECAS = [('poste', poste), ('suzuranto', suzuranto), ('orelhao', orelhao), ('banca', banca), ('ponto', ponto), ('semaforo', semaforo),
         ('palmeira', palmeira), ('lixeira', lixeira), ('fita', fita)]
GENTE = [('pessoa1', 1, 'd8303a', '8a2f3a', '20202a', .20), ('pessoa2', 2, 'f0c33c', '34506e', '15161c', -.17),
         ('pessoa3', 3, None, 'b9ab8a', '2b2f3a', .12), ('pessoa4', 0, 'e9e6ff', '26262e', '30343e', .02), ('pessoa5', 1, '2fb9c9', '6e5a7c', '191a22', .24)]
# Triângulos e menor detalhe (m) da versão que aparece a mais de 70 m e no reflexo.
LONGE = dict(poste=(110, .12), suzuranto=(330, .15), orelhao=(260, .15), banca=(260, .3), ponto=(180, .2), semaforo=(200, .15), palmeira=(330, .2))

if __name__ == '__main__':
    saida = sys.argv[1] if len(sys.argv) > 1 else '../../../labs/neon-rider/assets'
    if '--previa' in sys.argv:
        pasta = sys.argv[sys.argv.index('--previa') + 1]
        limpar()
        y = 9.0
        for nome, fn in PECAS:
            esp = dict(banca=4.6, ponto=5, semaforo=2.5, palmeira=4, suzuranto=3).get(nome, 1.8)
            for ob in fn():
                ob.data.transform(Matrix.Translation((0, y - esp / 2, 0 if nome != 'fita' else .8)))
            y -= esp
        for nome, s, g, c, k, p in GENTE:
            obs, cores = pessoa(s, g, c, k, p)
            for ob in obs:
                ob.data.transform(Matrix.Translation((-2.2, 2.0 - s * .1 - len(nome) * 0 + (GENTE.index((nome, s, g, c, k, p)) - 2) * 1.3, 0)))
        previa(f'{pasta}/rua.png', (-21, -5, 3.6), (0, -2.2, 3.2), (1500, 640), 10, 33, 3)
        previa(f'{pasta}/gente.png', (-8, -1.5, 1.7), (0, 1.6, 1.25), (1300, 560), 10, 40, 1.4)
        sys.exit()
    pac = Pacote()
    for nome, fn in PECAS:
        limpar()
        MATS.clear()
        obs = fn()
        pac.no(nome, obs)
        if nome in LONGE:
            pac.no(nome + '_longe', aliviar(obs, *LONGE[nome]))
    for nome, s, g, c, k, p in GENTE:
        limpar()
        MATS.clear()
        obs, cores = pessoa(s, g, c, k, p)
        pac.no(nome, obs, (0, 0, 0), cores)
        pac.no(nome + '_longe', aliviar(obs, 170, .05), (0, 0, 0), cores)
    limpar()
    for nome, obs in miudos().items():
        pac.no(nome, obs)
    for no in pac.nos:
        pac.assar([[no['nome']]], raios=24, alcance=.9, chao=no['nome'] not in ('fita', 'ar', 'antena'))
    pac.gravar(saida + '/rua.glb')
