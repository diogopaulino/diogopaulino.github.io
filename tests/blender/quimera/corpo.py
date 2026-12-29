"""Monta os corpos: corta a cabeça, posa os braços, põe a mão de luva quando falta uma que segure.

Referencial: metros, pés em z=0, frente = -Y, mão direita em -X.
Pose do braço direito igual em todos: cotovelo dobrado, punho fechado, cabo na vertical.
"""
import bpy, sys, os, math, json
import numpy as np
from mathutils import Vector as V, Quaternion as Q, Matrix as M
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

GUIAS = json.load(open('guias.json'))
Z = V((0, 0, 1))


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


# ------------------------------------------------------------------ quatérnios em lote (w,x,y,z)
def qslerp(a, b, t):
    a = np.array(a, float)
    b = np.array(b, float)
    d = float(a @ b)
    if d < 0:
        b, d = -b, -d
    if d > .9999:
        r = a + (b - a) * t[:, None]
    else:
        th = math.acos(d)
        r = (np.sin((1 - t) * th)[:, None] * a + np.sin(t * th)[:, None] * b) / math.sin(th)
    return r / np.linalg.norm(r, axis=1, keepdims=True)


def qmul(a, b):
    w, x, y, z = a.T
    W, X, Y, ZZ = b.T
    return np.stack([w * W - x * X - y * Y - z * ZZ, w * X + x * W + y * ZZ - z * Y, w * Y - x * ZZ + y * W + z * X, w * ZZ + x * Y - y * X + z * W], 1)


def qrot(q, v):
    u = q[:, 1:]
    t = 2 * np.cross(u, v)
    return v + q[:, :1] * t + np.cross(u, t)


def dseg(p, a, b):
    d = b - a
    t = np.clip((p - a) @ d / (d @ d), 0, 1)
    return np.linalg.norm(p - a - t[:, None] * d, axis=1)


def frame(u, f):
    """Matriz com colunas (f ortogonal a u, lateral, u)."""
    u = u.normalized()
    f = (f - u * f.dot(u)).normalized()
    s = u.cross(f)
    return M((f, s, u)).transposed()


# ------------------------------------------------------------------ malha
def pts(o):
    a = np.empty(len(o.data.vertices) * 3)
    o.data.vertices.foreach_get('co', a)
    return a.reshape(-1, 3)


def grava(o, p):
    o.data.vertices.foreach_set('co', p.ravel())
    o.data.update()


def centros(o):
    a = np.empty(len(o.data.polygons) * 3)
    o.data.polygons.foreach_get('center', a)
    return a.reshape(-1, 3)


def ilhas(o):
    n = len(o.data.vertices)
    p = pts(o)
    _, w = np.unique(np.round(p / 2e-5).astype(np.int64), axis=0, return_inverse=True)
    w = w.ravel()
    e = np.empty(len(o.data.edges) * 2, np.int32)
    o.data.edges.foreach_get('vertices', e)
    e = w[e.reshape(-1, 2)]
    m = w.max() + 1
    _, l = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (m, m)))
    return l[w]


def corta(o, tirar):
    """Apaga as faces em que tirar(centros) é verdadeiro."""
    import bmesh
    fora = tirar(centros(o))
    if not fora.any():
        return
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bm.faces.ensure_lookup_table()
    bmesh.ops.delete(bm, geom=[bm.faces[i] for i in np.where(fora)[0]], context='FACES')
    bm.to_mesh(o.data)
    bm.free()


def copia(o, nome):
    n = bpy.data.objects.new(nome, o.data.copy())
    bpy.context.scene.collection.objects.link(n)
    return n


