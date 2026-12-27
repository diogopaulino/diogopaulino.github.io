"""Marcos das cidades como miniaturas numa ilha. Uso: python cities.py en rascunho"""
import sys
from random import Random
from kit import *

WHITE, STONE = 'fbf7ef', 'f1e2c6'


def isle(top='58c46a', side='e8b877', r=3.4):
    rnd = Random(4)
    o = lathe([(r * .55, -1.15), (r * .8, -.8), (r * .97, -.3), (r, -.16)], mat(side, .8, bump=.3, scale=8), soft=.05, seg=96)
    lathe([(r * 1.0, -.2), (r * 1.03, -.12), (r * 1.0, 0), (r * .5, .015)], mat(top, .85, bump=.35, scale=26), soft=.05, seg=96)
    return rnd


def tree(x, y, h=1, color='2fa75a'):
    cyl((x, y, .16 * h), .06 * h, .34 * h, mat('8a5a3a', .8), .01)
    fuse([ball((x, y, .62 * h), .32 * h, seg=24), ball((x + .14 * h, y, .5 * h), .24 * h, seg=24), ball((x - .15 * h, y - .05, .52 * h), .23 * h, seg=24)], mat(color, .85, bump=.4, scale=30), voxel=.04, smooth=4)


def cypress(x, y, h=1.4):
    ball((x, y, h * .5), (.2, .2, h * .55), mat('1f8a50', .85, bump=.4, scale=30), seg=32)


def cloud(x, y, z, s=1):
    fuse([ball((x, y, z), .32 * s), ball((x + .36 * s, y, z - .05 * s), .24 * s), ball((x - .36 * s, y, z - .06 * s), .22 * s), ball((x + .08 * s, y, z + .16 * s), .25 * s)], mat('ffffff', .9), voxel=.035, smooth=6)


def windows(cx, front, z0, z1, w, cols, rows, color='ffd45e', glow=.5):
    m = mat(color, .3, coat=.5, glow=glow)
    for i in range(cols):
        for j in range(rows):
            box((cx - w / 2 + w * (i + .5) / cols, front, z0 + (z1 - z0) * (j + .5) / rows), (w / cols * .5, .03, (z1 - z0) / rows * .52), m, .008, seg=2)


def us():
    isle('57c06c', 'd9a679')
    lathe([(3.1, .0), (3.12, .05), (3.1, .07)], mat('b9c6d6', .8), soft=.02)
    main = mat('ffe3b3', .55)
    for w, d, z0, z1 in ((1.7, 1.3, 0, 1.3), (1.34, 1.0, 1.3, 2.7), (1.02, .8, 2.7, 4.3), (.74, .6, 4.3, 4.75), (.46, .42, 4.75, 5.15)):
        box((0, .3, (z0 + z1) / 2), (w, d, z1 - z0), main, .05)
    lathe([(.2, 5.1), (.16, 5.5), (.06, 5.65), (.035, 6.4), (.0, 6.5)], mat('ff7a45', .35, coat=.5), (0, .3, 0), soft=.01)
    for k in (-.3, 0, .3):
        box((k, -.105, 3.5), (.1, .05, 1.4), mat('6fc3f5', .15, coat=1), .01)
    for k in (-.44, -.15, .15, .44):
        box((k, -.21, 2.0), (.12, .05, 1.2), mat('6fc3f5', .15, coat=1), .01)
    windows(0, -.36, .35, 1.2, 1.5, 6, 2)
    for x, w, h, c, wc in ((-1.6, .9, 2.7, '4f86f0', 'fff3c4'), (1.62, .95, 3.2, 'ff6f61', 'fff3c4'), (-2.35, .6, 1.5, 'ffc23d', 'ffffff'), (2.4, .56, 1.8, '7c5cf0', 'ffe28a')):
        box((x, .7, h / 2), (w, .9, h), mat(c, .55), .05)
        windows(x, .24, .3, h - .2, w * .86, 3 if w > .8 else 2, int(h * 2.2), wc)
    cyl((-1.6, .7, 2.98), .26, .36, mat('a8693f', .8), .03)
    lathe([(.3, 0), (.0, .24)], mat('6b4a38', .7), (-1.6, .7, 3.16))
    # Táxi amarelo
    box((.5, -1.75, .32), (1.15, .56, .28), mat('ffc400', .25, coat=1), .1)
    box((.46, -1.75, .56), (.62, .48, .28), mat('ffc400', .25, coat=1), .1)
    box((.46, -1.99, .57), (.5, .03, .15), mat('28354a', .1, coat=1), .02)
    box((.46, -1.75, .74), (.22, .14, .09), mat('ffffff', .4, glow=.6), .02)
    for x in (.12, .88):
        cyl((x, -2.02, .2), .16, .1, mat('242a36', .6), .03, rot=(pi / 2, 0, 0))
    tree(-1.2, -1.6, 1.1); tree(2.0, -1.2, 1); tree(-2.2, -.8, .9)


