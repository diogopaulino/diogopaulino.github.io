"""
Escreve o .bin de um avatar ("GNT1").

    bytes 0–3   'GNT1'
    bytes 4–7   uint32 LE: tamanho N do cabeçalho JSON (UTF-8, completado com espaços até múltiplo de 4)
    bytes 8…    JSON, depois os buffers; os deslocamentos do JSON contam a partir de 8 + N

Por LOD, nesta ordem: pos uint16×3, uv uint16×2, idx uint16×3 (por triângulo), nor int8×3,
osso uint8×2, peso uint8; cada LOD termina alinhado em 4 bytes.

    posição  p = min + q·(max − min)/65535      (bbox no cabeçalho, comum aos LODs)
    uv       u = q/65535                        (v para cima, como no three com flipY)
    normal   n = q/127
    pesos    w_a = q/255, w_b = 1 − w_a         (ossos a e b na ordem do kit)
"""
import json
import struct

import numpy as np


def pack(meta, lods, bbox=None):
    allp = np.concatenate([l['pos'] for l in lods])
    lo = allp.min(0) if bbox is None else np.array(bbox[0])
    hi = allp.max(0) if bbox is None else np.array(bbox[1])
    chunks = []
    off = 0
    desc = []
    for l in lods:
        n, t = len(l['pos']), len(l['idx'])
        assert n <= 65535
        q = np.round((l['pos'] - lo) / (hi - lo) * 65535).clip(0, 65535).astype('<u2')
        uv = np.round(l['uv'].clip(0, 1) * 65535).astype('<u2')
        idx = l['idx'].astype('<u2')
        nor = np.round(l['nor'] * 127).clip(-127, 127).astype('i1')
        bones = l['bones'].astype('u1')
        w = np.round(l['w0'] * 255).clip(0, 255).astype('u1')
        d = {'vertices': n, 'triangulos': t}
        for name, arr in (('pos', q), ('uv', uv), ('idx', idx), ('nor', nor), ('osso', bones), ('peso', w)):
            raw = arr.tobytes()
            d[name] = off
            chunks.append(raw)
            off += len(raw)
        padn = (-off) % 4
        if padn:
            chunks.append(b'\0' * padn)
            off += padn
        desc.append(d)
    head = dict(meta)
    head['bbox'] = [round(float(x), 5) for x in list(lo) + list(hi)]
    head['lods'] = desc
    js = json.dumps(head, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    js += b' ' * ((-len(js)) % 4)
    return b'GNT1' + struct.pack('<I', len(js)) + js + b''.join(chunks)
