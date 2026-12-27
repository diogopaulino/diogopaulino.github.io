"""Arquitetura e mobília do quarto. X: largura, Y: profundidade (parede da mesa em +Y), Z: altura."""
import math, random
import numpy as np
from lib import *
from adesivos import decal, print_quad, print_mat, _uv
rad = math.radians
X0, X1, Y0, Y1, H = -1.80, 1.80, -1.95, 1.50, 2.55
WIN = dict(y0=-.10, y1=1.18, z0=.98, z1=2.08)


def mats():
    R = f'{GEN}/roller_nor.png'
    v = 'white_maple_veneer'
    return dict(
        wall=mat('wall', '#dcd3be', .86, tile=.62, normal=R, nstr=.55),
        blue=mat('wall_blue', '#7f9fb3', .84, tile=.62, normal=R, nstr=.55),
        ceil=mat('ceiling', '#e9e6de', .9, tile=.62, normal=R, nstr=.4),
        floor=ph_mat('floor', 'herringbone_parquet', 1.25, (1.0, .93, .86), rough=.85, nstr=.8),
        trim=mat('trim', '#eae6da', .38, tile=.2, rmap=f'{GEN}/smudge_arm.png'),
        wood=ph_mat('wood', 'cherry_veneer', .95, (.95, .84, .72), rough=.8, nstr=.5),
        wood2=ph_mat('wood2', v, .95, (.96, .90, .80), rough=.8, nstr=.5),
        alu=mat('alu', '#c4c6c8', .38, .9, tile=.09, rmap=f'{GEN}/smudge_arm.png'),
    )


def plane(name, pts, m, parent=None, div=1):
    bm = bmesh.new()
    vs = [bm.verts.new(p) for p in pts]
    bm.faces.new(vs)
    o = new_obj(name, bm, m, parent, 0)
    return o


def face_to(o, d):
    """Garante a normal do plano na direção d."""
    me = o.data
    if me.polygons[0].normal.dot(Vector(d)) < 0:
        me.flip_normals()
    return o


