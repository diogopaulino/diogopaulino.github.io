"""Toco, o mascote: recorta as duas poses de toco.webp e monta as outras expressões em camadas.

Uso: python toco.py  (pede opencv-python-headless e numpy; grava em ../assets/toco)
"""
from pathlib import Path

import cv2
import numpy as np

HERE = Path(__file__).parent
OUT = HERE.parent / 'assets' / 'toco'
SIZE = 512

source = cv2.imread(str(HERE / 'toco.webp')).astype(np.float32)
paper = np.median(np.concatenate([source[:20], source[-20:]]).reshape(-1, 3), 0)


def cut(img, belly):
    """Recorte com alfa real: o que falta para a cor do fundo vira transparência."""
    far = np.abs(img - paper).max(2)
    chroma = img.max(2) - img.min(2) - 15
    warm = cv2.GaussianBlur(img[..., 2] - img[..., 0], (0, 0), 1.2)
    solid = ((chroma > 45) | (far > 150) & (chroma > 18) | (warm > 9)).astype(np.uint8)
    solid = cv2.morphologyEx(solid, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
    # perto do chão só entra o laranja dos pés, nunca a sombra
    solid[887:][chroma[887:] < 70] = 0
    # a costura entre a barriga clara e o azul passa pelo cinza do fundo
    box = solid[600:868, belly]
    disc = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (25, 25))
    solid[600:868, belly] = cv2.morphologyEx(cv2.copyMakeBorder(box, 30, 30, 30, 30, cv2.BORDER_CONSTANT), cv2.MORPH_CLOSE, disc)[30:-30, 30:-30]
    lines = cv2.findContours(solid, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0]
    solid = cv2.drawContours(np.zeros_like(solid), [max(lines, key=cv2.contourArea)], -1, 1, -1)
    inner, outer = cv2.erode(solid, np.ones((5, 5))), cv2.dilate(solid, np.ones((7, 7)))
    w = inner.astype(np.float32)
    near = cv2.GaussianBlur(img * w[..., None], (0, 0), 4) / np.maximum(cv2.GaussianBlur(w, (0, 0), 4), 1e-4)[..., None]
    d = near - paper
    alpha = np.clip((((img - paper) * d).sum(2) / np.maximum((d * d).sum(2), 1) - .06) / .86, 0, 1)
    alpha = np.where(inner == 1, 1, np.where((outer == 1) & ((chroma >= 14) | (warm >= 4)), alpha, 0))
    a = alpha[..., None]
    clean = np.clip((img - (1 - a) * paper) / np.maximum(a, .02), 0, 255) * .5 + near * .5
    return np.dstack([np.where(inner[..., None] == 1, img, clean), alpha * 255]).clip(0, 255).astype(np.float32)


def half(left):
    img = source.copy()
    img[:, 720:] = paper if left else img[:, 720:]
    img[:, :720] = img[:, :720] if left else paper
    return img


idle, happy = cut(half(True), slice(290, 572)), cut(half(False), slice(1010, 1296))
rgb = idle[..., :3]
HW = rgb.shape[:2]
yy, xx = np.mgrid[:HW[0], :HW[1]].astype(np.float32)
# pontos medidos no recorte ampliado 4x do rosto
Z = lambda pts: np.array([(230 + x / 4, 180 + y / 4) for x, y in pts], np.float32)


def mask(poly, soft=.7):
    m = np.zeros(HW, np.uint8)
    cv2.fillPoly(m, [np.round(np.asarray(poly) * 16).astype(np.int32)], 255, cv2.LINE_AA, 4)
    m = m.astype(np.float32) / 255
    return cv2.GaussianBlur(m, (0, 0), soft) if soft else m


def turned(pts, ang, c):
    a = np.radians(ang)
    return pts @ np.array([[np.cos(a), np.sin(a)], [-np.sin(a), np.cos(a)]]) + np.array(c)


def ell(c, r, ang=0):
    t = np.linspace(0, 2 * np.pi, 120, endpoint=False)
    return turned(np.stack([r[0] * np.cos(t), r[1] * np.sin(t)], 1), ang, c).astype(np.float32)


def mix(a, b, m):
    return a * (1 - m[..., None]) + np.asarray(b, np.float32) * m[..., None]


