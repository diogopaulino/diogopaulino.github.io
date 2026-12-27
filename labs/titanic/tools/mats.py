"""Cores e propriedades só para o cálculo de luz no Cycles. No app os materiais são os de src/materials.js."""
import bpy

TEX = {}


def lin(h):
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c]


def make(name, color='808080', rough=.6, metal=0., emit=0., ecolor=None, tex=None, scale=1., alpha=1.):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    c = lin(color)
    if emit:
        e = nt.nodes.new('ShaderNodeEmission')
        e.inputs[0].default_value = (*lin(ecolor or color), 1)
        e.inputs[1].default_value = emit
        nt.links.new(e.outputs[0], out.inputs[0])
        return m
    b = nt.nodes.new('ShaderNodeBsdfPrincipled')
    b.inputs['Base Color'].default_value = (*c, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['Alpha'].default_value = alpha
    if tex:
        uv = nt.nodes.new('ShaderNodeUVMap'); uv.uv_map = 'UVMap'
        mp = nt.nodes.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (scale, scale, 1)
        im = nt.nodes.new('ShaderNodeTexImage')
        im.image = bpy.data.images.load(tex, check_existing=True)
        mx = nt.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'
        mx.inputs[0].default_value = 1
        mx.inputs[7].default_value = (*c, 1)
        nt.links.new(uv.outputs[0], mp.inputs[0]); nt.links.new(mp.outputs[0], im.inputs[0])
        nt.links.new(im.outputs[0], mx.inputs[6]); nt.links.new(mx.outputs[2], b.inputs['Base Color'])
    nt.links.new(b.outputs[0], out.inputs[0])
    return m
