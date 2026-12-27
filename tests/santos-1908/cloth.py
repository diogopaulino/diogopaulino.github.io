"""Tecidos, chapéus e saias procedurais e recoloração das roupas fotografadas."""
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter


def noise(size, cells, octaves=4, seed=0):
    r = np.random.default_rng(seed)
    out, amp, tot = np.zeros((size, size)), 1, 0
    for o in range(octaves):
        n = min(size, cells << o)
        g = r.random((n, n))
        g = np.pad(g, ((0, 1), (0, 1)), mode='wrap').astype(np.float32)
        im = Image.fromarray(g).resize((size + size // n, size + size // n), Image.BICUBIC)
        out += np.asarray(im)[:size, :size] * amp
        tot += amp
        amp *= .5
    return out / tot


def to_img(rgb, a=None):
    rgb = np.clip(rgb, 0, 1)
    if a is None:
        a = np.ones(rgb.shape[:2])
    return Image.fromarray((np.dstack([rgb, a]) * 255 + .5).astype(np.uint8), 'RGBA')


def fabric(color, kind='wool', size=512, seed=0, color2=(1, 1, 1), dirt=0.):
    """Devolve (cor RGBA, altura) de um retalho de tecido repetível."""
    c = np.array(color, float)
    y, x = np.mgrid[0:size, 0:size] / size
    fine = np.random.default_rng(seed).normal(0, 1, (size, size))
    fine = gaussian_filter(fine, .7, mode='wrap') * 2
    big = noise(size, 4, 4, seed + 1)
    h = .5 + .06 * fine
    base = np.ones((size, size, 3)) * c
    if kind == 'wool':
        tw = np.sin((x + y) * size * 1.4) * .5 + .5
        h += .05 * tw
        base *= (.9 + .08 * tw + .05 * fine + .16 * (big - .5))[..., None]
    elif kind == 'linen':
        thr = noise(size, 64, 2, seed + 5)
        h += .08 * (np.sin(x * size * 1.6) + np.sin(y * size * 1.6)) * .5
        base *= (.95 + .035 * fine + .12 * (big - .5) + .08 * (thr - .5))[..., None]
    elif kind == 'stripe':
        s = np.clip((np.sin(x * 2 * np.pi * 42) - .35) * 5, 0, 1)[..., None]
        base = base * (1 - s) + np.array(color2) * s
        base *= (.96 + .03 * fine + .1 * (big - .5))[..., None]
    elif kind == 'plaid':
        a = (np.sin(x * 2 * np.pi * 14) > .75) * .5 + (np.sin(y * 2 * np.pi * 14) > .75) * .5
        base = base * (1 - a[..., None] * .6) + np.array(color2) * a[..., None] * .6
        base *= (.95 + .04 * fine)[..., None]
    elif kind == 'burlap':
        w = np.sin(x * np.pi * 2 * 64) * np.sin(y * np.pi * 2 * 64)
        h += .2 * w
        base *= (.82 + .16 * w + .07 * fine + .25 * (big - .5))[..., None]
    elif kind == 'straw':
        w = np.sin(y * np.pi * 2 * 30)
        k = np.sin(x * np.pi * 2 * 90 + np.sign(w) * 1.6)
        h += .25 * w + .1 * k
        base *= (.84 + .1 * w + .08 * k + .05 * fine + .2 * (big - .5))[..., None]
    elif kind == 'felt':
        base *= (.94 + .05 * fine + .2 * (big - .5))[..., None]
    elif kind == 'print':
        r = np.random.default_rng(seed + 9)
        a = np.zeros((size, size))
        for _ in range(46):
            cx, cy, rr = r.random(), r.random(), .018 + .022 * r.random()
            dx, dy = (x - cx + .5) % 1 - .5, (y - cy + .5) % 1 - .5
            d, t = np.hypot(dx, dy), np.arctan2(dy, dx)
            a = np.maximum(a, np.clip((rr * (.7 + .3 * np.cos(5 * t)) - d) * 220, 0, 1))
        base = base * (1 - a[..., None]) + np.array(color2) * a[..., None]
        base *= (.95 + .04 * fine + .1 * (big - .5))[..., None]
    if dirt:
        d = np.clip((noise(size, 3, 5, seed + 3) - .5) * 4, 0, 1)[..., None] * dirt
        base = base * (1 - d) + np.array([.2, .15, .1]) * d
    return to_img(base), h


def recolor(img, color, keep=.6, seed=0, dirt=0., mask=None, stripes=None, lo=.35, hi=1.5, bright=None):
    """Troca a cor da roupa preservando costuras, vincos e desgaste da foto.

    `bright`: abaixo deste brilho é tecido; acima fica como está (colarinho, gravata).
    """
    a = np.asarray(img).astype(float) / 255
    rgb, al = a[..., :3], a[..., 3]
    lum = rgb @ [.3, .59, .11]
    sel = al > .5 if mask is None else mask
    if bright is not None:
        sel = sel & (lum < bright)
    mean = np.median(lum[sel]) if sel.any() else .5
    n = lum.shape[0]
    d = np.clip((lum + .02) / (mean + .02), lo, hi) ** keep
    fine = np.random.default_rng(seed).normal(0, 1, lum.shape)
    big = noise(n, 6, 4, seed + 1)[:lum.shape[0], :lum.shape[1]] if lum.shape[0] == lum.shape[1] else .5
    d = d * (1 + .035 * fine + .16 * (big - .5))
    out = np.array(color) * d[..., None]
    if stripes is not None:
        s = np.clip((lum - mean) / (lum[sel].std() + 1e-3) * .8 + .5, 0, 1)[..., None]
        out = (np.array(color) * s + np.array(stripes) * (1 - s)) * (1 + .03 * fine + .12 * (big - .5))[..., None]
    if dirt:
        k = np.clip((noise(n, 4, 5, seed + 3) - .5) * 4, 0, 1)[..., None] * dirt
        out = out * (1 - k) + np.array([.2, .15, .1]) * k
    if bright is not None:
        w = np.clip((lum - bright) * 8, 0, 1)[..., None]
        out = out * (1 - w) + rgb * w
    return to_img(out, al)


class Head:
    """Medidas do crânio para assentar chapéu: elipse na altura da testa."""

    def __init__(self, P, body_idx, hair):
        h = P[body_idx]
        self.top = h[:, 1].max()
        self.y = self.top - .092
        ring = h[np.abs(h[:, 1] - self.y) < .012]
        self.cx = 0.
        self.z0, self.z1 = ring[:, 2].min(), ring[:, 2].max()
        self.cz = (self.z0 + self.z1) / 2
        self.rx = ring[:, 0].max() + hair
        self.rz = (self.z1 - self.z0) / 2 + hair
        self.top += hair * .7


def revolve(hd, prof, seg=28, tilt=0., tone=None, uvs=(3, 1), wob=0.):
    """Perfil [(folga além da cabeça, altura)] girado na elipse da cabeça.

    `folga` pode ser função do ângulo (0 = frente). Devolve peça fechada em cima.
    """
    pos, uv = [], []
    L = [0.]
    vals = [(p[0](0) if callable(p[0]) else p[0], p[1](0) if callable(p[1]) else p[1]) for p in prof]
    for i in range(1, len(prof)):
        L.append(L[-1] + np.hypot(vals[i][0] - vals[i - 1][0], vals[i][1] - vals[i - 1][1]))
    for i, (o, h) in enumerate(prof):
        for j in range(seg + 1):
            t = 2 * np.pi * j / seg
            oo = o(t) if callable(o) else o
            hh = h(t) if callable(h) else h
            rx, rz = max(0, hd.rx + oo), max(0, hd.rz + oo)
            y = hd.y + hh + wob * np.sin(3 * t + 1) * (1 if oo > .02 else 0)
            z = hd.cz + np.cos(t) * rz
            y += tilt * (z - hd.cz)
            pos.append([np.sin(t) * rx, y, z])
            uv.append([uvs[0] * j / seg, uvs[1] * L[i] / L[-1]])
    n, tri = seg + 1, []
    for i in range(len(prof) - 1):
        for j in range(seg):
            a, b, c, d = i * n + j, i * n + j + 1, (i + 1) * n + j, (i + 1) * n + j + 1
            tri += [[a, b, d], [a, d, c]]
    return np.array(pos), np.array(uv), np.array(tri)


def hat(kind, hd):
    """Lista de (posições, uv, triângulos, material)."""
    # quepe e gorro assentam acima da testa
    up = .024 if kind in ('kepi', 'navy', 'sailor') else 0
    hd.y += up
    H = hd.top - hd.y
    dome = lambda y0, y1, e: [(lambda t, a=a: (np.cos(a) ** .8 - 1) * hd.rx + e, y0 + (y1 - y0) * np.sin(a)) for a in np.linspace(0, np.pi / 2, 7)]
    front = lambda t: max(0, np.cos(t))
    out = []
    if kind == 'boater':
        crown = H + .012
        out.append((*revolve(hd, [(.062, -.001), (.062, .004), (.003, .004), (.001, crown), (-.012, crown + .004), (-.2, crown + .004)], tilt=-.05, uvs=(4, 2)), 'straw'))
        out.append((*revolve(hd, [(.0065, .005), (.0065, .038)], tilt=-.05), 'band'))
        out.append((*revolve(hd, [(.0, -.003), (.062, -.003)], tilt=-.05, uvs=(4, .6)), 'straw'))
    elif kind == 'straw':
        b = lambda t: .088 + .012 * np.sin(2 * t + .6) + .006 * np.sin(5 * t)
        dr = lambda t: -.022 + .014 * np.cos(2 * t) + .008 * np.sin(3 * t + 1)
        crown = H + .02
        out.append((*revolve(hd, [(b, dr), (b, lambda t: dr(t) + .004), (.03, .0), (.004, .008), (-.004, crown * .7), (-.022, crown * .95), (-.05, crown), (-.2, crown * .96)], uvs=(5, 3)), 'straw'))
        out.append((*revolve(hd, [(.0, -.002), (.03, -.004), (b, lambda t: dr(t) - .002)], uvs=(5, 1)), 'straw'))
        out.append((*revolve(hd, [(.0085, .008), (.0065, .034)]), 'band'))
    elif kind == 'bowler':
        curl = lambda t: .006 + .016 * np.sin(t) ** 2
        crown = H + .022
        out.append((*revolve(hd, [(.036, curl), (.04, lambda t: curl(t) + .003), (.034, lambda t: curl(t) * .7), (.01, -.001), (.003, .004), (.004, .03), *dome(.045, crown, .004)]), 'felt'))
        out.append((*revolve(hd, [(0, -.004), (.02, -.002), (.036, curl)]), 'felt'))
        out.append((*revolve(hd, [(.0075, .003), (.0085, .026)]), 'band'))
    elif kind == 'cap':
        o = lambda t: .012 + .012 * front(t) + .006 * abs(np.sin(t))
        lift = lambda t: .034 - .018 * front(t) + .012 * front(t + np.pi)
        top = H + .012
        out.append((*revolve(hd, [(.0, -.012), (.004, -.002), (o, lift), (lambda t: o(t) - .004, lambda t: lift(t) + .012), (-.03, lambda t: top * .92 - .01 * front(t)), (-.06, top), (-.2, top)], tilt=-.1, uvs=(3, 2)), 'cloth'))
        v = lambda t: .001 + .05 * np.clip((np.cos(t) - .35) / .65, 0, 1) ** .5
        d = lambda t: -.006 - .016 * np.clip((np.cos(t) - .35) / .65, 0, 1)
        out.append((*revolve(hd, [(.0, -.004), (v, d), (v, lambda t: d(t) + .004), (.002, .003)], tilt=-.1), 'cloth'))
    elif kind in ('kepi', 'navy'):
        flare = .034 if kind == 'navy' else .004
        h = H + (.004 if kind == 'navy' else .012)
        rise = lambda t: h + .014 * front(t)
        out.append((*revolve(hd, [(.001, -.012), (.003, .03), (flare, lambda t: rise(t) - .016), (flare - .004, lambda t: rise(t) - .006), (-.03, lambda t: rise(t) + .004), (-.2, h)], tilt=-.06), 'cloth'))
        out.append((*revolve(hd, [(.0055, -.013), (.0085, .02)], tilt=-.06), 'band'))
        v = lambda t: .001 + .042 * np.clip((np.cos(t) - .4) / .6, 0, 1) ** .5
        d = lambda t: -.012 - .026 * np.clip((np.cos(t) - .4) / .6, 0, 1)
        out.append((*revolve(hd, [(.0, -.012), (v, d), (v, lambda t: d(t) + .003), (.002, -.008)], tilt=-.06), 'peak'))
    elif kind == 'sailor':
        out.append((*revolve(hd, [(.001, -.004), (.003, .03), (.02, H * .62), (.026, H * .72), (.014, H * .95), (-.03, H + .006), (-.2, H + .008)], tilt=-.03), 'cloth'))
        out.append((*revolve(hd, [(.0055, -.005), (.0075, .024)], tilt=-.03), 'band'))
    elif kind in ('ladyhat', 'girlhat'):
        w = .1 if kind == 'ladyhat' else .055
        b = lambda t: w + .014 * np.sin(2 * t) + .006 * np.sin(5 * t + 2)
        dr = lambda t: -.004 + .018 * np.cos(2 * t + .4)
        hd.y += .018
        crown = H + .004
        out.append((*revolve(hd, [(b, dr), (b, lambda t: dr(t) + .003), (.03, .004), (.006, .008), (.004, crown * .7), (-.018, crown), (-.2, crown + .006)], tilt=-.06, uvs=(5, 3)), 'straw'))
        out.append((*revolve(hd, [(-.01, -.002), (.03, 0), (b, lambda t: dr(t) - .002)], tilt=-.06, uvs=(5, 1)), 'straw'))
        bow = lambda t: .008 + .012 * max(0, np.cos(3 * t + .5)) + .014 * max(0, np.cos(t - 1.1)) ** 6
        out.append((*revolve(hd, [(.004, .006), (bow, .018), (bow, .034), (.004, .046)], tilt=-.06), 'band'))
        hd.y -= .018
    elif kind == 'turban':
        tw = lambda k: (lambda t: .012 + .012 * np.sin(2 * t + k) ** 2)
        out.append((*revolve(hd, [(-.002, -.03), (tw(0), -.014), (tw(.8), .012), (tw(1.6), .04), (lambda t: .006 + .006 * np.sin(3 * t), .066), (-.02, H + .012), (-.06, H + .03), (-.2, H + .03)], uvs=(3, 2)), 'cloth'))
    hd.y -= up
    return out


def skirt(P, body_idx, y0, y1, flare, pleat, belt=.007, seg=48, rows=15):
    """Saia: justa na cintura, acompanha o quadril e abre até a barra. Devolve também o peso das coxas."""
    B = P[body_idx]
    H = B[:, 1].max()
    hip = H * .53
    ring = B[(np.abs(B[:, 1] - y0) < .02) & (np.abs(B[:, 0]) < .13 * H)]
    cz = (ring[:, 2].min() + ring[:, 2].max()) / 2
    B = B[(B[:, 1] > .2 * H) & (np.abs(B[:, 0]) < .15 * H) & (np.abs(B[:, 2] - cz) < .16 * H)]
    a = np.arctan2(B[:, 0], B[:, 2] - cz) % (2 * np.pi)
    r = np.hypot(B[:, 0], B[:, 2] - cz)
    bins = (a / (2 * np.pi) * seg).astype(int) % seg

    def ringat(y):
        rr = np.zeros(seg)
        near = np.abs(B[:, 1] - y) < .025
        np.maximum.at(rr, bins[near], r[near])
        for _ in range(4):
            rr = np.maximum(rr, .5 * (np.roll(rr, 1) + np.roll(rr, -1)))
        return np.convolve(np.r_[rr[-3:], rr, rr[:3]], np.ones(7) / 7, 'valid')[:seg]
    ang = np.linspace(0, 2 * np.pi, seg + 1)
    pos, uv, w = [], [], []
    prev = np.zeros(seg)
    waist = ringat(y0) + belt
    ys = np.linspace(0, 1, rows)
    for i, k in enumerate(ys):
        y = y0 + (y1 - y0) * k
        step = flare * (y0 - y1) / rows * min(1.4, k * 2.4)
        prev = np.maximum(prev + step, ringat(y) + belt + .012 * min(1, k * 4)) if i else waist
        for j, t in enumerate(ang):
            q = prev[j % seg] * (1 + pleat * k * np.sin(t * 13 + .6 * np.sin(3 * t)) + pleat * .5 * k * np.sin(t * 5 + 1))
            pos.append([np.sin(t) * q, y + .008 * k * np.sin(t * 5), cz + np.cos(t) * q * (1 + .1 * min(1, k * 3) * (np.cos(t) < 0))])
            uv.append([j / seg, k])
            f = np.clip((hip - y) / (hip * .55), 0, 1) ** .8 * .72
            s = np.clip(.5 + np.sin(t) * .8, 0, 1)
            w.append([1 - f, f * s, f * (1 - s)])
    n, tri = seg + 1, []
    for i in range(rows - 1):
        for j in range(seg):
            a0, b0, c0, d0 = i * n + j, i * n + j + 1, (i + 1) * n + j, (i + 1) * n + j + 1
            tri += [[a0, d0, b0], [a0, c0, d0]]
    return np.array(pos), np.array(uv), np.array(tri), np.array(w), (cz, waist)


def tuck(pos, y0, cz, waist, arm):
    """Blusa para dentro da saia: fecha na cintura e some por baixo dela."""
    seg = len(waist)
    a = np.arctan2(pos[:, 0], pos[:, 2] - cz) % (2 * np.pi)
    r = np.hypot(pos[:, 0], pos[:, 2] - cz)
    lim = waist[(a / (2 * np.pi) * seg).astype(int) % seg]
    k = np.clip((y0 + .075 - pos[:, 1]) / .07, 0, 1)
    k = k * k * (3 - 2 * k) * (arm < .05)
    f = np.where(r > lim * .95, 1 - k * (1 - lim * .95 / np.maximum(r, 1e-6)), 1)
    out = pos.copy()
    out[:, 0] *= f
    out[:, 2] = cz + (out[:, 2] - cz) * f
    return out
