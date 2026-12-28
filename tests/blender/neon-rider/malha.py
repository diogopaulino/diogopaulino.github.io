"""Ferramentas de modelagem do Neon Rider: lofts, painéis, oclusão e GLB compacto.

Eixos no Blender: X direita, Y para a frente, Z para cima, em metros. O GLB sai
com Y para cima e a frente em -Z, que é o sentido de corrida no jogo.

Cada vértice carrega tudo o que o material precisa, então uma peça inteira cabe
em uma chamada de desenho:
  COLOR_0     rgb = cor base (linear), a = oclusão de ambiente
  TEXCOORD_0  x = rugosidade, y = metal
  TEXCOORD_1  x = tipo de luz (LUZ), y = 1 onde a pintura do veículo entra
"""
import json
import math
import struct

import bpy  # antes dos demais módulos do Blender
import bmesh
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

LUZ = {'nada': 0, 'farol': 1, 'lanterna': 2, 'neon': 3, 'seta_e': 4, 'seta_d': 5, 'janela': 6, 'placa': 7, 'lampada': 8}


def linear(hexa):
    out = []
    for i in (0, 2, 4):
        c = int(hexa[i:i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return tuple(out)


class Mat:
    """Acabamento de uma peça. `pintura` deixa a cor do veículo multiplicar a base."""

    def __init__(self, cor, rug=0.5, metal=0.0, luz='nada', pintura=False):
        self.cor = linear(cor)
        self.rug = rug
        self.metal = metal
        self.luz = LUZ[luz]
        self.pintura = 1.0 if pintura else 0.0


def limpar():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def novo(nome, verts, faces, mat, liso=True):
    me = bpy.data.meshes.new(nome)
    me.from_pydata([tuple(v) for v in verts], [], [tuple(f) for f in faces])
    me.validate()
    ob = bpy.data.objects.new(nome, me)
    bpy.context.collection.objects.link(ob)
    MATS[ob.name] = mat
    if liso:
        me.shade_smooth()
    return ob


MATS = {}


def mod(ob, tipo, **kw):
    m = ob.modifiers.new(tipo, tipo)
    for k, v in kw.items():
        setattr(m, k, v)
    return ob


def aplicar(ob):
    """Troca a malha pela versão avaliada, com os modificadores já resolvidos."""
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    ob.modifiers.clear()
    ob.data = me
    return ob


def virar(ob):
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(ob.data)
    bm.free()
    return ob


def anel(w, h, n, k, hb=None):
    """Superelipse: n = 2 é elipse, n alto se aproxima de um retângulo."""
    pts = []
    for i in range(k):
        t = 2 * math.pi * (i + 0.5) / k
        c, s = math.cos(t), math.sin(t)
        x = math.copysign(abs(c) ** (2 / n), c) * w
        z = math.copysign(abs(s) ** (2 / n), s) * (h if s > 0 or hb is None else hb)
        pts.append((x, z))
    return pts


def loft(nome, estacoes, mat, k=12, sub=1, eixo='y'):
    """estacoes: (y, z, meia-largura, altura acima, altura abaixo, expoente[, x])."""
    verts, faces = [], []
    for e in estacoes:
        y, z, w, h, hb, n = e[:6]
        x0 = e[6] if len(e) > 6 else 0
        for px, pz in anel(w, h, n, k, hb):
            verts.append((x0 + px, y, z + pz) if eixo == 'y' else (x0 + px, z + pz, y))
    m = len(estacoes)
    for i in range(m - 1):
        for j in range(k):
            a, b = i * k + j, i * k + (j + 1) % k
            faces.append((a, b, b + k, a + k))
    faces.append(tuple(range(k)))
    faces.append(tuple((m - 1) * k + j for j in reversed(range(k))))
    ob = virar(novo(nome, verts, faces, mat))
    if sub:
        mod(ob, 'SUBSURF', levels=sub, render_levels=sub)
        aplicar(ob).data.shade_smooth()
    return ob


def painel(nome, grade, mat, espessura=0.01, sub=2, espelho=False):
    """Superfície a partir de uma grade de pontos de controle [linha][coluna] = (x, y, z)."""
    nl, nc = len(grade), len(grade[0])
    verts = [p for linha in grade for p in linha]
    faces = [(i * nc + j, i * nc + j + 1, (i + 1) * nc + j + 1, (i + 1) * nc + j)
             for i in range(nl - 1) for j in range(nc - 1)]
    ob = novo(nome, verts, faces, mat)
    if espessura:
        mod(ob, 'SOLIDIFY', thickness=espessura, offset=0)
    if sub:
        mod(ob, 'SUBSURF', levels=sub, render_levels=sub)
    virar(aplicar(ob)).data.shade_smooth()
    return [ob, espelhar(ob)] if espelho else ob


def espelhar(ob):
    me = ob.data.copy()
    me.transform(Matrix.Scale(-1, 4, (1, 0, 0)))
    me.flip_normals()
    novo_ob = bpy.data.objects.new(ob.name + '.e', me)
    bpy.context.collection.objects.link(novo_ob)
    MATS[novo_ob.name] = MATS[ob.name]
    return novo_ob


def caixa(nome, centro, tam, mat, chanfro=0.0, seg=2, rot=None, afunila=None):
    """afunila = (fx, fy): escala do topo em relação à base."""
    sx, sy, sz = (t / 2 for t in tam)
    fx, fy = afunila or (1, 1)
    v = [(x * sx * (fx if z > 0 else 1), y * sy * (fy if z > 0 else 1), z * sz)
         for z in (-1, 1) for y in (-1, 1) for x in (-1, 1)]
    f = [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)]
    ob = novo(nome, v, f, mat, liso=False)
    if chanfro:
        mod(ob, 'BEVEL', width=min(chanfro, min(tam) * 0.49), segments=seg, limit_method='ANGLE')
        mod(ob, 'WEIGHTED_NORMAL', keep_sharp=False)
        ob.data.shade_smooth()
        aplicar(ob)
    m = Matrix.Translation(centro)
    if rot:
        from mathutils import Euler
        m = m @ Euler(rot).to_matrix().to_4x4()
    ob.data.transform(m)
    return ob


def prisma(nome, perfil, largura, mat, chanfro=0.0, seg=2, x0=0.0, topo=None):
    """Perfil lateral [(y, z)] extrudado em X. topo(y, z) devolve a fração da largura."""
    n = len(perfil)
    v = []
    for lado in (-1, 1):
        for y, z in perfil:
            f = topo(y, z) if topo else 1
            v.append((x0 + lado * largura / 2 * f, y, z))
    f = [tuple(range(n)), tuple(n + i for i in reversed(range(n)))]
    f += [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)]
    ob = virar(novo(nome, v, f, mat, liso=False))
    if chanfro:
        mod(ob, 'BEVEL', width=chanfro, segments=seg, limit_method='ANGLE', angle_limit=math.radians(25))
        mod(ob, 'WEIGHTED_NORMAL', keep_sharp=False)
        ob.data.shade_smooth()
        aplicar(ob)
    return ob


