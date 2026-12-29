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


# ---- plantas: 4 colunas × 2 linhas de 512 × 1024
ORDEM = ['trigo1', 'trigo2', 'capim', 'papoula', 'cipreste', 'oliveira', 'pinheiro', 'giesta']
A = np.zeros((2048, 2048, 4), 'f')
N = np.zeros((2048, 2048, 3), 'f') + (.5, .5, 1)
for k, n in enumerate(ORDEM):
    z = np.load(W + 'atlas/' + n + '.npz')
    c, m = z['c'].astype('f'), z['n'].astype('f')
    x = np.arange(512)
    fade = np.clip(np.minimum(x, 511 - x) / 14, 0, 1)[None]
    y = np.arange(1024)[:, None]
    al = c[..., 3] * fade * np.clip(y / 6, 0, 1)
    ix = edt(c[..., 3] < .6, return_distances=False, return_indices=True)
    cor = c[ix[0], ix[1], :3]
    nn = m[ix[0], ix[1], :3]
    j, i = divmod(k, 4)
    A[j * 1024:(j + 1) * 1024, i * 512:(i + 1) * 512] = np.dstack([cor, al])
    N[j * 1024:(j + 1) * 1024, i * 512:(i + 1) * 512] = nn
salva(A, 'plantas.webp', 86)
salva(N[::2, ::2], 'plantas_n.webp', 80)
for nome, l in (('plantas_512.webp', 2),):
    B = np.dstack([cv2.resize(A[..., :3], None, fx=1 / l, fy=1 / l, interpolation=cv2.INTER_AREA), cv2.resize(A[..., 3], None, fx=1 / l, fy=1 / l, interpolation=cv2.INTER_AREA)])
    salva(B, nome, 84)

# ---- pele: queimada de sol, com poros e a cicatriz da sobrancelha
S = np.array(Image.open(W + 'packs/data/skins/onlytheghosts_old_eurasian_male/old_eurasian_male_diffuse.png').convert('RGB')).astype('f') / 255
S = cv2.resize(S, (2048, 2048), interpolation=cv2.INTER_AREA)
l = S.mean(2, keepdims=True)
S = l + (S - l) * 1.12
R = np.random.default_rng(4)
manch = gf(R.normal(0, 1, (512, 512)), 9)
manch = cv2.resize((manch / manch.std()).astype('f'), (2048, 2048), interpolation=cv2.INTER_CUBIC)[..., None]
S = S * np.array([.80, .67, .57]) * (1 + manch * np.array([.022, .03, .034]))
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

F = cv2.imread(W + 'out/fios.png', cv2.IMREAD_UNCHANGED).astype('f') / 255
salva(F, 'fios.webp', 88)
for a, b in (('eyes/materials/brown_eye.png', 'olho.webp'), ('eyelashes/eyelashes02/eyelashes02.png', 'cilios.webp')):
    im = Image.open(W + 'packs/data/' + a).convert('RGBA')
    im.thumbnail((512, 512), Image.LANCZOS)
    salva(np.array(im) / 255., b, 86)

# ---- ladrilhos: cor, normal e arm
for n, t in dict(rough_linen=512, wool_boucle=512, brown_leather=1024, farm_soil=1024, withered_grass=1024, stony_dirt_path=1024, rock_wall_10=1024, rock_boulder_dry=1024, roof_09=1024).items():
    os.makedirs(O + n, exist_ok=True)
    for m, q in (('diff', 80), ('nor', 78), ('arm', 74)):
        im = Image.open(f'{W}ph/{n}/{m}.jpg').convert('RGB').resize((t, t), Image.LANCZOS)
        im.save(f'{O}{n}/{m}.webp', 'WEBP', quality=q, method=6)
        if t == 1024:
            os.makedirs(f'{O}{n}/512', exist_ok=True)
            im.resize((512, 512), Image.LANCZOS).save(f'{O}{n}/512/{m}.webp', 'WEBP', quality=q, method=6)
os.system(f'du -sh {O}; du -sh {O}*')