def aff(im, M):
    return cv2.warpAffine(im, np.float32(M), (HW[1], HW[0]), flags=cv2.INTER_CUBIC,
                          borderMode=cv2.BORDER_CONSTANT).clip(0, 255 if im.ndim == 3 else 1)


UPPER = Z([(690, 1010), (705, 990), (740, 968), (790, 938), (840, 885), (880, 840), (930, 803), (1000, 780), (1080, 778),
           (1150, 795), (1210, 832), (1250, 885), (1272, 940), (1262, 988), (1240, 990), (1190, 985), (1100, 1006),
           (1000, 1045), (900, 1066), (830, 1066), (740, 1040), (700, 1030)])
LOWER = Z([(700, 1022), (740, 1035), (830, 1060), (900, 1060), (1000, 1036), (1100, 998), (1190, 978), (1230, 985),
           (1226, 1080), (1200, 1180), (1160, 1245), (1110, 1282), (1050, 1296), (975, 1283), (880, 1230), (790, 1150), (730, 1070)])
TOP = mask(UPPER, .6) * np.clip((rgb[..., 2] - rgb[..., 0] - 25) / 50, 0, 1)
BROWS = (Z([(118, 470), (135, 405), (175, 335), (230, 275), (300, 230), (380, 202), (450, 192), (510, 196), (550, 215),
            (577, 245), (574, 268), (545, 279), (490, 281), (420, 291), (340, 316), (260, 361), (185, 416)]),
         Z([(956, 165), (965, 130), (995, 102), (1040, 89), (1100, 89), (1160, 105), (1215, 145), (1255, 190), (1283, 236),
            (1240, 216), (1180, 186), (1110, 171), (1050, 173), (1000, 188), (970, 193)]))
EL, ER = ell((341, 374), (74, 69), -10), ell((537, 335), (50, 71), -10)
# a sombra do bico aberto sai junto com ele
CHIN = np.concatenate([LOWER[:8], LOWER[8:] + np.float32([4, 26])])


