"""Atalhos de cena para o Cycles: malhas, materiais em nós, modelos do Poly Haven, luz, câmera e render por recorte."""
import bpy, os, math, io, contextlib
import numpy as np
from mathutils import Vector, Matrix, Quaternion
W = os.environ.get('TRABALHO', os.path.dirname(os.path.abspath(__file__))) + '/'
rad = math.radians

def srgb(h, k=1):
    c = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return [k * (x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4) for x in c] + [1]

def link(o, parent=None):
    bpy.context.scene.collection.objects.link(o)
    if parent: o.parent = parent
    return o

def mesh(name, verts, faces, mat, uvs=None, smooth=False, loc=(0, 0, 0), rot=(0, 0, 0)):
    d = bpy.data.meshes.new(name); d.from_pydata([tuple(map(float, v)) for v in verts], [], faces)
    if uvs is not None:
        l = d.uv_layers.new()
        for p in d.loops: l.data[p.index].uv = uvs[p.vertex_index]
    d.polygons.foreach_set('use_smooth', [smooth] * len(d.polygons))
    for m in (mat if isinstance(mat, (list, tuple)) else [mat]): d.materials.append(m)
    o = link(bpy.data.objects.new(name, d)); o.location = loc; o.rotation_euler = rot
    return o

def box(name, size, at, mat, bevel=.004, rot=0, seg=2, uv=1.0):
    """Caixa com quina boleada e UV em metros."""
    x, y, z = [s / 2 for s in size]
    fs = [((-x, -y, -z), (x, -y, -z), (x, -y, z), (-x, -y, z)), ((x, y, -z), (-x, y, -z), (-x, y, z), (x, y, z)), ((x, -y, -z), (x, y, -z), (x, y, z), (x, -y, z)),
          ((-x, y, -z), (-x, -y, -z), (-x, -y, z), (-x, y, z)), ((-x, -y, z), (x, -y, z), (x, y, z), (-x, y, z)), ((-x, y, -z), (x, y, -z), (x, -y, -z), (-x, -y, -z))]
    vs = [(a, b, c) for a in (-x, x) for b in (-y, y) for c in (-z, z)]; ix = {v: i for i, v in enumerate(vs)}
    d = bpy.data.meshes.new(name); d.from_pydata(vs, [], [[ix[v] for v in f] for f in fs]); l = d.uv_layers.new()
    for p in d.polygons:
        n = p.normal; k = max(range(3), key=lambda i: abs(n[i]))
        for li in p.loop_indices:
            v = d.vertices[d.loops[li].vertex_index].co
            l.data[li].uv = [(v.y * uv, v.z * uv), (v.x * uv, v.z * uv), (v.x * uv, v.y * uv)][k]
    d.materials.append(mat); o = link(bpy.data.objects.new(name, d)); o.location = at; o.rotation_euler[2] = rot
    if bevel:
        b = o.modifiers.new('b', 'BEVEL'); b.width = bevel; b.segments = seg; b.harden_normals = True
        d.polygons.foreach_set('use_smooth', [True] * len(d.polygons))
    return o

def lathe(name, prof, mat, at=(0, 0, 0), n=64, wave=None):
    v, f, u = [], [], []
    for k, (r, z) in enumerate(prof):
        for i in range(n):
            t = i / n * 2 * math.pi; q = r * (wave(t, z) if wave else 1); v.append((q * math.cos(t), q * math.sin(t), z)); u.append((i / n, z * 4))
    for k in range(len(prof) - 1):
        for i in range(n):
            j = (i + 1) % n; f.append((k * n + i, k * n + j, (k + 1) * n + j, (k + 1) * n + i))
    return mesh(name, v, f, mat, u, True, at)

