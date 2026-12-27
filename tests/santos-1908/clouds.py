"""Nuvens volumétricas pré-calculadas para o lab santos-1908 (céu fixo de 18 de junho, 9h30).

Uso: python3 -I clouds.py <saida.webp> [largura] [processos]

Marcha de raios num cúmulo de tempo bom (base 900 m, topo até 1.750 m) com ruído Perlin-Worley 3D, mais um véu de
cirros a 8 km. Panorama: x = azimute atan2(z, x) do filme, y = elevação com mais pixels perto do horizonte:
    elevação = 90° · v^1,5
Canais: R luz do sol espalhada, G luz do céu, B distância (para a bruma), A opacidade. A cor é decidida no shader.
    T = exp(−∫σ ds)      sol = Σ T·σ·exp(−τ_sol)·fase(HG)·ds
"""
import sys
from multiprocessing import Pool
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.spatial import cKDTree

W = int(sys.argv[2]) if len(sys.argv) > 2 else 4096
H = W // 4
SUN = np.array([-.8606, .504, .0706]); SUN /= np.linalg.norm(SUN)
BASE, TOP = 900., 1600.
M = 96


def field(n, s, seed):
    a = gaussian_filter(np.random.default_rng(seed).standard_normal((n, n, n)), s, mode='wrap')
    return a / a.std()


def worley(n, cells, seed):
    p = np.random.default_rng(seed).uniform(0, n, (cells ** 3, 3))
    g = np.stack(np.meshgrid(*[np.arange(n)] * 3, indexing='ij'), -1).reshape(-1, 3)
    d, _ = cKDTree(p, boxsize=n).query(g, workers=4)
    return 1 - np.clip(d.reshape(n, n, n) / (n / cells) / .95, 0, 1)


def build():
    base = field(M, M / 14, 1) * .5 + field(M, M / 28, 2) * .28
    w = worley(M, 6, 3) * .6 + worley(M, 12, 4) * .28 + worley(M, 24, 5) * .12
    shape = base * .16 + w
    shape = (shape - shape.mean()) / shape.std()
    det = worley(M, 10, 6) * .55 + worley(M, 20, 7) * .3 + worley(M, 34, 8) * .15
    c = np.random.default_rng(9)
    cov = sum(gaussian_filter(c.standard_normal((256, 256)), s, mode='wrap') / k for s, k in ((12, 1 / 26), (5, 1 / 6.5)))
    cov /= cov.std()
    return shape.astype('f4'), ((det - det.mean()) / det.std()).astype('f4'), cov.astype('f4')


def lut(a, p, size):
    q = np.stack([p[..., i] / size * a.shape[0] for i in range(p.shape[-1])])
    return map_coordinates(a, q, order=1, mode='grid-wrap')


def density(p, fine=True):
    shape, det, cov = F
    y = np.clip((p[..., 1] - BASE) / (TOP - BASE), 0, 1)
    c = lut(cov, p[..., [0, 2]], 21000.)
    tall = np.clip(.42 + c * .24, .12, 1)
    prof = np.clip(y / .08, 0, 1) * np.clip((tall - y) / (tall * .55), 0, 1)
    s = lut(shape, p * np.array([1, 1.2, 1]), 2100.)
    d = prof * 1.5 + s * .44 + np.minimum(c, 1.5) * .5 - 2.1
    if fine:
        d = d - (.24 + .2 * y) * np.clip(1 - d, 0, 1) * (lut(det, p, 640.) * .5 + .4)
    d[(p[..., 1] < BASE) | (p[..., 1] > TOP)] = 0
    return np.clip(d, 0, 1) * .032