# ------------------------------------------------------------------ braço
def braco(obs, S, E, W, up, fore, axila, lado=-1, mao=None, rigido=False, incl=.25, meio=.04, raio=.16):
    """Leva o braço S-E-W para as direções up/fore. mao=(u, f): eixo do cabo e direção da mão hoje.

    Cada junta gira por slerp ao longo do osso, o que dobra sem afinar; a torção se espalha no antebraço.
    """
    S, E, W = V(S), V(E), V(W)
    d1, d2 = E - S, W - E
    up, fore = V(up).normalized(), V(fore).normalized()
    q1 = d1.rotation_difference(up)
    q2 = (q1 @ d2.normalized()).rotation_difference(fore) @ q1
    if mao:
        a = frame(V(mao[0]), V(mao[1]))
        b = frame(Z, fore)
        q3 = (b @ a.transposed()).to_quaternion()
    else:
        q3 = q2
    S1 = S
    E1 = S1 + q1 @ d1
    W1 = E1 + q2 @ d2
    xa, za = axila
    n1, n2 = d1.normalized(), d2.normalized()
    L1, L2 = d1.length, d2.length
    for o in obs:
        p = pts(o)
        c = p
        if rigido:
            l = ilhas(o)
            k = np.bincount(l)
            c = np.stack([np.bincount(l, p[:, i]) / k for i in range(3)], 1)[l]
        s1 = (c - np.array(S)) @ np.array(n1)
        s2 = (c - np.array(E)) @ np.array(n2)
        # braço x tronco: abaixo da axila separa pela reta inclinada; acima, só pelo ombro
        lim = xa + incl * np.maximum(za - c[:, 2], 0)
        dentro = ss(-.012, .012, c[:, 0] * lado - lim)
        dentro = np.where(c[:, 2] > za + .03, 1, np.maximum(dentro, ss(za, za + .03, c[:, 2])))
        # nada longe do osso se mexe (saia, calça, casaco)
        fim = np.array(W) + np.array(n2) * .24
        dist = np.minimum(dseg(c, np.array(S), np.array(E)), np.minimum(dseg(c, np.array(E), np.array(W)), dseg(c, np.array(W), fim)))
        dentro = dentro * (1 - ss(raio, raio + .03, dist))
        w1 = ss(-.03, .11, s1) * dentro * ss(.02, .1, c[:, 0] * lado - (abs(S.x) - .1))
        # cotovelo: bissetriz das duas direções
        bis = (n1 + n2).normalized()
        sb = (c - np.array(E)) @ np.array(bis)
        w2 = ss(-meio, meio, sb) * dentro
        w3 = ss(.15, .95, s2 / L2) * dentro
        if rigido:
            w1, w2 = (w1 > .5) * 1., (w2 > .5) * 1.
            w3 = ss(.3, .8, s2 / L2) * dentro
        I = np.array([1., 0, 0, 0])
        A = qslerp(I, q1, w1)
        r = np.array(S1) + qrot(A, p - np.array(S))
        m = w2 > 0
        B = qslerp(q1, q2, w2)
        C = qslerp(I, (q3 @ q2.inverted()), w3)
        B = qmul(C, B)
        r[m] = (np.array(E1) + qrot(B, p - np.array(E)))[m]
        # além do punho a mão gira em torno do punho
        h = s2 > L2
        if h.any() and m.any():
            q3a = np.tile(np.array(q3), (len(p), 1))
            r2 = np.array(W1) + qrot(q3a, p - np.array(W))
            k = (ss(L2 - .02, L2 + .03, s2) * dentro)[:, None]
            if rigido:
                k = (k > .5) * 1.
            r = r * (1 - k) + r2 * k
        grava(o, r)
    return W1, q3


def curva_mao(obs, W, F, P, T, comeco, L, rigido, k_ang=3.5):
    """Fecha os dedos num punho: enrola o que passa dos nós dos dedos num cilindro virado para a palma."""
    W, d, n = V(W), V(F).normalized(), V(P)
    n = (n - d * n.dot(d)).normalized()
    a = d.cross(n)
    if a.dot(V(T)) < 0:
        a = -a
    K = W + d * comeco
    R = L / k_ang
    cen = K + n * R
    for o in obs:
        p = pts(o)
        c = p
        if rigido:
            l = ilhas(o)
            cnt = np.bincount(l)
            c = np.stack([np.bincount(l, p[:, i]) / cnt for i in range(3)], 1)[l]
        s = (c - np.array(K)) @ np.array(d)
        dist = np.linalg.norm(c - np.array(K), axis=1)
        lat = (c - np.array(K)) @ np.array(a)
        m = (s > 0) & (dist < L * 1.6) & (lat < .042)
        th = np.clip(s, 0, L * 1.2) / R
        ax = np.array(d.cross(n))
        q = np.concatenate([np.cos(th / 2)[:, None], np.sin(th / 2)[:, None] * ax], 1)
        # tira o avanço reto e gira em torno do eixo do cabo
        base = p - s[:, None] * np.array(d)
        r = np.array(cen) + qrot(q, base - np.array(cen))
        p2 = p.copy()
        p2[m] = r[m]
        grava(o, p2)
    return cen


