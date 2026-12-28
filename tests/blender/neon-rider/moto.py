"""Moto e piloto do Neon Rider. Uso: python moto.py [pasta de saída] [--previa pasta]"""
import math
import sys

from malha import *

VERMELHO = Mat('c8141c', .24, .25)
VERMELHO_ESC = Mat('7d0a12', .3, .25)
BRANCO = Mat('ece7dc', .3, .05)
PRETO = Mat('0e0f13', .42, .1)
FOSCO = Mat('16171b', .78, 0)
BORRACHA = Mat('121214', .7, 0)
METAL = Mat('9aa0a8', .3, .95)
ESCURO = Mat('34373e', .4, .85)
DOURADO = Mat('b98a3a', .32, .95)
VIDRO = Mat('0b1016', .06, .1)
FAROL = Mat('fff3da', .2, 0, 'farol')
LANTERNA = Mat('ff1c14', .3, 0, 'lanterna')
NEON = Mat('ffffff', .3, 0, 'neon')
SETA_E = Mat('ff8a1a', .3, 0, 'seta_e')
SETA_D = Mat('ff8a1a', .3, 0, 'seta_d')
PLACA = Mat('d9a51c', .5, 0, 'placa')
TINTA = Mat('1c1d22', .6, 0)

COURO_BRANCO = Mat('e6dfd0', .46, 0)
COURO_VERM = Mat('b3131b', .42, 0)
COURO_PRETO = Mat('17171b', .5, 0)
CALCA = Mat('1d2030', .72, 0)
SOLA = Mat('0b0b0d', .8, 0)

TRAS, FRENTE, RAIO = (0, -.72, .322), (0, .80, .312), .322


def roda(prefixo, centro, raio, largura, discos):
    """Pneu, aro com fio de neon, raios duplos e discos."""
    cx, cy, cz = centro
    l = largura / 2
    aro = raio * .69
    pneu = []
    for i in range(15):
        a = math.pi * (i / 14 - .5)
        pneu.append((math.sin(a) * l, raio - (1 - math.cos(a) ** .82) * raio * .165))
    pneu = [(-l * .82, aro)] + [(-l * .98, aro + raio * .07)] + pneu + [(l * .98, aro + raio * .07), (l * .82, aro)]
    obs = [torno(prefixo + 'pneu', pneu, BORRACHA, 56, centro)]
    # Sulcos: filetes escuros na banda, inclinados e alternados.
    for i in range(28):
        a = 2 * math.pi * i / 28
        lado = 1 if i % 2 else -1
        s = caixa('sulco', (lado * l * .42, 0, raio - .0088), (l * .62, .010, .010), SOLA, rot=(0, lado * .23, lado * .55))
        s.data.transform(Matrix.Rotation(a, 4, 'X'))
        s.data.transform(Matrix.Translation(centro))
        obs.append(s)
    perfil = [(-l * .8, aro), (-l * .8, aro - .016), (-l * .5, aro - .034), (l * .5, aro - .034), (l * .8, aro - .016), (l * .8, aro)]
    obs.append(vinco(torno(prefixo + 'aro', perfil, ESCURO, 56, centro)))
    for lado in (-1, 1):
        obs.append(torno(prefixo + 'fio', [(lado * l * .815, aro - .001), (lado * l * .86, aro - .006), (lado * l * .815, aro - .012)], NEON, 56, centro, fechado=True))
    for i in range(5):
        for d in (-.13, .13):
            a = 2 * math.pi * i / 5
            b = a + d
            p0 = Vector((0, math.cos(a) * .045, math.sin(a) * .045))
            p1 = Vector((0, math.cos(b) * (aro - .028), math.sin(b) * (aro - .028)))
            for lado in (-1, 1):
                obs.append(tubo('raio', [p0 + Vector((lado * l * .32, 0, 0)) + Vector(centro), p1 + Vector((lado * l * .55, 0, 0)) + Vector(centro)],
                                .011, ESCURO, 6, raios=[.015, .010]))
    obs.append(vinco(torno(prefixo + 'cubo', [(-l * .75, 0.001), (-l * .75, .034), (-l * .3, .052), (l * .3, .052), (l * .75, .034), (l * .75, .001)], ESCURO, 24, centro)))
    for lado in discos:
        x = lado * l * .72
        obs.append(vinco(torno(prefixo + 'disco', [(x, raio * .30), (x + .005, raio * .30), (x + .005, raio * .49), (x, raio * .49)], METAL, 48, centro, fechado=True)))
        obs.append(vinco(torno(prefixo + 'suporte', [(x - .002, .03), (x + .007, .03), (x + .007, raio * .33), (x - .002, raio * .33)], PRETO, 24, centro, fechado=True)))
    return obs


