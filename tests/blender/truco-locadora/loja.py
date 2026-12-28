"""Locadora de 1994 em Cycles.  loja.py <balcao|parede> <escala> <amostras> <saida.png>"""
import sys, os, json, re, random
from cena import *
import gente as G
AQUI = os.path.dirname(os.path.abspath(__file__)) + '/'; ART = AQUI + 'art/'; CAPAS = os.environ.get('CAPAS', AQUI + 'capas') + '/'
JS = os.environ.get('LAB', AQUI + '../../../labs/locadora-1994') + '/src/'
V = json.loads(re.search(r'VISTAS = (\{.*?\n\});', open(JS + 'layout.js').read(), re.S)[1])
FILMES = re.findall(r"\n    f\('(\w+)', '[^\n]*?', '(\w+)', 1", open(JS + 'filmes.js').read()); IDS = [a for a, _ in FILMES]
GEN = ['acao', 'terror', 'comedia', 'romance', 'ficcao', 'infantil']
M = {}; _caixa = {}

def materiais():
    M.clear(); _caixa.clear()
    c = Mat('carpete'); uv = c.mapping(1.4); n = c.noise(420, 3, .7); cor = c.mix(c.ramp(c.noise(2.2, 6, .65), (.35, 0), (.7, 1)), srgb('#28304a'), srgb('#363f5c')); cor = c.mix(c.ramp(n, (.3, .0), (.7, .35)), cor, srgb('#141826')); M['carpete'] = c.shade(Base_Color=cor, Roughness=.97, Normal=c.bump(n, .003, .7))
    M['parede'] = paint('parede', '#d8d2c2', .8, dirt=.05, grain=90); M['faixa'] = paint('faixa', '#b81a20', .55, grain=70); M['faixa2'] = paint('faixa2', '#e8a818', .55, grain=70)
    t = Mat('forro'); b = t.node('ShaderNodeTexBrick', offset=0, Color1=srgb('#d6d6d0'), Color2=srgb('#cfcfc8'), Mortar=srgb('#8d8d88'), Scale=1, Mortar_Size=.008, Brick_Width=.625, Row_Height=.625); t.set(b.inputs['Vector'], t.coord('Object')); M['forro'] = t.shade(Base_Color=b.outputs[0], Roughness=.92, Normal=t.bump(t.noise(150, 4, .8), .002, .5))
    M['laminado'] = paint('laminado', '#c9c6bc', .42, dirt=.05); M['prateleira'] = paint('prateleira', '#dcd9d0', .4, dirt=.04); M['azul'] = paint('azul', '#1b2440', .5, dirt=.06); M['preto'] = paint('preto', '#101012', .45); M['metal'] = paint('metal', '#b8bcc0', .3, 1); M['cinza'] = paint('cinza', '#6a6c70', .5)
    M['tampo'] = pbr('tampo', 'white_maple_veneer', 1.1, srgb('#d8b088'), 1.0, .5, coat=.35, coat_rough=.22, wear=.12); M['borda'] = paint('borda', '#3a2418', .4)
    M['tubo'] = glow('tubo', '#eef5ff', 9); M['papel'] = paint('papel', '#ece6d6', .85); M['vidro'] = glass('vidro', (.96, 1, .98, 1), 1.45)
    f = Mat('fita'); M['fita'] = f.shade(Base_Color=srgb('#17171a'), Roughness=.42)
    for n in GEN: M['placa-' + n] = picture('placa-' + n, ART + f'placa-{n}.png', .4)

def capa(fid):
    """Malha da caixa de papelão com capa, lombada e o resto preto. Uma por filme, repetida por instância."""
    if fid in _caixa: return _caixa[fid]
    w, h, d = [v / 2 for v in V['parede']['caixa']]
    v = [(-w, -d, -h), (w, -d, -h), (w, -d, h), (-w, -d, h), (-w, d, -h), (w, d, -h), (w, d, h), (-w, d, h)]
    fs = [(0, 1, 2, 3), (4, 0, 3, 7), (1, 5, 6, 2), (3, 2, 6, 7), (5, 4, 7, 6), (4, 5, 1, 0)]; me = bpy.data.meshes.new('capa-' + fid); me.from_pydata(v, [], fs); l = me.uv_layers.new()
    for p in me.polygons:
        for li, uv in zip(p.loop_indices, ((0, 0), (1, 0), (1, 1), (0, 1))): l.data[li].uv = uv
        p.material_index = {0: 0, 1: 1}.get(p.index, 2)
    for m in (picture('f-' + fid, CAPAS + fid + '.png', .42, .12), picture('l-' + fid, CAPAS + fid + '-lombada.png', .42, .12), M['preto']): me.materials.append(m)
    _caixa[fid] = me; return me

