"""Bake de irradiância no Cycles com remoção de ruído (OIDN) e dilatação de bordas."""
import bpy
import numpy as np


def denoise(a):
    """a: HxWx4 float linear."""
    h, w = a.shape[:2]
    src = bpy.data.images.new('dn_src', w, h, float_buffer=True, alpha=True)
    src.pixels.foreach_set(a.astype(np.float32).ravel())
    src.update()
    import tempfile, os
    d = tempfile.mkdtemp()
    src.filepath_raw = d + '/a.exr'; src.file_format = 'OPEN_EXR'; src.save()
    im = bpy.data.images.load(d + '/a.exr')
    sc = bpy.data.scenes.new('dn')
    sc.use_nodes = True
    nt = sc.node_tree
    nt.nodes.clear()
    i = nt.nodes.new('CompositorNodeImage'); i.image = im
    n = nt.nodes.new('CompositorNodeDenoise')
    c = nt.nodes.new('CompositorNodeComposite')
    nt.links.new(i.outputs[0], n.inputs[0]); nt.links.new(n.outputs[0], c.inputs[0])
    sc.render.resolution_x, sc.render.resolution_y = w, h
    sc.render.resolution_percentage = 100
    sc.render.image_settings.file_format = 'OPEN_EXR'
    sc.render.filepath = d + '/b.exr'
    sc.view_settings.view_transform = 'Raw' if 'Raw' in str(sc.view_settings.bl_rna.properties['view_transform'].enum_items.keys()) else 'Standard'
    bpy.ops.render.render(write_still=True, scene=sc.name)
    r = bpy.data.images.load(d + '/b.exr')
    o = np.empty(w * h * 4, np.float32); r.pixels.foreach_get(o)
    bpy.data.scenes.remove(sc)
    for x in (src, im, r):
        bpy.data.images.remove(x)
    return o.reshape(h, w, 4)


def bake(obj, uvname, size, spp, world=(0, 0, 0), strength=1, bounces=4, dn=True):
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.samples = spp
    s.cycles.use_adaptive_sampling = False
    s.cycles.max_bounces = s.cycles.diffuse_bounces = bounces
    s.cycles.glossy_bounces = 1
    s.cycles.caustics_reflective = s.cycles.caustics_refractive = False
    s.cycles.sample_clamp_indirect = 6
    w = bpy.data.worlds.get('bk') or bpy.data.worlds.new('bk')
    s.world = w; w.use_nodes = True
    bg = w.node_tree.nodes['Background']
    bg.inputs[0].default_value = (*world, 1); bg.inputs[1].default_value = strength
    img = bpy.data.images.new('bake', size, size, float_buffer=True, alpha=True)
    img.generated_color = (0, 0, 0, 0)
    for m in obj.data.materials:
        nt = m.node_tree
        n = nt.nodes.get('BAKE') or nt.nodes.new('ShaderNodeTexImage')
        n.name = 'BAKE'; n.image = img
        for k in nt.nodes:
            k.select = False
        n.select = True; nt.nodes.active = n
    obj.data.uv_layers.active = obj.data.uv_layers[uvname]
    bpy.ops.object.select_all(action='DESELECT')
    obj.select_set(True); bpy.context.view_layer.objects.active = obj
    b = s.render.bake
    b.use_pass_direct = b.use_pass_indirect = True
    b.use_pass_color = False
    b.margin = max(4, size // 256); b.margin_type = 'EXTEND'
    bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, use_clear=True, margin=b.margin)
    a = np.empty(size * size * 4, np.float32); img.pixels.foreach_get(a)
    a = a.reshape(size, size, 4)
    empty = a[..., 3] < .5
    if empty.any() and not empty.all():                                  # sem fundo preto: o denoise não escurece as emendas das ilhas
        from scipy import ndimage
        a = a[tuple(ndimage.distance_transform_edt(empty, return_distances=False, return_indices=True))]
    a[..., 3] = 1
    bpy.data.images.remove(img)
    if dn:
        a = denoise(a)
    for m in obj.data.materials:
        n = m.node_tree.nodes.get('BAKE')
        if n:
            m.node_tree.nodes.remove(n)
    return a
