"""Computador e periféricos. Frente em -Y, base em z=0, medidas reais em metros."""
import math, random
from lib import *
import teclado
from adesivos import decal, print_quad

rad = math.radians


def plastics():
    G = f'{GEN}/grain_nor.png'
    A = f'{GEN}/smudge_arm.png'
    k = dict(tile=.055, normal=G, rmap=A)
    return dict(
        beige=mat('beige', '#cbbf9f', .52, nstr=.55, **k),
        beige2=mat('beige2', '#b9ad8e', .55, nstr=.55, **k),
        grey=mat('grey', '#8d8f90', .48, nstr=.5, **k),
        silver=mat('silver', '#b4b7ba', .36, .55, nstr=.25, **k),
        black=mat('black', '#17181a', .46, nstr=.5, **k),
        gloss=mat('gloss', '#0d0e10', .12, coat=.6, coat_rough=.06),
        rubber=mat('rubber', '#1b1b1c', .82, tile=.055, normal=G, nstr=.4),
        hole=mat('hole', '#050505', .9),
        chrome=mat('chrome', '#d9dadc', .14, 1.0),
        steel=mat('steel', '#9b9da0', .34, 1.0, tile=.08, rmap=A),
        clear=mat('clear', '#ffffff', .05, alpha=.18),
        cable=mat('cable', '#cfc6b0', .5),
        cableb=mat('cableb', '#161617', .5),
        white=mat('whiteplastic', '#e6e3da', .42, nstr=.35, **k),
        ledg=mat('led_green', '#0d3a16', .3, emit=(.05, 1, .18), estr=0),
        leda=mat('led_amber', '#4a2a05', .3, emit=(1, .45, .04), estr=0),
        ledr=mat('led_red', '#4a0808', .3, emit=(1, .05, .02), estr=0),
        grille=mat('grille', '#2a2b2d', .6, tile=.0112, tex=f'{GEN}/grille.png', normal=f'{GEN}/grille_nor.png'),
    )


def led(name, r, loc, m, parent, square=None):
    """LED em nó próprio: o lab controla a emissão de cada um."""
    if square:
        o = rbox('led_' + name, (square[0], .0016, square[1]), loc, .0004, m, parent, 2)
    else:
        o = cyl('led_' + name, r, .002, loc, m, parent, r * .4, 14, (rad(90), 0, 0))
    o['dyn'] = 1
    return o


def button(name, r, loc, m, parent, depth=.003, dish=True):
    pr = [(0, -.004), (r, -.004), (r, depth - r * .16), (r * .94, depth - r * .05), (r * .82, depth)]
    pr += [(r * .5, depth - .0004), (0, depth - .0007)] if dish else [(0, depth + .0002)]
    o = lathe(name, pr, m, parent, 28, loc, (rad(90), 0, 0))
    o['dyn'] = 1
    return o


