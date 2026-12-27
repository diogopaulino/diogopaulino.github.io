"""
Veste o visitante na pegada santista: polo alvinegra de listras verticais, bermuda preta com a onda do
calçadão na barra e chinelo branco. Sem escudo nem marca.

    python3 -I santista.py <pasta gente>

Entrada: `visitante.*` e `h5.*` como saem do `lote.py`. Regrava `visitante.bin`, `visitante.webp`,
`visitante-n.webp` e `h5.webp` (sunga preta com faixas brancas, no lugar da marca original).

Tecido     as listras horizontais da polo original saem por fechamento morfológico (max → min); o que sobra
           é só a dobra do pano, que vira sombra: cor = tinta · (L / L_média)^k
Listras    5,5 cm, contadas a partir do meio do peito, na UV do tronco (2,76 mm por pixel)
Bermuda    pintada por posição 3D (cada texel sabe o ponto do corpo): faixa dupla na costura de fora e a
           onda na barra
Pernas     o tênis e as canelas saem e entram as pernas descalças do `h5` (mesmo corpo, mesma UV), da barra da
           bermuda ao chão, sem emenda. O pé sobe 1,6 cm sobre a sola: y' = y + 0,016 · (1 − s(0,09; 0,42; y))
Chinelo    de borracha branca, sem marca. Sola = casco convexo da planta + 6,5 mm, com a quina boleada; tira =
           elástico esticado (casco convexo superior) sobre o corte da pele, do vão do dedão aos lados
"""
import json
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

sys.path.insert(0, str(Path(__file__).parent))
import gnt  # noqa: E402

N = 1024
SOLE = 0.016


def read(path):
    raw = Path(path).read_bytes()
    n = struct.unpack('<I', raw[4:8])[0]
    meta = json.loads(raw[8:8 + n])
    lo, hi = np.array(meta['bbox'][:3]), np.array(meta['bbox'][3:])
    desc = meta['lods'][0]
    v, t = desc['vertices'], desc['triangulos']

    def g(key, dt, c, q):
        return np.frombuffer(raw, dt, c * q, 8 + n + desc[key]).reshape(q, c)

    return meta, {
        'pos': lo + g('pos', '<u2', 3, v) / 65535 * (hi - lo), 'uv': g('uv', '<u2', 2, v) / 65535, 'idx': g('idx', '<u2', 3, t).astype(int),
        'nor': g('nor', 'i1', 3, v) / 127, 'bones': g('osso', 'u1', 2, v).astype(int), 'w0': g('peso', 'u1', 1, v)[:, 0] / 255
    }


def smooth(a, b, v):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def bake(mesh, tris, size=N):
    """Posição 3D de cada texel coberto pelos triângulos `tris`."""
    out = np.full((size, size, 3), np.nan)
    px = mesh['uv'] * [size, -size] + [0, size]
    for tri in mesh['idx'][tris]:
        a, b, c = px[tri]
        x0, y0 = np.floor(np.minimum(np.minimum(a, b), c)).astype(int) - 1
        x1, y1 = np.ceil(np.maximum(np.maximum(a, b), c)).astype(int) + 1
        xs, ys = np.meshgrid(np.arange(max(0, x0), min(size, x1 + 1)), np.arange(max(0, y0), min(size, y1 + 1)))
        d = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(d) < 1e-9 or not xs.size:
            continue
        qx, qy = xs + 0.5 - a[0], ys + 0.5 - a[1]
        u = (qx * (c[1] - a[1]) - qy * (c[0] - a[0])) / d
        w = (qy * (b[0] - a[0]) - qx * (b[1] - a[1])) / d
        # folga de ~1,5 texel: sangria para o mipmap
        e = 1.5 / max(1.5, np.sqrt(abs(d)))
        ok = (u > -e) & (w > -e) & (u + w < 1 + e)
        P = mesh['pos'][tri]
        out[ys[ok], xs[ok]] = P[0] + u[ok][:, None] * (P[1] - P[0]) + w[ok][:, None] * (P[2] - P[0])
    return out


