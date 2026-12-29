"""Recorta e comprime os renders de assets/raw para WebP e escreve parts.js com a
posição de cada peça na tela. O que não tem PNG em raw fica como está. Uso: python pack.py [pasta do Fluent Emoji 3D]"""
import json
import re
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

BASE = Path(__file__).resolve().parents[1] / 'assets'
RAW = BASE / 'raw'
SETS = 'train station rail cafe counter bread milk water bill street window dog stage crowd notebook bottle'.split()
CAST = 'nina theo iris leo'.split()
CITIES = 'us en es fr de it'.split()
MOODS = 'idle happy think sad cool blink'.split()
# Ilustrações da interface; as do curso saem dos emojis de course/pt.js.
WORDS = {
    'flame': '1f525', 'star': '2b50', 'trophy': '1f3c6', 'lock': '1f512', 'moon': '1f315', 'notes': '1f3b6', 'heart': '2764', 'brain': '1f9e0',
    'mic': '1f399', 'bubbles': '1fae7', 'target': '1f3af', 'chat': '1f4ac', 'globe': '1f30d', 'gem': '1f48e', 'book': '1f4d6', 'friends': '1f46b', 'cap': '1f393', 'bulb': '1f4a1'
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


PARTS = BASE.parent / 'parts.js'
parts = json.loads('{' + re.sub(r'^    (\w+):', r'"\1":', PARTS.read_text(encoding='utf-8').split('{\n', 1)[1].rsplit('\n}', 1)[0], flags=re.M) + '}')
has = lambda name: (RAW / f'{name}.png').exists()
for name in filter(has, SETS):
    piece, (x0, y0, x1, y1) = crop(load(name, (1040, 960)))
    save(piece, BASE / f'{name}.webp')
    parts[name] = [round(v, 1) for v in (x0 / 2 - 60, y0 / 2 - 40, (x1 - x0) / 2, (y1 - y0) / 2)]

# Elenco: um corpo e, por expressão, só o pedaço do rosto que muda. Unidade: quadro de 640 × 760.
for who in CAST:
    if not has(f'{who}-idle'):
        continue
    base = load(f'{who}-idle', (640, 760))
    piece, (x0, y0, x1, y1) = crop(base)
    save(piece, BASE / 'cast' / f'{who}.webp', 84)
    parts[who] = {'idle': [x0, y0, x1 - x0, y1 - y0]}
    for mood in 'talk happy sad blink'.split():
        if not has(f'{who}-{mood}'):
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
if all(has(f'city-{code}') for code in CITIES):
    views = {code: Image.open(RAW / f'city-{code}.png').convert('RGBA') for code in CITIES}
    boxes = [view.getbbox() for view in views.values()]
    side = views['us'].width
    x0, y0 = min(b[0] for b in boxes), min(b[1] for b in boxes)
    x1, y1 = max(b[2] for b in boxes), max(b[3] for b in boxes)
    half = max(side / 2 - x0, x1 - side / 2, (y1 - y0) / 2)
    for code, view in views.items():
        box = round(side / 2 - half), round(y1 - 2 * half), round(side / 2 + half), round(y1)
        save(view.crop(box).resize((560, 560), Image.LANCZOS), BASE / 'city' / f'{code}.webp', 82)
for mood in MOODS:
    if has(f'toco-{mood}'):
        save(load(f'toco-{mood}', (400, 400)), BASE / 'toco' / f'{mood}.webp', 86)
for name, size, out in (('passing', (800, 420), 'passing'), ('cover', (300, 300), 'cover'), ('cloudy', (260, 260), 'cloud'), ('lantern-on', (200, 200), 'lantern-on'), ('lantern-off', (200, 200), 'lantern-off')):
    if has(name):
        save(load(name, size), BASE / f'{out}.webp')
if len(sys.argv) > 1:
    plain = lambda code: '-'.join(p.lstrip('0') for p in code.split('-') if p != 'fe0f')
    files = {plain(p.stem): p for p in Path(sys.argv[1]).glob('*.webp')}
    course = (BASE.parent / 'course' / 'pt.js').read_text(encoding='utf-8').split('`')[1]
    used = [cells[2].strip() for cells in (line.split('|') for line in course.splitlines() if not line.startswith('#')) if len(cells) == 3]
    names = {'-'.join(f'{ord(ch):x}' for ch in emoji if ch != '\ufe0f') for emoji in used if emoji}
    for name, code in (WORDS | {n: n for n in names}).items():
        save(Image.open(files[code]).convert('RGBA').resize((176, 176), Image.LANCZOS), BASE / 'words' / f'{name}.webp')

lines = ',\n'.join(f'    {k}: {json.dumps(v)}' for k, v in parts.items())
PARTS.write_text(f'// Gerado por tools/pack.py: [x, y, largura, altura] de cada peça renderizada.\nexport const PARTS = {{\n{lines}\n}};\n', encoding='utf-8')