def carenagem():
    obs = []
    # Bico: cunha baixa com a faixa de farol de ponta a ponta.
    bico = loft('bico', [
        (1.010, .800, .100, .030, .046, 3.4), (.985, .806, .150, .048, .062, 3.4), (.930, .818, .186, .076, .080, 3.2),
        (.84, .836, .212, .108, .096, 3), (.72, .852, .232, .134, .112, 2.9), (.58, .862, .240, .142, .13, 3),
        (.46, .858, .224, .118, .13, 3)], VERMELHO, 18, 1)
    obs.append(bico)
    bvh = BVHTree.FromObject(bico, bpy.context.evaluated_depsgraph_get())

    def frontal(x, z, folga):
        d = Vector((-x * 1.1, -1, 0)).normalized()
        h = bvh.ray_cast(Vector((x, 1.1, z)) - d * .3, d, 2)
        return h[0] + h[1] * folga

    # Dois faróis em cunha com moldura preta e tomada de ar embaixo.
    for l in (-1, 1):
        xs = [l * v for v in (.042, .075, .115, .152, .182)]
        obs.append(painel('moldura', [[frontal(x, z + (abs(x) - .042) * k, .003) for x in xs] for z, k in ((.812, .36), (.796, .27), (.778, .17))], PRETO, .010, 1))
        xs = [l * v for v in (.052, .080, .115, .148, .174)]
        obs.append(painel('farol', [[frontal(x, z + (abs(x) - .042) * k, .009) for x in xs] for z, k in ((.804, .34), (.796, .27), (.788, .20))], FAROL, .010, 1))
    obs.append(painel('boca', [[frontal(x, z, .003) for x in (-.10, -.06, 0, .06, .10)] for z in (.768, .760, .752)], FOSCO, .008, 1))
    # Bolha.
    obs.append(painel('bolha', [
        [(-.150, .80, .925), (-.08, .88, .930), (0, .905, .932), (.08, .88, .930), (.150, .80, .925)],
        [(-.172, .66, 1.015), (-.095, .735, 1.045), (0, .76, 1.055), (.095, .735, 1.045), (.172, .66, 1.015)],
        [(-.168, .53, 1.075), (-.095, .585, 1.128), (0, .60, 1.142), (.095, .585, 1.128), (.168, .53, 1.075)],
        [(-.150, .455, 1.10), (-.085, .485, 1.160), (0, .495, 1.176), (.085, .485, 1.160), (.150, .455, 1.10)]], VIDRO, .006, 2))
    # Lateral: painel superior vermelho, lâmina branca e quilha preta.
    obs += painel('lateral', [
        [(.205, .74, .815), (.232, .55, .895), (.222, .34, .915), (.190, .16, .880)],
        [(.225, .70, .745), (.262, .50, .775), (.258, .28, .775), (.215, .06, .745)],
        [(.205, .60, .660), (.258, .42, .630), (.262, .20, .610), (.222, .00, .605)],
        [(.165, .47, .560), (.232, .33, .500), (.245, .12, .470), (.215, -.06, .480)]], VERMELHO, .012, 2, True)
    obs += painel('lamina', [
        [(.170, .465, .548), (.238, .325, .487), (.250, .115, .457), (.220, -.07, .467)],
        [(.158, .425, .505), (.232, .295, .435), (.246, .085, .405), (.216, -.10, .418)]], BRANCO, .012, 2, True)
    obs += painel('quilha', [
        [(.150, .415, .492), (.226, .285, .422), (.240, .075, .392), (.210, -.11, .405)],
        [(.120, .360, .335), (.195, .230, .270), (.212, .020, .250), (.185, -.18, .275)],
        [(.040, .300, .235), (.090, .180, .185), (.095, -.03, .170), (.080, -.20, .195)],
        [(.000, .290, .225), (.000, .170, .172), (.000, -.04, .158), (.000, -.21, .185)]], PRETO, .012, 2, True)
    for lado in (-1, 1):
        for i in range(3):
            obs.append(caixa('guelra', (lado * (.262 - i * .001), .36 - i * .075, .700 - i * .012), (.02, .014, .085), FOSCO, .003, 1, (.5, 0, 0)))
        # Fio de neon na linha de cintura.
        obs.append(tubo('fio', [(lado * .205, .735, .762), (lado * .240, .60, .742), (lado * .270, .42, .705), (lado * .272, .22, .690), (lado * .232, .03, .680)], .0045, NEON, 6, 5))
    # Paralama dianteiro.
    arco = []
    for i in range(7):
        a = math.radians(18 + i * 22)
        r = .345
        y, z = FRENTE[1] + math.cos(a) * r, FRENTE[2] + math.sin(a) * r
        rb = .30
        yb, zb = FRENTE[1] + math.cos(a) * rb, FRENTE[2] + math.sin(a) * rb
        w = .078 if 0 < i < 6 else .05
        arco.append([(-w, yb, zb), (-w * .9, y - .004, z - .004), (0, y + .008 * math.cos(a), z + .008), (w * .9, y - .004, z - .004), (w, yb, zb)])
    obs_frente = [painel('paralama', arco, VERMELHO, .008, 2)]
    # Tanque: ombros largos, cintura fina para os joelhos.
    obs.append(loft('tanque', [
        (.40, .87, .10, .05, .08, 2.6), (.34, .895, .165, .085, .12, 2.8), (.22, .915, .196, .115, .16, 2.9),
        (.08, .915, .190, .110, .17, 2.8), (-.05, .895, .150, .085, .17, 2.6), (-.17, .865, .112, .045, .14, 2.6),
        (-.22, .85, .09, .02, .10, 2.4)], VERMELHO, 16, 1))
    obs.append(painel('faixa', [
        [(-.055, .37, .955), (0, .385, .962), (.055, .37, .955)],
        [(-.062, .22, 1.028), (0, .22, 1.036), (.062, .22, 1.028)],
        [(-.058, .07, 1.021), (0, .07, 1.030), (.058, .07, 1.021)],
        [(-.045, -.06, .976), (0, -.06, .986), (.045, -.06, .976)],
        [(-.032, -.16, .910), (0, -.16, .918), (.032, -.16, .910)]], BRANCO, .006, 2))
    obs.append(vinco(torno('tampa', [(1.034, .001), (1.034, .034), (1.028, .038)], METAL, 20, (0, .15, 0), 'z')))
    # Banco em dois níveis.
    obs.append(loft('banco', [
        (-.15, .845, .085, .03, .05, 3), (-.22, .848, .125, .035, .05, 3), (-.34, .845, .145, .035, .05, 3),
        (-.46, .858, .135, .045, .05, 3), (-.51, .885, .115, .04, .05, 3)], COURO_PRETO, 14, 1))
    # Rabeta: cunha alta e truncada, com a lanterna atravessando a traseira.
    obs.append(loft('rabeta', [
        (-.40, .845, .132, .03, .11, 3.2), (-.52, .885, .140, .055, .12, 3.2), (-.66, .925, .142, .058, .108, 3.4),
        (-.82, .955, .135, .050, .085, 3.6), (-.95, .972, .124, .040, .062, 3.8), (-.985, .974, .118, .036, .055, 4)], VERMELHO, 18, 1))
    obs.append(painel('faixarab', [
        [(-.05, -.52, .944), (0, -.52, .950), (.05, -.52, .944)],
        [(-.055, -.70, .990), (0, -.70, .997), (.055, -.70, .990)],
        [(-.05, -.90, 1.012), (0, -.90, 1.018), (.05, -.90, 1.012)],
        [(-.045, -.975, 1.008), (0, -.975, 1.013), (.045, -.975, 1.008)]], BRANCO, .006, 2))
    obs.append(caixa('traseira', (0, -.986, .966), (.232, .018, .078), PRETO, .012, 2))
    obs.append(painel('lanterna', [
        [(-.118, -.982, .998), (-.055, -.999, 1.001), (0, -1.002, 1.002), (.055, -.999, 1.001), (.118, -.982, .998)],
        [(-.120, -.986, .958), (-.055, -1.001, .956), (0, -1.004, .955), (.055, -1.001, .956), (.120, -.986, .958)]], LANTERNA, .014, 1))
    for lado in (-1, 1):
        obs.append(painel('barbatana', [
            [(lado * .128, -.60, .905), (lado * .150, -.80, .958), (lado * .136, -.985, .990)],
            [(lado * .138, -.62, .868), (lado * .158, -.82, .922), (lado * .140, -.99, .955)]], PRETO, .010, 1))
        obs.append(tubo('fiorab', [(lado * .147, -.50, .868), (lado * .156, -.68, .912), (lado * .150, -.86, .948), (lado * .132, -.98, .966)], .004, NEON, 6, 4))
        # Escapes sob a rabeta.
        obs.append(vinco(torno('escape', [(0, .036), (.30, .047), (.315, .050), (.335, .046), (.335, .034), (.18, .030)], ESCURO, 20, (0, 0, 0), 'x')))
        obs[-1].data.transform(Matrix.Translation((lado * .068, -.655, .815)) @ Matrix.Rotation(math.radians(-90), 4, 'Z') @ Matrix.Rotation(math.radians(-9), 4, 'Y'))
        obs.append(vinco(torno('ponteira', [(.300, .0505), (.337, .0515), (.345, .046), (.337, .034), (.30, .033)], DOURADO, 20, (0, 0, 0), 'x')))
        obs[-1].data.transform(Matrix.Translation((lado * .068, -.655, .815)) @ Matrix.Rotation(math.radians(-90), 4, 'Z') @ Matrix.Rotation(math.radians(-9), 4, 'Y'))
        # Setas.
        seta = SETA_D if lado > 0 else SETA_E
        obs.append(tubo('haste', [(lado * .06, -.955, .885), (lado * .165, -.965, .880)], .007, PRETO, 6))
        obs.append(loft('seta', [(-.995, .880, .012, .010, .010, 2.5, lado * .19), (-.985, .880, .030, .016, .016, 3, lado * .19), (-.955, .880, .028, .015, .015, 3, lado * .19), (-.935, .880, .008, .006, .006, 2.5, lado * .19)], seta, 10, 1))
    # Suporte e placa.
    obs.append(caixa('suporte', (0, -.965, .835), (.05, .03, .17), PRETO, .008, 1, (-.28, 0, 0)))
    obs.append(caixa('moldura', (0, -.998, .775), (.205, .012, .125), PRETO, .005, 1, (-.22, 0, 0)))
    obs.append(caixa('placa', (0, -1.006, .774), (.196, .006, .112), PLACA, .003, 1, (-.22, 0, 0)))
    obs.append(texto('letras', 'DP 1984', .058, TINTA, Matrix.Translation((0, -1.0105, .768)) @ Matrix.Rotation(math.radians(90 - 12.6), 4, 'X')))
    # Paralama traseiro rente ao pneu.
    hug = []
    for i in range(6):
        a = math.radians(38 + i * 21)
        r, rb = .350, .318
        y, z = TRAS[1] + math.cos(a) * r, TRAS[2] + math.sin(a) * r
        yb, zb = TRAS[1] + math.cos(a) * rb, TRAS[2] + math.sin(a) * rb
        hug.append([(-.112, yb, zb), (-.098, y - .006, z - .006), (0, y, z), (.098, y - .006, z - .006), (.112, yb, zb)])
    obs.append(painel('rente', hug, PRETO, .008, 2))
    return obs, obs_frente


