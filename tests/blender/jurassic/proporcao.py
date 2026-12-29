"""Corrige as proporções de um animal já montado: comprimento e grossura por osso, chifres e espinhos por peça.
A malha é levada junto pelos próprios pesos do esqueleto, então nada rasga e a textura não muda.
Uso: python3 proporcao.py <pasta animais de origem> <pasta de saída> [nome...]"""
import sys, json, struct
import numpy as np
import meshoptimizer as mo
from PIL import Image
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

# osso: (comprimento, grossura). `peca`: (filtro da base em metros, fator do comprimento, fator da largura) para o que é de osso ou queratina; `tam`: escala final; `espinho`: (onde começa a cauda armada, fator); `sulco`: passadas para fechar o vão entre coxa e tronco
AJUSTES = {
    'triceratops': dict(tam=1.05, sulco=140, ossos={}, peca=[(lambda b, t: b[1] > 1.9 and b[2] < 1.9, .34, .8), (lambda b, t: b[1] > 1.9 and np.linalg.norm(t - b) > .7, .74, 1), (lambda b, t: b[2] > 2.7 and b[1] > 1.35, .62, .9), (lambda b, t: b[2] < 2.6 and b[1] > 1.2 and np.linalg.norm(t - b) < .5, .5, .8)]),
    'stegosaurus': dict(tam=.958, ossos={'head jaw': (.70, .66), 'neck': (1, .86), 'neck3': (1, .74), 'tail': (1.22, 1)}, espinho=(-2.75, 3.3)),
    'allosaurus': dict(tam=.847, ossos={'tail': (1.42, 1.04), 'uparm fore hand': (.94, .9)}),
    'velociraptor': dict(tam=.868, ossos={'tail': (1.3, .96), 'head jaw': (.95, .92)}),
    'carnotaurus': dict(tam=.934, ossos={'tail': (1.14, 1), 'head jaw': (.93, .93)}),
    'acrocanthosaurus': dict(tam=.94, ossos={'tail': (1.14, 1)}),
    'sauroposeidon': dict(tam=.9, sulco=420, ossos={'neck': (1.72, .92), 'neck4': (1.6, .74), 'head jaw': (.6, .6), 'fthigh fshin': (1.10, 1), 'tail': (1, .94)}),
    'quetzalcoatlus': dict(ossos={'neck': (1.75, .78), 'head jaw': (1.12, .66)}),
}


