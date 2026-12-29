"""Elenco do Duo Lang em 3D. Uso: python cast.py nina idle"""
import sys
from kit import *

SKIN = {'nina': 'b06a43', 'theo': 'efb893', 'iris': 'd99b72', 'leo': '7a4a30'}
INK = '1c1614'


def skull(c):
    """Cabeça: testa ampla, bochecha cheia e queixo mais estreito."""
    x, y, z = c
    low = max(0, -z)
    k = 1 - .2 * low ** 1.8
    x *= k * (1 + .05 * max(0, 1 - abs(z + .28) * 3))
    y *= 1 - .1 * low ** 2
    return Vector((x * .9, y * .92, z * 1.06))


def head(color, material):
    parts = [ball((0, 0, 0), 1, warp=skull, seg=64)]
    parts += [ball((s * .9, .06, -.08), (.13, .19, .25), rot=(0, 0, s * .35)) for s in (-1, 1)]
    parts.append(ball((0, -.98, -.17), (.125, .15, .12)))
    parts.append(ball((0, -.92, -.03), (.075, .09, .2)))
    parts.append(ball((0, .08, -1.12), (.36, .36, .5)))
    return fuse(parts, material, voxel=.028, smooth=9)


def surface(o, x, z, out=0):
    """Ponto da frente da malha em (x, z)."""
    bpy.context.view_layer.update()
    hit, loc, normal, _ = o.ray_cast((x, -4, z), (0, 1, 0))
    return loc + normal * out, normal


def on_face(o, pts, out=.01):
    return [surface(o, x, z, out)[0] for x, z in pts]


def face(o, mood, brow='1c1614', lash=False, thick=1):
    eye = mat(INK, .12, coat=1)
    for s in (-1, 1):
        p, n = surface(o, s * .33, .06)
        if mood == 'blink' or mood == 'happy':
            up = .11 if mood == 'happy' else -.03
            tube(on_face(o, [(s * .33 - .14, .04), (s * .33 - .07, .05 + up), (s * .33 + .07, .05 + up), (s * .33 + .14, .04)], .014), .034, eye)
        else:
            ball(p + n * .005, (.12, .07, .16), eye, rot=(0, 0, s * .3))
            ball(p + Vector((-.035, -.062, .05)), .024, mat('ffffff', .3, glow=1.2))
        if lash:
            tube(on_face(o, [(s * .4, .17), (s * .46, .16), (s * .51, .21)], .012), .02, eye, taper=[1, 1, .4])
        lift = {'happy': .05, 'sad': .02, 'talk': .03}.get(mood, 0)
        tilt = .09 if mood == 'sad' else 0
        pts = [(s * .19, .3 + lift + tilt), (s * .3, .365 + lift + tilt * .5), (s * .42, .36 + lift), (s * .52, .29 + lift - tilt * .4)]
        tube(on_face(o, pts, .012), .036 * thick, mat(brow, .8), taper=[.8, 1.15, 1, .45])
    dark = mat('4a1613', .5)
    if mood in ('talk', 'happy'):
        w, h = (.15, .13) if mood == 'talk' else (.25, .15)
        p, n = surface(o, 0, -.5)
        ball(p + Vector((0, .015, 0)), (w, .05, h), dark, warp=(lambda c: Vector((c.x, c.y, min(c.z, .25)))) if mood == 'happy' else None)
        if mood == 'happy':
            box(p + Vector((0, -.024, .005)), (w * 1.55, .03, .055), mat('ffffff', .3), .02)
        ball(p + Vector((0, -.012, -h * .62)), (w * .6, .035, h * .34), mat('e0675f', .4))
    elif mood == 'sad':
        tube(on_face(o, [(-.16, -.55), (-.08, -.49), (.08, -.49), (.16, -.55)]), .026, dark)
    else:
        tube(on_face(o, [(-.23, -.44), (-.12, -.54), (.12, -.54), (.23, -.44)]), .026, dark, taper=[.6, 1, 1, .6])


