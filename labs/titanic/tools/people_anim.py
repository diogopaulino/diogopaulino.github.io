"""Movimentos da multidão, escritos à mão com curvas de marcha publicadas (Winter, Biomechanics and Motor Control of Human Movement)
e cinemática inversa de dois ossos para mãos que seguram algo. Rotações relativas à pose de repouso (em pé, braços ao lado).
Convenção: x > 0 leva o membro para trás; z > 0 abre o braço esquerdo; y gira para a esquerda da pessoa."""
import math
import numpy as np
try:
    import human as H
    from people import fk, rot, B, NB
except (ImportError, OSError):                                               # só regravar movimentos dispensa Blender e MakeHuman: basta o esqueleto
    from types import SimpleNamespace
    H = SimpleNamespace(BONES=['hips', 'spine', 'chest', 'neck', 'head', 'clavL', 'armL', 'foreL', 'handL', 'clavR', 'armR', 'foreR', 'handR',
                               'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR', 'skF', 'skB', 'skL', 'skR', 'hemF', 'hemB', 'hemL', 'hemR'],
                        PARENT=[-1, 0, 1, 2, 3, 2, 5, 6, 7, 2, 9, 10, 11, 0, 13, 14, 0, 16, 17, 0, 0, 0, 0, 19, 20, 21, 22])
    B = {n: i for i, n in enumerate(H.BONES)}; NB = len(H.BONES)

    def rot(ax, a):
        c, q = math.cos(a), math.sin(a); m = np.eye(3); i, j = {'x': (1, 2), 'y': (2, 0), 'z': (0, 1)}[ax]
        m[i, i] = m[j, j] = c; m[i, j] = -q; m[j, i] = q
        return m

    def fk(J, R):
        """{osso: matriz local} → matrizes globais 4x4 e matrizes de pele."""
        G = np.zeros((NB, 4, 4))
        for i, p in enumerate(H.PARENT):
            m = np.eye(4); m[:3, :3] = R.get(H.BONES[i], np.eye(3)); m[:3, 3] = J[i] - (J[p] if p >= 0 else 0); G[i] = m if p < 0 else G[p] @ m
        S = G.copy(); S[:, :3, 3] -= np.einsum('bij,bj->bi', G[:, :3, :3], J)
        return G, S

FPS = 24
TAU = 2 * math.pi
D = math.pi / 180


def E(x=0, y=0, z=0):
    return rot('z', z * D) @ rot('x', x * D) @ rot('y', y * D)


def per(t, pts):
    """Curva periódica suave por pontos (fase, valor)."""
    p = np.array(sorted(pts)); x = np.concatenate([p[:, 0] - 1, p[:, 0], p[:, 0] + 1]); y = np.tile(p[:, 1], 3)
    m = np.gradient(y, x); i = np.clip(np.searchsorted(x, t % 1) - 1, 0, len(x) - 2)
    h = x[i + 1] - x[i]; u = (t % 1 - x[i]) / h
    return (2 * u ** 3 - 3 * u ** 2 + 1) * y[i] + (u ** 3 - 2 * u ** 2 + u) * h * m[i] + (-2 * u ** 3 + 3 * u ** 2) * y[i + 1] + (u ** 3 - u ** 2) * h * m[i + 1]


def s(t, k=1, p=0.):
    return math.sin(TAU * (t * k + p))


def ease(a, b, x):
    u = min(1, max(0, (x - a) / (b - a)))
    return u * u * (3 - 2 * u)


class Rig:
    def __init__(self, J):
        self.J = np.asarray(J)
        self.hip = self.J[0][1]

    def ground(self, R, off=(0, 0, 0)):
        """Altura do quadril para a sola mais baixa encostar no chão."""
        G, S = fk(self.J, R); y = 9
        for f in 'LR':
            a = self.J[B['foot' + f]]
            for p in ((a[0], 0, a[2] - .05), (a[0], 0, a[2] + .15)):
                y = min(y, (S[B['foot' + f]] @ np.array([*p, 1]))[1])
        return -y

    def reach(self, R, side, goal, pole, hip=(0, 0, 0)):
        """Leva o punho até goal (espaço do corpo, sem o deslocamento do quadril) dobrando o cotovelo para pole."""
        a, b, c = B['arm' + side], B['fore' + side], B['hand' + side]
        G, _ = fk(self.J, R)
        o = G[a][:3, 3]; P = G[H.PARENT[a]][:3, :3]
        d1, d2 = self.J[b] - self.J[a], self.J[c] - self.J[b]
        l1, l2 = np.linalg.norm(d1), np.linalg.norm(d2)
        v = np.asarray(goal, float) - np.asarray(hip, float) - o; L = min(np.linalg.norm(v), (l1 + l2) * .998); v = v / np.linalg.norm(v)
        p = np.asarray(pole, float); p = p - v * (p @ v); p /= np.linalg.norm(p)
        ca = (l1 * l1 + L * L - l2 * l2) / (2 * l1 * L); ca = min(1, max(-1, ca)); sa = math.sqrt(1 - ca * ca)
        e = v * ca + p * sa; f = (v * L - e * l1) / l2
        def frame(u, n):
            u = u / np.linalg.norm(u); n = n - u * (n @ u); n /= np.linalg.norm(n)
            return np.stack([u, n, np.cross(u, n)], 1)
        n0 = np.array([0, 0, -1.])            # no repouso o cotovelo aponta para trás
        A = frame(e, p) @ frame(d1, n0).T; F = frame(f, p) @ frame(d2, n0).T
        R['arm' + side] = P.T @ A; R['fore' + side] = A.T @ F
        return A, F

    def plant(self, R, side, ankle, hip=(0, 0, 0), pitch=0, yaw=0, out=.12):
        """Leva o tornozelo até ankle (espaço da raiz) com o joelho para a frente; pitch > 0 baixa a ponta do pé."""
        a, b, c = B['thigh' + side], B['shin' + side], B['foot' + side]; n = 1 if side == 'L' else -1
        G, _ = fk(self.J, R)
        o = G[a][:3, 3]; P = G[0][:3, :3]
        d1, d2 = self.J[b] - self.J[a], self.J[c] - self.J[b]
        l1, l2 = np.linalg.norm(d1), np.linalg.norm(d2)
        v = np.asarray(ankle, float) - np.asarray(hip, float) - o; L = min(np.linalg.norm(v), (l1 + l2) * .999); v = v / np.linalg.norm(v)
        p = np.array([n * out, .35, 1.]); p = p - v * (p @ v); p /= np.linalg.norm(p)
        ca = (l1 * l1 + L * L - l2 * l2) / (2 * l1 * L); ca = min(1, max(-1, ca)); sa = math.sqrt(1 - ca * ca)
        e = v * ca + p * sa; f = (v * L - e * l1) / l2
        def frame(u, m):
            u = u / np.linalg.norm(u); m = m - u * (m @ u); m /= np.linalg.norm(m)
            return np.stack([u, m, np.cross(u, m)], 1)
        n0 = np.array([0, 0, 1.])             # no repouso o joelho aponta para a frente
        A = frame(e, p) @ frame(d1, n0).T; F = frame(f, p) @ frame(d2, n0).T
        R['thigh' + side] = P.T @ A; R['shin' + side] = A.T @ F; R['foot' + side] = F.T @ E(pitch, yaw)

    def hand(self, R, side, world):
        """Orientação global da mão."""
        G, _ = fk(self.J, R)
        R['hand' + side] = G[B['fore' + side]][:3, :3].T @ world


def skirts(rig, R, a=50, b=80):
    """Saia: cada gomo acompanha a coxa que o empurra, a barra atrasa um pouco. De `a` a `b` graus de coxa, o pano de trás passa a ir por baixo dela."""
    def fwd(side):
        d = R.get('thigh' + side, np.eye(3)) @ np.array([0, -1., 0]); return math.atan2(d[2], -d[1]) if d[1] < 0 else math.pi - math.atan2(d[2], d[1])
    def out(side):
        d = R.get('thigh' + side, np.eye(3)) @ np.array([0, -1., 0]); return math.atan2(d[0], max(.2, -d[1]))
    l, r = fwd('L') / D, fwd('R') / D
    hi, lo = max(l, r), min(l, r)
    kn = lambda q: math.acos(np.clip((np.trace(R.get('shin' + q, np.eye(3))) - 1) / 2, -1, 1)) / D
    kf = kn('L') if l > r else kn('R')
    sit = ease(a, b, lo)
    R['skF'] = E(-hi * .92); R['skB'] = E(-(min(lo, 0) * .8 * (1 - sit) + sit * lo * .95))
    m = (l + r) / 2
    R['skL'] = E(-(l * (.6 + .34 * sit) + m * .3 * (1 - sit)), 0, max(0, out('L') / D) * .8); R['skR'] = E(-(r * (.6 + .34 * sit) + m * .3 * (1 - sit)), 0, min(0, out('R') / D) * .8)
    k = kf * (.55 + .35 * sit)
    R['hemF'] = E(k); R['hemB'] = E(k * sit + (1 - sit) * max(0, -lo) * -.2); R['hemL'] = E(k * (.5 + .5 * sit)); R['hemR'] = E(k * (.5 + .5 * sit))