def quad(name, w, h, at, mat, rot=(0, 0, 0), uv=None):
    """Plano w × h no eixo xz local, olhando para -y. uv em metros, ou (1,1) para a imagem inteira."""
    x, z = w / 2, h / 2; su, sv = uv or ((1, 1) if mat.get('inteira') else (w, h))
    return mesh(name, [(-x, 0, -z), (x, 0, -z), (x, 0, z), (-x, 0, z)], [(0, 1, 2, 3)], mat, [(0, 0), (su, 0), (su, sv), (0, sv)], False, at, rot)

class Mat:
    def __init__(s, name):
        s.mat = bpy.data.materials.new(name); s.tree = s.mat.node_tree
        if s.tree is None: s.mat.use_nodes = True; s.tree = s.mat.node_tree
        s.bsdf = next((n for n in s.tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if not s.bsdf:
            s.bsdf = s.tree.nodes.new('ShaderNodeBsdfPrincipled'); o = s.tree.nodes.new('ShaderNodeOutputMaterial'); s.tree.links.new(s.bsdf.outputs[0], o.inputs[0])
    def node(s, kind, **kw):
        n = s.tree.nodes.new(kind)
        for k, v in kw.items(): setattr(n, k, v) if hasattr(n, k) else s.set(n.inputs[k.replace('_', ' ')], v)
        return n
    def set(s, sock, v): s.tree.links.new(v, sock) if isinstance(v, bpy.types.NodeSocket) else setattr(sock, 'default_value', v)
    def shade(s, **kw):
        for k, v in kw.items(): s.set(s.bsdf.inputs[k.replace('_', ' ')], v)
        return s.mat
    def coord(s, c='UV'): return s.node('ShaderNodeTexCoord').outputs[c]
    def mapping(s, scale=1, rot=0, coord='UV'):
        n = s.node('ShaderNodeMapping'); n.inputs['Scale'].default_value = (scale,) * 3 if np.isscalar(scale) else scale; n.inputs['Rotation'].default_value[2] = rot
        s.set(n.inputs['Vector'], s.coord(coord)); return n.outputs[0]
    def image(s, path, vec=None, data=False, ext='REPEAT'):
        n = s.node('ShaderNodeTexImage'); n.image = bpy.data.images.load(path, check_existing=True); n.extension = ext
        n.image.colorspace_settings.name = 'Non-Color' if data else 'sRGB'
        if vec is not None: s.set(n.inputs['Vector'], vec)
        return n
    def ramp(s, v, *stops):
        n = s.node('ShaderNodeValToRGB'); e = n.color_ramp.elements
        while len(e) < len(stops): e.new(.5)
        for q, (p, c) in zip(e, stops): q.position = p; q.color = c if not np.isscalar(c) else (c, c, c, 1)
        s.set(n.inputs[0], v); return n.outputs[0]
    def mix(s, f, a, b, blend='MIX'):
        n = s.node('ShaderNodeMix', data_type='RGBA', blend_type=blend); s.set(n.inputs[0], f); s.set(n.inputs[6], a); s.set(n.inputs[7], b); return n.outputs[2]
    def math(s, op, a, b=0):
        n = s.node('ShaderNodeMath', operation=op); s.set(n.inputs[0], a); s.set(n.inputs[1], b); return n.outputs[0]
    def noise(s, scale, detail=4, rough=.55, vec=None, dist=0):
        return s.node('ShaderNodeTexNoise', Vector=vec if vec is not None else s.coord('Object'), Scale=scale, Detail=detail, Roughness=rough, Distortion=dist).outputs[0]
    def bump(s, h, dist=.001, strength=1): return s.node('ShaderNodeBump', Strength=strength, Distance=dist, Height=h).outputs[0]

def pbr(name, tex, scale=1, tint=None, rough=1, bump=1, coat=0, coat_rough=.1, rot=0, coord='UV', wear=0):
    m = Mat(name); uv = m.mapping(scale, rot, coord); c = m.image(W + f'ph/tex/{tex}_diff.jpg', uv).outputs[0]
    if tint: c = m.mix(1, c, tint, 'MULTIPLY')
    if wear: c = m.mix(1, c, m.ramp(m.noise(1.7, 6, .62), (.32, 1 - wear), (.62, 1.0)), 'MULTIPLY')
    r = m.math('MULTIPLY', m.image(W + f'ph/tex/{tex}_rough.jpg', uv, True).outputs[0], rough)
    n = m.node('ShaderNodeNormalMap'); n.inputs['Strength'].default_value = bump; m.set(n.inputs['Color'], m.image(W + f'ph/tex/{tex}_nor.jpg', uv, True).outputs[0])
    return m.shade(Base_Color=c, Roughness=r, Normal=n.outputs[0], Coat_Weight=coat, Coat_Roughness=coat_rough)

def paint(name, cor, rough=.45, metal=0, coat=0, dirt=0, grain=0):
    m = Mat(name); c = srgb(cor) if isinstance(cor, str) else cor
    if dirt: c = m.mix(m.ramp(m.noise(9, 7, .7), (.45, 0), (.75, dirt)), c, srgb('#2a2018'))
    kw = dict(Base_Color=c, Roughness=rough, Metallic=metal, Coat_Weight=coat)
    if grain: kw['Normal'] = m.bump(m.noise(grain, 3), .0004, .4)
    return m.shade(**kw)

def glow(name, cor, k, cam=None):
    m = Mat(name); return m.shade(Base_Color=(0, 0, 0, 1), Emission_Color=srgb(cor) if isinstance(cor, str) else cor, Emission_Strength=k)

def glass(name, cor=(1, 1, 1, 1), ior=1.5, rough=0, density=0):
    m = Mat(name); m.shade(Base_Color=(1, 1, 1, 1) if density else cor, Transmission_Weight=1, Roughness=rough, IOR=ior)
    if density:
        v = m.node('ShaderNodeVolumeAbsorption', Color=cor, Density=density); o = next(n for n in m.tree.nodes if n.type == 'OUTPUT_MATERIAL'); m.set(o.inputs['Volume'], v.outputs[0])
    return m.mat

def picture(name, path, rough=.5, coat=0, emit=0, light=1):
    m = Mat(name); m.mat['inteira'] = 1; c = m.image(path, ext='EXTEND').outputs[0]
    if light != 1: c = m.mix(1, c, (light, light, light, 1), 'MULTIPLY')
    if emit: return m.shade(Base_Color=(0, 0, 0, 1), Emission_Color=c, Emission_Strength=emit, Roughness=rough, Coat_Weight=coat)
    return m.shade(Base_Color=c, Roughness=rough, Coat_Weight=coat)

_cache = {}
def model(name, at=(0, 0, 0), rot=0, scale=1, only=None, drop=None, tilt=(0, 0)):
    """Modelo glTF do Poly Haven sob um vazio. Repetições compartilham a malha."""
    if name not in _cache or not _cache[name] or _cache[name][0].name not in bpy.data.objects:
        before = set(bpy.data.objects)
        with contextlib.redirect_stdout(io.StringIO()): bpy.ops.import_scene.gltf(filepath=W + f'ph/{name}/{name}.gltf')
        new = [o for o in bpy.data.objects if o not in before]; bpy.context.view_layer.update()
        keep = []
        for o in new:
            if o.type == 'MESH':
                m = o.matrix_world.copy(); o.parent = None; o.matrix_world = m; o.hide_render = True; o.hide_viewport = True; keep.append(o)
            else: bpy.data.objects.remove(o)
        _cache[name] = keep
    e = link(bpy.data.objects.new(name, None)); e.location = at; e.rotation_euler = (tilt[0], tilt[1], rot); e.scale = (scale,) * 3
    for o in _cache[name]:
        if only and not any(k in o.name for k in only): continue
        if drop and any(k in o.name for k in drop): continue
        c = o.copy(); c.hide_render = False; c.hide_viewport = False; link(c, e)
    return e

def area(name, at, size, watts, cor, aim=None, spread=180, shape='RECTANGLE', camera=False):
    d = bpy.data.lights.new(name, 'AREA'); d.shape = shape; d.size, d.size_y = size; d.energy = watts; d.color = srgb(cor)[:3]; d.spread = rad(spread)
    o = link(bpy.data.objects.new(name, d)); o.location = at; o.visible_camera = camera
    if aim is not None: o.rotation_euler = (Vector(aim) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
    return o

def camera(eye, target, fov, stop=None, focus=None, vertical=True):
    d = bpy.data.cameras.new('camera'); o = link(bpy.data.objects.new('camera', d)); o.location = eye
    o.rotation_euler = (Vector(target) - Vector(eye)).to_track_quat('-Z', 'Y').to_euler(); d.sensor_fit = 'VERTICAL' if vertical else 'HORIZONTAL'; d.angle = rad(fov) if not vertical else d.angle
    if vertical: d.angle_y = rad(fov)
    d.clip_start = .02; d.clip_end = 100
    if stop: d.dof.use_dof = True; d.dof.aperture_fstop = stop; d.dof.focus_distance = focus or (Vector(target) - Vector(eye)).length
    bpy.context.scene.camera = o; return o

def world(hdr=None, k=1, cor=(.01, .01, .012, 1), turn=0):
    s = bpy.context.scene; w = bpy.data.worlds.new('mundo'); s.world = w; nt = w.node_tree; b = nt.nodes.get('Background')
    if hdr:
        t = nt.nodes.new('ShaderNodeTexEnvironment'); t.image = bpy.data.images.load(W + f'ph/{hdr}.hdr'); m = nt.nodes.new('ShaderNodeMapping'); m.inputs['Rotation'].default_value[2] = rad(turn)
        c = nt.nodes.new('ShaderNodeTexCoord'); nt.links.new(c.outputs['Generated'], m.inputs[0]); nt.links.new(m.outputs[0], t.inputs[0]); nt.links.new(t.outputs[0], b.inputs[0])
    else: b.inputs[0].default_value = cor
    b.inputs[1].default_value = k

def cycles(samples, w, h, view='AgX', look=None, exposure=0):
    s = bpy.context.scene; s.render.engine = 'CYCLES'; c = s.cycles; c.samples = samples; c.use_denoising = True; c.denoiser = 'OPENIMAGEDENOISE'; c.denoising_input_passes = 'RGB_ALBEDO_NORMAL'
    c.adaptive_threshold = .015; c.max_bounces = 10; c.transmission_bounces = 10; c.sample_clamp_indirect = 5; c.blur_glossy = .5; c.use_light_tree = True; c.caustics_reflective = False
    s.render.resolution_x, s.render.resolution_y, s.render.resolution_percentage = int(w), int(h), 100; s.view_settings.view_transform = view; s.view_settings.exposure = exposure
    if look: s.view_settings.look = look
    s.render.use_persistent_data = True; s.render.image_settings.file_format = 'PNG'

def render(path, crop=None):
    """crop em pixels (x0, y0, x1, y1), origem no canto de cima."""
    s = bpy.context.scene; r = s.render; r.filepath = path; r.use_border = bool(crop); r.use_crop_to_border = bool(crop)
    if crop:
        w, h = r.resolution_x, r.resolution_y; r.border_min_x, r.border_max_x = crop[0] / w, crop[2] / w; r.border_min_y, r.border_max_y = 1 - crop[3] / h, 1 - crop[1] / h
    with contextlib.redirect_stdout(io.StringIO()): bpy.ops.render.render(write_still=True)

def project(p):
    """Ponto do mundo em pixels da imagem."""
    from bpy_extras.object_utils import world_to_camera_view as f
    s = bpy.context.scene; bpy.context.view_layer.update(); q = f(s, s.camera, Vector(p)); return q.x * s.render.resolution_x, (1 - q.y) * s.render.resolution_y
