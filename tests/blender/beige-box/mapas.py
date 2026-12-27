"""Limpa o ruído dos mapas assados (OIDN) e grava WebP + luz.json.
python mapas.py <pasta assets>
Cada grupo vira L = t^4 * escala, com t em 8 bits. Mesa, CRT e TV têm cor quase constante:
só a luminância é gravada, uma por canal da mesma imagem."""
import sys, os, json, ctypes, glob
import numpy as np, cv2
from PIL import Image
W = os.environ['BEIGE_WORK']
OUT = sys.argv[1]
RGB, PACK = ('dia', 'noite', 'teto'), ('mesa', 'crt', 'tv')
import bpy
lib = ctypes.CDLL(glob.glob(bpy.utils.resource_path('LOCAL') + '/../lib/libOpenImageDenoise.so.2')[0])
P, S = ctypes.c_void_p, ctypes.c_size_t
for n, r, a in (('oidnNewDevice', P, [ctypes.c_int]), ('oidnCommitDevice', None, [P]), ('oidnNewFilter', P, [P, ctypes.c_char_p]),
                ('oidnSetSharedFilterImage', None, [P, ctypes.c_char_p, P, ctypes.c_int, S, S, S, S, S]), ('oidnSetFilterBool', None, [P, ctypes.c_char_p, ctypes.c_bool]),
                ('oidnCommitFilter', None, [P]), ('oidnExecuteFilter', None, [P]), ('oidnGetDeviceError', ctypes.c_int, [P, ctypes.POINTER(ctypes.c_char_p)])):
    f = getattr(lib, n)
    f.restype, f.argtypes = r, a
dev = lib.oidnNewDevice(1)
lib.oidnCommitDevice(dev)


def denoise(a, guia=None, kind=b'RT'):
    a = np.ascontiguousarray(a, 'float32')
    o = np.empty_like(a)
    h, w = a.shape[:2]
    f = lib.oidnNewFilter(dev, kind)
    lib.oidnSetSharedFilterImage(f, b'color', a.ctypes.data, 3, w, h, 0, 0, 0)
    lib.oidnSetSharedFilterImage(f, b'output', o.ctypes.data, 3, w, h, 0, 0, 0)
    lib.oidnSetFilterBool(f, b'hdr', True)
    if guia is not None:
        lib.oidnSetSharedFilterImage(f, b'albedo', guia[0].ctypes.data, 3, w, h, 0, 0, 0)
        lib.oidnSetSharedFilterImage(f, b'normal', guia[1].ctypes.data, 3, w, h, 0, 0, 0)
        lib.oidnSetFilterBool(f, b'cleanAux', True)
    lib.oidnCommitFilter(f)
    lib.oidnExecuteFilter(f)
    e = ctypes.c_char_p()
    if lib.oidnGetDeviceError(dev, ctypes.byref(e)):
        raise RuntimeError(e.value)
    return np.maximum(o, 0)