def poe(fid, at, yaw=0, tilt=-.12):
    o = link(bpy.data.objects.new('capa-' + fid, capa(fid))); o.location = at; o.rotation_euler = (tilt, 0, yaw); return o

def fita(at, yaw=0, deitada=True, rot=None):
    """Cartucho VHS preto com etiqueta."""
    o = box('fita', (.187, .103, .025), at, M['fita'], .002, yaw); e = box('etiqueta', (.147, .019, .0004), (0, 0, .0127), M['papel'], 0); e.parent = o; e.location = (0, -.036, .0127)
    if rot: o.rotation_euler = rot
    return o

def estante(x, sentido, y0, y1, z0, fileiras, rnd):
    """Prateleira de parede ao longo de y, com as capas viradas para o corredor. sentido: 1 olha para +x."""
    box('fundo', (.02, y1 - y0, fileiras * .255 + .08), (x - sentido * .012, (y0 + y1) / 2, z0 + fileiras * .1275), M['prateleira'], 0)
    for r in range(fileiras + 1): box('tabua', (.075, y1 - y0, .012), (x + sentido * .036, (y0 + y1) / 2, z0 + r * .255), M['prateleira'], .002)
    for r in range(fileiras):
        box('ripa', (.004, y1 - y0, .022), (x + sentido * .074, (y0 + y1) / 2, z0 + r * .255 + .014), M['laminado'], 0); n = int((y1 - y0) / .122)
        for i in range(n):
            if rnd.random() < .035: continue
            o = poe(rnd.choice(IDS), (x + sentido * .042, y0 + (i + .5) * (y1 - y0) / n, z0 + r * .255 + .104), 0); o.rotation_euler = (-.13, 0, sentido * rad(90) + rnd.uniform(-.05, .05))

def lumin(x, y, comp=1.2, w=34):
    """Calha de fluorescente no forro, com luz de área logo abaixo."""
    box('calha', (.3, comp + .06, .05), (x, y, 2.735), M['prateleira'], .006)
    for k in (-.07, .07): c = lathe('tubo', [(.0125, -comp / 2), (.0125, comp / 2)], M['tubo'], (x + k, y, 2.695), 12); c.rotation_euler = (rad(90), 0, 0)
    area('fluor', (x, y, 2.67), (.26, comp), w, '#eef4ff', (x, y, 0), 165)