def strands(k=26, depth=.02, seed=0):
    """Sulcos de mecha esculpidos no volume do cabelo."""
    def f(c, n):
        a = np.arctan2(c.x, -c.y)
        g = sin(a * k + sin(c.z * 2.2 + seed) * 1.6) * .6 + sin(a * k * .43 + c.z * 3 + seed) * .4
        return c + n * g * depth
    return f


def torso(material, wide=1, depth=.6, detail=None, arms=True):
    """Tronco e braços numa peça só, com ombro caído. A base some fora do quadro."""
    parts = [ball((0, .12, -2.42), (.98 * wide, depth * .86, .82)), ball((0, .12, -3.5), (.96 * wide, depth, 1.7)), ball((0, .1, -1.75), (.5, .4, .36))]
    for s in (-1, 1) if arms else ():
        parts.append(tube([(s * .5 * wide, .1, -2.0), (s * .98 * wide, .1, -2.14), (s * 1.2 * wide, .06, -2.75), (s * 1.24 * wide, -.05, -3.4), (s * 1.2 * wide, -.16, -4.6)], .33))
    return fuse(parts, material, voxel=.045, smooth=22, detail=detail)


def step(edge, soft, v):
    t = max(0, min(1, (v - edge) / soft + .5))
    return t * t * (3 - 2 * t)


def hair(material, line, side, drop, width=1.12, k=22, depth=.02, seed=0, top=1.12, back=1.14):
    """Capacete de cabelo: line(a) é a altura da franja em cada ângulo, side o ângulo
    em que o rosto termina e drop até onde o cabelo desce. O que cai sobre o rosto
    é empurrado para dentro da cabeça, o que deixa um corte limpo e com espessura."""
    def warp(c):
        a = np.arctan2(c.x, -c.y)
        z = c.z
        ring = max(1e-4, (c.x ** 2 + c.y ** 2) ** .5)
        r = ring
        if z < 0:
            t = -z
            r = min(1, (1 - max(0, t - .72) ** 2 * 9) ** .5 if t < 1.05 else 0) if t < .999 else 0
            r *= 1 + .07 * sin(t * pi * .8)
            z = -t * drop
        else:
            z *= top
        wave = sin(a * k + sin(c.z * 2.4 + seed) * 1.3) * .6 + sin(a * k * .41 + c.z * 3 + seed) * .4
        r *= 1 + wave * depth * min(1, ring * 2)
        x, y = c.x / ring * r * width * .93, c.y / ring * r * (back if c.y > 0 else 1.08) * .95
        out = Vector((x, y + .03, z))
        hide = step(0, .1, line(a) - z) * step(0, .16, side - abs(a))
        return out * (1 - .62 * hide)
    o = ball((0, 0, 0), 1, material, seg=260, warp=warp)
    s = o.modifiers.new('s', 'SMOOTH')
    s.iterations = 3
    return o


