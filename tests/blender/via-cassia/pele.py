# Texturas do lab: atlas de plantas, pele, fios e conjuntos ladrilháveis em WebP.
import os, glob, math, numpy as np, cv2
from PIL import Image
from scipy.ndimage import distance_transform_edt as edt, gaussian_filter as gf

W = os.environ['VIA_WORK'] + '/'
O = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../labs/via-cassia/assets/')
os.makedirs(O, exist_ok=True)


def salva(a, nome, q=84):
    a = (np.clip(a, 0, 1) * 255 + .5).astype('uint8')
    Image.fromarray(a).save(O + nome, 'WEBP', quality=q, method=6, exact=True)
    print(nome, a.shape, os.path.getsize(O + nome) // 1024, 'KB')


# ---- pele: queimada de sol, com poros e a cicatriz da sobrancelha
S = np.array(Image.open(W + 'packs/data/skins/onlytheghosts_old_eurasian_male/old_eurasian_male_diffuse.png').convert('RGB')).astype('f') / 255
S = cv2.resize(S, (2048, 2048), interpolation=cv2.INTER_AREA)
S[1520:, 2000:] = S[1500, 1990]
l = S.mean(2, keepdims=True)
S = l + (S - l) * .92
R = np.random.default_rng(4)
manch = gf(R.normal(0, 1, (512, 512)), 9)
manch = cv2.resize((manch / manch.std()).astype('f'), (2048, 2048), interpolation=cv2.INTER_CUBIC)[..., None]
S = S * np.array([.80, .725, .665]) * (1 + manch * np.array([.022, .03, .034]))
pts = np.load(W + 'cicatriz.npy') if os.path.exists(W + 'cicatriz.npy') else None
H = gf(R.normal(0, 1, (2048, 2048)), 1.1)
H = H / H.std() * .10 + gf(R.normal(0, 1, (2048, 2048)), 2.4) * .8
H += (l[..., 0] - gf(l[..., 0], 5)) * 9
if pts is not None:
    ma = np.zeros((2048, 2048), 'f')
    p = (pts * [2048, -2048] + [0, 2048]).astype(int)
    for a, b in zip(p[:-1], p[1:]):
        cv2.line(ma, tuple(map(int, a)), tuple(map(int, b)), 1.0, 5, cv2.LINE_AA)
    ma = gf(ma, 1.5)[..., None]
    S = S * (1 - ma * .55) + np.array([.62, .36, .30]) * ma * .55
    H -= ma[..., 0] * 2.4
salva(S, 'pele.webp', 86)
gx, gy = np.gradient(H, axis=1), np.gradient(H, axis=0)
nn = np.dstack([-gx, gy, np.full_like(gx, 1.35)])
nn /= np.linalg.norm(nn, axis=2, keepdims=True)
salva(cv2.resize((nn * .5 + .5).astype('f'), (1024, 1024), interpolation=cv2.INTER_AREA), 'pele_n.webp', 78)

