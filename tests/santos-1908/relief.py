"""Relevo real em volta do porto de Santos para o lab santos-1908.

Uso: python3 -I relief.py <pasta com tiles terrarium z/x/y.png> <saida relevo.png>
     python3 -I relief.py --list            (imprime os tiles necessários)

Fonte: Terrain Tiles (AWS Open Data, SRTM/NASA, domínio público), codificação terrarium:
altura = R·256 + G + B/256 − 32768. Reamostra para os eixos do filme (x = sudoeste, z = noroeste)
em malha com espaçamento que cresce com a distância:  d(u) = D·(k·u + (1 − k)·u³),  u ∈ [−1, 1].
Sai um PNG com a altura em 16 bits (R alto, G baixo), em decímetros a partir de −10 m.
"""
import math, sys
import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates, gaussian_filter

LAT, LON = -23.9312, -46.3206          # origem do filme: cais diante do armazém 14
D, K, N = 15500., .12, 512
Z = 12
R = 6378137.


def tile(lat, lon):
    n = 2 ** Z
    return (lon + 180) / 360 * n, (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n


u = np.linspace(-1, 1, N)
d = D * (K * u + (1 - K) * u ** 3)
X, ZZ = np.meshgrid(d, d)                # linha = z, coluna = x
s = math.sqrt(.5)
east, north = -s * X - s * ZZ, -s * X + s * ZZ
lat = LAT + np.degrees(north / R)
lon = LON + np.degrees(east / (R * math.cos(math.radians(LAT))))
n = 2 ** Z
tx = (lon + 180) / 360 * n
ty = (1 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) / 2 * n
x0, x1, y0, y1 = int(tx.min()), int(tx.max()), int(ty.min()), int(ty.max())
if sys.argv[1] == '--list':
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1): print(f'{Z}/{x}/{y}')
    sys.exit()
W = np.zeros(((y1 - y0 + 1) * 256, (x1 - x0 + 1) * 256))
for y in range(y0, y1 + 1):
    for x in range(x0, x1 + 1):
        a = np.asarray(Image.open(f'{sys.argv[1]}/{Z}_{x}_{y}.png').convert('RGB'), float)
        W[(y - y0) * 256:(y - y0 + 1) * 256, (x - x0) * 256:(x - x0 + 1) * 256] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
W = np.clip(W, 0, None)
h = map_coordinates(W, [(ty - y0) * 256 - .5, (tx - x0) * 256 - .5], order=3, mode='nearest')
h = np.clip(h, 0, None)
v = np.clip(np.round((h + 10) * 10), 0, 65535).astype(int)
Image.fromarray(np.dstack([v >> 8, v & 255, np.zeros_like(v)]).astype('u1')).save(sys.argv[2], optimize=True)
print('altura máx', h.max(), 'm')
