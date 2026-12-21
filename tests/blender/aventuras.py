"""Sete adereços de cena originais. Recrie com
blender -b --factory-startup -t 2 -P tests/blender/aventuras.py

Modelos em metros, Z para cima. As peças de cada adereço são unidas
por acabamento e as cores das marchetarias gravadas nos vértices.
"""
from pathlib import Path
from math import cos, sin, pi, tau
from random import Random

import bmesh
import bpy
import numpy as np
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[2] / 'labs'
rand = Random(294)
GOLD, BRASS, IRON, SILVER = 'ebbb55', 'af6c34', '32333d', 'b7cbd3'
WOOD, DARK, IVORY, RED, AZURE = '995533', '522919', 'ffebbd', 'b82627', '22668b'


def linear(rgb):
    return [((int(rgb[i:i+2], 16) / 255 + .055) / 1.055) ** 2.4 for i in (0, 2, 4)]


def grain(name, metal):
    """Veios periódicos da madeira ou marcas de escova no metal."""
    size = 128
    y, x = np.indices((size, size)) * tau / size
    noise = np.random.default_rng(738).normal(0, .03, (size, size))
    if metal:
        levels = .905 + .035*np.sin(y*44 + np.sin(x*2)) + .04*np.cos(x*6 + y*5) + noise
    else:
        twist = np.sin(3*y + np.cos(x*4)) + .55*np.cos(y*5)
        levels = .9 + .038*np.sin(16*x + 1.6*twist) - .14*np.cos(12*x + twist)**16 + noise
    image = bpy.data.images.new(name, size, size, alpha=False)
    image.pixels.foreach_set(np.stack((levels, levels, levels, np.ones_like(levels)), axis=-1).clip(0, 1).astype('f').ravel())
    image.pack()
    return image


def surface(name, metallic, roughness, emission=0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Metallic'].default_value = metallic
    bsdf.inputs['Roughness'].default_value = roughness
    if emission:
        bsdf.inputs['Emission Color'].default_value = (1, .56, .16, 1)
        bsdf.inputs['Emission Strength'].default_value = emission
    else:
        tex = mat.node_tree.nodes.new('ShaderNodeTexImage')
        tex.image = grain(name, metallic > .5)
        mat.node_tree.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    return mat


METAL = surface('Latão brunido', .7, .32)
PAINT = surface('Pátina', .08, .72)
LIGHT = surface('Âmbar', .2, .2, 2.9)


def coat(tone, bevel=0, mat=None, smooth=False):
    ob = bpy.context.object
    geo = ob.data
    if bevel:
        bm = bmesh.new()
        bm.from_mesh(geo)
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=1, affect='EDGES')
        bm.to_mesh(geo)
        bm.free()
    if smooth:
        for f in geo.polygons:
            f.use_smooth = len(f.vertices) <= 4
    metal = tone in (GOLD, BRASS, IRON, SILVER)
    geo.materials.append(mat or (METAL if metal else PAINT))
    attr = geo.color_attributes.new(name='Tint', type='FLOAT_COLOR', domain='POINT')
    base = linear(tone)
    # Pouco desgaste no metal polido, mais variação nas superfícies pintadas.
    for vert in attr.data:
        v = rand.uniform(.9 if metal else .75, 1)
        vert.color = (*[c * v for c in base], 1)
    return ob


def box(x, y, z, w, d, h, tone, bevel=.01):
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z))
    ob = bpy.context.object
    ob.scale = (w, d, h)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return coat(tone, bevel)


def turned(x, y, z, r, top, h, tone, mat=None, n=16):
    bpy.ops.mesh.primitive_cone_add(vertices=n, radius1=r, radius2=top, depth=h, location=(x, y, z))
    return coat(tone, mat=mat, smooth=True)


def bead(x, y, z, r, tone, mat=None, n=12):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=n, ring_count=max(5, n // 2), radius=r, location=(x, y, z))
    return coat(tone, mat=mat, smooth=True)


def ring(x, y, z, r, w, tone, rx=0, ry=0, rz=0):
    bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=w, major_segments=32, minor_segments=6,
                                    location=(x, y, z), rotation=(rx, ry, rz))
    return coat(tone, smooth=True)


