"""Acabamento das figuras prontas, sem Blender. Rode depois de people.py e de people_anim.py:
python3 tools/people_polish.py assets/people.bin assets/tex/people.webp assets/tex/beard.webp

Malha:
1. Mãos: o MakeHuman as entrega abertas, com o polegar afastado como quem segura um copo. Aqui ele volta para junto do indicador e os dedos
   se aproximam, que é a mão em repouso. Medidas em cm a partir do punho, numa mão de 18,7 cm, na mesma escala para as outras.
2. Pesos: a gola do colete, do casaco e do xale copiava o peso da cabeça e esticava quando a pessoa olhava para o lado. Agora segue o peito.
3. Barba e bigode: as peças tinham borda em dentes de serra. Saem da malha de perto e viram fios pintados na pele (beard.webp).
4. Cabeça: sai a casca de cabelo que cobria a orelha, entra o pescoço que faltava em mulheres e crianças (dava para ver por dentro da gola) e o fundo da boca.
5. Silhueta: aresta comprida em curva ganha um ponto no meio, sobre a curva das normais (tesselação de Phong, Boubekeur e Alexa, 2008).
Pintura: orelhas eram cobertas pelo cabelo, sobrancelhas passam a usar a cor do cabelo da pessoa, manga direita sem a mancha do ombro.
O cabeçalho ganha "polish": rodar de novo não repete nada."""
import gzip, json, math, sys
import numpy as np

Q = 16000
AXIS = 262                                                                   # ladrilho do rosto (512 px), deitado: testa à esquerda, queixo à direita, eixo em y = 262


def ss(a, b, x):
    u = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1)
    return u * u * (3 - 2 * u)


def unit(v):
    return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)


def turn(p, n, c, axis, a):
    """Gira pontos e normais em torno de c, no plano (i, j), a radianos por vértice."""
    i, j = axis; co, si = np.cos(a), np.sin(a); d = p - c
    for v in (d, n):
        x, y = v[:, i].copy(), v[:, j].copy(); v[:, i] = x * co - y * si; v[:, j] = x * si + y * co
    p[:] = d + c


def relax(P, N, m, wrist, size, side):
    k = 18.7 / size; p = (P[m] - wrist) * 100 * k; n = N[m].copy(); p[:, 0] *= side; n[:, 0] *= side       # espelha a direita na esquerda
    down = -p[:, 1]
    thumb = ss(-.7, -2.6, p[:, 0]) * ss(1.2, 4.5, down) * (1 - ss(11.6, 12.4, down)) * ss(1., 3., p[:, 2] + 1.2)
    turn(p, n, np.array([-1.2, -3., 0]), (0, 1), thumb * np.radians(27))
    turn(p, n, np.array([0, -4., 3.4]), (1, 2), thumb * np.radians(9))
    f = ss(9.5, 18, down) * (1 - thumb); p[:, 2] = 1.3 + (p[:, 2] - 1.3) * (1 - .2 * f)
    n[:, 0] *= side; p[:, 0] *= side; P[m] = p / 100 / k + wrist; N[m] = n


def weld(P, tol):
    """Índice do primeiro vértice no mesmo lugar, com folga por vértice."""
    w = np.arange(len(P))
    for i in range(0, len(P), 800):
        d = np.linalg.norm(P[i:i + 800, None] - P[None], axis=2); w[i:i + 800] = np.minimum(w[i:i + 800], (d < np.minimum(tol[i:i + 800, None], tol[None])).argmax(1))
    return w


def unhead(jo, we, m, B, to):
    """Passa o peso da cabeça (e do pescoço, se o destino é o peito) para `to`."""
    take = [B['head']] + ([B['neck']] if to == 'chest' else [])
    for i in np.where(m)[0]:
        acc = {}
        for j, w in zip(jo[i], we[i]):
            if w:
                j = B[to] if j in take else j; acc[j] = acc.get(j, 0) + int(w)
        l = sorted(acc.items(), key=lambda o: -o[1])[:4] + [(0, 0)] * 4; jo[i] = [o[0] for o in l[:4]]; we[i] = [o[1] for o in l[:4]]


