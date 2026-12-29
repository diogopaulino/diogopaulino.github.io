"""Monta as cabeças. Origem = base do pescoço (o ponto N dos corpos); frente = -Y."""
import bpy, sys, os, math, glob
import numpy as np
from mathutils import Vector as V
from corpo import pts, grava, centros, ilhas, corta, abre, acha, tira, cor, tinge, forro, ss


def move(obs, d=(0, 0, 0), k=1.0, giro=0.0, eixo=(0, 0), z0=None, z1=None):
    """Gira em Z ao redor de eixo (graus; com z0..z1 a torção entra aos poucos), escala e translada."""
    for o in obs:
        p = pts(o)
        a = math.radians(giro) * (np.ones(len(p)) if z0 is None else ss(z0, z1, p[:, 2]))
        x, y = p[:, 0] - eixo[0], p[:, 1] - eixo[1]
        p[:, 0], p[:, 1] = eixo[0] + x * np.cos(a) - y * np.sin(a), eixo[1] + x * np.sin(a) + y * np.cos(a)
        grava(o, p * k + np.array(d))


def importa(blend, filtro=None):
    with bpy.data.libraries.load(os.path.abspath(f'prep/{blend}.blend')) as (a, b):
        b.objects = [n for n in a.objects if filtro is None or any(n.startswith(k) for k in filtro)]
    r = [o for o in b.objects if o.type == 'MESH']
    for o in r:
        bpy.context.scene.collection.objects.link(o)
    return r


def pescoco(rx=.062, ry=.07, topo=.1, fundo=-.085, y=.01, rgb=(.012, .012, .014)):
    """Malha preta que liga o elmo ao colarinho."""
    n, prof = 40, [(.9, fundo), (1.0, fundo * .45), (1, 0), (1, topo)]
    vs = [(rx * r * math.cos(2 * math.pi * i / n), y + ry * r * math.sin(2 * math.pi * i / n) + (.02 if z < 0 else 0), z) for r, z in prof for i in range(n)]
    fs = [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(len(prof) - 1) for i in range(n)]
    me = bpy.data.meshes.new('pescoco')
    me.from_pydata(vs, [], fs)
    for f in me.polygons:
        f.use_smooth = True
    me.uv_layers.new(name='UV0')
    o = bpy.data.objects.new('pescoco', me)
    bpy.context.scene.collection.objects.link(o)
    cor(o, 'malha', rgb, .9)
    return o


def rosto(tint=(1, 1, 1), barba=False):
    """Cabeça do hoplita sem o elmo, já de frente, com a origem no pescoço."""
    obs = importa('hoplita', ['Body_low', 'Eyes'] + (['Beard'] if barba else []))
    corta(acha(obs, 'Body_low')[0], lambda c: (c[:, 2] < 1.45) | (np.hypot(c[:, 0], c[:, 1]) > .16))
    move(obs, (0, -.02, -1.50), 1, -14.5, (.01, -.01), 1.46, 1.58)
    for o in obs:
        if not o.name.startswith('Eyes'):
            tinge(o, tint)
    return obs


def cosmo():
    obs = abre('capacete')
    move(obs, (.026, .01, 0))
    bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32, radius=1)
    v = bpy.context.object
    v.data.uv_layers[0].name = 'UV0'
    p = pts(v) * np.array((.165, .188, .165)) + np.array((0, .02, .245))
    grava(v, p)
    bpy.ops.object.shade_smooth()
    cor(v, 'visor', (.9, .52, .16), .06, 1.)
    corta(v, lambda c: c[:, 1] > .0)
    obs.append(v)
    move(obs, (0, 0, -.045), .8)
    return obs


def cavaleiro():
    obs = abre('cavaleiro')
    tira(obs, *[o.name for o in obs if not o.name.startswith(('helmet_', 'eyes_'))])
    # o elmo olha para a esquerda dele: volta para a frente
    move(obs, (-.065, -.02, -1.565), 1, 19, (.07, -.01))
    obs.append(pescoco(.06, .07, .08))
    return obs


def samurai():
    obs = abre('kabuto')
    r = rosto((.5, .42, .38))
    move(obs, (0, .0, -.03), .93)
    move(r, (0, .035, .02), .97)
    corta(acha(r, 'Body_low')[0], lambda c: (c[:, 2] < -.02) & (np.hypot(c[:, 0], c[:, 1] - .03) > .085))
    return obs + r


def viking():
    obs = abre('viking')
    h = max(obs, key=lambda o: pts(o)[:, 2].max())
    for o in list(obs):
        if o is not h:
            tira(obs, o.name)
    move([h], (0, -.03, -1.53), 1)
    b = importa('barbudo')
    corta(max(b, key=lambda o: len(o.data.vertices)), lambda c: (c[:, 2] < .05) | (c[:, 2] > .288) | (np.hypot(c[:, 0], c[:, 1] - .03) > .125))
    move(b, (0, -.03, -.10), 1.02)
    corta(max(b, key=lambda o: len(o.data.vertices)), lambda c: (c[:, 2] < .0) & (np.hypot(c[:, 0], c[:, 1] - .01) > .082))
    return obs + b