def tubo(nome, pontos, raio, mat, lados=10, suave=0, raios=None):
    """Tubo ao longo de uma polilinha; suave > 0 interpola com Catmull-Rom."""
    p = [Vector(q) for q in pontos]
    r = list(raios) if raios else [raio] * len(p)
    if suave:
        q, rq = [], []
        for i in range(len(p) - 1):
            a, b, c, d = p[max(i - 1, 0)], p[i], p[i + 1], p[min(i + 2, len(p) - 1)]
            for j in range(suave):
                t = j / suave
                q.append(0.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t
                                + (3 * b - a - 3 * c + d) * t ** 3))
                rq.append(r[i] + (r[i + 1] - r[i]) * t)
        p, r = q + [p[-1]], rq + [r[-1]]
    verts, faces = [], []
    ref = None
    for i, c in enumerate(p):
        t = (p[min(i + 1, len(p) - 1)] - p[max(i - 1, 0)]).normalized()
        if ref is None:
            ref = t.orthogonal().normalized()
        ref = (ref - t * ref.dot(t)).normalized()
        bi = t.cross(ref)
        for k in range(lados):
            a = 2 * math.pi * k / lados
            verts.append(c + (ref * math.cos(a) + bi * math.sin(a)) * r[i])
    for i in range(len(p) - 1):
        for k in range(lados):
            a, b = i * lados + k, i * lados + (k + 1) % lados
            faces.append((a, b, b + lados, a + lados))
    faces += [tuple(reversed(range(lados))), tuple((len(p) - 1) * lados + k for k in range(lados))]
    ob = virar(novo(nome, verts, faces, mat))
    return ob


