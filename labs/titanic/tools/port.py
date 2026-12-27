"""Cais 44 de Southampton (White Star Dock, 1911) e o RMS Carpathia (1903): port.glb.
Carpathia: 170 m × 19,7 m, chaminé única vermelho-Cunard de topo preto, quatro mastros. uso: python port.py <pasta>"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import bpy
from kit import *
PI = math.pi

reset()
OUT = sys.argv[1]
objs = []


def emit(name, K):
    for mt, G in K.g.items():
        m = bpy.data.materials.get(mt) or bpy.data.materials.new(mt)
        objs.append(link(bpy.data.objects.new(f'{name}__{mt}', mesh_from(f'{name}__{mt}', G, m, 40))))
    print(name, K.tris())


K = Kit()
# cais: x negativo para longe do navio; face em x = 0; topo a 4,2 m
for i in range(34):
    z = -200 + i * 12
    K.box('q_stone', -30, 1.6, z + 6, 60, 5.2, 11.94, .06)
    K.box('q_stone', -.45, 4.32, z + 6, 1.1, .28, 11.9, .05)
    K.box('q_wood', .12, 1.6, z + 3, .3, 5.0, .34, .03); K.box('q_wood', .12, 1.6, z + 9, .3, 5.0, .34, .03)
    if i % 2 == 0:
        K.lathe('q_iron', [(.0, .0), (.34, .0), (.3, .08), (.2, .16), (.18, .5), (.3, .62), (.32, .7), (.2, .78), (0, .8)], 18, -1.4, 4.3, z + 6)
for k, z0 in enumerate((-196, -60, 76)):                                      # galpões de passageiros
    L, W, y0 = 122, 34, 4.2
    x1 = -13
    n = 20
    for i in range(n + 1):
        z = z0 + L * i / n
        for x in (x1, x1 - W):
            K.box('q_iron', x, y0 + 3.4, z, .34, 6.8, .34, .03)
        K.tube('q_iron', [(x1, y0 + 6.8, z), (x1 - W / 2, y0 + 11.6, z), (x1 - W, y0 + 6.8, z)], .13, 6)
    for i in range(n):
        z = z0 + L * (i + .5) / n; w = L / n
        K.box('q_brick', x1 - .1, y0 + .55, z, .3, 1.1, w - .4)
        if i % 3 == 1:
            K.box('q_wood', x1 - .1, y0 + 3.0, z, .14, 3.9, w - .5)
            for q in range(6):
                K.box('q_wood', x1 - .01, y0 + 3.0, z - w * .4 + q * w * .16, .05, 3.8, .06)
        else:
            K.box('q_glass', x1 - .14, y0 + 3.0, z, .06, 3.8, w - .5)
            for q in range(5):
                K.box('q_white', x1 - .05, y0 + 3.0, z - w * .42 + q * w * .21, .1, 3.8, .07)
            for q in range(4):
                K.box('q_white', x1 - .05, y0 + 1.1 + q * 1.27, z, .1, .07, w - .5)
        K.box('q_white', x1 - .06, y0 + 5.9, z, .16, 1.7, w)
    for s in (0, 1):
        a, b = (x1 + 1.4, x1 - W / 2) if s == 0 else (x1 - W / 2, x1 - W - 1.4)
        ya, yb = (y0 + 6.5, y0 + 11.8) if s == 0 else (y0 + 11.8, y0 + 6.5)
        g = []
        for i in range(123):                                                   # telha ondulada
            z = z0 - 1 + (L + 2) * i / 122
            g.append([(a + (b - a) * t, ya + (yb - ya) * t + (.05 if i % 2 else -.05), z) for t in (0, 1)])
        K.grid('q_roof', g, flip=True); K.grid('q_roof', np.array(g) - [0, .06, 0])
    K.box('q_glass', x1 - W / 2, y0 + 12.4, z0 + L / 2, 3.2, 1.0, L - 6); K.box('q_roof', x1 - W / 2, y0 + 13.0, z0 + L / 2, 3.9, .16, L - 5)
    K.box('q_white', x1 - W / 2, y0 + 3.4, z0 + .1, W, 6.8, .2); K.box('q_white', x1 - W / 2, y0 + 3.4, z0 + L - .1, W, 6.8, .2)
    for e in (z0 + .1, z0 + L - .1):
        K.poly('q_white', [(x1, y0 + 6.8, e), (x1 - W / 2, y0 + 11.6, e), (x1 - W, y0 + 6.8, e)]); K.poly('q_white', [(x1 - W, y0 + 6.8, e), (x1 - W / 2, y0 + 11.6, e), (x1, y0 + 6.8, e)])
    for zc in (z0 + 28, z0 + 92):                                             # guindastes de pórtico
        for sx in (-10.6, -3.2):
            for sz in (-2.6, 2.6):
                K.tube('q_iron', [(sx, y0, zc + sz), (sx * .5 - 3.45, y0 + 9.0, zc + sz * .6)], .16, 6)
        K.box('q_iron', -6.9, y0 + 9.1, zc, 5.4, .4, 4.2, .03); K.lathe('q_iron', [(1.5, 0), (1.5, .4), (1.2, .5)], 24, -6.9, y0 + 9.3, zc)
        K.box('q_white', -7.6, y0 + 11.1, zc, 3.2, 2.6, 2.6, .05); K.box('q_glass', -5.96, y0 + 11.5, zc, .06, 1.1, 1.9); K.box('q_roof', -7.6, y0 + 12.5, zc, 3.6, .16, 3.0, .04)
        tip = np.array([1.5, y0 + 26, zc]); rt = np.array([-6.0, y0 + 10.4, zc])
        P4 = [np.array([0, 0, sz * .7]) for sz in (-1, 1)] + [np.array([-.9, .7, sz * .7]) for sz in (-1, 1)]
        for q in P4:
            K.tube('q_iron', [rt + q, tip + q * .25], .07, 5)
        for t in np.linspace(0, 1, 15)[:-1]:
            t2 = t + 1 / 14
            for a, b in ((0, 1), (1, 3), (3, 2), (2, 0)):
                f = lambda i, tt: rt + (tip - rt) * tt + P4[i] * (1 - .75 * tt)
                K.rod('q_iron', f(a, t), f(b, t2), .025, 4)
        K.rod('q_iron', tip, tip + [0, -14, 0], .02, 4); K.sphere('q_iron', *(tip + [0, -14, 0]), .24, 10, 8)
        K.rod('q_iron', (-8.6, y0 + 13, zc), tip, .03, 4)
for i in range(17):
    z = -190 + i * 24; K.tube('q_iron', [(-2.6, 4.2, z), (-2.6, 9.2, z), (-2.2, 9.9, z), (-1.4, 10.0, z)], .07, 8); K.lathe('q_glass', [(.05, 0), (.22, -.12), (.2, -.36), (.0, -.42)], 12, -1.4, 10.0, z)
rng = np.random.RandomState(4)
for i in range(60):
    x, z = -4 - rng.rand() * 6, -190 + rng.rand() * 380; s = .5 + rng.rand() * .6
    with K.at(T(x, 4.2 + s * .5, z), R('y', rng.rand() * 3)):
        K.box('q_wood', 0, 0, 0, s * 1.3, s, s, .02)
emit('quay', K)

# ---- Carpathia, proa em +z, linha d'água em y = 0
K = Kit()
L2, B2 = 85., 9.85
S = np.linspace(-1, 1, 61)


def hb(t, y):
    f = max(0, 1 - max(0, (t - .55) / .45) ** 2.1) if t > .55 else max(0, 1 - max(0, (-t - .62) / .38) ** 2.4)
    if t < -.62:
        f = f + (1 - f) * .62 * np.clip((y + 1) / 8, 0, 1)
    if t > .55:
        f = f * (.72 + .28 * np.clip((y + 6) / 16, 0, 1))
    return B2 * f * min(1, .75 + .25 * (y + 7) / 7) if y < 0 else B2 * f


zz = lambda t, y: t * L2 + (max(0, t) ** 8) * (y + 7) * .12 - (max(0, -t) ** 8) * (y + 2) * .3
sh = lambda t: 9.2 + 2.0 * max(0, t) ** 2.2 + 1.0 * max(0, -t) ** 2.2
for mt, ys in (('c_boot', (-7, -4, -1, .5)), ('c_black', (.5, 3, 5.5, 8, None))):
    for sx in (-1, 1):
        g = [[(sx * hb(t, y if y is not None else sh(t)), y if y is not None else sh(t), zz(t, y if y is not None else sh(t))) for y in ys] for t in S]
        K.grid(mt, g, flip=sx < 0)
K.grid('c_deck', [[(x * hb(t, sh(t)), sh(t) - .9, zz(t, sh(t))) for x in (-1, 0, 1)] for t in S])
for sx in (-1, 1):
    K.tube('c_white', [(sx * hb(t, sh(t)), sh(t) + .04, zz(t, sh(t))) for t in S], .12, 5)
    for r, (y, st) in enumerate(((6.4, 3.1), (3.9, 3.1))):
        for z in np.arange(-70, 68, st):
            t = z / L2
            with K.at(T(sx * (hb(t, y) - .01), y, z), R('z', -sx * PI / 2)):
                K.lathe('c_win' if rng.rand() < .6 else 'c_top', [(.19, 0), (.19, .05), (0, .05)], 10)
decks = [(-44, 34, 8.6, 9.0, 2.5), (-40, 30, 7.8, 11.5, 2.5), (-10, 28, 6.6, 14.0, 2.4)]
for z0, z1, hw, y0, h in decks:
    K.box('c_white', 0, y0 + h / 2, (z0 + z1) / 2, hw * 2, h, z1 - z0, .1); K.box('c_deck', 0, y0 + h + .05, (z0 + z1) / 2, hw * 2 + 1.6, .1, z1 - z0 + 1.6)
    for sx in (-1, 1):
        for z in np.arange(z0 + 1.5, z1 - 1, 2.2):
            K.box('c_win' if rng.rand() < .5 else 'c_top', sx * (hw + .02), y0 + h * .58, z, .05, .75, .6)
        K.tube('c_white', [(sx * (hw + .75), y0 + h + 1.05, z0 - .7), (sx * (hw + .75), y0 + h + 1.05, z1 + .7)], .035, 4)
        for z in np.arange(z0 - .7, z1 + .8, 2):
            K.rod('c_white', (sx * (hw + .75), y0 + h, z), (sx * (hw + .75), y0 + h + 1.05, z), .025, 4)
K.box('c_white', 0, 17.7, 24.5, 9, 2.6, 5, .08); K.box('c_top', 0, 18.1, 27.02, 8, .9, .05); K.box('c_white', 0, 16.6, 25, 19, .16, 3.6)
rk = lambda y: -(y - 16) * .07
ring = lambda y, r: [(math.cos(a) * r, y, 4 + rk(y) + math.sin(a) * r * 1.12) for a in np.linspace(0, TAU, 41)[:-1]]
K.rings('c_red', [ring(y, 2.35) for y in (15, 20, 25, 30, 34.2)]); K.rings('c_top', [ring(34.2, 2.36), ring(38.2, 2.36), ring(38.2, 2.2), ring(33, 2.2)])
for y in (22, 27, 31.5, 34.2):
    K.tube('c_top', ring(y, 2.38), .05, 5, close=True)
for a in np.linspace(0, TAU, 9)[:-1]:
    K.rod('q_iron', (math.cos(a) * 2.3, 32, 4 + rk(32) + math.sin(a) * 2.5), (math.cos(a) * 8, 16.6, 4 + math.sin(a) * 11), .03, 4)
for z, h in ((52, 44), (30, 43), (-28, 43), (-54, 42)):
    p = lambda y: (0, y, z - (y - 9) * .06)
    K.tube('c_mast', [p(9), p(26), p(h)], .3, 10, rs=[.36, .28, .14])
    for sx in (-1, 1):
        for d in (-3, 0, 3):
            K.rod('q_iron', p(h * .72), (sx * hb(z / L2, 9), 9.6, z + d), .02, 4)
    for a in (-1, 1):
        K.tube('c_mast', [(a * .5, 12, z - .3), (a * 3, 21, z + 7 * (1 if z > 0 else -1))], .13, 6)
K.rod('q_iron', (0, 43.4, 50), (0, 41.6, -56), .02, 4); K.rod('q_iron', (0, 43.4, 50), (0, 12, 84), .02, 4)
for sx in (-1, 1):
    for i, z in enumerate((-34, -24, -14, -2, 10, 20)):
        y = 14.6 if z < -8 else 17.1
        K.rings('c_white', [[(sx * 8.1 + x * w, y + yy, z + s * 4.1) for x, yy in ((-1, .9), (-.95, .45), (-.6, .08), (0, 0), (.6, .08), (.95, .45), (1, .9))] for s, w in ((-1, .06), (-.8, .62), (-.45, 1.05), (0, 1.2), (.45, 1.05), (.8, .62), (1, .06))])
        for q in (-3, 3):
            K.tube('q_iron', [(sx * 9.4, y - .4, z + q), (sx * 9.4, y + 2.0, z + q), (sx * 9.1, y + 2.7, z + q), (sx * 8.3, y + 2.9, z + q)], .08, 6)
for x, z in ((3.4, 14), (-3.4, 14), (3.4, -4), (-3.4, -4), (4, -20), (-4, -20)):
    K.tube('c_white', [(x, 14, z), (x, 17.4, z), (x, 18.1, z + .25), (x, 18.3, z + .9)], .4, 12, rs=[.36, .36, .44, .62])
emit('carpathia', K)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=OUT + '/port.glb', export_format='GLB', use_selection=True, export_yup=True, export_materials='EXPORT', export_image_format='NONE', export_animations=False)
