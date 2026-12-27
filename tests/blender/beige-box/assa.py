"""Assa a irradiância difusa (direta + indireta) de cada grupo de luz. python assa.py grupo[,grupo] atlas tamanho amostras"""
import bpy, sys, os, math, time
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
W = os.environ['BEIGE_WORK']
bpy.ops.wm.open_mainfile(filepath=W + '/quarto-lm.blend')
import luzes
grps, atlases, size, spp = sys.argv[1].split(','), sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
os.makedirs(W + '/lm', exist_ok=True)
sc = bpy.context.scene
sc.render.engine = 'CYCLES'
c = sc.cycles
c.samples = spp
c.max_bounces = 8
c.diffuse_bounces = 7
c.glossy_bounces = 1
c.transparent_max_bounces = 6
c.caustics_reflective = c.caustics_refractive = False
c.sample_clamp_indirect = 8
c.use_adaptive_sampling = False
sc.render.bake.margin = 6
sc.render.bake.margin_type = 'EXTEND'
sc.render.bake.use_clear = True
for m in bpy.data.materials:
    if not m.use_nodes:
        continue
    b = m.node_tree.nodes.get('Principled BSDF')
    if not b:
        continue
    for n in ('Normal', 'Metallic'):
        for l in list(b.inputs[n].links):
            m.node_tree.links.remove(l)
    b.inputs['Metallic'].default_value = 0
    b.inputs['Coat Weight'].default_value = 0
    b.inputs['Transmission Weight'].default_value = 0
for o in bpy.data.objects:
    if o.type == 'MESH' and (o.get('mv') or o.get('skipbake') or o.get('decal')) and o.get('slat') is None:
        o.hide_render = True if o.get('mv') or o.get('skipbake') else False
for g in grps:
    if g != 'guia':
        luzes.setup(g)
    for at in atlases:
        objs = [o for o in bpy.data.objects if o.get('lm') == at]
        im = bpy.data.images.new(f'lm_{g}_{at}', size, size, float_buffer=True, alpha=True)
        im.colorspace_settings.name = 'Non-Color'
        mats = {s.material for o in objs for s in o.material_slots if s.material}
        for m in mats:
            nt = m.node_tree
            n = nt.nodes.get('LMT') or nt.nodes.new('ShaderNodeTexImage')
            n.name = 'LMT'
            n.image = im
            nt.nodes.active = n
        bpy.ops.object.select_all(action='DESELECT')
        for o in objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]
        t = time.time()
        if g == 'guia':     # normal e posição de cada texel: seguram as bordas na limpeza do ruído
            c.samples = 1
            for kind in ('NORMAL', 'POSITION'):
                bpy.ops.object.bake(type=kind, normal_space='OBJECT', uv_layer='LM')
                a = np.empty(size * size * 4, 'float32')
                im.pixels.foreach_get(a)
                np.save(f'{W}/lm/{kind.lower()}_{at}.npy', a.reshape(size, size, 4)[::-1].astype('float16'))
            c.samples = spp
            print('GUIA', at, round(time.time() - t), 's', flush=True)
            continue
        bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, uv_layer='LM')
        a = np.empty(size * size * 4, 'float32')
        im.pixels.foreach_get(a)
        a = a.reshape(size, size, 4)[::-1]
        np.save(f'{W}/lm/{g}_{at}.npy', a.astype('float16'))
        print('ASSADO', g, at, round(time.time() - t), 's  média', float(a[..., :3][a[..., 3] > 0].mean()), 'max', float(a[..., :3].max()), flush=True)
        bpy.data.images.remove(im)
