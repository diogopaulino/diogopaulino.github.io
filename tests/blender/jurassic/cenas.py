"""Cenários fotográficos (Poly Haven, CC0): reduz o panorama, grava a luz em HDR pequeno e acha o sol.
Uso: python3 cenas.py <pasta com jpg 8k e hdr 1k> <saída>"""
import sys, re, json
import numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
C = dict(pinheiral='misty_pines', floresta='forest_slope', mata='whipple_creek_regional_park_04', riacho='lauter_waterfall', deserto='goegap', praia='secluded_beach', vale='champagne_castle_1', charco='flamingo_pan', campo='dry_orchard_meadow')


def le(p):
    b = open(p, 'rb').read(); m = re.search(rb'-Y (\d+) \+X (\d+)\n', b); H, W = int(m[1]), int(m[2]); i = m.end(); o = np.zeros((H, W, 4), np.uint8)
    for y in range(H):
        i += 4
        for c in range(4):
            x = 0
            while x < W:
                n = b[i]; i += 1
                if n > 128:
                    o[y, x:x + n - 128, c] = b[i]; i += 1; x += n - 128
                else:
                    o[y, x:x + n, c] = np.frombuffer(b, np.uint8, n, i); i += n; x += n
    return o[..., :3].astype(np.float32) * np.exp2(o[..., 3:].astype(np.float32) - 136)


def grava(p, a):
    m = a.max(2); e = np.ceil(np.log2(np.maximum(m, 1e-9))); f = np.exp2(8 - e)[..., None]; q = np.concatenate([np.clip(a * f, 0, 255), (e + 128)[..., None]], 2).astype(np.uint8)
    open(p, 'wb').write(b'#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y %d +X %d\n' % a.shape[:2] + q.tobytes())


src, out = sys.argv[1:3]; r = {}
for n, k in C.items():
    im = Image.open(f'{src}/{k}.jpg').convert('RGB')
    for w, sufixo in ((6144, ''), (4096, '-m')):
        im.resize((w, w // 2), Image.LANCZOS).save(f'{out}/{n}{sufixo}.webp', quality=68, method=4)
    a = le(f'{src}/{k}.hdr'); H, W = a.shape[:2]; L = a.mean(2); y, x = np.unravel_index(L[:H // 2 + 20].argmax(), (H // 2 + 20, W)); m = L > L[y, x] * .5; m[H // 2 + 20:] = 0; yy, xx = np.where(m); sel = (abs(yy - y) < 20) & (abs(xx - x) < 20); y, x = yy[sel].mean(), xx[sel].mean()
    ph, th = np.pi * (y + .5) / H, 2 * np.pi * (x + .5) / W; med = float(np.median(L)); w = np.sin(np.pi * (np.arange(H) + .5) / H)[:, None]; irr = float((np.minimum(L, L[y.astype(int), x.astype(int)] * .02 + med * 20) * w).sum() / w.sum() / W)
    b = a.reshape(H // 4, 4, W // 4, 4, 3).mean((1, 3)); b = np.minimum(b, med * 60); grava(f'{out}/{n}.hdr', b)
    r[n] = dict(fi=round(float(ph), 4), teta=round(float(th), 4), pico=round(float(L.max() / med), 1), med=round(med, 3), cor=[round(float(q), 3) for q in a[int(y), int(x)] / a[int(y), int(x)].max()])
print(json.dumps(r))
