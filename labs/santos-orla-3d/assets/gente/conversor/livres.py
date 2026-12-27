"""
Modelos livres (glTF .glb, licenças CC BY / CC0, créditos em CREDITOS.md) → o mesmo GNT1 das estátuas.

    python3 -I livres.py <modelo.glb> <id> <saída> --altura 1.6 --tri 9000 [--giro 90] [--inclina 0]
                         [--corta y0] [--senta] [--patina | --liso] [--tex 512] [--sem texto,…]

A malha é soldada, girada (frente = +Z), apoiada em y = 0, posta na altura pedida e decimada pelo
meshoptimizer. Até quatro materiais viram um atlas 2×2. `--patina` guarda só a luminância ÷ média
local (a cor é a do bronze ou da pedra, no site); `--liso` dispensa a
pelagem pintada; sem nenhuma das duas fica a cor da foto.
"""
import argparse
import json
import os
import struct
import sys

import numpy as np
from PIL import Image, ImageFilter
import io

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import atlas  # noqa: E402
import gnt  # noqa: E402
import malha  # noqa: E402
from estatuas import about  # noqa: E402

COMP = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}
WIDE = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def read(path):
    raw = open(path, 'rb').read()
    n = struct.unpack('<I', raw[12:16])[0]
    G = json.loads(raw[20:20 + n])
    B = raw[28 + n:]

    def acc(i):
        a = G['accessors'][i]
        v = G['bufferViews'][a['bufferView']]
        t, w = np.dtype(COMP[a['componentType']]), WIDE[a['type']]
        off = v.get('byteOffset', 0) + a.get('byteOffset', 0)
        st = v.get('byteStride', t.itemsize * w)
        if st == t.itemsize * w:
            return np.frombuffer(B, t, a['count'] * w, off).reshape(-1, w).copy()
        return np.stack([np.frombuffer(B, t, w, off + k * st) for k in range(a['count'])])

    def image(ref):
        if ref is None:
            return None
        v = G['bufferViews'][G['images'][G['textures'][ref['index']]['source']]['bufferView']]
        o = v.get('byteOffset', 0)
        return Image.open(io.BytesIO(B[o:o + v['byteLength']])).convert('RGBA')

    prims = []

    def walk(k, M):
        nd = G['nodes'][k]
        L = np.eye(4)
        if 'matrix' in nd:
            L = np.array(nd['matrix']).reshape(4, 4).T
        else:
            x, y, z, w = nd.get('rotation', (0, 0, 0, 1))
            L[:3, :3] = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]) * np.array(nd.get('scale', (1, 1, 1)))
            L[:3, 3] = nd.get('translation', (0, 0, 0))
        M = M @ L
        if 'mesh' in nd:
            for p in G['meshes'][nd['mesh']]['primitives']:
                a = p['attributes']
                P = acc(a['POSITION']).astype(np.float64) @ M[:3, :3].T + M[:3, 3]
                uv = acc(a['TEXCOORD_0']).astype(np.float64) if 'TEXCOORD_0' in a else np.zeros((len(P), 2))
                I = acc(p['indices']).reshape(-1, 3).astype(np.int64) if 'indices' in p else np.arange(len(P)).reshape(-1, 3)
                if np.linalg.det(M[:3, :3]) < 0:
                    I = I[:, ::-1]
                prims.append((P, uv, I, p.get('material', 0), nd.get('name', '')))
        for c in nd.get('children', ()):
            walk(c, M)
    for r in G['scenes'][G.get('scene', 0)]['nodes']:
        walk(r, np.eye(4))
    mats = []
    for m in G.get('materials', [{}]):
        b = m.get('pbrMetallicRoughness', {})
        sg = m.get('extensions', {}).get('KHR_materials_pbrSpecularGlossiness', {})
        mats.append({'nome': m.get('name', ''), 'cor': image(b.get('baseColorTexture') or sg.get('diffuseTexture')), 'fator': b.get('baseColorFactor', sg.get('diffuseFactor', [1, 1, 1, 1])), 'normal': image(m.get('normalTexture'))})
    return prims, mats