def shell(M):
    g = group('room')
    P = face_to
    P(plane('floor', [(X0, Y0, 0), (X1, Y0, 0), (X1, Y1, 0), (X0, Y1, 0)], M['floor'], g), (0, 0, 1))
    P(plane('ceiling', [(X0, Y0, H), (X1, Y0, H), (X1, Y1, H), (X0, Y1, H)], M['ceil'], g), (0, 0, -1))
    P(plane('wall_back', [(X0, Y1, 0), (X1, Y1, 0), (X1, Y1, H), (X0, Y1, H)], M['blue'], g), (0, -1, 0))
    P(plane('wall_right', [(X1, Y0, 0), (X1, Y1, 0), (X1, Y1, H), (X1, Y0, H)], M['wall'], g), (-1, 0, 0))
    P(plane('wall_front', [(X0, Y0, 0), (X1, Y0, 0), (X1, Y0, H), (X0, Y0, H)], M['wall'], g), (0, 1, 0))
    w = WIN
    ls = []
    for a, b, c, d in ((Y0, w['y0'], 0, H), (w['y1'], Y1, 0, H), (w['y0'], w['y1'], 0, w['z0']), (w['y0'], w['y1'], w['z1'], H)):
        ls.append(P(plane('wl', [(X0, a, c), (X0, b, c), (X0, b, d), (X0, a, d)], M['wall']), (1, 0, 0)))
    T = .15
    x = X0 - T
    ls += [P(plane('r', [(x, w['y0'], w['z0']), (X0, w['y0'], w['z0']), (X0, w['y1'], w['z0']), (x, w['y1'], w['z0'])], M['wall']), (0, 0, 1)),
           P(plane('r', [(x, w['y0'], w['z1']), (X0, w['y0'], w['z1']), (X0, w['y1'], w['z1']), (x, w['y1'], w['z1'])], M['wall']), (0, 0, -1)),
           P(plane('r', [(x, w['y0'], w['z0']), (X0, w['y0'], w['z0']), (X0, w['y0'], w['z1']), (x, w['y0'], w['z1'])], M['wall']), (0, 1, 0)),
           P(plane('r', [(x, w['y1'], w['z0']), (X0, w['y1'], w['z0']), (X0, w['y1'], w['z1']), (x, w['y1'], w['z1'])], M['wall']), (0, -1, 0))]
    join('wall_left', ls, g)
    # rodapé e sanca com perfil contínuo nas quinas
    def run(name, prof, m):
        bm = bmesh.new()
        cor = [(X0, Y0, 1, 1), (X1, Y0, -1, 1), (X1, Y1, -1, -1), (X0, Y1, 1, -1)]
        rings = [[bm.verts.new((cx + sx * d, cy + sy * d, z)) for d, z in prof] for cx, cy, sx, sy in cor]
        for i in range(4):
            a, b = rings[i], rings[(i + 1) % 4]
            for j in range(len(prof) - 1):
                bm.faces.new((a[j], a[j + 1], b[j + 1], b[j]))
        o = new_obj(name, bm, m, g, 40)
        for p in o.data.polygons:
            c = p.center
            if p.normal.dot(Vector((0, -.2, 1.2)) - c) < 0:
                p.flip()
        return o
    run('skirting', [(.014, 0), (.014, .064), (.0125, .069), (.009, .072), (.007, .078), (0, .080)], M['trim'])
    q = [(.0, H - .075), (.006, H - .075), (.010, H - .068)] + [(.012 + .050 * (1 - math.cos(t)), H - .064 + .050 * math.sin(t)) for t in np.linspace(0, math.pi / 2, 9)] + [(.068, H - .010), (.074, H - .006), (.074, H)]
    run('cornice', q, M['ceil'])
    # bloqueio de luz externo, só para o cálculo
    for n, s, l in (('b', (4, .1, 3), (0, Y1 + .06, 1.3)), ('b', (4, .1, 3), (0, Y0 - .06, 1.3)), ('b', (.1, 4, 3), (X1 + .06, 0, 1.3)), ('b', (4, 4, .1), (0, 0, H + .06)), ('b', (4, 4, .1), (0, 0, -.06)),
                    ('b', (.1, 1.75, 3), (X0 - .06, -.985, 1.3)), ('b', (.1, .5, 3), (X0 - .06, 1.44, 1.3)), ('b', (.1, 1.4, 1.0), (X0 - .06, .5, .47)), ('b', (.1, 1.4, .5), (X0 - .06, .5, 2.34))):
        o = rbox('blocker', s, l, 0, M['wall'])
        o['skip'] = 1
    return g


