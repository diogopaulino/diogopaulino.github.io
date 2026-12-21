"""Modelos originais no Blender 4.3 para Jurassic, Neon Rider, Rastro Vermelho e River Knight.
blender -b -t 2 --python tests/blender/driving.py
Medidas em metros nos eixos do Three (+Y para cima e +Z para a proa).
"""
import bpy
import json
import struct
from mathutils import Vector
from pathlib import Path
from math import sin, cos, tau

ROOT = Path(__file__).resolve().parents[2] / 'labs'
ink = '202529'
black = '10161b'
br = 'bd7838'
brass = 'ffcd66'
chrome = 'c0ccd1'

def p(v):
    return Vector((v[0], -v[2], v[1]))

def clear():
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete()
    bpy.ops.object.select_all(action='DESELECT')

def paint(h):
    ob = bpy.context.object
    ob['h'] = h
    return ob

def box(h, at, dims, r=0, angle=0):
    bpy.ops.mesh.primitive_cube_add(size=1, location=p(at))
    ob = paint(h)
    ob.scale = (dims[0], dims[2], dims[1])
    ob.rotation_euler[1] = -angle
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if r:
        mod = ob.modifiers.new('Cantos chanfrados', 'BEVEL')
        mod.width = r
        mod.segments = 2 if r > 0.04 else 1
        bpy.ops.object.modifier_apply(modifier=mod.name)
    return ob

def tube(h, a, b, r, n=10, r2=None):
    axis = p(b) - p(a)
    bpy.ops.mesh.primitive_cone_add(vertices=n, radius1=r, radius2=r2 if r2 is not None else r, depth=axis.length, location=(p(b) + p(a)) * 0.5)
    ob = paint(h)
    ob.rotation_euler = axis.to_track_quat('Z', 'Y').to_euler()

def ring(h, at, r, t, axis=(0, 0, 1), n=18):
    bpy.ops.mesh.primitive_torus_add(major_segments=n, minor_segments=5, major_radius=r, minor_radius=t, location=p(at))
    ob = paint(h)
    ob.rotation_euler = p(axis).to_track_quat('Z', 'Y').to_euler()

def spring(x):
    """Hélice contínua de sete espiras, inclinada no mesmo eixo do amortecedor."""
    points, faces = [], []
    axis = Vector((0, 1, 0.52)).normalized()
    u = Vector((1, 0, 0))
    v = axis.cross(u)
    for i in range(71):
        t = i * tau / 10
        radius = u * cos(t) + v * sin(t)
        center = Vector((x, 0.461, -0.687)) + axis * (i * 0.00425) + radius * 0.044
        for j in range(5):
            a = j * tau / 5
            points.append(p(center + 0.01 * (radius * cos(a) + axis * sin(a))))
            if i > 0:
                k, q = i * 5 + j, i * 5 + (j + 1) % 5
                faces.append((k - 5, k, q, q - 5))
    mesh = bpy.data.meshes.new('Mola')
    mesh.from_pydata(points, [], faces)
    obj = bpy.data.objects.new('Amortecedor', mesh)
    obj['h'] = 'ff9c23'
    bpy.context.collection.objects.link(obj)


def compact(path):
    """Uma primitiva opaca por acessório, sem UV. Coordenadas em 16 bits e
    normais e pigmentos em 8 bits. O carregador do Three lê a extensão nativamente.
    """
    data = path.read_bytes()
    header_length = struct.unpack_from('<I', data, 12)[0]
    gltf = json.loads(data[20:20 + header_length])
    binary = data[28 + header_length:]
    obj = gltf['meshes'][0]['primitives'][0]
    attrs = obj['attributes']
    assert attrs == {'POSITION': 0, 'NORMAL': 1, 'TEXCOORD_0': 2, 'COLOR_0': 3} and obj['indices'] == 4
    views, gltf['bufferViews'] = gltf['bufferViews'], []
    packed = bytearray()
    for i, accessor in enumerate(gltf['accessors']):
        if i == attrs['TEXCOORD_0']:
            continue
        view = views[accessor['bufferView']]
        start = view.get('byteOffset', 0)
        buf = binary[start:start + view['byteLength']]
        if i in (0, 1, 3):
            assert accessor['componentType'] == 5126 and accessor['type'] == 'VEC3'
            rows = struct.iter_unpack('<fff', buf)
            if i == 0:
                scale = max(abs(v) for v in accessor['min'] + accessor['max'])
                gltf['nodes'][0]['scale'] = [scale / 32767] * 3
                def quantize(v):
                    return round(v / scale * 32767)
                buf = b''.join(struct.pack('<hhhxx', *map(quantize, row)) for row in rows)
                for k in ('min', 'max'):
                    accessor[k] = list(map(quantize, accessor[k]))
                accessor['componentType'] = 5122
                view['byteStride'] = 8
            else:
                # Cada vértice ocupa múltiplo de quatro bytes, inclusive as normais.
                is_normal = i == 1
                code, limit, lower = ('<bbbx', 127, -1) if is_normal else ('<BBBx', 255, 0)
                buf = b''.join(struct.pack(code, *(round(max(lower, min(1, x)) * limit) for x in row)) for row in rows)
                accessor['componentType'] = 5120 if is_normal else 5121
                accessor['normalized'] = True
                view['byteStride'] = 4
        accessor['bufferView'] = len(gltf['bufferViews'])
        gltf['bufferViews'].append(view)
        view['byteLength'] = len(buf)
        view['byteOffset'] = len(packed)
        packed.extend(buf)
        packed.extend(bytes(-len(packed) % 4))
    del gltf['accessors'][attrs.pop('TEXCOORD_0')]
    attrs['COLOR_0'] -= 1
    obj['indices'] -= 1
    gltf['buffers'][0]['byteLength'] = len(packed)
    gltf['extensionsRequired'] = gltf['extensionsUsed'] = ['KHR_mesh_quantization']
    gltf['materials'][0]['doubleSided'] = False
    info = json.dumps(gltf, separators=(',', ':')).encode()
    info += b' ' * (-len(info) % 4)
    header = struct.pack('<4sIIII', b'glTF', 2, 28 + len(info) + len(packed), len(info), 0x4e4f534a)
    path.write_bytes(header + info + struct.pack('<II', len(packed), 0x004e4942) + packed)