def balcao(L):
    rnd = random.Random(7); X, Y0, Y1, H = 3.0, -1.5, 6.6, 2.76
    q = lambda n, w, h, at, m, r=(0, 0, 0), uv=None: quad(n, w, h, at, m, r, uv)
    mesh('chao', [(-X, Y0, 0), (X, Y0, 0), (X, Y1, 0), (-X, Y1, 0)], [(0, 1, 2, 3)], M['carpete'], [(0, 0), (6, 0), (6, 8), (0, 8)]); mesh('forro', [(-X, Y0, H), (-X, Y1, H), (X, Y1, H), (X, Y0, H)], [(0, 1, 2, 3)], M['forro'])
    q('par-e', Y1 - Y0, H, (-X, (Y0 + Y1) / 2, H / 2), M['parede'], (0, 0, rad(90))); q('par-d', Y1 - Y0, H, (X, (Y0 + Y1) / 2, H / 2), M['parede'], (0, 0, rad(-90))); q('par-t', 2 * X, H, (0, Y0, H / 2), M['parede'], (0, 0, rad(180)))
    for s in (-1, 1): box('faixa', (.012, Y1 - Y0, .13), (s * (X - .006), (Y0 + Y1) / 2, 2.38), M['faixa'], 0); box('faixa2', (.012, Y1 - Y0, .035), (s * (X - .006), (Y0 + Y1) / 2, 2.285), M['faixa2'], 0)
    # vitrine: montantes, vidro, letreiro adesivado e porta no meio
    for x in (-X, -1.95, -.55, .55, 1.95, X): box('montante', (.06, .08, H), (x, Y1, H / 2), M['metal'], .004)
    for z, h in ((.24, .48), (2.62, .28)):
        for a, b in ((-X, -.55), (.55, X)): box('peitoril', (b - a, .07, h), ((a + b) / 2, Y1, z), M['faixa'], .003)
    box('verga', (1.1, .07, .2), (0, Y1, 2.62), M['faixa'], .003); box('trava', (.9, .05, .05), (0, Y1 - .04, 1.05), M['metal'], .012); box('porta-b', (1.04, .06, .16), (0, Y1, .08), M['metal'], .003)
    for a, b in ((-1.95, -.55), (.55, 1.95)):
        pass
    v = Mat('vitrine'); im = v.image(ART + 'vitrine.png', ext='CLIP'); v.shade(Base_Color=im.outputs[0], Roughness=.5, Alpha=im.outputs[1], Emission_Color=im.outputs[0], Emission_Strength=.25); v.mat['inteira'] = 1; q('letreiro', 2.2, .45, (-1.78, Y1 - .05, 2.02), v.mat)
    n = Mat('neon'); im = n.image(ART + 'neon-aberto.png', ext='CLIP'); n.shade(Base_Color=(0, 0, 0, 1), Alpha=im.outputs[1], Emission_Color=im.outputs[0], Emission_Strength=9); n.mat['inteira'] = 1; q('neon', .95, .36, (1.28, Y1 - .12, 2.0), n.mat); area('neon-luz', (1.28, Y1 - .2, 2.0), (.8, .25), 5, '#ff4868', (1.0, 3, .8))
    area('rua', (0, Y1 + .9, 2.2), (4, 1.4), 60, '#ffb060', (0, 4, .4))
    for x, k in ((-1.25, 'polvora'), (.92, 'orion'), (1.58, 'acude')): q('cartaz', .5, .9, (x, Y1 - .045, 1.05), picture('cz-' + k, CAPAS + k + '.png', .5))
    # paredes de filmes e gôndolas
    for s in (-1, 1): estante(s * (X - .02), -s, 1.35, 6.2, .5, 6, rnd)
    for gx in (-1.42, 1.42):
        box('gondola', (.34, 2.3, 1.18), (gx, 4.2, .62), M['prateleira'], .01)
        for s in (-1, 1): estante(gx + s * .19, s, 3.1, 5.3, .16, 4, rnd)
        for i in range(15): o = poe(rnd.choice(IDS), (gx, 3.2 + i * .148, 1.315), rnd.uniform(-.1, .1), -.25)
        for r in range(4):
            for c in range(2): poe(rnd.choice(IDS), (gx + (c - .5) * .15, 3.02, .30 + r * .255), rnd.uniform(-.05, .05))
    for i, g in enumerate(GEN):
        s = -1 if i < 3 else 1; y = (2.3, 3.7, 5.1)[i % 3]; x = s * 1.42; q('ph-' + g, .8, .2, (x, y, 2.36), M['placa-' + g]); q('ph2-' + g, .8, .2, (x, y + .01, 2.36), M['placa-' + g], (0, 0, rad(180)))
        for k in (-.34, .34): lathe('fio', [(.0015, 0), (.0015, .32)], M['cinza'], (x + k, y, 2.45), 6)
    # TV no alto, displays e cartazes
    tv = model('television_02', (2.35, 5.7, 1.98), rad(-28), 1.0)
    q('rebobine', .62, .44, (-2.98, .78, 1.75), picture('rebobine', ART + 'rebobine.png', .5), (0, 0, rad(90))); q('precos', .5, .69, (2.98, .72, 1.7), picture('precos', ART + 'precos.png', .5), (0, 0, rad(-90)))
    st = picture('display', CAPAS + 'viaduto.png', .4, .3); q('display', .86, 1.56, (1.62, 2.72, .86), st, (-.05, 0, rad(-16))); box('display-c', (.88, .02, 1.6), (1.627, 2.742, .86), M['papel'], .002, rad(-16)).rotation_euler = (-.05, 0, rad(-16))
    # balcão
    box('tampo', (5.2, .62, .045), (0, .73, 1.0 - .0225), M['tampo'], .004); box('beirada', (5.21, .012, .05), (0, 1.045, .975), M['borda'], .003); box('beirada2', (5.21, .012, .05), (0, .415, .975), M['borda'], .003); box('corpo', (5.1, .5, .95), (0, .75, .475), M['laminado'], .004)
    model('CashRegister_01', (-.98, .80, 1.0), rad(14), .78); model('vintage_stapler', (.66, .60, 1.0), rad(35), 1); model('clipboard', (-.56, .60, 1.002), rad(12), .8)
    model('desk_lamp_arm_01', (1.42, .86, 1.0), rad(200), .8); model('potted_plant_04', (-1.62, .84, 1.0), 0, .8)
    for i in range(5): fita((1.36 + rnd.uniform(-.006, .006), .60, 1.0135 + i * .0258), rnd.uniform(-.1, .1))
    for i, k in enumerate(rnd.sample(IDS, 6)): o = poe(k, (.98 + i * .0285, .66, 1.095), 0, 0); o.rotation_euler = (0, 0, rad(90))
    for x, y in ((-1.5, 1.6), (1.5, 1.6), (-1.5, 4.4), (1.5, 4.4), (0, 3.0), (0, 5.4), (0, -.4)): lumin(x, y)
    area('rosto', (.5, -.75, 2.25), (1.4, .5), 17, '#ffeedd', (0, 1.5, 1.45))
    camera(L['eye'], L['target'], L['fov'], 6.3, 1.75)