def window(M, P):
    g = group('window', (X0 - .085, (WIN['y0'] + WIN['y1']) / 2, (WIN['z0'] + WIN['z1']) / 2), (0, 0, rad(90)), id='blinds')
    W, Hh = WIN['y1'] - WIN['y0'], WIN['z1'] - WIN['z0']
    # local: x ao longo da parede, -Y para dentro do quarto
    A = M['alu']
    for s in (-1, 1):
        rbox('wf', (.032, .070, Hh), (s * (W / 2 - .016), 0, 0), .002, A, g, 2)
        rbox('wf', (W, .070, .032), (0, 0, s * (Hh / 2 - .016)), .002, A, g, 2)
    for k, (cx, y) in enumerate(((-W / 4 + .006, .014), (W / 4 - .006, -.014))):
        w = W / 2 + .010
        for s in (-1, 1):
            rbox('sash', (.036, .022, Hh - .066), (cx + s * (w / 2 - .018), y, 0), .002, A, g, 2)
            rbox('sash', (w - .070, .022, .038), (cx, y, s * (Hh / 2 - .053)), .002, A, g, 2)
        o = rbox('glass', (w - .066, .004, Hh - .14), (cx, y, 0), .0004, mat('window_glass', '#ffffff', .02, alpha=.06), g, 1)
        o['dyn'] = 1
        o['skipbake'] = 1
    rbox('sill', (W + .10, .20, .026), (0, -.02, -Hh / 2 + .004), .006, mat('granite', '#8d8983', .22, tile=.3, rmap=f'{GEN}/smudge_arm.png', coat=.3), g, 3)
    # persiana: trilho, 41 lâminas curvas, cordões, bastão
    b = group('blind', (0, -.062, 0), parent=g)
    rbox('rail', (W - .02, .030, .028), (0, 0, Hh / 2 - .016), .003, M['trim'], b, 3)
    bm = bmesh.new()
    n = 9
    top = []
    for i in range(n):
        t = i / (n - 1) * 2 - 1
        top.append((t * .0125, .0026 * (1 - t * t)))
    for sx in (-1, 1):
        pass
    L = W / 2 - .014
    A1 = [[bm.verts.new((sx * L, y, z + dz)) for y, z in top] for sx in (-1, 1) for dz in (0, .00025)]
    for a, b_ in ((A1[1], A1[3]), (A1[2], A1[0])):
        for i in range(n - 1):
            bm.faces.new((a[i], b_[i], b_[i + 1], a[i + 1]))
    slat = new_obj('slat', bm, mat('slat', '#ece8dc', .42, tile=.1, rmap=f'{GEN}/smudge_arm.png', two=True), None, 60)
    N = 45
    pitch = (Hh - .075) / N
    for i in range(N):
        e = bpy.data.objects.new(f'slat_{i:02d}', slat.data)
        bpy.context.scene.collection.objects.link(e)
        e.parent = b
        e.location = (0, 0, Hh / 2 - .036 - i * pitch)
        e.rotation_euler = (rad(9), 0, 0)
        e['slat'] = i
        e['dyn'] = 1
    bpy.data.objects.remove(slat)
    rbox('blrail', (W - .024, .024, .012), (0, 0, -Hh / 2 + .030), .003, M['trim'], b, 2)['blrail'] = 1
    for x in (-.45, 0, .45):
        for y in (-.0130, .0130):
            tube('cord', [(x, y, Hh / 2 - .03), (x, y, -Hh / 2 + .03)], .0007, M['trim'], b, 1, 1, smooth_pts=False)
    cyl('wand', .0036, .62, (-W / 2 + .07, -.024, Hh / 2 - .35), P['clear'], b, .001, 10)
    for dx in (0, .012):
        tube('pull', [(W / 2 - .07 + dx, -.022, Hh / 2 - .03), (W / 2 - .07 + dx, -.024, -.05), (W / 2 - .068 + dx * .5, -.024, -.42)], .0009, M['trim'], b, 6, 2)
    lathe('tassel', [(0, .012), (.003, .010), (.0055, -.010), (.0050, -.014), (0, -.015)], M['trim'], b, 20, (W / 2 - .065, -.024, -.432))
    v = quad('outside', 6.4, 6.4, (X0 - 3.0, .55, 1.55), mat('outside', '#000000', 1, tex=None, emit=(.8, .9, 1), estr=1), None, (0, 0, rad(90)))
    v['dyn'] = 1
    v['skipbake'] = 1
    return g


def door(M, P):
    g = group('door', (.25, Y0 + .004, 0), (0, 0, rad(180)), id='door')
    W, Hh = .80, 2.08
    wd = M['wood2']
    for s in (-1, 1):
        rbox('jamb', (.065, .022, Hh + .065), (s * (W / 2 + .0325), -.006, (Hh + .065) / 2), .004, wd, g, 3)
    rbox('jamb', (W + .13, .022, .065), (0, -.0062, Hh + .0325), .004, wd, g, 3)
    lf = group('door_leaf', (0, 0, 0), parent=g)
    d = rbox('leaf', (W - .006, .030, Hh - .010), (0, -.002, Hh / 2), .002, wd, lf, 2)
    for z0, z1 in ((.14, .92), (1.06, 1.94)):
        for sx in (-1, 1):
            w = .27
            cx = sx * .175
            fr = [(w, z1 - z0, 0, .004), (w - .012, z1 - z0 - .012, -.006, .004), (w - .030, z1 - z0 - .030, -.0065, .003), (w - .046, z1 - z0 - .046, -.0015, .003), (w - .10, z1 - z0 - .10, -.0055, .003), (w - .12, z1 - z0 - .12, -.0060, .003)]
            loft('pn', fr, wd, lf, 3).data.transform(Matrix.Translation((cx, -.0165, (z0 + z1) / 2)))
    h = group('handle', (-W / 2 + .055, -.017, 1.02), parent=lf)
    rbox('hp', (.036, .005, .21), (0, -.0025, 0), .004, M['alu'], h, 3)
    tube('hl', [(0, -.004, .045), (0, -.040, .045), (.012, -.052, .045), (.05, -.052, .044), (.118, -.050, .043)], .0080, M['alu'], h, 8, 6)
    cyl('hk', .008, .004, (0, -.006, -.05), P['hole'], h, .0004, 20, (rad(90), 0, 0))
    return g


