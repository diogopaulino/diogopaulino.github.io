# Amplificadores em estúdio, falante em corte, microfones e violões.
#   python cenas.py <pasta das fontes .ttf> <saída> [nomes...]
import math, random, sys
from pathlib import Path

import bpy
from mathutils import Vector

FONTS, OUT = Path(sys.argv[1]), Path(sys.argv[2])
ONLY = [a for a in sys.argv[3:] if a != 'rascunho']
QUALITY = (12, 640, 400) if 'rascunho' in sys.argv else (72, 1440, 900)
D = bpy.data
U = .01  # 1 unidade = 100 mm


def start(samples, w, h, transparent=False):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.samples = samples
    s.cycles.use_denoising = True
    s.cycles.max_bounces = 7
    s.render.film_transparent = transparent
    s.view_settings.view_transform = 'Khronos PBR Neutral' if transparent else 'AgX'
    if not transparent:
        s.view_settings.look = 'AgX - Medium High Contrast'
    s.render.image_settings.file_format = 'PNG'
    s.render.image_settings.color_mode = 'RGBA'
    s.render.resolution_x, s.render.resolution_y = w, h
    return s


def srgb(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in c] + [1]


def mat(name, color, rough=.5, metal=0, coat=0, second=None, pattern=None, scale=1, strength=.3, glow=0):
    """pattern: tolex, tweed, tela, losango, madeira, papel, escovado."""
    m = D.materials.new(name)
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    b = n['Principled BSDF']
    base = srgb(color)
    b.inputs['Base Color'].default_value = base
    b.inputs['Roughness'].default_value, b.inputs['Metallic'].default_value, b.inputs['Coat Weight'].default_value = rough, metal, coat
    if glow:
        b.inputs['Emission Color'].default_value, b.inputs['Emission Strength'].default_value = base, glow
    if not pattern:
        return m
    co = n.new('ShaderNodeTexCoord').outputs['Object']

    def node(kind, inputs=None, **props):
        x = n.new(kind)
        for k, v in props.items():
            setattr(x, k, v)
        for k, v in (inputs or {}).items():
            if hasattr(v, 'links'):
                l.new(v, x.inputs[k])
            else:
                x.inputs[k].default_value = v
        return x

    def wave(rot, sc, dist=0):
        mp = node('ShaderNodeMapping', {'Vector': co, 'Rotation': rot})
        return node('ShaderNodeTexWave', {'Vector': mp.outputs[0], 'Scale': sc, 'Distortion': dist, 'Detail': 0}).outputs['Fac']
    math_ = lambda op, a, c: node('ShaderNodeMath', {0: a, 1: c}, operation=op).outputs[0]
    if pattern == 'tolex':
        height = node('ShaderNodeTexVoronoi', {'Vector': co, 'Scale': 26 * scale}).outputs['Distance']
        tint = None
    elif pattern == 'tweed':
        a = wave((0, math.radians(45), 0), 7 * scale)
        height = math_('ADD', a, wave((0, math.radians(-45), 0), 40 * scale))
        tint = a
    elif pattern == 'tela':
        a, c = wave((0, 0, 0), 17 * scale), wave((0, math.radians(90), 0), 17 * scale)
        height = math_('MAXIMUM', a, c)
        tint = node('ShaderNodeTexNoise', {'Vector': co, 'Scale': 60 * scale}).outputs[0]
    elif pattern == 'losango':
        a, c = wave((0, math.radians(35), 0), 1.9 * scale), wave((0, math.radians(-35), 0), 1.9 * scale)
        tint = math_('POWER', math_('MAXIMUM', a, c), 5.)
        height = wave((0, 0, 0), 24 * scale)
    elif pattern == 'madeira':
        mp = node('ShaderNodeMapping', {'Vector': co, 'Scale': (.35 * scale, 5 * scale, 5 * scale)})
        tint = height = node('ShaderNodeTexNoise', {'Vector': mp.outputs[0], 'Scale': 2.2, 'Detail': 9, 'Distortion': 1.6}).outputs[0]
    elif pattern == 'escovado':
        mp = node('ShaderNodeMapping', {'Vector': co, 'Scale': (.2, 60, 60)})
        tint = height = node('ShaderNodeTexNoise', {'Vector': mp.outputs[0], 'Scale': 4 * scale}).outputs[0]
    else:
        tint = height = node('ShaderNodeTexNoise', {'Vector': co, 'Scale': 30 * scale, 'Detail': 8}).outputs[0]
    if tint is not None and second:
        r = node('ShaderNodeValToRGB', {0: tint})
        r.color_ramp.elements[0].position, r.color_ramp.elements[1].position = .35, .65
        r.color_ramp.elements[0].color, r.color_ramp.elements[1].color = base, srgb(second)
        l.new(r.outputs[0], b.inputs['Base Color'])
    bp = node('ShaderNodeBump', {'Height': height, 'Strength': strength, 'Distance': .012})
    l.new(bp.outputs[0], b.inputs['Normal'])
    return m


