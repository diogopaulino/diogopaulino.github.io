"""Transforma uma peça montada em GLB leve: decima, abre UV única e grava cor, normal e AO/rugosidade/metal.
Uso: assar.py nome[:faces[:tamanho]] ...   lê prep/<nome>.blend, escreve out/<nome>.glb"""
import bpy, bmesh, sys, os, json, struct, io, time
import numpy as np
from PIL import Image
from corpo import pts, ilhas, corta, ss

ALFA = ('gorget1', 'waistclothInner', 'Beard_Shader', 'Head_Hair_blinn1', 'Helmet_fur', 'Coat_Fur', 'Hair', 'Head')
FACES = dict(robo_corpo=60000, robo_cab=24000, espartano_corpo=48000, samurai_corpo=42000, cosmo_corpo=42000, polar_corpo=60000)


# o que a cor escolhida pinta em cada peça: material -> regra
MASCARA = dict(
    mago_corpo={'Santa_ClausSanta_Claus': 'azul'}, mago_cab={'lambert1': 'tudo'},
    pirata_corpo={'M_Coat_2k': 'azul'}, pirata_cab={'M_WeaponsDetails_2k': 'escuro'},
    ninja_corpo={'Material': 'ninja'}, ninja_cab={'Balaclava_material': 'tudo', 'malha': 'tudo', 'Mask': 'tudo'},
    cosmo_corpo={'Mat_2': 'tudo', 'material': 'tudo'}, cosmo_cab={'Primary': 'tudo'},
    cavaleiro_corpo={k: 'tudo' for k in ('BreastplateLower', 'BreastplateUpper', 'couter', 'greave1', 'pauldron', 'poleyn', 'sabaton', 'underPauldron', 'vambrace', 'waistclothOuter', 'gauntlet')},
    cavaleiro_cab={'helmet2': 'tudo'},
    samurai_corpo={'blinn4': 'vermelho'}, samurai_cab={'NewMat01': 'vermelho'},
    viking_corpo={'Torso': 'viking', 'material': 'viking'},
    cowboy_corpo={'Material': 'cowboy'}, cowboy_cab={'Material': 'chapeu'},
    robo_corpo={'Body_Mat': 'tudo'}, robo_cab={'Body_Mat': 'tudo'},
    espartano_corpo={'Cape': 'vermelho', 'Skirt': 'vermelho'},
    medico_corpo={k: 'tudo' for k in ('gola', 'capa', 'roupa', 'bracos')}, medico_cab={'chapeu1': 'tudo'},
    polar_corpo={'Coat': 'tudo'},
    colete_corpo={'Scene_-_Root': 'roupa'},
)


def base(m):
    return m.name.split('.')[0]


def tris(o):
    return sum(len(p.vertices) - 2 for p in o.data.polygons)


def bsdf(m):
    return next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')


def solda(o):
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=2e-5)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-6)
    bm.to_mesh(o.data)
    bm.free()


