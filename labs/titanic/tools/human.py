"""Corpos do MakeHuman (CC0) sem o programa: malha base, alvos de forma, roupas .mhclo e pesos do esqueleto.
Dados: pacote makehuman-data 1.1.1, apontado pela variável MAKEHUMAN. Saída em metros, y para cima, frente +z, pés em y = 0."""
import json, os
import numpy as np

DATA = os.environ.get('MAKEHUMAN', '/usr/share/makehuman/data')
BONES = ['hips', 'spine', 'chest', 'neck', 'head', 'clavL', 'armL', 'foreL', 'handL', 'clavR', 'armR', 'foreR', 'handR',
         'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR', 'skF', 'skB', 'skL', 'skR', 'hemF', 'hemB', 'hemL', 'hemR']
B = {n: i for i, n in enumerate(BONES)}
PARENT = [-1, 0, 1, 2, 3, 2, 5, 6, 7, 2, 9, 10, 11, 0, 13, 14, 0, 16, 17, 0, 0, 0, 0, 19, 20, 21, 22]


def bone_of(name):
    """Osso do MakeHuman (163) → osso reduzido (19)."""
    s = 'L' if name.endswith('.L') else 'R'
    n = name.split('.')[0]
    if n.startswith(('finger', 'metacarpal', 'wrist')):
        return 'hand' + s
    if n.startswith('lowerarm'):
        return 'fore' + s
    if n.startswith('upperarm'):
        return 'arm' + s
    if n.startswith(('clavicle', 'shoulder')):
        return 'clav' + s
    if n.startswith('upperleg'):
        return 'thigh' + s
    if n.startswith('lowerleg'):
        return 'shin' + s
    if n.startswith(('foot', 'toe')):
        return 'foot' + s
    if n.startswith('pelvis') or n in ('root', 'spine05'):
        return 'hips'
    if n in ('spine04', 'spine03'):
        return 'spine'
    if n in ('spine02', 'spine01') or n.startswith('breast'):
        return 'chest'
    if n.startswith('neck'):
        return 'neck'
    return 'head'


_base = np.load(DATA + '/3dobjs/base.npz', allow_pickle=True)
_tg = np.load(DATA + '/targets.npz', allow_pickle=True)
COORD = _base['coord'].astype(float)
FACES = _base['fvert'].astype(int)
UV = _base['texco'].astype(float)
FUV = _base['fuvs'].astype(int)
_s = _base['fgstr'].tobytes().decode()
_i = list(_base['fgidx']) + [len(_s)]
GROUPS = [_s[a:b] for a, b in zip(_i[:-1], _i[1:])]
FGROUP = _base['group'].astype(int)


def group_faces(*names):
    ids = [GROUPS.index(n) for n in names]
    return np.isin(FGROUP, ids)


_w = json.load(open(DATA + '/rigs/default_weights.mhw'))['weights']
WEIGHTS = np.zeros((len(COORD), len(BONES)))
for _n, _l in _w.items():
    a = np.array(_l)
    if len(a):
        np.add.at(WEIGHTS, (a[:, 0].astype(int), B[bone_of(_n)]), a[:, 1])
WEIGHTS /= np.maximum(WEIGHTS.sum(1, keepdims=True), 1e-9)


def relax(v, curl=(12, 18, 12), thumb=(2, 4, 6)):
    """Mão em repouso: dobra as falanges para a palma, com os pesos originais de cada dedo. v no espaço da malha base."""
    v = v.copy()
    j = lambda n: v[np.unique(FACES[group_faces('joint-' + n)])].mean(0)
    src = v.copy()
    for q, S in (('l', 'L'), ('r', 'R')):
        w, a, b = j(q + '-hand'), j(q + '-finger-2-1'), j(q + '-finger-5-1')
        palm = np.cross(a - w, b - w) * (-1 if q == 'l' else 1); palm /= np.linalg.norm(palm)
        for f in range(1, 6):
            M = np.eye(4)
            for k in range(1, 4):
                p, e = j(f'{q}-finger-{f}-{k}'), j(f'{q}-finger-{f}-{k + 1}')
                d = (e - p) / np.linalg.norm(e - p)
                ax = np.cross(d, palm); ax /= np.linalg.norm(ax)
                t = np.radians(thumb[k - 1] if f == 1 else curl[k - 1] * (.8 + .1 * f)); K = np.array([[0, -ax[2], ax[1]], [ax[2], 0, -ax[0]], [-ax[1], ax[0], 0]])
                R = np.eye(3) + np.sin(t) * K + (1 - np.cos(t)) * K @ K
                m = np.eye(4); m[:3, :3] = R; m[:3, 3] = p - R @ p
                M = M @ m
                l = np.array(_w.get(f'finger{f}-{k}.{S}', []))
                if len(l):
                    i = l[:, 0].astype(int); x = src[i]; y = x @ M[:3, :3].T + M[:3, 3]
                    v[i] += (y - x) * l[:, 1:2]
    return v


