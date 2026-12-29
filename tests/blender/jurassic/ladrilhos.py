"""Texturas repetíveis de microescama e fibra muscular (RG = normal, B = altura). Uso: python3 ladrilhos.py <saída>"""
import sys
import numpy as np
from PIL import Image
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter
N = 1024; out = sys.argv[1]; r = np.random.RandomState(4)
yy, xx = np.mgrid[0:N, 0:N] / N; Q = np.stack([xx.ravel(), yy.ravel()], 1)


def cel(n, jit=.42, asp=1.0):
    g = int(np.sqrt(n)); gy, gx = np.mgrid[0:g, 0:g]; p = np.stack([(gx + (gy % 2) * .5 + .25).ravel(), (gy + .5).ravel()], 1) / g + r.uniform(-jit, jit, (g * g, 2)) / g; p %= 1; T = cKDTree(p, boxsize=1.0000001); d, i = T.query(Q, k=2); return d[:, 0].reshape(N, N) * g, (d[:, 1] - d[:, 0]).reshape(N, N) * g, r.rand(g * g)[i[:, 0]].reshape(N, N)


def ruido(oct_, sx=1, sy=1, s=0):
    q = np.random.RandomState(s); a = np.zeros((N, N)); k = 1.0
    for o in range(*oct_):
        fy, fx = min(2 ** o * sy, N), min(2 ** o * sx, N); g = q.randn(int(fy), int(fx)); g = np.kron(g, np.ones((N // int(fy), N // int(fx)))); a += k * gaussian_filter(g, (N / fy * .45, N / fx * .45), mode='wrap'); k *= .55
    return a / a.std()


def grava(h, forca, nome):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * forca; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * forca; z = np.sqrt(dx * dx + dy * dy + 1); H = (h - h.min()) / np.ptp(h)
    Image.fromarray(np.clip(np.stack([-dx / z * .5 + .5, dy / z * .5 + .5, H], 2) * 255, 0, 255).astype(np.uint8)).save(f'{out}/{nome}.jpg', quality=88, subsampling=0, optimize=True)


a, e, i = cel(700); b, f, j = cel(3600); s = lambda e0, e1, x: np.clip((x - e0) / (e1 - e0), 0, 1) ** 2 * (3 - 2 * np.clip((x - e0) / (e1 - e0), 0, 1))
grande = s(.02, .30, e) * (.8 + .4 * i) * (1 - .25 * a); peq = s(.02, .3, f) * (.7 + .4 * j); m = s(-.4, .7, ruido((2, 5), s=3))
h = grande * m + peq * .55 * (1 - m) + .10 * ruido((6, 9), s=5) * .5; grava(gaussian_filter(h, .8, mode='wrap'), 5.5, 'escamas')
u = ruido((3, 7), .5, 8, 7); w = ruido((1, 5), .5, 8, 9); fx = np.abs(((yy * 14 + .22 * ruido((1, 4), 1, 2, 11)) % 1) - .5) * 2
h = .32 * u + .22 * w + 1.5 * (1 - fx ** 6) - .4; grava(gaussian_filter(h, (.6, 1.4), mode='wrap'), 3.2, 'fibra')
