"""Baixa o relevo da costa norte do Kauai (USGS 3DEP, domínio público, via Terrain Tiles) e grava em metros.
Uso: python3 relevo.py <saida.npy>"""
import io, math, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image
Z = 14; LAT, LON = (22.04, 22.235), (-159.79, -159.36)


def ladrilho(la, lo):
    n = 2 ** Z; return (lo + 180) / 360 * n, (1 - math.asinh(math.tan(math.radians(la))) / math.pi) / 2 * n


def baixa(p):
    b = urllib.request.urlopen(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{p[0]}/{p[1]}.png', timeout=30).read(); a = np.asarray(Image.open(io.BytesIO(b)).convert('RGB')).astype(np.float32)
    return p, a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768


(x0, y1), (x1, y0) = ladrilho(LAT[0], LON[0]), ladrilho(LAT[1], LON[1]); xs, ys = range(int(x0), int(x1) + 1), range(int(y0), int(y1) + 1)
A = np.zeros((len(ys) * 256, len(xs) * 256), np.float32)
with ThreadPoolExecutor(8) as ex:
    for (x, y), a in ex.map(baixa, [(x, y) for x in xs for y in ys]):
        A[(y - ys[0]) * 256:(y - ys[0] + 1) * 256, (x - xs[0]) * 256:(x - xs[0] + 1) * 256] = a
np.save(sys.argv[1], A); print(A.shape, A.min(), A.max())
