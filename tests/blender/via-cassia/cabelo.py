# Cabelo comprido preso na nuca e barba cheia: cartões de fios que seguem o crânio.
import sys;sys.path.insert(0,'tools')
from base import *
import math,numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
R=np.random.default_rng(11)
bpy.ops.wm.open_mainfile(filepath=W+'/traje.blend'); D=bpy.data.objects; S=bpy.context.scene
B=BVHTree.FromObject(D['Corpo'],bpy.context.evaluated_depsgraph_get()); C0=np.array([0,-.050,1.765])
def surf(d,c=C0):
    d=d/np.linalg.norm(d); h=B.ray_cast(Vector(c+d*.3),Vector(-d),.29); return (np.array(h[0]),np.array(h[1])) if h[0] else (None,None)
V=[];F=[];U=[];C=[]
def card(P,N,w,col,taper=.35,lane=None):
    P=np.asarray(P,float);n=len(P);T=np.gradient(P,axis=0); b=len(V); l=R.integers(0,4) if lane is None else lane; fl=R.random()<.5
    for i in range(n):
        t=i/(n-1); sd=np.cross(T[i],N[i]); sd/=np.linalg.norm(sd)+1e-9; ww=w*(1-(1-taper)*t**1.6)*(.65+.35*min(1,t*5)); nn=N[i]/np.linalg.norm(N[i])
        for s in(-1,0,1): V.append(P[i]+sd*s*ww/2-nn*abs(s)*ww*.16); U.append(((l+(.5+s*.5 if not fl else .5-s*.5)*.96+.02)/4,t)); C.append(col*(.62+.38*min(1,t*3)))
    for i in range(n-1):
        for s in(0,1): F.append((b+i*3+s,b+i*3+s+1,b+i*3+s+4,b+i*3+s+3))
esc=np.array([.040,.024,.015]); gris=np.array([.24,.21,.185])
def cor(g): g=np.clip(g+R.normal(0,.10),0,1); return (np.array([.020,.014,.010])*(1-g)+gris*g)*R.uniform(.75,1.25)
def linha(p):
    x,y,z=abs(p[0]),p[1],p[2]
    if x>.074 and z<1.778 and -.085<y<-.012: return False
    if y<-.115: return z>1.815-.22*max(0,x-.040)
    if y<-.055: return z>np.interp(y,[-.115,-.085,-.055],[1.803,1.772,1.758])
    return z>np.interp(y,[-.055,-.02,.05],[1.765,1.695,1.650])
# mechas: raízes próximas partilham onda, comprimento e rumo; as pontas convergem
def rumo(d,sx):
    topo=np.clip((d[2]-.25)/.45,0,1); nuca=np.clip((d[1]-.15)/.5,0,1)
    a=np.array([sx*.42,.95,.12]); b=np.array([sx*.10,.75,-.85]); c=np.array([sx*.08,.05,-1.]); v=a*topo+(1-topo)*(b*(1-nuca)+c*nuca); return v/np.linalg.norm(v)
def mecha(p,cam,ncar,esp):
    d=(p-C0)/np.linalg.norm(p-C0); topo=np.clip((d[2]-.15)/.5,0,1); fr=np.clip((-d[1]-.1)/.5,0,1)
    sx=np.clip((p[0]-.016)/.035,-1,1)+R.normal(0,.12); 
    L=(.052+.055*topo+.012*fr)*R.uniform(.8,1.2); lay=(.007+.017*topo+.010*fr*topo)*cam*R.uniform(.8,1.15); la=R.uniform(.040,.062); am=R.uniform(.0045,.0085)*(.7+.5*topo); ph=R.uniform(0,6.28); tw=R.normal(0,.35); tom=R.uniform(.8,1.25)
    tem=math.exp(-((p[2]-1.77)/.03)**2)*(abs(p[0])>.055)
    for c in range(ncar):
        q0=p+R.normal(0,esp,3); q0,_=surf(q0-C0)
        if q0 is None or not linha(q0): continue
        m=9; pos=q0.copy(); P=[];N=[]; LL=L*R.uniform(.82,1.08); la2=lay*R.uniform(.55,1.15); cv=(p-q0); fase=ph+R.normal(0,.25)
        for i in range(m):
            t=i/(m-1); dd=pos-C0; dd/=np.linalg.norm(dd); h,_=surf(dd); rr=np.linalg.norm(h-C0) if h is not None else .09; rr=min(rr,.130)
            off=.0008+la2*min(1,(t*3.2)**.8)*(1-.45*max(0,t-.45)/.55); v=rumo(dd,sx); v=v-dd*(v@dd); v/=np.linalg.norm(v)+1e-9; sd=np.cross(dd,v)
            w=2*math.pi*t*LL/la+fase; e=min(1,t*3); P.append(C0+dd*(rr+off+am*.55*math.cos(w)*e)+sd*am*math.sin(w)*e+cv*.7*t); N.append(dd+sd*.55*math.cos(w)*e)
            pos=pos+(v+sd*tw*t)*LL/(m-1)
        g=np.clip(tem*.6+.02+R.normal(0,.05),0,1); card(P,N,R.uniform(.010,.016),(esc*(1-g)+gris*g)*tom*R.uniform(.85,1.15),.40)