# --------------------------------------------------------------- monitor --
def monitor(P, loc, rz=0):
    g = group('monitor', loc, (0, 0, rz), id='monitor')
    b = group('monitor_body', (0, 0, .062), (rad(-3), 0, 0), g)
    cz = .1925
    R = [(.3262, .2462, .016, .010, 0, cz + .022), (.3300, .2500, .002, .012, 0, cz + .022),
         (.3440, .2640, -.0135, .016, 0, cz + .022), (.3465, .2665, -.0152, .017, 0, cz + .022), (.3500, .2700, -.0160, .018, 0, cz + .022),
         (.3900, .3700, -.0160, .016, 0, cz), (.3960, .3760, -.0152, .018, 0, cz), (.4020, .3820, -.0125, .020, 0, cz), (.4045, .3845, -.0085, .021, 0, cz),
         (.4050, .3850, -.004, .021, 0, cz), (.4050, .3850, .036, .021, 0, cz), (.4040, .3840, .0375, .021, 0, cz), (.4000, .3800, .0378, .020, 0, cz),
         (.4000, .3800, .0402, .020, 0, cz), (.4034, .3834, .0406, .021, 0, cz)]
    import numpy as np
    ys = [.0406, .10, .135, .175, .225, .29, .345, .385]
    ws = [.4034, .4015, .394, .372, .336, .302, .288, .280]
    hs = [.3834, .3805, .371, .346, .308, .272, .256, .248]
    for t in np.linspace(.06, .383, 26):
        w, h = np.interp(t, ys, ws), np.interp(t, ys, hs)
        # suaviza os joelhos da interpolação linear
        w = sum(np.interp(t + d, ys, ws) for d in (-.02, -.01, 0, .01, .02)) / 5
        h = sum(np.interp(t + d, ys, hs) for d in (-.02, -.01, 0, .01, .02)) / 5
        R.append((w, h, t, .024 + t * .05, 0, cz + .004 - t * .02))
    w, h, t, r, _, c = R[-1]
    R += [(w - .004, h - .004, t + .004, r, 0, c), (w - .014, h - .014, t + .006, r, 0, c)]
    shell = loft('crt_shell', R, P['beige'], b, 9, cap0=False)
    cutters = []
    for side in (-1, 0, 1):
        for i in range(15):
            y = .15 + i * .0125
            if side == 0:
                cutters.append(rbox('c', (.20, .0042, .05), (0, y, cz + .19 - max(0, y - .15) * .34), .0018, seg=2))
            else:
                cutters.append(rbox('c', (.05, .0042, .13), (side * (.20 - max(0, y - .14) * .34), y, cz), .0018, seg=2))
    cut(shell, join('c', cutters))
    inner = loft('crt_in', [(.38, .36, .05, .02, 0, cz), (.37, .35, .12, .02, 0, cz), (.30, .275, .2, .02, 0, cz), (.26, .23, .37, .02, 0, cz)], P['hole'], b, 5)
    # vidro: calota esférica com raio de 4 m, frente do tubo quase plana como nos 17" de 2004
    bm = bmesh.new()
    nx, nz = 24, 18
    W, H, Rr = .3290, .2490, 4.
    grid = [[bm.verts.new((x, -.0035 + (Rr - math.sqrt(Rr * Rr - x * x - z * z)), z + cz + .022))
             for x in [W * (i / nx - .5) for i in range(nx + 1)]] for z in [H * (j / nz - .5) for j in range(nz + 1)]]
    fs = [bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i])) for j in range(nz) for i in range(nx)]
    uvl = bm.loops.layers.uv.new('UVMap')
    for f in fs:
        for l in f.loops:
            l[uvl].uv = (l.vert.co.x / W + .5, (l.vert.co.z - cz - .022) / H + .5)
    s = new_obj('screen_pc', bm, mat('screen_pc', '#0a0d0c', .07, coat=.4), b, 60)
    s['fixed_uv'] = True
    s['dyn'] = 1
    zb = cz - .164
    btn = button('btn_monitor', .0085, (.150, -.016, zb), P['beige2'], b, .0035)
    btn['id'] = 'monitor_btn'
    led('monitor', .0022, (.130, -.0165, zb), P['ledg'], b)
    for i in range(4):
        rbox('osd', (.017, .005, .0062), (-.030 + i * .0215, -.0165, zb), .0016, P['beige2'], b, 3)
    decal(b, 'osd', .078, (.002, -.0163, zb + .0072))
    decal(b, 'nexview', .056, (-.146, -.0163, zb))
    decal(b, 'flat', .030, (-.172, -.0163, cz + .1745))
    # pé com inclinação e giro
    lathe('crt_base', [(0, 0), (.118, 0), (.1235, .002), (.125, .006), (.1235, .011), (.116, .016), (.070, .0235), (.058, .030), (0, .031)], P['beige'], g, 64, (0, .13, 0)).scale = (1.12, .95, 1)
    lathe('crt_neck', [(0, .02), (.052, .024), (.052, .040), (.070, .058), (.092, .070), (0, .071)], P['beige2'], g, 48, (0, .135, 0))
    tube('crt_cable', [(.05, .37, .13), (.06, .43, .08), (.04, .45, -.02), (-.05, .46, -.22), (-.22, .45, -.42), (-.45, .42, -.48)], .0042, P['cable'], g)
    return g


# ---------------------------------------------------------------- gabinete --
def disc_mesh(name, parent, m_top, m_bot, r=.06, loc=(0, 0, 0)):
    """CD de 120 mm com furo de 15 mm; face de cima usa a arte em UV planar."""
    bm = bmesh.new()
    prof = [(.0075, 0), (.0075, .0012), (.0175, .0012), (.0205, .0012), (.0585, .0012), (r, .0010), (r, .0002), (.0585, 0), (.0205, 0)]
    seg = 72
    cols = [[bm.verts.new((q * math.cos(a), q * math.sin(a), z)) for q, z in prof] for a in [2 * math.pi * i / seg for i in range(seg)]]
    uvl = bm.loops.layers.uv.new('UVMap')
    for i in range(seg):
        A, B = cols[i], cols[(i + 1) % seg]
        for j in range(len(prof)):
            k = (j + 1) % len(prof)
            f = bm.faces.new((A[j], B[j], B[k], A[k]))
            f.material_index = 0 if j in (1, 2, 3, 4) else 1
            for l in f.loops:
                l[uvl].uv = (l.vert.co.x / (2 * r) + .5, l.vert.co.y / (2 * r) + .5)
    o = new_obj(name, bm, m_top, parent, 25)
    o.data.materials.append(m_bot)
    o['fixed_uv'] = True
    o['dyn'] = 1
    return put(o, loc)


