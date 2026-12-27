"""Outros objetos de 2004: console, controles, celular, telefone, câmera, cubo, abajur de lava, pêndulo, bola de papel, lata."""
import math, random
import numpy as np
from lib import *
from adesivos import decal, print_quad, print_mat, _uv
rad = math.radians


# -------------------------------------------------------- console e controles --
def console(P, loc, rz=0):
    """Corpo preto com degraus e aletas, deitado, bandeja frontal."""
    g = group('console', loc, (0, 0, rz), id='console')
    W, D, H = .300, .180, .076
    b = rbox('n2', (W, D, H * .52), (0, 0, H * .28 + .003), .0022, P['black'], g, 3)
    rbox('n2t', (W - .010, D - .008, H * .42), (.005, .004, H * .76), .0022, P['black'], g, 3)
    fins = [rbox('f', (.0022, D - .012, .0030), (-.128 + i * .0060, .004, H * .975 + .0008), .0008, seg=2) for i in range(16)]
    f = join('n2fins', fins)
    f.data.materials.append(P['black'])
    f.parent = g
    for i in range(5):
        rbox('n2g', (W - .012, .0030, .0014), (.004, -D / 2 + .0030, .010 + i * .0052), .0005, P['hole'], g, 1)
    t = group('n2_tray', (.040, -D / 2 + .004, H * .78), parent=g, dyn=1)
    rbox('n2_door', (.150, .004, .0128), (0, -.0012, 0), .0012, P['black'], t, 3)
    bed = rbox('n2_bed', (.140, .140, .006), (0, .072, -.0018), .001, P['black'], t, 2)
    cut(bed, cyl('c', .0612, .006, (0, .066, .0016), b=.0001, seg=64), b=.0004)
    group('n2_socket', (0, .066, .0006), parent=t)
    for x, n in ((-.128, 0), (-.090, 1)):
        rbox('port', (.030, .004, .0085), (x + .008, -D / 2 - .0002, H * .33), .002, P['hole'], g, 3)
    for x in (-.120, -.082):
        rbox('mc', (.026, .003, .0050), (x, -D / 2 - .0002, H * .20), .001, P['hole'], g, 2)
    decal(g, 'n2', .044, (.090, -D / 2 - .00015, H * .30))
    pb = rbox('n2_power', (.013, .005, .007), (.132, -D / 2 + .0032, H * .80), .0014, P['black'], g, 3)
    pb['id'] = 'console_power'
    pb['dyn'] = 1
    led('console', 0, (.132, -D / 2 + .0002, H * .69), P['ledr'], g, (.006, .0016))
    return g


from pc import led, disc_mesh, rainbow, button  # noqa: E402


