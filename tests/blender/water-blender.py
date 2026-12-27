"""Modelos em metros. Reproduza com blender -b -t 2 -P tests/blender/water-blender.py."""
from math import cos, pi, sin, tau
from pathlib import Path

import bpy

ROOT = Path(__file__).resolve().parents[2]
verts, faces, colors = [], [], []


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    verts.clear()
    faces.clear()
    colors.clear()


def sweep(count, steps, position, palette, closed=True):
    """Varre um perfil ao longo de uma curva, com uma cor por face."""
    start = len(verts)
    for i in range(count):
        for j in range(steps):
            verts.append(position(i, j * tau / steps))
    for i in range(count if closed else count - 1):
        a = start + i * steps
        b = start + ((i + 1) % count) * steps
        for j in range(steps):
            nxt = (j + 1) % steps
            faces.append((a + j, b + j, b + nxt, a + nxt))
            colors.append(palette(i, j))


def export(name, file):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    attr = mesh.color_attributes.new(name='Color', type='BYTE_COLOR', domain='CORNER')
    for poly, color in zip(mesh.polygons, colors):
        poly.use_smooth = True
        rgba = tuple(k / 255 for k in bytes.fromhex(color)) + (1,)
        for loop in poly.loop_indices:
            attr.data[loop].color_srgb = rgba
    dest = ROOT / file
    dest.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=str(dest), export_format='GLB', export_texcoords=False,
        export_materials='NONE', export_vertex_color='ACTIVE', export_yup=True,
    )


def buoy(low=False):
    reset()
    # Quatro cintas de lona erguem um pouco o perfil da boia.
    sector = 8 if low else 12
    rope_segments = 32 if low else 64
    thickness = .012 if low else .011

    def ring(i, angle):
        t = i * tau / (4 * sector)
        strap = i % sector in (0, 1, sector - 1)
        r = .337 + cos(angle) * (.093 if strap else .091)
        return r * cos(t), -sin(angle) * .088, r * sin(t)

    def stripe(i, j):
        if i % sector in (0, sector - 1):
            return 'f9ecd0'
        return 'b43313' if i % sector in (1, sector - 2) else 'df4b24'

    def rope(i, a):
        t = i * tau / rope_segments
        slack = sin(t * 2) ** 2
        r = .438 + .047 * slack + thickness * cos(a)
        return r * cos(t), -thickness * sin(a), r * sin(t) - .017 * slack

    sweep(4 * sector, 6 if low else 12, ring, stripe)
    sweep(rope_segments, 4 if low else 6, rope, lambda i, j: '9a7751' if i % 4 == 0 else 'cfb487')
    if low:
        export('CorticaLOD', 'labs/shared/assets/lifebuoy-low.glb')
        return
    for k in range(4):
        def tie(i, a, t=k * pi / 2):
            r = .41 + .026 * cos(i * tau / 10) + .009 * cos(a)
            return (
                r * cos(t) - .032 * sin(t) * sin(a),
                -.056 * sin(i * tau / 10),
                r * sin(t) + .032 * cos(t) * sin(a),
            )

        sweep(10, 6, tie, lambda i, j: 'e0d3bb')
    export('Cortica', 'labs/shared/assets/lifebuoy.glb')


buoy()
buoy(low=True)
