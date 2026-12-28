"""Kit com dois níveis de detalhe, cor por vértice e exportação direta em GLB (sem passar pelo Blender).

FKit herda as primitivas de kit.py e guarda cada peça em `prims`. Peças de PAINT viram uma malha única por trecho do navio
(material `fit`), com a cor no vértice: rgb = raiz da cor linear, a = metal·0,5 + rugosidade·0,499.
Nível 0 = de perto; nível 1 = de longe (menos lados, sem o que é menor que `lo_min`). `with K.hi():` só de perto; `with K.lo():` só de longe."""
import json, math, struct
import numpy as np
from contextlib import contextmanager
from kit import Kit, TAU
import bpy  # noqa: F401 (carrega mathutils)
from mathutils.geometry import tessellate_polygon
from mathutils import Vector


def lin(h):
    c = [((h >> s) & 255) / 255 for s in (16, 8, 0)]
    return np.array([x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c])


# nome → (cor sRGB, rugosidade, metal)
PAINT = dict(
    iron=(0x26282b, .55, 0), white_s=(0xefebe1, .5, 0), steel=(0x84888c, .42, 1), brass=(0xcfa04e, .28, 1), teak=(0x8a5a34, .55, 0), cowl_in=(0x9a2a1e, .6, 0), tarp=(0x8c8570, .95, 0),
    door=(0x6e4526, .42, 0), port_rim=(0xa58a55, .42, 1), mast=(0xa9743c, .55, 0), bronze=(0x9a7238, .42, 1), boat=(0xf4f0e6, .5, 0), boat_in=(0xa57c52, .65, 0), canvas=(0xd9d3c2, .95, 0),
    rope_f=(0xb9a67a, 1, 0), red=(0xa1281c, .5, 0), grey=(0x8d8f8c, .6, 0), dark=(0x101113, .7, 0), cork=(0xc9a36a, .95, 0), leather=(0x3a2417, .5, 0), buff_f=(0xc58b48, .55, 0),
    oxide=(0x6a2a22, .75, 0), copper=(0xa8623c, .35, 1), cushion=(0x4c5a44, .9, 0), wicker=(0xb58f58, .9, 0), green=(0x2f4a3a, .6, 0), blue=(0x22355e, .7, 0), lead=(0x5f6266, .7, 0),
    inner=(0x9d978a, .85, 0), inner_floor=(0x7c6248, .9, 0), rust=(0x6b3a24, .9, 0), coal=(0x0c0c0d, .85, 0), brick_f=(0x8d5240, .95, 0), panel=(0x7a5230, .5, 0), cabin=(0xe2dccb, .7, 0))
# luz: nome → (cor, intensidade); 0 = vidro apagado
GLASS = dict(win_lit=(0xffc27a, 2.6), win_low=(0xffb468, 1.25), win_curt=(0xff9c58, .8), win_prom=(0xffd09a, 2.0), port_lit=(0xffc070, 3.0), lamp_white=(0xfff0d0, 14), lamp_deck=(0xffdca8, 12), lamp_red=(0xff2410, 12), lamp_green=(0x20ff60, 12), dome=(0xffdfa6, 1.3),
             win_dim=(0, 0), port_dark=(0, 0))


def rdp(P, tol):
    """Douglas-Peucker em 3D; devolve índices."""
    P = np.asarray(P, float); keep = {0, len(P) - 1}; st = [(0, len(P) - 1)]
    while st:
        a, b = st.pop()
        if b - a < 2:
            continue
        d = P[b] - P[a]; L = np.linalg.norm(d)
        q = P[a + 1:b] - P[a]
        e = np.linalg.norm(np.cross(q, d / L), axis=1) if L > 1e-9 else np.linalg.norm(q, axis=1)
        k = int(np.argmax(e))
        if e[k] > tol:
            keep.add(a + 1 + k); st += [(a, a + 1 + k), (a + 1 + k, b)]
    return sorted(keep)