def abre(p):
    d = open(p, 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; return json.loads(d[20:20 + n]), d[28 + n:]


def le(j, b, i):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; e = v.get('extensions', {}).get('EXT_meshopt_compression')
    if not e:
        return np.frombuffer(b, '<f4', a['count'] * 16, v['byteOffset']).reshape(-1, 4, 4)
    q = b[e['byteOffset']:e['byteOffset'] + e['byteLength']]
    if e['mode'] == 'TRIANGLES':
        return np.asarray(mo.decode_index_buffer(e['count'], 4, q)).view(np.uint32)[:e['count']].reshape(-1, 3).astype(int)
    t = {5123: np.uint16, 5120: np.int8, 5121: np.uint8}[a['componentType']]; return np.frombuffer(np.asarray(mo.decode_vertex_buffer(e['count'], e['byteStride'], q)).tobytes(), t).reshape(e['count'], -1).copy()


def muda(nome, origem, saida):
    aj = AJUSTES[nome]; j, b = abre(f'{origem}/{nome}.glb'); at = j['meshes'][0]['primitives'][0]; F = le(j, b, at['indices']); at = at['attributes']; ex = j['extras']; k, lo = ex['k'], np.array(ex['lo'])
    V = le(j, b, at['POSITION'])[:, :3] / 65535 * k + lo; N = le(j, b, at['NORMAL'])[:, :3] / 127.; UV = le(j, b, at['TEXCOORD_0'])[:, :2] / 65535; J = le(j, b, at['JOINTS_0']); W = le(j, b, at['WEIGHTS_0']) / 255.
    juntas = j['skins'][0]['joints']; nos = j['nodes']; pai = {c: i for i, n in enumerate(nos) for c in n.get('children', [])}; P = {}
    for i in juntas:
        P[i] = np.array(nos[i]['translation'], float) + (P[pai[i]] if pai.get(i) in P else 0)
    nm = {i: nos[i]['name'] for i in juntas}; id_ = {v: i for i, v in nm.items()}; fim = {q: np.array(v, float) for q, v in ex['fim'].items()}; cad = lambda n: n.rstrip('LR').rstrip('0123456789')

    def eixo(i):
        n = nm[i]
        if n == 'jaw': return eixo(id_['head'])
        if n in fim: v = fim[n] - P[i]
        else:
            f = [c for c in nos[i].get('children', []) if c in P]; g = [c for c in f if cad(nm[c]) == cad(n)] or [c for c in f if nm[c] in ('neck1', 'head')] or f; v = P[g[0]] - P[i]
        return v / np.linalg.norm(v)
    S = {}
    for i in juntas:
        c, g = 1, 1
        for q, v in aj['ossos'].items():
            if any(nm[i] == w or cad(nm[i]) == w for w in q.split()): c, g = v
        d = eixo(i); S[i] = g * np.eye(3) + (c - g) * np.outer(d, d)
    Q = {}
    for i in juntas:
        p = pai.get(i); Q[i] = P[i].copy() if p not in P else Q[p] + S[p] @ (P[i] - P[p])
    U = np.zeros_like(V); M = np.zeros((len(V), 3, 3))
    for c in range(4):
        w = W[:, c]
        for z, i in enumerate(juntas):
            m = (J[:, c] == z) & (w > 0)
            if m.any(): U[m] += w[m, None] * (Q[i] + (V[m] - P[i]) @ S[i].T); M[m] += w[m, None, None] * S[i]
    N2 = np.einsum('nji,nj->ni', np.linalg.inv(M), N)
    if aj.get('peca'):
        im = np.asarray(Image.open(f'{origem}/{nome}-cor.webp').convert('RGB')) / 255.; H = im.shape[0]; c = im[np.clip((UV[:, 1] * H).astype(int), 0, H - 1), np.clip((UV[:, 0] * H).astype(int), 0, H - 1)]
        _, so = np.unique(np.round(V, 4), axis=0, return_inverse=True); so = so.ravel(); n = so.max() + 1; claro = np.zeros(n); np.add.at(claro, so, (c.mean(1) > .42) & (np.ptp(c, 1) < .38)); claro = claro / np.bincount(so) > .5
        G = so[F]; E = np.concatenate([G[:, [0, 1]], G[:, [1, 2]], G[:, [2, 0]]]); m = claro[E].all(1); _, comp = connected_components(coo_matrix((np.ones(m.sum()), E[m].T), (n, n)), False); pos = np.zeros((n, 3)); pos[so] = V; novo = np.zeros((n, 3)); novo[so] = U; orig = novo.copy()
        borda = np.zeros(n, bool); mm = claro[E[:, 0]] & ~claro[E[:, 1]]; borda[E[mm, 0]] = True; mm = claro[E[:, 1]] & ~claro[E[:, 0]]; borda[E[mm, 1]] = True
        for q in np.unique(comp[claro]):
            s = np.where(claro & (comp == q))[0]; bs = s[borda[s]]
            if len(s) < 12 or len(bs) < 3: continue
            B = pos[bs].mean(0); T = pos[s[np.linalg.norm(pos[s] - B, axis=1).argmax()]]; f = next(((a, l) for t, a, l in aj['peca'] if t(B, T)), None); print('  peça', len(s), B.round(2), 'ponta', T.round(2), 'tam', round(float(np.linalg.norm(T - B)), 2), f)
            if not f: continue
            B2 = orig[bs].mean(0); T2 = orig[s[np.linalg.norm(pos[s] - B, axis=1).argmax()]]; d = (T2 - B2) / np.linalg.norm(T2 - B2); r = orig[s] - B2; u = r @ d; x = np.clip(u / np.linalg.norm(T2 - B2) * 5, 0, 1)[:, None]; novo[s] = B2 + d * (np.where(u > 0, u * f[0], u))[:, None] + (r - u[:, None] * d) * (1 + (f[1] - 1) * x)
        U = novo[so]
    if aj.get('espinho'):
        # espinhos da cauda: tudo o que passa da grossura da cauda cresce para fora do eixo
        z0, f = aj['espinho']; s = np.where(V[:, 2] < z0)[0]; z = V[s, 2]; bx = np.linspace(z.min(), z0, 13); q = np.clip(np.digitize(z, bx) - 1, 0, 11); mid = (bx[1:] + bx[:-1]) / 2; med = lambda v: np.interp(z, mid, [np.median(v[q == c]) if (q == c).any() else np.median(v) for c in range(12)])
        e = np.stack([med(U[s, 0]), med(U[s, 1])], 1); r = U[s][:, :2] - e; R = np.linalg.norm(r, axis=1); rc = np.interp(z, mid, np.minimum.accumulate([np.percentile(R[q == c], 45) if (q == c).any() else .05 for c in range(12)][::-1])[::-1]) * 1.35; g = np.where(R > rc, (rc + (R - rc) * (1 + (f - 1) * np.clip((r[:, 1] / np.maximum(R, 1e-6) + .1) / .35, 0, 1))) / np.maximum(R, 1e-6), 1); U[s, :2] = e + r * g[:, None]; print('  espinhos: raio de', R.max().round(2), 'para', (R * g).max().round(2))
    if aj.get('sulco'):
        # preenche o vão fundo entre coxa e tronco: só o que é côncavo sobe, na direção dos vizinhos
        _, so = np.unique(np.round(V, 4), axis=0, return_inverse=True); so = so.ravel(); n = so.max() + 1; G = so[F]; E = np.concatenate([G[:, [0, 1]], G[:, [1, 2]], G[:, [2, 0]]]); E = np.concatenate([E, E[:, ::-1]]); A = coo_matrix((np.ones(len(E)), E.T), (n, n)).tocsr(); A.data[:] = 1; gr = np.asarray(A.sum(1)).ravel(); p = np.zeros((n, 3)); p[so] = U; L = np.ptp(V[:, 2])
        z = [q for q, i in enumerate(juntas) if nm[i] in ('hips', 'spine1', 'spine2', 'tail1', 'thighL', 'thighR', 'fthighL', 'fthighR')]; w = np.zeros(n); w[so] = sum(W[:, c] * np.isin(J[:, c], z) for c in range(4))

        def normais(p):
            f = np.cross(p[G[:, 1]] - p[G[:, 0]], p[G[:, 2]] - p[G[:, 0]]); m = np.zeros((n, 3)); [np.add.at(m, G[:, c], f) for c in range(3)]; return m / (np.linalg.norm(m, axis=1, keepdims=True) + 1e-12)
        a0 = p.copy(); w = np.clip((w - .5) * 3, 0, 1)
        for it in range(aj['sulco']):
            m = normais(p); d = (A @ p) / gr[:, None] - p; u = (d * m).sum(1); g = np.clip(u, 0, None) * w; g = .5 * g + .5 * (A @ g) / gr; p = p + m * g[:, None] * .9
        mv = np.linalg.norm(p - a0, axis=1); print('  sulco: subiu até', mv.max().round(3), 'm em', int((mv > L * .002).sum()), 'vértices'); t = np.clip(mv / (L * .004), 0, 1)
        for _ in range(3): t = np.maximum(t, (A @ t) / gr)
        g = normais(p)[so]; t = t[so][:, None]; U = p[so]; N2 = N2 / np.linalg.norm(N2, axis=1, keepdims=True) * (1 - t) + g * t
    pe = [i for i in juntas if 'toe' in nm[i]]; dy = 0 if 'wing1L' in id_ else V[:, 1].min() - U[:, 1].min(); U[:, 1] += dy; desl = np.array([0, dy, 0])
    esc = aj.get('tam', 1); U *= esc; desl *= esc; Q = {i: v * esc for i, v in Q.items()}; S = {i: v * esc for i, v in S.items()}
    lo2, k2 = U.min(0), float(np.ptp(U, 0).max()); q = np.zeros((len(U), 4), np.uint16); q[:, :3] = np.round((U - lo2) / k2 * 65535); n8 = np.zeros((len(U), 4), np.int8); n8[:, :3] = np.round(N2 / (np.linalg.norm(N2, axis=1, keepdims=True) + 1e-9) * 127)
    ibm = le(j, b, j['skins'][0]['inverseBindMatrices']).copy()
    for z, i in enumerate(juntas):
        ibm[z] = np.eye(4); ibm[z][[0, 1, 2], [0, 1, 2]] = k2; ibm[z][3, :3] = lo2 - (Q[i] + desl)
    troca = {j['accessors'][at['POSITION']]['bufferView']: q, j['accessors'][at['NORMAL']]['bufferView']: n8, j['accessors'][j['skins'][0]['inverseBindMatrices']]['bufferView']: ibm.astype('<f4')}
    nb = bytearray()
    for i, v in enumerate(j['bufferViews']):
        e = v.get('extensions', {}).get('EXT_meshopt_compression') or v; z = b[e['byteOffset']:e['byteOffset'] + e['byteLength']]
        if i in troca: z = bytes(mo.encode_vertex_buffer(troca[i], len(troca[i]), 8 if troca[i].dtype == np.uint16 else 4)) if 'extensions' in v else troca[i].tobytes()
        while len(nb) % 4: nb.append(0)
        e['byteOffset'], e['byteLength'] = len(nb), len(z); nb += z
    while len(nb) % 4: nb.append(0)
    j['buffers'][0]['byteLength'] = len(nb); a = j['accessors'][at['POSITION']]; a['min'], a['max'] = [0, 0, 0], q[:, :3].max(0).tolist()
    for i in juntas:
        nos[i]['translation'] = (Q[i] + desl - (Q[pai[i]] + desl if pai.get(i) in P else 0)).round(5).tolist()
    h = id_['head']; leva = lambda i, p: Q[i] + S[i] @ (np.array(p, float) - P[i]) + desl
    ex.update(lo=lo2.round(5).tolist(), k=round(k2, 5), dim=np.ptp(U, 0).round(3).tolist(), base=lo2.round(3).tolist(), fim={n: leva(id_[n], p).round(4).tolist() for n, p in ex['fim'].items()}, alt=round(float(ex['alt'] * (Q[id_['hips']][1] + desl[1]) / P[id_['hips']][1]), 3) if pe and 'wing1L' not in id_ else ex['alt'])
    s = json.dumps(j, separators=(',', ':')).encode(); s += b' ' * (-len(s) % 4); open(f'{saida}/{nome}.glb', 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(s) + len(nb)) + struct.pack('<II', len(s), 0x4E4F534A) + s + struct.pack('<II', len(nb), 0x004E4942) + bytes(nb))
    print(nome, 'dim', ex['dim'], 'alt', ex['alt']); return lambda p, o='head': leva(id_[o], p).round(4).tolist()


if __name__ == '__main__':
    origem, saida = sys.argv[1:3]
    for n in sys.argv[3:] or AJUSTES:
        muda(n, origem, saida)
