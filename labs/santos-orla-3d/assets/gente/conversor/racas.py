"""
Outras raças a partir dos dois cães da Rocketbox (beagle e pastor), no formato de `cao.py`.

    python3 -I racas.py <pasta Assets/Animals> <pasta de saída> [raça …]

A biblioteca só tem dois cães. Cada raça abaixo é o cão de base esculpido de novo:

    pernas      y' = k·y abaixo da linha do peito, translação acima (dachshund, pug)
    tronco      z' = comprimento·z entre quadril e ombro, com transição suave; x' = largura·x
    focinho     z' = olho + f·(z − olho) à frente do olho, só no que pertence à cabeça
    orelhas     escala e giro em torno da raiz, pelos pesos dos ossos da orelha
    pelo longo  deslocamento na normal com ruído em 3D, fora do rosto e das patas
    altura      escala final para a cernelha da raça (média do padrão da CBKC)

A mesma função de espaço vale para vértices e articulações, então os pesos continuam certos. A
pelagem é pintada sobre a posição 3D de cada texel (rasterização do UV) e recebe por cima o
desenho de pelo da foto original (luminância ÷ média local). Olhos, nariz e boca ficam originais.
"""
import json
import os
import sys

import numpy as np
from PIL import Image, ImageFilter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cao  # noqa: E402
import gnt  # noqa: E402
import malha  # noqa: E402
import rocket  # noqa: E402

SIZE = 512
BASE = {
    'beagle': ('Dog_Beagle_01', 'beagle_color.tga', [(320, 600, 448, 768)], [(299, 78), (469, 78)]),
    'pastor': ('Dog_GermanShepard_01', 'shepherd_dog_color.tga', [(0, 0, 290, 68), (0, 694, 290, 768)], [(80, 291), (77, 471)])
}


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def noise(p, f, seed=0):
    """Ruído de valor suave em 3D, de −1 a 1."""
    q = p * f + seed * 17.3
    i = np.floor(q).astype(np.int64)
    t = q - i
    t = t * t * (3 - 2 * t)
    out = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                h = (i[..., 0] + dx) * 374761393 + (i[..., 1] + dy) * 668265263 + (i[..., 2] + dz) * 2147483647
                h = (h ^ (h >> 13)) * 1274126177 & 0x7fffffff
                w = (t[..., 0] if dx else 1 - t[..., 0]) * (t[..., 1] if dy else 1 - t[..., 1]) * (t[..., 2] if dz else 1 - t[..., 2])
                out = out + w * ((h % 65536) / 32768 - 1)
    return out


def hexa(c):
    return np.array([(c >> 16) & 255, (c >> 8) & 255, c & 255], dtype=np.float64) / 255


# n = coordenadas normalizadas do texel: x (lado, 1 = borda), y (0 chão, 1 dorso), z (0 cauda, 1 peito)
def mix(a, b, w):
    return a + (b - a) * np.asarray(w)[..., None]


def solid(back, belly, face=None):
    def f(n, p):
        c = mix(hexa(belly), hexa(back), step(0.35, 0.85, n['y'] + 0.06 * noise(p, 18)))
        if face is not None:
            c = mix(c, hexa(face), n['muzzle'])
        return c
    return f


def husky(n, p):
    j = 0.05 * noise(p, 22) + 0.04 * noise(p, 60, 3)
    c = mix(hexa(0xf1efea), hexa(0x4b4f56), step(0.52, 0.72, n['y'] + j - 0.1 * n['head']))
    crown = n['head'] * step(0.35, 0.6, n['hy'] + j) * (1 - n['muzzle'])
    return mix(mix(c, hexa(0xf4f2ee), n['head'] * 0.95), hexa(0x3d4147), crown)


def collie(n, p):
    j = 0.05 * noise(p, 14) + 0.03 * noise(p, 50, 3)
    white = np.maximum(step(0.80, 0.90, n['z'] + j) * (1 - n['head']), 1 - step(0.3, 0.42, n['y'] + j))
    white = np.maximum(white, n['head'] * np.maximum(n['muzzle'], 1 - step(0.10, 0.2, np.abs(n['x']) + j)))
    return mix(hexa(0x26262b), hexa(0xf0eee9), white)


def dachs(n, p):
    c = mix(hexa(0x7a4a2c), hexa(0x5e371f), step(0.5, 1, n['y'] + 0.1 * noise(p, 16)))
    return mix(c, hexa(0x3a2014), 0.55 * n['muzzle'])


