"""Ilha original em Cycles: relevo erodido, floresta com árvores fotoescaneadas (Poly Haven, CC0), mar e helicóptero.
Uso: python3 ilha.py <pasta poly haven> <helicoptero.glb> <saída> <modo: teste|video|mapa|retrato> [quadros]"""
import sys, os, math, json
import numpy as np
from numba import njit
ph, heli, out, modo = sys.argv[1:5]; os.makedirs(out, exist_ok=True)
L, N = 5200.0, 1536


def ruido(x, y, s, o=7, crista=False):
    r = np.random.RandomState(s); a, f, v, t = 1, 1, np.zeros_like(x), 0; pr = 1
    for _ in range(o):
        n = 256; g = r.rand(n, n) * 2 * np.pi; gx, gy = np.cos(g), np.sin(g); X, Y = x * f, y * f; i, j = np.floor(X).astype(int), np.floor(Y).astype(int); u, w = X - i, Y - j; su, sw = u ** 3 * (u * (u * 6 - 15) + 10), w ** 3 * (w * (w * 6 - 15) + 10)
        d = lambda a_, b_: gx[(i + a_) % n, (j + b_) % n] * (u - a_) + gy[(i + a_) % n, (j + b_) % n] * (w - b_)
        q = (d(0, 0) * (1 - su) + d(1, 0) * su) * (1 - sw) + (d(0, 1) * (1 - su) + d(1, 1) * su) * sw; q = q * 1.5
        if crista:
            q = (1 - abs(q) * 1.6) ** 2 * pr; pr = np.clip(q * 1.4, 0, 1)
        v += a * q; t += a; a *= .5; f *= 2.03
    return v / t


@njit(cache=True)
def erode(h, n, it, seed):
    np.random.seed(seed)
    for _ in range(it):
        x, y = np.random.random() * (n - 3) + 1, np.random.random() * (n - 3) + 1; dx = dy = 0.0; v = 1.0; w = 1.0; s = 0.0
        for _k in range(70):
            i, j = int(x), int(y); fx, fy = x - i, y - j; a, b, c, d = h[i, j], h[i + 1, j], h[i, j + 1], h[i + 1, j + 1]
            gx = (b - a) * (1 - fy) + (d - c) * fy; gy = (c - a) * (1 - fx) + (d - b) * fx; z = a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + c * (1 - fx) * fy + d * fx * fy
            dx, dy = dx * .08 - gx * .92, dy * .08 - gy * .92; m = math.sqrt(dx * dx + dy * dy)
            if m < 1e-9:
                break
            dx /= m; dy /= m; x += dx; y += dy
            if x < 1 or y < 1 or x > n - 3 or y > n - 3:
                break
            i2, j2 = int(x), int(y); fx2, fy2 = x - i2, y - j2; z2 = h[i2, j2] * (1 - fx2) * (1 - fy2) + h[i2 + 1, j2] * fx2 * (1 - fy2) + h[i2, j2 + 1] * (1 - fx2) * fy2 + h[i2 + 1, j2 + 1] * fx2 * fy2; dz = z2 - z; cap = max(-dz, .01) * v * w * 5
            if s > cap or dz > 0:
                q = min(dz, s) if dz > 0 else (s - cap) * .25; s -= q
            else:
                q = -min((cap - s) * .3, -dz)
                s -= q
            h[i, j] += q * (1 - fx) * (1 - fy); h[i + 1, j] += q * fx * (1 - fy); h[i, j + 1] += q * (1 - fx) * fy; h[i + 1, j + 1] += q * fx * fy
            v = math.sqrt(max(v * v - dz * .25, .01)); w *= .985
            if z2 < -4:
                break