def mecanica():
    obs = []
    obs.append(caixa('motor', (0, .10, .42), (.34, .44, .34), ESCURO, .03, 2))
    for i in range(7):
        obs.append(caixa('aleta', (0, .20, .50 + i * .022), (.36, .24, .007), METAL, .002, 1))
    for lado in (-1, 1):
        obs.append(vinco(torno('tampamotor', [(0, .001), (0, .075), (-.02, .092), (-.05, .095)], PRETO, 28, (0, 0, 0), 'x')))
        obs[-1].data.transform(Matrix.Translation((lado * .205, -.02, .39)) @ (Matrix.Identity(4) if lado > 0 else Matrix.Rotation(math.pi, 4, 'Z')))
        # Balança em caixa dupla.
        obs.append(prisma('balanca', [(-.10, .47), (-.32, .455), (-.60, .395), (-.80, .345), (-.80, .295), (-.60, .325), (-.30, .345), (-.10, .37)], .034, METAL, .010, 2, lado * .135))
        obs.append(prisma('reforco', [(-.14, .52), (-.30, .515), (-.55, .43), (-.55, .40), (-.30, .465), (-.14, .47)], .022, METAL, .006, 1, lado * .135))
        obs.append(vinco(torno('eixo', [(0, .001), (0, .022), (-.012, .026), (-.05, .026)], DOURADO, 12, (0, 0, 0), 'x')))
        obs[-1].data.transform(Matrix.Translation((lado * .168, TRAS[1], TRAS[2])) @ (Matrix.Identity(4) if lado > 0 else Matrix.Rotation(math.pi, 4, 'Z')))
        # Quadro perimetral.
        obs.append(prisma('quadro', [(.44, .84), (.30, .82), (.02, .66), (-.14, .56), (-.16, .44), (-.08, .44), (.04, .55), (.34, .72), (.46, .76)], .036, METAL, .010, 2, lado * .165))
        # Pedaleiras.
        obs.append(tubo('pedal', [(lado * .17, -.24, .395), (lado * .285, -.25, .395)], .012, METAL, 8))
        obs.append(caixa('calcanheira', (lado * .175, -.27, .43), (.010, .12, .11), ESCURO, .02, 2))
        # Subquadro.
        obs.append(tubo('subquadro', [(lado * .13, -.12, .62), (lado * .115, -.40, .77), (lado * .10, -.70, .86)], .013, ESCURO, 8, 4))
    # Corrente e coroa do lado esquerdo.
    obs.append(vinco(torno('coroa', [(-.092, .05), (-.086, .05), (-.086, .108), (-.092, .108)], DOURADO, 30, TRAS, fechado=True)))
    obs.append(prisma('corrente', [(-.02, .455), (-.72, .432), (-.72, .424), (-.02, .447)], .014, DOURADO, 0, 1, -.092))
    obs.append(prisma('corrente', [(-.02, .345), (-.72, .220), (-.72, .212), (-.02, .337)], .014, DOURADO, 0, 1, -.092))
    # Amortecedor traseiro com mola.
    obs.append(tubo('amortecedor', [(0, -.20, .72), (0, -.34, .44)], .020, ESCURO, 10))
    mola = []
    for i in range(60):
        t = i / 59
        a = t * 2 * math.pi * 6
        c = Vector((0, -.215, .69)).lerp(Vector((0, -.325, .47)), t)
        mola.append(c + Vector((math.cos(a) * .036, math.sin(a) * .032, math.sin(a) * .016)))
    obs.append(tubo('mola', mola, .0065, DOURADO, 6))
    # Coletores do lado de baixo.
    for x in (-.11, -.04, .04, .11):
        obs.append(tubo('coletor', [(x, .30, .47), (x * 1.05, .36, .40), (x * .9, .34, .29), (x * .5, .16, .21), (x * .3, -.10, .205)], .021, DOURADO, 8, 4))
    obs.append(caixa('radiador', (0, .37, .55), (.30, .035, .24), FOSCO, .008, 1, (.18, 0, 0)))
    return obs