def switch(M, P, name, loc, rz, sock=False):
    g = group(name, loc, (0, 0, rz), **({} if sock else {'id': name}))
    rbox('sw', (.074, .007, .114), (0, -.0035, 0), .0025, M['trim'], g, 3)
    if sock:
        rbox('sk', (.042, .003, .026), (0, -.0072, 0), .008, M['trim'], g, 3)
        for x in (-.0095, 0, .0095):
            cyl('h', .0024, .002, (x, -.0086, 0 if x else -.004), P['hole'], g, .0001, 12, (rad(90), 0, 0))
    else:
        rbox('key', (.024, .006, .046), (0, -.0085, 0), .002, M['trim'], g, 3, (rad(5), 0, 0))
    return g


# -------------------------------------------------------------------- mesa --
def desk(M, P):
    g = group('desk', (0, 1.155, 0))
    W, D, T, Z = 1.70, .68, .028, .74
    top = extrude('desk_top', [(-D / 2, 0), (D / 2 - .012, 0), (D / 2 - .004, .003), (D / 2, .010), (D / 2, .018), (D / 2 - .004, .025), (D / 2 - .012, T), (-D / 2, T)], W, M['wood'], group('desk_top', parent=g, id='desk'), .0012, 2)
    # perfil pós-formado virado para a frente (-Y)
    top.data.transform(Matrix.Rotation(rad(-90), 4, 'Z'))
    top.location = (0, 0, Z - T)
    for x in (-W / 2 + .035, .40):
        rbox('leg', (.025, D - .05, Z - T), (x, .01, (Z - T) / 2), .0015, M['wood'], g, 2)
    rbox('back', (W - .10, .018, .36), (0, D / 2 - .05, Z - T - .18), .001, M['wood'], g, 1)
    # gaveteiro com três frentes
    dx = .615
    rbox('ped', (.40, D - .08, Z - T - .05), (dx, .02, .05 + (Z - T - .05) / 2), .0015, M['wood'], g, 2)
    zz = .058
    for i, h in enumerate((.285, .175, .175)):
        dr = group(f'drawer_{i}', (dx, -D / 2 + .052, zz + h / 2), parent=g, id=f'drawer_{i}', dyn=1)
        rbox('df', (.392, .018, h - .006), (0, 0, 0), .0022, M['wood2'], dr, 3)
        tube('dh', [(-.055, -.008, 0), (-.055, -.028, 0), (-.045, -.034, 0), (.045, -.034, 0), (.055, -.028, 0), (.055, -.008, 0)], .0042, M['alu'], dr, 6, 5)
        for s in (-1, 1):
            rbox('ds', (.012, .46, h - .05), (s * .175, .235, -.010), .001, M['wood2'], dr, 1)
        rbox('db', (.35, .46, .008), (0, .235, -h / 2 + .022), .001, M['wood2'], dr, 1)
        zz += h
    for x in (-.80, .44, .79):
        for y in (-.27, .28):
            cyl('df', .016, .012, (x, y, .006), P['black'], g, .002, 20)
    return g


def shelf(M, P):
    g = group('shelf', (-.32, Y1 - .115, 1.52))
    rbox('sb', (1.02, .225, .025), (0, 0, 0), .0018, M['wood'], g, 2)
    for x in (-.38, .38):
        rbox('br', (.024, .005, .15), (x, .110, -.085), .001, P['steel'], g, 2)
        rbox('br', (.024, .18, .005), (x, .020, -.0155), .001, P['steel'], g, 2)
        tube('brd', [(x, .107, -.150), (x, -.060, -.018)], .0045, P['steel'], g, 2, 4, smooth_pts=False)
    return g


