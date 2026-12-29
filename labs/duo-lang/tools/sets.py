"""Cenários e objetos da história. Uso: python sets.py train,water rascunho

O quadro é o mesmo da tela: 400 unidades com sobra (x de -60 a 460, y de -40 a 440).
P(x, y) converte a posição da tela para o plano y = 0 do mundo, então cada peça já
sai no lugar e na perspectiva certos.
"""
import sys
from random import Random
from kit import *
import cities

CREAM, TEAL = 'fff0d2', '12b3a2'


def P(x, y, depth=0):
    return ((x - 200) / 100, depth, (200 - y) / 100)


def W(v):
    return v / 100


def lens(up=1.5):
    c = camera((0, -13, up), (0, 0, up), lens=36 * 13 / 5.2)
    c.data.shift_y = -up / 5.2


def slab(x, y, w, h, depth, d, m, bevel=.05, seg=4):
    return box(P(x + w / 2, y + h / 2, depth), (W(w), d, W(h)), m, bevel, seg=seg)


def cut(o, cutter):
    m = o.modifiers.new('b', 'BOOLEAN')
    m.object = cutter
    m.solver = 'EXACT'
    o = to_mesh(o)
    bpy.data.objects.remove(cutter)
    o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons))
    o.data.set_sharp_from_angle(angle=radians(38))
    return o


def frame_path(x, y, w, h, r, depth, n=8):
    """Pontos de um retângulo arredondado, para molduras de tubo."""
    pts = []
    for cx, cy, a0 in ((x + w - r, y + r, 0), (x + r, y + r, 90), (x + r, y + h - r, 180), (x + w - r, y + h - r, 270)):
        for i in range(n + 1):
            a = radians(a0 + 90 * i / n)
            pts.append(P(cx + cos(a) * r, cy - sin(a) * r, depth))
    return pts


def lamp(loc, size, power, color):
    light = bpy.data.lights.new('l', 'POINT')
    light.energy, light.color, light.shadow_soft_size = power, linear(color), size
    o = bpy.data.objects.new('l', light)
    o.location = loc
    bpy.context.scene.collection.objects.link(o)


def light(key=230, warm='ffe7c4', cool='c9d8ff', world=.55, fill=60):
    area((-3.4, -5.5, 4.2), (0, 0, 0), 2.4, key, warm)
    area((4.2, -5.0, 1.8), (0, 0, 0), 3.6, fill, cool)
    ambient(world)


# ---------- Trem ----------

def train():
    wall = mat('6a50d0', .55, coat=.15)
    panel = mat('7c62e0', .5, coat=.2)
    hole = box(P(200, 139, .5), (3.08, 2.4, 1.9), None, .28, seg=10)
    cut(slab(-80, -60, 560, 520, .5, .5, wall, .02), hole)
    ring = tube(frame_path(46, 44, 308, 190, 30, .22), .085, mat(CREAM, .4, coat=.4), closed=True)
    box(P(200, 139, .3), (.09, .16, 1.9), mat(CREAM, .4, coat=.4), .03)
    slab(-60, 236, 520, 10, .2, .3, mat(CREAM, .4, coat=.4), .03)
    slab(-60, 246, 520, 220, .24, .1, panel, .02)
    # Bagageiro com malas
    rack = mat('f7c14b', .25, metal=.55)
    for y, d in ((16, -.05), (16, -.35), (16, -.62)):
        tube([P(-70, y, d), P(200, y, d), P(470, y, d)], .032, rack)
    for x in (60, 200, 340):
        tube([P(x, 24, .25), P(x, 17, -.3), P(x, 14, -.64)], .03, rack)
    slab(60, -30, 84, 44, -.3, .5, mat('ff7a45', .5), .09)
    slab(262, -34, 104, 48, -.3, .5, mat('2f77e6', .5), .09)
    # Cortinas
    for s, x in ((1, 18), (-1, 382)):
        def pleat(c, n, x0=(x - 200) / 100):
            return c + Vector((0, .05 * sin((c.x - x0) * 34), 0))
        fuse([slab(x - 20, 30, 40, 200, .08, .12, None, .04)], mat('ff8f6b', .85), voxel=.025, smooth=1, detail=pleat)
    # Bancos
    seat, light_teal = mat('0fa696', .75, bump=.12, scale=50), mat('2cc9b8', .75, bump=.12, scale=50)
    for x in (12, 204):
        slab(x, 226, 184, 130, -.05, .34, seat, .16, 8)
        slab(x + 14, 240, 156, 66, -.2, .3, light_teal, .14, 8)
        for k in range(1, 4):
            ball(P(x + 14 + 39 * k, 272, -.36), (.035, .02, .035), seat)
        slab(x - 2, 316, 188, 34, -.62, 1.1, light_teal, .13, 8)
        slab(x + 2, 344, 180, 26, -.6, 1.0, seat, .08)
        slab(x + 78, 366, 26, 60, -.4, .5, mat('3a2c7a', .4), .04)
    for x in (4, 200, 396):
        slab(x - 9, 268, 18, 14, -.55, .9, mat(CREAM, .4, coat=.3), .06)
    slab(-80, 418, 560, 14, -1.2, 4.4, mat('3b2b8a', .35, coat=.4), .02)
    light(250)
    lamp(P(320, 60, .6), .3, 14, 'ffb36b')


