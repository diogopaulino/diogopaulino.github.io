"""Atlas de fachada parisiense: cada vão é modelado e fotografado de frente, sem luz.

  python3 fachadas.py <labs/santos-dumont/assets>

4 colunas x 4 linhas. De baixo para cima: térreo (2,6 x 4 m), andar com janela, andar com sacada corrida,
mansarda (2,6 x 3,1 m).
  fachada.webp       cor
  fachada_n.webp     RG = normal no plano da parede, B = oclusão
  fachada_m.webp     R = rugosidade, G = metal, B = parede tingível (a cor da pedra varia por prédio)
"""
import math
import sys

import bpy
import numpy as np
from base import *  # noqa: F403
from PIL import Image

BW, FH, GH = 2.6, 3.1, 4.0
PED = Mat('d3c4a3', .86, 0)
PEDC = Mat('dccfb1', .84, 0)
PEDE = Mat('b8a886', .88, 0)
VIDRO = Mat('15191d', .08, 0)
CORT = Mat('8f8877', .7, 0)
CAIX = Mat('cfc8b6', .55, 0)
VENEZ = Mat('a9aa9b', .6, 0)
FERROF = Mat('17181a', .45, .5)
VERDE = Mat('16291f', .35, 0)
BORDO = Mat('4a1712', .35, 0)
AZUL = Mat('1c2b3d', .35, 0)
CARV = Mat('3b2716', .5, 0)
DOUR = Mat('b18a3e', .35, .8)
TOLDO = Mat('8d2f22', .85, 0)
TOLDO2 = Mat('d9ccb0', .85, 0)
ZINCO = Mat('7c8790', .42, .55)
ZINCOE = Mat('646e77', .45, .55)
ARD = Mat('4a4d55', .6, 0)
ARD2 = Mat('5a5c62', .62, 0)
PAREDES = {id(PED), id(PEDC), id(PEDE)}


def cel(c, r):
    y0 = r * 4.0
    return c * 3.0, y0


def parede(ox, oz, h, furos):
    """Pano de parede com aberturas retangulares (x0, x1, z0, z1)."""
    xs = sorted({-BW / 2 - .2, BW / 2 + .2, *[f[0] for f in furos], *[f[1] for f in furos]})
    zs = sorted({-.2, h + .2, *[f[2] for f in furos], *[f[3] for f in furos]})
    for i in range(len(xs) - 1):
        for j in range(len(zs) - 1):
            a, b, c, d = xs[i], xs[i + 1], zs[j], zs[j + 1]
            if any(f[0] <= a and b <= f[1] and f[2] <= c and d <= f[3] for f in furos):
                continue
            cx((ox + (a + b) / 2, .3, oz + (c + d) / 2), (b - a, .6, d - c), PED)


def janela(ox, oz, z0, w, h, modo, fundo=.24):
    """Janela à francesa com caixilhos, cortina e venezianas."""
    y = fundo
    cx((ox, y + .06, oz + z0 + h / 2), (w, .02, h), VIDRO)
    if modo in (0, 2):
        for s in (-1, 1):
            for k in range(7):
                cx((ox + s * (w / 2 - .045 - k * .033), y + .045 + .008 * (k % 2), oz + z0 + h * .5), (.03, .012, h), CORT)
    cx((ox, y + .03, oz + z0 + h / 2), (.075, .05, h), CAIX, .008)
    for s in (-1, 1):
        cx((ox + s * (w / 2 - .03), y + .03, oz + z0 + h / 2), (.06, .05, h), CAIX, .008)
        for t in (.0, .34, .67):
            cx((ox + s * w / 4, y + .03, oz + z0 + .1 + (h - .1) * t), (w / 2, .035, .045 if t else .2), CAIX, .006)
    cx((ox, y + .02, oz + z0 + h - .03), (w, .06, .07), CAIX, .008)
    if modo == 1:   # venezianas fechadas
        for s in (-1, 1):
            veneziana(ox + s * w / 4, y - .05, oz + z0, w / 2 - .01, h)
    if modo in (0, 3):  # abertas, encostadas na parede
        for s in (-1, 1):
            veneziana(ox + s * (w / 2 + w / 4 + .03), -.035, oz + z0, w / 2 - .02, h)