# ------------------------------------------------------------------ punho de luva (exploradora)
def punho():
    """Mão direita enluvada da exploradora, no referencial do punho: z = cabo, -y = para onde aponta o antebraço."""
    g = GUIAS['polar']
    with bpy.data.libraries.load(os.path.abspath('prep/polar.blend')) as (a, b):
        b.objects = [n for n in a.objects if n.startswith('Object_3')]
    o = b.objects[0]
    bpy.context.scene.collection.objects.link(o)
    corta(o, lambda c: ~((c[:, 0] < -.3) & (c[:, 2] < 1.02) & (c[:, 1] < -.1)))
    W = V((-.358, -.2, .955))
    H = V((-.385, -.305, .872))
    f = (H - W).normalized()
    corta(o, lambda c: (c - np.array(W)) @ np.array(f) < -.035)
    u, c = V(g['ax']), V(g['c'])
    G = c + u * (H - c).dot(u)
    R = frame(Z, V((0, -1, 0))) @ frame(u, f).transposed()
    p = (pts(o) - np.array(W)) @ np.array(R).T
    grava(o, p)
    for i in range(1):
        pass
    return o, R @ (G - W)


def cor(o, nome, rgb, rough=.6, metal=0.):
    m = bpy.data.materials.new(nome)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*rgb, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    o.data.materials.clear()
    o.data.materials.append(m)
    return m


def tinge(o, fator, soma=(0, 0, 0)):
    """Copia o material e multiplica a cor da textura (linear)."""
    for i, m in enumerate(o.data.materials):
        m = m.copy()
        o.data.materials[i] = m
        nt = m.node_tree
        b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
        s = b.inputs['Base Color']
        mix = nt.nodes.new('ShaderNodeVectorMath')
        mix.operation = 'MULTIPLY_ADD'
        if s.is_linked:
            nt.links.new(s.links[0].from_socket, mix.inputs[0])
        else:
            mix.inputs[0].default_value = s.default_value[:3]
        mix.inputs[1].default_value = fator
        mix.inputs[2].default_value = soma
        nt.links.new(mix.outputs[0], s)


def abre(nome):
    bpy.ops.wm.open_mainfile(filepath=os.path.abspath(f'prep/{nome}.blend'))
    return [o for o in bpy.data.objects if o.type == 'MESH']


def acha(obs, *pref):
    return [o for o in obs if any(o.name.startswith(k) for k in pref)]


def tira(obs, *pref):
    for o in acha(obs, *pref):
        obs.remove(o)
        bpy.data.objects.remove(o)


def forro(N, rx, ry, topo=-.01, fundo=-.16, rgb=(.012, .012, .014)):
    """Gola preta por dentro do colarinho: fecha o vão entre pescoços e roupas diferentes."""
    prof = [(1.25, fundo), (1.02, fundo * .5), (.9, topo - .02), (.8, topo), (.4, topo - .012), (0, topo - .015)]
    n = 40
    vs = [(N[0] + rx * r * math.cos(2 * math.pi * i / n), N[1] + ry * r * math.sin(2 * math.pi * i / n), N[2] + z) for r, z in prof[:-1] for i in range(n)] + [(N[0], N[1], N[2] + prof[-1][1])]
    fs = [(j * n + i, j * n + (i + 1) % n, (j + 1) * n + (i + 1) % n, (j + 1) * n + i) for j in range(len(prof) - 2) for i in range(n)]
    fs += [((len(prof) - 2) * n + i, (len(prof) - 2) * n + (i + 1) % n, len(vs) - 1) for i in range(n)]
    me = bpy.data.meshes.new('forro')
    me.from_pydata(vs, [], fs)
    for f in me.polygons:
        f.use_smooth = True
    me.uv_layers.new(name='UV0')
    o = bpy.data.objects.new('forro', me)
    bpy.context.scene.collection.objects.link(o)
    cor(o, 'forro', rgb, .92)
    return o


UP = (-.34, .1, -.93)
FO = (-.2, -.95, .1)
UL = (.24, .06, -.97)
FL = (.1, -.3, -.95)


def poe_punho(obs, W1, tint=None, escala=1.0, lado=-1, fore=FO, vertical=Z, soma=(0, 0, 0)):
    o, G = punho()
    tinge(o, tint or (1, 1, 1), soma)
    R = frame(V(vertical), V(fore)) @ frame(Z, V((0, -1, 0))).transposed()
    p = pts(o) * escala
    if lado > 0:
        p[:, 0] *= -1
        o.data.flip_normals()
        G = V((-G.x, G.y, G.z))
    grava(o, p @ np.array(R).T + np.array(W1))
    obs.append(o)
    return V(W1) + R @ (G * escala)