def passing():
    """Faixa da paisagem que se repete a cada 400 unidades."""
    rnd = Random(3)
    greens = [mat(c, .9, bump=.2, scale=10) for c in ('5cc27a', '3fae6b', '78cf7f')]
    for off in (-4, 0, 4):
        r2 = Random(8)
        for i in range(6):
            x = -2 + i * .68 + off
            ball((x, .9 + (i % 2) * .4, -.95), (.75, .5, .52 + .2 * (i % 3)), greens[i % 3])
        for x, h in ((-1.6, .7), (-1.2, .5), (-.1, .8), (.9, .55), (1.3, .78)):
            before = set(bpy.data.objects)
            cities.tree(x + off, 0, h * 1.25)
            for o in set(bpy.data.objects) - before:
                o.location.z -= .78
    box((0, 0, -1.1), (14, 1.4, .66), greens[0], .02)
    area((-3, -5, 5), (0, 0, 0), 4, 260, 'ffd2a0')
    area((-1, -5, 5), (3, 0, 0), 4, 200, 'ffd2a0')
    ambient(.75, 'ffe6d0')
    camera((0, -10, .9), (0, 0, -.35), ortho=4)


# ---------- Estação ----------

def station():
    steel, cream = mat('0f5f78', .4, coat=.3), mat(CREAM, .45, coat=.3)
    hole = cyl((0, .9, .4), 1.72, 3, None, .001, rot=(pi / 2, 0, 0), seg=96)
    hole2 = box((0, .9, -.4), (3.44, 3, 1.6), None, 0)
    wall = cut(box((0, .9, 0), (6.4, .4, 6), mat('1487a3', .6), .01), hole)
    cut(wall, hole2)
    arch = [(1.72 * cos(a), .66, .4 + 1.72 * sin(a)) for a in np.linspace(0, pi, 25)]
    tube([(1.72, .66, -1.2)] + arch + [(-1.72, .66, -1.2)], .09, cream)
    arch2 = [(1.2 * cos(a), .75, .4 + 1.2 * sin(a)) for a in np.linspace(0, pi, 25)]
    tube(arch2, .045, steel)
    for a in (30, 60, 90, 120, 150):
        a = radians(a)
        tube([(.0 + 1.2 * cos(a), .75, .4 + 1.2 * sin(a)), (1.72 * cos(a), .75, .4 + 1.72 * sin(a))], .04, steel)
    for x in (-1.2, 1.2):
        tube([(x, .75, .4), (x, .75, -1.2)], .04, steel)
    tube([(-1.72, .75, .4), (1.72, .75, .4)], .05, steel)
    for x in (-2.35, 2.35):
        box((x, .3, 0), (.42, .5, 5.4), cream, .07)
        box((x, .02, .9), (.5, .1, .1), mat('ffb400', .4), .03)
        for z in (-.6, -1.4):
            box((x, .03, z), (.3, .06, .5), mat('ff7a45', .5), .04)
    # Relógio pendurado
    tube([P(150, -50, .1), P(150, 62, .1)], .03, steel)
    cyl(P(150, 92, .1), .33, .2, steel, .05, rot=(pi / 2, 0, 0))
    cyl(P(150, 92, -.02), .27, .06, mat('ffffff', .3, glow=.4), .02, rot=(pi / 2, 0, 0))
    ink = mat('22303c', .4)
    for i in range(12):
        a = i / 12 * tau
        ball((P(150, 92)[0] + .22 * sin(a), -.06, P(150, 92)[2] + .22 * cos(a)), .015, ink)
    tube([P(150, 92, -.08), P(150, 74, -.08)], .02, ink); tube([P(150, 92, -.08), P(163, 97, -.08)], .02, ink)
    # Placa da plataforma
    box(P(356, 250, -.2), (.09, .09, 2.2), steel, .03)
    slab(326, 138, 60, 60, -.24, .14, mat('ffb400', .35, coat=.6), .1, 8)
    t = bpy.data.curves.new('n', 'FONT'); t.body = '3'; t.size = .58; t.extrude = .03; t.bevel_depth = .02; t.align_x = t.align_y = 'CENTER'
    o = bpy.data.objects.new('n', t); o.location = P(356, 168, -.33); o.rotation_euler = (pi / 2, 0, 0)
    bpy.context.scene.collection.objects.link(o); t.materials.append(ink)
    # Piso
    slab(-120, 334, 640, 20, 0, 3.6, mat('dfeef2', .25, coat=.6), .03)
    slab(-120, 330, 640, 7, -1.55, .3, mat('ffc42e', .4), .02)
    slab(-120, 352, 640, 100, -.2, 2.9, mat('0f6f8a', .5), .02)
    light(240, world=.62)