def slab(shape, y, depth, tone, bevel=.007):
    """Prisma recortado em XZ. Lados em ordem circular, normais recalculadas."""
    n = len(shape)
    points = [(x, y + d, z) for d in (-depth / 2, depth / 2) for x, z in shape]
    faces = [list(range(n)), list(range(n, n*2))]
    faces += [[i, (i+1) % n, (i+1) % n + n, i+n] for i in range(n)]
    mesh = bpy.data.meshes.new('Recorte')
    mesh.from_pydata(points, [], faces)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(mesh)
    bm.free()
    bpy.ops.object.select_all(action='DESELECT')
    ob = bpy.data.objects.new('Recorte', mesh)
    bpy.context.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    return coat(tone, bevel)


def star(x, y, z, r, sides, tone, ratio=.5, depth=.04):
    return slab([(x + sin(i*pi/sides)*r*(ratio if i%2 else 1), z + cos(i*pi/sides)*r*(ratio if i%2 else 1))
                 for i in range(sides*2)], y, depth, tone, min(.009, depth*.23))


def export(slug, name):
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.join()
    ob = bpy.context.object
    ob.name = name
    ob.data.name = name
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    # Projeção pela normal dominante de cada face em coordenadas métricas.
    mesh = ob.data
    uvs = mesh.uv_layers.active or mesh.uv_layers.new(name='UVMap')
    for face in mesh.polygons:
        axis = max(range(3), key=lambda i: abs(face.normal[i]))
        u, v = ((1, 2), (0, 2), (0, 1))[axis]
        for i in face.loop_indices:
            point = mesh.vertices[mesh.loops[i].vertex_index].co
            uvs.data[i].uv = (point[u], point[v])
    path = ROOT / slug / (name + '.glb')
    bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', use_selection=True,
                              export_vertex_color='ACTIVE', export_animations=False, export_yup=True,
                              export_cameras=False, export_lights=False, export_texcoords=True)
    print(name, path.stat().st_size, 'bytes')
    bpy.ops.object.delete()


def armillary():
    # Pedestal de basalto canelado, anéis e planetas sobre um eixo inclinado.
    for z, r, rt, h, color in [
        (.04, .51, .47, .28, '444052'), (.21, .48, .48, .06, BRASS),
        (.31, .45, .35, .14, '756478'), (.42, .34, .34, .08, GOLD),
        (.93, .29, .22, .96, '433d5d'), (1.44, .27, .32, .13, BRASS),
        (1.56, .36, .36, .12, '766b7e'), (1.65, .35, .26, .08, GOLD),
        (1.81, .16, .08, .26, BRASS)]:
        turned(0, 0, z, r, rt, h, color)
    for i in range(10):
        a = i * tau / 10
        pillar = turned(.245*cos(a), .245*sin(a), .93, .036, .027, .9, BRASS, n=6)
        pillar.rotation_euler = (.07*sin(a), -.07*cos(a), 0)
    z = 2.46
    for a, b, r, w, tint in [(1.57, 0, .64, .035, GOLD), (1.57, .8, .58, .023, BRASS),
                             (.36, -.35, .67, .032, GOLD), (.9, -.7, .46, .022, SILVER)]:
        ring(0, 0, z, r, w, tint, a, 0, b)
    bead(0, 0, z, .22, IVORY, LIGHT, 20)
    for a in [0, pi*.25, pi*.75, pi, pi*1.25, pi*1.75]:
        bead(.64*cos(a), 0, z + .64*sin(a), .051, IVORY, LIGHT, 8)
    bead(0, 0, z+.66, .075, BRASS)
    star(0, 0, z+.81, .16, 4, GOLD, .32)
    export('castelo-estelar', 'astrolabio')


