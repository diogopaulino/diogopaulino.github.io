"""Boteco do Truco no Cycles: sala, mesa e três jogadores. Lê as medidas de layout.js.
Origem no centro do tampo, z para cima, jogador em -y. Tampo em z = 0, piso em z = -0,75."""
import sys, os, json, re, random
from cena import *
import gente as G
ART = W + 'art/'
LAY = json.loads(re.search(r'ROOM = (\{.*?\n\});', open(os.environ.get('LAYOUT', W + '../../../labs/truco/src/layout.js')).read(), re.S)[1])
CW, CH = .066, .094      # carta na mão dos rivais
rnd = random.Random(5)

# --- objetos -----------------------------------------------------------------
def garrafa(at, i, cheia=.8, rot=0):
    """Cachaça: vidro claro, bebida âmbar ou transparente e rótulo de papel."""
    v = MATS['vidro']; h = .20
    lathe('garrafa', [(0, .004), (.03, .002), (.036, .006), (.037, .02), (.037, h * .72), (.033, h * .84), (.016, h * 1.02), (.0125, h * 1.1), (.0125, h * 1.36), (.0145, h * 1.37), (.0145, h * 1.42)], v, at, 40)
    top = h * .72 * cheia + .01
    lathe('bebida', [(0, .008), (.034, .008), (.0345, .02), (.0345, top), (0, top)], MATS['ambar' if i % 2 == 0 else 'branca'], at, 40)
    lathe('tampa', [(.0155, h * 1.33), (.0155, h * 1.45), (.013, h * 1.47), (0, h * 1.47)], MATS['tampa%d' % (i % 3)], at, 24)
    n = 20; a0 = 1.25; vs = []; us = []
    for k in range(n + 1):
        t = -math.pi / 2 + (k / n * 2 - 1) * a0 + rot
        for z in (.022, h * .70): vs.append((.0374 * math.cos(t), .0374 * math.sin(t), z)); us.append((k / n, (z - .022) / (h * .7 - .022)))
    mesh('rotulo', vs, [(2 * k, 2 * k + 2, 2 * k + 3, 2 * k + 1) for k in range(n)], MATS['rot%d' % (i % 6)], us, True, at)

def cerveja(at, rot=0):
    v = MATS['ambar-vidro']; g = [(0, .004), (.033, .002), (.0375, .008), (.0375, .165), (.034, .185), (.017, .225), (.0135, .245), (.0135, .272), (.015, .274), (.015, .284)]
    lathe('cerveja', g + [(.011, .284), (.0115, .24), (.031, .18), (.0345, .16), (.0345, .01), (0, .008)], v, at, 56)
    n = 28; vs, us = [], []
    for k in range(n + 1):
        t = k / n * 2 * math.pi + rot
        for z in (.05, .128): vs.append((.0378 * math.cos(t), .0378 * math.sin(t), z)); us.append((k / n, (z - .05) / .078))
    mesh('rotulo-cerveja', vs, [(2 * k, 2 * k + 2, 2 * k + 3, 2 * k + 1) for k in range(n)], MATS['rot-cerveja'], us, True, at)

def copo(at, nivel=.6, espuma=.012):
    """Copo americano: 190 ml, base grossa, gomos até dois terços."""
    k = lambda t, z: 1 + (.028 * abs(math.sin(t * 8)) if .008 < z < .066 else 0)
    ext = [(0, 0), (.022, 0), (.0245, .003), (.0255, .012), (.031, .066), (.0322, .069), (.0345, .092), (.0338, .0932)]
    lathe('copo', ext + [(.0325, .092), (.0302, .069), (.0288, .064), (.0232, .014), (.018, .0105), (0, .0105)], MATS['copo'], at, 128, k)
    z = .0106 + nivel * .078; r = lambda z: .0231 + (min(z, .064) - .014) / .05 * .0056 + max(0, z - .064) / .028 * .0036
    if nivel:
        lathe('cerveja-copo', [(0, .0107), (.018, .0107), (.0231, .0142), (r(.04), .04), (r(z), z), (0, z)], MATS['chope'], at, 64)
        lathe('espuma', [(r(z), z + .0002), (r(z + espuma), z + espuma), (r(z + espuma) * .8, z + espuma + .0015), (0, z + espuma + .001)], MATS['espuma'], at, 48)

