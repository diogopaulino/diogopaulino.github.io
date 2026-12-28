"""Assa a luz da sala e exporta para o navegador.

Saídas em out/: sala.glb (Draco, sem texturas), luz.exr (irradiância/π por texel, UV1), mesa_luz.exr (ambiente sobre o
tampo, sem sol nem lustre), mesa_sol.exr (sol direto no tampo), mesa_lustre.exr, pano.exr (equirretangular a 22 cm do tampo)
e materiais.json. Malhas densas levam a luz por vértice; as grandes e lisas, no atlas.
"""
import bpy, sys, os, json, math, time
W=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,W)
import room
OUT=W+'/out/'; os.makedirs(OUT,exist_ok=True)
SPP=int(os.environ.get('SPP','160')); SIZE=int(os.environ.get('SIZE','2048'))
VERT=3000
room.build(); room.lights(); mesa=room.table()
# a TV multiplica a cor por um atributo de vértice que não sobrevive à junção das malhas
for me in bpy.data.materials:
    for n in list(me.node_tree.nodes) if me.node_tree else []:
        if n.type=='ATTRIBUTE': me.node_tree.nodes.remove(n)
        elif n.type=='MIX' and n.blend_type=='MULTIPLY':
            src=next(i.links[0].from_socket for i in n.inputs if i.links and i.links[0].from_node.type=='TEX_IMAGE')
            for l in list(n.outputs[2].links): me.node_tree.links.new(src,l.to_socket)
s=bpy.context.scene; vl=bpy.context.view_layer
s.render.engine='CYCLES'; s.cycles.samples=SPP; s.cycles.max_bounces=8; s.cycles.use_denoising=False; s.cycles.sample_clamp_indirect=6

def only(*obs):
    vl.update()
    for o in vl.objects:
        if o: o.select_set(False)
    for o in obs: o.select_set(True)
    vl.objects.active=obs[0]

def solid():
    """Aplica modificadores, transformações e hierarquia: cada malha vira um objeto solto em coordenadas do mundo."""
    dg=bpy.context.evaluated_depsgraph_get(); new=[]
    for o in [o for o in bpy.data.objects if o.type=='MESH']:
        me=bpy.data.meshes.new_from_object(o.evaluated_get(dg),preserve_all_data_layers=False,depsgraph=dg); me.transform(o.matrix_world)
        if o.matrix_world.determinant()<0: me.flip_normals()
        if 'UVMap' not in me.uv_layers and me.uv_layers: me.uv_layers[0].name='UVMap'
        new.append((o.name.split('.')[0],me,o.visible_diffuse))
    for o in [o for o in bpy.data.objects if o.type in ('MESH','EMPTY')]: bpy.data.objects.remove(o)
    r=[]
    for n,me,vd in new:
        o=bpy.data.objects.new(n,me); room.link(o); r.append(o)
        if not vd: o.visible_diffuse=False; o.visible_shadow=False
    return r

def split(o):
    only(o); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.separate(type='MATERIAL'); bpy.ops.object.mode_set(mode='OBJECT')
    return list(bpy.context.selected_objects)

obs=[q for o in solid() for q in (split(o) if o.name.startswith('wall_clock') else [o])]; G=dict(fora=[],mesa=[],vidro=[],lustre=[],vert=[],atlas=[])
for o in obs:
    m=o.material_slots[0].material.name if o.material_slots else ''; t=sum(len(p.vertices)-2 for p in o.data.polygons)
    k='fora' if m=='quintal' else 'mesa' if o.name.startswith(('mesa_tampo','mesa_borda')) else 'vidro' if m in ('vidro','guarana','wall_clock_glass') else 'lustre' if 'ceiling_lamp' in o.name else 'vert' if t>VERT or m.startswith(('ficha','algodao','cobogo')) or 'potted' in o.name else 'atlas'
    G[k].append(o)
