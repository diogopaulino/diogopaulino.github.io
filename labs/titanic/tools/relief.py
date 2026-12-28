"""Relevo em textura: modela o ornato em 3D, mede as alturas por raio e tira normal e cavidade.
Uso: relief(kit, largura, altura, px) com o desenho no plano XY e a frente para +z."""
import numpy as np
from scipy import ndimage as ndi


def heights(k, w, h, nx, ny, wrap=True, floor=0.):
    import bpy  # noqa: registra mathutils
    from mathutils.bvhtree import BVHTree
    from mathutils import Vector
    V, F, n = [], [], 0
    for g in k.g.values():
        v = np.concatenate(g['v'])
        for dx in ((-w, 0, w) if wrap else (0,)):
            V.append(v + [dx, 0, 0]); F += [tuple(n + i for i in f) for f in g['f']]; n += len(v)
    T = BVHTree.FromPolygons(np.concatenate(V).tolist(), F)
    H = np.full((ny, nx), floor); d = Vector((0, 0, -1))
    for j in range(ny):
        y = h * (1 - (j + .5) / ny)
        for i in range(nx):
            p = T.ray_cast(Vector((w * (i + .5) / nx, y, 1.)), d)[0]
            if p is not None:
                H[j, i] = max(floor, p[2])
    return H


def maps(H, px, cav=1., wrap=True, soft=.5):
    """H em metros, px = metros por pixel. Devolve (cavidade 0-1, normal OpenGL)."""
    m = 'wrap' if wrap else 'nearest'
    h = ndi.gaussian_filter(H, soft, mode=('nearest', m))
    dx = ndi.sobel(h, 1, mode=m) / 8 / px; dy = ndi.sobel(h, 0, mode='nearest') / 8 / px
    n = np.stack([-dx, dy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    a = np.zeros_like(h)
    for s, k in ((2, .9), (5, 1.), (12, .9), (26, .6)):                    # oclusão em várias escalas
        a += k * np.clip((ndi.gaussian_filter(h, s, mode=('nearest', m)) - h) / (s * px), 0, 1.2)
    return np.clip(np.exp(-1.5 * cav * a), 0, 1), n * .5 + .5
