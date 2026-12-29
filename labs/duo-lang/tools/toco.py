"""Toco, o tucano azul que conduz o curso, na linguagem do elenco: massa lisa, olho oval escuro e sobrancelha esculpida.
Uso: python toco.py idle,happy,think,sad,cool,blink [rascunho]"""
import sys

from cast import INK, on_face, surface
from kit import *

BLUE, DEEP, WHITE, CREAM = '1f7cf2', '1557d0', 'fffaf0', 'ffe3b0'
SIDES = 420
ANGLES = np.linspace(0, tau, SIDES, endpoint=False)


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def spline(points, n, soft=0):
    """Catmull-Rom por todos os pontos; `soft` alisa a curva."""
    p = np.array(points, float)
    p = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    at = np.linspace(0, len(points) - 1 - 1e-6, n)
    i = at.astype(int)
    t = (at - i)[:, None]
    a, b, c, d = p[i], p[i + 1], p[i + 2], p[i + 3]
    line = .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)
    for _ in range(soft):
        line[1:-1] = (line[:-2] + 2 * line[1:-1] + line[2:]) / 4
    return line


def skin(grid, paint, material, parent):
    """Malha a partir de uma grade (anéis × lados) de pontos."""
    rows, cols, _ = grid.shape
    faces = [(r * cols + c, (r + 1) * cols + c, (r + 1) * cols + (c + 1) % cols, r * cols + (c + 1) % cols) for r in range(rows - 1) for c in range(cols)]
    mesh = bpy.data.meshes.new('pele')
    mesh.from_pydata(grid.reshape(-1, 3).tolist(), [], faces)
    mesh.update()
    rgba = np.ones((rows * cols, 4), 'f')
    rgba[:, :3] = paint(grid.reshape(-1, 3))
    mesh.color_attributes.new('cor', 'FLOAT_COLOR', 'POINT').data.foreach_set('color', rgba.ravel())
    return add(bpy.data.objects.new('pele', mesh), material, parent=parent)


def group(turn=(0, 0, 0), loc=(0, 0, 0), parent=None):
    o = bpy.data.objects.new('grupo', None)
    bpy.context.scene.collection.objects.link(o)
    o.rotation_euler, o.location, o.parent = turn, loc, parent
    return o


def torso():
    """Cabeça e corpo numa forma só, do alto à barriga: (raio, altura)."""
    shape = spline([(.0, 1.2), (.52, 1.1), (.86, .8), (.98, .38), (.9, -.04), (.64, -.34), (.6, -.58), (.63, -.84), (.46, -1.08), (.0, -1.16)], 460, 420)
    r, z = shape[:, :1], shape[:, 1:]
    return np.stack([r * np.sin(ANGLES), -r * np.cos(ANGLES) * .96, np.repeat(z, SIDES, 1)], -1)


def coat_paint(p):
    x, y, z = p.T
    n = len(p)
    blue = mix(np.tile(rgb(BLUE), (n, 1)), rgb(DEEP), step(.1, -1.1, z) * .6)
    # Máscara do rosto: um lóbulo por olho e as bochechas, unidos sem quina.
    lobes = [np.exp(-(((np.abs(x) - .34) / .34) ** 2 + ((z - .5) / .4) ** 2) * 1.6), np.exp(-((x / .72) ** 2 + ((z - .1) / .32) ** 2) * 1.6)]
    face = step(.262, .278, sum(lobes)) * (y < 0)
    belly = step(1.006, .994, np.hypot(x / .43, (z + .82) / .4)) * (y < 0)
    pale = mix(np.tile(rgb(WHITE), (n, 1)), rgb(CREAM), step(-.3, -.6, z) * .7)
    blush = np.exp(-((np.abs(x) - .62) ** 2 + (z - .14) ** 2) / .014) * (y < 0)
    return mix(blue, mix(pale, rgb('ff8f7c'), blush * .75), np.maximum(face, belly))


def limb(path, wide, deep, color, parent):
    """Massa alongada e lisa: asa e topete."""
    t = 120
    line = spline(path, t)
    way = np.gradient(line, axis=0)
    way /= np.linalg.norm(way, axis=1)[:, None]
    side = np.cross(way, (0, 1, 0))
    side /= np.linalg.norm(side, axis=1)[:, None]
    out = np.cross(side, way)
    # As duas pontas fecham redondas.
    k = np.linspace(0, 1, t)
    close = np.sqrt(np.clip(1 - np.clip((k - .8) / .2, 0, 1) ** 2, 0, 1)) * np.sqrt(np.clip(1 - np.clip((.1 - k) / .1, 0, 1) ** 2, 0, 1))
    w, d = (spline([(0, v) for v in size], t)[:, 1] * close for size in (wide, deep))
    grid = line[:, None] + side[:, None] * np.outer(w, np.cos(ANGLES))[..., None] + out[:, None] * np.outer(d, np.sin(ANGLES))[..., None]
    return skin(grid, lambda p: np.tile(rgb(color), (len(p), 1)), painted('massa', .55, sss=.08), parent)