def pratinho(at):
    lathe('prato', [(0, .003), (.045, .003), (.05, .001), (.052, .003), (.078, .013), (.081, .015), (.0785, .0165), (.052, .007), (0, .006)], MATS['louca'], at, 72)
    m = MATS['amendoim']; r = random.Random(3)
    for i in range(70):
        a, q = r.random() * 6.28, .055 * r.random() ** .5; bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=.0062, location=(at[0] + q * math.cos(a), at[1] + q * math.sin(a), at[2] + .011 + (1 - q / .055) * .016 * r.random()), rotation=(r.random() * 3, r.random() * 3, 0))
        o = bpy.context.object; o.scale = (1.35, .85, .85); o.data.materials.append(m); o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons))

def materiais():
    M = {}
    M['vidro'] = vidro('vidro'); M['copo'] = vidro_fino('copo'); M['ambar-vidro'] = glass('ambar-vidro', (.50, .16, .02, 1), 1.5)
    M['ambar'] = glass('ambar', srgb('#eda23c'), 1.36, density=12); M['branca'] = glass('branca', (.98, .98, .94, 1), 1.36)
    M['chope'] = liquido('chope', '#f2a51c'); M['espuma'] = paint('espuma', '#fbf3df', .7)
    for i, c in enumerate(('#b8962f', '#7d1512', '#20242a')): M['tampa%d' % i] = paint('tampa%d' % i, c, .3, .7)
    for i in range(6): M['rot%d' % i] = picture('rot%d' % i, ART + f'cachaca{i}.png', .55)
    M['rot-cerveja'] = picture('rot-cerveja', ART + 'cerveja.png', .4); M['louca'] = paint('louca', '#e9e6dd', .12, coat=.4); M['amendoim'] = paint('amendoim', '#a5532a', .45)
    # tampo: madeira gasta, com anéis de copo
    m = Mat('tampo'); uv = m.mapping((1.15, 1.15, 1), .0); c = m.image(W + 'ph/tex/wood_table_worn_diff.jpg', uv).outputs[0]
    aneis = m.image(anel(), m.coord('UV'), True).outputs[0]
    c = m.mix(1, c, (1.05, 1.0, .95, 1), 'MULTIPLY'); c = m.mix(m.math('MULTIPLY', aneis, .55), c, srgb('#1c0d06'))
    r = m.math('SUBTRACT', m.math('MULTIPLY', m.image(W + 'ph/tex/wood_table_worn_rough.jpg', uv, True).outputs[0], .72), m.math('MULTIPLY', aneis, .2))
    n = m.node('ShaderNodeNormalMap'); n.inputs['Strength'].default_value = .8; m.set(n.inputs['Color'], m.image(W + 'ph/tex/wood_table_worn_nor.jpg', uv, True).outputs[0])
    M['tampo'] = m.shade(Base_Color=c, Roughness=r, Normal=n.outputs[0], Coat_Weight=.25, Coat_Roughness=.28)
    M['borda'] = pbr('borda', 'dark_wood', 1.4, srgb('#c08a62'), .7, .6, .3, .2)
    M['azulejo'] = azulejo('azulejo', '#e9ece4', '#d9e0d6'); M['azulejo-v'] = azulejo('azulejo-v', '#1f5e4b', '#174a3b')
    M['reboco'] = pbr('reboco', 'painted_plaster_wall', .55, srgb('#c9a24e'), 1, 1, wear=.35)
    M['piso'] = pbr('piso', 'old_mosaic_floor', .5, srgb('#d9b8a4'), .75, .8, .35, .15, wear=.35)
    M['balcao'] = pbr('balcao', 'granite_tile', .8, None, .6, .5, .4, .08); M['madeira'] = pbr('madeira', 'wood_cabinet_worn_long', .8, srgb('#c79468'), .8, 1, .2)
    M['forro'] = pbr('forro', 'painted_plaster_wall', .5, srgb('#8f8a7c')); M['ferro'] = paint('ferro', '#23211f', .4, .8); M['inox'] = paint('inox', '#c9ccd0', .22, 1)
    M['verso'] = picture('verso', ART + 'verso.png', .55, .0, light=.62); M['papel'] = paint('papel', '#efe8d8', .6); M['luz-fria'] = glow('luz-fria', '#dff2ff', 9); M['bulbo'] = glow('bulbo', '#ffc98c', 26)
    M['esmalte'] = paint('esmalte', '#1d5a46', .25, 0, .6, .15); M['esmalte-int'] = paint('esmalte-int', '#f2ead8', .35)
    return M

