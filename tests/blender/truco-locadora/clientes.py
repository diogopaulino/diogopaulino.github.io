"""Clientes da locadora com fundo transparente, iluminados pela loja.  clientes.py <amostras> <saida> [nomes...]
Cada um sai de pé no balcão, com expressões do rosto, e andando do fundo da loja (oito quadros)."""
import loja as LJ
from loja import *
sp, out = int(sys.argv[1]), os.path.abspath(sys.argv[2]) + '/'; os.makedirs(out, exist_ok=True)
A, P, C = 'Adults/', 'Professions/', 'Children/'
QUEM = dict(dirce=P + 'Business_Female_02', helio=A + 'Male_Adult_14', marcelo=A + 'Male_Adult_12', beto=C + 'Male_Child_01', sandra=A + 'Female_Adult_08', lucia=A + 'Female_Adult_05', wagner=A + 'Male_Adult_08', carol=A + 'Female_Adult_17', tania=A + 'Female_Adult_13')
CALMO = dict(AK_44_MouthSmileLeft=.3, AK_45_MouthSmileRight=.3, AK_03_BrowInnerUp=.12, AK_19_EyeSquintLeft=.12, AK_20_EyeSquintRight=.12)
SERIO = dict(AK_44_MouthSmileLeft=.1, AK_45_MouthSmileRight=.1)
E = dict(pisca=[dict(AK_09_EyeBlinkLeft=.5, AK_10_EyeBlinkRight=.5), dict(AK_09_EyeBlinkLeft=1, AK_10_EyeBlinkRight=1)], fala=[dict(AK_25_JawOpen=.28, AK_34_MouthLowerDownLeft=.4, AK_35_MouthLowerDownRight=.4), dict(AK_25_JawOpen=.15, AK_38_MouthPucker=.55)],
    ri=[dict(AK_44_MouthSmileLeft=.5, AK_45_MouthSmileRight=.5, AK_25_JawOpen=.1, AK_07_CheekSquintLeft=.4, AK_08_CheekSquintRight=.4), dict(AK_44_MouthSmileLeft=.95, AK_45_MouthSmileRight=.95, AK_25_JawOpen=.24, AK_07_CheekSquintLeft=.8, AK_08_CheekSquintRight=.8, AK_19_EyeSquintLeft=.4, AK_20_EyeSquintRight=.4)],
    bravo=[dict(AK_01_BrowDownLeft=.5, AK_02_BrowDownRight=.5, AK_36_MouthPressLeft=.3, AK_37_MouthPressRight=.3), dict(AK_01_BrowDownLeft=1, AK_02_BrowDownRight=1, AK_19_EyeSquintLeft=.5, AK_20_EyeSquintRight=.5, AK_36_MouthPressLeft=.6, AK_37_MouthPressRight=.6, AK_30_MouthFrownLeft=.6, AK_31_MouthFrownRight=.6)],
    duvida=[dict(AK_03_BrowInnerUp=.4, AK_04_BrowOuterUpLeft=.4), dict(AK_03_BrowInnerUp=.8, AK_04_BrowOuterUpLeft=.9, AK_30_MouthFrownLeft=.3, AK_31_MouthFrownRight=.3, AK_38_MouthPucker=.25)])
def rosto(p, q):
    b = dict(SERIO if p['id'] in ('sandra', 'tania', 'wagner') else CALMO)
    if any('Mouth' in k or 'Jaw' in k for k in q): b = {k: v for k, v in b.items() if 'Mouth' not in k}
    for k, v in q.items(): b[k] = b.get(k, 0) + v
    G.face(p, **b)
def novo(k):
    p = G.load(QUEM[k], k); p['id'] = k; p['f'] = Vector((0, -1, 0)); p['r'] = Vector((1, 0, 0)); p['base'] = {b.name: b.matrix_basis.copy() for b in p['arm'].pose.bones}; p['loc'] = p['arm'].location.copy(); return p
def zera(p):
    for b in p['arm'].pose.bones: b.matrix_basis = p['base'][b.name].copy()
    p['arm'].location = p['loc'].copy(); bpy.context.view_layer.update()
def chao(p, x, y):
    """Leva a pessoa a (x, y) com o pé mais baixo no chão."""
    a = p['arm']; d = Vector((x, y, 0)) - G.at(p, 'Pelvis'); d.z = 0; a.location += d; bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get(); o = p['mesh'].evaluated_get(dg); me = o.to_mesh(); z = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', z); M_ = np.array(o.matrix_world); zz = (z.reshape(-1, 3) @ M_[:3, :3].T + M_[:3, 3])[:, 2].min(); o.to_mesh_clear(); a.location.z -= zz; bpy.context.view_layer.update()