def tower(P, loc, rz=0):
    g = group('tower', loc, (0, 0, rz), id='tower')
    W, H, D = .186, .418, .430
    rbox('case', (W, D, H), (0, .012 + D / 2, .010 + H / 2), .0022, P['beige'], g, 3)
    for x in (-.07, .07):
        for y in (.05, .40):
            cyl('foot', .013, .011, (x, y, .0055), P['rubber'], g, .002, 24)
    # painéis laterais com vinco e parafusos
    for s in (-1, 1):
        o = rbox('side', (.0016, D - .022, H - .014), (s * (W / 2 + .0004), .012 + D / 2 + .006, .010 + H / 2), .0007, P['beige'], g, 2)
        v = [rbox('c', (.02, .0032, .040), (s * W / 2, .10 + i * .0085, .10), .0012, seg=2) for i in range(14)]
        v += [rbox('c', (.02, .0032, .040), (s * W / 2, .10 + i * .0085, .152), .0012, seg=2) for i in range(14)]
        cut(o, join('c', v))
        rbox('dark', (.0006, .13, .11), (s * (W / 2 + .0001), .156, .126), .0001, P['hole'], g, 1)
    # frente injetada: contorno arredondado, baias recortadas
    f = loft('front', [(W, H, .014, .006), (W, H, -.010, .010), (W - .002, H - .002, -.0145, .011), (W - .007, H - .007, -.0178, .012), (W - .014, H - .014, -.0190, .011)],
             P['beige'], g, 7)
    f.location = (0, 0, .010 + H / 2)
    top = H + .010
    bays = [(top - .042 - i * .0445) for i in range(3)]
    cs = [rbox('c', (.1496, .06, .0428), (0, 0, z), .0012, seg=2) for z in bays]
    zf = bays[2] - .046
    cs.append(rbox('c', (.1030, .06, .0268), (0, 0, zf), .0012, seg=2))
    f.location = (0, 0, 0)
    f.data.transform(Matrix.Translation((0, 0, .010 + H / 2)))
    cs.append(rbox('c', (.120, .008, .0022), (0, -.019, zf - .030), .001, seg=2))
    for i in range(9):
        cs.append(rbox('c', (.0860, .02, .0034), (0, -.020, .034 + i * .0072), .0016, seg=2))
    cut(f, join('c', cs), b=.0007)
    rbox('frontdark', (.166, .004, .30), (0, .010, .22), .0005, P['hole'], g, 1)
    # baia 1: gravador com bandeja que abre
    z = bays[0]
    cd = group('cdrom', (0, -.0165, z), parent=g, id='cdrom')
    face = rbox('cd_face', (.1486, .012, .0418), (0, .006, 0), .0014, P['beige2'], cd, 3)
    cut(face, rbox('c', (.1335, .04, .0150), (0, 0, .0085), .0012, seg=2), b=.0004)
    rbox('cd_dark', (.134, .001, .0155), (0, .0118, .0085), .0002, P['hole'], cd, 1)
    tray = group('cd_tray', (0, 0, .0085), parent=cd, dyn=1)
    rbox('tray_door', (.1322, .0042, .0138), (0, .0012, 0), .0011, P['beige2'], tray, 3)
    tb = rbox('tray_bed', (.1290, .150, .0078), (0, .078, -.0022), .0012, P['black'], tray, 2)
    cut(tb, cyl('c', .0612, .006, (0, .072, .0012), b=.0001, seg=72), cyl('c2', .0415, .008, (0, .072, 0), b=.0001, seg=56), rbox('c3', (.030, .10, .03), (0, .105, 0), .004), b=.0005)
    lathe('spindle', [(0, 0), (.0072, 0), (.0072, .0016), (.0066, .0024), (0, .0026)], P['chrome'], tray, 28, (0, .072, -.0010))
    group('cd_socket', (0, .072, .0003), parent=tray)
    b = rbox('btn_eject', (.0120, .005, .0052), (.0600, .0002, -.0108), .0012, P['beige'], cd, 3)
    b['dyn'] = 1
    b['id'] = 'cd_eject'
    led('cd', 0, (.0440, -.0002, -.0108), P['ledg'], cd, (.0060, .0024))
    cyl('jack', .0033, .003, (-.064, .0005, -.0108), P['hole'], cd, .0003, 20, (rad(90), 0, 0))
    lathe('jackring', [(.0030, 0), (.0043, 0), (.0043, .0012), (.0038, .0018), (.0030, .0016)], P['chrome'], cd, 24, (-.064, .0002, -.0108), (rad(90), 0, 0))
    vol = cyl('cdvol', .0042, .004, (-.050, -.0004, -.0108), P['beige'], cd, .0006, 24, (rad(90), 0, 0))
    decal(cd, 'cdrw', .030, (-.018, -.0003, -.0112))
    # baia 2 vazia e baia 3 com tampa
    for z in bays[1:]:
        rbox('blank', (.1484, .012, .0416), (0, -.0112, z), .0014, P['beige'], g, 3)
        rbox('blankline', (.112, .0006, .0012), (0, -.0174, z - .0125), .0002, P['beige2'], g, 1)
    # disquete
    fd = group('floppy', (0, -.0165, zf), parent=g, id='floppy')
    fc = rbox('fd_face', (.1018, .012, .0254), (0, .006, 0), .0012, P['beige2'], fd, 3)
    cut(fc, rbox('c', (.0922, .05, .0038), (0, 0, .0042), .0008, seg=2), rbox('c2', (.028, .010, .0125), (0, -.0005, .0040), .0035, seg=3), b=.0004)
    rbox('fd_dark', (.0930, .02, .0044), (0, .0165, .0042), .0002, P['hole'], fd, 1)
    flap = rbox('fd_flap', (.0912, .0008, .0033), (0, .0046, .0042), .0002, P['black'], fd, 1)
    e = rbox('btn_fd', (.0128, .006, .0058), (.0372, -.0006, -.0072), .0012, P['beige'], fd, 3)
    e['dyn'] = 1
    e['id'] = 'floppy_eject'
    led('floppy', 0, (-.0385, -.0002, -.0072), P['ledg'], fd, (.0052, .0022))
    group('fd_socket', (0, .0, .0042), parent=fd)
    # painel de controle
    zp = zf - .062
    lathe('pwr_ring', [(.0150, -.004), (.0205, -.004), (.0205, .0012), (.0195, .0024), (.0172, .0026), (.0156, .0010), (.0150, -.002)], P['silver'], g, 56, (0, -.0190, zp), (rad(90), 0, 0))
    pb = button('btn_power', .0146, (0, -.0188, zp), P['beige2'], g, .0024)
    pb['id'] = 'power'
    decal(pb, 'power', .0105, (0, 0, .0021), rot=(rad(-90), 0, 0))
    rs = button('btn_reset', .0046, (.0370, -.0190, zp), P['beige2'], g, .0018)
    rs['id'] = 'reset'
    led('power', .0021, (-.0345, -.0193, zp + .0045), P['ledg'], g)
    led('hdd', .0021, (-.0345, -.0193, zp - .0045), P['leda'], g)
    decal(g, 'leds', .016, (-.0465, -.0192, zp))
    decal(g, 'badge', .030, (-.060, -.0192, .118))
    decal(g, 'nexusxp', .026, (.060, -.0192, .116))
    # traseira: fonte, grade e chapas
    rbox('psu', (.150, .003, .086), (0, .4425, top - .060), .0008, P['steel'], g, 2)
    lathe('fanhole', [(0, 0), (.036, 0)], P['hole'], g, 40, (-.02, .4442, top - .06), (rad(-90), 0, 0))
    for r_ in (.010, .018, .026, .034):
        tube('grill', [((r_ * math.cos(a)) - .02, .446, top - .06 + r_ * math.sin(a)) for a in [i * math.pi / 8 for i in range(16)]], .0008, P['chrome'], g, 3, 2, True)
    rbox('io', (.045, .002, .150), (.055, .4425, .22), .0006, P['steel'], g, 2)
    tube('pwr_cable', [(.045, .445, top - .05), (.05, .49, top - .08), (.05, .50, .15), (.10, .49, -.15), (.22, .46, -.45)], .0038, P['cableb'], g)
    return g


