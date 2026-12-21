"""Dino de Bolso. Projeção ortográfica 1000 × 1000, alinhada ao LCD e aos botões.
Execute a partir da raiz do projeto. Veja tests/blender/README.md.
"""
import bpy
import math
import os
from math import sin, cos, pi, radians, copysign
from pathlib import Path
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = int(os.getenv('SAMPLES', '48'))
scene.cycles.use_denoising = False
scene.cycles.max_bounces = 5
scene.render.resolution_x = scene.render.resolution_y = int(os.getenv('SIZE', '1280'))
scene.render.resolution_percentage = 100
scene.render.film_transparent = True
scene.render.image_settings.file_format = 'WEBP'
scene.render.image_settings.color_mode = 'RGBA'
scene.render.image_settings.quality = 90
scene.view_settings.view_transform = 'Khronos PBR Neutral'
scene.view_settings.exposure = -.6
scene.world = bpy.data.worlds.new('Estúdio')
scene.world.use_nodes = True
scene.world.node_tree.nodes['Background'].inputs['Strength'].default_value = .45
scene.world.node_tree.nodes['Background'].inputs['Color'].default_value = (.68,.74,.88,1)
bpy.ops.object.camera_add(location=(0,0,30))
camera = scene.camera = bpy.context.object
camera.data.type = 'ORTHO'
camera.data.ortho_scale = 10

def light(x, y, z, size, h, watts, color):
    bpy.ops.object.light_add(type='AREA', location=(x,y,z))
    o = bpy.context.object
    o.rotation_euler = (Vector((0,-.5,.7))-o.location).to_track_quat('-Z','Y').to_euler()
    o.data.energy = watts
    o.data.shape = 'RECTANGLE'
    o.data.size = size
    o.data.size_y = h
    o.data.color = color

light(-6,6,10,4.8,4,1370,(1,.94,.84))
light(7,3,6,1.7,5,560,(.78,.90,1))
light(-8,-2,3,1,6,350,(.99,.88,.73))
light(.5,8,3,7,1,380,(.92,.95,1))

def rgb(hexcode):
    return [((int(hexcode[i:i+2],16)/255+.055)/1.055)**2.4 for i in (0,2,4)]+[1]

