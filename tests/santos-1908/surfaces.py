"""Superfícies PBR do lab santos-1908 que não existem na coleção fotográfica.

Uso: python3 -I surfaces.py <labs/shared/assets/tex> <saida> [nomes…]

Cada conjunto sai com três mapas que se repetem sem emenda:
  <nome>.webp    cor. O canal alfa diz quanto a tinta do objeto cobre o pixel (0 = ferrugem, tijolo à mostra…)
  <nome>_n.webp  normal (OpenGL, y para cima)
  <nome>_r.webp  oclusão (R) e rugosidade (G)
O desenho (tijolo, chapa rebitada, telha) vem de fórmulas em metros; o grão vem das fotos CC0 do Poly Haven
que já estão em labs/shared/assets/tex.
"""
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates

N = 1024
SRC, OUT = sys.argv[1], sys.argv[2]
rng = np.random.default_rng(1908)
Y, X = np.mgrid[0:N, 0:N] / N


def blur(a, s): return gaussian_filter(a, s, mode='wrap')


def noise(scale, seed, octaves=4, aspect=(1, 1)):
    """Ruído suave que se repete na borda, média 0 e desvio 1. `scale` = manchas por lado."""
    r = np.random.default_rng(seed)
    out = np.zeros((N, N))
    for o in range(octaves):
        s = N / (scale * 2 ** o) / 2.2
        a = gaussian_filter(r.standard_normal((N, N)), (s * aspect[0], s * aspect[1]), mode='wrap')
        out += a / a.std() * .55 ** o
    return out / out.std()


def photo(name, high=0, rot=False):
    im = Image.open(f'{SRC}/{name}/diff.jpg').convert('RGB').resize((N, N), Image.LANCZOS)
    a = np.asarray(im, float) / 255
    if rot: a = a.transpose(1, 0, 2)
    if high:
        g = a.mean(2)
        return g - blur(g, high)
    return a


def step(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)


def warp(a, dx, dy): return map_coordinates(a, [(np.arange(N)[:, None] + dy) % N, (np.arange(N)[None] + dx) % N], order=1, mode='grid-wrap')


def rgb(h): return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])


def lin(palette, k): return np.array([rgb(c) for c in palette])[k]


def save(name, col, mask, height, rough, size, ao=1.0):
    """`height` em metros; `size` = (largura, altura) do ladrilho em metros."""
    px, py = size[0] / N, size[1] / N
    gx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) / (2 * px)
    gy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) / (2 * py)
    n = np.dstack([-gx, gy, np.ones((N, N))])
    n /= np.linalg.norm(n, axis=2, keepdims=True)
    occ = 0
    for s in (3, 9, 22): occ = occ + np.clip((blur(height, s) - height) / (s * px), 0, .5)
    occ = np.clip(1 - ao * occ, .25, 1)
    f = np.clip(np.dstack([col, mask]), 0, 1)
    f[..., 3] = np.clip(f[..., 3], .004, 1)
    Image.fromarray((f * 255 + .5).astype('u1'), 'RGBA').save(f'{OUT}/{name}.webp', quality=80, method=6, exact=True)
    Image.fromarray((n * 127.5 + 128).clip(0, 255).astype('u1')).save(f'{OUT}/{name}_n.webp', quality=90, method=6)
    r = Image.fromarray((np.dstack([occ, rough.clip(.04, 1), np.zeros((N, N))]) * 255).astype('u1')).resize((512, 512), Image.BOX)
    r.save(f'{OUT}/{name}_r.webp', quality=74, method=6)
    print(name, 'cor média', (f[..., :3].mean((0, 1)) * 255).astype(int), 'máscara', round(float(mask.mean()), 2))


def bond(rows, cols, joint, size, header=False, seed=1, jitter=.0):
    """Alvenaria: id do bloco, distância à junta em metros e fileira. Com `header`, fileiras alternam comprido e topo."""
    wx = noise(26, seed, 3) * .0009 + noise(7, seed + 1, 2) * .001
    wy = noise(26, seed + 2, 3) * .0009 + noise(5, seed + 3, 2) * .0008
    v = (Y + wy) * rows
    row = np.floor(v).astype(int) % rows
    fy = v - np.floor(v)
    c = np.where((row % 2 == 0) | (not header), cols, cols * 2)
    off = np.where(row % 2 == 0, 0, .25 if header else .5)
    off = off + np.random.default_rng(seed + 9).uniform(-jitter, jitter, rows)[row]
    u = (X + wx) * c + off
    k = np.floor(u).astype(int) % c
    fx = u - np.floor(u)
    dx = np.minimum(fx, 1 - fx) * size[0] / c
    dy = np.minimum(fy, 1 - fy) * size[1] / rows
    r = .006
    d = np.where((dx < r) & (dy < r), r - np.hypot(r - dx, r - dy), np.minimum(dx, dy))
    return row * 97 + k, d - joint / 2, row, fx, fy


