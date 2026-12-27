"""Microtexturas periódicas: granulado de plástico injetado, tela perfurada, papelão do fundo."""
import numpy as np, os, sys
from PIL import Image
out = os.environ['BEIGE_WORK'] + '/gen'
os.makedirs(out, exist_ok=True)
rng = np.random.default_rng(2004)


def band(n, lo, hi, p=0):
    f = np.fft.fftfreq(n) * n
    r = np.hypot(*np.meshgrid(f, f))
    m = np.where((r >= lo) & (r <= hi), np.maximum(r, 1) ** -p, 0)
    h = np.fft.ifft2(np.fft.fft2(rng.standard_normal((n, n))) * m).real
    return (h - h.mean()) / h.std()


def nor(h, k, path):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    v = np.dstack([-dx, dy, np.ones_like(h)])
    v /= np.linalg.norm(v, axis=2, keepdims=True)
    Image.fromarray(((v * .5 + .5) * 255).round().astype('uint8')).save(path)


n = 1024
# Textura de molde: poros finos com variação de amplitude, como ABS de gabinete.
g = np.clip(band(n, 90, 260), -1.2, 2.2)
g = np.tanh(g) * .8 + band(n, 30, 90) * .15
nor(g, .22, f'{out}/grain_nor.png')
# Rugosidade: manchas de manuseio e riscos quase invisíveis (canal G).
s = .86 + .06 * band(n, 2, 14, 1) + .025 * band(n, 40, 200)
for _ in range(60):
    x, y, a, L = rng.uniform(0, n), rng.uniform(0, n), rng.uniform(0, np.pi), rng.uniform(40, 260)
    t = np.arange(0, L)
    s[(y + t * np.sin(a)).astype(int) % n, (x + t * np.cos(a)).astype(int) % n] -= .12
s = (np.clip(s, .35, 1) * 255).astype('uint8')
Image.fromarray(np.dstack([np.full_like(s, 255), s, np.zeros_like(s)])).save(f'{out}/smudge_arm.png')
# Tela perfurada das caixinhas: furos hexagonais.
n = 512
yy, xx = np.mgrid[0:n, 0:n] / n * 8
d = np.full((n, n), 9.)
for ox, oy in ((0, 0), (.5, .5)):
    u, v = (xx - ox + .5) % 1 - .5, ((yy - oy + .5) % 1 - .5)
    d = np.minimum(d, np.hypot(u, v))
hole = np.clip((.27 - d) / .05, 0, 1)
col = (255 * (1 - .93 * hole)).astype('uint8')
Image.fromarray(np.dstack([col] * 3)).save(f'{out}/grille.png')
nor(-np.clip((.33 - d) / .12, 0, 1) * 3, 1.2, f'{out}/grille_nor.png')
# Estuque liso de parede pintada a rolo.
n = 1024
nor(band(n, 25, 160, .6), .16, f'{out}/roller_nor.png')