HANG = {'armL': E(2, 0, -11), 'armR': E(2, 0, 11), 'foreL': E(-10), 'foreR': E(-10)}


def base(**k):
    R = {a: b.copy() for a, b in HANG.items()}
    R.update(k)
    return R


# ---------------------------------------------------------------- clipes: fn(rig, t em 0–1, segundos) → (R, deslocamento do quadril ou None = pés no chão)
# Marcha normal (graus): quadril, joelho e tornozelo por fase do passo, contato do calcanhar em 0
HIP = [(0, 26), (.1, 22), (.25, 9), (.4, -4), (.52, -10), (.62, -2), (.75, 20), (.87, 29)]
KNEE = [(0, 4), (.14, 18), (.27, 10), (.4, 5), (.52, 14), (.62, 38), (.72, 62), (.85, 34), (.95, 6)]
ANK = [(0, 0), (.08, 7), (.25, -5), (.45, -11), (.6, 17), (.72, 4), (.85, 0)]


def gait(rig, t, hip=1., knee=1., arm=22, lean=3, elbow=14, bounce=1.):
    R = base()
    for q, p in (('L', 0), ('R', .5)):
        u = t + p
        R['thigh' + q] = E(-per(u, HIP) * hip + 0, 0, (1 if q == 'L' else -1) * 1.); R['shin' + q] = E(per(u, KNEE) * knee); R['foot' + q] = E(per(u, ANK))
        a = per(u + .5, [(0, 1), (.25, .1), (.5, -1), (.75, .1)])
        R['arm' + q] = E(-a * arm + 3, 0, (-10 if q == 'L' else 10)); R['fore' + q] = E(-elbow - max(0, a) * arm * .7)
    y = s(t, 1, .25)
    R['hips'] = E(lean * .4, y * 5, s(t, 1, .02) * 2.2); R['spine'] = E(lean * .4, -y * 4, -s(t, 1, .02) * 2); R['chest'] = E(lean * .4, -y * 6); R['head'] = E(-lean * .8, y * 4)
    return R, None


def walk(rig, t, sec):
    return gait(rig, t)


def stroll(rig, t, sec):
    """Passeio com mãos às costas."""
    R, _ = gait(rig, t, .72, .85, 0, 1)
    rig.reach(R, 'L', (-.03, rig.hip + .02, -.17), (.6, -.1, -.6)); rig.reach(R, 'R', (.02, rig.hip - .01, -.2), (-.6, -.1, -.6))
    return R, None


RHIP = [(0, 36), (.12, 30), (.3, 4), (.4, -9), (.5, -8), (.65, 22), (.8, 50), (.92, 46)]
RKNEE = [(0, 18), (.14, 40), (.3, 20), (.4, 16), (.55, 62), (.68, 102), (.82, 72), (.94, 26)]


def run(rig, t, sec):
    R = base()
    for q, p in (('L', 0), ('R', .5)):
        u = t + p
        R['thigh' + q] = E(-per(u, RHIP)); R['shin' + q] = E(per(u, RKNEE)); R['foot' + q] = E(per(u, [(0, -6), (.2, -14), (.4, 24), (.6, 12), (.85, 0)]))
        a = per(u + .5, [(0, 1), (.25, 0), (.5, -1), (.75, 0)])
        R['arm' + q] = E(-a * 42 + 8, 0, (-6 if q == 'L' else 6)); R['fore' + q] = E(-78 - a * 16)
    y = s(t, 1, .25)
    R['hips'] = E(8, y * 7); R['spine'] = E(4, -y * 7); R['chest'] = E(5, -y * 9); R['head'] = E(-9, y * 6)
    fly = max(0, s(t, 2, .02)) * .045
    return R, (0, rig.ground(R) + fly, 0)


def idle(rig, t, sec):
    w = s(t); b = s(t, 2)
    R = base(hips=E(0, w * 2, w * 1.6), spine=E(b * .5, 0, -w * 1.2), chest=E(b * 1.2, w * 1.5, -w * .6), head=E(2 - b, s(t, 1, .13) * 14 + s(t, 2, .4) * 5, 0))
    R['thighL'] = E(-2 - w * 1.2, 4, 2 - w * 1.6); R['thighR'] = E(-2 + w * 1.2, -4, -2 - w * 1.6); R['shinL'] = E(3 + w * 2); R['shinR'] = E(3 - w * 2)
    R['armL'] = E(2 + b, 0, -11); R['armR'] = E(2 - b, 0, 11); R['foreL'] = E(-14 - b * 2); R['foreR'] = E(-14 + b * 2)
    return R, None


def talk(rig, t, sec):
    R, _ = idle(rig, t, sec)
    g = ease(0, .15, t) * (1 - ease(.7, .9, t)); a = s(t, 5) * g
    rig.reach(R, 'R', (-.2 - .06 * a, rig.hip + .2 + .1 * g + .05 * s(t, 4) * g, .12 + .16 * g + .04 * a), (-.7, -.5, -.3))
    h = ease(.4, .55, t) * (1 - ease(.8, .97, t))
    rig.reach(R, 'L', (.24, rig.hip + .02 + .24 * h + .04 * s(t, 6) * h, .06 + .2 * h), (.7, -.5, -.3))
    R['head'] = E(3 + s(t, 6) * 3, s(t) * 10, s(t, 2) * 3)
    return R, None


def wave(rig, t, sec):
    R, _ = idle(rig, t, sec)
    a = s(t, 2)
    rig.reach(R, 'R', (-.3 - .13 * a, rig.hip + 1.02, .1), (-1, -.2, -.1))
    R['chest'] = E(-3, 4, 2 * a); R['head'] = E(-10, 6, 0)
    return R, None


def panic(rig, t, sec):
    """Em pé, sem saber para onde ir: vira o corpo, leva as mãos à cabeça, estende o braço."""
    R, _ = idle(rig, t, sec)
    y = s(t) * 26 + s(t, 2, .2) * 12; k = ease(.1, .25, t) * (1 - ease(.5, .65, t))
    R['hips'] = E(4, y * .3, s(t, 3) * 2); R['spine'] = E(5, y * .3); R['chest'] = E(4 + s(t, 6) * 1.5, y * .35); R['head'] = E(-6, y * .7, s(t, 3) * 4)
    for q, m in (('L', 1), ('R', -1)):
        lo = np.array([m * .26, rig.hip + .24 + .06 * s(t, 3, m * .2), .28]); hi = np.array([m * .13, rig.hip + .73, .06])
        rig.reach(R, q, lo * (1 - k) + hi * k, (m, -.35, -.1))
    R['thighL'] = E(-10 - 6 * s(t, 3), 6, 4); R['thighR'] = E(2 + 6 * s(t, 3), -6, -4); R['shinL'] = E(16); R['shinR'] = E(12)
    return R, None


def huddle(rig, t, sec):
    """Encolhido de frio, braços cruzados."""
    R, _ = idle(rig, t, sec); q = s(t, 18) * .7
    R['spine'] = E(9 + q); R['chest'] = E(10); R['neck'] = E(10); R['head'] = E(6, s(t) * 9)
    rig.reach(R, 'L', (-.13, rig.hip + .27, .19), (1, -.6, .1)); rig.reach(R, 'R', (.13, rig.hip + .23, .23), (-1, -.6, .1))
    return R, None


def cling(rig, t, sec):
    """Agarrado à balaustrada, corpo puxado para ré."""
    k = s(t); R = base(hips=E(14 + k * 2), spine=E(6), chest=E(5, k * 5), head=E(-22, s(t, 1, .2) * 22))
    R['thighL'] = E(-34, 6, 5); R['shinL'] = E(34); R['thighR'] = E(10, -5, -4); R['shinR'] = E(18); R['footL'] = E(-10); R['footR'] = E(-20)
    y = rig.ground(R)
    for q, m in (('L', 1), ('R', -1)):
        rig.reach(R, q, (m * .24, 1.08, .43), (m, -.8, -.2), (0, y, 0))
    return R, (0, y, -.04 + .015 * k)