# ----------------------------------------------------------------- teclado --
def keyboard(P, loc, rz=0):
    g = group('keyboard', loc, (0, 0, rz), id='keyboard')
    U = teclado.U
    KW, KH = teclado.W * U, teclado.H * U
    tilt = group('kb_tilt', (0, 0, .004), (rad(4.5), 0, 0), g)
    W, D = KW + .024, KH + .034
    body = loft('kb_body', [(W - .006, D - .006, 0, .010), (W, D, .003, .012), (W, D, .012, .012), (W - .0015, D - .0015, .0155, .012), (W - .005, D - .005, .0172, .012)],
                P['beige'], tilt, 7, axis='z')
    x0, y0 = -KW / 2, KH / 2 - .004
    wells = [(-.05, -.05, 1.1, 1.1), (1.95, -.05, 4.1, 1.1), (6.45, -.05, 4.1, 1.1), (10.95, -.05, 4.1, 1.1), (15.2, -.05, 3.1, 1.1), (-.05, 1.35, 15.1, 5.1), (15.2, 1.35, 3.1, 2.1), (15.2, 5.35, 3.1, 1.1), (16.2, 4.35, 1.1, 1.2), (18.45, 1.35, 4.1, 5.1)]
    cs = [rbox('c', (w * U, h * U, .02), (x0 + (x + w / 2) * U, y0 - (y + h / 2) * U, .0205), .0015, seg=2) for x, y, w, h in wells]
    cut(body, *cs, b=.0005)
    rbox('kb_plate', (KW, KH, .001), (0, -.004, .0102), .0002, P['hole'], tilt, 1)
    keymat = mat('keys', (1, 1, 1), .5, tex=f'{GEN}/keys.png', normal=None)
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new('UVMap')
    # perfil escultural: cada fileira tem altura e inclinação próprias
    prof = {0: (.0085, 7), 1.4: (.0088, 7), 2.4: (.0078, 4), 3.4: (.0072, 0), 4.4: (.0076, -4), 5.4: (.0078, -6)}
    for k in teclado.K:
        w, d = k['w'] * U - .0012, k['h'] * U - .0012
        cx, cy = x0 + (k['x'] + k['w'] / 2) * U, y0 - (k['y'] + k['h'] / 2) * U
        hgt, ang = prof[k['y']]
        ins = .0056 if min(w, d) > .02 else .0052
        prev = None
        for (a, bb, z, r) in ((0, 0, 0, .0010), (.0004, .0004, .0012, .0014), (ins * .86, ins * .80, hgt * .88, .0024), (ins * .98, ins * .94, hgt * .965, .0027), (ins * 1.16, ins * 1.14, hgt, .0028),
                              (ins * 1.9, ins * 1.9, hgt - .0002, .0026), (min(w, d) * .82, min(w, d) * .82, hgt - .00055, .001)):
            ring = []
            for px, py in rring(w - a, d - bb, r, 4):
                zt = z + (math.tan(rad(ang)) * (py) if z > hgt * .5 else 0)
                ring.append(bm.verts.new((cx + px, cy + py + (.0006 if z > hgt * .5 else 0), .0125 + zt)))
            if prev:
                for i in range(len(ring)):
                    j = (i + 1) % len(ring)
                    bm.faces.new((prev[i], prev[j], ring[j], ring[i]))
            prev = ring
        bm.faces.new(prev)
    for f in bm.faces:
        for l in f.loops:
            l[uvl].uv = ((l.vert.co.x - x0) / KW, 1 - (y0 - l.vert.co.y) / KH)
    ks = new_obj('kb_keys', bm, keymat, tilt, 40)
    ks['fixed_uv'] = True
    ks['dyn'] = 1
    ks['lit'] = 1
    for i in range(3):
        o = cyl('led_kb%d' % i, .0016, .001, (x0 + (19 + i * 1.25) * U, y0 - .55 * U, .0176), P['ledg'], tilt, .0004, 12)
        o['dyn'] = 1
    decal(tilt, 'kbleds', .062, (x0 + 20.25 * U, y0 - .16 * U, .01735), rot=(rad(-90), 0, 0))
    decal(tilt, 'nexus_small', .030, (x0 + 21.3 * U, y0 - .90 * U, .01735), rot=(rad(-90), 0, 0))
    tube('kb_cable', [(-.05, .078, .012), (-.06, .115, .006), (-.10, .20, .004), (-.17, .30, .004), (-.25, .38, .003), (-.30, .52, .003)], .0021, P['cable'], g)
    return g


