"""Icebergs do Titanic (ice.glb + tex/ice-*.webp).
uso: python ice.py <pasta_assets> [a|b|c|chips|grain|todos]  (grava pedaços em <pasta_assets>/../.ice e junta no fim com pack_ice.mjs)

Forma, na ordem em que o gelo é esculpido na natureza:
  1. blocos partidos por planos quase verticais (parto da geleira) com topos inclinados;
  2. bacias de derretimento que se encontram em arestas vivas (as "três pontas de coroa" da foto do Prinz Adalbert);
  3. terraços: linhas d'água antigas, inclinadas porque o bloco já virou;
  4. caneluras verticais da água de degelo e conchas de 0,3 a 3 m com bordas vivas;
  5. gretas em V e veios de gelo limpo (azul), que recongelou sem bolhas;
  6. entalhe das ondas na linha d'água e pé que se abre por baixo.
A mesma função define a parte submersa. O calado sai da flutuação: volume submerso = 0,917/1,025 = 89% do total.
Superfície fina (até 6 cm) calculada por texel. Mapas: normal no espaço do objeto; m = (oclusão, azul, crista fina)."""
import json, math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
from scipy import ndimage as ndi
from scipy.spatial import cKDTree
from skimage import measure
from PIL import Image

F = np.float32
RHO = .917 / 1.025


def smax(a, b, k):
    h = np.clip(.5 + .5 * (a - b) / k, 0, 1)
    return b + (a - b) * h + k * h * (1 - h)


def smin(a, b, k):
    return -smax(-a, -b, k)


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


_lat = {}


def noise(p, f, seed, stretch=(1, 1, 1)):
    """Ruído suave (−1 a 1, aproximado) com feições de f metros."""
    g = _lat.setdefault(seed, ndi.spline_filter(np.random.RandomState(seed * 7919 + 13).uniform(-1, 1, (32, 32, 32)).astype(F), order=2, mode='grid-wrap').astype(F))
    q = [np.asarray(a, F) / (f * s) + 7.3 + 5.1 * i for i, (a, s) in enumerate(zip(p, stretch))]
    s = q[0].shape
    return (ndi.map_coordinates(g, [a.ravel() for a in q], order=2, mode='grid-wrap', prefilter=False).reshape(s) * 1.6).astype(F)


def fbm(p, f, seed, o=3, g=.5):
    return sum(noise(p, f * .5 ** i, seed + i) * g ** i for i in range(o))


_cells = {}


def cells(p, size, seed, stretch=1.6):
    """Conchas: 0 no fundo da concha, 1 na aresta entre vizinhas (distância ao ponto mais próximo, alongada na vertical)."""
    P = np.stack([np.asarray(p[0], F).ravel() / size, np.asarray(p[1], F).ravel() / (size * stretch), np.asarray(p[2], F).ravel() / size], 1)
    lo, hi = np.floor(P.min(0)) - 1, np.ceil(P.max(0)) + 1
    k = (size, seed)
    if k not in _cells or (_cells[k][1] > lo).any() or (_cells[k][2] < hi).any():
        r = np.random.RandomState(seed); n = (hi - lo + 1).astype(int)
        G = np.stack(np.meshgrid(*[np.arange(m) + l for m, l in zip(n, lo)], indexing='ij'), -1).reshape(-1, 3)
        _cells[k] = (cKDTree(G + r.uniform(-.1, 1.1, G.shape)), lo, hi)
    d, _ = _cells[k][0].query(P, k=2, workers=-1)
    e = d[:, 1] - d[:, 0]
    return (np.clip(1 - e / .55, 0, 1) ** 2).reshape(np.shape(p[0])).astype(F), np.clip(d[:, 0], 0, 1).reshape(np.shape(p[0])).astype(F)


