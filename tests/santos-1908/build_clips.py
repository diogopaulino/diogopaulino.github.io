"""Converte capturas da CMU em clipes curtos e repetíveis para a multidão.

  python3 -I tests/santos-1908/build_clips.py <cmu-mocap/data> <pasta bruta>

Cada osso guarda a rotação no espaço do corpo em relação à pose em T do próprio
arquivo (quadro 0), então serve a qualquer proporção: em tempo de execução a
posição das juntas é refeita com o esqueleto de cada pessoa. A raiz vem em
comprimentos de perna. 30 quadros por segundo.
"""
import json, sys
from pathlib import Path

import numpy as np

BONES = ['Hips', 'LowerBack', 'Spine', 'Spine1', 'Neck', 'Neck1', 'Head',
         'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand',
         'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase']
I = {b: i for i, b in enumerate(BONES)}
FPS = 30


def axis(a, deg):
    t = np.radians(deg)
    c, s = np.cos(t), np.sin(t)
    o, z = np.ones_like(c), np.zeros_like(c)
    m = {'X': [[o, z, z], [z, c, -s], [z, s, c]], 'Y': [[c, z, s], [z, o, z], [-s, z, c]], 'Z': [[c, -s, z], [s, c, z], [z, z, o]]}[a]
    return np.moveaxis(np.array(m), (0, 1), (-2, -1))


def load(path):
    names, parent, offs, chans, stack = [], [], [], [], []
    lines = iter(Path(path).read_text().splitlines())
    for l in lines:
        p = l.split()
        if not p:
            continue
        if p[0] in ('ROOT', 'JOINT'):
            names.append(p[1]); parent.append(stack[-1] if stack else -1); stack.append(len(names) - 1); offs.append(None); chans.append(None)
        elif p[0] == 'End':
            stack.append(None)
        elif p[0] == 'OFFSET' and stack[-1] is not None:
            offs[stack[-1]] = [float(x) for x in p[1:4]]
        elif p[0] == 'CHANNELS':
            chans[stack[-1]] = p[2:]
        elif p[0] == '}':
            stack.pop()
        elif p[0] == 'Frame' and p[1] == 'Time:':
            dt = float(p[2]); break
    data = np.array([[float(x) for x in l.split()] for l in lines if l.strip()])
    step = max(1, round(1 / FPS / dt))
    data = np.concatenate([data[:1], data[1::step]])
    G, pos, k = {}, {}, 0
    for i, n in enumerate(names):
        R = np.tile(np.eye(3), (len(data), 1, 1))
        T = np.tile(offs[i], (len(data), 1))
        for c in chans[i]:
            if c.endswith('position'):
                T[:, 'XYZ'.index(c[0])] = data[:, k]
            else:
                R = R @ axis(c[0], data[:, k])
            k += 1
        if parent[i] < 0:
            G[n], pos[n] = R, T
        else:
            q = names[parent[i]]
            G[n] = G[q] @ R
            pos[n] = pos[q] + np.einsum('tij,j->ti', G[q], offs[i])
    D = np.stack([np.einsum('tij,kj->tik', G[b][1:], G[b][0]) for b in BONES], 1)
    leg = np.linalg.norm(pos['LeftLeg'][0] - pos['LeftUpLeg'][0]) + np.linalg.norm(pos['LeftFoot'][0] - pos['LeftLeg'][0])
    # quanto a cabeça está fora do prumo dos pés, para preferir quem está ereto
    feet = (pos['LeftFoot'] + pos['RightFoot'])[1:] / 2
    lean = np.hypot(*((pos['Head'][1:] - feet)[:, [0, 2]]).T) / leg
    return D, pos['Hips'][1:] / leg, lean


def slerp_mats(A, B, k):
    M = A * (1 - k) + B * k
    u, _, v = np.linalg.svd(M)
    return u @ v


