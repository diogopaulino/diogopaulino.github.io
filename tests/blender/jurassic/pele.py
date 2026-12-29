"""Texturas de detalhe da pele, repetíveis nos dois eixos: escamas (perto) e couro (dobras e rachaduras, à distância).
Vermelho e verde guardam a inclinação; o azul das escamas junta relevo e tom de cada placa, o do couro é o fundo dos sulcos.
Uso: python3 pele.py <saida>"""
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree
out, N = sys.argv[1], 1536
r = np.random.RandomState(7); c = (np.arange(N) + .5) / N; X, Y = np.meshgrid(c, c)
borra = lambda a, s: gaussian_filter(a, s, mode='wrap')
macio = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))


def onda(s, f0=2, o=5, p=.5):
    """Ruído periódico somado em oitavas, entre 0 e 1."""
    q = np.random.RandomState(s); F = np.fft.fftfreq(N) * N; k = np.hypot(*np.meshgrid(F, F)); v = np.zeros((N, N))
    for i in range(o):
        f = f0 * 2 ** i; w = np.fft.ifft2(np.fft.fft2(q.randn(N, N)) * np.exp(-((k - f) / (f * .45)) ** 2)).real; v += w / w.std() * p ** i
    v = v / v.std(); return np.clip(.5 + v * .2, 0, 1)


def celulas(n, s, tam=None, volta=6, ax=1, warp=0):
    """Voronoi periódico relaxado. Devolve distância à borda (em raios médios), distância ao centro e índice da célula."""
    q = np.random.RandomState(s); P = q.rand(n * 4, 2)
    if tam is not None:
        P = P[q.rand(len(P)) < 1 / tam[(P[:, 1] * N).astype(int) % N, (P[:, 0] * N).astype(int) % N] ** 2]
    P = P[:n]; m = 384; g = (np.arange(m) + .5) / m; G = np.stack(np.meshgrid(g, g), -1).reshape(-1, 2); E = np.array([1, 1. / ax])
    for _ in range(volta):
        i = cKDTree(np.mod(P * E, E - 1e-12), boxsize=E).query(G * E, workers=2)[1]; d = G - P[i]; d -= np.round(d); q_ = np.bincount(i, minlength=len(P)); P = np.mod(P + np.stack([np.bincount(i, d[:, a], len(P)) for a in (0, 1)], 1) / np.maximum(q_, 1)[:, None], 1)
    wx, wy = ((onda(s + 50, 3, 4) - .5) * warp, (onda(s + 51, 3, 4) - .5) * warp) if warp else (0, 0)
    Q = np.stack([np.mod(X + wx, 1), np.mod(Y + wy, 1)], -1).reshape(-1, 2); d, i = cKDTree(np.mod(P * E, E - 1e-12), boxsize=E).query(np.mod(Q * E, E - 1e-12), k=2, workers=2); R = 1 / np.sqrt(len(P) * ax)
    a, b = P[i[:, 0]], P[i[:, 1]]; v = (b - a); v -= np.round(v); w = Q - a; w -= np.round(w); v, w = v * E, w * E; L = np.hypot(*v.T) + 1e-9; borda = L / 2 - (w * v).sum(1) / L
    return (borda / R).reshape(N, N), (d[:, 0] / R).reshape(N, N), i[:, 0].reshape(N, N), len(P)


def salva(nome, h, azul, forca):
    gx, gy = [(np.roll(h, -1, a) - np.roll(h, 1, a)) * forca for a in (1, 0)]; k = 1 / np.sqrt(1 + gx * gx + gy * gy)
    im = np.stack([.5 + gx * k * .5, .5 + gy * k * .5, azul], -1); im = Image.fromarray((np.clip(im, 0, 1) * 255 + .5).astype(np.uint8)); im.save(f'{out}/{nome}.webp', quality=84, method=6); im.resize((1024, 1024), Image.LANCZOS).save(f'{out}/{nome}-m.webp', quality=80, method=6)


tam = 1 + 1.1 * macio(.45, .75, onda(1, 2, 3))
e, d, i, n = celulas(1500, 3, tam); tom = r.rand(n)[i]; alto = r.rand(n)[i]
cupula = 1 - np.exp(-np.maximum(e, 0) * 7.5); cupula *= .8 + .2 * np.clip(1 - d * .8, 0, 1)
e2, _, i2, n2 = celulas(9000, 5); grao = 1 - np.exp(-np.maximum(e2, 0) * 6)
fio = 1 - np.abs(onda(9, 24, 3) - .5) * 5; fio = np.clip(fio, 0, 1) ** 3
h = cupula * (.75 + .35 * alto) + .10 * grao * cupula + .06 * onda(11, 60, 3) - .10 * fio * cupula
salva('escamas', borra(h, .8), np.clip(borra(cupula, .7) * (.42 + .42 * tom + .16 * onda(12, 40, 3)) + .04, 0, 1), 7)

# couro: rede de rachaduras em três tamanhos, mais fechada numa direção, sobre dobras longas
def rede(n, s, ax, warp, larg):
    e, _, i, m = celulas(n, s, None, 3, ax, warp); return 1 - np.exp(-np.maximum(e, 0) / larg), np.random.RandomState(s).rand(m)[i]
g1, t1 = rede(70, 21, 2.1, .16, .13); g2, t2 = rede(620, 22, 1.6, .07, .15); g3, _ = rede(5200, 23, 1.2, .03, .2)
dobra = 1 - np.clip(np.abs(onda(31, 3, 3, .55) - .5) * 6, 0, 1); dobra = borra(dobra ** 2, 2)
forte = .35 + .65 * macio(.35, .65, onda(33, 2, 3))
h = 1.5 * g1 * forte + .62 * g2 * (.5 + .5 * forte) + .2 * g3 + .5 * t1 * g1 + .22 * t2 * g2 - 1.3 * dobra + .5 * onda(34, 6, 5)
sulco = (.45 + .55 * g1 * forte + .55 * (1 - forte)) * (.62 + .38 * g2) * (.82 + .18 * g3) * (1 - .45 * dobra) * (.82 + .3 * t2 * g2)
salva('couro', borra(h, 1.1), np.clip(sulco / np.percentile(sulco, 97), 0, 1), 4)