def luma(rgb):
    return rgb @ [0.3, 0.59, 0.11]


def filt(gray, *ops):
    im = Image.fromarray(np.clip(gray, 0, 255).astype('u1'))
    for op in ops:
        im = im.filter(op)
    return np.asarray(im).astype(float)


def folds(rgb, box, close, k):
    """Sombra das dobras do pano dentro de `box`, sem a estampa."""
    x0, y0, x1, y1 = box
    g = luma(rgb[y0:y1, x0:x1])
    ops = (ImageFilter.MaxFilter(close), ImageFilter.MinFilter(close), ImageFilter.GaussianBlur(1.2)) if close else (ImageFilter.GaussianBlur(0.6),)
    g = filt(g, *ops)
    return np.clip(g / np.maximum(20, filt(g, ImageFilter.GaussianBlur(45))), 0.4, 1.35) ** k


def cloth(paint, shade):
    """Tinta com a dobra: no preto a dobra clareia, para o pano não virar um buraco."""
    base = np.asarray(paint, float)
    lift = 26 * np.clip(shade - 0.8, 0, 1)[..., None] * (1 - base / 255)
    return np.clip(base * shade[..., None] + lift, 0, 255)


BLACK = np.array([26, 26, 29.0])
WHITE = np.array([236, 235, 230.0])


def dress(rgb, mesh):
    out = rgb.copy()
    pos = mesh['pos']
    cu = mesh['uv'][mesh['idx']].mean(1) * [N, -N] + [0, N]
    cy = pos[mesh['idx']].mean(1)[:, 1]
    # ---- polo: tronco, gola e mangas ----
    box = (205, 28, 434, 936)
    sh = folds(rgb, box, 11, 1.7)
    yy, xx = np.mgrid[box[1]:box[3], box[0]:box[2]]
    d = np.abs(xx + 0.5 - 319.5)
    band = np.clip(10.5 - np.abs(((d + 20) % 40) - 20), 0, 1)   # 1 = listra preta; o meio do peito é preto
    tone = BLACK * band[..., None] + WHITE * (1 - band[..., None])
    neck = ((xx > 280) & (xx < 360) & (yy > 432) & (yy < 522)) | (yy > 876) | (((xx < 250) | (xx > 390)) & (yy > 340) & (yy < 582))
    tone[neck] = BLACK
    out[box[1]:box[3], box[0]:box[2]] = cloth(tone, sh)
    for x0, x1, mid in ((0, 200, 94.5), (440, 640, 545.5)):
        box = (x0, 444, x1, 640)
        sh = folds(rgb, box, 11, 1.7)
        yy, xx = np.mgrid[box[1]:box[3], box[0]:box[2]]
        d = np.abs(xx + 0.5 - mid)
        band = np.clip(10.5 - np.abs(((d + 20) % 40) - 20), 0, 1)
        tone = BLACK * band[..., None] + WHITE * (1 - band[..., None])
        tone[yy > 600] = BLACK
        out[box[1]:box[3], box[0]:box[2]] = cloth(tone, sh)
    # ---- bermuda, por posição no corpo ----
    cloth_tris = (cu[:, 1] < 262) & ((cu[:, 0] < 200) | ((cu[:, 0] > 440) & (cu[:, 0] < 640)))
    P = bake(mesh, cloth_tris)
    X, Y, Z = np.nan_to_num(P).transpose(2, 0, 1)
    side = np.sign(X)
    out_angle = np.arctan2(Z + 0.005, (X - side * 0.095) * side)   # 0 = costura de fora
    seam = np.abs(out_angle) * 0.095
    line = np.clip((0.0125 - seam) / 0.0018 + 0.5, 0, 1) * np.clip((seam - 0.0035) / 0.0018 + 0.5, 0, 1)
    around = np.arctan2(Z, X - side * 0.095) * side
    # onda do calçadão em volta da perna: seis por volta, traço que engrossa na crista
    crest = 0.508 + 0.011 * np.sin(around * 6)
    wave = np.clip((0.0064 + 0.002 * np.sin(around * 6) - np.abs(Y - crest)) / 0.003 + 0.5, 0, 1)
    line *= Y > 0.53
    white = np.maximum(line, wave)
    for x0, x1 in ((0, 200), (440, 640)):
        sh = folds(rgb, (x0, 0, x1, 262), 0, 1.3)
        s = np.s_[0:262, x0:x1]
        tone = BLACK * (1 - white[s][..., None]) + WHITE * white[s][..., None]
        out[s] = cloth(tone, sh)
    return out