def rail():
    """O trem parado, à esquerda."""
    body, stripe = mat('f6faf7', .22, coat=.8), mat('0fa896', .25, coat=.8)

    def nose(o, k=.62):
        for v in o.data.vertices:
            t = max(0, v.co.x + .75) / .62
            z = (v.co.z + .55)
            v.co.x -= .34 * max(0, t) * max(0, z + .25) * k * 1.6
            v.co.y *= 1 - .12 * max(0, t)
        return o
    def solid(z, h, m, grow=0, x=-1.75, w=3.3):
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1)
        bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=18, use_grid_fill=True)
        for v in bm.verts:
            p = v.co * 2
            n = 5
            q = (abs(p.x) ** 14 + abs(p.y) ** n + abs(p.z) ** n) ** (1 / n)
            v.co = v.co / max(q, 1e-3)
        bm.transform(Matrix.Translation((x, .35, z)) @ Matrix.Diagonal((w + grow, 1.1 + grow, h, 1)))
        return add(from_bm(bm), m)
    nose(solid(-.62, 1.62, body))
    nose(solid(-.96, .4, stripe, .03))
    glass = mat('20344f', .06, coat=1)
    for x in (-1.98, -1.42, -.86):
        box((x, -.235, -.32), (.42, .04, .44), glass, .1, seg=8)
    nose(box((-.18, -.13, -.32), (.42, .1, .46), glass, .1, seg=8))
    cyl((-.3, -.24, -1.0), .085, .06, mat('ffd45e', .2, glow=2), .02, rot=(pi / 2, 0, 0))
    box((-1.7, .3, -1.46), (3, .9, .14), mat('1a3140', .5), .04)
    light(240, world=.62)


# ---------- Café ----------

def cafe():
    wall = mat('ff9540', .7)
    hole = cyl(P(116, 112, .6), .66, 3, None, .001, rot=(pi / 2, 0, 0), seg=96)
    cut(box((0, .6, 0), (6.4, .4, 6), wall, .01), hole)
    cream, wood = mat(CREAM, .4, coat=.4), mat('a8602c', .55, coat=.2)
    c = P(116, 112)
    tube([(c[0] + .68 * cos(a), .34, c[2] + .68 * sin(a)) for a in np.linspace(0, tau, 41)[:-1]], .085, cream, closed=True)
    tube([(c[0], .5, c[2] - .68), (c[0], .5, c[2] + .68)], .035, cream); tube([(c[0] - .68, .5, c[2]), (c[0] + .68, .5, c[2])], .035, cream)
    slab(-80, 206, 560, 260, .3, .1, mat('e2761f', .6), .02)
    for x in range(-60, 470, 44):
        slab(x, 214, 5, 200, .22, .04, mat('c9641a', .6), .01)
    slab(-80, 200, 560, 10, .2, .2, cream, .03)
    rnd = Random(2)
    for y in (72, 140):
        slab(230, y, 150, 9, .1, .5, wood, .025)
        for x in (246, 364):
            tube([P(x, y + 6, .3), P(x, y + 20, .3), P(x, y + 9, -.02)], .025, mat('f7c14b', .3, metal=.5))
    for i, (x, h, col) in enumerate(((246, 30, 'ffffff'), (274, 40, '12b3a2'), (302, 26, 'ffd45e'), (330, 36, 'ff6f61'), (356, 28, '7c5cf0'))):
        w = .12
        lathe([(w * .9, 0), (w, .03), (w, W(h) * .62), (w * .5, W(h) * .82), (w * .5, W(h))], mat(col, .3, coat=.6), P(x, 72, .08), soft=.01)
        cyl((P(x, 72)[0], .08, P(x, 72 - h)[2] + .02), w * .58, .06, mat('a8602c', .6), .015)
    for i, x in enumerate((250, 288, 326, 360)):
        lathe([(.07, 0), (.12, .05), (.14, .18), (.145, .2), (.12, .2), (.1, .06), (.0, .05)], mat(('ffffff', 'ffe3b8')[i % 2], .3, coat=.6), P(x, 140, .05))
        tube([P(x + 13, 124, .05), P(x + 22, 127, .05), P(x + 19, 135, .05), P(x + 11, 134, .05)], .02, mat(('ffffff', 'ffe3b8')[i % 2], .3))
    for x, y in ((60, 12), (206, 2), (330, 12)):
        tube([P(x, -80, -.5), P(x, y, -.5)], .015, mat('3a2a20', .5))
        lathe([(.26, 0), (.24, .06), (.12, .22), (.05, .27)], mat('0fa896', .3, coat=.6), P(x, y + 24, -.5), soft=.01)
        ball(P(x, y + 25, -.5), .09, mat('fff0c0', .3, glow=5))
        lamp(P(x, y + 34, -.5), .1, 5, 'ffd58a')
    # Quadro do cardápio e planta
    slab(16, 224, 60, 50, .12, .06, wood, .03); slab(21, 229, 50, 40, .08, .05, mat('2b3a35', .8), .015)
    for i, w in enumerate((30, 36, 22)):
        slab(28, 237 + i * 9, w, 3, .04, .02, mat('fff6e0', .7), .003)
    light(210)


