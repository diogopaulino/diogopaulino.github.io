"""Recorta e comprime os renders de assets/raw para WebP e escreve parts.js com a
posição de cada peça na tela. Uso: python pack.py [pasta do Fluent Emoji 3D]"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

BASE = Path(__file__).resolve().parents[1] / 'assets'
RAW = BASE / 'raw'
SETS = 'train station rail cafe counter bread milk water bill street window dog stage crowd notebook bottle'.split()
CAST = 'nina theo iris leo'.split()
CITIES = 'us en es fr de it ja ko zh'.split()
MOODS = 'idle happy think sad cool blink'.split()
WORDS = {
    'ola': '1f44b', 'obrigado': '1f64f', 'por-favor': '1f97a', 'adeus': '1f6eb', 'sim': '1f44d', 'nao': '1f645-200d-2642-fe0f',
    'manha': '1f305', 'noite': '1f303', 'amigo': '1f46b', 'familia': '1f468-200d-1f469-200d-1f467', 'amor': '2764-fe0f', 'feliz': '1f604',
    'bonito': '1f33a', 'agua': '1f4a7', 'comida': '1f958', 'comer': '1f37d-fe0f', 'beber': '1f964', 'leite': '1f95b', 'pao': '1f35e',
    'conta': '1f9fe', 'tempo': '23f0', 'trabalho': '1f4bc', 'escola': '1f3eb', 'casa': '1f3e1', 'trem': '1f686', 'rua': '1f6e3-fe0f',
    'quarto': '1f6cf-fe0f', 'ajuda': '1f6df', 'banheiro': '1f6bb', 'livro': '1f4d6', 'musica': '1f3b5', 'cachorro': '1f436', 'gato': '1f431',
    'vermelho': '1f534', 'grande': '1f418', 'pequeno': '1f401', 'bom': '1f44c', 'brain': '1f9e0', 'mic': '1f399-fe0f', 'bubbles': '1fae7',
    'flame': '1f525', 'star': '2b50', 'trophy': '1f3c6', 'lock': '1f512', 'moon': '1f315', 'notes': '1f3b6',
    'target': '1f3af', 'chat': '1f4ac', 'globe': '1f30d', 'gem': '1f48e'
}


def load(name, size):
    return Image.open(RAW / f'{name}.png').convert('RGBA').resize(size, Image.LANCZOS)


def save(image, path, quality=80):
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path, 'WEBP', quality=quality, alpha_quality=88, method=6)


def crop(image, pad=2):
    x0, y0, x1, y1 = image.getchannel('A').point(lambda v: 255 if v > 6 else 0).getbbox()
    box = max(0, x0 - pad), max(0, y0 - pad), min(image.width, x1 + pad), min(image.height, y1 + pad)
    return image.crop(box), box


parts = {}
for name in SETS:
    piece, (x0, y0, x1, y1) = crop(load(name, (1040, 960)))
    save(piece, BASE / f'{name}.webp')
    parts[name] = [round(v, 1) for v in (x0 / 2 - 60, y0 / 2 - 40, (x1 - x0) / 2, (y1 - y0) / 2)]

# Elenco: um corpo e, por expressão, só o pedaço do rosto que muda. Unidade: quadro de 640 × 760.
for who in CAST:
    base = load(f'{who}-idle', (640, 760))
    piece, (x0, y0, x1, y1) = crop(base)
    save(piece, BASE / 'cast' / f'{who}.webp', 84)
    parts[who] = {'idle': [x0, y0, x1 - x0, y1 - y0]}
    for mood in 'talk happy sad blink'.split():
        if not (RAW / f'{who}-{mood}.png').exists():
            continue
        other = load(f'{who}-{mood}', (640, 760))
        gap = np.abs(np.asarray(other, int) - np.asarray(base, int)).sum(2)
        gap = np.asarray(Image.fromarray((gap > 60).astype('uint8') * 255).filter(ImageFilter.MedianFilter(5)))
        ys, xs = np.nonzero(gap)
        if not len(ys):
            continue
        box = max(0, xs.min() - 14), max(0, ys.min() - 14), min(640, xs.max() + 15), min(760, ys.max() + 15)
        patch = other.crop(box)
        w, h = patch.size
        edge = np.minimum.outer(np.minimum(np.arange(h), np.arange(h)[::-1]), np.full(w, 1e9))
        edge = np.minimum(edge, np.minimum(np.arange(w), np.arange(w)[::-1])[None, :])
        alpha = np.asarray(patch.getchannel('A'), float) * np.clip(edge / 9, 0, 1)
        patch.putalpha(Image.fromarray(alpha.astype('uint8')))
        save(patch, BASE / 'cast' / f'{who}-{mood}.webp', 84)
        parts[who][mood] = [int(v) for v in (box[0], box[1], w, h)]

# Cidades: o mesmo recorte quadrado para todas, com a base sempre na mesma altura.
views = {code: Image.open(RAW / f'city-{code}.png').convert('RGBA') for code in CITIES}
boxes = [view.getbbox() for view in views.values()]
side = views['us'].width
x0, y0 = min(b[0] for b in boxes), min(b[1] for b in boxes)
x1, y1 = max(b[2] for b in boxes), max(b[3] for b in boxes)
half = max(side / 2 - x0, x1 - side / 2, (y1 - y0) / 2)
for code, view in views.items():
    box = round(side / 2 - half), round(y1 - 2 * half), round(side / 2 + half), round(y1)
    save(view.crop(box).resize((560, 560), Image.LANCZOS), BASE / 'city' / f'{code}.webp', 82)
print('cidades', side, x0, y0, x1, y1, half)
for mood in MOODS:
    if (RAW / f'papo-{mood}.png').exists():
        save(load(f'papo-{mood}', (320, 320)), BASE / 'papo' / f'{mood}.webp', 84)
save(load('passing', (800, 420)), BASE / 'passing.webp')
save(load('cover', (300, 300)), BASE / 'cover.webp')
save(load('cloudy', (260, 260)), BASE / 'cloud.webp')
for state in ('on', 'off'):
    save(load(f'lantern-{state}', (200, 200)), BASE / f'lantern-{state}.webp')
if len(sys.argv) > 1:
    for name, code in WORDS.items():
        save(Image.open(Path(sys.argv[1]) / f'{code}.webp').convert('RGBA').resize((176, 176), Image.LANCZOS), BASE / 'words' / f'{name}.webp', 84)

lines = ',\n'.join(f'    {k}: {json.dumps(v)}' for k, v in parts.items())
(BASE.parent / 'parts.js').write_text(f'// Gerado por tools/pack.py: [x, y, largura, altura] de cada peça renderizada.\nexport const PARTS = {{\n{lines}\n}};\n', encoding='utf-8')
