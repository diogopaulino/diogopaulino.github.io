"""Sala e mesa do Poker em Cycles, mais a sonda de luz usada pelo WebGL.

    pip install bpy numpy pillow
    python labs/poker/tools/room.py wide 1.0 256 /tmp/poker
    python labs/poker/tools/room.py tall 1.0 256 /tmp/poker
    python labs/poker/tools/room.py probe 1.0 512 /tmp/poker

Os PNG viram WebP em assets/: mesa-wide (2560 e 1600 px), mesa-tall (1500 e
900 px). O probe.bin vira luz.bin.

Unidade: 1 = 1 m em escala de jogo (carta de 0,1 m, cerca de 1,6x a real).
Origem no centro do feltro, Z para cima, jogador em -Y. No navegador o eixo
vira (x, z, -y). As medidas da mesa e da câmera vêm de src/layout.js.
"""

import json
import math
import re
import sys
from pathlib import Path

import bpy
import numpy as np
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[3]
TEX = ROOT / 'labs/shared/assets/tex'

SOURCE = (ROOT / 'labs/poker/src/layout.js').read_text()
LAYOUTS = json.loads(re.search(r'ROOM = (\{.*?\n\});', SOURCE, re.S)[1])
TRACK, RAIL = .075, .125
CARD_W, CARD_H, CARD_GAP = .1, .14, .011


def srgb(hexa):
    rgb = [int(hexa[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4 for c in rgb] + [1]


# --- Geometria ---------------------------------------------------------------

def outline(a, b, n, count=320):
    """Superelipse com pontos igualmente espaçados e normal para fora."""
    t = np.linspace(0, 2 * math.pi, 6000, endpoint=False)
    c, s = np.cos(t), np.sin(t)
    p = np.stack([a * np.sign(c) * np.abs(c) ** (2 / n), b * np.sign(s) * np.abs(s) ** (2 / n)], 1)
    seg = np.linalg.norm(np.diff(p, axis=0, append=p[:1]), axis=1)
    acc = np.concatenate([[0], np.cumsum(seg)])
    want = np.linspace(0, acc[-1], count, endpoint=False)
    closed = np.vstack([p, p[:1]])
    pts = np.stack([np.interp(want, acc, closed[:, k]) for k in (0, 1)], 1)
    tan = np.roll(pts, -1, 0) - np.roll(pts, 1, 0)
    tan /= np.linalg.norm(tan, axis=1, keepdims=True)
    return pts, np.stack([tan[:, 1], -tan[:, 0]], 1), acc[-1]


def mesh(name, verts, faces, mat, uvs=None, smooth=True):
    data = bpy.data.meshes.new(name)
    data.from_pydata([tuple(map(float, v)) for v in verts], [], faces)
    if uvs is not None:
        layer = data.uv_layers.new()
        for loop in data.loops:
            layer.data[loop.index].uv = uvs[loop.vertex_index]
    data.polygons.foreach_set('use_smooth', [smooth] * len(data.polygons))
    obj = bpy.data.objects.new(name, data)
    data.materials.append(mat)
    bpy.context.collection.objects.link(obj)
    return obj


def sweep(name, shape, profile, mat, uv_scale=1):
    """Varre um perfil [(afastamento, z)] ao longo do contorno da mesa."""
    pts, nor, length = shape
    n = len(pts)
    arc = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(np.array(profile), axis=0).T))])
    verts, uvs, faces = [], [], []
    for k, (off, z) in enumerate(profile):
        for i in range(n + 1):
            p = pts[i % n] + nor[i % n] * off
            verts.append((p[0], p[1], z))
            uvs.append((i / n * length * uv_scale, arc[k] * uv_scale))
    for k in range(len(profile) - 1):
        for i in range(n):
            q = k * (n + 1) + i
            faces.append((q, q + n + 1, q + n + 2, q + 1))
    return mesh(name, verts, faces, mat, uvs)