def veneziana(x, y, z, w, h):
    for s in (-1, 1):
        cx((x + s * (w / 2 - .03), y, z + h / 2), (.06, .04, h), VENEZ, .005)
    for t in (.03, h / 2, h - .03):
        cx((x, y, z + t), (w, .04, .07), VENEZ, .005)
    n = int(h / .055)
    for k in range(n):
        cx((x, y + .004, z + (k + .5) * h / n), (w - .1, .05, .012), VENEZ, 0, (.7, 0, 0))


def moldura(ox, oz, z0, w, h, rico):
    for s in (-1, 1):
        cx((ox + s * (w / 2 + .09), -.03, oz + z0 + h / 2), (.18, .08, h), PEDC, .015)
    cx((ox, -.03, oz + z0 + h + .09), (w + .36, .08, .18), PEDC, .015)
    if rico:
        cx((ox, -.12, oz + z0 + h + .30), (w + .62, .28, .07), PEDC, .02)
        cx((ox, -.08, oz + z0 + h + .235), (w + .5, .18, .06), PEDC, .015)
        cx((ox, -.075, oz + z0 + h + .12), (.2, .1, .26), PEDC, .03)
    else:
        cx((ox, -.06, oz + z0 + h + .2), (w + .42, .13, .05), PEDC, .012)
        cx((ox, -.065, oz + z0 + h + .06), (.17, .09, .24), PEDC, .025)


def grade(ox, oz, x0, x1, z0, h, y):
    """Guarda-corpo de ferro fundido com volutas."""
    cx((ox + (x0 + x1) / 2, y, oz + z0 + h), (x1 - x0, .05, .035), FERROF, .006)
    for z in (.05, h - .12):
        cx((ox + (x0 + x1) / 2, y, oz + z0 + z), (x1 - x0, .02, .02), FERROF)
    n = max(3, round((x1 - x0) / .13))
    for k in range(n):
        x = ox + x0 + (x1 - x0) * (k + .5) / n
        cil((x, y, oz + z0), (x, y, oz + z0 + h), .009, FERROF, 6)
        for zc, r in ((.5, .052), (.27, .036), (.72, .034)):
            torno([(math.cos(t) * .007, r + math.sin(t) * .007) for t in [j * 1.0472 for j in range(6)]], FERROF, (x + (x1 - x0) / n / 2, y, oz + z0 + h * zc), (0, 1, 0), 14, True, 80)


