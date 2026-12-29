"""Prende a escultura preparada a um esqueleto de animação e grava GLB compacto + texturas.

Pesos por distância geodésica dentro do volume (Dionne e de Lasa, 2013): a mandíbula não puxa o
crânio nem uma perna puxa a outra, porque a distância é medida por dentro do corpo.

Uso: python3 montar.py <nome> <pasta dos npz> <saída>
"""
import sys, os, json, struct, io
import numpy as np
from PIL import Image
from scipy.ndimage import binary_fill_holes, binary_dilation, gaussian_filter, zoom
from skimage.graph import MCP_Geometric
import meshoptimizer as mo
from rigs import R

srgb = lambda x: np.where(x < .0031308, x * 12.92, 1.055 * np.maximum(x, 1e-9) ** (1 / 2.4) - .055)
lin = lambda x: np.where(x < .04045, x / 12.92, ((np.maximum(x, 0) + .055) / 1.055) ** 2.4)


def sobre(z, V, F):
    a = np.linalg.norm(np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]), axis=1); r = np.random.RandomState(1); i = r.choice(len(F), z, p=a / a.sum()); b = r.dirichlet((1, 1, 1), z)
    return (V[F[i]] * b[..., None]).sum(1)


def esqueleto(nome, V, F):
    """Converte a tabela de juntas em lista (nome, pai, posição) com a frente em +Z."""
    q = R[nome]; J = []; add = lambda n, p, c: J.append((n, p, np.array(c, float))); S = sobre(400000, V, F)

    def meio(z, y, dz):
        m = (abs(S[:, 2] - z) < dz) & (abs(S[:, 1] - y) < q.get('faixa', .16) * q['alt']); return S[m, 0].mean() if m.sum() > 30 else 0.0
    L = np.ptp(V[:, 2]); X = lambda p: (p[2] if len(p) > 2 else (meio(p[0], p[1], L * .02) if q.get('torto') else 0.0), p[1], p[0])
    add('hips', None, X(q['hips'])); pr = 'hips'
    for i, p in enumerate(q['body']):
        add(f'spine{i + 1}', pr, X(p)); pr = f'spine{i + 1}'
    chest = pr
    for i, p in enumerate(q['neck']):
        add(f'neck{i + 1}', pr, X(p)); pr = f'neck{i + 1}'
    add('head', pr, X(q['head'])); add('jaw', 'head', X(q['jaw'])) if 'jaw' in q else None
    pr = 'hips'
    for i, p in enumerate(q['tail']):
        add(f'tail{i + 1}', pr, X(p)); pr = f'tail{i + 1}'
    fim = {'head': X(q['nose']), pr: X(q['tip'])}
    if 'jaw' in q:
        fim['jaw'] = X(q['chin'])
    for grp, par, nm in (('hind', 'hips', ('thigh', 'shin', 'meta', 'toe')), ('fore', chest, ('fthigh', 'fshin', 'fmeta', 'ftoe')), ('arm', chest, ('uparm', 'fore', 'hand')), ('wing', chest, ('uparm', 'fore', 'wing1', 'wing2')), ('ffin', chest, ('ffin1', 'ffin2')), ('hfin', 'hips', ('hfin1', 'hfin2')), ('ffin_', 'spine1', ('ffin1', 'ffin2'))):
        if grp not in q:
            continue
        for lado, s in (('L', 1), ('R', -1)):
            pts = q.get(grp + lado, q[grp]); p = q.get('pais', {}).get(grp, par)
            for n, c in zip(nm, pts):
                add(n + lado, p, (c[0] * s, c[1], c[2])); p = n + lado
            fim[p] = (pts[len(nm)][0] * s, pts[len(nm)][1], pts[len(nm)][2])
    return J, fim