def disc(name, shape, off, z, mat):
    pts, nor, _ = shape
    ring = pts + nor * off
    verts = [(0, 0, z)] + [(x, y, z) for x, y in ring]
    n = len(ring)
    faces = [(0, i + 1, (i + 1) % n + 1) for i in range(n)]
    return mesh(name, verts, faces, mat, [(v[0], v[1]) for v in verts])


def lathe(name, profile, mat, at=(0, 0, 0), count=96, wave=None):
    verts, faces, uvs = [], [], []
    for k, (r, z) in enumerate(profile):
        for i in range(count):
            t = i / count * 2 * math.pi
            rr = r * (wave(t, z) if wave else 1)
            verts.append((at[0] + rr * math.cos(t), at[1] + rr * math.sin(t), at[2] + z))
            uvs.append((i / count, z))
    for k in range(len(profile) - 1):
        for i in range(count):
            j = (i + 1) % count
            faces.append((k * count + i, k * count + j, (k + 1) * count + j, (k + 1) * count + i))
    return mesh(name, verts, faces, mat, uvs)


# --- Materiais ---------------------------------------------------------------

class Mat:
    """Atalho para montar nós sem repetir links."""

    def __init__(self, name):
        self.mat = bpy.data.materials.new(name)
        self.mat.use_nodes = True
        self.tree = self.mat.node_tree
        self.bsdf = next(n for n in self.tree.nodes if n.type == 'BSDF_PRINCIPLED')

    def node(self, kind, **inputs):
        node = self.tree.nodes.new(kind)
        for key, value in inputs.items():
            if hasattr(node, key):
                setattr(node, key, value)
            else:
                self.set(node.inputs[key.replace('_', ' ')], value)
        return node

    def set(self, socket, value):
        if isinstance(value, bpy.types.NodeSocket):
            self.tree.links.new(value, socket)
        else:
            socket.default_value = value

    def shade(self, **values):
        for key, value in values.items():
            self.set(self.bsdf.inputs[key.replace('_', ' ')], value)
        return self.mat

    def image(self, path, vector, data=True):
        node = self.node('ShaderNodeTexImage')
        node.image = bpy.data.images.load(str(path), check_existing=True)
        if data:
            node.image.colorspace_settings.name = 'Non-Color'
        self.set(node.inputs['Vector'], vector)
        return node.outputs['Color']

    def mapping(self, scale, rotation=0, coord='UV'):
        coord = self.node('ShaderNodeTexCoord').outputs[coord]
        node = self.node('ShaderNodeMapping')
        node.inputs['Scale'].default_value = (scale, scale, scale) if np.isscalar(scale) else scale
        node.inputs['Rotation'].default_value[2] = rotation
        self.set(node.inputs['Vector'], coord)
        return node.outputs['Vector']

    def ramp(self, value, *stops):
        node = self.node('ShaderNodeValToRGB')
        while len(node.color_ramp.elements) < len(stops):
            node.color_ramp.elements.new(.5)
        for element, (pos, color) in zip(node.color_ramp.elements, stops):
            element.position, element.color = pos, color
        self.set(node.inputs['Fac'], value)
        return node.outputs['Color']

    def mix(self, factor, one, two, blend='MIX'):
        node = self.node('ShaderNodeMix')
        node.data_type, node.blend_type = 'RGBA', blend
        self.set(node.inputs[0], factor)
        self.set(node.inputs[6], one)
        self.set(node.inputs[7], two)
        return node.outputs[2]

    def math(self, op, one, two):
        node = self.node('ShaderNodeMath')
        node.operation = op
        self.set(node.inputs[0], one)
        self.set(node.inputs[1], two)
        return node.outputs[0]


