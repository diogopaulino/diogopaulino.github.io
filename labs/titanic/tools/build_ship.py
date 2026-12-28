"""Exporta o navio externo: ship.glb (casco e nível de longe), ship-near.glb (ferragens de perto, por trecho), ship-light.webp (R = céu, G = lâmpadas), ship-walk.glb (colisão) e ship-points.json.
uso: python build_ship.py <pasta_saida> [--bake tamanho amostras] [--ao amostras]
Depois: gltf-transform (meshopt) nos dois .glb; ver o fim do arquivo."""
import sys, os, math, json, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import bpy
from kit import *
from fitkit import PAINT, GLASS, GLB, paint, glow, corner_normals
from fitbake import merged, clean, split, group, to_mesh, verts, faces, uvs, everyone, ao, shaded
import bakekit, mats, ship
from ship import K, H, FR0, FR1

args = sys.argv; OUT = args[1]; os.makedirs(OUT, exist_ok=True)
t0 = time.time(); log = lambda *a: print(f'[{time.time() - t0:5.0f}s]', *a, flush=True)
s = reset()
LM = ['deck', 'white', 'roof', 'hull_white', 'buff']
SOLO = ['hull_red', 'hull_black', 'soot', 'void', 'gold', 'wire', 'rail']      # materiais próprios, sem mapa de luz
CUTS = [0, 57, 105, 141, 176, 211, 271]


# ---------------------------------------------------------------- letreiros e marcas pintadas no costado
def text(txt, height, width=None, space=1.25):
    """Contorno da fonte triangulado: pontos (u, v) com a altura das maiúsculas = height, e faces."""
    cu = bpy.data.curves.new('t', 'FONT'); cu.body = txt; cu.size = 1; cu.space_character = space; cu.resolution_u = 3
    o = link(bpy.data.objects.new('t', cu)); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bpy.data.objects.remove(o)
    v = np.array([p.co[:2] for p in me.vertices]); v -= v.min(0); v[:, 1] *= height / v[:, 1].max(); v[:, 0] *= (width / v[:, 0].max()) if width else height / .7
    return v, [tuple(p.vertices) for p in me.polygons]


def on_side(mat, txt, s0, h, height, width, side, off=.022, sh=True):
    v, f = text(txt, height, width); w = v[:, 0].max()
    K.raw(mat, [H.P(ss, h + y + (H.sheer(ss) if sh else 0), side, off) for x, y in v for ss in [s0 + (x if side > 0 else w - x)]], f)   # bombordo lê da proa para a popa


def on_stern(mat, txt, h, height, width):
    """No painel da popa, centrado, para quem olha de ré."""
    v, f = text(txt, height, width); w = v[:, 0].max(); out = []
    for x, y in v:
        X = w / 2 - x; hh = h + y; a, b = 250., H.sternline(hh) - 1e-3
        for _ in range(40):
            m = (a + b) / 2; a, b = (m, b) if H.half(m, hh) > abs(X) else (a, m)
        n = H.normal(min(a, H.sternline(hh) - .3), hh, 1 if X >= 0 else -1); n = np.array([n[0], n[1], min(n[2], -.4)]); n /= np.linalg.norm(n); out.append(np.array([X, hh - H.T0, H.MID - a]) + n * .03)
    K.raw(mat, out, f)


for side in (1, -1):
    on_side('gold', 'TITANIC', 4.3, 19.95, .5, 5.6, side)
    for ft in range(16, 37):                                                 # calado em pés a cada pé, algarismos de 6 pol.
        for s0 in (H.stem(ft * .3048) + 1.0, 257.4):
            if H.half(s0 + .2, ft * .3048 + .05) > .05:
                on_side('white_s', str(ft), s0, ft * .3048, .152, None, side, .02, False)
    q = lambda s_, h_: H.P(s_, h_, side, .02)                                # disco de Plimsoll e linhas de carga
    c = H.L / 2; a = np.linspace(0, TAU, 29); K.grid('white_s', [[q(c + math.cos(x) * r, 10.54 + math.sin(x) * r) for r in (.125, .152)] for x in a]); K.quad('white_s', q(c - .23, 10.515), q(c + .23, 10.515), q(c + .23, 10.54), q(c - .23, 10.54))
    for d in (-.2, 0, .12):
        K.quad('white_s', q(c - .77, 10.515 + d), q(c - .54, 10.515 + d), q(c - .54, 10.54 + d), q(c - .77, 10.54 + d))