def terreo(c):
    ox, oz = cel(c, 0)
    if c == 2:      # porta-cocheira
        w, h = 1.7, 3.15
        parede(ox, oz, GH, [(-w / 2, w / 2, 0, h)])
        cx((ox, .22, oz + h / 2), (w, .06, h), VERDE)
        cx((ox, .17, oz + h / 2), (.05, .06, h), VERDE, .01)
        for s in (-1, 1):
            for z, hh in ((.45, .6), (1.3, .85), (2.35, 1.0)):
                cx((ox + s * w / 4, .185, oz + z), (w / 2 - .22, .03, hh), VERDE, .02)
                cx((ox + s * w / 4, .165, oz + z), (w / 2 - .36, .03, hh - .16), VERDE, .02)
            cil((ox + s * .1, .12, oz + 1.45), (ox + s * .1, .19, oz + 1.45), .05, DOUR, 14, .01)
        moldura(ox, oz, 0, w, h, True)
    elif c == 3:    # janela com grade
        w, z0, h = 1.15, 1.05, 2.0
        parede(ox, oz, GH, [(-w / 2, w / 2, z0, z0 + h)])
        janela(ox, oz, z0, w, h, 2)
        moldura(ox, oz, z0, w, h, False)
        for k in range(8):
            cil((ox - w / 2 + (k + .5) * w / 8, .08, oz + z0), (ox - w / 2 + (k + .5) * w / 8, .08, oz + z0 + h), .012, FERROF, 6)
        for z in (.35, 1.0, 1.65):
            cx((ox, .08, oz + z0 + z), (w, .02, .03), FERROF)
    else:           # loja com vitrine, letreiro e toldo
        cor = (VERDE, BORDO)[c]
        parede(ox, oz, GH, [(-BW / 2 - .2, BW / 2 + .2, 0, 3.35)])
        cx((ox, .3, oz + 1.6), (BW + .4, .02, 3.4), VIDRO)
        for k in range(9):
            cx((ox - 1.0 + k * .25, .27, oz + .85 + .1 * (k % 3)), (.17, .03, .3 + .12 * ((k * 7) % 3)), (CORT, CARV, TOLDO2, AZUL)[k % 4], .02)
        cx((ox, .1, oz + .3), (BW + .4, .25, .62), cor, .01)
        for s in (-1, 0, 1):
            cx((ox + s * BW / 2, .06, oz + 1.6), (.2, .3, 3.2), cor, .02)
            cx((ox + s * BW / 2, -.1, oz + 1.7), (.1, .04, 2.2), cor, .015)
            if s < 1:
                cx((ox + (s + .5) * BW / 2, .02, oz + .32), (BW / 2 - .4, .14, .36), cor, .02)
                cx((ox + (s + .5) * BW / 2, .24, oz + 2.45), (BW / 2 - .2, .05, .05), cor, .008)
        cx((ox, -.02, oz + 3.1), (BW + .4, .34, .55), cor, .02)
        cx((ox, -.2, oz + 3.1), (BW - .5, .02, .3), DOUR, .005)
        cx((ox, -.1, oz + 3.42), (BW + .4, .5, .08), cor, .02)
        for k in range(13):
            m = TOLDO if (k + c) % 2 else TOLDO2
            cx((ox - BW / 2 - .1 + (k + .5) * (BW + .2) / 13, -.52, oz + 2.58), ((BW + .2) / 13, 1.0, .02), m, 0, (.42, 0, 0))
            cx((ox - BW / 2 - .1 + (k + .5) * (BW + .2) / 13, -.98, oz + 2.27), ((BW + .2) / 13 - .01, .015, .2), m, .004)
    cx((ox, -.05, oz + .1), (BW + .4, .16, .24), PEDE, .02)
    cx((ox, -.1, oz + GH - .1), (BW + .4, .26, .14), PEDC, .03)
    cx((ox, -.05, oz + GH - .24), (BW + .4, .14, .12), PEDC, .02)
    if c >= 2:      # bossagem do térreo
        for k in range(8):
            z = .24 + k * .45
            for s in (-1, 1):
                x0 = {2: .85 + .18, 3: .575 + .18}[c]
                cx((ox + s * (x0 + BW / 2 + .1) / 2 + s * .02, -.02, oz + z + .21), (BW / 2 + .1 - x0, .07, .41), PED, .022)


def andar(c, r):
    ox, oz = cel(c, r)
    w, z0, h = 1.12, (.42 if r == 1 else .12), (2.05 if r == 1 else 2.38)
    parede(ox, oz, FH, [(-w / 2, w / 2, z0, z0 + h)])
    janela(ox, oz, z0, w, h, c)
    moldura(ox, oz, z0, w, h - .05, r == 2 and c != 3)
    for k in range(6):      # juntas da cantaria
        for s in (-1, 1):
            a, b = w / 2 + .2, BW / 2 + .2
            cx((ox + s * (a + b) / 2, .295 - .3 - .006, oz + .26 + k * .517), (b - a, .02, .497), PED, .008, None, 1)
    if r == 1:
        cx((ox, -.07, oz + z0 - .06), (w + .4, .2, .1), PEDC, .02)
        for s in (-1, 1):
            cx((ox + s * (w / 2 + .1), -.06, oz + z0 - .2), (.12, .14, .2), PEDC, .03)
        grade(ox, oz, -w / 2, w / 2, z0, .55, .02)
    else:
        cx((ox, -.34, oz + .02), (BW + .4, .72, .16), PEDC, .03)
        cx((ox, -.62, oz + .1), (BW + .4, .1, .05), PEDC, .01)
        grade(ox, oz, -BW / 2 - .1, BW / 2 + .1, .1, .95, -.62)
    cx((ox, -.02, oz + FH - .05), (BW + .4, .07, .06), PEDC, .01)


