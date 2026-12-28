"""Corpo, roupa e rig do MakeHuman (CC0) em numpy.

Lê os dados do MPFB2 (malha base, alvos de forma, pesos) e as roupas, peles e
cabelos do sistema MakeHuman já convertidos pelo projeto humanforge.
Unidades: metros, y para cima, pessoa olhando para +z.
"""
import gzip, json, struct
from pathlib import Path

import numpy as np
from PIL import Image

UNIT = 0.1


class MakeHuman:
    def __init__(self, mpfb, forge):
        self.mpfb = Path(mpfb)
        self.forge = Path(forge)
        self._obj()
        self.vgroups = json.loads((self.mpfb / 'mesh_metadata/basemesh_vertex_groups.json').read_text())
        self.manifest = json.loads((self.forge / 'manifest.json').read_text())
        self.proxies = {p['id']: p for p in self.manifest['proxies']}
        self._targets = {}

    def _obj(self):
        v, vt, faces, group = [], [], [], ''
        for line in (self.mpfb / '3dobjs/base.obj').read_text().splitlines():
            p = line.split()
            if not p:
                continue
            if p[0] == 'v':
                v.append([float(x) for x in p[1:4]])
            elif p[0] == 'vt':
                vt.append([float(x) for x in p[1:3]])
            elif p[0] == 'g':
                group = p[1]
            elif p[0] == 'f' and group == 'body':
                faces.append([[int(x) - 1 for x in q.split('/')[:2]] for q in p[1:]])
        self.v = np.array(v, float)
        self.vt = np.array(vt, float)
        self.faces = faces

    def group(self, name):
        return np.concatenate([np.arange(a, b + 1) for a, b in self.vgroups[name]])

    def target(self, rel):
        if rel in self._targets:
            return self._targets[rel]
        f = self.mpfb / 'targets' / f'{rel}.target.gz'
        t = None
        if f.exists():
            rows = [l.split() for l in gzip.open(f, 'rt') if l.strip() and l[0] != '#']
            rows = [r for r in rows if len(r) >= 4]
            t = (np.array([int(r[0]) for r in rows], int), np.array([[float(x) for x in r[1:4]] for r in rows]).reshape(-1, 3))
        self._targets[rel] = t
        return t

    # Mesma regra de mistura do MakeHuman: produto dos pesos de cada eixo do corpo.
    def shape(self, gender=1, age=.5, muscle=.5, weight=.5, height=.5, proportions=.5, race=(0, 1, 0), detail=None):
        def three(x, lo, mid, hi):
            return [(lo, 1 - 2 * x), (mid, 2 * x)] if x < .5 else [(mid, 2 - 2 * x), (hi, 2 * x - 1)]
        if age < .1875:
            ages = [('baby', 1 - age / .1875), ('child', age / .1875)]
        elif age < .5:
            k = (age - .1875) / .3125
            ages = [('child', 1 - k), ('young', k)]
        else:
            ages = [('young', 2 - 2 * age), ('old', 2 * age - 1)]
        rs = sum(race)
        races = [(n, w / rs) for n, w in zip(('african', 'asian', 'caucasian'), race)]
        out = self.v.copy()

        def add(rel, w):
            if abs(w) < 1e-5:
                return
            t = self.target(rel)
            if t is not None and len(t[0]):
                np.add.at(out, t[0], t[1] * w)
        for g, gw in (('female', 1 - gender), ('male', gender)):
            for a, aw in ages:
                for r, rw in races:
                    add(f'macrodetails/{r}-{g}-{a}', rw * gw * aw)
                for m, mw in three(muscle, 'minmuscle', 'averagemuscle', 'maxmuscle'):
                    for w, ww in three(weight, 'minweight', 'averageweight', 'maxweight'):
                        k, q = f'{g}-{a}-{m}-{w}', gw * aw * mw * ww
                        if q < 1e-5:
                            continue
                        add(f'macrodetails/universal-{k}', q)
                        add(f"macrodetails/height/{k}-{'minheight' if height < .5 else 'maxheight'}", q * abs(2 * height - 1))
                        add(f"macrodetails/proportions/{k}-{'uncommonproportions' if proportions < .5 else 'idealproportions'}", q * abs(2 * proportions - 1))
                        if g == 'female':
                            add(f'breast/{k}-averagecup-averagefirmness', q)
        for rel, w in (detail or {}).items():
            if self.target(rel) is None:
                raise KeyError(rel)
            add(rel, w)
        out *= UNIT
        out[:, 1] -= out[self.group('joint-ground'), 1].mean()
        return out

    def rig(self, name):
        d = self.mpfb / 'rigs/standard'
        r = json.loads((d / f'rig.{name}.json').read_text())
        w = json.loads((d / f'weights.{name}.json').read_text())['weights']
        return r.get('bones', r), w

    def joint(self, P, ref):
        idx = self.group(ref['cube_name']) if ref['strategy'] == 'CUBE' else np.array(ref['vertex_indices'])
        return P[idx].mean(0)

    def proxy(self, pid, P):
        """Peça vestida no corpo P: posições, uv, índices, referências ao corpo."""
        meta = self.proxies[pid]
        a, idx = read_glb(self.forge / meta['file'])
        refs, w, off = a['_REFS'].astype(int), a['_REFW'].astype(float), a['_OFFS'].astype(float)
        s = np.array([abs(P[i, k] - P[j, k]) / d for k, (i, j, d) in enumerate(meta['scale'])])
        pos = (P[refs] * w[..., None]).sum(1) + off * s
        return dict(id=pid, pos=pos, uv=a['TEXCOORD_0'].astype(float), idx=idx.reshape(-1, 3).astype(int), refs=refs, refw=w,
                    delete=expand(meta.get('deleteVerts')), tex=meta.get('texture'), nor=meta.get('normalTexture'))

    def body(self, P, hidden):
        """Partes visíveis do corpo, já com os vértices separados por uv."""
        key, mh, uv, tri = {}, [], [], []
        for f in self.faces:
            if all(v in hidden for v, _ in f):
                continue
            ids = []
            for v, t in f:
                k = (v, t)
                if k not in key:
                    key[k] = len(mh)
                    mh.append(v)
                    uv.append([self.vt[t, 0], 1 - self.vt[t, 1]])
                ids.append(key[k])
            tri += [[ids[0], ids[i], ids[i + 1]] for i in range(1, len(ids) - 1)]
        mh = np.array(mh)
        refs = np.stack([mh] * 3, 1)
        return dict(id='body', pos=P[mh].copy(), uv=np.array(uv), idx=np.array(tri), refs=refs,
                    refw=np.tile([1., 0, 0], (len(mh), 1)), delete=set(), tex=None, nor=None)

    def image(self, rel, mode='RGBA'):
        return Image.open(self.forge / rel).convert(mode)


def expand(ranges):
    return {v for a, b in ranges or [] for v in range(a, b + 1)}


CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def read_glb(path):
    raw = gzip.open(path, 'rb').read()
    jl = struct.unpack_from('<I', raw, 12)[0]
    doc = json.loads(raw[20:20 + jl])
    blob = raw[20 + jl + 8:]

    def acc(i):
        a = doc['accessors'][i]
        bv = doc['bufferViews'][a['bufferView']]
        dt, n = np.dtype(CT[a['componentType']]), NC[a['type']]
        off = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
        stride = bv.get('byteStride') or dt.itemsize * n
        buf = np.frombuffer(blob, np.uint8, stride * (a['count'] - 1) + dt.itemsize * n, off)
        rows = np.lib.stride_tricks.as_strided(buf, (a['count'], dt.itemsize * n), (stride, 1)).copy()
        x = rows.view(dt).reshape(a['count'], n)
        if a.get('normalized'):
            x = x.astype(np.float32) / np.iinfo(dt).max
        return x
    prim = doc['meshes'][0]['primitives'][0]
    return {k: acc(i) for k, i in prim['attributes'].items()}, acc(prim['indices']).ravel()
