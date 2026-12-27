"""
Captura de movimento da Rocketbox (FBX) → esqueleto de 17 ossos do kit.

    python3 -I movimento.py <pasta rocketbox> <saída .bin>

Para cada osso b do kit, com G(t) = rotação global capturada, L = rotação global na pose de ligação
do avatar e R = rotação que `repoe.py` aplicou para levar o segmento à direção de repouso do kit:

    K(t) = G(t) · L⁻¹ · R⁻¹            rotação global no kit
    q(t) = K(pai)⁻¹ · K(b)             rotação local gravada

Altura do quadril: a da captura × (perna do kit ÷ perna original), deslocada para a sola encostar
em y = 0. Na caminhada, que sempre tem um pé no chão, a correção é feita quadro a quadro.

Distância do ciclo (m): o quanto a pelve avança num laço da captura (× a mesma razão de pernas). O
avanço sai da pose e volta como deslocamento da pessoa: a fase cresce com o metro percorrido e a sola
não desliza. Paradas longas são cortadas no quadro mais parecido com o primeiro. Sentado, o quadril
desce até SEAT e as pernas são resolvidas de novo (lei dos cossenos) com o pé no mesmo lugar.

Arquivo ("MOV1"): 'MOV1' · uint32 tamanho do JSON · JSON { quadros por clipe, … } · int16:
por quadro, 3 (quadril em mm: x, y, z) + 17 × 4 (quatérnio x, y, z, w × 32767).
"""
import json
import os
import struct
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit  # noqa: E402
import repoe  # noqa: E402
import rocket  # noqa: E402
from fbx import Scene, props70  # noqa: E402

TICK = 46186158000
SRC = {
    'hips': 'Pelvis', 'spine': 'Spine', 'chest': 'Spine2', 'neck': 'Neck', 'head': 'Head',
    'armL': 'L UpperArm', 'foreL': 'L Forearm', 'handL': 'L Hand', 'armR': 'R UpperArm', 'foreR': 'R Forearm', 'handR': 'R Hand',
    'thighL': 'L Thigh', 'shinL': 'L Calf', 'footL': 'L Foot', 'thighR': 'R Thigh', 'shinR': 'R Calf', 'footR': 'R Foot'
}
XY = 'Assets/Animations/all_animations_max_motextr_xy/'
ST = 'Assets/Animations/all_animations_max_motextr_static/'
# nome no jogo → (arquivo sem prefixo de sexo, tipo)
WALKS = {'walk1': 'walk_neutral', 'walk2': 'walk_neutral_01', 'walk3': 'walk_neutral_02', 'walk4': 'walk_stroll_01', 'walk5': 'walk_fast_01', 'walk6': 'walk_cool_01', 'walk7': 'walk_slow_01'}
RUNS = {'jog': 'run_slow_01', 'run': 'run_neutral', 'sprint': 'run_fast_01'}
STILL = {
    'idle1': 'idle_neutral_01', 'idle2': 'idle_neutral_03', 'idle3': 'idle_look_around_01', 'idle4': 'idle_waiting_01', 'idle5': 'idle_neutral_05',
    'call': 'cell_phone_talk_01', 'text': 'cell_phone_textmessage', 'talk1': 'gestic_talk_neutral_01', 'talk2': 'gestic_talk_excited_01', 'talk3': 'gestic_talk_relaxed_01',
    'listen': 'gestic_listen_neutral_01', 'laugh': 'gestic_laugh_low', 'wave': 'wave_01', 'photo': 'take_picture', 'stretch': 'idle_stretch_arms_01', 'dance': 'dancing_neutral'
}
SEATED = {'sit1': 'sit_chair_idle_neutral_01', 'sit2': 'sit_chair_idle_relaxed_01', 'sit3': 'sit_chair_idle_look_around', 'table1': 'sit_table_idle_neutral_01', 'table2': 'sit_table_gestic_thoughtful'}


