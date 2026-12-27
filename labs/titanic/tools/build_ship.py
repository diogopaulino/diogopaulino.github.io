"""Exporta labs/titanic/assets/ship.glb e o mapa de luz (R = oclusão do céu, G = lâmpadas de bordo).
uso: python build_ship.py <pasta_saida> [--preview arquivo.png] [--bake tamanho amostras]"""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import bpy
from kit import *
import mats, ship
from ship import K, H

s = reset()
C = dict(hull_red='6b1f1a', hull_black='0c0c0e', gold='c9962e', hull_white='e9e6dd', white='ece9e1', deck='b9a27c', roof='8f8b80', buff='c9893f', soot='0d0d0f',
         void='020202', mast='8a5a2c', wire='1a1a1a', rail='e8e6e0', teak='6e4a2a', iron='17181a', bronze='9a7238', brass='b08d3f', tarp='7d7564', boat='efece4',
         boat_in='8d6e4a', canvas='d8d2c0', steel='6a6c70', white_s='ece9e1', door='5b3a20', port_rim='7a6a48', cowl_in='7a1d16', inner='8a8478', inner_floor='6a5a48', dome='d8e6ea', rope='c8b48a')
E = dict(win_lit='ffcf8a', win_prom='ffcf8a', port_lit='ffcf8a', lamp_white='fff0d0', lamp_deck='ffd9a0', lamp_red='ff2010', lamp_green='10ff50')
for k, c in C.items():
    mats.make(k, c, metal=1. if k in ('brass', 'bronze', 'gold') else 0)
for k, c in E.items():
    mats.make(k, c, emit=1.5)
for k in ('win_dim', 'port_dark'):
    mats.make(k, '14181c', .1)
objs = {}
for name, G in K.g.items():
    me = mesh_from(name, G, bpy.data.materials.get(name) or mats.make(name))
    objs[name] = link(bpy.data.objects.new(name, me))
protos = {}
for name, (k, _) in K.protos.items():
    em = bpy.data.objects.new(name, None); link(em); protos[name] = em
    for mt, G in k.g.items():
        o = link(bpy.data.objects.new(name + '__' + mt, mesh_from(name + '__' + mt, G, bpy.data.materials.get(mt) or mats.make(mt))))
        o.parent = em

# letreiros: contorno de fonte projetado no costado
def lettering(txt, s0, h, size, side, mat='gold_letter', stern=False):
    cu = bpy.data.curves.new('t', 'FONT'); cu.body = txt; cu.size = size; cu.space_character = 1.25
    cu.resolution_u = 3
    o = link(bpy.data.objects.new('t', cu))
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
    bpy.data.objects.remove(o)
    v = np.array([p.co[:2] for p in me.vertices])
    w = v[:, 0].max()
    out = []
    for x, y in v:
        ss = s0 + (x if side > 0 else w - x) * (1)
        # bombordo lê da proa para a popa; boreste, da popa para a proa
        out.append(H.P(ss, h + y + H.sheer(ss), side, .02))
    K2.raw(mat, out, [tuple(p.vertices) for p in me.polygons])


K2 = Kit()
mats.make('gold_letter', 'd9b45a')
for side in (1, -1):
    lettering('TITANIC', 8.6, 19.9, .82, side)
    lettering('TITANIC', 252.0, 20.05, .7, side)
    lettering('LIVERPOOL', 252.0, 19.35, .5, side)
objs['gold_letter'] = link(bpy.data.objects.new('gold_letter', mesh_from('gold_letter', K2.g['gold_letter'], bpy.data.materials['gold_letter'])))
for f in objs['gold_letter'].data.materials:
    f.use_backface_culling = False

args = sys.argv


def place_boats(coll):
    """Botes e turcos na posição de viagem (só para luz e pré-visualização)."""
    for n, st in H.BOATS.items():
        for side in (1, -1):
            kind = 'cutter' if n == 1 else 'boat'
            x = side * (H.half(st, H.DECK['A']) - (1.7 if n > 1 else -.2))
            y = H.DECK['boat'] - H.T0 + (.75 if n > 1 else 1.2)
            for ch in protos[kind].children:
                o = link(bpy.data.objects.new('b', ch.data)); o.matrix_world = bmat(T(x, y, H.MID - st)); coll.append(o)
            for dz in (-3.9, 3.9):
                for nm in ('davit_base', 'davit_arm'):
                    for ch in protos[nm].children:
                        o = link(bpy.data.objects.new('d', ch.data))
                        o.matrix_world = bmat(T(side * (H.half(st, H.DECK['A']) - .75), H.DECK['boat'] - H.T0, H.MID - st + dz) @ S(side, 1, 1)); coll.append(o)