def ativa(*obs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[-1]


def junta(obs, nome):
    ativa(*obs)
    if len(obs) > 1:
        bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = nome
    return o


def suaviza(o, graus=48):
    ativa(o)
    if o.data.has_custom_normals:
        bpy.ops.mesh.customdata_custom_splitnormals_clear()
    bpy.ops.object.shade_smooth_by_angle(angle=np.radians(graus))


def traje(m):
    """Traje espacial: a fonte vem sem textura. Lona branca suja, faixas vermelhas, botas e mochila cinza."""
    nt = m.node_tree
    b = bsdf(m)
    N = nt.nodes.new
    L = nt.links.new
    geo = N('ShaderNodeNewGeometry')
    sep = N('ShaderNodeSeparateXYZ')
    L(geo.outputs['Position'], sep.inputs[0])

    def math(op, a, b2=0., c=0.):
        n = N('ShaderNodeMath')
        n.operation = op
        for i, v in enumerate((a, b2, c)):
            if isinstance(v, (int, float)):
                n.inputs[i].default_value = v
            else:
                L(v, n.inputs[i])
        return n.outputs[0]

    def noise(s, d=6, r=.6):
        n = N('ShaderNodeTexNoise')
        n.inputs['Scale'].default_value = s
        n.inputs['Detail'].default_value = d
        n.inputs['Roughness'].default_value = r
        L(geo.outputs['Position'], n.inputs['Vector'])
        return n.outputs['Fac'] if 'Fac' in n.outputs else n.outputs[0]

    def mix(f, a, c):
        n = N('ShaderNodeMix')
        n.data_type = 'RGBA'
        for i, v in ((0, f), (6, a), (7, c)):
            if isinstance(v, tuple):
                n.inputs[i].default_value = (*v, 1)
            else:
                L(v, n.inputs[i])
        return n.outputs[2]

    def rampa(x, a, c):
        n = N('ShaderNodeMapRange')
        n.interpolation_type = 'SMOOTHSTEP'
        L(x, n.inputs[0])
        n.inputs[1].default_value = a
        n.inputs[2].default_value = c
        return n.outputs[0]

    z = sep.outputs[2]
    dobra = math('MULTIPLY', math('SUBTRACT', noise(60, 3), .5), .006)
    zz = math('ADD', z, dobra)
    faixa = lambda c, h: math('LESS_THAN', math('ABSOLUTE', math('SUBTRACT', zz, c)), h)
    cor = mix(noise(7), (.47, .455, .425), (.62, .61, .58))
    bota = math('LESS_THAN', zz, .175)
    sola = math('LESS_THAN', zz, .035)
    cor = mix(bota, cor, (.30, .30, .31))
    cor = mix(sola, cor, (.035, .035, .038))
    perna = math('MULTIPLY', faixa(.93, .014), 1)
    cor = mix(perna, cor, (.30, .035, .028))
    cor = mix(faixa(.895, .006), cor, (.30, .035, .028))
    # sujeira: sobe das botas e se junta nas dobras
    po = math('MULTIPLY', math('SUBTRACT', 1., rampa(z, .05, .75)), rampa(noise(14, 8, .7), .40, .68))
    cor = mix(math('MULTIPLY', po, .75), cor, (.25, .215, .18))
    ao = N('ShaderNodeAmbientOcclusion')
    ao.inputs['Distance'].default_value = .035
    ao.samples = 8
    cava = math('MULTIPLY', math('SUBTRACT', 1., rampa(ao.outputs['AO'], .35, .95)), .7)
    cor = mix(cava, cor, (.16, .15, .14))
    risco = rampa(noise(38, 10, .75), .60, .70)
    cor = mix(math('MULTIPLY', risco, .28), cor, (.33, .31, .28))
    L(cor, b.inputs['Base Color'])
    L(math('ADD', math('MULTIPLY', noise(25), .3), .6), b.inputs['Roughness'])
    b.inputs['Metallic'].default_value = 0
    bump = N('ShaderNodeBump')
    bump.inputs['Strength'].default_value = .5
    bump.inputs['Distance'].default_value = .0012
    L(noise(420, 2), bump.inputs['Height'])
    L(bump.outputs[0], b.inputs['Normal'])


def alvo(o, img):
    for m in o.data.materials:
        nt = m.node_tree
        n = nt.nodes.get('ALVO') or nt.nodes.new('ShaderNodeTexImage')
        n.name = 'ALVO'
        n.image = img
        nt.nodes.active = n


def emite(o, canal):
    """Liga o canal do Principled a uma emissão para gravar sem luz."""
    for m in o.data.materials:
        nt = m.node_tree
        out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL' and n.is_active_output)
        b = bsdf(m)
        if canal is None:
            nt.links.new(b.outputs[0], out.inputs[0])
            continue
        e = nt.nodes.get('EMITE') or nt.nodes.new('ShaderNodeEmission')
        e.name = 'EMITE'
        for l in list(e.inputs[0].links):
            nt.links.remove(l)
        if canal == 'AO':
            a = nt.nodes.new('ShaderNodeAmbientOcclusion')
            a.samples = 32
            a.inputs['Distance'].default_value = .16
            nt.links.new(a.outputs['AO'], e.inputs[0])
        else:
            s = b.inputs[canal]
            if s.is_linked:
                nt.links.new(s.links[0].from_socket, e.inputs[0])
            else:
                v = s.default_value
                e.inputs[0].default_value = tuple(v) if canal == 'Base Color' else (v, v, v, 1)
        nt.links.new(e.outputs[0], out.inputs[0])


def grava(o, tipo, tam, alto=None, cor=False):
    img = bpy.data.images.new('t', tam, tam, float_buffer=not cor)
    img.colorspace_settings.name = 'sRGB' if cor else 'Non-Color'
    alvo(o, img)
    bk = bpy.context.scene.render.bake
    bk.margin = 10
    bk.margin_type = 'EXTEND'
    kw = {}
    if alto:
        ativa(alto, o)
        kw = dict(use_selected_to_active=True, cage_extrusion=.0025, max_ray_distance=.006)
    else:
        ativa(o)
    bpy.ops.object.bake(type=tipo, **kw)
    a = np.array(img.pixels[:], np.float32).reshape(tam, tam, 4)[::-1, :, :3]
    bpy.data.images.remove(img)
    return (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)


def liga(o, faz):
    """Troca a saída de cada material por uma emissão montada por faz(material, nó de emissão)."""
    for m in o.data.materials:
        nt = m.node_tree
        out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL' and n.is_active_output)
        e = nt.nodes.get('EMITE') or nt.nodes.new('ShaderNodeEmission')
        e.name = 'EMITE'
        for l in list(e.inputs[0].links):
            nt.links.remove(l)
        faz(m, e)
        nt.links.new(e.outputs[0], out.inputs[0])


def mascara(o, nome, cor):
    regras = MASCARA.get(nome)
    if not regras:
        return None
    tam = 1024
    tipos = sorted(set(regras.values()))

    def id_(m, e):
        r = regras.get(base(m))
        v = (tipos.index(r) + 1) / 10 if r else 0
        e.inputs[0].default_value = (v, v, v, 1)

    def pos(m, e):
        g = m.node_tree.nodes.new('ShaderNodeNewGeometry')
        v = m.node_tree.nodes.new('ShaderNodeVectorMath')
        v.operation = 'MULTIPLY_ADD'
        v.inputs[1].default_value = (.4, .4, .4)
        v.inputs[2].default_value = (.5, .5, .1)
        m.node_tree.links.new(g.outputs['Position'], v.inputs[0])
        m.node_tree.links.new(v.outputs[0], e.inputs[0])
    liga(o, id_)
    i = np.round(grava(o, 'EMIT', tam)[..., 0] / 25.5).astype(int)
    liga(o, pos)
    p = (grava(o, 'EMIT', tam).astype(np.float32) / 255 - (.5, .5, .1)) / .4
    c = np.array(Image.fromarray(cor).resize((tam, tam), Image.LANCZOS))
    h = np.array(Image.fromarray(c).convert('HSV')).astype(np.float32) / 255
    H, S, V_ = h[..., 0], h[..., 1], h[..., 2]
    longe = lambda a: np.abs((H - a + .5) % 1 - .5)
    x, y, z = p[..., 0], p[..., 1], p[..., 2]
    R = dict(
        tudo=lambda: np.ones_like(H),
        vermelho=lambda: (1 - ss(.045, .085, longe(.0))) * ss(.28, .5, S),
        azul=lambda: (1 - ss(.10, .16, longe(.62))) * ss(.18, .34, S),
        ninja=lambda: (1 - (1 - ss(.03, .06, longe(.0))) * ss(.45, .65, S)) * (1 - ss(.205, .215, x) * (1 - ss(.92, .94, z))),
        escuro=lambda: 1 - ss(.30, .5, V_),
        viking=lambda: ss(.12, .25, S) * ss(.17, .19, z) * (1 - ss(.27, .29, np.abs(x)) * (1 - ss(1.06, 1.08, z))),
        chapeu=lambda: ss(.17, .185, z + .10 * (y + .02)),
        cowboy=lambda: ss(.985, 1.0, z) * (1 - ss(.36, .37, np.abs(x))) * ss(1.13, 1.15, np.where(np.abs(x) > .235, z, 2)) * ss(-.17, -.15, np.where(x < -.2, y, 1)),
        roupa=lambda: ss(.285, .30, z) * np.where(z < .47, ss(.0, .05, H - .13), 1) * (1 - ss(1.60, 1.61, z)),
    )
    m = np.zeros_like(H)
    for k, t in enumerate(tipos):
        m = np.where(i == k + 1, R[t](), m)
    lin = np.where(c / 255 <= .04045, c / 255 / 12.92, ((c / 255 + .055) / 1.055) ** 2.4) @ (.2126, .7152, .0722)
    media = float(np.average(lin, weights=m + 1e-6))
    f = io.BytesIO()
    Image.fromarray((np.clip(m, 0, 1) * 255).astype(np.uint8)).save(f, 'WEBP', quality=80, method=6)
    Image.fromarray((np.clip(m, 0, 1) * 255).astype(np.uint8)).save(f'tex/{nome}-masc.png')
    print('mascara', nome, 'cobre', round(float((m > .5).mean()), 3), 'media', round(media, 3), flush=True)
    return ('image/webp', f.getvalue()), max(media, .004)


def injeta(glb, imgs, media=None):
    """Põe as texturas no material 'solido' do GLB."""
    d = open(glb, 'rb').read()
    n = struct.unpack('<I', d[12:16])[0]
    j = json.loads(d[20:20 + n])
    b = bytearray(d[20 + n + 8:])
    j.setdefault('textures', [])
    j.setdefault('images', [])
    ids = {}
    for k, (mime, dado) in imgs.items():
        while len(b) % 4:
            b.append(0)
        j['bufferViews'].append(dict(buffer=0, byteOffset=len(b), byteLength=len(dado)))
        b += dado
        j['images'].append(dict(mimeType=mime, bufferView=len(j['bufferViews']) - 1, name=k))
        t = dict(source=len(j['images']) - 1)
        if mime == 'image/webp':
            t = dict(extensions=dict(EXT_texture_webp=t))
            j['extensionsUsed'] = sorted(set(j.get('extensionsUsed', []) + ['EXT_texture_webp']))
        j['textures'].append(t)
        ids[k] = dict(index=len(j['textures']) - 1)
    for m in j['materials']:
        if m['name'] == 'solido':
            m.pop('doubleSided', None)
            m['doubleSided'] = True
            m['pbrMetallicRoughness'] = dict(baseColorTexture=ids['cor'], metallicRoughnessTexture=ids['orm'])
            m['normalTexture'] = ids['nor']
            m['occlusionTexture'] = ids['orm']
            if media:   # o visualizador lê daqui a máscara de tinta e a luminância média do tecido
                m['emissiveTexture'] = ids['masc']
                m['emissiveFactor'] = [round(media, 4), 0, 0]
    while len(b) % 4:
        b.append(0)
    j['buffers'] = [dict(byteLength=len(b))]
    js = json.dumps(j, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    open(glb, 'wb').write(struct.pack('<4sII', b'glTF', 2, 20 + len(js) + 8 + len(b)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(b), b'BIN\0') + bytes(b))


def quantiza(glb):
    """KHR_mesh_quantization: posição em int16, normal em int8, UV em uint16. Metade do peso, sem decodificador."""
    d = open(glb, 'rb').read()
    n = struct.unpack('<I', d[12:16])[0]
    j = json.loads(d[20:20 + n])
    b = d[20 + n + 8:]
    tipos = {5126: np.float32, 5123: np.uint16, 5125: np.uint32, 5121: np.uint8}
    dim = dict(SCALAR=1, VEC2=2, VEC3=3, VEC4=4)

    def le(i):
        a = j['accessors'][i]
        v = j['bufferViews'][a['bufferView']]
        o = v.get('byteOffset', 0) + a.get('byteOffset', 0)
        return np.frombuffer(b, tipos[a['componentType']], a['count'] * dim[a['type']], o).reshape(a['count'], -1)
    novo, vistas, acess = bytearray(), [], []

    def poe(dado, alvo=None, passo=None):
        while len(novo) % 4:
            novo.append(0)
        v = dict(buffer=0, byteOffset=len(novo), byteLength=len(dado))
        if alvo:
            v['target'] = alvo
        if passo:
            v['byteStride'] = passo
        novo.extend(dado)
        vistas.append(v)
        return len(vistas) - 1
    donos = {}
    for no in j['nodes']:
        if 'mesh' in no:
            donos.setdefault(no['mesh'], []).append(no)
    for im, me in enumerate(j['meshes']):
        P = [le(p['attributes']['POSITION']) for p in me['primitives']]
        lo = np.min([p.min(0) for p in P], 0)
        hi = np.max([p.max(0) for p in P], 0)
        c, r = (lo + hi) / 2, float((hi - lo).max() / 2)
        for no in donos[im]:
            assert not any(k in no for k in ('matrix', 'rotation', 'scale', 'translation')), no
            no['translation'] = [float(x) for x in c]
            no['scale'] = [r] * 3
        for p, pos in zip(me['primitives'], P):
            q = np.zeros((len(pos), 4), np.int16)
            q[:, :3] = np.round((pos - c) / r * 32767)
            at = dict(POSITION=len(acess))
            acess.append(dict(bufferView=poe(q.tobytes(), 34962, 8), componentType=5122, normalized=True, count=len(q), type='VEC3', min=[int(x) for x in q[:, :3].min(0)], max=[int(x) for x in q[:, :3].max(0)]))
            nn = np.zeros((len(pos), 4), np.int8)
            nn[:, :3] = np.round(le(p['attributes']['NORMAL']) * 127)
            at['NORMAL'] = len(acess)
            acess.append(dict(bufferView=poe(nn.tobytes(), 34962, 4), componentType=5120, normalized=True, count=len(q), type='VEC3'))
            if 'TEXCOORD_0' in p['attributes']:
                uv = le(p['attributes']['TEXCOORD_0'])
                at['TEXCOORD_0'] = len(acess)
                if uv.min() >= 0 and uv.max() <= 1:
                    acess.append(dict(bufferView=poe(np.round(uv * 65535).astype(np.uint16).tobytes(), 34962, 4), componentType=5123, normalized=True, count=len(q), type='VEC2'))
                else:
                    acess.append(dict(bufferView=poe(uv.tobytes(), 34962, 8), componentType=5126, count=len(q), type='VEC2'))
            ix = le(p['indices']).ravel()
            t = np.uint16 if len(pos) < 65535 else np.uint32
            p['indices'] = len(acess)
            acess.append(dict(bufferView=poe(ix.astype(t).tobytes(), 34963), componentType=5123 if t is np.uint16 else 5125, count=len(ix), type='SCALAR'))
            p['attributes'] = at
    for im in j.get('images', []):
        v = j['bufferViews'][im['bufferView']]
        im['bufferView'] = poe(b[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']])
    while len(novo) % 4:
        novo.append(0)
    j.update(bufferViews=vistas, accessors=acess, buffers=[dict(byteLength=len(novo))])
    for k in ('extensionsUsed', 'extensionsRequired'):
        j[k] = sorted(set(j.get(k, []) + ['KHR_mesh_quantization']))
    js = json.dumps(j, separators=(',', ':')).encode()
    js += b' ' * (-len(js) % 4)
    open(glb, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(novo)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(novo), b'BIN\0') + bytes(novo))


def comprime(a, tipo, q, tam=None):
    im = Image.fromarray(a)
    if tam and tam != im.width:
        im = im.resize((tam, tam), Image.LANCZOS)
    f = io.BytesIO()
    if tipo == 'webp':
        im.save(f, 'WEBP', quality=q, method=6)
    else:
        im.save(f, 'JPEG', quality=q, subsampling=0, optimize=True)
    return f'image/{tipo}', f.getvalue()


def exporta(obs, destino, imgs, media=None):
    ativa(*obs)
    bpy.ops.export_scene.gltf(filepath=os.path.abspath(destino), export_format='GLB', use_selection=True, export_apply=False, export_yup=True,
                              export_image_format='WEBP', export_image_quality=86, export_animations=False, export_skins=False, export_morph=False,
                              export_tangents=False)
    injeta(destino, imgs, media)
    quantiza(destino)


def processa(nome, faces, tam):
    t0 = time.time()
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = 1
    sc.cycles.use_denoising = False
    sc.render.threads_mode = 'FIXED'
    sc.render.threads = 2
    saida, solidos = [], []
    for o in [o for o in bpy.data.objects if o.type == 'MESH']:
        if not o.data.polygons:
            continue
        m = o.data.materials[0]
        b = base(m)
        if not o.data.uv_layers:
            o.data.uv_layers.new(name='UV0')
        if b == 'aiStandardHair1':
            l = ilhas(o)
            n = l.max() + 1
            fica = np.random.default_rng(3).random(n) < .30
            pv = np.array([p.vertices[0] for p in o.data.polygons])
            corta(o, lambda c: ~fica[l[pv]])
            fio = bpy.data.materials.new('fios')
            o.data.materials.clear()
            o.data.materials.append(fio)
            while o.data.uv_layers:
                o.data.uv_layers.remove(o.data.uv_layers[0])
            saida.append(o)
        elif b == 'high-poly':
            o.data.materials.clear()
            o.data.materials.append(bpy.data.materials.new('luz'))
            saida.append(o)
        elif b == 'cristal':
            saida.append(o)
        elif b in ALFA:
            p = bsdf(m)
            p.inputs['Emission Strength'].default_value = 0
            for l in list(p.inputs['Emission Color'].links):
                m.node_tree.links.remove(l)
            for l in p.inputs['Alpha'].links:   # fator de transparência do original: aqui o recorte é por teste
                if l.from_node.type == 'MATH':
                    for i in l.from_node.inputs[:2]:
                        if not i.is_linked:
                            i.default_value = 1
            lado = 2048 if b in ('Head', 'Hair') else 1024
            for n in m.node_tree.nodes:
                if n.type == 'TEX_IMAGE' and n.image and n.image.size[0] > lado:
                    n.image.scale(lado, lado)
            if not m.name.startswith('pelo_'):
                m.name = 'pelo_' + b
            saida.append(o)
        else:
            solidos.append(o)
    # fora do cálculo de AO e do raio de gravação
    total = sum(tris(o) for o in solidos)
    miudo = sum(tris(o) for o in solidos if tris(o) < 1200)
    razao = min(1, (faces - miudo) / max(1, total - miudo))
    if nome == 'cosmo_corpo':
        for m in {o.data.materials[0] for o in solidos}:
            if base(m) in ('Mat_2', 'material'):
                traje(m)
    alto = None
    if razao < .6:
        cp = []
        for o in solidos:
            c = bpy.data.objects.new('alto', o.data.copy())
            sc.collection.objects.link(c)
            cp.append(c)
        alto = junta(cp, 'alto')
    for o in solidos:
        solda(o)
        if razao < 1 and tris(o) >= 1200:
            ativa(o)
            md = o.modifiers.new('d', 'DECIMATE')
            md.ratio = razao
            bpy.ops.object.modifier_apply(modifier='d')
    o = junta(solidos, 'solido')
    suaviza(o)
    uv = o.data.uv_layers.new(name='UV1')
    o.data.uv_layers.active = uv
    o.data.uv_layers['UV0'].active_render = True
    ativa(o)
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=np.radians(66), island_margin=.0012, area_weight=.3, correct_aspect=False, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    o.data.uv_layers.active = o.data.uv_layers['UV1']
    o.data.uv_layers['UV0'].active_render = True
    if alto:
        alto.hide_render = True
    emite(o, 'Base Color')
    cor = grava(o, 'EMIT', tam, cor=True)
    emite(o, 'Roughness')
    ru = grava(o, 'EMIT', tam)[..., 0]
    emite(o, 'Metallic')
    me = grava(o, 'EMIT', tam)[..., 0]
    emite(o, 'AO')
    sc.cycles.samples = 2
    ao = grava(o, 'EMIT', tam // 2)[..., 0]
    ao = np.array(Image.fromarray(ao).resize((tam, tam), Image.BICUBIC))
    sc.cycles.samples = 1
    masc = mascara(o, nome, cor)
    emite(o, None)
    sc.cycles.samples = 4
    nor = grava(o, 'NORMAL', tam)
    if alto:
        alto.hide_render = False
        n2 = grava(o, 'NORMAL', tam, alto)
        ok = (n2.astype(int).sum(-1, keepdims=True) > 60) & (n2[..., 2:] > 90)
        nor = np.where(ok, n2, nor)
        bpy.data.objects.remove(alto)
    orm = np.stack([ao, ru, me], -1)
    for k, a in (('cor', cor), ('nor', nor), ('orm', orm)):
        Image.fromarray(a).save(f'tex/{nome}-{k}.png')
    o.data.uv_layers.remove(o.data.uv_layers['UV0'])
    m = bpy.data.materials.new('solido')
    o.data.materials.clear()
    o.data.materials.append(m)
    o.data.polygons.foreach_set('material_index', np.zeros(len(o.data.polygons), np.int32))
    imgs = dict(cor=comprime(cor, 'webp', 88), nor=comprime(nor, 'jpeg', 88), orm=comprime(orm, 'jpeg', 74, tam // 2))
    if masc:
        imgs['masc'] = masc[0]
    exporta(saida + [o], f'out/{nome}.glb', imgs, masc and masc[1])
    print('ok', nome, 'tris', total, '->', tris(o), 'razao', round(razao, 3), 'KB', os.path.getsize(f'out/{nome}.glb') // 1024, {k: len(v[1]) // 1024 for k, v in imgs.items()}, round(time.time() - t0), 's', flush=True)


if __name__ == '__main__':
    for a in sys.argv[1:]:
        n, *r = a.split(':')
        bpy.ops.wm.open_mainfile(filepath=os.path.abspath(f'prep/{n}.blend'))
        faces = int(r[0]) if r else FACES.get(n, 42000 if n.endswith('_corpo') else 24000)
        processa(n, faces, int(r[1]) if len(r) > 1 else 2048)