def calm(jo, we, I, m, w, turns=8):
    """Suaviza os pesos de uma peça solta pela vizinhança, para ela esticar por igual e não formar pontas."""
    k = np.where(m)[0]
    if not len(k):
        return
    at = np.full(len(jo), -1); u = np.unique(w[k]); at[u] = np.arange(len(u)); W = np.zeros((len(u), 27))
    for i in u:
        np.add.at(W[at[i]], jo[i], we[i] / 255.)
    T = at[w[I[m[I].all(1)]]]; A = np.zeros((len(u), len(u)), bool)
    for a, b in ((0, 1), (1, 2), (2, 0)):
        A[T[:, a], T[:, b]] = A[T[:, b], T[:, a]] = True
    n = np.maximum(A.sum(1, keepdims=True), 1)
    for _ in range(turns):
        W = W * .5 + A @ W / n * .5
    o = np.argsort(-W, 1)[:, :4]; v = np.take_along_axis(W, o, 1); v = np.round(v / v.sum(1, keepdims=True) * 255); jo[k] = o[at[w[k]]]; we[k] = v[at[w[k]]]


def patch(P, uv, da, J, B, name, li):
    """Peças que faltavam: pescoço (mulher e criança) e fundo da boca. Devolve listas para somar à malha."""
    tile = {'man': 0, 'woman': 2, 'child': 3}[name]; px = uv / 65535 * 2048; t = px - [tile * 512, 0]; out = []
    def add(p, n, xy, jw, ao, tri):
        V = len(p); j = np.zeros((V, 4), 'u1'); w = np.zeros((V, 4), 'u1')
        for i, row in enumerate(jw):
            for c, (b, q) in enumerate(row):
                j[i, c] = B[b]; w[i, c] = round(q * 255)
        d = np.zeros((V, 4), 'u1'); d[:, 0] = ao; out.append((np.array(p, float), unit(np.array(n, float)), np.round((np.array(xy) + [tile * 512, 0]) / 2048 * 65535).astype('<u2'), j, w, d, np.array(tri)))
    if name != 'man':
        hn, hh = J[B['neck']], J[B['head']]; s = (hh[1] - hn[1]) / .112; seg = (16, 9, 6)[li]; rows = [(-.4, 1.12, .3, 0), (.15, 1.0, .75, 0), (.6, .97, .7, .3), (1.05, 1.0, .15, .85)]; rows = rows if li < 2 else rows[::3]; p, n, xy, jw = [], [], [], []
        for v, k, q, h in rows:
            c = hn + (hh - hn) * v; cz = c[2] + .012 * s + .006
            for i in range(seg + 1):
                a = 2 * math.pi * i / seg; x, z = math.sin(a), math.cos(a); p.append((x * .0465 * k * s ** .5, c[1], cz + z * .043 * k * s ** .5)); n.append((x, -.12, z)); xy.append((472 + 14 * math.sin(a), 262 + 26 * math.cos(a))); jw.append([('neck', q), ('head', h), ('chest', max(0, 1 - q - h))])
        tri = []
        for r in range(len(rows) - 1):
            for i in range(seg):
                a = r * (seg + 1) + i; b = a + seg + 1; tri += [(a, a + 1, b), (a + 1, b + 1, b)]
        add(p, n, xy, jw, 150, tri)
    if li < 2:
        m = (da[:, 2] == 0) & (np.abs(t[:, 0] - 388) < 6) & (np.abs(t[:, 1] - 262) < 22); q = P[m]; y = np.median(q[:, 1]); c = np.polyfit(np.abs(q[:, 0]), q[:, 2], 1); mid, side = np.polyval(c, 0), np.polyval(c, .024)
        xs = [(-.024, side - .004), (0, mid - .012), (.024, side - .004)]; p = [(x, y + e, z) for e in (-.0065, .0065) for x, z in xs]
        add(p, [(0, 0, 1)] * 6, [(344.5, 256)] * 6, [[('head', 1)]] * 6, 90, [(0, 1, 3), (1, 4, 3), (1, 2, 4), (2, 5, 4)])
    return out


