"""
Estátuas da orla: malhas humanas detalhadas (Rocketbox, MIT) postas em pose e completadas com
peças esculpidas (capuz, chapéu, sobretudo, prancha), para serem fundidas em bronze ou pedra.

    python3 -I estatuas.py <pasta rocketbox> <pasta de saída> [id …]

    A[b]   rotação de cada osso b a partir da pose de ligação do avatar
    p[b]   = p[pai] + A[pai]·(J[b] − J[pai])
    x'     = Σ w_b · (p[b] + A[b]·(x − J[b]))        malha posada (os 80 ossos, dedos inclusive)

A pose parte de um quadro de captura (mãos e apoio naturais) e recebe os gestos da foto do
monumento: `aim` aponta um segmento para uma direção; `reach` resolve ombro e cotovelo pela lei dos
cossenos para a mão chegar a um ponto. Corpo e cabeça podem vir de avatares diferentes: o encontro é
a articulação do pescoço, dentro da gola.

Textura: o mapa de normais original (rosto, cabelo, dobras) mais um mapa de pátina, que é a luminância
da foto ÷ média local (vincos escuros, saliências polidas). A cor vem do material, no site. As peças
esculpidas usam a região de cabelo do atlas, preenchida com relevo de fundição.
"""
import glob
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import atlas  # noqa: E402
import gnt  # noqa: E402
import malha  # noqa: E402
import movimento  # noqa: E402
import repoe  # noqa: E402
import rocket  # noqa: E402

unit = repoe.unit
ROOT = ''
V = lambda *a: np.array(a, dtype=np.float64)


def find(name):
    return glob.glob(f'{ROOT}/Assets/Avatars/*/{name}')[0]


def about(axis, deg):
    a = unit(V(*axis))
    t = np.radians(deg)
    K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]])
    return np.eye(3) + np.sin(t) * K + (1 - np.cos(t)) * K @ K


class Body:
    """Avatar com esqueleto posável."""

    def __init__(self, name, take=None, at=0.0):
        self.name = name
        self.m = rocket.load([f for f in glob.glob(find(name) + '/Export/*.fbx') if 'facial' not in f][0])
        self.bones = [b.split(' ', 1)[-1] for b in self.m['bones']]
        self.i = {b: k for k, b in enumerate(self.bones)}
        self.par = self.m['parent']
        self.J = self.m['J']
        n = len(self.bones)
        self.A = np.tile(np.eye(3), (n, 1, 1))
        self.root = self.J[self.i['Pelvis']].copy()
        self.drop = ()
        if take:
            _, G, _ = movimento.capture(take, 0.25, None)
            for b in self.order():
                name_ = self.bones[b]
                L = self.m['link'][b][:3, :3]
                L = L / np.cbrt(np.linalg.det(L))
                if name_ in G:
                    k = min(len(G[name_]) - 1, int(at * 4))
                    self.A[b] = G[name_][k] @ L.T
                elif self.par[b] >= 0:
                    self.A[b] = self.A[self.par[b]]
            f = self.A[self.i['Pelvis']][:, 2]
            self.turn('Pelvis', (0, 1, 0), -np.degrees(np.arctan2(f[0], f[2])))

    def order(self):
        done, out = set(), []
        while len(out) < len(self.bones):
            for b in range(len(self.bones)):
                if b not in done and (self.par[b] < 0 or self.par[b] in done):
                    done.add(b)
                    out.append(b)
        return out

    def sub(self, b):
        ids = {self.i[b]}
        for k in self.order():
            if self.par[k] in ids:
                ids.add(k)
        return list(ids)

    def pos(self):
        p = np.zeros_like(self.J)
        for b in self.order():
            q = self.par[b]
            p[b] = self.root if q < 0 else p[q] + self.A[q] @ (self.J[b] - self.J[q])
        return p

    def at(self, b):
        return self.pos()[self.i[b]]

    def turn(self, b, axis, deg):
        R = about(axis, deg)
        for k in self.sub(b):
            self.A[k] = R @ self.A[k]
        return self

    CHILD = {'UpperArm': 'Forearm', 'Forearm': 'Hand', 'Hand': 'Finger2', 'Thigh': 'Calf', 'Calf': 'Foot', 'Foot': 'Toe0'}

    def dir(self, b):
        side, kind = b.split(' ')
        return self.at(f'{side} {self.CHILD[kind]}') - self.at(b)

    def aim(self, b, d):
        R = repoe.arc(self.dir(b), V(*d))
        for k in self.sub(b):
            self.A[k] = R @ self.A[k]
        return self

    def twist(self, b, deg):
        return self.turn(b, self.dir(b), deg)

    def reach(self, side, target, pole, chain=('UpperArm', 'Forearm', 'Hand')):
        a, f, h = (f'{side} {k}' for k in chain)
        s = self.at(a)
        l0, l1 = np.linalg.norm(self.dir(a)), np.linalg.norm(self.dir(f))
        to = V(*target) - s
        d = min(np.linalg.norm(to), (l0 + l1) * 0.999)
        n = unit(to)
        x = (l0 * l0 - l1 * l1 + d * d) / (2 * d)
        up = V(*pole)
        up = unit(up - n * (up @ n))
        elbow = s + n * x + up * np.sqrt(max(0, l0 * l0 - x * x))
        self.aim(a, elbow - s)
        self.aim(f, s + n * d - elbow)
        return self

    def ground(self):
        X = self.skin()
        self.root[1] -= X[:, 1].min()
        return self

    def skin(self):
        p = self.pos()
        out = np.zeros_like(self.m['P'])
        for b in range(len(self.bones)):
            w = self.m['W'][:, b]
            s = w > 0
            out[s] += w[s, None] * (p[b] + (self.m['P'][s] - self.J[b]) @ self.A[b].T)
        return out

    def kinds(self):
        return {i: ('body' if 'body' in t['name'].lower() else 'head' if 'head' in t['name'].lower() else 'opacity') for i, t in enumerate(self.m['mats'])}

    def part(self, wanted, X=None):
        kinds = self.kinds()
        keep = np.array([kinds[i] in wanted for i in self.m['tmat']])
        if 'head' not in wanted:
            w = self.m['W'][:, self.i['Head']] > 0.5
            keep &= ~w[self.m['cp'][self.m['tri']]].any(1)
        for bone in self.drop:
            keep &= ~(self.m['W'][:, self.i[bone]] > 0.4)[self.m['cp'][self.m['tri']]].any(1)
        X = self.skin() if X is None else X
        return malha.build(self.m, X, np.eye(2)[np.zeros(len(X), int)], {i: atlas.uv_xform(k) for i, k in kinds.items()}, keep=keep)


# ---------- peças esculpidas: devolvem (pontos, triângulos) ----------
def grid(f, nu, nv, closed=True):
    """Superfície f(u, v) → xyz, u em volta (0–1), v ao longo (0–1)."""
    U = np.arange(nu + (0 if closed else 1)) / nu
    P = np.array([[f(u, v) for u in U] for v in np.linspace(0, 1, nv + 1)])
    w = P.shape[1]
    idx = []
    for j in range(nv):
        for i in range(nu if closed else nu):
            a, b = j * w + i, j * w + (i + 1) % w
            idx += [(a, b, a + w), (b, b + w, a + w)]
    return P.reshape(-1, 3), np.array(idx)