def slide(rig, t, sec):
    """Escorregando de costas pelo convés inclinado."""
    R = base(hips=E(-66 + s(t, 1) * 5, s(t) * 14, s(t, 1, .3) * 8), spine=E(8), chest=E(12), head=E(22, s(t, 1, .1) * 20))
    for q, m in (('L', 0), ('R', .5)):
        u = t + m; n = 1 if q == 'L' else -1
        R['thigh' + q] = E(-24 - 28 * (.5 + .5 * s(u)), 0, n * 12); R['shin' + q] = E(30 + 42 * (.5 + .5 * s(u, 1, .2)))
        R['arm' + q] = E(-50 + 46 * s(u, 1, .1), 0, n * (55 + 25 * s(u, 1, .35))); R['fore' + q] = E(-40 - 26 * s(u, 1, .4))
    return R, (0, rest(rig, R), 0)


def tread(rig, t, sec):
    """Na água com colete: tronco a prumo, água no peito, braços agitados. Origem na linha d'água."""
    R = base(hips=E(-8 + 3 * s(t), 8 * s(t), 4 * s(t, 2)), spine=E(2), chest=E(0, 8 * s(t, 1, .2)), head=E(-12, 24 * s(t, 1, .1)))
    for q, m in (('L', 0), ('R', .5)):
        u = t + m; n = 1 if q == 'L' else -1
        R['thigh' + q] = E(-30 - 18 * s(u, 2), 0, n * 9); R['shin' + q] = E(52 + 26 * s(u, 2, .25))
    y = -1.27 + .03 * s(t, 2)
    up = ease(.3, .42, t) * (1 - ease(.62, .78, t))
    rig.reach(R, 'L', (.36 + .06 * s(t, 2), rig.hip + .42 + .03 * s(t, 4), .24 + .1 * s(t, 2, .25)), (.7, -.5, -.6))
    rig.reach(R, 'R', (-.36 + .06 * s(t, 2, .5), rig.hip + .42 + .03 * s(t, 4, .3) + .5 * up, .24 + .1 * s(t, 2, .5) * (1 - up)), (-.7, -.5, -.6))
    return R, (0, y, 0)


def swim(rig, t, sec):
    """Nado de peito de cabeça fora d'água."""
    a = per(t, [(0, 0), (.3, 1), (.55, .85), (.85, 0)]); k = per(t, [(0, 0), (.35, 1), (.6, .2), (.8, 0)])
    R = base(hips=E(62 - 6 * a), spine=E(-10), chest=E(-14), neck=E(-18), head=E(-24, 8 * s(t)))
    for q, n in (('L', 1), ('R', -1)):
        R['thigh' + q] = E(-6 - 44 * k, 0, n * (6 + 22 * k)); R['shin' + q] = E(8 + 84 * k); R['foot' + q] = E(30 - 40 * k)
        R['arm' + q] = E(-150 + 74 * a, 0, n * (8 + 62 * a)); R['fore' + q] = E(-12 - 40 * a)
    return R, (0, -.24 - rig.hip + .05 * a, 0)


def drift(rig, t, sec):
    """Imóvel, sustentado pelo colete, cabeça pendida."""
    R = base(hips=E(-16 + 2 * s(t), 0, 2 * s(t, 1, .3)), spine=E(6), chest=E(6), neck=E(14), head=E(20, 10, 9))
    for q, n in (('L', 1), ('R', -1)):
        R['thigh' + q] = E(-20, 0, n * 7); R['shin' + q] = E(26 + 2 * s(t)); R['arm' + q] = E(-24, 0, n * (34 + 3 * s(t))); R['fore' + q] = E(-22)
    return R, (0, -1.33 + .025 * s(t), 0)


SEAT = .44


def seated(rig, t, lean=4, spread=6):
    R = base(hips=E(lean), spine=E(lean * .5), chest=E(2 + s(t, 2)), head=E(-lean + 2, s(t) * 16, 0))
    for q, n in (('L', 1), ('R', -1)):
        R['thigh' + q] = E(-86 - lean, n * spread, 0); R['shin' + q] = E(84); R['foot' + q] = E(2)
    return R, (0, SEAT + .1 - rig.hip, 0)


def sit(rig, t, sec):
    R, o = seated(rig, t)
    for q, m in (('L', 1), ('R', -1)):
        rig.reach(R, q, (m * .11, SEAT + .19, .3), (m, -.6, -.4), (0, o[1], 0))
    return R, o


def sitcold(rig, t, sec):
    """No bote: curvado, braços junto ao corpo, tremendo."""
    R, o = seated(rig, t, 16, 2); q = s(t, 20) * .8
    R['chest'] = E(12 + q); R['neck'] = E(12); R['head'] = E(-2 + 4 * s(t), 22 * s(t, 1, .2))
    rig.reach(R, 'L', (-.1, SEAT + .4, .3), (1, -.8, 0), (0, o[1], 0)); rig.reach(R, 'R', (.1, SEAT + .36, .34), (-1, -.8, 0), (0, o[1], 0))
    return R, o


def oar(t):
    """Remada: pega (0), puxada na água até .42, desarme, volta até 1. Devolve (avanço do punho 1 = à frente, altura)."""
    a = 1 - ease(.02, .42, t) + ease(.5, .98, t)
    h = per(t, [(0, .02), (.06, .09), (.22, .1), (.4, .08), (.48, -.02), (.7, -.05), (.92, -.05)])
    return a, h


def row(rig, t, sec):
    """Remador de costas para a proa: tronco e braços na puxada, pernas firmes no travessão. Punho do remo em z = .16 a .62."""
    a, h = oar(t)
    R, o = seated(rig, 0, 0, 8)
    lean = 30 * a - 14 * (1 - a)
    R['hips'] = E(lean * .55); R['spine'] = E(lean * .25); R['chest'] = E(lean * .3); R['neck'] = E(-lean * .3); R['head'] = E(-lean * .4, 5)
    for q, n in (('L', 1), ('R', -1)):
        G = R['hips']; R['thigh' + q] = G.T @ E(-80, n * 8); R['shin' + q] = E(58); R['foot' + q] = E(-6)
        rig.reach(R, q, (n * .15, SEAT + .48 + h, .16 + .46 * a), (n * .6, -.7, -.5), (0, o[1], 0))
    return R, o


def steer(rig, t, sec):
    """Timoneiro em pé à popa, mão na cana do leme."""
    R, _ = idle(rig, t, sec); R['spine'] = E(6); R['head'] = E(-4, 24 * s(t, 1, .1))
    y = rig.ground(R)
    rig.reach(R, 'R', (-.16 + .05 * s(t), .92, -.26), (-1, -.2, -.6), (0, y, 0))
    return R, (0, y, 0)


def haul(rig, t, sec):
    """Puxando a talha: mãos se alternam no cabo, peso atrás."""
    k = s(t); R = base(hips=E(-10 + 5 * k), spine=E(4 + 8 * k), chest=E(4, 14 * k), head=E(-14, -10 * k)); hip = (0, -.07 + .015 * k, -.05 + .05 * k)
    rig.plant(R, 'L', (.13, .075, .3), hip); rig.plant(R, 'R', (-.15, .085, -.34), hip, 12, -18)
    for q, n, p in (('L', 1, 0), ('R', -1, .5)):
        u = (t + p) % 1; a = 1 - ease(0, .6, u) + ease(.62, 1, u)
        rig.reach(R, q, (n * .06, 1.02 + .42 * a, .3 + .2 * a), (n, -.6, -.3), hip)
    return R, hip


def violin(rig, t, sec):
    R, _ = idle(rig, t, sec); b = s(t, 3) * .5 + s(t, 1) * .5
    R['spine'] = E(2, 3 * s(t)); R['chest'] = E(2, 6); R['head'] = E(8, 28, 14)
    rig.reach(R, 'L', (.24, rig.hip + .5, .42), (.4, -1, .1)); rig.reach(R, 'R', (-.16 - .11 * b, rig.hip + .5 - .06 * b, .3 + .05 * b), (-1, -.1, 0))
    return R, None


def shovel(rig, t, sec):
    """Foguista: enche a pá embaixo, gira e lança o carvão na fornalha."""
    k = per(t, [(0, 0), (.2, 1), (.32, 1), (.55, -.6), (.65, -.9), (.8, -.2)]); d = max(0, k)
    R = base(hips=E(8 + 24 * d, 24 * k), spine=E(6 + 12 * d, 14 * k), chest=E(4 + 6 * d, 12 * k), head=E(-8, -8 * k))
    R['thighL'] = E(-26 - 28 * d, 10, 6); R['shinL'] = E(30 + 30 * d); R['thighR'] = E(-6 - 22 * d, -14, -6); R['shinR'] = E(26 + 26 * d)
    y = rig.ground(R); c, q = math.cos(k * .9), math.sin(k * .9)
    for sd, x, z, h in (('L', .16, .52, .0), ('R', -.16, .2, .2)):
        rig.reach(R, sd, (x * c + z * q, .78 + h - .32 * d + .16 * max(0, -k), z * c - x * q), (1 if sd == 'L' else -1, -.3, -.6), (0, y, 0))
    return R, (0, y, 0)