def counter():
    top, wood, front = mat(CREAM, .25, coat=.7), mat('8f4d22', .5, coat=.2), mat('b8692f', .5, coat=.2)
    slab(-90, 288, 580, 16, -.55, 1.3, top, .06, 6)
    slab(-90, 304, 580, 170, -.35, .8, wood, .02)
    for i in range(6):
        slab(-36 + i * 84, 318, 72, 130, -.78, .1, front, .06, 6)
    light(210)


def bread():
    crust = mat('e8a23c', .55, coat=.15, bump=.2, scale=22)
    y = -.75
    for x, dy, r in ((-1.36, .12, .2), (-1.02, .12, .2), (-1.2, -.08, .22), (-.92, -.06, .17), (-1.44, -.06, .17)):
        o = ball((x, y + dy, -.5 + (.08 if dy > 0 else 0)), (r, r * .86, r * .78), crust)
        for k in (-1, 0, 1):
            tube([(x + k * r * .4 - .04, y + dy - r * .62, -.5 + r * .52), (x + k * r * .4 + .05, y + dy - r * .3, -.5 + r * .74)], .016, mat('ffe2a6', .7))
    wick, dark = mat('c98a4b', .75), mat('a56a34', .75)
    for i in range(7):
        rr = .36 + .012 * i
        tube([(-1.18 + cos(a) * rr * (1 + .02 * sin(a * 20 + i * pi)), y + sin(a) * rr * .62 * (1 + .02 * sin(a * 20 + i * pi)), -.86 + i * .045) for a in np.linspace(0, tau, 81)[:-1]], .03, wick if i % 2 else dark, closed=True)
    light(210)


def milk():
    glass = mat('ffffff', .16, coat=1)
    lathe([(.17, -.86), (.19, -.83), (.19, -.42), (.1, -.24), (.1, -.14)], glass, (.85, -.8, 0), soft=.01)
    lathe([(.193, -.74), (.193, -.5)], mat('5cb8ff', .3, coat=.6), (.85, -.8, 0))
    cyl((.85, -.8, -.12), .12, .09, mat('2f77e6', .3, coat=.6), .03)
    light(210)


def water():
    lathe([(.13, -.86), (.17, -.48), (.17, -.47), (.15, -.47), (.12, -.82), (0, -.82)], mat('dff5ff', .05, coat=1, alpha=.42), (1.38, -.8, 0))
    lathe([(.115, -.83), (.145, -.56), (0, -.56)], mat('58c1ff', .08, coat=1), (1.38, -.8, 0))
    tube([(1.44, -.76, -.8), (1.36, -.8, -.3), (1.28, -.84, -.24)], .022, mat('ff6f61', .4))
    light(210)


def bill():
    paper = mat('ffffff', .7)
    for r, z in ((.1, -.7), (-.12, -.68)):
        box((-.32, -.88, z), (.46, .03, .36), paper, .01, rot=(-.5, r, 0))
    for i, w in enumerate((.28, .3, .16)):
        box((-.32 - (.3 - w) / 2, -.92 + i * -.02, -.58 - i * .08), (w, .012, .022), mat('2b3a4a', .6), .003, rot=(-.5, -.12, 0))
    light(210)


# ---------- Rua ----------