def nina(mood):
    h = head('', mat(SKIN['nina'], .5, sss=.3))
    face(h, mood, '1a100c', lash=True)
    dark = mat('221619', .4, coat=.3)
    # Chanel com risca de lado: a franja desce do lado esquerdo para o direito.
    hair(dark, lambda a: .56 - .34 * step(.15, .9, -a) + .2 * step(-.1, .5, a) - .25 * step(.55, .5, a), 1.12, 1.2, k=26, depth=.016)
    coat = mat('ffae00', .6, bump=.08, scale=30)
    torso(coat)
    tube([(0, -.53, -2.0), (0, -.62, -2.6), (0, -.62, -3.6)], .022, mat('d98a00', .6))
    scarf = mat('0fa896', .9, bump=.5, scale=80)
    ring = [(sin(a) * .56, .06 - cos(a) * .5, -1.46 + .1 * cos(a) * -1) for a in np.linspace(0, tau, 13)[:-1]]
    tube(ring, .21, scarf, closed=True)
    ring = [(sin(a) * .63, .08 - cos(a) * .56, -1.7 + .06 * sin(a)) for a in np.linspace(0, tau, 13)[:-1]]
    tube(ring, .2, scarf, closed=True)
    box((.4, -.66, -2.16), (.36, .13, .84), scarf, .06, rot=(-.04, -.1, .1))
    strap = mat('2a2f3d', .6)
    for s in (-1, 1):
        tube([(s * .66, -.2, -1.86), (s * .56, -.52, -2.2), (s * .42, -.68, -2.7), (s * .36, -.74, -2.95)], .034, strap)
    body = mat('2b3145', .35, coat=.4)
    box((0, -.84, -3.16), (.92, .32, .58), body, .1)
    box((-.05, -.84, -2.84), (.36, .27, .16), body, .05)
    cyl((0, -1.05, -3.18), .24, .24, mat('e9edf2', .22, metal=.7), rot=(pi / 2, 0, 0))
    cyl((0, -1.17, -3.18), .175, .06, mat('121a2a', .06, coat=1), rot=(pi / 2, 0, 0))
    ball((-.06, -1.2, -3.11), (.05, .012, .05), mat('9fd8ff', .2, glow=.8))
    cyl((.3, -.84, -2.86), .07, .08, mat('ff4d42', .3))


def beard(material, low, k=20, depth=.03, tache=True, seed=1, thick=.12, line=-.3):
    """Barba: casca sobre a metade de baixo do rosto, com a boca livre."""
    def warp(c):
        p = skull(c)
        a = np.arctan2(c.x, -c.y)
        edge = line + .34 * step(.62, .5, abs(a)) - .03 * cos(a * 6)
        cover = step(0, .1, edge - p.z) * step(0, .3, 1.62 - abs(a))
        wave = sin(a * k + c.z * 5 + seed) * .5 + sin(a * k * .5 - c.z * 7) * .5
        mouth = max(0, 1 - ((p.x / .3) ** 2 + ((p.z + .5) / .15) ** 2) ** 2) if c.y < 0 else 0
        grow = 1 + (thick + low * max(0, -c.z - .35) + wave * depth) * cover - .5 * (1 - cover) - .22 * mouth
        return Vector((p.x * grow, p.y * grow, p.z * (1 + (.06 + low) * cover * max(0, -c.z)) if cover > .01 else p.z * .8))
    o = ball((0, 0, 0), 1, material, seg=260, warp=warp)
    s = o.modifiers.new('s', 'SMOOTH')
    s.iterations = 3
    if tache:
        for s in (-1, 1):
            tube([(s * .03, -1.0, -.31), (s * .16, -1.02, -.33), (s * .3, -.95, -.42), (s * .38, -.86, -.54)], .095 if low else .065, material, taper=[.9, 1.05, .8, .3])


def theo(mood):
    h = head('', mat(SKIN['theo'], .5, sss=.4))
    white = mat('f3f1ee', .6, coat=.1)
    face(h, mood, 'e6e2dc', thick=1.35)
    hair(white, lambda a: .52 + .1 * cos(a * 3) - .5 * step(1.0, .35, abs(a)), 1.4, .62, k=18, depth=.03, width=1.1, top=1.16)
    beard(white, .2)
    shirt = mat('fdfdfb', .75, bump=.06, scale=30)
    torso(shirt, 1.06, .66)
    for s in (-1, 1):
        box((s * .27, -.42, -1.72), (.46, .1, .24), shirt, .045, rot=(-.4, s * .5, s * .35))
    green = mat('0b8a74', .72, bump=.15, scale=60)

    def bib(c, n):
        return c
    o = ball((0, .12, -3.55), (.93, .74, 1.42), green, seg=96)
    for s in (-1, 1):
        tube([(s * .5, -.2, -1.86), (s * .53, -.5, -2.2), (s * .5, -.6, -2.6)], .085, green)
        cyl((s * .5, -.66, -2.62), .07, .05, mat('ffc93c', .3, metal=.5), rot=(pi / 2, 0, 0))
    box((0, -.66, -3.2), (.62, .1, .5), mat('0a7563', .72, bump=.15, scale=60), .05)
    box((-.12, -.74, -2.98), (.05, .04, .34), mat('ffc93c', .4), .015)