def faixa(luva, W, d, a=-.052, b=.012):
    """Tira de pano enrolada no punho, por cima da borda da luva."""
    d = V(d).normalized()
    p = pts(luva) - np.array(W)
    s = p @ np.array(d)
    q = p[(s > -.04) & (s < 0)]
    c = q.mean(0)
    c = c - np.array(d) * (c @ np.array(d))
    q = q - c
    r = np.percentile(np.linalg.norm(q - np.outer(q @ np.array(d), np.array(d)), axis=1), 97) + .002
    n = d.to_track_quat('Z', 'Y').to_matrix()
    v, f = [], []
    ns, na = 24, 40
    for i in range(ns + 1):
        k = i / ns
        # três voltas sobrepostas, com a boca virada para dentro
        rr = r * (1 - .10 * (1 - k)) + .0016 * ((k * 4) % 1) - (.006 if i in (0, ns) else 0)
        for j in range(na):
            t = 2 * np.pi * j / na
            v.append(V(W) + V(c) + n @ V((rr * math.cos(t), rr * math.sin(t), a + (b - a) * k + .004 * math.sin(t))))
    for i in range(ns):
        for j in range(na):
            f.append((i * na + j, i * na + (j + 1) % na, (i + 1) * na + (j + 1) % na, (i + 1) * na + j))
    me = bpy.data.meshes.new('faixa')
    me.from_pydata(v, [], f)
    o = bpy.data.objects.new('faixa', me)
    bpy.context.scene.collection.objects.link(o)
    me.uv_layers.new(name='UV0')
    for w in me.polygons:
        w.use_smooth = True
    cor(o, 'faixa', (.016, .016, .018), .85)
    return o


def argola(c, d, r):
    """Anel metálico de punho do traje espacial."""
    d = V(d).normalized()
    bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=.0085, major_segments=48, minor_segments=12, location=V(c) - d * .004, rotation=d.to_track_quat('Z', 'Y').to_euler())
    o = bpy.context.object
    o.scale = (1, 1, 1.9)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.ops.object.shade_smooth()
    o.data.uv_layers[0].name = 'UV0'
    cor(o, 'argola', (.42, .06, .04), .32, 1.)
    return o


def infla(o, d):
    n = np.empty(len(o.data.vertices) * 3, np.float32)
    o.data.vertices.foreach_get('normal', n)
    p = pts(o)
    c = np.array([0, .02, 0])
    n = n.reshape(-1, 3)
    # para fora do corpo, qualquer que seja o lado da normal
    n = n * np.where(((p - c) * (1, 1, 0) * n).sum(1) + .05 * n[:, 2] < 0, -1, 1)[:, None]
    grava(o, p + n * d * ss(1.2, 1.35, p[:, 2])[:, None])


def corta_mao(obs, W, d, folga=0., raio=.2):
    W, d = np.array(W), np.array(V(d).normalized())
    for o in obs:
        corta(o, lambda c: ((c - W) @ d > folga) & (np.linalg.norm(c - W, axis=1) < raio))


# ------------------------------------------------------------------ cada corpo
def cosmo():
    obs = abre('cosmo')
    # a pose original flutua com os joelhos dobrados: estica as pernas (mesmo giro nas duas)
    H, K, A = V((0, .02, .86)), V((0, -.17, .6)), V((0, .06, .2))
    q1 = (K - H).rotation_difference(V((0, -.035, -1)))
    q2 = (A - K).rotation_difference(V((0, .035, -1)))
    K1 = H + q1 @ (K - H)
    A1 = K1 + q2 @ (A - K)
    q3 = Q((1, 0, 0), math.radians(-33))
    for o in obs:
        if o.name.startswith('Backpack'):
            continue
        p = pts(o)
        braco_ = (abs(p[:, 0]) > .3) & (p[:, 2] > .8)
        w1 = ss(.98, .76, p[:, 2]) if False else 1 - ss(.76, .98, p[:, 2])
        w2 = 1 - ss(.53, .67, p[:, 2])
        w3 = 1 - ss(.16, .25, p[:, 2])
        I = np.array([1., 0, 0, 0])
        r = np.array(H) + qrot(qslerp(I, q1, w1), p - np.array(H))
        r2 = np.array(K1) + qrot(qslerp(q1, q2, w2), p - np.array(K))
        r = np.where((w2 > 0)[:, None], r2, r)
        r3 = np.array(A1) + qrot(qslerp(q2, q3, w3), p - np.array(A))
        r = np.where((w3 > 0)[:, None], r3, r)
        r[braco_] = p[braco_]
        grava(o, r)
    z0 = min(pts(o)[:, 2].min() for o in obs)
    for o in obs:
        p = pts(o)
        p[:, 2] -= z0
        grava(o, p)
    dz = -z0
    b = acha(obs, 'Astronaut')
    S, E, W = (-.2, 0, 1.38 + dz), (-.335, -.05, 1.19 + dz), (-.455, -.2, 1.02 + dz)
    corta_mao(b, W, V(W) - V(E), .012)
    corta_mao(b, (.455, -.2, 1.02 + dz), V((.12, -.15, -.17)), .012)
    W1, _ = braco(b, S, E, W, UP, FO, (.235, 1.2 + dz), incl=.1, meio=.06, raio=.2)
    W2, _ = braco(b, (.2, 0, 1.38 + dz), (.335, -.05, 1.19 + dz), (.455, -.2, 1.02 + dz), (.42, .02, -.9), FL, (.235, 1.2 + dz), lado=1, incl=.1, meio=.06, raio=.2)
    G = poe_punho(obs, W1, (1.2, 1.25, 1.35), 1.28, soma=(.26, .27, .29))
    poe_punho(obs, W2, (1.2, 1.25, 1.35), 1.28, 1, FL, (0, -1, .2), soma=(.26, .27, .29))
    for w, d in ((W1, FO), (W2, FL)):
        obs.append(argola(w, d, .056))
    return obs, (0, .0, 1.50 + dz), G, None