esc=np.array([.017,.012,.009])
def semeia(nm,sep,cam,ncar,esp,front=0):
    cs=[];k=0
    while len(cs)<nm and k<20000:
        k+=1; d=R.normal(0,1,3); 
        if R.random()<front: d=np.array([R.normal(0,.6),-abs(R.normal(.75,.25)),R.uniform(.5,1.0)])
        d/=np.linalg.norm(d); p,nn=surf(d)
        if p is None or not linha(p) or any(np.linalg.norm(p-q)<sep for q in cs): continue
        cs.append(p)
    for p in cs: mecha(p,cam,ncar,esp)
    print('mechas',len(cs))
semeia(170,.012,.35,4,.007)
semeia(130,.013,1.0,6,.0055,.3)
semeia(36,.020,1.35,6,.005,.5)
for x in np.linspace(-.062,.062,24):
    for kk in range(2):
        d=np.array([x+R.normal(0,.002),-.105,.0]); z=1.822-.22*max(0,abs(x)-.040)+.004+kk*.008; h=B.ray_cast(Vector((d[0],-.4,z)),Vector((0,1,0)))
        if h[0] is not None: mecha(np.array(h[0]),.75+.35*kk,6,.0035)
def fio(p,nn,dr,L,w,g,m=4,curl=.25):
    P=[p-nn*.002]; d=nn*.75+dr; d/=np.linalg.norm(d); d2=dr/np.linalg.norm(dr); 
    for j in range(1,m): t=j/(m-1); q=d*(1-t)+d2*t+nn*.0; q/=np.linalg.norm(q); P.append(P[-1]+q*L/(m-1)+R.normal(0,.0009,3))
    card(P,[nn+np.array([0,0,.25])]*m,w,cor(g),.35)
n=0;k=0;C1=np.array([0,-.075,1.690])
while n<2500 and k<60000:
    k+=1; d=np.array([R.normal(0,.8),-abs(R.normal(0,.8)),R.normal(-.35,.6)]); d/=np.linalg.norm(d); p,nn=surf(d,C1)
    if p is None: continue
    x,y,z=abs(p[0]),p[1],p[2]
    if z<1.612 or y>-.052 or nn[2]<-.97: continue
    topo=np.interp(x,[0,.028,.045,.060,.072],[1.676,1.682,1.688,1.704,1.765])
    boca=x<.030 and 1.6755<z<1.7
    if z>topo or boca: continue
    if x>.061 and z>1.690: continue
    ch=math.exp(-(x/.03)**2)*(z<1.675); L=.0085+.005*(z<1.68)+.005*ch; L*=R.uniform(.75,1.25); L*=np.clip((topo-z)/.012,.35,1); dr=np.array([p[0]*2.2,-.28+.2*(x>.05),-1.]); fio(p,nn,dr,L,R.uniform(.0035,.0070)*(.55+.45*np.clip((topo-z)/.02,0,1)),.02+.80*ch*(R.random()<.75)+.18*(z<1.68)*(R.random()<.4)); n+=1
print('barba',n,k)
for sx in (-1,1):
    for k in range(620):
        y,z=R.uniform(-.108,-.062),R.uniform(1.683,1.772); y0=np.interp(z,[1.683,1.71,1.74,1.772],[-.112,-.100,-.090,-.084])
        if y<y0+R.normal(0,.002): continue
        h=B.ray_cast(Vector((sx*.3,y,z)),Vector((-sx,0,0)))
        if h[0] is None or abs(h[0].x)<.05: continue
        fio(np.array(h[0]),np.array(h[1]),np.array([0,-.22,-1.]),R.uniform(.008,.013),R.uniform(.0045,.0075),.10)
n=0
for k in range(6000):
    if n>=230: break
    d=np.array([R.uniform(-.55,.55),-1,R.uniform(-.05,.42)]); p,nn=surf(d,C1)
    if p is None: continue
    x,z=abs(p[0]),p[2]
    if x>.030 or not(1.6965-.45*max(0,x-.012)<z<1.7065-.55*max(0,x-.010)) or nn[1]>-.35: continue
    s=math.copysign(1,p[0]) if x>.002 else R.choice([-1,1]); fio(p,nn*.6,np.array([s*(.55+x*18),-.12,-.75]),R.uniform(.009,.014),R.uniform(.004,.0065),.12); n+=1
print('bigode',n)
for sx in(-1,1):   # sobrancelhas, fio a fio
    for i in range(150):
        t=R.uniform(0,1); x=sx*(.0135+.036*t); z=1.7565+.0085*math.sin(min(1,t*1.35)*1.9)-.006*t+R.normal(0,.0014)*(1-.6*t); h=B.ray_cast(Vector((x,-.4,z)),Vector((0,1,0)))
        if h[0] is None: continue
        fio(np.array(h[0]),np.array(h[1])*.55,np.array([sx*(.5+1.2*t),.12*t,.75-1.0*t]),R.uniform(.007,.011),R.uniform(.0025,.004),.05,4)