def en():
    isle()
    s, d = mat('f6cf8b', .6), mat('e0a95a', .6)
    box((0, .2, 1.9), (1.05, 1.05, 3.8), s, .05)
    for x in (-.5, .5):
        for y in (-.3, .7):
            box((x, y, 1.9), (.16, .16, 3.8), d, .03)
    for x in (-.24, 0, .24):
        box((x, -.34, 1.9), (.09, .05, 3.0), mat('8a6331', .7), .01)
    box((0, .2, 3.9), (1.28, 1.28, .16), d, .04)
    box((0, .2, 4.45), (1.2, 1.2, 1.0), s, .05)
    cyl((0, -.42, 4.45), .46, .08, mat('ffc93c', .25, metal=.6), rot=(pi / 2, 0, 0))
    cyl((0, -.46, 4.45), .4, .08, mat('ffffff', .35, glow=.35), rot=(pi / 2, 0, 0))
    ink = mat('22303c', .5)
    box((0, -.52, 4.57), (.05, .03, .28), ink, .01)
    box((.1, -.52, 4.44), (.22, .03, .05), ink, .01, rot=(0, -.3, 0))
    box((0, .2, 5.04), (1.34, 1.34, .14), d, .04)
    lathe([(.92, 0), (.5, .55), (.44, .6), (.42, .85), (.5, .88), (.0, 1.75)], mat('3f7f8c', .45, coat=.3), (0, .2, 5.1), rot=(0, 0, pi / 4), seg=4)
    ball((0, .2, 6.9), .08, mat('ffc93c', .2, metal=.7))
    for x0, n in ((-2.15, 1), (2.0, 1)):
        box((x0, .7, .75), (1.9, .8, 1.5), s, .05)
        for i in range(5):
            x = x0 - .76 + i * .38
            box((x, .28, .72), (.16, .05, .85), mat('6a4a2a', .6), .02)
            box((x + .19, .3, 1.0), (.07, .12, 1.9), d, .02)
        lathe([(1.0, 0), (.0, .42)], mat('3f7f8c', .45), (x0, .7, 1.48), rot=(0, 0, pi / 4), seg=4)
    red = mat('e8352b', .25, coat=1)
    box((-1.2, -1.65, .66), (1.5, .62, 1.0), red, .12)
    for z in (.5, .94):
        box((-1.2, -1.97, z), (1.24, .03, .2), mat('bfe6ff', .1, coat=1), .03)
    for x in (-1.65, -.75):
        cyl((x, -1.95, .19), .17, .1, mat('242a36', .6), .03, rot=(pi / 2, 0, 0))
    box((1.3, -1.7, .55), (.42, .42, 1.1), red, .06)
    box((1.3, -1.92, .58), (.28, .03, .66), mat('bfe6ff', .1, coat=1), .02)
    tree(2.2, -1.1, 1.1); tree(.4, -2.2, .8)


