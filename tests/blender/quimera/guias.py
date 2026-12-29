# eixo da empunhadura original (PCA do cabo) no referencial normalizado do prep
import os;os.path.exists('guias.json') or open('guias.json','w').write('{}')
import bpy,json,numpy as np,math
from mathutils import Matrix,Vector as V
from fontes import FONTES
G={'polar':'Object_15','cavaleiro':'grip_','espartano':'Spear_low'}
out={}
for n,g in G.items():
    q=FONTES[n];bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=f"glb/{q['id']}.glb");sc=bpy.context.scene
    dg=bpy.context.evaluated_depsgraph_get();P=[];A=[]
    for o in sc.objects:
        if o.type!='MESH' or not len(o.data.vertices): continue
        e=o.evaluated_get(dg);M=np.array(e.matrix_world);v=np.array([x.co for x in e.data.vertices]);v=v@M[:3,:3].T+M[:3,3]
        if o.name.startswith(g): A.append(v)
        if not any(o.name.startswith(k) for k in q['drop']): P.append(v)
    P=np.concatenate(P);A=np.concatenate(A);lo,hi=P.min(0),P.max(0);k=q['h']/(hi[2]-lo[2])
    A0=A;A=(A-[(lo[0]+hi[0])/2,(lo[1]+hi[1])/2,lo[2]])*k
    ob=[o for o in sc.objects if o.type=='MESH' and o.name.startswith(g)][0]
    if n=='polar':
        from corpo import ilhas
        o=ob;e=o.evaluated_get(dg);M=np.array(e.matrix_world);v=np.array([x.co for x in e.data.vertices]);v=(v@M[:3,:3].T+M[:3,3]-[(lo[0]+hi[0])/2,(lo[1]+hi[1])/2,lo[2]])*k
        l=ilhas(o);H=np.array([-.385,-.305,.872]);best=[]
        for i in range(l.max()+1):
            q_=v[l==i]
            if len(q_)<8: continue
            c=q_.mean(0);w,u=np.linalg.eigh(np.cov((q_-c).T));L=np.ptp((q_-c)@u[:,-1]);d=np.linalg.norm(np.cross(H-c,u[:,-1]));best.append((L,d,i,len(q_)))
        best.sort(reverse=True);print(best[:5]);A=v[l==[b for b in best if b[1]<.06][0][2]]
    c=A.mean(0);w,u=np.linalg.eigh(np.cov((A-c).T));ax=u[:,-1];ax=ax*np.sign(ax[2])
    out[n]=dict(c=c.tolist(),ax=ax.tolist(),lo=A.min(0).tolist(),hi=A.max(0).tolist());print(n,{k:np.round(v,3).tolist() for k,v in out[n].items()})
json.dump(out,open('guias.json','w'))
