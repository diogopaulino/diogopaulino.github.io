"""Assa a umidade no azul do ORM (.4 boca, .7 dente, 1 olho) e pinta dente a dente, da raiz manchada à ponta de marfim.
Uso: python3 umidade.py <pasta npz> <pasta dos animais> <pasta dos originais> nomes..."""
import sys
import numpy as np
from numba import njit
from PIL import Image
from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components as cc
from rigs import R
NPZ, A, O = (p.rstrip('/') + '/' for p in sys.argv[1:4])
@njit(cache=False)
def raster(uv,F,A,n):
    k=A.shape[1]; o=np.full((n,n,k),np.nan,np.float32)
    for f in range(len(F)):
        a,b,c=uv[F[f,0]]*n-.5,uv[F[f,1]]*n-.5,uv[F[f,2]]*n-.5
        d=(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1])
        if abs(d)<1e-9: continue
        x0=max(0,int(min(a[0],b[0],c[0]))-1); x1=min(n-1,int(max(a[0],b[0],c[0]))+2); y0=max(0,int(min(a[1],b[1],c[1]))-1); y1=min(n-1,int(max(a[1],b[1],c[1]))+2)
        for y in range(y0,y1+1):
            for x in range(x0,x1+1):
                w1=((x-a[0])*(c[1]-a[1])-(c[0]-a[0])*(y-a[1]))/d; w2=((b[0]-a[0])*(y-a[1])-(x-a[0])*(b[1]-a[1]))/d; w0=1-w1-w2
                e=-.03 if np.isnan(o[y,x,0]) else 0.
                if w0>=e and w1>=e and w2>=e:
                    for i in range(k): o[y,x,i]=w0*A[F[f,0],i]+w1*A[F[f,1],i]+w2*A[F[f,2],i]
    return o
def carrega(n,res=2048):
    import json,struct
    z=np.load(f'{NPZ}{n}.npz'); V=z['V'].astype(float)-np.array([R[n].get('cx',0),0,0]); F=z['F'].astype(np.int64); uv=z['uv'].astype(float); L=np.ptp(V,0).max()
    a=np.unique(np.round(V/(L*1.2e-4)).astype(int),axis=0,return_inverse=True)[1].ravel(); G=a[F]; m=a.max()+1; e=np.concatenate([G[:,:2],G[:,1:]]); lb=cc(coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),(m,m)))[1][a]
    b=open(A+n+'.glb','rb').read(); j=json.loads(b[20:20+struct.unpack('<I',b[12:16])[0]]); ex=j['extras']; r={}
    def pos(i,p):
        N=j['nodes'][i]; q=p+np.array(N.get('translation',[0,0,0])); r[N['name']]=q
        for c in N.get('children',[]): pos(c,q)
    pos(0,np.zeros(3)); return V,F,uv,lb,r,ex,L