def relevo():
    p = f'{out}/relevo.npy'
    if os.path.exists(p):
        return np.load(p)
    c = (np.arange(N) / (N - 1) - .5) * L; X, Y = np.meshgrid(c, c, indexing='ij'); u, v = X / 1000, Y / 1000
    wx, wy = u + .55 * ruido(u * .9 + 9, v * .9, 1, 8), v + .55 * ruido(u * .9, v * .9 + 31, 2, 8)
    r = np.sqrt((wx / 1.75) ** 2 + (wy / 1.45) ** 2); baia = np.exp(-(((wx - .15) / .55) ** 2 + ((wy + 1.55) / .5) ** 2)); m = np.clip(1 - r - .62 * baia - .10 * (1 - ruido(u * 1.7 + 5, v * 1.7, 11, 6, True)), -1, 1); m = np.maximum(m, .16 - 3.2 * np.hypot(u - 1.75, v + 1.35)); m = np.maximum(m, .09 - 3.6 * np.hypot(u + 1.55, v + 1.55)); m = np.sign(m) * np.abs(m)
    base = np.where(m > 0, np.abs(m) ** .9, m * 1.6); cr = ruido(wx * 1.35 + 3, wy * 1.35, 5, 8, True); det = ruido(u * 6, v * 6, 8, 6)
    ce = np.exp(-(((wx + .1) / .75) ** 2 + ((wy - .55) / .55) ** 2)); vale = np.exp(-((wx - .1 - .12 * np.sin(wy * 3)) / .17) ** 2) * np.clip(.75 - wy, 0, 1) * np.clip((wy + 1.6), 0, 1)
    h = base * 150 + np.clip(m, 0, 1) ** .55 * cr * (300 + 1150 * ce) - vale * 330 * np.clip(m * 3, 0, 1) + det * 16 * np.clip(m * 6, 0, 1)
    h = np.where(m > 0, np.maximum(h, 2 + 60 * m + det * 4), h); pl = np.clip(1 - m / .10, 0, 1) * (m > 0); h = h * (1 - .8 * pl) + .8 * pl * (1.5 + 70 * m); h = h.astype(np.float64); erode(h, N, 700000, 3); from scipy.ndimage import gaussian_filter
    h = .75 * h + .25 * gaussian_filter(h, 1); prai = np.clip(1 - abs(h - 3) / 6, 0, 1); h = h * (1 - .55 * prai) + (1.5 + .3 * h) * .55 * prai; np.save(p, h.astype(np.float32)); return h


H = relevo().astype(float); passo = L / (N - 1)
from scipy.ndimage import map_coordinates, gaussian_filter
alt = lambda x, y: map_coordinates(H, [np.atleast_1d((np.asarray(x) / L + .5) * (N - 1)), np.atleast_1d((np.asarray(y) / L + .5) * (N - 1))], order=1, mode='nearest')
gx, gy = np.gradient(H, passo); inc = np.hypot(gx, gy)
if modo == 'planta':
    from PIL import Image
    n = np.stack([-gx, -gy, np.ones_like(gx)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True); s = np.clip(n @ np.array([-.5, .4, .77]), 0, 1); c = np.where(H[..., None] < 0, np.array([.1, .3, .45]), np.where(inc[..., None] > 1.1, np.array([.45, .4, .35]), np.array([.25, .42, .18]))) * (s[..., None] * 1.1 + .2)
    Image.fromarray((np.clip(c, 0, 1) * 255).astype(np.uint8).transpose(1, 0, 2)[::-1]).resize((900, 900)).save(f'{out}/planta.jpg'); print('alt max', H.max(), 'terra', (H > 0).mean()); sys.exit()

import bpy
from mathutils import Vector, Matrix
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene


def malha(nome, V, F, uv=None):
    me = bpy.data.meshes.new(nome); me.vertices.add(len(V)); me.vertices.foreach_set('co', np.asarray(V, np.float32).ravel()); k = F.shape[1]; me.loops.add(F.size); me.loops.foreach_set('vertex_index', F.ravel().astype(np.int32)); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, F.size, k, dtype=np.int32))
    if uv is not None:
        me.uv_layers.new(name='uv').data.foreach_set('uv', uv[F.ravel()].astype(np.float32).ravel())
    me.polygons.foreach_set('use_smooth', np.ones(len(F), bool)); me.update(calc_edges=True); o = bpy.data.objects.new(nome, me); sc.collection.objects.link(o); return o


def imagem(nome, a):
    a = np.dstack([a, np.ones(a.shape[:2])]).astype(np.float32); im = bpy.data.images.new(nome, a.shape[1], a.shape[0], float_buffer=True, is_data=True); im.pixels.foreach_set(a.ravel()); im.pack() if False else None; return im


def material(nome):
    m = bpy.data.materials.new(nome); m.use_nodes = True; return m, m.node_tree, m.node_tree.nodes['Principled BSDF']