def tan(rgb, box, target, only_skin=False):
    x0, y0, x1, y1 = box
    a = rgb[y0:y1, x0:x1]
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    skin = np.clip((r - b - 22) / 26, 0, 1) * np.clip((r - 105) / 45, 0, 1) if only_skin else np.ones(a.shape[:2])
    skin = filt(skin * 255, ImageFilter.GaussianBlur(1.6))[..., None] / 255
    m = (a * skin).sum((0, 1)) / np.maximum(1, skin.sum())
    rgb[y0:y1, x0:x1] = np.clip(a * (1 - skin) + a * (np.asarray(target) / m) * skin, 0, 255)


def hull(points):
    pts = sorted(map(tuple, points))

    def half(seq):
        h = []
        for p in seq:
            while len(h) > 1 and (h[-1][0] - h[-2][0]) * (p[1] - h[-2][1]) - (h[-1][1] - h[-2][1]) * (p[0] - h[-2][0]) <= 0:
                h.pop()
            h.append(p)
        return h[:-1]

    return np.array(half(pts) + half(pts[::-1]))


class Parts:
    def __init__(self):
        self.v = {k: [] for k in ('pos', 'uv', 'nor', 'bones', 'w0')}
        self.idx = []
        self.n = 0

    def add(self, pos, uv, nor, idx, bone):
        pos = np.asarray(pos, float)
        self.v['pos'].append(pos)
        self.v['uv'].append(np.broadcast_to(np.asarray(uv, float), (len(pos), 2)))
        nor = np.asarray(nor, float)
        self.v['nor'].append(nor / np.maximum(1e-9, np.linalg.norm(nor, axis=1, keepdims=True)))
        self.v['bones'].append(np.tile([bone, bone - 1], (len(pos), 1)))
        self.v['w0'].append(np.ones(len(pos)))
        self.idx.append(np.asarray(idx, int) + self.n)
        self.n += len(pos)


# canto livre do atlas (ao lado do olho): palmilha deitada, com o calcanhar à esquerda, e tiras de cor
INSOLE = (786, 470, 200, 84)
TONES = {'white': (1003, 480), 'line': (1003, 512), 'under': (1003, 544)}
CORNER = (782, 466, 1020, 560)


class Skin:
    """Altura da pele vista de cima: y(x, z) do triângulo mais alto."""

    def __init__(self, pos, idx):
        self.t = pos[idx]

    def at(self, x, z):
        a, b, c = self.t[:, 0], self.t[:, 1], self.t[:, 2]
        d = (b[:, 0] - a[:, 0]) * (c[:, 2] - a[:, 2]) - (c[:, 0] - a[:, 0]) * (b[:, 2] - a[:, 2])
        d = np.where(np.abs(d) < 1e-12, np.nan, d)
        u = ((x - a[:, 0]) * (c[:, 2] - a[:, 2]) - (c[:, 0] - a[:, 0]) * (z - a[:, 2])) / d
        w = ((b[:, 0] - a[:, 0]) * (z - a[:, 2]) - (x - a[:, 0]) * (b[:, 2] - a[:, 2])) / d
        ok = (u >= -1e-6) & (w >= -1e-6) & (u + w <= 1 + 1e-6)
        y = a[:, 1] + u * (b[:, 1] - a[:, 1]) + w * (c[:, 1] - a[:, 1])
        return y[ok].max() if ok.any() else SOLE