def iris(mood):
    h = head('', mat(SKIN['iris'], .5, sss=.35))
    white = mat('f7f5f8', .55, coat=.15)
    face(h, mood, 'cfc8cc', thick=.9)
    hair(white, lambda a: .62 - .16 * step(.2, 1, abs(a)) - .62 * step(1.0, .4, abs(a)), 1.42, .8, k=16, depth=.028, width=1.1, top=1.1)
    fuse([ball((0, .2, 1.3), (.46, .44, .4)), ball((.12, .1, 1.42), (.3, .3, .24))], white, voxel=.03, smooth=8, detail=strands(9, .035))
    tube([(cos(a) * .34, .18 + sin(a) * .32, 1.05) for a in np.linspace(0, tau, 11)[:-1]], .075, mat('ff7a45', .5), closed=True)
    frame = mat('26324a', .25, coat=.6)
    for s in (-1, 1):
        c, _ = surface(h, s * .35, .04)
        tube([(s * .35 + cos(a) * .25, c.y - .13 + abs(cos(a)) * .0 + (.05 if cos(a) * s > .5 else 0), .04 + sin(a) * .25) for a in np.linspace(0, tau, 17)[:-1]], .032, frame, closed=True)
        tube([(s * .6, c.y - .06, .1), (s * .86, -.35, .1), (s * .95, .05, .04)], .026, frame)
        ball((s * .93, -.06, -.42), .07, mat('ffc93c', .2, metal=.7))
    c, _ = surface(h, 0, .06)
    tube([(-.11, c.y - .03, .08), (0, c.y - .05, .12), (.11, c.y - .03, .08)], .028, frame)
    coat = mat('7a4df0', .68, bump=.1, scale=34)
    torso(coat, 1.0)
    tube([(0, -.55, -2.0), (0, -.64, -2.6), (0, -.64, -4)], .02, mat('5a32c8', .7))
    for z in (-2.45, -2.95, -3.45):
        cyl((.17, -.68, z), .085, .05, mat('ffc93c', .25, metal=.5), rot=(pi / 2, 0, 0))
    scarf = mat('ff7a45', .9, bump=.45, scale=70)
    for r, z in ((.55, -1.45), (.66, -1.7)):
        tube([(sin(a) * r, .07 - cos(a) * r * .9, z + .05 * cos(a)) for a in np.linspace(0, tau, 13)[:-1]], .2, scarf, closed=True)


def leo(mood):
    h = head('', mat(SKIN['leo'], .48, sss=.25))
    dark = mat('1b1313', .7)
    face(h, mood, '140d0c')
    beard(dark, .0, k=44, depth=.012, thick=.07, line=-.42)
    knit = mat('ff6a3d', .85, bump=.4, scale=70)

    def cap(c):
        a = np.arctan2(c.x, -c.y)
        rib = 1 + .018 * sin(a * 46)
        z = c.z if c.z > 0 else c.z * .25
        slouch = .14 * max(0, z)
        return Vector((c.x * rib * 1.0, c.y * rib * 1.02 + slouch * .8 + .03, z * 1.02 + .5))
    ball((0, 0, 0), 1, knit, seg=220, warp=cap)
    band = [(sin(a) * .97, .03 - cos(a) * 1.0, .52 + .05 * cos(a) * -1) for a in np.linspace(0, tau, 21)[:-1]]
    t = to_mesh(tube(band, .15, None, closed=True))
    for v in t.data.vertices:
        a = np.arctan2(v.co.x, -v.co.y)
        v.co.x *= 1 + .02 * sin(a * 46)
        v.co.y *= 1 + .02 * sin(a * 46)
        v.co.z = .52 + (v.co.z - .52) * 1.3
    add(t, mat('ee5326', .85, bump=.3, scale=70))
    denim = mat('2f63d6', .8, bump=.35, scale=120)
    torso(denim, 1.08, .64, arms=False)
    white = mat('f7f7f4', .8)
    fuse([ball((0, -.2, -2.35), (.36, .36, .95)), ball((0, -.1, -1.62), (.42, .4, .16))], white, voxel=.03, smooth=8)
    for s in (-1, 1):
        box((s * .4, -.52, -2.06), (.3, .1, .72), mat('2550b4', .8, bump=.35, scale=120), .045, rot=(-.12, s * .32, s * .2))
    guitar(mat(SKIN['leo'], .48, sss=.25), denim)