def finial():
    # Estandarte cerimonial com cauda de andorinha, debrum e medalhão esmaltado.
    for z, bottom, top, h, color in [
        (.07, .35, .32, .29, 'b19373'), (.26, .31, .27, .09, GOLD),
        (.43, .24, .18, .26, '435686'), (.62, .21, .21, .12, BRASS),
        (1.93, .08, .057, 2.5, IRON), (3.22, .1, .16, .11, GOLD)]:
        turned(0, 0, z, bottom, top, h, color)
    for z in (.76, 1.09, 2.9, 3.09):
        turned(0, 0, z, .095, .095, .052, GOLD)
    bead(0, 0, 3.35, .15, GOLD)
    box(0, 0, 2.99, 1.36, .08, .08, GOLD)
    for s in (-1, 1):
        bead(s*.69, 0, 2.99, .084, BRASS)
        for x in (.15, .43):
            box(s*x, 0, 2.92, .105, .14, .21, RED)
    def flag(scale, y, color):
        slab([(x*scale, 2.03 + z*scale) for x, z in
              [(-.55, .84), (.55, .84), (.55, -.85), (0, -.55), (-.55, -.85)]], y, .045, color)
    flag(1, .095, GOLD)
    flag(.91, .133, '174584')
    flag(.83, .169, 'c83f29')
    ring(0, .21, 2.16, .346, .024, GOLD, pi/2)
    coin = turned(0, .22, 2.16, .327, .327, .05, AZURE)
    coin.rotation_euler.x = pi/2
    star(0, .27, 2.16, .285, 5, GOLD)
    star(0, .30, 2.16, .155, 5, 'ffec9c')
    for s in (-1, 1):
        star(s*.306, .212, 1.65, .073, 4, GOLD, .35)
        star(s*.306, .212, 2.59, .073, 4, GOLD, .35)
    export('cupola-64', 'estandarte')


def shield():
    # Brasão com duas espadas cruzadas e velas no console da lareira.
    for s in [-1, 1]:
        p = [(s*x, .61+z) for x, z in [(-.69, -.51), (-.6, -.36), (.45, .38), (.51, .29), (-.54, -.46)]]
        slab(p, -.044, .05, SILVER)
        guard = box(.49*s, -.04, .96, .34, .075, .05, GOLD)
        guard.rotation_euler.y = s*.93
        grip = box(.61*s, -.04, 1.04, .26, .052, .055, DARK)
        grip.rotation_euler.y = -s*.62
        bead(.728*s, -.04, 1.118, .046, GOLD, n=8)
    shape = [(0, .47), (.38, .37), (.35, -.14), (.22, -.33), (0, -.49),
             (-.22, -.33), (-.35, -.14), (-.38, .37)]
    for size, depth, tone in [(1, -.114, GOLD), (.9, -.149, IRON), (.84, -.182, RED)]:
        slab([(x*size, .62+z*size) for x,z in shape], depth, .05, tone)
    for x, z in shape:
        bead(x*.944, -.144, .62 + z*.944, .015, IVORY, n=8)
    ring(0, -.215, .68, .196, .011, GOLD, pi/2)
    star(0, -.229, .68, .257, 8, GOLD, .52)
    gem = bead(0, -.251, .68, .09, '11b0a4')
    gem.scale.y = .55
    for x, h in [(-1.1, .22), (-.96, .31), (-.83, .165), (1.06, .24)]:
        turned(x, -.15, .019, .088, .078, .038, BRASS, n=10)
        turned(x, -.15, h/2 + .035, .047, .04, h, IVORY, n=10)
        flame = bead(x, -.15, h+.084, .022, IVORY, LIGHT, 8)
        flame.scale.z = 2.1
    export('guerreiro-castelo', 'brasao')