c = (np.arange(N) / (N - 1) - .5) * L; X, Y = np.meshgrid(c, c, indexing='ij'); M = 1100; cm_ = (np.arange(M) / (M - 1) - .5) * L; Xm, Ym = np.meshgrid(cm_, cm_, indexing='ij'); Hm = alt(Xm.ravel(), Ym.ravel()); I = np.arange(M * M).reshape(M, M); F = np.stack([I[:-1, :-1], I[1:, :-1], I[1:, 1:], I[:-1, 1:]], -1).reshape(-1, 4); F = F[Hm[F].max(1) > -25]
us, inv = np.unique(F, return_inverse=True); V_ = np.stack([Xm.ravel(), Ym.ravel(), Hm], -1)[us]; terra = malha('terra', V_, inv.reshape(-1, 4), V_[:, :2] / L + .5)
# cor do solo: mata rasteira, rocha nas escarpas, areia na praia
rg = np.random.RandomState(4); n1, n2 = ruido(X / 90, Y / 90, 21, 6), ruido(X / 420, Y / 420, 22, 4); lf = gaussian_filter(H, 10) - H
k_r = np.clip((inc - 1.55 - n1 * .9 - n2 * .5) / .6, 0, 1); k_a = np.clip((5.2 + n1 * 3 - H) / 1.8, 0, 1) * np.clip((.5 - inc) / .2, 0, 1)
gr = np.array([.085, .15, .030]) * (1 + .5 * n1[..., None]) + np.array([.07, .055, .01]) * np.clip(n2, 0, 1)[..., None]; ro = np.array([.20, .145, .105]) * (1 + .7 * ruido(X / 25, H / 12, 23, 5)[..., None]) * np.clip(1 - lf / 30, .5, 1.3)[..., None]; ar = np.array([.62, .50, .35]) * (1 + .12 * n1[..., None]) * np.where(H < 1.0, .62, 1)[..., None]
cor = gr * (1 - k_r[..., None]) + ro * k_r[..., None]; cor = cor * (1 - k_a[..., None]) + ar * k_a[..., None]
m, t, b = material('terra'); ti = t.nodes.new('ShaderNodeTexImage'); ti.image = imagem('cor', np.clip(cor, 0, 1).transpose(1, 0, 2)); t.links.new(ti.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .92
no = t.nodes.new('ShaderNodeTexNoise'); no.inputs['Scale'].default_value = .22; no.inputs['Detail'].default_value = 10; ge = t.nodes.new('ShaderNodeNewGeometry'); t.links.new(ge.outputs['Position'], no.inputs['Vector']); bu = t.nodes.new('ShaderNodeBump'); bu.inputs['Strength'].default_value = 1; bu.inputs['Distance'].default_value = 5; t.links.new(no.outputs[0], bu.inputs['Height']); t.links.new(bu.outputs[0], b.inputs['Normal']); terra.data.materials.append(m)
# mar: cor pela profundidade, espuma na arrebentação
R = 60000; mar = malha('mar', np.array([[-R, -R, 0], [R, -R, 0], [R, R, 0], [-R, R, 0]]), np.array([[0, 1, 2, 3]]), np.array([[-R, -R], [R, -R], [R, R], [-R, R]]) / L + .5)
pr = np.clip(-gaussian_filter(H, 3), 0, 60); q = np.exp(-pr / 7)[..., None]; fundo = np.array([.004, .028, .048]); raso = np.array([.055, .26, .25]); cm = fundo * (1 - q) + raso * q; dist = pr + ruido(X / 60, Y / 60, 31, 5) * 2.6; esp = np.clip(1 - abs(dist - 1.0) / 1.1, 0, 1) * np.clip(ruido(X / 14, Y / 14, 32, 5) * 2.2 + .55, 0, 1) + .55 * np.clip(1 - abs(dist - 5) / .8, 0, 1) * np.clip(ruido(X / 40, Y / 40, 33, 5) * 3, 0, 1)
bd = np.minimum(np.minimum(X + L / 2, L / 2 - X), np.minimum(Y + L / 2, L / 2 - Y)) / 300; bd = np.clip(bd, 0, 1)[..., None]; cm = cm * bd + fundo * (1 - bd); esp = np.clip(esp, 0, 1)[..., None] * bd; cm = cm * (1 - esp) + .75 * esp
m, t, b = material('mar'); ti = t.nodes.new('ShaderNodeTexImage'); ti.image = imagem('mar', np.dstack([cm]).transpose(1, 0, 2)); ti.extension = 'EXTEND'; t.links.new(ti.outputs[0], b.inputs['Base Color']); te = t.nodes.new('ShaderNodeTexImage'); te.image = imagem('esp', np.repeat(esp * .7 + .07, 3, 2).transpose(1, 0, 2)); te.extension = 'EXTEND'; t.links.new(te.outputs[0], b.inputs['Roughness']); b.inputs['IOR'].default_value = 1.33
ge = t.nodes.new('ShaderNodeNewGeometry'); mp = t.nodes.new('ShaderNodeMapping'); t.links.new(ge.outputs['Position'], mp.inputs[0]); mp.inputs['Scale'].default_value = (1, 1.9, 1); alt_ = None
for esc, fo in ((.018, 2.6), (.09, .7), (.5, .13)):
    no = t.nodes.new('ShaderNodeTexNoise'); no.noise_dimensions = '4D'; no.inputs['Scale'].default_value = esc; no.inputs['Detail'].default_value = 5; no.inputs['W'].default_value = 0; no.inputs['W'].keyframe_insert('default_value', frame=1); no.inputs['W'].default_value = 1.6; no.inputs['W'].keyframe_insert('default_value', frame=240); t.links.new(mp.outputs[0], no.inputs['Vector']); mu = t.nodes.new('ShaderNodeMath'); mu.operation = 'MULTIPLY'; mu.inputs[1].default_value = fo; t.links.new(no.outputs[0], mu.inputs[0])
    if alt_ is None:
        alt_ = mu
    else:
        s = t.nodes.new('ShaderNodeMath'); t.links.new(alt_.outputs[0], s.inputs[0]); t.links.new(mu.outputs[0], s.inputs[1]); alt_ = s
bu = t.nodes.new('ShaderNodeBump'); bu.inputs['Distance'].default_value = 1; bu.inputs['Strength'].default_value = .9; t.links.new(alt_.outputs[0], bu.inputs['Height']); t.links.new(bu.outputs[0], b.inputs['Normal']); mar.data.materials.append(m)


def importa(p):
    a = set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=p); return [o for o in bpy.data.objects if o not in a]