def euler(e):
    """Rotações FBX (graus, ordem XYZ) → matrizes: R = Rz · Ry · Rx."""
    a = np.radians(e)
    cx, sx, cy, sy, cz, sz = np.cos(a[:, 0]), np.sin(a[:, 0]), np.cos(a[:, 1]), np.sin(a[:, 1]), np.cos(a[:, 2]), np.sin(a[:, 2])
    m = np.empty((len(e), 3, 3))
    m[:, 0] = np.stack([cy * cz, sx * sy * cz - cx * sz, cx * sy * cz + sx * sz], 1)
    m[:, 1] = np.stack([cy * sz, sx * sy * sz + cx * cz, cx * sy * sz - sx * cz], 1)
    m[:, 2] = np.stack([-sy, sx * cy, cx * cy], 1)
    return m


def quats(M):
    q = np.stack([np.roll(repoe.quat(m), -1) for m in M])
    for i in range(1, len(q)):
        if (q[i] * q[i - 1]).sum() < 0:
            q[i] = -q[i]
    return q


def slerp(a, b, t):
    if (a * b).sum() < 0:
        b = -b
    q = a + (b - a) * t
    return q / np.linalg.norm(q)


def bind(avatar):
    """L e R de cada osso do kit, na pose de ligação do avatar."""
    m = rocket.load(avatar)
    at = {n.split(' ', 1)[-1]: i for i, n in enumerate(m['bones'])}
    J = {k: m['J'][at[v]] for k, v in SRC.items()}
    L = {k: m['link'][at[v]][:3, :3] / np.cbrt(np.linalg.det(m['link'][at[v]][:3, :3])) for k, v in SRC.items()}
    R = {k: np.eye(3) for k in SRC}
    for s, sg in (('L', 1), ('R', -1)):
        mir = np.array([sg, 1, 1])
        K = {n: kit.REST[n + 'L'] * mir for n in ('arm', 'fore', 'hand', 'thigh', 'shin', 'foot')}
        R['arm' + s] = repoe.arc(J['fore' + s] - J['arm' + s], K['fore'] - K['arm'])
        R['fore' + s] = repoe.arc(R['arm' + s] @ (J['hand' + s] - J['fore' + s]), K['hand'] - K['fore']) @ R['arm' + s]
        tip = m['J'][at[f'{s} Finger2']] - J['hand' + s]
        R['hand' + s] = repoe.arc(R['fore' + s] @ tip, kit.HAND_DIR * mir) @ R['fore' + s]
        R['thigh' + s] = repoe.arc(J['shin' + s] - J['thigh' + s], K['shin'] - K['thigh'])
        R['shin' + s] = repoe.arc(R['thigh' + s] @ (J['foot' + s] - J['shin' + s]), K['foot'] - K['shin']) @ R['thigh' + s]
        d = m['J'][at[f'{s} Toe0']] - J['foot' + s]
        out = np.arctan2(d[0] * sg, d[2])
        R['foot' + s] = repoe.axis_rot([0, 1, 0], (min(out * 0.45, 0.12) - out) * sg)
    leg = np.linalg.norm(J['shinL'] - J['thighL']) + np.linalg.norm(J['footL'] - J['shinL'])
    fix = {k: np.linalg.inv(L[k]) @ R[k].T for k in SRC}
    return fix, 0.83 / leg


def capture(path, step, wanted=SRC):
    """Rotações globais (dos ossos de `wanted`, ou de todos com `None`) e posição da pelve amostradas a cada `step` s."""
    s = Scene(path)
    model = {s.name(o): o for o, n in s.objects.items() if n.name == 'Model'}
    span = props70(s.root.find('GlobalSettings'))['TimeSpanStop'][0] / TICK
    n = max(8, int(round(span / step)))
    t = np.linspace(0, span, n + 1)

    def curve(oid, prop, base):
        out = np.tile(np.asarray(base, dtype=np.float64), (len(t), 1))
        for cid, p in s.children.get(oid, []):
            node = s.objects.get(cid)
            if node is None or node.name != 'AnimationCurveNode' or p != prop:
                continue
            for kid, axis in s.children.get(cid, []):
                c = s.objects[kid]
                kt = c.find('KeyTime').props[0] / TICK
                kv = c.find('KeyValueFloat').props[0].astype(np.float64)
                if prop == 'Lcl Rotation':
                    kv = np.degrees(np.unwrap(np.radians(kv)))
                out[:, 'XYZ'.index(axis[-1])] = np.interp(t, kt, kv)
        return out

    G, T = {}, {}

    def world(name):
        if name in G:
            return G[name], T[name]
        oid = model[name]
        p = props70(s.objects[oid])
        r = euler(curve(oid, 'Lcl Rotation', p.get('Lcl Rotation', [0, 0, 0])))
        if 'PreRotation' in p:
            r = euler(np.array([p['PreRotation'][:3]], dtype=np.float64))[0] @ r
        tr = curve(oid, 'Lcl Translation', p.get('Lcl Translation', [0, 0, 0]))
        up = s.ups(oid, 'Model')
        if up:
            gp, tp = world(s.name(up[0]))
            G[name], T[name] = gp @ r, tp + np.einsum('nij,nj->ni', gp, tr)
        else:
            G[name], T[name] = r, tr
        return G[name], T[name]

    root = next(n for n in model if n.startswith('Bip0') and ' ' not in n)
    if wanted is None:
        wanted = {n.split(' ', 1)[1]: n.split(' ', 1)[1] for n in model if n.startswith(root + ' ')}
    return span, {k: world(f'{root} {v}')[0] for k, v in wanted.items()}, world(f'{root} Pelvis')[1] * 0.01