def frente():
    """Garfo invertido, mesas, guidões, painel e espelhos. Gira com a direção."""
    obs = []
    for lado in (-1, 1):
        x = lado * .098
        obs.append(tubo('garfo', [(x, .50, .93), (x, .665, .555)], .026, DOURADO, 14))
        obs.append(tubo('haste', [(x, .66, .565), (x, .775, .325)], .019, METAL, 12))
        obs.append(caixa('pinca', (x * .92, .735, .415), (.036, .062, .115), DOURADO, .012, 2, (.42, 0, 0)))
        obs.append(prisma('pe', [(.745, .36), (.80, .355), (.835, .315), (.80, .275), (.755, .30)], .030, ESCURO, .008, 1, x))
        # Semiguidão, manopla, manete.
        obs.append(tubo('guidao', [(x, .475, .945), (lado * .19, .455, .945), (lado * .345, .385, .925)], .011, ESCURO, 8, 4))
        obs.append(tubo('manopla', [(lado * .235, .437, .941), (lado * .352, .382, .924)], .0175, BORRACHA, 12))
        obs.append(tubo('peso', [(lado * .352, .382, .924), (lado * .372, .372, .921)], .019, METAL, 12))
        obs.append(tubo('manete', [(lado * .195, .485, .935), (lado * .26, .478, .925), (lado * .345, .435, .910)], .006, METAL, 6, 4))
        obs.append(caixa('punho', (lado * .205, .462, .950), (.045, .045, .040), PRETO, .010, 2))
        # Espelhos.
        obs.append(tubo('braco', [(lado * .165, .69, .96), (lado * .27, .66, 1.045), (lado * .315, .63, 1.055)], .008, PRETO, 8, 4))
        obs.append(loft('espelho', [(.665, 1.062, .030, .012, .012, 2.6, lado * .345), (.645, 1.062, .066, .028, .028, 3, lado * .345), (.615, 1.062, .070, .031, .031, 3.2, lado * .345), (.607, 1.062, .066, .028, .028, 3.4, lado * .345)], VERMELHO, 12, 1))
        obs.append(caixa('vidroesp', (lado * .345, .6055, 1.062), (.116, .003, .046), VIDRO, .012, 2))
    obs.append(caixa('mesa', (0, .492, .905), (.27, .075, .028), METAL, .012, 2, (-.40, 0, 0)))
    obs.append(caixa('mesab', (0, .570, .735), (.27, .075, .030), METAL, .012, 2, (-.40, 0, 0)))
    obs.append(caixa('painel', (0, .575, .985), (.20, .035, .095), PRETO, .014, 2, (-.75, 0, 0)))
    obs.append(caixa('tela', (0, .560, .992), (.168, .004, .068), NEON, .008, 1, (-.75, 0, 0)))
    return obs


