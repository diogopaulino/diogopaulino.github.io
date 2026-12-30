# Túnica de lã e manto semicircular (lacerna): simulação de tecido sobre o corpo.
import sys;sys.path.insert(0,'tools')
from base import *
import math,numpy as np,bmesh
from mathutils import Matrix,Vector
bpy.ops.wm.open_mainfile(filepath=W+'/corpo.blend')
S=bpy.context.scene; o=bpy.data.objects['Corpo']; rig=bpy.data.objects['Rig']
# só o corpo, sem as guias
bm=bmesh.new(); bm.from_mesh(o.data); L=bm.verts.layers.deform.active; g=o.vertex_groups['body'].index
bmesh.ops.delete(bm,geom=[v for v in bm.verts if g not in v[L]],context='VERTS'); bm.to_mesh(o.data); bm.free()
if not any(m.type=='ARMATURE' for m in o.modifiers):
    m=o.modifiers.new('A','ARMATURE'); m.object=rig
c=o.modifiers.new('C','COLLISION'); cs=o.collision; cs.thickness_outer=.008; cs.thickness_inner=.05; cs.cloth_friction=12
def key(f,ang):
    S.frame_set(f)
    for n,s in(('Left',1),('Right',-1)):
        pb=rig.pose.bones[n+'Arm']; pb.rotation_mode='QUATERNION'; pb.matrix_basis=Matrix(); bpy.context.view_layer.update()
        h=pb.head.copy(); pb.matrix=Matrix.Translation(h)@Matrix.Rotation(-s*math.radians(ang),4,'Y')@Matrix.Translation(-h)@pb.matrix; bpy.context.view_layer.update()
        pb.keyframe_insert('rotation_quaternion',frame=f)
key(1,62);key(22,62);key(62,0);S.frame_set(1)
def cloth(ob,**k):
    m=ob.modifiers.new('Cl','CLOTH'); s=m.settings; q=m.collision_settings
    s.quality=9; s.mass=.32; s.tension_stiffness=22; s.compression_stiffness=22; s.shear_stiffness=6; s.bending_stiffness=.35; s.air_damping=1.5; s.tension_damping=8;s.compression_damping=8
    q.collision_quality=4; q.distance_min=.006; q.use_self_collision=True; q.self_distance_min=.005; q.friction=8
    for a,b in k.items(): setattr(s,a,b)
    return m
def run(n):
    m=[x for x in bpy.data.objects if x.modifiers.get('Cl')]
    for x in m: x.modifiers['Cl'].point_cache.frame_end=n
    for f in range(1,n+1): S.frame_set(f)
def freeze(ob):
    dg=bpy.context.evaluated_depsgraph_get(); me=bpy.data.meshes.new_from_object(ob.evaluated_get(dg)); ob.modifiers.clear(); ob.data=me
    print(ob.name,len(me.vertices),[round(x,2) for x in ob.dimensions],np.isnan(np.array([v.co for v in me.vertices])).any())
# ---- túnica: saco largo, aberto nos lados para os braços ----
hw,top,hem,dy,R=.40,1.62,.535,.17,.10; nu=60
z=np.linspace(hem,top-R,70); prof=[(-dy,a) for a in z]+[(-dy*math.cos(t),top-R+R*math.sin(t)) for t in np.linspace(0,math.pi,24)[1:-1]]+[(dy,a) for a in z[::-1]]
bm=bmesh.new(); uv=bm.loops.layers.uv.new('UVMap'); par={}
G=[[bm.verts.new((-hw+2*hw*i/nu,y,zz)) for (y,zz) in prof] for i in range(nu+1)]
le=np.r_[0,np.cumsum([math.dist(prof[k],prof[k+1]) for k in range(len(prof)-1)])]
def face(v,uu):
    f=bm.faces.new(v)
    for l,q in zip(f.loops,uu): l[uv].uv=q
for i in range(nu):
    for k in range(len(prof)-1):
        x=-hw+2*hw*(i+.5)/nu; y=(prof[k][0]+prof[k+1][0])/2; zz=prof[k][1]
        if zz>top-R*1.05 and (x/.125)**2+((y+.02)/.135)**2<1: continue
        face([G[i][k],G[i+1][k],G[i+1][k+1],G[i][k+1]],[(2*hw*a/nu,le[b]) for a,b in((i,k),(i+1,k),(i+1,k+1),(i,k+1))])
ns=18; nz=len(z); arm=1.27
for i in(0,nu):
    cols=[[G[i][k] for k in range(nz)]]+[[bm.verts.new((G[i][0].co.x*(1+.0*math.sin(math.pi*j/ns)),-dy+2*dy*j/ns,z[k])) if z[k]<arm else None for k in range(nz)] for j in range(1,ns)]+[[G[i][len(prof)-1-k] for k in range(nz)]]
    for j in range(ns):
        for k in range(nz-1):
            if z[k+1]>=arm: break
            q=[cols[j][k],cols[j+1][k],cols[j+1][k+1],cols[j][k+1]]; u=[(1+2*dy*a/ns,z[b]-hem) for a,b in((j,k),(j+1,k),(j+1,k+1),(j,k+1))]
            if i: face(q,u)
            else: face(q[::-1],u[::-1])
bmesh.ops.delete(bm,geom=[v for v in bm.verts if not v.link_faces],context='VERTS'); bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
me=bpy.data.meshes.new('Tunica'); bm.to_mesh(me); bm.free(); tu=bpy.data.objects.new('Tunica',me); S.collection.objects.link(tu)
g=tu.vertex_groups.new(name='cinto')
for v in me.vertices:
    w=math.exp(-((v.co.z-1.175)/.032)**2)
    if w>.03: g.add([v.index],w,'REPLACE')
cloth(tu,vertex_group_shrink='cinto',shrink_min=0.0,shrink_max=.56)
run(105); freeze(tu)
bpy.ops.wm.save_as_mainfile(filepath=W+'/tunica.blend')