def bill(tilt, upper, parent):
    """Metade do bico, em seções ovais. A linha da boca sobe na bochecha: é o sorriso."""
    t = np.linspace(0, 1, 260)
    if upper:
        line = spline([(-.72, .14), (-.98, .17), (-1.2, .165), (-1.37, .095), (-1.45, .0)], len(t))
        tall = spline([(0, .18), (0, .2), (0, .185), (0, .14), (0, .07)], len(t))[:, 1]
    else:
        line = spline([(-.72, .11), (-.96, .115), (-1.12, .09), (-1.25, .04), (-1.32, -.0)], len(t))
        tall = spline([(0, .17), (0, .175), (0, .155), (0, .115), (0, .06)], len(t))[:, 1]
    end = np.sqrt(np.clip(1 - np.clip((t - .9) / .1, 0, 1) ** 2, 0, 1))
    tall, wide = tall * end, tall * end * (1.5 if upper else 1.5)
    ring = np.cos(ANGLES)
    ring = np.where(ring < 0, ring * .4, ring) if upper else np.where(ring > 0, ring * .3, ring)
    across = np.outer(wide, np.sin(ANGLES))
    smile = 1.25 * across ** 2 * (1 - t[:, None]) ** .8
    grid = np.stack([across, np.repeat(line[:, :1], SIDES, 1), line[:, 1:] + np.outer(tall, ring) + smile], -1)
    along, height = np.repeat(t, SIDES), np.tile(ring, len(t))

    def paint(p):
        c = np.tile(rgb('ff8412' if upper else 'f7930f'), (len(p), 1))
        c = mix(c, rgb('ffb727'), step(.1, 1, height) * .7 if upper else step(-.2, -1, height) * .3)
        return mix(c, rgb('1d2550'), step(.872, .884, along)) if upper else c
    pivot = group((tilt, 0, 0), (0, -.8, .14), parent)
    return skin(grid - np.array([0, -.8, .14]), paint, painted('bico', .38, coat=.3, sss=.08), pivot)


def face(body, mood, parent):
    ink, glint, deep = mat(INK, .12, coat=1), mat('ffffff', .3, glow=1.4), painted('olho', .1, coat=1)
    x, z = .335, .53
    for s in (-1, 1):
        p, n = surface(body, s * x, z)
        if mood in ('happy', 'blink'):
            up = .17 if mood == 'happy' else -.09
            tube(on_face(body, [(s * x - .17, z - .05), (s * x - .1, z + up), (s * x + .1, z + up), (s * x + .17, z - .05)], .016), .044, ink, parent=parent)
        elif mood != 'cool':
            drift, up = ((.045, .06) if mood == 'think' else (0, -.05) if mood == 'sad' else (0, 0))
            p, n = surface(body, s * x + drift, z + up)
            socket = group((-.1, 0, s * .34), p + n * .004, parent)
            lat = np.linspace(0, pi, 200)[:, None]
            grid = np.stack([.17 * np.sin(lat) * np.sin(ANGLES), -.085 * np.sin(lat) * np.cos(ANGLES), .222 * np.repeat(np.cos(lat), SIDES, 1)], -1)

            def iris(q):
                # Quase preto, com um azul que acende embaixo, como luz atravessando a íris.
                d = np.hypot(q[:, 0] / .13, (q[:, 2] + .02) / .175)
                c = mix(np.tile(rgb('0b0d1c'), (len(q), 1)), rgb('2f86f5'), step(.05, -.17, q[:, 2]) * step(1.02, .8, d) * step(.38, .62, d))
                return c
            skin(grid[::-1], iris, deep, socket)
            ball((-.052, -.068, .088), (.05, .022, .058), glint, parent=socket)
            ball((.056, -.07, -.078), (.022, .014, .025), glint, parent=socket)
        lift, tilt = {'happy': (.06, .02), 'sad': (-.02, .12), 'think': (.07, .02) if s < 0 else (-.03, -.05), 'cool': (.09, .0) if s < 0 else (.03, -.04)}.get(mood, (0, .015))
        brow = [(s * (x - .13), z + .3 + lift + tilt), (s * (x - .03), z + .345 + lift + tilt * .5), (s * (x + .09), z + .33 + lift), (s * (x + .18), z + .26 + lift - tilt * .5)]
        tube(on_face(body, brow, .014), .042, mat('123a94', .6), taper=[.75, 1.15, 1, .5], parent=parent)
    if mood == 'cool':
        shades(body, x, z, parent)