def waypost():
    # Marco da estrada com lamparina coberta, placa entalhada e nó de corda.
    box(0, 0, 1.19, .24, .23, 2.68, WOOD, .024)
    for z in (.18, .57, 1.32, 2.18, 2.56):
        box(0, 0, z, .267, .268, .064, IRON)
        for x in (-.077, .077):
            bead(x, -.133, z, .018, BRASS, n=8)
    turned(0, 0, 2.7, .24, 0, .27, DARK, n=4).rotation_euler.z = pi/4
    box(.29, 0, 2.4, 1.15, .14, .14, WOOD)
    box(.83, 0, 2.4, .07, .16, .17, IRON)
    brace = box(.25, 0, 2.1, .65, .12, .12, DARK)
    brace.rotation_euler.y = -.83
    for i in range(3):
        ring(.72, 0, 2.28-i*.068, .06, .014, BRASS, pi/2, 0, i*pi/2)
    for z, r, t, h, color in [(2.07, .244, .046, .14, IRON), (1.98, .2, .2, .045, BRASS),
                               (1.78, .127, .166, .365, IVORY), (1.56, .085, .186, .089, IRON)]:
        turned(.72, 0, z, r, t, h, color, LIGHT if color == IVORY else None, 8)
    for i in range(6):
        a = i*tau/6
        turned(.72+.166*cos(a), .166*sin(a), 1.78, .014, .014, .41, IRON, n=6)
    base = [(-1.18, 1.73), (-.91, 1.96), (.28, 1.94), (.22, 1.72), (.27, 1.54), (-.91, 1.52)]
    slab(base, -.165, .113, DARK, .014)
    slab([(x*.936-.027, 1.74+(z-1.74)*.84) for x, z in base], -.222, .04, WOOD)
    slab([(-1.03, 1.74), (-.8, 1.87), (-.81, 1.78), (-.36, 1.78), (-.36, 1.70),
          (-.81, 1.70), (-.8, 1.6)], -.256, .021, IVORY, .003)
    ring(-.056, -.251, 1.74, .116, .018, GOLD, pi/2)
    for i in range(4):
        ring(0, 0, .77 + .048*i, .145, .029, 'b99555')
    export('jornada-do-anel', 'marco')


def birdhouse():
    # Casinha de passarinho, telhado de duas águas e poleiro sob a boca.
    turned(0, 0, .65, .077, .055, 1.46, WOOD, n=9)
    for side in (-1, 1):
        box(side*.1, 0, 1.14, .065, .085, .36, DARK).rotation_euler.y = .72*side
    box(0, 0, 1.28, .71, .58, .061, IVORY)
    slab([(-.29, 1.3), (-.29, 1.74), (0, 2.0), (.29, 1.74), (.29, 1.3)], 0, .45, 'f1a847')
    for s in (-1, 1):
        box(.176*s, 0, 1.88, .55, .64, .08, 'ba3335').rotation_euler.y = s*.73
        for i in range(3):
            box(s*(.31 - i*.12), -.006, 1.82 + i*.107, .105, .66, .025, 'ef734a').rotation_euler.y = s*.73
    # Vidro escuro, arremate e poleiro.
    turned(0, -.23, 1.64, .1, .1, .028, '321e22').rotation_euler.x = pi/2
    ring(0, -.247, 1.64, .11, .014, IVORY, pi/2)
    turned(0, -.32, 1.44, .024, .024, .21, WOOD).rotation_euler.x = pi/2
    for i in range(4):
        a = tau*i/4 + .6
        leaf = bead(.09*cos(a), .09*sin(a), .44+.17*i, .08, '66a454', n=8)
        leaf.scale = (1.6, .39, .65)
        leaf.rotation_euler.z = a
    for x, y, h, c in [(.22, -.19, .68, 'fff2de'), (-.27, .14, .78, 'f8b795'), (-.38, -.21, .45, 'fff2de')]:
        turned(x, y, h*.5, .012, .009, h, '718c44', n=6)
        for i in range(7):
            a = i * tau/7
            petal = bead(x+.086*cos(a), y, h+.086*sin(a), .047, c, n=7)
            petal.scale = (1.69, .5, 1)
            petal.rotation_euler.y = -a
        bead(x, y-.034, h, .058, 'f7ab34', n=8)
    export('nina', 'casinha')


