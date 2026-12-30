"""Cabeças jovens (feminina e masculina) e pele lisa para elfos, hobbits e mulheres da Jornada do Anel.

python3 tests/blender/jornada-do-anel/jovens.py <mpfb2/src/mpfb/data>

Parte do rosto.glb já publicado: a malha e os UVs são os do MakeHuman, então cada
vértice é casado com a malha base pelo UV e recebe a posição da versão jovem.
Precisa de numpy e pillow.
"""
import gzip
import json
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

DATA = Path(sys.argv[1])
LABS = Path(__file__).resolve().parents[3] / 'labs'
CAST = LABS / 'jornada-do-anel/assets/elenco'

SIDES = lambda name, w: {name.replace('#', s): w for s in 'lr'}
SOFT = {**SIDES('ears/#-ear-shape-pointed', 1), **SIDES('eyes/#-eye-bag-decr', .7), 'mouth/mouth-laugh-lines-out': .3, 'mouth/mouth-angles-up': .35}
HEADS = {
    'moca': {'macrodetails/caucasian-female-young': 1, 'macrodetails/universal-female-young-averagemuscle-averageweight': 1,
             **SOFT, 'head/head-oval': .35, **SIDES('eyes/#-eye-scale-incr', .25), **SIDES('cheek/#-cheek-bones-incr', .3),
             'nose/nose-scale-horiz-decr': .25, 'mouth/mouth-scale-horiz-incr': .35, 'mouth/mouth-trans-backward': .25},
    'moco': {'macrodetails/caucasian-male-young': .78, 'macrodetails/caucasian-female-young': .22,
             'macrodetails/universal-male-young-averagemuscle-averageweight': .78,
             'macrodetails/universal-female-young-averagemuscle-averageweight': .22,
             **SOFT, 'head/head-oval': .3, **SIDES('cheek/#-cheek-bones-incr', .35), 'nose/nose-scale-horiz-decr': .2},
}


def load_base():
    points, uvs, body, group = [], [], set(), None
    for line in (DATA / '3dobjs/base.obj').read_text().splitlines():
        s = line.split()
        if not s:
            continue
        if s[0] == 'v':
            points.append([float(x) for x in s[1:4]])
        elif s[0] == 'vt':
            uvs.append([float(s[1]), 1 - float(s[2])])
        elif s[0] == 'g':
            group = s[1]
        elif s[0] == 'f' and group == 'body':
            body.update(tuple(int(k) - 1 for k in corner.split('/')[:2]) for corner in s[1:])
    return np.array(points), np.array(uvs), np.array(sorted(body))


def target(name):
    out = np.zeros_like(BASE)
    with gzip.open(DATA / f'targets/{name}.target.gz', 'rt') as f:
        for line in f:
            s = line.split()
            if len(s) == 4 and s[0] != '#':
                out[int(s[0])] = [float(x) for x in s[1:]]
    return out


def read_glb(path):
    raw = path.read_bytes()
    size = struct.unpack_from('<I', raw, 12)[0]
    doc, blob = json.loads(raw[20:20 + size]), raw[28 + size:]

    def acc(i):
        a = doc['accessors'][i]
        v = doc['bufferViews'][a['bufferView']]
        kind = {5126: '<f4', 5123: '<u2', 5125: '<u4'}[a['componentType']]
        width = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']]
        at = v.get('byteOffset', 0) + a.get('byteOffset', 0)
        return np.frombuffer(blob, kind, a['count'] * width, at).reshape(-1, width)

    parts = {}
    for node in doc['nodes']:
        p = doc['meshes'][node['mesh']]['primitives'][0]
        parts[node['name']] = [acc(p['attributes'][k]).astype(float) for k in ('POSITION', 'TEXCOORD_0')] \
            + [acc(p['indices']).reshape(-1, 3).astype(int)]
    return parts


