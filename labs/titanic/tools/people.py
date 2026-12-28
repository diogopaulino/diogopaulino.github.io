"""Gente de 1912: homem, mulher e criança com roupas da época, em três níveis de detalhe.
uso: MAKEHUMAN=<dados> python people.py <pasta_saida> [--preview pasta]

Corpo, terno, sapatos, cabelo e pele: MakeHuman (CC0). Sobretudos, vestidos, chapéus, xale e colete de cortiça: modelados aqui.
Cada malha traz todas as variantes de roupa; o app liga as que cada pessoa usa por máscara de bits (atributo _data).
_data = (oclusão, faixa de cor 0–4, variante 0–15, 1 = pele do rosto)."""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import bpy, bmesh
from mathutils.bvhtree import BVHTree
from PIL import Image, ImageFilter
from scipy.spatial import cKDTree
from scipy import ndimage as ndi
import human as H

B = H.B
NB = len(H.BONES)
ATLAS = 2048
# tiles do atlas: nome → (x, y, lado) em 1/16 do atlas
TILE = {
    'face0': (0, 0, 4), 'face1': (4, 0, 4), 'face2': (8, 0, 4), 'face3': (12, 0, 4),
    'suit': (0, 4, 5), 'coat': (5, 4, 5), 'gown': (10, 4, 6), 'dress': (10, 10, 6),
    'shawl': (0, 9, 3), 'belt': (3, 9, 2), 'kid': (0, 12, 4), 'hair': (4, 12, 2), 'neck': (4, 14, 2), 'hands': (6, 12, 2), 'shoes': (6, 14, 2),
    'hats': (8, 10, 2), 'hatw': (8, 12, 2), 'scarf': (8, 14, 2), 'eyes': (5, 9, 1), 'cap': (5, 10, 1), 'fur': (6, 9, 1), 'legs': (6, 10, 1), 'cork': (3, 11, 1)
}
SLOT = dict(none=0, a=1, b=2, c=3, hair=4)
rng = np.random.RandomState(1912)


def smooth(a, b, x):
    t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def tri(f):
    f = np.asarray(f)
    return f if f.shape[1] == 3 else np.concatenate([f[:, [0, 1, 2]], f[:, [0, 2, 3]]])


def rot(ax, a):
    c, s = math.cos(a), math.sin(a)
    m = np.eye(3)
    i, j = {'x': (1, 2), 'y': (2, 0), 'z': (0, 1)}[ax]
    m[i, i] = c; m[j, j] = c; m[i, j] = -s; m[j, i] = s
    return m


def fk(J, R):
    """R: {osso: matriz local} → matrizes globais 4x4 de pele."""
    G = np.zeros((NB, 4, 4))
    for i, p in enumerate(H.PARENT):
        m = np.eye(4)
        m[:3, :3] = R.get(H.BONES[i], np.eye(3))
        m[:3, 3] = J[i] - (J[p] if p >= 0 else 0)
        G[i] = m if p < 0 else G[p] @ m
    S = G.copy()
    S[:, :3, 3] -= np.einsum('bij,bj->bi', G[:, :3, :3], J)
    return G, S


def skin(v, w, S):
    h = np.concatenate([v, np.ones((len(v), 1))], 1)
    return np.einsum('nb,bij,nj->ni', w, S, h)[:, :3]


class Part:
    def __init__(self, name, v, f, uv, fuv, w, tile, slot='none', var=0, face=0, tint=None):
        self.name, self.v, self.f, self.uv, self.fuv, self.w = name, np.asarray(v, float), tri(f), np.asarray(uv, float), tri(fuv), w
        self.tile, self.slot, self.var, self.face, self.under = tile, SLOT[slot], var, face, None

    def normals(self):
        n = np.zeros_like(self.v)
        fn = np.cross(self.v[self.f[:, 1]] - self.v[self.f[:, 0]], self.v[self.f[:, 2]] - self.v[self.f[:, 0]])
        for k in range(3):
            np.add.at(n, self.f[:, k], fn)
        return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-12)


def clean(v, f, uv, fuv, w):
    """Descarta vértices sem uso."""
    f, fuv = tri(f), tri(fuv)
    a, i = np.unique(f, return_inverse=True)
    b, j = np.unique(fuv, return_inverse=True)
    return v[a], i.reshape(f.shape), uv[b], j.reshape(fuv.shape), w[a]


# ---------------------------------------------------------------- atlas
albedo = np.zeros((ATLAS, ATLAS, 4), np.float32); albedo[..., :3] = .5; albedo[..., 3] = 1
height = np.zeros((ATLAS, ATLAS), np.float32)
tintm = np.zeros((ATLAS, ATLAS), np.float32)


def rect(tile):
    k = ATLAS // 16
    x, y, s = TILE[tile]
    return x * k, y * k, s * k


def paste(tile, im, tint=0., hgt=None):
    """im: HxWx3/4 em 0–1 (linha 0 = topo). Ajusta ao tile."""
    x, y, s = rect(tile)
    a = np.asarray(Image.fromarray((np.clip(im, 0, 1) * 255).astype(np.uint8)).resize((s, s), Image.LANCZOS), np.float32) / 255
    albedo[y:y + s, x:x + s, :a.shape[2]] = a
    tintm[y:y + s, x:x + s] = tint if np.ndim(tint) == 0 else np.asarray(Image.fromarray((np.asarray(tint) * 255).astype(np.uint8)).resize((s, s)), np.float32) / 255
    if hgt is not None:
        height[y:y + s, x:x + s] = np.asarray(Image.fromarray(np.asarray(hgt, np.float32)).resize((s, s)), np.float32)


def to_atlas(p):
    """UV do tile (0–1, v para cima) → UV do atlas (v para baixo, como o glTF)."""
    x, y, s = TILE[p.tile]
    m = .35 / (ATLAS / 16)
    u = np.clip(p.uv, 0, 1) * (1 - 2 * m / s) + m / s
    return np.stack([(x + u[:, 0] * s) / 16, (y + (1 - u[:, 1]) * s) / 16], 1)


def raster(p, size):
    """Posição e normal por texel do tile da peça. Devolve pos, nrm, máscara (linha 0 = topo)."""
    pos = np.zeros((size, size, 3), np.float32); nrm = np.zeros((size, size, 3), np.float32); mk = np.zeros((size, size), bool)
    n = p.normals()
    q = np.stack([p.uv[:, 0] * size, (1 - p.uv[:, 1]) * size], 1)
    for a, b in zip(p.f, p.fuv):
        A, C, D = q[b]
        d = (C[0] - A[0]) * (D[1] - A[1]) - (D[0] - A[0]) * (C[1] - A[1])
        if abs(d) < 1e-9:
            continue
        x0, y0 = np.floor(q[b].min(0)).astype(int) - 1; x1, y1 = np.ceil(q[b].max(0)).astype(int) + 1
        x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, size - 1), min(y1, size - 1)
        X, Y = np.meshgrid(np.arange(x0, x1 + 1) + .5, np.arange(y0, y1 + 1) + .5)
        u = ((X - A[0]) * (D[1] - A[1]) - (D[0] - A[0]) * (Y - A[1])) / d
        w = ((C[0] - A[0]) * (Y - A[1]) - (X - A[0]) * (C[1] - A[1])) / d
        ok = (u >= -.02) & (w >= -.02) & (u + w <= 1.02)
        if not ok.any():
            continue
        yy, xx = np.nonzero(ok); u, w = u[ok][:, None], w[ok][:, None]
        pos[yy + y0, xx + x0] = p.v[a[0]] * (1 - u - w) + p.v[a[1]] * u + p.v[a[2]] * w
        nrm[yy + y0, xx + x0] = n[a[0]] * (1 - u - w) + n[a[1]] * u + n[a[2]] * w
        mk[yy + y0, xx + x0] = True
    nrm /= np.linalg.norm(nrm, axis=2, keepdims=True) + 1e-9
    return pos, nrm, mk


def noise3(p, f, seed=0):
    """Ruído de valor suave em 3D."""
    r = np.random.RandomState(seed).rand(32, 32, 32).astype(np.float32)
    q = (np.asarray(p) * f + 100.3).reshape(-1, 3).T % 32
    return ndi.map_coordinates(r, q, order=1, mode='grid-wrap').reshape(np.shape(p)[:-1]) - .5


def fbm(p, f, seed=0, o=3):
    return sum(noise3(p, f * 2 ** i, seed + i) * .5 ** i for i in range(o))


def paint(p, fn):
    """fn(pos, nrm) → (cor HxWx3, altura em mm, máscara de tinta). Escreve no tile e sangra as bordas."""
    x, y, s = rect(p.tile)
    pos, nrm, mk = raster(p, s)
    c, h, t = fn(pos, nrm)
    i = ndi.distance_transform_edt(~mk, return_distances=False, return_indices=True)
    c = np.broadcast_to(c, (s, s, 3))[i[0], i[1]]; h = np.broadcast_to(h, (s, s))[i[0], i[1]]; t = np.broadcast_to(t, (s, s))[i[0], i[1]]
    albedo[y:y + s, x:x + s, :3] = c; albedo[y:y + s, x:x + s, 3] = 1
    # altura em mm → texels, conforme a densidade da peça
    a = p.v[p.f]; area = np.linalg.norm(np.cross(a[:, 1] - a[:, 0], a[:, 2] - a[:, 0]), axis=1).sum()
    b = p.uv[p.fuv]; ua = np.abs((b[:, 1, 0] - b[:, 0, 0]) * (b[:, 2, 1] - b[:, 0, 1]) - (b[:, 2, 0] - b[:, 0, 0]) * (b[:, 1, 1] - b[:, 0, 1])).sum()
    dens = math.sqrt(ua * s * s / max(area, 1e-9)) / 1000
    height[y:y + s, x:x + s] = h * dens
    tintm[y:y + s, x:x + s] = t


