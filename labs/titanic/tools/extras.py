"""Gente de 1912, remos, icebergs e destroços do campo: extras.glb.
uso: python extras.py <pasta_saida>"""
import math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import bpy
from kit import *
import mats
import sculpt
from scipy import ndimage as ndi

reset()
OUT = sys.argv[1]
objs = []


def emit(name, K):
    for mt, G in K.g.items():
        m = bpy.data.materials.get(mt) or mats.make(mt)
        objs.append(link(bpy.data.objects.new(f'{name}__{mt}', mesh_from(f'{name}__{mt}', G, m, 50))))
    print(name, K.tris())


def person(kind):
    """1,72 m; frente +z. Sobretudo e chapéu-coco, vestido longo com chapéu largo, tripulante, ou sentado com colete."""
    K = Kit()
    sit = kind.startswith('sit')
    dy = -.44 if sit else 0
    lo, hi, st = (-.42, -.02, -.4), (.42, 1.95, .62), .02
    body = sculpt.Clay(lo, hi, st)
    if kind in ('man', 'crew'):
        body.limb([(-.09, .05, 0), (-.1, .48, .01), (-.09, .9, 0)], [.055, .068, .09], .03); body.limb([(.09, .05, .03), (.1, .48, .03), (.09, .9, 0)], [.055, .068, .09], .03)
        for s in (-1, 1):
            body.ell((s * .09, .035, .05), (.045, .035, .12), .02)
        body.cone((0, .62 if kind == 'man' else .86, 0), (0, 1.05, 0), .185 if kind == 'man' else .15, .165, .04)
        body.ell((0, 1.2, 0), (.2, .24, .13), .06); body.ell((0, 1.38, -.01), (.21, .09, .11), .05)
        for s in (-1, 1):
            body.limb([(s * .2, 1.4, 0), (s * .255, 1.14, .0), (s * .22, .9, .07)], [.066, .055, .045], .03)
    elif kind == 'woman':
        body.cone((0, .06, 0), (0, .95, 0), .27, .13, .02); body.ell((0, 1.18, .01), (.15, .22, .115), .05); body.ell((0, 1.25, .05), (.13, .09, .09), .05); body.ell((0, 1.36, 0), (.17, .07, .09), .04)
        for s in (-1, 1):
            body.limb([(s * .17, 1.37, 0), (s * .23, 1.12, .01), (s * .1, .98, .15)], [.055, .045, .035], .03)
        body.disp(lambda x, y, z: -.008 * np.sin(np.arctan2(z, x) * 14) * np.clip((.9 - y) / .8, 0, 1))
    else:
        w = kind == 'sit_w'
        body.ell((0, .5, -.02), (.2, .14, .17), .05); body.ell((0, .8, -.03), (.19, .26, .135), .06); body.ell((0, .98, -.04), (.2, .08, .1), .05)
        for s in (-1, 1):
            body.limb([(s * .09, .48, .02), (s * .1, .5, .4), (s * .1, .08, .44)], [.09, .075 if not w else .1, .055 if not w else .1], .04)
            body.limb([(s * .2, 1.0, -.03), (s * .25, .74, .06), (s * .1, .62, .26)], [.062, .052, .042], .03)
        if w:
            body.cone((0, .3, .38), (0, .06, .42), .17, .21, .08)
    sculpt.add(K, 'coat', body, 620)
    hy = 1.58 if not sit else 1.2
    hz = 0 if not sit else -.03
    head = sculpt.Clay((-.2, hy - .22, hz - .2), (.2, hy + .25, hz + .22), .013)
    head.cone((0, hy - .15, hz), (0, hy - .05, hz), .052, .05, .02); head.ell((0, hy, hz + .005), (.078, .108, .094), .02); sculpt.face(head, 0, hy, hz, .95)
    sculpt.add(K, 'skin', head, 300)
    if kind in ('woman', 'sit_w'):
        K.lathe('hair', [(.03, -.06), (.1, -.01), (.115, .06), (.08, .1)], 12, 0, hy, hz - .02)
        K.lathe('hat', [(.0, .13), (.24, .1), (.245, .085), (.11, .085)], 18, 0, hy, hz); K.lathe('hat', [(.115, .1), (.12, .17), (.09, .2), (0, .205)], 16, 0, hy, hz); K.sphere('scarf', .08, hy + .15, hz - .05, .045, 8, 6)
    elif kind in ('man', 'sit_m'):
        K.lathe('hat', [(.09, .055), (.135, .062), (.137, .075), (.093, .07)], 18, 0, hy, hz); K.lathe('hat', [(.093, .06), (.096, .12), (.075, .165), (.04, .185), (0, .19)], 16, 0, hy, hz)
    else:
        K.lathe('hat', [(.095, .045), (.1, .08), (.125, .11), (.12, .13), (0, .135)], 18, 0, hy, hz); K.box('hat', 0, hy + .05, hz + .11, .13, .012, .08, .004)
    if sit:                                                                # colete de cortiça
        for s in (-1, 1):
            for r in range(3):
                for zf, zb in ((.115, .07),):
                    K.box('lifebelt', s * .07, .7 + r * .12, .115 - .012 * r, .115, .105, .05, .014); K.box('lifebelt', s * .07, .7 + r * .12, -.175, .115, .105, .05, .014)
            K.box('lifebelt', s * .11, .99, -.03, .07, .03, .26, .01)
    emit(kind, K)


