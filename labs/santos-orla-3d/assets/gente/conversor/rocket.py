"""Lê um avatar Rocketbox (FBX) para arrays numpy em metros, Y para cima, frente = +Z."""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from fbx import Scene  # noqa: E402


def load(path):
    s = Scene(path)
    geos = [n for n in s.objects.values() if n.name == 'Geometry']
    # o FBX traz só a malha "hipoly"; se houver mais de uma, fica a de mais triângulos
    geo = max(geos, key=lambda n: len(n.find('PolygonVertexIndex').props[0]))
    gid = geo.props[0]
    V = geo.find('Vertices').props[0].reshape(-1, 3).astype(np.float64)
    pvi = geo.find('PolygonVertexIndex').props[0].astype(np.int64)
    ends = pvi < 0
    cp = np.where(ends, ~pvi, pvi)

    le = geo.find('LayerElementUV')
    UV = le.find('UV').props[0].reshape(-1, 2).astype(np.float64)
    assert le.find('MappingInformationType').props[0] == 'ByPolygonVertex'
    uvi = le.find('UVIndex').props[0].astype(np.int64) if le.find('ReferenceInformationType').props[0] == 'IndexToDirect' else np.arange(len(cp))

    le = geo.find('LayerElementNormal')
    N = le.find('Normals').props[0].reshape(-1, 3).astype(np.float64)
    mapping = le.find('MappingInformationType').props[0]
    if mapping == 'ByPolygonVertex':
        ni = np.arange(len(cp))
    elif mapping in ('ByVertice', 'ByVertex'):
        ni = cp
    else:
        raise ValueError(mapping)
    if le.find('ReferenceInformationType').props[0] == 'IndexToDirect':
        ni = le.find('NormalsIndex').props[0][ni]
    cn = N[ni]

    le = geo.find('LayerElementMaterial')
    mids = le.find('Materials').props[0].astype(np.int64)
    by_poly = le.find('MappingInformationType').props[0] == 'ByPolygon'

    # triangula (leque) os polígonos
    tri, tmat = [], []
    start = 0
    poly = 0
    for end in np.nonzero(ends)[0]:
        for k in range(start + 1, end):
            tri.append((start, k, k + 1))
            tmat.append(mids[poly] if by_poly else mids[0])
        start = end + 1
        poly += 1
    tri = np.array(tri, dtype=np.int64)       # índices de canto
    tmat = np.array(tmat, dtype=np.int64)

    model = s.ups(gid, 'Model')[0]
    mats = []
    for mid in s.kids(model, 'Material'):
        tex = {}
        for cid, prop in s.children.get(mid, []):
            n = s.objects.get(cid)
            if n is not None and n.name == 'Texture':
                f = n.find('RelativeFilename').props[0].replace('\\', '/').split('/')[-1]
                tex[prop] = f
        mats.append({'name': s.name(mid), 'tex': tex})

    skin = s.kids(gid, 'Deformer')[0]
    names, parents, links, cols = [], [], [], []
    G = None
    for cid in s.kids(skin, 'Deformer'):
        c = s.objects[cid]
        bone = s.kids(cid, 'Model')[0]
        names.append(s.name(bone))
        par = s.ups(bone, 'Model')
        parents.append(s.name(par[0]) if par else None)
        tl = c.find('TransformLink').props[0].reshape(4, 4).T
        t = c.find('Transform').props[0].reshape(4, 4).T
        links.append(tl)
        g = tl @ t
        if G is None:
            G = g
        assert np.abs(g - G).max() < 1e-3, 'transformação de malha difere entre clusters'
        col = np.zeros(len(V))
        idx = c.find('Indexes')
        if idx is not None and len(idx.props[0]):
            np.add.at(col, idx.props[0], c.find('Weights').props[0])
        cols.append(col)
    W = np.stack(cols, axis=1)
    tot = W.sum(1, keepdims=True)
    orphan = tot[:, 0] < 1e-6
    if orphan.any():
        # vértices sem peso no FBX: herdam os do vértice com peso mais próximo
        good = np.nonzero(~orphan)[0]
        for i in np.nonzero(orphan)[0]:
            j = good[np.argmin(((V[good] - V[i]) ** 2).sum(1))]
            W[i] = W[j]
        tot = W.sum(1, keepdims=True)
    W /= tot

    unit = 0.01  # FBX em centímetros
    P = (V @ G[:3, :3].T + G[:3, 3]) * unit
    R = G[:3, :3] / np.cbrt(np.linalg.det(G[:3, :3]))
    cn = cn @ R.T
    cn /= np.maximum(np.linalg.norm(cn, axis=1, keepdims=True), 1e-9)
    links = np.stack(links)
    J = links[:, :3, 3] * unit
    index = {n: i for i, n in enumerate(names)}
    parent = np.array([index.get(p, -1) for p in parents])
    return {
        'P': P, 'cp': cp, 'uvi': uvi, 'UV': UV, 'cn': cn, 'tri': tri, 'tmat': tmat, 'mats': mats,
        'bones': names, 'parent': parent, 'J': J, 'W': W, 'link': links, 'orphans': int(orphan.sum())
    }


if __name__ == '__main__':
    import sys
    m = load(sys.argv[1])
    np.set_printoptions(precision=3, suppress=True)
    print('verts', len(m['P']), 'tris', len(m['tri']), 'uvs', len(m['UV']), 'bbox', m['P'].min(0), m['P'].max(0))
    print('uv range', m['UV'].min(0), m['UV'].max(0))
    for i, mat in enumerate(m['mats']):
        t = m['tri'][m['tmat'] == i]
        uv = m['UV'][m['uvi'][t.reshape(-1)]]
        print(mat, 'tris', len(t), 'uv', uv.min(0), uv.max(0))
