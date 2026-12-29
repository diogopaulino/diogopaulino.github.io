"""Ferramentas do estúdio 3D do Duo Lang: materiais, massas, câmera e render."""
from math import radians, sin, cos, pi, tau
from pathlib import Path

import bpy
import bmesh
import numpy as np
from mathutils import Matrix, Vector

OUT = Path(__file__).resolve().parents[1] / 'assets' / 'raw'


def linear(value):
    return [((int(value[i:i + 2], 16) / 255 + .055) / 1.055) ** 2.4 for i in (0, 2, 4)]


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATS.clear()


MATS = {}


def mat(color, rough=.55, coat=0, sss=0, metal=0, glow=0, bump=0, scale=60, alpha=1):
    key = (color, rough, coat, sss, metal, glow, bump, scale, alpha)
    if key in MATS:
        return MATS[key]
    m = bpy.data.materials.new(color)
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    p = nodes['Principled BSDF'].inputs
    p['Base Color'].default_value = (*linear(color), 1)
    p['Roughness'].default_value = rough
    p['Metallic'].default_value = metal
    p['Coat Weight'].default_value = coat
    p['Coat Roughness'].default_value = .12
    p['Alpha'].default_value = alpha
    if sss:
        p['Subsurface Weight'].default_value = sss
        p['Subsurface Radius'].default_value = (1, .35, .2)
        p['Subsurface Scale'].default_value = .12
    if glow:
        p['Emission Color'].default_value = (*linear(color), 1)
        p['Emission Strength'].default_value = glow
    if bump:
        noise = nodes.new('ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value = scale
        noise.inputs['Detail'].default_value = 4
        b = nodes.new('ShaderNodeBump')
        b.inputs['Strength'].default_value = bump
        b.inputs['Distance'].default_value = .02
        links.new(noise.outputs['Fac'], b.inputs['Height'])
        links.new(b.outputs['Normal'], p['Normal'])
    MATS[key] = m
    return m


def rgb(value):
    return np.array(linear(value))


def mix(a, b, t):
    return a + (b - a) * np.asarray(t)[..., None]


def painted(name, rough=.5, coat=0, sss=0):
    """Material que lê a cor gravada em cada vértice: o limite entre as cores sai limpo."""
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nodes = m.node_tree.nodes
    color = nodes.new('ShaderNodeAttribute')
    color.attribute_name = 'cor'
    p = nodes['Principled BSDF']
    m.node_tree.links.new(color.outputs['Color'], p.inputs['Base Color'])
    p.inputs['Subsurface Radius'].default_value = (1, .35, .2)
    for key, value in {'Roughness': rough, 'Coat Weight': coat, 'Coat Roughness': .15, 'Subsurface Weight': sss, 'Subsurface Scale': .1}.items():
        p.inputs[key].default_value = value
    return m


def add(obj, material=None, smooth=True, parent=None):
    if obj.name not in bpy.context.scene.collection.objects:
        bpy.context.scene.collection.objects.link(obj)
    if material:
        obj.data.materials.clear()
        obj.data.materials.append(material)
    if smooth and obj.type == 'MESH':
        obj.data.polygons.foreach_set('use_smooth', [True] * len(obj.data.polygons))
    if parent:
        obj.parent = parent
    return obj


def from_bm(bm, name='peca'):
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    return bpy.data.objects.new(name, mesh)


def ball(loc, size, material=None, rot=(0, 0, 0), seg=48, warp=None, parent=None):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=seg // 2, radius=1)
    size = (size,) * 3 if isinstance(size, (int, float)) else size
    m = Matrix.Translation(loc) @ Matrix.Rotation(rot[2], 4, 'Z') @ Matrix.Rotation(rot[1], 4, 'Y') @ Matrix.Rotation(rot[0], 4, 'X') @ Matrix.Diagonal((*size, 1))
    if warp:
        for v in bm.verts:
            v.co = warp(v.co.copy())
    bm.transform(m)
    return add(from_bm(bm), material, parent=parent)


def box(loc, size, material=None, bevel=.05, rot=(0, 0, 0), seg=4, parent=None):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bm.transform(Matrix.Diagonal((*size, 1)))
    if bevel:
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(bevel, min(size) * .49), segments=seg, profile=.5, affect='EDGES')
    bm.transform(Matrix.Translation(loc) @ Matrix.Rotation(rot[2], 4, 'Z') @ Matrix.Rotation(rot[1], 4, 'Y') @ Matrix.Rotation(rot[0], 4, 'X'))
    o = add(from_bm(bm), material, parent=parent)
    o.data.set_sharp_from_angle(angle=radians(38))
    return o


def lathe(profile, material=None, loc=(0, 0, 0), rot=(0, 0, 0), seg=64, parent=None, soft=0):
    """Torno: lista de (raio, altura) girada no eixo Z."""
    bm = bmesh.new()
    rings = []
    for r, z in profile:
        rings.append([bm.verts.new((max(r, 1e-4) * cos(i / seg * tau), max(r, 1e-4) * sin(i / seg * tau), z)) for i in range(seg)])
    for a, b in zip(rings, rings[1:]):
        for i in range(seg):
            j = (i + 1) % seg
            bm.faces.new((a[i], a[j], b[j], b[i]))
    bm.faces.new(rings[0][::-1])
    bm.faces.new(rings[-1])
    if soft:
        sharp = [e for e in bm.edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > .5]
        bmesh.ops.bevel(bm, geom=sharp, offset=soft, segments=3, profile=.5, affect='EDGES')
    bm.normal_update()
    bm.transform(Matrix.Translation(loc) @ Matrix.Rotation(rot[2], 4, 'Z') @ Matrix.Rotation(rot[1], 4, 'Y') @ Matrix.Rotation(rot[0], 4, 'X'))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    o = add(from_bm(bm), material, parent=parent)
    o.data.set_sharp_from_angle(angle=radians(38))
    return o