def similarity(a, b, rotate=True):
    ca, cb = a.mean(0), b.mean(0)
    u, s, vt = np.linalg.svd((a - ca).T @ (b - cb))
    r = u @ vt if rotate else np.eye(3)
    k = np.sum((a - ca) @ r * (b - cb)) / np.sum((a - ca) ** 2)
    return lambda p: (p - ca) @ r * k + cb


def normals(points, tri, weld):
    n = np.zeros((weld.max() + 1, 3))
    q = points[tri]
    flat = np.cross(q[:, 1] - q[:, 0], q[:, 2] - q[:, 0])
    for c in range(3):
        np.add.at(n, weld[tri[:, c]], flat)
    n = n[weld]
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)


def welded(points):
    return np.unique(np.round(points * 2e4).astype(int), axis=0, return_inverse=True)[1].ravel()


def write_glb(path, meshes):
    doc = {'asset': {'version': '2.0', 'generator': 'Jornada do Anel, alvos CC0 do MakeHuman'},
           'extensionsUsed': ['KHR_mesh_quantization'], 'extensionsRequired': ['KHR_mesh_quantization'],
           'scene': 0, 'scenes': [{'nodes': []}], 'nodes': [], 'meshes': [], 'accessors': [], 'bufferViews': [], 'buffers': []}
    blob = bytearray()

    def acc(array, kind, code, tgt, stride=None, **extra):
        doc['bufferViews'].append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': array.nbytes, 'target': tgt,
                                   **({'byteStride': stride} if stride else {})})
        blob.extend(array.tobytes())
        blob.extend(b'\0' * (-len(blob) % 4))
        doc['accessors'].append({'bufferView': len(doc['bufferViews']) - 1, 'componentType': code, 'type': kind,
                                 'count': len(array), **extra})
        return len(doc['accessors']) - 1

    shared = {}
    for name, part, points, normal in meshes:
        if part not in shared:
            uv, tri = PARTS[part][1:]
            shared[part] = (acc(np.round(uv * 65535).astype('<u2'), 'VEC2', 5123, 34962, normalized=True),
                            acc(tri.astype('<u2').reshape(-1, 1), 'SCALAR', 5123, 34963))
        q = np.zeros((len(points), 4), '<i2')
        q[:, :3] = np.round(points * 32767)
        n = np.zeros((len(points), 4), 'i1')
        n[:, :3] = np.round(normal * 127)
        doc['meshes'].append({'primitives': [{'indices': shared[part][1], 'attributes': {
            'POSITION': acc(q, 'VEC3', 5122, 34962, 8, normalized=True, min=q[:, :3].min(0).tolist(), max=q[:, :3].max(0).tolist()),
            'NORMAL': acc(n, 'VEC3', 5120, 34962, 4, normalized=True), 'TEXCOORD_0': shared[part][0]}}]})
        doc['nodes'].append({'name': name, 'mesh': len(doc['meshes']) - 1})
        doc['scenes'][0]['nodes'].append(len(doc['nodes']) - 1)
    doc['buffers'] = [{'byteLength': len(blob)}]
    head = json.dumps(doc, separators=(',', ':')).encode()
    head += b' ' * (-len(head) % 4)
    path.write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(head) + len(blob)) + struct.pack('<I4s', len(head), b'JSON')
                     + head + struct.pack('<I4s', len(blob), b'BIN\0') + bytes(blob))


def blur(image, sigma):
    h, w = image.shape[:2]
    fy, fx = np.fft.fftfreq(h)[:, None], np.fft.rfftfreq(w)[None]
    k = np.exp(-2 * (np.pi * sigma) ** 2 * (fx ** 2 + fy ** 2))
    if image.ndim == 3:
        k = k[..., None]
    return np.fft.irfft2(np.fft.rfft2(image, axes=(0, 1)) * k, (h, w), axes=(0, 1))


