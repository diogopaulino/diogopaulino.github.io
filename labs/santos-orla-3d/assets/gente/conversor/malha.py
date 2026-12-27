"""Monta os vértices finais (normais suaves, UV no atlas, 2 ossos) e decima os LODs com meshoptimizer."""
import ctypes
import os

import numpy as np

_LIB = None
SIMPLIFY_LOCK_BORDER = 1
SIMPLIFY_PRUNE = 8
SIMPLIFY_REGULARIZE = 16
SIMPLIFY_PERMISSIVE = 32
VERTEX_LOCK = 1
VERTEX_PROTECT = 2


def lib():
    global _LIB
    if _LIB is None:
        here = os.path.dirname(os.path.abspath(__file__))
        path = os.environ.get('MESHOPT_LIB') or os.path.join(here, 'libmeshopt.so')
        _LIB = ctypes.CDLL(path)
        _LIB.meshopt_simplifyWithAttributes.restype = ctypes.c_size_t
        _LIB.meshopt_simplifyWithAttributes.argtypes = [
            ctypes.c_void_p, ctypes.c_void_p, ctypes.c_size_t, ctypes.c_void_p, ctypes.c_size_t, ctypes.c_size_t,
            ctypes.c_void_p, ctypes.c_size_t, ctypes.c_void_p, ctypes.c_size_t, ctypes.c_void_p,
            ctypes.c_size_t, ctypes.c_float, ctypes.c_uint, ctypes.c_void_p]
        _LIB.meshopt_optimizeVertexCache.restype = None
        _LIB.meshopt_optimizeVertexCache.argtypes = [ctypes.c_void_p, ctypes.c_void_p, ctypes.c_size_t, ctypes.c_size_t]
    return _LIB


def simplify(idx, pos, attrs, attr_w, target_tris, error=1.0, options=0, lock=None):
    L = lib()
    idx = np.ascontiguousarray(idx, dtype=np.uint32).reshape(-1)
    pos = np.ascontiguousarray(pos, dtype=np.float32)
    attrs = np.ascontiguousarray(attrs, dtype=np.float32)
    attr_w = np.ascontiguousarray(attr_w, dtype=np.float32)
    out = np.zeros(len(idx), dtype=np.uint32)
    err = ctypes.c_float(0)
    lk = None if lock is None else np.ascontiguousarray(lock, dtype=np.uint8)
    n = L.meshopt_simplifyWithAttributes(
        out.ctypes.data, idx.ctypes.data, len(idx), pos.ctypes.data, len(pos), 12,
        attrs.ctypes.data, attrs.shape[1] * 4, attr_w.ctypes.data, attrs.shape[1],
        None if lk is None else lk.ctypes.data, int(target_tris) * 3, float(error), int(options), ctypes.byref(err))
    return out[:n].reshape(-1, 3).copy(), err.value


def vcache(idx, nverts):
    L = lib()
    idx = np.ascontiguousarray(idx, dtype=np.uint32).reshape(-1)
    out = np.zeros_like(idx)
    L.meshopt_optimizeVertexCache(out.ctypes.data, idx.ctypes.data, len(idx), nverts)
    return out.reshape(-1, 3)


def compact(idx, arrays):
    """Reordena os vértices pela ordem de uso e descarta os não usados."""
    flat = idx.reshape(-1)
    first = {}
    order = []
    for v in flat:
        if v not in first:
            first[v] = len(order)
            order.append(v)
    remap = np.full(max(len(a) for a in arrays), -1, dtype=np.int64)
    order = np.array(order, dtype=np.int64)
    remap[order] = np.arange(len(order))
    return remap[flat].reshape(-1, 3), [a[order] for a in arrays]


def weld(P, eps=1e-5):
    key = np.round(P / eps).astype(np.int64)
    _, inv = np.unique(key, axis=0, return_inverse=True)
    return inv.reshape(-1)


