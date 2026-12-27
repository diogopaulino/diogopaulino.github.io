"""
Reposiciona a malha Rocketbox (pose A, proporções próprias) sobre o esqueleto do kit.

Escala global s = 1,425 / altura do ombro (a articulação do ombro cai na do kit).
Tronco, pescoço e cabeça passam por um empeno suave F:
    y' = 0,915 + k·(y − y_quadril),  k = 0,51 / (y_ombro − y_quadril)      (abaixo do ombro)
    y' = 1,425 + (y − y_ombro)                                             (acima: sem esticar)
    x' = x·kx(y),  kx vai de 0,09/x_quadril (quadril) a 0,188/x_ombro (ombro) e volta a 1 no pescoço
    z' = (z − linha quadril→ombro)·kz,  kz = 1 + (kx − 1)/2
Cada segmento de membro é uma afim ancorada na articulação:
    x' = T + R·S·(x − J),  S = I + (λ − 1)·d·dᵀ,  λ = comprimento no kit / comprimento original
    R = arco mínimo que leva o osso original à direção do osso no kit (acumulado na cadeia).
A mistura entre ossos usa quatérnios duais em duas fases (escala linear, depois rotação),
para o ombro não afundar ao baixar o braço ~45°.
"""
import numpy as np
import kit


def unit(v):
    return v / np.linalg.norm(v)


def arc(a, b):
    """Rotação mínima que leva a direção a até b."""
    a, b = unit(a), unit(b)
    v = np.cross(a, b)
    c = float(np.dot(a, b))
    if np.linalg.norm(v) < 1e-9:
        return np.eye(3)
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + K + K @ K / (1 + c)


def axis_rot(axis, angle):
    a = unit(np.asarray(axis, dtype=np.float64))
    K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]])
    return np.eye(3) + np.sin(angle) * K + (1 - np.cos(angle)) * K @ K


def quat(R):
    """Matriz → quatérnio (w, x, y, z) com w ≥ 0."""
    t = np.trace(R)
    if t > 0:
        s = np.sqrt(t + 1) * 2
        q = np.array([s / 4, (R[2, 1] - R[1, 2]) / s, (R[0, 2] - R[2, 0]) / s, (R[1, 0] - R[0, 1]) / s])
    else:
        i = int(np.argmax(np.diag(R)))
        j, k = (i + 1) % 3, (i + 2) % 3
        s = np.sqrt(1 + R[i, i] - R[j, j] - R[k, k]) * 2
        q = np.zeros(4)
        q[0] = (R[k, j] - R[j, k]) / s
        q[1 + i] = s / 4
        q[1 + j] = (R[j, i] + R[i, j]) / s
        q[1 + k] = (R[k, i] + R[i, k]) / s
    return q if q[0] >= 0 else -q


def qmul(a, b):
    w1, x1, y1, z1 = a[..., 0], a[..., 1], a[..., 2], a[..., 3]
    w2, x2, y2, z2 = b[..., 0], b[..., 1], b[..., 2], b[..., 3]
    return np.stack([
        w1 * w2 - x1 * x2 - y1 * y2 - z1 * z2, w1 * x2 + x1 * w2 + y1 * z2 - z1 * y2,
        w1 * y2 - x1 * z2 + y1 * w2 + z1 * x2, w1 * z2 + x1 * y2 - y1 * x2 + z1 * w2], axis=-1)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


ROLES = {
    'Pelvis': 'pelvis', 'Spine': 'spine0', 'Spine1': 'spine1', 'Spine2': 'spine2', 'Neck': 'neck', 'Head': 'head',
    'Clavicle': 'clav', 'UpperArm': 'arm', 'Forearm': 'fore', 'Hand': 'hand',
    'Thigh': 'thigh', 'Calf': 'shin', 'Foot': 'foot', 'Toe0': 'toe'
}


def roles(names, parent):
    out = [None] * len(names)
    for i, n in enumerate(names):
        p = n.split()
        if len(p) == 2 and p[1] in ROLES:
            out[i] = ROLES[p[1]]
        elif len(p) == 3 and p[1] in 'LR' and p[2] in ROLES:
            out[i] = ROLES[p[2]] + p[1]
    own = list(out)
    for i in range(len(names)):
        j = i
        while out[i] is None and j >= 0:
            j = parent[j]
            if j >= 0 and own[j] is not None:
                out[i] = own[j]
        if out[i] is None:
            out[i] = 'pelvis'   # raiz do bípede (Bip01/Bip02) quando vem com cluster
    return out, own