def street():
    a, b = mat('4a6bd0', .7), mat('6d53cf', .7)
    glow, dark, sill = mat('ffd45e', .4, glow=1.6), mat('24408a', .2, coat=.8), mat('fff0d2', .5)

    def house(x, y, w, h, m, cols, rows, lit, depth, roof):
        slab(x, y, w, h, depth, 1.2, m, .04)
        slab(x - 8, y - 10, w + 16, 16, depth, 1.36, mat(roof, .5), .05)
        cw, ch = w / cols, (h - 80) / rows
        for i in range(cols):
            for j in range(rows):
                cx, cy = x + cw * (i + .5), y + 24 + ch * (j + .45)
                on = (i * 3 + j * 5) % 7 in lit
                slab(cx - 11, cy - 15, 22, 30, depth - .6, .06, glow if on else dark, .03)
                slab(cx - 14, cy + 14, 28, 5, depth - .64, .14, sill, .01)
    house(-90, 14, 190, 330, a, 4, 4, (1, 4), .2, 'ff7a45')
    house(304, 40, 180, 310, b, 4, 4, (0, 3, 5), .2, '12b3a2')
    house(92, 118, 44, 180, mat('3a56b8', .7), 1, 3, (0,), 1.4, 'ffb400')
    house(272, 130, 40, 170, mat('8a5bd0', .7), 1, 3, (3,), 1.4, 'ff6f61')
    # Vitrine e toldo
    slab(312, 252, 76, 74, -.42, .08, mat('ffe9ae', .3, glow=1.1), .04)
    for i in range(6):
        slab(306 + i * 15, 236, 15, 20, -.55, .36, mat(('ff6f61', 'fff6e6')[i % 2], .7), .03)
    slab(4, 262, 40, 70, -.42, .1, mat('ff7a45', .5), .06); ball(P(36, 300, -.5), .03, mat('ffc93c', .3, metal=.6))
    # Calçada e rua
    slab(-120, 336, 260, 16, -.4, 2.4, mat('8fa3e0', .6), .04)
    slab(262, 336, 260, 16, -.4, 2.4, mat('8fa3e0', .6), .04)
    slab(-120, 344, 640, 120, -.4, 5, mat('4a5fb4', .5, coat=.2), .02)
    for i, d in enumerate((1.4, .4, -.7, -1.8)):
        box((0, d, -1.43), (.14, .55, .02), mat('ffd45e', .5), .005)
    # Poste
    pole = mat('26345e', .4, coat=.4)
    x = 150
    tube([P(x, 344, -.5), P(x, 150, -.5), P(x, 128, -.5)], .04, pole)
    cyl(P(x, 338, -.5), .09, .16, pole, .03)
    lathe([(.09, 0), (.15, .24), (.17, .26)], mat('fff0c0', .3, glow=3.2), P(x, 128, -.5))
    lathe([(.2, 0), (.05, .13)], pole, P(x, 102, -.5))
    lamp(P(x, 116, -.8), .15, 26, 'ffcf7a')
    light(110, 'cfd8ff', '9db4ff', .42, 60)
    lamp(P(350, 290, -1.4), .3, 10, 'ffd58a')


def window():
    """Janela acesa de onde vem a música."""
    slab(28, 56, 66, 80, -.46, .1, mat('fff0d2', .5), .05)
    slab(35, 63, 52, 66, -.5, .08, mat('ffcf4d', .4, glow=2.2), .03)
    slab(59, 63, 4, 66, -.56, .04, mat('fff0d2', .5), .01); slab(35, 94, 52, 4, -.56, .04, mat('fff0d2', .5), .01)
    for s in (0, 1):
        slab(20 + s * 74, 58, 13, 74, -.54, .06, mat('12b3a2', .5), .02)
    slab(26, 134, 70, 12, -.6, .3, mat('a8602c', .6), .03)
    for i, c in enumerate(('ff6f61', 'ffc93c', 'ff9cc4', 'ff6f61')):
        ball(P(36 + i * 17, 129, -.62), .085, mat('3fae6b', .8, bump=.4, scale=30))
        ball(P(36 + i * 17, 123, -.68), .055, mat(c, .5))
    light(140, 'cfd8ff', '9db4ff', .5)


