# Atlas de plantas: cada tufo é modelado haste por haste e renderizado de frente (cor, normal, recorte).
import bpy,sys,math,os,numpy as np
from mathutils import Vector
from PIL import Image
W=os.environ['VIA_WORK']
R=np.random.default_rng(7)
class M:
    def __init__(s): s.v=[];s.f=[];s.c=[]
    def add(s,v,f,c):
        b=sum(map(len,s.v)); s.v.append(np.asarray(v,float)); s.f+= [tuple(b+i for i in q) for q in f]; c=np.asarray(c,float); s.c.append(np.tile(c,(len(v),1)) if c.ndim==1 else c)
    def tube(s,P,r,c,n=5):
        P=np.asarray(P,float); r=np.broadcast_to(r,(len(P),)); T=np.gradient(P,axis=0); T/=np.linalg.norm(T,axis=1)[:,None]+1e-9
        a=np.cross(T,[.31,.9,.2]); a/=np.linalg.norm(a,axis=1)[:,None]; b=np.cross(T,a); t=np.arange(n)*2*math.pi/n
        V=(P[:,None]+r[:,None,None]*(a[:,None]*np.cos(t)[None,:,None]+b[:,None]*np.sin(t)[None,:,None])).reshape(-1,3); m=len(P)
        c=np.asarray(c,float); c=np.repeat(c,n,0) if c.ndim==2 else c
        s.add(V,[(i*n+j,i*n+(j+1)%n,(i+1)*n+(j+1)%n,(i+1)*n+j) for i in range(m-1) for j in range(n)],c)
    def blade(s,P,w,side,c,fold=.25):
        P=np.asarray(P,float); k=len(P); u=np.linspace(0,1,k); w=w*np.sin(np.pi*np.clip(u*.86+.12,0,1))**.7; side=np.asarray(side,float); T=np.gradient(P,axis=0); N=np.cross(T,side); N/=np.linalg.norm(N,axis=1)[:,None]+1e-9
        V=np.concatenate([P-side*w[:,None]+N*w[:,None]*fold,P,P+side*w[:,None]+N*w[:,None]*fold]); f=[]
        for i in range(k-1): f+=[(i,k+i,k+i+1,i+1),(k+i,2*k+i,2*k+i+1,k+i+1)]
        c=np.asarray(c,float); s.add(V,f,np.tile(c,(3,1)) if c.ndim==2 else c)
    def egg(s,p,d,l,r,c,n=6,m=5):
        p=np.asarray(p,float);d=np.asarray(d,float);d=d/np.linalg.norm(d); t=np.linspace(0,1,m); s.tube(p+d*l*t[:,None],r*np.sin(np.pi*(t*.93+.03))**.75+1e-5,c,n)
def rgb(h,j=.06): 
    c=np.array([int(h[i:i+2],16)/255 for i in(1,3,5)])**2.2; return np.clip(c*(1+R.normal(0,j))*(1+R.normal(0,j*.5,3)),0,1)
def curve(p,d,L,g=0.,n=10,wob=0.):
    p=np.array(p,float);d=np.array(d,float);d/=np.linalg.norm(d);o=[p.copy()]
    for i in range(n-1): d=d+np.array([R.normal(0,wob),R.normal(0,wob),-g*(i/n)]);d/=np.linalg.norm(d);p=p+d*L/(n-1);o.append(p.copy())
    return np.array(o)
def leaf(m,p,d,L,w,c,g=.2,n=6):
    P=curve(p,d,L,g,n,.02); s=np.cross(d,[0,-1,.2]+R.normal(0,.5,3)); s/=np.linalg.norm(s)+1e-9; m.blade(P,w,s,c)