def gamepad(P, loc, rz=0, rx=0, name='pad'):
    """Controle de dois punhos com direcionais analógicos."""
    g = group(name, loc, (rx, 0, rz), id='gamepad')
    # contorno superior amostrado por função implícita: união suave de cápsulas (corpo + punhos)
    segs = [((-.047, .012), (.047, .012), .029), ((-.050, .010), (-.064, -.052), .0195), ((.050, .010), (.064, -.052), .0195), ((-.048, .016), (-.048, .016), .034), ((.048, .016), (.048, .016), .034)]

    def sd(x, y):
        d = None
        for (ax, ay), (bx, by), r in segs:
            vx, vy = bx - ax, by - ay
            q = vx * vx + vy * vy
            t = 0 if q == 0 else max(0, min(1, ((x - ax) * vx + (y - ay) * vy) / q))
            e = math.hypot(x - ax - vx * t, y - ay - vy * t) - r
            if d is None:
                d = e
            else:
                k = .016
                h = max(0, min(1, .5 + .5 * (e - d) / k))
                d = e * (1 - h) + d * h - k * h * (1 - h)
        return d
    pts = []
    for i in range(140):
        a = 2 * math.pi * i / 140
        lo, hi = 0, .16
        # raio a partir do centro; os punhos são alcançados porque o corpo é estrelado em relação a (0, .0)
        c, s = math.cos(a), math.sin(a)
        last = 0
        for j in range(400):
            r = j * .0004
            if sd(c * r, s * r) < 0:
                last = r
        pts.append((c * last, s * last))
    bm = bmesh.new()
    prev = None
    first = None
    lv = [(0, .80, -.0125), (.0, .90, -.0108), (0, .97, -.0065), (0, 1.0, 0), (0, .97, .0070), (0, .90, .0112), (0, .78, .0132), (0, .5, .0140), (0, .2, .0142)]
    for _, k, z in lv:
        ring = []
        for x, y in pts:
            grip = max(0, min(1, (-y - .012) / .045))
            zz = z * (1 + .22 * grip) - .010 * grip
            ring.append(bm.verts.new((x * k + math.copysign((1 - k) * .055 * grip, x), y * k - (1 - k) * .030 * grip, zz + .0165)))
        if prev:
            for i in range(140):
                j = (i + 1) % 140
                bm.faces.new((prev[i], prev[j], ring[j], ring[i]))
        else:
            first = ring
        prev = ring
    bm.faces.new(first)
    bm.faces.new(prev)
    new_obj(name + '_body', bm, P['black'], g, 60)
    top = .0305
    # direcional e botões de ação
    lathe('dish', [(0, .0004), (.0200, .0004), (.0215, -.0008), (.022, -.004)], P['black'], g, 40, (-.048, .016, top))
    lathe('dish', [(0, .0004), (.0200, .0004), (.0215, -.0008), (.022, -.004)], P['black'], g, 40, (.048, .016, top))
    for a in range(4):
        o = extrude('dp', [(-.0042, .0032), (.0042, .0032), (.0042, .0100), (0, .0142) if False else (.0030, .0125), (-.0030, .0125), (-.0042, .0100)], .0042, P['gloss'], g, .0007, 2)
        o.data.transform(Matrix.Rotation(math.pi / 2 * a, 4, 'Z') @ Matrix.Rotation(rad(-90), 4, 'X'))
        o.location = (-.048, .016, top + .0018)
    for a, n in enumerate(('b', 'y', 'x', 'a')):
        t = math.pi / 2 * a
        lathe('bt', [(0, .0034), (.0036, .0033), (.0047, .0026), (.0050, .0014), (.0050, 0)], P['gloss'], g, 24, (.048 + .0118 * math.cos(t), .016 + .0118 * math.sin(t), top))
    decal(g, 'n2btn', .0290, (.048, .016, top + .0036), (rad(-90), 0, 0))
    for sx in (-1, 1):
        st = group('stick', (sx * .0225, -.0125, top - .002), (0, 0, 0), g)
        lathe('st1', [(.0125, -.002), (.0142, -.0005), (.0150, .001), (.0142, .0022), (.0122, .0012)], P['gloss'], st, 36)
        lathe('st2', [(0, .0118), (.0048, .0114), (.0082, .0124), (.0094, .0112), (.0092, .0096), (.0068, .0082), (.0046, .0066), (.0040, .001), (.009, -.002)], P['rubber'], st, 36)
    for x, w in ((-.0095, .0062), (.0095, .0062)):
        rbox('ss', (w, .0036, .0022), (x, .0150, top - .0002), .0010, P['rubber'], g, 2)
    led(name, 0, (0, .0045, top - .0004), P['ledr'], g, None) if False else None
    for sx in (-1, 1):
        for zz in (.0225, .0120):
            rbox('sh', (.024, .010, .0078), (sx * .048, .0485, zz), .0028, P['black'], g, 3)
    return g


def pad_cable(P, a, b, mid):
    o = tube('pad_cable', [a, *mid, b], .0019, P['cableb'], None, 28, 5)
    for v in o.data.vertices:       # a curva automática afunda um pouco no piso antes de subir
        v.co.z = max(v.co.z, .0004)
    return o