def dine(rig, t, sec):
    R, o = seated(rig, t, 6); k = ease(.2, .36, t) * (1 - ease(.46, .64, t))
    rig.reach(R, 'L', (.17, SEAT + .33, .36), (1, -.5, -.3), (0, o[1], 0))
    rig.reach(R, 'R', (-.16 * (1 - k) - .03 * k, SEAT + .34 + .3 * k, .38 - .16 * k), (-1, -.5, -.2), (0, o[1], 0))
    return R, o


def lookout(rig, t, sec):
    """Debruçado na amurada, olhando o mar."""
    R, _ = idle(rig, t, sec); R['hips'] = E(10); R['spine'] = E(10); R['head'] = E(-10, 26 * s(t) + 6 * s(t, 3))
    R['thighL'] = E(-12, 4, 2); R['thighR'] = E(-10, -4, -2); R['shinL'] = E(3); R['shinR'] = E(6)
    y = rig.ground(R)
    rig.reach(R, 'L', (.22, 1.09, .36), (1, -.6, -.2), (0, y, 0)); rig.reach(R, 'R', (-.22, 1.09, .36), (-1, -.6, -.2), (0, y, 0))
    return R, (0, y, 0)


# ---------------------------------------------------------------- navio inclinando: equilíbrio, queda e agarrar-se
PAD = {'hips': .13, 'chest': .13, 'head': .1, 'handL': .05, 'handR': .05, 'foreL': .04, 'foreR': .04, 'shinL': .06, 'shinR': .06, 'footL': .07, 'footR': .07, 'armL': .07, 'armR': .07}


def rest(rig, R):
    """Altura do quadril para o ponto mais baixo do corpo (joelhos, mãos, costas) tocar o chão."""
    G, _ = fk(rig.J, R)
    return -min(G[B[b]][1, 3] - r for b, r in PAD.items())


def mix(a, b, k):
    """Mistura duas poses pela média das matrizes, reortogonalizada."""
    o = {}
    for n in set(a) | set(b):
        m = a.get(n, np.eye(3)) * (1 - k) + b.get(n, np.eye(3)) * k
        u, _, v = np.linalg.svd(m); o[n] = u @ v
    return o


def stagger(rig, t, sec):
    """Busca de equilíbrio: pernas abertas, joelhos cedendo, braços contrabalançando."""
    a, b = s(t), s(t, 2, .2)
    R = base(hips=E(10 + 4 * b, 8 * a, 5 * a), spine=E(5, 0, -4 * a), chest=E(4, -6 * a, -5 * a), head=E(-10, 8 * a, 2 * a))
    for q, n in (('L', 1), ('R', -1)):
        R['thigh' + q] = E(-22 - 8 * b * n, 0, n * (13 + 3 * a * n)); R['shin' + q] = E(34 + 10 * b * n); R['foot' + q] = E(-8)
        R['arm' + q] = E(-24 + 16 * s(t, 2, .1 * n), 0, n * (52 + 24 * a * n)); R['fore' + q] = E(-38 + 14 * s(t, 2, .3 * n))
    return R, None


def climb(rig, t, sec):
    """Subindo o convés: tronco à frente, passos curtos, mãos procurando apoio."""
    R, _ = gait(rig, t, .8, 1.25, 0, 0)
    for q, p in (('L', 0), ('R', .5)):
        R['thigh' + q] = R['thigh' + q] @ E(-30); R['foot' + q] = E(-14)
        R['arm' + q] = E(-46 - 26 * s(t, 1, p + .25), 0, (14 if q == 'L' else -14)); R['fore' + q] = E(-36 - 14 * s(t, 1, p))
    R['hips'] = E(30, s(t, 1, .25) * 6, s(t) * 3); R['spine'] = E(9); R['chest'] = E(5, -s(t, 1, .25) * 7); R['head'] = E(-34, 5 * s(t))
    return R, None


def crawl(rig, t, sec):
    """De quatro, morro acima."""
    R = base(hips=E(74, 0, 4 * s(t)), spine=E(-2, 0, 3 * s(t)), chest=E(2), neck=E(-14), head=E(-34, 10 * s(t, 1, .2)))
    for q, p, n in (('L', 0, 1), ('R', .5, -1)):
        u = t + p; w = s(u); up = max(0, s(u, 1, .25))
        R['thigh' + q] = E(-78 - 22 * w, 0, n * 5); R['shin' + q] = E(92 + 24 * w - 6 * up); R['foot' + q] = E(34)
        w = s(u, 1, .5); up = max(0, s(u, 1, .75))
        R['arm' + q] = E(-84 - 24 * w, 0, n * 8); R['fore' + q] = E(-14 - 30 * up); R['hand' + q] = E(-50)
    return R, (0, rest(rig, R), 0)


def kneel(rig):
    R = base(hips=E(66), spine=E(4), chest=E(6), neck=E(-10), head=E(-14))
    for q, n in (('L', 1), ('R', -1)):
        R['thigh' + q] = E(-74, 0, n * 7); R['shin' + q] = E(100); R['foot' + q] = E(34); R['arm' + q] = E(-80, 0, n * 10); R['fore' + q] = E(-16); R['hand' + q] = E(-50)
    return R


def stumble(rig, t, sec):
    """Tropeço (uma vez): o pé falha, os braços giram, o corpo vai de mãos e joelhos ao chão."""
    A, _ = stagger(rig, .15 + t * .6, sec)
    F = base(hips=E(48, 10, 8), spine=E(10), chest=E(6), head=E(-30))
    F['thighL'] = E(-64, 0, 8); F['shinL'] = E(84); F['thighR'] = E(8, 0, -6); F['shinR'] = E(44)
    for q, n in (('L', 1), ('R', -1)):
        F['arm' + q] = E(-96, 0, n * 22); F['fore' + q] = E(-30)
    K = kneel(rig)
    a, b = ease(.08, .45, t), ease(.42, .74, t)
    R = mix(mix(A, F, a), K, b)
    y = rest(rig, R)
    return R, (0, y - .035 * math.sin(math.pi * ease(.68, .95, t)), 0)


def getup(rig, t, sec):
    """De joelhos a em pé (uma vez), uma perna de cada vez."""
    K = kneel(rig)
    H1 = base(hips=E(34), spine=E(8), chest=E(4), head=E(-14)); H1['thighL'] = E(-98, 0, 6); H1['shinL'] = E(74); H1['thighR'] = E(-34, 0, -6); H1['shinR'] = E(104); H1['footR'] = E(30)
    H1['armL'] = E(-56, 0, 6); H1['foreL'] = E(-50); H1['armR'] = E(-40, 0, -24); H1['foreR'] = E(-24)
    I, _ = idle(rig, 0, 0)
    R = mix(mix(K, H1, ease(0, .42, t)), I, ease(.4, .96, t))
    return R, (0, rest(rig, R), 0)


def topple(rig, t, sec):
    """Queda de costas (uma vez): os pés fogem, senta e bate com as costas."""
    A, _ = stagger(rig, .6 + t * .5, sec)
    M = base(hips=E(-28, 6, 6), spine=E(16), chest=E(14), neck=E(10), head=E(14)); S, _ = slide(rig, 0, 1)
    for q, n in (('L', 1), ('R', -1)):
        M['thigh' + q] = E(-74 + 12 * n, 0, n * 10); M['shin' + q] = E(42); M['arm' + q] = E(34, 0, n * 46); M['fore' + q] = E(-34)
    R = mix(mix(A, M, ease(.05, .42, t)), S, ease(.45, .85, t))
    return R, (0, rest(rig, R), 0)


def prone(rig, t, sec):
    """Escorregando de bruços, pés para baixo, unhas no piso."""
    R = base(hips=E(83, 0, 6 * s(t)), spine=E(-6, 0, 4 * s(t)), chest=E(-8), neck=E(-16), head=E(-26, 16 * s(t, 1, .2)))
    for q, p, n in (('L', 0, 1), ('R', .5, -1)):
        u = t + p
        R['thigh' + q] = E(4 - 16 * max(0, s(u)), 0, n * (9 + 6 * s(u))); R['shin' + q] = E(12 + 30 * max(0, s(u))); R['foot' + q] = E(40)
        R['arm' + q] = E(-150 + 24 * s(u), 0, n * (16 + 10 * s(u, 1, .2))); R['fore' + q] = E(-34 - 30 * s(u, 1, .3))
    return R, (0, rest(rig, R), 0)