def books(parent, x, z, y, seed=3, order=None):
    """Livros com lombadas do atlas; devolve o x final."""
    rng = random.Random(seed)
    u = _uv['p']['livros']
    pg = mat('pages', '#e4dcc6', .9)
    cols = ['#1d5fa8', '#8c2a1c', '#e9e4d2', '#143a22', '#f0b81c', '#2b2340', '#0f7d74', '#c8c1a4', '#3b0f12', '#11243f', '#e4e6e2', '#26282c']
    for i in (order or range(12)):
        t = rng.uniform(.018, .038)
        h = rng.uniform(.195, .238)
        d = rng.uniform(.135, .165)
        b = group('book', (x + t / 2, y + rng.uniform(-.004, .004), z), (0, rad(rng.uniform(-.6, .6)), rad(rng.uniform(-1.5, 1.5))), parent)
        cm = mat('bk%d' % i, cols[i], .52, coat=.15, tile=.06, rmap=f'{GEN}/smudge_arm.png')
        for s in (-1, 1):
            rbox('bc', (.0024, d, h), (s * (t / 2 - .0012), d / 2, h / 2), .0008, cm, b, 2)
        sp = loft('bs', [(t, h, .004, .001), (t, h, .0006, .0012), (t - .003, h, -.0008, .001)], cm, b, 3)
        sp.data.transform(Matrix.Translation((0, 0, h / 2)))
        rbox('bp', (t - .005, d - .006, h - .008), (0, d / 2 + .001, h / 2), .0004, pg, b, 1)
        k = (u[2] - u[0]) / 12
        quad('bsp', t - .0024, h - .002, (0, -.00095, h / 2), print_mat(), b, (0, 0, 0), (u[0] + k * i, u[1], u[0] + k * (i + 1), u[3]))
        x += t + .0012
    return x


def cd_row(parent, x, z, y, n=20, lean=None):
    from pc import plastics
    P = plastics()
    u = _uv['p']['cds']
    k = (u[2] - u[0]) / 20
    jm = mat('jewel', '#cfd4d8', .1, coat=.4, coat_rough=.05)
    rng = random.Random(8)
    for i in range(n):
        t = .0104
        b = group('cdcase', (x + t / 2, y + rng.uniform(-.003, .003), z), (0, 0, 0), parent)
        rbox('jc', (t - .0006, .142, .125), (0, .071, .0625), .0008, P['black'] if i % 3 else jm, b, 2)
        quad('js', t - .0016, .119, (0, -.0004, .0625), print_mat(), b, (0, 0, 0), (u[0] + k * (i % 20), u[1], u[0] + k * (i % 20 + 1), u[3]))
        x += t
    return x