def save(app, name, rough, metal):
    for ob in bpy.context.scene.objects:
        colour = tuple((int(ob['h'][i:i + 2], 16) / 255 for i in (0, 2, 4))) + (1.0,)
        attr = ob.data.color_attributes.new(name='Pigmento', type='BYTE_COLOR', domain='CORNER')
        for val in attr.data:
            val.color_srgb = colour
        ob.data.color_attributes.active_color = attr
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.join()
    ob = bpy.context.object
    ob.name = name
    del ob['h']
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    mat = bpy.data.materials.new(name + ' · pátina')
    mat.use_nodes = True
    tree = mat.node_tree
    paint = tree.nodes.new('ShaderNodeVertexColor')
    paint.layer_name = 'Pigmento'
    shader = tree.nodes.get('Principled BSDF')
    shader.inputs['Roughness'].default_value = rough
    shader.inputs['Metallic'].default_value = metal
    tree.links.new(paint.outputs['Color'], shader.inputs['Base Color'])
    ob.data.materials.append(mat)
    path = ROOT / app / 'assets'
    path.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=str(path / (name + '.glb')), export_format='GLB', export_animations=False,
        export_cameras=False, export_lights=False, export_yup=True,
        export_extras=False, export_vertex_color='ACTIVE'
    )
    compact(path / (name + '.glb'))
    clear()


bpy.ops.wm.read_factory_settings(use_empty=True)

# Bagageiro, estojo de emergência, cintas e lona enrolada.
for s in [-1, 1]:
    for z in [-1.45, 0.025]:
        tube(black, (s * 0.656, 1.944, z), (s * 0.656, 2.255, z), 0.027)
    for y in [2.134, 2.255]:
        tube(ink, (s * 0.656, y, -1.505), (s * 0.656, y, 0.083), 0.025)
for z in [-1.478, 0.055]:
    tube('555e62', (-0.656, 2.255, z), (0.656, 2.255, z), 0.02)
for z in [-1.43, -1.11, -0.78, -0.42, -0.13, 0.018]:
    box(black, (0, 2.13, z), (1.32, 0.045, 0.08), 0.01)
for s in [-1, 1]:
    x = s * 0.312
    box('b8472c' if s == 1 else '687045', (x, 2.314, -0.973), (0.57, 0.317, 0.79), 0.037)
    box(ink, (x, 2.422, -0.973), (0.58, 0.032, 0.798), 0.012)
    box('e1623f' if s == 1 else '8d945c', (x, 2.473, -0.973), (0.58, 0.09, 0.798), 0.024)
    for k in [-1, 1]:
        bx = x + k * 0.19
        box('38332c', (bx, 2.353, -0.973), (0.043, 0.342, 0.815), 0.013)
        box(brass, (bx, 2.396, -1.389), (0.06, 0.08, 0.023), 0.007)
        box(black, (bx, 2.396, -1.402), (0.043, 0.04, 0.01))
    box(ink, (x, 2.305, -1.38), (0.185, 0.04, 0.026), 0.01)
for w, d in [(0.09, 0.29), (0.29, 0.09)]:
    box('fffbe1', (0.312, 2.521, -0.973), (w, 0.009, d))
tube('a48059', (-0.54, 2.34, -0.241), (0.54, 2.34, -0.241), 0.176, 16)
for x in [-0.43, -0.16, 0.16, 0.43]:
    tube('393730', (x, 2.34, -0.241), (x + 0.058, 2.34, -0.241), 0.187, 16)
save('jurassic', 'expedition', 0.69, 0.18)