def es():
    isle('e9c15b', 'd98b4a')
    lathe([(.95, 0), (.8, 2.3), (.86, 2.36), (.86, 2.5)], mat(WHITE, .75, bump=.12, scale=14), (0, .3, 0), soft=.03)
    lathe([(1.0, 0), (.0, 1.05)], mat('2f63d6', .5), (0, .3, 2.48), soft=.02)
    box((0, -.52, .5), (.5, .2, .95), mat('9a5a30', .7), .06)
    cyl((0, -.6, 1.55), .2, .1, mat('7cc8f2', .1, coat=1), rot=(pi / 2, 0, 0))
    cyl((0, -.75, 2.55), .09, .5, mat('7a4a2a', .6), rot=(pi / 2, 0, 0))
    ball((0, -1.0, 2.55), .14, mat('ffc93c', .3))
    wood, sail = mat('8a5530', .7), mat('fff6e6', .8)
    for i in range(4):
        a = .42 + i * pi / 2
        u, v = Vector((cos(a), 0, sin(a))), Vector((-sin(a), 0, cos(a)))
        o = Vector((0, -.95, 2.55))
        tube([o, o + u * 2.05], .04, wood)
        for t in np.linspace(.55, 2.0, 7):
            tube([o + u * t - v * .02, o + u * t + v * .46], .02, wood)
        tube([o + u * .55 + v * .46, o + u * 2.0 + v * .46], .025, wood)
        c = o + u * 1.28 + v * .25
        box(c, (1.42, .02, .4), sail, .005, rot=(0, -a, 0))
    for x, h in ((-1.9, .95), (1.95, .8)):
        lathe([(.55, 0), (.48, h), (.52, h + .04)], mat(WHITE, .75), (x, .9, 0), soft=.02)
        lathe([(.62, 0), (0, .6)], mat('e4572e', .55), (x, .9, h + .02), soft=.02)
    for x, y in ((-1.7, -1.3), (1.5, -1.5), (2.3, -.6)):
        ball((x, y, .28), (.34, .34, .3), mat('4a9c4f', .85, bump=.4, scale=30))
    for x, y in ((-.9, -1.9), (.6, -2.1), (-2.4, -.4)):
        tube([(x, y, 0), (x, y, .5)], .025, mat('3f8f4a', .7))
        cyl((x, y, .56), .2, .06, mat('ffc400', .6), rot=(pi / 2 - .4, 0, 0))
        cyl((x, y - .03, .57), .1, .07, mat('7a4a2a', .7), rot=(pi / 2 - .4, 0, 0))


def fr():
    isle('63c66e', 'e2b183')
    iron = mat('c98a4b', .42, metal=.25, coat=.25)
    def half(z):
        return .1 + 1.45 * (1 - z / 5.9) ** 2.6 if z < 5.9 else .1
    zs = np.linspace(0, 5.6, 15)
    for sx in (-1, 1):
        for sy in (-1, 1):
            tube([(sx * half(z), .2 + sy * half(z), z) for z in zs], .1, iron, taper=list(np.linspace(1.35, .5, 15)))
    for a, b in zip(zs, zs[1:]):
        if b < .8: continue
        ha, hb = half(a), half(b)
        for sy in (-1, 1):
            for s in (-1, 1):
                tube([(s * ha, .2 + sy * ha, a), (-s * hb, .2 + sy * hb, b)], .028, iron)
                tube([(sy * ha, .2 + s * ha, a), (sy * hb, .2 - s * hb, b)], .028, iron)
    for z, t in ((1.35, .2), (2.7, .16), (5.35, .14)):
        h = half(z)
        box((0, .2, z), (h * 2 + .3, h * 2 + .3, t), iron, .04)
    for sy in (-1, 1):
        r = 1.0
        tube([(cos(a) * r, .2 + sy * half(.7), .22 + sin(a) * r) for a in np.linspace(0, pi, 11)], .06, iron)
    tube([(0, .2, 5.4), (0, .2, 6.6)], .05, iron, taper=[1.3, .5])
    ball((0, .2, 5.6), (.16, .16, .16), mat('ffd45e', .3, glow=1))
    for x, c in ((-2.4, 'ffe9c9'), (2.4, 'ffd9d0')):
        box((x, .9, .6), (.95, .8, 1.2), mat(c, .7), .04)
        lathe([(.7, 0), (.5, .45), (.0, .5)], mat('5b7390', .5), (x, .9, 1.18), rot=(0, 0, pi / 4), seg=4)
        windows(x, .48, .2, 1.1, .8, 3, 2, '7cc8f2', .1)
    for x, y in ((-1.3, -1.7), (1.4, -1.6), (-2.3, -.9), (2.3, -.7), (0, -2.3)):
        tree(x, y, .85)