def hanging(rig, t, one):
    k = s(t); w = 15 if one else 5
    R = base(hips=E(3 * s(t, 2), 14 * k if one else 5 * k, w * .5 * k + (7 if one else 0)), spine=E(-3), chest=E(-3), neck=E(-4), head=E(-20 if not one else 8, 24 * s(t, 1, .2)))
    for q, p, n in (('L', 0, 1), ('R', .5, -1)):
        u = t + p
        R['thigh' + q] = E(-14 - 22 * max(-.4, s(u, 2 if one else 1)), 0, n * 5); R['shin' + q] = E(24 + 30 * max(-.4, s(u, 2 if one else 1, .15))); R['foot' + q] = E(26)
        R['arm' + q] = E(-172, 0, n * 5); R['fore' + q] = E(-9)
    if one:
        R['armL'] = E(-60 + 60 * k, 0, 62 + 20 * s(t, 2)); R['foreL'] = E(-34)
    G, _ = fk(rig.J, R)
    return R, tuple(-G[B['handR']][:3, 3] * [0, 1, 1])


def hang(rig, t, sec):
    """Pendurado pelas duas mãos. Origem nas mãos."""
    return hanging(rig, t, False)


def slip(rig, t, sec):
    """Uma mão já soltou. Origem na mão que segura."""
    return hanging(rig, t, True)


def sprawl(rig, t, sec):
    """Caído contra um obstáculo, tentando se mexer."""
    k = s(t); R = base(hips=E(-78, 8, 22 + 2 * k), spine=E(10, 6), chest=E(8 + 2 * k), neck=E(8), head=E(10 + 6 * k, 30, 4))
    R['thighL'] = E(-58 - 8 * k, 0, 6); R['shinL'] = E(84); R['thighR'] = E(-16, 0, -10); R['shinR'] = E(34 + 8 * k); R['armL'] = E(-34 - 14 * max(0, k), 0, 26); R['foreL'] = E(-74); R['armR'] = E(8, 0, -64); R['foreR'] = E(-30)
    return R, (0, rest(rig, R), 0)


def leap(rig, t, sec):
    """Salto da amurada, em pé, um braço prendendo o colete."""
    R = base(hips=E(-6 + 4 * s(t), 8 * s(t)), spine=E(2), chest=E(2), head=E(8, 6 * s(t)))
    for q, n in (('L', 1), ('R', -1)):
        R['thigh' + q] = E(-14 - 8 * s(t, 2, .5 * n), 0, n * 4); R['shin' + q] = E(24 + 8 * s(t, 2)); R['foot' + q] = E(24)
    rig.reach(R, 'L', (-.08, rig.hip + .34, .22), (1, -.6, 0)); R['armR'] = E(-110 + 26 * s(t, 2), 0, -46); R['foreR'] = E(-34)
    return R, (0, 0, 0)


# ---------------------------------------------------------------- embarque: o passo por cima da borda do bote e quem ajuda
# Cena padrão, no referencial de quem embarca (origem nos pés, +z para o bote, +x à esquerda): beira do convés em z = .30,
# borda do bote em z = .685 e y = .42, banco lateral em z = .75 a 1.05 e y = .20. Marinheiro no bote em IN, ajudante no convés em OUT.
BENCHH, LAND = .20, .95
IN, OUT = np.array([.60, BENCHH, 1.42]), np.array([-.62, 0, .02])


def track(t, pts):
    """Curva por pontos (t, x, y, z) com chegada e saída suaves em cada um."""
    if t <= pts[0][0]:
        return np.array(pts[0][1:], float)
    for a, b in zip(pts, pts[1:]):
        if t <= b[0]:
            k = ease(a[0], b[0], t)
            return np.array(a[1:]) * (1 - k) + np.array(b[1:]) * k
    return np.array(pts[-1][1:], float)


def board_root(t):
    """Percurso da raiz: parada no convés, passa a borda e termina sobre o banco."""
    return np.array([0, BENCHH * ease(.36, .62, t), LAND * ease(.34, .9, t)])


# mãos dadas: a esquerda com o marinheiro do bote, a direita amparada pelo ajudante do convés
HANDIN = [(0, .3, .82, .1), (.13, .22, 1.12, .52), (.34, .22, 1.16, .62), (.62, .25, 1.3, .98), (.84, .27, 1.16, 1.2), (1, .3, .9, 1.3)]
HANDOUT = [(0, -.3, .84, .06), (.14, -.3, 1.08, .16), (.36, -.29, 1.12, .26), (.6, -.28, 1.26, .56), (.74, -.3, 1.2, .72), (1, -.26, .8, 1.16)]


def stooped(R, k):
    """Tronco curvado de quem procura equilíbrio dentro do bote."""
    R['hips'] = E(20 * k); R['spine'] = E(9 * k); R['chest'] = E(8 * k); R['neck'] = E(-6 * k); R['head'] = E(8 - 16 * k)


def embark(rig, t, sec):
    """Entrar no bote (uma vez): olha o vão, dá as mãos, passa a perna direita por cima da borda, transfere o peso, traz a outra perna."""
    r = board_root(t); R = base()
    up = ease(.1, .3, t); go = ease(.34, .62, t); end = ease(.86, 1, t)
    stooped(R, .35 * up * (1 - go) + .75 * go * (1 - end) + end)
    R['head'] = E(16 * up * (1 - end) - 6 * end, 6 * s(t, 1.5)); R['hips'] = R['hips'] @ rot('y', (8 * up * (1 - go) - 6 * go * (1 - end)) * D)
    # o quadril sobe com o joelho fletido e avança sobre o pé que já pisou no bote
    hip = track(t, [(0, 0, -.015, 0), (.12, .05, -.03, -.03), (.34, .06, -.035, .06), (.5, .0, .1, .42), (.64, -.07, .12, .78), (.8, -.05, .1, .92), (1, 0, BENCHH - .13, LAND)])
    fr = track(t, [(0, -.11, .075, -.02), (.13, -.11, .075, -.02), (.24, -.13, .5, .22), (.31, -.13, .62, .6), (.42, -.12, BENCHH + .075, .86), (1, -.12, BENCHH + .075, .86)])
    fl = track(t, [(0, .11, .075, -.02), (.54, .11, .075, -.02), (.62, .11, .3, .02), (.72, .13, .66, .5), (.78, .12, .6, .82), (.88, .13, BENCHH + .075, 1.02), (1, .13, BENCHH + .075, 1.02)])
    heel = ease(.42, .55, t) * (1 - ease(.6, .7, t))
    o = hip - r
    rig.plant(R, 'R', fr - r, o, 22 * ease(.13, .2, t) * (1 - ease(.3, .42, t)))
    rig.plant(R, 'L', fl + [0, .06 * heel, .02 * heel] - r, o, 34 * heel + 26 * ease(.6, .66, t) * (1 - ease(.76, .88, t)))
    rig.reach(R, 'L', track(t, HANDIN) - r, (.8, -.6, -.2), o); rig.reach(R, 'R', track(t, HANDOUT) - r, (-.8, -.6, -.3), o)
    return R, tuple(o)


def stoop(rig, t, sec):
    """Andar curvado sobre os bancos: passos curtos, joelhos fletidos, mãos baixas procurando apoio."""
    R, _ = gait(rig, t, .62, .8, 0, 0)
    for q, n, p in (('L', 1, 0), ('R', -1, .5)):
        R['thigh' + q] = R['thigh' + q] @ E(-34, 0, n * 3); R['shin' + q] = R['shin' + q] @ E(34); R['foot' + q] = E(-16)
        R['arm' + q] = E(-34 - 14 * s(t, 1, p + .2), 0, n * (26 + 6 * s(t, 1, p))); R['fore' + q] = E(-26)
    a, b = s(t, 1, .25), s(t)
    stooped(R, 1); R['hips'] = E(20, a * 5, b * 3); R['chest'] = E(8, -a * 6, -b * 3); R['head'] = E(-6, 10 * s(t, 1, .1))
    return R, None


def sitdown(rig, t, sec):
    """Do passo curvado ao banco (uma vez). A raiz desce 0,44 m do banco até o piso do assento; o quadril recua e pousa."""
    A, _ = stoop(rig, 0, 0); a = rig.ground(A); S, o = seated(rig, 0, 16, 2)
    S['chest'] = E(12); S['neck'] = E(12); S['head'] = E(-2)
    rig.reach(S, 'L', (-.1, SEAT + .4, .3), (1, -.8, 0), (0, o[1], 0)); rig.reach(S, 'R', (.1, SEAT + .36, .34), (-1, -.8, 0), (0, o[1], 0))
    M = base(hips=E(34), spine=E(12), chest=E(8), neck=E(-6), head=E(-8))                                    # agachado, mãos apoiadas no banco
    for q, n in (('L', 1), ('R', -1)):
        M['thigh' + q] = E(-112, 0, n * 9); M['shin' + q] = E(104); M['foot' + q] = E(-14); M['arm' + q] = E(16, 0, n * 30); M['fore' + q] = E(-20)
    k1, k2 = ease(0, .5, t), ease(.42, .92, t)
    return mix(mix(A, M, k1), S, k2), (0, a * (1 - k1) + (SEAT + .24 - rig.hip) * k1 * (1 - k2) + o[1] * k1 * k2, 0)


