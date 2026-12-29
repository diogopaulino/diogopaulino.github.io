# Clipes da CMU no esqueleto do Aulo, oclusão por vértice e GLB.
import sys;sys.path.insert(0,'tools')
from base import *
import math,numpy as np,json
from mathutils import Vector,Matrix,Quaternion
from mathutils.bvhtree import BVHTree
import bvh
bpy.ops.wm.open_mainfile(filepath=W+'/cabelo.blend'); D=bpy.data.objects; D.remove(D['Eyebrows'],do_unlink=True); S=bpy.context.scene; rig=D['Rig']; S.render.fps=30
ZU=np.array([[1,0,0],[0,0,-1],[0,1,0]],float)
bones={b.name:b for b in rig.data.bones}; HB={n:np.array(b.head_local) for n,b in bones.items()}; RB={n:np.array(b.matrix_local.to_3x3()) for n,b in bones.items()}
CH=dict(LeftArm='LeftForeArm',LeftForeArm='LeftHand',RightArm='RightForeArm',RightForeArm='RightHand',LeftUpLeg='LeftLeg',LeftLeg='LeftFoot',RightUpLeg='RightLeg',RightLeg='RightFoot')
ORD=[b.name for b in rig.data.bones if not b.name.startswith(('M_','S_')) and b.name not in('Elmo','Rudis','Alforje')]
def swing(a,b): return np.array(Vector(a).rotation_difference(Vector(b)).to_matrix())
def clip(f,t0,L,nome,blend=8,fps=30,abre=7,inplace=True):
    n,par,off,G,P,dt=bvh.load(W+'/bvh/'+f+'.bvh'); ix={x:i for i,x in enumerate(n)}; st=max(1,round(1/fps/dt)); G=G[:,::st];P=P[:,::st]; N=G.shape[1]
    G=np.einsum('ab,jnbc,dc->jnad',ZU,G,ZU); root=P[0]@ZU.T; off=off@ZU.T
    leg=sum(np.linalg.norm(off[ix[k]]) for k in('LeftLeg','LeftFoot')); my=np.linalg.norm(HB['LeftLeg']-HB['LeftUpLeg'])+np.linalg.norm(HB['LeftFoot']-HB['LeftLeg']); root=root*my/leg
    A={}
    for b in ORD: A[b]=np.eye(3)
    for b,c in CH.items(): A[b]=swing(HB[c]-HB[b],off[ix[c]])
    for s_ in('Left','Right'): 
        A[s_+'Hand']=A[s_+'ForeArm']
        for q in(s_+'FingerBase',s_+'HandFinger1',s_[0]+'Thumb'): A[q]=A[s_+'ForeArm']
    if L is None:   # melhor laço: par de quadros mais parecido
        F=np.concatenate([G[ix[k]].reshape(N,-1) for k in('LeftUpLeg','RightUpLeg','LeftLeg','RightLeg','LeftArm','RightArm','Spine')],1); V=np.gradient(F,axis=0)*4; F=np.c_[F,V]; best=(9e9,)
        for a in range(t0,N-20-blend):
            for l in range(20,min(48,N-a-blend)):
                e=np.linalg.norm(F[a]-F[a+l]); best=min(best,(e,a,l))
        e,t0,L=best
    vel=(root[t0+L]-root[t0])*np.array([1,1,0]); sp=np.linalg.norm(vel)/(L/fps)
    ang=math.atan2(vel[0],-vel[1]) if inplace else math.atan2(*(lambda v:(v[0],-v[1]))(np.mean(G[ix['Hips'],t0:t0+L]@np.array([0,-1.,0]),axis=0)))
    c,s=math.cos(-ang),math.sin(-ang); Rz=np.array([[c,-s,0],[s,c,0],[0,0,1]])
    Gc=np.einsum('ab,jnbc->jnac',Rz,G); r=(root-root[t0])@Rz.T; lin=(r[t0+L]-r[t0])*np.array([1,1,0]); idx=np.arange(t0,t0+L)
    Qs={};rr=np.zeros((L,3))
    for k,i in enumerate(idx): rr[k]=r[i]-lin*k/L
    def q(b,i):
        src=b if b in ix else None
        if src is None: 
            p=bones[b].parent.name
            while p not in ix: p=bones[p].parent.name
            src=p
        return Matrix((Gc[ix[src],i]@A[b]@RB[b]).tolist()).to_quaternion()
    for b in ORD:
        Qs[b]=[q(b,i) for i in idx]
        for k in range(blend):   # fim do laço funde com os quadros anteriores ao começo
            w=(k+1)/(blend+1); i=t0-blend+k
            if i>=0: Qs[b][L-blend+k]=Qs[b][L-blend+k].slerp(q(b,i),w)
        for s_,g in(('Left',-1),('Right',1)):
            if b.startswith(s_) and any(b.endswith(x) for x in('Arm','ForeArm','Hand','FingerBase','HandFinger1')) or b==s_[0]+'Thumb':
                e=Quaternion((0,1,0),g*math.radians(abre)); Qs[b]=[e@x for x in Qs[b]]
    for k in range(blend):
        w=(k+1)/(blend+1); i=t0-blend+k
        if i>=0: rr[L-blend+k]=rr[L-blend+k]*(1-w)+(r[i]+lin*(1-(L-blend+k)/L)*0-lin*(k-blend)/L*1-lin*0)*w if inplace else rr[L-blend+k]*(1-w)+(r[i])*w
    rr[:,:2]-=rr[:,:2].mean(0)*0
    act=bpy.data.actions.new(nome); rig.animation_data_create(); rig.animation_data.action=act
    minz=[];fr=[]
    for k in range(L+1):
        kk=k%L; R_={b:np.array(Qs[b][kk].to_matrix()) for b in ORD}; pos={}
        for b in ORD:
            p=bones[b].parent
            pos[b]=np.zeros(3) if p is None else pos[p.name]+R_[p.name]@RB[p.name].T@(HB[b]-HB[p.name])
        lo=9
        for s_ in('Left','Right'):
            for bb,o_ in((s_+'Foot',(0,.05,-.076)),(s_+'ToeBase',(0,0,-.017)),(s_+'ToeBase',(0,-.055,-.015))): lo=min(lo,(pos[bb]+R_[bb]@RB[bb].T@np.array(o_))[2])
        minz.append(lo);fr.append((R_,pos))
    m=np.array(minz)
    if nome!='trote':
        base=-m
    else: base=np.maximum(-m,-(m.min()+0)-.0); base=-m.min()+ (rr[np.arange(L+1)%L,2]-rr[:,2].min())*.95
    for k in range(L+1):
        R_,pos=fr[k]; kk=k%L; h=np.array([rr[kk,0],rr[kk,1] if not inplace else rr[kk,1],base[k]])
        for b in ORD:
            pb=rig.pose.bones[b]; pb.rotation_mode='QUATERNION'; p=bones[b].parent
            if p is None: loc=RB[b].T@(h-HB[b]); q_=RB[b].T@R_[b]
            else: q_=(RB[p.name].T@RB[b]).T@(R_[p.name].T@R_[b])
            qq=Matrix(q_.tolist()).to_quaternion()
            if k and qq.dot(last[b])<0: qq=-qq
            if k==0 and b==ORD[0]: last={}
            last[b]=qq; pb.rotation_quaternion=qq; pb.keyframe_insert('rotation_quaternion',frame=k)
            if p is None: pb.location=loc; pb.keyframe_insert('location',frame=k)
    tr=rig.animation_data.nla_tracks.new(); tr.name=nome; tr.strips.new(nome,0,act).name=nome; rig.animation_data.action=None
    print(nome,f,'início',t0,'quadros',L,'m/s',round(sp,3)); return dict(vel=round(sp,4),dur=L/fps)