def pbr(name, folder, scale, tint=None, rough=1, bump=1, coat=0, coat_rough=.1, rotation=0):
    m = Mat(name)
    uv = m.mapping(scale, rotation)
    color = m.image(TEX / folder / 'diff.jpg', uv, data=False)
    if tint:
        color = m.mix(1, color, tint, 'MULTIPLY')
    arm = m.node('ShaderNodeSeparateColor')
    m.set(arm.inputs[0], m.image(TEX / folder / 'arm.jpg', uv))
    normal = m.node('ShaderNodeNormalMap')
    normal.inputs['Strength'].default_value = bump
    m.set(normal.inputs['Color'], m.image(TEX / folder / 'nor.jpg', uv))
    return m.shade(Base_Color=color, Roughness=m.math('MULTIPLY', arm.outputs[1], rough),
                   Normal=normal.outputs[0], Coat_Weight=coat, Coat_Roughness=coat_rough)


def felt(layout, work):
    """Pano com fibra, nap escovado e serigrafia (linha de aposta e 5 casas)."""
    k = 2600
    a, b = layout['a'], layout['b']
    w, h = int(a * 2 * k), int(b * 2 * k)
    ink = Image.new('L', (w, h), 0)
    draw = ImageDraw.Draw(ink)
    pts, nor, _ = outline(a, b, layout['n'], 1200)
    for off, width in ((-layout['line'], .0022), (-layout['line'] - .0065, .0009)):
        ring = [((x + a) * k, (b - y) * k) for x, y in pts + nor * off]
        draw.line(ring + ring[:2], fill=235, width=max(1, round(width * k)), joint='curve')
    pitch = CARD_W + CARD_GAP
    for i in range(5):
        x, y = (i - 2) * pitch, layout['board']
        box = [(x - CARD_W / 2 + a) * k, (b - y - CARD_H / 2) * k, (x + CARD_W / 2 + a) * k, (b - y + CARD_H / 2) * k]
        draw.rounded_rectangle(box, radius=.0085 * k, outline=190, width=round(.0011 * k))
    path = Path(work) / f'felt-{w}.png'
    ink.save(path)

    m = Mat('feltro')
    pos = m.node('ShaderNodeTexCoord').outputs['Object']
    fiber = m.node('ShaderNodeTexNoise', Vector=pos, Scale=620, Detail=5, Roughness=.72)
    curl = m.node('ShaderNodeTexNoise', Vector=pos, Scale=170, Detail=4, Roughness=.6, Distortion=2.2)
    wear = m.node('ShaderNodeTexNoise', Vector=pos, Scale=3.4, Detail=3, Roughness=.5, Distortion=.6)
    base = m.ramp(fiber.outputs[0], (.28, srgb('#04261a')), (.72, srgb('#0f573d')))
    base = m.mix(.45, base, m.ramp(curl.outputs[0], (.35, srgb('#083322')), (.7, srgb('#166748'))))
    base = m.mix(1, base, m.ramp(wear.outputs[0], (.3, (.8, .8, .8, 1)), (.75, (1.12, 1.12, 1.12, 1))), 'MULTIPLY')
    uv = m.mapping((1 / (2 * a), 1 / (2 * b), 1), coord='UV')
    uv.node.inputs['Location'].default_value = (.5, .5, 0)
    print_mask = m.math('MULTIPLY', m.image(path, uv), m.ramp(fiber.outputs[0], (.2, (.35,) * 3 + (1,)), (.6, (.8,) * 3 + (1,))))
    base = m.mix(print_mask, base, srgb('#d9b56a'))
    bump = m.node('ShaderNodeBump', Strength=.55, Distance=.0011, Height=m.math('ADD', fiber.outputs[0], curl.outputs[0]))
    return m.shade(Base_Color=base, Roughness=.96, Normal=bump.outputs[0], Sheen_Weight=.35,
                   Sheen_Roughness=.4, Sheen_Tint=srgb('#7fd3a8'), Specular_IOR_Level=.15)


def metal(name, color, rough):
    m = Mat(name)
    pos = m.node('ShaderNodeTexCoord').outputs['Object']
    noise = m.node('ShaderNodeTexNoise', Vector=pos, Scale=60, Detail=4)
    return m.shade(Base_Color=srgb(color), Metallic=1,
                   Roughness=m.ramp(noise.outputs[0], (.3, (rough * .7,) * 3 + (1,)), (.7, (rough * 1.3,) * 3 + (1,))))


