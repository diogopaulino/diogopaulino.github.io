"""Forro dos estojos. Gerar offline com blender -b -t 2 -P tools/weave-tray.py"""
from math import cos, sin, pi
from pathlib import Path

import bpy

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 8
scene.cycles.max_bounces = 2
scene.cycles.use_denoising = False
scene.render.resolution_x = 1024
scene.render.resolution_y = 256
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'JPEG'
scene.render.image_settings.quality = 93
scene.view_settings.view_transform = 'Standard'
scene.world = bpy.data.worlds.new('Luz difusa')
scene.world.color = (0.55, 0.55, 0.55)


def material(name, rgb, roughness, metal=0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    principled = mat.node_tree.nodes.get('Principled BSDF')
    principled.inputs['Base Color'].default_value = (*rgb, 1)
    principled.inputs['Roughness'].default_value = roughness
    principled.inputs['Metallic'].default_value = metal
    return mat


velvet = material('Veludo', (0.009, .087, .061), .97)
thread = material('Fio dourado', (.78, .46, .16), .46, .63)
silk = material('Seda', (.032, .15, .113), .7)
bpy.ops.mesh.primitive_plane_add(size=8)
bpy.context.object.data.materials.append(velvet)
# As fibras do tecido são menores que os pespontos bordados.
nodes = velvet.node_tree.nodes
link = velvet.node_tree.links.new
noise = nodes.new('ShaderNodeTexNoise')
noise.inputs['Scale'].default_value = 530
noise.inputs['Detail'].default_value = 2
ramp = nodes.new('ShaderNodeValToRGB')
ramp.color_ramp.elements[0].color = (.004, .024, .018, 1)
ramp.color_ramp.elements[1].color = (.018, .128, .082, 1)
link(noise.outputs['Fac'], ramp.inputs['Fac'])
link(ramp.outputs[0], nodes['Principled BSDF'].inputs['Base Color'])


def stitch(points, mat=thread, width=.012, z=.012, loop=True):
    path = bpy.data.curves.new('Ponto', type='CURVE')
    path.dimensions = '3D'
    path.bevel_depth = width
    path.bevel_resolution = 2
    spline = path.splines.new('POLY')
    spline.points.add(len(points) - 1)
    for p, (x, y) in zip(spline.points, points):
        p.co = (x, y, z, 1)
    spline.use_cyclic_u = loop
    path.materials.append(mat)
    scene.collection.objects.link(bpy.data.objects.new('Bordado', path))


for x, y, thick in [(3.87, .87, .018), (3.81, .81, .007)]:
    stitch([(-x, -y), (x, -y), (x, y), (-x, y)], width=thick)
for i in range(-7, 8):
    x = i * .5
    stitch([(x - .25, 0), (x, .8), (x + .25, 0), (x, -.8)], silk, .006, .005)

for cx in [-2.55, 0, 2.55]:
    for radius in [.63, .58, .12]:
        stitch([(cx + radius * cos(i*pi/64), radius * sin(i*pi/64)) for i in range(128)])
    for i in range(8):
        angle = i * pi/4
        points = []
        for j in range(48):
            t = j*pi/24
            # Pétalas em forma de gota, com as pontas viradas para fora.
            x, y = .33 + .21*cos(t), .08*sin(t)*(1-.5*cos(t))
            points.append((cx + x*cos(angle) - y*sin(angle), x*sin(angle) + y*cos(angle)))
        stitch(points, width=.018, z=.02)
for x in [-3.5, -1.275, 1.275, 3.5]:
    stitch([(x-.22, 0), (x, -.45), (x+.22, 0), (x, .45)])
    stitch([(x-.13, 0), (x, -.24), (x+.13, 0), (x, .24)], width=.023)

bpy.ops.object.light_add(type='AREA', location=(0, -2, 5))
bpy.context.object.data.energy = 60
bpy.context.object.data.size = 6
bpy.ops.object.camera_add(location=(0, 0, 9))
scene.camera = bpy.context.object
scene.camera.data.type = 'ORTHO'
scene.camera.data.ortho_scale = 8
scene.render.filepath = str(Path(__file__).resolve().parents[1] / 'assets' / 'velvet.jpg')
bpy.ops.render.render(write_still=True)