def target(c, name, k=1.0):
    n = 'targets/' + name
    c[_tg[n + '.index']] += _tg[n + '.vector'] * .001 * k


def body(gender='male', age='young', muscle='average', weight='average', race='caucasian', extra=()):
    """Coordenadas (dm, brutas) do corpo com os alvos macro aplicados."""
    c = COORD.copy()
    target(c, f'macrodetails/{race}-{gender}-{age}')
    target(c, f'macrodetails/universal-{gender}-{age}-{muscle}muscle-{weight}weight')
    for n, k in extra:
        target(c, n, k)
    return c


def metres(v, c):
    """Decímetros brutos → metros com a sola no chão e o corpo centrado."""
    f = c[np.unique(FACES[group_faces('body')])]
    return (v - [0, f[:, 1].min(), 0]) * .1


class Cloth:
    """Peça .mhclo: cada vértice é uma combinação de três vértices do corpo mais um afastamento."""

    def __init__(self, path):
        d = os.path.join(DATA, os.path.dirname(path))
        self.ref, self.w, self.off, self.scale, self.delete = [], [], [], {}, []
        mode = ''
        for ln in open(os.path.join(DATA, path), encoding='utf-8', errors='ignore'):
            q = ln.split()
            if not q or q[0].startswith('#'):
                continue
            if q[0] == 'obj_file':
                self.npz = np.load(os.path.join(d, q[1].replace('.obj', '.npz')), allow_pickle=True)
            elif q[0] in ('x_scale', 'y_scale', 'z_scale'):
                self.scale[q[0][0]] = (int(q[1]), int(q[2]), float(q[3]))
            elif q[0] == 'verts':
                mode = 'v'
            elif q[0] == 'delete_verts':
                mode = 'd'
            elif q[0] in ('weights', 'material', 'vertexboneweights_file'):
                mode = ''
            elif mode == 'v':
                if len(q) == 1:
                    self.ref.append([int(q[0])] * 3); self.w.append([1, 0, 0]); self.off.append([0, 0, 0])
                else:
                    self.ref.append([int(x) for x in q[:3]]); self.w.append([float(x) for x in q[3:6]]); self.off.append([float(x) for x in q[6:9]])
            elif mode == 'd':
                a = [int(x) if x != '-' else None for x in q]
                k = 0
                while k < len(a):
                    if k + 2 < len(a) and a[k + 1] is None:
                        self.delete += range(a[k], a[k + 2] + 1); k += 3
                    else:
                        self.delete.append(a[k]); k += 1
        self.ref, self.w, self.off = np.array(self.ref), np.array(self.w), np.array(self.off)
        n = self.npz
        self.f, self.uv, self.fuv = n['fvert'].astype(int), n['texco'].astype(float), n['fuvs'].astype(int)

    def fit(self, c):
        s = np.array([abs(c[self.scale[a][0], i] - c[self.scale[a][1], i]) / self.scale[a][2] if a in self.scale else 1. for i, a in enumerate('xyz')])
        return np.einsum('ij,ijk->ik', self.w, c[self.ref]) + self.off * s

    def weights(self):
        w = np.einsum('ij,ijk->ik', np.clip(self.w, 0, 1), WEIGHTS[self.ref])
        return w / np.maximum(w.sum(1, keepdims=True), 1e-9)


def joints(c):
    """Cabeça de cada osso reduzido, em metros, lida dos cubos de junta da malha."""
    def j(n):
        return metres(c[np.unique(FACES[group_faces('joint-' + n)])].mean(0, keepdims=True), c)[0]
    J = np.zeros((len(BONES), 3))
    J[B['hips']] = j('pelvis')
    J[B['spine']] = j('spine-3'); J[B['chest']] = j('spine-2'); J[B['neck']] = j('neck'); J[B['head']] = j('head')
    for s, q in (('L', 'l'), ('R', 'r')):
        J[B['clav' + s]] = j(q + '-clavicle'); J[B['arm' + s]] = j(q + '-shoulder'); J[B['fore' + s]] = j(q + '-elbow'); J[B['hand' + s]] = j(q + '-hand')
        J[B['thigh' + s]] = j(q + '-upper-leg'); J[B['shin' + s]] = j(q + '-knee'); J[B['foot' + s]] = j(q + '-ankle')
    hip, knee = J[B['thighL']][1], J[B['shinL']][1]
    for k, d in (('F', (0, 1)), ('B', (0, -1)), ('L', (1, 0)), ('R', (-1, 0))):
        J[B['sk' + k]] = (d[0] * .09, hip + .03, d[1] * .06); J[B['hem' + k]] = (d[0] * .13, knee, d[1] * .11)
    return J