class Shape:
    """Receita de um iceberg. blocks: (cx, cz, rx, rz, topo, (incl. x, incl. z), giro, lados, recuo da parede)."""

    def __init__(s, name, seed, blocks, scoops, tilt, cracks, veins, spread, spur=None, soft=1.):
        s.name, s.r, s.seed = name, np.random.RandomState(seed), seed
        s.blocks, s.scoops, s.tilt, s.spread, s.spur, s.soft = [], scoops, tilt, spread, spur, soft
        for cx, cz, rx, rz, top, inc, yaw, n, lean in blocks:
            pl = []
            for i in range(n):
                a = yaw + 2 * math.pi * (i + s.r.uniform(-.3, .3)) / n
                R = 1 / math.hypot(math.cos(a) / rx, math.sin(a) / rz) * s.r.uniform(.86, 1.06)
                pl.append((math.cos(a), math.sin(a), R, s.r.uniform(.25, 1.75) * lean))
            s.blocks.append((cx, cz, top, inc, pl))
        s.cracks = [(a, c, w, s.r.uniform(.5, 1), s.r.uniform(-.25, .25)) for a, c, w in cracks]
        s.veins = [(a, c, w, e) for a, c, w, e in veins]

    def base(s, x, y, z):
        """Volume com as feições de metros, acima e abaixo da água."""
        p = (x, y, z)
        wx, wz = noise(p, 24, s.seed + 1) * 3.2, noise(p, 21, s.seed + 2) * 3.2
        X, Z = x + wx, z + wz
        dn = np.clip(-y, 0, None)
        flare = s.spread * (1 - np.exp(-dn / 9)) - np.clip(dn - 24, 0, None) * .1 - np.clip(dn - 50, 0, None) * .35     # o pé abre até ~16 m e fecha até a quilha
        d = None
        for cx, cz, top, inc, pl in s.blocks:
            a, b = X - cx, Z - cz
            q = (y - top + a * inc[0] + b * inc[1]) * .93
            for ca, sa, R, l in pl:
                q = smax(q, (a * ca + b * sa + np.clip(y - 3, 0, None) * l - R) / math.hypot(1, l * .7), .8 * s.soft)
            d = q if d is None else smin(d, q, 1.2)
        d = d - flare
        for c, r in s.scoops:
            q = np.sqrt(sum(((a - b) / e) ** 2 for a, b, e in zip((X, y, Z), c, r)))
            d = smax(d, -(q - 1) * min(r), .45 * s.soft)
        if s.spur:                                                              # esporão submerso que riscou o casco
            (cx, cy, cz), r = s.spur
            q = np.sqrt(((x - cx) / r[0]) ** 2 + ((y - cy) / r[1]) ** 2 + ((z - cz) / r[2]) ** 2)
            d = smin(d, (q - 1) * min(r), 1.6)
        d = d + noise(p, 13, s.seed + 3) * 1.5 + noise(p, 5.5, s.seed + 4) * .7
        return d

    def clear(s, x, y, z, d):
        """Folga para o casco: até 12 m de fundo nada passa do bordo de contato, menos o esporão."""
        if not s.spur:
            return d
        (cx, cy, cz), r = s.spur
        q = np.sqrt(((x - cx) / r[0]) ** 2 + ((y - cy) / r[1]) ** 2 + ((z - cz) / r[2]) ** 2)
        # bordo de contato por estação: enquanto o bojo (z 8 a 34) encosta, o resto do bloco precisa caber ao lado da proa em cunha
        lim = np.interp(z, (-58, -50, -20, 0, 8, 14, 34, 46, 58), (13, 14.5, 17.2, 19.8, 23.6, 25.1, 25.1, 23, 18)).astype(F)
        lim = lim - np.abs(noise((x, y, z), 9, s.seed + 18)) * .8 * (y > 1) + np.clip(-y - 12, 0, None) * .8
        return np.minimum(smax(d, x - lim, .8), np.maximum((q - 1) * min(r), y + 1.4))

    def detail(s, x, y, z, d, steep):
        """Feições de decímetros a metros, só perto da superfície. steep: 1 na parede, 0 no plano."""
        p = (x, y, z)
        dry = ss(.4, 2.6, y); wall = steep * dry
        lay = y + x * s.tilt[0] + z * s.tilt[1] + noise(p, 17, s.seed + 5) * .8
        # terraços: lábio saliente sobre um recuo que se desfaz para baixo
        for h, a, w in ((3.6, .95, 2.4), (7.4, .8, 3.2), (12.6, .7, 3.8), (18.5, .55, 3.2)):
            t = (h - lay) / w
            d = d + a * np.where(t > 0, np.exp(-t * 2.4), 0) * ss(-.05, .06, t) * ss(-.5, .4, noise(p, 15, s.seed + 6 + int(h))) * steep
        # caneluras: sulcos arredondados com arestas vivas, no sentido da queda
        r1 = np.abs(noise(p, 3.4, s.seed + 7, (1, 7, 1))); r2 = np.abs(noise(p, 1.3, s.seed + 8, (1, 8, 1)))
        fl = ss(-.45, .25, noise(p, 19, s.seed + 9))
        d = d + wall * fl * (r1 * 1.15 + r2 * .42)
        # conchas de derretimento
        e1, c1 = cells(p, 2.9, s.seed + 10); mk = ss(-.25, .5, noise(p, 16, s.seed + 11))
        d = d + (.62 - c1) * .85 * mk * (1 - .45 * wall * fl) - .16 * e1 * mk
        # facetas de fratura recente: quebras retas de até 1 m
        g, _ = cells((x + y * .25, y, z - y * .2), 5.2, s.seed + 12, 1.1)
        d = d + (np.abs(noise(p, 4.2, s.seed + 13)) - .3) * 1.1 * (1 - mk) + g * .22 * (1 - mk)
        for (a, c, w, k, l) in s.cracks:
            q = np.abs(x * math.cos(a) + z * math.sin(a) + y * l - c + noise(p, 9, s.seed + 14) * 1.3 + noise(p, 2.4, s.seed + 15) * .35)
            fade = ss(1.5, 5, y) * ss(-.7, .1, noise(p, 14, s.seed + 16))
            d = np.maximum(d, np.where(fade > .02, (w * fade - q) * 1.15 - np.clip(-d - 2.6, 0, None), -9))
        # ondas: entalhe alisado de −1 a +1,2 m e lábio logo acima
        n = np.exp(-((y - .15) / .85) ** 2)
        d = d + 1.35 * n - .32 * np.exp(-((y - 1.9) / .6) ** 2) + (1 - dry) * noise(p, 7, s.seed + 17, (1, 3, 1)) * .35
        return d

    def vein(s, x, y, z):
        p = (x, y, z); o = np.zeros(np.shape(x), F)
        n1, n2 = noise(p, 11, s.seed + 20) * 1.7, noise(p, 3.1, s.seed + 21) * .3
        wd = .35 + 1.1 * ss(-.5, .6, noise(p, 8, s.seed + 22)); st = .25 + .75 * ss(-.35, .45, noise(p, 13, s.seed + 23))
        for a, c, w, e in s.veins:
            q = np.abs((x * math.cos(a) + z * math.sin(a)) * math.cos(e) + y * math.sin(e) - c + n1 + n2)
            o = np.maximum(o, (1 - ss(w * wd * .3, w * wd, q)) * st)
        return o