def refine(P, N, uv, jo, we, da, I, Lv, w, alpha=.65):
    """Divide ao meio as arestas mais longas que o limite dos seus dois vértices. Os dois lados de uma emenda recebem o mesmo ponto."""
    S = np.zeros((len(P), 3)); X = P[w]; fn = np.cross(X[I[:, 1]] - X[I[:, 0]], X[I[:, 2]] - X[I[:, 0]])
    for c in range(3):
        a, b, e = X[I[:, c]], X[I[:, (c + 1) % 3]], X[I[:, (c + 2) % 3]]; g = np.arccos(np.clip((unit(b - a) * unit(e - a)).sum(1), -1, 1)); np.add.at(S, w[I[:, c]], unit(fn) * g[:, None])
    S = unit(S); new = {}; add = []
    def mid(a, b):
        e = (min(a, b), max(a, b))
        if e not in new:
            u, v = sorted((w[a], w[b])); m = (P[u] + P[v]) / 2; pa = m - S[u] * ((m - P[u]) @ S[u]); pb = m - S[v] * ((m - P[v]) @ S[v]); new[e] = len(P) + len(add); add.append((*e, m * (1 - alpha) + (pa + pb) / 2 * alpha))
        return new[e]
    out = []
    for t in I:
        a, b, c = t; s = [np.linalg.norm(P[w[p]] - P[w[q]]) > max(Lv[w[p]], Lv[w[q]]) for p, q in ((a, b), (b, c), (c, a))]; k = sum(s)
        if not k:
            out.append((a, b, c)); continue
        while k == 1 and not s[0] or k == 2 and s[2]:                        # 1 corte: na aresta ab; 2 cortes: em ab e bc
            a, b, c = b, c, a; s = s[1:] + s[:1]
        if k == 1:
            m = mid(a, b); out += [(a, m, c), (m, b, c)]
        elif k == 2:
            m, n = mid(a, b), mid(b, c); out += [(m, b, n), (a, m, n), (a, n, c)]
        else:
            m, n, o = mid(a, b), mid(b, c), mid(c, a); out += [(a, m, o), (m, b, n), (o, n, c), (m, n, o)]
    if not add:
        return P, N, uv, jo, we, da, I
    A = np.array([e[0] for e in add]); C = np.array([e[1] for e in add]); d = da[A].copy(); d[:, 0] = (da[A, 0].astype(int) + da[C, 0]) // 2
    J2, W2 = np.zeros((len(A), 4), 'u1'), np.zeros((len(A), 4), 'u1')
    for i, (a, c) in enumerate(zip(A, C)):
        acc = {}
        for v in (a, c):
            for j, q in zip(jo[v], we[v]):
                if q:
                    acc[int(j)] = acc.get(int(j), 0) + q / 2.
        l = sorted(acc.items(), key=lambda o: -o[1])[:4]; J2[i, :len(l)] = [o[0] for o in l]; W2[i, :len(l)] = [round(o[1]) for o in l]
    return (np.concatenate([P, np.array([e[2] for e in add])]), np.concatenate([N, unit(N[A] + N[C])]), np.concatenate([uv, np.round((uv[A].astype(float) + uv[C]) / 2).astype('<u2')]),
            np.concatenate([jo, J2]), np.concatenate([we, W2]), np.concatenate([da, d]), np.array(out))