def mansarda(c):
    ox, oz = cel(c, 3)
    mat, mat2 = (ZINCO, ZINCOE) if c != 2 else (ARD, ARD2)
    cx((ox, .3, oz + FH / 2), (BW + .4, .5, FH + .4), mat)
    rnd = np.random.default_rng(c)
    if c == 2:
        for j in range(17):
            for i in range(16):
                x = ox - BW / 2 - .1 + (i + .5 * (j % 2)) * .18
                cx((x, .03 + rnd.random() * .006, oz + (j + .5) * .19), (.172, .02, .205), ARD if rnd.random() < .6 else ARD2, .003, (-.06, 0, 0))
    else:
        for i in range(6):
            x = ox - BW / 2 + (i + .5) * BW / 6
            cx((x, .02, oz + FH / 2), (.045, .07, FH + .4), ZINCOE, .012)
        for z in (1.02, 2.1):
            cx((ox, .035, oz + z), (BW + .4, .03, .03), ZINCOE, .005)
    if c != 3:
        w, z0, h = .92, .35, 1.75
        cx((ox, -.12, oz + z0 + h / 2 + .05), (w + .36, .5, h + .1), PEDC if c else ZINCO, .02)
        cx((ox, -.36, oz + z0 + h / 2), (w, .03, h), VIDRO)
        for s in (-1, 1):
            cx((ox + s * w / 4 * 1.5, -.375, oz + z0 + h / 2), (w * .2, .01, h - .1), CORT)
        cx((ox, -.39, oz + z0 + h / 2), (.06, .05, h), CAIX, .006)
        for s in (-1, 1):
            cx((ox + s * (w / 2 - .02), -.39, oz + z0 + h / 2), (.06, .05, h), CAIX, .006)
            cx((ox + s * (w / 2 + .1), -.4, oz + z0 + h / 2), (.18, .1, h + .1), PEDC if c else ZINCOE, .02)
        for t in (.33, .66):
            cx((ox, -.39, oz + z0 + h * t), (w, .04, .04), CAIX, .005)
        cx((ox, -.42, oz + z0 - .05), (w + .5, .2, .1), PEDC if c else ZINCO, .02)
        if c == 1:
            cx((ox, -.42, oz + z0 + h + .1), (w + .5, .24, .1), PEDC, .02)
            for s in (-1, 1):
                cx((ox + s * .3, -.42, oz + z0 + h + .27), (.7, .22, .07), PEDC, .015, (0, s * .42, 0))
        else:
            cil((ox, -.5, oz + z0 + h - .12), (ox, .05, oz + z0 + h - .12), w / 2 + .2, ZINCO if not c else ARD, 36, .02)
            cx((ox, -.45, oz + z0 + h - .16), (w, .12, .3), VIDRO)
            torno([(-.04, w / 2 - .02), (-.04, w / 2 + .14), (.04, w / 2 + .14), (.04, w / 2 - .02)], PEDC if c else ZINCOE, (ox, -.5, oz + z0 + h - .12), (0, 1, 0), 36, True)
    cx((ox, -.2, oz + .08), (BW + .4, .5, .14), ZINCOE, .05)


M.limpar()
for c in range(4):
    terreo(c); andar(c, 1); andar(c, 2); mansarda(c)

cena = bpy.context.scene
cena.render.engine = 'CYCLES'
cena.cycles.device = 'CPU'
cena.cycles.use_denoising = False
cena.cycles.max_bounces = 0
cena.cycles.pixel_filter_type = 'BOX' if hasattr(cena.cycles, 'pixel_filter_type') else None
cena.view_settings.view_transform = 'Raw'
cena.render.film_transparent = False
cena.render.image_settings.file_format = 'OPEN_EXR'
cena.render.image_settings.color_depth = '32'
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
cena.collection.objects.link(cam)
cam.data.type = 'ORTHO'
cena.camera = cam
R = 512
cena.render.resolution_x = cena.render.resolution_y = R