def torno(nome, perfil, mat, seg=32, centro=(0, 0, 0), eixo='x', fechado=False):
    """Sólido de revolução em torno de X (rodas) ou Z. perfil: (ao longo do eixo, raio)."""
    verts, faces = [], []
    m = len(perfil)
    for i in range(seg):
        a = 2 * math.pi * i / seg
        for ax, r in perfil:
            c, s = math.cos(a) * r, math.sin(a) * r
            verts.append((ax, c, s) if eixo == 'x' else (c, s, ax))
    for i in range(seg):
        for j in range(m if fechado else m - 1):
            a, b = i * m + j, i * m + (j + 1) % m
            c, d = ((i + 1) % seg) * m + (j + 1) % m, ((i + 1) % seg) * m + j
            faces.append((a, b, c, d))
    ob = virar(novo(nome, verts, faces, mat))
    ob.data.transform(Matrix.Translation(centro))
    return ob


def vinco(ob, graus=32):
    """Arestas mais fechadas que o ângulo ficam vivas; o resto continua suave."""
    ob.data.set_sharp_from_angle(angle=math.radians(graus))
    return ob


def tris(ob):
    ob.data.calc_loop_triangles()
    return len(ob.data.loop_triangles)


def reduzir(ob, alvo):
    atual = tris(ob)
    if atual > alvo:
        mod(ob, 'DECIMATE', ratio=alvo / atual)
        aplicar(ob)
        ob.data.shade_smooth()
    return ob


def aliviar(obs, alvo, miudo):
    """Versão para ver de longe: some o que é menor que `miudo` metros e o resto perde malha por igual."""
    fica = [ob for ob in obs if ob.dimensions.length > miudo]
    total = sum(tris(ob) for ob in fica)
    for ob in fica:
        reduzir(ob, max(8, tris(ob) * alvo / total))
    return fica


def extrair(ob):
    """Triângulos com posição, normal e acabamento por canto."""
    me = ob.data
    me.calc_loop_triangles()
    n = len(me.vertices)
    co = np.empty(n * 3)
    me.vertices.foreach_get('co', co)
    co = co.reshape(-1, 3)
    mw = np.array(ob.matrix_world)
    co = co @ mw[:3, :3].T + mw[:3, 3]
    t = len(me.loop_triangles)
    lv = np.empty(t * 3, int)
    me.loop_triangles.foreach_get('vertices', lv)
    ll = np.empty(t * 3, int)
    me.loop_triangles.foreach_get('loops', ll)
    nor = np.empty(len(me.loops) * 3)
    me.corner_normals.foreach_get('vector', nor)
    nor = nor.reshape(-1, 3)[ll] @ mw[:3, :3].T
    m = MATS[ob.name]
    pos = co[lv]
    at = np.zeros((len(pos), 7))
    at[:, :3] = m.cor
    at[:, 3] = m.rug
    at[:, 4] = m.metal
    at[:, 5] = m.luz
    at[:, 6] = m.pintura
    return pos, nor, at


def recortar(pos, nor, at, campos):
    """Divide os triângulos nas linhas de zero dos campos, para a costura de cor sair limpa."""
    for campo in campos:
        v = campo(pos)
        t = v.reshape(-1, 3)
        misto = (t.min(1) < 0) & (t.max(1) > 0)
        fica = np.repeat(~misto, 3)
        dados = np.concatenate([pos, nor, at], 1)
        novos = []
        for i in np.nonzero(misto)[0]:
            d, f = dados[i * 3:i * 3 + 3], t[i]
            for sinal in (1, -1):
                poli = []
                for k in range(3):
                    a, b = f[k] * sinal, f[(k + 1) % 3] * sinal
                    if a >= 0:
                        poli.append(d[k])
                    if (a > 0) != (b > 0) and a != b and (a < 0) != (b < 0):
                        poli.append(d[k] + (d[(k + 1) % 3] - d[k]) * (a / (a - b)))
                for k in range(1, len(poli) - 1):
                    novos += [poli[0], poli[k], poli[k + 1]]
        dados = np.concatenate([dados[fica]] + ([np.array(novos)] if novos else []))
        pos, nor, at = dados[:, :3], dados[:, 3:6], dados[:, 6:]
    return pos, nor, at