# Suspensão traseira, carenagem ventilada, piscas e suporte de placa.
for s in [-1, 1]:
    x = 0.144 * s
    tube('454452', (x, 0.39, -0.71), (x, 0.47, -0.04), 0.065, 8)
    tube('b7bdc9', (x, 0.386, -0.727), (x, 0.76, -0.533), 0.023)
    spring(x)
    tube('9993ac', (x, 0.38, -0.72), (0.202 * s, 0.38, -0.72), 0.06)
    tube(black, (0.202 * s, 0.38, -0.72), (0.215 * s, 0.38, -0.72), 0.035, 6)
    tube('393747', (0.144 * s, 0.74, -0.54), (0.22 * s, 0.83, -0.9), 0.036)
    tube('aeb6d2', (0.184 * s, 0.827, -0.865), (0.306 * s, 0.827, -0.865), 0.015)
    box('ff842d', (0.311 * s, 0.827, -0.871), (0.09, 0.048, 0.075), 0.012)
    box('655785', (0.183 * s, 0.77, -0.704), (0.066, 0.167, 0.377), 0.027)
    for z in [-0.837, -0.759, -0.681]:
        box('181423', (0.218 * s, 0.75, z), (0.011, 0.081, 0.047), 0.005)
    tube('605f6d', (0.137 * s, 0.771, -0.793), (0.098 * s, 0.684, -1.013), 0.018)
box(ink, (0, 0.689, -1.025), (0.266, 0.116, 0.018), 0.008)
box('e5efd1', (0, 0.692, -1.036), (0.239, 0.087, 0.012))
for i in range(6):
    x = (i - 2.5) * 0.035
    box('242337', (x, 0.692, -1.044), (0.012, 0.048, 0.005))
    box('242337', (x + 0.009, 0.706, -1.044), (0.02, 0.009, 0.005))
save('neon-rider', 'rearset', 0.37, 0.56)

# Alforjes de couro, cantil e laço presos atrás da sela.
for s in [-1, 1]:
    x = 0.379 * s
    box('753b22', (x, -0.195, -0.523), (0.145, 0.318, 0.306), 0.038)
    box('9a552a', (x, -0.101, -0.523), (0.16, 0.133, 0.318), 0.031)
    for z in [-0.62, -0.43]:
        box('4a2718', (x, -0.175, z), (0.172, 0.25, 0.028), 0.01)
        box('d49846', (0.471 * s, -0.16, z), (0.019, 0.043, 0.037), 0.004)
    box('633419', (s * 0.181, 0.036, -0.51), (0.371, 0.022, 0.14), 0.01, s * -0.159)
    ring('4d2717', (0.214 * s, 0.122, -0.44), 0.087, 0.013, (1, 0, 0))
    box('daa450', (0.214 * s, 0.139, -0.535), (0.049, 0.043, 0.016), 0.006)
for i in range(3):
    ring('c29055', (-0.388, -0.157, -0.71 - i * 0.018), 0.127 - 0.012 * i, 0.012, (0, 0, 1), 22)
box('4a2718', (-0.388, -0.054, -0.735), (0.059, 0.066, 0.076), 0.012)
tube('ac994f', (0.378, -0.189, -0.679), (0.378, -0.189, -0.742), 0.116, 20)
tube('75663b', (0.378, -0.189, -0.74), (0.378, -0.189, -0.758), 0.1, 20)
ring(brass, (0.378, -0.189, -0.761), 0.087, 0.007)
tube(chrome, (0.378, -0.104, -0.706), (0.378, -0.039, -0.706), 0.038, 12)
tube('a45e2d', (0.378, -0.039, -0.706), (0.378, -0.012, -0.706), 0.03)
save('rastro-vermelho', 'saddlery', 0.78, 0.09)

# Rosa dos ventos de latão e asas douradas sobre a verga da vela.
tube('744527', (0, 0, -0.18), (0, 0, 0.13), 0.347, 16)
ring(brass, (0, 0, -0.196), 0.331, 0.032)
ring('935521', (0, 0, -0.218), 0.184, 0.014)
tube('298783', (0, 0, -0.216), (0, 0, -0.321), 0.164, 12, 0.066)
for i in range(12):
    a = tau * i / 12
    tube('dea340' if i % 2 else brass, (0.18 * sin(a), 0.18 * cos(a), -0.212), (0.317 * sin(a), 0.317 * cos(a), -0.212), 0.048, 5, 0.008)
for s in [-1, 1]:
    for i in range(5):
        x1 = s * (0.253 + i * 0.103)
        y1 = -0.127 + i * 0.022
        x2 = s * (0.68 + i * 0.166)
        y2 = -0.07 + i * 0.111
        tube('965119', (x1, y1 - 0.042, -0.03), (x2, y2 - 0.017, -0.03), 0.108, 6, 0.062)
        tube('f2ba50', (x1, y1, -0.086), (x2, y2, -0.086), 0.094, 6, 0.053)
        tube('ffdb70', (x2, y2, -0.086), (x2 + s * 0.166, y2 + 0.058, -0.071), 0.054, 6, 0.004)
    tube(br, (0.294 * s, 0.069, 0), (1.079 * s, 0.222, 0), 0.105, 7, 0.062)
    tube('d69642', (0.62 * s, 0.16, 0), (0.94 * s, -0.46, 0.134), 0.042, 8)
    for i in range(3):
        ring('e3a653', (s * (1.93 + 0.13 * i), -0.463, 0.154), 0.072, 0.022, (1, 0, 0), 10)
save('river-knight', 'windrose', 0.42, 0.47)
