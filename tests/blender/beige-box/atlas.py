"""Empacota os itens em atlas (adesivos com alfa, impressos opacos) e grava as UVs."""
import os, json, glob
from PIL import Image
W = os.environ['BEIGE_WORK']


def pack(kind, size, scale, mode, bg):
    its = sorted(((os.path.basename(p)[2:-4], Image.open(p).convert(mode)) for p in glob.glob(f'{W}/itens/{kind}_*.png')), key=lambda t: -t[1].height)
    its = [(n, i.resize((max(1, round(i.width * scale)), max(1, round(i.height * scale))), Image.LANCZOS)) for n, i in its]
    at = Image.new(mode, (size, size), bg)
    uv, x, y, rh, pad = {}, 4, 4, 0, 6
    for n, i in its:
        if x + i.width + pad > size:
            x, y, rh = 4, y + rh + pad, 0
        assert y + i.height <= size, (kind, n, y + i.height)
        at.paste(i, (x, y))
        uv[n] = [x / size, 1 - (y + i.height) / size, (x + i.width) / size, 1 - y / size, i.width / i.height]
        x += i.width + pad
        rh = max(rh, i.height)
    at.save(f'{W}/gen/atlas_{kind}.png')
    print(kind, y + rh, '/', size)
    return uv


uv = dict(d=pack('d', 2048, .8, 'RGBA', (90, 85, 72, 0)), p=pack('p', 2048, .52, 'RGB', (200, 200, 200)))
json.dump(uv, open(f'{W}/gen/atlas.json', 'w'))
for p in glob.glob(f'{W}/itens/f_*.png'):
    Image.open(p).convert('RGB').save(f'{W}/gen/{os.path.basename(p)[2:]}')
