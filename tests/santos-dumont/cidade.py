"""Paris e o Bois de Boulogne de 1901 a partir dos dados abertos do IGN.

  python3 cidade.py <pasta dos dados> <labs/santos-dumont/assets>

Entrada (Licence Ouverte 2.0, baixada por dados.py): BD TOPO (batiment, surface_hydrographique,
zone_de_vegetation, troncon_de_route) e RGE ALTI. Saída: relevo.png, uso.webp, caminhos.webp e paris.bin.gz.

Metros locais com origem no eixo da Torre Eiffel: x para leste, z para o sul, altura em metros sobre o mar.

O que é de depois de 1901 sai pela data do cadastro. Lote sem data perde a altura moderna: a cornija
de 1859 a 1884 parava em 20 m, e é esse o teto usado. Onde hoje há obra grande do século XX (Front de
Seine, Maison de la Radio, estádios, periférico) o terreno fica vazio ou vira jardim.
"""
import gzip
import json
import math
import struct
import sys
from pathlib import Path

import numpy as np
import shapely
import shapely.affinity
from PIL import Image, ImageDraw
from scipy.ndimage import distance_transform_edt, gaussian_filter, zoom
from shapely import STRtree
from shapely.geometry import LineString, MultiPolygon, Point, Polygon, box, shape
from shapely.ops import unary_union
from shapely.validation import make_valid

LON0, LAT0 = 2.29448, 48.85837
KX, KZ = 111320 * math.cos(math.radians(LAT0)), 111195
X0, X1, Z0, Z1 = -7200, 4000, -3700, 2800
CHUNK = 250
NW, NH = 2048, 1184  # mapa de uso do solo

src, out = Path(sys.argv[1]), Path(sys.argv[2])
rnd = np.random.default_rng(1901)


def xz(c):
    c = np.asarray(c, float)
    return np.stack([(c[:, 0] - LON0) * KX, -(c[:, 1] - LAT0) * KZ], 1)


def polys(g):
    g = [g['coordinates']] if g['type'] == 'Polygon' else g['coordinates']
    for p in g:
        q = Polygon(xz(np.array(p[0])[:, :2]), [xz(np.array(h)[:, :2]) for h in p[1:]])
        if not q.is_valid:
            q = make_valid(q)
        for r in getattr(q, 'geoms', [q]):
            if r.geom_type == 'Polygon' and r.area > 1:
                yield r


def load(name):
    return json.load(open(src / f'{name}.json'))


def year(p):
    d = p.get('date_d_apparition')
    return int(d[:4]) if d else None


def rect(cx, cz, w, h, deg=0):
    return shapely.affinity.rotate(box(cx - w / 2, cz - h / 2, cx + w / 2, cz + h / 2), deg)


