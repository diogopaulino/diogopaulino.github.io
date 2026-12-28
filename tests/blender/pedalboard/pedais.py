# Renderiza os pedais vistos de cima, em ortográfica, com fundo transparente.
#   python pedais.py <pasta dos decalques> <saída> [ids...]
# A posição de cada peça vem de skins.json, a mesma que a página usa para o toque.
import json, math, sys
from pathlib import Path

import bpy
from mathutils import Vector

DEC, OUT = Path(sys.argv[1]), Path(sys.argv[2])
SKINS = json.loads((DEC / 'skins.json').read_text())
ONLY = sys.argv[3:]
PX, MARGIN, U = 6, 7, .1  # px por mm, folga para os conectores, unidades por mm
D = bpy.data


def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.samples = 72
    s.cycles.use_denoising = True
    s.cycles.max_bounces = 6
    s.render.film_transparent = True
    s.view_settings.view_transform = 'Khronos PBR Neutral'
    s.render.image_settings.file_format = 'PNG'
    s.render.image_settings.color_mode = 'RGBA'
    return s


def srgb(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in c] + [1]


def mat(name, color, rough=.4, metal=0, coat=0, bump=None, image=None, size=None, aniso=0):
    m = D.materials.new(name)
    m.use_nodes = True
    n, l = m.node_tree.nodes, m.node_tree.links
    b = n['Principled BSDF']
    b.inputs['Base Color'].default_value = srgb(color) if isinstance(color, str) else color
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat
    b.inputs['Coat Roughness'].default_value = .08
    b.inputs['Anisotropic'].default_value = aniso
    geo = n.new('ShaderNodeNewGeometry')
    if image:
        w, h = size
        t = n.new('ShaderNodeTexImage')
        t.image = D.images.load(str(image))
        t.extension = 'EXTEND'
        mp = n.new('ShaderNodeMapping')
        mp.inputs['Scale'].default_value = (1 / (w * U), 1 / (h * U), 1)
        mp.inputs['Location'].default_value = (.5, .5, 0)
        l.new(geo.outputs['Position'], mp.inputs['Vector'])
        l.new(mp.outputs['Vector'], t.inputs['Vector'])
        l.new(t.outputs['Color'], b.inputs['Base Color'])
        b.inputs['Specular IOR Level'].default_value = .5
    if bump:
        kind, scale, strength = bump
        x = n.new('ShaderNodeTexVoronoi' if kind == 'martelado' else 'ShaderNodeTexNoise')
        x.inputs['Scale'].default_value = scale
        src = geo.outputs['Position']
        if kind == 'escovado':
            mp = n.new('ShaderNodeMapping')
            mp.inputs['Scale'].default_value = (.12, 40, 1)
            l.new(src, mp.inputs['Vector'])
            src = mp.outputs['Vector']
        l.new(src, x.inputs['Vector'])
        bp = n.new('ShaderNodeBump')
        bp.inputs['Strength'].default_value = strength
        bp.inputs['Distance'].default_value = .02
        l.new(x.outputs[0], bp.inputs['Height'])
        l.new(bp.outputs['Normal'], b.inputs['Normal'])
    return m


def obj(mesh_op, material, bevel=0, segments=3, **kw):
    mesh_op(**kw)
    o = bpy.context.object
    o.data.materials.append(material)
    if bevel:
        m = o.modifiers.new('b', 'BEVEL')
        m.width, m.segments, m.limit_method, m.angle_limit = bevel, segments, 'ANGLE', math.radians(35)
        m.harden_normals = True
    for f in o.data.polygons:
        f.use_smooth = True
    return o


def cyl(x, y, z, r, h, material, bevel=0, verts=64, top=None):
    if top is None:
        o = obj(bpy.ops.mesh.primitive_cylinder_add, material, bevel, vertices=verts, radius=r * U, depth=h * U, location=(x * U, y * U, (z + h / 2) * U))
    else:
        o = obj(bpy.ops.mesh.primitive_cone_add, material, bevel, vertices=verts, radius1=r * U, radius2=top * U, depth=h * U, location=(x * U, y * U, (z + h / 2) * U))
    return o


def box(x, y, z, w, d, h, material, bevel=0, segments=4):
    o = obj(bpy.ops.mesh.primitive_cube_add, material, bevel * U, segments, size=1, location=(x * U, y * U, (z + h / 2) * U))
    o.scale = (w * U, d * U, h * U)
    bpy.ops.object.transform_apply(location=False, scale=True)
    return o


