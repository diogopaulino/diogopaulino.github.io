import sys;sys.path.insert(0,'tools')
from base import *
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import barycentric_transform as bt
bpy.ops.wm.open_mainfile(filepath=W+'/corpo.blend'); o=bpy.data.objects['Corpo']; me=o.data
B=BVHTree.FromPolygons([v.co for v in me.vertices],[tuple(p.vertices) for p in me.polygons]); uv=me.uv_layers[0].data; L=[]
for x,z in ((.040,1.786),(.0375,1.777),(.0355,1.768),(.034,1.760),(.0335,1.754)):
    y0=-.4
    while True:
        h=B.ray_cast(Vector((x,y0,z)),Vector((0,1,0))); p=me.polygons[h[2]]; v=list(p.vertices); l=list(p.loop_indices); c=np.mean([uv[k].uv for k in l],0)
        if .78<c[0]<.88 and .45<c[1]<.58: break
        y0=h[0].y+.0005
    w=np.array([1/((me.vertices[i].co-h[0]).length+1e-6) for i in v]); w/=w.sum(); L.append(sum(np.array(uv[k].uv)*q for k,q in zip(l,w)))
np.save(W+'/cicatriz.npy',np.array(L)); print(np.array(L))