# ---- lugares refeitos à mão (modelos próprios em cena)
AERO = (-5415.0, 205.0)          # parque do Aéro-Club, encosta de Saint-Cloud
BAGATELLE = (-3790.0, -1130.0)   # gramado de polo de Bagatelle
CHAMP = Polygon([(-20, 95), (300, -120), (960, 720), (690, 960)])
TROCADERO = rect(-420, -385, 470, 250, -45)
VAZIO = [
    rect(AERO[0], AERO[1], 210, 130, -20), rect(BAGATELLE[0], BAGATELLE[1], 620, 460, 25), CHAMP, TROCADERO,
    Point(0, 0).buffer(150), Point(45, -1712).buffer(60), rect(1180, 300, 130, 130, -48),
]
# muralha de Thiers (1844): cortina com baluartes a cada 370 m, no lugar do periférico
EIXO = LineString([(-700, -3000), (-875, -2550), (-1130, -2010), (-1375, -1500), (-1690, -960), (-2010, -470), (-2290, 160), (-2470, 640), (-2640, 1130), (-2900, 1800), (-2960, 2180), (-2790, 2560)])
def muralha():
    pts, L, passo = [], EIXO.length, 370
    n = int(L // passo)
    for k in range(n):
        for t, o in ((.0, 0), (.30, 0), (.27, -26), (.50, -62), (.73, -26), (.70, 0)):
            d = (k + t) * passo
            a, b = EIXO.interpolate(d), EIXO.interpolate(d + 1)
            nx, nz = b.y - a.y, -(b.x - a.x)
            m = math.hypot(nx, nz)
            pts.append((a.x + nx / m * -o, a.y + nz / m * -o))
    return LineString(pts)
FORTE = muralha()
VAZIO.append(EIXO.buffer(52))
vazio = unary_union(VAZIO)

agua = [p for f in load('surface_hydrographique') for p in polys(f['geometry']) if p.area > 900 and 'orage' not in f['properties']['nature']]
agua = unary_union([p.buffer(0.1) for p in agua])
agua = agua.intersection(box(X0 - 400, Z0 - 400, X1 + 400, Z1 + 400))
sena = unary_union([p for p in getattr(agua, 'geoms', [agua]) if p.area > 150000 and p.length > 3000])
print('água', round(agua.area / 1e6, 2), 'km²')

# ---- prédios
paris = Polygon([(-3150, -900), (-2300, -2100), (-1500, -2600), (-900, -3800), (4100, -3800), (4100, 2900), (-1200, 2900), (-1900, 2350), (-2700, 1950), (-3100, 1100), (-3000, 0)])
raw, drop = [], 0
for f in load('batiment'):
    p = f['properties']
    y, h = year(p), p['hauteur'] or 9
    if p['construction_legere'] and h < 5:
        continue
    sacro = p['nature'] in ('Eglise', 'Chapelle', 'Château', 'Tour, donjon')
    for g in polys(f['geometry']):
        c = g.representative_point()
        if g.area < 28 or not (X0 < c.x < X1 and Z0 < c.y < Z1) or vazio.contains(c) or p['nature'] in ('Tribune', 'Arc de triomphe', 'Silo'):
            continue
        dentro = paris.contains(c)
        if not sacro:
            if y and y >= 1950 and (g.area > 700 or not dentro):
                drop += 1
                continue
            if not dentro and ((y and y > 1912) or g.area > 1400 or h > 17):
                drop += 1
                continue
            if y is None and (h > 26 or g.area > 5200):
                drop += 1
                continue
        teto = 20 if dentro else 12.5
        h2 = min(h, 30 if sacro else teto)
        if not sacro and h > teto:
            h2 = teto - rnd.random() * 3.2
        raw.append([g.simplify(0.8), max(3.2, h2), 2 if sacro else 1 if dentro else 0])
print('prédios', len(raw), 'fora', drop)

raw = [r for r in raw if r[0].geom_type == 'Polygon' and r[0].is_valid and r[0].area > 24]
geos = [r[0] for r in raw]
tree = STRtree(geos)

# ---- relevo
alt = np.load(src / 'alti.npy')
ah, aw = alt.shape
def lin(x, z):
    u = (np.asarray(x) / KX + LON0 - 2.195) / (2.350 - 2.195) * aw - .5
    v = (48.892 - (LAT0 - np.asarray(z) / KZ)) / (48.892 - 48.833) * ah - .5
    return np.clip(u, 0, aw - 1.001), np.clip(v, 0, ah - 1.001)
GW, GH = 896, 520
gx, gz = np.meshgrid(np.linspace(X0, X1, GW), np.linspace(Z0, Z1, GH))
u, v = lin(gx, gz)
i, j = u.astype(int), v.astype(int)
fu, fv = u - i, v - j
s = gaussian_filter(alt, 1.6)
H = (s[j, i] * (1 - fu) + s[j, i + 1] * fu) * (1 - fv) + (s[j + 1, i] * (1 - fu) + s[j + 1, i + 1] * fu) * fv


def raster(geoms, w, h, value=1, base=None, ss=1):
    im = base if base is not None else Image.new('L', (w, h), 0)
    d = ImageDraw.Draw(im)
    def px(c):
        c = np.asarray(c)
        return [((a - X0) / (X1 - X0) * w, (b - Z0) / (Z1 - Z0) * h) for a, b in c]
    for g in geoms:
        for p in getattr(g, 'geoms', [g]):
            if p.geom_type != 'Polygon':
                continue
            d.polygon(px(p.exterior.coords), fill=value)
            for r in p.interiors:
                d.polygon(px(r.coords), fill=0)
    return im


# nível da água por corpo d'água; as margens descem até ela
NIVEL_SENA = 26.6
wm = np.array(raster([sena], GW, GH)) > 0
dist = distance_transform_edt(~wm) * (X1 - X0) / GW
H = np.where(wm, 21.5, H)
margem = np.clip((dist - 4) / 26, 0, 1)
H = np.where(wm, H, np.minimum(H, NIVEL_SENA + 2.4 + margem * 60))
# em Paris o rio corre entre muros de cais: o terreno cede lugar ao muro desenhado em agua.js
H = np.where((dist < 13) & (gx > -2250), 21.5, H)
lagos = []
for p in getattr(agua, 'geoms', [agua]):
    if p.area < 1500 or sena.buffer(2).contains(p):
        continue
    m = np.array(raster([p], GW, GH)) > 0
    if not m.any():
        continue
    lv = float(np.percentile(H[distance_transform_edt(~m) < 3], 25)) - .5
    H = np.where(m, lv - 1.6, H)
    lagos.append((p, lv))

def plano(cx, cz, r, borda, nivel=None):
    global H
    d = np.hypot(gx - cx, gz - cz)
    n = nivel if nivel is not None else float(np.median(H[d < r * .5]))
    k = np.clip((d - r) / borda, 0, 1); k = k * k * (3 - 2 * k)
    H = n * (1 - k) + H * k
    return n
niveis = dict(aero=plano(*AERO, 78, 70), bagatelle=plano(*BAGATELLE, 300, 120), torre=plano(0, 0, 110, 60))
print('níveis', niveis, 'relevo', H.min(), H.max())
# fosso por fora e terrapleno por dentro
fd = distance_transform_edt(~(np.array(raster([FORTE.buffer(9)], GW, GH)) > 0)) * (X1 - X0) / GW
lado = np.array(raster([Polygon([*FORTE.coords, (4400, 3200), (4400, -4200)])], GW, GH)) > 0
H = np.where(lado, H + 5.2 * np.exp(-((fd - 8) / 15) ** 2), H - 4.2 * np.exp(-((fd - 6) / 15) ** 2))
q = np.clip((H - 15) * 256, 0, 65535).astype(int)
Image.fromarray(np.stack([q >> 8, q & 255, np.zeros_like(q)], -1).astype('u1')).save(out / 'relevo.png', optimize=True)

def ground(x, z):
    a = (np.asarray(x) - X0) / (X1 - X0) * (GW - 1); b = (np.asarray(z) - Z0) / (Z1 - Z0) * (GH - 1)
    a = np.clip(a, 0, GW - 1.001); b = np.clip(b, 0, GH - 1.001)
    i, j = a.astype(int), b.astype(int); fa, fb = a - i, b - j
    return (H[j, i] * (1 - fa) + H[j, i + 1] * fa) * (1 - fb) + (H[j + 1, i] * (1 - fa) + H[j + 1, i + 1] * fa) * fb

# ---- ruas
ruas, pontes, caminhos = [], [], []
for f in load('troncon_de_route'):
    p = f['properties']
    n = p['nature']
    if n in ('Type autoroutier', 'Bretelle', 'Escalier') or (p['position_par_rapport_au_sol'] or '0').startswith('-') or p.get('etat_de_l_objet') != 'En service':
        continue
    nome = (p.get('nom_collaboratif_gauche') or p.get('nom_voie_ban_gauche') or '').upper()
    if 'PERIPH' in nome or 'VOIE GEORGES' in nome:
        continue
    w = p['largeur_de_chaussee'] or (3 if n in ('Sentier', 'Chemin', 'Route empierrée') else 6)
    ls = LineString(xz(np.array(f['geometry']['coordinates'])[:, :2]))
    if ls.length < 4 or not ls.intersects(box(X0, Z0, X1, Z1)):
        continue
    imp = int(p['importance'] or 6)
    if n in ('Sentier', 'Chemin', 'Route empierrée'):
        caminhos.append((ls, max(2.4, w)))
        continue
    (ruas).append((ls, w * (1.0 if n != 'Route à 2 chaussées' else .9) + 1, imp, nome))
    if ls.intersects(sena.buffer(-6)) and imp <= 4 and w >= 5:
        pontes.append((ls, w, nome))
print('ruas', len(ruas), 'pontes brutas', len(pontes))

# pontes: junta trechos vizinhos e mede o eixo de margem a margem
grupos = []
for ls, w, nome in pontes:
    seg = ls.intersection(sena.buffer(8))
    if seg.length < 25:
        continue
    b = ls.buffer(9)
    hit = [g for g in grupos if g[0].intersects(b)]
    m = [b, [(ls, w)]]
    for g in hit:
        m = [m[0].union(g[0]), m[1] + g[1]]; grupos.remove(g)
    grupos.append(m)
PONTES = []
for b, ls in grupos:
    r = b.minimum_rotated_rectangle
    c = np.array(r.exterior.coords)[:4]
    e = [np.linalg.norm(c[(k + 1) % 4] - c[k]) for k in range(4)]
    k = int(np.argmax(e))
    a = (c[k] + c[(k + 3) % 4]) / 2; d = (c[(k + 1) % 4] + c[(k + 2) % 4]) / 2
    t = LineString([a, d]).intersection(sena.buffer(6))
    if t.is_empty or t.length < 40:
        continue
    t = max(getattr(t, 'geoms', [t]), key=lambda s: s.length)
    p0, p1 = np.array(t.coords[0]), np.array(t.coords[-1])
    larg = float(np.clip(e[(k + 1) % 4] - 12, 9, 34))
    if e[k] > 60:
        PONTES.append((*p0, *p1, larg))
PONTES = [p for p in PONTES if math.hypot(p[2] - p[0], p[3] - p[1]) < 420]
print('pontes', [(round(p[0]), round(p[1]), round(math.hypot(p[2] - p[0], p[3] - p[1])), round(p[4])) for p in PONTES])

# ---- vegetação
bois = [p for f in load('zone_de_vegetation') if f['properties']['nature'] != 'Haie' for p in polys(f['geometry']) if p.area > 60]
bois = unary_union([p.buffer(.5) for p in bois]).difference(unary_union([vazio, agua.buffer(3)]))
pt = STRtree([r[0] for r in ruas])

def sdf(mask, reach):
    s = (X1 - X0) / NW
    d = (distance_transform_edt(~mask) - distance_transform_edt(mask)) * s
    return np.clip(127.5 + d / reach * 127.5, 0, 255)

S2 = 2
def big(geoms):
    return np.array(raster(geoms, NW * S2, NH * S2)) > 0
def down(m, reach):
    s = (X1 - X0) / (NW * S2)
    d = (distance_transform_edt(~m) - distance_transform_edt(m)) * s
    d = d.reshape(NH, S2, NW, S2).mean((1, 3))
    return np.clip(127.5 - d / reach * 127.5, 0, 255).astype('u1')   # >127 = dentro
rua_g = [ls.buffer(w / 2, cap_style='round') for ls, w, _, _ in ruas]
cam_g = [ls.buffer(w / 2) for ls, w in caminhos]
R = down(big([agua]), 16)
B = down(big(rua_g), 8)
A = down(big(cam_g), 5)
mb = big([bois])
G = gaussian_filter(mb.astype(float), 1.5).reshape(NH, S2, NW, S2).mean((1, 3))
# chão da cidade: calçada perto de prédio, terra e relva longe deles
mp = big(geos)
d = distance_transform_edt(~mp) * (X1 - X0) / (NW * S2)
urb = np.clip(1 - (d - 14) / 26, 0, 1).reshape(NH, S2, NW, S2).mean((1, 3))
G2 = np.where(urb > .02, urb * .5, 0) + np.where(G > .05, .5 + G * .5, 0) * (urb <= .5)
Image.fromarray(np.stack([R, (np.clip(G2, 0, 1) * 255).astype('u1'), B, 255 - A // 1], -1)[..., :3].astype('u1')).save(out / 'uso.webp', quality=92, method=6)
Image.fromarray(A).save(out / 'caminhos.webp', quality=88, method=6)

# ---- árvores: [x, z, copa em m, espécie]  0 plátano 1 carvalho 2 castanheiro 3 choupo
arv = []
def jit(g, passo):
    x0, z0, x1, z1 = g.bounds
    xs, zs = np.meshgrid(np.arange(x0, x1, passo), np.arange(z0, z1, passo * .87))
    xs = xs + (np.arange(xs.shape[0])[:, None] % 2) * passo / 2 + rnd.uniform(-.33, .33, xs.shape) * passo
    zs = zs + rnd.uniform(-.33, .33, zs.shape) * passo
    p = np.stack([xs.ravel(), zs.ravel()], 1)
    return p[shapely.contains_xy(g, p[:, 0], p[:, 1])]
mata = bois.difference(unary_union([ls.buffer(w / 2 + 1.5) for ls, w, *_ in ruas if ls.length > 0]))
# campos abertos do Bois que o mapa atual cobre de árvores demais: pistas de Longchamp e Auteuil
mata = mata.difference(unary_union([Point(-4470, 60).buffer(60), Point(-2760, 1170).buffer(60)]))
for g in getattr(mata, 'geoms', [mata]):
    if g.area < 40:
        continue
    fora = g.centroid.x < -3050 and g.area > 4000
    for x, z in jit(g, 9.2 if fora else 9.0):
        r = rnd.random()
        arv.append((x, z, 7.5 + rnd.random() * 5, 1 if r < .55 else 2 if r < .78 else 0 if r < .94 else 3))
nb = len(arv)
for ls, w, imp, nome in ruas:
    larga = w >= 13 or (imp <= 3 and w >= 10) or 'AVENUE' in nome or 'BOULEVARD' in nome or nome.startswith(('AV ', 'BD ', 'QU', 'CRS'))
    if not larga or ls.length < 24 or ls.intersects(sena):
        continue
    for lado in (-1, 1):
        try:
            o = ls.offset_curve(lado * (w / 2 + 3.2))
        except Exception:
            continue
        for o1 in getattr(o, 'geoms', [o]):
            for t in np.arange(5, o1.length - 4, 8.6):
                p = o1.interpolate(t)
                arv.append((p.x, p.y, 5.6 + rnd.random() * 2.4, 0 if rnd.random() < .72 else 2))
arv = np.array(arv)
ptsg = shapely.points(arv[:, 0], arv[:, 1])
ruim = np.zeros(len(arv), bool)
ruim[np.unique(tree.query(ptsg, predicate='dwithin', distance=2.2)[0])] = True
t2 = STRtree(rua_g)
ruim[np.unique(t2.query(ptsg, predicate='within')[0])] = True
ruim |= shapely.contains_xy(agua.buffer(2), arv[:, 0], arv[:, 1]) | shapely.contains_xy(vazio, arv[:, 0], arv[:, 1])
ruim |= (arv[:, 0] < X0) | (arv[:, 0] >= X1) | (arv[:, 1] < Z0) | (arv[:, 1] >= Z1)
arv = arv[~ruim]
# avenidas paralelas geram fileiras quase coincidentes
key = np.unique(np.round(arv[:, :2] / 4.2).astype(int), axis=0, return_index=True)[1]
arv = arv[np.sort(key)]
print('árvores', len(arv))

# ---- blocos de prédios: paredes escondidas, empenas e telhado
def inset(P, d):
    n = len(P)
    e = np.roll(P, -1, 0) - P
    L = np.linalg.norm(e, axis=1); e = e / L[:, None]
    nr = np.stack([-e[:, 1], e[:, 0]], 1)
    a, b = nr, np.roll(nr, 1, 0)
    k = 1 + (a * b).sum(1)
    if (k < .25).any():
        return None
    Q = P + (a + b) / k[:, None] * d
    q = Polygon(Q)
    if not q.is_valid or q.area < 8 or not Polygon(P).buffer(.05).contains(q):
        return None
    return Q

chunks = {}
stats = dict(mansarda=0, plano=0, aba=0, escondidas=0, empena=0, faces=0)
for bi, (g, h, tipo) in enumerate(raw):
    g = shapely.geometry.polygon.orient(g, 1.0)
    P = np.array(g.exterior.coords)[:-1]
    if len(P) > 60:
        g = shapely.geometry.polygon.orient(g.simplify(2), 1.0); P = np.array(g.exterior.coords)[:-1]
        if len(P) > 120: continue
    c = g.centroid
    e = np.roll(P, -1, 0) - P; L = np.linalg.norm(e, axis=1)
    mid = P + e / 2
    out_n = np.stack([e[:, 1], -e[:, 0]], 1) / np.maximum(L, 1e-6)[:, None]
    flag = np.zeros(len(P), int)
    q = shapely.points(mid + out_n * .7)
    a, b = tree.query(q, predicate='within')
    for i, k in zip(a, b):
        if k != bi:
            flag[i] = max(flag[i], 1 if raw[k][1] >= h - .8 else 2)
    ins = inset(P, 1.7) if tipo else None
    if tipo == 2:
        roof = 2
    elif tipo == 1 and ins is not None and g.area < 1400:
        roof = 1
    elif tipo == 0 and len(P) <= 8:
        roof = 2
    else:
        roof = 0
    if roof == 2 and inset(P, 1.0) is None:
        roof = 0
    stats[('plano', 'mansarda', 'aba')[roof]] += 1
    stats['escondidas'] += int((flag == 1).sum()); stats['empena'] += int((flag == 2).sum()); stats['faces'] += len(P)
    base = float(ground(P[:, 0], P[:, 1]).min())
    ck = (int((c.x - X0) // CHUNK), int((c.y - Z0) // CHUNK))
    chunks.setdefault(ck, [[], [], []])[0].append((base, h, roof | tipo << 2, P, flag))
print(stats)

# quadras para longe
for ck, v in list(chunks.items()):
    gs = [Polygon(b[3]).buffer(.9, join_style='mitre') for b in v[0]]
    hs = np.array([b[1] for b in v[0]])
    for alto in (0, 1):
        sel = [g for g, h in zip(gs, hs) if (h >= 14) == bool(alto)]
        if not sel:
            continue
        m = unary_union(sel).buffer(-.6, join_style='mitre').simplify(2.2)
        hm = float(np.mean([h for h in hs if (h >= 14) == bool(alto)])) + (2.6 if alto else 1.5)
        for g in getattr(m, 'geoms', [m]):
            if g.geom_type != 'Polygon' or g.area < 60: continue
            g = shapely.geometry.polygon.orient(Polygon(g.exterior), 1.0)
            P = np.array(g.exterior.coords)[:-1]
            if len(P) > 250: continue
            v[1].append((float(ground(P[:, 0], P[:, 1]).min()), hm, 0, P, np.zeros(len(P), int)))
for x, z, s_, k in arv:
    ck = (int((x - X0) // CHUNK), int((z - Z0) // CHUNK))
    chunks.setdefault(ck, [[], [], []])[2].append((x, z, s_, k))

buf = bytearray()
head = dict(x0=X0, x1=X1, z0=Z0, z1=Z1, chunk=CHUNK, hmin=15, sena=NIVEL_SENA, niveis={k: round(v, 2) for k, v in niveis.items()},
            aero=AERO, bagatelle=BAGATELLE, pontes=[[round(v, 1) for v in p] for p in PONTES], chunks=[])
def put(lst, ox, oz):
    o = len(buf)
    for base, h, st, P, flag in lst:
        buf.extend(struct.pack('<HBBBB', int(round((base - 15) * 100)), min(255, int(round(h * 7))), st, len(P), 0))
        for (x, z), fl in zip(P, flag):
            a = int(round((x - ox) * 16)); b = int(round((z - oz) * 16))
            buf.extend(struct.pack('<hh', a & ~1 | (fl & 1), b & ~1 | (fl >> 1)))
    return o, len(lst)
for (cx, cz), v in sorted(chunks.items()):
    ox, oz = X0 + (cx + .5) * CHUNK, Z0 + (cz + .5) * CHUNK
    a = put(v[0], ox, oz); b = put(v[1], ox, oz)
    o = len(buf)
    for x, z, s_, k in v[2]:
        buf.extend(struct.pack('<hhBB', int(round((x - ox) * 100)), int(round((z - oz) * 100)), int(s_ * 16), int(k)))
    head['chunks'].append([cx, cz, *a, *b, o, len(v[2])])
# lagos: contorno e nível
head['lagos'] = [[round(l, 2), [round(float(c), 1) for pt_ in p.exterior.simplify(1.5).coords for c in pt_]] for p, l in lagos]
sp = [g for g in getattr(sena.simplify(1.2), 'geoms', [sena.simplify(1.2)])]
head['rio'] = [[[round(float(c), 1) for pt_ in r.coords for c in pt_] for r in (g.exterior, *g.interiors)] for g in sp]
corte = FORTE.difference(unary_union([ls.buffer(w / 2 + 5, cap_style='flat') for ls, w, imp, _ in ruas if w >= 9]))
head['forte'] = [[round(float(c), 1) for pt_ in g.coords for c in pt_] for g in getattr(corte, 'geoms', [corte]) if g.length > 8]
js = json.dumps(head, separators=(',', ':')).encode()
js += b' ' * (-len(js) % 4)
raw_ = struct.pack('<I', len(js)) + js + bytes(buf)
(out / 'paris.bin.gz').write_bytes(gzip.compress(raw_, 9, mtime=0))
for f in ('relevo.png', 'uso.webp', 'caminhos.webp', 'paris.bin.gz'):
    print(f, (out / f).stat().st_size // 1024, 'KB')
