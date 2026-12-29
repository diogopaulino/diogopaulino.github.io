"""Texturas da Terra em cada idade, a partir das costas do modelo PALEOMAP (Scotese, CC BY) servidas pelo GPlates.

Uso: planeta.py <pasta json> <saída> idades...
Relevo, vegetação, gelo e nuvens são reconstruções artísticas em cima da costa real do modelo.
"""
import json, os, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import distance_transform_edt as edt, gaussian_filter as gf, map_coordinates as mc

W, H = 2048, 1024
lat = np.pi * (.5 - (np.arange(H) + .5) / H); lon = 2 * np.pi * ((np.arange(W) + .5) / W - .5); LA, LO = np.meshgrid(lat, lon, indexing='ij')
P = np.stack([np.cos(LA) * np.cos(LO), np.sin(LA), np.cos(LA) * np.sin(LO)], -1)


def ruido(f, sem, o=6, ganho=.52):
    """fBm na esfera: sem emenda nem deformação nos polos."""
    g = np.random.default_rng(sem).random((48, 48, 48)).astype(np.float32); s = 0; a = 1; t = 0
    for k in range(o):
        q = (P * f * 2 ** k + 17.3 * k + 24) % 48; s = s + a * mc(g, [q[..., 0], q[..., 1], q[..., 2]], order=1, mode='grid-wrap'); t += a; a *= ganho
    return s / t


def planeta(ma, src, out):
    j = json.load(open(f'{src}/P{ma}.json')); im = Image.new('L', (W * 2, H * 2)); d = ImageDraw.Draw(im)
    for f in j['features']:
        g = f['geometry']; ps = [g['coordinates']] if g['type'] == 'Polygon' else g['coordinates'] if g['type'] == 'MultiPolygon' else []
        for p in ps:
            q = np.array(p[0], float); x = np.degrees(np.unwrap(np.radians(q[:, 0])))
            for o in (-360, 0, 360):
                d.polygon([((a + o + 180) / 360 * W * 2, (90 - b) / 180 * H * 2) for a, b in zip(x, q[:, 1])], fill=255)
    m = np.asarray(im.resize((W, H), Image.LANCZOS)) / 255.; n = ruido(9, 3); m = gf(m, 1.2) + (n - .5) * .5; terra = m > .5
    esc = np.maximum(np.cos(LA), .15); dt = edt(terra) * esc; da = edt(~terra); n1, n2, n3 = ruido(3, 5), ruido(14, 7), ruido(5, 11)
    alt = np.clip(dt / 90, 0, 1) ** .6 * .35 + np.clip(1 - np.abs(n1 - .5) * 9, 0, 1) ** 2 * np.clip(dt / 14, 0, 1) * (.35 + n2)
    la = np.abs(np.degrees(LA)) + (n3 - .5) * 22; seco = np.exp(-((la - 24) / 9) ** 2) * np.clip(.35 + dt / 60 + (n1 - .5) * 2, 0, 1); quente = ma > 60
    mata, ralo, areia, rocha = [np.array(c, float) for c in ((.045, .085, .028), (.15, .16, .06), (.43, .31, .17), (.24, .20, .15))]
    k = lambda a: np.clip(a, 0, 1)[..., None]
    c = mata * (1 - k((la - 38) / 25 + (n2 - .5))) + ralo * k((la - 38) / 25 + (n2 - .5)); c = c * (1 - k(seco * 1.25)) + areia * (.75 + .5 * n2[..., None]) * k(seco * 1.25); c = c * (1 - k(alt * 1.5 - .45)) + rocha * k(alt * 1.5 - .45)
    gelo = k((la - (64 if not quente else 200)) / 5) if ma == 0 else k(0 * la); neve = k((alt - .85) * 5) * k((la - 30) / 20); c = c * (1 - np.maximum(gelo, neve)) + .82 * np.maximum(gelo, neve)
    gy, gx = np.gradient(gf(alt, .8)); c = c * np.clip(1 + (gx + gy) * 9, .5, 1.6)[..., None]
    raso = np.exp(-da / 5)[..., None]; mar = np.array([.008, .028, .075]) * (.85 + .3 * n1[..., None]) + np.array([.02, .13, .15]) * raso * .8
    if ma == 0:
        mar = mar * (1 - gelo * (la > 74)[..., None]) + .75 * gelo * (la > 74)[..., None]
    a = np.clip((m - .5) * 14 + .5, 0, 1)[..., None]; c = mar * (1 - a) + c * a; os.makedirs(out, exist_ok=True)
    s = np.where(c <= .0031308, c * 12.92, 1.055 * np.maximum(c, 1e-6) ** (1 / 2.4) - .055); Image.fromarray((np.clip(s, 0, 1) * 255).astype(np.uint8)).save(f'{out}/{ma}.webp', quality=84, method=6)
    Image.fromarray(np.stack([(a[..., 0] * 255), np.clip(alt * 200, 0, 255), a[..., 0] * 0], -1).astype(np.uint8)).resize((1024, 512)).save(f'{out}/{ma}-m.jpg', quality=80); print(ma, round(float((a[..., 0] * np.cos(LA)).sum() / np.cos(LA).sum()), 3))


if __name__ == '__main__':
    for x in sys.argv[3:]:
        planeta(int(x), *sys.argv[1:3])
    faixa = np.exp(-(np.degrees(LA) / 9) ** 2) * .16 + np.exp(-((np.abs(np.degrees(LA)) - 50) / 16) ** 2) * .16 - np.exp(-((np.abs(np.degrees(LA)) - 22) / 9) ** 2) * .10
    w = [ruido(2.2, 21 + i, 4) - .5 for i in range(3)]; P = P + np.stack(w, -1) * .75; n = ruido(4, 31, 8, .58); v = np.clip((n - .50 + faixa) * 4.2, 0, 1) ** 1.3; Image.fromarray((v * 255).astype(np.uint8)).save(f'{sys.argv[2]}/nuvens.webp', quality=82)
