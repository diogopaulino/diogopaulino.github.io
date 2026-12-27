"""Texturas do lab: baixa conjuntos CC0 do Poly Haven e desenha pisos, tapetes, azulejos e chapas.
uso: python textures.py <pasta_cache> <pasta_saida>"""
import shutil
import sys, os, math, json, urllib.request
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as ndi

CACHE, OUT = sys.argv[1], sys.argv[2]
os.makedirs(CACHE, exist_ok=True); os.makedirs(OUT, exist_ok=True)
only = set(sys.argv[3].split(',')) if len(sys.argv) > 3 else None
rng = np.random.default_rng(1912)


def get(u, f):
    if not os.path.exists(f):
        r = urllib.request.Request(u, headers={'User-Agent': 'titanic-lab/1.0'})
        open(f, 'wb').write(urllib.request.urlopen(r, timeout=60).read())
    return f


def save(name, d=None, n=None, r=None, size=1024, q=80):
    for a, k, qq in ((d, 'd', q), (n, 'n', 88), (r, 'r', 78)):
        if a is None:
            continue
        im = a if isinstance(a, Image.Image) else Image.fromarray(np.clip(a * 255 + .5, 0, 255).astype(np.uint8))
        s = size if k != 'r' else min(size, 512)
        if im.size[0] != s:
            im = im.resize((s, s * im.size[1] // im.size[0]), Image.LANCZOS)
        im.convert('RGB').save(f'{OUT}/{name}_{k}.webp', quality=qq, method=6)


def ph(name, out, size=1024, tint=None, gray=0, gain=1, what='dnr'):
    b = f'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/{name}/{name}_'
    d = n = r = None
    if 'd' in what:
        d = np.asarray(Image.open(get(b + 'diff_1k.jpg', f'{CACHE}/{name}_d.jpg')).convert('RGB')) / 255.
        if gray:
            l = d.mean(-1, keepdims=True)
            d = d * (1 - gray) + l * gray
        d = d / d.mean((0, 1)) * np.array(tint) if tint is not None else d * gain
    if 'n' in what:
        n = Image.open(get(b + 'nor_gl_1k.jpg', f'{CACHE}/{name}_n.jpg'))
    if 'r' in what:
        r = Image.open(get(b + 'rough_1k.jpg', f'{CACHE}/{name}_r.jpg')).convert('L')
    save(out, d, n, r, size)


def nrm(h, k=4.0):
    """Normal OpenGL a partir de alturas (tileável)."""
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k
    dy = (np.roll(h, 1, 0) - np.roll(h, -1, 0)) * -k
    n = np.stack([-dx, dy * 1.0, np.ones_like(h)], -1)
    n[..., 1] *= -1
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n * .5 + .5


def noise(n, cells, octs=4, seed=0, aniso=1):
    """fBm tileável por espectro filtrado."""
    g = np.random.default_rng(seed)
    out = np.zeros((n, n))
    amp = 1
    for o in range(octs):
        c = cells * 2 ** o
        a = g.random((max(2, int(c / aniso)), c))
        a = np.pad(a, 1, mode='wrap')
        z = ndi.zoom(a, (n / (a.shape[0] - 2), n / (a.shape[1] - 2)), order=3, mode='wrap', grid_mode=True)
        oy, ox = (z.shape[0] - n) // 2, (z.shape[1] - n) // 2
        out += z[oy:oy + n, ox:ox + n] * amp
        amp *= .5
    return (out - out.min()) / (out.max() - out.min())


def col(h):
    return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])


def canvas(n, bg):
    im = Image.new('RGB', (n, n), tuple(int(x * 255) for x in col(bg)))
    return im, ImageDraw.Draw(im)


def rgb(h):
    return tuple(int(x * 255) for x in col(h))


def grout(n, cells, w, off=0):
    y, x = np.mgrid[0:n, 0:n] / n * cells
    if off:
        x = x + (np.floor(y) % 2) * off
    fx, fy = np.abs((x % 1) - .5) * 2, np.abs((y % 1) - .5) * 2
    e = np.maximum(fx, fy)
    return np.clip((1 - e) / w, 0, 1)


def poly(d, cx, cy, r, n, rot, fill, ry=None):
    d.polygon([(cx + math.cos(rot + math.tau * i / n) * r, cy + math.sin(rot + math.tau * i / n) * (ry or r)) for i in range(n)], fill=fill)


def star(d, cx, cy, r0, r1, n, rot, fill):
    d.polygon([(cx + math.cos(rot + math.pi * i / n) * (r0 if i % 2 == 0 else r1), cy + math.sin(rot + math.pi * i / n) * (r0 if i % 2 == 0 else r1)) for i in range(2 * n)], fill=fill)


def wrapdraw(fn, n):
    """Repete o desenho nas 9 posições para fechar o tile."""
    for ox in (-n, 0, n):
        for oy in (-n, 0, n):
            fn(ox, oy)


def petals(d, cx, cy, r, n, w, fill, rot=0):
    for i in range(n):
        a = rot + math.tau * i / n
        x, y = cx + math.cos(a) * r * .55, cy + math.sin(a) * r * .55
        pts = []
        for t in np.linspace(0, math.tau, 14):
            u, v = math.cos(t) * r * .48, math.sin(t) * w
            pts.append((x + u * math.cos(a) - v * math.sin(a), y + u * math.sin(a) + v * math.cos(a)))
        d.polygon(pts, fill=fill)


J = {}


def job(f):
    J[f.__name__] = f
    return f


@job
def veneers():
    ph('oak_veneer_01', 'oak', tint=(.50, .325, .17))
    ph('rosewood_veneer1', 'mahogany', tint=(.33, .13, .062))
    ph('sapele_veneer', 'walnut', tint=(.30, .165, .08))
    ph('marble_cliff_01' if False else 'marble_01', 'marble_raw', what='r')


@job
def cloth():
    ph('velour_velvet', 'velvet', 512, tint=(.75, .75, .75), gray=1)
    ph('quatrefoil_jacquard_fabric', 'jacquard', 512, tint=(.72, .72, .72), gray=1)
    ph('fabric_leather_02', 'leather', 1024, tint=(.7, .7, .7), gray=1)
    ph('rough_linen', 'linen', 512, tint=(.85, .84, .81), gray=.7)


@job
def metals():
    ph('rusty_metal_04', 'rust', 1024)
    ph('rusty_metal_05', 'rust2', 1024)
    ph('metal_plate', 'tread', 1024, tint=(.12, .115, .11), gray=.8)
    ph('snow_02', 'ice', 1024, tint=(.86, .9, .94))
    ph('brown_mud_02', 'mud', 1024, tint=(.30, .275, .235), gray=.45)


@job
def planks():
    """Tábuas de pinho do convés: 12,7 cm, calafetadas com piche. Tile de 2,03 m."""
    n = 1024
    k = 16
    y, x = np.mgrid[0:n, 0:n] / n
    p = np.floor(x * k).astype(int) % k
    fx = (x * k) % 1
    butt = (y + (p * 7 % 16) / 16 * .5 + (p % 2) * .5) % 1
    g = noise(n, 128, 3, 3, 24)
    g2 = noise(n, 6, 4, 4)
    tone = rng.random(k)[p]
    base = col('c8ab80') * (1 - tone[..., None] * .16) * (.84 + .22 * g[..., None]) * (.9 + .18 * g2[..., None])
    seam = np.clip(1 - np.minimum(fx, 1 - fx) / .045, 0, 1) ** .6
    seamb = np.clip(1 - np.minimum(butt, 1 - butt) / .0025, 0, 1)
    s = np.maximum(seam, seamb)[..., None]
    plug = np.zeros((n, n))
    for yy in (.03, .97):
        plug = np.maximum(plug, (np.hypot((fx - .5) / k, np.abs(butt - yy)) < .0045) * 1.)
    d = base * (1 - s) + col('17130f') * s
    d = d * (1 - plug[..., None] * .35)
    h = -s[..., 0] * .5 + g * .1
    save('planks', d, nrm(h, 3), .62 + .2 * g2 - s[..., 0] * .1)