class Grid:
    def __init__(s, lo, hi, step):
        s.lo, s.step = np.array(lo, float), step
        ax = [np.arange(a, b, step, dtype=F) for a, b in zip(lo, hi)]
        s.x, s.y, s.z = np.meshgrid(*ax, indexing='ij')

    def at(s, f, p, order=1):
        return ndi.map_coordinates(f, ((p - s.lo) / s.step).T, order=order, mode='nearest')


def keep_big(d):
    lab, n = ndi.label(d < 0)
    if n > 1:
        big = 1 + np.argmax(ndi.sum(np.ones_like(lab, F), lab, range(1, n + 1)))
        d = np.where((lab > 0) & (lab != big), .3, d)
    return d


def surface(G, d):
    d = d.copy(); d[[0, -1]] = 3; d[:, :, [0, -1]] = 3; d[:, [0, -1]] = 3
    v, f, _, _ = measure.marching_cubes(d, 0, spacing=(G.step,) * 3); v = v + G.lo
    if np.einsum('ij,ij->', v[f[:, 0]], np.cross(v[f[:, 1]], v[f[:, 2]])) < 0:
        f = f[:, ::-1]
    return v, f


# ---------------------------------------------------------------- Blender só para simplificar e abrir a UV
import bpy


def obj(v, f):
    me = bpy.data.meshes.new('m'); me.from_pydata(np.asarray(v).tolist(), [], np.asarray(f).tolist()); me.update()
    o = bpy.data.objects.new('m', me); bpy.context.scene.collection.objects.link(o)
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    return o