info={}
info['passo']=clip('35_01',10,None,'passo')
info['calmo']=clip('07_04',10,None,'calmo')
info['trote']=clip('16_35',9,None,'trote',blend=6)
info['parado']=clip('40_10',400,240,'parado',blend=20,inplace=False)
json.dump(info,open(W+'/out/clipes.json','w'))
for pb in rig.pose.bones: pb.matrix_basis.identity()
bpy.context.view_layer.update()
# junta por material
grp=dict(pele=['Corpo'],olhos=['Eyes'],cilios=['Eyelashes'],cabelo=['Cabelo'],tunica=['Tunica'],manto=['Manto'])
used=set(sum(grp.values(),[]))
for o in D:
    if o.type=='MESH' and o.name not in used: grp.setdefault(o.data.materials[0].name,[]).append(o.name)
# oclusão: 40 raios por vértice contra o traje inteiro (sem cabelo)
VV=[];FF=[];b=0
for o in D:
    if o.type!='MESH' or o.name in('Cabelo','Eyelashes','Eyebrows','Eyes'): continue
    VV+=[v.co.copy() for v in o.data.vertices]; FF+=[[b+i for i in p.vertices] for p in o.data.polygons]; b+=len(o.data.vertices)
T=BVHTree.FromPolygons(VV,FF); R=np.random.default_rng(3); g=(1+5**.5)/2; K=24; U=[Vector((math.cos(2*math.pi*i/g)*math.sqrt(1-(1-(2*i+1)/(2*K))**2),math.sin(2*math.pi*i/g)*math.sqrt(1-(1-(2*i+1)/(2*K))**2),1-(2*i+1)/(2*K))) for i in range(K)]
for o in list(D):
    if o.type!='MESH' or o.name in('Cabelo','Eyelashes','Eyebrows','Eyes'): continue
    a=o.data.color_attributes['Col']; c=np.empty(len(a.data)*4,'f'); a.data.foreach_get('color',c); c=c.reshape(-1,4); far=.16
    for v in o.data.vertices:
        q=Vector((0,0,1)).rotation_difference(v.normal); w=t=0
        for u in U:
            d=q@u; h=T.ray_cast(v.co+v.normal*.004,d,far); t+=u.z; w+=u.z*(1 if h[0] is None else (h[3]/far)*.6)
        c[v.index,3]=.12+.88*(w/t)
    a.data.foreach_set('color',c.ravel())
