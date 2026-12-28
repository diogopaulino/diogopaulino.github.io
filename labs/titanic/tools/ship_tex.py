"""Texturas próprias do casco: chapas rebitadas em fiadas alternadas (shell), paredes de chapa pintada (house) e bandeiras (flags).
uso: python ship_tex.py <pasta_tex>   ·   v cresce com a altura (flipY = false no app)"""
import sys, math
import numpy as np
from PIL import Image, ImageDraw

OUT = sys.argv[1]


def fbm(n, cells, octs=4, seed=0, ay=1):
    """Ruído tileável por soma de grades periódicas interpoladas."""
    from scipy import ndimage as ndi
    g = np.random.RandomState(seed); o = np.zeros((n, n)); a = 1; t = 0
    for k in range(octs):
        c = cells * 2 ** k; m = g.rand(max(1, c // ay), c); y = np.arange(n) / n * m.shape[0]; x = np.arange(n) / n * c
        o += a * ndi.map_coordinates(m, np.meshgrid(y, x, indexing='ij'), order=3, mode='grid-wrap'); t += a; a *= .5
    return o / t


def normal(h, px):
    """h e px em metros; linha cresce com v."""
    du = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * px); dv = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / (2 * px)
    n = np.stack([-du, -dv, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n * .5 + .5


def save(a, name, q):
    Image.fromarray(np.clip(a * 255 + .5, 0, 255).astype(np.uint8)).convert('RGB').save(f'{OUT}/{name}.webp', quality=q, method=6)


def rivets(h, pts, r, k, px):
    """Cabeças semiesféricas de raio r (m) e altura k nos pontos (u, v) em metros."""
    n = h.shape[0]; w = int(r / px) + 2
    for (u, v) in pts:
        cx, cy = u / px, v / px; ix, iy = int(cx), int(cy); xx = np.arange(ix - w, ix + w + 1); yy = np.arange(iy - w, iy + w + 1)
        d = ((xx + .5 - cx)[None] ** 2 + (yy + .5 - cy)[:, None] ** 2) * px * px / (r * r); b = np.sqrt(np.clip(1 - d, 0, 1)) * k
        s = np.ix_(yy % n, xx % n); h[s] += b


ST = 9.144


def shell(n=1024):
    """Seis fiadas de 1,524 m por tile, alternando fiada de dentro e de fora; topos defasados; rebites duplos nas sobreposições."""
    px = ST / n; v = (np.arange(n) + .5) * px; u = (np.arange(n) + .5) * px; h = np.zeros((n, n)); sh = ST / 6; rv = []
    lap = .11
    for i in range(6):
        out = i % 2 == 0; y0, y1 = i * sh, (i + 1) * sh; ub = (i * 3.91 + 1.2) % ST
        inside = (v >= y0) & (v < y1); t = (v[inside] - y0) / sh; d = np.abs((u - ub + ST / 2) % ST - ST / 2)
        bul = -.007 * (4 * t * (1 - t))[:, None] * (1 - np.exp(-(d / .5) ** 2))[None]                                   # chapa levemente cedida entre cavernas
        h[inside] += bul + (.026 if out else 0)
        if out:                                                              # fiada de fora cobre a de dentro
            for e, s in ((y0, -1), (y1, 1)):
                m = np.abs((v - (e + s * lap / 2) + ST / 2) % ST - ST / 2) < lap / 2; h[m] = np.maximum(h[m], .026)
        jm = np.abs(d) < px * 1.1; h[np.ix_(inside, jm)] -= .006
        for c in np.arange(y0 + (0 if out else lap) + .06, y1 - (0 if out else lap) - .03, .095):
            rv += [(ub + e, c) for e in (-.13, -.055, .055, .13)]
        if out:
            for c in np.arange(0, ST - .04, ST / 88):
                rv += [(c, y0 - lap * .72 + .03), (c + ST / 176, y0 + .045), (c, y1 + lap * .72 - .03), (c + ST / 176, y1 - .045)]
    for f in np.arange(.4, ST, .9144):                                       # linhas de cavernas, quase imperceptíveis
        d = np.abs((u - f + ST / 2) % ST - ST / 2); h += .0016 * np.exp(-(d / .05) ** 2)[None]
    h += (fbm(n, 9, 3, 4) - .5) * .014
    rivets(h, rv, .017, .0065, px); return h, px


h, px = shell(); save(normal(h, px), 'shell_n', 84)
g = fbm(512, 6, 5, 7); st = fbm(512, 48, 3, 9, 16); save(np.repeat((.42 + .3 * g + .22 * (st - .5))[..., None], 3, -1), 'shell_r', 72)


def house(n=1024, L=4.4):
    px = L / n; u = (np.arange(n) + .5) * px; h = np.zeros((n, n)); rv = []
    for i, ub in enumerate((.3, 2.5)):
        d = np.abs((u - ub + L / 2) % L - L / 2); h += (.006 * (d < .06))[None]; rv += [(ub + e, c) for e in (-.035, .035) for c in np.arange(.03, L, L / 58)]
    v = u
    for vb in (.25, 2.95):
        d = np.abs((v - vb + L / 2) % L - L / 2); h += (.006 * (d < .05))[:, None]; rv += [(c, vb) for c in np.arange(.02, L, L / 58)]
    h += (fbm(n, 5, 2, 3) - .5) * .006 + (fbm(n, 40, 3, 5) - .5) * .0012         # ondulação da chapa e camadas de tinta
    rivets(h, rv, .011, .004, px); return h, px


h, px = house(); save(normal(h, px), 'house_n', 82)

# ---- bandeiras: quadrantes de 512 × 256 num atlas de 1024 × 512
W, H_ = 1024, 512; im = Image.new('RGB', (W * 2, H_ * 2), (255, 255, 255)); d = ImageDraw.Draw(im)
RED, BLUE, WHITE = (176, 28, 38), (22, 34, 88), (240, 236, 226)


def union(x, y, w, h):
    s = 4; I = Image.new('RGB', (w * s, h * s), BLUE); q = ImageDraw.Draw(I); w_, h_ = w * s, h * s
    for c, t in ((WHITE, .2), (None, 0)):
        if c:
            q.line([(0, 0), (w_, h_)], fill=c, width=int(h_ * t)); q.line([(0, h_), (w_, 0)], fill=c, width=int(h_ * t))
    L = math.hypot(w_, h_)
    for sx, sy in ((1, 1), (-1, 1), (1, -1), (-1, -1)):                       # aspas vermelhas deslocadas de Santo Patrício
        cx, cy = w_ / 2, h_ / 2; ux, uy = sx * w_ / L, sy * h_ / L; nx, ny = -uy, ux
        if sx * sy < 0:
            nx, ny = -nx, -ny
        k = h_ * .066; q.polygon([(cx, cy), (cx + ux * L, cy + uy * L), (cx + ux * L + nx * k * (1 if sx > 0 else -1), cy + uy * L + ny * k * (1 if sx > 0 else -1)), (cx + nx * k * (1 if sx > 0 else -1), cy + ny * k * (1 if sx > 0 else -1))], fill=RED)
    q.rectangle([w_ / 2 - h_ / 6, 0, w_ / 2 + h_ / 6, h_], fill=WHITE); q.rectangle([0, h_ / 2 - h_ / 6, w_, h_ / 2 + h_ / 6], fill=WHITE)
    q.rectangle([w_ / 2 - h_ / 10, 0, w_ / 2 + h_ / 10, h_], fill=RED); q.rectangle([0, h_ / 2 - h_ / 10, w_, h_ / 2 + h_ / 10], fill=RED); im.paste(I.resize((w, h), Image.LANCZOS), (x, y))


def star(cx, cy, r, c, n=5):
    d.polygon([(cx + math.sin(k * math.pi / n) * (r if k % 2 == 0 else r * .39), cy - math.cos(k * math.pi / n) * (r if k % 2 == 0 else r * .39)) for k in range(2 * n)], fill=c)


d.rectangle([0, 0, W, H_], fill=BLUE); union(0, 0, W // 2, H_ // 2)            # pavilhão azul da Reserva Naval (Smith tinha a licença 690)
d.rectangle([W, 0, 2 * W, H_], fill=(188, 30, 40)); star(W + 300, H_ / 2, 130, WHITE)                       # flâmula da White Star Line
for i in range(13):                                                          # Estados Unidos em abril de 1912: 46 estrelas
    d.rectangle([0, H_ + i * H_ / 13, W, H_ + (i + 1) * H_ / 13], fill=RED if i % 2 == 0 else WHITE)
d.rectangle([0, H_, W * .4, H_ + H_ * 7 / 13], fill=BLUE)
for r, k in enumerate((8, 7, 8, 8, 7, 8)):
    for c in range(k):
        star(W * .4 * (c + .5 + (.5 if k == 7 else 0)) / 8, H_ + H_ * 7 / 13 * (r + .5) / 6, 17, WHITE)
d.rectangle([W, H_, 2 * W, 2 * H_], fill=BLUE); d.rectangle([W + W * .3, H_ + H_ * .28, W + W * .7, H_ + H_ * .72], fill=WHITE)                       # Blue Peter, içada antes de zarpar
n = np.asarray(im.resize((1024, 512), Image.LANCZOS)).astype(float); w = np.random.RandomState(1).normal(0, 5, n.shape[:2] + (1,)); Image.fromarray(np.clip(n * .94 + w, 0, 255).astype(np.uint8)).save(f'{OUT}/flags_d.webp', quality=82, method=6)
def setts(n=1024):
    """Calçamento de paralelepípedos de granito, tile de 2 m: 18 fiadas de 11 cm, pedras de 15 a 24 cm tortas, cantos arredondados, topo gasto e juntas com terra."""
    from scipy import ndimage as ndi
    T_ = 2.; px = T_ / n; R = np.random.RandomState(12); rows = 18; rh = T_ / rows
    big, fine, dirt = fbm(n, 4, 5, 3), fbm(n, 90, 3, 9), fbm(n, 14, 4, 5)
    y, x = np.mgrid[0:n, 0:n]; wx, wy = (fbm(n, 9, 3, 21) - .5) * .05 / px, (fbm(n, 9, 3, 22) - .5) * .05 / px           # fiadas nunca retas
    D = np.zeros((n, n)); tone = np.zeros((n, n)); hue = np.zeros((n, n, 3)); lift = np.zeros((n, n)); tx = np.zeros((n, n)); u = (np.arange(n) + .5) * px
    for r in range(rows):
        k = 10; e = np.sort((np.arange(k) + R.uniform(-.2, .2, k)) / k * T_ + R.uniform(0, .2)); e = np.r_[e, e[0] + T_]; ys = np.where((u >= r * rh) & (u < (r + 1) * rh))[0]; b = u[ys] - r * rh
        for a0, a1 in zip(e[:-1], e[1:]):
            q = (u - a0) % T_; xs = np.where(q < a1 - a0)[0]; w = a1 - a0; hx, hy = w / 2 - R.uniform(.003, .007), rh / 2 - R.uniform(.002, .006); c = R.uniform(.018, .034)
            X = np.abs(q[xs] - w / 2)[None] - hx + c; Y = np.abs(b - rh / 2)[:, None] - hy + c
            i = np.ix_(ys, xs); D[i] = np.where(np.maximum(X, Y) < 0, c - np.maximum(X, Y), c - np.hypot(np.maximum(X, 0), np.maximum(Y, 0))); tone[i] = R.uniform(.62, 1.12); hue[i] = R.uniform(-.008, .008, 3) + np.array([.022, 0, -.018]) * R.rand(); lift[i] = R.uniform(-.004, .004); tx[i] = (q[xs][None] - w / 2) * R.uniform(-.05, .05) + (b[:, None] - rh / 2) * R.uniform(-.07, .07)
    m = lambda a: ndi.map_coordinates(a, [(y + wy) % n, (x + wx) % n], order=1, mode='grid-wrap')
    D = m(D) + (fine - .5) * .007; tone, lift, tx = m(tone), m(lift), m(tx); hue = np.stack([m(hue[..., i]) for i in range(3)], -1)
    g = np.clip(D / .026, 0, 1); dome = 1 - (1 - g) ** 2.2; joint = np.clip(-D / .004 + .6, 0, 1)
    h = dome * .013 + (lift + tx) * g + fine * .0016 + big * .006
    st = (np.array([.50, .482, .458]) + hue) * tone[..., None] * (.66 + .34 * dome[..., None]) * (.80 + .40 * fine[..., None])
    soil = np.array([.21, .185, .15]) * (.7 + .7 * fine[..., None]); k = np.clip(joint + np.clip(1 - g * 1.6, 0, 1) * np.clip(dirt * 2.2 - .7, 0, 1), 0, 1)[..., None]
    d = (st * (1 - k) + soil * k) * (.76 + .42 * big[..., None]) * (1 - .16 * np.clip(dirt * 3 - 1.7, 0, 1)[..., None])
    save(np.clip(d, 0, 1), 'setts_d', 78); save(normal(h, px), 'setts_n', 80)


def corr(n=512):
    """Chapa ondulada: passo de 7,6 cm, tile de 2,432 m, com emendas e parafusos."""
    T_ = 2.432; px = T_ / n; u = (np.arange(n) + .5) * px; h = np.tile(.009 * np.cos(u / .076 * 2 * math.pi), (n, 1)); v = u[:, None]; h += np.where(v % T_ < .04, .003, 0); save(normal(h, px), 'corr_n', 82)


setts(); corr()
print('ok')