def cowboy():
    bpy.ops.wm.open_mainfile(filepath=os.path.abspath('prep/cowboy_pose.blend'))
    obs = [o for o in bpy.data.objects if o.type == 'MESH']
    o = obs[0]
    p = pts(o)
    dx = float((p[p[:, 2] < .5][:, 0].min() + p[p[:, 2] < .5][:, 0].max()) / 2)
    p[:, 0] -= dx
    grava(o, p)
    corta(o, lambda c: ~((c[:, 2] > 1.49) & (np.hypot(c[:, 0], c[:, 1] + .02) < .25)))
    move(obs, (0, 0, -1.52))
    corta(o, lambda c: (c[:, 2] < .045) & (np.hypot(c[:, 0], c[:, 1] - .01) > .074) & ~((abs(c[:, 0]) < .05) & (c[:, 1] < -.06) & (c[:, 2] > .015)))
    return obs


def robo():
    obs = abre('robo')
    for o in list(obs):
        c = centros(o)
        if not (c[:, 2].min() > 1.49 and abs(c[:, 0].mean()) < .1 and abs(c[:, 0]).max() < .13):
            tira(obs, o.name)
    move(obs, (0, -.02, -1.555))
    return obs


def espartano():
    obs = abre('hoplita')
    tira(obs, *[o.name for o in obs if not o.name.startswith(('Body_low', 'Eyes', 'Helmet'))])
    corta(acha(obs, 'Body_low')[0], lambda c: (c[:, 2] < 1.45) | (np.hypot(c[:, 0], c[:, 1]) > .16))
    move(obs, (0, -.02, -1.50), 1, -14.5, (.01, -.01), 1.46, 1.58)
    return obs


def medico():
    obs = abre('medico')
    tira(obs, *[o.name for o in obs if not o.name.startswith(('chapeu', 'bico', 'olho', 'faixa_cabeca1'))])
    move(obs, (0, -.02, -1.60))
    obs.append(pescoco(.075, .085, .06, y=.02))
    return obs


def polar():
    obs = abre('polar')
    tira(obs, *[o.name for o in obs if not o.name.startswith(('Object_14', 'Object_9', 'Object_2'))])
    corta(acha(obs, 'Object_2')[0], lambda c: ~((c[:, 2] > 1.47) & (abs(c[:, 0]) < .2) & (c[:, 1] > -.2)))
    corta(acha(obs, 'Object_14')[0], lambda c: c[:, 2] < 1.36)
    move(obs, (-.02, .09, -1.45), 1, GIRO_POLAR, (0, -.08), 1.44, 1.56)
    return obs


GIRO_POLAR = -32


def touro():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=glob.glob('ph/bull_head/*.gltf')[0])
    obs = []
    for o in list(bpy.data.objects):
        if o.type == 'MESH':
            o.data.transform(o.matrix_world)
            o.matrix_world.identity()
            o.data.uv_layers[0].name = 'UV0'
            obs.append(o)
    corta(obs[0], lambda c: c[:, 2] < .025)
    move(obs, (0, -.02, -.075), 1.27)
    p = pts(obs[0])
    k = 1 + .4 * (1 - ss(-.05, .13, p[:, 2]))
    p[:, 0] *= k
    p[:, 1] = .01 + (p[:, 1] - .01) * k
    grava(obs[0], p)
    tinge(obs[0], (1.9, 1.75, 1.6), (.012, .009, .007))
    return obs


def chapeu(alt, k=1., giro=0.):
    o = importa('chapeu_mago')[0]
    p = pts(o)
    p[:, :2] *= .92
    grava(o, p * k)
    move([o], (0, 0, 0), 1, giro)
    p = pts(o)
    p[:, 2] += alt - .16 * (p[:, 1] - .02)
    grava(o, p)
    return o


def ergue(obs, z):
    move(obs, (0, 0, z))


def mago():
    obs = abre('velho')
    b = importa('mago')[0]
    l = ilhas(b)
    p = pts(b)
    fica = [k for k in np.unique(l) if (p[l == k][:, 1].min() < -.2 and 1.6 < p[l == k][:, 2].max() < 1.72 and p[l == k][:, 2].min() < 1.3) or (1.55 < p[l == k][:, 2].min() < 1.60 and p[l == k][:, 2].max() < 1.67) or (p[l == k][:, 2].min() > 1.70 and p[l == k][:, 2].max() < 1.76 and p[l == k][:, 1].max() < -.05)]
    fv = l[np.array([f.vertices[0] for f in b.data.polygons])]
    corta(b, lambda c: ~np.isin(fv, fica))
    ergue(obs, -.05)
    move([b], (0, .0, -1.527), 1.0)
    h = chapeu(.180, 1.06)
    tinge(b, (.8, .79, .77))
    tinge(h, (.55, 1.5, 6.), (.004, .012, .05))
    return obs + [b, h]