BREEDS = {
    'caramelo': dict(base='pastor', altura=0.50, largura=0.90, comprimento=0.96, orelha=(0.86, 0.35), coat=solid(0xa9784a, 0xcaa980, 0x8a6240), cauda=0.5),
    'labrador': dict(base='beagle', altura=0.57, largura=1.06, comprimento=1.10, orelha=(0.72, 0), focinho=1.06, coat=solid(0xd3bf98, 0xe4dac4)),
    'chocolate': dict(base='beagle', altura=0.55, largura=1.06, comprimento=1.10, orelha=(0.72, 0), focinho=1.06, coat=solid(0x43291d, 0x4f3426)),
    'salsicha': dict(base='beagle', altura=0.235, largura=0.98, comprimento=1.42, pernas=0.50, orelha=(0.95, 0), focinho=1.22, coat=dachs),
    'pug': dict(base='beagle', altura=0.30, largura=1.24, comprimento=0.86, pernas=0.86, orelha=(0.55, 0), focinho=0.34, cabeca=1.08, coat=solid(0xd2b48a, 0xdcc6a2, 0x1d1917), cauda=1.9),
    'husky': dict(base='pastor', altura=0.57, largura=1.10, comprimento=0.92, orelha=(0.80, 0), pelo=0.012, coat=husky, cauda=1.5),
    'collie': dict(base='pastor', altura=0.51, largura=1.02, comprimento=0.98, orelha=(0.82, 0.5), pelo=0.018, coat=collie),
    'poodle': dict(base='beagle', altura=0.30, largura=1.16, comprimento=0.84, orelha=(1.0, 0), focinho=0.72, cabeca=1.12, pelo=0.026, crespo=True, coat=solid(0xf3f0ea, 0xf7f5f1), cauda=1.0),
}


def texel_positions(m, uvs, P, W):
    """Posição 3D e peso da cabeça em cada texel (rasteriza os triângulos no UV)."""
    pos = np.zeros((SIZE, SIZE, 3))
    head = np.zeros((SIZE, SIZE))
    hit = np.zeros((SIZE, SIZE), dtype=bool)
    for t in m['tri']:
        uv = uvs[t] * SIZE
        v = m['cp'][t]
        x0, y0 = np.floor(uv.min(0) - 1).astype(int)
        x1, y1 = np.ceil(uv.max(0) + 1).astype(int)
        x0, y0, x1, y1 = max(0, x0), max(0, y0), min(SIZE - 1, x1), min(SIZE - 1, y1)
        if x1 < x0 or y1 < y0:
            continue
        X, Y = np.meshgrid(np.arange(x0, x1 + 1) + 0.5, np.arange(y0, y1 + 1) + 0.5)
        a, b, c = uv
        d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
        if abs(d) < 1e-9:
            continue
        l0 = ((b[1] - c[1]) * (X - c[0]) + (c[0] - b[0]) * (Y - c[1])) / d
        l1 = ((c[1] - a[1]) * (X - c[0]) + (a[0] - c[0]) * (Y - c[1])) / d
        l2 = 1 - l0 - l1
        inside = (l0 > -0.15) & (l1 > -0.15) & (l2 > -0.15)
        strict = (l0 >= 0) & (l1 >= 0) & (l2 >= 0)
        sub = (slice(y0, y1 + 1), slice(x0, x1 + 1))
        put = inside & (strict | ~hit[sub])
        q = l0[..., None] * P[v[0]] + l1[..., None] * P[v[1]] + l2[..., None] * P[v[2]]
        pos[sub][put] = q[put]
        head[sub][put] = (l0 * W[v[0]] + l1 * W[v[1]] + l2 * W[v[2]])[put]
        hit[sub] |= strict
    return pos, head, hit


