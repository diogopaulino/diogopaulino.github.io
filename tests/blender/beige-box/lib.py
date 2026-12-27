"""Base de modelagem do quarto de Beige Box: primitivas com cantos reais, UV em metros e materiais."""
import bpy, bmesh, math, os
from mathutils import Vector, Matrix, Euler

WORK = os.environ['BEIGE_WORK']      # texturas baixadas e geradas
PH = os.path.join(WORK, 'ph')
GEN = os.path.join(WORK, 'gen')
MM = 0.001
_mats = {}


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = 'METRIC'


def image(path, data=False):
    im = bpy.data.images.load(path, check_existing=True)
    if data:
        im.colorspace_settings.name = 'Non-Color'
    return im


def mat(name, color=(1, 1, 1), rough=0.5, metal=0.0, tile=0.12, tex=None, normal=None, nstr=1.0,
        rmap=None, coat=0.0, coat_rough=0.2, emit=None, estr=1.0, alpha=None, trans=0.0, ior=1.5,
        sheen=0.0, cut=False, two=False):
    """tile = metros por repetição da textura. As UVs em metros são divididas por ele."""
    if name in _mats:
        return _mats[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    b = nt.nodes['Principled BSDF']
    I = b.inputs
    if isinstance(color, str):
        h = color.lstrip('#')
        c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
        color = [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c]
    I['Base Color'].default_value = (*color[:3], 1)
    I['Roughness'].default_value = rough
    I['Metallic'].default_value = metal
    I['IOR'].default_value = ior
    if coat:
        I['Coat Weight'].default_value = coat
        I['Coat Roughness'].default_value = coat_rough
    if sheen:
        I['Sheen Weight'].default_value = sheen
    if trans:
        I['Transmission Weight'].default_value = trans
    if emit is not None:
        I['Emission Color'].default_value = (*emit, 1)
        I['Emission Strength'].default_value = estr

    def img(path, data):
        n = nt.nodes.new('ShaderNodeTexImage')
        n.image = image(path, data)
        return n
    if tex:
        t = img(tex, False)
        if tuple(color[:3]) == (1, 1, 1):
            nt.links.new(t.outputs['Color'], I['Base Color'])
        else:
            # O exportador glTF reconhece MIX/MULTIPLY como baseColorFactor.
            mx = nt.nodes.new('ShaderNodeMix')
            mx.data_type = 'RGBA'
            mx.blend_type = 'MULTIPLY'
            mx.inputs[0].default_value = 1
            nt.links.new(t.outputs['Color'], mx.inputs[6])
            mx.inputs[7].default_value = (*color[:3], 1)
            nt.links.new(mx.outputs[2], I['Base Color'])
        if cut:
            nt.links.new(t.outputs['Alpha'], I['Alpha'])
    if rmap:
        t = img(rmap, True)
        sep = nt.nodes.new('ShaderNodeSeparateColor')
        nt.links.new(t.outputs['Color'], sep.inputs[0])
        ml = nt.nodes.new('ShaderNodeMath')
        ml.operation = 'MULTIPLY'
        ml.inputs[1].default_value = rough
        nt.links.new(sep.outputs[1], ml.inputs[0])
        nt.links.new(ml.outputs[0], I['Roughness'])
    if normal:
        t = img(normal, True)
        nm = nt.nodes.new('ShaderNodeNormalMap')
        nm.inputs['Strength'].default_value = nstr
        nt.links.new(t.outputs['Color'], nm.inputs['Color'])
        nt.links.new(nm.outputs['Normal'], I['Normal'])
    if alpha is not None:
        I['Alpha'].default_value = alpha
    m.use_backface_culling = not two
    m['tile'] = tile
    _mats[name] = m
    return m


def ph_mat(name, set_name, tile, color=(1, 1, 1), rough=1.0, nstr=1.0, **k):
    d = f'{PH}/tex/{set_name}'
    return mat(name, color, rough, tile=tile, tex=f'{d}/diff.jpg', normal=f'{d}/nor.jpg', nstr=nstr,
               rmap=f'{d}/arm.jpg', **k)


# ------------------------------------------------------------------ malhas --

def new_obj(name, bm, m=None, parent=None, smooth=35):
    me = bpy.data.meshes.new(name)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    if m:
        me.materials.append(m)
    if parent:
        o.parent = parent
    if smooth:
        for p in me.polygons:
            p.use_smooth = True
        o['smooth'] = smooth
    return o


def group(name, loc=(0, 0, 0), rot=(0, 0, 0), parent=None, **props):
    e = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(e)
    e.location = loc
    e.rotation_euler = rot
    e.empty_display_size = .05
    if parent:
        e.parent = parent
    for k, v in props.items():
        e[k] = v
    return e


def put(o, loc=None, rot=None, scale=None):
    if loc is not None:
        o.location = loc
    if rot is not None:
        o.rotation_euler = rot
    if scale is not None:
        o.scale = scale if hasattr(scale, '__len__') else (scale,) * 3
    return o


def rring(w, h, r, n=5):
    """Contorno de retângulo arredondado (XZ), anti-horário, 4*(n+1) pontos."""
    r = max(1e-5, min(r, w / 2 - 1e-6, h / 2 - 1e-6))
    pts = []
    for cx, cz, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90),
                       (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for i in range(n + 1):
            a = math.radians(a0 + 90 * i / n)
            pts.append((cx + r * math.cos(a), cz + r * math.sin(a)))
    return pts


def loft(name, rings, m=None, parent=None, n=5, cap0=True, cap1=True, smooth=35, axis='y'):
    """rings: (w, h, pos, r[, cx, cz]) empilhados ao longo do eixo. Base de quase todo gabinete."""
    bm = bmesh.new()
    prev = None
    first = None
    for ring in rings:
        w, h, y, r = ring[:4]
        cx, cz = (ring[4], ring[5]) if len(ring) > 4 else (0, 0)
        cur = []
        for px, pz in rring(w, h, r, n):
            p = (px + cx, y, pz + cz) if axis == 'y' else (px + cx, pz + cz, y) if axis == 'z' else (y, px + cx, pz + cz)
            cur.append(bm.verts.new(p))
        if prev:
            for i in range(len(cur)):
                j = (i + 1) % len(cur)
                bm.faces.new((prev[i], prev[j], cur[j], cur[i]))
        else:
            first = cur
        prev = cur
    if cap0:
        bm.faces.new(first)
    if cap1:
        bm.faces.new(prev)
    return new_obj(name, bm, m, parent, smooth)


def rbox(name, size, loc=(0, 0, 0), b=0.002, m=None, parent=None, seg=3, rot=None, smooth=35):
    """Caixa com chanfro arredondado de verdade."""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    b = min(b, min(size) * .49)
    if b > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=b, segments=seg, profile=.5, affect='EDGES')
    o = new_obj(name, bm, m, parent, smooth)
    return put(o, loc, rot)