def tapa_olho(cab, olho=(.034, .153), sobe=.055):
    """Tampa de couro assentada no rosto e tira em volta da cabeça, medidas por raios na malha."""
    from mathutils.bvhtree import BVHTree
    t = BVHTree.FromObject(cab, bpy.context.evaluated_depsgraph_get())
    ex, ez = olho

    def raio(x, z, folga):
        h = t.ray_cast(V((x, -.4, z)), V((0, 1, 0)))[0]
        return h.y - folga if h else 0.
    # tampa: disco amendoado; a altura nunca entra na órbita (cúpula apoiada na borda)
    nr, na = 10, 40
    A = np.linspace(0, 2 * np.pi, na, endpoint=False)
    bx, bz = .0235 * np.cos(A), np.where(np.sin(A) > 0, .0165, .0225) * np.sin(A)
    by = np.array([raio(ex + a, ez + b, .0022) for a, b in zip(bx, bz)])
    by = np.minimum(by, np.convolve(np.tile(by, 3), np.ones(7) / 7, 'same')[na:2 * na])
    c = by.mean() - .005
    v, f = [(ex, c, ez)], []
    for r in range(1, nr + 1):
        k = r / nr
        for q in range(na):
            v.append((ex + bx[q] * k, c + (by[q] - c) * k ** 2.2, ez + bz[q] * k))
    for q in range(na):
        f.append((0, 1 + q, 1 + (q + 1) % na))
        for r in range(nr - 1):
            a, b = 1 + r * na + q, 1 + r * na + (q + 1) % na
            f.append((a, a + na, b + na, b))
    me = bpy.data.meshes.new('tapa')
    me.from_pydata(v, [], f)
    o = bpy.data.objects.new('tapa', me)
    bpy.context.scene.collection.objects.link(o)
    md = o.modifiers.new('s', 'SOLIDIFY')
    md.thickness = .0022
    md.offset = 0
    # tira: plano inclinado que passa pelo alto da tampa e contorna o crânio
    cv = bpy.data.curves.new('tira', 'CURVE')
    cv.dimensions = '3D'
    cv.bevel_depth = .0019
    cv.bevel_resolution = 3
    sp = cv.splines.new('POLY')
    P = []
    for a in np.linspace(0, 2 * np.pi, 120, endpoint=False):
        d = V((math.sin(a), -math.cos(a), 0))
        z = ez + .012 - d.x * sobe * .55 + (d.y + .9) * .012
        h = t.ray_cast(V((0, .02, z)) + d * .4, -d)[0]
        P.append(h + d * .0014)
    P = [(P[i - 1] + P[i] * 2 + P[(i + 1) % len(P)]) / 4 for i in range(len(P))]
    sp.points.add(len(P) - 1)
    for q, w in zip(sp.points, P):
        q.co = (*w, 1)
    sp.use_cyclic_u = True
    u = bpy.data.objects.new('tira', cv)
    bpy.context.scene.collection.objects.link(u)
    dg = bpy.context.evaluated_depsgraph_get()
    r = []
    for q in (o, u):
        me = bpy.data.meshes.new_from_object(q.evaluated_get(dg))
        n = bpy.data.objects.new(q.name + '_malha', me)
        bpy.context.scene.collection.objects.link(n)
        for w in me.polygons:
            w.use_smooth = True
        cor(n, 'couro', (.018, .014, .012), .55)
        if not me.uv_layers:
            me.uv_layers.new(name='UV0')
        me.uv_layers[0].name = 'UV0'
        r.append(n)
        bpy.data.objects.remove(q)
    return r


def pirata():
    obs = abre('velho')
    ergue(obs, -.05)
    tinge(obs[0], (.80, .74, .66))
    r = tapa_olho(obs[0])
    corta(obs[0], lambda c: c[:, 2] > .222)   # sob o chapéu
    t = importa('pirata', ['Coat_low_M_Weapons'])[0]
    corta(t, lambda c: c[:, 2] < 1.70)
    move([t], (0, .035, -1.72 * 1.16 + .168), 1.16)
    return obs + r + [t]


def ninja():
    obs = abre('mascara')
    tira(obs, 'Object_4', 'Object_5')   # córneas transparentes
    move(obs, (0, .02, -.005), .95)
    obs.append(pescoco(.06, .068, .1, y=.02))
    return obs


CABECAS = dict(mago=mago, pirata=pirata, ninja=ninja, cosmo=cosmo, cavaleiro=cavaleiro, samurai=samurai, viking=viking, cowboy=cowboy, robo=robo, espartano=espartano, medico=medico, polar=polar, touro=touro)

if __name__ == '__main__':
    from preparar import cena, foto
    for n in sys.argv[1:]:
        obs = CABECAS[n]()
        for o in list(bpy.data.objects):
            if o not in obs:
                bpy.data.objects.remove(o)
        bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(f'prep/{n}_cab.blend'))
        co = cena(.75, 420)
        foto(co, f'info/{n}_cab_0.png', 0, .15)
        foto(co, f'info/{n}_cab_1.png', 70, .15)
        print('ok', n, len(obs))