def paint(weight, size):
    """Leva um peso por vértice da pele para o espaço da textura."""
    im = Image.new('L', (size, size))
    draw = ImageDraw.Draw(im)
    uv, tri = PARTS['pele'][1:]
    for t in tri:
        draw.polygon([tuple(p) for p in uv[t] * size], fill=int(round(255 * weight[t].mean())))
    return blur(np.asarray(im) / 255, 2)


def young_skin(path):
    skin = np.asarray(Image.open(LABS / 'gladiador/assets/pele.webp').convert('RGB')).astype(float) / 255
    size = len(skin)
    x, y, z = PARTS['pele'][0].T
    lips = paint(((np.abs(y + .0015) < .0085 * (1 - (x / .031) ** 2)) & (np.abs(x) < .031) & (z > .078)).astype(float), size)
    eyes = paint(((np.abs(y - .072) < .014) & (np.abs(np.abs(x) - .031) < .021) & (z > .06)).astype(float), size)
    face = paint(((z > -.01) & (y < .15)).astype(float), size)
    dark = blur(skin.mean(-1), 6)
    clean = np.clip(face * (1 - lips) * (1 - eyes) * np.clip((dark - .4) / .1, 0, 1), 0, 1) + 1e-4
    around = blur(skin * clean[..., None], 90) / blur(clean, 90)[..., None]
    near = blur(skin * clean[..., None], 14) / blur(clean, 14)[..., None]
    pores = skin - blur(skin, 2.2)
    tone = near * .3 + around * .7
    young = tone + pores * .55
    keep = np.clip(lips * .85 + eyes * .6, 0, 1)[..., None]
    out = young * (1 - keep) + (blur(skin, 1) + pores * .4) * keep
    blush = paint(np.exp(-((np.abs(x) - .046) / .02) ** 2 - ((y - .036) / .019) ** 2) * (z > .02), size)[..., None]
    out = out * (1 - blush * np.array([-.03, .07, .06]))
    out = out * (1 - lips[..., None] * np.array([-.05, .06, .02]))
    out = np.where(face[..., None] > .02, out, tone)
    Image.fromarray((np.clip(out, 0, 1) * 255).astype('u1')).resize((1024, 1024), Image.LANCZOS).save(path, quality=86, method=6)


BASE, UV, CORNERS = load_base()
PARTS = read_glb(CAST / 'rosto.glb')
skin, uv, tri = PARTS['pele']
match = np.concatenate([((u[:, None] - UV[CORNERS[:, 1]][None]) ** 2).sum(-1).argmin(1) for u in np.array_split(uv, 12)])
vertex = CORNERS[match, 0]
assert np.abs(UV[CORNERS[match, 1]] - uv).max() < 5e-4
weld = np.unique(vertex, return_inverse=True)[1]
eye = PARTS['olhos'][0]
meshes = []
for name, recipe in HEADS.items():
    body = BASE + sum(target(k) * w for k, w in recipe.items())
    raw = body[vertex]
    skull = (skin[:, 1] > .03) & (np.abs(skin[:, 0]) < .075)
    head = similarity(raw[skull], skin[skull])(raw)
    eyes = eye.copy()
    for side in (-1, 1):
        mine = eye[:, 0] * side > 0
        c = eye[mine].mean(0)
        lid = np.linalg.norm(skin - c, axis=1) < .021
        eyes[mine] = similarity(skin[lid], head[lid], False)(eye[mine])
    lash = PARTS['cilios'][0]
    d = np.linalg.norm(lash[:, None] - skin[None], axis=-1)
    at = np.argsort(d, axis=1)[:, :6]
    w = 1 / (np.take_along_axis(d, at, 1) + 1e-4)
    lashes = lash + ((head - skin)[at] * w[..., None]).sum(1) / w.sum(1)[:, None]
    for part, points, ids in (('pele', head, weld), ('olhos', eyes, welded(eye)), ('cilios', lashes, welded(lash))):
        meshes.append((f'{part}-{name}', part, points, normals(points, PARTS[part][2], ids)))
write_glb(CAST / 'jovens.glb', meshes)
young_skin(CAST / 'pele-jovem.webp')