def trigo(m,n=26,W_=.40):
    for i in range(n):
        x=R.uniform(-W_/2,W_/2)*.92; y=R.uniform(-.12,.12); h=R.uniform(.66,.86); st=rgb('#c39a4a'); P=curve([x,y,0],[R.normal(0,.06),R.normal(0,.06),1],h,.0,9,.012); k=np.linspace(0,1,9)[:,None]
        m.tube(P,.0019,rgb('#8f7a3c')*(1-k)+st*k,4)
        for _ in range(R.integers(1,4)):
            q=P[R.integers(2,7)]; a=R.uniform(0,6.28); leaf(m,q,[math.cos(a)*.6,math.sin(a)*.6,.9],R.uniform(.14,.26),.0042,rgb(R.choice(['#b08a42','#a37d3a','#c7a35c'])),.75,9)
        d=P[-1]-P[-2]; d=d/np.linalg.norm(d); b=R.uniform(.15,.7)*R.choice([-1,1]); E=curve(P[-1],d+np.array([b*.25,0,0]),.085,.35,12); ang=R.uniform(0,3.14); base=rgb(R.choice(['#d8ac58','#cc9a45','#e0ba6c']))
        for j in range(20):
            q=E[min(11,int(j*.58))]; t=E[min(11,int(j*.58)+1)]-E[max(0,int(j*.58)-1)]; t/=np.linalg.norm(t); sd=np.cross(t,[math.cos(ang),math.sin(ang),.01]); sd/=np.linalg.norm(sd); sd*=(1 if j%2 else -1); f=np.sin(np.pi*min(1,.25+j/22))
            for o_ in(-.35,.35): 
                dd=t+sd*.42+np.cross(t,sd)*o_; m.egg(q+sd*.0018,dd,.0125,.0031*f+.0008,base*R.uniform(.78,1.12),5,5)
                if R.random()<.8: L=R.uniform(.045,.075); m.tube(curve(q+dd/np.linalg.norm(dd)*.0115,t+sd*.24+R.normal(0,.05,3),L,0,4),[.0005,.0004,.0003,.0002],base*1.15,3)
def capim(m,n=70):
    for i in range(n):
        x=R.normal(0,.10); a=R.uniform(-1,1); L=R.uniform(.22,.62); k=np.linspace(0,1,10)[:,None]; c0,c1=(rgb('#6f7a35'),rgb('#b5a35a')) if R.random()<.55 else (rgb('#a08a4a'),rgb('#cdb676'))
        P=curve([x,R.normal(0,.05),0],[a*.55+x*1.5,R.normal(0,.3),1],L,.35,10,.02); m.blade(P,R.uniform(.0016,.0034),[math.cos(a*2),math.sin(a*2),0],c0*(1-k)+c1*k)
        if R.random()<.28:
            for j in range(26): 
                q=P[-1]+(P[-1]-P[-2])*(j/7.-2.2); m.egg(q,[R.normal(0,.35),R.normal(0,.35),1],.009,.0013,rgb('#c9ae6e'),4,4)
def papoula(m,n=9):
    capim(m,16)
    for i in range(n):
        x=R.uniform(-.17,.17); h=R.uniform(.34,.62); P=curve([x*.6,0,0],[x*.8,R.normal(0,.15),1],h,.05,10,.05); m.tube(P,.0015,rgb('#6a7a3e'),4)
        for _ in range(4):
            q=P[R.integers(0,4)]; a=R.uniform(0,6.28); d=np.array([math.cos(a),math.sin(a),.7]); L=R.uniform(.07,.14); C=curve(q,d,L,.3,6); m.tube(C,.001,rgb('#5f7238'),3)
            for j in range(1,6): 
                for s in(-1,1): leaf(m,C[j],d+s*np.array([-d[1],d[0],.1]),.032*(1-j/9),.0042,rgb('#66793b'),.2,4)
        if i%4==3: m.egg(P[-1],[R.normal(0,.4),0,-1],.022,.007,rgb('#6d7c42'),7,6); continue
        c=P[-1]; up=np.array([R.normal(0,.35),-.55,.8]); up/=np.linalg.norm(up); e1=np.cross(up,[0,0,1]);e1/=np.linalg.norm(e1);e2=np.cross(up,e1); S_=R.uniform(.030,.042)
        for q in range(4):
            a0=q*math.pi/2+R.normal(0,.12); V=[];C=[];nu,nv=9,7; col=rgb('#d5280f',.1)
            for iu in range(nu):
                for iv in range(nv):
                    r=iu/(nu-1); th=a0+(iv/(nv-1)-.5)*2.0*(.35+.65*r); rr=S_*r*(1+.07*math.sin(iv*2.6+q)); z=S_*(.62*r**1.7+.07*math.sin(iv*2.1+iu*1.3)*r+(q%2)*.05); V.append(c+rr*(math.cos(th)*e1+math.sin(th)*e2)+up*z); C.append(col*(0.10 if r<.2 else .75+.4*r))
            m.add(V,[(a*nv+b,a*nv+b+1,(a+1)*nv+b+1,(a+1)*nv+b) for a in range(nu-1) for b in range(nv-1)],np.array(C))
        m.egg(c,up,.011,.005,rgb('#4b5a2c'),7,5)
        for j in range(26): d=up+R.normal(0,.5,3); m.egg(c+d/np.linalg.norm(d)*.009,d,.005,.0011,rgb('#241a22'),4,4)