if '--preview' in args:
    place_boats([])
    for nm, em in protos.items():
        for ch in em.children:
            ch.hide_render = True
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[0].default_value = (.55, .68, .85, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .8
    l = bpy.data.lights.new('sun', 'SUN'); l.energy = 3.5; l.angle = .01
    lo = link(bpy.data.objects.new('sun', l)); lo.rotation_euler = (.75, .15, .9)
    cam = bpy.data.cameras.new('c'); co = link(bpy.data.objects.new('c', cam)); s.camera = co; cam.clip_end = 3000
    from mathutils import Vector
    s.cycles.samples = 24; s.cycles.use_denoising = True
    base = args[args.index('--preview') + 1]
    views = dict(prof=((-420, 14, 0), (0, 14, 0), 24), bow=((-46, 16, 178), (0, 12, 90), 45), stern=((-48, 6, -190), (0, 8, -110), 45), deck=((-9.5, 21.2, 70), (-6, 20, 20), 60), top=((-60, 60, 60), (0, 18, 20), 50), prow=((-24, 20, 146), (0, 13, 118), 50), props=((-22, -4, -150), (0, -4, -118), 50))
    sel = args[args.index('--views') + 1].split(',') if '--views' in args else views
    for n in sel:
        p, t, fov = views[n]
        bp, bt = Vector(b3([p])[0]), Vector(b3([t])[0])
        co.location = bp; co.rotation_euler = (bt - bp).to_track_quat('-Z', 'Y').to_euler()
        cam.lens_unit = 'FOV'; cam.angle = math.radians(fov * (1.6 if n != 'prof' else 1.6))
        s.render.resolution_x, s.render.resolution_y = 1500, 640 if n == 'prof' else 850
        s.render.filepath = f'{base}_{n}.png'
        bpy.ops.render.render(write_still=True)
    sys.exit()

# ---------------------------------------------------------------- mapa de luz
from bakekit import orient
orient([o for o in objs.values()], False, 40.)
OUT = args[1]
os.makedirs(OUT, exist_ok=True)
LM = ['deck', 'white', 'roof', 'hull_white', 'buff']
bpy.ops.object.select_all(action='DESELECT')
for n in LM:
    objs[n].select_set(True)
bpy.context.view_layer.objects.active = objs[LM[0]]
bpy.ops.object.join()
J = bpy.context.view_layer.objects.active
lm = J.data.uv_layers.new(name='LM')
J.data.uv_layers.active = lm
bpy.ops.object.mode_set(mode='EDIT')
bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=.0006, margin_method='FRACTION')
bpy.ops.object.mode_set(mode='OBJECT')

if '--bake' in args:
    import bakekit
    i = args.index('--bake')
    N, spp = int(args[i + 1]), int(args[i + 2])
    for k in E:
        m = bpy.data.materials[k]
        for nd in m.node_tree.nodes:
            if nd.type == 'EMISSION':
                nd.inputs[1].default_value = 0
    sky = bakekit.bake(J, 'LM', N, spp, world=(1, 1, 1), strength=1)
    for k in ('win_lit', 'win_prom', 'port_lit'):
        for nd in bpy.data.materials[k].node_tree.nodes:
            if nd.type == 'EMISSION':
                nd.inputs[1].default_value = .9
    for (x, y, z) in ship.lamps:
        l = bpy.data.lights.new('p', 'POINT'); l.energy = 26; l.shadow_soft_size = .08; l.color = (1, 1, 1)
        o = link(bpy.data.objects.new('p', l)); o.location = b3([(x, y - .16, z)])[0]
    lamp = bakekit.bake(J, 'LM', N, spp, world=(0, 0, 0), strength=0)
    g = lambda a: a[..., :3].mean(-1)
    np.save(OUT + '/ship_sky.npy', g(sky)); np.save(OUT + '/ship_lamp.npy', g(lamp))
    from PIL import Image
    enc = lambda a, k: np.clip((np.clip(a / k, 0, 1) ** .5) * 255 + .5, 0, 255).astype(np.uint8)
    im = np.stack([enc(g(sky), 1.0), enc(g(lamp), 4.0), np.zeros((N, N), np.uint8)], -1)[::-1]
    Image.fromarray(im).save(OUT + '/ship-light.png')

if '--glb' in args:
    for o in list(bpy.data.objects):
        o.select_set(False)
    keep = [o for o in bpy.data.objects if o.type in ('MESH', 'EMPTY')]
    for o in keep:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=OUT + '/ship.glb', export_format='GLB', use_selection=True, export_yup=True, export_apply=False,
                              export_materials='EXPORT', export_image_format='NONE', export_animations=False, export_extras=False)
print('OK', K.tris())