def glow(name, color, power):
    m = Mat(name)
    return m.shade(Base_Color=(0, 0, 0, 1), Emission_Color=color, Emission_Strength=power)


def glass(name, color=(1, 1, 1, 1), ior=1.5, rough=0, density=0):
    m = Mat(name)
    m.shade(Base_Color=(1, 1, 1, 1) if density else color, Transmission_Weight=1, Roughness=rough, IOR=ior)
    if density:
        volume = m.node('ShaderNodeVolumeAbsorption', Color=color, Density=density)
        out = next(n for n in m.tree.nodes if n.type == 'OUTPUT_MATERIAL')
        m.set(out.inputs['Volume'], volume.outputs[0])
    return m.mat


# --- Objetos -----------------------------------------------------------------

def table(layout, work):
    shape = outline(layout['a'], layout['b'], layout['n'])
    leather = pbr('couro', 'brown_leather', 3.2, tint=srgb('#6e4a3c'), rough=.78, bump=.9, coat=.18, coat_rough=.32)
    wood = pbr('nogueira', 'dark_wooden_planks', (.9, 1.6, 1), tint=srgb('#c98f63'), rough=.75, bump=.25, coat=.6, coat_rough=.12)
    brass = metal('latao', '#d9a953', .16)
    disc('feltro', shape, .001, 0, felt(layout, work))
    # Fita de latão, pista de madeira laqueada, segunda fita e encosto de couro.
    sweep('fita', shape, [(-.0005, -.004), (-.0005, .0022), (.0004, .003), (.0034, .003), (.0043, .0022), (.0043, -.004)], brass)
    sweep('pista', shape, [(.004, -.006), (.0045, .0014), (.0058, .0022), (TRACK - .002, .0022), (TRACK, .001), (TRACK, -.02)], wood)
    sweep('fita2', shape, [(TRACK, -.004), (TRACK, .005), (TRACK + .001, .0062), (TRACK + .004, .0062), (TRACK + .005, .005)], brass)
    pad = [(TRACK + .004, -.01)]
    for i in range(29):
        t = math.pi * i / 28
        pad.append((TRACK + .004 + RAIL / 2 - math.cos(t) * RAIL / 2, .004 + .046 * math.sin(t) ** .72))
    pad.append((TRACK + .004 + RAIL, -.09))
    sweep('encosto', shape, pad, leather)
    # Costura dupla: pontos curtos de linha encerada sobre a crista interna.
    thread = Mat('linha').shade(Base_Color=srgb('#b98a55'), Roughness=.6)
    pts, nor, length = outline(layout['a'], layout['b'], layout['n'], 420)
    verts, faces = [], []
    for off in (TRACK + .024, TRACK + .030):
        ring = pts + nor * off
        t = (off - TRACK - .004) / RAIL
        z = .004 + .046 * math.sin(math.acos(1 - 2 * t)) ** .72
        for i in range(0, 420):
            p, q = ring[i], ring[(i + 1) % 420]
            q = p + (q - p) * .68
            side = nor[i] * .0009
            s = len(verts)
            verts += [(*(p - side), z), (*(p + side), z + .0008), (*(q + side), z + .0008), (*(q - side), z)]
            faces.append((s, s + 1, s + 2, s + 3))
    mesh('costura', verts, faces, thread)
    sweep('saia', shape, [(TRACK + RAIL, -.02), (TRACK + RAIL - .01, -.1), (TRACK + RAIL - .05, -.16)], wood)