def skin(img, holes, blue=False):
    """Pele por baixo do que sai: luz interpolada da borda e textura de pelo do queixo."""
    hole = np.clip(sum(mask(h, 0) for h in holes), 0, 1)
    hole = cv2.dilate((hole > 0).astype(np.uint8), np.ones((5, 5)))
    bad = cv2.dilate(((TOP > .02) | (mask(LOWER, 0) > 0)).astype(np.uint8), np.ones((7, 7)))
    if blue:
        bad = bad * 0
    ok = (img[..., 0] - img[..., 2] > 60) & (img[..., 0] > 165) & (img[..., 2] < 95) & (hole == 0) if blue else (img.min(2) > 118) & (img[..., 2] - img[..., 0] > 4) & (img[..., 2] - img[..., 0] < 80) & (hole == 0) & (bad == 0)
    ok = cv2.erode(ok.astype(np.uint8), np.ones((3, 3))).astype(np.float32)
    fill = None
    for s in (60, 30, 15, 8, 4):
        w = cv2.GaussianBlur(ok, (0, 0), s)[..., None]
        f = cv2.GaussianBlur(img * ok[..., None], (0, 0), s) / np.maximum(w, 1e-6)
        k = np.clip(w * 4, 0, 1)
        fill = f if fill is None else fill * (1 - k) + f * k
    base = np.where(ok[..., None] > 0, img, fill)
    for _ in range(400):
        base = np.where(ok[..., None] > 0, img, cv2.blur(base, (5, 5)))
    base = cv2.GaussianBlur(base, (0, 0), 1.5)
    chip = rgb[215:250, 400:450] if blue else rgb[455:535, 300:395]
    chip = chip - cv2.GaussianBlur(chip, (0, 0), 5)
    row = np.hstack([chip, chip[:, ::-1]])
    t = np.vstack([row, row[::-1]])
    t = np.tile(t, (HW[0] // t.shape[0] + 1, HW[1] // t.shape[1] + 1, 1))[:HW[0], :HW[1]]
    return mix(img, base + t * .9, cv2.GaussianBlur(hole.astype(np.float32), (0, 0), 1.6)).clip(0, 255)


def beak(img):
    return mix(img, rgb, TOP)


def lids(img):
    """Pálpebras fechadas da pose feliz, recortadas pelo escuro e giradas para esta cabeça."""
    H = happy[..., :3].astype(np.float32)
    a = np.clip((185 - H.mean(2)) / 130, 0, 1) * (H.max(2) - H.min(2) < 48)
    for (x0, y0, x1, y1), src, dst in (((968, 318, 1122, 412), (1047, 366), (339, 388)),
                                       ((1192, 268, 1296, 350), (1243, 306), (537, 342))):
        box = np.zeros(HW, np.float32)
        box[y0:y1, x0:x1] = 1
        M = cv2.getRotationMatrix2D(src, -5, 1)
        M[:, 2] += np.array(dst, float) - src
        img = mix(img, (34, 26, 24), aff(a * box, M))
    return img


def jaw(img, scale):
    """Fecha o bico comprimindo a parte de baixo contra a linha do lábio."""
    p = np.array([467., 436.])
    u = np.array([1, -.06]) / np.hypot(1, .06)
    n = np.array([-u[1], u[0]])
    A = np.outer(u, u) * .97 + np.outer(n, n) * scale
    M = np.hstack([A, (p - A @ p)[:, None]])
    out = mix(skin(img, [LOWER, CHIN]), (22, 14, 70), cv2.erode(aff(mask(LOWER, 0), M), np.ones((5, 5))))
    return beak(mix(out, aff(rgb, M), aff(mask(LOWER, .6) * (rgb.min(2) < 120), M)))


def brows(img, left, right):
    """Sobrancelhas como camada: pelo azul por baixo e a peça girada por cima."""
    out, layers = img, []
    for poly, (dx, dy, turn) in zip(BROWS, (left, right)):
        mid = poly.mean(0)
        out = skin(out, [mid + (poly - mid) * [1.06, 1.22]], True)
        M = cv2.getRotationMatrix2D(tuple(map(float, mid)), turn, 1)
        M[:, 2] += dx, dy
        layers.append((aff(rgb, M), aff(mask(poly, .8), M)))
    for c, a in layers:
        out = mix(out, c, a)
    return out


def tear(img):
    t = np.linspace(0, 2 * np.pi, 120)
    drop = np.stack([9.5 * np.sin(t) * np.sin(t / 2), -13 * np.cos(t)], 1) + [292, 441]
    a = mask(drop, .7)
    g = np.clip((yy - 428) / 26, 0, 1)[..., None]
    img = mix(img, img * np.array([.86, .8, .78]), cv2.GaussianBlur(aff(a, [[1, 0, 1], [0, 1, 3]]), (0, 0), 2))
    img = mix(img, np.array([250, 214, 150.]) * (1 - g) + np.array([252, 178, 84.]) * g, a * .95)
    return mix(img, (255, 255, 255), mask(ell((289, 445), (2.2, 3.6), 20), .6))


IN_L, IN_R = ell((345.5, 380), (61.5, 55.5), -4), ell((536.5, 332), (38.5, 56), -10)
IRIS_AT = (342.3, 380.5)
IRIS = mask(ell(IRIS_AT, (48.5, 55)), .7)


def look(img, left, right):
    """Olhar: branco do olho refeito e a mesma íris reposicionada."""
    for inn, c, move, sx in ((IN_L, IRIS_AT, left, 1), (IN_R, (527, 336), right, .76)):
        y0, y1 = inn[:, 1].min(), inn[:, 1].max()
        g = np.clip((yy - y0) / (y1 - y0) * 2.2, 0, 1)[..., None]
        white = np.array([214, 208, 206.]) * (1 - g) + np.array([246, 243, 243.]) * g
        M = np.array([[sx, 0, c[0] + move[0] - sx * IRIS_AT[0]], [0, .97, c[1] + move[1] - .97 * IRIS_AT[1]]])
        img = mix(img, mix(white * np.ones_like(img), aff(rgb, M), aff(IRIS, M)), mask(inn, .7))
    return beak(img)


def shades(img):
    K, x0, y0, W, Hh = 4, 170, 250, 470, 240
    c = cv2.resize(img[y0:y0 + Hh, x0:x0 + W], None, fx=K, fy=K, interpolation=cv2.INTER_CUBIC)

    def m(poly):
        z = np.zeros(c.shape[:2], np.uint8)
        cv2.fillPoly(z, [((np.asarray(poly, float) - [x0, y0]) * K).astype(np.int32)], 255, cv2.LINE_AA)
        return cv2.GaussianBlur(z.astype(np.float32) / 255, (0, 0), 1.6)

    def lens_at(ce, r):
        t = np.linspace(0, 2 * np.pi, 200, endpoint=False)
        f = lambda v: np.sign(v) * np.power(np.abs(v), .6)
        q = np.stack([r[0] * f(np.cos(t)), r[1] * f(np.sin(t))], 1)
        q[:, 0] *= 1 - .1 * (q[:, 1] / r[1])
        return turned(q, -12, ce)

    Y, X = np.mgrid[:c.shape[0], :c.shape[1]] / float(K)
    pair = ((342, 374), (80, 59)), ((541, 330), (55, 57))
    frame = (46, 30, 26)
    shadow = np.clip(sum(m(lens_at((ce[0] + 2, ce[1] + 9), r)) for ce, r in pair), 0, 1)
    c = mix(c, c * np.array([.55, .5, .5]), cv2.GaussianBlur(shadow, (0, 0), 22) * .7)
    c = mix(c, frame, m([(268, 372), (180, 372), (178, 386), (268, 396)]) * np.clip((X + x0 - 182) / 34, 0, 1))
    c = mix(c, frame, m([(414, 350), (455, 338), (492, 322), (492, 335), (456, 351), (414, 364)]))
    for ce, r in pair:
        c = mix(c, frame, m(lens_at(ce, r)))
        inner = m(lens_at(ce, (r[0] - 8, r[1] - 8)))
        g = np.clip((Y + y0 - (ce[1] - r[1])) / (2 * r[1]), 0, 1)
        lens = np.array([44, 24, 20.]) + np.power(g, 1.6)[..., None] * np.array([150, 72, 16.])
        c = mix(c, lens, inner)
        u = (X + x0 - ce[0]) / r[0] + .42 * (Y + y0 - ce[1]) / r[1]
        glint = (((u > -.62) & (u < -.22)) | ((u > -.12) & (u < 0))).astype(np.float32)
        c = mix(c, (255, 246, 238), inner * cv2.GaussianBlur(glint, (0, 0), 3) * np.clip(1.15 - g * 1.1, 0, 1) * .55)
        rim = m(lens_at(ce, (r[0] - 1.5, r[1] - 1.5))) - m(lens_at((ce[0] + 1, ce[1] + 2.5), (r[0] - 3, r[1] - 3)))
        c = mix(c, (190, 150, 130), np.clip(rim, 0, 1) * .6)
    out = img.copy()
    out[y0:y0 + Hh, x0:x0 + W] = cv2.resize(c, (W, Hh), interpolation=cv2.INTER_AREA)
    return beak(out)


def moods():
    bare = beak(skin(rgb, [EL, ER]))
    yield 'blink', beak(lids(bare))
    yield 'think', brows(jaw(look(rgb, (9, -9), (9, -9)), .42), (3, 8, -9), (0, -9, 4))
    yield 'sad', tear(brows(jaw(look(rgb, (0, 4), (-1, 3)), .24), (4, -4, 13), (-3, -1, -13)))
    yield 'cool', brows(shades(bare), (0, -6, 0), (1, -13, 4))


def save(name, img, alpha, centre):
    """Quadro comum às poses: pés no mesmo ponto para a troca não pular."""
    im = np.dstack([img * alpha[..., None] / 255, alpha]).clip(0, 255)
    im = cv2.copyMakeBorder(im, 0, 0, 200, 200, cv2.BORDER_CONSTANT)[10:950, centre - 270:centre + 670]
    im = cv2.resize(im, (SIZE, SIZE), interpolation=cv2.INTER_AREA)
    im[..., :3] = im[..., :3] * 255 / np.maximum(im[..., 3:], 1)
    cv2.imwrite(str(OUT / f'{name}.webp'), im.clip(0, 255).round().astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 88])


if __name__ == '__main__':
    save('idle', rgb, idle[..., 3], 393)
    save('happy', happy[..., :3], happy[..., 3], 1130)
    for name, img in moods():
        save(name, img, idle[..., 3], 393)
