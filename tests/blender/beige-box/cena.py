"""Monta o quarto de 2004 e grava o .blend. Uso: BEIGE_WORK=... python cena.py"""
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib import *
reset()
import pc, objetos as ob, quarto as q
from adesivos import decal, print_quad, print_mat, _uv
import random
random.seed(4)
rad = math.radians
P = pc.plastics()
M = q.mats()
Z = .7405           # tampo da mesa
S = 1.5325          # prateleira
q.shell(M)
q.window(M, P)
q.door(M, P)
q.switch(M, P, 'switch', (.84, q.Y0 + .001, 1.12), rad(180))
q.switch(M, P, 'sock1', (.98, q.Y1 - .001, .32), 0, True)
q.switch(M, P, 'sock2', (q.X1 - .001, .62, .32), rad(-90), True)
q.desk(M, P)
q.shelf(M, P)
q.rug(M)
q.chair(P, (-.70, .30, 0), rad(168))
q.bed(M, P)
q.nightstand(M, P)

# ------- computador
pc.tower(P, (-.700, 1.02, Z), rad(3))
pc.monitor(P, (-.02, 1.02, Z), rad(0))
pc.speaker(P, 'speaker_l', (-.335, 1.09, Z), rad(9))
pc.speaker(P, 'speaker_r', (.300, 1.09, Z), rad(-9), True)
pc.keyboard(P, (-.055, .920, Z), rad(-1.5))
pc.mousepad(P, (.335, .930, Z), rad(-4))
pc.mouse(P, (.330, .940, Z + .0052), rad(-8))
MC = tube('mcable', [(.322, .998, Z + .013), (.318, 1.03, Z + .005), (.36, 1.09, Z + .003), (.40, 1.20, Z + .003), (.37, 1.34, Z + .003), (.30, 1.47, Z + .003)], .0019, P['cable'])
pc.modem(P, (.500, 1.350, Z), rad(-12))
pc.webcam(P, (.045, 1.06, Z + .062 + .384), rad(-6))
pc.floppy_disk(P, 'trabalho', (-.585, .895, Z + .0018), (0, 0, rad(12)))
pc.floppy_disk(P, 'boot', (-.690, .905, Z + .0018), (0, 0, rad(-9)))
pc.floppy_disk(P, 'secreto', (-.655, .885, Z + .0055), (0, 0, rad(31)))
ob.can(P, (-.445, .985, Z), rad(-70))
ob.mug(P, (.560, 1.110, Z), rad(-35))
ob.cellphone(P, (.545, .905, Z), rad(-14))
ob.camera(P, (.760, .960, Z), rad(-24))
ob.rubik(P, (.665, 1.085, Z), rad(27))
ob.mp3(P, (.440, 1.150, Z), rad(-62))
pc.cd_spindle(P, (.770, 1.230, Z))
for i, k in enumerate(('mix', 'labirinto', 'revista', 'virgem')):
    pc.cd(P, k, [(.215, 1.205, Z + .0002), (.690, .905, Z + .0002), (.800, 1.095, Z + .0002), (.770, 1.230, Z + .0292)][i], (0, 0, rad((20, -15, 40, 8)[i])))
q.sticky('sticky1', (-.213, 1.0025, Z + .062 + .335), (rad(-3), 0, rad(3)))
q.sticky('sticky2', (.166, 1.0025, Z + .062 + .372), (rad(-3), rad(5), 0))
lg, lo = ph('desk_lamp_arm_01', (.834, 1.285, Z), (0, 0, rad(98)), 1.0, gname='lamp', id='lamp')
bpy.context.view_layer.update()
_l = lo['desk_lamp_arm_01']
_b = [_l.matrix_world @ _l.data.vertices[v].co for p in _l.data.polygons if p.material_index == 1 for v in p.vertices]
_c = sum(_b, Vector()) / len(_b)
_far = max((_l.matrix_world @ v.co for v in _l.data.vertices), key=lambda p: -abs(p.z - _c.z) - (p - _c).length)
_n = sum(((_l.matrix_world.to_3x3() @ p.normal) * p.area for p in _l.data.polygons if (_l.matrix_world @ p.center - _c).length < .13 and p.material_index == 0), Vector())
print('LAMP', _c, _n)
bpy.context.scene['lamp_p'] = list(_c)
bpy.context.scene['lamp_d'] = [-.25, -.10, -1]
ph('rubber_duck_toy', (-.70, 1.06, Z + .428), (0, 0, rad(-20)), .27, gname='duck', id='duck')
ph('stationery_supplies', (.605, 1.265, Z), (0, 0, rad(30)), 1.0, only=['stationery_supplies_pencilcup'], gname='cup')
print_quad(None, 'folha', .148, .210, (.455, 1.02, Z + .0008), (rad(-90), 0, rad(9)))