def texto(nome, frase, tam, mat, matriz, extrusao=.002):
    """Letras em malha, centradas na origem da matriz."""
    c = bpy.data.curves.new(nome, 'FONT')
    c.body, c.size, c.extrude, c.resolution_u = frase, tam, extrusao, 2
    c.align_x, c.align_y = 'CENTER', 'CENTER'
    ob = bpy.data.objects.new(nome, c)
    bpy.context.collection.objects.link(ob)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(ob)
    me.transform(matriz)
    ob = bpy.data.objects.new(nome, me)
    bpy.context.collection.objects.link(ob)
    MATS[ob.name] = mat
    return ob


def oclusao(pos, nor, bvh, raios=48, alcance=0.9, chao=True, semente=3):
    """Fração do hemisfério livre, com queda pela distância do obstáculo."""
    rng = np.random.default_rng(semente)
    chave = np.round(np.concatenate([pos * 500, nor * 20], 1)).astype(np.int64)
    _, idx, inv = np.unique(chave, axis=0, return_index=True, return_inverse=True)
    u = (np.arange(raios) + 0.5) / raios
    phi = np.arange(raios) * 2.399963
    base = np.stack([np.sqrt(u) * np.cos(phi), np.sqrt(u) * np.sin(phi), np.sqrt(1 - u)], 1)
    ao = np.ones(len(idx))
    for q, i in enumerate(idx):
        nn = Vector(nor[i])
        if nn.length < 1e-6:
            continue
        nn.normalize()
        t = nn.orthogonal().normalized()
        b = nn.cross(t)
        giro = rng.random() * 6.283
        cg, sg = math.cos(giro), math.sin(giro)
        o = Vector(pos[i]) + nn * 0.003
        soma = 0.0
        for bx, by, bz in base:
            d = t * (bx * cg - by * sg) + b * (bx * sg + by * cg) + nn * bz
            hit = bvh.ray_cast(o, d, alcance)
            if hit[0] is not None:
                soma += (1 - hit[3] / alcance) ** 0.7
            elif chao and d.z < 0 and o.z / -d.z < alcance:
                soma += (1 - o.z / -d.z / alcance) * 0.8
        ao[q] = 1 - soma / raios
    return ao[inv.reshape(-1)]