# ------------------------------------------------------------------ celular --
def cellphone(P, loc, rz=0, rx=0):
    g = group('phone', loc, (rx, 0, rz), id='phone')
    W, L, H = .048, .113, .021
    navy = mat('navy', '#22345c', .3, tile=.05, normal=f'{GEN}/grain_nor.png', nstr=.2, rmap=f'{GEN}/smudge_arm.png', coat=.35, coat_rough=.15)
    bm = bmesh.new()
    N = 96
    lv = [(.86, .90, 0), (.95, .97, .0016), (1, 1, .0055), (1, 1, .0115), (.985, .99, .0160), (.94, .965, .0190), (.86, .92, .0206), (.60, .70, .0214), (.2, .3, .0216)]
    prev = None
    for kx, ky, z in lv:
        ring = []
        for i in range(N):
            a = 2 * math.pi * i / N
            c, s = math.cos(a), math.sin(a)
            e = 3.4
            r = (abs(c) ** e + abs(s) ** e) ** (-1 / e)
            y = s * r * L / 2 * ky
            w = W / 2 * (1 - .085 * math.exp(-((y - .002) / .024) ** 2) + .02 * (y > 0) * (y / (L / 2)) ** 2)
            ring.append(bm.verts.new((c * r * w * kx, y, z)))
        if prev:
            for i in range(N):
                bm.faces.new((prev[i], prev[(i + 1) % N], ring[(i + 1) % N], ring[i]))
        else:
            bm.faces.new(ring)
        prev = ring
    bm.faces.new(prev)
    body = new_obj('ph_body', bm, navy, g, 60)
    silver = P['silver']
    # moldura do visor
    z = .0217
    loft('ph_bezel', [(.0405, .0400, z - .0020, .009), (.0405, .0400, z + .0002, .009), (.0390, .0385, z + .0010, .0085), (.0345, .0330, z + .0010, .006), (.0335, .0320, z + .0004, .0055)], silver, g, 8, axis='z', cap1=False).data.transform(Matrix.Translation((0, .0205, 0)))
    scr = quad('screen_phone', .0335, .0335 * 384 / 672, (0, .0205, z + .0004), mat('screen_phone', '#8a9a72', .35), g, (rad(-90), 0, 0))
    scr['dyn'] = 1
    rbox('ph_scrbg', (.0338, .0322, .0006), (0, .0205, z), .0002, mat('lcdframe', '#5f6b52', .4), g, 1)
    gl = rbox('ph_glass', (.0342, .0327, .0005), (0, .0205, z + .0011), .0002, P['clear'], g, 1)
    decal(g, 'cel', .0190, (0, .0445, z + .00005 - .0006), (rad(-86), 0, 0))
    for i in range(5):
        rbox('ph_ear', (.0012, .0040, .0006), (-.0050 + i * .0025, .0505, z - .0012), .0005, P['hole'], g, 2)
    # teclas: menu largo, C, setas e 3x4
    kp = mat('phkeys', '#e4e2da', .42, tex=f'{GEN}/fonekeys.png')

    def key(n, x, y, w, h, uv=None, m=None):
        o = loft('pk_' + n, [(w, h, z - .0026, h * .42), (w, h, z - .0002, h * .42), (w - .0008, h - .0008, z + .0007, h * .4), (w - .0024, h - .0024, z + .0010, h * .34)], m or silver, g, 6, axis='z')
        if uv is not None:
            me = o.data
            l = me.uv_layers.new(name='UVMap')
            for lp in me.loops:
                c = me.vertices[lp.vertex_index].co
                l.data[lp.index].uv = ((uv[0] + .5 + c.x / .0125 * 1) / 3, 1 - (uv[1] + .5 - c.y / .0098) / 4)
            o['fixed_uv'] = True
        o.data.transform(Matrix.Translation((x, y, 0)))
        o['dyn'] = 1
        o['key'] = n
        return o
    key('menu', 0, -.0035, .0180, .0056)
    key('c', -.0150, -.0050, .0080, .0052)
    key('up', .0148, -.0022, .0074, .0044)
    key('down', .0148, -.0078, .0074, .0044)
    for i, n in enumerate(['1', '2', '3', '4', '5', '6', '7', '8', '9', 'star', '0', 'hash']):
        c, r = i % 3, i // 3
        key(n, (c - 1) * .0133, -.0165 - r * .0092 + (abs(c - 1) * .0012), .0116, .0066, (c, r), kp)
    return g


