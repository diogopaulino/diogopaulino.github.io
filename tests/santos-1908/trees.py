"""Árvores da Mata Atlântica, do mangue e das praças, prontas para cartões que encaram a câmera.

  python3 -I tests/santos-1908/trees.py <pasta labs/santos-1908/assets>

Cada árvore cresce galho a galho, recebe folhas nos ramos finos e é desenhada de lado, em
projeção ortogonal. A luz é guardada em seis direções (direita, esquerda, alto, frente, trás e
céu), com a sombra que a própria copa projeta, então o sol da cena ilumina o cartão de verdade.

  arvores.webp      cor + alfa, 4 espécies (linhas) x 4 indivíduos (colunas)
  arvores_luz.webp  metade de cima: R direita, G esquerda, B alto; metade de baixo: R frente, G trás, B céu
"""
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image

CELL, SS = 384, 3
VOX = 64
SPECIES = ['figueira', 'canela', 'palmeira', 'mangue']


def unit(v):
    return v / np.maximum(1e-9, np.linalg.norm(v, axis=-1, keepdims=True))


def basis(d, rnd):
    a = unit(np.cross(d, rnd.normal(size=3)))
    return a, np.cross(d, a)


def broadleaf(rnd, kind):
    """Devolve segmentos (a, b, raio) e folhas (centro, normal, eixo, tamanho, tom), com altura ~1."""
    segs, tips = [], []
    par = dict(figueira=dict(trunk=.2, spread=.66, up=.22, first=7, r=.024, lv=6, k=.74),
               canela=dict(trunk=.36, spread=.56, up=.4, first=7, r=.015, lv=6, k=.7),
               mangue=dict(trunk=.1, spread=.7, up=.3, first=7, r=.011, lv=6, k=.74))[kind]

    def grow(p, d, ln, r, lv):
        n = 3
        for i in range(n):
            d = unit(d + rnd.normal(size=3) * .13 + np.array([0, .05, 0]))
            q = p + d * ln / n
            segs.append((p, q, r * (1 - .25 * i / n)))
            p = q
            if lv >= par['lv'] - 1:
                tips.append((p, d, lv))
        if lv >= par['lv']:
            return
        m = 2 + (rnd.random() < .75)
        a0 = rnd.random() * 6.28
        a, b = basis(d, rnd)
        for i in range(m):
            t = a0 + i * 6.283 / m + rnd.normal() * .3
            s = par['spread'] * (.75 + rnd.random() * .5)
            e = unit(d * (1 - s * .55) + (a * np.cos(t) + b * np.sin(t)) * s + np.array([0, par['up'] * .28, 0]))
            grow(p, e, ln * par['k'] * (.8 + rnd.random() * .4), r * .54, lv + 1)

    if kind == 'mangue':
        for i in range(7):
            t = i * .9 + rnd.random()
            foot = np.array([np.cos(t), 0, np.sin(t)]) * (.1 + rnd.random() * .12)
            top = np.array([0, .13 + rnd.random() * .08, 0])
            arc = [foot + (top - foot) * np.array([u, np.sin(u * 1.571) ** .8, u]) for u in np.linspace(0, 1, 9)]
            segs.extend((arc[j], arc[j + 1], .0035) for j in range(8))
    base = np.zeros(3)
    d = unit(np.array([rnd.normal() * .08, 1, rnd.normal() * .08]))
    top = base + d * par['trunk']
    for j in range(8):
        u = j / 8
        segs.append((base + d * par['trunk'] * u, base + d * par['trunk'] * (u + .125), par['r'] * (1 + .7 * (1 - u) ** 4)))
    a, b = basis(d, rnd)
    for i in range(par['first']):
        t = i * 6.283 / par['first'] + rnd.normal() * .25
        s = par['spread'] * (.35 if i == 0 else 1.05)
        e = unit(d * (1.1 - s * .6) + (a * np.cos(t) + b * np.sin(t)) * s)
        grow(top - d * rnd.random() * par['trunk'] * .4, e, (.16 if kind != 'canela' else .15) * (.85 + rnd.random() * .3), par['r'] * .66, 2)
    P = np.array([t[0] for t in tips])
    D = np.array([t[1] for t in tips])
    per = max(10, int((52000 if kind != 'mangue' else 40000) / len(P)))
    k = np.repeat(np.arange(len(P)), per)
    n = len(k)
    off = rnd.normal(size=(n, 3)) * np.array([.03, .017, .03])
    c = P[k] + off
    N = unit(rnd.normal(size=(n, 3)) * .55 + np.array([0, 1., 0]) + unit(off) * .35)
    ax = unit(np.cross(N, rnd.normal(size=(n, 3))) + D[k] * .4)
    size = .0125 * (.7 + .6 * rnd.random(n))
    tone = np.repeat(rnd.random(len(P)), per) * .6 + rnd.random(n) * .4
    return segs, c, N, ax, size, tone