on_stern('gold', 'TITANIC', 21.05, .42, 4.9); on_stern('gold', 'LIVERPOOL', 20.25, .34, 4.7)


# ---------------------------------------------------------------- malhas do Blender só para luz e orientação
C = dict(hull_red='6b1f1a', hull_black='0c0c0e', gold='c9962e', hull_white='e9e6dd', white='ece9e1', deck='b9a27c', roof='8f8b80', buff='c9893f', soot='0d0d0f', void='020202', fit='b8b4aa', glass='14181c')
bm = {k: mats.make(k, c) for k, c in C.items()}
infr = lambda i: FR0 <= i < FR1
solo = {}
for m in LM + ['hull_red', 'hull_black', 'soot', 'void', 'gold']:
    V, F, U = clean(*merged([p[:3] for p in split(K, lambda i, q: q == m, 0)])); solo[m] = to_mesh(m, V, F, U, bm[m])
log('casco e casarias', {m: len(o.data.polygons) for m, o in solo.items()})


fit = {L: group(K, lambda i, m: m in PAINT and not infr(i), L, paint) for L in (0, 1)}
frc = group(K, lambda i, m: infr(i), 0, paint)
gls = {L: group(K, lambda i, m: m in GLASS, L, glow) for L in (0, 1)}
pro = {(n, L): None for n in K.protos for L in (0, 1)}
for n, (k, _) in K.protos.items():
    for L in (0, 1):
        pro[n, L] = group(k, lambda i, m: m in PAINT, L, paint)
log('ferragens', len(fit[0][1]), len(fit[1][1]), 'fratura', len(frc[1]), 'vidros', len(gls[0][1]), len(gls[1][1]))
of = {L: to_mesh(f'fit{L}', *fit[L][:2], None, bm['fit']) for L in (0, 1)}; og = to_mesh('glass', *gls[0][:2], None, bm['glass'])
ofr = to_mesh('fract', *frc[:2], None, bm['fit']); op = {k: to_mesh('p_%s_%d' % k, *g[:2], None, bm['fit']) for k, g in pro.items()}
bakekit.orient([solo[m] for m in LM], False, 40.)
for o in (of[0], of[1], ofr, *op.values()):
    bakekit.orient([o], False)
log('orientação')


SPP = int(args[args.index('--ao') + 1]) if '--ao' in args else 0
hull = [solo[m] for m in solo]
AO = {}
if SPP:
    AO['fit', 0] = ao(of[0], SPP, everyone(of[0], *hull)); log('AO de perto'); AO['fit', 1] = ao(of[1], SPP, everyone(of[1], *hull)); log('AO de longe')
    AO['fract'] = ao(ofr, SPP, everyone(ofr)); log('AO da fratura')
    for k, o in op.items():
        AO[k] = ao(o, SPP, everyone(o))
    log('AO dos protótipos')

# ---------------------------------------------------------------- mapa de luz das chapas grandes
for o in bpy.data.objects:
    o.hide_render = o in (of[1], ofr, *op.values())
bpy.ops.object.select_all(action='DESELECT')
for n in LM:
    solo[n].select_set(True)