def landline(P, loc, rz=0):
    """Telefone fixo de teclas com fone apoiado e fio espiral."""
    g = group('landline', loc, (0, 0, rz), id='landline')
    m = P['beige']
    b = loft('ll_body', [(.196, .212, 0, .020), (.200, .216, .004, .022), (.200, .216, .018, .022), (.192, .206, .034, .022), (.180, .190, .044, .020), (.168, .178, .0465, .018)], m, g, 9, axis='z')
    for v in b.data.vertices:  # cunha: frente mais baixa
        if v.co.z > .01:
            v.co.z *= .62 + .38 * (v.co.y + .108) / .216 * 1.35
    kp = mat('phkeys', '#e4e2da', .42, tex=f'{GEN}/fonekeys.png')
    tilt = group('ll_keys', (.036, -.010, .0372), (rad(6.8), 0, 0), g)
    rbox('ll_plate', (.080, .118, .0020), (0, 0, 0), .0009, P['beige2'], tilt, 2)
    for i in range(12):
        c, r = i % 3, i // 3
        o = loft('lk', [(.0170, .0128, 0, .003), (.0168, .0126, .0036, .003), (.0150, .0108, .0048, .0026)], kp, tilt, 4, axis='z')
        l = o.data.uv_layers.new(name='UVMap')
        for lp in o.data.loops:
            co = o.data.vertices[lp.vertex_index].co
            l.data[lp.index].uv = ((c + .5 + co.x / .021) / 3, 1 - (r + .5 - co.y / .0158) / 4)
        o['fixed_uv'] = True
        o.location = ((c - 1) * .0225, .030 - r * .0195, .0008)
    hs = group('handset', (-.060, .004, .050), (rad(5), 0, 0), g, dyn=1, id='landline')
    # fone: seção varrida em arco com cápsulas nas pontas
    bm = bmesh.new()
    prev = None
    M = 44
    for i in range(M + 1):
        t = i / M * 2 - 1
        y = t * .106
        end = max(0, (abs(t) - .58) / .42)
        w = .038 + .016 * math.sin(min(1, end * 1.6) * math.pi / 2)
        h = .024 + .009 * math.sin(min(1, end * 1.6) * math.pi / 2)
        cap = 1 if abs(t) < .93 else math.sqrt(max(0, 1 - ((abs(t) - .93) / .07) ** 2)) * .75 + .25
        zc = .020 - .015 * end ** 1.5 + .003 * math.cos(t * math.pi / 2)
        ring = [bm.verts.new((px, y, zc + pz)) for px, pz in rring(w * cap, h * cap, min(w, h) * cap * .42, 6)]
        if prev:
            for k in range(len(ring)):
                bm.faces.new((prev[k], prev[(k + 1) % len(ring)], ring[(k + 1) % len(ring)], ring[k]))
        else:
            bm.faces.new(ring)
        prev = ring
    bm.faces.new(prev)
    o = new_obj('hs_body', bm, m, hs, 60)
    # espiral: sai da ponta do fone, deita na mesa e volta para a lateral da base
    eixo = [Vector(p) for p in ((-.060, -.104, .052), (-.066, -.128, .034), (-.088, -.140, .010), (-.120, -.128, .0065), (-.140, -.092, .0065), (-.140, -.050, .0065), (-.124, -.024, .009), (-.100, -.014, .012))]
    fino = []
    for k in range(len(eixo) - 1):
        a, b_, c_, d_ = eixo[max(0, k - 1)], eixo[k], eixo[k + 1], eixo[min(len(eixo) - 1, k + 2)]
        for q in range(60):
            t = q / 60
            fino.append(.5 * (2 * b_ + (c_ - a) * t + (2 * a - 5 * b_ + 4 * c_ - d_) * t * t + (3 * b_ - a - 3 * c_ + d_) * t ** 3))
    pts = []
    for k, p in enumerate(fino[:-1]):
        t = (fino[k + 1] - p).normalized()
        lado = t.cross(Vector((0, 0, 1))).normalized()
        cima = lado.cross(t)
        r = .0044 * min(1, k / 14, (len(fino) - 1 - k) / 14)
        w = k * 2 * math.pi / 7
        pts.append(p + lado * math.cos(w) * r + cima * math.sin(w) * r)
    tube('ll_cord', [tuple(p) for p in pts], .0011, m, g, 1, 5)
    return g