def shades(body, x, z, parent):
    """Óculos com aro grosso, da mesma família dos da Iris."""
    frame = mat('1d2550', .25, coat=.8)
    soft = lambda v: np.sign(v) * abs(v) ** .7
    for s in (-1, 1):
        p, n = surface(body, s * x, z)
        lens = group((-.06, 0, s * .22), p + Vector((s * .02, -.12, .0)), parent)
        tube([(soft(sin(a)) * .285, 0, soft(cos(a)) * .22) for a in np.linspace(0, tau, 40, endpoint=False)], .03, frame, closed=True, parent=lens)
        lat = np.linspace(0, 1, 40)[:, None]
        ex, ez = soft(np.sin(ANGLES)) * .285, soft(np.cos(ANGLES)) * .22
        grid = np.stack([lat * ex, -.04 * (1 - np.repeat(lat, SIDES, 1) ** 2), lat * ez], -1)
        skin(grid, lambda q: mix(np.tile(rgb('0d1330'), (len(q), 1)), rgb('3f6be0'), step(.12, -.2, q[:, 2]) * .75), painted('lente', .06, coat=1), lens)
    a, b = (surface(body, s * .05, z)[0] + Vector((0, -.14, .05)) for s in (-1, 1))
    tube([a, (a + b) / 2 + Vector((0, -.01, .02)), b], .03, frame, parent=parent)


def wing(side, mood, parent):
    """Asa em gota, colada ao corpo; abre quando comemora e vai ao queixo quando pensa."""
    root = (side * .54, -.04, -.44)
    wide, deep = (.13, .19, .22, .16), (.1, .12, .11, .08)
    if mood == 'happy':
        path = [(0, 0, -.06), (side * .28, -.08, .0), (side * .5, -.14, .2), (side * .62, -.18, .46)]
    elif mood == 'think' and side < 0:
        path = [(side * -.14, .1, -.06), (side * .16, -.2, -.12), (side * .1, -.56, -.04), (side * -.1, -.84, .14), (side * -.24, -.92, .3)]
        wide, deep = (.14, .17, .17, .15, .12), (.11, .12, .12, .1, .08)
    else:
        path = [(0, 0, .04), (side * .18, -.05, -.1), (side * .3, -.09, -.28), (side * .36, -.13, -.5)]
    limb(path, wide, deep, DEEP, group((0, 0, 0), root, parent))


def toco(mood):
    turn = {'think': .16, 'happy': .2}.get(mood, .26)
    lean = {'think': .1, 'happy': -.05, 'cool': -.06, 'sad': .03}.get(mood, .035)
    bird = group((.06 if mood == 'sad' else -.05 if mood == 'happy' else 0, lean, turn))
    body = skin(torso(), coat_paint, painted('corpo', .55, sss=.08), bird)
    for path, w in (([(0, .04, 1.05), (-.05, .0, 1.27), (.03, -.08, 1.45), (.22, -.14, 1.49)], .115), ([(-.1, .1, 1.02), (-.22, .1, 1.18), (-.27, .06, 1.33), (-.18, .0, 1.42)], .088), ([(.12, .08, 1.02), (.2, .06, 1.13), (.32, .02, 1.21), (.44, -.02, 1.2)], .08)):
        limb(path, (w * 1.1, w * 1.25, w, w * .5), (w, w, w * .8, w * .45), '3c93ff', bird)
    face(body, mood, bird)
    # Lenço do viajante: esconde o pescoço e dá a cor quente do caderno.
    cloth = mat('ff5a4a', .7, sss=.05)
    tube([(sin(a) * .64, .02 - cos(a) * .62, -.36 + .03 * cos(a)) for a in np.linspace(0, tau, 24, endpoint=False)], .115, cloth, closed=True, parent=bird)
    for dx, dz, w in ((-.13, -.3, .085), (.09, -.26, .075)):
        tube([(.3, -.62, -.4), (.3 + dx * .5, -.72, -.4 + dz * .5), (.3 + dx, -.7, -.4 + dz)], w, cloth, taper=[.8, 1.2, 1], parent=bird)
        ball((.3 + dx, -.7, -.4 + dz), w, cloth, parent=bird)
    ball((.3, -.66, -.37), (.12, .09, .11), cloth, parent=bird)
    for s in (-1, 1):
        wing(s, mood, bird)
        for k in (-1, 0, 1):
            tube([(s * .25, -.2, -1.08), (s * .25 + k * .07, -.38, -1.14), (s * .25 + k * .11, -.5, -1.16)], .07, mat('ff8c1a', .5, sss=.08), taper=[1.1, 1, .85], parent=bird)
            ball((s * .25 + k * .11, -.495, -1.16), .06, mat('ff8c1a', .5, sss=.08), parent=bird)
    gape = {'happy': .5, 'think': .06, 'sad': 0, 'cool': .2}.get(mood, .3)
    bill(-gape * .3, True, bird)
    bill(gape * .72, False, bird)
    if gape > .08:
        ball((0, -.9, .09), (.23, .16, .1), mat('4a1613', .6), parent=bird)
        ball((0, -1.06, .1 - gape * .2), (.15, .2, .05), mat('f0656a', .4, sss=.1), rot=(gape * .7, 0, 0), parent=bird)
    studio((0, 0, 0), .8, key=600, fill=230)
    camera((0, -13, .7), (.0, 0, .15), ortho=2.9)


if __name__ == '__main__':
    draft = len(sys.argv) > 2
    for name in sys.argv[1].split(','):
        reset()
        toco(name)
        render(f'toco-{name}', (440, 440) if draft else (800, 800), 20 if draft else 56, threads=2 if draft else 4)