def taut(s, y):
    """Elástico esticado por cima do perfil (s, y): casco convexo superior, nos mesmos `s`."""
    top = []
    for q in zip(s, y):
        while len(top) > 1 and (top[-1][0] - top[-2][0]) * (q[1] - top[-2][1]) - (top[-1][1] - top[-2][1]) * (q[0] - top[-2][0]) >= 0:
            top.pop()
        top.append(q)
    return np.interp(s, *np.array(top).T)


def outline(foot, side):
    """Contorno da sola: casco convexo da planta, aberto 6 mm, com a cintura leve do lado de dentro."""
    ring = hull(foot[foot[:, 1] < SOLE + 0.03][:, [0, 2]])
    for count, passes in ((49, 6), (45, 0)):
        closed = np.vstack([ring, ring[:1]])
        seg = np.r_[0, np.cumsum(np.linalg.norm(np.diff(closed, axis=0), axis=1))]
        t = np.linspace(0, seg[-1], count)[:-1]
        ring = np.c_[np.interp(t, seg, closed[:, 0]), np.interp(t, seg, closed[:, 1])]
        for _ in range(passes):
            ring = (np.roll(ring, 1, 0) + 2 * ring + np.roll(ring, -1, 0)) / 4
    mid = ring.mean(0)
    out = np.roll(ring, -1, 0) - np.roll(ring, 1, 0)
    out = np.c_[out[:, 1], -out[:, 0]]
    out /= np.linalg.norm(out, axis=1, keepdims=True)
    out *= np.sign((out * (ring - mid)).sum(1).mean())
    z0, z1 = ring[:, 1].min(), ring[:, 1].max()
    along = (ring[:, 1] - z0) / (z1 - z0)
    inner = np.clip(-out[:, 0] * side, 0, 1)
    waist = np.exp(-(((along - 0.42) / 0.16) ** 2)) * inner
    return ring + out * (0.0065 - 0.007 * waist)[:, None], out