def dog():
    fur, dark, cream = mat('d99a4e', .75, bump=.3, scale=60), mat('8a5227', .75, bump=.3, scale=60), mat('fff0d2', .75, bump=.2, scale=60)
    ox, oz = -.78, -1.62
    v = lambda x, y, z: (ox + x, -1.1 + y, oz + z)
    fuse([ball(v(.12, .2, .36), (.33, .36, .42)), ball(v(.02, .02, .52), (.25, .26, .34)), ball(v(.3, .1, .12), (.24, .26, .16)), ball(v(-.08, .1, .12), (.2, .24, .15)),
          tube([v(-.08, -.12, .5), v(-.1, -.2, .22), v(-.1, -.24, .02)], .095), tube([v(.12, -.12, .5), v(.13, -.2, .22), v(.13, -.24, .02)], .095),
          ball(v(-.1, -.3, .02), (.11, .15, .07)), ball(v(.13, -.3, .02), (.11, .15, .07)), ball(v(.36, -.12, .03), (.13, .2, .08))], fur, voxel=.028, smooth=6)
    ball(v(.0, -.17, .5), (.15, .1, .23), cream)
    tube([v(.4, .3, .18), v(.62, .3, .34), v(.6, .3, .62)], .07, fur, taper=[1.2, 1, .5])
    fuse([ball(v(0, -.1, 1.02), (.34, .32, .31)), ball(v(-.02, -.36, .92), (.19, .2, .15)), ball(v(0, -.1, .86), (.26, .25, .2))], fur, voxel=.026, smooth=6)
    fuse([ball(v(-.02, -.42, .9), (.175, .16, .12)), ball(v(-.02, -.37, 1.06), (.05, .08, .16))], cream, voxel=.022, smooth=4)
    ball(v(-.02, -.58, .97), (.07, .05, .05), mat('241a18', .2, coat=1))
    ball(v(-.02, -.5, .79), (.065, .07, .045), mat('ff7d86', .4))
    for s in (-1, 1):
        ball(v(s * .14 - .01, -.38, 1.1), (.05, .035, .065), mat('1c1614', .1, coat=1)); ball(v(s * .14 - .03, -.415, 1.125), .013, mat('ffffff', .3, glow=1.5))
        ball(v(s * .33, -.06, .98), (.09, .16, .27), dark, rot=(0, s * .28, 0))
    tube([v(cos(a) * .25, -.02 + sin(a) * .25, .76 - .05 * -sin(a)) for a in np.linspace(0, tau, 17)[:-1]], .045, mat('ff4d42', .4), closed=True)
    cyl(v(0, -.3, .69), .06, .03, mat('ffc93c', .2, metal=.7), .01, rot=(pi / 2, 0, 0))
    light(170, 'ffe7c4', '9db4ff', .55, 90)


# ---------- Praça ----------

def stage():
    slab(-120, 340, 640, 140, .6, 4.6, mat('4a37ad', .5, coat=.3), .02)
    lathe([(1.86, -.16), (1.9, -.12), (1.9, 0), (1.86, .04), (0, .04)], mat('ff8a3d', .45, coat=.4), P(200, 326, -.1), seg=128)
    lathe([(1.68, .04), (1.7, .06), (0, .065)], mat('ffd45e', .35, coat=.5, glow=.35), P(200, 326, -.1), seg=128)
    for i in range(28):
        a = i / 28 * tau
        ball((1.89 * cos(a), -.1 + 1.89 * sin(a), P(0, 332)[2]), .035, mat('fff3c4', .3, glow=4))
    pole = mat('26206a', .4, coat=.4)
    for x in (-6, 406):
        tube([P(x, 330, .2), P(x, 60, .2)], .05, pole); ball(P(x, 56, .2), .1, mat('ffc93c', .3, metal=.5))
    for x in (40, 360):
        box(P(x, 268, .3), (.46, .4, .9), mat('22194f', .5), .06)
        cyl(P(x, 288, .08), .16, .06, mat('4a3aa0', .4), .02, rot=(pi / 2, 0, 0)); cyl(P(x, 248, .08), .1, .06, mat('4a3aa0', .4), .02, rot=(pi / 2, 0, 0))
    for sgn, col in ((-1, 'ff9cc4'), (1, '8fd0ff')):
        area((sgn * 3, 1.6, 2.6), (0, -.1, -1), .5, 90, col)
    light(130, 'ffe0b0', '8f8cff', .4, 60)
    lamp(P(200, 120, -1.4), .3, 24, 'ffe0a0')


def crowd():
    rnd = Random(11)
    cols = ('4334a6', '5644c4', '3a2d92', '6a55d8')
    hairs = ('2a2068', '33277c', '41318f')
    xs = list(range(-44, 470, 46))
    for i, x in enumerate(xs):
        y = 388 + rnd.randint(-10, 14)
        m, hh = mat(cols[i % 4], .7), mat(hairs[i % 3], .6, coat=.2)
        ball(P(x, y, -1.4), (.17, .17, .2), hh)
        if i % 3 == 1: ball(P(x, y - 22, -1.38), .085, hh)
        fuse([ball(P(x, y + 46, -1.4), (.27, .2, .26)), ball(P(x, y + 24, -1.4), (.08, .08, .12))], m, voxel=.03, smooth=5)
    area((0, 2.4, 2.2), (0, -1.4, -2), 3, 130, 'ffcf8a')
    area((0, -5, 1), (0, -1.4, -2), 3, 60, '8f8cff')
    ambient(.7, '8f8cff')