def chair(x, y, yaw, mat, wood):
    """Poltrona barril com gomos verticais e braços que descem até o assento."""
    parts = []
    n, m, reach = 160, 30, math.radians(118)
    verts, faces, uvs = [], [], []
    for j in range(m + 1):
        for i in range(n + 1):
            th = (i / n * 2 - 1) * reach
            side = abs(th) / reach
            high = .27 - .40 * max(0, side - .25) ** 1.7
            thick = .036 * (1 - side ** 8)
            rib = .012 * abs(math.cos(th * 5.5)) ** .55
            f = j / m
            if f < .55:
                h = f / .55
                r, z = .245 + .018 * h - rib * min(1, h * 6), -.32 + h * (high + .32)
            else:
                t = (f - .55) / .45 * math.pi
                r = .263 + thick * (1 - math.cos(t)) - rib * max(0, math.cos(t))
                z = high + thick * math.sin(t) - max(0, t - math.pi / 2) ** 2 * .22
            verts.append((r * math.sin(th), r * math.cos(th), z))
            uvs.append((th * .27, z))
    for j in range(m):
        for i in range(n):
            q = j * (n + 1) + i
            faces.append((q, q + 1, q + n + 2, q + n + 1))
    parts.append(mesh('encosto-poltrona', verts, faces, mat, uvs))
    seat = [(0, -.205), (.10, -.207), (.19, -.216), (.225, -.24), (.235, -.29), (.23, -.36)]
    parts.append(lathe('assento', seat, mat, count=64))
    parts.append(lathe('base', [(.24, -.34), (.25, -.36), (.25, -.42), (.03, -.44), (.03, -.8), (.2, -.84), (.2, -.88)], wood, count=64))
    for part in parts:
        part.location = (x, y, 0)
        part.rotation_euler = (0, 0, yaw)


def tumbler(x, y):
    """Copo lapidado com chá gelado e cubos, sobre porta-copos de cortiça."""
    cut = lambda t, z: 1 + (.022 * abs(math.sin(t * 9)) if z < .062 else 0)
    outer = [(0, 0), (.032, 0), (.0355, .002), (.037, .008), (.039, .06), (.0405, .098), (.0398, .1), (.0385, .098)]
    inner = [(.0365, .06), (.034, .016), (.028, .013), (0, .013)]
    lathe('copo', outer + inner, glass('cristal', ior=1.52), at=(x, y, .006), count=180, wave=lambda t, z: cut(t, z))
    tea = [(0, .0131), (.0279, .0131), (.0339, .0162), (.0357, .05), (.0362, .0615), (.0352, .0622), (0, .062)]
    lathe('cha', tea, glass('cha', color=srgb('#ea8f2e'), ior=1.34, density=16), at=(x, y, .006), count=120)
    ice = glass('gelo', ior=1.31, rough=.06)
    rng = np.random.default_rng(4)
    for k, (dx, dy, dz) in enumerate(((-.012, .008, .062), (.013, -.004, .066), (.0, -.014, .045))):
        bpy.ops.mesh.primitive_cube_add(size=.022, location=(x + dx, y + dy, .006 + dz), rotation=rng.uniform(0, 3, 3))
        cube = bpy.context.object
        bevel = cube.modifiers.new('b', 'BEVEL')
        bevel.width, bevel.segments = .004, 4
        cube.data.materials.append(ice)
        bpy.ops.object.shade_smooth()
    # Cortiça clara: devolve luz por baixo e acende o âmbar do chá.
    cork = Mat('porta-copos')
    grain = cork.node('ShaderNodeTexNoise', Vector=cork.node('ShaderNodeTexCoord').outputs['Object'], Scale=260, Detail=6)
    coaster = cork.shade(Base_Color=cork.ramp(grain.outputs[0], (.35, srgb('#8a5a30')), (.62, srgb('#ddb67e'))), Roughness=.9)
    lathe('porta-copos', [(0, .0055), (.047, .0055), (.05, .004), (.051, .002), (.05, 0)], coaster, at=(x, y, 0))


