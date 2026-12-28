"""Peças soltas que o app anima (portas, elevador): assa luz ou oclusão por vértice e exporta com um nó por peça e material."""
import math, os, subprocess, sys
import numpy as np
import bpy
from kit import *
import mats, bakekit, room
from bakekit import orient


def objects(parts, eyes=None):
    """parts = {nome: (Kit, matriz)} → {nome__material: objeto}; a malha fica na origem da peça e a matriz vira transformação do nó."""
    out = {}
    for n, (k, m) in parts.items():
        L = [(mt, mesh_from(f'{n}__{mt}', G, bpy.data.materials.get(mt) or mats.make(mt))) for mt, G in k.g.items()]
        e = (eyes or {}).get(n); orient([me for _, me in L], e is not None, eyes=b3(e) if e else ())                # recinto: vale o lado que os pontos de dentro enxergam
        for mt, me in L:
            o = link(bpy.data.objects.new(f'{n}__{mt}', me)); o.matrix_world = bmat(m); out[o.name] = o
    return out


def lamps(L):
    for x, y, z, e, c, r in L:
        l = bpy.data.lights.new('p', 'POINT'); l.energy = e; l.shadow_soft_size = r; l.color = mats.lin(c); o = link(bpy.data.objects.new('p', l)); o.location = b3([(x, y, z)])[0]


def light(objs, spp, scale=None, step=.35):
    """Irradiância por vértice, como nas peças v_ dos cômodos. Devolve a escala usada."""
    bakekit.light_setup(spp, (0, 0, 0), 0, 5); C = {}; bpy.context.view_layer.update()
    for n, o in objs.items():
        room.refine(o.data, step)
        C[n] = room.vbake(o, spp)
    scale = scale or float(max(.5, np.percentile(np.concatenate(list(C.values())), 99.5)))
    for n, o in objs.items():
        room.set_color(o.data, np.sqrt(np.clip(C[n] / scale, 0, 1)))
    return scale


def occlusion(groups, spp=24):
    """Oclusão própria de cada peça, como nos protótipos p_ dos cômodos."""
    bakekit.light_setup(spp, (1, 1, 1), 1, 1); al = [o for g in groups for o in g]
    for o in al:
        o.hide_render = True
    for g in groups:
        for o in g:
            o.hide_render = False
        for o in g:
            room.set_color(o.data, np.clip(np.sqrt(np.clip(room.vbake(o, spp), 0, 1)), 0, 1))
        for o in g:
            o.hide_render = True
    for o in al:
        o.hide_render = False


def export(path, keep=None):
    for m in bpy.data.materials:
        if m.use_nodes:
            m.node_tree.nodes.clear()
    for o in bpy.data.objects:
        o.select_set(o.type == 'MESH' and (keep is None or o.name in keep))
    raw = path.replace('.glb', '.raw.glb')
    bpy.ops.export_scene.gltf(filepath=raw, export_format='GLB', use_selection=True, export_yup=True, export_materials='EXPORT', export_image_format='NONE', export_animations=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False)
    pack(raw, path); os.remove(raw)


def pack(src, dst):
    """gltfpack (meshopt) com os nomes dos nós preservados. GLTFPACK = caminho do executável."""
    subprocess.run([os.environ.get('GLTFPACK', 'gltfpack'), '-i', src, '-o', dst, '-cc', '-kn', '-km', '-ke', '-kv', '-vtf', '-vp', '15', '-vc', '10', '-vn', '10'], check=True, stdout=subprocess.DEVNULL)