# ------------------------------------------------------------------- cadeira --
def chair(P, loc, rz):
    g = group('chair', loc, (0, 0, rz), id='chair')
    fab = ph_mat('chair_fabric', 'hessian_380', .22, (.10, .16, .30), rough=1.0, nstr=1.0, sheen=.2)
    blk = P['black']
    base = group('chair_base', parent=g)
    for i in range(5):
        a = i * 72
        leg = group('cl', (0, 0, 0), (0, 0, rad(a + 18)), base)
        loft('lg', [(.052, .040, .02, .010, 0, .108), (.050, .036, .10, .012, 0, .100), (.040, .027, .22, .010, 0, .083), (.034, .022, .275, .009, 0, .074), (.026, .016, .288, .007, 0, .073)], blk, leg, 6)
        cs = group('cs', (0, .265, 0), (0, 0, rad(37 * i)), leg)
        cyl('cp', .006, .03, (0, 0, .058), P['steel'], cs, .001, 14)
        for s in (-1, 1):
            lathe('cw', [(0, -.009), (.020, -.009), (.0255, -.005), (.0265, 0), (.0255, .005), (.020, .009), (0, .009)], blk, cs, 32, (s * .0125, .010, .0265), (0, rad(90), 0))
        lathe('ch', [(.0262, -.024), (.0290, -.022), (.0290, .022), (.0262, .024)], blk, cs, 24, (0, .010, .0265), (0, rad(90), 0), arc=180).rotation_euler = (rad(90), 0, rad(90))
    lathe('hub', [(0, .062), (.040, .062), (.043, .068), (.041, .125), (.034, .135), (.030, .137), (.030, .235), (.028, .238), (0, .238)], blk, base, 44)
    seat = group('chair_seat', (0, 0, 0), parent=g, dyn=0)
    cyl('piston', .0145, .20, (0, 0, .300), P['chrome'], seat, .001, 28)
    rbox('mech', (.16, .24, .045), (0, 0, .405), .012, blk, seat, 4)
    tube('lever', [(.07, -.02, .400), (.16, -.02, .398), (.215, -.022, .392)], .0052, blk, seat)
    rbox('knb', (.045, .016, .020), (.222, -.022, .391), .006, blk, seat, 4)

    def cushion(name, W, D, T, bow, parent, m, n=5, crown=.016):
        rg = []
        for k, z in ((.90, 0), (.965, .006), (1, .020), (1, .040), (.985, .055), (.94, .066), (.84, .0735), (.62, .0785), (.34, .080), (.1, .0805)):
            rg.append((W * k, D * k, z * T / .08, .10 * k + .004))
        o = loft(name, rg, m, parent, 12, axis='z', smooth=75)
        for v in o.data.vertices:
            x, y = v.co.x / (W / 2), v.co.y / (D / 2)
            v.co.z += bow(x, y)
        return o
    pan = loft('pan', [(.43, .42, .415, .10), (.47, .46, .425, .11), (.475, .465, .436, .11), (.47, .46, .440, .11)], blk, seat, 10, axis='z')
    s = cushion('seat', .485, .475, .072, lambda x, y: .012 * x * x - .020 * max(0, -y - .4) ** 1.6 - .006, seat, fab)
    s.data.transform(Matrix.Translation((0, 0, .440)))
    bk = group('chair_back', (0, .215, .47), (rad(-8), 0, 0), seat)
    rbox('bar', (.060, .010, .36), (0, .045, .06), .004, blk, bk, 3)
    sh = loft('bshell', [(.36, .42, .034, .10), (.42, .48, .024, .11), (.425, .485, .010, .11), (.42, .48, .004, .11)], blk, bk, 10)
    sh.data.transform(Matrix.Translation((0, 0, .29)))
    c = cushion('backc', .425, .485, .060, lambda x, y: .018 * x * x + .010 * math.exp(-((y + .35) / .35) ** 2), bk, fab)
    c.data.transform(Matrix.Translation((0, .006, .29)) @ Matrix.Rotation(rad(90), 4, 'X'))
    for sx in (-1, 1):
        tube('arm', [(sx * .20, .06, .418), (sx * .265, .06, .425), (sx * .288, .055, .47), (sx * .288, .045, .62), (sx * .286, .035, .655)], .0125, blk, seat, 8, 6)
        loft('armp', [(.050, .235, .652, .022), (.058, .245, .658, .026), (.058, .245, .668, .026), (.050, .235, .676, .022)], P['rubber'], seat, 8, axis='z').data.transform(Matrix.Translation((sx * .286, .0, 0)))
    return g


# ---------------------------------------------------------------------- cama --
def cloth_drape(name, W, L, nx, ny, loc, m, colliders, frames=70, seed=1, wr=.018, rot=0, stiff=8):
    bm = bmesh.new()
    rng = np.random.default_rng(seed)
    gr = [[bm.verts.new(((i / nx - .5) * W, (j / ny - .5) * L, wr * math.sin(i * .55 + 2 * math.sin(j * .21)) * .5 + wr * float(rng.normal()) * .25)) for i in range(nx + 1)] for j in range(ny + 1)]
    uv = bm.loops.layers.uv.new('UVMap')
    t = m['tile']
    for j in range(ny):
        for i in range(nx):
            f = bm.faces.new((gr[j][i], gr[j][i + 1], gr[j + 1][i + 1], gr[j + 1][i]))
            for l, (a, b) in zip(f.loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))):
                l[uv].uv = (a / nx * W / t, b / ny * L / t)
    o = new_obj(name, bm, m, None, 80)
    if o.data.polygons[0].normal.z < 0:
        o.data.flip_normals()
    o['fixed_uv'] = True
    put(o, loc, (0, 0, rot))
    for c in colliders:
        c.modifiers.new('col', 'COLLISION')
        c.collision.thickness_outer = .006
        c.collision.cloth_friction = 80
    cl = o.modifiers.new('cloth', 'CLOTH')
    s = cl.settings
    s.quality = 8
    s.mass = .35
    s.tension_stiffness = s.compression_stiffness = 25
    s.shear_stiffness = 6
    s.bending_stiffness = stiff
    s.air_damping = 2
    cl.collision_settings.distance_min = .005
    cl.collision_settings.use_self_collision = True
    cl.collision_settings.self_distance_min = .004
    sc = bpy.context.scene
    sc.frame_start, sc.frame_end = 1, frames
    for f in range(1, frames + 1):
        sc.frame_set(f)
    apply_mods(o)
    for c in colliders:
        c.modifiers.clear()
    sc.frame_set(1)
    so = o.modifiers.new('s', 'SOLIDIFY')
    so.thickness = .012
    so.offset = 1
    ss = o.modifiers.new('ss', 'SUBSURF')
    ss.levels = 1
    apply_mods(o)
    return o