def tube(path, r, sides=10, closed=False):
    path = np.array(path, dtype=np.float64)
    n = len(path)
    rr = np.broadcast_to(np.asarray(r, dtype=np.float64), (n,))
    T = np.gradient(path, axis=0) if not closed else np.roll(path, -1, 0) - np.roll(path, 1, 0)
    P, idx = [], []
    up = V(0.31, 0.9, 0.3)
    for k in range(n):
        t = unit(T[k])
        a = unit(np.cross(t, up))
        b = np.cross(t, a)
        for s in range(sides):
            c = 2 * np.pi * s / sides
            P.append(path[k] + rr[k] * (a * np.cos(c) + b * np.sin(c)))
    for k in range(n if closed else n - 1):
        for s in range(sides):
            i, j = k * sides + s, k * sides + (s + 1) % sides
            i2, j2 = ((k + 1) % n) * sides + s, ((k + 1) % n) * sides + (s + 1) % sides
            idx += [(i, j, i2), (j, j2, i2)]
    if not closed:
        for k, flip in ((0, 1), (n - 1, 0)):
            c = len(P)
            P.append(path[k])
            for s in range(sides):
                i, j = k * sides + s, k * sides + (s + 1) % sides
                idx.append((c, j, i) if flip else (c, i, j))
    return np.array(P), np.array(idx)


def lathe(profile, c=(0, 0, 0), sx=1, sz=1, n=28, wobble=0):
    pr = np.array(profile, dtype=np.float64)

    def f(u, v):
        k = v * (len(pr) - 1)
        i = min(int(k), len(pr) - 2)
        r, y = pr[i] + (pr[i + 1] - pr[i]) * (k - i)
        a = 2 * np.pi * u
        r *= 1 + wobble * np.sin(a * 3 + y * 9)
        return V(c[0] + r * np.cos(a) * sx, c[1] + y, c[2] - r * np.sin(a) * sz)
    return grid(f, n, (len(pr) - 1) * 2)


def ellipsoid(c, r, n=16):
    return grid(
        lambda u, v: V(c[0] + r[0] * np.sin(np.pi * v) * np.cos(2 * np.pi * u), c[1] - r[1] * np.cos(np.pi * v), c[2] - r[2] * np.sin(np.pi * v) * np.sin(2 * np.pi * u)), n * 2, n)


def skirt(waist, hem, top, bottom, folds=13, depth=0.085, c=(0, 0), seed=0.0, n=112):
    """Saia ou capa: elipse que abre da cintura à barra, com pregas que nascem finas e engrossam."""
    def f(u, v):
        a = 2 * np.pi * u
        e = v ** 0.85
        rx, rz = top[0] + (bottom[0] - top[0]) * e, top[1] + (bottom[1] - top[1]) * e
        w = np.sin(a * folds + seed + 0.5 * np.sin(a * 3 + seed)) + 0.45 * np.sin(a * (folds * 2 + 1) + seed * 2 + v * 2)
        k = 1 + depth * w * min(1, v * 1.8) * (0.8 + 0.2 * np.sin(a * 2))
        y = waist + (hem - waist) * v + 0.012 * np.sin(a * folds + 1) * v
        return V(c[0] + rx * k * np.cos(a), y, c[1] - rz * k * np.sin(a))
    return grid(f, n, 26)


def surfboard(L, w, t, base, tilt):
    """Pranchão: planta de elipse alongada, seção biconvexa; em pé, `base` é a rabeta."""
    def f(u, v):
        s = v
        half = w / 2 * (np.sin(np.pi * np.clip(0.035 + 0.965 * s, 0, 1)) ** 0.26) * (1 - 0.10 * s)
        a = 2 * np.pi * u
        return V(half * np.cos(a), s * L, -t / 2 * np.sign(np.sin(a)) * abs(np.sin(a)) ** 0.7 * min(1, 12 * half) + 0.10 * (s - 0.45) ** 2)
    P, I = grid(f, 24, 30)
    return P @ tilt.T + base, I


def solid(P, I):
    """Normais suaves e UV na região livre do atlas."""
    fn = np.cross(P[I[:, 1]] - P[I[:, 0]], P[I[:, 2]] - P[I[:, 0]])
    N = np.zeros_like(P)
    for k in range(3):
        np.add.at(N, I[:, k], fn)
    N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
    tri = lambda x: np.abs((x % 2) - 1)
    side = np.abs(N[:, 0]) > np.abs(N[:, 2])
    uv = np.stack([0.64 + 0.34 * tri(np.where(side, P[:, 2], P[:, 0]) * 1.9 + 0.37), 0.02 + 0.39 * tri(P[:, 1] * 1.65)], 1)
    return {'pos': P, 'nor': N, 'uv': uv, 'idx': I, 'w': np.eye(2)[np.zeros(len(P), int)]}


def join(parts):
    out = {k: [] for k in ('pos', 'nor', 'uv', 'w', 'idx')}
    n = 0
    for p in parts:
        for k in ('pos', 'nor', 'uv', 'w'):
            out[k].append(p[k])
        out['idx'].append(p['idx'] + n)
        n += len(p['pos'])
    return {k: np.concatenate(v) for k, v in out.items()}


# ---------- textura ----------
def region(body, box):
    """Máscara do atlas com os triângulos do corpo cujo centro (em ligação) cai na caixa."""
    m, kinds = body.m, body.kinds()
    im = Image.new('L', (atlas.MASTER, atlas.MASTER), 0)
    d = ImageDraw.Draw(im)
    lo, hi = np.array(box[0]), np.array(box[1])
    C = m['P'][m['cp'][m['tri']]].mean(1)
    for t in np.nonzero(((C > lo) & (C < hi)).all(1))[0]:
        k = kinds[m['tmat'][t]]
        if k == 'body':
            ox, oy, sx, sy = atlas.uv_xform(k)
            uv = m['UV'][m['uvi'][m['tri'][t]]] * [sx, sy] + [ox, oy]
            d.polygon([(u * atlas.MASTER, (1 - v) * atlas.MASTER) for u, v in uv], fill=255)
    return im.filter(ImageFilter.MaxFilter(7)).filter(ImageFilter.GaussianBlur(5))