def de():
    isle('6fc46a', 'd9a679')
    s = mat('f3d79c', .62)
    for i, z in enumerate((.08, .2)):
        box((0, .3, z), (5.0 - i * .24, 1.7 - i * .24, .14), s, .03)
    for x in (-2.0, -1.25, -.48, .48, 1.25, 2.0):
        lathe([(.26, .27), (.26, .38), (.2, .42), (.17, 2.3), (.26, 2.4), (.27, 2.52)], s, (x, -.1, 0), soft=.02, seg=40)
        lathe([(.22, .27), (.18, 2.5)], s, (x, .85, 0), seg=24)
    box((0, .3, 2.72), (4.9, 1.6, .42), s, .04)
    box((0, .3, 3.0), (5.1, 1.75, .14), s, .03)
    box((0, .3, 3.35), (3.0, 1.35, .6), s, .04)
    box((0, .3, 3.7), (3.2, 1.5, .12), s, .03)
    g = mat('3f9c86', .4, metal=.35)
    for x in (-.66, -.24, .24, .66):
        fuse([ball((x, -.1, 4.05), (.13, .34, .17), seg=24), ball((x, -.42, 4.32), (.09, .12, .2), rot=(-.5, 0, 0), seg=20), ball((x, -.55, 4.46), (.075, .15, .08), seg=20)] + [tube([(x + a, y, 4.0), (x + a, y - .02, 3.76)], .045) for a in (-.07, .07) for y in (-.3, .1)], g, voxel=.03, smooth=3)
    box((0, .5, 4.1), (.7, .3, .5), g, .08)
    ball((0, .5, 4.6), (.14, .14, .3), g); ball((0, .5, 4.95), .11, g)
    tube([(.2, .4, 4.3), (.2, .4, 5.4)], .025, g)
    cyl((.2, .4, 5.45), .15, .04, mat('ffc93c', .3, metal=.6), rot=(pi / 2, 0, 0))
    for x in (-2.75, 2.75):
        tree(x, -.7, 1)
    for x, y in ((-1.6, -1.8), (1.6, -1.8)):
        tree(x, y, .85, '43b35f')