def pillow(name, W, L, T, loc, rot, m, seed=2):
    bm = bmesh.new()
    rng = np.random.default_rng(seed)
    n = 40
    ph_ = rng.uniform(0, 6, 8)
    for s in (1, -1):
        g = []
        for j in range(n + 1):
            row = []
            for i in range(n + 1):
                u, v = i / n * 2 - 1, j / n * 2 - 1
                e = max(0, (1 - abs(u) ** 2.6) * (1 - abs(v) ** 2.6))
                pin = 1 - .055 * (abs(u) ** 3 * (1 - abs(v) ** 2) + abs(v) ** 3 * (1 - abs(u) ** 2))
                edge = (1 - e) ** 2
                wr = .006 * edge * math.sin(9 * (u + v) + ph_[0]) * math.sin(7 * (u - v) + ph_[1]) + .0035 * math.sin(5 * u + 3 * v + ph_[2]) * e
                row.append(bm.verts.new((u * W / 2 * pin, v * L / 2 * pin, s * (T / 2 * e ** .48) + wr * (e > 0))))
            g.append(row)
        for j in range(n):
            for i in range(n):
                f = (g[j][i], g[j][i + 1], g[j + 1][i + 1], g[j + 1][i])
                bm.faces.new(f if s > 0 else f[::-1])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.0004)
    return put(new_obj(name, bm, m, None, 80), loc, rot)


def bed(M, P):
    g = group('bed', (-1.315, -.98, 0), id='bed')
    W, L = .92, 1.92
    wd = M['wood2']
    rbox('head', (W + .04, .030, .88), (0, -L / 2 - .003, .44), .008, wd, g, 4)
    rbox('foot', (W + .04, .030, .44), (0, L / 2 + .004, .22), .008, wd, g, 4)
    for s in (-1, 1):
        rbox('rail', (.026, L - .03, .16), (s * (W / 2 - .003), 0, .27), .003, wd, g, 2)
    sheet = ph_mat('sheet', 'cotton_jersey', .5, (1.6, 1.75, 2.0), rough=1, nstr=.7)
    mt = rbox('mattress', (.88, L - .05, .20), (0, 0, .43), .045, sheet, g, 6)
    bpy.context.view_layer.update()
    duv = ph_mat('duvet', 'fabric_pattern_05', .62, (.62, .72, .95), rough=1, nstr=.9, two=True)
    floor = rbox('tmpf', (3, 3, .02), (-1.3, -1, -.012), 0)
    wall = rbox('tmpw', (.02, 3, 2), (X0 - .012, -1, 1), 0)
    # colisores um pouco maiores que a madeira: o pano cai por fora do estrado sem atravessar
    tmp = [floor, wall, rbox('tmpe', (W + .075, L + .06, .40), (-1.315, -.98, .20), .02), rbox('tmpb', (W + .075, .075, .47), (-1.315, -.98 + L / 2 + .004, .235), .02)]
    q = cloth_drape('duvet', 1.12, 1.44, 76, 96, (-1.232, -.62, .60), duv, [mt] + tmp, 80, 4)
    for t in tmp:
        bpy.data.objects.remove(t)
    q.data.transform(Matrix.Translation((1.315, .98, 0)) @ q.matrix_basis)
    q.matrix_basis = Matrix()
    q.parent = g
    pc_ = ph_mat('pillowcase', 'cotton_jersey', .4, (1.9, 1.95, 1.95), rough=1, nstr=.7)
    a = pillow('pillow', .62, .42, .16, (.02, -.70, .605), (rad(-10), rad(2), rad(3)), pc_)
    a.parent = g
    return g


