"""Cria o segundo canal de UV (lightmap) e grava quarto-lm.blend. Atlas A: arquitetura e móveis. Atlas B: objetos."""
import bpy, sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
W = os.environ['BEIGE_WORK']
bpy.ops.wm.open_mainfile(filepath=W + '/quarto.blend')
MOVEL = ('cd_tray', 'n2_tray', 'football', 'disk_', 'disc_', 'game_', 'paper_ball', 'handset', 'page_pivot', 'cube', 'mouse', 'ceiling_fan_blades', 'ball_', 'can', 'screen_', 'slat', 'outside', 'glass', 'lava_glass')
SALA = ('_room', '_static', 'desk', 'bed', 'chair', 'door', 'blinds', 'drawer', 'rack', 'side', 'tvstand', 'box', 'fan', 'drawer_', 'rug', 'poster', 'calendar', 'small_wooden', 'side_table', 'wooden_display', 'cardboard', 'ceiling_fan', 'switch', 'bin')
# densidade relativa: o que se vê de perto recebe mais texels
PESO = {'desk_top': 2.4, '_room__m': 1.0, '_static__m': 1.0, 'tower': 1.5, 'monitor': 1.8, 'keyboard': 2.2, 'phone': 3, 'modem': 1.7, 'rug': 1.0}
MAT = {'ceiling': .45, 'trim': .6, 'floor': 1.35, 'black': .6, 'cable': .4, 'cableb': .4, 'cable_blue': .4, 'hole': .25, 'pages': .5, 'steel': .6, 'chrome': .3}
sc = bpy.context.scene


def up(o):
    while o:
        yield o
        o = o.parent


def moving(o):
    return any(p.name.startswith(MOVEL) for p in up(o)) and not any(p.name.startswith(('cardboard', 'mousepad', 'candle')) for p in up(o))


rec = []
for o in bpy.data.objects:
    if o.type != 'MESH':
        continue
    if o.data.users > 1 and o.get('slat') is None:
        o.data = o.data.copy()
    mv = moving(o)
    o['mv'] = 1 if mv else 0
    if mv or o.get('skip') or o.get('skipbake') or (o.get('dyn') and not o.get('lit')):
        continue
    for k in list(o.modifiers):
        bpy.context.view_layer.objects.active = o
    rec.append(o)
# aplica modificadores (normais ponderadas) antes de abrir as UVs
dg = bpy.context.evaluated_depsgraph_get()
for o in [o for o in bpy.data.objects if o.type == 'MESH' and o.modifiers]:
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    o.modifiers.clear()
    o.data = me

area = {'A': 0, 'B': 0}
for o in rec:
    root = [p.name for p in up(o)]
    at = 'A' if any(n.startswith(SALA) for n in root) and not any(n.startswith(('disk', 'boombox', 'game')) for n in root) else 'B'
    o['lm'] = at
    s = o.matrix_world.to_scale()
    area[at] += sum(p.area for p in o.data.polygons) * s[0] * s[1]
    l = o.data.uv_layers.new(name='LM')
    o.data.uv_layers.active = l
    o.data.uv_layers['LM'].active = True
print('receptores', len(rec), {k: round(v, 2) for k, v in area.items()})
for at in 'AB':
    objs = [o for o in rec if o['lm'] == at]
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0, area_weight=0, correct_aspect=False, scale_to_bounds=False)
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode='OBJECT')
    for o in objs:
        k = max([v for n, v in PESO.items() if any(p.name.startswith(n) for p in up(o))] or [1])
        if o.get('decal'):
            k = .3
        s = o.matrix_world.to_scale()[0]
        uv = o.data.uv_layers['LM'].data
        for p in o.data.polygons:
            m = o.data.materials[p.material_index].name if o.data.materials else ''
            f = k * MAT.get(m, 1)
            if f != 1:
                for i in p.loop_indices:
                    uv[i].uv = uv[i].uv * f
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, margin_method='FRACTION', margin=.0016 if at == 'A' else .0018, shape_method='CONCAVE')
    bpy.ops.object.mode_set(mode='OBJECT')
    # aproveitamento
    a = 0
    for o in objs:
        uv = o.data.uv_layers['LM'].data
        for p in o.data.polygons:
            q = [uv[i].uv for i in p.loop_indices]
            a += abs(sum(q[i].x * q[(i + 1) % len(q)].y - q[(i + 1) % len(q)].x * q[i].y for i in range(len(q)))) / 2
    print('atlas', at, len(objs), 'uso', round(a, 3))
for o in rec:
    o.data.uv_layers['UVMap' if 'UVMap' in o.data.uv_layers else o.data.uv_layers[0].name].active_render = True
bpy.ops.wm.save_as_mainfile(filepath=W + '/quarto-lm.blend')
