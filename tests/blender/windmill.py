"""Blender 4.3.2, three single-material meshes with baked vertex colors."""
import bpy
from math import sin, cos, pi
from mathutils import Vector, Matrix
from pathlib import Path
bpy.ops.wm.read_factory_settings(use_empty=True)
V, F, C = [], [], []
mat = bpy.data.materials.new('Canvas')
mat.use_nodes = True
shader = mat.node_tree.nodes['Principled BSDF']
shader.inputs['Roughness'].default_value = .8
shader.inputs['Metallic'].default_value = 0

wood, oak, brass = '693425', 'a2532a', 'f89a26'
blue, dark, cream, red = '1b8b9d', '173349', 'fff3c3', 'cd3d25'

def face(verts, color):
    F.append(tuple(range(len(V), len(V)+len(verts))))
    V.extend(verts)
    C.append(tuple(int(color[i:i+2],16) / 255 for i in (0,2,4)) + (1,))

def part(name):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(V,[], F)
    mesh.update()
    att = mesh.color_attributes.new(name='paint', type='BYTE_COLOR', domain='CORNER')
    for f in mesh.polygons:
        for i in f.loop_indices:
            att.data[i].color_srgb = C[f.index]
    ob = bpy.data.objects.new(name,mesh)
    bpy.context.scene.collection.objects.link(ob)
    ob.data.materials.append(mat)
    V.clear()
    F.clear()
    C.clear()

def turned(v, axis='Z', angle=0):
    return Matrix.Rotation(angle,3,axis) @ Vector(v)

def box(center, sizes, color, angle=0, axis='Z'):
    pts=[Vector(center)+turned([size * (.5 if i & (1<<k) else -.5) for k,size in enumerate(sizes)],axis,angle) for i in range(8)]
    for f in ((3,1,0,2),(4,5,7,6),(2,6,7,3),(0,1,5,4),(0,4,6,2),(1,3,7,5)):
        face([pts[i] for i in f],color)

def cone(center, h, r0, r1, color, n=18, axis='Z'):
    base, top = [],[]
    for i in range(n):
        a = i*2*pi/n
        for ring,r,z in ((base,r0,-h/2),(top,r1,h/2)):
            pt=(cos(a)*r,sin(a)*r,z)
            ring.append(Vector(center)+turned(pt,'X', pi/2 if axis=='Y' else 0))
    for i in range(n):
        col = color if isinstance(color,str) else color[i%len(color)]
        face((base[i-1],base[i],top[i],top[i-1]),col)
    end=color if isinstance(color,str) else color[0]
    face(base[::-1],end)
    face(top,end)

# Stone tower, terracotta courses, gallery, windows, timber doorway.
cone((0,0,2.15),4.8,1.53,.9, ['fcebbd','ffefc3','f9d8a6'])
cone((0,0,.22),.67,1.58,1.5,'97715a')
for h in (.58,2.84,4.44):
    r=1.58-h*.132
    cone((0,0,h),.13,r,r,wood)
cone((0,0,2.7),.2,1.49,1.55,oak)
for i in range(12):
    a=i*pi/6
    box((1.39*cos(a),1.39*sin(a),3.03),(.08,.08,.53),wood,a)
    box((1.36*cos(a+pi/12),1.36*sin(a+pi/12),3.3),(.09,.78,.08),wood,a+pi/12)
for i in range(4):
    a=i*pi/2
    for y,z,w,h,c in ((1.24,1.95,.55,.85,wood),(1.26,1.95,.43,.71,blue),(1.29,1.95,.06,.8,cream),(1.29,1.94,.5,.06,cream),(1.29,1.5,.68,.09,wood)):
        box((sin(a)*y,-cos(a)*y,z),(w,.21,h),c,a)
for x in (-.27,0,.27):
    box((x,-1.5,.62),(.25,.18,1.23),wood if x==0 else oak)
for z in (.34,.96):
    box((0,-1.61,z),(.84,.04,.06),wood)
box((0,-1.42,1.38),(1.1,.89,.13),red,-.23,'X')
for i in range(6):
    r=1.34-i*.203
    cone((0,0,4.62+i*.21),.29,r,max(.035,r-.29),[red,'b02923','e34b29'])
cone((0,0,5.99),.35,.08,.04,wood)
cone((0,0,6.23),.26,.1,.1,brass,8)
cone((0,-.64,4.05),2,.21,.21,wood,14,'Y')
part('Tower')

# Wind rotor built around its axle; the game drives the local z orientation.
for k in range(4):
    a=k*pi/2
    def blade(u,v,w,du,dv,dw,c):
        box(turned((u,v,w),'Y',a),(du,dv,dw),c,a,'Y')
    blade(0,0,1.53,.105,.1,3.06,wood)
    blade(.29,.03,1.94,.52,.06,2.11,cream)
    blade(.29,.01,2.79,.51,.08,.25,red)
    blade(.29,.01,1.09,.51,.08,.16,blue)
    blade(.56,0,1.94,.042,.09,2.17,oak)
    for j in range(4):
        blade(.29,-.05,.88+j*.714,.65,.04,.048,oak)
cone((0,0,0),.3,.29,.29,wood,14,'Y')
cone((0,-.17,0),.14,.21,.16,brass,12,'Y')
part('Rotor')

# Stitched envelope, basket, cables.
profiles=[(0,.24),(.52,.61),(.92,1.01),(1.47,1.24),(1.84,1.28),(2.3,1.18),(2.76,.89),(3.04,.48),(3.12,.04)]
for j,((z0,r0),(z1,r1)) in enumerate(zip(profiles,profiles[1:])):
    for i in range(36):
        def point(i,r,z):
            a=i*2*pi/36
            r*= .935 if i%3==0 else 1
            return r*cos(a),r*sin(a),z
        color = [red,cream,'ef722e',cream][i//3%4]
        if j==3: color = blue if i//3%2 else brass
        face((point(i,r0,z0),point(i+1,r0,z0),point(i+1,r1,z1),point(i,r1,z1)),color)
cone((0,0,.03),.19,.24,.27,brass,12)
cone((0,0,-.73),.36,.22,.31,oak,8)
cone((0,0,-.57),.07,.31,.32,wood,8)
for i in range(4):
    a=i*pi/2
    box((.26*cos(a),.26*sin(a),-.29),(.032,.032,.65),wood,a)
part('Balloon')
bpy.ops.export_scene.gltf(filepath=str(Path(__file__).resolve().parents[2] / 'labs/claude-bros/assets/valley.glb'),
    export_format='GLB', export_vertex_color='ACTIVE', export_texcoords=False, export_animations=False)