def slipper(parts, foot, idx, bone):
    """
    Chinelo de borracha branca em volta do pé `foot` (posições já erguidas). Sola de 16 mm com a quina
    boleada; tiras em V com seção de borracha (7,5 → 15 → 10 mm de largura, 4 mm de altura no meio),
    saindo do vão entre o dedão e o segundo dedo e esticadas sobre a pele até os lados da sola.
    """
    side = np.sign(foot[:, 0].mean())
    skin = Skin(foot, idx)
    ring, out = outline(foot, side)
    mid = ring.mean(0)
    n = len(ring)
    k = np.arange(n)
    nxt = (k + 1) % n
    uv = {key: (x / N, 1 - y / N) for key, (x, y) in TONES.items()}
    x0, z0 = ring.min(0)
    x1, z1 = ring.max(0)
    ix, iy, iw, ih = INSOLE

    def sole_uv(p):
        u = ix + 3 + (p[:, 1] - z0) / (z1 - z0) * (iw - 6)
        v = iy + 3 + ((p[:, 0] - mid[0]) * side + (x1 - x0) / 2) / (x1 - x0) * (ih - 6)
        return np.c_[u / N, 1 - np.clip(v, iy + 2, iy + ih - 2) / N]

    ccw = np.sign(np.sum(ring[k, 0] * ring[nxt, 1] - ring[nxt, 0] * ring[k, 1]))
    order = (lambda a, b, c: np.c_[a, b, c]) if ccw > 0 else (lambda a, b, c: np.c_[a, c, b])
    # palmilha, 1,6 mm para dentro da quina
    flat = ring - out * 0.0016
    parts.add(np.vstack([np.c_[flat[:, 0], np.full(n, SOLE), flat[:, 1]], [[mid[0], SOLE, mid[1]]]]),
              np.vstack([sole_uv(flat), sole_uv(mid[None])]), np.tile([0, 1, 0], (n + 1, 1)), order(np.full(n, n), nxt, k), bone)
    # quina boleada, lateral, friso e rodapé: [recuo, altura, inclinação da normal]
    sides = [(0.0016, SOLE, 1.6), (0.0004, SOLE - 0.0008, 0.7), (0, SOLE - 0.0022, 0.0), (0, 0.0078, 0.0), (0.0004, 0.0072, 0.0), (0.0004, 0.0058, 0.0), (0, 0.0052, 0.0), (0.0008, 0.0, -0.3)]
    for (ia, ya, na), (ib, yb, nb) in zip(sides, sides[1:]):
        pa, pb = ring - out * ia, ring - out * ib
        tone = 'line' if ya < 0.0075 and yb > 0.0055 else 'white'
        parts.add(np.vstack([np.c_[pa[:, 0], np.full(n, ya), pa[:, 1]], np.c_[pb[:, 0], np.full(n, yb), pb[:, 1]]]), uv[tone],
                  np.vstack([np.c_[out[:, 0], np.full(n, na), out[:, 1]], np.c_[out[:, 0], np.full(n, nb), out[:, 1]]]),
                  np.vstack([order(k, nxt, k + n), order(nxt, nxt + n, k + n)]), bone)
    # vão do dedão: vale mais fundo da pele entre 1,5 e 5 cm do lado de dentro, a 3 cm da ponta
    toe_z = foot[:, 2].max() - 0.04
    inside = foot[foot[:, 2] > toe_z][:, 0]
    edge = inside.min() if side > 0 else inside.max()
    lane = edge + side * np.linspace(0.024, 0.046, 23)
    gap = lane[np.argmin([skin.at(x, toe_z) + 0.25 * abs(abs(x - edge) - 0.035) for x in lane])]
    post = np.array([gap, toe_z])
    knot = skin.at(*post) + 0.0035

    for s in (-1, 1):
        za = z0 + (z1 - z0) * (0.50 if s * side < 0 else 0.46)
        near = ring[np.argsort(np.abs(ring[:, 1] - za) + (np.sign(ring[:, 0] - mid[0]) != s) * 9)[:2]]
        anchor = np.array([near[:, 0].mean() - s * 0.0055, za])
        q = np.linspace(0, 1, 70)
        # leve barriga para a frente, como a tira de borracha moldada
        bow = np.sin(np.pi * q) * 0.006
        x = post[0] + (anchor[0] - post[0]) * q
        z = post[1] + (anchor[1] - post[1]) * q + bow
        y = np.array([skin.at(a, b) for a, b in zip(x, z)]) + 0.0022
        y[0], y[-1] = knot, SOLE - 0.001
        run = np.r_[0, np.cumsum(np.hypot(np.diff(x), np.diff(z)))]
        y = taut(run, y)
        path = np.c_[x, y, z]
        seg = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]
        t = np.linspace(0, seg[-1], 17)
        path = np.c_[[np.interp(t, seg, path[:, i]) for i in range(3)]].T
        m = len(path)
        # normal da pele no caminho, medida em 1 cm e alisada
        e = 0.007
        up = np.array([[skin.at(a - e, c) - skin.at(a + e, c), 2 * e, skin.at(a, c - e) - skin.at(a, c + e)] for a, _, c in path])
        up /= np.linalg.norm(up, axis=1, keepdims=True)
        up[-3:] = up[-4]
        for _ in range(5):
            up[1:-1] = (up[:-2] + 2 * up[1:-1] + up[2:]) / 4
        along = np.gradient(path, axis=0)
        along /= np.linalg.norm(along, axis=1, keepdims=True)
        across = np.cross(along, up)
        across /= np.linalg.norm(across, axis=1, keepdims=True)
        up = np.cross(across, along)
        w = t / t[-1]
        half = np.interp(w, [0, 0.12, 0.5, 0.85, 1], [0.0036, 0.0042, 0.0074, 0.0066, 0.005])
        tall = np.interp(w, [0, 0.5, 1], [0.0042, 0.0036, 0.0042])
        prof = [(-1, 0), (-0.86, 0.62), (-0.45, 0.95), (0, 1), (0.45, 0.95), (0.86, 0.62), (1, 0)]
        verts, nors = [], []
        for a, b in prof:
            v = path + across * (half * a)[:, None]
            lift = np.array([max(0, skin.at(p[0], p[2]) + 0.0004 - p[1]) if 0 < i < m - 2 else 0 for i, p in enumerate(v)])
            v[:, 1] += np.minimum(lift, 0.006) * (1 if b else 0.6)
            verts.append(v + up * (tall * b)[:, None])
            nors.append(across * a * 0.9 + up * (b + 0.15))
        verts, nors = np.vstack(verts), np.vstack(nors)
        c = len(prof)
        quad = np.array([[[j * m + i, j * m + i + 1, (j + 1) * m + i], [j * m + i + 1, (j + 1) * m + i + 1, (j + 1) * m + i]] for j in range(c - 1) for i in range(m - 1)]).reshape(-1, 3)
        f = np.cross(verts[quad[:, 1]] - verts[quad[:, 0]], verts[quad[:, 2]] - verts[quad[:, 0]])
        flip = (f * nors[quad[:, 0]]).sum(1) < 0
        quad[flip] = quad[flip][:, ::-1]
        parts.add(verts, uv['white'], nors, quad, bone)
    # pino entre os dedos e o nó arredondado de onde saem as tiras
    r = 8
    ang = np.arange(r) / r * 2 * np.pi
    circle = np.c_[np.cos(ang), np.zeros(r), np.sin(ang)]
    rows = [(0.0030, SOLE - 0.001, 0.0), (0.0030, knot - 0.001, 0.0), (0.0052, knot + 0.0012, 0.2), (0.0042, knot + 0.0038, 1.0), (0.0004, knot + 0.0050, 6.0)]
    pos = np.vstack([circle * rad + [post[0], h, post[1]] for rad, h, _ in rows])
    nor = np.vstack([circle + [0, lean, 0] for _, _, lean in rows])
    quad = np.array([[[j * r + i, (j + 1) * r + i, j * r + (i + 1) % r], [j * r + (i + 1) % r, (j + 1) * r + i, (j + 1) * r + (i + 1) % r]] for j in range(len(rows) - 1) for i in range(r)]).reshape(-1, 3)
    parts.add(pos, uv['white'], nor, quad, bone)
    return ring