class Pacote:
    """Reúne peças em nós nomeados e grava um GLB quantizado."""

    def __init__(self):
        self.nos = []

    def no(self, nome, obs, pivo=(0, 0, 0), cor_fn=None):
        p, n, a = [], [], []
        for ob in obs:
            x, y, z = extrair(ob)
            if cor_fn and ob.name in cor_fn:
                x, y, z = cor_fn[ob.name](x, y, z)
            p.append(x)
            n.append(y)
            a.append(z)
        self.nos.append(dict(nome=nome, pivo=np.array(pivo, float), pos=np.concatenate(p),
                             nor=np.concatenate(n), at=np.concatenate(a)))
        return self

    def assar(self, grupos=None, raios=48, alcance=0.9, chao=True):
        """Oclusão por grupo de nós que ficam juntos em cena."""
        for grupo in grupos or [[no['nome'] for no in self.nos]]:
            nos = [no for no in self.nos if no['nome'] in grupo]
            todos = np.concatenate([no['pos'] for no in nos])
            bvh = BVHTree.FromPolygons(todos.tolist(), [(i, i + 1, i + 2) for i in range(0, len(todos), 3)])
            for no in nos:
                no['ao'] = oclusao(no['pos'], no['nor'], bvh, raios, alcance, chao)
        return self

    def gravar(self, caminho):
        blob = bytearray()
        g = dict(asset=dict(version='2.0', generator='Neon Rider'), extensionsUsed=['KHR_mesh_quantization'],
                 extensionsRequired=['KHR_mesh_quantization'], scene=0, scenes=[dict(nodes=[])],
                 nodes=[], meshes=[], accessors=[], bufferViews=[], buffers=[])

        def vista(dados, alvo, passo=None):
            while len(blob) % 4:
                blob.append(0)
            v = dict(buffer=0, byteOffset=len(blob), byteLength=len(dados), target=alvo)
            if passo:
                v['byteStride'] = passo
            blob.extend(dados)
            g['bufferViews'].append(v)
            return len(g['bufferViews']) - 1

        total = 0
        for no in self.nos:
            pos = no['pos'] - no['pivo']
            pos = np.stack([pos[:, 0], pos[:, 2], -pos[:, 1]], 1)
            nor = np.stack([no['nor'][:, 0], no['nor'][:, 2], -no['nor'][:, 1]], 1)
            nor /= np.maximum(np.linalg.norm(nor, axis=1, keepdims=True), 1e-9)
            meio = (pos.max(0) + pos.min(0)) / 2
            esc = float(np.abs(pos - meio).max()) or 1.0
            qp = np.round((pos - meio) / esc * 32767).astype(np.int16)
            qn = np.round(nor * 127).astype(np.int8)
            at = no['at']
            srgb = np.where(at[:, :3] <= 0.0031308, at[:, :3] * 12.92, 1.055 * np.maximum(at[:, :3], 1e-9) ** (1 / 2.4) - 0.055)
            ao = no.get('ao', np.ones(len(pos)))
            qc = np.round(np.clip(np.concatenate([srgb, ao[:, None]], 1), 0, 1) * 255).astype(np.uint8)
            qm = np.round(np.clip(at[:, 3:5], 0, 1) * 255).astype(np.uint8)
            qk = np.stack([at[:, 5], at[:, 6] * 255], 1).astype(np.uint8)
            reg = np.zeros(len(pos), dtype=[('p', '<i2', 4), ('n', 'i1', 4), ('c', 'u1', 4), ('m', 'u1', 2), ('k', 'u1', 2)])
            reg['p'][:, :3] = qp
            reg['n'][:, :3] = qn
            reg['c'], reg['m'], reg['k'] = qc, qm, qk
            un, inv = np.unique(reg, return_inverse=True)
            ind = inv.reshape(-1)
            t = ind.reshape(-1, 3)
            t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
            # Reordena os vértices pela ordem de uso: melhora o cache e a compressão.
            _, prim = np.unique(t.reshape(-1), return_index=True)
            ordem = t.reshape(-1)[np.sort(prim)]
            mapa = np.zeros(len(un), int)
            mapa[ordem] = np.arange(len(ordem))
            un, t = un[ordem], mapa[t]
            bv = vista(un.tobytes(), 34962, 20)
            largo = len(un) > 65535
            bi = vista(t.astype(np.uint32 if largo else np.uint16).tobytes(), 34963)
            a0 = len(g['accessors'])
            comum = dict(bufferView=bv, count=len(un))
            g['accessors'] += [
                dict(comum, byteOffset=0, componentType=5122, normalized=True, type='VEC3',
                     min=[float(v) for v in np.maximum(un['p'][:, :3].min(0) / 32767, -1)],
                     max=[float(v) for v in un['p'][:, :3].max(0) / 32767]),
                dict(comum, byteOffset=8, componentType=5120, normalized=True, type='VEC3'),
                dict(comum, byteOffset=12, componentType=5121, normalized=True, type='VEC4'),
                dict(comum, byteOffset=16, componentType=5121, normalized=True, type='VEC2'),
                dict(comum, byteOffset=18, componentType=5121, normalized=True, type='VEC2'),
                dict(bufferView=bi, count=int(t.size), componentType=5125 if largo else 5123, type='SCALAR')]
            g['meshes'].append(dict(name=no['nome'], primitives=[dict(
                attributes=dict(POSITION=a0, NORMAL=a0 + 1, COLOR_0=a0 + 2, TEXCOORD_0=a0 + 3, TEXCOORD_1=a0 + 4),
                indices=a0 + 5)]))
            pv = no['pivo']
            pai = len(g['nodes'])
            g['nodes'].append(dict(name=no['nome'], translation=[float(pv[0]), float(pv[2]), float(-pv[1])], children=[pai + 1]))
            g['nodes'].append(dict(name=no['nome'] + '_malha', mesh=len(g['meshes']) - 1,
                                   translation=[float(v) for v in meio], scale=[esc] * 3))
            g['scenes'][0]['nodes'].append(pai)
            total += len(t)
            print(f"  {no['nome']}: {len(un)} vértices, {len(t)} triângulos")
        while len(blob) % 4:
            blob.append(0)
        g['buffers'].append(dict(byteLength=len(blob)))
        js = json.dumps(g, separators=(',', ':'), ensure_ascii=False).encode()
        js += b' ' * (-len(js) % 4)
        with open(caminho, 'wb') as f:
            f.write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(blob)))
            f.write(struct.pack('<I4s', len(js), b'JSON') + js)
            f.write(struct.pack('<I4s', len(blob), b'BIN\0') + bytes(blob))
        print(f'{caminho}: {total} triângulos, {(28 + len(js) + len(blob)) / 1024:.0f} KiB')