def lugar(i):
    """Centro da capa i na parede: duas colunas por gênero, quatro fileiras."""
    P = V['parede']; g, k = i // 8, i % 8; col = g * 2 + k % 2; x = (col - 5.5) * P['passo'] + (g - 2.5) * P['vao']; return x, P['base'] + (3 - k // 2) * P['fileira']

def parede(L):
    rnd = random.Random(4); P = L; X = 2.4; q = quad
    q('fundo', 2 * X, 2.8, (0, .06, 1.4), M['parede']); mesh('chao', [(-X, -4, 0), (X, -4, 0), (X, .06, 0), (-X, .06, 0)], [(0, 1, 2, 3)], M['carpete'], [(0, 0), (5, 0), (5, 4), (0, 4)]); mesh('forro', [(-X, -4, 2.76), (-X, .06, 2.76), (X, .06, 2.76), (X, -4, 2.76)], [(0, 1, 2, 3)], M['forro'])
    q('tras', 2 * X, 2.8, (0, -4, 1.4), M['parede'], (0, 0, rad(180)))
    for s in (-1, 1): q('lado', 4.1, 2.8, (s * X, -2, 1.4), M['parede'], (0, 0, rad(-90 * s)))
    larg = 1.95; h = P['fileira']; box('painel', (larg, .02, h * 4 + .5), (0, .045, P['base'] + h * 1.5 - .02), M['azul'], .004); box('faixa', (2 * X, .012, .12), (0, .05, 2.2), M['faixa'], 0)
    for r in range(5): z = P['base'] - .103 + (r - 0) * h; box('tabua', (larg, .085, .014), (0, 0, z - .001), M['azul'], .002); box('ripa', (larg, .005, .014), (0, -.044, z + .001), M['metal'], .001)
    for s in (-1, 1): box('lateral', (.02, .1, h * 4 + .5), (s * larg / 2, 0, P['base'] + h * 1.5 - .02), M['azul'], .003)
    info = {}
    for i, (fid, g) in enumerate(FILMES):
        x, z = lugar(i); dx = rnd.uniform(-.003, .003); poe(fid, (x + dx, -.012, z), rnd.uniform(-.03, .03), -.045)
        if i % 8 == 0: gx = x + P['passo'] / 2; q('placa-' + g, .25, .0625, (gx, -.05, P['base'] + h * 3.5 + .052), M['placa-' + g]); box('placa-c', (.242, .008, .065), (gx, -.045, P['base'] + h * 3.5 + .052), M['preto'], .002)
    for x in (-1.1, 0, 1.1): lumin(x, -1.25, 1.2, 24)
    area('volta', (0, -3.2, 2.2), (2.5, .8), 26, '#ffe6c8', (0, 0, 1.2))
    camera(L['eye'], L['target'], L['fov'], 9, 2.0)

def monta(nome, samples, escala=1.0):
    bpy.ops.wm.read_factory_settings(use_empty=True); materiais(); world('hdri/hansaplatz', .55, turn=60); L = V[nome]; globals()[nome](L)
    cycles(samples, L['size'][0] * escala, L['size'][1] * escala, look='AgX - Medium High Contrast', exposure=L.get('exp', 0)); return L
if __name__ == '__main__': monta(sys.argv[1], int(sys.argv[3]), float(sys.argv[2])); render(os.path.abspath(sys.argv[4]))