def palm(rnd, kind):
    segs, C, NN, AX, SZ, TN = [], [], [], [], [], []
    lean = rnd.normal(size=2) * .05
    pts = [np.array([lean[0] * t * t, t * .6, lean[1] * t * t]) for t in np.linspace(0, 1, 9)]
    for i in range(8):
        segs.append((pts[i], pts[i + 1], 0.0095 * (1.25 - .45 * i / 8)))
    crown = pts[-1]
    segs.append((crown, crown + [0, .055, 0], .011))
    crown = crown + [0, .05, 0]
    nf = 19
    for i in range(nf):
        t = i * 2.39996 + rnd.normal() * .12
        rise = 1.15 - 1.65 * (i / nf) + rnd.normal() * .08
        d = unit(np.array([np.cos(t), rise, np.sin(t)]))
        side = unit(np.cross(d, [0, 1, 0]))
        p, L = crown.copy(), .3 * (.85 + rnd.random() * .25)
        m = 46
        for j in range(m):
            d = unit(d + np.array([0, -.052 - .02 * j / m, 0]))
            q = p + d * L / m
            segs.append((p, q, .0028 * (1 - .8 * j / m)))
            w = np.sin(np.pi * min(1, (j + 3) / m * .93)) ** .7 * .1
            up = unit(np.cross(side, d))
            for s in (-1, 1):
                for u in (.18, .42, .66, .9):
                    ax = unit(side * s * .85 + d * .55 - np.array([0, .25 + .55 * u, 0]))
                    C.append(q + ax * w * u); AX.append(ax); NN.append(unit(up + side * s * .5)); SZ.append(w * .19); TN.append(.4 + .5 * rnd.random())
            p = q
    return segs, np.array(C), np.array(NN), np.array(AX), np.array(SZ), np.array(TN)


PAL = dict(figueira=((.026, .046, .014), (.085, .118, .034)), canela=((.032, .050, .017), (.125, .140, .046)),
           palmeira=((.022, .040, .012), (.080, .108, .032)), mangue=((.032, .050, .020), (.115, .130, .044)))