def pesos(V, F, J, fim, res=170):
    S = sobre(900000, V, F); lo = V.min(0); h = np.ptp(V, 0).max() / res; lo = lo - 3 * h; sh = np.ceil((V.max(0) + 3 * h - lo) / h).astype(int) + 1
    g = np.zeros(sh, bool); g[tuple(((S - lo) / h).astype(int).T)] = True; sol = binary_fill_holes(binary_dilation(g)); custo = np.where(sol, 1.0, 60.0)
    nm = [j[0] for j in J]; P = {j[0]: j[2] for j in J}; W = np.zeros((len(V), len(J)), np.float32); ix = np.clip(((V - lo) / h).astype(int), 0, sh - 1)
    for k, (n, p, c) in enumerate(J):
        f = [q[2] for q in J if q[1] == n and not (n in ('hips',) and not q[0].startswith('spine')) and not (q[0].startswith(('uparm', 'fthigh', 'ffin', 'hfin', 'thigh')))]
        if n == 'head':
            f = [np.array(fim['head'])]
        ends = f or [np.array(fim.get(n, c))]; st = set()
        for e in ends:
            for t in np.linspace(.04, .96, 40):
                st.add(tuple(np.clip((((c + (np.asarray(e) - c) * t) - lo) / h).astype(int), 0, sh - 1)))
        d, _ = MCP_Geometric(custo, fully_connected=True).find_costs([list(s) for s in st]); D = d[ix[:, 0], ix[:, 1], ix[:, 2]] * h; W[:, k] = 1 / (D + h * .6) ** 4
    W /= W.sum(1, keepdims=True)
    # peças soltas (dentes, olhos, língua) seguem rígidas; o resto é suavizado pela vizinhança
    key = np.round(V / (h * .02)).astype(np.int64); _, w0 = np.unique(key, axis=0, return_inverse=True); w0 = w0.ravel(); nw = w0.max() + 1; Fw = w0[F]; Ww = np.zeros((nw, len(J)), np.float64); ct = np.bincount(w0, minlength=nw)
    for k in range(len(J)):
        Ww[:, k] = np.bincount(w0, W[:, k], nw) / ct
    from scipy.sparse import coo_matrix, diags
    from scipy.sparse.csgraph import connected_components
    e = np.concatenate([Fw[:, [0, 1]], Fw[:, [1, 2]], Fw[:, [2, 0]]]); A = coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (nw, nw)); A = ((A + A.T) > 0).astype(float); nc, lb = connected_components(A); M = diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
    for _ in range(R_IT):
        Ww = .5 * Ww + .5 * (M @ Ww)
    pos = np.zeros((nw, 3)); pos[w0] = V
    for c in np.where(np.bincount(lb) < nw * .06)[0]:
        m = lb == c
        if np.ptp(pos[m], 0).max() < np.ptp(V, 0).max() * .05:
            Ww[m] = Ww[m].mean(0)
    W = Ww[w0]; i = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, i, 1); w[w < .02] = 0; w /= w.sum(1, keepdims=True); return i, w


R_IT = 6


