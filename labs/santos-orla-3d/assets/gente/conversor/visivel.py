"""
Triângulos da cabeça que nunca aparecem (dentes, língua, fundo da boca).

Amostra pontos em todos os triângulos da região, projeta de ~200 direções num mapa de
profundidade de 1,5 mm por pixel e marca como visível o triângulo que tiver alguma amostra
na frente (tolerância de 2,5 mm). O cabelo recortado (alfa) não conta como anteparo.
"""
import numpy as np


def sphere_dirs(n):
    i = np.arange(n) + 0.5
    phi = np.arccos(1 - 2 * i / n)
    th = np.pi * (1 + 5 ** 0.5) * i
    return np.stack([np.cos(th) * np.sin(phi), np.cos(phi), np.sin(th) * np.sin(phi)], axis=1)


def hidden(pos, tris, test, occluder, dirs=200, pixel=0.0015, tol=0.0025, seed=7):
    """pos N×3; tris T×3; test/occluder máscaras T. Devolve máscara T dos triângulos de `test` ocultos."""
    rng = np.random.default_rng(seed)
    use = np.nonzero(test | occluder)[0]
    p = pos[tris[use]]
    area = 0.5 * np.linalg.norm(np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]), axis=1)
    n = np.maximum(3, np.ceil(area / (pixel * pixel) * 4)).astype(np.int64)
    n = np.minimum(n, 4000)
    owner = np.repeat(np.arange(len(use)), n)
    r1 = np.sqrt(rng.random(len(owner)))
    r2 = rng.random(len(owner))
    a, b, c = p[owner, 0], p[owner, 1], p[owner, 2]
    pts = a * (1 - r1)[:, None] + b * (r1 * (1 - r2))[:, None] + c * (r1 * r2)[:, None]
    is_test = test[use][owner]
    seen = np.zeros(len(use), dtype=bool)
    lo = pts.min(0)
    for d in sphere_dirs(dirs):
        up = np.array([0.0, 1.0, 0.0]) if abs(d[1]) < 0.9 else np.array([1.0, 0.0, 0.0])
        u = np.cross(up, d)
        u /= np.linalg.norm(u)
        w = np.cross(d, u)
        x = (pts - lo) @ u
        y = (pts - lo) @ w
        z = -(pts @ d)             # menor = mais perto do observador
        ix = ((x - x.min()) / pixel).astype(np.int64)
        iy = ((y - y.min()) / pixel).astype(np.int64)
        wdt = ix.max() + 1
        key = iy * wdt + ix
        depth = np.full(key.max() + 1, np.inf)
        np.minimum.at(depth, key, z)
        vis = z <= depth[key] + tol
        seen[owner[vis & is_test]] = True
    out = np.zeros(len(tris), dtype=bool)
    out[use[~seen]] = True
    return out & test