def azulejo(nome, a, b, lado=.15):
    """Azulejo 15 × 15 esmaltado, com rejunte encardido e leve desnível de peça para peça."""
    m = Mat(nome); n = m.node('ShaderNodeTexBrick', Vector=m.mapping(1), offset=0.0, squash=1.0)
    for k, v in (('Color1', srgb(a)), ('Color2', srgb(b)), ('Mortar', srgb('#8d8472')), ('Scale', 1.0), ('Mortar Size', .0022), ('Mortar Smooth', .3), ('Bias', 0.0), ('Brick Width', lado), ('Row Height', lado)): n.inputs[k].default_value = v
    suj = m.ramp(m.noise(1.3, 7, .65), (.35, .72), (.62, 1.0)); c = m.mix(1, n.outputs['Color'], suj, 'MULTIPLY')
    h = m.math('ADD', m.math('MULTIPLY', n.outputs['Fac'], -1.0), m.math('MULTIPLY', m.noise(7, 2), .35))
    return m.shade(Base_Color=c, Roughness=m.math('ADD', m.math('MULTIPLY', n.outputs['Fac'], .6), .13), Normal=m.bump(h, .0016, .8), Coat_Weight=.3, Coat_Roughness=.05)

def liquido(nome, cor, k=.22):
    """Cerveja contra a luz: transmissão tingida mais um brilho próprio que imita a cáustica que o render não calcula."""
    m = Mat(nome); return m.shade(Base_Color=srgb(cor), Transmission_Weight=.55, Roughness=.08, IOR=1.2, Emission_Color=srgb(cor), Emission_Strength=k)

def vidro(nome):
    """Vidro que deixa a sombra e a luz indireta passarem."""
    m = Mat(nome); m.shade(Base_Color=(1, 1, 1, 1), Transmission_Weight=1, Roughness=0, IOR=1.45); lp = m.node('ShaderNodeLightPath'); t = m.node('ShaderNodeBsdfTransparent'); t.inputs[0].default_value = (.93, .96, .95, 1)
    x = m.node('ShaderNodeMixShader'); m.set(x.inputs[0], m.math('MAXIMUM', lp.outputs['Is Shadow Ray'], lp.outputs['Is Diffuse Ray'])); m.tree.links.new(m.bsdf.outputs[0], x.inputs[1]); m.tree.links.new(t.outputs[0], x.inputs[2])
    m.tree.links.new(x.outputs[0], next(n for n in m.tree.nodes if n.type == 'OUTPUT_MATERIAL').inputs[0]); return m.mat

def vidro_fino(nome):
    """Copo americano: parede fina, que só tinge de leve e reflete pela quina. Refração de verdade escurecia a borda."""
    m = Mat(nome); fr = m.node('ShaderNodeFresnel', IOR=1.5); g = m.node('ShaderNodeBsdfGlossy'); g.inputs['Roughness'].default_value = .03; t = m.node('ShaderNodeBsdfTransparent'); t.inputs[0].default_value = (.95, .97, .965, 1)
    x = m.node('ShaderNodeMixShader'); m.set(x.inputs[0], m.math('MULTIPLY', fr.outputs[0], .9)); m.tree.links.new(t.outputs[0], x.inputs[1]); m.tree.links.new(g.outputs[0], x.inputs[2])
    m.tree.links.new(x.outputs[0], next(n for n in m.tree.nodes if n.type == 'OUTPUT_MATERIAL').inputs[0]); return m.mat