def rubber(out, nm, foot, ring):
    """
    Pinta o canto do atlas: borracha branca, friso cinza-claro e a palmilha de grãos de arroz
    (4,2 × 2,1 mm, fiadas alternadas), escurecida onde o pé encosta.
    """
    x0, y0, x1, y1 = CORNER
    out[y0:y1, x0:x1] = [233, 233, 229]
    nm[y0:y1, x0:x1] = [128, 128, 255]
    ix, iy, iw, ih = INSOLE
    out[iy:iy + 26, 992:1018] = [236, 236, 233]
    out[iy + 30:iy + 56, 992:1018] = [176, 178, 178]
    v, u = np.mgrid[0:ih * 4, 0:iw * 4] / 4
    row = np.floor(v / 1.5)
    a = ((u + (row % 2) * 1.5) % 3 - 1.5) / 1.35
    b = (v % 1.5 - 0.75) / 0.66
    grain = np.clip(1 - a * a - b * b, 0, 1) ** 0.5
    small = lambda g: g.reshape(ih, 4, iw, 4).mean((1, 3))
    g = small(grain)
    # sombra de contato: distância até a sola do pé, em planta
    z0, z1 = ring[:, 1].min(), ring[:, 1].max()
    wx = ring[:, 0].max() - ring[:, 0].min()
    side = np.sign(foot[:, 0].mean())
    fu = 3 + (foot[:, 2] - z0) / (z1 - z0) * (iw - 6)
    fv = 3 + ((foot[:, 0] - ring[:, 0].mean()) * side + wx / 2) / wx * (ih - 6)
    low = foot[:, 1] < SOLE + 0.02
    im = Image.new('L', (iw, ih))
    from PIL import ImageDraw
    ImageDraw.Draw(im).polygon([tuple(p) for p in hull(np.c_[fu, fv][low])], fill=255)
    press = np.asarray(im.filter(ImageFilter.GaussianBlur(5))).astype(float) / 255
    tone = (0.86 + 0.14 * g) * (1 - 0.30 * press)
    out[iy:iy + ih, ix:ix + iw] = np.array([240, 240, 236.0]) * tone[..., None]
    dy, dx = np.gradient(g)
    nm[iy:iy + ih, ix:ix + iw] = np.clip(np.dstack([128 - dx * 150, 128 + dy * 150, np.full_like(g, 236)]), 0, 255)