def it():
    isle('8ccf6a', 'd9a679')
    s, d = mat('f4d3a0', .7, bump=.15, scale=20), mat('8a4f2c', .8)
    R, sq = 2.25, .74
    for lvl, (r, z0, z1) in enumerate(((R, 0, 1.0), (R * .985, 1.0, 1.95), (R * .97, 1.95, 2.85))):
        bm = bmesh.new(); bm.free()
        o = lathe([(r - .5, z0), (r, z0), (r, z1), (r + .07, z1), (r + .07, z1 + .1), (r - .5, z1 + .1)], s, (0, .3, 0), soft=.01, seg=96)
        o.scale = (1, sq, 1); o.location = (0, 0, 0)
        for i in range(30):
            a = i / 30 * tau
            x, y = cos(a) * r, sin(a) * r * sq + .3 * sq
            if sin(a) > .5: continue
            ang = np.arctan2(sin(a) / sq, cos(a))
            box((x, y, z0 + .4), (.1, .26, .5), d, .02, rot=(0, 0, ang))
            cyl((x, y, z0 + .65), .13, .1, d, .01, rot=(0, pi / 2, ang), seg=24)
    # Anel externo quebrado, a silhueta do Coliseu
    for i in range(64):
        a = -.06 * pi + i / 63 * pi * 1.0
        r = R + .16
        x, y = cos(a) * r, sin(a) * r * sq + .3 * sq
        ang = np.arctan2(sin(a) / sq, cos(a))
        h = 3.75 - (.55 * ((i - 50) // 5 + 1) if i >= 50 else 0)
        box((x, y, h / 2), (.16, .2, h), s, .015, rot=(0, 0, ang), seg=2)
        if i % 4 == 2 and i < 50:
            box((x * 1.02, y * 1.02, 3.2), (.1, .12, .26), d, .015, rot=(0, 0, ang), seg=2)
    for x, y in ((-2.7, -1.2), (2.75, -.9), (2.2, -1.8), (-2.0, -1.95)):
        cypress(x, y, 1.5)


def ja():
    isle('74c86c', 'd9a679')
    def fuji(c):
        return c
    lathe([(2.5, 0), (1.7, .7), (1.05, 1.6), (.62, 2.45), (.42, 2.9), (.3, 2.86)], mat('5a7fd6', .7, bump=.3, scale=6), (-.4, 1.0, 0), seg=96)
    snow = []
    seg = 96
    bm = bmesh.new()
    prof = [(1.0, 1.72), (.655, 2.42), (.45, 2.94), (.3, 2.95), (.1, 2.8)]
    rings = []
    for k, (r, z) in enumerate(prof):
        ring = []
        for i in range(seg):
            a = i / seg * tau
            jag = (.16 * sin(a * 7) + .1 * sin(a * 11 + 1)) if k == 0 else 0
            rr = r - jag * .55
            ring.append(bm.verts.new((-.4 + cos(a) * rr * 1.03, 1.0 + sin(a) * rr * 1.03, z + jag)))
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for i in range(seg):
            bm.faces.new((a[i], a[(i + 1) % seg], b[(i + 1) % seg], b[i]))
    add(from_bm(bm), mat('ffffff', .7))
    red, ink = mat('f0412f', .35, coat=.5), mat('26263a', .5)
    for x in (-1.05, 1.05):
        tube([(x * 1.08 + .5, -.9, 0), (x + .5, -.9, 2.5)], .15, red)
        cyl((x * 1.08 + .5, -.9, .12), .22, .26, ink, .03)
    box((.5, -.9, 1.85), (2.6, .2, .2), red, .03)
    box((.5, -.9, 2.15), (.24, .16, .42), mat('ffc93c', .4), .02)
    for r, z, c, w in ((.13, 2.5, red, 1.4), (.12, 2.72, ink, 1.62)):
        t = tube([(.5 - w, -.9, z + .2), (.5 - w * .5, -.9, z + .03), (.5, -.9, z), (.5 + w * .5, -.9, z + .03), (.5 + w, -.9, z + .2)], r, c)
    for x, y, h in ((-2.1, -1.0, 1.5), (2.55, -.2, 1.35), (-1.2, -2.0, 1.1)):
        tube([(x, y, 0), (x + .05, y, .4 * h), (x - .02, y, .8 * h)], .07 * h, mat('7a4a34', .8), taper=[1.3, 1, .7])
        fuse([ball((x + a * h, y + b * h, (.95 + c) * h), q * h, seg=24) for a, b, c, q in ((0, 0, .1, .36), (.3, 0, 0, .26), (-.3, .05, 0, .27), (.1, -.2, -.05, .26), (0, 0, .32, .24))], mat('ff9cc4', .85, bump=.5, scale=26), voxel=.045, smooth=3)


def ko():
    isle('62c26e', 'd9a679')
    stone = mat('e6dccb', .8, bump=.2, scale=14)
    box((0, .3, .42), (4.4, 1.9, .84), stone, .06)
    for x in (-1.2, 0, 1.2):
        box((x, -.66, .32), (.52, .08, .6), mat('5a3a2a', .7), .05)
    red, green, blue = mat('d8412f', .5), mat('1fa38c', .5), mat('2f63d6', .5)
    roof = mat('3a4a63', .5, coat=.2)
    def roofing(z, w, d, h):
        bm = bmesh.new()
        n = 28
        rows = []
        for j in range(9):
            t = j / 8
            row = []
            hw, hd = w / 2 * (1 - t * .32), d / 2 * (1 - t) + .03
            for i in range(n + 1):
                u = i / n * 2 - 1
                lift = .3 * abs(u) ** 3 * (1 - t) ** 1.5
                row.append((u * hw, hd, z + h * (t ** 1.35) + lift))
            rows.append(row)
        for sgn in (-1, 1):
            vs = [[bm.verts.new((x, .3 + sgn * y, zz)) for x, y, zz in row] for row in rows]
            for a, b in zip(vs, vs[1:]):
                for i in range(n):
                    bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
        o = add(from_bm(bm), roof)
        m = o.modifiers.new('g', 'SOLIDIFY'); m.thickness = .1
        for i in range(17):
            u = i / 16 * 2 - 1
            tube([(u * w / 2 * (1 - t * .32), .3 - (d / 2 * (1 - t) + .03) - .01, z + h * t ** 1.35 + .3 * abs(u) ** 3 * (1 - t) ** 1.5 + .05) for t in np.linspace(0, 1, 7)], .035, mat('2d3a50', .5))
        tube([(-w * .345, .3, z + h + .12), (-w * .2, .3, z + h + .05), (w * .2, .3, z + h + .05), (w * .345, .3, z + h + .12)], .09, mat('f3eee4', .7))
    for z, w, d in ((.84, 3.7, 1.4), (2.45, 2.8, 1.05)):
        box((0, .4, z + .5), (w * .94, d * .75, 1.0), mat('f7e6c8', .7), .03)
        for i in range(6):
            x = -w / 2 + w * i / 5
            cyl((x, .3 - d / 2, z + .5), .09, 1.0, red, .01)
        for i in range(5):
            x = -w / 2 + w * (i + .5) / 5
            box((x, .3 - d / 2 + .16, z + .42), (w / 5 * .62, .04, .62), green, .02)
        box((0, .3 - d / 2, z + 1.0), (w * 1.05, .14, .16), blue, .03)
        box((0, .3 - d / 2 - .03, z + 1.12), (w * 1.05, .14, .1), green, .02)
    roofing(2.0, 5.0, 2.5, .62)
    roofing(3.6, 4.0, 2.1, .95)
    for x, y in ((-2.7, -.9), (2.7, -.9), (-1.7, -1.9), (1.8, -1.9)):
        tree(x, y, .95, '2f9c58')


def zh():
    isle('6fc46a', 'd9a679')
    marble = mat('fdfaf3', .6)
    for i, r in enumerate((2.75, 2.25, 1.8)):
        z = .3 * i
        lathe([(r, z), (r, z + .22), (r + .06, z + .24), (r + .06, z + .3), (r - .3, z + .3)], marble, (0, .3, 0), soft=.012, seg=96)
        for k in range(int(r * 15)):
            a = k / int(r * 15) * tau
            cyl((cos(a) * (r - .06), .3 + sin(a) * (r - .06), z + .4), .035, .22, marble, .01, seg=10)
        t = [(cos(a) * (r - .06), .3 + sin(a) * (r - .06), z + .52) for a in np.linspace(0, tau, 41)[:-1]]
        tube(t, .03, marble, closed=True)
    red, blue, gold, green = mat('dd3a2c', .45, coat=.3), mat('2456d8', .35, coat=.5), mat('ffc93c', .25, metal=.6), mat('1fa38c', .5)
    z = .9
    for r, h, rr in ((1.35, .85, 1.85), (1.08, .45, 1.5), (.82, .4, 1.15)):
        lathe([(r, z), (r, z + h)], red, (0, .3, 0), seg=96)
        n = 12
        for i in range(n):
            a = i / n * tau
            cyl((cos(a) * (r + .03), .3 + sin(a) * (r + .03), z + h / 2), .06, h, mat('b9271c', .4), .01, seg=16)
            b = a + pi / n
            box((cos(b) * r, .3 + sin(b) * r, z + h * .5), (.05, .26 * r, h * .62), gold, .015, rot=(0, 0, b), seg=2)
        lathe([(r + .08, z + h - .14), (r + .12, z + h)], green, (0, .3, 0), seg=96)
        z += h
        lathe([(rr, z - .06), (rr + .02, z), (rr * .78, z + .16), (r * .82, z + .36), (r * .6, z + .42 if rr > 1.2 else z + .62)] if rr > 1.2 else [(rr, z - .06), (rr + .02, z), (rr * .8, z + .2), (rr * .5, z + .55), (rr * .2, z + .95), (.12, z + 1.05)], blue, (0, .3, 0), seg=96)
        for i in range(32):
            a = i / 32 * tau
            pr = [(rr, z + .02), (rr * .78, z + .19), (r * .82, z + .38)] if rr > 1.2 else [(rr, z + .02), (rr * .8, z + .23), (rr * .5, z + .58), (rr * .2, z + .97)]
            tube([(cos(a) * p, .3 + sin(a) * p, q) for p, q in pr], .022, mat('1c46b4', .4))
        t = [(cos(a) * rr, .3 + sin(a) * rr, z - .04) for a in np.linspace(0, tau, 41)[:-1]]
        tube(t, .045, gold, closed=True)
        z += .34
    ball((0, .3, z + .85), (.17, .17, .22), gold); ball((0, .3, z + 1.1), .1, gold)
    for x, y in ((-2.9, -.8), (2.9, -.8), (-2.2, -1.9), (2.2, -1.9)):
        tree(x * .95, y, .9, '2f9c58')


CITY = {'us': us, 'en': en, 'es': es, 'fr': fr, 'de': de, 'it': it, 'ja': ja, 'ko': ko, 'zh': zh}


def shoot(code, size=(720, 720), samples=40, threads=4):
    reset()
    CITY[code]()
    studio((0, 0, 1.6), 2.2)
    camera((-7.5, -24, 10.5), (0, 0, 2.62), lens=95)
    render(f'city-{code}', size, samples, threads=threads)


if __name__ == '__main__':
    draft = len(sys.argv) > 2
    for code in sys.argv[1].split(','):
        shoot(code, (360, 360) if draft else (720, 720), 16 if draft else 40, 1 if draft else 4)
