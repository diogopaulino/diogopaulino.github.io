"""Grupos de luz do quarto. Cada um é assado sozinho e somado no navegador com o seu peso."""
import bpy, math, os
from mathutils import Vector
W = os.environ['BEIGE_WORK']
GROUPS = ('dia', 'noite', 'teto', 'mesa', 'crt', 'tv')
WIN = (-.10, 1.18, .98, 2.08)
X0 = -1.80


def _light(kind, name, loc, energy, color, **k):
    l = bpy.data.lights.new(name, kind)
    l.energy = energy
    l.color = color
    for a, b in k.items():
        setattr(l, a, b)
    o = bpy.data.objects.new(name, l)
    o.location = loc
    bpy.context.scene.collection.objects.link(o)
    o['luz'] = 1
    return o


def aim(o, d):
    o.rotation_euler = Vector(d).to_track_quat('-Z', 'Y').to_euler()


def emission(mname, color, strength):
    m = bpy.data.materials.get(mname)
    if not m:
        return
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Emission Color'].default_value = (*color, 1)
    b.inputs['Emission Strength'].default_value = strength


def panel(name, w, h, loc, d, color, power):
    o = _light('AREA', name, loc, power, color, shape='RECTANGLE', size=w, size_y=h)
    aim(o, d)
    return o


def lamp_pose():
    """Boca da luminária: acha o centro do refletor pela malha com material do bulbo."""
    return Vector(bpy.context.scene['lamp_p']), Vector(bpy.context.scene['lamp_d'])


def setup(g, extra=True):
    for o in [o for o in bpy.data.objects if o.get('luz')]:
        bpy.data.objects.remove(o)
    sc = bpy.context.scene
    w = bpy.data.worlds.get('w') or bpy.data.worlds.new('w')
    w.use_nodes = True
    sc.world = w
    bg = w.node_tree.nodes['Background']
    bg.inputs[1].default_value = 0
    out = bpy.data.objects.get('outside')
    if out:
        out.visible_diffuse = out.visible_glossy = False
        out.visible_shadow = False
    for m in ('outside', 'screen_pc', 'screen_tv'):
        emission(m, (0, 0, 0), 0)
    yc, zc = (WIN[0] + WIN[1]) / 2, (WIN[2] + WIN[3]) / 2
    gs = g.split('+')
    if 'dia' in gs:
        s = _light('SUN', 'sol', (-4, 0, 4), 34, (1, .83, .62), angle=math.radians(.9))
        aim(s, (.80, .30, -.47))
        panel('ceu', 1.9, 1.7, (X0 - .42, yc, zc + .12), (1, 0, -.12), (.68, .84, 1), 170)
        panel('rua', 1.9, .8, (X0 - .45, yc, zc - .75), (1, 0, .75), (1, .93, .78), 40)
        emission('outside', (.75, .88, 1), 3)
    if 'noite' in gs:
        p = panel('ceun', 1.9, 1.7, (X0 - .42, yc, zc + .12), (1, 0, -.12), (.36, .46, 1), 3.2)
        s = _light('SPOT', 'poste', (X0 - 3.2, 1.9, 3.6), 520, (1, .60, .25), spot_size=math.radians(60), shadow_soft_size=.10)
        aim(s, Vector((-.4, .35, .9)) - s.location)
        emission('outside', (.05, .07, .16), 1)
    if 'teto' in gs:
        _light('POINT', 'bulbo', (.05, -.30, 2.045), 46, (1, .80, .56), shadow_soft_size=.075)
    if 'mesa' in gs and 'lamp_p' in sc:
        p, d = lamp_pose()
        s = _light('SPOT', 'luminaria', p + d.normalized() * .045, 34, (1, .77, .50), spot_size=math.radians(128), spot_blend=.35, shadow_soft_size=.022)
        aim(s, d)
    if 'crt' in gs:
        a = panel('tubo', .32, .24, (-.02, 1.019, .74 + .062 + .215), (0, -1, .052), (.72, .84, 1), 5.0)
    if 'tv' in gs:
        o = bpy.data.objects.get('tv')
        c = o.matrix_world.translation
        a = panel('tubotv', .38, .29, (c.x - .27, c.y, c.z + .30), (-1, 0, 0), (.62, .76, 1), 7.0)