def braced(R, lean, wide=11, bend=20):
    """Pés afastados e firmes, joelhos fletidos."""
    R['hips'] = E(lean); R['spine'] = E(lean * .5); R['chest'] = E(lean * .4); R['head'] = E(-lean * .8)
    for q, n in (('L', 1), ('R', -1)):
        R['thigh' + q] = E(-lean - bend * (.7 if n > 0 else .3), n * 8, n * wide); R['shin' + q] = E(bend * 1.6 if n > 0 else bend * .9); R['foot' + q] = E(-bend * .6)


def local(p, at, yaw):
    """Ponto da cena padrão → referencial de quem está em `at` olhando para `yaw`."""
    return rot('y', -yaw) @ (np.asarray(p, float) - at)


def receive(rig, t, sec):
    """Marinheiro no bote: estende as mãos, segura a de quem vem, puxa para dentro recuando o peso e solta. No compasso de `embark`."""
    k = ease(.04, .16, t) * (1 - ease(.82, .98, t)); pull = ease(.4, .66, t) * (1 - ease(.84, 1, t)); yaw = -152 * D
    R = base(); braced(R, 15 + 9 * k - 17 * pull, 12, 24); y = rig.ground(R); hip = (0, y, .05 * k - .1 * pull)
    h = local(track(t, HANDIN), IN, yaw)
    for q, n, off in (('R', -1, (0, 0, 0)), ('L', 1, (.1, .02, .05))):
        r = np.array([n * .22, 1.0, .34]); rig.reach(R, q, r * (1 - k) + (h + off) * k, (n, -.7, -.3), hip)
    R['head'] = E(-6 + 8 * k, 6 * s(t))
    return R, hip


def assist(rig, t, sec):
    """Ajudante na beira do convés: ampara o braço de quem embarca e acompanha até a pessoa passar a borda. No compasso de `embark`."""
    k = ease(.04, .16, t) * (1 - ease(.68, .86, t)); yaw = 62 * D; w = ease(.36, .66, t) * (1 - ease(.74, .98, t))
    R = base(); braced(R, 4 + 6 * k + 8 * w, 9, 14); R['chest'] = E(3 + 4 * w, -22 * w); y = rig.ground(R); hip = (0, y, .06 * w)
    h = local(track(t, HANDOUT), OUT, yaw)
    for q, n, off in (('L', 1, (.02, -.07, .02)), ('R', -1, (-.03, .02, -.14))):
        r = np.array([n * .24, .96, .22]); rig.reach(R, q, r * (1 - k) + (h + off) * k, (n, -.7, -.4), hip)
    R['head'] = E(8 * k, -14 * w)
    return R, hip


def lift_root(t):
    """Percurso da criança içada: do convés, por cima da borda, até ser posta de pé no banco."""
    return track(t, [(0, 0, 0, 0), (.16, 0, 0, 0), (.4, -.04, .62, .14), (.62, 0, .68, .62), (.8, .06, .5, .95), (.93, .04, BENCHH, .95), (1, .04, BENCHH, .95)])


def lift(rig, t, sec):
    """Ajudante iça a criança pelas axilas, gira para fora e a entrega ao marinheiro do bote."""
    yaw = 62 * D; w = ease(.3, .62, t) * (1 - ease(.8, 1, t)); d = 1 - ease(.16, .38, t); k = ease(.03, .13, t) * (1 - ease(.78, .92, t))
    R = base(); braced(R, 12 + 20 * d * k + 6 * w, 12, 20 + 22 * d * k); R['chest'] = E(4 + 6 * w, -40 * w); y = rig.ground(R); hip = (0, y, .02 + .1 * w)
    for q, n in (('L', 1), ('R', -1)):
        h = local(lift_root(t) + [0, .76, n * -.13], OUT, yaw); r = np.array([n * .22, .95, .22]); rig.reach(R, q, r * (1 - k) + h * k, (n, -.8, -.4), hip)
    R['head'] = E(14 * d * k, -18 * w)
    return R, hip


def lifted(rig, t, sec):
    """Criança segura pelas axilas: braços abertos sobre as mãos de quem a carrega, pernas soltas."""
    k = ease(.18, .34, t) * (1 - ease(.86, .97, t)); R, _ = idle(rig, 0, 0)
    for q, n, p in (('L', 1, 0), ('R', -1, .4)):
        R['arm' + q] = E(-14 - 10 * k, 0, n * (12 + 46 * k)); R['fore' + q] = E(-14 - 34 * k)
        R['thigh' + q] = E(-3 - (26 + 10 * s(t, 2, p)) * k, 0, n * 4); R['shin' + q] = E(4 + (34 + 14 * s(t, 2, p + .2)) * k); R['foot' + q] = E(18 * k)
    R['hips'] = E(2 + 6 * k * s(t, 1.5)); R['head'] = E(4 - 10 * k, 12 * s(t))
    return R, (0, rig.ground(R) * (1 - k), 0)


def led(rig, t, sec):
    """Criança levada pela mão esquerda."""
    R, _ = gait(rig, t, .92, 1.05, 16); rig.reach(R, 'L', (.36, rig.hip + .27 + .01 * s(t, 2), .07), (.3, -.8, -.4)); R['head'] = E(-6, 12)
    return R, None


def ledstand(rig, t, sec):
    """Criança parada, de mão dada, olhando em volta."""
    R, _ = idle(rig, t, sec); rig.reach(R, 'L', (.36, rig.hip + .27, .05 + .015 * s(t)), (.3, -.8, -.4)); R['head'] = E(-8 + 4 * s(t, 1, .2), 12 + 26 * s(t))
    return R, None


def point(rig, t, sec):
    """Oficial: aponta o bote e chama o próximo."""
    R, _ = idle(rig, t, sec); a = ease(.04, .16, t) * (1 - ease(.42, .54, t)); b = ease(.5, .6, t) * (1 - ease(.86, .97, t))
    rig.reach(R, 'R', np.array([-.26, rig.hip - .1, .06]) * (1 - a) + np.array([-.32, rig.hip + .5, .5]) * a, (-.6, -.7, -.3))
    rig.reach(R, 'L', np.array([.26, rig.hip - .1, .06]) * (1 - b) + np.array([.3 - .16 * s(t, 5) * b, rig.hip + .42, .36 - .1 * b * s(t, 5)]) * b, (.6, -.7, -.3))
    R['head'] = E(-4, -24 * a + 20 * b); R['chest'] = E(2, -10 * a + 10 * b)
    return R, None


def crank(rig, t, sec):
    """Na manivela do turco: as duas mãos descrevem o círculo, o tronco acompanha."""
    c, q = math.cos(TAU * t), math.sin(TAU * t)
    R = base(hips=E(22 - 6 * c), spine=E(8 - 3 * c), chest=E(6, 7 * q), head=E(-10))
    R['thighL'] = E(-40, 6, 5); R['shinL'] = E(40); R['thighR'] = E(-6, -8, -6); R['shinR'] = E(26); R['footL'] = E(-4); R['footR'] = E(-18)
    y = rig.ground(R)
    for sd, n in (('L', 1), ('R', -1)):
        rig.reach(R, sd, (n * .08 + .2 * q, .72 + .24 * c, .44), (n, -.5, -.4), (0, y, 0))
    return R, (0, y, 0)


# ---------------------------------------------------------------- no ar: o tronco fica neutro e quem gira é a raiz (falls.js); os membros arrastam no vento contrário à queda
def limbs(R, t, L):
    """L = {membro: ((x, y, z), (ax, ay, az), freq, fase)}: pose com luta lenta e desencontrada em cada membro."""
    for n, (a, b, f, p) in L.items():
        w = s(t, f, p); R[n] = E(*[u + v * w for u, v in zip(a, b)])


def airstand(rig, t, sec):
    """De pé no ar: braços sobem e procuram apoio, pernas buscam o chão."""
    R = base(hips=E(6 + 4 * s(t), 6 * s(t, 1, .3), 4 * s(t, 1, .1)), spine=E(6), chest=E(4, 8 * s(t, 1, .2), 5 * s(t, 1, .6)), neck=E(6), head=E(16, 10 * s(t, 1, .4)))
    limbs(R, t, {'armL': ((-40, 0, 104), (34, 0, 20), 1, .0), 'armR': ((-24, 0, -118), (38, 0, 16), 1, .38), 'foreL': ((-38, 0, 0), (26, 0, 0), 1, .2), 'foreR': ((-30, 0, 0), (22, 0, 0), 2, .1),
                 'thighL': ((-34, 0, 9), (22, 0, 3), 1, .1), 'thighR': ((-12, 0, -8), (22, 0, 3), 1, .55), 'shinL': ((50, 0, 0), (24, 0, 0), 1, .3), 'shinR': ((34, 0, 0), (22, 0, 0), 1, .8), 'footL': ((20, 0, 0), (8, 0, 0), 1, 0), 'footR': ((26, 0, 0), (8, 0, 0), 1, .4)})
    return R, (0, 0, 0)