def lathe(name, prof, m=None, parent=None, seg=40, loc=(0, 0, 0), rot=None, smooth=40, arc=360):
    """prof: [(raio, z)] girado em Z."""
    bm = bmesh.new()
    cols = []
    full = arc == 360
    k = seg if full else seg + 1
    for i in range(k):
        a = math.radians(arc * i / seg)
        cols.append([bm.verts.new((r * math.cos(a), r * math.sin(a), z)) for r, z in prof])
    for i in range(seg):
        A, B = cols[i], cols[(i + 1) % k]
        for j in range(len(prof) - 1):
            try:
                bm.faces.new((A[j], B[j], B[j + 1], A[j + 1]))
            except ValueError:
                pass
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    o = new_obj(name, bm, m, parent, smooth)
    return put(o, loc, rot)


def cyl(name, r, h, loc=(0, 0, 0), m=None, parent=None, b=0.0006, seg=32, rot=None, bseg=2):
    """Cilindro com filetes nas duas bordas, eixo Z, centro em loc."""
    b = min(b, r * .9, h * .45)
    pr = [(0, -h / 2)]
    for i in range(bseg + 1):
        a = math.pi / 2 * i / bseg
        pr.append((r - b + b * math.sin(a), -h / 2 + b - b * math.cos(a)))
    for i in range(bseg + 1):
        a = math.pi / 2 * i / bseg
        pr.append((r - b + b * math.cos(a), h / 2 - b + b * math.sin(a)))
    pr.append((0, h / 2))
    return lathe(name, pr, m, parent, seg, loc, rot)


def tube(name, pts, r, m=None, parent=None, res=6, bev=4, cyclic=False, smooth_pts=True):
    cu = bpy.data.curves.new(name, 'CURVE')
    cu.dimensions = '3D'
    cu.bevel_depth = r
    cu.bevel_resolution = bev
    cu.resolution_u = res
    cu.use_fill_caps = True
    sp = cu.splines.new('BEZIER' if smooth_pts else 'POLY')
    if smooth_pts:
        sp.bezier_points.add(len(pts) - 1)
        for bp_, p in zip(sp.bezier_points, pts):
            bp_.co = p
            bp_.handle_left_type = bp_.handle_right_type = 'AUTO'
    else:
        sp.points.add(len(pts) - 1)
        for q, p in zip(sp.points, pts):
            q.co = (*p, 1)
    sp.use_cyclic_u = cyclic
    tmp = bpy.data.objects.new(name + '_c', cu)
    bpy.context.scene.collection.objects.link(tmp)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(tmp.evaluated_get(dg))
    bpy.data.objects.remove(tmp)
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    me.materials.clear()
    if m:
        me.materials.append(m)
    for p in me.polygons:
        p.use_smooth = True
    o['smooth'] = 50
    if parent:
        o.parent = parent
    return o