def cavaleiro():
    obs = abre('cavaleiro')
    tira(obs, 'helmet_', 'eyes_')
    b = acha(obs, 'underMesh')
    corta(b[0], lambda c: (c[:, 2] > 1.6) & (c[:, 0] > -.2))
    def lado_dir(o):
        c = pts(o).mean(0)
        return c[0] < -.3 and c[2] > 1.1 and 'auldron' not in o.name
    dir_ = [o for o in obs if lado_dir(o) and o is not b[0]] + b
    g = GUIAS['cavaleiro']
    S, E, W = (-.22, .04, 1.42), (-.335, -.02, 1.27), (-.405, -.08, 1.53)
    alto = [o for o in obs if 'auldronLPR' in o.name]
    H = V((-.42, -.12, 1.63))
    u = V(g['ax'])
    q0 = V(E) - V(S)
    # o braço levantado desce: aqui a separação é por objeto, só a malha de baixo usa a axila
    pecas = [o for o in dir_ if o is not b[0]]
    W1, q3 = braco(pecas, S, E, W, UP, FO, (-9, 0), mao=(u, H - V(W)), raio=.4)
    braco(b, S, E, W, UP, FO, (.18, 1.3), mao=(u, H - V(W)), incl=0)
    q1 = q0.rotation_difference(V(UP))
    for o in alto:   # ombreira acompanha metade do giro do braço
        p = pts(o)
        q = np.array(Q().slerp(q1, .55))
        grava(o, np.array(S) + qrot(np.tile(q, (len(p), 1)), p - np.array(S)))
    c = V(g['c'])
    G0 = c + u * (H - c).dot(u)
    G = W1 + q3 @ (G0 - V(W))
    for o in obs:    # tronco estava em x = .07
        p = pts(o)
        p[:, 0] -= .065
        grava(o, p)
    G.x -= .065
    return obs, (0, .02, 1.565), G, (.105, .1)


def samurai():
    obs = abre('samurai')
    for o in obs:
        corta(o, lambda c: (c[:, 2] > 1.505) & (abs(c[:, 0]) < .2))
    S, E, W = (-.215, .02, 1.42), (-.305, .02, 1.16), (-.405, -.02, .93)
    corta_mao(obs, W, V(W) - V(E), .01, .22)
    W1, _ = braco(obs, S, E, W, UP, FO, (.185, 1.27), incl=.25)
    G = poe_punho(obs, W1, (.55, .5, .5), 1.05)
    for o in obs:
        if any('lambert2' in m.name for m in o.data.materials):
            tinge(o, (.3, .3, .34))
    return obs, (0, .035, 1.50), G, (.075, .075)


def viking():
    obs = abre('viking')
    h = max(obs, key=lambda o: pts(o)[:, 2].max())
    obs.remove(h)
    bpy.data.objects.remove(h)
    S, E, W = (-.225, .03, 1.43), (-.315, .0, 1.18), (-.37, -.06, .985)
    corta_mao(obs, W, V(W) - V(E), .005, .2)
    W1, _ = braco(obs, S, E, W, UP, FO, (.2, 1.25), incl=.15)
    G = poe_punho(obs, W1, (.8, .72, .66), 1.12)
    return obs, (0, .03, 1.53), G, (.09, .09)


