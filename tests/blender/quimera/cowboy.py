import bpy,os,math,json,numpy as np
from mathutils import Matrix as M,Vector as V,Quaternion as Q
from corpo import frame,UP,FO,UL,FL,Z
from fontes import FONTES
q=FONTES['cowboy'];bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=f"glb/{q['id']}.glb")
sc=bpy.context.scene
for o in list(sc.objects):
    if o.name.startswith('Icosphere'): bpy.data.objects.remove(o)
arm=[o for o in sc.objects if o.type=='ARMATURE'][0];ob=[o for o in sc.objects if o.type=='MESH'][0]
arm.animation_data_clear()
for b in arm.pose.bones: b.rotation_mode='QUATERNION'
B={b.name.split(':')[-1].rsplit('_',1)[0]:b for b in arm.pose.bones}
up=lambda:bpy.context.view_layer.update()
hd=lambda n:arm.matrix_world@B[n].head
def gira(n,r):
    up();w=arm.matrix_world;h=hd(n);b=B[n];b.matrix=w.inverted()@M.Translation(h)@r.to_matrix().to_4x4()@M.Translation(-h)@w@b.matrix;up()
def mira(a,b,d): gira(a,(hd(b)-hd(a)).rotation_difference(V(d)))
up()
for s,U,F in(('Right',UP,FO),('Left',UL,FL)):
    lado=-1 if s=='Right' else 1
    f0=(hd(s+'HandMiddle1')-hd(s+'Hand')).normalized();T=V((0,-1,0))   # polegar para a frente na pose em T
    q0=B[s+'Hand'].matrix.to_quaternion()
    mira(s+'Arm',s+'ForeArm',U);mira(s+'ForeArm',s+'Hand',F)
    # orientação final da mão: calcula o giro total que o osso da mão deve ter em relação à pose em T
    A=frame(T,f0)
    alvo=frame(Z,V(FO)) if lado<0 else frame(V((0,-1,.25)),V(FL))
    tot=(alvo@A.transposed()).to_quaternion()
    w=arm.matrix_world.to_quaternion()
    atual=(w@B[s+'Hand'].matrix.to_quaternion())@(w@q0).inverted()
    dif=tot@atual.inverted()
    if dif.w<0: dif.negate()
    gira(s+'ForeArm',Q().slerp(dif,.5));gira(s+'Hand',(tot@((w@B[s+'Hand'].matrix.to_quaternion())@(w@q0).inverted()).inverted()))
    f=V(FO).normalized() if lado<0 else V(FL).normalized();u=Z if lado<0 else V((0,-1,.25))
    n=u.cross(f)*(-1 if lado>0 else 1);n.normalize();ax=f.cross(n)
    ang=(62,88,62) if lado<0 else (22,28,18)
    for d in('Index','Middle','Ring','Pinky'):
        for i,a in enumerate(ang):
            k=f'{s}Hand{d}{i+1}'
            if k in B: gira(k,Q(ax,math.radians(a)))
    for i,a in enumerate((48,55,45) if lado<0 else (8,8,8)):
        k=f'{s}HandThumb{i+1}'
        if k in B: gira(k,Q(ax,math.radians(a)))
    if lado<0: G=hd('RightHandMiddle1')+f*.1+n*.13   # unidades da fonte (≈ 0,266 m cada)
dg=bpy.context.evaluated_depsgraph_get();e=ob.evaluated_get(dg);me=bpy.data.meshes.new_from_object(e,preserve_all_data_layers=True,depsgraph=dg);me.transform(e.matrix_world)
P=np.array([v.co for v in me.vertices]);lo,hi=P.min(0),P.max(0);k=q['h']/(hi[2]-lo[2]);c=P[P[:,2]<lo[2]+(hi[2]-lo[2])*.5];cx=(c[:,0].min()+c[:,0].max())/2;cy=-.0+(lo[1]*0)
T=M.Scale(k,4)@M.Translation(V((-cx,-.09/k*0-(c[:,1].mean()),-lo[2])));me.transform(T);G=T@G
for o in list(sc.objects): bpy.data.objects.remove(o)
o=bpy.data.objects.new('cowboy',me);sc.collection.objects.link(o);me.uv_layers[0].name='UV0'
bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath('prep/cowboy_pose.blend'));json.dump(list(G),open('prep/cowboy_G.json','w'));print('ok',G,k)