# ------------------------------------------------------------------- mouse --
def mouse(P, loc, rz=0):
    g = group('mouse', loc, (0, 0, rz), id='mouse', dyn=1)
    # seções por altura: base larga, dorso em arco
    rings = []
    import numpy as np
    L, W = .118, .062
    N, M = 40, 22
    bm = bmesh.new()
    top = []
    for j in range(M + 1):
        v = j / M
        ring = []
        for i in range(N):
            a = 2 * math.pi * i / N
            ex = 2.6
            c, s = math.cos(a), math.sin(a)
            rr = (abs(c) ** ex + abs(s) ** ex) ** (-1 / ex)
            k = math.sin(v * math.pi / 2)
            shrink = math.cos(v * math.pi / 2) ** .62 if v < 1 else 0
            y = rr * s * L / 2 * shrink
            wloc = W / 2 * (1 - .10 * math.exp(-((y + .004) / .022) ** 2))
            x = rr * c * wloc * shrink
            zmax = .0375 * (1 - ((y - .012) / .098) ** 2)
            ring.append(bm.verts.new((x, y, .002 + k ** 1.15 * zmax)))
        top.append(ring)
    for j in range(M):
        for i in range(N):
            k = (i + 1) % N
            bm.faces.new((top[j][i], top[j][k], top[j + 1][k], top[j + 1][i]))
    bm.faces.new(top[0])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    b = new_obj('mouse_body', bm, P['beige'], g, 50)
    groove = [rbox('c', (.0009, .060, .06), (0, -.045, .040), .0002, seg=1), rbox('c', (.09, .0010, .06), (0, -.0135, .045), .0002, seg=1, rot=(rad(-8), 0, 0)),
              rbox('c', (.0105, .026, .05), (0, -.037, .040), .004, seg=3), rbox('c', (.12, .20, .0010), (0, 0, .0095), .0002, seg=1)]
    cut(b, *groove)
    lathe('wheel', [(0, -.0036), (.0092, -.0036), (.0106, -.0024), (.0108, 0), (.0106, .0024), (.0092, .0036), (0, .0036)], P['rubber'], g, 36, (0, -.037, .0225), (0, rad(90), 0))['dyn'] = 1
    rbox('mdark', (.013, .030, .012), (0, -.037, .012), .002, P['hole'], g, 1)
    lathe('mglow', [(0, 0), (.012, 0)], mat('mouse_glow', '#200303', .4, emit=(1, .04, .02), estr=0), g, 20, (0, -.012, .0012))
    decal(g, 'nexus_small', .017, (0, .030, .0378), rot=(rad(-96), 0, 0))
    c = tube('mouse_cable', [(0, -.058 + .117 * 0, .010), (0, -.066, .008)], .0019, P['cable'], g)
    return g