# ------------------------------------------------------------- câmera e MP3 --
def camera(P, loc, rz=0):
    g = group('camera', loc, (0, 0, rz), id='camera')
    W, H, D = .098, .062, .030
    loft('ca_body', [(W - .006, H - .006, -D / 2, .010), (W - .0015, H - .0015, -D / 2 + .0016, .012), (W, H, -D / 2 + .0040, .0125), (W, H, D / 2 - .004, .0125), (W - .0015, H - .0015, D / 2 - .0016, .012), (W - .006, H - .006, D / 2, .010)], P['silver'], g, 9).data.transform(Matrix.Translation((0, 0, H / 2)))
    lathe('ca_l1', [(0, 0), (.0235, 0), (.0245, .0012), (.0245, .0065), (.0225, .0078), (.0200, .0078), (.0200, .0145), (.0188, .0158), (.0162, .0158), (.0140, .0120), (.0120, .0112)], P['steel'], g, 60, (.010, -D / 2, .029), (rad(90), 0, 0))
    lathe('ca_l2', [(0, .0142), (.005, .0137), (.0100, .0122), (.0125, .0112)], P['gloss'], g, 40, (.010, -D / 2, .029), (rad(90), 0, 0))
    lathe('ca_l3', [(.0100, .0128), (.0142, .0125), (.0142, .0110)], P['black'], g, 40, (.010, -D / 2, .029), (rad(90), 0, 0))
    fl = rbox('ca_flash', (.017, .0016, .0072), (-.026, -D / 2 - .0002, .049), .0007, mat('flash', '#eef1f4', .16, coat=.6, emit=(1, 1, 1), estr=0), g, 2)
    rbox('ca_vf', (.0085, .0014, .0055), (.010, -D / 2, .0565), .0006, P['gloss'], g, 2)
    cyl('ca_btn', .0065, .0036, (-.030, 0, H + .0012), P['steel'], g, .0009, 28)
    cyl('ca_dial', .0095, .0040, (.026, .001, H + .0010), P['black'], g, .0010, 36)
    decal(g, 'cam', .030, (-.027, -D / 2 - .00025, .0145))
    decal(g, 'cam2', .030, (-.027, -D / 2 - .00025, .0085))
    grip = loft('ca_grip', [(.012, .046, -D / 2 + .002, .005), (.012, .046, -D / 2 - .0024, .005), (.009, .043, -D / 2 - .0036, .004)], P['rubber'], g, 6)
    grip.data.transform(Matrix.Translation((-.0415, 0, H / 2 - .002)))
    rbox('ca_lcd', (.040, .0014, .031), (.008, D / 2 + .0002, .031), .0008, P['gloss'], g, 2)
    tube('ca_strap', [(.049, .002, .045), (.060, .004, .030), (.082, -.012, .006), (.110, -.030, .0035), (.120, -.005, .0035), (.095, .012, .004), (.062, .006, .020), (.049, .004, .044)], .0016, P['cableb'], g)
    return g