def per(ids, seed, lo=0., hi=1.):
    return np.random.default_rng(seed).uniform(lo, hi, 20000)[ids]


def grime(seed, power=1.):
    """Escorrido de chuva: estrias verticais que nascem e somem."""
    s = noise(30, seed, 3, (14, 1)) * .6 + noise(5, seed + 1, 3, (3, 1)) * .6
    return step(.2, 1.9, s) * power


def brick():
    size = (2., 2.)
    ids, d, *_ = bond(26, 8, .011, size, True, 11, .03)
    m = step(-.001, .0025, d)
    grain = photo('castle_brick_02_white', 5) * 1.0 + photo('rough_plaster_03', 4) * .6
    pal = lin(['#8a4330', '#97492f', '#7a3a2c', '#a4573a', '#6b3530', '#9c5138', '#83402f', '#b0674a'], (per(ids, 3) * 8).astype(int))
    c = pal * per(ids, 4, .8, 1.14)[..., None] * (1 + noise(60, 5, 3) * .05 + grain * .9)[..., None]
    pits = step(1.6, 2.4, noise(120, 8, 2))
    c *= (1 - .35 * pits)[..., None]
    mortar = rgb('#a99c88') * (1 + photo('rough_plaster_03', 6) * .8 + noise(8, 7) * .07)[..., None]
    c = c * m[..., None] + mortar * (1 - m)[..., None]
    c *= (1 - .32 * grime(20))[..., None]
    salt = step(1.1, 2.6, noise(5, 23, 5))
    c = c * (1 - .3 * salt[..., None]) + rgb('#cfc4b4') * .3 * salt[..., None]
    h = m * (.006 + per(ids, 6, -.0012, .0012)) + grain * .0035 - pits * .0015 * m + blur(noise(90, 9, 2), 1) * .0003
    save('tijolo', c, m * .85 + .1, h, .86 + .08 * (1 - m) + noise(40, 10) * .02, size)


def granite():
    size = (3.2, 2.)
    ids, d, *_ = bond(4, 3, .014, size, False, 31, .12)
    m = step(-.002, .006, d)
    r = np.random.default_rng(5)
    sp = lambda s, q: (gaussian_filter(r.standard_normal((N, N)), s, mode='wrap') > q)
    a = gaussian_filter(r.standard_normal((N, N)), 1.1, mode='wrap'); a /= a.std()
    b = gaussian_filter(r.standard_normal((N, N)), 1.6, mode='wrap'); b /= b.std()
    c = np.ones((N, N, 1)) * rgb('#8f8a80') * (1 + a * .1)[..., None]
    c = np.where((b > 1.3)[..., None], rgb('#4d4a46'), c)
    c = np.where((b < -1.35)[..., None], rgb('#b7aea0'), c)
    tone = per(ids, 6, .82, 1.12)[..., None] * np.stack([per(ids, 7, .98, 1.05), np.ones((N, N)), per(ids, 8, .93, 1.02)], -1)
    chisel = noise(70, 33, 2, (.6, 2.2)) * .5 + noise(18, 34, 4)
    c = c * tone * (1 + chisel * .045)[..., None]
    c = c * m[..., None] + rgb('#6d675c') * (1 + noise(60, 35) * .1)[..., None] * (1 - m)[..., None]
    c *= (1 - .3 * grime(36) - .1 * step(.3, 1.8, noise(4, 37)))[..., None]
    h = m * (.014 + per(ids, 9, -.003, .003)) + chisel * .0011 + a * .0002
    save('granito', c, np.full((N, N), .75), h, .78 + a * .03 + (1 - m) * .12, size)