def sit(P):
    """
    Felino em pé → sentado sobre as ancas (z = rumo, y = altura; frações do comprimento L e da
    altura H). A pata de trás dobra em cadeia, do dedo para o quadril, cada junta em torno do seu
    ponto na pose original; depois o tronco gira 40° em torno da cernelha, com transição no dorso.
    A soma dos giros deixa a coxa quase deitada, a canela recuada e a sola no chão.
    """
    L, H = np.ptp(P[:, 2]), np.ptp(P[:, 1])
    z0 = P[:, 2].min()
    step = lambda x, a, b: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))
    u, h = (P[:, 2] - z0) / L, P[:, 1] / H
    rear = step(u, 0.50, 0.40)

    def turn(cu, ch, deg, w):
        ang = np.radians(deg) * w
        c, s = np.cos(ang), np.sin(ang)
        z, y = P[:, 2] - (z0 + cu * L), P[:, 1] - ch * H
        P[:, 2], P[:, 1] = z0 + cu * L + z * c - y * s, ch * H + z * s + y * c
    leg = rear * step(h, 0.58, 0.40)
    toe = P[rear * step(h, 0.09, 0.05) > 0.5]
    tu, hu = (toe[:, 2].min() - z0) / L, None
    turn(tu + 0.02, 0.05, -88, rear * step(h, 0.09, 0.045))
    hock = np.abs(h - 0.22) < 0.03
    hu = np.median(u[hock & (u < 0.45)])
    turn(hu, 0.22, 74, rear * step(h, 0.27, 0.17))
    knee = np.abs(h - 0.40) < 0.03
    ku = np.quantile(u[knee & (u < 0.45)], 0.7)
    turn(ku, 0.40, -72, rear * step(h, 0.46, 0.34))
    turn(0.27, 0.56, 46, leg)
    P[:, 0] *= 1 + 0.35 * leg
    turn(0.70, 0.72, 40, step(u, 0.72, 0.48))
    P[:, 1] = np.maximum(P[:, 1], 0.004 * H * np.sin(P[:, 0] * 40))
    return P