def arvore(n, altura, fica=.2, folha=2.1):
    """Versão para vista aérea: mantém parte das folhas, maiores, e simplifica os galhos."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    partes = []
    for o in [o for o in importa(f'{ph}/{n}/{n}.gltf') if o.type == 'MESH']:
        me = o.data; me.calc_loop_triangles(); nv = len(me.vertices); co_ = np.zeros(nv * 3); me.vertices.foreach_get('co', co_); co_ = (np.c_[co_.reshape(-1, 3), np.ones(nv)] @ np.array(o.matrix_world).T)[:, :3]; T_ = np.zeros(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('loops', T_); lv = np.zeros(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', lv); uv = np.zeros(len(me.loops) * 2); me.uv_layers[0].data.foreach_get('uv', uv); uv = uv.reshape(-1, 2)
        vu = np.zeros((nv, 2)); vu[lv] = uv; FF = lv[T_].reshape(-1, 3); mi = np.zeros(len(FF), np.int32); me.loop_triangles.foreach_get('material_index', mi); C0 = co_
        for ms_, sl in enumerate(o.material_slots):
            mt = sl.material; F_ = FF[mi == ms_]; co_ = C0.copy()
            if not len(F_):
                continue
            if 'leaves' in mt.name:
                e = np.r_[F_[:, [0, 1]], F_[:, [1, 2]]]; _, lb = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (nv, nv)), False); nc = lb.max() + 1; cen = np.stack([np.bincount(lb, co_[:, k], nc) / np.bincount(lb, minlength=nc) for k in range(3)], 1); co_ = cen[lb] + (co_ - cen[lb]) * folha; F_ = F_[(rg.rand(nc) < fica)[lb[F_[:, 0]]]]
            us, inv = np.unique(F_, return_inverse=True); q = malha(n + '_p', co_[us], inv.reshape(-1, 3), vu[us]); q.data.materials.append(mt)
            if 'leaves' not in mt.name and len(F_) > 15000:
                d = q.modifiers.new('d', 'DECIMATE'); d.ratio = 15000 / len(F_); bpy.context.view_layer.objects.active = q; bpy.ops.object.modifier_apply(modifier='d')
            partes.append(q)
        bpy.data.objects.remove(o); bpy.data.meshes.remove(me)
    bpy.ops.object.select_all(action='DESELECT')
    for q in partes:
        q.select_set(True)
    bpy.context.view_layer.objects.active = partes[0]; bpy.ops.object.join(); o = bpy.context.view_layer.objects.active
    v = np.zeros(len(o.data.vertices) * 3); o.data.vertices.foreach_get('co', v); v = v.reshape(-1, 3); v -= [np.median(v[:, 0]), np.median(v[:, 1]), v[:, 2].min()]; v *= altura / v[:, 2].max(); o.data.vertices.foreach_set('co', v.ravel()); o.data.update(); o.name = n; print(n, len(o.data.polygons), flush=True)
    for mt in o.data.materials:
        for nd in mt.node_tree.nodes:
            if nd.type == 'BSDF_PRINCIPLED':
                nd.inputs['Specular IOR Level'].default_value = .25
    return o


def planta(o, P, esc):
    """Instancia nas faces de uma malha de triângulos: giro e tamanho saem da própria face."""
    n = len(P); a = rg.rand(n) * 6.283; r = np.sqrt(esc ** 2 * 4 / (3 * math.sqrt(3))); V = np.stack([np.stack([P[:, 0] + r * np.cos(a + k * 2.0944), P[:, 1] + r * np.sin(a + k * 2.0944), P[:, 2]], -1) for k in range(3)], 1).reshape(-1, 3); q = malha(o.name + '_i', V, np.arange(n * 3).reshape(-1, 3)); q.instance_type = 'FACES'; q.use_instance_faces_scale = True; q.show_instancer_for_render = False; o.parent = q; o.matrix_parent_inverse = Matrix(); o.location = (0, 0, 0)


esp_ = [arvore('island_tree_01', 15), arvore('island_tree_02', 13), arvore('island_tree_03', 14), arvore('tree_small_02', 16)]
q = 7.2; g = np.arange(-L / 2, L / 2, q); PX, PY = np.meshgrid(g, g, indexing='ij'); PX = PX.ravel() + rg.rand(PX.size) * q; PY = PY.ravel() + rg.rand(PY.size) * q; pz = alt(PX, PY); pi = map_coordinates(gaussian_filter(inc, 1.5), [(PX / L + .5) * (N - 1), (PY / L + .5) * (N - 1)], order=1, mode='nearest'); dn = ruido(PX / 260, PY / 260, 41, 4) + .35 * ruido(PX / 60, PY / 60, 42, 3)
ok = (pz > 5.5) & (pi < 1.9) & (dn + rg.rand(len(dn)) * .35 > -.2) & (rg.rand(len(dn)) < np.clip(1.7 - pi * .7, 0, 1)); P = np.stack([PX, PY, pz - .6], -1)[ok]; print('arvores', len(P), flush=True); w = np.array([.3, .27, .25, .18]); es = rg.choice(4, len(P), p=w)
for i, o in enumerate(esp_):
    k = es == i; planta(o, P[k], (.75 + .6 * rg.rand(k.sum())) * (1 + .15 * np.clip(dn[ok][k], -1, 1)))
# cachoeiras: descem pela linha de maior declive das escarpas que cercam o vale
from scipy.ndimage import gaussian_filter as gf
Hs = gf(H, 2); sx, sy = np.gradient(Hs, passo); am = lambda a, x, y: float(map_coordinates(a, [[(x / L + .5) * (N - 1)], [(y / L + .5) * (N - 1)]], order=1)[0]); cand = []
for _ in range(500):
    x, y = rg.uniform(-700, 800), rg.uniform(-300, 700)
    if am(Hs, x, y) < 260:
        continue
    ps = []
    for _k in range(400):
        ps.append((x, y, am(H, x, y))); g_ = np.array([am(sx, x, y), am(sy, x, y)]); n_ = np.linalg.norm(g_)
        if n_ < .7 or ps[-1][2] < 40:
            break
        x, y = np.array([x, y]) - g_ / n_ * 4
    if len(ps) > 20 and ps[-1][1] < ps[0][1] - 60:
        cand.append((ps[0][2] - ps[-1][2], ps))
cand.sort(key=lambda c_: -c_[0]); esc_ = []
for c_ in cand:
    if all(np.hypot(c_[1][-1][0] - o_[1][-1][0], c_[1][-1][1] - o_[1][-1][1]) > 260 for o_ in esc_):
        esc_.append(c_)
    if len(esc_) == 4:
        break
print('cachoeiras', [round(c_[0]) for c_ in esc_], flush=True)
ma_, ta_, ba_ = material('agua'); ba_.inputs['Base Color'].default_value = (.85, .9, .93, 1); ba_.inputs['Roughness'].default_value = .5; no_ = ta_.nodes.new('ShaderNodeTexNoise'); no_.inputs['Scale'].default_value = 1; no_.inputs['Detail'].default_value = 6; uv_ = ta_.nodes.new('ShaderNodeUVMap'); ta_.links.new(uv_.outputs[0], no_.inputs['Vector']); rp_ = ta_.nodes.new('ShaderNodeMapRange'); rp_.inputs[1].default_value = .36; rp_.inputs[2].default_value = .7; ta_.links.new(no_.outputs[0], rp_.inputs[0]); ta_.links.new(rp_.outputs[0], ba_.inputs['Alpha'])
for _, ps in esc_:
    p_ = np.array(ps); p_ = p_[p_[:, 2] < p_[-1, 2] + 330]; d_ = np.gradient(p_[:, :2], axis=0); d_ /= np.linalg.norm(d_, axis=1, keepdims=True) + 1e-6; lg = (np.linspace(1.6, 5.5, len(p_)) * (1 + .35 * np.sin(np.arange(len(p_)) * .9) * rg.uniform(.4, 1, len(p_)))); n_ = np.stack([-d_[:, 1], d_[:, 0]], 1); a_ = np.c_[p_[:, :2] + n_ * lg[:, None] + d_ * 3, p_[:, 2] + 3]; b_ = np.c_[p_[:, :2] - n_ * lg[:, None] + d_ * 3, p_[:, 2] + 3]; m_ = len(p_); V_ = np.r_[a_, b_]; F_ = np.stack([np.arange(m_ - 1), np.arange(1, m_), np.arange(m_ + 1, 2 * m_), np.arange(m_, 2 * m_ - 1)], 1); q_ = malha('queda', V_, F_, np.r_[np.c_[np.zeros(m_), np.arange(m_) * .12], np.c_[np.full(m_, 9.0), np.arange(m_) * .12]]); q_.data.materials.append(ma_)
# helicóptero
hs = importa(heli); raiz = bpy.data.objects.new('heli', None); sc.collection.objects.link(raiz); bpy.context.view_layer.update(); ms = [o for o in hs if o.type == 'MESH']; pts = np.array([o.matrix_world @ Vector(c_) for o in ms for c_ in o.bound_box]); lo, hi = pts.min(0), pts.max(0); esc = 13.5 / max(hi - lo); print('heli', [(o.name, [round(x, 1) for x in o.dimensions]) for o in ms], (hi - lo), flush=True)
aj = bpy.data.objects.new('aj', None); sc.collection.objects.link(aj); aj.parent = raiz; aj.scale = (esc,) * 3; aj.location = -Vector((lo + hi) / 2) * esc
for o in hs:
    if o.parent is None:
        o.parent = aj
# luz e céu
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; nt = w.node_tree; ev = nt.nodes.new('ShaderNodeTexEnvironment'); ev.image = bpy.data.images.load(f'{ph}/ceu.hdr'); mp = nt.nodes.new('ShaderNodeMapping'); tc = nt.nodes.new('ShaderNodeTexCoord'); nt.links.new(tc.outputs['Generated'], mp.inputs[0]); nt.links.new(mp.outputs[0], ev.inputs[0]); nt.links.new(ev.outputs[0], nt.nodes['Background'].inputs[0]); nt.nodes['Background'].inputs[1].default_value = 1; mp.inputs['Rotation'].default_value = (0, 0, math.radians(float(os.environ.get('GIRO', 60))))
# câmera: persegue o helicóptero pela baía, entra no vale e sobe até o quadro do mapa
cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co; cam.clip_end = 1e5; cam.sensor_width = 36
def spl(ps, t):
    ps = np.array(ps, float); n = len(ps) - 1; x = min(max(t, 0), .99999) * n; i = int(x); f = x - i; p = lambda k: ps[min(max(k, 0), n)]; a, b_, c_, d = p(i - 1), p(i), p(i + 1), p(i + 2); return .5 * (2 * b_ + (c_ - a) * f + (2 * a - 5 * b_ + 4 * c_ - d) * f * f + (3 * b_ - a - 3 * c_ + d) * f ** 3)
VOO = [(440, -3890, 101), (312, -3040, 84), (200, -2240, 99), (110, -1500, 190), (80, -800, 330), (-60, -200, 480), (-420, 500, 620), (-1200, 1300, 800)]
CAMS = [(452, -3962, 108), (322, -3112, 90), (214, -2318, 108), (150, -1580, 215), (190, -960, 420), (420, -1250, 800), (560, -2250, 1130), (620, -3050, 1280)]; ALVO = [(300, -2600, 95), (220, -1800, 100), (140, -1000, 160), (60, -400, 260), (-20, 100, 330), (0, 200, 240), (20, 60, 90), (30, -60, 20)]; FOC = [30, 30, 29, 28, 27, 27, 28, 29]


def quadro(f, T=240):
    t = (f - 1) / (T - 1); t = t * .98 + .02 * t * t; p, p2 = spl(VOO, t), spl(VOO, min(t + .012, 1)); d = Vector(p2 - p).normalized(); raiz.location = p; raiz.rotation_euler = (0, 0, 0); q_ = d.to_track_quat('Y', 'Z'); pr_ = spl(VOO, min(t + .05, 1)) - p; ro_ = -(d.x * pr_[1] - d.y * pr_[0]) / (np.hypot(*pr_[:2]) + 1) * -1.6
    raiz.rotation_mode = 'QUATERNION'; raiz.rotation_quaternion = q_ @ Matrix.Rotation(math.radians(-7), 4, 'X').to_quaternion() @ Matrix.Rotation(float(np.clip(ro_, -.4, .4)), 4, 'Y').to_quaternion() @ Matrix.Rotation(math.radians(float(os.environ.get('HG', -90))), 4, 'Z').to_quaternion()
    e = spl(CAMS, t) + np.array([math.sin(f * .13) * .3, math.sin(f * .09) * .3, math.sin(f * .17) * .35]) * (1 - t); co.location = e; co.rotation_euler = (Vector(spl(ALVO, t)) - Vector(e)).to_track_quat('-Z', 'Y').to_euler(); cam.lens = float(spl([(x,) for x in FOC], t)[0])
    for o in ms:
        if 'rotor' in o.name.lower() or o.get('rotor'):
            o.rotation_euler.z = f * 2.1


r = sc.render; r.engine = 'CYCLES'; cy = sc.cycles; cy.use_denoising = True; cy.max_bounces = 4; cy.transparent_max_bounces = 6; cy.diffuse_bounces = 2; cy.glossy_bounces = 2; r.use_persistent_data = True; r.threads_mode = 'FIXED'; r.threads = int(os.environ.get('THR', 4)); sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'; sc.view_settings.exposure = float(os.environ.get('EXP', .2)); cy.caustics_reflective = cy.caustics_refractive = False; r.image_settings.file_format = 'JPEG'; r.image_settings.quality = 95; cy.sample_clamp_indirect = 4


def neblina(m, alfa=1.0):
    """Perspectiva aérea: mistura o material com a cor do horizonte conforme a distância da câmera."""
    t = m.node_tree; o = next(n for n in t.nodes if n.type == 'OUTPUT_MATERIAL' and n.is_active_output); s = o.inputs[0].links[0].from_socket; cd = t.nodes.new('ShaderNodeCameraData'); lp = t.nodes.new('ShaderNodeLightPath'); ma = t.nodes.new('ShaderNodeMath'); ma.operation = 'MULTIPLY_ADD'; ma.inputs[1].default_value = -1 / float(os.environ.get('NEVOA', 13000)); ma.inputs[2].default_value = .03; ex = t.nodes.new('ShaderNodeMath'); ex.operation = 'EXPONENT'; su = t.nodes.new('ShaderNodeMath'); su.operation = 'SUBTRACT'; su.inputs[0].default_value = 1; su.use_clamp = True; mu = t.nodes.new('ShaderNodeMath'); mu.operation = 'MULTIPLY'; mx = t.nodes.new('ShaderNodeMixShader'); em = t.nodes.new('ShaderNodeEmission'); em.inputs[0].default_value = (.42, .56, .72, 1); em.inputs[1].default_value = 1
    t.links.new(cd.outputs['View Distance'], ma.inputs[0]); t.links.new(ma.outputs[0], ex.inputs[0]); t.links.new(ex.outputs[0], su.inputs[1]); t.links.new(su.outputs[0], mu.inputs[0]); t.links.new(lp.outputs['Is Camera Ray'], mu.inputs[1]); f = mu
    b = next((n for n in t.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if b and b.inputs['Alpha'].links:
        m2 = t.nodes.new('ShaderNodeMath'); m2.operation = 'MULTIPLY'; t.links.new(mu.outputs[0], m2.inputs[0]); t.links.new(b.inputs['Alpha'].links[0].from_socket, m2.inputs[1]); f = m2
    t.links.new(f.outputs[0], mx.inputs[0]); t.links.new(s, mx.inputs[1]); t.links.new(em.outputs[0], mx.inputs[2]); t.links.new(mx.outputs[0], o.inputs[0])


for m in bpy.data.materials:
    if m.use_nodes and any(n.type == 'OUTPUT_MATERIAL' and n.inputs[0].links for n in m.node_tree.nodes):
        neblina(m)


def tira(f, nome, W_, H_, spp):
    r.resolution_x, r.resolution_y = W_, H_; cy.samples = spp; sc.frame_set(f); quadro(f); r.filepath = f'{out}/{nome}'; bpy.ops.render.render(write_still=True)


arg = sys.argv[5:]
if modo == 'teste':
    for f in arg:
        tira(int(f), f't{int(f):03d}.jpg', 640, 360, 6); print('T', f, flush=True)
elif modo == 'video':
    for f in range(int(arg[0]), int(arg[1]) + 1, int(arg[2]) if len(arg) > 2 else 1):
        if not os.path.exists(f'{out}/v{f:03d}.jpg'):
            tira(f, f'v{f:03d}.jpg', 1152, 648, 5)
elif modo in ('mapa', 'retrato'):
    # quadro final do voo (paisagem) e vista mais alta, em que a ilha enche a tela do celular (retrato)
    for o in ms:
        o.hide_render = True
    r.resolution_x, r.resolution_y = (2560, 1440) if modo == 'mapa' else (1440, 2160); sc.frame_set(240); quadro(240); cy.samples = int(arg[0]) if arg else 16; r.resolution_percentage = int(arg[1]) if len(arg) > 1 else 100
    if modo == 'retrato':
        cam.sensor_fit = 'VERTICAL'; cam.sensor_height = 36; cam.lens = 29; cam.shift_y = -.13; co.location = (130, -3560, 3850); co.rotation_euler = (Vector((0, -100, 50)) - co.location).to_track_quat('-Z', 'Y').to_euler()
    r.filepath = f'{out}/{modo}.jpg'; bpy.ops.render.render(write_still=True)
elif modo == 'altomar':
    for o in ms:
        o.hide_render = True
    # alto-mar em 360 graus: a foto para o fundo e a luz em HDR pequeno
    cam.type = 'PANO'; cam.panorama_type = 'EQUIRECTANGULAR'; co.location = (900, -2100, 240); co.rotation_euler = (math.pi / 2, 0, 0); r.resolution_x, r.resolution_y = 1024, 512; cy.samples = 24; cy.sample_clamp_indirect = 0; r.image_settings.file_format = 'HDR'; r.filepath = f'{out}/altomar.hdr'; bpy.ops.render.render(write_still=True)
    r.image_settings.file_format = 'JPEG'; r.image_settings.quality = 95; r.resolution_x, r.resolution_y = 4096, 2048; cy.samples = 8; r.filepath = f'{out}/altomar.jpg'; bpy.ops.render.render(write_still=True)