class Glb:
    def __init__(self):
        self.bin = bytearray(); self.j = dict(asset=dict(version='2.0', generator='jurassic/montar.py'), extensionsUsed=['EXT_meshopt_compression', 'KHR_mesh_quantization'], extensionsRequired=['EXT_meshopt_compression', 'KHR_mesh_quantization'], buffers=[], bufferViews=[], accessors=[], meshes=[], nodes=[], skins=[], materials=[dict(name='pele')], scenes=[dict(nodes=[])], scene=0); self.fb = 0

    def view(self, raw, enc, stride, count, mode):
        while len(self.bin) % 4:
            self.bin.append(0)
        o = len(self.bin); self.bin += enc; self.j['bufferViews'].append(dict(buffer=1, byteOffset=self.fb, byteLength=len(raw), **({'byteStride': stride} if mode == 'ATTRIBUTES' else {}), extensions=dict(EXT_meshopt_compression=dict(buffer=0, byteOffset=o, byteLength=len(enc), byteStride=stride, mode=mode, count=count)))); self.fb += (len(raw) + 3) // 4 * 4; return len(self.j['bufferViews']) - 1

    def attr(self, a, typ, comp, norm=False, mm=None):
        a = np.ascontiguousarray(a); st = a.strides[0]; bv = self.view(a.tobytes(), bytes(mo.encode_vertex_buffer(a, len(a), st)), st, len(a), 'ATTRIBUTES'); d = dict(bufferView=bv, componentType=comp, count=len(a), type=typ, normalized=norm)
        if mm:
            d.update(min=mm[0], max=mm[1])
        self.j['accessors'].append(d); return len(self.j['accessors']) - 1

    def raw(self, a, typ):
        while len(self.bin) % 4:
            self.bin.append(0)
        o = len(self.bin); self.bin += a.astype('<f4').tobytes(); self.j['bufferViews'].append(dict(buffer=0, byteOffset=o, byteLength=a.size * 4)); self.j['accessors'].append(dict(bufferView=len(self.j['bufferViews']) - 1, componentType=5126, count=len(a), type=typ)); return len(self.j['accessors']) - 1

    def idx(self, F, nv):
        t = np.uint16 if nv < 65536 else np.uint32; f = F.astype(np.uint32).ravel(); bv = self.view(f.astype(t).tobytes(), bytes(mo.encode_index_buffer(f, len(f), nv)), t().itemsize, len(f), 'TRIANGLES'); self.j['accessors'].append(dict(bufferView=bv, componentType=5123 if nv < 65536 else 5125, count=len(f), type='SCALAR')); return len(self.j['accessors']) - 1

    def malha(self, nome, V, N, F, uv, J=None, W=None, fib=None):
        """Ordena para o cache da placa e grava posição em 16 bits; devolve (origem, escala)."""
        f = np.zeros(F.size, np.uint32); mo.optimize_vertex_cache(f, F.astype(np.uint32).ravel(), F.size, len(V)); od = np.full(len(V), -1, np.int64); _, first = np.unique(f, return_index=True); u = f[np.sort(first)]; od[u] = np.arange(len(u)); F = od[f].reshape(-1, 3); V, N, uv = V[u], N[u], uv[u]
        lo, k = V.min(0), float(np.ptp(V, 0).max()); q = np.zeros((len(V), 4), np.uint16); q[:, :3] = np.round((V - lo) / k * 65535); at = dict(POSITION=self.attr(q, 'VEC3', 5123, True, ([0, 0, 0], ((V.max(0) - lo) / k).tolist())))
        n = np.zeros((len(V), 4), np.int8); n[:, :3] = np.round(N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-9) * 127); at['NORMAL'] = self.attr(n, 'VEC3', 5120, True); at['TEXCOORD_0'] = self.attr(np.round(np.clip(uv, 0, 1) * 65535).astype(np.uint16), 'VEC2', 5123, True)
        if J is not None:
            w = np.round(W[u] * 255).astype(int); w[np.arange(len(w)), w.argmax(1)] += 255 - w.sum(1); at['JOINTS_0'] = self.attr(J[u].astype(np.uint8), 'VEC4', 5121); at['WEIGHTS_0'] = self.attr(w.astype(np.uint8), 'VEC4', 5121, True)
        if fib is not None:
            b = np.zeros((len(V), 4), np.int8); b[:, :3] = np.round(fib[u] * 127); at['_FIBRA'] = self.attr(b, 'VEC3', 5120, True)
        self.j['meshes'].append(dict(name=nome, primitives=[dict(attributes=at, indices=self.idx(F, len(V)), material=0)])); return lo, k

    def salvar(self, path):
        while len(self.bin) % 4:
            self.bin.append(0)
        for k in ('skins', 'nodes'):
            if not self.j[k]:
                del self.j[k]
        self.j['buffers'] = [dict(byteLength=len(self.bin)), dict(byteLength=self.fb, extensions=dict(EXT_meshopt_compression=dict(fallback=True)))]; s = json.dumps(self.j, separators=(',', ':')).encode(); s += b' ' * (-len(s) % 4)
        open(path, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(s) + len(self.bin)) + struct.pack('<II', len(s), 0x4E4F534A) + s + struct.pack('<II', len(self.bin), 0x004E4942) + bytes(self.bin))


def imagem(a, path, q=86):
    im = Image.fromarray(a)
    im.save(path, quality=q, method=6) if path.endswith('webp') else im.save(path, quality=q, subsampling=0, optimize=True, progressive=True)


def texturas(nome, z, saida, tom):
    alb = z['alb'].astype(np.float32); nor = z['nor'].astype(np.float32) / 127.5 - 1; T = alb.shape[0]; lum = alb.mean(2); vale = alb.sum(2) > 1e-4
    hp = np.log(np.maximum(lum, .004)); hp = np.where(vale, hp, 0); hp = hp - gaussian_filter(hp, T / 340)
    k = tom.get('relevo', 0)
    if k:                                # relevo derivado da pintura, para esculturas sem mapa de normais
        g = gaussian_filter(np.clip(hp, -.8, .8), .8 * T / 4096 + .5); dy, dx = np.gradient(g); s = k * T / 512; nor[..., 0] -= dx * s; nor[..., 1] += dy * s
    f = tom.get('forca', 1); nor[..., :2] *= f; nor /= np.linalg.norm(nor, axis=2, keepdims=True) + 1e-9
    ao = np.asarray(Image.fromarray(z['ao']).resize((T, T), Image.LANCZOS)).astype(np.float32) / 255
    c = alb * (1 + tom.get('nitidez', .25) * np.clip(hp, -1, 1))[..., None]; m = c.mean(2, keepdims=True); c = m + (c - m) * tom.get('sat', 1); c = c * np.array(tom.get('cor', (1, 1, 1))); c = np.maximum(c, 0) ** tom.get('gama', 1) * tom.get('ganho', 1)
    c = c * (.55 + .45 * ao[..., None]); c[~vale] = np.median(c[vale][::97], 0)
    im = lambda a, r: np.asarray(Image.fromarray(a).resize((r, r), Image.LANCZOS)) if a.shape[0] != r else a
    imagem(im((srgb(np.clip(c, 0, 1)) * 255).astype(np.uint8), tom.get('rc', 2048)), f'{saida}/{nome}-cor.webp', 88)
    imagem(im(np.clip((nor * .5 + .5) * 255 + .5, 0, 255).astype(np.uint8), tom.get('rn', 2048)), f'{saida}/{nome}-relevo.jpg', tom.get('qn', 86))
    r = np.asarray(Image.fromarray(z['rou']).resize((1024, 1024), Image.LANCZOS)).astype(np.float32); r = np.clip(r * tom.get('rug', 1) + tom.get('rug0', 0) * 255, 60, 250); r = np.clip(r - 26 * np.clip(np.asarray(Image.fromarray(hp).resize((1024, 1024))), -.6, .6), 50, 252)
    a = np.asarray(Image.fromarray(z['ao']).resize((1024, 1024), Image.LANCZOS)); imagem(np.stack([a, r.astype(np.uint8), np.zeros_like(a)], 2), f'{saida}/{nome}-orm.jpg', 84)


