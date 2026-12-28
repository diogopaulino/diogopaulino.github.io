"""Lê assada.blend e out/*.exr e grava os assets do lab: sala.glb (Draco), texturas webp em dois tamanhos e sala.json."""
import bpy, os, sys, json, math
import numpy as np
os.environ['OPENCV_IO_ENABLE_OPENEXR']='1'
import cv2
from PIL import Image
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from oidn import clean
W=os.path.dirname(os.path.abspath(__file__)); OUT=W+'/out/'; DST=sys.argv[-1].rstrip('/')+'/'
os.makedirs(DST+'g',exist_ok=True); os.makedirs(DST+'p',exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=W+'/assada.blend')
info=dict(luz={},materiais={})

def exr(n):
    i=bpy.data.images.load(OUT+n+'.exr'); w,h=i.size; a=np.empty(w*h*4,np.float32); i.pixels.foreach_get(a); bpy.data.images.remove(i)
    return a.reshape(h,w,4)[::-1,:,:3].copy()
def soft(a,k=2.2):
    """Tira o grão do Monte Carlo sem borrar recorte de sombra: bilateral no domínio log."""
    l=np.log(a+.004); return np.exp(cv2.bilateralFilter(l,7,.35,k))-.004
def cube(a,mx,path,q=88,size=None):
    """8 bits com curva cúbica: v = (L / max)^(1/3)."""
    if size: a=cv2.resize(a,size,interpolation=cv2.INTER_AREA)
    v=np.clip(a/mx,0,1)**(1/3); Image.fromarray((v*255+.5).astype('uint8')).save(path,quality=q,method=6)