def textures(body, head, out, name, size, plain=None):
    paths = {'color': {}, 'normal': {}}
    for who, kind in ((body, 'body'), (head, 'head')):
        for i, k in who.kinds().items():
            if k == kind:
                t = who.m['mats'][i]['tex']
                for slot, key in (('color', 'DiffuseColor'), ('normal', 'NormalMap')):
                    f = t.get(key) or t['DiffuseColor'].replace('_color', '_normal')
                    hit = [g for g in glob.glob(find(who.name) + '/Textures/*') if os.path.basename(g).lower() == f.lower()]
                    if hit:
                        paths[slot][kind] = hit[0]
    rng = np.random.default_rng(7)
    x0, y0, x1, y1 = atlas.rect_px('opacity')
    h = rng.normal(size=(y1 - y0, x1 - x0))
    im = Image.fromarray(((h * 40) + 128).clip(0, 255).astype(np.uint8))
    h = np.asarray(im.filter(ImageFilter.GaussianBlur(3)), dtype=np.float64) + 2.5 * np.asarray(im.filter(ImageFilter.GaussianBlur(14)), dtype=np.float64)
    gy, gx = np.gradient(h)
    nm = np.stack([-gx * 0.03, gy * 0.03, np.ones_like(h)], -1)
    nm /= np.linalg.norm(nm, axis=-1, keepdims=True)
    N = np.asarray(atlas.normal(paths['normal'])).copy()
    N[y0:y1, x0:x1] = ((nm + 1) * 127.5).astype(np.uint8)
    if plain:
        M = np.asarray(region(body, plain), dtype=np.float64)[..., None] / 255
        soft = np.asarray(Image.fromarray(N).filter(ImageFilter.GaussianBlur(26)), dtype=np.float64)
        N = (N * (1 - M) + soft * M).astype(np.uint8)
    atlas.reduce(Image.fromarray(N), size, renorm=True).save(f'{out}/{name}-n.webp', 'WEBP', quality=84, method=6)
    C = atlas.color(paths['color'], False).convert('L').resize((1024, 1024), Image.LANCZOS)
    c = np.asarray(C, dtype=np.float64) / 255
    near = np.asarray(C.filter(ImageFilter.GaussianBlur(9)), dtype=np.float64) / 255
    k = np.clip(0.80 * ((c + 0.09) / (near + 0.09)) ** 0.8, 0.28, 1)
    k[int(y0 / 2):int(y1 / 2), int(x0 / 2):int(x1 / 2)] = 0.80 + 0.035 * ((h - h.mean()) / h.std())[::2, ::2][:int(y1 / 2) - int(y0 / 2), :int(x1 / 2) - int(x0 / 2)].clip(-1.5, 1.5)
    if plain:
        k = k * (1 - M[::2, ::2, 0]) + 0.8 * M[::2, ::2, 0]
    Image.fromarray((k.clip(0, 1) * 255).astype(np.uint8)).resize((size // 2, size // 2), Image.LANCZOS).save(f'{out}/{name}-p.webp', 'WEBP', quality=78, method=6)


IDLE = lambda s, n='idle_neutral_01': f'{ROOT}/Assets/Animations/all_animations_max_motextr_static/{s}_{n}.max.fbx'


def dress(body, head):
    """Corpo de um avatar com a cabeça de outro, alinhada pela articulação do pescoço."""
    parts = [body.part(('body',))]
    h = head
    k = h.i['Neck']
    shift = body.at('Neck') - h.at('Neck')
    X = h.skin() + shift
    parts.append(h.part(('head',), X))
    return parts


def clone_pose(src, dst):
    for b, k in dst.i.items():
        if b in src.i:
            dst.A[k] = src.A[src.i[b]]


def person(body, head, sex='m', take='idle_neutral_01', at=0.0):
    b = Body(body, IDLE(sex, take), at)
    h = Body(head) if head != body else b
    return b, h


def assemble(b, h, extras=(), cut=None):
    b.ground()
    if h is not b:
        clone_pose(b, h)
    parts = dress(b, h) if h is not b else [b.part(('body', 'head'))]
    parts += [solid(*e) for e in extras]
    q = join(parts)
    return q


# ---------- cada monumento ----------
def santo_antonio():
    b, h = person('Male_Adult_21', 'Business_Male_01')
    b.turn('Neck', (1, 0, 0), 14).turn('Head', (1, 0, 0), 10)
    b.reach('R', b.at('R UpperArm') + V(-0.16, -0.30, 0.36), (-0.6, -1, -0.2)).aim('R Hand', (-0.25, -0.35, 1))
    b.reach('L', b.at('L UpperArm') + V(0.10, -0.52, 0.10), (0.5, 0, -1)).aim('L Hand', (0, -1, 0.15))
    b.ground()
    nk, sp = b.at('Neck'), b.at('Spine')
    A = np.linspace(0, 2 * np.pi, 48, endpoint=False)
    # capuz caído: dobra dupla apoiada nos ombros, mais cheia atrás, e a ponta pousada nas costas
    ex = [tube([nk + V(0.150 * np.sin(a), -0.050 - 0.040 * np.cos(a) + 0.022 * np.sin(a) ** 2, 0.005 + 0.118 * np.cos(a)) for a in A],
               [0.021 + 0.022 * (1 - np.cos(a)) / 2 + 0.003 * np.sin(5 * a) for a in A], 14, True),
          tube([nk + V(0.118 * np.sin(a), -0.018 - 0.050 * np.cos(a) + 0.016 * np.sin(a) ** 2, -0.002 + 0.098 * np.cos(a)) for a in A],
               [0.014 + 0.020 * (1 - np.cos(a)) / 2 for a in A], 12, True),
          grid(lambda u, v: nk + V(0.165 * np.sin(2 * np.pi * u) * (1 - 0.8 * v), -0.03 - 0.26 * v, -0.135 - 0.035 * np.sin(np.pi * v) + 0.04 * np.cos(2 * np.pi * u) * (1 - v)), 36, 12)]
    # murça: acompanha os ombros, com a barra ondulada
    ex.append(grid(lambda u, v: nk + V((0.13 + 0.10 * v) * np.sin(2 * np.pi * u), -0.055 - 0.20 * v + 0.12 * np.sin(2 * np.pi * u) ** 2 * v, 0.0 + (0.105 + 0.052 * v + 0.004 * np.sin(18 * np.pi * u) * v) * np.cos(2 * np.pi * u)), 72, 10))
    # cordão com três nós
    belt = lambda y: [V(0.180 * np.sin(a), sp[1] + y + 0.006 * np.sin(2 * a), sp[2] + 0.015 + 0.139 * np.cos(a)) for a in A]
    ex += [tube(belt(0.02), 0.011, 8, True), tube(belt(0.040), 0.011, 8, True)]
    for x, L in ((0.045, 0.62), (0.075, 0.50)):
        P = [V(x + 0.010 * np.sin(t * 5), sp[1] + 0.02 - L * t, sp[2] + 0.158 + 0.075 * t) for t in np.linspace(0, 1, 14)]
        ex.append(tube(P, 0.009, 8))
        ex += [ellipsoid(P[k], (0.017, 0.022, 0.017), 8) for k in (5, 8, 11, 13)]
    return assemble(b, h, ex)


def saturnino():
    b, h = person('Medical_Male_03', 'Business_Male_07')
    b.turn('Neck', (0, 1, 0), -14)
    c = b.at('Pelvis')
    b.reach('R', c + V(-0.055, 0.0, 0.27), (-1, -0.35, -0.5)).reach('L', c + V(0.055, 0.035, 0.30), (1, -0.35, -0.5))
    b.aim('R Hand', (0.75, -0.45, 0.35)).aim('L Hand', (-0.75, -0.40, 0.45))
    b.ground()
    c = b.at('Pelvis')
    ex = []
    # a planta desenrolada das mãos ao chão
    top = c + V(0, -0.02, 0.33)

    def sheet(u, v):
        a = 2 * np.pi * u
        half, th = 0.17 + 0.05 * v, 0.012
        x, z = half * np.cos(a), -th * np.sin(a)
        bow = 0.07 * (1 - (x / half) ** 2) + 0.02 * np.sin(7 * x + 3 * v)
        return V(top[0] + x, top[1] * (1 - v), top[2] + z + bow - 0.02 + 0.10 * v ** 3)
    ex.append(grid(sheet, 44, 24))
    ex.append(tube([top + V(x, 0.01, 0.035) for x in np.linspace(-0.2, 0.2, 8)], 0.028, 12))
    return assemble(b, h, ex)


def pioneiro():
    b, _ = person('Sports_Male_01', 'Sports_Male_01')
    h = b
    b.turn('Neck', (0, 1, 0), -10)
    s = b.at('Spine1')
    b.reach('L', s + V(-0.17, -0.02, 0.24), (1, -0.6, -0.2)).aim('L Hand', (-1, 0.1, 0.25))
    b.reach('R', s + V(-0.36, 0.16, 0.06), (-0.5, -1, -0.5)).aim('R Hand', (-0.4, 0.55, 0.7))
    b.ground()
    board = surfboard(3.5, 0.60, 0.075, V(-0.40, 0.0, 0.17), about((0, 0, 1), 1.5) @ about((1, 0, 0), -1.5))
    return assemble(b, h, [board])


def surfista():
    b, _ = person('Sports_Male_01', 'Sports_Male_01')
    b.turn('Pelvis', (0, 1, 0), 58)
    b.root[1] -= 0.36
    b.turn('Spine', (0, 0, 1), -14).turn('Spine', (1, 0, 0), 16).turn('Neck', (0, 1, 0), 28)
    f = V(0.0, 0.10, 0.0)
    b.reach('L', f + V(0.52, 0.0, 0.05), (0.7, 0.3, 0.9), ('Thigh', 'Calf', 'Foot')).reach('R', f + V(-0.50, 0.0, -0.05), (-0.2, 0.3, 1), ('Thigh', 'Calf', 'Foot'))
    b.aim('L Foot', (0.45, -0.18, 1)).aim('R Foot', (0.05, -0.18, 1))
    b.reach('L', b.at('L UpperArm') + V(0.52, 0.02, 0.14), (0, -1, 0)).reach('R', b.at('R UpperArm') + V(-0.46, 0.20, -0.05), (0, -1, -0.2))
    b.aim('L Hand', (1, 0.15, 0.1)).aim('R Hand', (-1, 0.35, 0))
    b.ground()
    b.root[1] += 0.0
    R = about((0, 0, 1), -90) @ about((0, 1, 0), 90)
    P, I = surfboard(2.2, 0.54, 0.075, V(0, 0, 0), np.eye(3))
    P = np.stack([P[:, 1] - 1.05, P[:, 2] - 0.05, P[:, 0] + 0.03], 1)
    P[:, 1] += 0.10 * np.maximum(0, (P[:, 0] - 0.55)) ** 1.6
    I = I[:, ::-1] if np.linalg.det(np.array([[0, 1, 0], [0, 0, 1], [1, 0, 0]])) < 0 else I
    q = assemble(b, b, [(P, I)])
    return q


def hat(c, r=0.165, crown=0.115, tilt=6):
    P, I = lathe([(0.001, crown * 0.86), (0.05, crown * 0.94), (0.082, crown), (0.098, crown * 0.86), (0.105, 0.012), (0.12, 0.0), (r, 0.008), (r + 0.004, 0.0), (r, -0.007), (0.10, -0.012)], n=36)
    P[:, 2] *= 1.14
    P[:, 1] -= 0.018 * np.exp(-(P[:, 0] / 0.03) ** 2) * (P[:, 1] > crown * 0.6)
    P[:, 1] += 0.35 * np.maximum(0, np.abs(P[:, 0]) - 0.11) ** 1.2
    return P @ about((1, 0, 0), tilt).T + c, I


def face(h, X):
    """Pontos do rosto na malha posada: topo, ponta do nariz e eixo da cabeça."""
    w = h.m['W'][:, h.i['Head']] > 0.6
    T = X[w]
    top = T[:, 1].max()
    mid = T[(np.abs(T[:, 0] - T[:, 0].mean()) < 0.02) & (T[:, 1] < top - 0.07) & (T[:, 1] > top - 0.19)]
    return top, mid[np.argmax(mid[:, 2])], T.mean(0), w


def beard(h, X, length=0.05, full=0.018):
    """
    Barba: casca sobre o maxilar, de costeleta a costeleta. O raio em cada ângulo vem da própria
    face; a casca nasce rente à pele, engrossa em mechas e termina em ponta abaixo do queixo.
    """
    top, nose, c, w = face(h, X)
    T = X[w]
    lip, chin = nose[1] - 0.040, top - 0.232
    ang, rad = np.arctan2(T[:, 0] - c[0], T[:, 2] - c[2]), np.hypot(T[:, 0] - c[0], T[:, 2] - c[2])

    def skin(a, y):
        k = np.exp(-((ang - a) / 0.16) ** 2 - ((T[:, 1] - y) / 0.012) ** 2) + 1e-9
        near = k > 0.05
        return np.quantile(rad[near], 0.94) if near.sum() > 2 else (rad * k).sum() / k.sum()

    def f(u, v):
        a = (u - 0.5) * 3.3
        side = min(1, abs(a) / 1.5)
        y0 = lip + 0.052 * max(0, side - 0.28) ** 0.8 * 1.35
        y1 = chin - length * (1 - side ** 1.6) + 0.045 * side ** 2
        y = y0 + (y1 - y0) * v
        r = skin(a, max(y, chin + 0.012))
        under = np.clip((chin + 0.012 - y) / (length + 0.012), 0, 1)
        lock = 1 + 0.30 * np.sin(a * 15 + v * 5) + 0.16 * np.sin(a * 33 - v * 9)
        r = r * (1 - 0.42 * under ** 1.5) + (full * np.sin(np.pi * min(1, v * 0.8 + 0.12)) * lock * (1 - 0.15 * side) + 0.002) * (1 if 0 < v < 1 else 0) - (0.012 if v in (0, 1) else 0)
        if u in (0, 1):
            r -= 0.012
        return V(c[0] + r * np.sin(a), y, c[2] + r * np.cos(a))
    return [grid(f, 72, 22, closed=False)]


def moustache(h, X, r=0.0075, half=0.036):
    """Bigode: dois fusos arqueados sob o nariz, apoiados no lábio."""
    top, nose, c, w = face(h, X)
    T = X[w]
    out = []
    for s in (-1, 1):
        path = []
        for t in np.linspace(0.02, 1, 9):
            x, y = nose[0] + s * half * t, nose[1] - 0.021 - 0.012 * t * t
            near = T[(np.abs(T[:, 0] - x) < 0.012) & (np.abs(T[:, 1] - y) < 0.012) & (T[:, 2] > c[2])]
            path.append(V(x, y, (near[:, 2].max() if len(near) else nose[2] - 0.02) + 0.0015))
        out.append(tube(path, [r * np.sin(np.pi * (0.32 + 0.66 * t)) for t in np.linspace(0, 1, 9)], 8))
    return out


def head_top(b, h):
    if h is not b:
        clone_pose(b, h)
        X = h.skin() + b.at('Neck') - h.at('Neck')
    else:
        X = b.skin()
    m = h.m
    w = m['W'][:, h.i['Head']] > 0.6
    return X[w]


def japones_homem():
    b, h = person('Business_Male_02', 'Business_Male_02')
    b.reach('R', b.at('R UpperArm') + V(-0.54, 0.17, 0.16), (0, -1, -0.3)).aim('R Hand', (-1, 0.3, 0.3))
    b.reach('L', b.at('L UpperArm') + V(-0.02, -0.45, 0.20), (1, -0.4, -0.4)).aim('L Hand', (-0.3, -1, 0.35))
    b.turn('Neck', (0, 1, 0), -24)
    b.ground()
    T = head_top(b, h)
    top = T[:, 1].max()
    c = T[T[:, 1] > top - 0.10].mean(0)
    return assemble(b, h, [hat(V(c[0], top - 0.075, c[2]))])


def japonesa():
    b, h = person('Female_Adult_09', 'Female_Adult_12', 'f')
    b.reach('R', b.at('R UpperArm') + V(0.10, -0.40, 0.24), (-1, -0.5, -0.4)).aim('R Hand', (0.6, -0.7, 0.4))
    b.reach('L', b.at('L UpperArm') + V(-0.04, -0.46, 0.17), (1, -0.4, -0.5))
    b.ground()
    p, s = b.at('Pelvis'), b.at('Spine1')
    T = head_top(b, h)
    top = T[:, 1].max()
    c = T[T[:, 1] > top - 0.10].mean(0)
    return assemble(b, h, [skirt(p[1] + 0.16, 0.05, (0.145, 0.115), (0.30, 0.27), folds=15, depth=0.05, c=(0, p[2])),
                           ellipsoid(V(c[0], top + 0.005, c[2] - 0.055), (0.052, 0.045, 0.05), 12), tube([V(0.15 * np.sin(a), p[1] + 0.165, p[2] + 0.118 * np.cos(a)) for a in np.linspace(0, 2 * np.pi, 40, endpoint=False)], 0.017, 8, True)])


def menino():
    b, h = person('Male_Child_01', 'Male_Child_01')
    b.reach('R', b.at('R UpperArm') + V(0.06, -0.24, 0.20), (-1, -0.5, -0.4)).reach('L', b.at('L UpperArm') + V(-0.03, -0.26, 0.17), (1, -0.5, -0.4))
    return assemble(b, h)


def bust(body, head, extras=None, depth=0.33, chin=0, barba=0, lip=False):
    """Busto: tronco cortado abaixo do peito, com os braços podados no ombro e base arredondada."""
    b, h = person(body, head)
    b.turn('Neck', (1, 0, 0), chin)
    for s, x in (('L', 1), ('R', -1)):
        b.aim(f'{s} UpperArm', (0.14 * x, -1, -0.02))
    b.ground()
    nk = b.at('Neck').copy()
    ex = list(extras(b, h)) if extras else []
    if lip:
        clone_pose(b, h) if h is not b else None
        ex += moustache(h, h.skin() + b.at('Neck') - h.at('Neck'), 0.0095 if barba else 0.0075)
    if barba:
        ex += beard(h, h.skin() + b.at('Neck') - h.at('Neck'), barba)
    q = assemble(b, h)
    P = q['pos'] - nk
    # poda: superfície inferior em arco e corte lateral do braço; o que passa é puxado para ela
    lim = -depth + 0.42 * np.maximum(0, np.abs(P[:, 0]) - 0.10) ** 1.25 * 2.0
    side = 0.232
    out = (P[:, 1] < lim) | (np.abs(P[:, 0]) > side)
    I = q['idx'][~out[q['idx']].all(1)]
    P[:, 1] = np.maximum(P[:, 1], lim)
    P[:, 0] = np.clip(P[:, 0], -side, side)
    q['pos'], q['idx'] = P, I
    # fundo: casca escura que fecha o oco, e o colo onde o bronze apoia
    foot = lathe([(0.075, -depth - 0.085), (0.095, -depth - 0.075), (0.088, -depth - 0.05), (0.075, -depth - 0.02), (0.10, -depth + 0.03), (0.10, -depth + 0.10)], c=(0, 0, 0.0), sx=1.15, sz=0.95)
    shell = grid(lambda u, v: V(0.225 * v * np.cos(2 * np.pi * u), -depth + 0.012 + 0.84 * max(0, abs(0.225 * v * np.cos(2 * np.pi * u)) - 0.10) ** 1.25, 0.0 - 0.115 * v * np.sin(2 * np.pi * u)), 40, 6)
    q = join([q, solid(*foot), solid(shell[0], shell[1])] + [solid(e[0] - nk, e[1]) for e in ex])
    q['pos'][:, 1] += depth + 0.085
    return q


def farda(gola=True, dragonas=True, medalhas=True):
    def f(b, h):
        nk, ex = b.at('Neck'), []
        if gola:
            ex.append(grid(lambda u, v: nk + V(0.078 * np.sin(2 * np.pi * u) * (1.06 - 0.05 * v), -0.055 + 0.075 * v - 0.02 * np.cos(2 * np.pi * u), 0.012 + 0.082 * np.cos(2 * np.pi * u) * (1.06 - 0.05 * v)), 32, 4))
        for s in (-1, 1):
            if dragonas:
                sh = b.at(('L' if s > 0 else 'R') + ' UpperArm') + V(s * 0.012, 0.055, 0)
                ex.append(ellipsoid(sh, (0.082, 0.02, 0.068), 12))
                ex.append(tube([sh + V(0.082 * np.sin(a), -0.006, 0.068 * np.cos(a)) for a in np.linspace(0, 2 * np.pi, 28, endpoint=False)], 0.012, 8, True))
                for a in np.linspace(-0.3 * np.pi, 1.3 * np.pi, 22):
                    p = sh + V(s * 0.085 * np.sin(a), -0.012, 0.07 * np.cos(a))
                    ex.append(tube([p, p + V(s * 0.012 * np.sin(a), -0.055, 0.01 * np.cos(a))], 0.0075, 5))
        if medalhas:
            ch = b.at('Spine2')
            front = b.skin()
            front = front[(np.abs(front[:, 0]) < 0.2) & (front[:, 1] > ch[1] - 0.12) & (front[:, 1] < ch[1] + 0.1)]
            at = lambda x, y: V(x, y, front[(np.abs(front[:, 0] - x) < 0.06) & (np.abs(front[:, 1] - y) < 0.06)][:, 2].max() + 0.004)
            for k in range(7):
                y = ch[1] + 0.055 - 0.042 * k
                for x in (-0.03, 0.03):
                    near = front[(np.abs(front[:, 1] - y) < 0.035) & (np.abs(front[:, 0] - x) < 0.045)]
                    if len(near):
                        ex.append(ellipsoid(V(x, y, near[:, 2].max() + 0.002), (0.0095, 0.0095, 0.006), 6))
            for x, y, r in ((0.07, ch[1] + 0.02, 0.024), (0.12, ch[1] - 0.01, 0.018), (0.10, ch[1] - 0.075, 0.03), (0.055, ch[1] - 0.065, 0.02)):
                p = at(x, y)
                for k in range(5):
                    a = k * 2 * np.pi / 5
                    ex.append(tube([p, p + r * V(np.sin(a), np.cos(a), 0)], [r * 0.34, 0.002], 6))
                ex.append(ellipsoid(p, (r * 0.4, r * 0.4, 0.007), 8))
        return ex
    return f


def dumont():
    def f(b, h):
        T = head_top(b, h)
        top = T[:, 1].max()
        c = T[T[:, 1] > top - 0.10].mean(0)
        # chapéu desabado de aba caída
        P, I = hat(V(0, 0, 0), 0.185, 0.10, 4)
        r = np.hypot(P[:, 0], P[:, 2])
        P[:, 1] -= 0.30 * np.maximum(0, r - 0.12) * (1 + 0.6 * np.sin(np.arctan2(P[:, 0], P[:, 2]) * 2 + 0.6))
        return [(P + V(c[0], top - 0.045, c[2]), I)]
    return bust('Business_Male_03', 'Business_Male_01', f, lip=True)


def poeta():
    """Vicente de Carvalho sentado no alto da pedra, livro na mão direita, olhar baixo."""
    b, h = person('Business_Male_01', 'Business_Male_03')
    b.turn('Spine', (1, 0, 0), 12).turn('Neck', (1, 0, 0), 14).turn('Neck', (0, 1, 0), 10)
    p = b.at('Pelvis')
    b.reach('L', p + V(0.13, -0.50, 0.40), (0.1, 0.5, 1), ('Thigh', 'Calf', 'Foot')).reach('R', p + V(-0.12, -0.78, 0.28), (-0.1, 0.4, 1), ('Thigh', 'Calf', 'Foot'))
    b.aim('L Foot', (0.1, -0.45, 1)).aim('R Foot', (-0.1, -0.5, 1))
    b.reach('R', p + V(-0.10, 0.10, 0.42), (-1, -0.7, -0.4)).aim('R Hand', (0.5, -0.4, 0.8))
    b.reach('L', p + V(0.16, 0.06, 0.30), (1, -0.6, -0.4)).aim('L Hand', (-0.5, -0.4, 0.8))
    k = b.at('R Hand') + V(0.05, -0.01, 0.07)
    R = about((1, 0, 0), 25)
    ex = []
    for sg in (-1, 1):
        P, I = grid(lambda u, v: V(sg * (0.004 + 0.10 * v), 0.012 * np.sin(np.pi * v) + 0.010 * np.sin(2 * np.pi * u), 0.08 * np.cos(2 * np.pi * u)), 20, 8)
        ex.append((P @ R.T + k, I if sg > 0 else I[:, ::-1]))
    clone_pose(b, h)
    ex += moustache(h, h.skin() + b.at('Neck') - h.at('Neck'))
    return assemble(b, h, ex)


def senhor():
    b, h = person('Medical_Male_03', 'Business_Male_04')
    b.turn('Neck', (0, 1, 0), 10).turn('Head', (1, 0, 0), 8)
    b.reach('R', b.at('R UpperArm') + V(-0.12, -0.33, 0.26), (-1, -0.6, -0.2)).aim('R Hand', (-0.2, -0.5, 0.8))
    b.reach('L', b.at('L UpperArm') + V(0.03, -0.53, 0.07), (0.4, 0, -1))
    return assemble(b, h)


def crianca():
    b, h = person('Male_Child_02', 'Male_Child_02')
    b.turn('Neck', (1, 0, 0), -10).reach('L', b.at('L UpperArm') + V(0.03, -0.36, 0.06), (0.4, 0, -1))
    return assemble(b, h)


def tail(hip, path, r0, fin, side):
    """Cauda de sereia: tubo elíptico de escamas em relevo ao longo de `path` e nadadeira de dois lobos."""
    path = np.array([hip + V(*q) for q in path])
    n = len(path)
    t = np.linspace(0, 1, n)
    fine = np.array([[np.interp(x, t, path[:, k]) for k in range(3)] for x in np.linspace(0, 1, 60)])
    for _ in range(6):
        fine[1:-1] = (fine[:-2] + 2 * fine[1:-1] + fine[2:]) / 4

    def f(u, v):
        x = v * 59
        i = min(int(x), 58)
        c = fine[i] + (fine[i + 1] - fine[i]) * (x - i)
        d = unit(fine[min(i + 2, 59)] - fine[max(i - 1, 0)])
        a = unit(np.cross(d, V(0, 0, 1) if abs(d[2]) < 0.9 else V(0, 1, 0)))
        b = np.cross(a, d)
        w = 2 * np.pi * u
        scale = 1 + 0.022 * abs(np.sin(w * 9 + (int(v * 40) % 2) * np.pi / 2)) * abs(np.sin(np.pi * v * 40))
        r = (r0 * (1 - v) ** 0.8 + 0.032) * scale * (0.76 + 0.24 * min(1, v / 0.13) ** 0.7)
        return c + a * r * 1.18 * np.cos(w) + b * r * 0.86 * np.sin(w)
    out = [grid(f, 72, 80)]
    end, d = fine[-1], unit(fine[-1] - fine[-4])
    a = unit(np.cross(d, V(*side)))
    for sg in (-1, 1):
        def lobe(u, v, sg=sg):
            w = 2 * np.pi * u
            c = end + d * fin * 0.95 * v + a * sg * fin * 0.75 * v ** 1.3
            half = fin * 0.26 * np.sin(np.pi * min(1, v * 0.92 + 0.06)) ** 0.7
            across = unit(np.cross(unit(d + a * sg * 0.9), V(*side)))
            ridge = 0.004 * np.sin(np.cos(w) * 24)
            return c + across * half * np.cos(w) + V(*side) * (0.011 * np.sin(w) + ridge * np.sign(np.sin(w)))
        out.append(grid(lobe, 40, 18))
    return out


def long_hair(b, h):
    T = head_top(b, h)
    top = T[:, 1].max()
    c = T[T[:, 1] > top - 0.10].mean(0)

    def hair(u, v):
        a = np.pi + (u - 0.5) * 2 * (1.75 - 0.35 * v)
        drop = np.sin(np.pi / 2 * min(1, v / 0.16))
        rx, rz = 0.094 * drop + 0.075 * max(0, v - 0.16), 0.122 * drop - 0.03 * max(0, v - 0.3)
        lock = 1 + 0.055 * np.sin(a * 13 + 4 * v) * min(1, v * 4)
        y = top + 0.012 - (0.10 * (1 - np.cos(np.pi / 2 * min(1, v / 0.16))) + 0.74 * max(0, v - 0.16))
        t = np.clip((v - 0.12) / 0.3, 0, 1)
        back = -0.095 * t * t * (3 - 2 * t) + 0.05 * max(0, v - 0.6)
        return V(c[0] + rx * lock * np.sin(a), y, c[2] - 0.004 + back + rz * lock * np.cos(a))
    return top, c, grid(hair, 84, 30, closed=False)


LEGS = ('L Thigh', 'R Thigh', 'L Calf', 'R Calf', 'L Foot', 'R Foot', 'L Toe0', 'R Toe0')


def iemanja():
    """Sereia de pé sobre a cauda, braços abertos, cabelo solto e diadema."""
    b, h = person('Female_Adult_17', 'Female_Adult_03', 'f')
    for s, x in (('L', 1), ('R', -1)):
        b.reach(s, b.at(f'{s} UpperArm') + V(0.27 * x, -0.36, 0.22), (0.4 * x, -1, -0.6)).aim(f'{s} Hand', (0.6 * x, -0.5, 0.7)).twist(f'{s} Hand', -50 * x)
    b.turn('Neck', (1, 0, 0), 8)
    b.ground()
    b.drop = LEGS
    p = b.at('Pelvis')
    top, c, hair = long_hair(b, h)
    ex = [hair] + tail(p, [(0, 0.09, 0.0), (0, -0.08, 0.01), (0.0, -0.30, 0.05), (0.01, -0.55, 0.03), (0.04, -0.74, -0.06), (0.14, -0.84, -0.10), (0.30, -0.85, -0.02), (0.40, -0.78, 0.10)], 0.150, 0.30, (0.2, 0.4, 0.9))
    ex.append(tube([V(c[0] + 0.088 * np.sin(a), top - 0.045 + 0.02 * np.cos(a), c[2] + 0.10 * np.cos(a)) for a in np.linspace(0, 2 * np.pi, 36, endpoint=False)], 0.008, 8, True))
    for k in range(-3, 4):
        a = k * 0.3
        q = V(c[0] + 0.088 * np.sin(a), top - 0.03, c[2] + 0.10 * np.cos(a))
        ex.append(tube([q, q + V(0.01 * np.sin(a), 0.065 - 0.009 * abs(k), 0.012)], [0.009, 0.002], 6))
    q = join([b.part(('body',))] + [h.part(('head',), h.skin() + b.at('Neck') - h.at('Neck'))] + [solid(*e) for e in ex])
    q['pos'][:, 1] -= q['pos'][:, 1].min()
    return q


def sereia():
    """Sereia reclinada com a lira, do relevo de granito do Poeta do Mar."""
    b, h = person('Female_Adult_17', 'Female_Adult_11', 'f')
    b.turn('Pelvis', (0, 0, 1), 42).turn('Spine', (0, 0, 1), -14).turn('Neck', (0, 0, 1), -20)
    b.reach('L', b.at('L UpperArm') + V(0.05, 0.02, 0.30), (0.5, -1, 0)).reach('R', b.at('R UpperArm') + V(0.20, 0.10, 0.26), (-0.4, -1, 0))
    b.drop = LEGS
    p = b.at('Pelvis')
    top, c, hair = long_hair(b, h)
    k = (b.at('L Hand') + b.at('R Hand')) / 2 + V(0.03, 0.06, 0.05)
    ex = [hair] + tail(p, [(-0.06, 0.07, 0.0), (0.05, -0.07, 0.0), (0.26, -0.24, 0.03), (0.52, -0.34, 0.03), (0.80, -0.36, 0.0), (1.02, -0.26, 0.0)], 0.150, 0.26, (0, 0, 1))
    for s in (-1, 1):
        ex.append(tube([k + V(s * x, y, 0) for x, y in ((0.02, -0.16), (0.10, -0.10), (0.12, 0.02), (0.08, 0.13), (0.12, 0.22))], [0.018, 0.018, 0.015, 0.013, 0.02], 8))
    ex.append(tube([k + V(-0.12, 0.17, 0), k + V(0.12, 0.17, 0)], 0.012, 8))
    ex += [tube([k + V(x, -0.14, 0.004), k + V(x, 0.17, 0.004)], 0.0035, 5) for x in (-0.04, -0.013, 0.013, 0.04)]
    q = join([b.part(('body',))] + [h.part(('head',), h.skin() + b.at('Neck') - h.at('Neck'))] + [solid(*e) for e in ex])
    q['pos'][:, 1] -= q['pos'][:, 1].min()
    return q


def cap(c, r=0.112):
    """Boina: disco abaulado, caído para a frente, com pala."""
    P, I = lathe([(0.001, 0.058), (0.05, 0.056), (0.09, 0.046), (r + 0.012, 0.022), (r + 0.004, 0.004), (0.094, -0.008)], n=32)
    P[:, 2] *= 1.12
    P[:, 1] -= 0.22 * np.maximum(0, P[:, 2])
    v = grid(lambda u, w: V(0.075 * np.cos(np.pi * u), -0.03 - 0.012 * w, 0.10 + 0.055 * w * np.sin(np.pi * u) + 0.012), 16, 3, closed=False)
    return [(P + c, I), (v[0] + c, v[1])]


def crown(b, h):
    T = head_top(b, h)
    top = T[:, 1].max()
    c = T[T[:, 1] > top - 0.10].mean(0)
    return V(c[0], top - 0.05, c[2])


def cristo():
    """Crucificado: braços abertos, cabeça caída, barba, cabelo longo e pano na cintura."""
    b, h = person('Sports_Male_01', 'Male_Adult_05')
    for s, x in (('L', 1), ('R', -1)):
        b.reach(s, b.at(f'{s} UpperArm') + V(0.52 * x, 0.13, -0.02), (0.2 * x, -1, -0.2)).aim(f'{s} Hand', (x, 0.1, 0.1))
        b.reach(s, b.at('Pelvis') + V(0.035 * x, -0.80, 0.03), (0.1 * x, 0.1, 1), ('Thigh', 'Calf', 'Foot')).aim(f'{s} Foot', (-0.05 * x, -0.9, 0.45))
    b.turn('Neck', (1, 0, 0), 20).turn('Neck', (0, 0, 1), 14)
    p = b.at('Pelvis')
    clone_pose(b, h)
    X = h.skin() + b.at('Neck') - h.at('Neck')
    face_hair = beard(h, X, 0.035, 0.012) + moustache(h, X)
    top, c, hair = long_hair(b, h)
    P, I = hair
    P = P.copy()
    P[:, 1] = np.maximum(P[:, 1], top - 0.33)
    cloth = skirt(p[1] + 0.07, p[1] - 0.20, (0.165, 0.125), (0.185, 0.145), folds=9, depth=0.09, c=(0, p[2]), seed=1.0)
    return assemble(b, h, [(P, I), cloth, *face_hair])


def navegador():
    """Descobridor de manto até o chão e gorro chato, braço direito erguido para o mastro."""
    b, h = person('Medical_Male_03', 'Male_Adult_05')
    b.reach('R', b.at('R UpperArm') + V(-0.10, 0.50, 0.12), (-1, 0.1, 0.1)).aim('R Hand', (0, 1, 0.1))
    b.reach('L', b.at('L UpperArm') + V(0.02, -0.34, 0.30), (1, -0.6, -0.3)).aim('L Hand', (-0.5, 0.1, 0.8))
    b.turn('Neck', (1, 0, 0), -10)
    p = b.at('Pelvis')
    clone_pose(b, h)
    hair = beard(h, h.skin() + b.at('Neck') - h.at('Neck'), 0.045, 0.016)
    robe = skirt(p[1] + 0.20, 0.05, (0.185, 0.15), (0.36, 0.31), folds=11, depth=0.12, c=(0, p[2]), seed=3.0)
    nk = b.at('Neck')

    def cape(u, v):
        a = np.pi + (u - 0.5) * 3.6
        r = 0.10 + 0.13 * min(1, v * 3.5) ** 0.6 + 0.22 * v
        fold = 1 + 0.10 * np.sin(a * 12 + v * 3) * v
        return V(nk[0] + r * 1.15 * fold * np.sin(a), nk[1] + 0.03 - 0.10 * min(1, v * 4) - 1.36 * v, nk[2] - 0.01 - 0.05 * v + r * 0.85 * fold * np.cos(a))
    return assemble(b, h, [robe, grid(cape, 90, 30, closed=False), *cap(crown(b, h)), *hair])


def imigrante():
    b, h = person('Male_Adult_08', 'Male_Adult_12')
    b.reach('R', b.at('R UpperArm') + V(-0.08, -0.54, 0.05), (-0.4, 0, -1))
    b.turn('Neck', (0, 1, 0), 20).ground()
    T = head_top(b, h)
    top = T[:, 1].max()
    c = T[T[:, 1] > top - 0.10].mean(0)
    k = b.at('R Hand') + V(-0.015, -0.12, 0.02)
    bag = grid(lambda u, v: k + V(-0.075 * np.sign(np.cos(2 * np.pi * u)) * abs(np.cos(2 * np.pi * u)) ** 0.25 * min(1, 9 * np.sin(np.pi * np.clip(v, 0.012, 0.988))), -0.04 - 0.36 * v, 0.26 * np.sign(np.sin(2 * np.pi * u)) * abs(np.sin(2 * np.pi * u)) ** 0.25 * min(1, 9 * np.sin(np.pi * np.clip(v, 0.012, 0.988)))), 36, 14)
    return assemble(b, h, [*cap(V(c[0], top - 0.05, c[2])), bag, tube([k + V(0, -0.045, -0.06), k + V(0, 0.0, -0.045), k + V(0, 0.0, 0.045), k + V(0, -0.045, 0.06)], 0.012, 8)])


def imigrante_mulher():
    b, h = person('Female_Adult_09', 'Female_Adult_13', 'f')
    b.turn('Neck', (0, 1, 0), 14)
    b.reach('R', b.at('R UpperArm') + V(-0.05, -0.50, 0.08), (-0.4, 0, -1)).reach('L', b.at('L UpperArm') + V(0.14, -0.50, 0.08), (0.5, 0, -1))
    b.ground()
    p = b.at('Pelvis')
    c = crown(b, h)
    scarf = grid(lambda u, v: V(c[0] + (0.098 + 0.02 * v) * np.sin(np.pi + (u - 0.5) * 4.3) * np.sin(np.pi / 2 * min(1, v * 2.2 + 0.02)), c[1] + 0.062 - 0.30 * v ** 1.2, c[2] - 0.012 - 0.03 * v + 0.118 * np.cos(np.pi + (u - 0.5) * 4.3) * np.sin(np.pi / 2 * min(1, v * 2.2 + 0.02))), 48, 18, closed=False)
    apron = grid(lambda u, v: V(-0.12 + 0.24 * u + (u - 0.5) * 0.16 * v, p[1] + 0.10 - 0.55 * v, p[2] + 0.145 + 0.125 * v + 0.006 * np.sin(u * 30)), 24, 16, closed=False)
    return assemble(b, h, [skirt(p[1] + 0.15, 0.10, (0.155, 0.125), (0.30, 0.27), folds=16, depth=0.055, c=(0, p[2]), seed=2.0), scarf, apron])


def imigrante_menino():
    b, h = person('Male_Child_02', 'Male_Child_01')
    b.reach('R', b.at('R UpperArm') + V(-0.20, -0.22, 0.05), (-0.4, -1, -0.5)).reach('L', b.at('L UpperArm') + V(0.03, -0.36, 0.05), (0.4, 0, -1))
    b.ground()
    return assemble(b, h, [(P * 0.94 + crown(b, h) * 0.06, I) for P, I in cap(crown(b, h))])


STATUES = {
    'santo-antonio': (santo_antonio, 1024), 'saturnino': (saturnino, 1024), 'pioneiro': (pioneiro, 1024), 'surfista': (surfista, 0),
    'japones': (japones_homem, 1024), 'japonesa': (japonesa, 512), 'menino': (menino, 512),
    'martins-fontes': (lambda: bust('Business_Male_01', 'Male_Adult_05'), 512),
    'tobias': (lambda: bust('Pilot_Male_01', 'Business_Male_03', farda(), 0.36), 512),
    'caxias': (lambda: bust('Pilot_Male_02', 'Business_Male_05', farda(), 0.36, lip=True), 512),
    'santos-dumont': (dumont, 512),
    'paulo-goncalves': (lambda: bust('Business_Male_02', 'Business_Male_05'), 512), 'montenegro': (lambda: bust('Business_Male_05', 'Business_Male_01', lip=True), 512),
    'santini': (lambda: bust('Business_Male_03', 'Business_Male_06'), 512), 'lanza': (lambda: bust('Business_Male_07', 'Male_Adult_05'), 512),
    'tamandare': (lambda: bust('Pilot_Male_01', 'Business_Male_07', farda(), 0.36, barba=0.055, lip=True), 512), 'poeta-do-mar': (poeta, 512), 'joao-octavio': (senhor, 512), 'crianca': (crianca, 512),
    'iemanja': (iemanja, 512), 'imigrante': (imigrante, 256), 'imigrante-mulher': (imigrante_mulher, 512), 'imigrante-menino': (imigrante_menino, 512), 'sereia': (sereia, 512), 'cristo': (cristo, 512), 'navegador': (navegador, 512)
}
BORROW = {'surfista': 'pioneiro'}
CHEST = ((-0.13, 1.08, 0.02), (0.13, 1.46, 0.4))
PLAIN = {'menino': ((-0.2, 0.72, 0.0), (0.2, 1.12, 0.4)), 'crianca': ((-0.2, 0.72, 0.0), (0.2, 1.12, 0.4)), 'imigrante-menino': ((-0.2, 0.72, 0.0), (0.2, 1.12, 0.4)), 'tobias': CHEST, 'caxias': CHEST, 'tamandare': CHEST, 'japonesa': CHEST, 'iemanja': CHEST, 'imigrante-mulher': CHEST}
_last = {}
_person = person


def person(body, head, sex='m', take='idle_neutral_01', at=0.0):   # noqa: F811
    b, h = _person(body, head, sex, take, at)
    _last['b'], _last['h'] = b, h
    return b, h


if __name__ == '__main__':
    ROOT, out = sys.argv[1], sys.argv[2]
    os.makedirs(out, exist_ok=True)
    for ident in sys.argv[3:] or STATUES:
        f, size = STATUES[ident]
        q = f()
        base = q['idx']
        if len(base) > 9000:
            base = malha.lod(q, 9000, error=0.01, weights=(0.5, 0.6, 0.0))[0]
        full = malha.finish(q, base)
        idx, _ = malha.lod(q, 1500, error=0.05, prune=True, weights=(0.3, 0.4, 0.0))
        tex = BORROW.get(ident, ident)
        meta = {'id': ident, 'topo': round(float(q['pos'][:, 1].max()), 3), 'textura': tex + '-p.webp', 'normal': tex + '-n.webp', 'cabelo': 2, 'alfa': False}
        data = gnt.pack(meta, [full, malha.renormal(malha.finish(q, idx))])
        open(f'{out}/{ident}.bin', 'wb').write(data)
        if size:
            textures(_last['b'], _last['h'], out, ident, size, PLAIN.get(ident))
        print(ident, 'topo', meta['topo'], 'tri', len(full['idx']), len(idx), 'KB', sum(os.path.getsize(g) for g in glob.glob(f'{out}/{ident}[.-]*')) // 1024, flush=True)