def repose(m, child=False, finger_curl=0.0, verbose=False):
    names, parent = m['bones'], m['parent']
    role, own = roles(names, parent)
    idx = {r: i for i, r in enumerate(own) if r}
    Jsrc = m['J']
    need = ['pelvis', 'spine0', 'spine1', 'spine2', 'neck', 'head'] + [r + s for r in ('clav', 'arm', 'fore', 'hand', 'thigh', 'shin', 'foot') for s in 'LR']
    for r in need:
        assert r in idx, f'falta o osso {r}'

    sh_src = 0.5 * (Jsrc[idx['armL']] + Jsrc[idx['armR']])
    s = kit.SHOULDER_Y / sh_src[1]
    P = m['P'] * s
    J = {r: Jsrc[i] * s for r, i in idx.items()}
    W = m['W']

    yh = 0.5 * (J['thighL'][1] + J['thighR'][1])
    zh = 0.5 * (J['thighL'][2] + J['thighR'][2])
    ysh = 0.5 * (J['armL'][1] + J['armR'][1])
    zsh = 0.5 * (J['armL'][2] + J['armR'][2])
    xh = 0.5 * (J['thighL'][0] - J['thighR'][0])
    xsh = 0.5 * (J['armL'][0] - J['armR'][0])
    yneck = J['neck'][1]
    k = (kit.SHOULDER_Y - kit.HIP_Y) / (ysh - yh)
    # largura: acompanha as articulações do kit, mas sem deformar mais que ~10 %
    kxh = float(np.clip(kit.REST['thighL'][0] / xh, 0.92, 1.08))
    kxs = float(np.clip(kit.REST['armL'][0] / xsh, 0.9, 1.08))

    def F(p):
        p = np.atleast_2d(p)
        x, y, z = p[:, 0], p[:, 1], p[:, 2]
        t = np.clip((y - yh) / (ysh - yh), 0, 1)
        up = y >= ysh
        y2 = np.where(up, kit.SHOULDER_Y + (y - ysh), kit.HIP_Y + (y - yh) * k)
        kx = kxh + (kxs - kxh) * t
        kx = np.where(up, kxs + (1 - kxs) * smooth(ysh + 0.02, yneck, y), kx)
        kz = 1 + (kx - 1) * 0.5
        zc = zh + (zsh - zh) * t
        return np.stack([x * kx, y2, (z - zc) * kz], axis=1)

    nb = len(names)
    # por osso: fase 1 (sem rotação) U(x) = c1 + S·(x − c0); fase 2 rígida y → T + R·(y − c1)
    c0 = np.zeros((nb, 3))
    c1 = np.zeros((nb, 3))
    S = np.tile(np.eye(3), (nb, 1, 1))
    R = np.tile(np.eye(3), (nb, 1, 1))
    T = np.zeros((nb, 3))
    torso = np.ones(nb, dtype=bool)
    info = {}

    def seg(r, J0, J1, T0, T1, Rpar, c1r):
        """Segmento ao longo do osso: J0→J1 (origem) vai para T0→T1 (kit)."""
        d = J1 - J0
        lam = np.linalg.norm(T1 - T0) / np.linalg.norm(d)
        Sr = np.eye(3) + (lam - 1) * np.outer(unit(d), unit(d))
        Rr = arc(Rpar @ d, T1 - T0) @ Rpar
        info[r] = lam
        return Sr, Rr, c1r + Sr @ (J1 - J0)   # devolve também a ponta na configuração sem rotação

    def put(r, J0, c1r, Sr, Rr, Tr):
        for i in range(nb):
            if role[i] == r:
                c0[i], c1[i], S[i], R[i], T[i] = J0, c1r, Sr, Rr, Tr
                torso[i] = False

    for sd, sg in (('L', 1), ('R', -1)):
        mir = np.array([sg, 1, 1])
        K = {n: kit.REST[n + 'L'] * mir for n in ('arm', 'fore', 'hand', 'thigh', 'shin', 'foot')}
        # braço
        Ja, Jf, Jh = J['arm' + sd], J['fore' + sd], J['hand' + sd]
        Sa, Ra, e1 = seg('arm' + sd, Ja, Jf, K['arm'], K['fore'], np.eye(3), K['arm'])
        put('arm' + sd, Ja, K['arm'], Sa, Ra, K['arm'])
        Sf, Rf, w1 = seg('fore' + sd, Jf, Jh, K['fore'], K['hand'], Ra, e1)
        put('fore' + sd, Jf, e1, Sf, Rf, K['fore'])
        tip = J.get('Finger2' + sd)
        fingers = [i for i in range(nb) if role[i] == 'hand' + sd and names[i].split()[-1].startswith('Finger')]
        base = [i for i in fingers if names[i].split()[-1] == 'Finger2']
        hd = (Jsrc[base[0]] * s - Jh) if base else Rf.T @ (kit.HAND_DIR * mir)
        Rh = arc(Rf @ hd, kit.HAND_DIR * mir) @ Rf
        put('hand' + sd, Jh, w1, np.eye(3), Rh, K['hand'])
        # perna
        Jt, Jc, Jo = J['thigh' + sd], J['shin' + sd], J['foot' + sd]
        foot_i = [i for i in range(nb) if role[i] in ('foot' + sd, 'toe' + sd)]
        sole = P[W[:, foot_i].sum(1) > 0.5][:, 1].min()
        h = Jo[1] - sole
        delta = float(np.clip(h - kit.ANKLE_Y, -0.012, 0.02))
        kf = (kit.ANKLE_Y + delta) / h
        ankle = K['foot'] + np.array([0, delta, 0])
        St, Rt, e1 = seg('thigh' + sd, Jt, Jc, K['thigh'], K['shin'], np.eye(3), K['thigh'])
        put('thigh' + sd, Jt, K['thigh'], St, Rt, K['thigh'])
        Sc, Rc, a1 = seg('shin' + sd, Jc, Jo, K['shin'], ankle, Rt, e1)
        put('shin' + sd, Jc, e1, Sc, Rc, K['shin'])
        yaw = 0.0
        if 'toe' + sd in J:
            d = J['toe' + sd] - Jo
            out = np.arctan2(d[0] * sg, d[2])
            yaw = (min(out * 0.45, 0.12) - out) * sg
        Rfoot = axis_rot([0, 1, 0], yaw)
        Sfoot = np.diag([1, kf, 1])
        put('foot' + sd, Jo, a1, Sfoot, Rfoot, ankle)
        put('toe' + sd, Jo, a1, Sfoot, Rfoot, ankle)
        info['foot' + sd] = (round(float(h), 4), round(delta, 4), round(float(kf), 3), round(float(np.degrees(yaw)), 1))

    # fase 1: posição escalada, sem rotação
    wt = W[:, torso].sum(1)
    Xs = F(P) * wt[:, None]
    limb = np.nonzero(~torso)[0]
    for i in limb:
        w = W[:, i]
        sel = w > 0
        if sel.any():
            Xs[sel] += w[sel, None] * (c1[i] + (P[sel] - c0[i]) @ S[i].T)
    # fase 2: mistura de quatérnios duais das transformações rígidas
    qr = np.zeros((nb, 4))
    qd = np.zeros((nb, 4))
    for i in range(nb):
        qr[i] = quat(R[i])
        t = T[i] - R[i] @ c1[i] if not torso[i] else np.zeros(3)
        qd[i] = 0.5 * qmul(np.array([0, *t]), qr[i])
    Qr = W @ qr
    Qd = W @ qd
    n = np.linalg.norm(Qr, axis=1, keepdims=True)
    Qr /= n
    Qd /= n
    conj = Qr * np.array([1, -1, -1, -1])
    tr = 2 * qmul(Qd, conj)[:, 1:]
    w, v = Qr[:, :1], Qr[:, 1:]
    out = Xs + 2 * np.cross(v, np.cross(v, Xs) + w * Xs) + tr

    # pesos nos 17 ossos do kit
    M = np.zeros((nb, len(kit.NAMES)))
    order = ['pelvis', 'spine0', 'spine1', 'spine2', 'neck']
    for i in range(nb):
        r = role[i]
        if r == 'pelvis':
            M[i, kit.B['hips']] = 1
        elif r in ('spine0', 'spine1', 'spine2'):
            nxt = J[order[order.index(r) + 1]]
            mid = F(0.5 * (J[r] + nxt))[0, 1]
            for name, w in kit.trunk_weights(mid).items():
                M[i, kit.B[name]] = w
            info[r] = (round(float(mid), 3), kit.trunk_weights(mid))
        elif r in ('neck', 'head'):
            M[i, kit.B[r]] = 1
        elif r[:-1] == 'clav':
            M[i, kit.B['chest']] = 1
        elif r[:-1] == 'toe':
            M[i, kit.B['foot' + r[-1]]] = 1
        else:
            M[i, kit.B[r]] = 1
    W17 = W @ M

    eyes = [i for i, n in enumerate(names) if n.split()[-1] in ('LEye', 'REye')]
    head_w = W[:, [i for i in range(nb) if role[i] in ('head', 'neck')]].sum(1)
    hair_top = float(out[:, 1].max())
    if eyes:
        eye = F(Jsrc[eyes].mean(0) * s)[0]
        ratio = 0.925 if child else 0.936
        real = float(Jsrc[eyes].mean(0)[1] / ratio)
        top = float(eye[1] + (real * s - Jsrc[eyes].mean(0)[1] * s))
    else:
        eye = np.array([0, hair_top - 0.12, 0.09])
        real, top = float(m['P'][:, 1].max()), hair_top
    meta = {
        'escala': float(s), 'topo': round(top, 4), 'alturaReal': round(real, 3), 'cabelo': round(hair_top, 4),
        'olhos': [round(float(eye[1]), 4), round(float(eye[2]), 4)],
        'cabeca': [round(float(v), 4) for v in F(J['head'])[0]],
        'torso': {'k': round(float(k), 3), 'kxQuadril': round(float(kxh), 3), 'kxOmbro': round(float(kxs), 3)},
        'segmentos': {a: (round(float(b), 3) if np.isscalar(b) else b) for a, b in info.items()}
    }
    if verbose:
        print(meta)
    eye_w = W[:, eyes].sum(1) if eyes else np.zeros(len(W))
    return {'P': out, 'W17': W17, 'meta': meta, 'head_w': head_w, 'eye_w': eye_w}