def simplify(o, tris, weight=None):
    n = len(o.data.loop_triangles) or (o.data.calc_loop_triangles() or len(o.data.loop_triangles))
    m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, tris / n); m.use_collapse_triangulate = True
    if weight is not None:
        g = o.vertex_groups.new(name='w')
        q = np.round(np.clip(weight, 0, 1) * 10).astype(int)
        for k in range(1, 11):
            g.add(np.nonzero(q == k)[0].tolist(), k / 10, 'REPLACE')
        m.vertex_group = 'w'; m.vertex_group_factor = 1.
    bpy.ops.object.modifier_apply(modifier='d')


def read(o, uv=False):
    me = o.data; me.calc_loop_triangles()
    v = np.empty(len(me.vertices) * 3, F); me.vertices.foreach_get('co', v); v = v.reshape(-1, 3)
    f = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('vertices', f); f = f.reshape(-1, 3)
    if not uv:
        return v, f
    lo = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('loops', lo)
    u = np.empty(len(me.loops) * 2, F); me.uv_layers[0].data.foreach_get('uv', u); u = u.reshape(-1, 2)[lo]
    # um vértice por par (posição, UV)
    k = np.concatenate([f.reshape(-1, 1), np.round(u * 16384).astype(np.int64)], 1)
    q, i, j = np.unique(k, axis=0, return_index=True, return_inverse=True)
    return v[f.reshape(-1)[i]], j.reshape(-1, 3), u[i]


def unwrap(o, N, angle=62):
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(angle), island_margin=5 / N, margin_method='FRACTION')
    bpy.ops.object.mode_set(mode='OBJECT')