def zinc():
    size = (1.52, 2.4)
    waves = 20
    ph = X * waves
    prof = np.cos(ph * 2 * np.pi)
    sheet = (X * 2) % 1
    lap = step(.985, 1., sheet) + (1 - step(0, .012, sheet))
    ylap = (Y * 1) % 1
    edge = np.exp(-ylap / .004) + step(.997, 1, ylap)
    rust = photo('rusty_metal_02')
    flake = noise(9, 41, 5)
    low = (1 - prof) * .5
    k = step(.7, 2.6, flake + low * .8 + np.exp(-ylap * 9) * 1.3 + lap * .5 + noise(60, 47, 2) * .25)
    spangle = noise(46, 42, 2)
    zc = rgb('#a7aaa8') * (1 + spangle * .035 + noise(5, 43, 4) * .06)[..., None]
    zc *= (1 - .22 * grime(44) - .12 * low)[..., None]
    rc = lin(['#6b4630', '#7a5238', '#574030'], np.clip((noise(24, 45) + 1.5).astype(int), 0, 2)) * (1 + photo('rusty_metal_02', 6) * 1.2)[..., None]
    k = k[..., None]
    c = zc * (1 - k * .7) + rc * k * .7
    nails = np.zeros((N, N))
    for yy in (.04, .5, .96):
        for i in range(0, waves, 3):
            nails = np.maximum(nails, np.exp(-(((X - (i + .0) / waves + .5) % 1 - .5) * size[0]) ** 2 / .00003 - ((Y - yy) * size[1]) ** 2 / .00003))
    c *= (1 - .5 * nails)[..., None]
    h = prof * .009 + (lap * .0015) + edge * .0015 + nails * .004 + noise(6, 46) * .0007
    save('zinco', c, 1 - k[..., 0] * .8, h, .46 + k[..., 0] * .42 + spangle * .02, size, .6)


def hull():
    size = (7.2, 4.8)
    rows = 4
    v = Y * rows; row = np.floor(v).astype(int); fy = v - row
    off = np.array([0, .47, .21, .72])[row]
    u = X * 1 + off; fx = u - np.floor(u)
    py = 4.8 / rows
    dy, dx = fy * py, np.minimum(fx, 1 - fx) * 7.2
    lap = step(.0, .010, dy) * (row % 2) + (1 - row % 2) * (1 - step(py - .01, py, dy))
    # rebites: fileira dupla nas costuras e nos topos, passo de 11 cm
    riv = np.zeros((N, N))
    sx, sy = 7.2 / N, 4.8 / N
    def rivets(cx, cy, r=.011):
        nonlocal riv
        i, j = int(round(cx / sx)), int(round(cy / sy))
        w = 4
        yy, xx = np.mgrid[-w:w + 1, -w:w + 1]
        q = np.exp(-((xx * sx) ** 2 + (yy * sy) ** 2) / (2 * r * r * .5))
        ii, jj = (i + xx) % N, (j + yy) % N
        riv[jj, ii] = np.maximum(riv[jj, ii], q)
    for r_ in range(rows):
        for x_ in np.arange(0, 7.2, .1125):
            rivets(x_, r_ * py + .045); rivets(x_ + .056, r_ * py + .1); rivets(x_, (r_ + 1) * py - .045)
        for y_ in np.arange(.15, py - .1, .1):
            for s in (-.05, .05): rivets((-[0, .47, .21, .72][r_] * 7.2 + s) % 7.2, r_ * py + y_)
    dent = noise(5, 51, 3) * .0035
    seam = np.exp(-dy / .012) + np.exp(-dx / .01)
    src = np.clip(riv * .9 + seam * .8, 0, 1) * step(.1, 1.3, noise(12, 52, 4))
    run = np.zeros((N, N)); acc = np.zeros(N)
    for _ in range(2):
        for j in range(N): acc = np.maximum(acc * .986, src[j]); run[j] = acc
    run = blur(run, .8) * step(-.6, 1.4, noise(50, 53, 2, (10, 1)))
    chip = step(1.5, 2.1, noise(20, 54, 5) + seam * .5)
    k = np.clip(run * .55 + chip * .75, 0, 1)
    rc = (rgb('#7a4326') * (1 + noise(30, 55)[..., None] * .16) * (1 + photo('rusty_metal_02', 5)[..., None]))
    pc = np.ones((N, N, 3)) * (.86 + noise(6, 56, 5) * .055 + photo('rough_plaster_03', 8) * .22)[..., None]
    salt = step(.6, 2.3, noise(16, 57, 4, (4, 1))) * .18
    c = pc * (1 - k[..., None]) + rc * k[..., None]
    c = c * (1 - salt[..., None] * .6) + rgb('#9b9a92') * salt[..., None] * .6
    h = dent + lap * .010 + riv * .006 + chip * -.0006 + noise(70, 58, 2) * .0002
    save('costado', c, np.clip(1 - k - salt * .5, 0, 1), h, .52 + k * .38 + noise(12, 59) * .05 + salt * .5, size, .8)