def rows(j):
    j = np.asarray(j)
    v = 1 - (j + .5) / H
    el = np.radians(90 * v ** 1.5)[:, None]
    az = ((np.arange(W) + .5) / W - .5)[None] * 2 * np.pi
    d = np.stack(np.broadcast_arrays(np.cos(el) * np.cos(az), np.sin(el), np.cos(el) * np.sin(az)), -1).reshape(-1, 3)
    R = 6.371e6
    # a curvatura da Terra põe a camada no horizonte a ~100 km em vez de no infinito
    def hit(h): return -R * d[:, 1] + np.sqrt((R * d[:, 1]) ** 2 + 2 * R * h + h * h)
    t0, t1 = hit(BASE), hit(TOP)
    t1 = np.minimum(t1, t0 + 9000)
    n = 72
    dt = (t1 - t0) / n
    T = np.ones(len(d)); sun = np.zeros(len(d)); amb = np.zeros(len(d)); dist = np.zeros(len(d))
    mu = d @ SUN
    hg = lambda g: (1 - g * g) / (4 * np.pi * (1 + g * g - 2 * g * mu) ** 1.5)
    phase = .55 * hg(.72) + .45 * hg(-.18) + .06
    jit = np.random.default_rng(int(j[0])).uniform(0, 1, len(d))
    for i in range(n):
        on = np.where((T > .01) & (t0 < 90000))[0]
        if not len(on): break
        t = t0[on] + (i + jit[on]) * dt[on]
        p = d[on] * t[:, None]
        p[:, 1] = np.hypot(p[:, 1] + R, np.hypot(p[:, 0], p[:, 2])) - R
        s = density(p)
        k = np.where(s > 1e-4)[0]
        if not len(k): continue
        q, on, s = p[k], on[k], s[k]
        tau = 0
        for a, b in ((25, 50), (90, 80), (200, 140), (400, 260)): tau = tau + density(q + SUN * a, a < 100) * b
        lit = np.exp(-tau) * .6 + np.exp(-tau * .25) * .3 + np.exp(-tau * .06) * .1
        powder = 1 - .55 * np.exp(-s * 120 - tau * 1.4)
        a = 1 - np.exp(-s * np.minimum(dt[on], 60))
        y = np.clip((q[:, 1] - BASE) / (TOP - BASE), 0, 1)
        sun[on] += T[on] * a * lit * powder * phase[on]
        amb[on] += T[on] * a * (.62 + .7 * y) * (.55 + .45 * np.exp(-s * 40))
        dist[on] += T[on] * a * t[k]
        T[on] *= 1 - a
    al = 1 - T
    sun, amb, dist = (x / np.maximum(al, 1e-3) for x in (sun, amb, dist))
    # cirros: véu fino esticado pelo vento
    tc = -R * d[:, 1] + np.sqrt((R * d[:, 1]) ** 2 + 2 * R * 8000)
    p = d * tc[:, None]
    c, s_ = np.cos(.5), np.sin(.5)
    q = np.stack([(p[:, 0] * c + p[:, 2] * s_) * .22, -p[:, 0] * s_ + p[:, 2] * c], -1)
    wv = lut(F[2], q, 26000.) * .5 + lut(F[2], q * np.array([1.6, 5.2]) + 900, 26000.) * .32 + lut(F[2], q * np.array([3, 14.]) + 300, 26000.) * .2
    ci = np.clip((wv - .55) * .26, 0, .3) * np.clip(1 - tc / 120000, 0, 1)
    cs = .5 * hg(.6) + .1
    a2 = al + (1 - al) * ci
    m = lambda x, y_: (x * al + y_ * (1 - al) * ci) / np.maximum(a2, 1e-3)
    out = np.stack([m(sun * 4.4, cs * 1.9), m(amb, .9), m(np.clip(dist / 60000, 0, 1), .25), a2], -1)
    return out.reshape(len(j), W, 4)


def init(f):
    global F
    F = f


if __name__ == '__main__':
    F = build()
    chunks = np.array_split(np.arange(H), H // 8)
    with Pool(int(sys.argv[3]) if len(sys.argv) > 3 else 4, init, (F,)) as p: im = np.concatenate(p.map(rows, chunks, 1))
    print('cobertura', (im[..., 3] > .3).mean(), 'máx', im.reshape(-1, 4).max(0), 'média sol', im[..., 0][im[..., 3] > .3].mean())
    im[..., 0] = np.sqrt(np.clip(im[..., 0] / 2, 0, 1)); im[..., 1] = np.clip(im[..., 1] * .75, 0, 1)
    Image.fromarray((np.clip(im, 0, 1) * 255 + .5).astype('u1'), 'RGBA').save(sys.argv[1], quality=82, method=6, exact=False)