def mp3(P, loc, rz=0):
    g = group('mp3', loc, (0, 0, rz), id='mp3')
    blue = mat('mp3blue', '#2a64b8', .28, .35, coat=.4, coat_rough=.1, tile=.05, rmap=f'{GEN}/smudge_arm.png')
    loft('mp_b', [(.024, .080, 0, .006), (.026, .082, .0014, .007), (.026, .082, .0100, .007), (.024, .080, .0124, .006), (.021, .077, .0130, .005)], blue, g, 7, axis='z')
    rbox('mp_l', (.013, .027, .0006), (0, .013, .0130), .0002, P['gloss'], g, 1)
    lathe('mp_ring', [(0, .001), (.0062, .001), (.0074, .0004), (.0076, -.001)], P['chrome'], g, 36, (0, -.018, .0130))
    o = decal(g, 'mp3', .023, (.0098, .012, .01315), (rad(-90), 0, 0))
    o.rotation_euler = (rad(-90), 0, 0)
    o.rotation_euler.rotate_axis('Y', rad(90))
    o.location = (.0092, .012, .01315)
    pts = [(0, -.041, .007), (.004, -.060, .003), (.035, -.075, .0022), (.055, -.040, .0022), (.030, -.005, .0022), (.055, .035, .0022), (.095, .020, .0022), (.090, -.030, .0022), (.115, -.050, .0022)]
    tube('mp_wire', pts, .00085, P['cableb'], g, 8, 3)
    for dx, dy, r in ((.118, -.055, 0), (.104, -.066, 1.1)):
        e = group('ear', (dx, dy, .0072), (rad(80), 0, r), g)
        lathe('eb', [(0, .0052), (.004, .0050), (.0066, .0036), (.0078, .0012), (.0076, -.0010), (.0052, -.0046), (0, -.0056)], P['black'], e, 28)
        cyl('es', .0024, .018, (0, -.009, -.003), P['black'], e, .0008, 16, (rad(90), 0, 0))
    tube('mp_wire2', [(.115, -.050, .0022), (.112, -.054, .003), (.106, -.064, .004)], .00085, P['cableb'], g, 4, 3)
    return g


# ------------------------------------------------------------------- brinquedos --
CUBE = dict(U='#f3f2ec', D='#f2c516', F='#c51f26', B='#ef7413', L='#1c52b8', R='#12924a')


def rubik(P, loc, rz=0):
    """27 peças em nós próprios; o lab gira as camadas de verdade."""
    g = group('cube', loc, (0, 0, rz), id='cube', dyn=1)
    s = .0187
    c = group('cube_core', (0, 0, s * 1.5), parent=g)
    for x in (-1, 0, 1):
        for y in (-1, 0, 1):
            for z in (-1, 0, 1):
                if x == y == z == 0:
                    continue
                q = group(f'cubie_{x}_{y}_{z}', (x * s, y * s, z * s), parent=c, dyn=1)
                ps = [rbox('q', (s - .0004,) * 3, (0, 0, 0), .0013, P['black'], q, 3)]
                for f, ax, sg, on in (('U', 2, 1, z == 1), ('D', 2, -1, z == -1), ('F', 1, -1, y == -1), ('B', 1, 1, y == 1), ('L', 0, -1, x == -1), ('R', 0, 1, x == 1)):
                    if on:
                        m = mat('cube_' + f, CUBE[f], .3, coat=.35, coat_rough=.2, tile=.05, rmap=f'{GEN}/smudge_arm.png')
                        sz = [s * .84] * 3
                        sz[ax] = .0006
                        lo = [0, 0, 0]
                        lo[ax] = sg * (s / 2 - .00005)
                        ps.append(rbox('st', sz, lo, .0002 if False else .00025, m, q, 2))
                o = join(f'cubiem_{x}_{y}_{z}', ps)
                o['dyn'] = 1
    return g


