"""Junta o render em arquivos do lab: placa em dois tamanhos, atlas de cada pessoa, sonda de luz e verso.  pack.py <saida> <labs/truco>"""
import sys, os, json
import numpy as np
from PIL import Image
import cv2
src, lab = sys.argv[1], sys.argv[2] + '/assets/'; COL = 5
QUADROS = dict(pisca=2, zap=2, copas=2, espadilha=2, ouros=2, ri=2, aflito=2, grita=2, fala=2, desconfia=1, baixo=1, esq=1, dir=1)
ordem, q = [], {}
for e, n in QUADROS.items(): q[e] = list(range(len(ordem), len(ordem) + n)); ordem += [(e, i) for i in range(n)]
G = dict(quadros=q, total=len(ordem), colunas=COL)
for nome, menor in (('wide', 1600), ('tall', 900)):
    d = f'{src}/{nome}/'
    if not os.path.exists(d + 'placa.png'): print('falta', nome); continue
    P = Image.open(d + 'placa.png').convert('RGB'); info = json.load(open(d + 'info.json'))
    for i, r in enumerate(info.pop('copos', [])):
        q = Image.open(f'{d}copo-{i}.png').convert('RGB'); m = np.minimum.outer(np.minimum(np.arange(q.height), np.arange(q.height)[::-1]), np.full(q.width, 1e9)); m = np.minimum(m, np.minimum(np.arange(q.width), np.arange(q.width)[::-1])[None]); P.paste(q, r[:2], Image.fromarray((np.clip(m / 14, 0, 1) * 255).astype('u1')))
    G[nome] = dict(size=P.size, gente=info)
    P.save(f'{lab}boteco-{nome}.webp', quality=86, method=6); P.resize((menor, round(menor * P.height / P.width)), Image.LANCZOS).save(f'{lab}boteco-{nome}-{menor}.webp', quality=84, method=6)
    for k, b in info.items():
        r, m = b['rosto'], b['mao']; w, h, mw, mh = r[2] - r[0], r[3] - r[1], m[2] - m[0], m[3] - m[1]; lin = -(-len(ordem) // COL)
        A = Image.new('RGB', (max(w * COL, mw), h * lin + mh * 3))
        for i, (e, n) in enumerate(ordem):
            f = f'{d}{k}-{e}-{n}.png'; A.paste(Image.open(f).convert('RGB') if os.path.exists(f) else P.crop(r), (i % COL * w, i // COL * h))
        for i in range(3):
            f = f'{d}{k}-mao-{2 - i}.png'; A.paste(Image.open(f).convert('RGB') if os.path.exists(f) else P.crop(m), (0, h * lin + i * mh))
        A.save(f'{lab}gente-{k}-{nome}.webp', quality=86, method=6)
json.dump(G, open(lab + 'gente.json', 'w'), separators=(',', ':'))
if os.path.exists(src + '/wide/sonda.hdr'):
    s = cv2.imread(src + '/wide/sonda.hdr', cv2.IMREAD_UNCHANGED)[:, :, ::-1]; s = cv2.resize(s, (128, 64), interpolation=cv2.INTER_AREA)
    # o centro da imagem do Blender olha para o fundo da sala; no three.js isso fica a um quarto da volta
    s = np.roll(s, -32, 1)[::-1]; np.dstack([np.clip(s, 0, 200), np.ones(s.shape[:2])]).astype('<f2').tofile(lab + 'luz.bin')
Image.open(os.path.dirname(os.path.abspath(__file__)) + '/art/verso.png').convert('RGB').resize((512, 716), Image.LANCZOS).save(lab + 'verso.webp', quality=82, method=6)