def scarecrow():
    # Chapéu de palha, tecido remendado, botões de madeira e lenço.
    turned(0, 0, 1, .074, .06, 2.31, WOOD, n=10)
    box(0, 0, 1.51, 1.95, .07, .07, DARK)
    for s in (-1, 1):
        sleeve = turned(.48*s, 0, 1.47, .119, .16, .56, AZURE, n=8)
        sleeve.rotation_euler.y = -1.35*s
        for i in range(5):
            stick = box(.84*s, -.058+.022*i, 1.45+.061*i, .33, .029, .03, 'eab85d', .003)
            stick.rotation_euler.y = s*(.65-i*.29)
        box(.655*s, -.1, 1.41, .12, .04, .13, 'c4864e').rotation_euler.y = -.35*s
    turned(0, 0, 1.15, .25, .34, .8, AZURE, n=11)
    for z in [.93, 1.13, 1.33]:
        bead(0, -.17-.1*z, z, .035, GOLD, n=8)
    for i in range(9):
        a = i*tau/9
        broom = turned(.19*cos(a), .19*sin(a), .69, .05, .04, .33, 'd4a14e', n=5)
        broom.rotation_euler = (-sin(a)*.16, cos(a)*.16, 0)
    bead(0, 0, 1.85, .318, 'efc481', n=16)
    for s in (-1, 1):
        bead(.119*s, -.283, 1.88, .037, DARK, n=8)
    turned(0, -.333, 1.799, .053, 0, .126, 'bf5830', n=7).rotation_euler.x = pi/2
    for z, b, t, h, tint in [(2.048, .47, .438, .06, 'b77b26'), (2.16, .3, .22, .2, 'e9b75e'),
                                (2.11, .31, .28, .059, RED), (1.572, .286, .25, .13, RED)]:
        turned(0, 0, z, b, t, h, tint)
    slab([(.03, 1.61), (.25, 1.54), (.16, 1.16), (.06, 1.43)], -.32, .065, RED)
    for x,y,r in [(-.31, -.25, .22), (.35, .03, .29)]:
        for i in range(7):
            a = tau*i/7
            fruit = bead(x + .57*r*cos(a), y + .57*r*sin(a), .63*r, .46*r, 'd96321', n=8)
            fruit.scale.z = 1.74
        turned(x, y, r*1.41, .054, .035, .16, '5a7926', n=7)
    export('joao-e-o-pe-de-feijao', 'espantalho')


def festival():
    # Arco de entrada da aldeia com estrelas de papel e andorinhas de cobre.
    for s in [-1, 1]:
        x = s*3.65
        turned(x, 0, 1.68, .135, .08, 3.96, DARK, n=9)
        for z in [.34, 2.93, 3.56]:
            turned(x, 0, z, .155, .15, .079, BRASS, n=9)
        turned(x, 0, 3.81, .201, 0, .29, BRASS, n=7)
        bead(x, 0, 3.955, .078, IVORY, LIGHT, n=8)
        slab([(x+s*a,b) for a,b in [(-.65, 3.1), (-.24, 3.25), (0,3.19), (.26,3.52),
             (.77,3.63), (.48,3.32), (.24,3.09), (.04,2.98), (-.21,2.8), (-.08,3.08)]], -.14, .06, GOLD)
    # Corda parabólica dividida em doze segmentos, flecha de 72 cm.
    def cable(i):
        t = i/12
        return 7.3*t - 3.65, 3.48 - .72*4*t*(1-t)
    for i in range(12):
        x, z = cable(i)
        nx, nz = cable(i+1)
        d = Vector((nx-x, 0, nz-z))
        line = turned((x+nx)/2, 0, (z+nz)/2, .019, .019, d.length+.012, DARK, n=6)
        line.rotation_euler = d.to_track_quat('Z','Y').to_euler()
        if i in (1, 3, 6, 9, 11):
            turned(x, 0, z-.09, .012, .012, .2, GOLD, n=5)
            ring(x, 0, z-.39, .21, .017, GOLD, pi/2)
            star(x, 0, z-.39, .17, 4, 'd89623', .36, .045)
            bead(x, 0, z-.39, .084, IVORY, LIGHT, 8)
        elif i:
            bead(x, 0, z-.07, .073, IVORY, LIGHT, 8)
    export('menina-da-lanterna', 'arco')


bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete()
armillary()
finial()
shield()
waypost()
birdhouse()
scarecrow()
festival()