class FKit(Kit):
    lo_min = .3                                                             # peça menor que isto some no nível 1

    def __init__(self):
        super().__init__()
        self.prims = []
        self.L = None                                                        # nível em emissão (None = os dois)
        self.mute = False

    @contextmanager
    def level(self, n):
        o = self.L, self.mute
        if self.L is not None and self.L != n:
            self.mute = True
        else:
            self.L = n
        try:
            yield
        finally:
            self.L, self.mute = o

    def hi(self):
        return self.level(0)

    def lo(self):
        return self.level(1)

    def raw(self, mat, verts, faces, uvs=None):
        if self.mute:
            return
        v = np.asarray(verts, float).reshape(-1, 3)
        w = v @ self.m[:3, :3].T + self.m[:3, 3]
        if uvs is None and mat not in PAINT and mat not in GLASS:
            uvs = []
            for f in faces:
                p = v[list(f)]; n = np.cross(p[1] - p[0], p[-1] - p[0])
                if len(f) > 3 and abs(n).sum() < 1e-12:
                    n = np.cross(p[2] - p[1], p[-1] - p[1])
                a = abs(n)
                uvs.append(p[:, [0, 2]] if a[1] >= a[0] and a[1] >= a[2] else p[:, [2, 1]] if a[0] >= a[2] else p[:, [0, 1]])
        self.prims.append((mat, self.L, w, faces, uvs, np.linalg.det(self.m[:3, :3]) < 0))

    # cada primitiva sai duas vezes: inteira e simplificada
    def _two(self, full, simple, size):
        if self.L is not None:
            (full if self.L == 0 else simple)()
            return
        with self.level(0):
            full()
        if size * max(np.linalg.norm(self.m[:3, :3], axis=0)) >= self.lo_min:
            with self.level(1):
                simple()

    def box(self, mat, x, y, z, w, h, d, r=0., col=False, faces='xXyYzZ'):
        s = super()
        self._two(lambda: s.box(mat, x, y, z, w, h, d, r, col, faces), lambda: s.box(mat, x, y, z, w, h, d, 0, False, faces), max(w, h, d))

    def lathe(self, mat, prof, seg=16, x=0, y=0, z=0, arc=TAU, flute=0, fdepth=0., ex=1, ez=1, caps=False):
        s = super(); q = np.array([(a, b, 0) for a, b in prof]); size = max(2 * q[:, 0].max() * max(ex, ez), np.ptp(q[:, 1]))
        lo = [prof[i] for i in rdp(q, max(.02, size * .035))]
        self._two(lambda: s.lathe(mat, prof, seg, x, y, z, arc, flute, fdepth, ex, ez, caps), lambda: s.lathe(mat, lo, max(5, min(seg, 8 if q[:, 0].max() < .8 else 12)), x, y, z, arc, 0, 0, ex, ez, caps), size)

    def tube(self, mat, pts, r, seg=8, close=False, caps=True, rs=None):
        s = super(); P = np.asarray(pts, float); size = np.linalg.norm(P.max(0) - P.min(0)) + 2 * r
        i = list(range(len(P))) if close else rdp(P, max(.03, size * .01))
        if close and len(P) > 12:
            i = i[::max(1, len(P) // 12)]
        self._two(lambda: s.tube(mat, pts, r, seg, close, caps, rs), lambda: s.tube(mat, P[i], r, 3 if r < .09 else 5, close, False, None if rs is None else [rs[k] for k in i]), size if r > .009 else 0)

    def flat(self, mat, lod=None):
        """Peças de um material: [(V, F, UV por canto ou None)]."""
        out = []
        for (m, L, v, faces, uvs, flip) in self.prims:
            if m != mat or (lod is not None and L is not None and L != lod):
                continue
            t, u = triangulate(v, faces, uvs)
            if flip:
                t = t[:, ::-1]; u = None if u is None else u[:, ::-1]
            out.append((v, t, u))
        return out

    @property
    def g(self):
        """Compatível com Kit.g (nível 0), para bake e wreck.py."""
        o = {}
        for (m, L, v, faces, uvs, flip) in self.prims:
            if L == 1:
                continue
            G = o.setdefault(m, {'v': [], 'f': [], 'uv': [], 'n': 0}); k = G['n']; G['v'].append(v); G['n'] += len(v)
            for i, f in enumerate(faces):
                u = [(float(q[0]), float(q[1])) for q in uvs[i]] if uvs is not None else [(0., 0.)] * len(f)
                f = [k + j for j in f]
                if flip:
                    f.reverse(); u.reverse()
                G['f'].append(f); G['uv'].append(u)
        return o

    @g.setter
    def g(self, v):
        pass

    def tris(self, lod=0):
        return sum(len(f) - 2 for p in self.prims if p[1] is None or p[1] == lod for f in p[3])


def triangulate(v, faces, uvs):
    T, U = [], []
    q4 = [f for f in faces if len(f) == 4]
    if len(q4) == len(faces) and len(faces):                                 # caso comum: só quadriláteros
        f = np.array(faces); t = np.concatenate([f[:, [0, 1, 2]], f[:, [0, 2, 3]]])
        u = None
        if uvs is not None:
            a = np.array([[tuple(c) for c in q] for q in uvs], float); u = np.concatenate([a[:, [0, 1, 2]], a[:, [0, 2, 3]]])
        return t, u
    for i, f in enumerate(faces):
        f = list(f); u = None if uvs is None else [tuple(c) for c in uvs[i]]
        if len(f) > 4:
            p = v[f]; n = np.zeros(3)
            for a, b in zip(p, np.roll(p, -1, 0)):
                n += np.cross(a, b)
            tr = tessellate_polygon([[Vector(q) for q in p]])
            for a, b, c in tr:
                if np.dot(np.cross(p[b] - p[a], p[c] - p[a]), n) < 0:
                    b, c = c, b
                T.append((f[a], f[b], f[c]));
                if u: U.append((u[a], u[b], u[c]))
        else:
            for k in range(1, len(f) - 1):
                T.append((f[0], f[k], f[k + 1]))
                if u: U.append((u[0], u[k], u[k + 1]))
    return np.array(T, int).reshape(-1, 3), (np.array(U, float).reshape(-1, 3, 2) if uvs is not None else None)


def corner_normals(V, F, angle=35.):
    """Normais por canto: média (pela área) das faces do mesmo vértice cujo ângulo com a face é menor que `angle`."""
    n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); A = np.linalg.norm(n, axis=1, keepdims=True); u = n / np.maximum(A, 1e-12)
    c = F.ravel(); fi = np.repeat(np.arange(len(F)), 3); o = np.argsort(c, kind='stable'); cs = c[o]; k = np.bincount(cs, minlength=len(V)); st = np.r_[0, np.cumsum(k)[:-1]]
    m = k[cs]; tot = int(m.sum()); a = np.repeat(np.arange(len(cs)), m); off = np.arange(tot) - np.repeat(np.r_[0, np.cumsum(m)[:-1]], m); b = st[cs[a]] + off
    fa, fb = fi[o[a]], fi[o[b]]; ok = np.einsum('ij,ij->i', u[fa], u[fb]) > math.cos(math.radians(angle))
    out = np.zeros((len(c), 3))
    for j in range(3):
        out[:, j] = np.bincount(o[a[ok]], weights=n[fb[ok], j], minlength=len(c))
    out /= np.maximum(np.linalg.norm(out, axis=1, keepdims=True), 1e-12)
    bad = np.abs(out).sum(1) < 1e-6; out[bad] = u[fi[bad]]
    return out.reshape(-1, 3, 3)


def paint(name):
    c, r, m = PAINT[name]
    return np.r_[np.sqrt(lin(c)), m * .5 + r * .499]


def glow(name):
    c, e = GLASS[name]
    return np.r_[np.sqrt(np.clip(lin(c) * e / 16, 0, 1)), 1.]


def weld(pos, nrm, uv=None, col=None, uv1=None):
    """Cantos → vértices únicos + índices."""
    q = [np.round(pos * 5e3).astype(np.int64), np.round(nrm * 120).astype(np.int64)]
    for a, k in ((uv, 4e3), (col, 255), (uv1, 3e4)):
        if a is not None:
            q.append(np.round(a * k).astype(np.int64))
    q = np.concatenate(q, 1); w = np.random.RandomState(3).randint(1, 2 ** 61, q.shape[1]) | 1
    with np.errstate(over='ignore'):
        h = (q * w).sum(1)
    _, i, inv = np.unique(h, return_index=True, return_inverse=True)
    f = lambda a: None if a is None else a[i].astype(np.float32)
    return f(pos), f(nrm), f(uv), f(col), f(uv1), inv.ravel().astype(np.uint32)


class GLB:
    """Escritor mínimo de glTF binário: nós vazios, malhas e materiais só com o nome."""

    def __init__(self):
        self.b, self.views, self.acc, self.mesh, self.mat, self.nodes, self.root = bytearray(), [], [], [], [], [], []

    def _acc(self, a, typ, target, comp=5126):
        while len(self.b) % 4:
            self.b.append(0)
        self.views.append(dict(buffer=0, byteOffset=len(self.b), byteLength=a.nbytes, target=target)); self.b += a.tobytes()
        d = dict(bufferView=len(self.views) - 1, componentType=comp, count=len(a), type=typ)
        if typ == 'VEC3' and target == 34962:
            d['min'] = a.min(0).tolist(); d['max'] = a.max(0).tolist()
        self.acc.append(d)
        return len(self.acc) - 1

    def material(self, n):
        if n not in self.mat:
            self.mat.append(n)
        return self.mat.index(n)

    def empty(self, name, parent=None):
        self.nodes.append(dict(name=name)); i = len(self.nodes) - 1
        self._link(i, parent)
        return i

    def _link(self, i, parent):
        if parent is None:
            self.root.append(i)
        else:
            self.nodes[parent].setdefault('children', []).append(i)

    def add(self, name, mat, pos, nrm, uv=None, col=None, uv1=None, parent=None):
        """pos, nrm…: por canto (N·3 linhas)."""
        p, n, u, c, u1, idx = weld(pos, nrm, uv, col, uv1)
        at = dict(POSITION=self._acc(p, 'VEC3', 34962), NORMAL=self._acc(n, 'VEC3', 34962))
        if u is not None:
            at['TEXCOORD_0'] = self._acc(u, 'VEC2', 34962)
        if u1 is not None:
            at['TEXCOORD_1'] = self._acc(u1, 'VEC2', 34962)
        if c is not None:
            at['COLOR_0'] = self._acc(c, 'VEC4', 34962)
        self.mesh.append(dict(name=name, primitives=[dict(attributes=at, indices=self._acc(idx, 'SCALAR', 34963, 5125), material=self.material(mat))]))
        self.nodes.append(dict(name=name, mesh=len(self.mesh) - 1)); self._link(len(self.nodes) - 1, parent)
        return len(idx) // 3

    def save(self, path):
        while len(self.b) % 4:
            self.b.append(0)
        j = dict(asset=dict(version='2.0', generator='titanic-lab'), scene=0, scenes=[dict(nodes=self.root)], nodes=self.nodes, meshes=self.mesh, accessors=self.acc, bufferViews=self.views, buffers=[dict(byteLength=len(self.b))],
                 materials=[dict(name=m, pbrMetallicRoughness=dict(baseColorFactor=[1, 1, 1, 1])) for m in self.mat])
        s = json.dumps(j, separators=(',', ':')).encode(); s += b' ' * (-len(s) % 4)
        open(path, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(s) + len(self.b)) + struct.pack('<II', len(s), 0x4E4F534A) + s + struct.pack('<II', len(self.b), 0x004E4942) + bytes(self.b))


def corners(chunks, angle=35.):
    """Junta [(V, F, UV|None, extra|None)] em arrays por canto: pos, nrm, uv, extra (valor por peça repetido por canto)."""
    P, N, U, E = [], [], [], []
    for (v, f, u, e) in chunks:
        if not len(f):
            continue
        g = np.linalg.norm(np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]), axis=1) > 1e-9
        f = f[g]; u = None if u is None else u[g]
        if not len(f):
            continue
        P.append(v[f].reshape(-1, 3)); N.append(corner_normals(v, f, angle).reshape(-1, 3))
        U.append(np.zeros((len(f) * 3, 2)) if u is None else u.reshape(-1, 2))
        if e is not None:
            E.append(np.repeat(np.asarray(e, float)[None], len(f) * 3, 0))
    if not P:
        return None
    return np.concatenate(P), np.concatenate(N), np.concatenate(U), (np.concatenate(E) if E else None)