def anel():
    """Marcas de copo molhado no tampo, em tons de cinza."""
    from PIL import Image, ImageDraw, ImageFilter
    p = ART + 'aneis.png'; im = Image.new('L', (2048, 2048), 0); r = random.Random(9)
    for _ in range(13):
        x, y, q = r.randrange(2048), r.randrange(2048), r.choice((62, 66, 92)); l = Image.new('L', im.size, 0); d = ImageDraw.Draw(l); a = r.randrange(360); d.arc((x - q, y - q, x + q, y + q), a, a + r.randrange(200, 350), fill=r.randrange(90, 210), width=r.choice((4, 6, 9)))
        im = Image.fromarray(np.maximum(np.asarray(im), np.asarray(l.filter(ImageFilter.GaussianBlur(2.4)))))
    im.save(p); return p

def mesa(L):
    a, b = L['a'], L['b']; o = box('tampo', (2 * a, 2 * b, .032), (0, 0, -.016), MATS['tampo'], .005, seg=3)
    box('saia', (2 * a - .06, 2 * b - .06, .07), (0, 0, -.067), MATS['borda'], .003)
    for x in (-1, 1):
        for y in (-1, 1): box('pe', (.05, .05, .68), (x * (a - .06), y * (b - .06), -.41), MATS['borda'], .004)

def sala(L):
    X, Y = 3.1, 3.5; q = lambda *k, **kw: quad(*k, **kw)
    q('piso', 9, 9, (0, 1, -.75), MATS['piso'], (-math.pi / 2, 0, 0)); q('forro', 9, 9, (0, 1, 2.25), MATS['forro'], (math.pi / 2, 0, 0))
    q('fundo-baixo', 9, 1.7, (0, Y, .10), MATS['azulejo']); q('fundo-alto', 9, 1.4, (0, Y + .012, 1.6), MATS['reboco']); box('friso', (9, .03, .05), (0, Y, .955), MATS['azulejo-v'])
    q('esq-baixo', 9, 1.7, (-X, 1, .10), MATS['azulejo'], (0, 0, math.pi / 2)); q('esq-alto', 9, 1.4, (-X - .012, 1, 1.6), MATS['reboco'], (0, 0, math.pi / 2)); box('friso', (.03, 9, .035), (-X, 1, .955), MATS['borda'])
    # direita: parede com porta larga aberta para a rua
    q('dir-baixo', 2.6, 1.7, (X, 3.2, .10), MATS['azulejo'], (0, 0, -math.pi / 2)); q('dir-alto', 9, .55, (X, 1, 2.02), MATS['reboco'], (0, 0, -math.pi / 2)); q('dir-alto2', 2.6, .9, (X + .01, 3.2, 1.35), MATS['reboco'], (0, 0, -math.pi / 2))
    box('batente', (.09, .09, 2.5), (X, 1.88, .5), MATS['esmalte']); box('rolo', (.3, 4.4, .3), (X + .05, -.3, 1.72), MATS['inox'], .1)
    # balcão e prateleiras
    box('balcao-frente', (4.6, .06, 1.02), (-.5, 2.42, -.24), MATS['azulejo'], .002); box('balcao-tampo', (4.74, .62, .05), (-.5, 2.66, .295), MATS['balcao'], .008)
    for j, z in enumerate((.72, 1.12, 1.52)):
        box('prateleira', (3.5, .24, .028), (-.75, 3.36, z), MATS['madeira'], .003)
        x = -2.42
        while x < .92:
            if rnd.random() > .07: garrafa((x, 3.33 + rnd.uniform(-.02, .02), z + .014), rnd.randrange(12), rnd.uniform(.35, 1), rnd.uniform(-.5, .5))
            x += rnd.uniform(.088, .118)
    for z in (.70, 1.10, 1.50): box('tubo', (3.3, .012, .012), (-.75, 3.25, z), MATS['luz-quente'], 0)
    for x in (-1.9, -.2): model('bar_chair_round_01', (x, 2.02, -.75), .3)
    q('lousa', .6, .8, (*L['lousa'],), picture('lousa', ART + 'lousa.png', .8)); box('lousa-m', (.66, .03, .86), (L['lousa'][0], Y - .005, L['lousa'][2]), MATS['borda'])
    q('cartaz', .56, .81, (-X + .02, 2.55, 1.42), picture('cartaz', ART + 'cartaz.png', .35), (0, 0, math.pi / 2)); q('fiado', .52, .27, (*L['fiado'], ), picture('fiado', ART + 'fiado.png', .6))
    tv = model('Television_01', (L['tv'][0], 2.78, .32), L['tv'][1], .95); tela(tv)
    model('wall_clock', (-X + .03, 1.45, 1.62), math.pi / 2, 1.1); model('plastic_crate_02', (-2.62, 1.9, -.75), .1); model('plastic_crate_02', (-2.60, 1.92, -.50), .16); model('plastic_crate_03', (2.2, 3.05, -.75), .1)
    model('CashRegister_01', (L['caixa'], 2.66, .32), .0, .8); model('jug_01', (L['caixa'] - .62, 2.62, .32), .4); model('potted_plant_02', (2.68, 2.55, -.75), .3)
    
    for x, y in ((-1.95, 1.35), (1.75, 1.7)):
        box('mesa2', (.7, .7, .03), (x, y, -.015), MATS['esmalte']); [box('p', (.04, .04, .73), (x + i * .3, y + j * .3, -.38), MATS['ferro']) for i in (-1, 1) for j in (-1, 1)]
        model('plastic_monobloc_chair_01', (x - .1, y + .62, -.75), .1); cerveja((x + .1, y + .1, 0)); copo((x - .08, y, 0), .3)
    model('modern_ceiling_lamp_01', (-1.6, 1.4, 1.30), 0, .9); model('ceiling_fan', (.2, 1.9, 1.73), .4)