def fill(c, m):
    """Pull-push: espalha as ilhas pelo vazio para o filtro e os mipmaps não puxarem preto."""
    if c.shape[0] <= 2:
        return c / np.maximum(m, 1e-6)[..., None]
    h, w = c.shape[:2]
    m2 = m.reshape(h // 2, 2, w // 2, 2).mean((1, 3))
    c2 = c.reshape(h // 2, 2, w // 2, 2, 3).mean((1, 3))
    low = fill(c2, m2)
    up = cv2.resize(low, (w, h), interpolation=cv2.INTER_LINEAR)
    return c + up * (1 - m)[..., None]


def guias(at):
    n, p = (np.load(f'{W}/lm/{k}_{at}.npy').astype('float32') for k in ('normal', 'position'))
    m = (n[..., 3] > .5).astype('float32')
    n, p = (np.ascontiguousarray(fill(np.nan_to_num(x[..., :3]) * m[..., None], m), 'float32') for x in (n * 2 - 1, .5 + .5 * np.sin(p * 9)))
    return p, n


class Mundo:
    """Média no espaço do quarto: texels vizinhos de verdade, na mesma face, mesmo que estejam em ilhas separadas.
    Cada escala é a média de várias grades deslocadas (vira uma janela suave). O filtro sobe para a escala
    maior enquanto ela concorda com a menor dentro do erro estatístico; borda de sol e contato ficam nítidos."""
    ESC = ((.007, 6), (.02, 8), (.055, 14), (.14, 20))

    def __init__(self, at):
        n, p = (np.load(f'{W}/lm/{k}_{at}.npy').astype('float32') for k in ('normal', 'position'))
        self.m = n[..., 3] > .5
        n, p = n[self.m][:, :3] * 2 - 1, p[self.m][:, :3]
        self.p = p
        r = np.random.default_rng(4)
        self.g = []
        for h, k in self.ESC:
            l = []
            for _ in range(k):
                q = np.floor(p / h + r.random(3)).astype('int64') + 4096
                w = np.floor(n * 1.6 + r.random(3)).astype('int64') + 4
                c = ((q[:, 0] << 26 | q[:, 1] << 13 | q[:, 2]) << 9) | w[:, 0] << 6 | w[:, 1] << 3 | w[:, 2]
                _, i = np.unique(c, return_inverse=True)
                l.append((i.astype('int32').ravel(), int(i.max()) + 1))
            self.g.append(l)

    def borda(self, r):
        """Texels a até r pixels de outra ilha: em grupos assados pela metade da resolução eles misturam as duas."""
        p = np.full(self.m.shape + (3,), 99, 'float32')
        p[self.m] = self.p
        q = np.zeros(self.m.shape, 'uint8')
        q[1:] |= np.abs(p[1:] - p[:-1]).max(2) > .02
        q[:, 1:] |= np.abs(p[:, 1:] - p[:, :-1]).max(2) > .02
        return cv2.dilate(q, np.ones((2 * r + 1, 2 * r + 1), 'uint8')) > 0

    def faiscas(self, c, vale):
        """Caminho raro que achou a lâmpada: texel isolado muito acima da vizinhança real desce até o limite dela."""
        y = c @ lum
        for _ in range(2):
            v, ok = y[self.m], (vale[self.m] > .5).astype('float32')
            lim = np.zeros(len(v), 'float32')
            for i, n in self.g[2][:4]:
                k = np.maximum(np.bincount(i, ok, n), 1)
                a = np.bincount(i, v * ok, n) / k
                lim += (a + 2.6 * np.sqrt(np.maximum(np.bincount(i, v * v * ok, n) / k - a * a, 0)))[i] / 4
            l = np.full_like(y, 1e9)
            l[self.m] = lim
            f = np.where((y > l) & (cv2.medianBlur(y.astype('float32'), 3) < l), l / np.maximum(y, 1e-9), 1)
            c, y = c * f[..., None].astype('float32'), (y * f).astype('float32')
        return c

    def __call__(self, bruto, limpo, vale, folga=1.7):
        v, d, ok = bruto[self.m], limpo[self.m], vale[self.m].astype('float32')
        y = (v @ lum)
        o, yo = d.copy(), d @ lum
        erro = antes = None
        tem = ok > 0    # margem e texel enterrado não têm valor próprio: pegam o da primeira escala que os alcança
        for l in self.g:
            som, dp, cont, pres = np.zeros_like(v), *(np.zeros(len(v), 'float32') for _ in range(3))
            for i, n in l:
                c = np.bincount(i, ok, n)
                q = np.maximum(c, 1e-6)
                for k in range(3):
                    som[:, k] += (np.bincount(i, v[:, k] * ok, n) / q)[i]
                a = np.bincount(i, y * ok, n) / q
                b = np.bincount(i, y * y * ok, n) / q
                dp += np.sqrt(np.maximum(b - a * a, 0) / np.maximum(c - 1, .5))[i]
                cont += c[i]
                pres += (c > 0)[i]
            q = np.maximum(pres, 1)
            som, dp, cont = som / q[:, None], dp / q, cont / q
            ym = som @ lum
            e = dp if erro is None else erro
            w = np.exp(-((ym - yo) / (folga * e + .025 * (ym + yo) + 1e-6)) ** 2) * np.clip((cont - 2) / 4, 0, 1)
            # poucas amostras na escala menor não bastam para discordar: é o que apaga pontos brilhantes em chanfros
            w = np.maximum(w, (1 - np.clip((cont if antes is None else antes) / 12, 0, 1)) * np.clip((cont - 4) / 8, 0, 1))
            w = np.where(tem, w, (pres > 0).astype('float32'))
            tem = tem | (pres > 0)
            antes = cont
            o += (som - o) * w[:, None]
            yo = o @ lum
            erro = dp
        s = np.zeros_like(bruto)
        s[self.m] = o
        return s


cob = {a: np.load(f'{W}/lm/cobertura_{a}.npy') for a in 'AB'}


def load(g, at):
    if not os.path.exists(f'{W}/lm/{g}_{at}.npy') and os.environ.get('PARCIAL'):
        return np.full((1024, 1024, 3), 1e-4, 'float32'), *[np.ones((1024, 1024), 'float32')] * 2
    a = np.load(f'{W}/lm/{g}_{at}.npy').astype('float32')
    m = (a[..., 3] > .5).astype('float32')
    c = np.nan_to_num(a[..., :3]) * m[..., None]
    # texel enterrado em outra peça: preto cercado de preto não é sombra, é falta de dado
    preto = ((c.max(2) <= 0) & (m > 0)).astype('float32')
    vale = m * (1 - (preto * (cv2.boxFilter(preto, -1, (5, 5)) > .6)))
    k = cob[at].shape[0] // m.shape[0]
    vale *= cob[at].reshape(m.shape[0], k, m.shape[1], k).all((1, 3))
    lim = np.percentile(c[vale > 0], 99.98)
    return fill(np.minimum(c, lim) * vale[..., None], vale), m, vale


def exr(p):
    im = bpy.data.images.load(p)
    im.colorspace_settings.name = 'Non-Color'
    w, h = im.size
    a = np.empty(w * h * 4, 'float32')
    im.pixels.foreach_get(a)
    return a.reshape(h, w, 4)[::-1, :, :3].copy()


def save(x, name, size, q, leve=False):
    if leve:
        save(x, name + '-leve', size // 2, q)
    im = Image.fromarray((np.clip(x, 0, 1) * 255 + .5).astype('uint8'))
    if im.size[0] != size:
        im = im.resize((size, size * im.size[1] // im.size[0]), Image.LANCZOS)
    p = f'{OUT}/{name}.webp'
    im.save(p, quality=q, method=6, use_sharp_yuv=True)
    print(name, im.size, os.path.getsize(p) // 1024, 'KB', flush=True)


meta = {'lm': {}, 'pano': {}, 'cor': {}}
lum = np.array([.2126, .7152, .0722], 'float32')
size = 2048
os.makedirs(OUT, exist_ok=True)
for at in 'AB':
    pk = []
    gu = guias(at)
    mundo = Mundo(at)
    for g in RGB + PACK:
        c, m, vale = load(g, at)
        k = mundo.m.shape[0] // c.shape[0]
        c, m, vale = (x.repeat(k, 0).repeat(k, 1) for x in (c, m, vale))
        m *= mundo.m
        if k > 1:
            vale = vale * ~mundo.borda(6)
        c = mundo.faiscas(c, vale)
        z = denoise(c, gu)
        c = fill(mundo(c, z, vale > .5, (2.2 if g == 'dia' else 2.6) * (4.5 if k > 1 else 1)) * m[..., None], m)
        if g in RGB:
            s = float(np.percentile(c[m > 0].max(1), 99.9 if g == 'dia' else 99.8)) + 1e-5
            meta['lm'][g + at] = round(s, 4)
            save(np.clip(c / s, 0, 1) ** .25, f'luz-{g}-{at}', size, 94, True)
        else:
            q = c[m > 0].sum(0)
            q = q / (q @ lum)
            y = c @ lum
            s = float(np.percentile(y[m > 0], 99.9))
            meta['lm'][g + at] = round(s, 4)
            meta['cor'][g + at] = [round(float(v), 4) for v in q]
            pk.append(cv2.resize(np.clip(y / s, 0, 1) ** .25, (size, size), interpolation=cv2.INTER_AREA if y.shape[0] > size else cv2.INTER_LINEAR))
    save(np.stack(pk, -1), f'luz-pack-{at}', size, 92, True)
for n in ('quarto', 'mesa'):
    for g in RGB + PACK:
        p = f'{W}/lm/pano_{n}_{g}.exr'
        a = exr(p) if os.path.exists(p) or not os.environ.get('PARCIAL') else np.full((256, 512, 3), 1e-4, 'float32')
        s = min(float(a.max()), 40.) + 1e-5
        meta['pano'][f'{n}-{g}'] = round(s, 4)
        save(np.clip(a / s, 0, 1) ** (1 / 3), f'pano-{n}-{g}', a.shape[1], 90)
json.dump(meta, open(f'{OUT}/luz.json', 'w'), separators=(',', ':'))