def mousepad(P, loc, rz=0):
    g = group('mousepad', loc, (0, 0, rz))
    o = loft('pad', [(.234, .196, 0, .012), (.235, .197, .0008, .012), (.235, .197, .0040, .012), (.2342, .1962, .0046, .012), (.233, .195, .0048, .012)], P['rubber'], g, 8, axis='z', cap1=True)
    print_quad(g, 'mousepad', .230, .192, (0, 0, .00492), (rad(-90), 0, 0))
    return g


# ------------------------------------------------------------------- caixas --
def speaker(P, name, loc, rz=0, knob=False):
    g = group(name, loc, (0, 0, rz), id=name)
    W, H, D = .088, .205, .110
    loft('sp_body', [(W - .010, H - .010, D, .008), (W - .002, H - .002, D - .006, .012), (W, H, D - .012, .014), (W, H, .010, .014), (W - .001, H - .001, .004, .014), (W - .005, H - .005, .0008, .013), (W - .012, H - .012, 0, .012)],
         P['beige'], g, 8).data.transform(Matrix.Translation((0, 0, H / 2)))
    loft('sp_grille', [(W - .020, .128, .002, .010), (W - .020, .128, -.0022, .010), (W - .023, .125, -.0042, .010), (W - .030, .118, -.0056, .009)], P['grille'], g, 8).data.transform(Matrix.Translation((0, 0, .130)))
    lathe('sp_ring', [(.034, -.001), (.0375, -.001), (.0375, .0024), (.0362, .0036), (.034, .0030)], P['silver'], g, 56, (0, -.0040, .108), (rad(90), 0, 0)).scale = (.82, .82, 1)
    zc = .036
    if knob:
        kn = lathe('knob', [(0, .013), (.0098, .013), (.0108, .0118), (.0116, 0), (0, 0)], P['silver'], g, 40, (.014, 0, zc), (rad(90), 0, 0))
        kn['dyn'] = 1
        led('speaker', .0018, (-.020, -.0004, zc), P['ledg'], g)
        decal(g, 'volume', .020, (.014, -.0003, zc - .0175))
    decal(g, 'somax', .026, (0 if not knob else -.018, -.0003, .0135 if knob else zc))
    tube('sp_cable', [(0, D - .002, .03), (0, D + .03, .008), (.02 * (1 if knob else -1), D + .06, .003), (0, D + .12, .003)], .0016, P['cable'], g)
    return g


