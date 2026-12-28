"""Movimentos da multidão, escritos à mão com curvas de marcha publicadas (Winter, Biomechanics and Motor Control of Human Movement)
e cinemática inversa de dois ossos para mãos que seguram algo. Rotações relativas à pose de repouso (em pé, braços ao lado).
Convenção: x > 0 leva o membro para trás; z > 0 abre o braço esquerdo; y gira para a esquerda da pessoa."""
import math
import numpy as np
import human as H
from people import fk, rot, B, NB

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

    def hand(self, R, side, world):
        """Orientação global da mão."""
        G, _ = fk(self.J, R)
        R['hand' + side] = G[B['fore' + side]][:3, :3].T @ world


def skirts(rig, R):
    """Saia: cada gomo acompanha a coxa que o empurra, a barra atrasa um pouco."""
    def fwd(side):
        d = R.get('thigh' + side, np.eye(3)) @ np.array([0, -1., 0]); return math.atan2(d[2], -d[1]) if d[1] < 0 else math.pi - math.atan2(d[2], d[1])
    def out(side):
        d = R.get('thigh' + side, np.eye(3)) @ np.array([0, -1., 0]); return math.atan2(d[0], max(.2, -d[1]))
    l, r = fwd('L') / D, fwd('R') / D
    hi, lo = max(l, r), min(l, r)
    kn = lambda q: math.acos(np.clip((np.trace(R.get('shin' + q, np.eye(3))) - 1) / 2, -1, 1)) / D
    kf = kn('L') if l > r else kn('R')
    sit = ease(50, 80, lo)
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
    return R, (0, .16 - rig.hip, 0)


def fall(rig, t, sec):
    R = base(hips=E(14 + 10 * s(t), 10 * s(t, 1, .2), 8 * s(t, 1, .4)), spine=E(-4), chest=E(-6, 10 * s(t, 1, .1)), head=E(12, 14 * s(t)))
    for q, m in (('L', 0), ('R', .5)):
        u = t + m; n = 1 if q == 'L' else -1
        R['thigh' + q] = E(-36 - 36 * s(u), 0, n * 10); R['shin' + q] = E(54 + 34 * s(u, 1, .2))
        R['arm' + q] = E(-30 + 70 * s(u, 1, .3), 0, n * (80 + 40 * s(u))); R['fore' + q] = E(-46 - 30 * s(u, 1, .25))
    return R, (0, 0, 0)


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
    k = s(t); R = base(hips=E(-10 + 5 * k), spine=E(4 + 8 * k), chest=E(4, 14 * k), head=E(-14, -10 * k))
    R['thighL'] = E(-34 + 4 * k, 6, 5); R['shinL'] = E(38 - 6 * k); R['thighR'] = E(8, -8, -5); R['shinR'] = E(24 + 6 * k); R['footL'] = E(4); R['footR'] = E(-16)
    y = rig.ground(R)
    for q, n, p in (('L', 1, 0), ('R', -1, .5)):
        u = (t + p) % 1; a = 1 - ease(0, .6, u) + ease(.62, 1, u)
        rig.reach(R, q, (n * .06, 1.02 + .42 * a, .3 + .2 * a), (n, -.6, -.3), (0, y, 0))
    return R, (0, y, 0)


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


def tumble(rig, t, sec):
    """Rolando ladeira abaixo: uma cambalhota por ciclo, membros soltos."""
    a = s(t, 2, .1)
    R = base(spine=E(18 + 8 * a), chest=E(16), neck=E(12), head=E(16, 12 * s(t)))
    R['hips'] = rot('z', 14 * D * s(t)) @ rot('x', TAU * t) @ rot('y', 16 * D * s(t, 1, .3))
    for q, p, n in (('L', 0, 1), ('R', .5, -1)):
        u = t + p
        R['thigh' + q] = E(-66 - 34 * s(u), 0, n * 12); R['shin' + q] = E(70 + 34 * s(u, 1, .2)); R['arm' + q] = E(-60 - 50 * s(u, 1, .3), 0, n * (44 + 26 * s(u, 1, .1))); R['fore' + q] = E(-62 - 26 * s(u, 1, .4))
    return R, (0, .46 - rig.hip, 0)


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


# sentados: o deslocamento é gravado a partir do assento, e cada corpo soma a própria altura
SEATED = ('sit', 'sitcold', 'row', 'dine')
# nome, função, duração (s)
CLIPS = [('idle', idle, 5), ('talk', talk, 5), ('walk', walk, 1.08), ('stroll', stroll, 1.2), ('run', run, .7), ('wave', wave, 2), ('panic', panic, 4), ('huddle', huddle, 4),
         ('cling', cling, 3), ('slide', slide, 1.4), ('fall', fall, 1.3), ('tread', tread, 3), ('swim', swim, 1.8), ('drift', drift, 5), ('sit', sit, 5), ('sitcold', sitcold, 4), ('row', row, 2.75),
         ('steer', steer, 4), ('haul', haul, 1.7), ('violin', violin, 3), ('shovel', shovel, 2.6), ('dine', dine, 5), ('lookout', lookout, 5),
         ('stagger', stagger, 1.7), ('climb', climb, 1.25), ('crawl', crawl, 1.5), ('stumble', stumble, 1.15), ('getup', getup, 1.9), ('topple', topple, 1.0), ('prone', prone, 1.1), ('tumble', tumble, .95),
         ('hang', hang, 2.2), ('slip', slip, 1.5), ('sprawl', sprawl, 3.2), ('leap', leap, 1.1)]
# tocam uma vez e param no último quadro
ONCE = ('stumble', 'getup', 'topple')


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
    fn, sec = next((f, d) for n, f, d in CLIPS if n == name)
    R, o = fn(rig, t, t * sec)
    if o is None:
        o = (0, rig.ground(R), 0)
    skirts(rig, R)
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
    for name, fn, sec in CLIPS:
        k = max(8, round(sec * FPS)); prev = None
        for i in range(k):
            R, o = pose(rig, name, i / (k - 1) if name in ONCE else i / k)
            q = np.array([quat(R[b]) if b in R else np.array([0, 0, 0, 1.]) for b in H.BONES])
            if prev is not None:
                q *= np.where((q * prev).sum(1) < 0, -1, 1)[:, None]
            prev = q; Q.append(q)
            # deslocamento em frações da altura do quadril, para servir a qualquer estatura
            T.append((o - [0, SEAT + .1 - rig.hip, 0] if name in SEATED else o) / rig.hip)
        c = dict(name=name, start=n, frames=k, sec=sec)
        if name in SEATED:
            c['seat'] = SEAT + .1
        if name in ('walk', 'stroll', 'run', 'climb'):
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