def smoothing_groups(wc, cn, cos_thr=0.7):
    """Agrupa os cantos de cada ponto soldado cujas normais originais são próximas (preserva arestas duras)."""
    order = np.argsort(wc, kind='stable')
    group = np.empty(len(wc), dtype=np.int64)
    nxt = 0
    i = 0
    n = len(order)
    while i < n:
        j = i
        while j < n and wc[order[j]] == wc[order[i]]:
            j += 1
        reps = []
        for c in order[i:j]:
            for gid, rep in reps:
                if cn[c] @ rep > cos_thr:
                    group[c] = gid
                    break
            else:
                reps.append((nxt, cn[c]))
                group[c] = nxt
                nxt += 1
        i = j
    return group, nxt


def build(m, P2, W17, uv_xform, keep=None):
    """
    Devolve dict com pos, nor, uv, w (N×17), mat (N), idx (T×3), tmat (T).
    uv_xform[mat] = (ox, oy, sx, sy): uv' = o + s·uv.
    """
    cp, uvi, cn, tri, tmat = m['cp'], m['uvi'], m['cn'], m['tri'], m['tmat']
    if keep is not None:
        tri, tmat = tri[keep], tmat[keep]
    wc = weld(m['P'])[cp]
    group, ng = smoothing_groups(wc, cn)

    p = P2[cp[tri]]
    e = [p[:, 1] - p[:, 0], p[:, 2] - p[:, 1], p[:, 0] - p[:, 2]]
    fn = np.cross(e[0], -e[2])
    fl = np.linalg.norm(fn, axis=1, keepdims=True)
    fn = fn / np.maximum(fl, 1e-20)
    acc = np.zeros((ng, 3))
    for k in range(3):
        a, b = e[k], -e[(k + 2) % 3]
        cosang = (a * b).sum(1) / np.maximum(np.linalg.norm(a, axis=1) * np.linalg.norm(b, axis=1), 1e-20)
        ang = np.arccos(np.clip(cosang, -1, 1))
        np.add.at(acc, group[tri[:, k]], fn * ang[:, None])
    ln = np.linalg.norm(acc, axis=1, keepdims=True)
    bad = ln[:, 0] < 1e-12
    acc = acc / np.maximum(ln, 1e-20)

    cmat = np.zeros(len(cp), dtype=np.int64)
    cmat[tri.reshape(-1)] = np.repeat(tmat, 3)
    used = np.zeros(len(cp), dtype=bool)
    used[tri.reshape(-1)] = True
    keys = np.stack([cp, uvi, group, cmat], axis=1)[used]
    uniq, inv = np.unique(keys, axis=0, return_inverse=True)
    inv = inv.reshape(-1)
    vid = np.full(len(cp), -1, dtype=np.int64)
    vid[used] = inv
    idx = vid[tri]
    nor = acc[uniq[:, 2]]
    fix = bad[uniq[:, 2]]
    if fix.any():
        first = np.zeros(len(uniq), dtype=np.int64)
        first[inv] = np.nonzero(used)[0]
        nor[fix] = cn[first[fix]]
    uv = m['UV'][uniq[:, 1]].copy()
    for mi, (ox, oy, sx, sy) in uv_xform.items():
        sel = uniq[:, 3] == mi
        uv[sel] = uv[sel] * [sx, sy] + [ox, oy]
    # triângulos degenerados fora
    ok = (idx[:, 0] != idx[:, 1]) & (idx[:, 1] != idx[:, 2]) & (idx[:, 0] != idx[:, 2])
    return {'pos': P2[uniq[:, 0]], 'nor': nor, 'uv': uv, 'w': W17[uniq[:, 0]], 'mat': uniq[:, 3], 'idx': idx[ok], 'tmat': tmat[ok], 'cp': uniq[:, 0]}


def top2(w):
    """Mantém os 2 maiores pesos, renormalizados → (índices N×2, peso do primeiro N)."""
    order = np.argsort(-w, axis=1)[:, :2]
    a = np.take_along_axis(w, order, axis=1)
    w0 = a[:, 0] / np.maximum(a.sum(1), 1e-9)
    single = a[:, 1] < 1e-4
    order[single, 1] = order[single, 0]
    w0[single] = 1
    return order.astype(np.uint8), w0