def piloto():
    """Corpo único por voxel, com cores por região, mais capacete, botas e luvas."""
    partes = []

    def membro(pts, raios, k=12):
        t = tubo('membro', pts, .05, COURO_BRANCO, k, 5, raios)
        partes.append(t)

    # Tronco inclinado: quadril em (-.33, .93), ombros em (.10, 1.29).
    a, b = Vector((0, -.34, .925)), Vector((0, .13, 1.315))
    eixo = (b - a).normalized()
    fora = Vector((0, -eixo.z, eixo.y))
    verts, faces, k = [], [], 18
    est = [(-.10, .115, .085, .085), (-.03, .168, .118, .105), (.07, .176, .122, .112), (.19, .160, .108, .112), (.32, .176, .112, .125),
           (.44, .206, .112, .132), (.535, .212, .092, .115), (.60, .150, .066, .085), (.645, .070, .052, .055)]
    for s, w, cos_, bar in est:
        c = a + eixo * s + fora * (.035 * math.sin(s / .645 * math.pi))
        for px, pz in anel(w, cos_, 2.35, k, bar):
            verts.append(c + Vector((px, 0, 0)) + fora * pz)
    m = len(est)
    faces = [(i * k + j, i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k, (i + 1) * k + j) for i in range(m - 1) for j in range(k)]
    faces += [tuple(range(k)), tuple((m - 1) * k + j for j in reversed(range(k)))]
    partes.append(virar(novo('tronco', verts, faces, COURO_BRANCO)))
    for l in (-1, 1):
        membro([(l * .150, .075, 1.275), (l * .245, .115, 1.235), (l * .345, .185, 1.115), (l * .385, .240, 1.030)], [.070, .078, .064, .056])
        membro([(l * .385, .240, 1.030), (l * .378, .315, .985), (l * .335, .385, .950), (l * .312, .408, .942)], [.056, .057, .044, .036])
        membro([(l * .085, -.33, .915), (l * .165, -.19, .885), (l * .222, -.02, .815), (l * .242, .095, .735)], [.108, .098, .082, .068])
        membro([(l * .242, .095, .735), (l * .250, .045, .655), (l * .246, -.095, .545), (l * .238, -.215, .465)], [.068, .070, .063, .049])
    corpo = partes[0]
    bpy.ops.object.select_all(action='DESELECT')
    for p in partes:
        p.select_set(True)
    bpy.context.view_layer.objects.active = corpo
    bpy.ops.object.join()
    mod(corpo, 'REMESH', mode='VOXEL', voxel_size=.0105, use_smooth_shade=True)
    mod(corpo, 'SMOOTH', factor=.6, iterations=5)
    # Rugas do couro nas dobras: ruído esticado na horizontal.
    tex = bpy.data.textures.new('rugas', 'CLOUDS')
    tex.noise_scale = .062
    tex.noise_depth = 2
    vazio = bpy.data.objects.new('mapa', None)
    vazio.scale = (1.9, .85, .62)
    vazio.rotation_euler = (.55, 0, 0)
    bpy.context.collection.objects.link(vazio)
    mod(corpo, 'DISPLACE', texture=tex, strength=.017, mid_level=.5, texture_coords='OBJECT', texture_coords_object=vazio)
    mod(corpo, 'SMOOTH', factor=.4, iterations=1)
    aplicar(corpo)
    reduzir(corpo, 6000)
    MATS[corpo.name] = COURO_BRANCO

    A, E, F = np.array(a), np.array(eixo), np.array(fora)

    def cor(pos, nor, at):
        """Jaqueta clara com ombros, laterais e punhos vermelhos; calça escura com listra."""
        campos = [
            lambda p: (p - A) @ E - .012, lambda p: (p - A) @ E - .050, lambda p: (p - A) @ E - .425 - .35 * np.abs(p[:, 0]),
            lambda p: np.abs(p[:, 0]) - .146, lambda p: np.abs(p[:, 0]) - .092, lambda p: p[:, 1] - .325,
            lambda p: np.abs(p[:, 0]) - .222, lambda p: np.abs(p[:, 0]) - .278 + .10 * (p[:, 2] - .6), lambda p: p[:, 2] - .865,
            lambda p: np.abs(np.abs(p[:, 0]) * .8 + p[:, 1] * .55 - .335) - .012]
        pos, nor, at = recortar(pos, nor, at, campos)
        c = np.repeat(pos.reshape(-1, 3, 3).mean(1), 3, axis=0)
        s, f, x = (c - A) @ E, (c - A) @ F, np.abs(c[:, 0])
        braco = (x > .222) & (c[:, 2] > .9) & (c[:, 1] > 0)
        perna = ~braco & ((s < .012) | (c[:, 2] < .865))
        for m, q in [
                (COURO_VERM, ~braco & ~perna & (x > .146) & (f < .06)),
                (COURO_VERM, ~braco & ~perna & (s > .425 + .35 * x) & (x > .092)),
                (COURO_PRETO, ~braco & ~perna & (s < .050)),
                (COURO_VERM, braco & ((c[:, 1] > .325) | (np.abs(x * .8 + c[:, 1] * .55 - .335) < .012))),
                (CALCA, perna),
                (COURO_VERM, perna & (x > .278 - .10 * (c[:, 2] - .6)) & (c[:, 2] < .80))]:
            at[q, :3] = m.cor
            at[q, 3] = m.rug
        return pos, nor, at

    obs = []
    # Emblema nas costas: raio em relevo, projetado sobre o couro, e vivo refletivo.
    bvh = BVHTree.FromObject(corpo, bpy.context.evaluated_depsgraph_get())

    def costas(x, s, folga=.004):
        o = a + eixo * s + fora * .5 + Vector((x, 0, 0))
        h = bvh.ray_cast(o, -fora, 1)
        return h[0] + h[1] * folga if h[0] else o - fora * .4

    raio = [(-.030, .470), (.062, .470), (.022, .365), (.068, .365), (-.050, .175), (-.010, .310), (-.060, .310)]
    n = len(raio)
    borda = []
    for i in range(n):
        p, q = raio[i], raio[(i + 1) % n]
        for j in range(5):
            t = j / 5
            borda.append((p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t))
    bm = bmesh.new()
    vs = [bm.verts.new((x, y, 0)) for x, y in borda]
    bm.faces.new(vs)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if e.calc_length() > .03], cuts=2)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.verts.index_update()
    vv = [costas(v.co.x, v.co.y, .006) for v in bm.verts]
    ff = [tuple(v.index for v in f.verts) for f in bm.faces]
    bm.free()
    raio_ob = virar(novo('raio', vv, ff, COURO_VERM))
    mod(raio_ob, 'SOLIDIFY', thickness=.006, offset=0)
    obs.append(aplicar(raio_ob))
    for l in (-1, 1):
        obs.append(tubo('vivo', [costas(l * x, s, .002) for x, s in [(.118, .07), (.112, .16), (.108, .25), (.112, .34), (.105, .42), (.075, .50), (.035, .545)]], .0038, NEON, 6, 4))
        # Botas.
        obs.append(tubo('cano', [(l * .240, -.200, .475), (l * .238, -.235, .435), (l * .236, -.262, .400)], .05, COURO_PRETO, 12, 3, [.057, .053, .050]))
        bota = loft('bota', [(-.335, .392, .030, .040, .030, 2.4, l * .236), (-.300, .398, .046, .058, .036, 2.5, l * .236), (-.235, .392, .048, .062, .034, 2.6, l * .238),
                             (-.150, .372, .050, .044, .026, 2.8, l * .242), (-.075, .364, .046, .034, .022, 2.8, l * .246), (-.035, .362, .030, .022, .016, 2.4, l * .248)], COURO_PRETO, 14, 1)
        obs.append(bota)
        obs.append(loft('solado', [(-.332, .358, .030, .010, .010, 3.2, l * .236), (-.285, .360, .045, .011, .011, 3.4, l * .237), (-.15, .346, .050, .010, .010, 3.4, l * .242), (-.032, .342, .030, .009, .009, 3, l * .248)], SOLA, 12, 1))
        # Luvas fechadas na manopla.
        obs.append(loft('luva', [(.345, .950, .020, .020, .018, 2.4, l * .322), (.368, .948, .042, .033, .028, 2.7, l * .312), (.405, .942, .047, .036, .032, 3, l * .302), (.440, .930, .045, .030, .034, 3, l * .296), (.458, .918, .036, .018, .026, 2.6, l * .294)], COURO_PRETO, 14, 1))
        for d in range(4):
            obs.append(tubo('dedo', [(l * (.268 + d * .024), .448 - d * .011, .944 - d * .003), (l * (.267 + d * .024), .462 - d * .011, .920 - d * .003), (l * (.266 + d * .024), .440 - d * .011, .902 - d * .003)], .012, COURO_PRETO, 8, 3))

    # Capacete: casco, viseira, spoiler, faixas e gola.
    c = Vector((0, .235, 1.475))
    cabeca = []

    def casco(nome, esc, mat, corte=None, n=2.25):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=40, ring_count=24, radius=1)
        ob = bpy.context.object
        ob.name = nome
        MATS[ob.name] = mat
        for v in ob.data.vertices:
            x, y, z = v.co
            r = (abs(x) ** n + abs(y) ** n + abs(z) ** n) ** (-1 / n)
            x, y, z = x * r, y * r, z * r
            q = Vector((x * .124, y * .152, z * .134))
            if z < -.25 and y > .1:
                q.y += .020 * min(1, (-z - .25) * 2) * y
            if z > 0 and y < 0:
                q.z += .008 * -y
            q *= esc
            v.co = q
        bm = bmesh.new()
        bm.from_mesh(ob.data)
        if corte:
            bmesh.ops.delete(bm, geom=[f for f in bm.faces if not corte(f.calc_center_median() / esc)], context='FACES')
        bm.to_mesh(ob.data)
        bm.free()
        ob.data.transform(Matrix.Translation(c) @ Matrix.Rotation(math.radians(-10), 4, 'X'))
        ob.data.shade_smooth()
        return ob

    cabeca.append(casco('casco', 1.0, BRANCO, lambda q: q.z > -.118))
    cabeca.append(casco('viseira', 1.022, VIDRO, lambda q: -.040 < q.z < .048 and q.y > .012 and abs(q.x) < .122))
    cabeca.append(casco('aro', 1.012, PRETO, lambda q: -.050 < q.z < .058 and q.y > .0))
    cabeca.append(casco('faixa1', 1.008, COURO_VERM, lambda q: abs(q.x) < .026 and (q.z > .045 or q.y < 0)))
    cabeca.append(casco('faixa2', 1.007, COURO_VERM, lambda q: abs(q.z + .066) < .014 and abs(q.x) > .05))
    for l in (-1, 1):
        cabeca.append(vinco(torno('pivo', [(0, .001), (0, .020), (-.012, .026), (-.03, .026)], PRETO, 20, (0, 0, 0), 'x')))
        cabeca[-1].data.transform(Matrix.Translation(c + Vector((l * .1285, .012, .004))) @ (Matrix.Identity(4) if l > 0 else Matrix.Rotation(math.pi, 4, 'Z')))
    cabeca.append(painel('defletor', [
        [(-.070, .150, 1.592), (0, .150, 1.606), (.070, .150, 1.592)],
        [(-.074, .095, 1.578), (0, .092, 1.596), (.074, .095, 1.578)],
        [(-.062, .048, 1.556), (0, .040, 1.578), (.062, .048, 1.556)]], COURO_VERM, .010, 2))
    # Fio refletivo na nuca, visível da câmera de perseguição.
    cabeca.append(tubo('nuca', [(-.088, .125, 1.425), (-.050, .093, 1.420), (0, .083, 1.418), (.050, .093, 1.420), (.088, .125, 1.425)], .0042, NEON, 6, 4))
    obs.append(tubo('gola', [(0, .125, 1.325), (0, .165, 1.375), (0, .190, 1.405)], .07, COURO_PRETO, 16, 3, [.088, .078, .072]))
    return corpo, cor, obs, cabeca