def airback(rig, t, sec):
    """De costas para a água: braços e pernas ficam para cima, queixo no peito."""
    R = base(hips=E(4, 5 * s(t)), spine=E(12), chest=E(12, 9 * s(t, 1, .2)), neck=E(14), head=E(18, 12 * s(t, 1, .5)))
    limbs(R, t, {'armL': ((-96, 0, 30), (24, 0, 14), 1, .0), 'armR': ((-78, 0, -44), (28, 0, 14), 1, .45), 'foreL': ((-24, 0, 0), (18, 0, 0), 2, .2), 'foreR': ((-40, 0, 0), (24, 0, 0), 1, .7),
                 'thighL': ((-66, 0, 11), (18, 0, 4), 1, .2), 'thighR': ((-44, 0, -13), (20, 0, 4), 1, .7), 'shinL': ((44, 0, 0), (22, 0, 0), 1, .4), 'shinR': ((58, 0, 0), (22, 0, 0), 1, .95), 'footL': ((14, 0, 0), (0, 0, 0), 1, 0), 'footR': ((10, 0, 0), (0, 0, 0), 1, 0)})
    return R, (0, 0, 0)


def airbelly(rig, t, sec):
    """De bruços: costas arqueadas, braços abertos à frente, pernas para trás."""
    R = base(hips=E(-4, 6 * s(t)), spine=E(-8), chest=E(-10, 7 * s(t, 1, .3)), neck=E(-12), head=E(-22, 14 * s(t, 1, .1)))
    limbs(R, t, {'armL': ((-104, 0, 58), (26, 0, 16), 1, .1), 'armR': ((-58, 0, -80), (30, 0, 14), 1, .6), 'foreL': ((-44, 0, 0), (20, 0, 0), 1, .3), 'foreR': ((-56, 0, 0), (22, 0, 0), 2, .1),
                 'thighL': ((10, 0, 12), (16, 0, 5), 1, .0), 'thighR': ((-16, 0, -14), (18, 0, 5), 1, .5), 'shinL': ((40, 0, 0), (20, 0, 0), 1, .2), 'shinR': ((62, 0, 0), (20, 0, 0), 1, .65), 'footL': ((30, 0, 0), (0, 0, 0), 1, 0), 'footR': ((30, 0, 0), (0, 0, 0), 1, 0)})
    return R, (0, 0, 0)


def airside(rig, t, sec):
    """De lado: um braço estendido para onde havia apoio, o outro junto ao rosto, pernas em tesoura."""
    R = base(hips=E(8, 0, -6 + 5 * s(t)), spine=E(8, 0, -8), chest=E(6, -10, -8 + 4 * s(t, 1, .2)), neck=E(4), head=E(10, 16, 10))
    limbs(R, t, {'armL': ((-30, 0, 132), (20, 0, 18), 1, .0), 'armR': ((-72, 0, -16), (22, 0, 10), 1, .5), 'foreL': ((-18, 0, 0), (14, 0, 0), 1, .3), 'foreR': ((-92, 0, 0), (18, 0, 0), 1, .2),
                 'thighL': ((-58, 0, 10), (18, 0, 4), 1, .2), 'thighR': ((8, 0, -10), (18, 0, 4), 1, .65), 'shinL': ((66, 0, 0), (18, 0, 0), 1, .5), 'shinR': ((32, 0, 0), (22, 0, 0), 1, .1), 'footR': ((26, 0, 0), (0, 0, 0), 1, 0)})
    return R, (0, 0, 0)


def airball(rig, t, sec):
    """Encolhido: joelhos no peito, antebraços diante do rosto."""
    q = s(t); R = base(hips=E(10, 4 * q), spine=E(22 + 3 * q), chest=E(20), neck=E(16), head=E(20, 5 * q))
    limbs(R, t, {'armL': ((-66, 0, 16), (8, 0, 5), 1, .1), 'armR': ((-58, 0, -20), (9, 0, 5), 1, .5), 'foreL': ((-108, 0, 0), (9, 0, 0), 1, .3), 'foreR': ((-100, 0, 0), (10, 0, 0), 1, .7),
                 'thighL': ((-104, 0, 8), (9, 0, 3), 1, .0), 'thighR': ((-90, 0, -8), (10, 0, 3), 1, .4), 'shinL': ((112, 0, 0), (9, 0, 0), 1, .2), 'shinR': ((98, 0, 0), (12, 0, 0), 1, .6), 'footL': ((16, 0, 0), (0, 0, 0), 1, 0), 'footR': ((16, 0, 0), (0, 0, 0), 1, 0)})
    return R, (0, 0, 0)


# ---------------------------------------------------------------- no convés íngreme
def brace(rig, t, sec):
    """Sentado no convés inclinado, pés travados ladeira abaixo, mãos espalmadas atrás."""
    k = s(t); hip = (0, .13 - rig.hip, 0); R = base(hips=E(-14 + 2 * k, 6, 3), spine=E(14), chest=E(12 + 2 * s(t, 2), 6 * k), neck=E(4), head=E(-2, 26 * s(t, 1, .2)))
    rig.plant(R, 'L', (.2, .08, .46 + .01 * k), hip, 6); rig.plant(R, 'R', (-.15, .08, .7 - .02 * k), hip, 10)
    rig.reach(R, 'L', (.34, .05, -.24), (.8, .2, -1), hip); rig.reach(R, 'R', (-.4, .05, -.16 - .02 * k), (-.8, .2, -1), hip)
    return R, hip


def hook(rig, t, sec):
    """De lado para a guarda, o cotovelo passado por cima dela, a outra mão no colete; o peso cai no braço."""
    k = s(t); hip = (.02 * k, -.1 + .015 * k, -.02); R = base(hips=E(9 + 2 * k, -36, 4), spine=E(6), chest=E(4, -8, 3 * k), neck=E(4), head=E(-4, 44 + 20 * s(t, 1, .3), 6))
    rig.plant(R, 'L', (.2, .08, .2), hip, 0, -30); rig.plant(R, 'R', (-.2, .08, -.24), hip, 14, -40)
    rig.reach(R, 'L', (.02, .92 + .01 * k, .56), (.7, 1, -.1), hip); rig.reach(R, 'R', (.02, 1.16 + .02 * k, .2), (-1, -.7, 0), hip)
    return R, hip


def kneelhold(rig, t, sec):
    """Um joelho no chão, as duas mãos numa braçola ou na barra de baixo da guarda (0,62 m)."""
    k = s(t); R = base(hips=E(26 + 3 * k, 0, 2 * k), spine=E(8), chest=E(8, 5 * k), neck=E(-4), head=E(-30, 24 * s(t, 1, .2)))
    R['thighL'] = E(-104, 0, 8); R['shinL'] = E(88); R['footL'] = E(-12); R['thighR'] = E(-20, 0, -8); R['shinR'] = E(80); R['footR'] = E(34)
    hip = (0, rest(rig, R), -.06 + .015 * k)
    for q, m in (('L', 1), ('R', -1)):
        rig.reach(R, q, (m * (.2 if m > 0 else .3), .62, .43), (m, -.5, -.3), hip)
    return R, hip


def sideslide(rig, t, sec):
    """Escorregando de lado, um braço estendido ladeira acima à procura de apoio."""
    k = s(t); R = base(hips=E(-80, 70 + 9 * k, 0), spine=E(6, 0, -6 * k), chest=E(8, 0, -9 + 5 * k), neck=E(4), head=E(6, -20, 12))
    limbs(R, t, {'armR': ((-150, 0, -12), (22, 0, 12), 1, .1), 'foreR': ((-26, 0, 0), (22, 0, 0), 1, .3), 'armL': ((-64, 0, 22), (34, 0, 16), 1, .5), 'foreL': ((-58, 0, 0), (24, 0, 0), 1, .2),
                 'thighL': ((-62, 0, 8), (22, 0, 4), 1, .0), 'shinL': ((66, 0, 0), (26, 0, 0), 1, .2), 'thighR': ((-18, 0, -4), (14, 0, 3), 1, .5), 'shinR': ((34, 0, 0), (18, 0, 0), 1, .75)})
    return R, (0, rest(rig, R), 0)