def extrude(name, outline, depth, m=None, parent=None, b=0.001, seg=2, loc=(0, 0, 0), rot=None, smooth=35):
    """Contorno (x, z) extrudado em Y, centrado, com chanfro."""
    bm = bmesh.new()
    vs = [bm.verts.new((x, -depth / 2, z)) for x, z in outline]
    f = bm.faces.new(vs)
    r = bmesh.ops.extrude_face_region(bm, geom=[f])
    bmesh.ops.translate(bm, vec=(0, depth, 0), verts=[v for v in r['geom'] if isinstance(v, bmesh.types.BMVert)])
    if b:
        ed = [e for e in bm.edges if abs(e.verts[0].co.y - e.verts[1].co.y) < 1e-7]
        bmesh.ops.bevel(bm, geom=ed, offset=b, segments=seg, profile=.5, affect='EDGES')
    o = new_obj(name, bm, m, parent, smooth)
    return put(o, loc, rot)


def quad(name, w, h, loc=(0, 0, 0), m=None, parent=None, rot=None, uv=(0, 0, 1, 1)):
    """Plano XZ virado para -Y, UV 0..1. Usado em rótulos e impressos."""
    me = bpy.data.meshes.new(name)
    me.from_pydata([(-w / 2, 0, -h / 2), (w / 2, 0, -h / 2), (w / 2, 0, h / 2), (-w / 2, 0, h / 2)], [], [(0, 1, 2, 3)])
    l = me.uv_layers.new(name='UVMap')
    for i, (u, v) in enumerate(((uv[0], uv[1]), (uv[2], uv[1]), (uv[2], uv[3]), (uv[0], uv[3]))):
        l.data[i].uv = (u, v)
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    if m:
        me.materials.append(m)
    if parent:
        o.parent = parent
    o['fixed_uv'] = True
    return put(o, loc, rot)


def apply_mods(o):
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    old = o.data
    o.modifiers.clear()
    o.data = me
    bpy.data.meshes.remove(old)
    return o


def cut(o, *cutters, b=0.0, seg=2, keep=False):
    """Subtrai os cortadores (booleana exata) e, se b, chanfra as arestas novas."""
    bpy.context.view_layer.update()
    if o.parent:                    # cortadores são descritos no espaço do pai
        for c in cutters:
            c.matrix_world = o.parent.matrix_world @ c.matrix_world
        bpy.context.view_layer.update()
    for c in cutters:
        md = o.modifiers.new('b', 'BOOLEAN')
        md.operation = 'DIFFERENCE'
        md.solver = 'EXACT'
        md.object = c
    if b:
        bv = o.modifiers.new('bv', 'BEVEL')
        bv.width = b
        bv.segments = seg
        bv.limit_method = 'ANGLE'
        bv.angle_limit = math.radians(50)
    bpy.context.view_layer.update()
    apply_mods(o)
    if not keep:
        for c in cutters:
            bpy.data.objects.remove(c)
    return o


def join(name, objs, parent=None):
    objs = [o for o in objs if o]
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    objs[0].name = name
    if parent:
        objs[0].parent = parent
    return objs[0]


def box_uv(o):
    """Projeção cúbica em metros, no espaço do objeto, dividida pelo tile de cada material."""
    if o.get('fixed_uv'):
        return
    me = o.data
    l = me.uv_layers.get('UVMap') or me.uv_layers.new(name='UVMap')
    s = o.matrix_world.to_scale()
    for p in me.polygons:
        mt = me.materials[p.material_index] if me.materials else None
        t = mt.get('tile', .2) if mt else .2
        n = p.normal
        ax = max(range(3), key=lambda i: abs(n[i]))
        for li in p.loop_indices:
            c = me.vertices[me.loops[li].vertex_index].co
            c = (c[0] * s[0], c[1] * s[1], c[2] * s[2])
            u, v = ((c[1], c[2]), (c[0], c[2]), (c[0], c[1]))[ax]
            l.data[li].uv = (u / t, v / t)


def finish_normals(o):
    a = o.get('smooth')
    if not a or not o.data.polygons:
        return
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.shade_auto_smooth(angle=math.radians(a)) if False else bpy.ops.object.shade_smooth_by_angle(angle=math.radians(a))
    md = o.modifiers.new('wn', 'WEIGHTED_NORMAL')
    md.keep_sharp = True
    apply_mods(o)


def ph(name, loc=(0, 0, 0), rot=(0, 0, 0), scale=1.0, parent=None, only=None, hide=None, gname=None, **props):
    """Importa um modelo da Poly Haven. Devolve (grupo, {nome: objeto})."""
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=f'{PH}/models/{name}/{name}.gltf')
    new = [o for o in bpy.data.objects if o not in before]
    g = group(gname or name, loc, rot, parent, **props)
    g.scale = (scale,) * 3
    out = {}
    for o in new:
        base = o.name.split('.')[0]
        if o.type != 'MESH' or (only and base not in only) or (hide and base in hide):
            continue
        out[base] = o
    for o in out.values():
        mw = o.matrix_world.copy()
        o.parent = g
        o.matrix_parent_inverse = Matrix()
        o.matrix_basis = mw
        o['fixed_uv'] = True
        o['ph'] = 1
    for o in new:
        if o not in out.values():
            bpy.data.objects.remove(o)
    return g, out