# ------- prateleira
x = q.books(None, -.80, S, q.Y1 - .185, 3, range(12))
x2 = q.cd_row(None, x + .012, S, q.Y1 - .165, 20)
ph('alarm_clock_01', (-.045, q.Y1 - .12, S), (0, 0, rad(-14)), .92, gname='alarm', id='alarm')
_v = bpy.data.materials['alarm_clock_01_Glass'].node_tree.nodes['Principled BSDF']
for _n, _x in (('Base Color', (1, 1, 1, 1)), ('Alpha', .06), ('Metallic', 0), ('Roughness', .04), ('Transmission Weight', 0)):
    for _k in list(_v.inputs[_n].links):
        bpy.data.materials['alarm_clock_01_Glass'].node_tree.links.remove(_k)
    _v.inputs[_n].default_value = _x
ob.lava_lamp(P, (.095, q.Y1 - .115, S))

# ------- canto direito: impressora, bancada da TV, console
g, _ = ph('side_table_01', (1.22, 1.185, 0), (0, 0, 0), 1.12, gname='side')
pc.printer(P, (1.22, 1.175, .551 * 1.12), rad(-4))
g = group('stack', (1.22, 1.17, .2))
print_quad(None, 'revista1', .200, .262, (1.10, 1.08, .3635), (rad(-90), 0, rad(12)))
ob.bin_(P, (1.18, .690, 0))
pc.strip(P, (.56, 1.44, 0), rad(90))
ph('small_wooden_table_01', (1.525, -.33, 0), (0, 0, rad(-90)), 1.12, gname='tvstand')
TZ = .533 * 1.12
ph('television_02', (1.555, -.20, TZ), (0, 0, rad(-90)), 1.28, gname='tv', id='tv')
b = group('tv_tube', (-.001, 0, .2575), parent=bpy.data.objects['tv'])
bm = bmesh.new()
W_, H_, n_ = .306, .2295, 20
gr = [[bm.verts.new(((i / n_ - .5) * W_, -.1238 + (((i / n_ - .5) * W_) ** 2 + ((j / n_ - .5) * H_) ** 2) / 1.9, (j / n_ - .5) * H_)) for i in range(n_ + 1)] for j in range(n_ + 1)]
uv_ = bm.loops.layers.uv.new('UVMap')
for j in range(n_):
    for i in range(n_):
        f = bm.faces.new((gr[j][i], gr[j][i + 1], gr[j + 1][i + 1], gr[j + 1][i]))
        for l, (a, c_) in zip(f.loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))):
            l[uv_].uv = (a / n_, c_ / n_)
s_ = new_obj('screen_tv', bm, mat('screen_tv', '#0a0d0c', .07, coat=.4), b, 60)
if s_.data.polygons[0].normal.y > 0:
    s_.data.flip_normals()
s_['fixed_uv'] = True
s_['dyn'] = 1
ob.console(P, (1.500, -.68, TZ), rad(-78))
ob.gamepad(P, (.62, -.34, .0165), rad(200), 0, 'pad1')
ob.gamepad(P, (.98, -.62, .0165), rad(140), 0, 'pad2')
ob.pad_cable(P, (.602, -.29, .030), (1.36, -.565, TZ + .024), [(.60, -.24, .020), (.72, -.10, .019), (.94, -.16, .0185), (.90, -.36, .0185), (1.02, -.40, .0185), (1.16, -.42, .003), (1.26, -.455, .004), (1.31, -.50, .10), (1.335, -.54, .40)])
ob.pad_cable(P, (1.010, -.584, .030), (1.355, -.602, TZ + .024), [(1.04, -.55, .0185), (1.12, -.62, .010), (1.20, -.62, .003), (1.28, -.60, .05), (1.32, -.60, .45)])
for i, n in enumerate(('turbo', 'orbital')):
    bx = group('game_' + n, (.52 + .02 * i, -.66 - .012 * i, .0155 + .0074 + .0148 * i), (0, 0, rad(24 + 13 * i)), id='game_' + n, dyn=1)
    rbox('gb', (.135, .190, .0142), (0, 0, 0), .0016, P['black'], bx, 3)
    print_quad(bx, 'caixa_' + n, .131, .185, (0, 0, .0072), (rad(-90), 0, 0))