def lava_lamp(P, loc):
    g = group('lava', loc, id='lava')
    m = mat('spun', '#a9acb0', .24, 1.0, tile=.05, rmap=f'{GEN}/smudge_arm.png')
    lathe('lv_base', [(0, 0), (.050, 0), (.0515, .002), (.0505, .006), (.038, .075), (.0355, .085), (.0360, .088), (.0445, .125), (.0452, .128), (.0440, .1292), (.0425, .128), (.030, .095), (0, .092)], m, g, 72)
    lathe('lv_cap', [(.0262, .300), (.0272, .300), (.0275, .303), (.0225, .352), (.0205, .356), (0, .357)], m, g, 64)
    prof = [(0, .100), (.0330, .104), (.0405, .126), (.0425, .150), (.0415, .180), (.0375, .225), (.0320, .265), (.0265, .302), (0, .305)]
    gl = lathe('lava_glass', prof, mat('lava_glass', '#2a0a1e', .05, coat=1, coat_rough=.03), g, 64)
    gl['dyn'] = 1
    decal(g, 'lava', .024, (0, -.0452, .040), (rad(9), 0, 0)) if False else None
    tube('lv_cord', [(.03, .045, .004), (.05, .075, .003), (.09, .085, .003), (.13, .10, -.04)], .0022, P['cableb'], g)
    return g


def cradle(P, loc, rz=0):
    """Pêndulo de Newton: cinco esferas; cada uma pendura num pivô próprio."""
    g = group('cradle', loc, (0, 0, rz), id='cradle')
    rbox('cr_base', (.150, .110, .014), (0, 0, .007), .003, P['gloss'], g, 3)
    H = .150
    for y in (-.042, .042):
        tube('cr_fr', [(-.062, y, .013), (-.062, y, H - .012), (-.058, y, H - .003), (-.050, y, H), (.050, y, H), (.058, y, H - .003), (.062, y, H - .012), (.062, y, .013)], .0026, P['chrome'], g, 5, 5, smooth_pts=False)
    R = .0095
    for i in range(5):
        x = (i - 2) * R * 2.004
        p = group(f'ball_{i}', (x, 0, H), parent=g, dyn=1)
        L = .100
        prof = [(R * math.cos(a), R * math.sin(a)) for a in np.linspace(-math.pi / 2, math.pi / 2, 22)]
        prof[0] = (0, -R); prof[-1] = (0, R)
        o = lathe('bl', prof, P['chrome'], p, 36, (0, 0, -L))
        w = [tube('w', [(0, sy * .042, 0), (0, 0, -L + R)], .00022, P['steel'], p, 1, 1, smooth_pts=False) for sy in (-1, 1)]
    return g


def can(P, loc, rz=0):
    g = group('can', loc, (0, 0, rz), id='can', dyn=1)
    alu = P['steel']
    u = _uv['p']['lata']
    prof = [(.0265, .0095), (.0330, .0165), (.0331, .100), (.0318, .1055), (.0268, .1120)]
    o = lathe('can_wall', prof, None, g, 72)
    me = o.data
    me.materials.append(mat('can_print', (1, 1, 1), .28, .35, tex=f'{GEN}/atlas_p.png', coat=.3, coat_rough=.15))
    l = me.uv_layers.new(name='UVMap')
    for p in me.polygons:
        an = [math.atan2(me.vertices[me.loops[i].vertex_index].co.y, me.vertices[me.loops[i].vertex_index].co.x) for i in p.loop_indices]
        if max(an) - min(an) > math.pi:
            an = [a + 2 * math.pi if a < 0 else a for a in an]
        for i, a in zip(p.loop_indices, an):
            z = me.vertices[me.loops[i].vertex_index].co.z
            t = (a + math.pi) / (2 * math.pi)
            l.data[i].uv = (u[0] + (u[2] - u[0]) * min(1, max(0, t if t <= 1 else t - 1 if t > 1.02 else 1)), u[1] + (u[3] - u[1]) * (z - .0095) / .1025)
    o['fixed_uv'] = True
    lathe('can_bot', [(0, .008), (.020, .002), (.0235, 0), (.0250, .001), (.0265, .0095)], alu, g, 60)
    lathe('can_top', [(.0268, .1120), (.0272, .1138), (.0264, .1150), (.0252, .1146), (.0244, .1100), (.0225, .1092), (0, .1096)], alu, g, 60)
    tab = extrude('tab', [(.0065 * math.cos(a), .0105 * math.sin(a)) for a in np.linspace(0, 2 * math.pi, 28, endpoint=False)], .0011, alu, g, .0004, 2)
    cut(tab, cyl('c', .0038, .01, (0, 0, -.0045), rot=(rad(90), 0, 0), b=.0001, seg=20), b=.0002)
    put(tab, (0, .0045, .1106), (rad(-86), 0, 0))
    rbox('mouth', (.0125, .0150, .0002), (0, -.0115, .1096), .00005, P['hole'], g, 1)
    return g