def material(name, color, rough=.31, metal=0, grain=.0, coat=.23):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    tree=m.node_tree
    shader=tree.nodes.get('Principled BSDF')
    v=shader.inputs
    v['Base Color'].default_value=rgb(color)
    v['Roughness'].default_value=rough
    v['Metallic'].default_value=metal
    v['Coat Weight'].default_value=coat
    v['Coat Roughness'].default_value=.19
    if grain:
        noise=tree.nodes.new('ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value=123
        noise.inputs['Detail'].default_value=2.4
        uv=tree.nodes.new('ShaderNodeTexCoord')
        tree.links.new(uv.outputs['Object'],noise.inputs['Vector'])
        bump=tree.nodes.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value=grain
        bump.inputs['Distance'].default_value=.006
        tree.links.new(noise.outputs['Fac'],bump.inputs['Height'])
        tree.links.new(bump.outputs['Normal'],v['Normal'])
        tree.links.new(bump.outputs['Normal'],v['Coat Normal'])
    return m

plastic=material('ABS','ffbf05',.28,grain=.25)
lower=material('ABS da base','ec9200',.38,grain=.22)
lip=material('Junção','653700',.44)
navy=material('Índigo','233278',.26,grain=.18)
blue=material('Cobalto','344daa',.23,grain=.15)
edge=material('Anel de acabamento','ffedbe',.31)
shadow=material('Cavidade','190e1c',.6,coat=0)
gasket=material('Vedação','313540',.48,coat=0)
panel=material('Cristal líquido','a4ae8a',.52,grain=.13,coat=.03)
chrome=material('Aço','d2d5d9',.19,1,.08)
steel=material('Parafusos','92949a',.32,.9,.12)
red=material('Teclas','e62a20',.29,grain=.25)
ruby=material('Base das teclas','9b1213',.48)
dot=material('Serigrafia','ffefe3',.42)
common, front, rear, keys = [], [], [], []
parts=common

# As medidas da caixa estão em centésimos de unidade. O eixo Y cresce
# para baixo como no SVG, com a câmera olhando para a origem a partir de +Z.
def xyz(x,y,z):
    return ((x-500)/100,(500-y)/100,z/100)

def paint(o,m):
    parts.append(o)
    o.data.materials.append(m)
    for poly in o.data.polygons:
        poly.use_smooth=True
    return o

def mesh(name, verts, faces, m):
    data=bpy.data.meshes.new(name)
    data.from_pydata(verts,[],faces)
    data.update()
    obj=bpy.data.objects.new(name,data)
    scene.collection.objects.link(obj)
    return paint(obj,m)

def ring(x,y,z,r,tube,m,rot=(0,0,0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=r/100,minor_radius=tube/100,
        major_segments=112,minor_segments=16,location=xyz(x,y,z),rotation=rot)
    return paint(bpy.context.object,m)

def sphere(x,y,z,r,m):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=28,ring_count=16,radius=r/100,location=xyz(x,y,z))
    return paint(bpy.context.object,m)

def cable(points,r,m):
    path=bpy.data.curves.new('Fio','CURVE')
    path.dimensions='3D'
    path.bevel_depth=r/100
    path.bevel_resolution=4
    s=path.splines.new('POLY')
    s.points.add(len(points)-1)
    for p, v in zip(s.points,points):
        p.co=(*xyz(*v),1)
    o=bpy.data.objects.new('Fio',path)
    scene.collection.objects.link(o)
    parts.append(o)
    path.materials.append(m)
    return o

def block(x,y,z,w,h,d,r,m,angle=0):
    bpy.ops.mesh.primitive_cube_add(size=1,location=xyz(x,y,z),rotation=(0,0,radians(angle)))
    o=bpy.context.object
    o.scale=(w/100,h/100,d/100)
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    bevel=o.modifiers.new('Bordas arredondadas','BEVEL')
    bevel.width=r/100
    bevel.segments=6
    o.modifiers.new('Normais','WEIGHTED_NORMAL')
    return paint(o,m)

def power(v,exp):
    return copysign(abs(v)**exp,v)

# Cada perfil percorre o contorno externo e retorna ao centro, ou ao
# fundo do rebaixo. Expoente 2 dá um círculo; valores altos formam o aro.
def loft(name,x,y,profile,m,taper=0,segments=128,cap=True):
    vertices=[]
    faces=[]
    for j,row in enumerate(profile):
        w,h,z,n,*offset=row
        for i in range(segments):
            t=2*pi*i/segments
            dy=power(sin(t),2/n)
            dx=power(cos(t),2/n)
            vertices.append(xyz(x+w*dx*(1-taper*dy),y-h*dy+(offset[0] if offset else 0),z))
            if j:
                a=(j-1)*segments+i
                b=(j-1)*segments+(i+1)%segments
                faces.append((a,b,b+segments,a+segments))
    end=len(vertices)-segments
    if cap:
        faces.append(tuple(range(end,end+segments)))
    return mesh(name,vertices,faces,m)

def disc(x,y,z,r,m,depth=3):
    return loft('Disco',x,y,[(r,r,z-depth,2),(r,r,z-1,2),(r-.6,r-.6,z,2),(r-2,r-2,z,2)],m,segments=48)

# Carcaça em duas metades, junta escura e ressalto polido do molde.
loft('Base',500,563,[(359,315,4,2.2),(406,342,10,2.25),(445,370,28,2.3),
    (460,384,61,2.35),(462,386,81,2.35),(461,385,88,2.35)],lower,.075)
loft('Junta',500,563,[(461,385,87,2.35),(461,385,95,2.35)],lip,.075)
loft('Tampa',500,563,[(459,383,92,2.35),(465,387,97,2.35),(466,388,105,2.35),
    (464,386,119,2.35),(459,382,133,2.35),(450,375,146,2.33),
    (434,364,159,2.31),(411,347,168,2.29),(389,330,172,2.28),
    (352,305,174,2.25),(290,250,174,2.22),(200,159,174,2.22)],plastic,.075)

# Ilhó, corrente de esferas e uma argola com duas voltas de aço.
loft('Ilhó',500,177,[(67,96,50,2.4),(70,96,112,2.4),(67,92,139,2.4),
    (63,83,160,2.4),(50,68,170,2.4),(42,59,172,2.4)],navy)
disc(500,138,175,33,shadow)
ring(500,138,175,32,4,blue)
ring(500,138,177,26,3,chrome)
chain_start=len(common)
ring(509,96,193,46,6,chrome,(0,radians(51),radians(-11)))
ring(838,145,18,108,8,chrome)
ring(834,144,33,106,8,chrome,(.025,0,.0))
ring(736,115,49,25,5,chrome,(radians(57),0,radians(36)))
points=[]
for i in range(11):
    t=i/10
    v=(525+206*t,63-47*sin(t*pi)+52*t,219-156*t)
    points.append(v)
    sphere(*v,11,chrome)
cable(points,3,steel)

parts=front
# Moldura arredondada com chanfro claro, parede escura e painel rebaixado.
def rim(name,profile,m):
    return loft(name,500,520,[(w,h,z,9.0) for w,h,z in profile],m,segments=192,cap=name=='LCD')

rim('Encaixe',[(347,207,152),(348,208,174),(346,206,177)],lip)
rim('Aro externo',[(345,205,174),(341,201,183),(335,195,186)],edge)
rim('Visor',[(337,197,180),(335,195,187),(331,191,191),(323,183,192),
    (315,175,191),(312,172,188),(309,169,180)],navy)
rim('Vedação',[(311,171,179),(308,168,182),(306,166,181),(303,163,178)],gasket)
rim('LCD',[(304,164,177),(303,163,179),(298,158,179)],panel)

for x in (326,500,674):
    loft('Alvéolo',x,819,[(66,64,163,2),(64,62,174,2),(60,58,177,2),
        (56,54,177,2),(53,51,175,2)],plastic)
    disc(x,819,178,53,lip)
    disc(x,819,179,50,shadow)
for x in (101,899):
    loft('Alvéolo',x,523,[(55,83,144,2.6),(54,82,170,2.6),
        (48,77,175,2.6),(43,71,174,2.6)],plastic)
    loft('Rebaixo',x,523,[(45,73,169,2.6),(44,72,176,2.6),(42,70,177,2.6)],lip)
    loft('Sombra',x,523,[(41,69,175,2.6),(40,68,178,2.6)],shadow)
for x in range(5):
    disc(500+(x-2)*16,905,174,4.4,lip)
    disc(500+(x-2)*16,905,175,3.2,shadow)

parts=keys
for x in (326,500,674):
    disc(x,819,191,46,ruby,15)
    loft('Tecla',x,819,[(46,46,188,2),(46,46,198,2),(44,44,205,2),
        (40,40,209,2),(34,34,211,2),(23,23,212,2),(8,8,212.5,2)],red)
for x,d in ((101,-1),(899,1)):
    loft('Tecla lateral',x,523,[(36,64,178,2.6),(36,64,193,2.6),
        (34,62,201,2.6),(29,56,206,2.6),(22,46,208,2.6),(12,33,209,2.6)],red)
    cable([(x-d*8,501,210),(x+d*9,523,210),(x-d*8,545,210)],4,dot)
    for dx,dy in ((-8,-22),(9,0),(-8,22)):
        sphere(x+dx*d,523+dy,210,4,dot)

parts=rear
def screw(x,y):
    disc(x,y,175,25,lip)
    disc(x,y,176,22,shadow)
    disc(x,y,180,19,steel)
    ring(x,y,181,17,1.3,chrome)
    for a in (23,113):
        block(x,y,182,25,6,3,1,shadow,a)
for pos in ((500,270),(162,510),(838,510),(500,854)):
    screw(*pos)
for j in range(-3,4):
    for i in range(-4,5):
        if i*i+j*j<16:
            x,y=500+i*21,393+j*21
            disc(x,y,175,6.8,lip)
            disc(x,y,176,5.3,shadow)
loft('Fenda',500,646,[(246,146,173,7),(246,146,176,7)],lip)
loft('Compartimento',500,646,[(241,141,176,7),(239,139,179,7),
     (235,135,181,7),(226,126,181,7)],plastic)
for y in (715,729,743):
    block(500,y,182,150,7,7,3,plastic)
screw(500,540)
for ob in rear[-6:]:
    ob.location.z += .08
disc(741,390,176,21,lip)
disc(741,390,177,18,shadow)
disc(741,390,179,10,gasket)

folder=Path(os.getenv('OUT','labs/tamagotchi/assets'))
folder.mkdir(parents=True,exist_ok=True)
palette={'amarelo':('ffcc02','e88c00','884800'),'menta':('38dcc5','1caa9e','0c524e'),'lilas':('bc98ff','9051c5','562389')}
def turn_chain():
    # A argola troca de lado no verso. A fonte de luz permanece no estúdio.
    from mathutils import Matrix
    for obj in common[chain_start:]:
        obj.matrix_world=Matrix.Diagonal((-1,1,1,1)) @ obj.matrix_world

turned=False
for which in os.getenv('PARTS','amarelo,teclas,verso-amarelo,menta,verso-menta,lilas,verso-lilas').split(','):
    for ob in common+front+keys+rear:
        ob.hide_render=True
    if which=='teclas':
        shown=keys
    else:
        back=which.startswith('verso-')
        if back != turned:
            turn_chain()
            turned=back
        for m,tint in zip((plastic,lower,lip),palette[which.split('-')[-1]]):
            m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=rgb(tint)
        shown=common+(rear if back else front)
    for ob in shown:
        ob.hide_render=False
    scene.render.filepath=str((folder/(which+'.webp')).resolve())
    bpy.ops.render.render(write_still=True)
