"""Espuma do mar (foam_d.webp): R = renda de bolhas rompidas, G = manchas largas, B = bolhas finas. Repetível."""
import sys
import numpy as np
from PIL import Image

N = 1024
rng = np.random.default_rng(12)


def fbm(seed, f0, octs=6, gain=.55):
    r = np.random.default_rng(seed); out = np.zeros((N, N)); a = 1
    k = np.fft.fftfreq(N) * N
    R = np.hypot(*np.meshgrid(k, k))
    for o in range(octs):
        f = f0 * 2 ** o
        w = np.fft.fft2(r.normal(size=(N, N))) * np.exp(-((R - f) / (f * .45)) ** 2)
        n = np.fft.ifft2(w).real
        out += a * n / n.std(); a *= gain
    return (out - out.mean()) / out.std()


def cells(n, wx, wy, seed):
    """Distância de borda de Voronoi (F2 − F1), repetível, com domínio deformado."""
    from scipy.spatial import cKDTree
    p = np.random.default_rng(seed).random((n, 2))
    q = np.concatenate([p + [i, j] for i in (-1, 0, 1) for j in (-1, 0, 1)])
    y, x = np.mgrid[0:N, 0:N] / N
    d, _ = cKDTree(q).query(np.stack([(x + wx) % 1, (y + wy) % 1], -1).reshape(-1, 2), k=2)
    e = (d[:, 1] - d[:, 0]).reshape(N, N) * np.sqrt(n)
    return e


wx, wy = fbm(1, 3, 5) * .012, fbm(2, 3, 5) * .012
lace = np.zeros((N, N))
for n, a, s in ((260, 1., 3), (1100, .75, 4), (4600, .5, 5)):
    lace = np.maximum(lace, a * np.exp(-(cells(n, wx, wy, s) / .13) ** 1.3))
cloud = fbm(6, 2, 7, .62)
lace = lace * np.clip(.72 + .3 * cloud, .15, 1.2) + .22 * np.clip(cloud, 0, 2)
fine = fbm(7, 60, 3, .8)
nrm = lambda a: (np.argsort(np.argsort(a.ravel())).reshape(a.shape) / a.size)
im = np.stack([nrm(lace), nrm(cloud), nrm(fine)], -1)
Image.fromarray((im * 255).astype('uint8')).save(sys.argv[1], quality=88, method=6)