def heading(D, T, walk):
    if walk:
        d = T[-1] - T[0]
    else:
        d = (D[:, 0] @ [0, 0, 1.]).mean(0)
    return np.degrees(np.arctan2(d[0], d[2]))


def turn(D, T, a):
    R = axis('Y', np.array(float(a)))
    return R @ D, T @ R.T


def loop(D, T, lo, hi, walk=False, fade=6, lean=None):
    """Procura o trecho cujo fim mais parece com o começo e costura a emenda."""
    n = len(D)
    F = D.reshape(n, -1)
    V = np.gradient(F, axis=0) * 3
    best = (1e9, 0, 0)
    for L in range(int(lo * FPS), int(hi * FPS) + 1):
        for s in range(0, n - L - 1, 1 if walk else 4):
            e = ((F[s] - F[s + L]) ** 2).sum() + ((V[s] - V[s + L]) ** 2).sum() + 4 * (T[s, 1] - T[s + L, 1]) ** 2
            if walk and np.hypot(*(T[s + L] - T[s])[[0, 2]]) / L * FPS < .8:
                continue
            if lean is not None:
                e += 30 * max(0, lean[s:s + L].mean() - .12)
            if e < best[0]:
                best = (e, s, L)
    e, s, L = best
    d, t = D[s:s + L].copy(), T[s:s + L].copy()
    drift = T[s + L] - T[s]
    if walk:
        speed = np.hypot(drift[0], drift[2]) / L * FPS
        t = t - np.outer(np.arange(L) / L, drift * [1, 0, 1])
        t[:, [0, 2]] -= t[:, [0, 2]].mean(0)
    else:
        speed = 0
        t[:, [0, 2]] -= t[:, [0, 2]].mean(0)
    fade = min(fade, L // 3)
    for i in range(fade):
        k = (i + 1) / (fade + 1) * .5
        a, b = d[L - 1 - i].copy(), s - 1 - i
        # mistura o fim com o que vinha antes do começo
        if b >= 0:
            w = .5 * (1 - i / fade)
            d[L - 1 - i] = slerp_mats(a, D[b], w)
            tb = T[b] - T[s] + (T[s] - T[s]) + (t[0])
            t[L - 1 - i] = t[L - 1 - i] * (1 - w) + (np.array([t[L - 1 - i][0], tb[1], t[L - 1 - i][2]])) * w
    return d, t, speed, best


def between(a, b):
    a, b = np.asarray(a, float), np.asarray(b, float)
    b = b / np.linalg.norm(b)
    v, c = np.cross(a, b), a @ b
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + K + K @ K / (1 + c)


def about(ax, deg):
    ax = np.asarray(ax, float) / np.linalg.norm(ax)
    t = np.radians(deg)
    K = np.array([[0, -ax[2], ax[1]], [ax[2], 0, -ax[0]], [-ax[1], ax[0], 0]])
    return np.eye(3) + np.sin(t) * K + (1 - np.cos(t)) * K @ K


def arm(D, side, up, fore, hand=None, roll=0, k=1.):
    """Aponta braço e antebraço para direções dadas no referencial do peito."""
    s = 1 if side == 'Left' else -1
    T = np.array([s, 0, 0.])
    f = lambda v: np.array([v[0] * s, v[1], v[2]])
    C = D[:, I['Spine1']]
    sh = I[side + 'Shoulder']
    D[:, sh] = C
    for b, v, r in (('Arm', up, roll), ('ForeArm', fore, roll), ('Hand', hand or fore, roll)):
        i = I[side + b]
        per = [v(t) if callable(v) else v for t in range(len(D))]
        R = np.stack([about(f(q), r * s) @ between(T, f(q)) for q in per])
        D[:, i] = slerp_mats(D[:, i], C @ R, k) if k < 1 else C @ R


def bend(D, T, deg, bones=('LowerBack', 'Spine', 'Spine1')):
    """Inclina o tronco para a frente, repartindo entre as vértebras; a cabeça compensa."""
    tot = np.zeros(len(D)) + deg
    ups = ['LowerBack', 'Spine', 'Spine1']
    for n, b in enumerate(ups):
        for c in ups[n:] + (['Neck', 'Neck1', 'Head'] if n < 3 else []) + (['LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand']):
            if c in ups[:n]:
                continue
            f = .55 if c in ('Neck1', 'Head') else 1
            D[:, I[c]] = axis('X', tot / 3 * f) @ D[:, I[c]]


def leg(D, side, thigh, shin, foot=0):
    s = 1 if side == 'Left' else -1
    H = D[:, 0]
    for b, v in (('UpLeg', thigh), ('Leg', shin)):
        per = [np.array(v(t) if callable(v) else v, float) * [s, 1, 1] for t in range(len(D))]
        D[:, I[side + b]] = np.stack([between([0, -1., 0], q) for q in per])
    D[:, I[side + 'Foot']] = axis('X', np.full(len(D), float(foot)))
    D[:, I[side + 'ToeBase']] = axis('X', np.full(len(D), float(foot)))


def main():
    root, out = Path(sys.argv[1]), Path(sys.argv[2])
    src = lambda n: root / n.split('_')[0].zfill(3) / f'{n}.bvh'
    clips = []

    def take(name, file, lo, hi, walk=False, a=None, b=None, edit=None, turn_to=None, **kw):
        D, T, lean = load(src(file))
        if a is not None or b is not None:
            w = slice(int((a or 0) * FPS), int(b * FPS) if b else None)
            D, T, lean = D[w], T[w], lean[w]
        D, T = turn(D, T, -heading(D, T, walk))
        d, t, sp, best = loop(D, T, lo, hi, walk, 6 if walk else 14, None if walk or name in ('lift', 'coil') else lean)
        if edit:
            d, t = edit(d.copy(), t.copy())
        # quem está parado se move devagar: 12 quadros por segundo bastam
        fps = FPS if walk or name in ('lift', 'coil') else 12
        if fps < FPS:
            k = np.arange(0, len(d) - 1e-6, FPS / fps).astype(int)
            d, t = d[k], t[k]
        clips.append(dict(name=name, D=d, T=t, speed=sp, src=file, fps=fps, **kw))
        print(f'{name:10s} {file} erro {best[0]:.3f} início {best[1] / FPS:.1f}s dur {best[2] / FPS:.2f}s vel {sp:.3f} pernas/s altura {t[:, 1].mean():.3f}')

    ph = lambda t, n, k=1, o=0: np.sin(2 * np.pi * k * t / n + o)
    take('walk', '07_01', .8, 1.5, True)
    take('walk2', '08_03', .8, 1.5, True)
    take('stroll', '07_04', .9, 1.8, True)
    take('suitcase', '70_05', .8, 1.6, True)

    def carry(d, t):
        n = len(d)
        bend(d, t, 9)
        arm(d, 'Left', lambda q: (.55, .55 + .02 * ph(q, n, 2), .62), lambda q: (-.42, .86, -.12), roll=0)
        return d, t
    take('carry', '08_03', .8, 1.5, True, edit=carry)

    def nape(d, t):
        n = len(d)
        bend(d, t, 24)
        for s in ('Left', 'Right'):
            arm(d, s, lambda q: (.8, .5, .3), lambda q: (-.45, .85, -.3))
        return d, t
    take('nape', '07_04', .9, 1.8, True, edit=nape)
    take('wait1', '40_10', 6, 11)
    take('wait2', '40_11', 6, 11)
    take('talk1', '18_08', 5, 9)
    take('talk2', '19_08', 5, 9)
    take('look', '77_02', 5, 9)
    take('lift', '26_10', 3, 7)
    take('coil', '62_21', 4, 8)
    take('point', '13_27', 4, 9)

    # Poses compostas sobre a respiração e o balanço de quem espera de verdade.
    def pose(name, base, edit, **kw):
        b = next(c for c in clips if c['name'] == base)
        d, t = edit(b['D'].copy(), b['T'].copy())
        clips.append(dict(name=name, D=d, T=t, speed=0, src=b['src'], fps=b['fps'], **kw))

    def rail(d, t):
        bend(d, t, 17)
        for s, x in (('Left', .12), ('Right', .2)):
            arm(d, s, (.2 + x * .3, -.72, .62), (-.55 + x, .1, .8), hand=(-.6 + x, -.12, .75))
        return d, t
    pose('rail', 'wait1', rail)

    def rail2(d, t):
        bend(d, t, 6)
        arm(d, 'Left', (.22, -.86, .42), (-.05, -.18, .97), hand=(-.05, -.5, .85))
        arm(d, 'Right', (.3, -.88, .3), (.0, -.3, .95), hand=(0, -.55, .8))
        return d, t
    pose('rail2', 'wait2', rail2)

    def wave(d, t):
        n = len(d)
        k = max(2, round(n / 12 * 1.1))
        bend(d, t, 5)
        arm(d, 'Right', lambda q: (.62, .72 + .05 * ph(q, n, k), .3), lambda q: (.28 * ph(q, n, k), .95, .18), hand=lambda q: (.5 * ph(q, n, k, -.6), .85, .2))
        arm(d, 'Left', (.2, -.8, .5), (-.1, -.15, .95), hand=(-.1, -.5, .85))
        return d, t
    pose('wave', 'wait2', wave)

    def clasp(d, t):
        for s in ('Left', 'Right'):
            arm(d, s, (.3, -.93, .08), (-.62, -.45, .62), hand=(-.85, -.3, .4))
        return d, t
    pose('clasp', 'wait1', clasp)

    def behind(d, t):
        for s in ('Left', 'Right'):
            arm(d, s, (.36, -.86, -.34), (-.55, -.72, -.4), hand=(-.8, -.5, -.3))
        return d, t
    pose('behind', 'wait2', behind)

    def sit(d, t):
        n = len(d)
        for s in ('Left', 'Right'):
            leg(d, s, (.16, -.18, .97), (.03, -.97, .2))
            arm(d, s, (.24, -.86, .44), lambda q: (-.3, .08 + .03 * ph(q, n, 5), .95))
        t[:, 1] = .56
        return d, t
    pose('drive', 'wait1', sit, ground=False)

    def row(d, t):
        n = len(d)
        d[:] = np.eye(3)
        t[:] = 0
        a = lambda q, o=0.: ph(q, n, 1, o)
        lean = 14 + 24 * np.sin(2 * np.pi * np.arange(n) / n)
        bend(d, t, lean)
        for i in range(I['LowerBack'], I['RightHand'] + 1):
            d[:, i] = axis('X', lean * .35) @ d[:, i]
        for s in ('Left', 'Right'):
            leg(d, s, (.14, .12, .99), (.05, -.55, .83), -12)
            arm(d, s, lambda q: (.2 + .1 * (1 - a(q, -.35)), -.62 - .18 * (1 - a(q, -.35)), .42 + .5 * a(q, -.35)), lambda q: (-.1, .12, .95))
        t[:, 1] = .26
        return d, t
    b = next(c for c in clips if c['name'] == 'wait1')
    n = int(2.6 * FPS)
    k = np.minimum(np.arange(n) // 3, len(b['D']) - 1)
    d, t = row(b['D'][k].copy(), b['T'][k].copy())
    clips.append(dict(name='row', D=d, T=t, speed=0, src='procedural', fps=FPS, ground=False))

    def haul(d, t):
        n = len(d)
        a = lambda q, o=0.: ph(q, n, 1, o)
        bend(d, t, 10 - 16 * np.sin(2 * np.pi * np.arange(n) / n))
        leg(d, 'Left', lambda q: (.1, -.9, .42 + .06 * a(q)), lambda q: (.02, -.97, -.24 + .06 * a(q)))
        leg(d, 'Right', lambda q: (.16, -.93, -.18 + .08 * a(q)), lambda q: (.08, -.93, -.36))
        arm(d, 'Left', lambda q: (.18, -.55, .62 - .4 * a(q)), lambda q: (-.25, .05, .95))
        arm(d, 'Right', lambda q: (.22, -.62, .3 - .4 * a(q)), lambda q: (-.3, .0, .95))
        return d, t
    n = int(2.4 * FPS)
    d, t = haul(b['D'][:1].repeat(n, 0), b['T'][:1].repeat(n, 0))
    clips.append(dict(name='haul', D=d, T=t, speed=0, src='procedural', fps=FPS))

    def sweep(d, t):
        n = len(d)
        a = lambda q, o=0.: ph(q, n, 1, o)
        yaw = 15 * np.sin(2 * np.pi * np.arange(n) / n)
        bend(d, t, 21)
        for i in range(I['LowerBack'], I['RightHand'] + 1):
            d[:, i] = axis('Y', yaw * (.5 if i < I['Spine1'] else .4 if i in (I['Neck1'], I['Head']) else 1)) @ d[:, i]
        arm(d, 'Right', (.2, -.72, .62), lambda q: (-.52 - .12 * a(q, .3), .3, .8), hand=(-.6, .1, .75))
        arm(d, 'Left', (.2, -.8, .55), lambda q: (-.34 + .22 * a(q, .3), -.32, .88), hand=(-.3, -.6, .7))
        return d, t
    n = int(1.9 * FPS)
    k = np.minimum(np.arange(n) // 3, len(b['D']) - 1)
    d, t = sweep(b['D'][k].copy(), b['T'][k].copy())
    clips.append(dict(name='sweep', D=d, T=t, speed=0, src='procedural', fps=FPS))

    total = sum(len(c['D']) for c in clips)
    Q = np.zeros((total, len(BONES), 4), '<i2')
    R = np.zeros((total, 4), '<i2')
    meta, at = [], 0
    for c in clips:
        n = len(c['D'])
        q = quats(c['D'])
        Q[at:at + n] = np.round(q * 32767)
        R[at:at + n, :3] = np.round(np.clip(c['T'], -3.9, 3.9) * 8192)
        meta.append(dict(name=c['name'], start=at, n=n, speed=round(float(c['speed']), 4), fps=c['fps'], ground=c.get('ground', True), src=c['src']))
        at += n
    (out / 'clips.json').write_text(json.dumps(dict(frames=total, bones=len(BONES), list=meta)))
    (out / 'clips.raw').write_bytes(Q.tobytes() + R.tobytes())
    print(total, 'quadros')


def quats(M):
    w = np.sqrt(np.maximum(0, 1 + M[..., 0, 0] + M[..., 1, 1] + M[..., 2, 2])) / 2
    x = np.sqrt(np.maximum(0, 1 + M[..., 0, 0] - M[..., 1, 1] - M[..., 2, 2])) / 2
    y = np.sqrt(np.maximum(0, 1 - M[..., 0, 0] + M[..., 1, 1] - M[..., 2, 2])) / 2
    z = np.sqrt(np.maximum(0, 1 - M[..., 0, 0] - M[..., 1, 1] + M[..., 2, 2])) / 2
    x = np.copysign(x, M[..., 2, 1] - M[..., 1, 2])
    y = np.copysign(y, M[..., 0, 2] - M[..., 2, 0])
    z = np.copysign(z, M[..., 1, 0] - M[..., 0, 1])
    q = np.stack([x, y, z, w], -1)
    q /= np.linalg.norm(q, axis=-1, keepdims=True)
    for i in range(1, len(q)):
        s = np.sign((q[i] * q[i - 1]).sum(-1, keepdims=True))
        q[i] *= np.where(s == 0, 1, s)
    return q


if __name__ == '__main__':
    main()