# ---------------------------------------------------------------- Blender como canivete de malha
def new_mesh(v, f):
    me = bpy.data.meshes.new('m'); me.from_pydata(np.asarray(v).tolist(), [], [tuple(int(k) for k in q) for q in f]); me.update()
    o = bpy.data.objects.new('m', me); bpy.context.scene.collection.objects.link(o)
    return o


def take(o):
    dg = bpy.context.evaluated_depsgraph_get()
    e = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    e.calc_loop_triangles()
    v = np.array([q.co[:] for q in e.vertices]); f = np.array([t.vertices[:] for t in e.loop_triangles])
    bpy.data.objects.remove(o); bpy.data.meshes.remove(e)
    return v, f


def closed(v, f):
    o = new_mesh(v, f)
    bm = bmesh.new(); bm.from_mesh(o.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=0)
    bmesh.ops.triangulate(bm, faces=bm.faces); bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(o.data); bm.free()
    return take(o)


def slice_(v, f, cuts):
    """Corta por planos e tampa; fica o lado oposto à normal."""
    o = new_mesh(*closed(v, f))
    bm = bmesh.new(); bm.from_mesh(o.data)
    for co, no in cuts:
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=co, plane_no=no, clear_outer=True)
        bmesh.ops.holes_fill(bm, edges=[e for e in bm.edges if e.is_boundary], sides=0)
        bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.to_mesh(o.data); bm.free()
    return take(o)


def fuse(meshes, voxel=.0075, soften=8, cuts=(), target=3000):
    """Une sólidos por voxel, alisa, corta por planos ((ponto, normal): fica o lado oposto à normal) e simplifica."""
    V, F, n = [], [], 0
    for v, f in meshes:
        v, f = closed(v, f)
        V.append(v); F.append(f + n); n += len(v)
    o = new_mesh(np.concatenate(V), np.concatenate(F))
    m = o.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = voxel
    m = o.modifiers.new('s', 'SMOOTH'); m.factor = .5; m.iterations = soften
    v, f = take(o)
    o = new_mesh(*slice_(v, f, cuts))
    m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, target / max(1, len(o.data.polygons)))
    return take(o)


