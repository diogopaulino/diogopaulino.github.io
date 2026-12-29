import bpy,sys,os,math
import numpy as np
from mathutils import Matrix,Vector as V
from fontes import FONTES
def carregar(nome):
    q=FONTES[nome];bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=f"glb/{q['id']}.glb")
    sc=bpy.context.scene
    for o in list(sc.objects):
        if o.type=='MESH' and (len(o.data.vertices)==0 or any(o.name.startswith(k) for k in q['drop'])): bpy.data.objects.remove(o)
    for a in sc.objects:
        if a.animation_data: a.animation_data_clear()
    if q.get('rest'):
        for a in bpy.data.armatures: a.pose_position='REST'
    dg=bpy.context.evaluated_depsgraph_get();out=[]
    for o in [o for o in sc.objects if o.type=='MESH']:
        e=o.evaluated_get(dg);me=bpy.data.meshes.new_from_object(e,preserve_all_data_layers=True,depsgraph=dg);me.transform(e.matrix_world)
        if e.matrix_world.determinant()<0: me.flip_normals()
        n=bpy.data.objects.new(o.name,me);out.append((n,[g.name for g in o.vertex_groups]))
    for o in list(sc.objects): bpy.data.objects.remove(o)
    for n,_ in out:
        sc.collection.objects.link(n)
        if n.data.uv_layers: n.data.uv_layers[0].name='UV0'
        while len(n.data.uv_layers)>1: n.data.uv_layers.remove(n.data.uv_layers[-1])
        for ca in list(n.data.color_attributes): n.data.color_attributes.remove(ca)
    P=np.concatenate([np.array([v.co for v in n.data.vertices]) for n,_ in out if not any(n.name.startswith(k) for k in q.get('sem_medida',[]))])
    lo,hi=P.min(0),P.max(0);k=q['h']/(hi[2]-lo[2])
    M=Matrix.Rotation(math.radians(q.get('rz',0)),4,'Z')@Matrix.Scale(k,4)@Matrix.Translation(V((-(lo[0]+hi[0])/2,-(lo[1]+hi[1])/2,-lo[2])))
    for n,_ in out: n.data.transform(M)
    return [n for n,_ in out]
def cena(view_scale=2.0,res=900):
    sc=bpy.context.scene;w=bpy.data.worlds.new('w');sc.world=w;w.use_nodes=True;w.node_tree.nodes['Background'].inputs[0].default_value=(.6,.62,.65,1)
    cam=bpy.data.cameras.new('c');co=bpy.data.objects.new('c',cam);sc.collection.objects.link(co);sc.camera=co;cam.type='ORTHO';cam.ortho_scale=view_scale
    s=bpy.data.lights.new('l','SUN');s.energy=3;s.angle=.3;l=bpy.data.objects.new('l',s);sc.collection.objects.link(l);l.rotation_euler=(math.radians(50),0,math.radians(-30))
    sc.render.engine='CYCLES';sc.cycles.samples=4;sc.cycles.use_denoising=True;sc.cycles.max_bounces=2;sc.render.resolution_x=sc.render.resolution_y=res;sc.view_settings.view_transform='Standard'
    return co
def foto(co,path,yaw,cz=.95):
    r=math.radians(yaw);d=V((math.sin(r),-math.cos(r),0));co.location=V((0,0,cz))+d*6;co.rotation_euler=(-d).to_track_quat('-Z','Y').to_euler();bpy.context.scene.render.filepath=os.path.abspath(path);bpy.ops.render.render(write_still=True)
if __name__=='__main__':
    for n in sys.argv[1:]:
        obs=carregar(n);bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(f'prep/{n}.blend'),compress=False)
        co=cena()
        foto(co,f'prep/{n}_f.png',0);foto(co,f'prep/{n}_s.png',90);print('ok',n,len(obs))