def tela(tv):
    """Põe a imagem do jogo no vidro da TV: acha o painel pela caixa do modelo."""
    bpy.context.view_layer.update(); o = tv.children[0]; P = [Vector(c) for q in tv.children for c in (tv.matrix_world.inverted() @ q.matrix_world @ Vector(b) for b in q.bound_box)]
    lo = [min(p[i] for p in P) for i in range(3)]; hi = [max(p[i] for p in P) for i in range(3)]; w, h = hi[0] - lo[0], hi[2] - lo[2]
    q = quad('tela', w * .565, h * .60, (0, 0, 0), picture('tela', ART + 'tv.png', .2, emit=2.4)); q.parent = tv; q.location = (lo[0] + w * .362, lo[1] - .004, lo[2] + h * .50)

def luzes(L):
    x, y, z = L['lamp']; MATS_ = MATS
    lathe('cupula', [(.018, .13), (.03, .128), (.05, .11), (.115, .05), (.165, 0), (.168, -.002)], MATS_['esmalte'], (x, y, z), 72); lathe('cupula-int', [(.0, .124), (.045, .106), (.11, .046), (.162, -.001)], MATS_['esmalte-int'], (x, y, z - .003), 72)
    lathe('fio', [(.003, .13), (.003, 1.6)], MATS_['ferro'], (x, y, z), 8); lathe('bulbo', [(0, -.012), (.018, -.006), (.026, .014), (.018, .036), (.012, .05)], MATS_['bulbo'], (x, y, z + .02), 32)
    area('pendente', (x, y, z + .004), (.27, .27), L.get('watts', 20), '#ffe4c6', (x, y, 0), 150, 'ELLIPSE')
    area('balcao', (-.6, 2.7, 2.1), (3.4, .3), 60, '#ffce96', (-.6, 2.9, .3)); area('fria', (.4, 1.6, 2.2), (1.6, .2), 13, '#cfe6ff', (.4, 1.2, 0))
    area('rua', (3.6, .2, 1.2), (3.6, 2.0), 46, '#ffb074', (0, .4, .1)); area('frente', (-.7, -1.7, 1.5), (1.2, .8), L.get('frente', 9), '#ffe0c4', (0, .7, .25))
    area('contra', (-2.4, 1.6, 1.7), (.8, .8), 24, '#8fc0ff', (0, .7, .3))