def guitar(skin, sleeve):
    """Violão inclinado, com os dois braços do Leo."""
    root = bpy.data.objects.new('violao', None)
    bpy.context.scene.collection.objects.link(root)
    wood, dark = mat('f0a040', .3, coat=.7), mat('6b3a1e', .45, coat=.3)
    def flat(c, n):
        return Vector((c.x, max(-.15, min(.15, c.y)), c.z))
    fuse([ball((-.42, 0, 0), (.62, .3, .56)), ball((.34, 0, 0), (.46, .3, .43))], wood, voxel=.03, smooth=8, detail=flat, parent=root)
    cyl((.1, -.16, 0), .17, .03, mat('3a2013', .6), .005, rot=(pi / 2, 0, 0), parent=root)
    cyl((.1, -.158, 0), .21, .02, mat('ffe2a6', .4), .005, rot=(pi / 2, 0, 0), parent=root)
    cyl((.1, -.165, 0), .17, .03, mat('3a2013', .6), .005, rot=(pi / 2, 0, 0), parent=root)
    box((1.35, -.13, 0), (1.5, .09, .15), dark, .03, parent=root)
    box((2.22, -.1, 0), (.36, .08, .24), dark, .04, parent=root)
    box((-.62, -.17, 0), (.07, .05, .36), dark, .02, parent=root)
    for k in range(6):
        box((1.0 + k * .2, -.18, 0), (.018, .02, .15), mat('f7d88a', .3, metal=.5), 0, parent=root)
    for k in (-.05, -.017, .017, .05):
        tube([(-.62, -.2, k), (2.1, -.19, k)], .006, mat('fff6e0', .3), parent=root)
    root.rotation_euler = (0, -.36, 0)
    root.location = (-.12, -1.14, -3.1)
    def arm(pts, r=.29):
        fuse([tube(pts, r, taper=[1.15, 1.1, 1, .82])], sleeve, voxel=.035, smooth=8)
    arm([(-.86, .1, -2.12), (-1.28, -.1, -2.7), (-1.22, -.75, -3.35), (-.5, -1.35, -3.12)])
    arm([(.86, .1, -2.12), (1.36, -.1, -2.7), (1.62, -.65, -3.1), (1.12, -1.2, -2.92)])
    fuse([ball((-.3, -1.4, -3.04), (.2, .13, .17)), ball((-.16, -1.38, -3.12), (.12, .08, .07)), ball((-.17, -1.38, -2.99), (.12, .08, .06))], skin, voxel=.02, smooth=5)
    fuse([ball((1.02, -1.28, -2.78), (.16, .14, .17))] + [ball((.92 + i * .09, -1.33, -2.62 + i * .03), (.05, .1, .09)) for i in range(4)], skin, voxel=.02, smooth=4)


CAST = {'nina': nina, 'theo': theo, 'iris': iris, 'leo': leo}


def shoot(who, mood, size=(640, 760), samples=40, threads=4):
    reset()
    CAST[who](mood)
    studio((0, 0, -1), 1.35)
    camera((-1.1, -15, .3), (0, 0, -1.12), lens=95)
    render(f'{who}-{mood}', size, samples, threads=threads)


if __name__ == '__main__':
    who, moods = sys.argv[1], sys.argv[2].split(',')
    draft = len(sys.argv) > 3
    for m in moods:
        shoot(who, m, (400, 475) if draft else (640, 760), 20 if draft else 36, 1 if draft else 4)
