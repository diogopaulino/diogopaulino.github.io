# Corpo de Aulo: malha MakeHuman, rosto próprio, pose de descanso com os braços baixos.
import sys;sys.path.insert(0,'tools')
from base import *
import math,glob
from mathutils import Matrix,Vector,Quaternion
bpy.ops.wm.read_factory_settings(use_empty=True)
H,T=mpfb()
d=T.get_default_macro_info_dict()
d.update(gender=1.0,age=.60,muscle=.86,weight=.56,proportions=.72,height=.60);d['race']={'asian':0.,'caucasian':.86,'african':.14}
o=H.create_human(mask_helpers=False,detailed_helpers=True,extra_vertex_groups=True,feet_on_ground=True,scale=.1,macro_detail_dict=d)
D=W+'/mpfb/data/targets/'
def t(p,w): T.load_target(o,D+p+'.target.gz',weight=w)
# rosto etrusco: nariz longo e adunco, rosto estreito, maçãs altas, olhos fundos
for p,w in {'head/head-square':.45,'head/head-rectangular':.2,'head/head-age-incr':.12,'head/head-fat-decr':.35,'nose/nose-scale-vert-incr':.15,'nose/nose-width2-decr':.15,'nose/nose-hump-incr':.2,'nose/nose-point-up':.1,
 'chin/chin-prominent-incr':.35,'chin/chin-width-incr':.4,'chin/chin-height-incr':.15,'chin/chin-jaw-drop-decr':.1,'chin/chin-cleft-incr':.2}.items(): t(p,w)
import os
for side in 'lr':
    for p,w in {f'cheek/{side}-cheek-bones-incr':.55,f'cheek/{side}-cheek-inner-decr':.35,f'eyes/{side}-eye-scale-decr':.10}.items():
        if os.path.exists(D+p+'.target.gz'): t(p,w)
T.bake_targets(o)
rig=H.add_builtin_rig(o,'cmu_mb')
P=W+'/packs/data/'
sub=[]
for f,k in((P+'eyes/high-poly/high-poly.mhclo','Eyes'),(P+'eyebrows/mindfront_eyebrows_07/','Eyebrows'),(P+'eyelashes/eyelashes02/','Eyelashes')):
    if f.endswith('/'): f=glob.glob(f+'*.mhclo')[0]
    c=H.add_mhclo_asset(f,o,asset_type=k,subdiv_levels=0,material_type='MAKESKIN'); c.name=k; sub.append(c)
# pose de descanso
bpy.context.view_layer.objects.active=rig; bpy.ops.object.mode_set(mode='POSE')
def turn(b,ax,deg):
    pb=rig.pose.bones[b]; bpy.context.view_layer.update()
    m=pb.matrix.copy(); h=m.to_translation()
    pb.matrix=Matrix.Translation(h)@Matrix.Rotation(math.radians(deg),4,Vector(ax))@Matrix.Translation(-h)@m
    bpy.context.view_layer.update()
def aim(b,v):
    pb=rig.pose.bones[b]; bpy.context.view_layer.update(); m=pb.matrix.copy(); h=pb.head.copy()
    q=(pb.tail-pb.head).rotation_difference(Vector(v)); pb.matrix=Matrix.Translation(h)@q.to_matrix().to_4x4()@Matrix.Translation(-h)@m
    bpy.context.view_layer.update()
for S,s in(('Left',1),('Right',-1)):
    aim(S+'Arm',(s*.34,.0,-.94)); aim(S+'ForeArm',(s*.22,-.22,-.95)); aim(S+'Hand',(s*.10,-.2,-.97))
    aim(S+'UpLeg',(s*.06,0,-1)); 
    q=S+'FingerBase'; turn(q,(0,1,0),s*22); turn(S+'HandFinger1',(0,1,0),s*30)
bpy.ops.object.mode_set(mode='OBJECT')
print({b.name:[tuple(round(x,3) for x in b.head),tuple(round(x,3) for x in b.tail)] for b in rig.pose.bones if b.name in('LeftArm','LeftForeArm','LeftHand','Head','Hips','LeftUpLeg','LeftLeg','LeftFoot','LeftToeBase','Neck')})
for ob in [o]+sub:
    ob.data=ob.data.copy() if ob.data.users>1 else ob.data
    bpy.context.view_layer.objects.active=ob
    if ob.data.shape_keys: bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.ops.object.shape_key_remove(all=True,apply_mix=True)
    for m in list(ob.modifiers):
        print(ob.name,m.type,m.name)
        if m.type=='ARMATURE': 
            with bpy.context.temp_override(object=ob,active_object=ob): bpy.ops.object.modifier_apply(modifier=m.name)
        elif m.type=='SUBSURF' or m.type=='MASK': ob.modifiers.remove(m)
bpy.context.view_layer.objects.active=rig; bpy.ops.object.mode_set(mode='POSE'); bpy.ops.pose.armature_apply(selected=False); bpy.ops.object.mode_set(mode='OBJECT')
o.name='Corpo'; rig.name='Rig'
print(o.dimensions,[len(x.data.vertices) for x in [o]+sub],[x.vertex_groups[:3] and x.vertex_groups[0].name for x in sub])
bpy.ops.wm.save_as_mainfile(filepath=W+'/corpo.blend')
