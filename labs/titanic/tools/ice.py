"""Icebergs (ice.glb + tex/ice_<nome>_n.webp).
Forma pelo processo real: blocos de geleira partidos em planos, bacias côncavas de derretimento que deixam cristas vivas,
estrias verticais de água de degelo, camadas inclinadas e entalhe das ondas. Malha leve com normais assadas da malha densa.
Cor de vértice: R = oclusão, G = exposição (cristas), B = faixa molhada.
uso: python ice.py <saida_glb> <pasta_tex>"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import bpy
from scipy import ndimage as ndi
from skimage import measure
from PIL import Image
from kit import *
from sculpt import decimate

reset()
OUT, TEX = sys.argv[1:3]


def smax(a, b, k):
    h = np.clip(.5 + .5 * (a - b) / k, 0, 1)
    return b + (a - b) * h + k * h * (1 - h)


def smin(a, b, k):
    return -smax(-a, -b, k)


class Berg:
    def __init__(s, size, H, step, seed):
        s.r = np.random.RandomState(seed); s.step = step; s.H = H
        X, Z = size; s.lo = np.array([-X / 2 - 4, -8., -Z / 2 - 4]); s.hi = np.array([X / 2 + 4, H + 4, Z / 2 + 4])
        ax = [np.arange(a, b, step, dtype=np.float32) for a, b in zip(s.lo, s.hi)]
        s.x, s.y, s.z = np.meshgrid(*ax, indexing='ij'); s.d = np.full(s.x.shape, 1e3, np.float32)

    def noise(s, f, k, ay=1., flat=False):
        """Ruído suave em metros: f = tamanho da feição; flat = constante na vertical."""
        sh = s.x.shape; dims = [max(4, int(sh[0] * s.step / f) + 3), 1 if flat else max(4, int(sh[1] * s.step / f / ay) + 3), max(4, int(sh[2] * s.step / f) + 3)]
        g = np.random.RandomState(k * 7919 + 13).normal(size=dims).astype(np.float32) * .5
        o = ndi.zoom(g, [a / b for a, b in zip(sh, dims)], order=3, mode='nearest')
        return np.broadcast_to(o, sh) if flat else o[:sh[0], :sh[1], :sh[2]]

    def block(s, cx, cz, rx, rz, top, tilt, yaw, n=9, lean=.12, k=1.2):
        """Fragmento de geleira: interseção de planos quase verticais com um topo inclinado."""
        x, z = s.x - cx, s.z - cz
        d = (s.y - top + x * tilt[0] + z * tilt[1]) * .94
        for i in range(n):
            a = yaw + 2 * math.pi * (i + s.r.uniform(-.28, .28)) / n
            R = 1 / math.hypot(math.cos(a) / rx, math.sin(a) / rz) * s.r.uniform(.84, 1.08)
            l = s.r.uniform(.3, 1.7) * lean
            d = smax(d, (x * math.cos(a) + z * math.sin(a) + (s.y - 4) * l - R) / math.hypot(1, l), k)
        s.d = np.minimum(s.d, d)

    def scoop(s, c, r, k=.7):
        """Bacia de derretimento: elipsoide retirado do bloco."""
        q = np.sqrt(sum(((a - b) / e) ** 2 for a, b, e in zip((s.x, s.y, s.z), c, r)))
        s.d = smax(s.d, -(q - 1) * min(r), k)

    def finish(s, name, tris, tex):
        up = np.clip(s.y / s.H, 0, 1)
        s.d = s.d + s.noise(11, 1) * 1.5 + s.noise(4.5, 2) * .62
        lay = s.y + s.x * .16 + s.z * .09 + s.noise(14, 5) * 1.6                 # camadas inclinadas do gelo compactado
        s.d = s.d + .1 * np.sin(lay * 2.1) * np.clip(s.noise(16, 6) + .4, 0, 1) + .05 * np.sin(lay * 5.3)
        rib = np.abs(s.noise(1.9, 3, 1, True)) + .5 * np.abs(s.noise(1., 4, 1, True))  # estrias verticais
        gy = np.gradient(s.d, axis=1) / s.step
        steep = np.clip(1 - np.abs(gy) * 1.5, 0, 1)
        s.d = s.d + (rib - .42) * .75 * steep * np.clip(up * 2.4, .1, 1)
        s.d = s.d + (np.abs(s.noise(6.5, 9)) - .35) * 1.5 + (np.abs(s.noise(2.6, 7)) - .3) * .75 + (np.abs(s.noise(1.1, 8)) - .3) * .3
        s.d = s.d + 1.25 * np.exp(-((s.y - .55) / .85) ** 2) - .7 * np.exp(-((s.y + 2.6) / 1.4) ** 2)
        s.d[[0, -1]] = 3; s.d[:, :, [0, -1]] = 3; s.d[:, 0] = 3
        lab, n = ndi.label(s.d < 0)
        big = 1 + np.argmax(ndi.sum(np.ones_like(lab), lab, range(1, n + 1)))
        s.d = np.where((lab > 0) & (lab != big), .4, s.d)
        d = ndi.gaussian_filter(s.d, .45)
        v, f, _, _ = measure.marching_cubes(d, 0, spacing=(s.step,) * 3); v += s.lo
        if np.einsum('ij,ij->', v[f[:, 0]], np.cross(v[f[:, 1]], v[f[:, 2]])) < 0:
            f = f[:, ::-1]
        occ = (s.d < 0).astype(np.float32)
        a1 = ndi.gaussian_filter(occ, 1.6 / s.step); a2 = ndi.gaussian_filter(occ, 5.5 / s.step)
        lv, lf = decimate(v, f, tris)
        lf = np.array(lf)
        at = ((lv - s.lo) / s.step).T
        o1, o2 = (ndi.map_coordinates(q, at, order=1) for q in (a1, a2))
        ao = np.clip(1.25 - 1.05 * np.clip(o1 - .42, 0, 1) - 1.15 * np.clip(o2 - .36, 0, 1), .15, 1)
        ex = np.clip((.52 - o1) * 4.5, 0, 1); wet = np.clip(1 - (lv[:, 1] - .3) / 2.2, 0, 1)
        s.bake(name, v, f, lv, lf, np.stack([ao, ex, wet], 1), tex)
        lo, hi = lv.min(0), lv.max(0); band = lv[(lv[:, 1] > 0) & (lv[:, 1] < 6)]
        print('##', name, len(f), '->', len(lf), 'box', lo.round(1), hi.round(1), 'xmax<6m', band[:, 0].max().round(2))

    def bake(s, name, hv, hf, lv, lf, col, N):
        def ob(n, v, f):
            me = bpy.data.meshes.new(n); me.from_pydata(np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1).tolist(), [], np.asarray(f).tolist()); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
            return link(bpy.data.objects.new(n, me))
        hi, lo = ob('hi', hv, hf), ob(name, lv, lf)
        c = lo.data.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
        c.data.foreach_set('color', np.concatenate([col, np.ones((len(col), 1))], 1).astype(np.float32).ravel())
        bpy.ops.object.select_all(action='DESELECT'); lo.select_set(True); bpy.context.view_layer.objects.active = lo
        bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=2.5 / N, margin_method='FRACTION'); bpy.ops.object.mode_set(mode='OBJECT')
        im = bpy.data.images.new('n', N, N, float_buffer=True); m = bpy.data.materials.new('ice'); m.use_nodes = True
        t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = im; m.node_tree.nodes.active = t; lo.data.materials.append(m); hi.data.materials.append(m)
        S = bpy.context.scene; S.render.engine = 'CYCLES'; S.cycles.samples = 4; b = S.render.bake
        b.use_selected_to_active = True; b.cage_extrusion = .8; b.max_ray_distance = 1.8; b.normal_space = 'OBJECT'; b.margin = 6
        hi.select_set(True); bpy.context.view_layer.objects.active = lo
        bpy.ops.object.bake(type='NORMAL')
        a = np.empty(N * N * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(N, N, 4)[..., :3]
        a = np.stack([a[..., 0], a[..., 2], 1 - a[..., 1]], -1)                 # Blender (x, y, z) -> three (x, z, -y)
        a = a[::-1]                                                            # glTF: v cresce para baixo
        Image.fromarray((np.clip(a, 0, 1) * 255).astype('uint8')).save(f'{TEX}/ice_{name}_n.webp', quality=90, method=6)
        bpy.data.objects.remove(hi); lo.name = f'berg_{name}'; m.name = 'ice'


# a: o do Titanic. Face de contato em +x, dois picos, cerca de 27 m de altura e 100 m de comprimento.
b = Berg((66, 108), 29, .42, 4)
b.block(-3, -14, 23, 25, 30.5, (.34, .1), .3, 9, .16); b.block(2, 22, 22, 21, 21, (.12, -.3), .9, 8, .13); b.block(1, 2, 25, 44, 9.5, (.1, .03), .1, 11, .06); b.block(-15, 33, 13, 16, 13, (-.2, .25), .6, 8, .2)
for c, r in (((17, 27, -16), (17, 17, 22)), ((-22, 24, -26), (17, 19, 17)), ((-4, 25, 7), (22, 13, 9.5)), ((-19, 25, 12), (16, 17, 20)), ((16, 21, 36), (14, 14, 13)), ((13, 29, 14), (12, 14, 11)), ((-9, 34, -36), (18, 18, 11)), ((-2, 24, 41), (11, 12, 11))):
    b.scoop(c, r)
b.finish('a', 46000, 2048)
# b: agulha
b = Berg((58, 66), 26, .42, 9)
b.block(-6, -4, 15, 19, 33, (.42, -.12), .2, 8, .24); b.block(3, 5, 24, 26, 8, (.06, -.08), .5, 10, .1); b.block(13, 15, 10, 12, 16, (-.3, .3), .8, 7, .2)
for c, r in (((10, 24, -8), (14, 17, 19)), ((-20, 27, 2), (13, 18, 21)), ((0, 25, 17), (16, 16, 10)), ((-6, 30, -20), (16, 17, 12))):
    b.scoop(c, r)
b.finish('b', 20000, 1024)
# c: tabular, com um lado rompido
b = Berg((84, 118), 22, .55, 14)
b.block(-6, -10, 34, 42, 19.5, (.05, -.035), .15, 12, .035, .7); b.block(22, 30, 17, 22, 12, (-.16, .2), .5, 8, .12)
for c, r in (((30, 24, -4), (16, 17, 26)), ((8, 24, 38), (20, 15, 14)), ((-34, 25, 26), (15, 15, 17))):
    b.scoop(c, r)
b.finish('c', 20000, 1024)
# lascas: poliedros de fratura
for i in range(3):
    r = np.random.RandomState(40 + i); g = np.linspace(-1.5, 1.5, 40); x, y, z = np.meshgrid(g, g, g, indexing='ij'); d = np.full(x.shape, -9.)
    for _ in range(11):
        n = r.normal(size=3); n /= np.linalg.norm(n); d = smax(d, x * n[0] + y * n[1] * 1.35 + z * n[2] - r.uniform(.55, 1.), .03)
    d = np.pad(d[1:-1, 1:-1, 1:-1], 1, constant_values=1); v, f, _, _ = measure.marching_cubes(d, 0, spacing=(g[1] - g[0],) * 3); v -= 1.5
    v, f = decimate(v, f, 150); f = np.array(f)
    if np.einsum('ij,ij->', v[f[:, 0]], np.cross(v[f[:, 1]], v[f[:, 2]])) < 0:
        f = f[:, ::-1]
    me = bpy.data.meshes.new('chip'); me.from_pydata(np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1).tolist(), [], f.tolist()); link(bpy.data.objects.new(f'chip_{i}', me))
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=OUT + '/ice.glb', export_format='GLB', use_selection=True, export_yup=True, export_materials='NONE', export_image_format='NONE', export_animations=False, export_vertex_color='ACTIVE' if 'export_vertex_color' in bpy.ops.export_scene.gltf.get_rna_type().properties else 'MATERIAL')