def rounded(w, d, h, r, draft, material, x=0, y=0, z=0, bevel=1.6):
    """Caixa fundida: cantos arredondados, paredes inclinadas e borda macia."""
    pts, faces, n = [], [], 10
    for level, k in ((0, 0), (h, draft)):
        for cx, cy, a in ((1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)):
            for i in range(n + 1):
                t = math.radians(a + 90 * i / n)
                pts.append(((x + cx * (w / 2 - r - k) + r * math.cos(t)) * U, (y + cy * (d / 2 - r - k) + r * math.sin(t)) * U, (z + level) * U))
    m = 4 * (n + 1)
    faces = [tuple(range(m - 1, -1, -1)), tuple(range(m, 2 * m))] + [(i, (i + 1) % m, (i + 1) % m + m, i + m) for i in range(m)]
    me = D.meshes.new('caixa')
    me.from_pydata(pts, [], faces)
    o = D.objects.new('caixa', me)
    bpy.context.collection.objects.link(o)
    me.materials.append(material)
    b = o.modifiers.new('b', 'BEVEL')
    b.width, b.segments, b.limit_method, b.angle_limit = bevel * U, 6, 'ANGLE', math.radians(50)
    b.harden_normals = True
    for f in me.polygons:
        f.use_smooth = True
    return o


def light(kind, loc, size, power, color=(1, 1, 1), target=(0, 0, 0), size_y=None):
    l = D.lights.new('luz', 'AREA')
    l.shape = 'RECTANGLE'
    l.size, l.size_y, l.energy, l.color = size, size_y or size, power, color
    o = D.objects.new('luz', l)
    o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.collection.objects.link(o)


def studio(k=1):
    light('chave', (-9, 11, 17), 9, 2100 * k, (1, .96, .9))
    light('faixa', (12, 4, 12), 2, 560 * k, (.85, .92, 1), size_y=16)
    light('frente', (0, -16, 9), 14, 420 * k, (.9, .95, 1), size_y=3)
    w = D.worlds.new('w')
    bpy.context.scene.world = w
    w.use_nodes = True
    # Céu em degradê: dá claro e escuro ao que é espelhado.
    n, l = w.node_tree.nodes, w.node_tree.links
    geo, ramp, sep = n.new('ShaderNodeTexCoord'), n.new('ShaderNodeValToRGB'), n.new('ShaderNodeSeparateXYZ')
    l.new(geo.outputs['Generated'], sep.inputs[0])
    mix = n.new('ShaderNodeMath')
    mix.operation = 'MULTIPLY_ADD'
    mix.inputs[1].default_value, mix.inputs[2].default_value = .5, .5
    l.new(sep.outputs['Y'], mix.inputs[0])
    l.new(mix.outputs[0], ramp.inputs[0])
    e = ramp.color_ramp.elements
    e[0].position, e[0].color = .3, (.02, .022, .03, 1)
    e[1].position, e[1].color = .72, (.85, .88, .95, 1)
    k1 = ramp.color_ramp.elements.new(.52)
    k1.color = (.16, .17, .2, 1)
    l.new(ramp.outputs[0], n['Background'].inputs[0])
    n['Background'].inputs[1].default_value = .75


def camera(w, h, px, scene):
    c = D.cameras.new('c')
    c.type = 'ORTHO'
    c.ortho_scale = max(w, h) * U
    o = D.objects.new('c', c)
    o.location = (0, 0, 60)
    bpy.context.collection.objects.link(o)
    scene.camera = o
    scene.render.resolution_x, scene.render.resolution_y = round(w * px), round(h * px)


def parts():
    p = {
        'chrome': mat('cromo', (.82, .83, .85, 1), .12, 1), 'steel': mat('aço', (.62, .63, .65, 1), .28, 1),
        'dark': mat('escuro', '#0b0c0e', .35), 'rubber': mat('borracha', '#141517', .78, bump=('ruido', 60, .25)),
        'glass': mat('vidro', '#08090b', .06, coat=1), 'lens': mat('lente', '#4a0f0d', .12, coat=1),
        'preto': mat('preto', '#121315', .34, coat=.35), 'preto2': mat('preto2', '#1d1f22', .28, coat=.4),
        'creme': mat('creme', '#dccaa0', .36, coat=.4), 'creme2': mat('creme2', '#ead9b2', .3, coat=.4),
        'vinho': mat('vinho', '#3f0c12', .3, coat=.6), 'vinho2': mat('vinho2', '#5a121a', .25, coat=.6),
        'aluminio': mat('aluminio', (.66, .67, .69, 1), .3, 1), 'aluminio2': mat('aluminio2', (.8, .81, .83, 1), .24, 1, aniso=.7),
    }
    return p