def room(layout, name):
    leather = pbr('couro-poltrona', 'brown_leather', 2.4, tint=srgb('#b9583c'), rough=.7, bump=.7, coat=.3, coat_rough=.3)
    wood = pbr('madeira-escura', 'dark_wooden_planks', 1.2, tint=srgb('#8a5c40'), rough=.6, bump=.4, coat=.6, coat_rough=.12)
    floor = pbr('piso', 'dark_wooden_planks', .8, tint=srgb('#b57b52'), rough=.55, bump=.6, coat=.55, coat_rough=.16)
    mesh('piso', [(-6, -4, -.88), (6, -4, -.88), (6, 7, -.88), (-6, 7, -.88)], [(0, 1, 2, 3)], floor,
         [(-6, -4), (6, -4), (6, 7), (-6, 7)])
    wall = pbr('parede', 'dark_wooden_planks', .7, tint=srgb('#6d4a38'), rough=.8, bump=.5, rotation=math.pi / 2)
    mesh('parede', [(-6, 3.4, -.9), (6, 3.4, -.9), (6, 3.4, 3), (-6, 3.4, 3)], [(0, 1, 2, 3)], wall, [(-6, 0), (6, 0), (6, 4), (-6, 4)])
    rx, ry = layout['a'] + TRACK + RAIL, layout['b'] + TRACK + RAIL
    seats = [(0, ry + .27, 0)]
    if name == 'wide':
        seats += [(-rx * .78, ry * .82 + .25, .62), (rx * .78, ry * .82 + .25, -.62)]
        seats += [(-rx - .3, -.05, 1.45), (rx + .3, -.05, -1.45)]
    else:
        seats += [(-rx - .2, ry * .52, 1.12), (rx + .2, ry * .52, -1.12)]
    for x, y, yaw in seats:
        chair(x, y, yaw, leather, wood)
    # Pontos quentes ao fundo: velas em copos sobre o aparador, que viram bokeh.
    brass = metal('latao-fundo', '#c4924a', .25)
    flame = glow('vela', srgb('#ffb45e'), 38)
    shade = glow('cupula', srgb('#ffc98a'), 5)
    sideboard = [(-6, 2.7, -.35), (6, 2.7, -.35), (6, 3.3, -.35), (-6, 3.3, -.35)]
    mesh('aparador', sideboard, [(0, 1, 2, 3)], wood, [(v[0], v[1]) for v in sideboard])
    front = [(-6, 2.7, -.88), (6, 2.7, -.88), (6, 2.7, -.35), (-6, 2.7, -.35)]
    mesh('aparador-frente', front, [(0, 1, 2, 3)], wood, [(v[0], v[2]) for v in front])
    rng = np.random.default_rng(12)
    for i in range(13):
        x, y = -2.7 + i * .45 + rng.uniform(-.1, .1), 2.8 + rng.uniform(0, .25)
        lathe('vela', [(0, 0), (.022, 0), (.024, .05 + rng.uniform(0, .03)), (0, .07)], flame, at=(x, y, -.33), count=20)
    for x in (-1.9, 1.9):
        lathe('abajur-base', [(.1, 0), (.09, .02), (.015, .04), (.015, .25), (0, .25)], brass, at=(x, 3, -.35), count=48)
        lathe('abajur', [(.19, 0), (.12, .24)], shade, at=(x, 3, -.12), count=48)


def lights():
    """Pendente oval sobre o feltro, contraluz frio da janela e arandelas."""
    data = bpy.data.lights.new('pendente', 'AREA')
    data.shape, data.size, data.size_y = 'ELLIPSE', .62, .42
    data.energy, data.color, data.spread = 19, (1, .915, .80), math.radians(118)
    lamp = bpy.data.objects.new('pendente', data)
    lamp.location = (-.08, .12, 1.16)
    lamp.rotation_euler = (math.radians(4), math.radians(-4), 0)
    bpy.context.collection.objects.link(lamp)
    for name, at, size, power, color in (
            ('janela', (-3.4, 2.4, 1.7), (1.4, 2.2), 62, (.62, .76, 1)),
            ('quente', (3.2, 1.9, 1.5), (.9, 1.6), 58, (1, .68, .40)),
            ('frente', (.4, -2.6, 2.0), (1.6, .7), 7, (1, .88, .76))):
        data = bpy.data.lights.new(name, 'AREA')
        data.shape, data.size, data.size_y, data.energy, data.color = 'RECTANGLE', *size, power, color
        obj = bpy.data.objects.new(name, data)
        obj.location = at
        obj.rotation_euler = obj.location.to_track_quat('Z', 'Y').to_euler()
        bpy.context.collection.objects.link(obj)
        obj.visible_camera = True
    return lamp