def main(folder):
    folder = Path(folder)
    meta, v = read(folder / 'visitante.bin')
    if 'alvinegra' in meta['roupa']:
        sys.exit('visitante já está vestido; rode lote.py para voltar ao original')
    _, h = read(folder / 'h5.bin')
    im = Image.open(folder / 'visitante.webp').convert('RGBA')
    alpha = np.asarray(im)[..., 3].copy()
    rgb = np.asarray(im)[..., :3].astype(float)
    skin5 = Image.open(folder / 'h5.webp').convert('RGB')
    body5 = np.asarray(skin5.resize((N, N), Image.LANCZOS)).astype(float)

    out = dress(rgb, v)

    # ---- malha: saem as canelas e o tênis, entram as pernas do h5 da barra da bermuda ao chão ----
    def share(mesh):
        return mesh['uv'][mesh['idx']].mean(1) * [N, -N] + [0, N], mesh['pos'][mesh['idx']].mean(1)

    c, p = share(v)
    limb = (c[:, 0] < 200) | ((c[:, 0] > 440) & (c[:, 0] < 640))
    gone = (p[:, 1] < 0.17) | ((p[:, 1] < 0.53) & limb & (c[:, 1] > 262) & (c[:, 1] < 444))
    c, p = share(h)
    legs = p[:, 1] < 0.55
    body = v['idx'][~gone]
    feet = h['idx'][legs]

    # pele bronzeada: braços, pernas e rosto no mesmo tom
    TAN = np.array([197, 140, 110.0])
    cover = np.isfinite(bake(h, legs)[..., 0]) & ~np.isfinite(bake(v, ~gone)[..., 0])
    tone = np.median(body5[cover], axis=0)
    out[cover] = np.clip(body5[cover] * (TAN / tone), 0, 255)
    for box in ((0, 640, 134, 1024), (506, 640, 640, 1024), (134, 640, 200, 740), (440, 640, 506, 740)):
        x0, y0, x1, y1 = box
        a = out[y0:y1, x0:x1]
        lit = (luma(a) > 60) & ~cover[y0:y1, x0:x1]
        m = a[lit].mean(0) if lit.any() else TAN
        a[lit] = np.clip(a[lit] * (TAN / m) ** 0.92, 0, 255)
    tan(out, (640, 0, 1024, 470), TAN * [1.04, 1.06, 1.08], only_skin=True)
    alpha[cover] = 255

    parts = Parts()
    used = np.unique(body)
    remap = np.full(len(v['pos']), -1)
    remap[used] = np.arange(len(used))
    mesh = {k: v[k][used].copy() for k in ('pos', 'uv', 'nor', 'bones', 'w0')}
    fu = np.unique(feet)
    fmap = np.full(len(h['pos']), -1)
    fmap[fu] = np.arange(len(fu)) + len(used)
    fp = h['pos'][fu].copy()
    # o pé sobe a espessura da sola; a canela absorve a diferença até o joelho
    fp[:, 1] += SOLE * (1 - smooth(0.09, 0.42, fp[:, 1]))
    local = np.full(len(h['pos']), -1)
    local[fu] = np.arange(len(fu))
    rings = {}
    for bone, s in ((13, 1), (16, -1)):
        mine = local[feet[(np.sign(h['pos'][feet][:, :, 0].mean(1)) == s) & (h['pos'][feet][:, :, 1].mean(1) < 0.14)]]
        near = np.unique(mine)
        back = np.full(len(fu), -1)
        back[near] = np.arange(len(near))
        rings[s] = (fp[near], slipper(parts, fp[near], back[mine], bone))
    nm = np.asarray(Image.open(folder / 'visitante-n.webp').convert('RGB')).astype(float)
    nm[cover] = [128, 128, 255]
    rubber(out, nm, *rings[1])
    x0, y0, x1, y1 = CORNER
    alpha[y0:y1, x0:x1] = 255
    Image.fromarray(np.dstack([np.clip(out, 0, 255).astype('u1'), alpha]), 'RGBA').save(folder / 'visitante.webp', quality=90, method=6)
    Image.fromarray(nm.astype('u1')).save(folder / 'visitante-n.webp', quality=88, method=6)

    add = {'pos': fp, 'uv': h['uv'][fu], 'nor': h['nor'][fu], 'bones': h['bones'][fu], 'w0': h['w0'][fu]}
    base = len(used) + len(fu)
    extra = {k: np.concatenate(a) for k, a in parts.v.items()}
    lod = {k: np.concatenate([mesh[k], add[k], extra[k]]) for k in mesh}
    lod['idx'] = np.concatenate([remap[body], fmap[feet], np.concatenate(parts.idx) + base])
    head = {k: a for k, a in meta.items() if k not in ('bbox', 'lods')}
    head['roupa'] = 'polo alvinegra listrada, bermuda preta, chinelo branco'
    (folder / 'visitante.bin').write_bytes(gnt.pack(head, [lod]))

    # ---- sunga do h5: preta com duas faixas brancas, sem marca ----
    a = np.asarray(skin5).astype(float).copy()
    H = a.shape[0]
    g = luma(a)
    for x0, x1 in ((0, 100), (220, 320)):
        s = np.s_[int(20 * H / 512):int(75 * H / 512), int(x0 * H / 512):int(x1 * H / 512)]
        dark = (a[s][..., 2] > a[s][..., 0] - 8)
        yy, xx = np.mgrid[s]
        cx = (x0 + 44 if x0 < 100 else x1 - 44) * H / 512
        band = np.clip(1.2 - np.abs(np.abs(xx - cx) - 5), 0, 1)
        tone = BLACK * (0.75 + 0.5 * np.clip(g[s], 0, 90)[..., None] / 90) * (1 - band[..., None]) + WHITE * band[..., None]
        a[s] = np.where(dark[..., None], tone, a[s])
    Image.fromarray(np.clip(a, 0, 255).astype('u1')).save(folder / 'h5.webp', quality=86, method=6)
    index = json.loads((folder / 'index.json').read_text())
    for item in index:
        if item['id'] == 'visitante':
            size = {k: (folder / f).stat().st_size for k, f in (('bin', 'visitante.bin'), ('webp', 'visitante.webp'), ('normal', 'visitante-n.webp'))}
            item.update(roupa=head['roupa'], triangulos=[len(lod['idx'])], vertices=[len(lod['pos'])], bytes={**size, 'total': sum(size.values())})
        elif item['id'] == 'h5':
            item['roupa'] = 'sunga preta com faixas brancas, descalço'
            item['bytes'].update(webp=(folder / 'h5.webp').stat().st_size, total=item['bytes']['bin'] + (folder / 'h5.webp').stat().st_size)
    print('triângulos', len(lod['idx']), 'vértices', len(lod['pos']))
    (folder / 'index.json').write_text(json.dumps(index, ensure_ascii=False, indent=1) + '\n')


if __name__ == '__main__':
    main(sys.argv[1])