def burlap():
    size = (.44, .44)
    t = 88
    wx = noise(9, 61, 3) * .004; wy = noise(9, 62, 3) * .004
    u, v = (X + wx) * t, (Y + wy) * t
    iu, iv = np.floor(u).astype(int) % t, np.floor(v).astype(int) % t
    fu, fv = u % 1 - .5, v % 1 - .5
    tu, tv = per(iu, 63, .33, .5), per(iv + 300, 64, .33, .5)
    over = (iu + iv) % 2 == 0
    a = np.sqrt(np.clip(1 - (fu / tu) ** 2, 0, 1)); b = np.sqrt(np.clip(1 - (fv / tv) ** 2, 0, 1))
    wave = np.cos(np.pi * fv) * .5 + .5; wave2 = np.cos(np.pi * fu) * .5 + .5
    ha = a * (.5 + np.where(over, .5, -.35) * wave); hb = b * (.5 + np.where(over, -.35, .5) * wave2)
    h = np.maximum(ha, hb); warpy = ha > hb
    fib = noise(180, 65, 2, (3, .7)) * warpy + noise(180, 66, 2, (.7, 3)) * ~warpy
    col = rgb('#a88a5f') * (.62 + h * .5 + fib * .05)[..., None] * np.where(warpy, per(iu, 67, .86, 1.1), per(iv, 68, .86, 1.1))[..., None]
    col *= (1 + noise(3, 69, 4) * .07)[..., None]
    col = col * (1 - .4 * (h < .12))[..., None]
    save('juta', col, np.ones((N, N)), h * .0011 + noise(4, 70, 3) * .0012, .9 + fib * .02, size)


def deck():
    size = (2.08, 4.16)
    p = 16
    u = X * p; k = np.floor(u).astype(int) % p; fx = u - np.floor(u)
    d = np.minimum(fx, 1 - fx) * .13
    grain = photo('oak_wood_planks', 14, True); weather = photo('weathered_brown_planks', 10, True)
    sh = (per(k, 71) * N).astype(int)
    g = grain[(np.arange(N)[:, None] + sh) % N, np.arange(N)[None]]
    w = weather[(np.arange(N)[:, None] + sh * 3) % N, np.arange(N)[None]]
    butt = np.abs(((Y + per(k, 72)) % 1) - .5) * 4.16
    base = lin(['#8f8371', '#857a69', '#7b7060', '#988b77'], (per(k, 73) * 4).astype(int)) * per(k, 74, .88, 1.1)[..., None]
    c = base * (1 + g * 1.3 + w * .7 + noise(4, 75, 4, (3, 1)) * .06)[..., None]
    seam = 1 - step(.0025, .0045, np.minimum(d, butt * 1.4))
    plug = np.zeros((N, N))
    for yy in np.arange(.08, 1, .16):
        for s in (.25, .75): plug = np.maximum(plug, (np.hypot((fx - s) * .13, ((Y - yy - per(k, 76, 0, .1) + .5) % 1 - .5) * 4.16) < .008) * 1.)
    c = c * (1 - .22 * blur(plug, .7))[..., None]
    c = c * (1 - seam)[..., None] + rgb('#231f1b') * seam[..., None]
    c *= (1 - .2 * step(.4, 2, noise(5, 77, 4)))[..., None]
    h = (1 - seam) * .0035 - np.abs(fx - .5) ** 3 * .006 + g * .002 + w * .0012
    save('conves', c, np.ones((N, N)), h, .8 + seam * .1 + noise(9, 78) * .03, size)