def main(path):
    raw = gzip.decompress(open(path, 'rb').read()); n = int(np.frombuffer(raw, '<u4', 1)[0]); head = json.loads(raw[4:4 + n]); at = 4 + n
    if head.get('polish'):
        return print('já polido')
    parts, size = [], 0
    def put(a):
        nonlocal size
        b = a.tobytes(); b += b'\0' * (-len(b) % 4); o = size; parts.append(b); size += len(b)
        return o
    B = {b: i for i, b in enumerate(head['bones'])}
    for r in head['rigs']:
        J = np.array(r['joints']); name = r['name']; hats = (2, 3, 4, 5) if name == 'man' else (3, 4); hand = {}
        for li, l in enumerate(r['lods']):
            V = l['verts']; get = lambda k, t, c: np.frombuffer(raw, t, V * c, at + l[k]).reshape(V, c).copy()
            pos, nrm, uv, jo, we, da = get('pos', '<i2', 4), get('nrm', 'i1', 4), get('uv', '<u2', 2), get('joints', 'u1', 4), get('weights', 'u1', 4), get('data', 'u1', 4)
            I = np.frombuffer(raw, '<u2', l['tris'] * 3, at + l['index']).reshape(-1, 3).astype(int).copy(); P = pos[:, :3] / Q; N = nrm[:, :3] / 127.; var = da[:, 2]
            unhead(jo, we, var == 7, B, 'chest'); unhead(jo, we, np.isin(var, (1,) if name != 'woman' else (1, 6, 9)), B, 'neck')
            if li < 2:
                for q, side in (('L', 1), ('R', -1)):
                    b = B['hand' + q]; m = (jo[:, 0] == b) & (var == 0); w = J[b]
                    if li == 0:
                        hand[q] = float(w[1] - P[m][:, 1].min()) * 100
                    relax(P, N, m, w, hand[q], side)
                if name == 'man':
                    I = I[~np.isin(var[I[:, 0]], (6, 9))]
                # casca de cabelo: some onde repete a forma da orelha
                px = uv / 65535 * 2048; ear = (px[:, 1] < 512) & (np.abs(px[:, 0] % 512 - 300) < 34) & (np.abs(np.abs(px[:, 1] - AXIS) - 111) < 17); shell = (var == 0) & (px[:, 0] >= 512) & (px[:, 0] < 768) & (px[:, 1] >= 1536) & (px[:, 1] < 1792)
                near = np.zeros(V, bool); k = np.where(shell)[0]; near[k] = np.linalg.norm(P[k][:, None] - P[ear][None], axis=2).min(1) < (.0105 if li == 0 else .014); I = I[~(shell[I[:, 0]] & (near[I].sum(1) > 1))] if name != 'woman' else I        # nas mulheres o penteado da época cobre a orelha
            if name != 'man':
                c = P[I].mean(1); I = I[~((var[I[:, 0]] == 8) & (c[:, 2] > .06) & (c[:, 1] < J[B['head']][1] - .035))]        # ponta do lenço sob o queixo: fiapos soltos
            P[var == 7] += N[var == 7] * .009                                           # colete por fora da lapela, que o furava
            w = weld(P, np.full(V, 2e-4))
            for m, turns in ((var == 7, 8), ((var == 8) & (name != 'man'), 2), ((var == 6) & (name == 'woman'), 8)):
                calm(jo, we, I, m, w, turns)
            if li < 3:
                for p, n, u, j, q, d, T in patch(P, uv, da, J, B, name, li):
                    I = np.concatenate([I, T + len(P)]); P, N, uv, jo, we, da = np.concatenate([P, p]), np.concatenate([N, n]), np.concatenate([uv, u]), np.concatenate([jo, j]), np.concatenate([we, q]), np.concatenate([da, d])
            if li == 0:
                for k in range(2):
                    var = da[:, 2]; hat = np.isin(var, hats); hair = (var == 0) & (uv[:, 1] < 16384) & (P[:, 1] > J[B['head']][1] + .1)
                    body = np.isin(var, (0, 1, 6, 7, 8)) & (uv[:, 1] >= 16384) & ~np.isin(jo[:, 0], (B['handL'], B['handR'], B['footL'], B['footR'], B['head']))
                    Lv = np.full(len(P), 9.); Lv[hat] = (.02, .024)[k]; Lv[hair] = (.022, 9)[k]; Lv[body] = (.075, 9)[k]
                    w = weld(P, np.where(hat, .0012, 2e-4)); P[hat] = P[w[hat]]; P, N, uv, jo, we, da, I = refine(P, N, uv, jo, we, da, I, Lv, w)
            keep, I = np.unique(I, return_inverse=True); I = I.reshape(-1, 3); P, N, uv, jo, we, da = P[keep], N[keep], uv[keep], jo[keep], we[keep], da[keep]
            V = len(P); po = np.zeros((V, 4), '<i2'); po[:, :3] = np.round(P * Q); no = np.zeros((V, 4), 'i1'); no[:, :3] = np.round(unit(N) * 127)
            l.update(verts=V, tris=len(I), pos=put(po), nrm=put(no), uv=put(uv.astype('<u2')), joints=put(jo), weights=put(we), data=put(da), index=put(I.astype('<u2')))
            print(name, li, V, len(I))
    for k, t, c in (('quat', '<i2', 27 * 4), ('move', '<i2', 3)):
        head[k] = put(np.frombuffer(raw, t, head['frames'] * c, at + head[k]))
    head['polish'] = 1; h = json.dumps(head).encode(); h += b' ' * (-len(h) % 4)
    open(path, 'wb').write(gzip.compress(np.array([len(h)], '<u4').tobytes() + h + b''.join(parts), 9, mtime=0))


# ---------------------------------------------------------------- pintura


def noise(shape, sx, sy, seed):
    """Ruído alongado (fios), média 0 e desvio 1."""
    r = np.random.RandomState(seed).randn(*shape); f = np.fft.fft2(r); y = np.fft.fftfreq(shape[0])[:, None]; x = np.fft.fftfreq(shape[1])[None]
    o = np.real(np.fft.ifft2(f * np.exp(-2 * np.pi ** 2 * ((x * sx) ** 2 + (y * sy) ** 2)))); return (o - o.mean()) / o.std()