for n,l in grp.items():
    bpy.ops.object.select_all(action='DESELECT'); obs=[D[x] for x in l]
    for o in obs: 
        o.select_set(True)
        if len(o.data.uv_layers)>1:
            pass
        o.data.uv_layers[0].name='UVMap'
    bpy.context.view_layer.objects.active=obs[0]
    if len(obs)>1: bpy.ops.object.join()
    o=bpy.context.view_layer.objects.active; o.name=n; o.data.name=n; m=bpy.data.materials.new('x_'+n); o.data.materials.clear(); o.data.materials.append(m)
    ca=o.data.color_attributes.get('Col')
    if ca is None: ca=o.data.color_attributes.new('Col','FLOAT_COLOR','POINT'); ca.data.foreach_set('color',np.ones(len(ca.data)*4,'f'))
    o.data.color_attributes.active_color=ca; o.data.color_attributes.render_color_index=o.data.color_attributes.active_color_index
    md=o.modifiers.new('A','ARMATURE'); md.object=rig; o.parent=rig; print(n,len(o.data.vertices),sum(len(p.vertices)-2 for p in o.data.polygons))
for x in[x for x in D if x.type not in('MESH','ARMATURE')]: D.remove(x)
bpy.ops.wm.save_as_mainfile(filepath=W+'/final.blend')
bpy.ops.export_scene.gltf(filepath=W+'/out/aulo_bruto.glb',export_format='GLB',export_animations=True,export_animation_mode='NLA_TRACKS',export_force_sampling=True,export_materials='EXPORT',export_vertex_color='ACTIVE',export_all_vertex_colors=False,export_yup=True,export_skins=True,export_def_bones=False,export_optimize_animation_size=True,export_influence_nb=4,export_morph=False,export_tangents=False)