def espartano():
    obs = abre('espartano')
    tira(obs, 'Helmet')
    b = acha(obs, 'Body_low', 'Hand_armor')
    for o in acha(obs, 'Cape'):   # folga para o ombro não furar a capa
        infla(o, .010)
    for o in acha(obs, 'Cloth_piece'):
        grava(o, pts(o) + (0, -.011, 0))
    corta(b[0], lambda c: c[:, 2] > 1.515)
    g = GUIAS['espartano']
    S, E, W = (-.21, .03, 1.42), (-.265, .09, 1.165), (-.285, .05, .95)
    H = V((-.285, .05, .87))
    u = -V(g['ax'])
    W1, q3 = braco(b, S, E, W, (-.3, .16, -.93), FO, (.175, 1.3), mao=(u, H - V(W)), incl=.16)
    c = V(g['c'])
    G0 = c + u * (H - c).dot(u)
    return obs, (0, .02, 1.50), W1 + q3 @ (G0 - V(W)), (.05, .055)


def medico():
    obs = abre('medico')
    tira(obs, 'chapeu', 'bico', 'olho', 'faixa_cabeca1', 'mao_dir')
    b = acha(obs, 'LArm', 'RArm')
    S, E, W = (-.22, 0, 1.42), (-.34, .04, 1.14), (-.46, .02, .905)
    W1, _ = braco(acha(obs, 'RArm'), S, E, W, UP, FO, (-9, 0), raio=.4, mao=(V((.5, -.3, .3)), V(W) - V(E)), meio=.07)
    W2, _ = braco(acha(obs, 'LArm'), (.22, 0, 1.42), (.34, .04, 1.14), (.46, .02, .905), (.3, .04, -.95), (.18, -.12, -.97), (-9, 0), raio=.4, lado=1, meio=.07)
    G = poe_punho(obs, W1, (.12, .12, .12), 1.12)
    poe_punho(obs, W2, (.12, .12, .12), 1.12, 1, (.18, -.12, -.97), (0, -1, .15))
    return obs, (0, .02, 1.60), G, (.1, .1)


def polar():
    obs = abre('polar')
    corta(acha(obs, 'Object_14')[0], lambda c: c[:, 2] > -9)
    tira(obs, 'Object_14', 'Object_9')
    ac = acha(obs, 'Object_2')[0]
    corta(ac, lambda c: (c[:, 2] > 1.5) | ((c[:, 2] > 1.44) & (abs(c[:, 0]) > .11)))
    g = GUIAS['polar']
    S, E, W = (-.19, .03, 1.4), (-.29, -.03, 1.15), (-.358, -.2, .955)
    H = V((-.385, -.305, .872))
    u = V(g['ax'])
    b = acha(obs, 'Object_3', 'Object_5', 'Object_2')
    W1, q3 = braco(b, S, E, W, UP, FO, (.2, 1.22), mao=(u, H - V(W)), incl=.25)
    c = V(g['c'])
    G0 = c + u * (H - c).dot(u)
    return obs, (.02, -.09, 1.45), W1 + q3 @ (G0 - V(W)), None


def cowboy():
    bpy.ops.wm.open_mainfile(filepath=os.path.abspath('prep/cowboy_pose.blend'))
    obs = [o for o in bpy.data.objects if o.type == 'MESH']
    p = pts(obs[0])
    dx = float((p[p[:, 2] < .5][:, 0].min() + p[p[:, 2] < .5][:, 0].max()) / 2)
    p[:, 0] -= dx
    grava(obs[0], p)
    corta(obs[0], lambda c: (np.hypot(c[:, 0], c[:, 1] + .02) < .25) & ((c[:, 2] > 1.565) | ((c[:, 2] > 1.525) & (np.hypot(c[:, 0], c[:, 1]) < .07))))
    G = V(json.load(open('prep/cowboy_G.json')))
    G.x -= dx
    return obs, (0, .0, 1.52), G, (.05, .055)


def colete():
    obs = abre('colete')
    for o in obs:
        p = pts(o)
        p[:, 1] -= .06
        grava(o, p)
    S, E, W = (-.185, .035, 1.40), (-.33, .035, 1.2), (-.49, -.035, 1.045)
    W1, _ = braco(obs, S, E, W, UP, FO, (.165, 1.27), incl=.3)
    W2, _ = braco(obs, (.185, .035, 1.40), (.33, .035, 1.2), (.49, -.035, 1.045), UL, FL, (.165, 1.27), lado=1, incl=.3)
    G = poe_punho(obs, W1, (.5, .42, .36), 1.0)
    poe_punho(obs, W2, (.5, .42, .36), 1.0, 1, FL, (0, -1, .25))
    return obs, (0, .02, 1.49), G, (.075, .075)