def convert(a):
    prims, mats = read(a.glb)
    skip = [s for s in a.sem.split(',') if s]
    prims = [p for p in prims if not any(s in p[4] or s in mats[p[3]]['nome'] for s in skip)]
    used = sorted({p[3] for p in prims}, key=lambda m: -sum(len(p[2]) for p in prims if p[3] == m))
    n = 1 if len(used) == 1 else 2 if len(used) <= 4 else 3
    cell = 2048 // n
    C, N = np.zeros((2048, 2048, 3), np.uint8), np.zeros((2048, 2048, 3), np.uint8)
    N[:] = (128, 128, 255)
    P, U, I = [], [], []
    k = 0
    for q in prims:
        s = used.index(q[3])
        x, y = s % n, s // n
        uv = q[1] - np.floor(q[1].min(0)) if q[1].max() - q[1].min() <= 1.001 else q[1] % 1
        uv = uv.clip(0, 1)
        pad = 4 / 2048 if n > 1 else 0
        U.append(np.stack([(x + uv[:, 0]) / n * (1 - 0) + pad * (1 - 2 * uv[:, 0]), 1 - (y + uv[:, 1]) / n - pad * (1 - 2 * uv[:, 1])], 1))
        P.append(q[0])
        I.append(q[2] + k)
        k += len(q[0])
    for s, m in enumerate(used[:n * n]):
        x, y = s % n * cell, s // n * cell
        f = np.array(mats[m]['fator'][:3]) ** (1 / 2.2)
        im = mats[m]['cor']
        C[y:y + cell, x:x + cell] = (np.asarray(im.convert('RGB').resize((cell, cell), Image.LANCZOS)) if im else 255) * f
        if mats[m]['normal']:
            N[y:y + cell, x:x + cell] = np.asarray(mats[m]['normal'].convert('RGB').resize((cell, cell), Image.LANCZOS))
    P, U, I = np.concatenate(P), np.concatenate(U), np.concatenate(I)
    P = P @ about((0, 0, 1), a.rola).T @ about((1, 0, 0), a.inclina).T @ about((0, 1, 0), a.giro).T
    lo, hi = P.min(0), P.max(0)
    if a.corta:
        keep = (P[I][:, :, 1] > lo[1] + a.corta * (hi[1] - lo[1])).all(1)
        I = I[keep]
        lo, hi = P[np.unique(I)].min(0), P[np.unique(I)].max(0)
    c = (lo + hi) / 2
    P = (P - [c[0], lo[1], c[2]]) * a.altura / (hi[1] - lo[1])
    if a.senta:
        P = sit(P)
    # normais por posição soldada, com o peso da área
    key = np.round(P / a.altura * 20000).astype(np.int64)
    _, w = np.unique(key, axis=0, return_inverse=True)
    w = w.reshape(-1)
    fn = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]])
    acc = np.zeros((w.max() + 1, 3))
    for j in range(3):
        np.add.at(acc, w[I[:, j]], fn)
    nor = (acc / np.maximum(np.linalg.norm(acc, axis=1, keepdims=True), 1e-20))[w]
    # solda também os vértices iguais em posição e UV, para o decimador poder colapsar
    both = np.concatenate([key, np.round(U * 8192).astype(np.int64)], 1)
    _, first, inv = np.unique(both, axis=0, return_index=True, return_inverse=True)
    inv = inv.reshape(-1)
    I = inv[I]
    I = I[(I[:, 0] != I[:, 1]) & (I[:, 1] != I[:, 2]) & (I[:, 0] != I[:, 2])]
    v = {'pos': P[first], 'nor': nor[first], 'uv': U[first], 'w': np.eye(2)[np.zeros(len(first), int)], 'idx': I}
    lods = []
    for t in (a.tri, max(700, a.tri // 6)):
        idx, err = malha.lod(v, t, error=0.2, prune=True, weights=(0.25, 0.25, 0.0))
        if len(idx) > t * 1.3:
            idx, err = malha.lod(v, t, error=0.3, prune=True, permissive=True, weights=(0.15, 0.05, 0.0))
        lods.append(malha.finish(v, idx))
    meta = {'id': a.id, 'topo': a.altura, 'textura': a.id + '-p.webp', 'normal': a.id + '-n.webp', 'cabelo': 2, 'alfa': False}
    has = any(mats[m]['normal'] for m in used)
    if not has:
        del meta['normal']
    os.makedirs(a.out, exist_ok=True)
    open(f'{a.out}/{a.id}.bin', 'wb').write(gnt.pack(meta, lods))
    img = Image.fromarray(C)
    if a.patina:
        L = img.convert('L').resize((1024, 1024), Image.LANCZOS)
        c = np.asarray(L, float) / 255
        near = np.asarray(L.filter(ImageFilter.GaussianBlur(24)), float) / 255
        img = Image.fromarray((np.clip(0.8 * ((c + 0.12) / (near + 0.12)) ** 0.8, 0.3, 1) * 255).astype(np.uint8))
    if a.liso:
        img = Image.new('L', (64, 64), 205)
    (img if a.liso else img.resize((a.tex, a.tex), Image.LANCZOS)).save(f'{a.out}/{a.id}-p.webp', 'WEBP', quality=80, method=6)
    if has:
        atlas.reduce(Image.fromarray(N), a.tex, renorm=True).save(f'{a.out}/{a.id}-n.webp', 'WEBP', quality=84, method=6)
    sz = sum(os.path.getsize(f'{a.out}/{a.id}{e}') for e in ('.bin', '-p.webp', '-n.webp') if os.path.exists(f'{a.out}/{a.id}{e}'))
    print(a.id, 'mats', [mats[m]['nome'] for m in used], 'tri', len(I), [len(l['idx']) for l in lods], 'KB', sz // 1024, 'caixa', np.round(np.ptp(lods[0]['pos'], axis=0), 2))


if __name__ == '__main__':
    p = argparse.ArgumentParser()
    p.add_argument('glb'), p.add_argument('id'), p.add_argument('out')
    p.add_argument('--altura', type=float, default=1.0)
    p.add_argument('--tri', type=int, default=9000)
    p.add_argument('--tex', type=int, default=512)
    for k in ('giro', 'inclina', 'rola', 'corta'):
        p.add_argument('--' + k, type=float, default=0)
    p.add_argument('--patina', action='store_true')
    p.add_argument('--senta', action='store_true')
    p.add_argument('--liso', action='store_true')
    p.add_argument('--sem', default='')
    convert(p.parse_args())