def cyl(loc, r, h, material=None, bevel=.03, rot=(0, 0, 0), top=None, seg=48, parent=None):
    t = r if top is None else top
    b = min(bevel, h * .45, max(min(r, t), .02) * .9)
    return lathe([(r - b, -h / 2), (r, -h / 2 + b), (t, h / 2 - b), (max(t - b, 0), h / 2)], material, loc, rot, seg, parent)


def tube(points, r, material=None, taper=None, closed=False, parent=None):
    """Cordão ao longo de pontos; taper engrossa ou afina cada ponto."""
    curve = bpy.data.curves.new('fio', 'CURVE')
    curve.dimensions = '3D'
    curve.bevel_depth = r
    curve.bevel_resolution = 6
    curve.resolution_u = 16
    curve.use_fill_caps = True
    s = curve.splines.new('BEZIER' if False else 'NURBS')
    s.points.add(len(points) - 1)
    for i, p in enumerate(points):
        s.points[i].co = (*p, 1)
        s.points[i].radius = taper[i] if taper else 1
    s.use_endpoint_u = not closed
    s.use_cyclic_u = closed
    s.order_u = min(4, len(points))
    o = bpy.data.objects.new('fio', curve)
    bpy.context.scene.collection.objects.link(o)
    if material:
        curve.materials.append(material)
    if parent:
        o.parent = parent
    return o


def to_mesh(o):
    dep = bpy.context.evaluated_depsgraph_get()
    mesh = bpy.data.meshes.new_from_object(o.evaluated_get(dep))
    new = bpy.data.objects.new('malha', mesh)
    bpy.context.scene.collection.objects.link(new)
    bpy.data.objects.remove(o)
    return new


def fuse(parts, material=None, voxel=.03, smooth=8, detail=None, parent=None):
    """Une massas numa pele contínua, como argila."""
    bm = bmesh.new()
    for o in parts:
        o = to_mesh(o)
        bm.from_mesh(o.data)
        bpy.data.objects.remove(o)
    o = add(from_bm(bm))
    r = o.modifiers.new('r', 'REMESH')
    r.mode = 'VOXEL'
    r.voxel_size = voxel
    r.use_smooth_shade = True
    s = o.modifiers.new('s', 'SMOOTH')
    s.factor = .5
    s.iterations = smooth
    o = to_mesh(o)
    if detail:
        for v in o.data.vertices:
            v.co = detail(v.co.copy(), v.normal.copy())
    return add(o, material, parent=parent)


def area(loc, target, size, power, color='ffffff'):
    light = bpy.data.lights.new('luz', 'AREA')
    light.size = size
    light.energy = power
    light.color = linear(color)
    o = bpy.data.objects.new('luz', light)
    o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.collection.objects.link(o)
    return o


def studio(target=(0, 0, 0), s=1, key=720, fill=200, rim=520, warm='fff1df', cool='cfe3ff', world=.5):
    t = Vector(target)
    area(t + Vector((-3.4, -4.4, 4.6)) * s, t, 3.4 * s, key * s * s, warm)
    area(t + Vector((4.6, -3.6, 1.6)) * s, t, 5 * s, fill * s * s, cool)
    area(t + Vector((3.2, 4.2, 4.2)) * s, t, 2.4 * s, rim * s * s, 'ffffff')
    area(t + Vector((-4.2, 3.2, 2)) * s, t, 2.4 * s, rim * .5 * s * s, cool)
    ambient(world)


def ambient(strength=.55, color='eef4ff'):
    w = bpy.data.worlds.new('w')
    w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (*linear(color), 1)
    w.node_tree.nodes['Background'].inputs[1].default_value = strength
    bpy.context.scene.world = w


def camera(loc, target, lens=70, ortho=None):
    c = bpy.data.cameras.new('c')
    c.lens = lens
    if ortho:
        c.type = 'ORTHO'
        c.ortho_scale = ortho
    o = bpy.data.objects.new('c', c)
    o.location = loc
    o.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.collection.objects.link(o)
    bpy.context.scene.camera = o
    return o


def render(name, size=(700, 700), samples=48, transparent=True, exposure=0, threads=4):
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.samples = samples
    s.cycles.use_denoising = True
    s.cycles.max_bounces = 5
    s.cycles.caustics_reflective = s.cycles.caustics_refractive = False
    s.render.threads_mode = 'FIXED'
    s.render.threads = threads
    s.render.resolution_x, s.render.resolution_y = size
    s.render.film_transparent = transparent
    s.render.image_settings.file_format = 'PNG'
    s.render.image_settings.color_mode = 'RGBA'
    s.view_settings.view_transform = 'Khronos PBR Neutral'
    s.view_settings.exposure = exposure
    OUT.mkdir(parents=True, exist_ok=True)
    s.render.filepath = str(OUT / f'{name}.png')
    bpy.ops.render.render(write_still=True)