@job
def plates():
    """Chapas rebitadas do casco: fiadas de 1,83 m, topos a cada 9,14 m. Tile de 9,14 × 7,32 m (4 fiadas)."""
    n = 2048
    y, x = np.mgrid[0:n, 0:n] / n
    k = 4
    r = np.floor(y * k).astype(int)
    fy = (y * k) % 1
    h = (r % 2) * .5
    e = .012
    edge = np.where(r % 2 == 1, np.clip(np.minimum(fy, 1 - fy) / e, 0, 1), 1)
    h = np.where(r % 2 == 1, edge * .5, 0)
    fx = (x + (r % 2) * .5 + (r // 2) * .25) % 1
    h -= np.clip(1 - np.abs(fx - .5) / .0009, 0, 1) * .4
    riv = np.zeros((n, n))
    px, py = 9.14 / n, 7.32 / n
    def dots(cx, cy, rad=.016):
        ix, iy = int(cx / px) % n, int(cy / py) % n
        q = int(rad / px) + 3
        for a in range(-q, q + 1):
            for b in range(-q, q + 1):
                dd = math.hypot(a * px, b * py) / rad
                if dd < 1:
                    riv[(iy + a) % n, (ix + b) % n] = max(riv[(iy + a) % n, (ix + b) % n], math.sqrt(1 - dd * dd))
    for i in range(k + 1):
        for off in (-.05, .05):
            for a in np.arange(0, 9.14, .1144):
                dots(a, i * 1.83 + off)
    for i in range(k):
        c = (.5 - (i % 2) * .5 - (i // 2) * .25) % 1 * 9.14
        for off in (-.11, -.05, .05, .11):
            for b in np.arange(.12, 1.75, .1):
                dots(c + off, i * 1.83 + b)
    w = noise(n, 5, 4, 8)
    h = h + riv * .30 + w * .5
    im = Image.fromarray(np.clip(nrm(h, 5) * 255, 0, 255).astype(np.uint8)).resize((1536, 1536), Image.LANCZOS)
    im.save(f'{OUT}/plates_n.webp', quality=86, method=6)
    save('plates', None, None, .55 + .25 * noise(512, 6, 4, 9) + .0)


@job
def wicker():
    n = 512
    c = 16
    y, x = np.mgrid[0:n, 0:n] / n * c
    a = np.abs(np.sin(x * math.pi)) * (.5 + .5 * np.cos((np.floor(x) + y) * math.pi))
    b = np.abs(np.sin(y * math.pi)) * (.5 - .5 * np.cos((np.floor(y) + x) * math.pi))
    h = np.maximum(a ** .6, b ** .6)
    g = noise(n, 24, 3, 2)
    d = (col('b58a4e') * (.35 + .75 * h[..., None])) * (.8 + .35 * g[..., None])
    save('wicker', d, nrm(h, 5), .55 + .2 * (1 - h), 512)


@job
def lino_stairs():
    """Escadaria: linóleo creme marmorizado com medalhões pretos de oito pontas, em quincunce (tile de 2,1 m)."""
    n = 1024
    im, d = canvas(n, 'e7ddc6')
    k = rgb('26211d'); cr = rgb('e7ddc6')

    def m(ox, oy):
        for cx, cy in ((n / 2, n / 2), (0, 0)):
            x, y = cx + ox, cy + oy
            for q in range(4):
                a = q * math.pi / 2
                f = lambda u, v: (x + math.cos(a) * u - math.sin(a) * v, y + math.sin(a) * u + math.cos(a) * v)
                for s in (-1, 1):
                    d.polygon([f(46, s * 6), f(104, s * 50), f(128, s * 6)], fill=k)
                    d.polygon([f(52, s * 26), f(96, s * 58), f(70, s * 70)], fill=k)
            poly(d, x, y, 44, 4, 0, k); poly(d, x, y, 31, 4, 0, cr); poly(d, x, y, 20, 4, 0, k)
    wrapdraw(m, n)
    v = np.abs(noise(n, 3, 5, 31) - .5) * 2
    a = np.asarray(im) / 255. * (.95 + .07 * noise(n, 24, 4, 21)[..., None]) * (.965 + .035 * np.clip(v * 7, 0, 1)[..., None])
    g = grout(n, 6, .004)
    save('lino_stairs', a * (.86 + .14 * g[..., None]), nrm(g * .06, 2), .16 + .14 * noise(n, 8, 4, 5), q=84)


@job
def domeglass():
    """Vidro opalino da cúpula: panos levemente desiguais."""
    n = 256
    g = noise(n, 4, 4, 71)
    save('domeglass', col('fff3dc') * (.8 + .24 * g[..., None]), None, None, n)


@job
def sea_paint():
    """Marinha a óleo dos patamares: céu de fim de tarde, mar e um veleiro."""
    w = 512
    y, x = np.mgrid[0:w, 0:w] / w
    c1, c2 = noise(w, 3, 5, 81), noise(w, 6, 5, 82)
    t = np.clip(y / .58, 0, 1)[..., None]
    sky = col('6f8592') * (1 - t) + col('e2c08c') * t
    sky = sky * (.82 + .36 * c1[..., None]) + col('f1d9b0') * np.clip(c2 - .55, 0, 1)[..., None] * .9
    r = np.sin((y * 90 / np.maximum(y - .5, .05) ** .2) + c2 * 9)
    sea = col('2d4a4c') * (.75 + .5 * c2[..., None]) + col('d9b98a') * np.clip(r - .55, 0, 1)[..., None] * .5 * np.exp(-((x - .62) * 5) ** 2)[..., None] + .05 * r[..., None]
    im = np.where((y > .58)[..., None], sea, sky)
    from PIL import Image, ImageDraw
    I = Image.fromarray((np.clip(im, 0, 1) * 255).astype(np.uint8)); d = ImageDraw.Draw(I)
    d.polygon([(150, 312), (262, 312), (246, 334), (166, 334)], fill=(38, 28, 22))
    for mx, h in ((180, 170), (212, 145), (240, 185)):
        d.line([(mx, 312), (mx, h)], fill=(40, 30, 24), width=3)
        for k in range(3):
            yy = h + 12 + k * (300 - h) / 3.2
            d.polygon([(mx - 15 - k * 3, yy + 34), (mx - 11 - k * 2, yy), (mx + 9 + k * 2, yy), (mx + 19 + k * 3, yy + 34)], fill=(214 - k * 14, 196 - k * 14, 160 - k * 12))
    a = np.asarray(I) / 255. * (.9 + .16 * noise(w, 48, 3, 83)[..., None])
    save('sea_paint', a[::-1] if False else a, None, None, w)


@job
def lino_dining():
    """Salão de jantar: linóleo em azul, vermelho e creme, de desenho persa (1,2 m)."""
    n = 1024
    im, d = canvas(n, '27364f')
    c = n / 2

    def m(ox, oy):
        for cx, cy in ((c, c), (0, 0)):
            x, y = cx + ox, cy + oy
            star(d, x, y, 300, 215, 8, math.pi / 8, rgb('c9b78e'))
            star(d, x, y, 280, 200, 8, math.pi / 8, rgb('8c2f25'))
            petals(d, x, y, 185, 8, 30, rgb('d6c69c'))
            petals(d, x, y, 160, 8, 18, rgb('27364f'))
            poly(d, x, y, 52, 24, 0, rgb('c9b78e')); poly(d, x, y, 36, 24, 0, rgb('8c2f25'))
        for cx, cy in ((c, 0), (0, c)):
            x, y = cx + ox, cy + oy
            poly(d, x, y, 118, 4, 0, rgb('c9b78e')); poly(d, x, y, 100, 4, 0, rgb('31486b'))
            petals(d, x, y, 78, 4, 16, rgb('d6c69c')); poly(d, x, y, 16, 12, 0, rgb('8c2f25'))
    wrapdraw(m, n)
    a = np.asarray(im) / 255. * (.86 + .2 * noise(n, 14, 4, 31)[..., None])
    save('lino_dining', a, None, .28 + .16 * noise(n, 9, 4, 6))


@job
def lino_smoke():
    """Salão de fumar: placas azuis e vermelhas alternadas."""
    n = 1024
    im, d = canvas(n, '2b3b52')
    q = n // 4
    for i in range(4):
        for j in range(4):
            if (i + j) % 2:
                d.rectangle([i * q, j * q, i * q + q, j * q + q], fill=rgb('7c2a22'))
            star(d, i * q + q / 2, j * q + q / 2, 84, 40, 4, math.pi / 4, rgb('b79f6d' if (i + j) % 2 else 'a89a7a'))
            star(d, i * q + q / 2, j * q + q / 2, 58, 26, 4, 0, rgb('2b3b52' if (i + j) % 2 else '7c2a22'))
    a = np.asarray(im) / 255. * (.85 + .2 * noise(n, 14, 4, 32)[..., None])
    g = grout(n, 4, .012)
    save('lino_smoke', a * (.55 + .45 * g[..., None]), nrm(g * .15, 2), .24 + .14 * noise(n, 9, 4, 7))


def carpet(name, bg, dark, lite, leafc, med, ros, seed):
    """Axminster de ramagens tom sobre tom, com medalhões e rosas miúdas."""
    n = 1024
    im, d = canvas(n, bg)
    A, B, C = rgb(dark), rgb(lite), rgb(leafc)

    def m(ox, oy):
        for i in range(2):
            for j in range(4):
                x, y = (i + (.5 if j % 2 else 0)) * 512 + ox, j * 256 + oy
                for g in (-1, 1):
                    spiral(d, x + g * 130, y + 8, 78, 1.57 - g * 1.57, -g, 9, A, 1.2, B); spiral(d, x + g * 92, y - 78, 44, 1.57 + g * .6, g, 7, A, 1.1, B)
                    petal(d, x + g * 30, y, 1.57 - g * 1.2, 74, 15, C); petal(d, x + g * 30, y, 1.57 - g * 2.3, 60, 13, C)
                for q, c in ((62, med[0]), (55, med[1]), (50, med[2])):
                    poly(d, x, y, q, 24, 0, rgb(c), q + 14)
                rose(d, x, y, 36, [rgb(c) for c in ros], i + j); rose(d, x + 256, y, 17, [rgb(c) for c in ros], j)
    wrapdraw(m, n)
    a, h = weave(im, seed, (.62, .58))
    save(name, a, nrm(h, 2.6), None, q=74)


@job
def carpets():
    carpet('carpet_red', '541a1e', '3d1216', '74302c', '5e5232', ('301014', '8a6a3c', '431519'), ('9c5442', 'c08a62', '6d2f2a'), 11)
    carpet('carpet_green', '3f4f39', '313f2f', '596a48', '7b7546', ('2b372a', '94854f', '384733'), ('9a5f4c', 'c09a72', '6f4036'), 12)
    carpet('carpet_rose', '94575a', '82494e', 'a86d68', '8a7a58', ('7a4046', 'b98a78', '8c5054'), ('d9ad9c', 'ecd2bd', 'b06a66'), 13)
    carpet('carpet_blue', '2c3850', '222c42', '43516a', '6d6a4a', ('1c2438', '8f7c50', '28334a'), ('93524a', 'bd8a70', '6a3636'), 14)


@job
def rug():
    """Tapete oriental de medalhão, como o que fica ao pé da escada na fig. 77."""
    W, H, S = 1024, 600, 2
    im = Image.new('RGB', (W * S, H * S), rgb('7c2a26')); d = ImageDraw.Draw(im)
    f = lambda k, c: d.rectangle([k * S, k * S, (W - k) * S - 1, (H - k) * S - 1], fill=rgb(c))
    for k, c in ((0, '2b2f3e'), (10, 'c7ab7c'), (16, '7c2a26'), (34, 'c7ab7c'), (40, '27303f'), (96, 'c7ab7c'), (102, '7c2a26'), (122, 'c7ab7c'), (128, '8d3a31')):
        f(k, c)
    def motif(x, y, r, a, c):
        for i in range(8):
            petal(d, x * S, y * S, a + i * math.tau / 8, r * S, r * .26 * S, rgb(c[i % 2]))
        poly(d, x * S, y * S, r * .3 * S, 16, 0, rgb(c[2]))
    for i in range(19):
        x = 68 + i * (W - 136) / 18
        for y in (68, H - 68):
            motif(x, y, 21 if i % 2 else 15, i, ('b5573f', 'd8c08e', '3f5a63'))
    for i in range(1, 10):
        for x in (68, W - 68):
            motif(x, 68 + i * (H - 136) / 10, 21 if i % 2 else 15, i, ('b5573f', 'd8c08e', '3f5a63'))
    for i in range(int((W - 50) / 16)):
        for y in (25, H - 25, 112, H - 112):
            if 25 <= y <= H - 25 and (y in (25, H - 25) or 112 < 30 + i * 16 < W - 112):
                poly(d, (30 + i * 16) * S, y * S, 5 * S, 4, 0, rgb('d8c08e'))
    cx, cy = W / 2, H / 2
    for r, c in ((1, '27303f'), (.93, 'c7ab7c'), (.89, '3f5a63'), (.62, 'c7ab7c'), (.58, '7c2a26'), (.3, 'd8c08e'), (.26, '27303f')):
        pts = []
        for t in np.linspace(0, math.tau, 129)[:-1]:
            q = 1 + .1 * abs(math.cos(t * 8)); pts.append(((cx + math.cos(t) * 270 * r * q) * S, (cy + math.sin(t) * 140 * r * q) * S))
        d.polygon(pts, fill=rgb(c))
    for i in range(16):
        t = i * math.tau / 16; motif(cx + math.cos(t) * 204, cy + math.sin(t) * 106, 17, t, ('d8c08e', 'b5573f', '7c2a26'))
        motif(cx + math.cos(t) * 116, cy + math.sin(t) * 60, 13, t, ('d8c08e', '3f5a63', '27303f'))
    g = np.random.default_rng(8)
    for sx in (-1, 1):
        for sy in (-1, 1):
            for r, c in ((150, '27303f'), (138, 'c7ab7c'), (132, '3f5a63')):
                x0, y0 = cx + sx * 384, cy + sy * 172; d.pieslice([(x0 - r * 1.2) * S, (y0 - r * .7) * S, (x0 + r * 1.2) * S, (y0 + r * .7) * S], *{(-1, -1): (0, 90), (1, -1): (90, 180), (1, 1): (180, 270), (-1, 1): (270, 360)}[(sx, sy)], fill=rgb(c))
            spiral(d, (cx + sx * 300) * S, (cy + sy * 96) * S, 40 * S, 0, sx * sy, 5 * S, rgb('d8c08e'), 1.2, rgb('3f5a63')); motif(cx + sx * 336, cy + sy * 30, 18, .3, ('d8c08e', '3f5a63', '27303f')); motif(cx + sx * 210, cy + sy * 146, 14, .3, ('d8c08e', 'b5573f', '27303f'))
    im = im.resize((W, H), Image.LANCZOS)
    t = ndi.gaussian_filter(g.random((H, W)), .7); t = (t - t.min()) / (t.max() - t.min())
    a = np.asarray(im) / 255. * (.6 + .6 * t[..., None])
    Image.fromarray((np.clip(a, 0, 1) * 255).astype('uint8')).save(f'{OUT}/rug_d.webp', quality=84)


@job
def tiles():
    n = 1024
    # Banho turco: azulejo azul-esverdeado com arabesco (0,6 m por tile, 4 peças)
    im, d = canvas(n, '1f6d70')
    q = n / 4

    def m(ox, oy):
        for i in range(4):
            for j in range(4):
                x, y = (i + .5) * q + ox, (j + .5) * q + oy
                star(d, x, y, 118, 74, 8, 0, rgb('d8d2b4')); star(d, x, y, 104, 64, 8, 0, rgb('2a4f86'))
                petals(d, x, y, 66, 8, 11, rgb('e2dcc0')); poly(d, x, y, 14, 12, 0, rgb('b8562c'))
                poly(d, i * q + ox, j * q + oy, 34, 4, 0, rgb('d8d2b4')); poly(d, i * q + ox, j * q + oy, 22, 4, 0, rgb('b8562c'))
    wrapdraw(m, n)
    g = grout(n, 4, .02)
    a = np.asarray(im) / 255. * (.8 + .3 * noise(n, 12, 3, 41)[..., None])
    save('tile_turk', a * (.5 + .5 * g[..., None]), nrm(g * .6 + .06 * noise(n, 16, 2, 44), 2), .1 + .5 * (1 - g))
    # Friso/piso do banho turco
    im, d = canvas(n, 'cfc3a2')
    for i in range(8):
        for j in range(8):
            c = ['7d2b22', '27405f', 'cfc3a2'][(i + j) % 3]
            poly(d, (i + .5) * n / 8, (j + .5) * n / 8, 58, 4, 0, rgb(c)); poly(d, (i + .5) * n / 8, (j + .5) * n / 8, 22, 4, 0, rgb('e6dcc0'))
    g = grout(n, 8, .03)
    save('tile_floor', np.asarray(im) / 255. * (.6 + .4 * g[..., None]) * (.88 + .15 * noise(n, 10, 3, 42)[..., None]), nrm(g * .5, 2), .2 + .5 * (1 - g))
    # Azulejo branco da piscina e das cozinhas
    g = grout(n, 6, .035, .5)
    a = col('eceae2') * (.9 + .1 * noise(n, 6, 3, 43)[..., None])
    save('tile_white', a * (.62 + .38 * g[..., None]), nrm(g * .7 + .05 * noise(n, 12, 2, 45), 2.2), .1 + .55 * (1 - g))
    # Linóleo azul e branco em xadrez
    y, x = np.mgrid[0:n, 0:n] * 6 // n
    ck = ((x + y) % 2)[..., None]
    g = grout(n, 6, .02)
    a = (col('e4e2d8') * ck + col('3d5f86') * (1 - ck)) * (.88 + .16 * noise(n, 12, 3, 46)[..., None])
    save('lino_blue', a * (.7 + .3 * g[..., None]), nrm(g * .2, 2), .3 + .2 * noise(n, 9, 3, 47))
    a = (col('d9cba6') * ck + col('8d7650') * (1 - ck)) * (.88 + .16 * noise(n, 12, 3, 48)[..., None])
    save('lino_buff', a * (.7 + .3 * g[..., None]), nrm(g * .2, 2), .34 + .2 * noise(n, 9, 3, 49))
    a = (col('dedacd') * ck + col('24211f') * (1 - ck)) * (.88 + .16 * noise(n, 12, 3, 50)[..., None])
    save('lino_bw', a * (.7 + .3 * g[..., None]), nrm(g * .2, 2), .22 + .2 * noise(n, 9, 3, 51))


@job
def marble():
    """Mármore: veios finos em cristas de ruído com intensidade variável."""
    n = 1024
    warp = noise(n, 2, 5, 61)
    base = noise(n, 5, 5, 63)

    def veins(f, seed, w):
        r = np.abs(noise(n, f, 6, seed) + .22 * (warp - .5) - .5) * 2
        return np.clip(1 - r / w, 0, 1) ** 1.6 * np.clip(noise(n, 3, 3, seed + 7) * 2.4 - .7, 0, 1)
    v = np.clip(veins(2, 71, .07) * .75 + veins(4, 81, .04) * .45, 0, 1)[..., None]
    save('marble', col('efebe3') * (.9 + .12 * base[..., None]) * (1 - v) + col('8d8f92') * v, None, .12 + .1 * base)
    v = np.clip(veins(3, 91, .09) + veins(6, 101, .06) * .6, 0, 1)[..., None]
    save('marble_red', col('6a2521') * (.6 + .7 * base[..., None]) * (1 - v) + col('dcc4b4') * v, None, .14 + .1 * base, 512)


@job
def damask():
    n = 512
    im, d = canvas(n, '7f7f7f')

    def m(ox, oy):
        for cx, cy in ((n / 2, n / 4), (0, n * 3 / 4)):
            x, y = cx + ox, cy + oy
            petals(d, x, y, 104, 6, 24, (205, 205, 205), math.pi / 2); petals(d, x, y, 60, 6, 14, (130, 130, 130), math.pi / 2)
            for s in (-1, 1):
                d.arc([x + s * 80 - 70, y + 10, x + s * 80 + 70, y + 170], 0, 360, fill=(190, 190, 190), width=12)
                petals(d, x + s * 80, y + 92, 40, 5, 10, (205, 205, 205), 0)
    wrapdraw(m, n)
    a = np.asarray(im.filter(ImageFilter.GaussianBlur(.8))) / 255.
    t = .5 + .5 * np.sin(np.mgrid[0:n, 0:n][0] * math.pi * .5)
    l = a[..., :1] * (.95 + .05 * t[..., None])
    save('damask', np.repeat(l, 3, -1) * 1.15, None, .85 - .4 * l[..., 0], 512)


@job
def leaded():
    """Vitral em chumbo das janelas do salão de jantar e da recepção: luz atrás."""
    w, h = 384, 768
    im = Image.new('RGB', (w, h), (244, 226, 186)); d = ImageDraw.Draw(im)
    L = (52, 44, 36)
    for y in range(0, h, 64):
        for x in range(-64, w, 64):
            if (h * .2) < y < h * .8:
                d.polygon([(x + 32, y), (x + 64, y + 32), (x + 32, y + 64), (x, y + 32)], outline=L, width=3)
    for cx, cy in ((w / 2, h * .11), (w / 2, h * .5), (w / 2, h * .89)):
        poly(d, cx, cy, 86, 40, 0, (236, 206, 140)); d.ellipse([cx - 86, cy - 86, cx + 86, cy + 86], outline=L, width=4)
        petals(d, cx, cy, 72, 8, 13, (176, 92, 60)); petals(d, cx, cy, 50, 8, 8, (232, 196, 120)); poly(d, cx, cy, 15, 16, 0, (86, 118, 92))
        d.ellipse([cx - 16, cy - 16, cx + 16, cy + 16], outline=L, width=3)
    for x in (14, w - 14):
        d.line([(x, 0), (x, h)], fill=L, width=4)
        for y in range(0, h, 48):
            d.rectangle([x - 14 if x < 20 else x, y, x if x < 20 else x + 14, y + 24], fill=(150, 170, 128))
    for y in (h * .22, h * .78):
        d.rectangle([0, y - 10, w, y + 10], fill=(196, 146, 84), outline=L, width=3)
    im.filter(ImageFilter.GaussianBlur(.7)).save(f'{OUT}/leaded_d.webp', quality=82)


@job
def clock():
    n = 512
    im, d = canvas(n, 'e9e0c6')
    c = n / 2
    d.ellipse([6, 6, n - 6, n - 6], outline=rgb('6b5426'), width=10)
    d.ellipse([110, 110, n - 110, n - 110], outline=rgb('8c7440'), width=4)
    R_ = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI']
    from PIL import ImageFont
    f = next((p for p in ('/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf', '/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf') if os.path.exists(p)), None)
    ft = ImageFont.truetype(f, 46) if f else ImageFont.load_default(46)
    for i, t in enumerate(R_):
        g = Image.new('L', (140, 140), 0); ImageDraw.Draw(g).text((70, 70), t, fill=255, font=ft, anchor='mm')
        g = g.rotate(-30 * i, resample=Image.BICUBIC)
        a = math.radians(30 * i - 90)
        im.paste(rgb('2a2118'), (int(c + math.cos(a) * 196 - 70), int(c + math.sin(a) * 196 - 70)), g)
    for i in range(60):
        a = math.radians(6 * i)
        d.line([(c + math.cos(a) * 238, c + math.sin(a) * 238), (c + math.cos(a) * 246, c + math.sin(a) * 246)], fill=rgb('2a2118'), width=4 if i % 5 == 0 else 2)
    im.save(f'{OUT}/clock_d.webp', quality=88)


@job
def sea_view():
    """Horizonte visto das janelas: céu limpo e mar, com perspectiva."""
    w, h = 1024, 256
    y, x = np.mgrid[0:h, 0:w]; y = y / h; x = x / w
    c = noise(1024, 6, 6, 91)[:h, :] * .6 + noise(1024, 3, 5, 92)[:h, :] * .4
    t = np.clip(y / .52, 0, 1)[..., None]
    sky = col('8fb4d6') * (1 - t) + col('e8efef') * t
    sky = sky + (1 - sky) * np.clip((c - .52) * 3, 0, .8)[..., None] * (.4 + .6 * t)
    d = 1 / np.maximum(y - .515, .004)
    r = np.sin(d * 3.1 + 5 * c + np.sin(x * 60 + d)) * .5 + np.sin(d * 7.7 + x * 90) * .3
    f = np.clip((y - .52) * 5, 0, 1)[..., None]
    sea = (col('6f93a3') * (1 - f) + col('274a5c') * f) * (1 + .22 * r[..., None] * f)
    im = np.where((y > .52)[..., None], sea, sky)
    Image.fromarray((np.clip(im, 0, 1) * 255).astype(np.uint8)).save(f'{OUT}/sea_view_d.webp', quality=86)


@job
def canvases():
    """Painéis do ginásio: perfil do navio (render próprio) e mapa das rotas da White Star (Natural Earth, domínio público)."""
    import os
    pv = os.environ.get('SHIP_PROFILE')
    if pv:
        im = Image.open(pv).convert('RGB').crop((60, 180, 1440, 470)).resize((1024, 256), Image.LANCZOS)
        a = np.asarray(im) / 255. * .8 + .12
        Image.fromarray((np.clip(a * np.array([1.04, .98, .84]), 0, 1) * 255).astype(np.uint8)).save(f'{OUT}/canvas_ship_d.webp', quality=86)
    land = os.environ.get('LAND')
    if land:
        import json
        w, h = 1024, 420
        im = Image.new('RGB', (w, h), rgb('b9c3b2')); d = ImageDraw.Draw(im)
        X = lambda lon, lat: ((lon + 130) / 200 * w, (72 - lat) / 82 * h)
        for g in range(-120, 80, 20):
            d.line([X(g, 72), X(g, -10)], fill=rgb('9fae9f'), width=1)
        for g in range(0, 80, 15):
            d.line([X(-130, g), X(70, g)], fill=rgb('9fae9f'), width=1)
        for ring in json.load(open(land)):
            d.polygon([X(*p) for p in ring], fill=rgb('d8c596'), outline=rgb('6e5a3a'))
        for r in ([(-1.4, 50.9), (-1.6, 49.6), (-8.3, 51.8), (-47, 42), (-74, 40.7)], [(-3, 53.4), (-8.3, 51.8), (-50, 45), (-71, 42.3)], [(-1.4, 50.9), (-9, 43), (-17, 14), (18, -9)]):
            d.line([X(*p) for p in r], fill=rgb('a3281f'), width=3)
        im.save(f'{OUT}/canvas_map_d.webp', quality=86)


@job
def fire_bed():
    """Leito de brasa das fornalhas."""
    n = 256
    a = noise(n, 5, 5, 111); b = noise(n, 9, 4, 112)
    t = np.clip((a - .32) * 2.4 + (b - .5) * .8, 0, 1)[..., None]
    save('fire_bed', col('7a1204') * (1 - t) + col('ffb648') * t, None, None, n)


def spiral(d, x, y, r, a0, hand, w, fill, turns=1.35, leaves=None):
    """Voluta com folhas de acanto, base dos padrões florais."""
    pts = []
    for t in np.linspace(0, 1, 34):
        a = a0 + hand * t * turns * math.tau
        q = r * (1 - t) ** .75 + r * .08
        pts.append((x + math.cos(a) * q, y + math.sin(a) * q))
    d.line(pts, fill=fill, width=w, joint='curve')
    if leaves:
        for i in range(2, 22, 3):
            (x0, y0), (x1, y1) = pts[i], pts[i + 1]
            a = math.atan2(y1 - y0, x1 - x0) - hand * .9
            L = r * .42 * (1 - i / 34)
            petal(d, x0, y0, a, L, L * .3, leaves)
    return pts


def petal(d, x, y, a, L, w, fill):
    c, s = math.cos(a), math.sin(a)
    pts = [(x + c * L * t - s * w * v, y + s * L * t + c * w * v) for t, v in ((0, 0), (.25, .8), (.55, 1), (.85, .45), (1, 0), (.85, -.35), (.55, -.8), (.25, -.6))]
    d.polygon(pts, fill=fill)


def rose(d, x, y, r, cs, a=0):
    for q, k, c in ((1, 7, cs[0]), (.74, 6, cs[1]), (.48, 5, cs[0]), (.24, 4, cs[2])):
        for i in range(k):
            t = a + q * 3 + math.tau * i / k
            d.ellipse([x + math.cos(t) * r * q * .55 - r * q * .48, y + math.sin(t) * r * q * .55 - r * q * .48, x + math.cos(t) * r * q * .55 + r * q * .48, y + math.sin(t) * r * q * .55 + r * q * .48], fill=c)


def weave(im, seed, k=(.72, .42)):
    n = im.size[0]
    y, x = np.mgrid[0:n, 0:n]
    t = np.random.default_rng(seed).random((n, n)); t = ndi.gaussian_filter(t, .7, mode='wrap'); t = (t - t.min()) / (t.max() - t.min())
    h = .5 + .25 * np.sin(x * math.pi / 2) * np.sin(y * math.pi / 2) + .5 * (t - .5)
    return np.asarray(im.filter(ImageFilter.GaussianBlur(.9))) / 255. * (k[0] + k[1] * h[..., None]) * (.94 + .1 * noise(n, 5, 3, seed)[..., None]), h


@job
def tapestry():
    """Tapeçaria floral das poltronas do lounge e do restaurante (fig. 78 e 79 de The Shipbuilder, 1911): rosas e volutas sobre fundo claro."""
    n = 1024
    im, d = canvas(n, 'd8c9a6')
    g = np.random.default_rng(5)
    leaf = (rgb('7f8a5a'), rgb('5f6f4a'), rgb('a39a62'))
    dots = [(g.random() * n, g.random() * n, g.random() * 6, int(g.integers(3))) for _ in range(150)]

    def m(ox, oy):
        for x, y, r, k in dots:
            petal(d, x + ox, y + oy, r, 40, 11, leaf[k]); petal(d, x + ox, y + oy, r + 1.1, 32, 9, leaf[(k + 1) % 3])
        for cx, cy, h in ((256, 256, 1), (768, 768, 1), (768, 256, -1), (256, 768, -1)):
            x, y = cx + ox, cy + oy
            for s in (-1, 1):
                spiral(d, x + s * 118, y + 40 * h, 104, 1.57 - s * 1.2, s * h, 12, rgb('b58a4c'), leaves=leaf[0])
                spiral(d, x + s * 96, y - 140 * h, 66, -1.57 + s * 1.5, -s * h, 9, rgb('9c7a45'), leaves=leaf[1])
            for i in range(9):
                petal(d, x, y, i * math.tau / 9, 118, 19, leaf[i % 3])
            rose(d, x, y, 62, (rgb('b8605a'), rgb('d79a8a'), rgb('8c3a3c')), h)
            rose(d, x - 180, y + 170 * h, 34, (rgb('c98a78'), rgb('e6c3ae'), rgb('a0504c'))); rose(d, x + 30, y - 200 * h, 30, (rgb('6f86a0'), rgb('b4c2cc'), rgb('4d6480')))
    wrapdraw(m, n)
    a, h = weave(im, 5)
    save('tapestry', a, nrm(h, 1.6), None, q=78)


@job
def carpet_lounge():
    """Tapete do lounge: volutas ovais sobrepostas, tom sobre tom, como na foto de 1911."""
    n = 1024
    im, d = canvas(n, '3a4a36')
    leaf = (rgb('5d6d48'), rgb('76804f'))

    def m(ox, oy):
        for j in range(4):
            for i in range(4):
                x, y = (i + (.5 if j % 2 else 0)) * 256 + ox, j * 256 + oy
                s = 1 if (i + j) % 2 else -1
                for q, c in ((1, '667349'), (.84, '3a4a36'), (.74, '8d8455'), (.64, '46563c')):
                    poly(d, x, y, 142 * q, 44, 0, rgb(c), 104 * q)
                spiral(d, x, y, 84, 0 if s > 0 else 3.14, s, 13, rgb('a3935c'), 1.1, leaf[1])
                rose(d, x, y, 24, (rgb('a86a52'), rgb('c79a78'), rgb('7d3f38')), i)
                for k in range(6):
                    petal(d, x + math.cos(k * 1.047 + .5) * 128, y + math.sin(k * 1.047 + .5) * 96, k * 1.047 + 1.9 * s, 72, 16, leaf[k % 2])
    wrapdraw(m, n)
    a, h = weave(im, 21, (.6, .6))
    save('carpet_lounge', a, nrm(h, 2.6), None, q=74)


@job
def carpet_rest():
    """Tapete Axminster do restaurante: rosa du Barry com treliça discreta."""
    n = 1024
    im, d = canvas(n, 'a5636a')

    def m(ox, oy):
        for i in range(-1, 5):
            for w, c in ((26, '935259'), (6, 'c69a8c')):
                d.line([(i * 256 + ox, oy), ((i + 4) * 256 + ox, n + oy)], fill=rgb(c), width=w); d.line([(i * 256 + ox, oy), ((i - 4) * 256 + ox, n + oy)], fill=rgb(c), width=w)

    def f(ox, oy):
        for i in range(4):
            for j in range(4):
                if (i + j) % 2 == 0:
                    x, y = i * 256 + ox, j * 256 + oy
                    for k in range(8):
                        petal(d, x, y, k * .785, 60, 11, rgb('8f8a66'))
                    rose(d, x, y, 28, (rgb('dcb3a2'), rgb('ecd3c2'), rgb('b87a72')))
                else:
                    petals(d, i * 256 + ox, j * 256 + oy, 40, 4, 9, rgb('c69a8c'), .785)
    wrapdraw(m, n); wrapdraw(f, n)
    a, h = weave(im, 31, (.62, .55))
    save('carpet_rest', a, nrm(h, 2.4), None, q=72)


@job
def stained():
    """Vitrais pintados do fumoir (fig. 82 e 84): musa com lira, nau, alaúde e porto, em moldura de rodelas."""
    W, H = 512, 1024
    L = (46, 36, 28)
    S = 2
    atlas = Image.new('RGB', (W * 2, H * 2))
    g = np.random.default_rng(8)
    glass = lambda c, v=16: tuple(int(max(0, min(255, q + g.integers(-v, v)))) for q in rgb(c))

    def border(d):
        d.rectangle([0, 0, W * S, H * S], fill=rgb('e8d49a'))
        r = 32 * S
        for i in range(8):
            for j in range(16):
                if i in (0, 7) or j in (0, 15):
                    x, y = (i * 64 + 32) * S, (j * 64 + 32) * S
                    d.rectangle([x - r, y - r, x + r, y + r], fill=glass('d9b566'), outline=L, width=2 * S)
                    d.ellipse([x - r + 5 * S, y - r + 5 * S, x + r - 5 * S, y + r - 5 * S], fill=glass('f4e7bd', 9), outline=L, width=2 * S); d.ellipse([x - 9 * S, y - 9 * S, x + 9 * S, y + 9 * S], fill=glass('fdf6dc', 4))
        d.rectangle([64 * S, 64 * S, (W - 64) * S, (H - 64) * S], fill=rgb('7fa0a4'), outline=L, width=6 * S)

    def bg(d, cs, step=48):
        for x in range(70, W - 70, step):
            for y in range(70, H - 70, step):
                d.rectangle([x * S, y * S, min(x + step, W - 70) * S, min(y + step, H - 70) * S], fill=glass(cs[int(g.integers(len(cs)))]), outline=L, width=S)

    P = lambda *q: [(a * S, b * S) for a, b in q]

    def lady(d, robe, shade, hold):
        d.polygon(P((70, 954), (70, 830), (180, 800), (300, 822), (442, 790), (442, 954)), fill=glass('5d7a4c'), outline=L, width=4)
        d.polygon(P((206, 300), (300, 296), (330, 420), (322, 560), (366, 800), (372, 900), (160, 902), (172, 780), (208, 560), (190, 420)), fill=rgb(robe), outline=L, width=5 * S)
        for i, (a, b, c, e) in enumerate(((228, 330, 196, 888), (252, 420, 236, 896), (276, 430, 282, 896), (300, 440, 332, 894), (214, 560, 180, 700))):
            d.line(P((a, b), ((a + c) / 2 + (6 if i % 2 else -6), (b + e) / 2), (c, e)), fill=rgb(shade), width=5 * S, joint='curve')
        d.polygon(P((198, 548), (326, 540), (330, 566), (194, 574)), fill=rgb('c98c3a'), outline=L, width=3 * S)
        d.polygon(P((232, 262), (276, 262), (280, 306), (228, 306)), fill=rgb('eac9a6'), outline=L, width=2 * S)
        d.ellipse([214 * S, 172 * S, 296 * S, 276 * S], fill=rgb('eac9a6'), outline=L, width=4 * S)
        d.polygon(P((206, 236), (202, 184), (232, 150), (284, 152), (308, 190), (306, 262), (290, 232), (276, 190), (232, 194), (218, 246)), fill=rgb('6e3f1e'), outline=L, width=4 * S)
        for x in (238, 266):
            d.line(P((x - 6, 218), (x + 6, 218)), fill=L, width=3 * S)
        d.line(P((252, 222), (250, 240), (256, 242)), fill=L, width=2 * S); d.line(P((244, 254), (262, 254)), fill=rgb('a34a3c'), width=4 * S)
        if hold == 'lyre':
            d.line(P((300, 340), (352, 450), (330, 520)), fill=rgb('eac9a6'), width=26 * S, joint='curve'); d.line(P((210, 340), (180, 440), (280, 470)), fill=rgb('eac9a6'), width=26 * S, joint='curve')
            d.line(P((306, 520), (272, 440), (300, 360), (286, 316)), fill=rgb('c98c3a'), width=14 * S, joint='curve'); d.line(P((352, 520), (398, 440), (366, 360), (384, 316)), fill=rgb('c98c3a'), width=14 * S, joint='curve')
            d.line(P((282, 330), (386, 330)), fill=rgb('8a5a22'), width=10 * S)
            for x in (312, 326, 340, 354):
                d.line(P((x, 332), (x, 516)), fill=L, width=2 * S)
        else:
            d.ellipse([276 * S, 440 * S, 372 * S, 560 * S], fill=rgb('b5702c'), outline=L, width=4 * S); d.ellipse([310 * S, 480 * S, 338 * S, 508 * S], fill=L)
            d.line(P((300, 460), (190, 350)), fill=rgb('6e3f1e'), width=14 * S); d.line(P((300, 340), (356, 430), (326, 500)), fill=rgb('eac9a6'), width=24 * S, joint='curve'); d.line(P((208, 330), (176, 400), (222, 392)), fill=rgb('eac9a6'), width=24 * S, joint='curve')

    def ship(d):
        bg(d, ('9cc0c8', 'b8d2d0', '88b0be', 'd6dcc2'))
        for j in range(5):
            y = 700 + j * 52
            d.polygon(P(*[(70 + i * 31, y + 14 * math.sin(i * 1.05 + j)) for i in range(13)], (442, 954), (70, 954)), fill=glass(('3f7282', '2f6074')[j % 2]), outline=L, width=3 * S)
        d.polygon(P((112, 640), (150, 664), (330, 664), (404, 600), (384, 700), (346, 752), (168, 752), (126, 706)), fill=rgb('7c4a22'), outline=L, width=5 * S)
        d.line(P((130, 690), (384, 676)), fill=rgb('c98c3a'), width=8 * S)
        for x, t in ((170, 300), (258, 190), (340, 300)):
            d.line(P((x, t), (x, 664)), fill=rgb('4a2e18'), width=9 * S)
            for k in range(3 if x == 258 else 2):
                y = t + 26 + k * 132; w = 34 + k * 13
                d.polygon(P((x - w, y), (x + w, y), (x + w + 16, y + 60), (x + w + 4, y + 112), (x - w + 8, y + 112), (x - w + 14, y + 60)), fill=glass(('f0e2bc', 'c8553c')[(k + (x == 258)) % 2]), outline=L, width=4 * S)
            d.polygon(P((x, t), (x + 46, t - 14), (x, t - 28)), fill=rgb('b03c30'), outline=L, width=2 * S)

    def harbour(d):
        bg(d, ('f0cf90', 'e8b878', 'dcc8a0', 'c4ccb0'))
        d.ellipse([200 * S, 250 * S, 316 * S, 366 * S], fill=rgb('fbeab0'), outline=L, width=4 * S)
        d.polygon(P((70, 560), (150, 470), (230, 540), (320, 440), (442, 548), (442, 640), (70, 640)), fill=rgb('7c93a0'), outline=L, width=4 * S)
        d.polygon(P((330, 640), (344, 330), (384, 330), (398, 640)), fill=rgb('ece0c4'), outline=L, width=4 * S); d.rectangle([340 * S, 296 * S, 388 * S, 330 * S], fill=rgb('b8452f'), outline=L, width=4 * S)
        for y in (420, 520):
            d.line(P((338, y), (392, y)), fill=rgb('b8452f'), width=16 * S)
        for j in range(6):
            y = 640 + j * 54
            d.polygon(P(*[(70 + i * 31, y + 9 * math.sin(i * .9 + j * 1.3)) for i in range(13)], (442, 954), (70, 954)), fill=glass(('5c8f98', '437888', '7aa6a4')[j % 3]), outline=L, width=3 * S)
        d.polygon(P((120, 760), (270, 760), (240, 806), (150, 806)), fill=rgb('6b3a1e'), outline=L, width=4 * S); d.polygon(P((196, 540), (196, 744), (110, 744)), fill=glass('f4ead0'), outline=L, width=4 * S); d.polygon(P((206, 560), (206, 744), (278, 744)), fill=glass('d9764a'), outline=L, width=4 * S)

    for k, (ox, oy) in enumerate(((0, 0), (1, 0), (0, 1), (1, 1))):
        im = Image.new('RGB', (W * S, H * S)); d = ImageDraw.Draw(im)
        border(d)
        if k in (0, 3):
            bg(d, ('4f7c8c', '6a96a0', '86a88c', 'a8b88a') if k == 0 else ('c89a5a', 'dab478', 'b88a58', '9aa878'))
            lady(d, *(('eee0c0', 'b59a68', 'lyre') if k == 0 else ('a9584a', '6e2f2a', 'lute')))
        else:
            (ship if k == 1 else harbour)(d)
        atlas.paste(im.resize((W, H), Image.LANCZOS), (ox * W, oy * H))
    a = np.asarray(atlas) / 255. * (.86 + .22 * noise(2048, 40, 3, 9)[:, :W * 2, None])
    Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).save(f'{OUT}/stained_d.webp', quality=84)


@job
def walnut_light():
    """Nogueira francesa clara do restaurante, tom de castor novo."""
    a = np.asarray(Image.open(f'{OUT}/walnut_d.webp').convert('RGB')) / 255.
    g = a.mean(2, keepdims=True); g = (g - g.min()) / (np.percentile(g, 99.5) - g.min())
    c = np.array([.34, .22, .13]) + (np.array([.82, .64, .44]) - np.array([.34, .22, .13])) * np.clip(g, 0, 1) ** .62
    Image.fromarray((np.clip(c, 0, 1) * 255).astype('uint8')).save(f'{OUT}/walnut_light_d.webp', quality=82)
    shutil.copy(f'{OUT}/walnut_n.webp', f'{OUT}/walnut_light_n.webp')


@job
def turk():
    """Azulejos do banho turco (fig. 87): painel claro de botehs, faixa de rinceaux florais em tom profundo e piso de quadrifólios."""
    g = np.random.default_rng(9)
    n = 1024
    im, d = canvas(n, '9fc3b4')

    def boteh(x, y, s, r, cs):
        for k, c in ((1, cs[0]), (.8, cs[1]), (.55, cs[2])):
            pts = []
            for t in np.linspace(0, math.tau, 40):
                q = 44 * k; u, v = math.cos(t) * q * (.78 - .22 * math.sin(t)), math.sin(t) * q * 1.25
                if v > 0:
                    u += s * (v / 55) ** 2 * 26 * k
                a = r; pts.append((x + u * math.cos(a) - v * math.sin(a), y - (u * math.sin(a) + v * math.cos(a))))
            d.polygon(pts, fill=rgb(c))
        petals(d, x, y + 6, 22, 7, 5, rgb(cs[3])); poly(d, x, y + 6, 6, 10, 0, rgb('c9a24a'))

    def m(ox, oy):
        for i in range(4):
            for j in range(4):
                x, y = (i + .5) * 256 + ox, (j + .5) * 256 + oy; s = 1 if (i + j) % 2 else -1
                spiral(d, x - s * 66, y + 90, 40, 0, s, 5, rgb('4f8a86'), 1.1, rgb('6fa393')); spiral(d, x + s * 78, y - 88, 36, 3.1, s, 5, rgb('4f8a86'), 1.1, rgb('6fa393'))
                boteh(x, y, s, .25 * s, ('1f5f73', 'd8dcc4', '2f7f86', '1f4f6a'))
                petals(d, x + 128, y, 34, 8, 8, rgb('2d6c80')); petals(d, x + 128, y, 20, 8, 5, rgb('d9d6b8')); poly(d, x + 128, y, 6, 10, 0, rgb('b8743a'))
                petals(d, x, y + 128, 28, 6, 8, rgb('3f8d7e')); poly(d, x, y + 128, 7, 10, 0, rgb('d9d6b8'))
    wrapdraw(m, n)
    k = grout(n, 4, .012)
    a = np.asarray(im.filter(ImageFilter.GaussianBlur(1))) / 255. * (.84 + .24 * noise(n, 9, 3, 41)[..., None])
    save('tile_paisley', a * (.6 + .4 * k[..., None]), nrm(k * .5 + .08 * noise(n, 14, 2, 44), 2), .12 + .5 * (1 - k))
    n = 512
    im, d = canvas(n, '174a63')

    def b(ox, oy):
        c = n / 2
        for y, s in ((128, 1), (384, -1)):
            spiral(d, c + ox - s * 20, y + oy, 128, 1.57 * s, s, 15, rgb('cfd6bd'), 1.15, rgb('4fa08e')); spiral(d, c + ox + s * 150, y + 90 + oy, 62, 3.1, -s, 10, rgb('cfd6bd'), 1.1, rgb('4fa08e'))
            petals(d, c + ox - s * 26, y + oy, 62, 9, 14, rgb('e4e0c6')); petals(d, c + ox - s * 26, y + oy, 38, 9, 9, rgb('b8743a')); poly(d, c + ox - s * 26, y + oy, 11, 14, 0, rgb('d9b45a'))
    wrapdraw(b, n)
    for x in (0, n - 26):
        d.rectangle([x, 0, x + 26, n], fill=rgb('2f8478')); d.rectangle([x + 9, 0, x + 17, n], fill=rgb('d9b45a'))
    a = np.asarray(im.filter(ImageFilter.GaussianBlur(.8))) / 255.; k = np.ones((n, n)); k[:4] = 0
    save('tile_band', a * (.55 + .45 * k[..., None]), nrm(k * .5 + .05 * noise(n, 9, 2, 5), 2), .12 + .5 * (1 - k))
    n = 1024
    im, d = canvas(n, 'd9d5c4')

    def q(ox, oy):
        for i in range(4):
            for j in range(4):
                x, y = (i + .5) * 256 + ox, (j + .5) * 256 + oy; e = (i + j) % 2
                for r, c in ((58, '7f9a98' if e else '5d8390'), (48, 'e6e2d2' if e else 'a9c0bd')):
                    for t in range(4):
                        u, v = math.cos(t * math.pi / 2 + .785) * 56, math.sin(t * math.pi / 2 + .785) * 56
                        d.ellipse([x + u - r, y + v - r, x + u + r, y + v + r], fill=rgb(c))
                star(d, x, y, 66, 26, 4, .785 if e else 0, rgb('3f6878')); poly(d, x, y, 15, 14, 0, rgb('c9b37a'))
                poly(d, i * 256 + ox, j * 256 + oy, 30, 4, 0, rgb('3f6878')); poly(d, i * 256 + ox, j * 256 + oy, 17, 4, 0, rgb('c9b37a'))
    wrapdraw(q, n)
    k = grout(n, 4, .014)
    a = np.asarray(im.filter(ImageFilter.GaussianBlur(1))) / 255. * (.8 + .28 * noise(n, 11, 3, 51)[..., None])
    save('tile_quatre', a * (.55 + .45 * k[..., None]), nrm(k * .6 + .06 * noise(n, 16, 2, 54), 2), .16 + .5 * (1 - k))


@job
def leaded_oval():
    """Janela do lounge: vidro martelado esverdeado e bandeira com medalhão oval amarelo e verde (Olympic, White Swan)."""
    w, h, S = 512, 1024, 2
    im = Image.new('RGB', (w * S, h * S), rgb('dfe6cf')); d = ImageDraw.Draw(im); L = (52, 46, 34)
    g = np.random.default_rng(12)
    v = lambda c, k=12: tuple(int(max(0, min(255, q + g.integers(-k, k)))) for q in rgb(c))
    for j in range(20):
        for i in range(8):
            x, y = i * 64, 307 + j * 36
            d.rectangle([x * S, y * S, (x + 64) * S, (y + 36) * S], fill=v('dbe4cc', 9), outline=L, width=2 * S)
            d.arc([(x + 6) * S, (y + 8) * S, (x + 58) * S, (y + 60) * S], 190, 350, fill=v('b9c79a'), width=5 * S)
    for i in range(8):
        for j in range(8):
            d.rectangle([i * 64 * S, j * 38.4 * S, (i + 1) * 64 * S, (j + 1) * 38.4 * S], fill=v(('cfdba6', 'e7e2b0', 'bcd0a0')[(i + j) % 3]), outline=L, width=2 * S)
    cx, cy = 256 * S, 153 * S
    for r, c in ((1, 'c9a23c'), (.88, 'f2e08a'), (.7, '7f9a4a'), (.62, 'f6eeb8')):
        d.ellipse([cx - 154 * S * r, cy - 108 * S * r, cx + 154 * S * r, cy + 108 * S * r], fill=rgb(c), outline=L, width=4 * S)
    for k in range(10):
        petal(d, cx, cy, k * math.tau / 10, 84 * S, 14 * S, v('8aa554')); petal(d, cx, cy, k * math.tau / 10 + .3, 56 * S, 11 * S, v('d9a63a'))
    d.ellipse([cx - 16 * S, cy - 16 * S, cx + 16 * S, cy + 16 * S], fill=rgb('b5533c'), outline=L, width=3 * S)
    im.resize((w, h), Image.LANCZOS).save(f'{OUT}/leaded_oval_d.webp', quality=84)


@job
def tapestry_hunt():
    """Tapeçaria de Aubusson da recepção, da série Chasses de Guise: caçada no bosque com cercadura floral."""
    w, h = 1024, 700
    im = Image.new('RGB', (w, h), rgb('7f8a78')); d = ImageDraw.Draw(im)
    g = np.random.default_rng(4)
    for j, c in enumerate(('a7b0a0', '8d9a80', '6f7f58', '5f6c42')):
        y = 230 + j * 90
        d.polygon([(0, h)] + [(x, y + 26 * math.sin(x / 90 + j * 2)) for x in range(0, w + 40, 40)] + [(w, h)], fill=rgb(c))
    for x, s in ((170, 1.3), (300, .8), (860, 1.35), (720, .8), (520, .6), (960, 1), (70, 1)):
        y0 = 430 + 60 * s
        d.polygon([(x - 14 * s, y0), (x + 14 * s, y0), (x + 7 * s, y0 - 230 * s), (x - 7 * s, y0 - 230 * s)], fill=rgb('4b3a26'))
        for _ in range(int(150 * s)):
            a, r = g.random() * 6.28, g.random() ** .5
            u, v = x + math.cos(a) * r * 110 * s, y0 - 250 * s + math.sin(a) * r * 95 * s
            e = 13 * s
            d.ellipse([u - e, v - e * .7, u + e, v + e * .7], fill=rgb(('3f5230', '55683a', '74804a', '8f9358')[int(g.integers(4))]))

    def horse(x, y, s, c, f=1):
        q = lambda *p: [(x + f * a * s, y + b * s) for a, b in p]
        d.polygon(q((-62, -20), (-50, -42), (10, -40), (40, -50), (62, -92), (82, -100), (104, -76), (98, -66), (80, -68), (62, -30), (50, 2), (-44, 4)), fill=rgb(c))
        for a, b, e in ((-52, 0, -74), (-38, 0, -30), (40, 0, 66), (30, 0, 22)):
            d.line(q((a, b), ((a + e) / 2 + 6, 34), (e, 62)), fill=rgb(c), width=int(11 * s), joint='curve')
        d.line(q((-60, -22), (-84, 0), (-88, 26)), fill=rgb('3a2a1c'), width=int(9 * s), joint='curve')
        d.polygon(q((-16, -38), (14, -38), (18, -88), (-4, -92)), fill=rgb('8e3a30')); d.ellipse([x + f * 6 * s - 11 * s, y - 116 * s, x + f * 6 * s + 11 * s, y - 92 * s], fill=rgb('d9b590')); d.polygon(q((-14, -110), (28, -112), (12, -128), (-6, -126)), fill=rgb('3b3340')); d.line(q((10, -74), (44, -62)), fill=rgb('8e3a30'), width=int(9 * s)); d.line(q((0, -40), (12, 6)), fill=rgb('5a4630'), width=int(10 * s))
    horse(300, 520, 1.15, 'd6c8ac'); horse(470, 500, .9, '6b4426'); horse(800, 540, 1.1, '8a5a34', -1)
    for x, y in ((560, 580), (610, 566), (655, 590), (430, 610)):
        d.polygon([(x - 34, y - 8), (x + 22, y - 14), (x + 44, y - 26), (x + 46, y - 12), (x + 24, y + 2), (x - 30, y + 4)], fill=rgb('e2d6bc'))
        for q in (-28, -18, 14, 24):
            d.line([(x + q, y), (x + q + 9, y + 24)], fill=rgb('e2d6bc'), width=5)
    im = im.filter(ImageFilter.GaussianBlur(1.2)); d = ImageDraw.Draw(im)
    for r, c in ((0, '4a2a22'), (8, 'b59655'), (14, '2f3a4a'), (74, 'b59655'), (80, '4a2a22')):
        d.rectangle([r, r, w - r - 1, h - r - 1], outline=rgb(c), width=7 if r != 14 else 60)
    for i in range(15):
        for y in (44, h - 44):
            x = 44 + i * (w - 88) / 14
            for k in range(5):
                petal(d, x, y, k * 1.257 + i, 34, 8, rgb('7f8a5a'))
            rose(d, x, y, 17, (rgb('b8605a'), rgb('e0b49a'), rgb('8c3a3c')), i)
    for j in range(1, 9):
        for x in (44, w - 44):
            y = 44 + j * (h - 88) / 9
            for k in range(5):
                petal(d, x, y, k * 1.257 + j, 34, 8, rgb('7f8a5a'))
            rose(d, x, y, 17, (rgb('c79a4c'), rgb('ecd8a0'), rgb('8a6a30')), j)
    a = np.asarray(im) / 255. * (.82 + .3 * g.random((h, w, 1))) * (.93 + .07 * np.sin(np.arange(h) * math.pi / 1.5))[:, None, None]
    Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).save(f'{OUT}/tapestry_hunt_d.webp', quality=84)



for k, f in J.items():
    if only and k not in only:
        continue
    f(); print(k, flush=True)