def ice(name, seed, size, peaks, step, tgt):
    """Iceberg: maciço de paredes íngremes com cristas, fendas verticais e entalhe na linha d'água; estende-se 9 m abaixo dela."""
    W, H, D = size
    c = sculpt.Clay(np.array([-W * .62, -9., -D * .62]), np.array([W * .62, H * 1.2, D * .62]), step)
    x, y, z = c.p[..., 0], c.p[..., 1], c.p[..., 2]
    sh = c.d.shape

    def noise(f, s, flat=False):
        rr = np.random.RandomState(seed * 31 + s)
        dims = [max(4, int(k * step / f) + 3) for k in sh]
        if flat:
            dims[1] = 1
        g = rr.rand(*dims) - .5
        o = ndi.zoom(g, [sh[0] / dims[0], 1 if flat else sh[1] / dims[1], sh[2] / dims[2]], order=3)
        return np.broadcast_to(o, sh) if flat else o[:sh[0], :sh[1], :sh[2]]
    u = x / W + .05 * noise(W * .16, 1, True) * 2; w = z / D + .06 * noise(W * .16, 2, True) * 2
    h = np.full(sh, -30.)
    for px, pz, hh, rx, rz, sharp in peaks:
        r = np.sqrt(((u - px) / rx) ** 2 + ((w - pz) / rz) ** 2)
        h = np.maximum(h, H * hh * (1 - np.clip(r, 0, 3) ** sharp) + H * .12 * noise(W * .1, 3 + int(px * 50), True))
    ridge = 1 - np.abs(noise(W * .09, 7, True)) * 4
    h = h - H * .16 * np.clip(-ridge, 0, 1) - H * .1 * np.abs(noise(W * .04, 8, True)) * 2
    d = (y - h) * .42
    d = d + (np.abs(noise(W * .07, 11)) - .12) * H * .16 + (np.abs(noise(W * .03, 12)) - .1) * H * .06
    d = d + 1.1 * np.exp(-((y - .8) / 1.1) ** 2)
    c.d = np.pad(d[1:-1, 1:-1, 1:-1], 1, constant_values=5.).astype(np.float32)
    lab, k = ndi.label(c.d < 0)
    if k > 1:
        big = 1 + np.argmax(ndi.sum(np.ones_like(lab), lab, range(1, k + 1)))
        c.d = np.where((lab > 0) & (lab != big), .5, c.d)
    K = Kit()
    sculpt.add(K, 'ice', c, tgt)
    emit(name, K)


for k in ('man', 'woman', 'crew', 'sit_m', 'sit_w'):
    person(k)
K = Kit()                                                                 # remo de 4,3 m, eixo x
K.tube('teak', [(-1.2, 0, 0), (.0, 0, 0), (2.4, 0, 0)], .028, 8); K.grid('teak', [[(x, y * (.02 + .06 * min(1, (x - 2.3) * 3)), .0) for y in (-1, 1)] for x in np.linspace(2.3, 3.15, 5)]); emit('oar', K)
ice('berg_a', 5, (96, 30, 60), [(-.18, .02, 1.05, .3, .42, 2.2), (.17, -.04, .74, .3, .4, 2.6), (.02, 0, .42, .5, .5, 5)], .9, 30000)
ice('berg_b', 9, (74, 22, 48), [(-.05, 0, 1.1, .26, .36, 1.6), (.2, .06, .5, .3, .4, 3), (0, 0, .28, .5, .5, 6)], 1.0, 10000)
ice('berg_c', 14, (120, 22, 80), [(-.08, 0, .85, .42, .44, 7), (.3, .05, 1.0, .16, .26, 1.8), (0, 0, .3, .5, .5, 6)], 1.4, 10000)
bpy.ops.object.select_all(action='SELECT')
for m in bpy.data.materials:
    m.node_tree.nodes.clear()
bpy.ops.export_scene.gltf(filepath=OUT + '/extras.glb', export_format='GLB', use_selection=True, export_yup=True, export_materials='EXPORT', export_image_format='NONE', export_animations=False)