def camera(layout):
    data = bpy.data.cameras.new('camera')
    cam = bpy.data.objects.new('camera', data)
    bpy.context.collection.objects.link(cam)
    eye, target = np.array(layout['eye'], float), np.array(layout['target'], float)
    cam.location = eye
    from mathutils import Vector
    cam.rotation_euler = Vector(eye - target).to_track_quat('Z', 'Y').to_euler()
    data.sensor_fit = 'VERTICAL'
    data.angle_y = math.radians(layout['fov'])
    data.dof.use_dof = True
    data.dof.focus_distance = float(np.linalg.norm(eye - target)) * 1.0
    data.dof.aperture_fstop = 5.6
    return cam


def main():
    what, scale, samples, work = sys.argv[1], float(sys.argv[2]), int(sys.argv[3]), sys.argv[4]
    Path(work).mkdir(parents=True, exist_ok=True)
    name = 'wide' if what == 'probe' else what
    layout = LAYOUTS[name]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.world = bpy.data.worlds.new('mundo')
    scene.world.use_nodes = True
    scene.world.node_tree.nodes['Background'].inputs[0].default_value = (.010, .008, .007, 1)
    table(layout, work)
    room(layout, name)
    tumbler(*layout['glass'])
    lamp = lights()
    scene.camera = camera(layout)

    scene.render.engine = 'CYCLES'
    cycles = scene.cycles
    cycles.samples, cycles.use_denoising = samples, True
    cycles.denoiser = 'OPENIMAGEDENOISE'
    cycles.max_bounces, cycles.transmission_bounces = 10, 10
    cycles.sample_clamp_indirect = 6
    cycles.caustics_refractive = True
    cycles.blur_glossy = .4
    scene.render.threads_mode = 'AUTO'
    scene.render.resolution_percentage = 100
    if what == 'probe':
        # O pendente vira luz com sombra no WebGL. A sonda guarda só o resto da
        # sala para não contar a mesma luz duas vezes.
        cam = scene.camera
        cam.data.type = 'PANO'
        cam.data.panorama_type = 'EQUIRECTANGULAR'
        cam.data.dof.use_dof = False
        cam.location = (0, -.12, .12)
        cam.rotation_euler = (math.pi / 2, 0, 0)
        lamp.visible_camera = False
        scene.render.resolution_x, scene.render.resolution_y = 256, 128
        scene.render.image_settings.file_format = 'HDR'
        scene.view_settings.view_transform = 'Raw'
        scene.render.filepath = str(Path(work) / 'probe.hdr')
    else:
        scene.view_settings.view_transform = 'Khronos PBR Neutral'
        w, h = layout['size']
        scene.render.resolution_x, scene.render.resolution_y = int(w * scale), int(h * scale)
        scene.render.image_settings.file_format = 'PNG'
        scene.render.filepath = str(Path(work) / f'{what}.png')
    bpy.ops.render.render(write_still=True)
    if what == 'probe':
        pack_probe(work)


def pack_probe(work):
    """HDR para RGBA de 16 bits, já no eixo equirretangular do three.js."""
    image = bpy.data.images.load(str(Path(work) / 'probe.hdr'))
    image.colorspace_settings.name = 'Non-Color'
    w, h = image.size
    data = np.array(image.pixels[:], np.float32).reshape(h, w, 4)
    data = np.roll(data, -w // 4, axis=1)
    data = data.reshape(h // 2, 2, w // 2, 2, 4).mean((1, 3))
    data[..., 3] = 1
    np.clip(data, 0, 60).astype('<f2').tofile(Path(work) / 'probe.bin')


main()