from scipy.ndimage import gaussian_filter as gf, binary_dilation as dil
import shutil, os
OLHOS=dict(trex=[(.31,3.42,5.23),(-.17,3.42,5.22)],triceratops=[(.42,1.86,2.36),(-.36,1.86,2.41)],spinosaurus=[(-1.9,3.62,5.72),(-1.51,3.62,5.78)],carnotaurus=[(.15,3.02,3.37),(-.15,3.02,3.37)],allosaurus=[(.16,2.49,3.6),(-.16,2.49,3.59)],acrocanthosaurus=[(.19,4.03,4.47),(-.19,4.03,4.48)],dilophosaurus=[(.09,2.07,3.11),(-.09,2.07,3.11)],sarcosuchus=[(.18,.96,3.73),(-.18,.96,3.73)],pteranodon=[(.04,.39,.61),(-.07,.39,.61)],quetzalcoatlus=[(.42,5.21,.73),(-.43,5.21,.72)],tylosaurus=[(-.8,1.36,5.15),(-1.25,1.36,5.15)],pachycephalosaurus=[(.12,1.92,1.95),(-.12,1.92,1.95)],sauroposeidon=[(.56,12.52,12.07),(1.0,12.48,12.2)],xiphactinus=[(.13,.93,2.12),(-.02,.93,2.12)],velociraptor=[(.05,.94,.77),(-.05,.94,.77)])
SEM={'regaliceratops','deinocheirus','stegosaurus','triceratops','ankylosaurus','pachycephalosaurus','ophthalmosaurus','quetzalcoatlus','pteranodon'}
def ruido(n,s,k):
    r=np.random.RandomState(k).rand(n//s+2,n//s+2).astype(np.float32); return np.asarray(Image.fromarray(r).resize((n+2*s,n+2*s),Image.BICUBIC))[s:s+n,s:s+n]
for n in sys.argv[4:]:
    os.makedirs(O,exist_ok=True)
    for x in ('-cor.webp','-orm.jpg'):
        if not os.path.exists(O+n+x): shutil.copy(A+n+x,O+n+x)
    V,F,uv,lb,r,ex,L=carrega(n); im=Image.open(O+n+'-cor.webp').convert('RGB'); N=im.size[0]; C=np.asarray(im).astype(np.float32)/255
    main=np.bincount(lb).argmax(); h=r['head']; jw=r.get('jaw',h); at=np.zeros((len(V),3)); info=[0,0,0]; t=C[np.clip((uv[:,1]*N).astype(int),0,N-1),np.clip((uv[:,0]*N).astype(int),0,N-1)]
    ey=np.array(OLHOS.get(n,[])); hl=np.linalg.norm(np.array(ex['fim']['head'])-h)
    for c in np.unique(lb[V[:,2]>h[2]-.1*hl]):
        if c==main: continue
        m=lb==c; P=V[m]; o=P.mean(0); e=np.ptp(P,0); k=t[m].mean(0)
        if len(ey) and np.linalg.norm(ey-o,axis=1).min()<max(.09*hl,e.max()*.6) and e.max()<.35*hl: at[m,0]=1; info[0]+=1; continue
        if n=='ankylosaurus' and abs(o[0])<.05: at[m,0]=.4; info[1]+=1; continue
        if n in SEM or o[2]<jw[2]-.25*hl or (len(ey) and o[1]>ey[:,1].min()-.02*hl) or e.max()>.95*hl: continue
        if (k[0]>1.55*k[1] and abs(o[0]-jw[0])<.12*hl and e.max()>.15*hl): at[m,0]=.4; info[1]+=1; continue
        if e.max()>.4*hl: at[m,0]=.7; at[m,1]=.35; continue
        info[2]+=1; at[m,0]=.7; Q=P-o; w=np.linalg.svd(Q,full_matrices=False)[2][0]; s=Q@w; q=(s-s.min())/(np.ptp(s)+1e-9); per=Q-np.outer(s,w); d=np.linalg.norm(per,axis=1); a,b=d[q<.3],d[q>.7]
        if (a.mean() if len(a) else 0)>(b.mean() if len(b) else 0): q=1-q
        at[m,1]=q; at[m,2]=s/hl*400
    M=raster(uv,F,np.concatenate([at,V],1),N); ok=~np.isnan(M[...,0]); M=np.nan_to_num(M); um=M[...,0].copy(); lum=C@np.array([.3,.6,.1],np.float32)
    P=M[...,3:]; frente=ok&(P[...,2]>jw[2]+.05*hl)&(um<.1)
    if n in ('acrocanthosaurus','spinosaurus','sarcosuchus','trex','styxosaurus'):
        g=frente&(C[...,0]>1.75*C[...,1])&(C[...,0]>.22); g=gf(g.astype(np.float32),2)>.55; um[g]=np.maximum(um[g],.4); info.append(int(g.sum()))
    d=(um>.6)&(um<.85)
    if d.any():
        base=np.array([.86,.80,.69]); raiz=np.array([.50,.36,.21]); k=np.clip(M[...,1:2],0,1); ref=np.median(lum[d]); det=np.clip(lum/ref,.65,1.25)[...,None]; ris=1+.10*np.sin(M[...,2:3]*2.1)*k; nn=(ruido(N,6,1)*.5+ruido(N,24,2)*.5)[...,None]
        cor=(raiz+(base-raiz)*np.clip(1-k*1.15+(nn-.5)*.5,0,1)**.8)*(det*.45+.55)*ris*(.9+.2*nn); a=gf(d.astype(np.float32),.7)[...,None]; C=C*(1-a*.88)+cor*a*.88
    if n in ('carnotaurus','dilophosaurus'):
        pele=ok&(um<.1); D=pele&(lum<.17); S0=C.max(-1)-C.min(-1); sat=S0/(C.max(-1)+1e-4)
        if n=='carnotaurus':
            am=pele&(C[...,1]>C[...,0]*1.0)&(sat>.35)&(lum>.12); D=D&(sat<.45)|am; per=dil(D,iterations=9)&pele&~D; con=per&((sat<.32)|(lum>.42))
        else:
            per=dil(D,iterations=26)&pele&~D; con=per&(lum>.30)
        con=dil(con,iterations=3)&pele&~D; bom=(pele&~D&~con).astype(np.float32); sg=16; den=gf(bom,sg)+1e-3; liso=np.stack([gf(C[...,i]*bom,sg)/den for i in range(3)],-1); fino=np.clip((lum/(gf(lum*pele,3)/(gf(pele.astype(np.float32),3)+1e-3)+1e-3)),.7,1.3)[...,None]
        X=C.copy(); X[con|D]=(liso*fino*(.85+.3*ruido(N,4,5)[...,None]))[con|D]; esc=np.array([.085,.062,.05]) if n=='carnotaurus' else np.array([.10,.105,.075]); am2=np.clip((gf(D.astype(np.float32),5)-.5)*1.5+.5+(ruido(N,5,7)-.5)*.75,0,1); am2=(am2*am2*(3-2*am2)*.88)[...,None]*pele[...,None]
        X=X*(1-am2)+(esc*fino*(.7+.7*ruido(N,9,9)[...,None]))*am2
        if n=='carnotaurus': l=(X@np.array([.3,.6,.1]))[...,None]; Y=X*.66+l*.34; Y*=np.array([.93,.90,.80])
        else: l=(X@np.array([.3,.6,.1]))[...,None]; v=(ruido(N,14,11)*.5+ruido(N,40,12)*.5)[...,None]; Y=X*(.72+.56*v)*np.array([1.06,.98,.86])
        C=np.where(pele[...,None],Y,C)
    Image.fromarray((np.clip(C,0,1)*255).round().astype(np.uint8)).save(A+n+'-cor.webp',quality=90,method=5)
    orm=Image.open(O+n+'-orm.jpg').convert('RGB'); B=np.asarray(Image.fromarray(np.where(ok,um,0).astype(np.float32)).resize(orm.size,Image.BILINEAR)); a=np.asarray(orm).copy(); a[...,2]=(np.clip(B,0,1)*255).astype(np.uint8); a[...,0]=np.where(B>.85,np.maximum(a[...,0],190),a[...,0]); Image.fromarray(a).save(A+n+'-orm.jpg',quality=86,subsampling=0,optimize=True,progressive=True)
    print(n,N,'olhos',info[0],'boca',info[1],'dentes',info[2],'texels de gengiva',info[3:])