def raster(v, f, uv, N):
    pos = np.zeros((N, N, 3), F); mk = np.zeros((N, N), bool)
    q = np.stack([uv[:, 0] * N, (1 - uv[:, 1]) * N], 1)
    for t in f:
        A, B, C = q[t]
        d = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1])
        if abs(d) < 1e-9:
            continue
        x0, y0 = max(int(min(A[0], B[0], C[0])) - 1, 0), max(int(min(A[1], B[1], C[1])) - 1, 0)
        x1, y1 = min(int(max(A[0], B[0], C[0])) + 2, N), min(int(max(A[1], B[1], C[1])) + 2, N)
        X, Y = np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5)
        u = ((X - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (Y - A[1])) / d
        w = ((B[0] - A[0]) * (Y - A[1]) - (X - A[0]) * (B[1] - A[1])) / d
        ok = (u > -.03) & (w > -.03) & (u + w < 1.03)
        if ok.any():
            yy, xx = np.nonzero(ok); uu, ww = u[ok][:, None], w[ok][:, None]
            pos[yy + y0, xx + x0] = v[t[0]] * (1 - uu - ww) + v[t[1]] * uu + v[t[2]] * ww
            mk[yy + y0, xx + x0] = True
    return pos, mk


def spread(img, mk):
    i = ndi.distance_transform_edt(~mk, return_distances=False, return_indices=True)
    return img[i[0], i[1]]


def fine(s, p, steep):
    """Relevo de 5 cm a 1 m que só existe na textura (m, positivo = para dentro)."""
    x, y, z = p.T
    q = (x, y, z); dry = ss(.5, 2.4, y)
    e1, c1 = cells(q, .95, s.seed + 30, 1.5); e2, c2 = cells(q, .34, s.seed + 31, 1.3)
    m1, m2 = ss(-.4, .5, noise(q, 7, s.seed + 32)), ss(-.4, .5, noise(q, 4.3, s.seed + 33))
    vn = s.vein(x, y, z)
    h = (.6 - c1) * .19 * m1 - e1 * .045 * m1 + (.6 - c2) * .06 * m2 - e2 * .014 * m2
    h = h + np.abs(noise(q, .62, s.seed + 34, (1, 9, 1))) * .1 * steep * dry
    h = h + fbm(q, .5, s.seed + 35, 3) * .035
    hair = np.abs(noise(q, 2.3, s.seed + 36)); h = h + .05 * (1 - ss(0, .035, hair)) * ss(.05, .5, noise(q, 6, s.seed + 37))
    k = (1 - .75 * vn) * (.25 + .75 * dry)
    return h * k + vn * .12, vn, c1 * m1


def build(S, H, box, tris, N, OUT):
    X, Z = box
    G = Grid((-X / 2, -5, -Z / 2), (X / 2, H + 5, Z / 2), .3 if S.name == 'a' else .4)
    d = S.base(G.x, G.y, G.z)
    r = 1.05                                                                    # abertura de 1 m: ponta fina demais já teria derretido
    core = ndi.distance_transform_edt(d < 0) * G.step > r
    d = np.where(core, d, smax(d, (ndi.gaussian_filter(ndi.distance_transform_edt(~core).astype(F), .8) * G.step - r - .1).astype(F), .3)).astype(F); del core
    g = np.gradient(d, G.step); m = np.sqrt(sum(a * a for a in g)) + 1e-6; steep = ss(.35, .85, 1 - np.abs(g[1] / m)); del g, m
    band = np.abs(d) < 4.2
    d[band] = S.detail(G.x[band], G.y[band], G.z[band], d[band], steep[band])
    d = S.clear(G.x, G.y, G.z, d)
    d = ndi.gaussian_filter(keep_big(d), .42)
    v, f = surface(G, d)
    print('##', S.name, 'densa', len(f), 'topo', v[:, 1].max().round(1), 'caixa', v.min(0).round(1), v.max(0).round(1), flush=True)
    f = f[v[f][:, :, 1].max(1) > -1.3]                                         # abaixo disso quem aparece é o pé
    k, i = np.unique(f, return_inverse=True)
    o = obj(v[k], i.reshape(-1, 3)); simplify(o, tris[0]); unwrap(o, N)
    lods = [read(o, True)]
    for t in tris[1:]:
        q = o.copy(); q.data = o.data.copy(); bpy.context.scene.collection.objects.link(q)
        bpy.ops.object.select_all(action='DESELECT'); q.select_set(True); bpy.context.view_layer.objects.active = q
        simplify(q, t); lods.append(read(q, True))
    # ---- texturas
    lv, lf, uv = lods[0]
    pos, mk = raster(lv, lf, uv, N)
    p = pos[mk].astype(np.float64)
    grad = [a.astype(F) for a in np.gradient(ndi.gaussian_filter(d, .5), G.step)]
    for _ in range(3):
        n = np.stack([G.at(a, p) for a in grad], 1); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-6
        p = p - n * np.clip(G.at(d, p), -.4, .4)[:, None]
    n = np.stack([G.at(a, p) for a in grad], 1); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-6
    st = ss(.3, .8, 1 - np.abs(n[:, 1])); e = .035
    h0, vn, cc = fine(S, p, st)
    dh = np.stack([(fine(S, p + np.eye(3)[k] * e, st)[0] - h0) / e for k in range(3)], 1)
    dh -= n * (dh * n).sum(1, keepdims=True)
    nn = n + dh * 1.15; nn /= np.linalg.norm(nn, axis=1, keepdims=True)
    # oclusão: raios curtos dentro do campo de distância
    r = np.random.RandomState(5); ao = np.zeros(len(p), F); K = 40; q = p[::1]
    for i in range(K):
        w = r.normal(size=3); w /= np.linalg.norm(w)
        c = n @ w; w = np.where(c[:, None] < 0, -w, w); c = np.abs(c)
        free = np.ones(len(p), F)
        for t in (.5, 1.1, 2.1, 3.8, 6.5, 10.5):
            free = np.minimum(free, np.clip(.5 + G.at(d, q + n * .15 + w * t) / (t * .16 + .1), 0, 1))
        ao += free * c
    ao = np.clip(ao / (K * .5), 0, 1)
    solid = np.clip(.5 - d / G.step, 0, 1).astype(F)
    o1, o2 = (G.at(ndi.gaussian_filter(solid, k / G.step), p) for k in (.9, 2.8))
    hollow = np.clip((o1 - .5) * 2.4, 0, 1) * .55 + np.clip((o2 - .5) * 1.9, 0, 1) * .6      # quanto mais cercado de gelo, mais longo o caminho da luz
    thin = np.clip((.47 - o2) * 3.2, 0, 1)
    y = p[:, 1]
    blue = np.clip(hollow + (1 - ao) * .45 + vn * .85 + np.clip(.5 - cc, 0, 1) * .12 * (hollow > .02) + (1 - ss(-.5, 2.4, y + noise(p.T, 5, S.seed + 40) * .7)) * .55 - .12, 0, 1)
    nrm = np.zeros((N, N, 3), F); nrm[mk] = nn * .5 + .5
    m = np.zeros((N, N, 3), F); m[mk] = np.stack([ao, blue, thin], 1)
    nrm, m = spread(nrm, mk), spread(m, mk)
    Image.fromarray((np.clip(nrm, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{OUT}/tex/ice-{S.name}-n.webp', quality=56 if S.name == 'a' else 54, method=6)
    M = N // 2
    Image.fromarray((np.clip(m, 0, 1) * 255 + .5).astype(np.uint8)).resize((M, M), Image.BOX).save(f'{OUT}/tex/ice-{S.name}-m.webp', quality=66, method=6)
    vol = float((d < 0)[G.y > 0].sum()) * G.step ** 3
    return lods, vol


def foot(S, box, vol, tris):
    """Parte submersa. O calado sai do volume (89% do total); a malha vai só até 27 m, onde a água já apagou a luz."""
    X, Z = box
    G = Grid((-X / 2 - 16, -130, -Z / 2 - 16), (X / 2 + 16, 0, Z / 2 + 16), 1.6)
    d = S.base(G.x, G.y, G.z); want = vol * RHO / (1 - RHO); area = (d < 0).sum((0, 2)) * G.step ** 3
    top = np.cumsum(area[::-1]); k = min(int(np.searchsorted(top, want)), len(top) - 1)
    print('##', S.name, 'acima', round(vol), 'm³ · submerso', round(top[k]), 'm³ · fração', round(top[k] / (top[k] + vol), 3), '· calado', round((k + 1) * G.step), 'm', flush=True)
    G = Grid((-X / 2 - 16, -27, -Z / 2 - 16), (X / 2 + 16, 1.4, Z / 2 + 16), .75)
    d = S.base(G.x, G.y, G.z)
    dn = np.clip(-G.y, 0, 9) / 9
    e, c = cells((G.x, G.y, G.z), 6.5, S.seed + 51, 1.2)
    d = S.clear(G.x, G.y, G.z, d + 1.0 * np.exp(-((G.y - .15) / .95) ** 2) + dn * ((.6 - c) * 1.6 - e * .3))
    v, f = surface(G, ndi.gaussian_filter(keep_big(d), .5))
    f = f[v[f][:, :, 1].min(1) > -26]                                          # sem tampa no fundo
    k, i = np.unique(f, return_inverse=True)
    o = obj(v[k], i.reshape(-1, 3)); simplify(o, tris); v, f = read(o)
    # ordem: triângulos rasos primeiro. Com escrita de profundidade, cada pixel fica com o ponto mais próximo da superfície.
    return v, f[np.argsort(-v[f][:, :, 1].max(1))]


SHAPES = {
    # a: o do Titanic. Bordo de contato em +x. Três pontas, a maior com ~28 m; ~104 m na linha d'água.
    'a': lambda: Shape('a', 4,
        [(-5, -17, 20, 25, 24.6, (.24, .12), .35, 9, .2), (4, 17, 18, 17, 20.5, (-.1, -.3), .8, 8, .17), (-3, 39, 15, 14, 18.5, (.18, .36), .2, 8, .22), (0, 2, 24.5, 50, 8.2, (.05, .02), .12, 12, .05), (9, -37, 13, 14, 12.5, (-.12, -.25), .5, 8, .16)],
        [((20, 30, -22), (15, 17, 17)), ((-26, 27, -28), (17, 19, 17)), ((-2, 27, 3.5), (24, 15.5, 9)), ((-21, 26, 12), (16, 18, 17)), ((-6, 26, 30), (20, 14.5, 7)), ((18, 26, 33), (12, 14, 12)), ((-3, 35, -40), (19, 19, 11)), ((14, 34, -6), (13, 16, 9)), ((-14, 21, 46), (10, 12, 10)), ((-4, 37, -13), (9, 9, 13))],
        (.1, -.055), [(.25, 9, .28), (1.35, -22, .34), (1.7, 24, .26), (.9, -9, .2), (2.4, 12, .22)],
        [(.4, 6, .5, .5), (1.2, -15, .9, .3), (1.9, 20, .35, -.4), (.1, -13, .3, .15), (2.6, 3, .6, .8)], 7.5, ((23.9, -4.6, 21), (3.6, 2.6, 13))),
    # b: agulha
    'b': lambda: Shape('b', 9,
        [(-6, -4, 15, 18, 32.5, (.38, -.12), .2, 8, .24), (3, 5, 24, 26, 7, (.06, -.08), .5, 11, .07), (13, 15, 10, 11, 19, (-.3, .3), .8, 7, .24), (-14, 16, 9, 10, 12, (.2, .3), .3, 7, .2)],
        [((14, 25, -8), (14, 17, 18)), ((-25, 29, 2), (13, 19, 20)), ((0, 25, 18.5), (15, 16, 9)), ((-6, 33, -24), (16, 18, 12)), ((-19, 19, 7), (8, 10, 8))],
        (-.09, .07), [(.5, 4, .25), (1.6, 9, .25), (2.2, -6, .2)], [(.7, 3, .6, .4), (1.7, 11, .35, -.2), (2.4, -9, .5, .6)], 6),
    # c: tabular, com um lado rompido
    'c': lambda: Shape('c', 14,
        [(-6, -10, 33, 41, 19.5, (.045, -.03), .15, 12, .03), (22, 30, 16, 21, 12, (-.16, .2), .5, 8, .13)],
        [((30, 24, -4), (15, 17, 24)), ((8, 25, 38), (19, 15, 13)), ((-36, 26, 26), (14, 15, 16)), ((-20, 27, -48), (14, 14, 12))],
        (.03, .02), [(.1, 14, .3), (1.5, -26, .35), (1.55, 6, .25), (.4, -20, .3), (2, 8, .2)], [(.2, 10, .5, .9), (1.3, -20, .5, .2), (1.8, 8, .4, 1.2)], 5, None, .7),
}
SPEC = {'a': (30, (74, 122), (46000, 13000, 3200), 2048), 'b': (30, (66, 70), (15000, 2600), 1024), 'c': (22, (96, 122), (15000, 2600), 1024)}


def chips():
    """Lascas: poliedros de fratura conchoidal, com arestas vivas."""
    out = []
    for i in range(4):
        r = np.random.RandomState(40 + i); g = np.linspace(-1.5, 1.5, 44); x, y, z = np.meshgrid(g, g, g, indexing='ij'); d = np.full(x.shape, -9.)
        for k in range(9):
            n = r.normal(size=3); n /= np.linalg.norm(n); w = x * n[0] + y * n[1] * (1.5 if i % 2 else 1.1) + z * n[2]
            d = smax(d, w - r.uniform(.5, 1.), .015)
        for k in range(3):                                                     # concha da fratura
            n = r.normal(size=3); n /= np.linalg.norm(n); c = n * r.uniform(1.5, 1.8)
            d = smax(d, 1. - np.sqrt((x - c[0]) ** 2 + (y - c[1]) ** 2 + (z - c[2]) ** 2), .02)
        d[[0, -1]] = d[:, [0, -1]] = 1; d[:, :, [0, -1]] = 1
        v, f, _, _ = measure.marching_cubes(d, 0, spacing=(g[1] - g[0],) * 3); v -= 1.5
        if np.einsum('ij,ij->', v[f[:, 0]], np.cross(v[f[:, 1]], v[f[:, 2]])) < 0:
            f = f[:, ::-1]
        o = obj(v, f); simplify(o, 90); v, f = read(o)
        v = v - v.mean(0); v /= np.abs(v).max() * 2
        out.append((v, f))
    return out


def floes():
    """Placas de gelo do campo: polígonos com borda levantada, como panquecas batidas umas nas outras."""
    out = []
    for i in range(3):
        r = np.random.RandomState(70 + i); n = 16; a = np.sort(np.linspace(0, 2 * math.pi, n, endpoint=False) + r.uniform(-.16, .16, n)); R = r.uniform(.36, .5, n)
        ring = lambda k, h, j: [(math.cos(t) * q * k, h + r.uniform(-j, j), math.sin(t) * q * k * (.72 + .12 * i)) for t, q in zip(a, R)]
        v = np.array(ring(1., -.03, 0) + ring(1.02, .035, .012) + ring(.93, .062, .016) + ring(.55, .045, .01) + [(0, .047, 0)])
        f = []
        for q in range(3):
            for k in range(n):
                b, c = q * n + k, q * n + (k + 1) % n; f += [(b, b + n, c), (c, b + n, c + n)]
        f += [(3 * n + k, 4 * n, 3 * n + (k + 1) % n) for k in range(n)]
        out.append((v, np.array(f)))
    return out


def grain(OUT, N=384):
    """Grão do gelo de perto, repetível: RG = inclinação, B = brilho das bolhas."""
    r = np.random.RandomState(3); h = np.zeros((N, N))
    for size, amp in ((34, 1.), (13, .5), (5, .22)):
        n = int((N / size) ** 2); P = r.uniform(0, N, (n, 2)); T = np.concatenate([P + [a * N, b * N] for a in (-1, 0, 1) for b in (-1, 0, 1)])
        Y, X = np.mgrid[:N, :N]; d, _ = cKDTree(T).query(np.stack([Y.ravel(), X.ravel()], 1), k=2, workers=-1)
        h += amp * size * (np.clip(d[:, 0] / size, 0, 1) ** 2 * .5).reshape(N, N)
    k = np.fft.fftfreq(N); w = np.fft.ifft2(np.fft.fft2(r.normal(size=(N, N))) / (np.hypot(*np.meshgrid(k, k)) + .01) ** 1.1).real; w /= w.std(); h += w * 1.1
    gx, gy = ((np.roll(h, -1, a) - np.roll(h, 1, a)) * .5 for a in (1, 0)); s = np.hypot(gx, gy).std() * 3 + 1e-9
    b = ndi.gaussian_filter(r.normal(size=(N, N)), .8, mode='wrap'); b = b / b.std() * .16 + w * .1 + .5
    Image.fromarray((np.clip(np.stack([gx / s * .5 + .5, gy / s * .5 + .5, b], -1), 0, 1) * 255).astype(np.uint8)).save(OUT + '/tex/ice-grain.webp', quality=70, method=6)


if __name__ == '__main__':
    OUT, what = sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else 'todos'
    TMP = os.environ.get('ICE_TMP', OUT + '/../.ice'); os.makedirs(TMP, exist_ok=True); os.makedirs(OUT + '/tex', exist_ok=True)
    for b in list(bpy.data.objects):
        bpy.data.objects.remove(b)

    def save(n, v, f, uv=None):
        fn = np.zeros_like(v, float); c = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]])
        for k in range(3):
            np.add.at(fn, f[:, k], c)
        if uv is not None:                                                     # normais contínuas nas costuras da UV
            _, i = np.unique(np.round(v, 3), axis=0, return_inverse=True); i = i.reshape(-1); t = np.zeros((i.max() + 1, 3)); np.add.at(t, i, fn); fn = t[i]
        fn /= np.linalg.norm(fn, axis=1, keepdims=True) + 1e-9
        d = dict(p=np.asarray(v, F).ravel().round(3).tolist(), n=fn.ravel().round(3).tolist(), i=np.asarray(f, int).ravel().tolist())
        if uv is not None:
            d['t'] = np.stack([uv[:, 0], 1 - uv[:, 1]], 1).ravel().round(5).tolist()
        json.dump(d, open(f'{TMP}/{n}.json', 'w'))

    for k in 'abc':
        if what in (k, 'todos'):
            S = SHAPES[k](); H, box, tris, N = SPEC[k]
            lods, vol = build(S, H, box, tris, N, OUT)
            for i, (v, f, uv) in enumerate(lods):
                save(f'berg_{k}{i}', v, f, uv)
            save(f'foot_{k}', *foot(S, box, vol, 5200 if k == 'a' else 1500))
    if what in ('chips', 'todos'):
        for i, (v, f) in enumerate(chips()):
            save(f'chip_{i}', v, f)
        for i, (v, f) in enumerate(floes()):
            save(f'floe_{i}', v, f)
    if what in ('grain', 'todos'):
        grain(OUT)