# --- pessoas ------------------------------------------------------------------
def leque(p, n):
    """n cartas entre os dedos e o polegar da mão esquerda, com o verso para fora."""
    for o in [o for o in bpy.data.objects if o.name.startswith('leque-' + p['id'])]: bpy.data.objects.remove(o)
    f, r = p['f'], p['r']; h = p['pega']; back = f; up = Vector((0, 0, 1))
    N = (f * .93 + up * .22).normalized(); U = (up - N * up.dot(N)).normalized(); R = U.cross(N)
    for i in range(n):
        a = rad((i - (n - 1) / 2) * 15 + p.get('giro', 0)); u = U * math.cos(a) + R * math.sin(a); s = R * math.cos(a) - U * math.sin(a); c = h + u * (CH * .5 - .012) - N * (.0012 * i)
        vs, us = [], []; e = .0042
        for sx, sy, a0 in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
            for k in range(6): t = rad(a0 + k * 18); vs.append((sx * (CW / 2 - e) + e * math.cos(t), sy * (CH / 2 - e) + e * math.sin(t)))
        k = len(vs); V = [c + s * a_ + u * b_ + N * (.0006 * d_ + .010 * (a_ / CW) ** 2) for d_ in (1, 0) for a_, b_ in vs]; uv = [(a_ / CW + .5, b_ / CH + .5) for a_, b_ in vs] * 2
        mesh(f'leque-{p["id"]}-{i}', V, [list(range(k)), list(range(2 * k - 1, k - 1, -1))], MATS['verso'], uv)

def jogador(who, ident, seat, L, olhar, mao=None, tints=None):
    x, y, yaw = seat[:3]; lean = seat[3] if len(seat) > 3 else 9
    p = G.load(who, ident, 1, tints); p['id'] = ident; G.sit(p, x, y, -.30, rad(yaw), lean); f, r = p['f'], p['r']; s = Vector((x, y, 0))
    model('plastic_monobloc_chair_01', (x - f.x * .02, y - f.y * .02, -.75), rad(yaw))
    m = dict(esq=(.045, .36, .165), dir=(-.17, .43, .032), giro=0); m.update(mao or {})
    P = lambda t: s + r * t[0] + f * t[1] + Vector((0, 0, t[2]))
    G.reach(p, 'L', P(m['esq']), s + r * .75 - f * .05 + Vector((0, 0, -.25))); G.reach(p, 'R', P(m['dir']), s - r * .8 + f * .1 + Vector((0, 0, .02)))
    G.turn(p, 'L Hand', Quaternion(f, rad(-38))); G.curl(p, 'L', ((22, 30, 20), (28, 34, 24), (36, 38, 26), (42, 42, 30)), (0, 12, 18)); G.curl(p, 'R', ((14, 18, 12), (16, 20, 14), (20, 22, 16), (24, 24, 18)), (0, 6, 8))
    G.look(p, olhar); G.face(p, **CALMO[ident]); p['giro'] = m['giro']
    a, b = G.at(p, 'L Finger1'), G.at(p, 'L Finger21'); p['pega'] = (a + b) / 2 - f * .014 + Vector((0, 0, .004)); return p