def smooth(o, bevel=0, segments=4, angle=35):
    for f in o.data.polygons:
        f.use_smooth = True
    if bevel:
        b = o.modifiers.new('b', 'BEVEL')
        b.width, b.segments, b.limit_method, b.angle_limit, b.harden_normals = bevel * U, segments, 'ANGLE', math.radians(angle), True
    return o


def box(x, y, z, w, d, h, m, bevel=0, segments=4):
    """Centro em x, y; base em z. Largura, profundidade, altura em mm."""
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x * U, y * U, (z + h / 2) * U))
    o = bpy.context.object
    o.scale = (w * U, d * U, h * U)
    bpy.ops.object.transform_apply(location=False, scale=True)
    o.data.materials.append(m)
    return smooth(o, bevel, segments)


def rod(a, b, r, m, r2=None, bevel=0, verts=48):
    a, b = Vector(a) * U, Vector(b) * U
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r * U, radius2=(r if r2 is None else r2) * U, depth=(b - a).length, location=(a + b) / 2)
    o = bpy.context.object
    o.rotation_euler = (b - a).to_track_quat('Z', 'Y').to_euler()
    o.data.materials.append(m)
    return smooth(o, bevel)


def ball(x, y, z, r, m, scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32, radius=r * U, location=(x * U, y * U, z * U))
    o = bpy.context.object
    o.scale = scale
    o.data.materials.append(m)
    return smooth(o)


def text(body, font, size, x, y, z, m, depth=3, flat=False):
    c = D.curves.new('letra', 'FONT')
    c.body, c.size, c.extrude, c.align_x, c.align_y = body, size * U, depth * U / 2, 'CENTER', 'CENTER'
    c.bevel_depth = .35 * U
    c.font = D.fonts.load(str(FONTS / f'{font}.ttf'))
    o = D.objects.new('letra', c)
    o.location = (x * U, y * U, z * U)
    if not flat:
        o.rotation_euler = (math.pi / 2, 0, 0)
    c.materials.append(m)
    bpy.context.collection.objects.link(o)
    return o


def lathe(profile, m, axis='X', start_=0, sweep=360, steps=128, x=0):
    """Gira o perfil [(posição no eixo, raio)] em volta do eixo X."""
    pts, faces, n = [], [], len(profile)
    count = steps + (0 if sweep == 360 else 1)
    for i in range(count):
        a = math.radians(start_ + sweep * i / steps)
        pts += [((p + x) * U, r * math.cos(a) * U, r * math.sin(a) * U) for p, r in profile]
    for i in range(steps):
        j = (i + 1) % count
        faces += [(i * n + k, j * n + k, j * n + k + 1, i * n + k + 1) for k in range(n - 1)]
    me = D.meshes.new('torno')
    me.from_pydata(pts, [], faces)
    o = D.objects.new('torno', me)
    bpy.context.collection.objects.link(o)
    me.materials.append(m)
    smooth(o)
    e = o.modifiers.new('e', 'SOLIDIFY')
    e.thickness = 1.2 * U
    return o


