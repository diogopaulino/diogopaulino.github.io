"""Fichas da tela inicial. Recrie com blender -b -t 2 -P tools/chips.py."""
import bpy
from math import sin, cos, pi
from mathutils import Vector
from pathlib import Path

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 12
scene.cycles.max_bounces = 3
scene.cycles.use_denoising = False
scene.render.resolution_x = 400
scene.render.resolution_y = 260
scene.render.resolution_percentage = 100
scene.render.film_transparent = True
scene.render.image_settings.file_format = 'WEBP'
scene.render.image_settings.color_mode = 'RGBA'
scene.render.image_settings.quality = 93
scene.world = bpy.data.worlds.new('Ambiente')
scene.world.color = (.3, .32, .38)


def material(name, rgb, metallic=0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = mat.node_tree.nodes['Principled BSDF']
    shader.inputs['Base Color'].default_value = (*rgb, 1)
    shader.inputs['Roughness'].default_value = .34
    shader.inputs['Metallic'].default_value = metallic
    return mat


red = material('Rubi', (.55, .012, .022))
blue = material('Cobalto', (.014, .086, .4))
green = material('Jade', (.005, .18, .14))
ivory = material('Marfim', (.94, .87, .75))
gold = material('Gravação', (.95, .52, .13), .76)

# Perfil torneado, com pastilhas de marfim embutidas no aro.
profile = [(.96, -.095), (1, -.066), (1, .066), (.96, .095), (.72, .095),
           (.713, .085), (.686, .085), (.68, .095), (.58, .095), (.55, .08)]
count = 96
vertices, faces, indices = [], [], []
for j, (r, z) in enumerate(profile):
    for i in range(count):
        t = 2*pi*i/count
        vertices.append((r*cos(t), r*sin(t), z))
        if j:
            a = (j-1)*count + i
            b = (j-1)*count + (i+1) % count
            faces.append((a, b, b+count, a+count))
            indices.append(2 if j in [5, 6, 7] else 1 if j <= 4 and i % 12 < 4 else 0)
faces.extend([tuple(reversed(range(count))), tuple(range(len(vertices)-count, len(vertices)))])
indices.extend([0, 0])
# Estrela em relevo no centro da ficha.
star = len(vertices)
for i in range(10):
    t = pi*i/5 + pi/2
    r = .44 if i % 2 == 0 else .21
    vertices.append((r*cos(t), r*sin(t), .082))
faces.append(tuple(range(star, star+10)))
indices.append(2)
for x, y, height, enamel in [(-1.04, .73, 9, red), (1.05, .73, 6, blue), (-.14, -1.05, 3, green)]:
    mesh = bpy.data.meshes.new('Cerâmica')
    mesh.from_pydata(vertices, [], faces)
    for mat in [enamel, ivory, gold]:
        mesh.materials.append(mat)
    for face, index in zip(mesh.polygons, indices):
        face.material_index = index
    for i in range(height):
        chip = bpy.data.objects.new('Ficha', mesh)
        scene.collection.objects.link(chip)
        chip.location = (x + .022*sin(i*2.5), y, i*.193)
        chip.rotation_euler.z = .18*sin(i*.9) + x

target = Vector((0, .3, .74))
for location, power, size in [((-2, -3, 7), 590, 5), ((3, 3, 4), 375, 3)]:
    bpy.ops.object.light_add(type='AREA', location=location)
    light = bpy.context.object
    light.data.energy = power
    light.data.size = size
    light.rotation_euler = (target - light.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.camera_add(location=(2, -10, 5.6))
scene.camera = bpy.context.object
scene.camera.rotation_euler = (target - scene.camera.location).to_track_quat('-Z','Y').to_euler()
scene.camera.data.type = 'ORTHO'
scene.camera.data.ortho_scale = 5.8
scene.render.filepath = str(Path(__file__).resolve().parents[1] / 'chips.webp')
bpy.ops.render.render(write_still=True)