def bracos(p, ang=0, dobra=14):
    for s, k in (('L', 1), ('R', -1)):
        o = G.at(p, s + ' UpperArm'); t = rad(ang * k); G.aim(p, s + ' UpperArm', o + Vector((k * .20, -math.sin(t), -1))); e = G.at(p, s + ' Forearm'); u = t + rad(dobra + abs(ang) * .5); G.aim(p, s + ' Forearm', e + Vector((k * .02, -math.sin(u), -math.cos(u)))); G.curl(p, s, (18, 22, 26, 30), (5, 8, 8))
def parado(p, seed):
    r = random.Random(seed); bracos(p, 0, 12); q = r.uniform(-7, 7); G.turn(p, 'Spine', Quaternion((0, 0, 1), rad(q))); G.turn(p, 'Neck', Quaternion((0, 0, 1), rad(-q))); G.turn(p, 'Head', Quaternion((0, 1, 0), rad(r.uniform(-4, 4)))); chao(p, 0, 1.5)
    if p['id'] != 'beto': s, k = r.choice((('L', 1), ('R', -1))); G.reach(p, s, (k * .19, 1.0, 1.035), (k * .5, 1.5, 1.0)); h = G.at(p, s + ' Hand'); G.aim(p, s + ' Hand', h + Vector((-k * .03, -.1, -.012)))
    G.look(p, (0, -.15, 1.62))
def anda(p, fase):
    """Passada vista de frente: coxa, joelho e braço em contrafase, com o tronco girando de leve."""
    for s, k in (('L', 0), ('R', math.pi)):
        t = fase + k; c = 23 * math.sin(t); j = 8 + 46 * max(0, math.sin(t + 1.9)) ** 1.5; X = Vector((1, 0, 0)); h = G.at(p, s + ' Thigh'); G.aim(p, s + ' Thigh', h + Vector(((1 if s == 'L' else -1) * .035, -math.sin(rad(c)), -math.cos(rad(c))))); q = G.at(p, s + ' Calf'); G.aim(p, s + ' Calf', q + Vector((0, -math.sin(rad(c - j)), -math.cos(rad(c - j)))))
    bracos(p, -20 * math.sin(fase), 16); G.turn(p, 'Spine', Quaternion((0, 0, 1), rad(5 * math.sin(fase)))); G.turn(p, 'Neck', Quaternion((0, 0, 1), rad(-5 * math.sin(fase)))); chao(p, 0, 4.2)
if __name__ == '__main__':
    L = LJ.monta('balcao', sp); S = bpy.context.scene; w, h = L['size']; S.render.film_transparent = True
    for o in bpy.data.objects:
        if o.type != 'MESH': continue
        if o.name.startswith(('tampo', 'beirada', 'corpo')): o.is_holdout = True
        else: o.visible_camera = False
    S.camera.data.dof.focus_distance = 1.65
    def caixa(x0, z0, x1, z1, y): a, b = project((x0, y, z1)), project((x1, y, z0)); return [int(a[0]) // 2 * 2, int(a[1]) // 2 * 2, int(b[0]) // 2 * 2, int(b[1]) // 2 * 2]
    info = {}
    for k in sys.argv[3:] or QUEM:
        if os.path.exists(out + k + '.json'): continue
        p = novo(k); rosto(p, {}); parado(p, k); c = G.at(p, 'Head') + Vector((0, -.07, .05)); topo = c.z + .24
        corpo = caixa(-.43, .92, .43, topo, 1.42); corpo[3] = int(project((0, .98, 1.0))[1]) // 2 * 2; cara = caixa(c.x - .105, c.z - .13, c.x + .105, c.z + .13, c.y); S.cycles.samples = sp; render(out + k + '-corpo.png', corpo)
        for e, qs in E.items():
            for i, q in enumerate(qs): rosto(p, q); render(out + f'{k}-{e}-{i}.png', cara)
        rosto(p, {}); S.cycles.samples = max(16, sp // 2); passo = caixa(-.42, -.02, .42, topo + .02, 4.2)
        for i in range(8): zera(p); anda(p, i / 8 * 2 * math.pi); render(out + f'{k}-passo-{i}.png', passo)
        p['arm'].rotation_mode = 'XYZ'; giro = p['arm'].rotation_euler.copy()
        for i in range(8): zera(p); p['arm'].rotation_euler = giro; bpy.context.view_layer.update(); anda(p, i / 8 * 2 * math.pi); p['arm'].rotation_euler.rotate(Quaternion((0, 0, 1), math.pi)); bpy.context.view_layer.update(); chao(p, 0, 4.2); render(out + f'{k}-volta-{i}.png', passo)
        json.dump(dict(corpo=corpo, rosto=cara, passo=passo), open(out + k + '.json', 'w')); print('PRONTO', k, flush=True)
        bpy.data.objects.remove(p['mesh']); bpy.data.objects.remove(p['arm'])