def robo():
    obs = abre('robo')
    for o in list(obs):
        if centros(o)[:, 2].min() > 1.545 and abs(centros(o)[:, 0].mean()) < .1:
            obs.remove(o)
            bpy.data.objects.remove(o)
    S, E, W = (-.235, .04, 1.41), (-.275, .09, 1.17), (-.325, .02, .955)
    d = V((-.03, -.045, -.14))
    n = V((.9, .35, 0))
    T = V((.2, -1, 0))
    b = [o for o in obs if pts(o)[:, 0].min() < -.2]
    cen = curva_mao(b, W, d, n, T, .075, .085, True)
    f = d.normalized()
    n2 = (n - f * n.dot(f)).normalized()
    u = f.cross(n2)
    u = u if u.dot(T) > 0 else -u
    W1, q3 = braco(b, S, E, W, (-.3, .12, -.94), FO, (.19, 1.24), mao=(u, d), rigido=True, incl=.05)
    return obs, (0, .02, 1.555), W1 + q3 @ (cen - V(W)), None


def cruza(o, x, z):
    p = pts(o)
    r = np.zeros(len(o.data.polygons), bool)
    for f in o.data.polygons:
        v = p[list(f.vertices)]
        r[f.index] = v[:, 0].min() <= x <= v[:, 0].max() and v[:, 2].max() > z
    return r


def separa(o, barreira, semente):
    """Solta num objeto novo a parte ligada à semente que sobra ao tirar as faces da barreira."""
    c = centros(o)
    b = barreira(o)
    a = copia(o, o.name + '_parte')
    n = len(o.data.vertices)
    p = pts(o)
    _, w = np.unique(np.round(p / 2e-5).astype(np.int64), axis=0, return_inverse=True)
    w = w.ravel()
    par = []
    for f in o.data.polygons:
        if not b[f.index]:
            v = [w[i] for i in f.vertices]
            par += [(v[0], x) for x in v[1:]]
    par = np.array(par)
    m = w.max() + 1
    _, l = connected_components(coo_matrix((np.ones(len(par)), (par[:, 0], par[:, 1])), (m, m)))
    lf = np.array([l[w[f.vertices[0]]] for f in o.data.polygons])
    livre = np.where(~b)[0]
    alvo = lf[livre[np.argmin(np.linalg.norm(c[livre] - np.array(semente), axis=1))]]
    sel = (lf == alvo) & ~b
    corta(a, lambda _: ~sel)
    corta(o, lambda _: sel)
    return a


def azul_real(o):
    """Troca só o vermelho da estampa por azul; ouro e branco ficam."""
    for i, m in enumerate(o.data.materials):
        m = m.copy()
        o.data.materials[i] = m
        nt = m.node_tree
        b = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
        s = b.inputs['Base Color']
        hsv = nt.nodes.new('ShaderNodeSeparateColor')
        hsv.mode = 'HSV'
        fonte = s.links[0].from_socket
        nt.links.new(fonte, hsv.inputs[0])

        def conta(op, a, b2):
            n = nt.nodes.new('ShaderNodeMath')
            n.operation = op
            for k, v in enumerate((a, b2)):
                if isinstance(v, (int, float)):
                    n.inputs[k].default_value = v
                else:
                    nt.links.new(v, n.inputs[k])
            return n.outputs[0]

        def rampa(x, a, c):
            n = nt.nodes.new('ShaderNodeMapRange')
            n.interpolation_type = 'SMOOTHSTEP'
            nt.links.new(x, n.inputs[0])
            n.inputs[1].default_value = a
            n.inputs[2].default_value = c
            return n.outputs[0]
        # distância do matiz ao vermelho puro (0 = 1), em voltas
        d = conta('ABSOLUTE', conta('SUBTRACT', conta('FRACT', conta('ADD', hsv.outputs[0], .5), 0.), .5), 0.)
        f = conta('MULTIPLY', conta('SUBTRACT', 1., rampa(d, .02, .06)), rampa(hsv.outputs[1], .35, .7))
        cor2 = nt.nodes.new('ShaderNodeVectorMath')
        cor2.operation = 'SCALE'
        cor2.inputs[0].default_value = (.045, .15, .72)
        nt.links.new(hsv.outputs[2], cor2.inputs['Scale'])
        mix = nt.nodes.new('ShaderNodeMix')
        mix.data_type = 'RGBA'
        nt.links.new(f, mix.inputs[0])
        nt.links.new(fonte, mix.inputs[6])
        nt.links.new(cor2.outputs[0], mix.inputs[7])
        nt.links.new(mix.outputs[2], s)
        b.inputs['Roughness'].default_value = max(.55, b.inputs['Roughness'].default_value)