def refine(o,size=.07):
    """Aresta longa só tem luz nas pontas, que costumam estar na sombra do encaixe: parte até `size` metros."""
    import bmesh
    b=bmesh.new(); b.from_mesh(o.data)
    for _ in range(4):
        e=[e for e in b.edges if e.calc_length()>size]
        if not e: break
        bmesh.ops.subdivide_edges(b,edges=e,cuts=1,use_grid_fill=True)
    b.to_mesh(o.data); b.free()
for o in G['vert']:
    if o.material_slots[0].material.name in ('modern_wooden_cabinet','side_table_tall_01','wooden_stool_01','mid_century_lounge_chair'): refine(o)
def join(n):
    l=G[n]
    for o in l:
        for u in list(o.data.uv_layers):
            if u.name!='UVMap': o.data.uv_layers.remove(u)
        for c in list(o.data.color_attributes): o.data.color_attributes.remove(c)
    only(*l); bpy.ops.object.join(); o=vl.objects.active; o.name=n; o.data.name=n; return o
atlas,vert,lustre,vidro,fora=[join(n) for n in ('atlas','vert','lustre','vidro','fora')]
top=[o for o in G['mesa'] if o.name.startswith('mesa_tampo')][0]
print('TRI',{o.name:sum(len(p.vertices)-2 for p in o.data.polygons) for o in (atlas,vert,lustre,vidro)},flush=True)

# UV1 do atlas: ilhas proporcionais à área real
only(atlas); atlas.data.uv_layers.new(name='Luz'); atlas.data.uv_layers.active=atlas.data.uv_layers['Luz']
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(66),island_margin=0,area_weight=0,correct_aspect=True,scale_to_bounds=False)
bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
# parede e teto têm luz lisa; móvel pequeno precisa de mais texel por metro
DENSE=dict(parede=.8,teto=.45,piso=1.,Television_01=2.4,vintage_day_bed=1.3,wall_clock=2.4,barro=2,lata=2,inox=2,torneira=2,football=2,pinho=1.5,painted_wooden_chair_01=1.6)
uvl=atlas.data.uv_layers['Luz'].data
for p in atlas.data.polygons:
    k=DENSE.get(atlas.material_slots[p.material_index].material.name,1.)
    for l in p.loop_indices: uvl[l].uv=uvl[l].uv*k
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(margin=4/SIZE,margin_method='FRACTION',rotate=True)
bpy.ops.object.mode_set(mode='OBJECT')

def target(objs,im):
    for o in objs:
        for sl in o.material_slots:
            nt=sl.material.node_tree; n=nt.nodes.get('_alvo') or nt.nodes.new('ShaderNodeTexImage'); n.name='_alvo'; n.image=im
            for q in nt.nodes: q.select=False
            n.select=True; nt.nodes.active=n
def image(n,w,h): return bpy.data.images.new(n,w,h,float_buffer=True,is_data=True)
def save(im,n): im.filepath_raw=OUT+n+'.exr'; im.file_format='OPEN_EXR'; im.save()
def bake(o,direct,indirect,im=None):
    t=time.time(); only(o); f={x for x,q in (('DIRECT',direct),('INDIRECT',indirect)) if q}
    bpy.ops.object.bake(type='DIFFUSE',pass_filter=f,margin=6,use_clear=True,target='IMAGE_TEXTURES' if im else 'VERTEX_COLORS'); print('BAKE',o.name,f,round(time.time()-t),flush=True)

# o passe difuso do Cycles devolve zero onde há metal: o bake inteiro usa metal 0
for me in bpy.data.materials:
    b=me.node_tree and next((n for n in me.node_tree.nodes if n.type=='BSDF_PRINCIPLED'),None)
    if b:
        i=b.inputs['Metallic']
        for q in list(i.links): b['metal_de']=q.from_node.name; b['metal_saida']=q.from_socket.name; me.node_tree.links.remove(q)
        b['metal']=i.default_value; i.default_value=0

L={o.name:o for o in bpy.data.objects if o.type=='LIGHT'}
def lit(*n):
    for k,o in L.items(): o.hide_render=k not in n
    vl.update()