def roof(name, cols, rows, size, prof, seed, palette):
    """Telhado cerâmico: `prof(fx, fy, k)` dá a altura da peça em metros; fy cresce para o beiral."""
    jx = noise(8, seed, 2) * .0015
    v = Y * rows; row = np.floor(v).astype(int) % rows; fy = v - np.floor(v)
    r = np.random.default_rng(seed)
    u = (X + jx) * cols; k = np.floor(u).astype(int) % cols; fx = u - np.floor(u)
    ids = row * 53 + k
    fy2 = np.clip(fy + per(ids, seed + 1, -.05, .05), 0, 1)
    h = prof(fx, fy2, ids) + per(ids, seed + 2, -.003, .003)
    grain = photo('rough_plaster_03', 5)
    c = lin(palette, (per(ids, seed + 3) ** 1.2 * len(palette)).astype(int)) * per(ids, seed + 4, .8, 1.12)[..., None]
    c *= (1 + grain * .9 + noise(70, seed + 5, 3) * .05)[..., None]
    lichen = step(.7, 1.9, noise(22, seed + 6, 5) + noise(3, seed + 7, 3) * .7)
    c = c * (1 - lichen * .55)[..., None] + lin(['#4b463c', '#6a6650', '#8b8671'], np.clip((noise(40, seed + 8) + 1.5).astype(int), 0, 2)) * lichen[..., None] * .55
    under = np.exp(-fy / .05)
    c *= (1 - .55 * under - .25 * step(.2, 1.6, noise(4, seed + 9, 4)))[..., None]
    save(name, c, 1 - lichen * .4, h + grain * .0015, .82 + lichen * .1, size, .9)


def marselha():
    def prof(x, y, _):
        flat = .006 * np.cos((x - .5) * 4 * np.pi) * step(.08, .2, x) * step(.08, .2, 1 - x)
        rib = .014 * np.exp(-((x - .03) / .035) ** 2) + .014 * np.exp(-((x - 1.03) / .035) ** 2)
        return flat + rib + .028 * y + .006 * step(.9, .97, y)
    roof('marselha', 9, 6, (2., 2.04), prof, 81, ['#9d5438', '#a85c3d', '#8d4a34', '#b46a48', '#7c4333'])


def capa():
    def prof(x, y, _):
        w = .5 - .05 * y
        cov = np.sqrt(np.clip(1 - ((x - .5) / (w * .62)) ** 2, 0, 1)) * .055 + (np.abs(x - .5) < w * .62) * .03
        gut = -np.sqrt(np.clip(1 - ((((x + .5) % 1) - .5) / .5) ** 2, 0, 1)) * .045
        return np.maximum(cov, gut + .02) + .022 * y
    roof('capacanal', 9, 5, (1.98, 2.), prof, 91, ['#a26045', '#94523b', '#b0714f', '#85493a', '#bf8562', '#6f4338'])


def lime():
    size = (6., 6.)
    clean = photo('plastered_wall_04', 30); rough = photo('rough_plaster_03', 10)
    trowel = noise(14, 101, 5) * .5 + noise(50, 102, 3, (1, 2)) * .3
    c = np.ones((N, N, 3)) * rgb('#e9e2d2') * (1 + trowel * .025 + clean * .5 + rough * .14)[..., None]
    c *= (1 - .3 * grime(103, .9) - .14 * step(.2, 1.7, noise(3, 104, 5)))[..., None]
    fall = noise(5, 105, 6) + noise(28, 106, 3) * .12
    hole = step(2.12, 2.2, fall); under = step(1.95, 2.12, fall)
    ids, d, *_ = bond(78, 24, .012, size, True, 107, .02)
    bm = step(-.001, .004, d)
    bc = lin(['#8a4a35', '#985338', '#7b4131', '#a5644a'], (per(ids, 108) * 4).astype(int)) * (1 + rough[..., None])
    bc = bc * bm[..., None] + rgb('#9c907d') * (1 - bm)[..., None]
    c = c * (1 - under * .25)[..., None] + rgb('#a79a83') * under[..., None] * .25 * .6
    c = c * (1 - hole)[..., None] + bc * hole[..., None]
    crack = 1 - step(0, .03, np.abs(noise(5, 109, 6)) + step(-.4, .5, noise(3, 110, 2)))
    c *= (1 - .25 * crack)[..., None]
    h = (1 - hole) * .016 + trowel * .0012 + hole * bm * .005 - crack * .002 + rough * .004
    save('cal', c, 1 - hole * .95, h, .88 + hole * .06, size)


ALL = dict(tijolo=brick, granito=granite, zinco=zinc, costado=hull, juta=burlap, conves=deck, marselha=marselha, capacanal=capa, cal=lime)
for n in sys.argv[3:] or ALL: ALL[n]()