cnt = [len(solo[n].data.polygons) for n in LM]
bpy.context.view_layer.objects.active = solo[LM[0]]; bpy.ops.object.join(); J = bpy.context.view_layer.objects.active
lm = J.data.uv_layers.new(name='LM'); J.data.uv_layers.active = lm
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=.0004); bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=.0006, margin_method='FRACTION'); bpy.ops.object.mode_set(mode='OBJECT')
log('atlas', len(J.data.polygons))
if '--bake' in args:
    i = args.index('--bake'); N, spp = int(args[i + 1]), int(args[i + 2])
    for n, st in H.BOATS.items():                                            # botes e turcos na posição de viagem fazem sombra
        for side in (1, -1):
            x = side * (H.half(st, H.DECK['A']) - (1.7 if n > 1 else -.2)); y = H.DECK['boat'] - H.T0
            for nm, M in [('cutter' if n == 1 else 'boat', T(x, y + (.75 if n > 1 else 1.2), H.MID - st))] + [(d, T(side * (H.half(st, H.DECK['A']) - .75), y, H.MID - st + dz) @ S(side, 1, 1)) for dz in (-3.9, 3.9) for d in ('davit_base', 'davit_arm')]:
                o = link(bpy.data.objects.new('b', op[nm, 1].data)); o.matrix_world = bmat(M)
    g = lambda a: a[..., :3].mean(-1)
    sky = g(bakekit.bake(J, 'LM', N, spp, world=(1, 1, 1), strength=1)); log('céu')
    ps = split(K, lambda i, m: m in ('win_lit', 'win_prom', 'win_low', 'port_lit'), 0); V, F, _ = merged([p[:3] for p in ps]); og.hide_render = True; to_mesh('acesas', V, F, None, mats.make('acesas', 'ffffff', emit=.9))
    for (x, y, z) in ship.lamps:
        l = bpy.data.lights.new('p', 'POINT'); l.energy = 26; l.shadow_soft_size = .08; l.color = (1, 1, 1); o = link(bpy.data.objects.new('p', l)); o.location = b3([(x, y - .16, z)])[0]
    lamp = g(bakekit.bake(J, 'LM', N // 2, spp, world=(0, 0, 0), strength=0)); log('lâmpadas')
    from PIL import Image
    lamp = np.asarray(Image.fromarray(lamp.astype(np.float32)).resize((N, N), Image.BICUBIC))
    enc = lambda a, k: np.clip((np.clip(a / k, 0, 1) ** .5) * 255 + .5, 0, 255).astype(np.uint8)
    Image.fromarray(np.stack([enc(sky, 1.0), enc(lamp, 4.0), np.zeros((N, N), np.uint8)], -1)[::-1]).save(OUT + '/ship-light.webp', quality=76, method=6)

# ---------------------------------------------------------------- exportação
G, G0 = GLB(), GLB(); st_ = {}                                                # G0 = detalhe de perto, carregado depois da abertura


def emit(name, mat, V, F, uv=None, col=None, uv1=None, sel=None, angle=35., N=None, node=None):
    n = corner_normals(V, F, angle) if N is None else N
    if sel is not None:
        F, n = F[sel], n[sel]; uv, col, uv1 = [None if a is None else a.reshape(-1, 3, a.shape[-1])[sel].reshape(-1, a.shape[-1]) for a in (uv, col, uv1)]
    if len(F):
        g = G0 if name.endswith('_0') or name == 'fract' else G; st_[name] = g.add(name, mat, V[F].reshape(-1, 3), n.reshape(-1, 3), uv, col, uv1, None if node is None else g.empty(node))


me = J.data; V, F, uv, lu = verts(me), faces(me), uvs(me, 'UVMap'), uvs(me, 'LM'); lu[:, 1] = 1 - lu[:, 1]
mi = np.empty(len(me.polygons), np.int32); me.polygons.foreach_get('material_index', mi); names = [m.name for m in me.materials]; N = corner_normals(V, F, 40.)
for k, n in enumerate(names):
    emit(n, n, V, F, uv, None, lu, mi == k, N=N)
for m in ('hull_red', 'hull_black', 'soot', 'void', 'gold'):
    V, F, U = verts(solo[m].data), faces(solo[m].data), uvs(solo[m].data, 'UVMap'); q, inv = np.unique(np.round(V * 500).astype(np.int64), axis=0, return_inverse=True); V2 = np.zeros((len(q), 3)); V2[inv.ravel()] = V; emit(m, m, V2, inv.ravel()[F], U, angle=40.)
for m in ('wire', 'rail'):
    V, F, U = clean(*merged([p[:3] for p in split(K, lambda i, q: q == m, 0)])); emit(m, m, V, F)


for L in (0, 1):
    V, F, n, c = shaded(of[L].data, fit[L][2], AO.get(('fit', L))); sc = H.MID - V[F].mean(1)[:, 2]
    for k in range(6):
        emit(f'fit_{k}_{L}', 'fit', V, F, None, c, None, (sc >= CUTS[k]) & (sc < CUTS[k + 1]), N=n)
    V, F, C_ = gls[L]; emit(f'glass_{L}', 'glass', V, F, None, np.repeat(C_, 3, 0))
V, F, n, c = shaded(ofr.data, frc[2], AO.get('fract')); emit('fract', 'fit', V, F, None, c, N=n)
for (n_, L), o in op.items():
    V, F, n, c = shaded(o.data, pro[n_, L][2], AO.get((n_, L))); emit(f'{n_}_{L}', 'fit', V, F, None, c, N=n, node=n_)          # nó boat, cutter… com a malha boat_0 (perto) ou boat_1 (longe)

# bandeiras: (mastro, topo, largura, altura, quadrante do atlas); uv1 = (distância à tralha, fase)
P, U, U1 = [], [], []
fm, mm = ship.fm, ship.mm; stf = np.array([0, ship.fy(268.2) + 6.3, ship.Z(270.5)])
for (o, w, h, qx, qy, ph) in ((stf, 3.7, 1.85, 0, 0, 0.), (mm(71.0) + [0, 0, -.15], 3.0, 1.5, 1, 0, 2.1), (fm(69.0) + [0, 0, -.15], 2.9, 1.5, 0, 1, 4.4)):
    nx, ny = 14, 5
    pt = lambda i, j: (o + np.array([0, -h * j / ny, -w * i / nx]), (qx * .5 + .5 * i / nx * .996 + .001, qy * .5 + .5 * j / ny * .996 + .001), (w * i / nx, ph))
    for i in range(nx):
        for j in range(ny):
            if qx == 1 and qy == 0 and i / nx > 1 - .36 * (1 - abs(2 * (j + .5) / ny - 1)):      # rabo de andorinha da flâmula
                continue
            for a, b in ((0, 0), (1, 0), (1, 1), (0, 0), (1, 1), (0, 1)):
                p, u, u1 = pt(i + a, j + b); P.append(p); U.append(u); U1.append(u1)
P = np.array(P); st_['flag'] = G.add('flag', 'flag', P, np.tile([[1., 0, 0]], (len(P), 1)), np.array(U), None, np.array(U1))
G.save(OUT + '/ship-raw.glb'); G0.save(OUT + '/near-raw.glb'); log('ship', sum(st_.values()), st_)

# ---------------------------------------------------------------- colisão em faixas de 12 m e lugares
W = GLB(); bins = {}
for q in ship.walk:
    q = np.array(q)
    if np.linalg.norm(np.cross(q[1] - q[0], q[2] - q[0])) + np.linalg.norm(np.cross(q[2] - q[0], q[3] - q[0])) < 1e-6:
        continue
    for k in range(int(q[:, 2].min() // 12), int(q[:, 2].max() // 12) + 1):
        bins.setdefault(k, []).append(q)
for k, l in sorted(bins.items()):
    q = np.array(l); p = q[:, [0, 1, 2, 0, 2, 3]].reshape(-1, 3); W.add(f'walk_{k}', 'walk', p, np.tile([[0., 1, 0]], (len(p), 1)))
W.save(OUT + '/walk-raw.glb')
json.dump(ship.points, open(OUT + '/ship-points.json', 'w'), ensure_ascii=False, separators=(',', ':'))
log('faixas', len(bins), 'quadriláteros', len(ship.walk), 'lugares', len(ship.points), 'OK')
# compressão (preserva os nomes de nós e materiais), para ship, near → ship-near e walk → ship-walk:
#   gltf-transform quantize X-raw.glb t.glb --quantize-position 16 --quantize-normal 10 --quantize-color 8 && gltf-transform meshopt t.glb X.glb --level high