def tree(args):
    si, vi = args
    kind = SPECIES[si]
    rnd = np.random.default_rng(100 * si + vi + 7)
    segs, c, N, ax, size, tone = (palm if kind == 'palmeira' else broadleaf)(rnd, kind)
    a = np.array([s[0] for s in segs]); b = np.array([s[1] for s in segs]); r = np.array([s[2] for s in segs])
    lo = np.minimum(a.min(0), c.min(0)); hi = np.maximum(b.max(0), c.max(0))
    # quadro: base no pé do cartão, largura = altura
    H = hi[1] * 1.05
    W = max(H, 2.04 * max(-lo[0], hi[0]))
    scale = CELL * SS / W
    # amostras de superfície: folhas em losango abaulado, galhos em cilindro
    u, v = np.meshgrid(np.linspace(-1, 1, 41 if kind == 'palmeira' else 23), np.linspace(-1, 1, 11))
    keep = np.abs(v) <= (1 - np.abs(u) ** 1.8) + .05
    u, v = u[keep], v[keep]
    bi = np.cross(N, ax)
    narrow = .13 if kind == 'palmeira' else .46
    P = (c[:, None] + ax[:, None] * (u[None, :, None] * size[:, None, None]) + bi[:, None] * (v[None, :, None] * size[:, None, None] * narrow)).reshape(-1, 3)
    Q = np.repeat(unit(N + 0 * c)[:, None], len(u), 1) + bi[:, None] * (v[None, :, None] * .5)
    Q = unit(Q.reshape(-1, 3))
    T = np.repeat(tone, len(u))
    leaf = np.ones(len(P), bool)
    ln = np.linalg.norm(b - a, axis=1)
    BP, BN, BT, BO = [], [], [], []
    for i in range(len(segs)):
        n = int(max(6, ln[i] * scale * 1.2)); m = int(max(6, r[i] * scale * 6))
        t, w = np.meshgrid(np.linspace(0, 1, n), np.linspace(0, 6.283, m))
        d = (b[i] - a[i]) / max(1e-9, ln[i])
        e = unit(np.cross(d, [.3, .2, .9])); f = np.cross(d, e)
        nn = e * np.cos(w).ravel()[:, None] + f * np.sin(w).ravel()[:, None]
        BP.append(a[i] + d * ln[i] * t.ravel()[:, None] + nn * r[i]); BN.append(nn); BT.append(rnd.random(n * m)); BO.append(np.full(n * m, i))
    BP, BN, BT, BO = (np.concatenate(x) for x in (BP, BN, BT, BO))
    P = np.concatenate([P, BP]); Q = np.concatenate([Q, BN]); T = np.concatenate([T, BT]); leaf = np.concatenate([leaf, np.zeros(len(BP), bool)])
    # densidade de folha em voxels, para a sombra própria
    o = np.array([-W / 2, 0, -W / 2]); vs = W / VOX
    ijk = np.clip(((c - o) / vs).astype(int), 0, VOX - 1)
    rho = np.zeros((VOX,) * 3)
    np.add.at(rho, tuple(ijk.T), size ** 2 * narrow * 2.6 / vs ** 2 * .5)

    centre = np.concatenate([c, (a + b) / 2])
    owner = np.concatenate([np.repeat(np.arange(len(c)), len(u)), len(c) + BO])

    def through(d):
        """Fração de luz que chega a cada folha ou galho vinda de d."""
        d = unit(np.asarray(d, float)); tau = np.zeros(len(centre))
        for k in range(1, 46):
            q = ((centre + d * vs * (k * .8 + .4) - o) / vs).astype(int)
            ok = ((q >= 0) & (q < VOX)).all(1)
            tau[ok] += rho[tuple(q[ok].T)] * .8
        return np.exp(-tau)[owner]

    def lit(d):
        d = unit(np.asarray(d, float)); nl = Q @ d
        front = np.where(leaf, np.abs(nl) * np.where(nl * np.sign(Q[:, 2] + 1e-6) > 0, 1, .55), np.maximum(0, nl))
        return through(d) * front
    six = [lit(d) for d in ((1, .25, 0), (-1, .25, 0), (0, 1, 0), (0, .25, 1), (0, .25, -1))]
    sky = np.mean([through((np.cos(t) * s, y, np.sin(t) * s)) for y, s, m in ((.95, .3, 3), (.5, .86, 6), (.05, 1, 6)) for t in np.arange(m) * 6.283 / m], 0)
    d0, d1 = (np.array(x) for x in PAL[kind])
    k = np.clip(T * .75 + .15 + .25 * (P[:, 1] / H - .5), 0, 1)[:, None]
    col = d0 * (1 - k) + d1 * k
    dead = leaf & (T > .985)
    col[dead] = (.16, .10, .035)
    bark = np.array([.062, .054, .043]) * (.55 + .7 * T[:, None])
    col = np.where(leaf[:, None], col, bark)
    X = ((P[:, 0] + W / 2) * scale).astype(int); Y = (CELL * SS - 1 - P[:, 1] * scale).astype(int)
    ok = (X >= 0) & (X < CELL * SS) & (Y >= 0) & (Y < CELL * SS)
    idx = np.nonzero(ok)[0]
    idx = idx[np.argsort(P[idx, 2], kind='stable')]
    px = Y[idx] * CELL * SS + X[idx]
    buf = np.full((CELL * SS) ** 2, -1); buf[px] = idx
    hit = buf >= 0
    lay = np.stack([*(col.T), *six, sky], 1)
    img = np.zeros((len(buf), 9)); img[hit] = lay[buf[hit]]
    img = np.concatenate([img, hit[:, None].astype(float)], 1).reshape(CELL * SS, CELL * SS, 10)
    img = img.reshape(CELL, SS, CELL, SS, 10).mean((1, 3))
    A = img[..., 9:]
    F = img[..., :9] / np.maximum(A, 1e-6)
    # cor sangra para fora da silhueta, para o mipmap não criar franja
    w = A.copy(); acc = F * w
    for s in (1, 2, 4, 8, 16, 32):
        g = sum(np.roll(acc, sh, (0, 1)) for sh in ((s, 0), (-s, 0), (0, s), (0, -s), (0, 0)))
        h = sum(np.roll(w, sh, (0, 1)) for sh in ((s, 0), (-s, 0), (0, s), (0, -s), (0, 0)))
        hole = (w[..., 0] < 1e-3) & (h[..., 0] > 1e-3)
        F[hole] = (g / np.maximum(h, 1e-6))[hole]
        w[hole] = 1; acc = F * w
    print(kind, vi, len(c), 'folhas', f'H {H:.2f} W {W:.2f} cobertura {A.mean():.2f}', flush=True)
    return F, A[..., 0], H / W


def main():
    out = Path(sys.argv[1])
    S = CELL * 4
    col, luz = np.zeros((S, S, 4)), np.zeros((S * 2, S, 3))
    with ProcessPoolExecutor() as ex:
        for n, (F, A, _) in enumerate(ex.map(tree, [(s, v) for s in range(4) for v in range(4)])):
            y, x = n // 4 * CELL, n % 4 * CELL
            col[y:y + CELL, x:x + CELL, :3] = F[..., :3]; col[y:y + CELL, x:x + CELL, 3] = A
            luz[y:y + CELL, x:x + CELL] = F[..., 3:6]; luz[S + y:S + y + CELL, x:x + CELL] = F[..., 6:9]
    srgb = lambda v: np.where(v <= .0031308, v * 12.92, 1.055 * np.maximum(v, 1e-9) ** (1 / 2.4) - .055)
    col[..., :3] = srgb(np.clip(col[..., :3], 0, 1))
    Image.fromarray((np.clip(col, 0, 1) * 255 + .5).astype('u1'), 'RGBA').save(out / 'arvores.webp', quality=82, alpha_quality=85, method=6, exact=True)
    # raiz quadrada: guarda melhor as sombras em 8 bits
    Image.fromarray((np.sqrt(np.clip(luz, 0, 1)) * 255 + .5).astype('u1')).resize((S // 4 * 3, S // 4 * 6), Image.LANCZOS).save(out / 'arvores_luz.webp', quality=80, method=6)
    for f in ('arvores.webp', 'arvores_luz.webp'):
        print(f, (out / f).stat().st_size // 1024, 'KB')


if __name__ == '__main__':
    main()
