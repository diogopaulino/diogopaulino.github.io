"""Pessoas da Microsoft Rocketbox (MIT) prontas para o Cycles: malha subdividida, pele com espalhamento, olhos úmidos,
cabelo com recorte, pose por osso e expressão por shape key. Unidades em metro, z para cima, pessoa olhando para -y."""
import bpy, glob, io, math, os, contextlib
from mathutils import Matrix, Quaternion, Vector, Euler
RB = os.environ.get('ROCKETBOX', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'rocketbox')) + '/Assets/Avatars/'
LOW = {}

def image(path, data=False):
    im = bpy.data.images.load(path, check_existing=True)
    im.colorspace_settings.name = 'Non-Color' if data else 'sRGB'
    return im

def material(m, tex, kind, tint=None):
    m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear(); N = nt.nodes.new; L = nt.links.new
    out = N('ShaderNodeOutputMaterial'); b = N('ShaderNodeBsdfPrincipled'); L(b.outputs[0], out.inputs[0])
    t = lambda p, d=False: (lambda n: (setattr(n, 'image', image(p, d)), n)[1])(N('ShaderNodeTexImage'))
    col = t(tex['color']); src = col.outputs['Color']
    if tint:
        x = N('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = 'MULTIPLY'; x.inputs[0].default_value = 1
        L(src, x.inputs[6]); x.inputs[7].default_value = (*tint, 1); src = x.outputs[2]
    L(src, b.inputs['Base Color'])
    if tex.get('normal'):
        n = t(tex['normal'], True); nm = N('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value = 1.0
        L(n.outputs[0], nm.inputs['Color']); L(nm.outputs[0], b.inputs['Normal'])
    if tex.get('specular'):
        s = t(tex['specular'], True); r = N('ShaderNodeMapRange')
        r.inputs['From Max'].default_value = .6; r.inputs['To Min'].default_value = .62 if kind == 'head' else .85; r.inputs['To Max'].default_value = .34 if kind == 'head' else .5
        L(s.outputs[0], r.inputs['Value']); L(r.outputs[0], b.inputs['Roughness'])
    if kind == 'head':
        b.inputs['Subsurface Weight'].default_value = 1.0
        b.inputs['Subsurface Radius'].default_value = (1.0, .32, .16)
        b.inputs['Subsurface Scale'].default_value = .0045
        b.inputs['Specular IOR Level'].default_value = .45
    if kind in ('opacity', 'glasses'):
        L(col.outputs['Alpha'], b.inputs['Alpha']); b.inputs['Roughness'].default_value = .42
    return m

def load(ident, name=None, levels=1, tints=None):
    """Devolve dict(arm, mesh, keys). ident: 'Adults/Male_Adult_03'."""
    d = RB + ident; before = set(bpy.data.objects)
    with contextlib.redirect_stdout(io.StringIO()):
        bpy.ops.import_scene.fbx(filepath=glob.glob(d + '/Export/*facial.fbx')[0], use_anim=False)
    new = [o for o in bpy.data.objects if o not in before]
    arm = next(o for o in new if o.type == 'ARMATURE'); me = max((o for o in new if o.type == 'MESH'), key=lambda o: len(o.data.polygons))
    for o in new:
        if o not in (arm, me): bpy.data.objects.remove(o)
    files = glob.glob(d + '/Textures/*')
    for i, s in enumerate(me.material_slots):
        k = next((k for k in ('glasses', 'opacity', 'head', 'body') if k in s.material.name.lower()), 'body')
        tex = {c: next((f for f in files if f'_{k}_{c}' in f.lower()), None) for c in ('color', 'normal', 'specular')}
        if k == 'glasses':
            tex['color'] = next(f for f in files if '_glasses_opacity_color' in f.lower()); lente = {v for q in me.data.polygons if q.material_index == i for v in q.vertices}
            for b in (me.data.shape_keys.key_blocks if me.data.shape_keys else [me.data]):
                pts = b.data if hasattr(b, 'data') else b.vertices
                for v in lente: pts[v].co += me.matrix_world.to_3x3().inverted() @ Vector((0, -.009, 0))
        if not tex['color']: print('sem textura', ident, s.material.name, files); continue
        material(s.material, tex, k, (tints or {}).get(k))
    for p in me.data.polygons: p.use_smooth = True
    if levels:
        m = me.modifiers.new('sub', 'SUBSURF'); m.levels = m.render_levels = levels
    arm.name = name or ident.split('/')[-1]; me.name = arm.name + '-malha'
    return dict(arm=arm, mesh=me, keys=me.data.shape_keys.key_blocks if me.data.shape_keys else {})

def face(p, **k):
    for b in p['keys']:
        if b.name != p['keys'][0].name: b.value = 0
    for n, v in k.items():
        for b in p['keys']:
            if b.name == n: b.slider_max = max(1, v); b.slider_min = min(0, v); b.value = v; break
        else: raise KeyError(n)

def aim(p, bone, target, roll=None):
    """Gira o osso (no espaço do mundo) para que o eixo osso -> filho aponte para `target`."""
    pb = p['arm'].pose.bones['Bip01 ' + bone]; bpy.context.view_layer.update()
    M = p['arm'].matrix_world @ pb.matrix
    child = next(c for c in pb.children if c.name.endswith(CHILD.get(bone, '')) or bone not in CHILD)
    a = (p['arm'].matrix_world @ child.head) - (p['arm'].matrix_world @ pb.head); b = Vector(target) - (p['arm'].matrix_world @ pb.head)
    turn(p, bone, a.rotation_difference(b))

CHILD = {'L UpperArm': 'L Forearm', 'R UpperArm': 'R Forearm', 'L Forearm': 'L Hand', 'R Forearm': 'R Hand', 'L Thigh': 'L Calf', 'R Thigh': 'R Calf', 'L Calf': 'L Foot', 'R Calf': 'R Foot', 'L Hand': 'L Finger2', 'R Hand': 'R Finger2'}

def turn(p, bone, q):
    """Aplica a rotação q (mundo) em torno da cabeça do osso."""
    arm = p['arm']; pb = arm.pose.bones['Bip01 ' + bone]; bpy.context.view_layer.update()
    W = arm.matrix_world; M = W @ pb.matrix; h = W @ pb.head
    R = Matrix.Translation(h) @ q.to_matrix().to_4x4() @ Matrix.Translation(-h)
    pb.matrix = W.inverted() @ R @ M; bpy.context.view_layer.update()

def rot(p, bone, axis, deg): turn(p, bone, Quaternion(Vector(axis), math.radians(deg)))

def at(p, bone):
    bpy.context.view_layer.update(); return p['arm'].matrix_world @ p['arm'].pose.bones['Bip01 ' + bone].head

def reach(p, side, target, pole):
    """Cinemática inversa de dois ossos: leva o punho a `target` com o cotovelo para o lado de `pole`."""
    s = at(p, side + ' UpperArm'); e = at(p, side + ' Forearm'); h = at(p, side + ' Hand'); t = Vector(target)
    a = (e - s).length; b = (h - e).length; d = t - s; L = min(d.length, (a + b) * .999); u = d.normalized()
    x = (a * a - b * b + L * L) / (2 * L); y = math.sqrt(max(0, a * a - x * x)); v = Vector(pole) - s; v = (v - u * v.dot(u)).normalized()
    aim(p, side + ' UpperArm', s + u * x + v * y); aim(p, side + ' Forearm', s + u * L)

def local(p, bone, axis, deg):
    """Soma uma rotação no eixo local do osso (dedos: z dobra)."""
    pb = p['arm'].pose.bones['Bip01 ' + bone]; pb.rotation_mode = 'QUATERNION'
    pb.rotation_quaternion = pb.rotation_quaternion @ Quaternion(Vector(axis), math.radians(deg))

def curl(p, side, degs, thumb=(0, 0, 0)):
    """degs: por dedo (indicador..mínimo), dobra das três falanges."""
    for f, d in zip('1234', degs):
        for j, a in zip(('', '1', '2'), d if hasattr(d, '__len__') else (d, d, d * .8)): local(p, f'{side} Finger{f}{j}', (0, 0, 1), a)
    for j, a in zip(('', '1', '2'), thumb): local(p, f'{side} Finger0{j}', (0, 0, 1), a)
    bpy.context.view_layer.update()

def sit(p, x, y, seat, yaw, lean=8, spread=9, tuck=0):
    """Senta a pessoa com o quadril em (x, y), assento em z = seat, olhando para yaw (0 = -y)."""
    a = p['arm']; a.rotation_mode = 'XYZ'; a.rotation_euler = (a.rotation_euler[0], a.rotation_euler[1], a.rotation_euler[2] + yaw); bpy.context.view_layer.update()
    f = Vector((math.sin(yaw), -math.cos(yaw), 0)); r = Vector((-f.y, f.x, 0))   # r: esquerda da pessoa
    for s, k in (('L', 1), ('R', -1)):
        h = at(p, s + ' Thigh'); d = (f + r * k * math.tan(math.radians(spread))).normalized(); aim(p, s + ' Thigh', h + d + Vector((0, 0, -.06)))
        c = at(p, s + ' Calf'); aim(p, s + ' Calf', c + Vector((0, 0, -1)) - f * (.12 + tuck))
    q = Quaternion(r, math.radians(-lean)) if False else Quaternion(r, math.radians(lean))
    for b in ('Spine', 'Spine1', 'Spine2'): turn(p, b, Quaternion(r, math.radians(lean / 3)))
    turn(p, 'Neck', Quaternion(r, math.radians(-lean * .6)))
    a.location += Vector((x, y, seat + .10)) - at(p, 'Pelvis'); bpy.context.view_layer.update()
    p['f'], p['r'] = f, r
    return p

def look(p, target, neck=.35, limit=60):
    """Vira pescoço e cabeça para o alvo."""
    h = at(p, 'Head') + Vector((0, 0, .07)); d = (Vector(target) - h).normalized(); f = p['f']
    yaw = math.degrees(math.atan2(f.cross(d).z, f.x * d.x + f.y * d.y)); yaw = max(-limit, min(limit, yaw)); pit = math.degrees(math.asin(d.z))
    for b, k in (('Neck', neck), ('Head', 1 - neck)): turn(p, b, Quaternion(Vector((0, 0, 1)), math.radians(yaw * k)))
    side = Quaternion(Vector((0, 0, 1)), math.radians(yaw)) @ p['r']; turn(p, 'Head', Quaternion(side, math.radians(-pit * .75)))