def parado(nome, src, out):
    """Peça de museu: sem esqueleto, só malha compacta e texturas."""
    z = np.load(f'{src}/{nome}.npz'); V = z['V'].astype(float); G = Glb(); lo, k = G.malha('peca', V, z['N'].astype(float), z['F'].astype(np.int64), z['uv'].astype(float))
    G.j['nodes'] = [dict(name='peca', mesh=0, translation=lo.tolist(), scale=[k] * 3)]; G.j['scenes'][0]['nodes'] = [0]; G.j['extras'] = dict(dim=np.ptp(V, 0).round(4).tolist())
    os.makedirs(out, exist_ok=True); G.salvar(f'{out}/{nome[2:]}.glb'); texturas(nome[2:], z, out, dict(nitidez=.15, rn=2048, qn=80, **R.get(nome, {}))); print('ok', nome, len(V))


if __name__ == '__main__':
    if sys.argv[1].startswith('f_'):
        parado(*sys.argv[1:4]); sys.exit()
    nome, src, out = sys.argv[1:4]; z = np.load(f'{src}/{nome}.npz'); V, N, F, uv = z['V'].astype(float) - np.array([R[nome].get('cx', 0), 0, 0]), z['N'].astype(float), z['F'].astype(np.int64), z['uv'].astype(float); J, fim = esqueleto(nome, V, F); ji, jw = pesos(V, F, J, fim); nm = [j[0] for j in J]; P = {j[0]: j[2] for j in J}
    D = np.zeros((len(J), 3))
    for k, (n, p, c) in enumerate(J):
        f = [q[2] for q in J if q[1] == n]; e = np.array(fim[n]) if n in fim else f[0]; D[k] = (e - c) / (np.linalg.norm(e - c) + 1e-9)
    fib = (D[ji] * jw[..., None]).sum(1); fib -= N * (fib * N).sum(1, keepdims=True); fib /= np.linalg.norm(fib, axis=1, keepdims=True) + 1e-6
    G = Glb(); lo, k = G.malha('pele', V, N, F, uv, ji, jw, fib); nodes = []
    for n, p, c in J:
        d = c - (P[p] if p else 0); nodes.append(dict(name=n, translation=[round(float(x), 5) for x in d]))
    for i, (n, p, c) in enumerate(J):
        if p:
            nodes[nm.index(p)].setdefault('children', []).append(i)
    ib = np.zeros((len(J), 16), np.float32)
    for i, (n, p, c) in enumerate(J):
        t = lo - c; ib[i] = [k, 0, 0, 0, 0, k, 0, 0, 0, 0, k, 0, *t, 1]
    G.j['skins'] = [dict(joints=list(range(len(J))), inverseBindMatrices=G.raw(ib, 'MAT4'))]; nodes.append(dict(name='pele', mesh=0, skin=0)); G.j['nodes'] = nodes; G.j['scenes'][0]['nodes'] = [0, len(nodes) - 1]
    G.j['extras'] = dict(lo=[round(float(x), 5) for x in lo], k=round(k, 5), dim=np.ptp(V, 0).round(3).tolist(), base=V.min(0).round(3).tolist(), fim={a: [round(float(x), 4) for x in b] for a, b in fim.items()}, alt=R[nome]['alt'])
    os.makedirs(out, exist_ok=True); G.salvar(f'{out}/{nome}.glb'); texturas(nome, z, out, R[nome].get('tom', {})); print('ok', nome, len(V), {f: os.path.getsize(f'{out}/{nome}{f}') // 1024 for f in ('.glb', '-cor.webp', '-relevo.jpg', '-orm.jpg')})
