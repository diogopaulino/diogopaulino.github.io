"""
Converte um cão da Rocketbox (Assets/Animals/Dog_*) para o mesmo formato GNT1 da gente.

    python3 -I cao.py <Dog_X.fbx> <textura_color.tga> <id> <pasta de saída>

O esqueleto original (34 ossos) é reduzido a 17, para caber na mesma linha da textura de
ossos da multidão (crowd.js): quadril, peito, pescoço, cabeça, cauda e 4 pernas × 3 segmentos.
Os pesos de cada vértice são somados nos ossos reduzidos; a malha não muda de lugar (já vem em
metros, de pé, frente = +Z). As posições de repouso dos 17 ossos vão no cabeçalho (`ossos`),
porque quem anima (dogs.js) monta o esqueleto a partir delas.

LODs: 0 = malha original (2–3 mil triângulos), 1 ≈ 1100, 2 ≈ 380. Textura: cor 512² em WebP.
"""
import json
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gnt  # noqa: E402
import malha  # noqa: E402
import rocket  # noqa: E402

# osso reduzido: (nome, pai, osso original que dá a articulação, ossos originais somados nele)
RIG = [
    ('quadril', -1, 'Pelvis', ['Pelvis', 'Spine']),
    ('peito', 0, 'Spine1', ['Spine1', 'Spine2', 'L Clavicle', 'R Clavicle']),
    ('pescoco', 1, 'Neck1', ['Neck1', 'Neck2']),
    ('cabeca', 2, 'Head', ['Head', 'Xtra Mouth', 'Xtra Eye R', 'Xtra Eye L', 'EarR', 'Ear R', 'EarL', 'Ear L']),
    ('cauda', 0, 'Tail', ['Tail', 'Tail1', 'Tail2', 'Tail3']),
]
for lado, tag in (('E', 'L'), ('D', 'R')):
    base = len(RIG)
    RIG += [
        ('braco' + lado, 1, tag + ' UpperArm', [tag + ' UpperArm']),
        ('antebraco' + lado, base, tag + ' Forearm', [tag + ' Forearm']),
        ('mao' + lado, base + 1, tag + ' Hand', [tag + ' Hand', tag + ' Finger0']),
        ('coxa' + lado, 0, tag + ' Thigh', [tag + ' Thigh']),
        ('perna' + lado, base + 3, tag + ' Calf', [tag + ' Calf']),
        ('pe' + lado, base + 4, tag + ' Foot', [tag + ' Foot', tag + ' Toe0']),
    ]
assert len(RIG) == 17


def convert(fbx, tga, ident, out):
    m = rocket.load(fbx)
    short = [b.split(' ', 1)[1] if ' ' in b else b for b in m['bones']]
    W = np.zeros((len(m['P']), 17))
    used = set()
    ossos = []
    for k, (nome, pai, junta, fontes) in enumerate(RIG):
        for f in fontes:
            if f in short:
                W[:, k] += m['W'][:, short.index(f)]
                used.add(f)
        j = m['J'][short.index(junta)]
        ossos.append([nome, pai] + [round(float(v), 4) for v in j])
    # o que sobrar (ossos extras da raça) cai no osso reduzido mais próximo pela hierarquia original
    for i, b in enumerate(short):
        if b in used or m['W'][:, i].max() < 1e-6:
            continue
        p = int(m['parent'][i])
        while p >= 0 and short[p] not in used:
            p = int(m['parent'][p])
        alvo = next(k for k, r in enumerate(RIG) if (short[p] if p >= 0 else 'Pelvis') in r[3])
        W[:, alvo] += m['W'][:, i]
    W /= np.maximum(W.sum(1, keepdims=True), 1e-9)

    v = malha.build(m, m['P'], W, {i: (0, 0, 1, 1) for i in range(len(m['mats']))})
    lods = [malha.finish(v, v['idx'])]
    for alvo, erro in ((1100, 0.05), (380, 0.12)):
        idx, _ = malha.lod(v, alvo, error=erro, prune=alvo < 500, weights=(0.3, 1.0, 0.5))
        done = malha.finish(v, idx)
        lods.append(malha.renormal(done) if alvo < 500 else done)

    P = m['P']
    topo = float(P[:, 1].max())
    cernelha = float(P[(np.abs(P[:, 0]) < 0.03) & (np.abs(P[:, 2] - ossos[1][4]) < 0.08), 1].max())
    meta = {
        'id': ident, 'ossos': ossos, 'topo': round(topo, 4), 'cabelo': round(topo, 4),
        'cernelha': round(cernelha, 4), 'comprimento': round(float(P[:, 2].max() - P[:, 2].min()), 4),
        'olhos': {'y': ossos[3][3], 'z': ossos[3][4]}, 'alfa': False, 'textura': ident + '.webp'
    }
    data = gnt.pack(meta, lods)
    os.makedirs(out, exist_ok=True)
    with open(os.path.join(out, ident + '.bin'), 'wb') as f:
        f.write(data)
    tex = Image.open(tga).convert('RGB').resize((512, 512), Image.LANCZOS)
    tp = os.path.join(out, ident + '.webp')
    tex.save(tp, 'WEBP', quality=82, method=6)
    return {
        'id': ident, 'origem': os.path.splitext(os.path.basename(fbx))[0], 'cernelha': meta['cernelha'],
        'comprimento': meta['comprimento'], 'topo': meta['topo'],
        'triangulos': [len(l['idx']) for l in lods], 'vertices': [len(l['pos']) for l in lods],
        'bytes': {'bin': len(data), 'webp': os.path.getsize(tp), 'total': len(data) + os.path.getsize(tp)}
    }


if __name__ == '__main__':
    print(json.dumps(convert(*sys.argv[1:5]), ensure_ascii=False))