def area(loc, target, size, power, color=(1, 1, 1), size_y=None):
    l = D.lights.new('luz', 'AREA')
    l.shape, l.size, l.size_y, l.energy, l.color = 'RECTANGLE', size, size_y or size, power, color
    o = D.objects.new('luz', l)
    o.location, o.rotation_euler = loc, (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.collection.objects.link(o)


def world(color, power):
    w = D.worlds.new('w')
    bpy.context.scene.world = w
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (*color, 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = power


def camera(loc, target, lens=70, ortho=None):
    c = D.cameras.new('c')
    c.lens = lens
    if ortho:
        c.type, c.ortho_scale = 'ORTHO', ortho
    o = D.objects.new('c', c)
    o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.collection.objects.link(o)
    bpy.context.scene.camera = o


def save(name):
    bpy.context.scene.render.filepath = str(OUT / f'{name}.png')
    bpy.ops.render.render(write_still=True)


# ——— Amplificadores ———
AMPS = {
    'cristal': dict(kind='combo', w=670, h=480, d=240, skin=('#141416', 'tolex'), cloth=('#8d979c', '#3f4e58', 'tela'), trim='#b9bdc0', panel='#0d0e10', cap='preto', badge=('Cristal', 'fraunces', '#e9edf0'), knobs=9, spk=2),
    'palha': dict(kind='combo', w=510, h=420, d=225, skin=('#c08b3c', 'tweed', '#8a5a1e'), cloth=('#5d3b1e', '#8a6236', 'tela'), trim='#6b431d', panel='#b9bbbd', cap='preto', badge=('Palha', 'syne', '#d8b36a'), knobs=7, spk=1, top=True),
    'sino': dict(kind='combo', w=700, h=560, d=265, skin=('#1a1412', 'tolex'), cloth=('#4b2417', '#b58a52', 'losango'), trim='#c8a35a', panel='#7d2a1a', cap='preto', badge=('SINO', 'cinzel', '#e6c983'), knobs=8, spk=2, top=True),
    'brado': dict(kind='stack', w=740, h=290, d=235, skin=('#101012', 'tolex'), cloth=('#2b2c2c', '#0c0c0d', 'tela'), trim='#ece7d8', panel='#b8904a', cap='preto', badge=('Brado', 'syne', '#f1eee4'), knobs=8, cab=(740, 760, 'tela')),
    'fornalha': dict(kind='stack', w=700, h=270, d=250, skin=('#0d0d0f', 'tolex'), cloth=('#191a1c', '#050506', 'losango'), trim='#4a1512', panel='#1a1b1e', cap='aluminio', badge=('FORNALHA', 'oxanium', '#e9502a'), knobs=9, cab=(760, 760, 'losango')),
    'geladeira': dict(kind='stack', w=660, h=300, d=330, skin=('#111214', 'tolex'), cloth=('#7c8388', '#2d3236', 'tela'), trim='#c9ced1', panel='#a9afb3', cap='preto', badge=('Geladeira', 'outfit', '#e9eef0'), knobs=7, cab=(660, 1100, 'tela')),
    'cais': dict(kind='stack', w=600, h=130, d=300, skin=('#23262a', 'papel'), cloth=('#0b0c0d', '#33373b', 'tela'), trim='#f08a24', panel='#1b1d20', cap='aluminio', badge=('CAIS 800', 'oxanium', '#f08a24'), knobs=8, cab=(600, 640, 'metal')),
    'varanda': dict(kind='combo', w=430, h=340, d=250, skin=('#6b3f1f', 'madeira', '#3a1f0e'), cloth=('#cdbb95', '#a08a62', 'tela'), trim='#3a1f0e', panel='#d9cba8', cap='creme', badge=('Varanda', 'fraunces', '#3a1f0e'), knobs=8, spk=1),
}


def face_knob(x, y, z, r, cap, m):
    rod((x, y, z), (x, y - 5, z), r, m[cap], r * .94, .6)
    rod((x, y - 5, z), (x, y - 15, z), r * .8, m[cap], r * .74, .6)
    rod((x, y - 15, z), (x, y - 16, z), r * .6, m['metal' if cap == 'aluminio' else cap], bevel=.3)
    box(x + r * .28, y - 16.4, z + r * .12, 1.6, .8, r * .62, m['branco'])


def cabinet_box(x, z, w, h, d, k, m, cloth, badge=False, speakers=0):
    """Móvel com borda, tecido recuado e friso."""
    t = 24
    for args in ((x, 0, z, w, d, t), (x, 0, z + h - t, w, d, t), (x - w / 2 + t / 2, 0, z, t, d, h), (x + w / 2 - t / 2, 0, z, t, d, h)):
        box(*args, m['skin'], 5, 5)
    box(x, d * .3, z + 4, w - 8, d * .3, h - 8, m['skin'])
    y = -d / 2 + 16
    box(x, y + 5, z + t, w - 2 * t, 8, h - 2 * t, cloth)
    for sx, sz, lw, lh in ((0, z + t, w - 2 * t, 5), (0, z + h - t - 5, w - 2 * t, 5)):
        box(x, y - 2, sz, lw, 6, lh, m['trim'], 1.5)
    for s in (-1, 1):
        box(x + s * (w / 2 - t - 2.5), y - 2, z + t, 5, 6, h - 2 * t, m['trim'], 1.5)
    for sx in (-1, 1):
        for sz in (0, 1):
            ball(x + sx * (w / 2 - 9), -d / 2 + 9, z + 9 + sz * (h - 18), 17, m['metal'], (1, 1, 1))


def amp(name, k):
    s = start(*QUALITY)
    m = {'metal': mat('cromado', '#c9ccd0', .16, 1), 'branco': mat('branco', '#f4f1e8', .4), 'preto': mat('preto', '#101113', .3, coat=.4), 'creme': mat('creme', '#dccaa0', .35, coat=.3), 'aluminio': mat('aluminio', '#a9acb0', .3, 1)}
    color, pattern, *second = k['skin']
    m['skin'] = mat('revestimento', color, .62 if pattern == 'tolex' else .5, pattern=pattern, second=second[0] if second else None, strength=.55 if pattern == 'tolex' else .4, coat=.25 if pattern == 'madeira' else 0, scale=2.2 if pattern == 'tolex' else 1)
    m['trim'] = mat('friso', k['trim'], .4, coat=.3)
    m['panel'] = mat('painel', k['panel'], .32, .85 if k['panel'][1] not in '0123' else .2, pattern='escovado', strength=.05)
    cloth = mat('tecido', k['cloth'][0], .8, second=k['cloth'][1], pattern=k['cloth'][2], strength=.6, scale=2.2 if k['cloth'][2] == 'tela' else 1.5)
    w, h, d, z = k['w'], k['h'], k['d'], 14
    if 'cab' in k:
        cw, ch, kind = k['cab']
        cabinet_box(0, z, cw, ch, d + 90, k, m, cloth)
        for sx in (-1, 1):
            for sy in (-1, 1):
                rod((sx * (cw / 2 - 60), sy * 100, 0), (sx * (cw / 2 - 60), sy * 100, 16), 18, m['preto'])
        z += ch + 6
        total = z + h
    else:
        for sx in (-1, 1):
            rod((sx * (w / 2 - 60), 0, 0), (sx * (w / 2 - 60), 0, 16), 18, m['preto'])
        total = z + h
    # Cabeçote ou combo: painel de botões em cima do tecido.
    slim = name == 'cais'
    if slim:
        box(0, 0, z, w, d, h, m['skin'], 5, 5)
        box(0, -d / 2 - 2, z + 8, w - 16, 6, h - 16, m['panel'], 2)
        py, pz, front = -d / 2 - 5, z + h * .4, h
    else:
        cabinet_box(0, z, w, h, d, k, m, cloth)
        ph = 62
        pz0 = z + h - 24 - ph - 4 if not k['kind'] == 'stack' or name in ('geladeira',) else z + 30
        box(0, -d / 2 + 12, pz0, w - 58, 16, ph, m['panel'], 2)
        py, pz = -d / 2 + 4, pz0 + ph / 2 - 2
    n = k['knobs']
    span = w - 170
    for i in range(n):
        face_knob(-span / 2 + span * i / (n - 1) - 18, py, pz, 14, k['cap'], m)
    ball(w / 2 - 62, py - 4, pz, 8, mat('piloto', '#ff3b1f', .2, glow=9))
    body, font, tint = k['badge']
    gold = mat('letreiro', tint, .25, .5, coat=.5)
    if slim:
        text(body, font, 30, -w / 2 + 110, py - 1, z + h * .76, gold)
    elif k['kind'] == 'stack':
        text(body, font, 78 if len(body) < 8 else 58, 0, -d / 2 + 14, z + (h * .66 if name != 'geladeira' else h * .36), gold, 6)
    else:
        text(body, font, 40, -w / 2 + 130 if name != 'varanda' else 0, -d / 2 + 14, z + (h - 140 if name != 'varanda' else 60), gold, 5)
    if name != 'varanda' and not slim:
        rod((-95, 0, z + h + 14), (95, 0, z + h + 14), 9, m['preto'], bevel=3)
        for sx in (-1, 1):
            box(sx * 104, 0, z + h - 2, 34, 34, 18, m['metal'], 5)
    # Sala: piso de madeira, parede escura e uma luz quente atrás.
    floor = mat('piso', '#4a2f1c', .32, pattern='madeira', second='#26160c', strength=.12, scale=.5, coat=.2)
    for i in range(-14, 15):
        box(i * 150, 0, -20, 148, 5200, 20, floor, 1.5, 2)
    box(0, 900, 0, 6000, 40, 3000, mat('parede', '#20242b', .85, pattern='papel', strength=.3, scale=.3))
    rug = mat('tapete', '#3a1214', .95, pattern='papel', second='#1c0a0c', strength=.6, scale=3)
    box(0, -120, 0, 1500, 900, 6, rug, 3)
    tall = total * U
    area((-9, -13, 11), (0, 0, tall * .5), 6, 4600, (1, .93, .84))
    area((10, -5, 6), (0, 0, tall * .45), 1.6, 2200, (.62, .78, 1), 7)
    area((0, 7.4, .5), (0, 9, 6), 11, 2300, (1, .48, .2), .8)
    world((.1, .115, .14), 1)
    dist = max(15.5, tall * 2.95)
    camera((dist * .24, -dist, tall * .6 + 1), (0, 0, tall * .49), 62)
    save(f'amp-{name}')


# ——— Falante em corte, visto de cima ———
def speaker(name, bass):
    s = start(120, 620, 1040, True)
    R = 150
    paper = mat('papel', '#857868' if not bass else '#4c5058', .85, pattern='papel', second='#6d6153' if not bass else '#3c4047', strength=.45)
    cap = mat('calota', '#9b8c79', .75, pattern='papel', strength=.4) if not bass else mat('calota', '#c4c8cc', .22, 1)
    steel, magnet, coil, wood = mat('cesto', '#a3a8af', .42, .7), mat('ímã', '#4a4e55', .5), mat('bobina', '#b5652c', .3, 1), mat('madeira', '#b98d58', .6, pattern='madeira', second='#8f6637', strength=.15)
    half = dict(start_=180, sweep=180)
    cone = [(-86 + 86 * math.pow(t, .78), 26 + (R - 38) * t) for t in [i / 40 for i in range(41)]]
    lathe(cone, paper, **half)
    lathe([(0 + 7 * math.sin(math.pi * i / 10 * (1 if not bass else 1)), R - 12 + i * 1.4) for i in range(11)], mat('borda', '#17181a', .6), **half)
    lathe([(-72 + 20 * math.cos(math.radians(a)), 44 * math.sin(math.radians(a))) for a in range(0, 91, 6)], cap, **half)
    lathe([(-118, 25), (-60, 25)], coil, **half)
    lathe([(-6, R + 2), (-6, R + 14), (-14, R + 14), (-16, R), (-86, 78), (-104, 74), (-104, 30)], steel, **half)
    for a, b, r, m in ((-150, -72, 21, mat('polo', '#c0c4c9', .3, .8)), (-150, -110, 78, magnet), (-160, -150, 66, steel), (-110, -104, 66, steel)):
        lathe([(a, 0), (a, r), (b, r), (b, 0)], m, **half)
        box((a + b) / 2, 0, -1 if r > 30 else -.6, b - a, 2 * r, 1, m)
    for side in (-1, 1):
        box(-4, side * (R + 28), -160, 18, 40, 160, wood, 1)
    box(9, 0, -170, 2, 2 * R + 96, 172, mat('tela', '#0e0f10', .9), .5)
    area((5, 7, 13), (-.6, 0, -.6), 7, 2900, (1, .96, .9))
    area((8, -7, 9), (-.6, 0, -.6), 3, 1100, (.75, .87, 1))
    area((-6, 0, 12), (-1, 0, 0), 5, 900)
    world((.6, .64, .7), .9)
    camera((-.75, 0, 40), (-.75, 0, 0), ortho=4.2)
    save(f'falante-{name}')


# ——— Microfones: a cápsula aponta para a esquerda e fica sempre no mesmo ponto ———
def mic(name):
    s = start(110, 720, 960, True)
    dark, black = mat('grafite', '#5b6067', .4, .35), mat('preto', '#2a2c31', .4, coat=.3)
    grille = mat('malha', '#c3c8ce', .4, .5, pattern='tela', second='#83888f', strength=.9, scale=3)
    chrome, gold = mat('cromo', '#d3d6da', .14, 1), mat('dourado', '#c79a44', .25, 1)

    def cable(x, z=0, down=False):
        rod((x, 0, z), (x + 30, 0, z), 9.5, chrome, bevel=1)
        rod((x + 30, 0, z), (x + 90, 0, z), 9, black, 6, 1)
    if name == 'd57':
        rod((0, 0, 0), (6, 0, 0), 14.5, black, 16, 1)
        rod((6, 0, 0), (34, 0, 0), 16, grille, bevel=.5)
        rod((34, 0, 0), (42, 0, 0), 16.5, black, bevel=1)
        rod((42, 0, 0), (66, 0, 0), 16, dark, 12.5, 1)
        rod((66, 0, 0), (152, 0, 0), 12.5, dark, 11.5, 1)
        cable(152)
    elif name == 'd421':
        rod((0, 0, 0), (62, 0, 0), 23, grille, 24, 5)
        rod((62, 0, 0), (74, 0, 0), 24.5, chrome, bevel=1)
        rod((74, 0, 0), (172, 0, 0), 24, black, 20, 4)
        cable(172)
    elif name == 'bumbo':
        ball(34, 0, 0, 34, grille, (1, 1, 1))
        rod((34, 0, 0), (44, 0, 0), 35.5, chrome, bevel=2)
        rod((44, 0, 0), (112, 0, 0), 35, dark, 26, 6)
        cable(112)
    elif name == 'plano':
        rod((0, 0, 0), (5, 0, 0), 3.4, grille)
        rod((5, 0, 0), (52, 0, 0), 3.6, chrome, 10, .5)
        rod((52, 0, 0), (170, 0, 0), 10, chrome, bevel=1)
        cable(170)
    elif name == 'fita':
        box(17, -22, -17, 34, 92, 34, grille, 9, 6)
        box(17, -78, -18, 36, 22, 36, chrome, 6, 6)
        rod((17, -88, 0), (17, -190, 0), 15, black, 13, 2)
    elif name == 'capa':
        rod((25, 30, 0), (25, -44, 0), 25, grille, bevel=7)
        ball(25, 28, 0, 25, grille, (1, .7, 1))
        rod((25, -44, 0), (25, -52, 0), 26, gold, bevel=1)
        rod((25, -52, 0), (25, -168, 0), 25.5, mat('níquel', '#aeb2b6', .3, 1), bevel=2)
        rod((25, -168, 0), (25, -182, 0), 23, chrome, 18, 2)
    area((-5, 9, 14), (1, 0, 0), 7, 2500, (1, .96, .9))
    area((8, -8, 9), (1, -.5, 0), 3, 1000, (.75, .87, 1))
    world((.55, .6, .67), .8)
    # 3 px por mm: cápsula a 40 mm da esquerda e 100 mm do topo.
    camera((.8, -.6, 40), (.8, -.6, 0), ortho=3.2)
    save(f'mic-{name}')


# ——— Tampos de violão, vistos de frente ———
def guitar(name, w, h, top, dark, hole, waist, cut=False):
    s = start(110, 800, 960, True)
    side = [(0, -1), (.5, -.955), (.88, -.74), (1, -.43), (.9, -.12), (waist, .17), (.69, .4), (.74, .62), (.6, .85), (.3, .97), (0, 1)]
    ring_ = side + [(-x, y) for x, y in side[-2:0:-1]]
    pts, k = [], len(ring_)
    for i in range(k):  # Catmull-Rom fechada
        p0, p1, p2, p3 = (Vector(ring_[(i + d) % k]) for d in (-1, 0, 1, 2))
        for t in (j / 12 for j in range(12)):
            v = .5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t ** 2 + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3)
            pts.append((v.x * w / 2, v.y * h / 2))
    c = D.curves.new('tampo', 'CURVE')
    c.dimensions, c.fill_mode, c.extrude, c.bevel_depth, c.bevel_resolution = '2D', 'BOTH', .45, .03, 4
    for ring, size in ((pts, 1), ([(hole * math.cos(i / 64 * 6.2832), hole * math.sin(i / 64 * 6.2832) + h * .12) for i in range(64)], 1)):
        sp = c.splines.new('POLY')
        sp.points.add(len(ring) - 1)
        for p, (x, y) in zip(sp.points, ring):
            p.co = (x * U, y * U, 0, 1)
        sp.use_cyclic_u = True
    o = D.objects.new('tampo', c)
    bpy.context.collection.objects.link(o)
    wood = mat('abeto', top, .3, coat=.7, pattern='madeira', second=dark, strength=.03, scale=1)
    wood.node_tree.nodes['Mapping'].inputs['Scale'].default_value = (9, .25, 4)
    c.materials.append(wood)
    rose = mat('jacarandá', '#2a1610', .4, pattern='madeira', second='#150a07', strength=.1, coat=.3)
    cream = mat('osso', '#efe6cf', .35)
    for r0, r1, m in ((hole + 4, hole + 7, cream), (hole + 8, hole + 14, rose), (hole + 15, hole + 17, cream)):
        bpy.ops.mesh.primitive_torus_add(major_radius=(r0 + r1) / 2 * U, minor_radius=(r1 - r0) / 2 * U, major_segments=128, location=(0, h * .12 * U, .475))
        q = bpy.context.object
        q.scale[2] = .08
        q.data.materials.append(m)
        smooth(q)
    box(0, h * .12, 0, 2 * hole + 30, 2 * hole + 30, 6, mat('fundo', '#1a0e08', .9))
    by = -h * .2
    box(0, by, 47, 158 if name != 'classico' else 176, 30, 7, rose, 3)
    box(0, by + 4, 53, 78, 3, 5, cream, .6)
    box(0, h * .5 - 30, 46, 54, h * .32, 9, rose, 1)
    silver, nylon = mat('corda', '#d9c9a0', .25, 1), mat('nylon', '#f3efe4', .3)
    for i in range(6):
        x = -31 + 12.4 * i
        rod((x, by - 6, 56), (x * .84, h * .5 + 20, 58), 1.1 - i * .13, nylon if name == 'classico' and i > 2 else silver, verts=12)
        if name != 'classico':
            ball(x, by - 8, 54, 3.6, cream)
    area((-6, 8, 13), (0, 0, 0), 7, 1500, (1, .95, .88))
    area((8, -3, 9), (0, 0, 0), 2, 500, (.8, .9, 1), 9)
    world((.5, .52, .56), .5)
    camera((0, 0, 40), (0, 0, 0), ortho=max(h * 1.06, w * 1.27) * U)
    save(f'corpo-{name}')


JOBS = {f'amp-{n}': lambda n=n, k=k: amp(n, k) for n, k in AMPS.items()}
JOBS |= {'falante-guitarra': lambda: speaker('guitarra', False), 'falante-baixo': lambda: speaker('baixo', True)}
JOBS |= {f'mic-{n}': lambda n=n: mic(n) for n in ('d57', 'd421', 'fita', 'capa', 'bumbo', 'plano')}
JOBS |= {'corpo-folk': lambda: guitar('folk', 396, 505, '#d9a75f', '#c48f49', 51, .66), 'corpo-jumbo': lambda: guitar('jumbo', 430, 520, '#b5662c', '#7c3b16', 51, .62),
         'corpo-auditorio': lambda: guitar('auditorio', 384, 480, '#e2bd7e', '#cfa463', 50, .6), 'corpo-classico': lambda: guitar('classico', 370, 490, '#c98a48', '#a9692e', 43, .64)}
OUT.mkdir(parents=True, exist_ok=True)
for name, job in JOBS.items():
    if not ONLY or name in ONLY:
        random.seed(3)
        job()