# ------- estante, som, livros grandes
sx = q.X1 - .372 * .92 / 2 - .012
ph('wooden_display_shelves_01', (sx, -1.36, 0), (0, 0, rad(180)), .92, gname='rack')
bz = 1.556 * .92
ph('boombox', (sx - .01, -1.36, bz), (0, 0, rad(-90)), .78, gname='boombox', id='boombox')

# ------- parede, teto e chão
q.poster('poster_banda', .50, .71, (.62, q.Y1 - .001, 1.52), 0, 1)
q.poster('poster_praia', .56, .795, (q.X0 + .001, -1.05, 1.50), rad(90), .6, tilt=.6)
q.poster('poster_turbo', .50, .71, (q.X1 - .001, -.12, 1.72), rad(-90), .8, tilt=-.8)
c = group('calendar', (-1.33, q.Y1 - .002, 1.50), id='calendar')
rbox('cb', (.27, .004, .39), (0, -.002, 0), .0006, P['white'], c, 1)
print_quad(c, 'calendario', .268, .387, (0, -.0042, 0))
g, o = ph('postcard_set_01', (0, 0, 0), (0, 0, 0), 1, gname='postcards', id='postcards')
rng = random.Random(6)
for i, n in enumerate(sorted(o)):
    b = o[n]
    me = b.data
    ctr = sum((v.co for v in me.vertices), Vector()) / len(me.vertices)
    me.transform(Matrix.Translation(-ctr))
    if i > 11:
        bpy.data.objects.remove(b)
        continue
    b.matrix_basis = Matrix()
    b.rotation_mode = 'XYZ'
    b.location = (q.X1 - .004 - .001 * (i % 3), .48 + (i % 4) * .155 + rng.uniform(-.012, .012), 1.22 + (i // 4) * .125 + rng.uniform(-.01, .01))
    b.rotation_euler = Euler((rad(rng.uniform(-6, 6)), 0, 0)).to_matrix().to_4x4().__matmul__(Matrix(((0, 0, -1, 0), (-1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1)))).to_euler()
ph('ceiling_fan', (.05, -.30, q.H), (0, 0, 0), .82, gname='fan', id='fan')
ph('cardboard_box_01', (-1.30, 1.17, 0), (0, 0, rad(82)), .95, gname='box')
ph('football', (.93, -1.62, 0), (0, 0, 0), 1, only=['football_inflated'], gname='ball', id='ball')
ph('Ukulele_01', (-.98, q.Y1 - .001 - .06, .0), (rad(0), 0, 0), 1.0, gname='uke', id='uke')
ob.landline(P, (-.60, -1.70, .5225), rad(180))
def nicho(col, z):
    return group('nicho', (1.476, -.888 - .3175 * col, z), (0, 0, rad(-90)))


q.books(nicho(0, 1.072), .012, 0, 0, 5, (3, 7, 0, 10, 5, 8, 1, 2))
q.cd_row(nicho(0, .732), .014, 0, .004, 20)
q.cd_row(nicho(1, .732), .010, 0, .004, 13)
q.books(nicho(2, .732), .012, 0, 0, 9, (11, 4, 6, 9, 0, 3))
q.books(nicho(2, 1.072), .060, 0, .004, 7, (2, 5, 10, 7, 1))
q.cd_row(nicho(1, .382), .150, 0, .006, 14)
for i, (n, a) in enumerate((('revista2', 4), ('revista1', -7), ('revista2', 11))):
    print_quad(None, n, .200, .262, (1.60, -1.655, .3835 + .0022 * i), (rad(-90), 0, rad(90 + a)))
ob.cradle(P, (1.545, -1.352, 1.072), rad(-90))
ob.paper_ball((.40, .86, Z + .026), .026, 5)
ph('throw_pillows_01', (-1.22, -1.50, .60), (rad(-52), 0, rad(8)), .72, only=['throw_pillows_01_pillow01'], gname='cushion', id='cushion')
print_quad(None, 'revista2', .200, .262, (-1.12, -.30, .565), (rad(-90), 0, rad(-24)))

bpy.context.view_layer.update()
print('objetos', len(bpy.data.objects), 'tris', sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in bpy.data.objects if o.type == 'MESH'))

# ------- UVs, arestas vivas e junção por âncora (nó interativo ou móvel)


def anchor(o):
    p = o.parent
    while p and not (p.get('id') or p.get('dyn')):
        p = p.parent
    return p




def sem_avesso(o):
    """Casca fechada com volume negativo está do avesso: some no navegador e assa preta."""
    bm = bmesh.new()
    bm.from_mesh(o.data)
    vistos, vira = set(), []
    for f in bm.faces:
        if f in vistos:
            continue
        pilha, casca = [f], []
        vistos.add(f)
        fechada = True
        while pilha:
            h = pilha.pop()
            casca.append(h)
            for e in h.edges:
                fechada &= len(e.link_faces) == 2
                for k in e.link_faces:
                    if k not in vistos:
                        vistos.add(k)
                        pilha.append(k)
        c = sum((h.calc_center_median() for h in casca), Vector()) / len(casca)
        if fechada and sum((h.calc_center_median() - c).dot(h.normal) * h.calc_area() for h in casca) < 0:
            vira += casca
    if vira:
        bmesh.ops.reverse_faces(bm, faces=vira)
        bm.to_mesh(o.data)
        print('avesso', o.name, len(vira))
    bm.free()


buckets = {}
for o in list(bpy.data.objects):
    if o.type != 'MESH' or o.get('skip') or o.get('slat') is not None:
        continue
    if not o.get('ph'):
        if o.data.users > 1:
            o.data = o.data.copy()
        box_uv(o)
        sem_avesso(o)
        a = o.get('smooth')
        if a:
            o.data.set_sharp_from_angle(angle=rad(a))
        else:
            for p in o.data.polygons:
                p.use_smooth = False
    if o.get('dyn') or o.get('ph') or o.get('id') or o.get('blrail'):
        continue
    an = anchor(o)
    k = (an.name if an else '_', 'decal' if o.get('decal') else 'm')
    if not an:                      # estáticos sem dono: arquitetura separada do resto
        root = o
        while root.parent:
            root = root.parent
        k = ('_room' if root.name == 'room' else '_static', k[1])
    buckets.setdefault(k, []).append((o, an))
for (n, kind), lst in buckets.items():
    an = lst[0][1]
    for o, _ in lst:
        mw = o.matrix_world.copy()
        o.parent = None
        o.matrix_world = mw
        for l in o.data.uv_layers:
            pass
    bpy.context.view_layer.update()
    objs = [o for o, _ in lst]
    bpy.ops.object.select_all(action='DESELECT')
    # espaço da âncora: as malhas unidas ficam com transformação identidade
    inv = an.matrix_world.inverted() if an else Matrix()
    for o in objs:
        flip = (inv @ o.matrix_world).determinant() < 0
        o.data.transform(inv @ o.matrix_world)
        if flip:
            o.data.flip_normals()
        o.matrix_world = Matrix()
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    r = objs[0]
    r.name = f'{n}__{kind}'
    for k in list(r.keys()):
        del r[k]
    if kind == 'decal':
        r['decal'] = 1
    if an:
        r.parent = an
        r.matrix_parent_inverse = Matrix()
        r.matrix_basis = Matrix()
for o in bpy.data.objects:
    if o.type == 'MESH' and not o.get('ph') and not o.get('decal') and not o.get('fixed_uv') or (o.type == 'MESH' and o.name in ('mouse_body',)):
        md = o.modifiers.new('wn', 'WEIGHTED_NORMAL')
        md.keep_sharp = True
bpy.context.view_layer.update()
for e in [o for o in bpy.data.objects if o.type == 'EMPTY' and not o.children and not (o.get('id') or o.get('dyn') or 'socket' in o.name)]:
    bpy.data.objects.remove(e)
# mapas ficam por referência
print('nós', len(bpy.data.objects))
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(WORK, 'quarto.blend'))
