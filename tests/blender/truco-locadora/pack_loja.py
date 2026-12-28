"""Junta os renders da locadora em arquivos do lab.  pack_loja.py <saida> <capas> <labs/locadora-1994> [provisorio]
Placas em dois tamanhos, capa e lombada lado a lado, folhas de cada pessoa e a sonda de luz."""
import sys, os, json, glob
import numpy as np
from PIL import Image
from multiprocessing import Pool
import cv2
src, capas, lab = sys.argv[1] + '/', sys.argv[2] + '/', sys.argv[3] + '/assets/'
QUADROS = ['pisca', 'fala', 'ri', 'bravo', 'duvida']
os.makedirs(lab + 'capas', exist_ok=True); os.makedirs(lab + 'gente', exist_ok=True)
def placa(n):
    if not os.path.exists(src + n + '.png'): return
    im = Image.open(src + n + '.png').convert('RGB'); im = im if im.width == 2560 else im.resize((2560, {'balcao': 2100, 'parede': 1600}[n]), Image.LANCZOS)
    menor = dict(balcao=1400, parede=1600)[n]; im.save(lab + n + '.webp', quality=84, method=6); im.resize((menor, round(menor * im.height / 2560)), Image.LANCZOS).save(lab + f'{n}-{menor}.webp', quality=82, method=6)
def capa(f):
    n = os.path.basename(f)[:-4]; a, b = Image.open(f).convert('RGB'), Image.open(capas + n + '-lombada.png').convert('RGB'); o = Image.new('RGB', (552, 800)); o.paste(a, (0, 0)); o.paste(b, (440, 0)); o.save(lab + f'capas/{n}.webp', quality=80, method=6)
def pessoa(k):
    d = src + 'gente/'; op = lambda n: Image.open(f'{d}{k}-{n}.png').convert('RGBA')
    op('corpo').save(lab + f'gente/{k}-corpo.webp', quality=86, method=6, alpha_quality=95)
    qs = [op(f'{e}-{i}') for e in QUADROS for i in (0, 1)]; w, h = qs[0].size; o = Image.new('RGBA', (w * 5, h * 2))
    # borda esfumada: o recorte se dissolve no corpo, sem emenda
    m = np.minimum.outer(np.minimum(np.arange(h), np.arange(h)[::-1]), np.full(w, 1e9)); m = np.clip(np.minimum(m, np.minimum(np.arange(w), np.arange(w)[::-1])[None]) / (w * .14), 0, 1)
    for i, q in enumerate(qs): a = np.array(q); a[..., 3] = (a[..., 3] * m).astype('u1'); o.paste(Image.fromarray(a), (i % 5 * w, i // 5 * h))
    o.save(lab + f'gente/{k}-rosto.webp', quality=86, method=6, alpha_quality=90)
    ps = [op(f'{t}-{i}') for t in ('passo', 'volta') for i in range(8) if os.path.exists(f'{d}{k}-{t}-{i}.png')]; w, h = ps[0].size; o = Image.new('RGBA', (w * 8, h * 2))
    for i in range(16): o.paste(ps[i % len(ps)], (i % 8 * w, i // 8 * h))
    o.save(lab + f'gente/{k}-passos.webp', quality=80, method=6, alpha_quality=85); return k, json.load(open(d + k + '.json'))
if __name__ == '__main__':
    with Pool(3) as p:
        p.map(placa, ['balcao', 'parede']); p.map(capa, [f for f in glob.glob(capas + '*.png') if 'lombada' not in f])
        info = dict(p.map(pessoa, sorted(os.path.basename(f)[:-5] for f in glob.glob(src + 'gente/*.json'))))
    json.dump(info, open(lab + 'gente.json', 'w'), separators=(',', ':'))
    if os.path.exists(src + 'sonda.hdr'):
        s = cv2.imread(src + 'sonda.hdr', cv2.IMREAD_UNCHANGED)[:, :, ::-1]; s = cv2.resize(s, (128, 64), interpolation=cv2.INTER_AREA); s = np.roll(s, -32, 1)[::-1]
        np.dstack([np.clip(s, 0, 200), np.ones(s.shape[:2])]).astype('<f2').tofile(lab + 'luz.bin')
    print(sum(os.path.getsize(f) for f in glob.glob(lab + '**/*.*', recursive=True)) // 1024, 'KB')