cena.render.use_persistent_data = True
grupos = {}
for o in list(cena.objects):
    if o.name in M.MATS:
        grupos.setdefault(id(M.MATS[o.name]), []).append(o)
obs = []
for g in grupos.values():
    bpy.ops.object.select_all(action='DESELECT')
    for o in g:
        o.select_set(True)
    bpy.context.view_layer.objects.active = g[0]
    bpy.ops.object.join()
    obs.append(g[0])


def material(m, passe):
    b = bpy.data.materials.new('x')
    b.use_nodes = True
    n, l = b.node_tree.nodes, b.node_tree.links
    n.clear()
    e, o = n.new('ShaderNodeEmission'), n.new('ShaderNodeOutputMaterial')
    l.new(e.outputs[0], o.inputs[0])
    if passe == 'cor':
        e.inputs[0].default_value = (*m.cor[:3], 1)
    elif passe == 'mat':
        e.inputs[0].default_value = (m.rug, m.metal, 1.0 if id(m) in PAREDES else 0.0, 1)
    elif passe == 'nor':
        g = n.new('ShaderNodeNewGeometry')
        a = n.new('ShaderNodeVectorMath'); a.operation = 'MULTIPLY_ADD'
        a.inputs[1].default_value = a.inputs[2].default_value = (.5, .5, .5)
        l.new(g.outputs['Normal'], a.inputs[0]); l.new(a.outputs[0], e.inputs[0])
    else:
        a = n.new('ShaderNodeAmbientOcclusion'); a.inputs['Distance'].default_value = .9; a.samples = 12
        l.new(a.outputs['AO'], e.inputs[0])
    return b


import os, tempfile  # noqa: E402
tmp = tempfile.mkdtemp()
res = {}
for passe, spp in (('cor', 16), ('nor', 16), ('mat', 8), ('ao', 20)):
    cache = {}
    for ob in obs:
        m = M.MATS[ob.name]
        if id(m) not in cache:
            cache[id(m)] = material(m, passe)
        ob.data.materials.clear(); ob.data.materials.append(cache[id(m)])
    cena.cycles.samples = spp
    full = np.zeros((R * 4, R * 4, 3), 'f4')
    for r in range(4):
        for c in range(4):
            ox, oz = cel(c, r)
            h = GH if r == 0 else FH
            cam.location = (ox, -6, oz + h / 2)
            cam.rotation_euler = (math.pi / 2, 0, 0)
            cam.data.ortho_scale = max(BW, h)
            cena.render.pixel_aspect_x, cena.render.pixel_aspect_y = 1, 1
            cena.render.resolution_x = int(round(R * BW / h)); cena.render.resolution_y = R
            f = os.path.join(tmp, 'p.exr')
            cena.render.filepath = f
            bpy.ops.render.render(write_still=True)
            im = bpy.data.images.load(f, check_existing=False)
            im.colorspace_settings.name = 'Non-Color'
            a = np.array(im.pixels[:], 'f4').reshape(cena.render.resolution_y, cena.render.resolution_x, 4)[..., :3]
            bpy.data.images.remove(im)
            xs = (np.arange(R) + .5) / R * a.shape[1] - .5
            i0 = np.clip(np.floor(xs).astype(int), 0, a.shape[1] - 2); fx = np.clip(xs - i0, 0, 1)[None, :, None]
            a = a[:, i0] * (1 - fx) + a[:, i0 + 1] * fx
            full[r * R:(r + 1) * R, c * R:(c + 1) * R] = a      # linha 0 = térreo, embaixo (v cresce para cima)
    res[passe] = full[::-1]
srgb = lambda v: np.where(v <= .0031308, v * 12.92, 1.055 * np.maximum(v, 1e-9) ** (1 / 2.4) - .055)
def grava(a, nome, q):
    Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype('u1')).save(SAIDA / nome, quality=q, method=6)
    print(nome, (SAIDA / nome).stat().st_size // 1024, 'KB')
n = res['nor']
grava(srgb(res['cor']), 'fachada.webp', 86)
grava(np.stack([n[..., 0], n[..., 2], res['ao'][..., 0]], -1), 'fachada_n.webp', 88)
grava(res['mat'], 'fachada_m.webp', 80)