# -------------------------------------------------------------------- modem --
def modem(P, loc, rz=0):
    g = group('modem', loc, (0, 0, rz), id='modem')
    W, D, H = .158, .118, .030
    loft('mo_body', [(W - .010, D - .010, 0, .012), (W - .002, D - .002, .003, .015), (W, D, .007, .016), (W, D, .021, .016), (W - .004, D - .004, .0265, .016), (W - .012, D - .012, .0292, .015), (W - .022, D - .022, .0300, .012)],
         P['white'], g, 9, axis='z')
    for i in range(9):
        rbox('mv', (.074, .0022, .0012), (0, -.012 + i * .0062, .0299), .0005, P['grey'], g, 2)
    loft('mo_front', [(.128, .0125, -.0570, .004), (.128, .0125, -.0592, .004), (.126, .0110, -.0598, .004)], P['gloss'], g, 6).data.transform(Matrix.Translation((0, 0, .0142)))
    for i, n in enumerate(('pwr', 'adsl', 'net', 'lan')):
        led('modem_' + n, 0, (-.044 + i * .029, -.0601, .0165), P['ledg'], g, (.0060, .0020))
    decal(g, 'modem', .116, (0, -.06005, .0118))
    decal(g, 'velox', .040, (-.038, -.040, .03015), rot=(rad(-90), 0, 0))
    tube('mo_cable', [(.03, .058, .012), (.03, .085, .010), (.05, .12, .002), (.10, .15, -.05), (.12, .16, -.3)], .0022, P['cableb'], g)
    tube('mo_cable2', [(-.03, .058, .012), (-.03, .085, .010), (-.08, .11, .002), (-.20, .13, .003)], .0025, mat('cable_blue', '#1f4f9c', .45), g)
    return g


# ------------------------------------------------------------------- webcam --
def webcam(P, loc, rz=0):
    g = group('webcam', loc, (0, 0, rz), id='webcam')
    import numpy as np
    r = .024
    pr = [(r * math.cos(a), r * math.sin(a)) for a in np.linspace(-math.pi / 2, math.pi / 2, 26)]
    pr[0] = (0, -r); pr[-1] = (0, r)
    lathe('wc_ball', pr, P['silver'], g, 40, (0, 0, .044), (rad(90), 0, 0))
    lathe('wc_ring', [(.0085, .020), (.0145, .0195), (.0150, .0225), (.0130, .0262), (.0095, .0268), (.0085, .0245)], P['black'], g, 44, (0, 0, .044), (rad(90), 0, 0))
    lathe('wc_lens', [(0, .0252), (.004, .0249), (.0078, .0236), (.0088, .0230)], P['gloss'], g, 32, (0, 0, .044), (rad(90), 0, 0))
    lathe('wc_foot', [(0, 0), (.026, 0), (.0285, .002), (.027, .0055), (.013, .0125), (.0095, .022), (0, .024)], P['black'], g, 44)
    led('webcam', .0014, (.0, -.0145, .0615), P['ledg'], g)
    return g


# ---------------------------------------------------------------- impressora --
def printer(P, loc, rz=0):
    g = group('printer', loc, (0, 0, rz), id='printer')
    W, D, H = .420, .235, .150
    b = loft('pr_body', [(W - .012, D - .012, 0, .018), (W, D, .006, .024), (W, D, .098, .024), (W - .004, D - .004, .112, .024), (W - .018, D - .018, .126, .024), (W - .034, D - .034, .131, .022)], P['beige'], g, 9, axis='z')
    cut(b, rbox('c', (.300, .16, .058), (-.022, -.10, .045), .006, seg=3), rbox('c2', (.262, .035, .06), (-.022, .062, .125), .003, seg=2), b=.0012)
    rbox('pr_dark', (.298, .10, .056), (-.022, .02, .045), .001, P['hole'], g, 1)
    lid = loft('pr_lid', [(.330, .125, .1305, .014), (.332, .127, .1330, .015), (.330, .125, .1372, .015), (.322, .117, .1392, .014)], P['grey'], g, 8, axis='z')
    lid.data.transform(Matrix.Translation((-.022, -.028, 0)))
    cyl('pr_roller', .0065, .28, (-.022, -.055, .058), P['rubber'], g, .001, 24, (0, rad(90), 0))
    tr = rbox('pr_out', (.270, .130, .0042), (-.022, -.165, .0185), .0018, P['grey'], g, 3, (rad(3), 0, 0))
    rbox('pr_outlip', (.270, .006, .010), (-.022, -.229, .0185), .002, P['grey'], g, 3)
    sup = rbox('pr_sup', (.240, .0035, .165), (-.022, .092, .205), .0016, P['grey'], g, 3, (rad(-14), 0, 0))
    st = group('pr_stack', (-.022, .083, .205), (rad(-14), 0, 0), g)
    rbox('sheets', (.210, .003, .240), (0, 0, .012), .0003, mat('paper', '#efeee9', .85, two=True), st, 1)
    ppm = mat('print_page', '#f4f3ee', .85, two=True)
    page = quad('page', .210, .297, (0, 0, 0), ppm, group('page_pivot', (-.022, -.055, .050), (rad(-90), 0, 0), g, dyn=1))
    page['dyn'] = 1
    for i, n in enumerate(('pr_btn1', 'pr_btn2')):
        rbox(n, (.020, .010, .0045), (.172, -.060 + i * .022, .1335), .0018, P['grey'], g, 3)
    o = cyl('led_printer', .0022, .002, (.172, -.082, .1318), P['ledg'], g, .0006, 14)
    o['dyn'] = 1
    decal(g, 'jato', .078, (-.150, -.1180, .1075))
    return g


