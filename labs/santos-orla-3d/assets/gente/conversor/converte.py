"""Converte um avatar Rocketbox para o formato do lab: python3 -I converte.py <pasta do avatar> <id> <saída> [--heroi] [--crianca]"""
import argparse
import glob
import json
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import atlas  # noqa: E402
import gnt  # noqa: E402
import kit  # noqa: E402
import malha  # noqa: E402
import repoe  # noqa: E402
import rocket  # noqa: E402
import visivel  # noqa: E402


HEAD_GAIN = 2.3
L0_MAX = 8400


def kind_of(name):
    for k in ('body', 'head', 'opacity'):
        if name.lower().endswith(k):
            return k
    raise ValueError(f'material desconhecido: {name}')


def find_tex(folder, name):
    hits = [f for f in glob.glob(os.path.join(folder, 'Textures', '*')) if os.path.basename(f).lower() == name.lower()]
    if not hits:
        raise FileNotFoundError(name)
    return hits[0]


def convert(folder, ident, out, hero=False, child=False, targets=(2600, 700), quality=None, info=None, debug=False):
    fbx = [f for f in glob.glob(os.path.join(folder, 'Export', '*.fbx')) if not f.endswith('_facial.fbx')][0]
    m = rocket.load(fbx)
    r = repoe.repose(m, child=child)
    kinds = {i: kind_of(mat['name']) for i, mat in enumerate(m['mats'])}
    xf = {i: atlas.uv_xform(k) for i, k in kinds.items()}
    # o que nunca aparece na cabeça (interior da boca, fundo dos olhos) sai de todos os LODs
    tris = m['cp'][m['tri']]
    tw = r['head_w'][tris].min(1)
    tkind = np.array([kinds[i] for i in m['tmat']])
    hid = visivel.hidden(r['P'], tris, (tkind == 'head') & (tw > 0.5), (tw > 0.2) & (tkind != 'opacity'))
    v = malha.build(m, r['P'], r['W17'], xf, keep=~hid)
    eye = r['eye_w'][v['cp']][v['idx']].min(1) > 0.9
    card = np.array([kinds[i] == 'opacity' for i in v['tmat']])
    left = v['pos'][v['idx'][:, 0], 0] > 0
    base = v['idx']
    if not hero and len(base) > L0_MAX:
        # multidão: teto no LOD 0 para caber no orçamento; cabelo e olhos ficam inteiros
        whole = eye | card
        idx, _ = malha.lod(v, L0_MAX - int(whole.sum()), error=0.01, keep_tris=~whole)
        base = np.concatenate([idx, v['idx'][whole]])
    lods = [malha.finish(v, base)]
    # no LOD de longe a cabeça é medida ampliada (2,3×): sem isso o rosto fica com ~50 triângulos e desmancha
    hw = r['head_w'][v['cp']]
    centre = (v['pos'] * hw[:, None]).sum(0) / hw.sum()
    big = v['pos'] + (HEAD_GAIN - 1) * hw[:, None] * (v['pos'] - centre)
    errs = []
    for i, t in enumerate(targets):
        # cada parte tem a sua cota: olhos (senão somem), cartões de cabelo (só no L1) e o corpo,
        # sempre sem colapsar através das costuras de UV
        parts = []
        for sel in (eye & left, eye & ~left):
            if not sel.any():
                continue
            parts.append(malha.lod(v, 20, error=1.0, weights=(0.1, 1.0, 0.0), keep_tris=sel)[0] if i == 0 else malha.eye_fan(v, sel))
        if i == 0 and card.any():
            parts.append(malha.lod(v, 300, error=0.02, prune=True, weights=(0.05, 0.3, 0.0), keep_tris=card)[0])
        used = sum(len(p) for p in parts)
        w = (0.5, 1.0, 0.6) if i == 0 else (0.1, 0.2, 0.2)
        idx, err = malha.lod(v, t - used, error=(0.05, 0.1)[i], prune=i > 0, weights=w, keep_tris=~eye & ~card, pos=big if i else None)
        errs.append(err)
        done = malha.finish(v, np.concatenate([idx] + parts))
        lods.append(malha.renormal(done) if i else done)
    meta = {
        'id': ident, 'versao': 1, 'origem': os.path.basename(folder.rstrip('/')), 'ossos': kit.NAMES,
        'topo': r['meta']['topo'], 'alturaReal': r['meta']['alturaReal'], 'cabelo': r['meta']['cabelo'],
        'olhos': r['meta']['olhos'], 'alfa': 'opacity' in kinds.values(), 'textura': ident + '.webp'
    }
    if hero:
        meta['normal'] = ident + '-n.webp'
    if info:
        meta.update(info)
    os.makedirs(out, exist_ok=True)
    data = gnt.pack(meta, lods)
    open(os.path.join(out, ident + '.bin'), 'wb').write(data)

    paths = {k: find_tex(folder, m['mats'][i]['tex']['DiffuseColor']) for i, k in kinds.items()}
    master = atlas.color(paths, meta['alfa'])
    size = 1024 if hero else 512
    q = quality or (86 if hero else 80)
    tex = atlas.reduce(master, size)
    tp = os.path.join(out, ident + '.webp')
    tex.save(tp, 'WEBP', quality=q, method=6, exact=True, alpha_quality=90)
    sizes = {'bin': len(data), 'webp': os.path.getsize(tp)}
    if hero:
        npaths = {k: find_tex(folder, m['mats'][i]['tex']['NormalMap']) for i, k in kinds.items() if 'NormalMap' in m['mats'][i]['tex']}
        nm = atlas.reduce(atlas.normal(npaths), 1024, renorm=True)
        npth = os.path.join(out, ident + '-n.webp')
        nm.save(npth, 'WEBP', quality=88, method=6)
        sizes['normal'] = os.path.getsize(npth)
    rep = {
        'id': ident, 'origem': meta['origem'], 'triangulos': [len(l['idx']) for l in lods], 'vertices': [len(l['pos']) for l in lods],
        'bytes': sizes, 'topo': meta['topo'], 'alturaReal': meta['alturaReal'], 'erros': [round(float(e), 4) for e in errs], 'ocultos': int(hid.sum())
    }
    if debug:
        rep['repose'] = r['meta']
    return rep


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('folder')
    ap.add_argument('id')
    ap.add_argument('out')
    ap.add_argument('--heroi', action='store_true')
    ap.add_argument('--crianca', action='store_true')
    ap.add_argument('--debug', action='store_true')
    a = ap.parse_args()
    print(json.dumps(convert(a.folder, a.id, a.out, a.heroi, a.crianca, debug=a.debug), ensure_ascii=False, default=str))