def roll(rig, t, sec):
    """Rolando atravessado na ladeira: o corpo gira em torno do próprio eixo, os membros batem e dobram."""
    a = s(t, 2, .1); R = base(spine=E(10 + 6 * a), chest=E(10, 0, 5 * s(t)), neck=E(12), head=E(12, 10 * s(t)))
    limbs(R, t, {'armL': ((-40, 0, 26), (44, 0, 18), 1, .05), 'armR': ((-62, 0, -20), (40, 0, 18), 1, .5), 'foreL': ((-62, 0, 0), (30, 0, 0), 1, .3), 'foreR': ((-76, 0, 0), (26, 0, 0), 1, .8),
                 'thighL': ((-34, 0, 8), (24, 0, 6), 1, .15), 'thighR': ((-24, 0, -8), (26, 0, 6), 1, .6), 'shinL': ((50, 0, 0), (28, 0, 0), 1, .35), 'shinR': ((44, 0, 0), (26, 0, 0), 1, .9)})
    R['hips'] = rot('x', TAU * t) @ rot('z', (84 + 6 * s(t, 1, .2)) * D)
    return R, (0, rest(rig, R), 0)


# sentados: o deslocamento é gravado a partir do assento, e cada corpo soma a própria altura
SEATED = ('sit', 'sitcold', 'row', 'dine')
# nome, função, duração (s) e, nos movimentos lentos, quadros por segundo (o shader interpola entre quadros)
CLIPS = [('idle', idle, 5, 12), ('talk', talk, 5, 12), ('walk', walk, 1.08), ('stroll', stroll, 1.2), ('run', run, .7), ('wave', wave, 2), ('panic', panic, 4, 12), ('huddle', huddle, 4),
         ('cling', cling, 3, 12), ('slide', slide, 1.4), ('tread', tread, 3), ('swim', swim, 1.8), ('drift', drift, 5, 8), ('sit', sit, 5, 12), ('sitcold', sitcold, 4), ('row', row, 2.75),
         ('steer', steer, 4, 12), ('haul', haul, 1.7), ('violin', violin, 3), ('shovel', shovel, 2.6), ('dine', dine, 5, 12), ('lookout', lookout, 5, 12),
         ('stagger', stagger, 1.7), ('climb', climb, 1.25), ('crawl', crawl, 1.5), ('stumble', stumble, 1.15), ('getup', getup, 1.9), ('topple', topple, 1.0), ('prone', prone, 1.1),
         ('hang', hang, 2.2), ('slip', slip, 1.5), ('sprawl', sprawl, 3.2, 12), ('leap', leap, 1.1),
         ('embark', embark, 4), ('receive', receive, 4, 12), ('assist', assist, 4, 12), ('lift', lift, 3.6, 12), ('lifted', lifted, 3.6, 12), ('stoop', stoop, 1.3), ('sitdown', sitdown, 1.7),
         ('led', led, 1), ('ledstand', ledstand, 4, 12), ('point', point, 4, 12), ('crank', crank, 1.6),
         ('airstand', airstand, 1.9), ('airback', airback, 2.1), ('airbelly', airbelly, 1.8), ('airside', airside, 2), ('airball', airball, 1.6),
         ('brace', brace, 3, 12), ('hook', hook, 3.4, 8), ('kneelhold', kneelhold, 3, 8), ('sideslide', sideslide, 1.6), ('roll', roll, 1.4)]
# tocam uma vez e param no último quadro
ONCE = ('stumble', 'getup', 'topple', 'embark', 'receive', 'assist', 'lift', 'lifted', 'sitdown')
# percurso da raiz ao longo do movimento (17 pontos), que o app estica entre o convés e o bote
ROOT = {'embark': board_root, 'lifted': lift_root}
# passagem de em pé a sentado: a altura do assento entra aos poucos
SEATING = {'sitdown': lambda t: ease(0, .5, t)}


def quat(m):
    t = np.trace(m)
    if t > 0:
        r = math.sqrt(1 + t); w = .5 * r; r = .5 / r; q = [(m[2, 1] - m[1, 2]) * r, (m[0, 2] - m[2, 0]) * r, (m[1, 0] - m[0, 1]) * r, w]
    else:
        i = int(np.argmax(np.diag(m))); j, k = (i + 1) % 3, (i + 2) % 3
        r = math.sqrt(1 + m[i, i] - m[j, j] - m[k, k]); q = [0, 0, 0, 0]; q[i] = .5 * r; r = .5 / r
        q[3] = (m[k, j] - m[j, k]) * r; q[j] = (m[j, i] + m[i, j]) * r; q[k] = (m[k, i] + m[i, k]) * r
    q = np.array(q); return q / np.linalg.norm(q)


def pose(rig, name, t):
    fn, sec = next(c[1:3] for c in CLIPS if c[0] == name)
    R, o = fn(rig, t, t * sec)
    if o is None:
        o = (0, rig.ground(R), 0)
    skirts(rig, R, *((0, 34) if name in SEATING else (50, 80)))             # quem se senta recolhe a barra antes: solta, ela atravessava o costado do bote
    return R, np.array(o, float)


def stride(rig, name, sec):
    """Velocidade no chão (m/s): quanto o pé de apoio recua por ciclo."""
    n = 96; x = []
    for i in range(n):
        R, o = pose(rig, name, i / n); G, S = fk(rig.J, R)
        x.append([(S[B['foot' + f]] @ np.array([rig.J[B['foot' + f]][0], .02, rig.J[B['foot' + f]][2] + .04, 1]))[1:3] + [o[1], 0] for f in 'LR'])
    x = np.array(x); d = 0
    for i in range(n):
        a, b = x[i], x[(i + 1) % n]; f = int(np.argmin(a[:, 0])); d += max(0, a[f, 1] - b[f, 1])
    return d / sec


def build(man, head, put):
    rig = Rig(man.J); Q, T, clips, n = [], [], [], 0
    for name, fn, sec, *fps in CLIPS:
        k = max(8, round(sec * (fps or [FPS])[0])); prev = None
        for i in range(k):
            t = i / (k - 1) if name in ONCE else i / k; R, o = pose(rig, name, t)
            q = np.array([quat(R[b]) if b in R else np.array([0, 0, 0, 1.]) for b in H.BONES])
            if prev is not None:
                q *= np.where((q * prev).sum(1) < 0, -1, 1)[:, None]
            prev = q; Q.append(q)
            # deslocamento em frações da altura do quadril, para servir a qualquer estatura
            T.append((o - np.array([0, SEAT + .1 - rig.hip, 0]) * (1 if name in SEATED else SEATING[name](t) if name in SEATING else 0)) / rig.hip)
        c = dict(name=name, start=n, frames=k, sec=sec)
        if name in SEATED or name in SEATING:
            c['seat'] = SEAT + .1
        if name in SEATING:
            c['ramp'] = [round(SEATING[name](i / (k - 1)), 4) for i in range(k)]
        if name in ROOT:
            c['root'] = [[round(float(v), 4) for v in ROOT[name](i / 16)] for i in range(17)]
        if name in ('walk', 'stroll', 'run', 'climb', 'stoop', 'led'):
            c['speed'] = round(stride(rig, name, sec) / rig.hip, 4)
        if name == 'crawl':
            c['speed'] = .46
        if name in ONCE:
            c['once'] = True
        clips.append(c); n += k
    head['clips'] = clips; head['frames'] = n; head['seat'] = SEAT
    head['quat'] = put(np.round(np.array(Q) * 32767).astype('<i2')); head['move'] = put(np.round(np.array(T) * 8192).astype('<i2'))
    print('clipes', n, [(c['name'], c.get('speed')) for c in clips if 'speed' in c], flush=True)


def rebake(path):
    """Regrava só os movimentos dentro de um people.bin pronto: python3 tools/people_anim.py assets/people.bin"""
    import gzip, json
    raw = gzip.decompress(open(path, 'rb').read()); n = int(np.frombuffer(raw, '<u4', 1)[0]); head = json.loads(raw[4:4 + n]); body = raw[4 + n:4 + n + head['quat']]
    parts = [body]; size = len(body)
    def put(a):
        nonlocal size
        b = a.tobytes(); b += b'\0' * (-len(b) % 4); o = size; parts.append(b); size += len(b)
        return o
    class Man: J = np.array(head['rigs'][0]['joints'])
    build(Man, head, put)
    h = json.dumps(head).encode(); h += b' ' * (-len(h) % 4)
    raw = np.array([len(h)], '<u4').tobytes() + h + b''.join(parts)
    open(path, 'wb').write(gzip.compress(raw, 9, mtime=0)); print(path, len(raw), 'quadros', head['frames'])


if __name__ == '__main__':
    import sys
    rebake(sys.argv[1])
