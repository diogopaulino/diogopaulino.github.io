"""
Atlas de textura: corpo, cabeça e cabelo (opacidade) num quadrado só.

    corpo      u 0–0,625        v 0–1
    cabeça     u 0,625–1        v 0,4375–1
    cabelo     u 0,625–1        v 0–0,4375      (alfa do TGA; o resto do atlas tem alfa 1)

O mestre é montado em 2048² com 8 px de margem replicada em volta de cada região e depois
reduzido (1024² visitante, 512² multidão); a cor sob o alfa do cabelo é dilatada para não
escurecer as pontas dos fios na filtragem.
"""
import numpy as np
from PIL import Image

MASTER = 2048
PAD = 8
LAYOUT = {'body': (0.0, 0.0, 0.625, 1.0), 'head': (0.625, 0.4375, 1.0, 1.0), 'opacity': (0.625, 0.0, 1.0, 0.4375)}


def rect_px(kind):
    u0, v0, u1, v1 = LAYOUT[kind]
    x0, x1 = round(u0 * MASTER), round(u1 * MASTER)
    y0, y1 = round((1 - v1) * MASTER), round((1 - v0) * MASTER)
    return x0, y0, x1, y1


def uv_xform(kind):
    """uv' = o + s·uv para a região (desconta a margem)."""
    x0, y0, x1, y1 = rect_px(kind)
    w, h = x1 - x0 - 2 * PAD, y1 - y0 - 2 * PAD
    return ((x0 + PAD) / MASTER, 1 - (y1 - PAD) / MASTER, w / MASTER, h / MASTER)


def dilate(rgb, alpha, rounds=24):
    """Espalha a cor dos pixels opacos para os transparentes vizinhos."""
    rgb = rgb.astype(np.float32)
    known = alpha > 8
    for _ in range(rounds):
        if known.all():
            break
        acc = np.zeros_like(rgb)
        cnt = np.zeros(known.shape, dtype=np.float32)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            k = np.roll(known, (dy, dx), axis=(0, 1))
            acc += np.roll(rgb, (dy, dx), axis=(0, 1)) * k[..., None]
            cnt += k
        new = (~known) & (cnt > 0)
        rgb[new] = acc[new] / cnt[new][:, None]
        known |= new
    if not known.all() and known.any():
        rgb[~known] = rgb[known].mean(0)
    return rgb.clip(0, 255).astype(np.uint8)


def place(canvas, kind, img):
    x0, y0, x1, y1 = rect_px(kind)
    w, h = x1 - x0 - 2 * PAD, y1 - y0 - 2 * PAD
    a = np.asarray(img.resize((w, h), Image.LANCZOS))
    a = np.pad(a, ((PAD, PAD), (PAD, PAD), (0, 0)), mode='edge')
    canvas[y0:y1, x0:x1] = a


def color(paths, has_alpha):
    """paths: {'body': tga, 'head': tga, 'opacity': tga?} → imagem RGBA 2048²."""
    canvas = np.zeros((MASTER, MASTER, 4), dtype=np.uint8)
    canvas[..., 3] = 255
    for kind, path in paths.items():
        im = Image.open(path)
        if kind == 'opacity':
            im = im.convert('RGBA')
            a = np.asarray(im)
            # reduz antes de dilatar: mais rápido e a dilatação alcança mais longe
            x0, y0, x1, y1 = rect_px(kind)
            w, h = x1 - x0 - 2 * PAD, y1 - y0 - 2 * PAD
            pm = a[..., :3].astype(np.float32) * (a[..., 3:4] / 255.0)
            pm = np.asarray(Image.fromarray(pm.clip(0, 255).astype(np.uint8)).resize((w, h), Image.LANCZOS)).astype(np.float32)
            al = np.asarray(Image.fromarray(a[..., 3]).resize((w, h), Image.LANCZOS)).astype(np.float32)
            rgb = pm / np.maximum(al[..., None] / 255.0, 1 / 255.0)
            rgb = dilate(rgb.clip(0, 255), al, rounds=64)
            out = np.dstack([rgb, al.clip(0, 255).astype(np.uint8)])
            out = np.pad(out, ((PAD, PAD), (PAD, PAD), (0, 0)), mode='edge')
            canvas[y0:y1, x0:x1] = out
        else:
            place(canvas, kind, im.convert('RGBA'))
            x0, y0, x1, y1 = rect_px(kind)
            canvas[y0:y1, x0:x1, 3] = 255
    if 'opacity' not in paths:
        x0, y0, x1, y1 = rect_px('opacity')
        canvas[y0:y1, x0:x1, :3] = canvas[y0 - 1, x0:x1, :3].mean(0).astype(np.uint8)
    img = Image.fromarray(canvas, 'RGBA')
    return img if has_alpha else img.convert('RGB')


def normal(paths):
    canvas = np.zeros((MASTER, MASTER, 4), dtype=np.uint8)
    canvas[..., :3] = (128, 128, 255)
    for kind, path in paths.items():
        place(canvas, kind, Image.open(path).convert('RGBA'))
    return Image.fromarray(canvas[..., :3], 'RGB')


def reduce(img, size, renorm=False):
    if img.mode == 'RGBA':
        a = np.asarray(img)
        rgb = Image.fromarray(a[..., :3]).resize((size, size), Image.LANCZOS)
        al = Image.fromarray(a[..., 3]).resize((size, size), Image.LANCZOS)
        out = Image.merge('RGBA', (*rgb.split(), al))
    else:
        out = img.resize((size, size), Image.LANCZOS)
    if renorm:
        v = np.asarray(out).astype(np.float32) / 127.5 - 1
        v /= np.maximum(np.linalg.norm(v, axis=2, keepdims=True), 1e-6)
        out = Image.fromarray(((v + 1) * 127.5).round().clip(0, 255).astype(np.uint8), 'RGB')
    return out