def cipreste(m):
    def ramo(p,d,L,lev):
        P=curve(p,d,L,-.10,8,.05); k=np.linspace(0,1,8)[:,None]; g0,g1=rgb('#33431f'),rgb('#5a6b30'); m.tube(P,np.linspace(.0042,.0016,8)*(1 if lev else 1.2),g0*(1-k)+g1*k,5)
        if lev==3: return
        for j in range(1,8):
            for s in(-1,1):
                if R.random()<.93: e=np.cross(P[j]-P[j-1],[R.normal(0,.5),1,R.normal(0,.5)]); e/=np.linalg.norm(e); dd=(P[j]-P[j-1])/np.linalg.norm(P[j]-P[j-1]); ramo(P[j],dd*1.0+e*s*.72+np.array([0,R.normal(0,.3),.12]),L*(.46 if lev else .52)*(1-j/13),lev+1)
    for x,l in((-.07,.56),(0,.72),(.08,.52),(-.02,.4)): ramo([x*.6,0,0],[x*3.2,0,1],l,0)
    for _ in range(7): m.egg([R.uniform(-.15,.15),-.04,R.uniform(.15,.55)],[0,-1,.2],.026,.012,rgb('#7b6a4a'),7,6)
def oliveira(m):
    for x,a,l in((0,0,.74),(-.02,-.62,.55),(.02,.6,.56),(-.01,-.28,.66),(.01,.3,.64)):
        P=curve([x,0,0],[a,R.normal(0,.15),1],l,.12,16,.05); m.tube(P,np.linspace(.0042,.0013,16),rgb('#7d7762'),5)
        for j in range(2,16):
            t=P[j]-P[j-1]; t/=np.linalg.norm(t); a2=R.uniform(0,3.14)
            for s in(-1,1):
                sd=np.cross(t,[math.cos(a2),math.sin(a2),.1]); sd/=np.linalg.norm(sd); pale=R.random()<.38; leaf(m,P[j],t*.75+sd*s,R.uniform(.048,.072),.0068,rgb('#a9ad8c' if pale else '#5d6b3f',.09),.12,6)
            if R.random()<.12: m.egg(P[j],[R.normal(0,.3),-.6,-.8],.017,.0065,rgb('#4c5a2a'),7,6)
def pinheiro(m):
    for x,a,l in((0,0,.5),(-.02,-.7,.42),(.02,.7,.42),(0,-.35,.5),(0,.35,.5)):
        P=curve([x,0,0],[a,R.normal(0,.2),1],l,-.05,12,.03); m.tube(P,np.linspace(.007,.003,12),rgb('#6e523a'),5)
        for j in range(4,12):
            for _ in range(30):
                t=P[j]-P[j-1]; t/=np.linalg.norm(t); d=t*.9+R.normal(0,.55,3); L=R.uniform(.09,.14); m.tube(curve(P[j]-t*R.uniform(0,.03),d,L,.04,4),[.0009,.0009,.0008,.0003],rgb(R.choice(['#4d6a2b','#5f7a33','#3f5a26'])),3)
def giesta(m,n=34):
    for i in range(n):
        x=R.normal(0,.06); P=curve([x,R.normal(0,.03),0],[x*5+R.normal(0,.18),R.normal(0,.25),1],R.uniform(.5,.88),.06,14,.025); m.tube(P,np.linspace(.0025,.001,14),rgb('#55692f'),4)
        for j in range(6,14):
            for _ in range(2):
                if R.random()<.8:
                    a=R.uniform(0,6.28); d=np.array([math.cos(a),math.sin(a),.8]); c=rgb(R.choice(['#f0c210','#e6b008','#f6d233']))
                    for q in range(3): leaf(m,P[j]+d*.004,d+R.normal(0,.5,3),.021,.0075,c*R.uniform(.8,1.1),.3,5)