def paint(path, beard):
    from PIL import Image
    A = np.asarray(Image.open(path).convert('RGBA'), np.float32) / 255; A = A.copy(); y, x = np.mgrid[0:512, 0:512].astype(float); d = np.abs(y - AXIS)
    mark = A[1020, 470, :3].copy()
    for k in range(4):
        T = A[:512, k * 512:(k + 1) * 512]; ox = (0, 0, 6, 6)[k]
        # orelha: pele do lóbulo, com a dobra mais escura e avermelhada
        lobe = np.median(T[(x > 322) & (x < 338) & (d > 98) & (d < 108)][:, :3], 0); e = np.hypot((x - 299 - ox) / 29, (d - 111) / 13.5); m = (1 - ss(.86, 1.05, e))[..., None]; f = np.exp(-((e - .52) / .16) ** 2)
        sk = lobe * (1 - .1 * f[..., None] * np.array([.7, 1.2, 1.2])) * (1 + .012 * noise(x.shape, 2, 2, 5))[..., None]; T[..., :3] = T[..., :3] * (1 - m) + sk * m; T[..., 3:] = T[..., 3:] * (1 - m) + m
        # sobrancelha: apaga a antiga e pinta fios na cor do cabelo
        a, b = T[:, 243 + ox:246 + ox, :3].mean(1), T[:, 268 + ox:271 + ox, :3].mean(1); u = ss(244, 270, x - ox)[..., None]; w = (ss(243, 247, x - ox) * (1 - ss(265, 270, x - ox)) * ss(2, 5, d) * (1 - ss(40, 44, d)))[..., None]
        T[..., :3] = T[..., :3] * (1 - w) + (a[:, None] * (1 - u) + b[:, None] * u) * w
        s = np.clip((d - 6) / 32, 0, 1); cx = 258.5 + ox - 5.5 * np.sin(np.pi * np.clip(s * .82 + .06, 0, 1)) + 4 * s ** 3; th = (5.2 if k < 2 else 3) * (1 - .62 * s) * ss(4, 9, d) * (1 - ss(36, 41, d)); g = noise(x.shape, 1.6, 1.1, 9 + k)
        h = ((1 - ss(.45, 1.25, np.abs(x - cx) / np.maximum(th, .1))) * np.clip(.78 + .22 * g, .3, 1) * (.9 if k < 2 else .8))[..., None]; T[..., :3] = T[..., :3] * (1 - h) + .36 * h; T[..., 3:] = T[..., 3:] * (1 - .75 * h)
    # manga direita: o ombro caía sobre o ladrilho preto do sapato do MakeHuman
    A[950:986, 462:640] = A[1084:1120, 462:640]
    Image.fromarray((np.clip(A, 0, 1) * 255 + .5).astype(np.uint8)).save(path, quality=88, alpha_quality=92, method=6)
    # barba (verde) e bigode (vermelho): forma suave com fios que rareiam na borda
    g = noise(x.shape, 5, .8, 3); fine = noise(x.shape, 2.5, .6, 4)
    mo = 1.15 - np.hypot(np.maximum(0, d - 4) / 27, (x - 362 - .011 * d ** 2) / (10.5 - .16 * d).clip(3))
    top = np.interp(d, [0, 17, 21, 30, 45, 70, 88, 96, 110], [403, 401, 372, 358, 366, 357, 330, 305, 300]); bot = np.interp(d, [0, 40, 70, 95, 110], [492, 478, 452, 420, 400])
    be = np.minimum((x - top) / 13, (bot - x) / 26) * (1 - ss(94, 101, d))
    lips = np.hypot((x - 388) / 15, d / 25) < 1
    out = np.stack([ss(0, .5, mo + .16 * g), np.maximum(ss(0, 1, be + .3 * g), ss(0, .5, mo + .16 * g)), np.clip(.5 + .2 * fine, 0, 1)], 2); out[lips & (x > 379), :2] *= .15
    Image.fromarray((out * 255).astype(np.uint8)).save(beard, quality=82, method=6)


if __name__ == '__main__':
    main(sys.argv[1])
    if len(sys.argv) > 3:
        paint(*sys.argv[2:4])