def nightstand(M, P):
    g = group('nightstand', (-.62, -1.72, 0))
    rbox('ns', (.40, .38, .46), (0, 0, .27), .003, M['wood2'], g, 2)
    rbox('nt', (.43, .41, .022), (0, 0, .511), .004, M['wood2'], g, 3)
    for z in (.165, .375):
        rbox('nd', (.372, .016, .196), (0, .192, z), .003, M['wood2'], g, 3)
        lathe('nk', [(0, .022), (.010, .021), (.0135, .016), (.011, .009), (.006, .006), (.007, 0)], M['alu'], g, 28, (0, .200, z), (rad(-90), 0, 0))
    for x in (-.17, .17):
        for y in (-.16, .16):
            cyl('nf', .014, .04, (x, y, .02), P['black'], g, .002, 18)
    return g


def rug(M):
    m = ph_mat('rug', 'curly_teddy_natural', .42, (.80, .76, .70), rough=1, nstr=1.5)
    o = rbox('rug', (1.55, 1.15, .014), (.28, -.42, .0075), .006, m, group('rug_g', id='rug'), 3, (0, 0, rad(4)))
    b = ph_mat('rugb', 'hessian_380', .2, (.5, .46, .38), rough=1)
    e = []
    return o


def poster(name, w, h, loc, rz, curl=1, id_=None, tilt=0):
    """Papel preso com fita: ondula de leve e levanta num canto."""
    g = group(name, loc, (0, rad(tilt), rz), id=id_ or name)
    m = mat(name, (1, 1, 1), .42, tex=f'{GEN}/{name}.png', two=True)
    bm = bmesh.new()
    nx, nz = 18, 26
    uv = bm.loops.layers.uv.new('UVMap')

    def pt(i, j):
        u, v = i / nx, j / nz
        lift = .034 * curl * max(0, (u - .72) / .28) ** 2 * max(0, (.30 - v) / .30) ** 1.6 + .012 * max(0, (.16 - u) / .16) ** 2 * max(0, (.14 - v) / .14)
        y = -.0014 - .0011 * (1 + math.sin(u * 5 + v * 7)) - lift
        return ((u - .5) * w, y, (v - .5) * h)
    gr = [[bm.verts.new(pt(i, j)) for i in range(nx + 1)] for j in range(nz + 1)]
    for j in range(nz):
        for i in range(nx):
            f = bm.faces.new((gr[j][i], gr[j][i + 1], gr[j + 1][i + 1], gr[j + 1][i]))
            for l, (a, b) in zip(f.loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))):
                l[uv].uv = (a / nx, b / nz)
    o = new_obj(name + '_paper', bm, m, g, 70)
    if o.data.polygons[0].normal.y > 0:
        o.data.flip_normals()
    o['fixed_uv'] = True
    tp = mat('tape', '#d9cfa8', .3, alpha=.55)
    for sx in (-1, 1):
        rbox('tape', (.05, .0004, .018), (sx * (w / 2 - .012), -.0040, h / 2 - .006), .0001, tp, g, 1, (0, rad(sx * 38), 0))
    return g


def sticky(n, loc, rot, parent=None, s=.076):
    g = group('sticky', loc, rot, parent)
    u = _uv['p'][n]
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new('UVMap')
    N = 10
    gr = []
    for j in range(N + 1):
        v = j / N
        gr.append([bm.verts.new(((i / N - .5) * s, -.0005 - .013 * (1 - v) ** 2.2, (v - 1) * s * .985)) for i in range(N + 1)])
    for j in range(N):
        for i in range(N):
            f = bm.faces.new((gr[j][i], gr[j][i + 1], gr[j + 1][i + 1], gr[j + 1][i]))
            for l, (a, b) in zip(f.loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))):
                l[uv].uv = (u[0] + (u[2] - u[0]) * a / N, u[1] + (u[3] - u[1]) * b / N)
    o = new_obj('sticky', bm, print_mat(), g, 70)
    if o.data.polygons[0].normal.y > 0:
        o.data.flip_normals()
    o['fixed_uv'] = True
    return g