# couro cabeludo e sombra da barba na cor da pele
ca=D['Corpo'].data.color_attributes['Col']
for v in D['Corpo'].data.vertices:
    p=np.array(v.co)
    if p[2]<1.60: continue
    x,y,z=abs(p[0]),p[1],p[2]
    if linha(p+np.array([0,0,-.004])) and y>-.16: ca.data[v.index].color=(.16,.13,.12,1)
    elif z<np.interp(x,[0,.028,.045,.060,.072],[1.674,1.682,1.690,1.712,1.76]) and z>1.622 and y<-.055 and not(x<.026 and 1.675<z): ca.data[v.index].color=(.52,.46,.44,1)
me=bpy.data.meshes.new('Cabelo'); me.from_pydata([tuple(map(float,v)) for v in V],[],F); u=me.uv_layers.new(name='UVMap'); q=np.empty(len(me.loops),int); me.loops.foreach_get('vertex_index',q); u.data.foreach_set('uv',np.array(U)[q].ravel()); a=me.color_attributes.new('Col','FLOAT_COLOR','POINT'); a.data.foreach_set('color',np.c_[np.array(C),np.ones(len(V))].ravel()); me.polygons.foreach_set('use_smooth',[True]*len(me.polygons))
o=D.new('Cabelo',me); S.collection.objects.link(o); g=o.vertex_groups.new(name='Head'); g.add(range(len(V)),1,'REPLACE')
# atlas de fios
import cv2
H=512; A=np.zeros((H,H)); K=np.full((H,H),.5); 
for l in range(4):
    for i in range([150,110,80,55][l]):
        x0=l*128+R.normal(64,24+3*l); x0=np.clip(x0,l*128+6,l*128+122); L=R.uniform(.55,1.)*H; am=R.normal(0,5); ph=R.uniform(0,6); b=R.uniform(.45,1.25); pr=None
        y0=int(abs(R.normal(0,22)))
        for y in range(y0,int(L),4):
            t=y/H; x=x0+am*math.sin(t*3+ph)+(x0-l*128-64)*(.12*math.sin(t*3.1)); x=np.clip(x,l*128+3,l*128+125)
            if pr is not None:
                w=1.35*(1-.75*t); cv2.line(A,(int(pr[0]*16),int(pr[1]*16)),(int(x*16),y*16),1.0 if w>1 else max(.35,w),1,cv2.LINE_AA,4); cv2.line(K,(int(pr[0]*16),int(pr[1]*16)),(int(x*16),y*16),b,2,cv2.LINE_AA,4)
            pr=(x,y)
A=np.clip(cv2.GaussianBlur(A,(0,0),.55)*1.5,0,1); K=cv2.GaussianBlur(K,(0,0),.5)
import os; os.makedirs(W+'/out',exist_ok=True)
im=np.dstack([K,K,K,A]); im[...,:3]=np.clip(im[...,:3],0,1); cv2.imwrite(W+'/out/fios.png',(im*255).astype('uint8'))
m=bpy.data.materials.new('cabelo2'); m.use_nodes=True; N=m.node_tree.nodes; Lk=m.node_tree.links; b=N['Principled BSDF']; t=N.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(W+'/out/fios.png'); vc=N.new('ShaderNodeAttribute'); vc.attribute_name='Col'; mx=N.new('ShaderNodeVectorMath'); mx.operation='MULTIPLY'; Lk.new(t.outputs[0],mx.inputs[0]); Lk.new(vc.outputs['Color'],mx.inputs[1]); mv=N.new('ShaderNodeVectorMath'); mv.operation='SCALE'; mv.inputs['Scale'].default_value=1.7; Lk.new(mx.outputs[0],mv.inputs[0]); Lk.new(mv.outputs[0],b.inputs['Base Color']); Lk.new(t.outputs[1],b.inputs['Alpha']); b.inputs['Roughness'].default_value=.5; me.materials.append(m)
fl=N.new('ShaderNodeUVMap'); mp=N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(1,-1,1); mp.inputs['Location'].default_value=(0,1,0); Lk.new(fl.outputs[0],mp.inputs[0]); Lk.new(mp.outputs[0],t.inputs[0])
# pele: textura para conferir
sk=bpy.data.materials.new('pele2'); sk.use_nodes=True; N=sk.node_tree.nodes; t=N.new('ShaderNodeTexImage'); t.image=bpy.data.images.load(W+'/packs/data/skins/onlytheghosts_old_eurasian_male/old_eurasian_male_diffuse.png'); sk.node_tree.links.new(t.outputs[0],N['Principled BSDF'].inputs[0]); N['Principled BSDF'].inputs['Roughness'].default_value=.55; bd=D['Corpo'].data; bd.materials.clear(); bd.materials.append(sk)
bpy.ops.wm.save_as_mainfile(filepath=W+'/cabelo.blend')