def paper_ball(loc, r=.030, seed=1, parent=None, name='paper_ball', dyn=True):
    """Papel amassado: icosfera deslocada por dobras em planos aleatórios."""
    rng = random.Random(seed)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=5, radius=1)
    planes = [(Vector((rng.gauss(0, 1), rng.gauss(0, 1), rng.gauss(0, 1))).normalized(), rng.uniform(.74, .97)) for _ in range(150)]
    for v in bm.verts:
        n = v.co.normalized()
        d = min(h / max(.05, n.dot(p)) for p, h in planes if n.dot(p) > .05)
        k = min(1.05, d)
        e = sum(abs(math.sin(n.dot(p) * 11 + i)) for i, (p, _) in enumerate(planes[:9])) * -.022 + .06
        v.co = n * r * (k + e)
    o = new_obj(name, bm, mat('paper_ball', '#ecebe6', .88, tile=.1, normal=f'{GEN}/roller_nor.png', nstr=.6), parent, 24)
    if dyn:
        o['dyn'] = 1
    return put(o, loc)


def bin_(P, loc):
    g = group('bin', loc, id='bin')
    m = mat('mesh_bin', '#26282b', .5, .2, tile=.018, tex=f'{GEN}/grille.png', normal=f'{GEN}/grille_nor.png', two=True)
    lathe('bin_w', [(0, .004), (.104, .004), (.108, .006), (.136, .290)], m, g, 64)
    lathe('bin_r', [(.133, .288), (.1385, .288), (.1395, .294), (.1385, .299), (.134, .299), (.133, .288)], P['black'], g, 64)
    lathe('bin_f', [(.100, 0), (.110, 0), (.1105, .008), (.100, .008)], P['black'], g, 64)
    for i, (x, y, z) in enumerate(((.03, .02, .040), (-.045, .01, .038), (.01, -.05, .042), (0, .03, .088))):
        paper_ball((x, y, z), .034, 20 + i, g, 'binpaper', False)
    return g


def mug(P, loc, rz=0):
    g = group('mug', loc, (0, 0, rz), id='mug')
    m = mat('ceramic', '#24508c', .16, coat=.7, coat_rough=.05)
    lathe('mg', [(0, .004), (.028, .004), (.030, 0), (.033, .001), (.0395, .006), (.0405, .012), (.0405, .090), (.0398, .0935), (.0385, .0945), (.0372, .0930), (.0368, .088), (.0368, .012), (.032, .008), (0, .008)], m, g, 72)
    tube('mh', [(.0395, 0, .076), (.052, 0, .080), (.0675, 0, .068), (.069, 0, .048), (.060, 0, .028), (.0395, 0, .021)], .0052, m, g, 8, 5).scale = (1, 1.35, 1)
    lathe('coffee', [(0, .070), (.0360, .070), (.0368, .0712)], mat('coffee', '#1a0b05', .06, coat=.5), g, 48)
    return g