def lanterna(on):
    def f():
        paper = mat('ffb52e' if on else '7a68c4', .6, glow=1.1 if on else 0)
        def rib(c):
            k = 1 + .035 * abs(sin(c.z * pi * 4))
            return Vector((c.x * k, c.y * k, c.z))
        ball((0, 0, 0), (.42, .3, .3), paper, warp=rib, seg=128)
        for z in (.27, -.27):
            cyl((0, 0, z), .2, .09, mat('fff0d2' if on else 'b9acee', .4), .02)
        tube([(0, 0, .3), (0, 0, .46)], .02, mat('fff0d2', .4))
        tube([(0, 0, -.3), (0, 0, -.42)], .03, mat('ff6f61', .6)); ball((0, 0, -.44), .04, mat('ffc93c', .3))
        area((-2, -4, 3), (0, 0, 0), 2, 120, 'ffffff'); ambient(.7)
        camera((0, -12, 0), (0, 0, 0), ortho=1)
    return f


# ---------- Peças soltas ----------

def book(x=1.02, z=-1.02, big=False):
    red, page = mat('ff4d42', .5, bump=.12, scale=80), mat('fffaf0', .7)
    root = bpy.data.objects.new('livro', None)
    bpy.context.scene.collection.objects.link(root)
    box((0, 0, .1), (.86, .07, .66), red, .03, parent=root)
    box((.0, .06, .1), (.8, .1, .6), page, .012, parent=root)
    box((0, .125, .1), (.86, .06, .66), red, .03, parent=root)
    box((-.42, .06, .1), (.07, .18, .66), mat('d9342b', .5), .03, parent=root)
    box((.27, -.02, .1), (.075, .06, .67), mat('ffc02e', .5), .012, parent=root); box((.27, .16, .1), (.075, .02, .67), mat('ffc02e', .5), .008, parent=root)
    box((-.1, -.045, .22), (.36, .02, .15), mat('fff6e6', .6), .015, parent=root)
    tube([(.1, .06, -.22), (.12, .02, -.36), (.09, 0, -.46)], .02, mat('ffc02e', .5), parent=root)
    root.rotation_euler = (-.32, 0, -.32)
    root.location = (x, -.75, z)


def notebook():
    book()
    light(250)


def cover():
    book(0, 0)
    studio((0, 0, 0), .5, key=600)
    camera((0, -12, 1.2), (0, -.3, .06), ortho=1.32)


def bottle():
    lathe([(.13, 0), (.15, .03), (.15, .4), (.08, .54), (.08, .58)], mat('58c1ff', .12, coat=1), P(93, 318, -.75), soft=.01)
    lathe([(.153, .13), (.153, .3)], mat('ffffff', .4), P(93, 318, -.75))
    cyl(P(93, 257, -.75), .095, .1, mat('ffffff', .3, coat=.6), .03)
    light(250)


def cloudy():
    cities.cloud(0, 0, 0, 1)
    studio((0, 0, 0), .5, key=460, world=.9)
    camera((0, -12, .6), (0, 0, .03), ortho=1.5)