l=clean(exr('luz')); mx=float(min(12,np.percentile(l,99.9))); info['luz']['sala']=mx; cube(l,mx,DST+'g/luz.webp',86); cube(l,mx,DST+'p/luz.webp',84,(1024,1024))
amb=exr('mesa_ceu')+exr('mesa_rebate'); amb=cv2.GaussianBlur(cv2.medianBlur(amb,5),(0,0),4); lus=cv2.GaussianBlur(exr('mesa_lustre'),(0,0),4); sol=exr('mesa_sol')
mx=float(amb.max()); info['luz']['mesa']=mx; cube(amb,mx,DST+'g/mesa-luz.webp',92)
info['luz']['lustreCentro']=[float(x) for x in lus[lus.shape[0]//2-4:lus.shape[0]//2+4,lus.shape[1]//2-4:lus.shape[1]//2+4].mean((0,1))]; info['luz']['lustreCanto']=[float(x) for x in lus[8:20,8:20].mean((0,1))]
info['luz']['sol']=[float(x) for x in np.percentile(sol.reshape(-1,3),99,axis=0)]
m=cv2.GaussianBlur(np.clip(sol[...,0]/info['luz']['sol'][0],0,1),(0,0),1.2); Image.fromarray((m*255).astype('uint8')).save(DST+'g/sol.webp',quality=90,method=6)
p=exr('pano'); mx=40.; k=math.log2(1+mx*16); info['luz']['pano']=mx
v=np.log2(1+np.clip(p,0,mx)*16)/k; Image.fromarray((v*255+.5).astype('uint8')).save(DST+'g/pano.webp',quality=93,method=6)

done={}
def tex(path,name,g,small,q=80,rgba=False):
    im=Image.open(path); im=im.convert('RGBA' if rgba else 'RGB')
    for d,s in (('g',g),('p',small)):
        t=im.copy(); t.thumbnail((s,s),Image.LANCZOS); t.save(DST+f'{d}/{name}.webp',quality=q,method=6)
    return name
def packed(nor,rough,chan,name,g,small,k=1.):
    """Normal em RG e rugosidade em B, num arquivo só."""
    n=np.asarray(Image.open(nor).convert('RGB').resize((g*1,g*1),Image.LANCZOS)).copy() if nor else np.full((g,g,3),(128,128,255),'uint8')
    r=np.asarray(Image.open(rough).convert('RGB').resize((g,g),Image.LANCZOS))[...,chan] if rough else np.full((g,g),128,'uint8')
    n[...,2]=r; im=Image.fromarray(n)
    for d,s in (('g',g),('p',small)): im.resize((s,s),Image.LANCZOS).save(DST+f'{d}/{name}.webp',quality=96 if rough and chan==0 else 88,method=6,use_sharp_yuv=True)
    return name

def src(nd): return bpy.path.abspath(nd.image.filepath)
for me in bpy.data.materials:
    if not me.users or not me.node_tree: continue
    b=next((n for n in me.node_tree.nodes if n.type=='BSDF_PRINCIPLED'),None)
    if not b: continue
    name=me.name.lower().replace('.','-').replace(' ','-'); e=dict(cor=[round(x,4) for x in b.inputs['Base Color'].default_value[:3]],rug=round(b.inputs['Roughness'].default_value,3),metal=round(b.inputs['Metallic'].default_value,3))
    if 'pbr' in me:
        t=me['pbr']; big=1024 if t in ('diagonal_parquet',) else 512
        if t not in done: done[t]=(tex(W+f'/ph/tex/{t}_diff.jpg',t,big,big//2),packed(W+f'/ph/tex/{t}_nor.jpg',W+f'/ph/tex/{t}_rough.jpg',0,t+'-n',big,big//2))
        e.update(mapa=done[t][0],relevo=done[t][1],escala=me['escala'],cor=[round(x,4) for x in me.get('tint',(1,1,1))])
    else:
        im=[n for n in me.node_tree.nodes if n.type=='TEX_IMAGE' and n.name!='_alvo' and n.image]
        def linked(sock,depth=0):
            if not sock.is_linked or depth>5: return None
            n=sock.links[0].from_node
            if n.type=='TEX_IMAGE': return n
            for s in n.inputs:
                r=linked(s,depth+1)
                if r: return r
        c=linked(b.inputs['Base Color']); n=linked(b.inputs['Normal']); r=linked(b.inputs['Roughness']); mt=linked(b.inputs['Metallic']); al=linked(b.inputs['Alpha'])
        if me.name=='quintal': c=im[0]
        if c:
            big=1024 if any(k in me.name for k in ('quintal','day_bed','Television','lounge','croche')) else 512
            alpha=bool(al) and Image.open(src(c)).mode in ('RGBA','LA','P')
            e['mapa']=tex(src(c),'m-'+name,big,big//2,80,alpha); e['cor']=[1,1,1]
            if alpha: e['recorte']=1
        if n or r: e['relevo']=packed(src(n) if n else None,src(r) if r else None,1,'m-'+name+'-n',512,256)
        if mt: e['metal']=round(float((np.asarray(Image.open(src(mt)).convert('RGB').resize((64,64)))[...,2]/255).mean()),2)
    if 'emissivo' in me: e['emissivo']=1
    info['materiais'][me.name]=e

used=set()
for o in [o for o in bpy.data.objects]:
    if o.type!='MESH' or o.name.startswith('mesa'): bpy.data.objects.remove(o)
for o in bpy.data.objects:
    for s in o.material_slots: used.add(s.material.name)
info['materiais']={k:v for k,v in info['materiais'].items() if k in used}
mxv={}
for o in bpy.data.objects:
    c=o.data.color_attributes.get('Luz')
    if not c: continue
    a=np.empty(len(c.data)*4,'f'); c.data.foreach_get('color',a); a=a.reshape(-1,4)
    # média por vértice e orientação: o grão cai e a quina continua marcada
    me=o.data; n=len(me.loops); vi=np.empty(n,'i'); me.loops.foreach_get('vertex_index',vi); no=np.empty(n*3,'f'); me.corner_normals.foreach_get('vector',no)
    key=np.concatenate([vi[:,None],np.round(no.reshape(-1,3)*3).astype('i')],1); _,g=np.unique(key,axis=0,return_inverse=True); g=g.ravel(); k=g.max()+1
    acc=np.stack([np.bincount(g,a[:,i],k) for i in range(3)],1)/np.bincount(g,minlength=k)[:,None]
    if o.name=='vert':
        # crochê: os pontos encostados no móvel ficam sem luz e viram furo preto; recebem a luz mediana da peça
        mi=np.empty(len(me.polygons),'i'); me.polygons.foreach_get('material_index',mi); tot=np.empty(len(me.polygons),'i'); me.polygons.foreach_get('loop_total',tot)
        q=[i for i,x in enumerate(o.material_slots) if x.material.name=='croche'][0]; u=np.unique(g[np.repeat(mi,tot)==q]); y=acc[u].mean(1); med=np.median(acc[u][y>.12],0); acc[u]=np.maximum(acc[u],med)
    m=float(np.percentile(acc,99.7)); info['luz'][o.name]=m; v=np.clip(acc/m,0,1)**(1/3)
    me.color_attributes.remove(c); c=me.color_attributes.new('Luz','FLOAT_COLOR','CORNER'); f=np.ones((n,4),'f'); f[:,:3]=v[g]; c.data.foreach_set('color',f.ravel()); me.color_attributes.active_color=c; me.color_attributes.render_color_index=0
for m in list(bpy.data.materials):
    if m.node_tree:
        nt=m.node_tree; nt.nodes.clear(); b=nt.nodes.new('ShaderNodeBsdfPrincipled'); q=nt.nodes.new('ShaderNodeOutputMaterial'); nt.links.new(b.outputs[0],q.inputs[0])
bpy.ops.export_scene.gltf(filepath=DST+'sala.glb',export_format='GLB',export_yup=True,export_normals=True,export_texcoords=True,export_materials='EXPORT',export_vertex_color='ACTIVE',export_all_vertex_colors=False,export_active_vertex_color_when_no_material=True,export_draco_mesh_compression_enable=True,export_draco_mesh_compression_level=7,export_draco_position_quantization=14,export_draco_normal_quantization=8,export_draco_texcoord_quantization=13,export_draco_color_quantization=10,export_animations=False,export_cameras=False,export_lights=False)
json.dump(info,open(DST+'sala.json','w'),ensure_ascii=False,separators=(',',':'))
print(json.dumps(info['luz'],indent=1)); print(len(used),'materiais')
