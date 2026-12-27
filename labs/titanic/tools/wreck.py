"""O Titanic hoje: secções de proa e popa a partir da mesma malha do navio, deformadas, corroídas e com rusticles. Saída: wreck.glb
Referências: levantamentos de 1985-2005, varredura Magellan de 2022 e expedição de 2024 (parte da amurada da proa caída).
uso: python wreck.py <pasta_saida>"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import bpy
from kit import *
import mats, hull as H, ship
from furniture import telegraph
from scipy import ndimage as ndi

reset()
OUT = sys.argv[1]
rng = np.random.RandomState(1985)
MID, T0 = H.MID, H.T0
SKIP = {'wire', 'void', 'tarp', 'rope', 'canvas', 'lamp_white', 'lamp_red', 'lamp_green', 'lamp_deck', 'dome', 'win_lit', 'win_prom', 'win_dim', 'port_lit', 'port_dark', 'soot', 'boat', 'boat_in', 'mast'}
GRP = {'hull_red': 'w_hull', 'hull_black': 'w_hull', 'hull_white': 'w_hull', 'gold': 'w_hull', 'deck': 'w_deck', 'teak': 'w_deck', 'inner_floor': 'w_deck', 'white': 'w_house', 'roof': 'w_house', 'white_s': 'w_house', 'buff': 'w_house'}
_n = {}


def noise(p, f, s, k=0):
    """Ruído suave 3D amostrado em pontos (campo aleatório interpolado)."""
    key = (s, k)
    if key not in _n:
        _n[key] = np.random.RandomState(s * 97 + k).rand(48, 24, 96) * 2 - 1
    q = (p / f) % np.array([47, 23, 95])
    return ndi.map_coordinates(_n[key], [q[:, 0], q[:, 1], q[:, 2]], order=1, mode='wrap')


def nvec(p, f, s):
    return np.stack([noise(p, f, s, k) for k in range(3)], 1)


def subdivide(v, f, L, it=5):
    """Divide a maior aresta dos triângulos até ficarem menores que L."""
    for _ in range(it):
        a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
        e = np.stack([np.linalg.norm(a - b, axis=1), np.linalg.norm(b - c, axis=1), np.linalg.norm(c - a, axis=1)], 1)
        k = e.argmax(1); big = e.max(1) > L
        if not big.any():
            break
        F = f[big]; K_ = k[big]; r = np.arange(len(F))
        i, j, o = F[r, K_], F[r, (K_ + 1) % 3], F[r, (K_ + 2) % 3]
        m = (v[i] + v[j]) / 2
        idx = len(v) + r
        v = np.concatenate([v, m]); f = np.concatenate([f[~big], np.stack([i, idx, o], 1), np.stack([idx, j, o], 1)])
    return v, f


def gather(keep):
    out = {}
    for mt, G in ship.K.g.items():
        if mt in SKIP:
            continue
        v = np.concatenate(G['v'])
        T_ = np.array([(q[0], q[i], q[i + 1]) for q in G['f'] for i in range(1, len(q) - 1)])
        u, inv = np.unique(T_, return_inverse=True)
        v, T_ = subdivide(v[u], inv.reshape(-1, 3), 1.7 if GRP.get(mt) else 2.6, 9)      # refina antes do corte: a ruptura fica irregular, sem lascas esticadas
        c = v[T_].mean(1)
        s = MID - c[:, 2]; h = c[:, 1] + T0
        ok = keep(c[:, 0], h, s, mt) & (h < 32.2)
        for fs in H.FUNNELS:                                                   # chaminés perdidas; ficam os poços
            ok &= ~((np.abs(s - fs) < 5.2) & (np.abs(c[:, 0]) < 4.6) & (h > 30.4))
        T_ = T_[ok]
        if not len(T_):
            continue
        u, inv = np.unique(T_, return_inverse=True)
        out.setdefault(GRP.get(mt, 'w_metal'), []).append((v[u], inv.reshape(-1, 3)))
    return out


ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))


def deform_bow(p):
    s = MID - p[:, 2]; h = p[:, 1] + T0; x = p[:, 0]
    q = p.copy()
    # conveses superiores cedendo; perto da quebra os pisos se empilham
    col = .62 * ss(104, 141, s)
    base = 8.5
    hh = np.where(h > base, base + (h - base) * (1 - col * (.75 + .25 * noise(p, 9, 1))), h)
    hh -= ss(23, 27, h) * (1 - col) * (1.1 + 1.5 * noise(p, 14, 2)) * ss(30, 60, s)
    hh -= 2.6 * ss(24.5, 29, h) * np.exp(-((s - 62) / 6) ** 2)                # ponte desabada
    q[:, 1] = hh - T0
    q[:, 0] = x * (1 + .1 * col * ss(6, 16, h)) + ss(8, 20, h) * np.sign(x) * noise(p, 11, 3) * .35
    q[:, 2] += -ss(70, 0, s) * 0
    q[:, 1] -= .0011 * np.clip(46 - s, 0, None) ** 2 * .9                     # nariz vergado para baixo
    q += nvec(p, 5.5, 5) * .13 + nvec(p, 1.9, 6) * .05
    return q


def deform_stern(p):
    s = MID - p[:, 2]; h = p[:, 1] + T0; x = p[:, 0]
    q = p.copy()
    k = 1 - ss(215, 262, s)                                                   # o painel de popa resistiu melhor
    c = .35 + .4 * k
    q[:, 1] = (6 + (h - 6) * (1 - c * (.8 + .35 * noise(p, 13, 11))) if True else h) - T0
    q[:, 1] = np.where(h < 6, h - T0, q[:, 1])
    q[:, 0] = x * (1 + .42 * k * ss(4, 18, h)) + k * noise(p, 17, 12) * 3.2
    q[:, 2] += k * noise(p, 16, 13) * 4.4
    d = nvec(p, 8, 14) * (1.7 * k + .25)[:, None] + nvec(p, 3, 15) * (.55 * k + .08)[:, None] + nvec(p, 1.2, 16) * .1
    q += d
    return q


objs = []
UV = lambda v, f: None


def emit(name, mt, v, f):
    k = Kit()
    a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
    ok = np.linalg.norm(np.cross(b - a, c - a), axis=1) > 1e-6
    f = f[ok]
    k.raw(mt, v, [tuple(map(int, t)) for t in f])
    o = link(bpy.data.objects.new(f'{name}__{mt}', mesh_from(f'{name}__{mt}', k.g[mt], bpy.data.materials.get(mt) or mats.make(mt), 40)))
    objs.append(o)
    print(name, mt, len(f))


def rusticles(v, f, n, seed, hmin):
    """Estalactites de ferrugem: penduradas nas arestas e no costado, com densidade maior nas bordas de convés."""
    r = np.random.RandomState(seed)
    a, b, c = v[f[:, 0]], v[f[:, 1]], v[f[:, 2]]
    nn = np.cross(b - a, c - a); A = np.linalg.norm(nn, axis=1); nn = nn / np.maximum(A, 1e-9)[:, None]
    w = A * (np.abs(nn[:, 1]) < .75) * (a[:, 1] > hmin) * (1 + 3 * (noise(a, 7, 40) > .15))
    pick = r.choice(len(f), n, p=w / w.sum())
    k = Kit()
    V, F_ = [], []
    for i in pick:
        t = r.rand(2); t = t if t.sum() < 1 else 1 - t
        p = a[i] + (b[i] - a[i]) * t[0] + (c[i] - a[i]) * t[1]
        L = (.25 + r.rand() ** 3 * 2.6)
        w0 = .035 + L * .035 * (.6 + r.rand())
        d = nn[i] * np.array([1, 0, 1]); d = d / (np.linalg.norm(d) + 1e-6)
        if d[0] * p[0] < 0:
            d = -d
        o = len(V)
        g = 4
        for j, (y, rr) in enumerate(((0, .5), (-.25, 1.), (-.6, .7), (-1, .05))):
            cc = p + d * (.03 + .05 * math.sin(j * 1.3 + i)) + np.array([0, y * L, 0])
            for q in range(g):
                an = TAU * q / g + j * .4
                V.append(cc + np.array([math.cos(an), 0, math.sin(an)]) * w0 * rr)
        for j in range(3):
            for q in range(g):
                e, h_ = o + j * g + q, o + j * g + (q + 1) % g
                F_ += [(e, h_, h_ + g), (e, h_ + g, e + g)]
    return np.array(V), np.array(F_)


def section(name, keep, fn, L, nr, seed, hmin):
    g = gather(keep)
    allv, allf, o = [], [], 0
    for mt, parts in g.items():
        V, F_, k = [], [], 0
        for v, f in parts:
            V.append(v); F_.append(f + k); k += len(v)
        v, f = np.concatenate(V), np.concatenate(F_)
        v, f = subdivide(v, f, L)
        q = fn(v)
        if mt in ('w_deck', 'w_house'):                                        # madeira consumida e chapas furadas
            c = q[f].mean(1)
            hole = noise(c, 3.1, 21) * .6 + noise(c, 1.1, 22) * .4
            f = f[hole < (.42 if mt == 'w_deck' else .5)]
        emit(name, mt, q, f)
        if mt == 'w_hull' or mt == 'w_house':
            allv.append(q); allf.append(f + o); o += len(q)
    v, f = rusticles(np.concatenate(allv), np.concatenate(allf), nr, seed, hmin)
    emit(name, 'rusticle', v, f)


jag = lambda x, h: 1.6 * np.sin(h * 1.7) + 1.1 * np.sin(x * 1.3 + h) + .8 * np.sin(x * 3.1)
section('bow', lambda x, h, s, m: s < 140 + jag(x, h), deform_bow, 2.4, 5200, 1, -6)
section('stern', lambda x, h, s, m: s > 168 + 2 * jag(x, h), deform_stern, 2.2, 2600, 2, -6)

# mastro de proa tombado sobre a ponte, turcos e telemotor de bronze
K = Kit()
K.tube('w_metal', [(0, 8.2, 104), (.2, 12.2, 92), (.4, 15.0, 80), (.5, 16.4, 68)], .4, 12, rs=[.46, .42, .36, .26])
K.lathe('w_brass', [(.24, 0), (.24, .03), (.15, .08), (.12, .3), (.1, .7), (.14, .95), (.15, 1.02), (0, 1.1)], 24, 0, 15.2, 73.5)
for sx in (-1, 1):
    K.tube('w_metal', [(sx * 12.7, 17.6, 64), (sx * 12.9, 19.3, 64), (sx * 13.6, 20.6, 64), (sx * 14.6, 20.9, 64.2)], .16, 10)
for mt, G in K.g.items():
    objs.append(link(bpy.data.objects.new('bow__x' + mt, mesh_from('bow__x' + mt, G, bpy.data.materials.get(mt) or mats.make(mt)))))


def proto(name, build):
    k = Kit(); build(k)
    for mt, G in k.g.items():
        objs.append(link(bpy.data.objects.new(f'{name}__{mt}', mesh_from(f'{name}__{mt}', G, bpy.data.materials.get(mt) or mats.make(mt), 40))))
    print(name, k.tris())


def boiler(k):
    """Caldeira simples de 3,57 m de comprimento e 4,8 m de diâmetro, deitada."""
    with k.at(T(0, 2.2, 0), R('x', math.pi / 2)):
        k.lathe('w_metal', [(.02, -1.78), (2.3, -1.78), (2.4, -1.7), (2.4, 1.7), (2.3, 1.78), (.02, 1.78)], 48)
    for x, y in ((-1.3, 1.25), (0, .75), (1.3, 1.25)):
        k.rings('w_metal', [[(x + math.cos(a) * r, y + math.sin(a) * r, z) for a in np.linspace(0, TAU, 25)[:-1]] for r, z in ((.62, 1.78), (.62, 1.9), (.54, 1.9), (.52, 1.3))])
        k.poly('void', [(x + math.cos(a) * .52, y + math.sin(a) * .52, 1.785) for a in np.linspace(0, TAU, 25)[:-1]])


def plate(k):
    g = [[(x, .12 + .35 * math.sin(x * 1.1) * math.cos(z * .9) + .12 * math.sin(z * 2.3), z) for z in np.linspace(-1.6, 1.6, 8)] for x in np.linspace(-2.6, 2.6, 11)]
    k.grid('w_hull', g, flip=True); k.grid('w_hull', np.array(g) - [0, .03, 0])
    for z in (-1, 0, 1):
        k.tube('w_metal', [(x, .2 + .35 * math.sin(x * 1.1) * math.cos(z * .9), z) for x in np.linspace(-2.6, 2.6, 9)], .06, 4)


def beam(k):
    P_ = [(0, .1, -2), (.1, .3, -.6), (-.1, .7, .7), (.2, .5, 2.1)]
    k.tube('w_metal', P_, .09, 4); k.tube('w_metal', [(x + .2, y - .05, z) for x, y, z in P_], .09, 4)


def cup(k):
    k.lathe('china', [(.02, 0), (.035, .01), (.042, .05), (.045, .07), (.04, .068), (.036, .02), (0, .014)], 18); k.tube('china', [(.043, .055, 0), (.065, .05, 0), (.062, .03, 0), (.038, .022, 0)], .005, 6)


def dish(k):
    k.lathe('china', [(0, .006), (.075, .006), (.12, .018), (.126, .02), (.12, .012), (.07, 0)], 26)


def bottle(k):
    with k.at(T(0, .04, 0), R('z', math.pi / 2)):
        k.lathe('glass_g', [(0, 0), (.037, .004), (.038, .16), (.016, .21), (.014, .27), (.018, .275), (.018, .285)], 16)


def coalk(k):
    v = np.array([(i, j, l) for i in (-1, 1) for j in (-1, 1) for l in (-1, 1)], float) * [.09, .06, .075] + rng.uniform(-.03, .03, (8, 3)); k.raw('coal', v, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)])


def bench(k):
    for x in (-.8, 0, .8):
        k.tube('w_metal', [(x, 0, .25), (x, .25, .2), (x, .42, .28), (x, .42, -.1), (x, .6, -.2), (x, .85, -.24)], .025, 6)
        k.rod('w_metal', (x, 0, -.3), (x, .42, -.08), .02, 6)


for n, f in (('d_boiler', boiler), ('d_plate', plate), ('d_beam', beam), ('d_cup', cup), ('d_dish', dish), ('d_bottle', bottle), ('d_coal', coalk), ('d_bench', bench), ('d_telegraph', lambda k: telegraph(k, 'w_brass'))):
    proto(n, f)
bpy.ops.object.select_all(action='DESELECT')
for o in objs:
    o.select_set(True)
for m in bpy.data.materials:
    m.node_tree.nodes.clear()
bpy.ops.export_scene.gltf(filepath=OUT + '/wreck.glb', export_format='GLB', use_selection=True, export_yup=True, export_materials='EXPORT', export_image_format='NONE', export_animations=False)
