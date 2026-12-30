"""Clareia as luvas de couro do mago e do pirata: couro escuro e justo parecia pele de outra pessoa.

Uso: python3 luvas.py <pasta dos GLBs>. Troca só a textura de cor, nos texels das ilhas das mãos.
cor final = tom da luva × (luminância do texel / luminância mediana da luva)^0.55
"""
import io
import json
import struct
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

CT={5120:('i1',127),5121:('u1',255),5122:('<i2',32767),5123:('<u2',65535),5125:('<u4',1),5126:('<f4',1)}
NC={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}

class G:
    def __init__(s,f):
        b=open(f,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; s.j=json.loads(b[20:20+n]); s.bin=bytearray(b[20+n+8:]); s.f=f
    def acc(s,i):
        a=s.j['accessors'][i]; v=s.j['bufferViews'][a['bufferView']]; t,m=CT[a['componentType']]; c=NC[a['type']]; dt=np.dtype(t); st=v.get('byteStride',dt.itemsize*c); o=v.get('byteOffset',0)+a.get('byteOffset',0)
        r=np.ndarray((a['count'],c),dt,bytes(s.bin),o,(st,dt.itemsize)).astype('f8')
        return r/m if a.get('normalized') else r
    def img(s,i):
        im=s.j['images'][i]; v=s.j['bufferViews'][im['bufferView']]; o=v.get('byteOffset',0); return Image.open(io.BytesIO(bytes(s.bin[o:o+v['byteLength']])))
    def tex(s,ti):
        t=s.j['textures'][ti]; return t.get('extensions',{}).get('EXT_texture_webp',{}).get('source',t.get('source'))
    def swap(s,i,data):
        vi=s.j['images'][i]['bufferView']; out=bytearray()
        for k,v in enumerate(s.j['bufferViews']):
            o=v.get('byteOffset',0); d=data if k==vi else bytes(s.bin[o:o+v['byteLength']])
            while len(out)%4: out+=b'\0'
            v['byteOffset']=len(out); v['byteLength']=len(d); out+=d
        while len(out)%4: out+=b'\0'
        s.bin=out; s.j['buffers'][0]['byteLength']=len(out)
    def save(s,f):
        j=json.dumps(s.j,separators=(',',':')).encode(); j+=b' '*(-len(j)%4)
        open(f,'wb').write(struct.pack('<4sII',b'glTF',2,12+8+len(j)+8+len(s.bin))+struct.pack('<I4s',len(j),b'JSON')+j+struct.pack('<I4s',len(s.bin),b'BIN\0')+bytes(s.bin))


TOM = {'wizard': (214, 204, 184), 'pirate': (222, 217, 204)}
MAOS = {'wizard': (-.3, .33, .8, 1.36), 'pirate': (-.26, .24, .8, 1.42)}

for k, tom in TOM.items():
    f = f'{sys.argv[1]}/{k}-body.glb'
    g = G(f)
    prim = next(p for m in g.j['meshes'] for p in m['primitives'] if g.j['materials'][p['material']]['name'] == 'solido')
    no = next(n for n in g.j['nodes'] if 'mesh' in n and prim in g.j['meshes'][n['mesh']]['primitives'])
    P = g.acc(prim['attributes']['POSITION']) * np.array(no.get('scale', [1, 1, 1])) + np.array(no.get('translation', [0, 0, 0]))
    I = g.acc(prim['indices']).astype(int).reshape(-1, 3)
    uv = g.acc(prim['attributes']['TEXCOORD_0'])
    i = g.tex(g.j['materials'][prim['material']]['pbrMetallicRoughness']['baseColorTexture']['index'])
    im = g.img(i).convert('RGB')
    a = np.asarray(im).astype('f4')
    c = P[I].mean(1)
    xd, xe, y0, y1 = MAOS[k]
    faces = I[((c[:, 0] < xd) | (c[:, 0] > xe)) & (c[:, 1] > y0) & (c[:, 1] < y1)]
    mapa = Image.new('L', im.size)
    d = ImageDraw.Draw(mapa)
    for t in faces:
        d.polygon([tuple(q) for q in uv[t] * im.size[0]], fill=255, outline=255)
    lum = a @ np.array([.2126, .7152, .0722])
    couro = (np.asarray(mapa.filter(ImageFilter.MaxFilter(9))) > 0) & (a[..., 0] > a[..., 2] * 1.18) & (lum < 78)
    m = Image.fromarray((couro * 255).astype('u1')).filter(ImageFilter.MaxFilter(5)).filter(ImageFilter.MinFilter(5)).filter(ImageFilter.GaussianBlur(1.2))
    m = np.asarray(m).astype('f4')[..., None] / 255
    ref = np.median(lum[couro])
    novo = np.clip(np.array(tom) * np.clip(lum / ref, .12, 2.2)[..., None] ** .55, 0, 240)
    saida = io.BytesIO()
    Image.fromarray((a * (1 - m) + novo * m).round().astype('u1')).save(saida, 'WEBP', quality=88, method=6)
    g.swap(i, saida.getvalue())
    g.save(f)
    print(k, len(faces), round(couro.mean() * 100, 1), '%', ref)