SEAT = 0.53   # altura do quadril de quem senta (m)
LONG = 14     # teto das paradas (s)
SOLE = np.array([[0, -0.085, -0.055], [0, -0.085, 0.115], [0, -0.066, 0.185]])


def convert(path, fix, k, kind, step, skip=0):
    span, G, pelvis = capture(path, step)
    K = {b: G[b] @ fix[b] for b in SRC}
    # rumo médio do quadril em +z
    f = K['hips'][:, :, 2].mean(0)
    turn = repoe.axis_rot([0, 1, 0], -np.arctan2(f[0], f[2]))
    K = {b: turn @ m for b, m in K.items()}
    pelvis = pelvis @ turn.T
    n = len(pelvis)
    pos = np.zeros((n, 3))
    pos[:, 0] = (pelvis[:, 0] - pelvis[:, 0].mean()) * k
    pos[:, 1] = pelvis[:, 1] * k
    pos[:, 2] = (pelvis[:, 2] - pelvis[:, 2].mean()) * k
    cycle = 0
    if kind in ('walk', 'run'):
        cycle = float(pos[-1, 2] - pos[0, 2])
        pos[:, 2] -= np.linspace(0, cycle, n)
        pos[:, 2] -= pos[:, 2].mean()
    # cinemática direta do kit até a sola
    feet = []
    for s in 'LR':
        o = lambda a, b: kit.REST[b] - kit.REST[a]
        ankle = pos + K['hips'] @ o('hips', 'thigh' + s) + K['thigh' + s] @ o('thigh' + s, 'shin' + s) + K['shin' + s] @ o('shin' + s, 'foot' + s)
        feet.append(ankle[:, None] + np.einsum('nij,pj->npi', K['foot' + s], SOLE))
    feet = np.stack(feet, 1)                       # quadro, pé, ponto, xyz
    low = feet[..., 1].min((1, 2))
    if kind == 'run':
        lift = np.full(n, np.percentile(low, 12))
    elif kind == 'walk':
        lift = low
        for _ in range(2):                         # tira o tranco da troca de apoio
            lift = (np.roll(lift[:-1], 1) + 2 * lift[:-1] + np.roll(lift[:-1], -1)) / 4
            lift = np.append(lift, lift[0])
    else:
        lift = np.full(n, np.median(low))
    pos[:, 1] -= lift
    feet[..., 1] -= lift[:, None, None]
    if kind == 'sit':
        drop = pos[:, 1].mean() - SEAT
        for s_ in 'LR':
            o = lambda a, b: kit.REST[b] - kit.REST[a]
            hip = pos + K['hips'] @ o('hips', 'thigh' + s_)
            knee = hip + K['thigh' + s_] @ o('thigh' + s_, 'shin' + s_)
            ankle = knee + K['shin' + s_] @ o('shin' + s_, 'foot' + s_)
            hip2 = hip - [0, drop, 0]
            for i in range(n):
                to = ankle[i] + [0, 0, 0.03] - hip2[i]
                d = min(np.linalg.norm(to), 0.828)
                axis = to / np.linalg.norm(to)
                pole = knee[i] - hip2[i]
                pole = repoe.unit(pole - axis * (pole @ axis))
                joint = hip2[i] + axis * (d / 2) + pole * np.sqrt(max(0, 0.415 ** 2 - d * d / 4))
                K['thigh' + s_][i] = repoe.arc(knee[i] - hip[i], joint - hip2[i]) @ K['thigh' + s_][i]
                K['shin' + s_][i] = repoe.arc(ankle[i] - knee[i], hip2[i] + axis * d - joint) @ K['shin' + s_][i]
        pos[:, 1] -= drop
    q = {}
    for b, par, *_ in kit.BONES:
        m = K[b] if par < 0 else np.transpose(K[kit.NAMES[par]], (0, 2, 1)) @ K[b]
        q[b] = quats(m)
    Q = np.stack([q[b] for b in kit.NAMES], 1)
    if kind in ('still', 'sit') and span > LONG:
        # par de quadros mais parecidos, separados por 60 a 100 % do teto; `skip` pula a entrada do gesto
        rate = (n - 1) / span
        near, far = int(rate * LONG * 0.6), int(rate * LONG)
        best = (-1, 0, n - 1)
        for i in range(int(rate * skip), n - near):
            like = np.abs((Q[i + near:i + far] * Q[i:i + 1]).sum(-1)).min(1)
            if len(like) and like.max() > best[0]:
                best = (like.max(), i, i + near + int(like.argmax()))
        Q, pos = Q[best[1]:best[2] + 1], pos[best[1]:best[2] + 1]
        n = len(Q)
        span = (n - 1) / rate
    gap = float(np.degrees(2 * np.arccos(np.clip(np.abs((Q[0] * Q[-1]).sum(-1)), 0, 1))).max())
    # fecha o laço: o fim converge para o começo
    blend = 0 if gap < 0.5 else min(n // 4, max(3, int(0.7 / (span / (n - 1)))))
    if blend:
        for i in range(blend):
            w = (i + 1) / blend
            w = w * w * (3 - 2 * w)
            j = n - blend + i
            pos[j] += (pos[0] - pos[j]) * w
            Q[j] = [slerp(a, b, w) for a, b in zip(Q[j], Q[0])]
    pos, Q = pos[:-1], Q[:-1]
    if cycle:
        # fase 0 = perna esquerda mais à frente, para as andaduras se misturarem em sincronia
        first = int(np.argmax(feet[:-1, 0, 0, 2] - feet[:-1, 1, 0, 2]))
        pos, Q = np.roll(pos, -first, 0), np.roll(Q, -first, 0)
    return {'dur': round(span, 3), 'ciclo': round(cycle, 3)}, pos, Q, gap


def main(root, out):
    clips, blocks, at = {}, [], 0
    for sex, avatar in (('m', 'Male_Adult_01'), ('f', 'Male_Adult_01')):
        fix, k = bind(f'{root}/Assets/Avatars/Adults/{avatar}/Export/{avatar}.fbx')
        for table, folder, kind, step in ((WALKS, XY, 'walk', 1 / 30), (RUNS, XY, 'run', 1 / 40), (STILL, ST, 'still', 1 / 8), (SEATED, ST, 'sit', 1 / 7)):
            for name, src in table.items():
                path = f'{root}/{folder}{sex}_{src}.max.fbx'
                if not os.path.exists(path):
                    print('falta', path)
                    continue
                meta, pos, Q, gap = convert(path, fix, k, kind, step, 5 if name in ('call', 'text') else 0)
                data = np.concatenate([np.round(pos * 1000), np.round(Q.reshape(len(Q), -1) * 32767)], 1).astype('<i2')
                clips[f'{sex}:{name}'] = {'q': len(data), 'em': at, **meta}
                at += data.size
                blocks.append(data.tobytes())
                print(f'{sex}:{name:8} {meta["dur"]:6.2f} s  ciclo {meta["ciclo"]:5.2f} m  v {meta["ciclo"] / meta["dur"]:4.2f}  quadril {pos[:, 1].min():.3f}–{pos[:, 1].max():.3f}  laço {gap:.1f}°  {len(data)} q')
    head = json.dumps(clips, separators=(',', ':')).encode()
    head += b' ' * (-len(head) % 4)
    with open(out, 'wb') as f:
        f.write(b'MOV1' + struct.pack('<I', len(head)) + head + b''.join(blocks))
    print(out, os.path.getsize(out))


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