def toco(mood):
    """Toco, o tucano: a cabeça vira um pouco para o bico aparecer mesmo em 30 px."""
    def f():
        navy, cream = mat('2f3192', .42, coat=.35), mat('fff6e6', .5, sss=.1)
        orange, yellow, tip = mat('ff7a1a', .28, coat=.7), mat('ffc22e', .28, coat=.7), mat('23264f', .3, coat=.6)
        cyan, ink = mat('38c6ee', .35, coat=.4), mat('151a33', .08, coat=1)
        white = mat('ffffff', .3, glow=1.4)
        def group(turn, loc=(0, 0, 0)):
            o = bpy.data.objects.new('grupo', None)
            bpy.context.scene.collection.objects.link(o)
            o.rotation_euler, o.location = turn, loc
            return o
        lean = {'think': .13, 'sad': -.05, 'happy': -.08}.get(mood, 0)
        body = group((0, 0, .24))
        head = group((.12 if mood == 'sad' else -.1 if mood == 'happy' else 0, lean, .4), (0, -.04, .36))
        head.scale = (1.14,) * 3
        fuse([ball((0, .06, -.66), (.68, .6, .66)), ball((0, .1, -.1), (.6, .54, .5)), tube([(0, .4, -.9), (0, .8, -1.14), (0, 1.05, -1.22)], .24, taper=[1, .8, .55])], navy, voxel=.035, smooth=8, parent=body)
        ball((0, -.2, -.7), (.5, .43, .49), cream, parent=body)
        fuse([ball((0, 0, 0), (.74, .68, .68)), tube([(0, .1, .55), (.02, .16, .8), (.1, .3, .92)], .13, taper=[1.2, .8, .2]), tube([(-.1, .14, .52), (-.14, .24, .74), (-.12, .4, .84)], .11, taper=[1.2, .8, .2])], navy, voxel=.03, smooth=8, parent=head)
        ball((0, -.2, -.1), (.645, .55, .54), cream, parent=head)
        # Bico: duas metades grossas, com a ponta escura.
        gape = .34 if mood == 'happy' else .1 if mood == 'think' else 0
        def flat(c, n):
            return Vector((c.x * .8, c.y, c.z))
        top = [(0, -.5, -.06), (0, -.88, -.03), (0, -1.2, -.13), (0, -1.42, -.33)]
        fuse([tube(top, .31, taper=[1.1, 1, .78, .36])], orange, voxel=.025, smooth=6, detail=flat, parent=head)
        fuse([tube([(0, -1.24, -.17), (0, -1.38, -.27), (0, -1.47, -.41)], .26, taper=[.8, .66, .28])], tip, voxel=.02, smooth=4, detail=flat, parent=head)
        jaw = group((gape, 0, 0), (0, -.44, -.28))
        jaw.parent = head
        fuse([tube([(0, -.02, -.02), (0, -.38, -.04), (0, -.76, -.1)], .21, taper=[1.05, .9, .45])], yellow, voxel=.022, smooth=6, detail=flat, parent=jaw)
        if mood == 'happy':
            ball((0, -.36, .13), (.12, .34, .07), mat('ff6f7d', .4), parent=jaw)
        for s in (-1, 1):
            side = group((0, 0, s * .5))
            side.parent = head
            y = -.64
            z = .24
            if mood != 'cool':
                ball((0, y + .05, z), (.25, .09, .265), cyan, parent=side)
            if mood in ('happy', 'blink'):
                ball((0, y + .01, z), (.2, .08, .215), cream, parent=side)
                h = .11 if mood == 'happy' else -.07
                tube([(-.12, y - .07, z), (-.06, y - .085, z + h), (.06, y - .085, z + h), (.12, y - .07, z)], .036, ink, parent=side)
            elif mood != 'cool':
                up = .05 if mood == 'think' else -.03 if mood == 'sad' else 0
                ball((0, y, z), (.2, .08, .215), mat('ffffff', .25, coat=.5), parent=side)
                ball((s * -.02, y - .045, z + up), (.13, .055, .15), ink, parent=side)
                ball((-.05, y - .095, z + .06 + up), .038, white, parent=side)
            if mood == 'sad':
                tube([(-s * .17, y - .02, z + .33), (s * .13, y - .02, z + .2)], .036, navy, parent=side)
            if mood == 'cool':
                box((0, y - .03, z + .01), (.54, .09, .38), ink, .14, seg=8, parent=side)
                box((-.09, y - .078, z + .05), (.07, .01, .15), mat('8fd0ff', .2, glow=.6), .004, rot=(0, .5, 0), parent=side)
            if mood == 'cool' and s > 0:
                box((0, -.72, .3), (.3, .07, .08), ink, .03, parent=head)
            # Asa: solta ao lado do corpo, no alto quando comemora, no queixo quando pensa.
            up = mood == 'happy'
            lift = 2.35 if up else .28
            wing = group((0, -s * lift, 0), (s * .56, -.02, -.36))
            wing.parent = body
            ball((s * .06, 0, -.36), (.17, .34, .46), mat('3c3fb0', .42, coat=.35), parent=wing)
            foot = [ball((s * .27 + k * .1, -.5, -1.3), (.075, .17, .06), orange, parent=body) for k in (-1, 0, 1)]
        studio((0, 0, -.2), .8, key=600)
        camera((-.9, -13, 1.3), (.06, 0, -.03), ortho=3.02)
    return f


SQUARE = {'cover': (440, 440), 'cloudy': (300, 300), 'passing': (800, 420)}
SETS = {n: globals()[n] for n in ('train', 'passing', 'station', 'rail', 'cafe', 'counter', 'bread', 'milk', 'water', 'bill', 'street', 'window', 'dog', 'stage', 'crowd', 'notebook', 'cover', 'bottle', 'cloudy')}
SETS |= {'lantern-off': lanterna(False), 'lantern-on': lanterna(True)}
SETS |= {f'toco-{m}': toco(m) for m in ('idle', 'happy', 'think', 'sad', 'cool', 'blink')}


def shoot(name, draft):
    reset()
    SETS[name]()
    if not bpy.context.scene.camera:
        lens()
    size = SQUARE.get(name) or ((220, 220) if name.startswith('lantern') else (400, 400) if name.startswith('toco') else (1040, 960))
    if draft:
        size = tuple(v // 2 for v in size)
    render(name, size, 14 if draft else 40, threads=1 if draft else 4)


if __name__ == '__main__':
    for n in sys.argv[1].split(','):
        shoot(n, len(sys.argv) > 2)
