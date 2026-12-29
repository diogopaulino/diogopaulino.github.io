import os
# Lê BVH da CMU e devolve rotações globais por osso (y para cima) e a raiz em metros.
import numpy as np
def load(f):
    L=open(f).read().split('\n'); names=[];par=[];off=[];ch=[];st=[];i=0;cur=-1
    while not L[i].startswith('MOTION'):
        t=L[i].split()
        if t and t[0] in('ROOT','JOINT'): names.append(t[1]);par.append(cur);cur=len(names)-1;off.append(None);ch.append([])
        elif t and t[0]=='End': 
            while '}' not in L[i]: i+=1
        elif t and t[0]=='OFFSET': off[cur]=list(map(float,t[1:]))
        elif t and t[0]=='CHANNELS': ch[cur]=t[2:]
        elif t and t[0]=='}': cur=par[cur]
        i+=1
    n=int(L[i+1].split()[1]); dt=float(L[i+2].split()[2]); D=np.array([list(map(float,x.split())) for x in L[i+3:i+3+n]])
    def ax(a,d):
        c,s=np.cos(np.radians(d)),np.sin(np.radians(d)); M=np.zeros((len(d),3,3)); k='XYZ'.index(a); M[:,k,k]=1; p,q=(k+1)%3,(k+2)%3; M[:,p,p]=c;M[:,q,q]=c;M[:,p,q]=-s;M[:,q,p]=s; return M
    G=[];P=[];c=0
    for j,h in enumerate(ch):
        R=np.tile(np.eye(3),(n,1,1)); t=np.tile(np.array(off[j]),(n,1))
        for k in h:
            v=D[:,c];c+=1
            if 'position' in k: t[:, 'XYZ'.index(k[0])]=v if j==0 else t[:,'XYZ'.index(k[0])]
            else: R=R@ax(k[0],v)
        if par[j]<0: G.append(R);P.append(t)
        else: q=par[j]; G.append(G[q]@R);P.append(P[q]+np.einsum('nij,nj->ni',G[q],t))
    return names,par,np.array(off),np.array(G),np.array(P),dt
if __name__=='__main__':
    import sys,glob
    for f in sorted(glob.glob(os.environ['VIA_WORK'] + '/bvh/*.bvh')):
        n,p,o,G,P,dt=load(f); r=P[0]; leg=np.linalg.norm(o[n.index('LeftLeg')])+np.linalg.norm(o[n.index('LeftFoot')])
        v=np.linalg.norm(np.diff(r[:,[0,2]],axis=0),axis=1)/dt/leg*.93
        print(f,len(r),round(dt,4),'v m/s',np.round([v[a:b].mean() for a,b in zip(range(0,len(v),max(1,len(v)//8)),range(len(v)//8,len(v)+1,max(1,len(v)//8)))],2))