# tampo com UV plano: u segue x e v segue y
ml=top.data; uv=ml.uv_layers['UVMap']
for p in ml.polygons:
    for li in p.loop_indices:
        c=ml.vertices[ml.loops[li].vertex_index].co; uv.data[li].uv=((c.x+.915)/1.83,(c.y+.6)/1.2) if p.normal.z>.9 else (0,0)
def bake_top(n,w,h,d,i):
    im=image(n,w,h); target([top],im); bake(top,d,i,im); save(im,n); return im
PARTE=os.environ.get('PARTE','tudo')
if PARTE=='tudo':
  lit('sol'); bake_top('mesa_sol',768,512,True,False)
  lit('globo'); bake_top('mesa_lustre',384,256,True,False)
  lit('janela','cob'); bake_top('mesa_ceu',384,256,True,False)
  lit(*L); bake_top('mesa_rebate',384,256,False,True)
lit(*L)

im=image('luz',SIZE,SIZE); target([atlas],im); bake(atlas,True,True,im); save(im,'luz')
for o in (vert,lustre):
    c=o.data.color_attributes.new('Luz','FLOAT_COLOR','CORNER'); o.data.color_attributes.active_color=c; bake(o,True,True)

# cortina: o lado de fora assa primeiro; depois vira para a sala e soma 45% do que atravessa o pano
import numpy as np
me=vert.data; k=[i for i,q in enumerate(vert.material_slots) if q.material.name=='algodao'][0]; cloth=[p for p in me.polygons if p.material_index==k]
def read():
    a=np.empty(len(me.loops)*4,'f'); me.color_attributes['Luz'].data.foreach_get('color',a); return a.reshape(-1,4)
fora_=read(); vi=np.empty(len(me.loops),'i'); me.loops.foreach_get('vertex_index',vi)
ls=np.array([l for p in cloth for l in p.loop_indices]); n=len(me.vertices); cnt=np.maximum(np.bincount(vi[ls],minlength=n),1)
passa=np.stack([np.bincount(vi[ls],fora_[ls,i],n)/cnt for i in range(3)],1)
import bmesh
b=bmesh.new(); b.from_mesh(me); bmesh.ops.reverse_faces(b,faces=[f for f in b.faces if f.material_index==k]); b.to_mesh(me); b.free()
me.color_attributes.active_color=me.color_attributes['Luz']; bake(vert,True,True)
dentro=read(); me.loops.foreach_get('vertex_index',vi); ls=np.array([l for p in me.polygons if p.material_index==k for l in p.loop_indices])
dentro[ls,:3]+=.45*passa[vi[ls]]; me.color_attributes['Luz'].data.foreach_set('color',dentro.ravel())

for me in bpy.data.materials:
    b=me.node_tree and next((n for n in me.node_tree.nodes if n.type=='BSDF_PRINCIPLED'),None)
    if b and 'metal' in b:
        b.inputs['Metallic'].default_value=b['metal']
        if 'metal_de' in b: me.node_tree.links.new(me.node_tree.nodes[b['metal_de']].outputs[b['metal_saida']],b.inputs['Metallic'])
if PARTE!='tudo': bpy.ops.wm.save_as_mainfile(filepath=W+'/assada.blend'); sys.exit()

# panorama para reflexos
s.cycles.use_denoising=True; s.cycles.samples=SPP*2
cd=bpy.data.cameras.new('pano'); cd.type='PANO'; cd.panorama_type='EQUIRECTANGULAR'; c=room.link(bpy.data.objects.new('pano',cd)); c.location=(0,0,room.TOP+.22); c.rotation_euler=(math.pi/2,0,0); s.camera=c
s.render.resolution_x,s.render.resolution_y=1024,512; s.render.image_settings.file_format='OPEN_EXR'; s.render.filepath=OUT+'pano.exr'; bpy.ops.render.render(write_still=True)
bpy.ops.wm.save_as_mainfile(filepath=W+'/assada.blend')
