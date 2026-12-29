"""Regeneração opcional do cenário. Execute blender -b -t 2 -P astrolabio.py."""
from math import sin, cos, tau
from pathlib import Path

import bpy

bpy.ops.wm.read_factory_settings(use_empty=True)


def material(name, rgb, metallic, roughness, glow=0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = mat.node_tree.nodes["Principled BSDF"].inputs
    shader["Base Color"].default_value = (*rgb, 1)
    shader["Metallic"].default_value = metallic
    shader["Roughness"].default_value = roughness
    shader["Emission Color"].default_value = (*rgb, 1)
    shader["Emission Strength"].default_value = glow
    return mat


brass = material("Latão escovado", (0.67, 0.32, 0.095), 0.84, 0.32, 0.18)
gold = material("Ouro", (0.93, 0.56, 0.2), 0.62, 0.24, 0.14)
opal = material("Opala", (0.75, 0.35, 0.14), 0.1, 0.26, 1.42)
enamel = material("Esmalte", (0.034, 0.02, 0.063), 0.4, 0.31)
vertices, faces, materials = [], [], []


def face(mat, *indices):
    faces.append(indices)
    materials.append(mat)


# Discos de latão torneado. Perfil em metros com biséis inclinados nas bordas.
def rim(mat, radius, width, front, segments=128):
    first = len(vertices)
    bevel = min(0.005, width * 0.25)
    lo, hi = radius - width / 2, radius + width / 2
    profile = [(lo, front - bevel), (lo + bevel, front),
               (hi - bevel, front), (hi, front - bevel)]
    for i in range(segments):
        a = i * tau / segments
        for r, depth in profile:
            vertices.append((r * cos(a), -depth, r * sin(a)))
    for i in range(segments):
        j = first + i * 4
        k = first + (i + 1) % segments * 4
        for n in range(3):
            face(mat, j + n, j + n + 1, k + n + 1, k + n)


# Marcas do limbo, estrelas e engastes lapidados em relevo.
def jewel(mat, a, radius, width, height, front, count=4, lift=0.01):
    start = len(vertices)
    vertices.append((radius * cos(a), -front - lift, radius * sin(a)))
    for i in range(count):
        angle = i * tau / count
        r = radius + height * cos(angle)
        offset = width * sin(angle)
        vertices.append((r * cos(a) - offset * sin(a), -front, r * sin(a) + offset * cos(a)))
        face(mat, start, start + i + 1, start + (i + 1) % count + 1)


def finish(name, palette):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    for mat in palette:
        mesh.materials.append(mat)
    for poly, mat in zip(mesh.polygons, materials):
        poly.material_index = palette.index(mat)
    mesh.update()
    bpy.context.collection.objects.link(bpy.data.objects.new(name, mesh))
    vertices.clear()
    faces.clear()
    materials.clear()


rim(enamel, 1, 0.103, 0.01)
rim(brass, 0.943, 0.016, 0.018)
rim(gold, 1.057, 0.013, 0.014)
rim(brass, 1.13, 0.007, 0.008)
for i in range(144):
    a = i * tau / 144
    if i % 12 == 0:
        jewel(brass, a, 1, 0.066, 0.16, 0.016, lift=0.045)
        jewel(gold, a, 1, 0.054, 0.054, 0.046, 12)
        jewel(opal, a, 1, 0.031, 0.031, 0.057, 8, 0.022)
    elif i % 6 == 0:
        jewel(gold, a, 1, 0.021, 0.043, 0.016)
        jewel(brass, a, 1.131, 0.028, 0.042, 0.012)
    else:
        jewel(brass, a, 1, 0.006, 0.022, 0.016, lift=0.004)
finish("Limbo", [enamel, brass, gold, opal])

rim(brass, 0.842, 0.006, 0.006)
rim(gold, 0.728, 0.006, 0.012)
for i in range(36):
    a = i * tau / 36
    if i % 6 == 0:
        jewel(gold, a, 0.842, 0.021, 0.087, 0.014)
        jewel(gold, a, 0.842, 0.078, 0.022, 0.014)
        jewel(opal, a, 0.842, 0.017, 0.017, 0.026, 8)
    else:
        jewel(gold, a, 0.842, 0.009, 0.014, 0.012)
finish("Alidade", [brass, gold, opal])

bpy.ops.export_scene.gltf(
    filepath=str(Path(__file__).resolve().parents[2] / "labs/castelo-estelar/astrolabio.glb"),
    export_format="GLB", export_texcoords=False, export_animations=False,
)