def convert(animals, name, out):
    spec = BREEDS[name]
    folder, tga, mouth, eyes = BASE[spec['base']]
    m = rocket.load(f'{animals}/{folder}/Export/{folder}.fbx')
    short = [b.split(' ', 1)[1] if ' ' in b else b for b in m['bones']]
    col = {n: m['W'][:, i] for i, n in enumerate(short)}
    J = {n: m['J'][i].copy() for i, n in enumerate(short)}
    P = m['P'].copy()
    # volta às mesmas pessoas (pesos) de cao.py
    W = np.zeros((len(P), 17))
    used = set()
    for k, (_, _, _, fontes) in enumerate(cao.RIG):
        for f in fontes:
            if f in col:
                W[:, k] += col[f]
                used.add(f)
    for i, b in enumerate(short):
        if b in used or m['W'][:, i].max() < 1e-6:
            continue
        p = int(m['parent'][i])
        while p >= 0 and short[p] not in used:
            p = int(m['parent'][p])
        W[:, next(k for k, r in enumerate(cao.RIG) if (short[p] if p >= 0 else 'Pelvis') in r[3])] += m['W'][:, i]
    W /= np.maximum(W.sum(1, keepdims=True), 1e-9)
    wh, wt = W[:, 3], W[:, 4]
    ear = sum((col[n] for n in ('EarR', 'Ear R', 'EarL', 'Ear L') if n in col), np.zeros(len(P)))

    hipz, shz = J['Pelvis'][2], J['L UpperArm'][2]
    chest = J['L UpperArm'][1]
    headj = J['Head'].copy()
    P0 = P.copy()
    uv = m['UV'][m['uvi']].copy()
    uv[:, 1] = 1 - uv[:, 1]
    pos, head, hit = texel_positions(m, uv, P0, wh)
    # posição 3D dos olhos pelo lugar deles na foto
    eyes = [pos[int(v * SIZE / 768), int(u * SIZE / 768)].copy() for u, v in eyes]
    eye = np.mean(eyes, 0)

    # orelhas (raiz = topo da região da orelha, mais perto do eixo)
    esc, tomba = spec.get('orelha', (1, 0))
    if ear.max() > 0.2:
        for sg in (1, -1):
            sel = (ear > 0.05) & (P[:, 0] * sg > 0)
            root = P[sel & (ear < 0.6)].mean(0) if (sel & (ear < 0.6)).any() else P[sel].mean(0)
            q = (P[sel] - root) * (1 + (esc - 1) * ear[sel, None])
            if tomba:
                # ponta caída: dobra a metade de cima para fora
                h = np.clip(q[:, 1] / max(q[:, 1].max(), 1e-3) - 0.35, 0, 1) * tomba * 2.2
                y = q[:, 1].copy()
                q[:, 1] = y * np.cos(h)
                q[:, 0] += sg * y * np.sin(h) * 0.5
                q[:, 2] += y * np.sin(h) * 0.4
            P[sel] = root + q
    # focinho e cabeça
    f = spec.get('focinho', 1)
    ahead = np.maximum(0, P[:, 2] - eye[2]) * wh * (1 - np.clip(ear * 2, 0, 1))
    P[:, 2] += ahead * (f - 1)
    k = spec.get('cabeca', 1)
    P += (P - headj) * (k - 1) * wh[:, None]
    # cauda
    a = spec.get('cauda', 0)
    if a:
        q = P - J['Tail']
        # enrola: o giro cresce ao longo do comprimento
        far = np.clip(np.linalg.norm(q, axis=1) / np.linalg.norm(q[wt > 0.5], axis=1).max(), 0, 1)
        g = -a * (0.35 + 0.65 * far) * wt
        c, s = np.cos(g), np.sin(g)
        P[:, 1] = J['Tail'][1] + q[:, 1] * c - q[:, 2] * s * -1 * -1
        P[:, 2] = J['Tail'][2] + q[:, 1] * s + q[:, 2] * c

    def space(p):
        p = p.copy()
        kl = spec.get('pernas', 1)
        line = chest * 0.92
        p[..., 1] = np.where(p[..., 1] < line, p[..., 1] * kl, p[..., 1] - line * (1 - kl))
        L = spec.get('comprimento', 1)
        z = p[..., 2]
        body = shz - hipz
        t = np.clip((z - hipz) / body, 0, 1)
        p[..., 2] = z + body * (L - 1) * (t - 0.5)
        w = spec.get('largura', 1)
        p[..., 0] = p[..., 0] * (1 + (w - 1) * step(line * 0.35, line * 1.05, p[..., 1] / max(kl, 0.4)))
        return p

    P = space(P)
    J = {n: space(v[None])[0] for n, v in J.items()}
    # pelo longo
    fur = spec.get('pelo', 0)
    if fur:
        N = np.zeros_like(P)
        tri = m['cp'][m['tri']]
        fn = np.cross(P[tri[:, 1]] - P[tri[:, 0]], P[tri[:, 2]] - P[tri[:, 0]])
        for c in range(3):
            np.add.at(N, tri[:, c], fn)
        weld = malha.weld(m['P'])
        S = np.zeros((weld.max() + 1, 3))
        np.add.at(S, weld, N)
        N = S[weld]
        N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
        face = wh * step(eye[2] - 0.02, eye[2] + 0.03, P0[:, 2]) * (0.75 if spec.get('crespo') else 1)
        paws = 1 - step(0.02, 0.10, P0[:, 1]) * 1.0
        amt = fur * (1 - face) * (1 - 0.8 * paws) * (1 - 0.7 * np.clip(ear * 2, 0, 1) * (0 if spec.get('crespo') else 1))
        r = noise(P0, 70 if spec.get('crespo') else 34, 5) * 0.45 + noise(P0, 24, 7) * 0.25
        P += N * (amt * (1 + r))[:, None]

    wither = P0[(np.abs(P0[:, 0]) < 0.03) & (np.abs(P0[:, 2] - m['J'][short.index('Spine1')][2]) < 0.08), 1].max()
    wither = space(np.array([[0, wither, 0]]))[0, 1]
    scale = spec['altura'] / wither
    P *= scale
    J = {n: v * scale for n, v in J.items()}
    ossos = [[nome, pai] + [round(float(v), 4) for v in J[junta]] for nome, pai, junta, _ in cao.RIG]

    v = malha.build(m, P, W, {i: (0, 0, 1, 1) for i in range(len(m['mats']))})
    lods = [malha.finish(v, v['idx'])]
    for alvo, erro in ((1100, 0.05), (380, 0.12)):
        idx, _ = malha.lod(v, alvo, error=erro, prune=alvo < 500, weights=(0.3, 1.0, 0.5))
        done = malha.finish(v, idx)
        lods.append(malha.renormal(done) if alvo < 500 else done)

    # pelagem
    orig = np.asarray(Image.open(f'{animals}/{folder}/Textures/{tga}').convert('RGB').resize((SIZE, SIZE), Image.LANCZOS), dtype=np.float64) / 255
    lum = orig @ [0.3, 0.59, 0.11]
    near = np.asarray(Image.fromarray((np.clip(lum, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(5)), dtype=np.float64) / 255
    detail = np.clip((lum + 0.06) / (near + 0.06), 0.62, 1.4)
    # as manchas do beagle somem: ali o desenho do pelo vem só do ruído
    if spec['base'] == 'beagle':
        spot = ((np.ptp(orig, axis=-1) > 0.13) | (lum < 0.33)) & (head < 0.4)
        spot = Image.fromarray((spot * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(9)).filter(ImageFilter.GaussianBlur(5))
        detail = 1 + (detail - 1) * (1 - np.asarray(spot) / 255) * 0.8
    top = P0[wh < 0.3][:, 1].max()
    n = {
        'x': pos[..., 0] / 0.1, 'y': pos[..., 1] / top, 'z': (pos[..., 2] - hipz) / (shz - hipz) * 0.85,
        'head': step(0.3, 0.7, head), 'hy': (pos[..., 1] - headj[1] + 0.06) / 0.16,
        'muzzle': step(0.3, 0.7, head) * step(eye[2] - 0.005, eye[2] + 0.03, pos[..., 2])
    }
    curl = 1 + (0.10 * noise(pos, 160, 1) + 0.08 * noise(pos, 70, 2) if spec.get('crespo') else 0.05 * noise(pos * [1, 1, 0.35], 220, 1))
    paint = spec['coat'](n, pos) * (detail * curl)[..., None]
    # nariz, olhos, boca e almofadas ficam da foto
    keep = np.zeros((SIZE, SIZE))
    tip = P0[wh > 0.8]
    tip = tip[tip[:, 2].argmax()]
    keep = np.maximum(keep, 1 - step(0.016, 0.024, np.linalg.norm(pos - tip, axis=-1)))
    for e in eyes:
        keep = np.maximum(keep, 1 - step(0.011, 0.019, np.linalg.norm(pos - e, axis=-1)))
    for x0, y0, x1, y1 in mouth:
        s = SIZE / 768
        keep[int(y0 * s):int(np.ceil(y1 * s)), int(x0 * s):int(np.ceil(x1 * s))] = 1 if spec['base'] == 'pastor' else head[int(y0 * s):int(np.ceil(y1 * s)), int(x0 * s):int(np.ceil(x1 * s))] > 0.5
    img = np.clip(paint * (1 - keep[..., None]) + orig * keep[..., None], 0, 1)
    fill = img[hit].mean(0)
    img = np.where((hit | (np.abs(pos).sum(-1) > 0))[..., None], img, fill)
    os.makedirs(out, exist_ok=True)
    tex = os.path.join(out, name + '.webp')
    Image.fromarray((img * 255).astype(np.uint8)).save(tex, 'WEBP', quality=80, method=6)

    topo = float(P[:, 1].max())
    meta = {
        'id': name, 'ossos': ossos, 'topo': round(topo, 4), 'cabelo': round(topo, 4), 'cernelha': spec['altura'],
        'comprimento': round(float(np.ptp(P[:, 2])), 4), 'olhos': {'y': ossos[3][3], 'z': ossos[3][4]}, 'alfa': False, 'textura': name + '.webp'
    }
    data = gnt.pack(meta, lods)
    with open(os.path.join(out, name + '.bin'), 'wb') as fh:
        fh.write(data)
    return {'id': name, 'cernelha': spec['altura'], 'comprimento': meta['comprimento'], 'triangulos': [len(q['idx']) for q in lods], 'bytes': len(data) + os.path.getsize(tex)}


if __name__ == '__main__':
    for breed in sys.argv[3:] or BREEDS:
        print(json.dumps(convert(sys.argv[1], breed, sys.argv[2]), ensure_ascii=False))
