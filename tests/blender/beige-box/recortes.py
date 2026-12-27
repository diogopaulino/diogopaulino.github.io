"""Recortes em perspectiva dos HDRIs (Poly Haven, CC0) para papel de parede, pôsteres e vista da janela."""
import os, sys
os.environ['OPENCV_IO_ENABLE_OPENEXR'] = '1'
import numpy as np, cv2
from PIL import Image
W = os.environ['BEIGE_WORK']


def load(n):
    return cv2.imread(f'{W}/ph/hdri/{n}.hdr', -1)[..., ::-1].astype('float32')


def crop(im, yaw, pitch, fov, w, h, roll=0):
    f = .5 * w / np.tan(np.radians(fov) / 2)
    x, y = np.meshgrid(np.arange(w) - w / 2 + .5, h / 2 - .5 - np.arange(h))
    d = np.stack([x, y, np.full_like(x, f)], -1)
    d /= np.linalg.norm(d, axis=-1, keepdims=True)
    p = np.radians(pitch)
    dy = d[..., 1] * np.cos(p) + d[..., 2] * np.sin(p)
    dz = -d[..., 1] * np.sin(p) + d[..., 2] * np.cos(p)
    lon = np.arctan2(d[..., 0], dz) + np.radians(yaw)
    lat = np.arcsin(np.clip(dy, -1, 1))
    H, L = im.shape[:2]
    u = (lon / (2 * np.pi) + .5) % 1 * L - .5
    v = np.clip((.5 - lat / np.pi) * H - .5, 0, H - 1.001)
    u0, v0 = np.floor(u).astype(int), np.floor(v).astype(int)
    a, b = (u - u0)[..., None], (v - v0)[..., None]
    g = lambda i, j: im[np.clip(j, 0, H - 1), i % L]
    return (g(u0, v0) * (1 - a) + g(u0 + 1, v0) * a) * (1 - b) + (g(u0, v0 + 1) * (1 - a) + g(u0 + 1, v0 + 1) * a) * b


def tone(x, ev=0, sat=1.0, con=1.0, tint=(1, 1, 1)):
    x = x * 2.0 ** ev * np.array(tint)
    x = np.clip((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0, 1) ** (1 / 2.2)
    l = x @ np.array([.21, .72, .07])
    x = l[..., None] + (x - l[..., None]) * sat
    return Image.fromarray((np.clip((x - .5) * con + .5, 0, 1) * 255).round().astype('uint8'))


if __name__ == '__main__':
    if sys.argv[1:2] == ['pano']:
        ims = []
        for n in sys.argv[2:]:
            im = load(n)
            k = im.shape[0] // 400
            t = tone(im[::k, ::k] / np.median(im) * .35)
            ims.append(np.asarray(t)[:400, :800])
        Image.fromarray(np.vstack(ims)).save(f'{W}/pano.jpg')
    else:
        jobs = {
            'wallpaper': ('bismarckturm_hillside', -62, 9, 72, 1024, 768),
            'janela_dia': ('illovo_beach_balcony', 118, 4, 62, 1024, 1024),
            'janela_noite': ('rooftop_night', 20, 9, 62, 1024, 1024),
            'foto_praia': ('umhlanga_sunrise', 41, 6, 44, 1000, 1400),
            'foto_carro': ('cobblestone_street_night', 152, -6, 50, 1000, 1400),
            'foto_cidade': ('shanghai_bund', 38, 6, 60, 1400, 1000),
            'foto_janela': ('residential_garden', -20, 5, 60, 1000, 750),
        }
        ev = dict(foto_carro=-2.6, foto_cidade=-3.2, janela_noite=-2.4, wallpaper=-.4, foto_praia=-.7, janela_dia=-.3)
        sat = dict(wallpaper=1.45, foto_praia=1.35, foto_carro=1.2, foto_cidade=1.2)
        for k, (n, *a) in jobs.items():
            im = load(n)
            tone(crop(im, *a) / np.median(im) * .3, ev.get(k, 0), sat.get(k, 1.1), 1.08).save(f'{W}/gen/{k}.png')