def EXP(k):
    """Expressões por nome: lista de quadros, cada um com os pesos das shape keys."""
    a = lambda f, **kw: {n: v * f for n, v in kw.items()}; dois = lambda **kw: [a(.5, **kw), a(1, **kw)]
    E = dict(pisca=dois(AK_09_EyeBlinkLeft=1, AK_10_EyeBlinkRight=1),
        zap=dois(AK_09_EyeBlinkLeft=1, AK_07_CheekSquintLeft=.9, AK_44_MouthSmileLeft=.55, AK_01_BrowDownLeft=.4), copas=dois(AK_03_BrowInnerUp=1, AK_04_BrowOuterUpLeft=1, AK_05_BrowOuterUpRight=1, AK_21_EyeWideLeft=.3, AK_22_EyeWideRight=.3),
        espadilha=dois(SR_01_Cheek_Puff_Left=1.25, AK_39_MouthRight=.35, AK_36_MouthPressLeft=.5), ouros=dois(AK_52_TongueOut=.8, AK_25_JawOpen=.22),
        ri=dois(AK_44_MouthSmileLeft=.95, AK_45_MouthSmileRight=.95, AK_25_JawOpen=.28, AK_07_CheekSquintLeft=.8, AK_08_CheekSquintRight=.8, AK_19_EyeSquintLeft=.5, AK_20_EyeSquintRight=.5),
        aflito=dois(AK_03_BrowInnerUp=.9, AK_30_MouthFrownLeft=.7, AK_31_MouthFrownRight=.7, AK_40_MouthRollLower=.6, AK_37_MouthPressRight=.5),
        grita=dois(AK_25_JawOpen=.85, AK_32_MouthFunnel=.5, AK_04_BrowOuterUpLeft=.8, AK_05_BrowOuterUpRight=.8, AK_21_EyeWideLeft=.5, AK_22_EyeWideRight=.5, AK_50_NoseSneerLeft=.4, AK_51_NoseSneerRight=.4),
        fala=[dict(AK_25_JawOpen=.3, AK_34_MouthLowerDownLeft=.4, AK_35_MouthLowerDownRight=.4), dict(AK_25_JawOpen=.16, AK_38_MouthPucker=.6)],
        desconfia=[dict(AK_01_BrowDownLeft=.8, AK_02_BrowDownRight=.8, AK_19_EyeSquintLeft=.8, AK_20_EyeSquintRight=.8, AK_37_MouthPressRight=.4)],
        baixo=[dict(AK_11_EyeLookDownLeft=.9, AK_12_EyeLookDownRight=.9, AK_09_EyeBlinkLeft=.22, AK_10_EyeBlinkRight=.22)],
        esq=[dict(AK_15_EyeLookOutLeft=.9, AK_14_EyeLookInRight=.9)], dir=[dict(AK_13_EyeLookInLeft=.9, AK_16_EyeLookOutRight=.9)])
    return E[k] if k else E
def veste(p, q):
    b = dict(CALMO[p['id']])
    if any('Mouth' in k or 'Jaw' in k or 'Cheek' in k for k in q): b = {k: v for k, v in b.items() if 'Mouth' not in k}
    for k, v in q.items(): b[k] = b.get(k, 0) + v
    G.face(p, **b)

CALMO = dict(jussara=dict(AK_44_MouthSmileLeft=.28, AK_45_MouthSmileRight=.22, AK_19_EyeSquintLeft=.3, AK_20_EyeSquintRight=.3), osmar=dict(AK_44_MouthSmileLeft=.1, AK_01_BrowDownLeft=.15), tonho=dict(AK_45_MouthSmileRight=.25, AK_44_MouthSmileLeft=.1))
ELENCO = dict(jussara='Adults/Female_Party_02', osmar='Adults/Male_Adult_03', tonho='Professions/Wood_Male_01')
def monta(nome, samples, escala=1.0, gente=True):
    global MATS
    from art_verso import verso; verso(ART + 'verso.png')
    L = LAY[nome]; bpy.ops.wm.read_factory_settings(use_empty=True); MATS = materiais(); MATS['luz-quente'] = glow('luz-quente', '#ffb765', 7); globals()['MATS'] = MATS
    world('cobblestone_street_night', .9, turn=200); mesa(L); sala(L); luzes(L)
    for c in L['copos']: copo((*c[:2], 0), c[2])
    if 'garrafa' in L: cerveja((*L['garrafa'], 0), 2.2)
    if 'prato' in L: pratinho((*L['prato'], 0))
    P = {}
    if gente:
        for k in ('osmar', 'jussara', 'tonho'): P[k] = jogador(ELENCO[k], k, L['gente'][k]['lugar'], L, L['gente'][k]['olhar'], L['gente'][k].get('mao')); leque(P[k], 3)
    cam = camera(L['eye'], L['target'], L['fov'], 4.0, L['foco']); cycles(samples, L['size'][0] * escala, L['size'][1] * escala, look='AgX - Medium High Contrast', exposure=L.get('exp', 0)); return L, P
if __name__ == '__main__':
    nome, esc, sp, out = sys.argv[1], float(sys.argv[2]), int(sys.argv[3]), sys.argv[4]
    L, P = monta(nome, sp, esc); render(out)