def wrap_uv(P, v, f, w):
    """Corpo em cilindro (costura atrás) no alto do tile e cada manga em uma faixa embaixo. Devolve uv, faces de uv."""
    arm = sum(w[:, B[k + s]] for k in ('arm', 'fore') for s in 'LR')[f].mean(1) > .55
    y0, y1 = v[:, 1].min(), v[:, 1].max()
    uv, fu = [], np.zeros_like(f)
    def put(q, ang, fn):
        """ang em 0–1 por vértice; faces que cruzam a costura ganham vértices em ang + 1."""
        t = ang[f[q]]; hi = (t.max(1) - t.min(1) > .5)[:, None] & (t < .5)
        k = f[q] + hi * len(v); u, i = np.unique(k, return_inverse=True)
        fu[q] = i.reshape(-1, 3) + sum(len(x) for x in uv)
        uv.append(fn(u % len(v), (ang[u % len(v)] + u // len(v)) * .92 + .03))
    a = .5 + np.arctan2(v[:, 0], v[:, 2] - .0) / (2 * np.pi)
    put(~arm, a, lambda i, t: np.stack([t, .3 + .69 * (v[i, 1] - y0) / (y1 - y0)], 1))
    for s, o in (('L', 0), ('R', .5)):
        A, C = P.J[B['arm' + s]], P.J[B['hand' + s]]; d = C - A; L = np.linalg.norm(d); d /= L
        r = v - A; t = r @ d; e = np.cross(d, [0, 0, 1.]); e /= np.linalg.norm(e); g = np.cross(d, e)
        an = .5 + np.arctan2(r @ e * (1 if s == 'L' else -1), r @ g * (1 if s == 'L' else -1)) / (2 * np.pi)
        q = arm & ((v[f].mean(1)[:, 0] > 0) == (s == 'L'))
        put(q, an, lambda i, z: np.stack([o + .01 + .48 * np.clip((t[i] / L + .15) / 1.2, 0, 1), .01 + .27 * z], 1))
    return np.concatenate(uv), fu


def nearest(src, w, v, k=5):
    d, i = cKDTree(src).query(v, k=k)
    a = 1 / (d + 1e-3) ** 2
    r = np.einsum('nk,nkb->nb', a, w[i])
    return r / r.sum(1, keepdims=True)


def rings(prof, seg=40, cap=True):
    """Tubo por anéis elípticos: prof = [(y, a, b, x, z)] de cima para baixo."""
    v = [(x + a * math.cos(t), y, z + b * math.sin(t)) for y, a, b, x, z in prof for t in np.linspace(0, 2 * math.pi, seg, endpoint=False)]
    f = [(i * seg + k, i * seg + (k + 1) % seg, (i + 1) * seg + (k + 1) % seg, (i + 1) * seg + k) for i in range(len(prof) - 1) for k in range(seg)]
    if cap:
        f = [t for q in f for t in ((q[0], q[1], q[2]), (q[0], q[2], q[3]))]
        for r, s in ((0, -1), (len(prof) - 1, 1)):
            c = len(v); v.append(np.mean(v[r * seg:(r + 1) * seg], 0))
            f += [(c, r * seg + (k + (s < 0)) % seg, r * seg + (k + (s > 0)) % seg) for k in range(seg)]
    return np.array(v, float), np.array(f)


def lathe(prof, seg=20, ex=1., ez=1.):
    v, f, uv, fuv = [], [], [], []
    L = [0]
    for i in range(1, len(prof)):
        L.append(L[-1] + math.hypot(prof[i][0] - prof[i - 1][0], prof[i][1] - prof[i - 1][1]))
    for i, (r, y) in enumerate(prof):
        for k in range(seg + 1):
            t = 2 * math.pi * k / seg
            v.append((r * ex * math.cos(t), y, r * ez * math.sin(t))); uv.append((k / seg, L[i] / L[-1]))
    for i in range(len(prof) - 1):
        for k in range(seg):
            a = i * (seg + 1) + k; b = a + seg + 1
            f += [(a, b, b + 1), (a, b + 1, a + 1)]
    return np.array(v), np.array(f), np.array(uv), np.array(f)


# ---------------------------------------------------------------- pessoa
class Person:
    def __init__(self, gender, age, muscle='average', weight='average', extra=()):
        self.c = H.body(gender, age, muscle, weight, extra=extra)
        self.raw = H.metres(H.relax(self.c), self.c)
        J0 = H.joints(self.c)
        # pose de repouso: pernas a prumo, braços a ~22° do corpo, cotovelo quase reto
        def swing(a, b, to):
            d = J0[B[b]] - J0[B[a]]; d /= np.linalg.norm(d); t = np.array(to, float); t /= np.linalg.norm(t)
            x = np.cross(d, t); s = np.linalg.norm(x); co = d @ t
            if s < 1e-6:
                return np.eye(3)
            x /= s; K = np.array([[0, -x[2], x[1]], [x[2], 0, -x[0]], [-x[1], x[0], 0]])
            return np.eye(3) + K * s + K @ K * (1 - co)
        R = {}
        for s, q in (('L', 1), ('R', -1)):
            R['thigh' + s] = swing('thigh' + s, 'shin' + s, (0, -1, .01))
            R['shin' + s] = R['thigh' + s].T @ swing('shin' + s, 'foot' + s, (0, -1, -.05))
            G = R['thigh' + s] @ R['shin' + s]
            R['foot' + s] = G.T @ rot('y', -q * .06)
            R['arm' + s] = swing('arm' + s, 'fore' + s, (q * .36, -1, 0))
            R['fore' + s] = R['arm' + s].T @ swing('fore' + s, 'hand' + s, (q * .3, -1, .12))
        G, self.S0 = fk(J0, R)
        self.J = G[:, :3, 3].copy()
        w = H.WEIGHTS
        self.v = skin(self.raw, w, self.S0)
        body = np.unique(H.FACES[H.group_faces('body')])
        dy = self.v[body][:, 1].min()
        self.v[:, 1] -= dy; self.J[:, 1] -= dy; self.S0[:, 1, 3] -= dy
        hip, knee = self.J[B['thighL']][1], self.J[B['shinL']][1]
        for k, (dx, dz) in dict(F=(0, 1), B=(0, -1), L=(1, 0), R=(-1, 0)).items():
            self.J[B['sk' + k]] = (dx * .09, hip + .03, dz * .07); self.J[B['hem' + k]] = (dx * .13, knee, dz * .11)
        self.hip, self.knee, self.neck, self.waist = hip, knee, self.J[B['neck']][1], self.J[B['spine']][1]
        self.parts = []
        self.tights = self.mesh_of('helper-tights')
        self.tree_v = self.v[np.unique(H.FACES[H.group_faces('body')])]; self.tree_w = w[np.unique(H.FACES[H.group_faces('body')])]

    def mesh_of(self, *g):
        f = tri(H.FACES[H.group_faces(*g)])
        a, i = np.unique(f, return_inverse=True)
        return self.v[a], i.reshape(f.shape)

    def add(self, p):
        self.parts.append(p)
        return p

    def skin_part(self, name, keep, crop, tile, **k):
        """Pedaço da pele original, com a UV recortada para o tile."""
        m = H.group_faces('body')
        f, fu = H.FACES[m], H.FUV[m]
        q = keep(self.v[f].mean(1), H.UV[fu].mean(1))
        x0, y0, x1, y1 = crop
        uv = (H.UV - [x0, y0]) / [x1 - x0, y1 - y0]
        return self.add(Part(name, *clean(self.v, f[q], uv, fu[q], H.WEIGHTS), tile, **k))

    def cloth(self, path, tile, slot='none', var=0, hide=None, uvfn=None, inflate=0.):
        c = H.Cloth(path)
        v = skin(H.metres(c.fit(self.c), self.c), c.weights(), self.S0)
        uv = c.uv if uvfn is None else uvfn(c.uv)
        f, fu = c.f, c.fuv
        if hide is not None:
            q = hide(v[f].mean(1)); f, fu = f[q], fu[q]
        p = Part(os.path.basename(path), *clean(v, f, uv, fu, c.weights()), tile, slot=slot, var=var)
        if inflate:
            p.v = p.v + p.normals() * inflate
        self.add(p)
        return p, c

    def garment(self, name, solids, tile, slot, var, cuts, target=2600, voxel=.0075, soften=8, skirt=None, cuffs=-.05):
        # punhos: corta só o corpo (as pernas somem dentro da saia)
        q = []
        for s in 'LR':
            a, b = self.J[B['fore' + s]], self.J[B['hand' + s]]; d = (b - a) / np.linalg.norm(b - a)
            q.append((b - d * cuffs, (d[0] * .4, d[1], 0)))
        # manga passa 2,5 cm do pulso: a malha de apoio acaba antes da mão
        tubes = []
        if name != 'dress':
            for s in 'LR':
                a, b = self.J[B['fore' + s]], self.J[B['hand' + s]]; d = (b - a) / np.linalg.norm(b - a); r = .19 * np.linalg.norm(b - a)
                x = np.cross(d, [0, 0, 1.]); x /= np.linalg.norm(x); y = np.cross(d, x)
                t, g = rings([(0, r, r * 1.1, 0, 0), (1, r, r * 1.12, 0, 0)], 20)
                o = (t[:, 1:2] * .165 - .14) * d + b; tubes.append((o + t[:, :1] * x + t[:, 2:] * y, g))
        v, f = fuse([slice_(*solids[0], q)] + solids[1:] + tubes, voxel, soften, cuts, target)
        w = nearest(self.tree_v, self.tree_w, v)
        # só a manga segue o braço: a barra do casaco passa perto da mão e não pode ser puxada por ela
        for s in 'LR':
            a, b = self.J[B['arm' + s]], self.J[B['hand' + s]]; t = np.clip((v - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1.1)
            far = smooth(.085, .1, np.linalg.norm(v - a - t[:, None] * (b - a), axis=1)) * smooth(a[1] - .1, a[1] - .2, v[:, 1])
            k = [B['arm' + s], B['fore' + s], B['hand' + s]]; m = w[:, k] * far[:, None]; w[:, k] -= m; w[:, B['hips']] += m.sum(1)
        # mão e pé não puxam o tecido
        for s in 'LR':
            w[:, B['fore' + s]] += w[:, B['hand' + s]]; w[:, B['hand' + s]] = 0
        if skirt:
            w = self.skirt_weights(v, w, *skirt)
        # tampa da barra vira forro escuro separado, para não escurecer a normal do tecido
        hem = v[:, 1].min(); cap = (v[f][:, :, 1] < hem + .006).all(1)
        if cap.any():
            a, i = np.unique(f[cap], return_inverse=True); i = i.reshape(-1, 3)
            self.add(Part('lining', v[a], i, np.full((len(a), 2), .5), i, w[a], 'legs', slot='none', var=var)); f = f[~cap]
        uv, fuv = wrap_uv(self, v, f, w)
        return self.add(Part(name, v, f, uv, fuv, w, tile, slot=slot, var=var))

    def skirt_weights(self, v, w, top, hem):
        """Da linha do quadril para baixo o tecido segue os ossos de saia (frente, costas, lados; joelho e barra)."""
        near = (np.abs(v[:, 0]) < .3) & (v[:, 1] < top + .02)
        arm = w[:, [B[k + s] for k in ('arm', 'fore', 'hand') for s in 'LR']].sum(1)
        t = (1 - smooth(top - .16, top, v[:, 1])) * near * (1 - np.clip(arm * 1.5, 0, 1))
        a = np.arctan2(v[:, 0], v[:, 2])
        q = np.stack([np.clip(np.cos(a), 0, 1), np.clip(-np.cos(a), 0, 1), np.clip(np.sin(a), 0, 1), np.clip(-np.sin(a), 0, 1)], 1) ** 2
        q /= q.sum(1, keepdims=True)
        lo = smooth(self.knee + .12, self.knee - .1, v[:, 1])[:, None] if False else (1 - smooth(self.knee - .1, self.knee + .14, v[:, 1]))[:, None]
        s = np.zeros((len(v), NB))
        s[:, [B['skF'], B['skB'], B['skL'], B['skR']]] = q * (1 - lo)
        s[:, [B['hemF'], B['hemB'], B['hemL'], B['hemR']]] = q * lo
        out = w * (1 - t[:, None]) + s * t[:, None]
        return out / out.sum(1, keepdims=True)

    def rigid(self, name, geo, tile, slot, var, bone, off=(0, 0, 0), R=None):
        v, f, uv, fuv = geo
        v = np.asarray(v, float)
        if R is not None:
            v = v @ R.T
        w = np.zeros((len(v), NB)); w[:, B[bone]] = 1
        return self.add(Part(name, v + off, f, uv, fuv, w, tile, slot=slot, var=var))


def read(path):
    return np.asarray(Image.open(os.path.join(H.DATA, path)).convert('RGBA'), np.float32) / 255


HEAD_CROP = (.628, .146, 1.0, .836)            # recorte da cabeça na UV do MakeHuman (v para cima)
HAND_CROP = (.355, .005, .765, .205)
NECK_CROP = (.24, .84, .54, .99)


def crop(im, c):
    h, w = im.shape[:2]
    x0, y0, x1, y1 = c
    return im[int((1 - y1) * h):int((1 - y0) * h), int(x0 * w):int(x1 * w)]


def inflated(P, k, fn=None, soften=10):
    """Malha de apoio (helper-tights) afastada do corpo e alisada: some a anatomia, fica o caimento."""
    v, f = P.tights
    p = Part('t', v, f, np.zeros((1, 2)), np.zeros_like(f), None, 'suit')
    n = p.normals()
    q = v + n * (k if fn is None else fn(v)[:, None])
    e = np.unique(np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1), axis=0)
    deg = np.bincount(e.ravel(), minlength=len(v))[:, None]
    for _ in range(soften):
        s = np.zeros_like(q); np.add.at(s, e[:, 0], q[e[:, 1]]); np.add.at(s, e[:, 1], q[e[:, 0]])
        q = q * .5 + s / deg * .5
    return q, f


# ---------------------------------------------------------------- peças do rosto
def head_frame(P):
    """Medidas da cabeça: olhos, topo, ponta do nariz e semieixos na altura da aba do chapéu."""
    m = np.unique(H.FACES[H.group_faces('body')])
    v = P.v[m]
    eye = np.mean([P.v[np.unique(H.FACES[H.group_faces('joint-%s-eye' % s)])].mean(0) for s in 'lr'], 0)
    hd = v[v[:, 1] > eye[1] - .13]
    front = hd[(np.abs(hd[:, 0]) < .012) & (hd[:, 1] < eye[1] - .015) & (hd[:, 1] > eye[1] - .07)]
    nose = front[front[:, 2].argmax()]
    r = hd[(np.abs(hd[:, 1] - eye[1] - .055) < .02)]
    P.eye, P.nose, P.top = eye, nose, hd[:, 1].max()
    P.hx, P.hz = np.abs(r[:, 0]).max(), (r[:, 2].max() - r[:, 2].min()) / 2
    P.hc = np.array([0, eye[1] + .055, (r[:, 2].max() + r[:, 2].min()) / 2])
    P.scale = (P.top - eye[1]) / .115


def shell(P, name, sel, thick, tile, slot, var, minus=False):
    """Casca sobre a pele da cabeça: cabelo, bigode, barba, lenço. thick(v) em metros; ≤ 0 some na pele."""
    m = H.group_faces('body')
    f = H.FACES[m]
    q = sel(P.v[f].mean(1)) & (H.UV[H.FUV[m]].mean(1)[:, 0] > HEAD_CROP[0]) & (H.UV[H.FUV[m]].mean(1)[:, 1] > HEAD_CROP[1])
    f = tri(f[q])
    a, i = np.unique(f, return_inverse=True); i = i.reshape(f.shape)
    p = Part(name, P.v[a], i, np.zeros((len(a), 2)), i, H.WEIGHTS[a], tile, slot=slot, var=var)
    t = thick(p.v)
    p.v = p.v + p.normals() * t[:, None]
    d = p.v - P.hc
    p.uv = np.stack([.5 + np.arctan2(d[:, 0], d[:, 2]) / (2 * np.pi), np.clip(.5 + d[:, 1] / .32, 0, 1)], 1)
    # emenda atrás da cabeça
    u = p.uv[p.f][:, :, 0]; w = (u.max(1) - u.min(1)) > .5
    p.f = p.f[~w]; p.fuv = p.fuv[~w]
    if w.any():
        g = i[w]; k = np.unique(g); mp = {int(x): len(p.uv) + n for n, x in enumerate(k)}
        nu = p.uv[k].copy(); nu[nu[:, 0] < .5, 0] += 1; nu[:, 0] = np.minimum(nu[:, 0], 1)
        p.uv = np.concatenate([p.uv, nu]); p.f = np.concatenate([p.f, g]); p.fuv = np.concatenate([p.fuv, np.vectorize(mp.get)(g)])
    return P.add(p)


def hairline(P, v):
    """Quanto o ponto está acima da linha do cabelo (m)."""
    k = P.scale
    z = (v[:, 2] - P.hc[2]) / P.hz
    lim = np.interp(z, [-1, -.35, .0, .08, .2, .4, .62, 1], np.array([-.082, -.074, -.03, .0, .034, .058, .074, .078]) * k)
    return v[:, 1] - P.eye[1] - lim


def ball(c, r, seg=14):
    t = np.linspace(0, np.pi, seg)
    v, f, *_ = lathe([(max(math.sin(a), 1e-4), math.cos(a)) for a in t], seg * 2)
    return v * r + c, f


def face_parts(P, tile):
    nk = P.neck - .035
    P.skin_part('face', lambda c, u: (c[:, 1] > nk) & (u[:, 0] > HEAD_CROP[0]) & (u[:, 1] > HEAD_CROP[1]), HEAD_CROP, tile, face=1, slot='hair')
    c = H.Cloth('eyes/low-poly/low-poly.mhclo')
    P.add(Part('eyes', *clean(skin(H.metres(c.fit(P.c), P.c), c.weights(), P.S0), c.f, c.uv, c.fuv, c.weights()), 'eyes'))
    wr = abs(P.J[B['handL']][0]) - .0
    wy = P.J[B['handL']][1]
    P.skin_part('hands', lambda c, u: (np.abs(c[:, 0]) > .12) & (c[:, 1] < wy + .03) & (c[:, 1] > P.knee) & (u[:, 1] < HAND_CROP[3]) & (u[:, 0] > HAND_CROP[0]) & (u[:, 0] < HAND_CROP[2]), HAND_CROP, 'hands')


def hat(P, name, prof, var, slot, tile='hats', tilt=0., lift=0., grow=.008, bend=None):
    """prof: (r, y) com r = 1 na testa; além de 1, o excesso conta em decímetros."""
    a, b = P.hx + grow, P.hz + grow
    v, f, uv, fu = lathe(prof, 28)
    r = np.hypot(v[:, 0], v[:, 2]); ex = np.maximum(r - 1, 0) * .1
    u = v[:, [0, 2]] / np.maximum(r, 1e-6)[:, None]; k = np.minimum(r, 1)
    v = np.stack([u[:, 0] * (k * a + ex), v[:, 1] * P.scale, u[:, 1] * (k * b + ex)], 1)
    if bend is not None:
        v = bend(v)
    v = v @ rot('x', tilt).T
    return P.rigid(name, (v, f, uv, fu), tile, slot, var, 'head', P.hc + [0, lift, 0])


# ---------------------------------------------------------------- tecidos
def folds(pos, seed, amt=1.):
    """Dobras de tecido: ruído esticado na vertical, em mm."""
    q = pos * np.array([1, .22, 1])
    a = fbm(q, 14, seed, 3)
    return a * 7 * amt


def weave(pos, f=900):
    return (np.sin(pos[..., 0] * f + pos[..., 2] * f * .7) * np.sin(pos[..., 1] * f)) * .5


def line(d, w):
    return np.exp(-(d / w) ** 2)


def coat_paint(P, hem, base=.66, buttons=True, seed=3, long=True):
    chest = P.J[B['chest']][1]
    def fn(p, n):
        x, y, z = p[..., 0], p[..., 1], p[..., 2]
        front = n[..., 2] > .1
        body = np.abs(x) < P.J[B['armL']][0] * .98
        h = folds(p, seed) + weave(p) * .15
        t = np.ones_like(x)
        c = base * (1 + fbm(p, 9, seed + 5) * .22 + fbm(p, 60, seed + 6, 2) * .1)
        ov = .028
        ln = line(x - ov, .0025) * front * body * (y < chest + .12)
        c = c * (1 - .45 * ln); h = h + (x < ov) * front * body * 1.2 - ln * 1.2
        # lapelas: V do pescoço até o peito
        ly = (P.neck - y) / max(P.neck - chest + .02, .05)
        lap = front * body * (ly > -.15) * (ly < 1.35) * (np.abs(x) < .035 + .085 * np.clip(1 - ly * .72, 0, 1)) * (np.abs(x) > .012)
        e = front * body * (ly > -.15) * (ly < 1.35) * line(np.abs(x) - (.035 + .085 * np.clip(1 - ly * .72, 0, 1)), .003)
        c = c * (1 - .1 * lap - .4 * e); h = h + lap * 1.6
        col = np.clip((y - P.neck + .035) / .012, 0, 1)
        c = c * (1 - .18 * col); h = h + col * 1.5
        if buttons:
            for k in range(4):
                for s in (-1, 1):
                    d = np.hypot(x - ov - s * .055 + .03 * 0, y - (chest - .02 - k * .105))
                    b = (d < .0125) * front * body
                    c = np.where(b, .2, c); t = np.where(b, 0, t); h = np.where(b, 3., h)
        # bolsos, punhos e barra
        for s in (-1, 1):
            pk = (np.abs(x - s * .12) < .075) * front * body * line(y - (P.hip - .02), .003)
            c = c * (1 - .4 * pk); h = h - pk
        sl = np.abs(p[..., 0]) > P.J[B['armL']][0]
        cu = sl * line(y - (P.J[B['handL']][1] + .1), .003)
        c = c * (1 - .35 * cu)
        c = c * (1 - .2 * line(y - hem - .012, .004))
        return np.repeat(c[..., None], 3, 2), h, t
    return fn


def dress_paint(P, seed=11):
    waist = P.waist + .07
    def fn(p, n):
        x, y, z = p[..., 0], p[..., 1], p[..., 2]
        a = np.arctan2(x, z)
        arm = (np.abs(x) > P.J[B['armL']][0] * .95) & (y > P.hip + .12) | (np.abs(x) > P.J[B['handL']][0] * .84)
        sk = np.clip((waist - y) / .25, 0, 1) * ~arm
        pleat = np.sin(a * 26 + fbm(p, 4, seed) * 5) * sk
        h = folds(p, seed, .8) + pleat * 2.2 + weave(p, 1200) * .1
        c = .7 * (1 + fbm(p, 7, seed + 2) * .16 + pleat * .06)
        t = np.ones_like(x)
        # gola alta e peitilho de renda, cinto de fita, punhos
        fr = n[..., 2] > .05
        yoke = ((y > P.neck - .015) | (fr & (np.abs(x) < .055 * np.clip((y - P.neck + .17) / .13, 0, 1)) & (y > P.neck - .17))) & ~arm
        lace = .82 + .12 * np.sin(x * 900) * np.sin(y * 900)
        c = np.where(yoke, lace, c); t = np.where(yoke, .12, t); h = np.where(yoke, lace * 2, h)
        belt = np.abs(y - waist) < .024
        c = np.where(belt & ~arm, c * .42, c); h = h + (belt & ~arm) * 2.
        cu = arm & (y < P.J[B['handL']][1] + .055)
        c = np.where(cu, lace, c); t = np.where(cu, .12, t)
        for k in range(7):
            b = (np.hypot(x, y - (P.neck - .2 - k * .032)) < .006) & fr & ~arm & (y > waist + .02)
            c = np.where(b, .9, c); t = np.where(b, .1, t); h = np.where(b, 2.5, h)
        c = c * (1 - .25 * line(y - .13, .004) - .25 * line(y - .17, .004))
        return np.repeat(c[..., None], 3, 2), h, t
    return fn


def strands(base, seed, dirv=(0, 1, 0)):
    """Cabelo: fios ao longo de dirv."""
    r = np.random.RandomState(seed)
    def fn(p, n):
        a = np.arctan2(p[..., 0], p[..., 2] + .02)
        s = noise3(np.stack([a * 9, p[..., 1] * 3, p[..., 2] * 2], -1), 3, seed) + noise3(np.stack([a * 26, p[..., 1] * 5, p[..., 0] * 3], -1), 4, seed + 1) * .7
        c = base * (1 + s * .9)
        return np.repeat(np.clip(c, .05, 1)[..., None], 3, 2), s * 3, np.ones_like(c)
    return fn


# ---------------------------------------------------------------- homem
def man():
    P = Person('male', 'young'); head_frame(P)
    face_parts(P, 'face0')
    p, _ = P.cloth('clothes/male_elegantsuit01/male_elegantsuit01.mhclo', 'suit', slot='a')
    # avesso claro que aparece na costura do ombro: aponta para um pedaço liso do tecido
    t = read('clothes/male_elegantsuit01/male_elegantsuit01_diffuse.png')[..., :3].mean(2); c = p.uv[p.fuv].mean(1); h, w = t.shape
    q = (t[np.clip(((1 - c[:, 1]) * h).astype(int), 0, h - 1), np.clip((c[:, 0] * w).astype(int), 0, w - 1)] > .17) & (np.abs(p.v[p.f].mean(1)[:, 0]) > .1) & (p.v[p.f].mean(1)[:, 1] > P.J[B['foreL']][1])
    p.uv = np.concatenate([p.uv, [[.098, .707]]]); p.fuv[q] = len(p.uv) - 1
    P.cloth('clothes/shoes01/shoes01.mhclo', 'shoes', hide=lambda c: c[:, 1] < .125)
    P.skin_part('neck', lambda c, u: (c[:, 1] > P.neck - .05) & (np.abs(c[:, 0]) < .09) & (u[:, 0] < .6) & (u[:, 1] > .8), NECK_CROP, 'neck')
    hl = lambda c: hairline(P, c) > .004
    shell(P, 'hair', hl, lambda v: smooth(0, .035, hairline(P, v)) * (.006 + .012 * smooth(P.eye[1] + .03, P.top, v[:, 1])) + .0008, 'hair', 'hair', 0)
    k = P.scale; nb = P.nose[1] - .012 * k
    shell(P, 'moustache', lambda c: (np.abs(c[:, 0]) < .034 * k) & (c[:, 1] < nb + .002) & (c[:, 1] > nb - .017 * k) & (c[:, 2] > P.eye[2] - .005),
          lambda v: .007 * smooth(.036 * k, .012 * k, np.abs(v[:, 0])) * 0 + .006 * (1 - smooth(.02 * k, .036 * k, np.abs(v[:, 0]))) + .001, 'hair', 'hair', 6)
    shell(P, 'beard', lambda c: (c[:, 1] < nb + .012 * k * np.clip(np.abs(c[:, 0]) / .05, 0, 2)) & (c[:, 1] > P.eye[1] - .135 * k) & (c[:, 2] > P.hc[2] + .012) & ((c[:, 1] < nb - .034 * k) | (np.abs(c[:, 0]) > .03 * k)),
          lambda v: .009 * (1 - smooth(nb - .03 * k, nb + .02 * k, v[:, 1])) + .001, 'hair', 'hair', 9)
    hats_m(P)
    # sobretudo até abaixo do joelho
    hem = P.knee - .1
    t = inflated(P, .036, None, 14)
    sk = rings([(P.waist + .16, .165, .12, 0, .0), (P.waist, .172, .135, 0, .0), (P.hip, .2, .155, 0, .0), (P.knee + .1, .215, .175, 0, .0), (hem - .02, .235, .195, 0, .0)], 40)
    nk = P.neck
    cuts = [((0, nk + .02, 0), (0, 1, .55)), ((0, hem, 0), (0, -1, 0))]
    p = P.garment('coat', [t, sk], 'coat', 'b', 1, cuts, 3000, skirt=(P.hip + .05, hem))
    paint(p, coat_paint(P, hem)); P.coat_hem = hem
    lifebelt(P, .064)
    return P


def lifebelt(P, k):
    """Colete de cortiça de 1912: lona crua, blocos em relevo, abas nos ombros. UV plana: metade frente, metade costas."""
    top, low, ax = P.neck - .045, P.waist + .015, P.J[B['armL']][0]
    t = inflated(P, k, None, 16)
    cuts = [((0, top + .055, 0), (0, 1, 0)), ((0, low, 0), (0, -1, 0)), ((ax * .93, 0, 0), (1, 0, 0)), ((-ax * .93, 0, 0), (-1, 0, 0))]
    v, f = fuse([t], .009, 8, cuts, 800)
    n = Part('b', v, f, np.zeros((1, 2)), f, None, 'belt').normals()
    c = np.abs(((v[:, 0] / ax + 1) * 1.5) % 1 - .5) * 2
    v = v + n * ((1 - c ** 4) * (np.abs(n[:, 2]) > .4) * (v[:, 1] < top) * .012)[:, None]
    u = np.clip(v[:, 0] / ax * .24 + .25, .01, .49); h = np.clip((v[:, 1] - low) / (top + .055 - low), 0, 1)
    uv = np.concatenate([np.stack([u, h], 1), np.stack([1 - u, h], 1)])
    back = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])[:, 2] < 0
    w = nearest(P.tree_v, P.tree_w, v)
    for s in 'LR':
        w[:, B['clav' + s]] += w[:, B['arm' + s]]; w[:, B['arm' + s]] = 0
    P.add(Part('lifebelt', v, f, uv, f + back[:, None] * len(v), w, 'belt', slot='none', var=7))


def hats_m(P):
    # coco
    hat(P, 'bowler', [(1.0, -.004), (1.18, -.012), (1.42, -.008), (1.5, .004), (1.44, .003), (1.16, .002), (1.015, .008), (1.01, .035), (.985, .07), (.9, .1), (.7, .12), (.4, .131), (.0, .135)], 2, 'c', tilt=-.04, lift=.004)
    # cartola
    hat(P, 'top hat', [(1.0, -.004), (1.2, -.01), (1.45, .002), (1.47, .01), (1.2, .0), (1.01, .006), (.985, .07), (1.0, .15), (1.05, .172), (1.04, .178), (.5, .18), (.0, .18)], 3, 'c', tilt=-.05, lift=.004)
    # boné de pano: copa mole puxada para a frente e pala curta
    def cap(v):
        f = np.clip(v[:, 2] / .12, -1, 1.6); r = np.hypot(v[:, 0], v[:, 2])
        v = v.copy(); up = smooth(.0, .03, v[:, 1])
        v[:, 2] += up * .022; v[:, 1] -= up * np.clip(f, 0, 2) * .022
        pk = (v[:, 1] < .003) & (v[:, 2] > 0)
        v[:, 2] += pk * np.clip(np.cos(np.arctan2(v[:, 0], v[:, 2])), 0, 1) ** 1.5 * .035; v[:, 1] -= pk * np.clip(v[:, 2] - .1, 0, 1) * .35
        return v
    hat(P, 'cap', [(1.0, -.002), (1.12, -.004), (1.13, .0), (1.02, .004), (1.05, .02), (1.22, .038), (1.28, .05), (1.1, .064), (.75, .073), (.35, .077), (.0, .078)], 4, 'c', tilt=-.06, bend=cap)
    # quepe de oficial: faixa, copa larga e pala preta
    def peak(v):
        v = v.copy(); pk = (v[:, 1] < .004)
        c = np.clip(np.cos(np.arctan2(v[:, 0], v[:, 2])), 0, 1)
        v[:, 2] += pk * c ** 1.2 * np.clip(np.hypot(v[:, 0], v[:, 2]) - .1, 0, .1) * 2.6; v[:, 1] -= pk * c * np.clip(v[:, 2] - .1, 0, 1) * .5
        up = smooth(.035, .07, v[:, 1]); v[:, 1] += up * v[:, 2] * .13
        return v
    hat(P, 'officer', [(1.0, -.002), (1.1, -.003), (1.11, .0), (1.02, .004), (1.015, .042), (1.06, .046), (1.32, .064), (1.36, .072), (1.28, .08), (.7, .084), (.0, .085)], 5, 'c', tile='cap', tilt=-.05, bend=peak)


# ---------------------------------------------------------------- mulher
def woman():
    P = Person('female', 'young'); head_frame(P)
    face_parts(P, 'face2')
    c = H.Cloth('clothes/shoes01/shoes01.mhclo')
    P.cloth('clothes/shoes01/shoes01.mhclo', 'shoes', hide=lambda c: c[:, 1] < .125)
    t = inflated(P, .003, None, 2); legs(P, t, P.knee + .1)
    k = P.scale
    # penteado gibson: volume solto em volta da testa e coque no alto
    shell(P, 'hair', lambda c: hairline(P, c) > .002,
          lambda v: .002 + k * .03 * smooth(-.002, .03, hairline(P, v)) * (.35 + .65 * smooth(-.6, .3, (v[:, 2] - P.hc[2]) / P.hz)) * (1 - .35 * smooth(P.eye[1] + .09 * k, P.top, v[:, 1])), 'hair', 'hair', 0)
    bv, bf, bu, bfu = lathe([(max(math.sin(a), 1e-4), math.cos(a)) for a in np.linspace(0, np.pi, 9)], 16)
    bv = (bv * np.array([.056, .036, .05]) * k) @ rot('x', -.7).T
    P.rigid('bun', (bv, bf, bu, bfu), 'hair', 'hair', 0, 'head', (0, P.top - .006, P.hc[2] - .068 * k))
    # vestido: corpo justo e saia reta de 1912 até o tornozelo
    nk = P.neck
    hem = .075
    body = inflated(P, 0, lambda v: .008 + .012 * smooth(P.J[B['armL']][0] * .9, P.J[B['foreL']][0], np.abs(v[:, 0])), 10)
    w0 = P.waist + .07
    sk = rings([(w0 + .02, .118, .094, 0, .004), (w0 - .05, .142, .112, 0, .0), (P.hip, .186, .15, 0, -.012), (P.hip - .16, .196, .165, 0, -.012), (P.knee, .2, .172, 0, -.01), (.25, .212, .19, 0, -.012), (hem - .02, .228, .212, 0, -.016)], 44)
    p = P.garment('dress', [body, sk], 'dress', 'a', 0, [((0, nk + .045, 0), (0, 1, -.2)), ((0, hem, 0), (0, -1, 0))], 3000, voxel=.007, soften=6, skirt=(P.hip + .06, hem))
    paint(p, dress_paint(P))
    # casaco comprido
    hem2 = .26
    body = inflated(P, .036, None, 14)
    sk = rings([(w0 + .05, .145, .12, 0, .0), (w0 - .05, .163, .134, 0, .0), (P.hip, .212, .178, 0, -.01), (P.knee, .23, .203, 0, -.01), (hem2 - .02, .246, .225, 0, -.012)], 44)
    p = P.garment('long coat', [body, sk], 'gown', 'b', 1, [((0, nk + .02, 0), (0, 1, -.25)), ((0, hem2, 0), (0, -1, 0))], 2600, skirt=(P.hip + .06, hem2))
    paint(p, coat_paint(P, hem2, .68, seed=23)); P.coat_hem = hem2
    # gola de pele: anel em volta do pescoço caindo na frente
    v, f = rings([(nk + .045, .062, .062, 0, -.004), (nk + .035, .088, .085, 0, .0), (nk + .0, .118, .098, 0, .008), (nk - .035, .125, .102, 0, .012), (nk - .05, .1, .08, 0, .01)], 26, cap=False)
    v[:, 1] -= np.clip(v[:, 2] - .02, 0, 1) * 1.1
    P.wrap('fur', v, f, 'fur', 'none', 9)
    # chapéu de aba larga, touca, lenço, xale
    def trim(v):
        r = np.hypot(v[:, 0], v[:, 2]); v = v.copy()
        v[:, 1] += np.where(v[:, 1] > .012, fbm(v[:, None], 26, 9, 2)[:, 0] * .035, np.sin(np.arctan2(v[:, 0], v[:, 2]) * 2 + .7) * np.clip(r - .11, 0, 1) * .16)
        return v
    hat(P, 'wide hat', [(1.02, .0), (1.4, -.004), (2.05, .004), (2.12, .012), (1.7, .01), (1.38, .012), (1.42, .045), (1.36, .085), (1.12, .108), (.7, .12), (.0, .122)], 3, 'c', tile='hatw', tilt=-.06, lift=.022, grow=.022, bend=trim)
    hat(P, 'toque', [(1.03, -.02), (1.12, -.018), (1.2, .0), (1.18, .03), (1.22, .05), (1.1, .08), (.8, .098), (.4, .106), (.0, .108)], 4, 'c', tile='hatw', tilt=-.1, lift=.022, grow=.022, bend=trim)
    scarf(P, 8)
    shawl(P)
    lifebelt(P, .064)
    return P


def scarf(P, var, tile='scarf'):
    """Lenço de cabeça amarrado sob o queixo."""
    k = P.scale
    m = H.group_faces('body'); f = tri(H.FACES[m]); cv = P.v[f].mean(1)
    z = (cv[:, 2] - P.hc[2]) / P.hz
    face = (z > .28) & (cv[:, 1] < P.eye[1] + .06 * k) & (cv[:, 1] > P.eye[1] - .115 * k)
    q = f[(cv[:, 1] > P.neck - .02) & (np.abs(cv[:, 0]) < .13) & ~face]
    a, i = np.unique(q, return_inverse=True); i = i.reshape(-1, 3)
    s = Part('s', P.v[a], i, np.zeros((1, 2)), i, H.WEIGHTS[a], tile)
    # alisa orelhas e nuca
    v = s.v + s.normals() * .012
    e = np.unique(np.sort(np.concatenate([i[:, [0, 1]], i[:, [1, 2]], i[:, [2, 0]]]), 1), axis=0); deg = np.bincount(e.ravel(), minlength=len(v))[:, None]
    for _ in range(26):
        t = np.zeros_like(v); np.add.at(t, e[:, 0], v[e[:, 1]]); np.add.at(t, e[:, 1], v[e[:, 0]]); v = v * .4 + t / np.maximum(deg, 1) * .6
    s.v = v; v = v + s.normals() * .018
    d = v - P.hc
    uv = np.stack([.5 + np.arctan2(d[:, 0], -d[:, 2]) / (2 * np.pi), np.clip(.3 + d[:, 1] / .4, 0, 1)], 1)
    u = uv[i][:, :, 0]; ok = (u.max(1) - u.min(1)) < .5
    nu = uv.copy(); nu[nu[:, 0] < .5, 0] = 1
    P.add(Part('scarf', v, i, np.concatenate([uv, nu]), i + (~ok)[:, None] * len(uv), s.w, tile, slot='c', var=var))


def shawl(P):
    sh = P.J[B['armL']]
    v, f = rings([(P.neck + .03, .07, .068, 0, -.006), (P.neck - .02, .13, .112, 0, .0), (sh[1] + .035, .2, .128, 0, .004), (sh[1] - .04, .245, .152, 0, .016), (sh[1] - .14, .272, .176, 0, .022), (sh[1] - .25, .282, .186, 0, .016), (sh[1] - .36, .285, .19, 0, .006)], 48, cap=False)
    a = np.arctan2(v[:, 0], v[:, 2]); lo = smooth(sh[1], sh[1] - .36, v[:, 1]) if False else 1 - smooth(sh[1] - .36, sh[1], v[:, 1])
    v[:, [0, 2]] *= (1 + lo * .06 * np.sin(a * 9))[:, None]
    v[:, 1] -= lo * .1 * np.clip(np.cos(a), 0, 1) ** 2 + lo * .13 * np.clip(-np.cos(a), 0, 1) ** 2
    P.wrap('shawl', v, f, 'shawl', 'c', 6)


def legs(P, t, top):
    v, f = t
    q = f[v[f].mean(1)[:, 1] < top]
    a, i = np.unique(q, return_inverse=True); i = i.reshape(-1, 3)
    P.wrap('legs', v[a], i, 'legs', 'none', 0)


def wrap(P, name, v, f, tile, slot, var):
    """Peça envolvente com UV cilíndrica por lado e pesos do corpo mais próximo."""
    v = np.asarray(v, float); f = tri(f)
    w = nearest(P.tree_v, P.tree_w, v, 8)
    # xale cai solto sobre os braços: pouco peso no antebraço e transição longa entre braço e tronco
    for q in 'LR':
        w[:, B['arm' + q]] += .5 * (w[:, B['fore' + q]] + w[:, B['hand' + q]]); w[:, B['spine']] += .5 * (w[:, B['fore' + q]] + w[:, B['hand' + q]]); w[:, [B['fore' + q], B['hand' + q]]] = 0
    e = np.unique(np.sort(np.concatenate([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), 1), axis=0); deg = np.bincount(e.ravel(), minlength=len(v))[:, None]
    for _ in range(14):
        t = np.zeros_like(w); np.add.at(t, e[:, 0], w[e[:, 1]]); np.add.at(t, e[:, 1], w[e[:, 0]]); w = w * .4 + t / np.maximum(deg, 1) * .6
    uv = np.stack([np.clip(.5 + np.arctan2(v[:, 0], v[:, 2]) / (2 * np.pi), 0, 1), (v[:, 1] - v[:, 1].min()) / np.ptp(v[:, 1])], 1)
    u = uv[f][:, :, 0]; bad = (u.max(1) - u.min(1)) > .5
    nu = uv.copy(); nu[nu[:, 0] < .5, 0] = 1
    fu = f.copy(); fu[bad] += len(uv)
    return P.add(Part(name, v, f, np.concatenate([uv, nu]), fu, w, tile, slot=slot, var=var))


Person.wrap = wrap


# ---------------------------------------------------------------- criança
def child():
    P = Person('male', 'child'); head_frame(P)
    face_parts(P, 'face3')
    P.cloth('clothes/shoes01/shoes01.mhclo', 'shoes', hide=lambda c: c[:, 1] < .125)
    legs(P, inflated(P, .004, None, 2), P.knee + .14)
    shell(P, 'hair', lambda c: hairline(P, c) > .004, lambda v: smooth(0, .03, hairline(P, v)) * .016 + .0008, 'hair', 'hair', 0)
    hem = P.knee + .0
    k = P.J[B['thighL']][1] / .9
    nk = P.neck
    t = inflated(P, .022, None, 12)
    w0 = P.waist
    sk = rings([(w0 + .1, .15 * k + .01, .125 * k + .01, 0, 0), (w0, .16 * k + .01, .135 * k + .01, 0, 0), (P.hip, .19 * k + .01, .16 * k + .01, 0, 0), (hem - .02, .235 * k + .01, .205 * k + .01, 0, 0)], 36)
    cuts = [((0, nk + .02, 0), (0, 1, -.25)), ((0, hem, 0), (0, -1, 0))]
    p = P.garment('kid coat', [t, sk], 'kid', 'a', 0, cuts, 2200, voxel=.0065, skirt=(P.hip + .04, hem))
    paint(p, coat_paint(P, hem, .68, seed=31))
    hats_m(P)
    P.parts = [p for p in P.parts if p.name not in ('bowler', 'top hat', 'officer')]
    scarf(P, 8)
    lifebelt(P, .052)
    return P


# ---------------------------------------------------------------- tiles prontos
def grid(s=512):
    y, x = np.mgrid[0:s, 0:s] / s
    return x, 1 - y


def lin(p, a, b):
    return np.clip((p - a) / (b - a), 0, 1)


def face_tile(tile, path, P, brow, warm=(1, 1, 1), rouge=0., shade=0.):
    im = crop(read(path), HEAD_CROP)[..., :3] * np.array(warm)
    p = next(q for q in P.parts if q.name == 'face')
    x, y, s = rect(tile)
    keep = p.tile; p.tile = tile
    pos, nrm, mk = raster(p, s); p.tile = keep
    im = np.asarray(Image.fromarray((np.clip(im, 0, 1) * 255).astype(np.uint8)).resize((s, s), Image.LANCZOS), np.float32) / 255
    k = P.scale
    ex, ey = np.abs(pos[..., 0]) - abs(P.v[np.unique(H.FACES[H.group_faces('joint-l-eye')])].mean(0)[0]), pos[..., 1] - P.eye[1]
    front = (pos[..., 2] > P.eye[2] - .02) & mk
    # sobrancelha em arco, olheira leve, boca e rubor
    arc = .021 * k + .004 * k - (ex / (.03 * k)) ** 2 * .006 * k
    b = np.exp(-((ey - arc) / (.0040 * k)) ** 2) * (1 - smooth(.017 * k, .028 * k, np.abs(ex + .001))) * front
    b *= np.clip(.8 + noise3(pos, 900, 3) * 1.1, 0, 1)
    im = im * (1 - (b * brow)[..., None]) + np.array([.16, .1, .06]) * (b * brow)[..., None]
    lid = np.exp(-((ey - .006 * k) / (.006 * k)) ** 2) * (np.abs(ex) < .018 * k) * front
    im = im * (1 - .16 * lid[..., None])
    ch = np.exp(-(((np.abs(pos[..., 0]) - .04 * k) / (.02 * k)) ** 2 + ((ey + .045 * k) / (.02 * k)) ** 2)) * front
    im = im * (1 - ch[..., None] * rouge * np.array([0, .18, .16]))
    if shade:
        jaw = smooth(P.nose[1] + .004, P.nose[1] - .03, pos[..., 1]) if False else (1 - smooth(P.nose[1] - .025 * k, P.nose[1] + .004, pos[..., 1])) * (pos[..., 2] > P.hc[2] - .02) * (pos[..., 1] > P.neck + .02)
        im = im * (1 - shade * jaw[..., None] * np.array([.8, .7, .55]))
    # cabelo pintado na pele até a linha do cabelo, na cor de cada pessoa; a casca de fios começa logo acima
    hl = hairline(P, pos.reshape(-1, 3)).reshape(s, s) + noise3(pos, 500, 8) * .008
    hm = smooth(-.004, .004, hl) * mk
    st = strands(.55, 9)(pos, nrm)[0]
    im = im * (1 - hm[..., None]) + st * hm[..., None]
    paste(tile, im, hm, (im.mean(2) - ndi.gaussian_filter(im.mean(2), 5)) * 6)


def static_tiles(people):
    man_, woman_, kid = people
    sk = 'skins/textures/'
    face_tile('face0', sk + 'young_lightskinned_male_diffuse.png', man_, 1., warm=(.98, .94, .9), shade=.12)
    face_tile('face1', sk + 'middleage_lightskinned_male_diffuse2.png', man_, .95, warm=(.97, .9, .85), shade=.2)
    face_tile('face2', sk + 'young_lightskinned_female_diffuse.png', woman_, .9, warm=(.97, .91, .87), rouge=.6)
    face_tile('face3', sk + 'young_lightskinned_female_diffuse2.png', kid, .75, warm=(.98, .93, .89), rouge=.7)
    paste('hands', crop(read(sk + 'young_lightskinned_male_diffuse.png'), HAND_CROP)[..., :3])
    # terno: tecido em cinza neutro para receber a cor de cada pessoa; camisa, gravata e sapatos ficam
    s = read('clothes/male_elegantsuit01/male_elegantsuit01_diffuse.png')[..., :3]
    h, w = s.shape[:2]; lum = s.mean(2)
    yy, xx = np.mgrid[0:h, 0:w]; xx = xx / w; yy = yy / h
    shoe = (xx > .725) & (yy > .465) & (yy < .74)
    white = ndi.gaussian_filter(((lum > .33) | ((s[..., 2] - s[..., 0]) > .05)).astype(float), 1.5) > .3
    t = 1. - np.maximum(shoe, white)
    n = rng.rand(h, w); wv = ndi.gaussian_filter(n, (3, .6)) + ndi.gaussian_filter(n, (.6, 3)); wv = (wv - wv.mean()) / wv.std()
    cl = np.clip(lum / .165, .35, 1.35) * .62 * (1 + wv * .035)
    im = np.where(t[..., None] > .5, cl[..., None], s)
    im = np.where((white & ((s[..., 2] - s[..., 0]) > .05))[..., None], s.mean(2, keepdims=True) * np.array([.55, .5, .5]), im)
    im = np.where(shoe[..., None], np.maximum(s * 1.4, .03), im)
    paste('suit', im, t, (cl if False else np.where(t > .5, lum, .165)) * 14 + wv * .12)
    x, y = grid()
    # cabelo: raiz mais clara, fios
    st = ndi.gaussian_filter(rng.rand(512, 512), (22, .7)); st = (st - st.mean()) / st.std()
    st2 = ndi.gaussian_filter(rng.rand(512, 512), (40, 2.6)); st2 = (st2 - st2.mean()) / st2.std()
    paste('hair', np.repeat(np.clip(.6 + st * .13 + st2 * .1, .15, 1)[..., None], 3, 2), 1, st * .5)
    sh = read('clothes/shoes01/shoes01_diffuse.png')[..., :3]; g = sh.mean(2, keepdims=True)
    paste('shoes', np.clip(g * np.array([.42, .34, .3]), .02, .3) * np.where((sh[..., 2:] > sh[..., :1] * .95) & (g > .15), .25, 1), 0, g[..., 0] * 3)
    paste('neck', crop(read(sk + 'young_lightskinned_male_diffuse.png'), NECK_CROP)[..., :3])
    fel = ndi.gaussian_filter(rng.rand(512, 512), 1.2); fel = (fel - fel.mean()) / fel.std()
    # chapéus de homem: v corre da aba para a copa; a fita fica logo acima da aba
    band = lin(y, .36, .365) * (1 - lin(y, .455, .46))
    paste('hats', np.repeat((.66 * (1 + fel * .05) * (1 - band * .55) * (1 - .3 * np.exp(-((y - .19) / .01) ** 2)))[..., None], 3, 2), 1, fel * .25 + band * 1.2)
    # quepe: azul quase preto, galão e distintivo dourados, pala envernizada
    a = np.abs(((x - .25 + .5) % 1) - .5)
    c = np.full((512, 512, 3), .5) * (1 + fel[..., None] * .04)
    peak = y < .14
    c = np.where(peak[..., None], .025, c)
    gold = ((np.abs(y - .185) < .012) & (a < .17)) | ((a / .035) ** 2 + ((y - .27) / .05) ** 2 < 1)
    c = np.where(gold[..., None], np.array([.72, .5, .18]), c)
    paste('cap', c, 1 - np.maximum(peak, gold), gold * 1.2)
    # chapéu de senhora: palha trançada, laço e flores
    pl = np.sin(x * 420) * np.sin(y * 260)
    c = .74 * (1 + pl * .09 + fel * .03)
    rib = lin(y, .6, .605) * (1 - lin(y, .7, .71))
    fl = np.zeros((512, 512)); col = np.zeros((512, 512, 3)); r = np.random.RandomState(4)
    for _ in range(46):
        cx, cy, rr = r.rand(), .62 + r.rand() * .2, .016 + r.rand() * .02
        d = np.hypot((np.abs(x - cx) + 0) * 1.6, y - cy)
        m = d < rr * (1 + .25 * np.sin(np.arctan2(y - cy, x - cx) * 5)); fl[m] = 1
        col[m] = np.array([[.82, .72, .66], [.62, .24, .26], [.88, .84, .76], [.36, .4, .26]][r.randint(4)]) * (1 - .5 * (1 - d[m] / rr))[..., None] ** .5
    fl *= np.abs(x - .5) > .12
    c = np.repeat((c * (1 - rib * .5))[..., None], 3, 2); c = np.where(fl[..., None] > 0, col, c)
    paste('hatw', c, 1 - fl, pl * .5 + fl * 2 + rib)
    kn = np.sin((x + y) * 330) * np.sin((x - y) * 330)
    fd = ndi.gaussian_filter(rng.rand(512, 512), (34, 5)); fd = (fd - fd.mean()) / fd.std()
    paste('scarf', np.repeat((.68 * (1 + fd * .1 + kn * .05))[..., None], 3, 2), 1, fd * 1.6 + kn * .3)
    x3, y3 = grid(768); kn = np.sin(x3 * 300) * np.sin(y3 * 200 + (np.floor(x3 * 300 / np.pi) % 2) * np.pi)
    fd = ndi.gaussian_filter(rng.rand(768, 768), (60, 7)); fd = (fd - fd.mean()) / fd.std()
    stripe = ((np.abs(y3 - .14) < .02) | (np.abs(y3 - .22) < .01))
    fr = (y3 < .06) * (np.sin(x3 * 700) > 0)
    paste('shawl', np.repeat((.68 * (1 + fd * .12 + kn * .08) * (1 - stripe * .4) * (1 - fr * .5))[..., None], 3, 2), 1, fd * 3 + kn * .6)
    iris = read('eyes/materials/brown_eye.png') if os.path.exists(os.path.join(H.DATA, 'eyes/materials/brown_eye.png')) else None
    if iris is not None:
        paste('eyes', iris[..., :3])
    fu = ndi.gaussian_filter(rng.rand(256, 256), (5, .8)); fu = (fu - fu.mean()) / fu.std()
    paste('fur', np.clip(.2 * (1 + fu * .45), 0, 1)[..., None] * np.array([1.15, .85, .62]), 0, fu * 1.5)
    paste('legs', np.full((64, 64, 3), .055))
    # colete: metade frente, metade costas; três blocos na largura e dois na altura, costura e cadarço
    x, y = grid(); u = (x * 2) % 1; bx = np.abs((u * 3) % 1 - .5) * 2; ht = np.clip(y / .88, 0, 1.2)
    by = np.abs((np.clip(ht, 0, .999) * 2) % 1 - .5) * 2
    g = np.maximum(smooth(.86, .99, bx), smooth(.9, .995, by) * (ht < 1))
    gr = ndi.gaussian_filter(rng.rand(512, 512), 14); gr = (gr - gr.mean()) / gr.std(); wv = np.sin(x * 1600) * np.sin(y * 1600)
    c = np.array([.8, .745, .63]) * (1 - .38 * g + gr * .05 + wv * .04 + fel * .02)[..., None]
    tie = (np.abs(y - .44) < .012); c = np.where(tie[..., None], np.array([.7, .66, .56]), c)
    paste('belt', c, 0, -g * 5 + fel * .3 + tie * 1.5)


def normal_map(size=1024):
    h = ndi.gaussian_filter(height, .7)
    dy, dx = np.gradient(h)
    n = np.stack([-dx, dy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=2, keepdims=True)
    return Image.fromarray(((n * .5 + .5) * 255).astype(np.uint8)).resize((size, size), Image.BOX)


# ---------------------------------------------------------------- níveis de detalhe e gravação
LODS = [dict(face=1700, eyes=200, hands=900, suit=2600, coat=2600, dress=2600, hair=700, legs=260, shoes=700, hat=700, lifebelt=800, other=700, fuzz=300, lining=60),
        dict(face=330, eyes=0, hands=110, suit=560, coat=520, dress=480, hair=150, legs=60, shoes=110, hat=150, lifebelt=160, other=170, fuzz=40, lining=0),
        dict(face=56, eyes=0, hands=14, suit=130, coat=100, dress=96, hair=24, legs=14, shoes=14, hat=30, lifebelt=34, other=40, fuzz=0, lining=0),
        dict(face=18, eyes=0, hands=0, suit=48, coat=38, dress=36, hair=0, legs=0, shoes=0, hat=12, lifebelt=14, other=16, fuzz=0, lining=0)]
KIND = {'male_elegantsuit01.mhclo': 'suit', 'coat': 'coat', 'long coat': 'coat', 'kid coat': 'coat', 'dress': 'dress', 'bun': 'hair', 'neck': 'legs', 'hair': 'hair', 'moustache': 'fuzz', 'beard': 'fuzz', 'lining': 'lining',
        'shoes01.mhclo': 'shoes', 'legs': 'legs', 'lifebelt': 'lifebelt', 'face': 'face', 'eyes': 'eyes', 'hands': 'hands', 'shawl': 'other', 'scarf': 'other', 'fur': 'other'}


def reduce(p, n):
    if n == 0:
        return None
    if len(p.f) <= n:
        return p
    o = new_mesh(p.v, p.f); me = o.data
    me.uv_layers.new(name='u'); me.uv_layers[0].data.foreach_set('uv', p.uv[p.fuv].ravel().astype(np.float32))
    m = o.modifiers.new('d', 'DECIMATE'); m.ratio = n / len(p.f); m.use_collapse_triangulate = True
    dg = bpy.context.evaluated_depsgraph_get(); e = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); e.calc_loop_triangles()
    v = np.array([q.co[:] for q in e.vertices]); f = np.array([t.vertices[:] for t in e.loop_triangles]); l = np.array([t.loops[:] for t in e.loop_triangles])
    uv = np.empty(len(e.loops) * 2, np.float32); e.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
    bpy.data.objects.remove(o); bpy.data.meshes.remove(e)
    # triângulo que atravessa uma costura da UV fica com a cor de um só ponto do tecido
    e3 = np.linalg.norm(v[f] - v[f[:, [1, 2, 0]]], axis=2).max(1); eu = np.linalg.norm(uv[l] - uv[l[:, [1, 2, 0]]], axis=2).max(1); r = eu / np.maximum(e3, 1e-6)
    bad = r > np.median(r) * 3.2
    if bad.any() and p.name not in ('face', 'hands', 'eyes', 'lifebelt'):
        uv = np.concatenate([uv, uv[l[bad, 0]]]); l[bad] = (len(uv) - bad.sum() + np.arange(bad.sum()))[:, None]
    k, i = np.unique(np.round(uv, 4), axis=0, return_inverse=True)
    q = Part(p.name, v, f, k, i.reshape(-1)[l], nearest(p.v, p.w, v, 3), p.tile)
    q.slot, q.var, q.face = p.slot, p.var, p.face
    return q


def occlusion(P, p, rays=28, far=.28):
    tr = BVHTree.FromPolygons(P.v[P.used].tolist(), P.used_f.tolist())
    own = BVHTree.FromPolygons(p.v.tolist(), p.f.tolist())
    k = np.arange(rays) + .5; ph = np.arccos(1 - k / rays); th = np.pi * (1 + 5 ** .5) * k
    d = np.stack([np.cos(th) * np.sin(ph), np.sin(th) * np.sin(ph), np.cos(ph)], 1)
    n = p.normals(); out = np.ones(len(p.v))
    for i, (v, m) in enumerate(zip(p.v, n)):
        a = np.cross(m, [0, 1, 0] if abs(m[1]) < .9 else [1, 0, 0]); a /= np.linalg.norm(a) + 1e-9; b = np.cross(m, a)
        s = 0.
        for q in d:
            r = a * q[0] + b * q[1] + m * q[2]; o = v + m * .012
            hit = own.ray_cast(o.tolist(), r.tolist(), far)[3]
            if hit is None and p.name not in ('face', 'hands'):
                hit = tr.ray_cast((v + m * .03).tolist(), r.tolist(), far)[3]
            s += 0 if hit is None else 1 - hit / far
        out[i] = 1 - s / rays
    return np.clip(out, 0, 1) ** 1.2


def covered(P, q):
    """Bits por face: 2 = some sob o sobretudo (variante 1), 4 = some sob o lenço (variante 8)."""
    c = q.v[q.f].mean(1); b = np.zeros(len(q.f), int)
    if q.name.startswith('male_') or q.name == 'dress':
        hem = P.coat_hem + .07
        v = (c[:, 2] > .03) & (np.abs(c[:, 0]) < .075) & (c[:, 1] > P.neck - .1)
        b[(c[:, 1] > hem) & (c[:, 1] < P.neck + .0) & ~v] |= 2
    if q.name in ('hair', 'bun'):
        b[:] |= 4
    return b


def pack(P, lod):
    """Junta as peças de um nível: vértices únicos por (posição, uv)."""
    V, N, U, J, W, D, F, n = [], [], [], [], [], [], [], 0
    for p in P.parts:
        q = reduce(p, LODS[lod][KIND.get(p.name, 'hat')])
        if q is None:
            continue
        nr = q.normals(); ao = occlusion(P, q) if lod < 2 else np.ones(len(q.v))
        fl = q.face | covered(P, q)
        key = np.stack([q.f.ravel(), q.fuv.ravel(), np.repeat(fl, 3)], 1); k, i = np.unique(key, axis=0, return_inverse=True)
        a, b = k[:, 0], k[:, 1]; w = q.w[a]
        j = np.argsort(-w, 1)[:, :4]; ww = np.take_along_axis(w, j, 1); ww /= ww.sum(1, keepdims=True)
        V.append(q.v[a]); N.append(nr[a]); U.append(to_atlas(q)[b]); J.append(j); W.append(ww)
        D.append(np.stack([ao[a] * 255, np.full(len(a), q.slot), np.full(len(a), q.var), k[:, 2]], 1))
        F.append(i.reshape(-1, 3) + n); n += len(a)
    return [np.concatenate(x) for x in (V, N, U, J, W, D, F)]


def main(out, prev=None):
    import json, gzip
    import people_anim
    people = [man(), woman(), child()]
    for P in people:
        m = np.unique(H.FACES[H.group_faces('body')]); P.used = m
        mp = np.full(len(P.v), -1); mp[m] = np.arange(len(m)); P.used_f = mp[tri(H.FACES[H.group_faces('body')])]
    static_tiles(people)
    # alfa = 1 − 0,75·tinta: nunca chega a zero, para o navegador não perder a cor ao descomprimir
    im = Image.fromarray((np.clip(np.dstack([albedo[..., :3], 1 - .75 * tintm]), 0, 1) * 255).astype(np.uint8), 'RGBA')
    im.save(os.path.join(out, 'tex/people.webp'), quality=84, exact=True, method=6)
    normal_map().save(os.path.join(out, 'tex/people_n.webp'), quality=82, method=6)
    buf, head = [], dict(bones=H.BONES, parent=H.PARENT, rigs=[])
    size = 0
    def put(a):
        nonlocal size
        b = a.tobytes(); b += b'\0' * (-len(b) % 4); o = size; buf.append(b); size += len(b)
        return o
    for name, P in zip(('man', 'woman', 'child'), people):
        r = dict(name=name, joints=np.round(P.J, 4).tolist(), height=round(float(P.top), 3), hip=round(float(P.J[0][1]), 4), lods=[])
        for l in range(len(LODS)):
            v, n, u, j, w, d, f = pack(P, l)
            wq = np.round(w * 255).astype(int); wq[:, 0] += 255 - wq.sum(1)
            # posições em 1/16 mm, uv em 1/65535
            r['lods'].append(dict(verts=len(v), tris=len(f), pos=put(np.concatenate([np.round(v * 16000), np.zeros((len(v), 1))], 1).astype('<i2')), nrm=put(np.concatenate([np.round(n * 127), np.zeros((len(v), 1))], 1).astype('i1')),
                                  uv=put(np.round(np.clip(u, 0, 1) * 65535).astype('<u2')), joints=put(j.astype('u1')), weights=put(wq.astype('u1')), data=put(np.round(d).astype('u1')), index=put(f.astype('<u2'))))
            print(name, l, len(v), len(f), flush=True)
        head['rigs'].append(r)
    people_anim.build(people[0], head, put)
    h = json.dumps(head).encode(); h += b' ' * (-len(h) % 4)
    raw = np.array([len(h)], '<u4').tobytes() + h + b''.join(buf)
    open(os.path.join(out, 'people.bin'), 'wb').write(gzip.compress(raw, 9, mtime=0))
    print('people.bin', len(raw), os.path.getsize(os.path.join(out, 'people.bin')))
    return people


if __name__ == '__main__':
    main(sys.argv[1])