def fluted(x, y, z, r, h, teeth, depth, material, draft=.94):
    """Corpo de botão com frisos."""
    pts, n = [], teeth * 6
    for level, k in ((z, 1), (z + h, draft)):
        for i in range(n):
            a = 2 * math.pi * i / n
            q = (r - depth * (.5 + .5 * math.cos(a * teeth)) ** 2) * k
            pts.append(((x + q * math.cos(a)) * U, (y + q * math.sin(a)) * U, level * U))
    faces = [tuple(range(n - 1, -1, -1)), tuple(range(n, 2 * n))] + [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
    me = D.meshes.new('botão')
    me.from_pydata(pts, [], faces)
    o = D.objects.new('botão', me)
    bpy.context.collection.objects.link(o)
    me.materials.append(material)
    b = o.modifiers.new('b', 'BEVEL')
    b.width, b.segments, b.limit_method, b.angle_limit = .35 * U, 3, 'ANGLE', math.radians(60)
    return o


def knob(x, y, z, r, cap, p):
    """O ponteiro fica de fora: a página desenha e gira só ele."""
    if cap == 'aluminio':
        cyl(x, y, z, r, 1.2, p['dark'], .03)
        fluted(x, y, z + 1, r * .96, 9, 44, .32, p['aluminio'], .97)
        cyl(x, y, z + 9.6, r * .84, .9, p['aluminio2'], .03)
        dome(x, y, z + 10.3, r * .8, .8, p['aluminio2'])
    else:
        cyl(x, y, z, r, 2.4, p[cap], .05, top=r * .93)
        fluted(x, y, z + 2, r * .84, 8.5, 18, .5, p[cap], .92)
        cyl(x, y, z + 10.2, r * .66, .6, p[cap + '2'], .04)
        dome(x, y, z + 10.6, r * .62, .7, p[cap + '2'])


def foot(x, y, z, r, p):
    cyl(x, y, z, r * 1.42, .5, p['steel'], .02)
    cyl(x, y, z + .4, r * 1.22, 2.6, p['steel'], .04, verts=6)
    cyl(x, y, z + 3, r * .92, 2, p['steel'], .04)
    cyl(x, y, z + 5, r * .78, 5, p['chrome'], .06)
    dome(x, y, z + 10, r * .78, 1.7, p['chrome'])


def dome(x, y, z, r, h, material):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32, radius=1, location=(x * U, y * U, z * U))
    o = bpy.context.object
    o.scale = (r * U, r * U, h * U)
    o.data.materials.append(material)
    for f in o.data.polygons:
        f.use_smooth = True


def led(x, y, z, p):
    cyl(x, y, z, 2.5, 1.1, p['chrome'], .04)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=1.65 * U, location=(x * U, y * U, (z + .9) * U))
    o = bpy.context.object
    o.data.materials.append(p['lens'])
    for f in o.data.polygons:
        f.use_smooth = True


def jacks(w, h, y, z, p):
    for s in (-1, 1):
        o = cyl(s * (w / 2 + 1.6), y, z, 5.2, 3.6, p['steel'], .04, verts=6)
        o.rotation_euler = (0, math.pi / 2, 0)
        o = cyl(s * (w / 2 + 4), y, z, 4, 3, p['chrome'], .04)
        o.rotation_euler = (0, math.pi / 2, 0)


FINISH = {None: dict(rough=.34, coat=.55), 'martelado': dict(rough=.36, coat=.3, bump=('martelado', 13, .55)), 'escovado': dict(rough=.36, metal=.75, bump=('escovado', 3, .12)),
          'metalico': dict(rough=.3, metal=.55, coat=.7, bump=('ruido', 190, .1)), 'fosco': dict(rough=.62, bump=('ruido', 90, .2)), 'madeira': dict(rough=.42, coat=.4, bump=('escovado', 2, .25))}