def montar():
    limpar()
    MATS.clear()
    fixos, paralama = carenagem()
    fixos += mecanica()
    direcao = frente() + paralama
    tras = roda('t', TRAS, .322, .192, [1])
    diant = roda('f', FRENTE, .312, .122, [-1, 1])
    corpo, cor, roupa, cabeca = piloto()
    return fixos, direcao, tras, diant, corpo, cor, roupa, cabeca


if __name__ == '__main__':
    saida = sys.argv[1] if len(sys.argv) > 1 else '../../../labs/neon-rider/assets'
    fixos, direcao, tras, diant, corpo, cor, roupa, cabeca = montar()
    if '--previa' in sys.argv:
        pasta = sys.argv[sys.argv.index('--previa') + 1]
        pintar(corpo, cor(*extrair(corpo)))
        for nome, cam, alvo in [('tras', (.9, -3.6, 1.7), (0, 0, .82)), ('lado', (3.6, .1, 1.0), (0, 0, .75)),
                                ('frente', (-2.1, 3.0, 1.3), (0, .1, .75)), ('perseg', (0, -4.3, 2.2), (0, 0, .9))]:
            previa(f'{pasta}/moto-{nome}.png', cam, alvo, (640, 540), 10, 55)
        sys.exit()
    pac = Pacote()
    partes = [('moto', fixos, (0, 0, 0), 2400), ('direcao', direcao, (0, .50, .93), 700), ('rodaT', tras, TRAS, 500),
              ('rodaF', diant, FRENTE, 500), ('piloto', [corpo] + roupa, (0, -.33, .90), 1700), ('cabeca', cabeca, (0, .165, 1.385), 400)]
    cores = {corpo.name: cor}
    for nome, obs, pivo, _ in partes:
        pac.no(nome, obs, pivo, cores)
    # O reflexo no asfalto usa a versão leve.
    for nome, obs, pivo, alvo in partes:
        pac.no(nome + '_longe', aliviar(obs, alvo, .05), pivo, cores)
    pac.assar([[p[0] for p in partes], [p[0] + '_longe' for p in partes]], raios=48, alcance=.8)
    pac.gravar(saida + '/moto.glb')