def mago():
    obs = abre('mago')
    o = obs[0]
    l = ilhas(o)
    p = pts(o)
    luva = lambda q: .95 < q[:, 2].min() and q[:, 2].max() < 1.2 and abs(q[:, 0]).min() > .5
    fora = [k for k in np.unique(l) if luva(p[l == k]) or p[l == k][:, 2].max() > 1.625 or (p[l == k][:, 2].max() < 1.30 and p[l == k][:, 2].min() > 1.27 and abs(p[l == k][:, 0]).max() < .06)]
    fv = l[np.array([f.vertices[0] for f in o.data.polygons])]
    corta(o, lambda c: np.isin(fv, fora))
    p = pts(o)
    li = ilhas(o)
    b = np.isin(li, [k for k in np.unique(li) if p[li == k][:, 2].max() < .3])
    p[b, 0] = p[b, 0] * .62
    grava(o, p)
    azul_real(o)
    S, E, W = (-.24, .02, 1.44), (-.40, -.01, 1.315), (-.555, -.045, 1.19)
    W1, _ = braco(obs, S, E, W, UP, FO, (.25, 1.27), incl=.12, meio=.06, raio=.22)
    W2, _ = braco(obs, (.24, .02, 1.44), (.40, -.01, 1.315), (.555, -.045, 1.19), (.42, .02, -.9), FL, (.25, 1.27), lado=1, incl=.12, meio=.06, raio=.22)
    G = poe_punho(obs, W1, (.55, .42, .36), 1.15)
    poe_punho(obs, V(W2) + V(FL).normalized() * .028, (.55, .42, .36), 1.15, 1, FL, (0, -1, .2))
    return obs, (0, .03, 1.50), G, (.1, .1)


def pirata():
    obs = abre('pirata')
    pele = acha(obs, 'Coat_low_M_Skin')[0]
    l = ilhas(pele)
    p = pts(pele)
    fica = [k for k in np.unique(l) if p[l == k][:, 2].min() < 1.2]
    fv = l[np.array([f.vertices[0] for f in pele.data.polygons])]
    corta(pele, lambda c: ~np.isin(fv, fica) | (c[:, 2] > 1.555))
    corta(acha(obs, 'Coat_low_M_Weapons')[0], lambda c: c[:, 2] > 1.65)
    S, E, W = (-.185, .01, 1.485), (-.40, .01, 1.475), (-.60, .0, 1.465)
    W1, _ = braco(obs, S, E, W, UP, FO, (.19, 1.37), incl=.0, meio=.05, raio=.17)
    W2, _ = braco(obs, (.185, .01, 1.485), (.40, .01, 1.475), (.60, .0, 1.465), UL, FL, (.19, 1.37), lado=1, incl=.0, meio=.05, raio=.17)
    G = poe_punho(obs, W1, (.35, .3, .27), 1.08)
    poe_punho(obs, W2, (.35, .3, .27), 1.08, 1, FL, (0, -1, .25))
    return obs, (0, .01, 1.525), G, (.06, .065)


def ninja():
    obs = abre('ninja')
    tira(obs, 'Hood', 'Hair', 'Eye', 'Body.002_Material.017')
    b = acha(obs, 'Body.002_Material.015')[0]
    a = separa(b, lambda o: cruza(o, -.165, 1.2), (-.29, .19, 1.26))
    S, E, W = (-.195, .09, 1.42), (-.264, .212, 1.245), (-.238, .09, 1.075)
    corta_mao([a], W, V(W) - V(E), .012, .3)
    W1, _ = braco([a], S, E, W, UP, FO, (-9, 0), raio=.4, meio=.045)
    obs.append(a)
    G = poe_punho(obs, W1, (.24, .28, .34), .92)
    obs.append(faixa(obs[-1], W1, FO))
    return obs, (0, .04, 1.49), G, (.075, .075)


CORPOS = dict(mago=mago, pirata=pirata, ninja=ninja, cosmo=cosmo, cavaleiro=cavaleiro, samurai=samurai, viking=viking, espartano=espartano, medico=medico, polar=polar, colete=colete, robo=robo, cowboy=cowboy)

if __name__ == '__main__':
    from preparar import cena, foto
    for n in sys.argv[1:]:
        obs, N, G, gola = CORPOS[n]()
        if gola:
            obs.append(forro(N, *gola))
        json.dump(dict(pescoco=list(N), mao=list(G)), open(f'prep/{n}.json', 'w'))
        for o in list(bpy.data.objects):
            if o not in obs:
                bpy.data.objects.remove(o)
        bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(f'prep/{n}_corpo.blend'))
        # cabo de teste
        bpy.ops.mesh.primitive_cylinder_add(radius=.012, depth=.6, location=G)
        cor(bpy.context.object, 'cabo', (1, .1, .02))
        co = cena()
        for k, y in (('f', 0), ('s', -60)):
            foto(co, f'prep/{n}_{k}.png', y)
        print('ok', n, [round(x, 3) for x in G])