def pedal(name, k):
    s = clear()
    p = parts()
    w, h = k['w'], k['h']
    X, Y = (lambda x: x - w / 2), (lambda y: h / 2 - y)
    face = mat('face', '#ffffff', image=DEC / f'{name}.png', size=(w, h), **FINISH[k.get('finish')])
    z = 30
    rounded(w, h, z, 5, .5, face, bevel=2)
    jacks(w, h, h / 2 - 34, 14, p)
    for c in k['controls']:
        x, y = X(c['x']), Y(c['y'])
        if c['type'] == 'knob':
            knob(x, y, z, c['r'], k['cap'], p)
        elif c['type'] == 'switch':
            cyl(x, y, z, 4.6, .5, p['steel'], .02)
            cyl(x, y, z + .4, 3.7, 1.8, p['steel'], .03, verts=6)
            cyl(x, y, z + 2, 2.6, 1.4, p['steel'], .03)
        elif c['type'] == 'slide':
            box(x, y, z - .5, 2.4, c['travel'] + 6, .8, p['dark'], .3)
        elif c['type'] == 'treadle':
            rounded(c['w'], c['h'], 12, 6, 1, p['steel'], x, y, z - 1, 1.2)
            rounded(c['w'] - 5, c['h'] - 5, 2.4, 5, .4, p['rubber'], x, y, z + 11, .6)
            for i in range(int((c['h'] - 14) / 4.6)):
                box(x, y - c['h'] / 2 + 8.6 + i * 4.6, z + 13, c['w'] - 13, 2.5, 1.5, p['rubber'], .5)
    if k.get('screen'):
        q = k['screen']
        rounded(q['w'] + 3, q['h'] + 3, 1.6, 3, .4, p['dark'], X(q['x'] + q['w'] / 2), Y(q['y'] + q['h'] / 2), z, .5)
        rounded(q['w'], q['h'], .4, 2, .1, p['glass'], X(q['x'] + q['w'] / 2), Y(q['y'] + q['h'] / 2), z + 1.6, .1)
    led(X(k['led']['x']), Y(k['led']['y']), z, p)
    if k['foot']:
        foot(X(k['foot']['x']), Y(k['foot']['y']), z, k['foot']['r'], p)
    studio()
    camera(w + 2 * MARGIN, h + 2 * MARGIN, PX, s)
    s.render.filepath = str(OUT / f'{name}.png')
    bpy.ops.render.render(write_still=True)


def sprite(name, w, h, build, px=12):
    s = clear()
    build(parts())
    studio()
    camera(w, h, px, s)
    s.render.filepath = str(OUT / f'{name}.png')
    bpy.ops.render.render(write_still=True)


def lever(dy):
    def build(p):
        o = cyl(0, dy * 2.6, 34, 1.35, 9, p['chrome'], .06, top=1.75)
        o.rotation_euler = (-dy * .5, 0, 0)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=1.8 * U, location=(0, dy * 5 * U, 4.2))
        o = bpy.context.object
        o.data.materials.append(p['chrome'])
        for f in o.data.polygons:
            f.use_smooth = True
    return build


def slider(p):
    rounded(8.6, 5.6, 6, 1, .7, p['preto'], 0, 0, 30, .5)
    box(0, 0, 35.7, 7, .7, .5, mat('risco', '#f2f2f2', .4), .1)


def plug(p):
    cyl(0, 0, 14, 7.4, 9, p['preto2'], .12)
    cyl(0, 0, 22.8, 5.2, .6, p['steel'], .04)
    o = cyl(9.6, 0, 14.5, 4.6, 8, p['steel'], .06)
    o.rotation_euler = (0, math.pi / 2, 0)
    o = cyl(0, -9, 14.5, 3.4, 6, p['preto'], .06, top=2.6)
    o.rotation_euler = (math.pi / 2, 0, 0)


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    for name, k in SKINS.items():
        if not ONLY or name in ONLY:
            pedal(name, k)
    caps = [(f'botao-{c}', 20, 20, lambda p, c=c: knob(0, 0, 0, 9, c, p)) for c in ('preto', 'creme', 'vinho', 'aluminio')]
    for name, w, h, build in (*caps, ('alavanca-cima', 12, 18, lever(1)), ('alavanca-meio', 12, 18, lever(0)), ('alavanca-baixo', 12, 18, lever(-1)), ('cursor', 12, 9, slider), ('plugue', 32, 32, plug)):
        if not ONLY or name in ONLY:
            sprite(name, w, h, build)