def lod(v, target, error=1.0, permissive=False, prune=False, weights=(0.5, 1.0, 0.6), keep_tris=None, lock=None, pos=None):
    """`pos` troca as posições só para a medida de erro (ex.: cabeça ampliada para ganhar mais triângulos)."""
    idx = v['idx'] if keep_tris is None else v['idx'][keep_tris]
    attrs = np.concatenate([v['nor'], v['uv'], v['w']], axis=1)
    aw = np.concatenate([np.full(3, weights[0]), np.full(2, weights[1]), np.full(v['w'].shape[1], weights[2])])
    opts = (SIMPLIFY_PERMISSIVE if permissive else 0) | (SIMPLIFY_PRUNE if prune else 0)
    if target >= len(idx):
        return idx.copy(), 0.0
    out, err = simplify(idx, v['pos'] if pos is None else pos, attrs, aw, target, error, opts, lock)
    return out, err


def eye_fan(v, sel, sides=6, angle=1.0):
    """Olho de longe: leque de `sides` triângulos sobre a calota da frente do globo (polo = íris)."""
    tris = v['idx'][sel]
    ids = np.unique(tris)
    c = v['pos'][ids].mean(0)
    r = np.linalg.norm(v['pos'][ids] - c, axis=1).mean()
    front = tris[(v['pos'][tris].mean(1)[:, 2] - c[2]) > 0.25 * r]
    cand = np.unique(front)
    pc = v['pos'][cand]
    pole = cand[np.argmin(np.linalg.norm(pc - (c + [0, 0, r]), axis=1))]
    ring = []
    for k in range(sides):
        a = 2 * np.pi * k / sides
        d = np.array([np.cos(a) * np.sin(angle), np.sin(a) * np.sin(angle), np.cos(angle)])
        dist = np.linalg.norm(pc - (c + r * d), axis=1)
        dist[np.isin(cand, [pole] + ring)] = np.inf
        ring.append(cand[np.argmin(dist)])
    out = []
    for k in range(sides):
        t = [pole, ring[k], ring[(k + 1) % sides]]
        q = v['pos'][t]
        if np.cross(q[1] - q[0], q[2] - q[0]) @ (q.mean(0) - c) < 0:
            t = [t[0], t[2], t[1]]
        out.append(t)
    return np.array(out, dtype=v['idx'].dtype)


def finish(v, idx):
    idx = vcache(idx, len(v['pos']))
    idx, (pos, nor, uv, w) = compact(idx, [v['pos'], v['nor'], v['uv'], v['w']])
    bones, w0 = top2(w)
    return {'pos': pos, 'nor': nor, 'uv': uv, 'bones': bones, 'w0': w0, 'idx': idx}


def renormal(l):
    """
    Normais refeitas sobre a malha já decimada (LOD de longe): as originais, herdadas de dobras
    que sumiram, deixam facetas escuras. Média ponderada pelo ângulo entre as faces que tocam o
    mesmo ponto, ignorando as que olham para o lado oposto da normal original (camadas coladas).
    """
    pos, idx, nor0 = l['pos'], l['idx'], l['nor']
    wid = weld(pos)
    p = pos[idx]
    fn = np.cross(p[:, 1] - p[:, 0], p[:, 2] - p[:, 0])
    fn = fn / np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-20)
    groups = {}
    for k in range(3):
        a, b = p[:, (k + 1) % 3] - p[:, k], p[:, (k + 2) % 3] - p[:, k]
        cosang = (a * b).sum(1) / np.maximum(np.linalg.norm(a, axis=1) * np.linalg.norm(b, axis=1), 1e-20)
        ang = np.arccos(np.clip(cosang, -1, 1))
        for t, w in enumerate(wid[idx[:, k]]):
            groups.setdefault(int(w), []).append((t, ang[t]))
    out = nor0.copy()
    for v in range(len(pos)):
        g = groups.get(int(wid[v]))
        if not g:
            continue
        t = np.array([x[0] for x in g])
        w = np.array([x[1] for x in g])
        ok = fn[t] @ nor0[v] > -0.2
        n = (fn[t[ok]] * w[ok, None]).sum(0)
        ln = np.linalg.norm(n)
        if ln > 1e-9:
            out[v] = n / ln
    return {**l, 'nor': out}