K=[('trigo1',trigo,.46,.98),('trigo2',trigo,.46,.98),('capim',capim,.5,.72),('papoula',papoula,.46,.72),('cipreste',cipreste,.5,.86),('oliveira',oliveira,.62,.86),('pinheiro',pinheiro,.62,.68),('giesta',giesta,.6,.95)]
def scene(m,w,h,res):
    bpy.ops.wm.read_factory_settings(use_empty=True); s=bpy.context.scene
    me=bpy.data.meshes.new('m'); V=np.concatenate(m.v); me.from_pydata(V.tolist(),[],m.f); a=me.color_attributes.new('c','FLOAT_COLOR','POINT'); C=np.concatenate(m.c); a.data.foreach_set('color',np.c_[C,np.ones(len(C))].ravel()); me.polygons.foreach_set('use_smooth',[True]*len(me.polygons)); o=bpy.data.objects.new('o',me); s.collection.objects.link(o)
    mt=bpy.data.materials.new('m'); mt.use_nodes=True; me.materials.append(mt); n=mt.node_tree.nodes; l=mt.node_tree.links; n.clear(); out=n.new('ShaderNodeOutputMaterial'); em=n.new('ShaderNodeEmission'); l.new(em.outputs[0],out.inputs[0]); at=n.new('ShaderNodeAttribute'); at.attribute_name='c'; ao=n.new('ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value=.05; ao.samples=6; mp=n.new('ShaderNodeMapRange'); mp.inputs[3].default_value=.42; l.new(ao.outputs[1],mp.inputs[0]); mx=n.new('ShaderNodeVectorMath'); mx.operation='SCALE'; l.new(at.outputs['Color'],mx.inputs[0]); l.new(mp.outputs[0],mx.inputs['Scale']); 
    ge=n.new('ShaderNodeNewGeometry'); mad=n.new('ShaderNodeVectorMath'); mad.operation='MULTIPLY_ADD'; mad.inputs[1].default_value=(.5,.5,.5); mad.inputs[2].default_value=(.5,.5,.5); l.new(ge.outputs['Normal'],mad.inputs[0]); sx=n.new('ShaderNodeSeparateXYZ'); cx=n.new('ShaderNodeCombineXYZ'); l.new(mad.outputs[0],sx.inputs[0]); inv=n.new('ShaderNodeMath'); inv.operation='SUBTRACT'; inv.inputs[0].default_value=1; l.new(sx.outputs[1],inv.inputs[1]); l.new(sx.outputs[0],cx.inputs[0]); l.new(sx.outputs[2],cx.inputs[1]); l.new(inv.outputs[0],cx.inputs[2])
    s.render.engine='CYCLES'; s.cycles.samples=20; s.cycles.use_denoising=False; s.render.film_transparent=True; s.view_settings.view_transform='Raw'; s.render.image_settings.file_format='PNG'; s.render.image_settings.color_mode='RGBA'; s.render.image_settings.color_depth='16'; s.render.resolution_x,s.render.resolution_y=res; s.cycles.pixel_filter_type='BOX'
    c=bpy.data.objects.new('c',bpy.data.cameras.new('c')); s.collection.objects.link(c); s.camera=c; c.data.type='ORTHO'; c.data.sensor_fit='VERTICAL'; c.data.ortho_scale=h; s.render.pixel_aspect_x=(w/h)/(res[0]/res[1]); c.location=(0,-3,h/2); c.rotation_euler=(math.pi/2,0,0); r=[]
    for k,src in(('c',mx),('n',cx)):
        l.new(src.outputs[0],em.inputs[0]); s.render.filepath=f'{W}/atlas/{k}.{os.getpid()}.png'; bpy.ops.render.render(write_still=True); import cv2; r.append(cv2.imread(s.render.filepath,-1)[:,:,[2,1,0,3]]/65535.)
    return r
os.makedirs(W+'/atlas',exist_ok=True)
for i in map(int,sys.argv[1:]):
    n,f,w,h=K[i]; R=np.random.default_rng(20+i); m=M(); f(m); print(n,len(m.f)); c,nn=scene(m,w,h,(512,1024)); np.savez_compressed(f'{W}/atlas/{n}.npz',c=c,n=nn)