def pintar(ob, dados):
    """Troca a malha pela versão colorida, só para a prévia no Cycles."""
    pos, nor, at = dados
    me = bpy.data.meshes.new(ob.name)
    me.from_pydata(pos.tolist(), [], [(i, i + 1, i + 2) for i in range(0, len(pos), 3)])
    me.shade_smooth()
    me.normals_split_custom_set([tuple(n) for n in nor])
    lay = me.color_attributes.new('c', 'FLOAT_COLOR', 'CORNER')
    lay.data.foreach_set('color', np.concatenate([at[:, :3], np.ones((len(at), 1))], 1).reshape(-1))
    m = bpy.data.materials.new('pintado')
    m.use_nodes = True
    va = m.node_tree.nodes.new('ShaderNodeVertexColor')
    va.layer_name = 'c'
    m.node_tree.links.new(va.outputs[0], m.node_tree.nodes['Principled BSDF'].inputs['Base Color'])
    me.materials.append(m)
    ob.data = me
    del MATS[ob.name]


def previa(caminho, camera, alvo, tam=(960, 720), amostras=24, lente=50, forca=1.0):
    """Render de conferência no Cycles com os acabamentos do jogo."""
    cena = bpy.context.scene
    cena.render.engine = 'CYCLES'
    cena.cycles.samples = amostras
    cena.cycles.use_denoising = True
    cena.render.resolution_x, cena.render.resolution_y = tam
    cache = {}
    for ob in bpy.context.scene.objects:
        if ob.name not in MATS or ob.hide_render:
            continue
        m = MATS[ob.name]
        if id(m) not in cache:
            b = bpy.data.materials.new('m')
            b.use_nodes = True
            s = b.node_tree.nodes['Principled BSDF']
            s.inputs['Base Color'].default_value = (*m.cor, 1)
            s.inputs['Roughness'].default_value = m.rug
            s.inputs['Metallic'].default_value = m.metal
            if m.luz:
                s.inputs['Emission Color'].default_value = (*m.cor, 1)
                s.inputs['Emission Strength'].default_value = 4
            cache[id(m)] = b
        ob.data.materials.clear()
        ob.data.materials.append(cache[id(m)])
    if 'chao' not in bpy.data.objects:
        me = bpy.data.meshes.new('chao')
        me.from_pydata([(-40, -40, 0), (40, -40, 0), (40, 40, 0), (-40, 40, 0)], [], [(0, 1, 2, 3)])
        chao = bpy.data.objects.new('chao', me)
        cena.collection.objects.link(chao)
        b = bpy.data.materials.new('chao')
        b.use_nodes = True
        b.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.06, 0.06, 0.07, 1)
        b.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.4
        me.materials.append(b)
        w = bpy.data.worlds.new('w')
        w.use_nodes = True
        w.node_tree.nodes['Background'].inputs[0].default_value = (0.35, 0.4, 0.5, 1)
        w.node_tree.nodes['Background'].inputs[1].default_value = 0.35 * forca
        cena.world = w
        for loc, e, t, cor in [((3, -4, 5), 420, 2.5, (1, .9, .8)), ((-4, 1, 4), 260, 2, (.6, .8, 1)), ((0, 5, 3), 200, 3, (1, .7, .9))]:
            l = bpy.data.lights.new('l', 'AREA')
            l.energy, l.size, l.color = e * forca, t, cor
            o = bpy.data.objects.new('l', l)
            o.location = loc
            o.rotation_euler = (Vector((0, 0, .6)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
            cena.collection.objects.link(o)
    cam = bpy.data.objects.get('cam') or bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    if cam.name not in cena.collection.objects:
        cena.collection.objects.link(cam)
    cam.data.lens = lente
    cam.location = camera
    cam.rotation_euler = (Vector(alvo) - Vector(camera)).to_track_quat('-Z', 'Y').to_euler()
    cena.camera = cam
    cena.render.filepath = caminho
    bpy.ops.render.render(write_still=True)
