"""Recorte em perspectiva de um HDRI do Poly Haven (CC0), com exposição automática e curva fílmica."""
import cv2, numpy as np, functools
@functools.lru_cache(4)
def hdr(n, half=False):
    a = cv2.imread(f'ph/hdri/{n}.hdr', cv2.IMREAD_UNCHANGED)[:, :, ::-1]; return cv2.resize(a, None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA) if half else a
def vista(n, w, h, yaw=0, pitch=0, fov=60, ev=0, half=False, roll=0):
    a = hdr(n, half); H, W = a.shape[:2]; f = h / 2 / np.tan(np.radians(fov / 2)); x, y = np.meshgrid(np.arange(w) - w / 2, h / 2 - np.arange(h))
    r = np.radians(roll); x, y = x * np.cos(r) - y * np.sin(r), x * np.sin(r) + y * np.cos(r); p = np.radians(pitch); z = np.full_like(x, f, float); y, z = y * np.cos(p) + z * np.sin(p), z * np.cos(p) - y * np.sin(p)
    lon = np.arctan2(x, z) + np.radians(yaw); lat = np.arctan2(y, np.hypot(x, z))
    a = np.clip(np.nan_to_num(a, nan=50, posinf=50), 0, 50).astype('f4'); mx, my = ((lon / 2 / np.pi + .5) % 1 * W).astype('f4'), ((.5 - lat / np.pi) * H).astype('f4')
    # a cúbica passa do ponto e fica negativa em volta de lâmpada: a linear segura o piso
    c, l = (cv2.remap(a, mx, my, q, borderMode=cv2.BORDER_WRAP) for q in (cv2.INTER_CUBIC, cv2.INTER_LINEAR)); c = np.clip(c, l * .7, l * 1.4)
    k = np.exp(np.mean(np.log(c.mean(2) + 1e-4))); c = c * (.16 / k) * 2 ** ev; c = c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14); return np.clip(c, 0, 1) ** (1 / 2.2)