# ------------------------------------------------------------ mídias soltas --
FD_COL = dict(trabalho='#20242c', boot='#7c2026', secreto='#c79a1b')


def floppy_disk(P, kind, loc, rot, parent=None):
    g = group('disk_' + kind, loc, rot, parent, id='disk_' + kind, dyn=1)
    m = mat('fd_' + kind, FD_COL[kind], .48, tile=.055, normal=f'{GEN}/grain_nor.png', nstr=.5, rmap=f'{GEN}/smudge_arm.png')
    o = [(-.045, -.047), (.045, -.047), (.045, .0425), (.0405, .047), (-.045, .047)]
    b = extrude('fd', o, .0033, m, g, .0004, 2, rot=(rad(-90), 0, 0))
    b.data.transform(Matrix.Rotation(rad(-90), 4, 'X') @ Matrix.Identity(4))
    b.rotation_euler = (0, 0, 0)
    cut(b, rbox('c', (.058, .034, .0009), (.0, .031, .00185), .0002, seg=1), rbox('c', (.070, .052, .0005), (0, -.021, .00180), .0002, seg=1), rbox('c', (.0042, .0042, .01), (-.0395, -.0405, 0), .0003, seg=1))
    sh = rbox('fd_shutter', (.0480, .0312, .0039), (.004, .0322, 0), .0004, P['steel'], g, 2)
    cut(sh, rbox('c', (.0118, .0240, .01), (-.011, .0315, 0), .0006, seg=2))
    print_quad(g, 'fd_' + kind, .0690, .0510, (0, -.0210, .00172), (rad(-90), 0, 0))
    lathe('hub', [(0, 0), (.0125, 0)], P['steel'], g, 28, (0, -.002, -.00172), (rad(180), 0, 0))
    return g


def rainbow():
    return mat('disc_back', '#c9ccd2', .12, 1.0)


def cd(P, kind, loc, rot=(0, 0, 0), parent=None):
    g = group('disc_' + kind, loc, rot, parent, id='disc_' + kind, dyn=1)
    disc_mesh('disc', g, mat('art_' + kind, (1, 1, 1), .22, tex=f'{GEN}/disc_{kind}.png', coat=.5, coat_rough=.08), rainbow())
    return g


def jewel(P, art, loc, rot, parent=None, thick=.0104):
    """Caixinha de CD em pé, lombada para -Y."""
    g = group('jewel', loc, rot, parent)
    rbox('jw', (thick, .142, .125), (0, .071, .0625), .0008, mat('jewel', '#d6dade', .08, alpha=.35), g, 2)
    rbox('jwin', (thick * .55, .136, .118), (0, .0705, .0625), .0004, P['black'], g, 1)
    return g


def cd_spindle(P, loc):
    g = group('spindle', loc, id='spindle')
    cyl('spb', .0665, .010, (0, 0, .005), P['black'], g, .002, 64)
    m = rainbow()
    for i in range(14):
        rr = .0600
        lathe('spd', [(.0075, 0), (rr, 0), (rr, .0011), (.0075, .0011), (.0075, 0)], m, g, 56, (random.uniform(-.0004, .0004), random.uniform(-.0004, .0004), .0105 + i * .0013))
    cyl('sprod', .0070, .062, (0, 0, .040), P['black'], g, .002, 24)
    return g


def strip(P, loc, rz):
    g = group('strip', loc, (0, 0, rz))
    b = loft('st', [(.060, .30, 0, .008), (.062, .302, .003, .009), (.062, .302, .030, .009), (.058, .298, .036, .008)], P['beige'], g, 6, axis='z')
    cs = []
    for i in range(5):
        for dx, dy in ((-.0095, 0), (.0095, 0), (0, .009)):
            cs.append(cyl('c', .0026, .02, (dx, -.095 + i * .046 + dy, .036), b=.0001, seg=12))
    cut(b, join('c', cs))
    o = rbox('st_sw', (.016, .022, .008), (0, .128, .037), .002, mat('switch_red', '#a3130f', .3, emit=(1, .1, .05), estr=.5), g, 3, (rad(8), 0, 0))
    for i in (0, 1, 3):
        rbox('plug', (.030, .026, .030), (0, -.095 + i * .046, .052), .005, P['cableb'], g, 3)
        tube('pc', [(0, -.095 + i * .046, .066), (.0, -.095 + i * .046, .085), (.06, -.08 + i * .05, .06), (.12, .02 * i, .006), (.22, .10 + .03 * i, .006)], .0034, P['cableb'], g)
    return g
