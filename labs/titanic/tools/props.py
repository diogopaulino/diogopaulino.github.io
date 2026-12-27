"""Modelos CC0 do Poly Haven: baixa, decima e grava texturas em ../assets/tex/ph_*.webp.
uso: python props.py <cache> [nomes]   (gera <cache>/<nome>.npz, lido por room.py via TITANIC_CACHE)"""
import json, os, sys, urllib.request
import numpy as np

LIST = {  # nome: (triângulos, lado da textura)
    'GreenChair_01': (5000, 512), 'ArmChair_01': (5000, 512), 'Sofa_01': (6000, 512), 'sofa_02': (6000, 512), 'Chandelier_02': (9000, 256), 'Chandelier_03': (9000, 256),
    'mantel_clock_01': (3500, 512), 'ornate_mirror_01': (5000, 512), 'fancy_picture_frame_01': (3500, 512), 'potted_plant_02': (7000, 512), 'tea_set_01': (5000, 512),
    'round_wooden_table_01': (2500, 512), 'book_encyclopedia_set_01': (1800, 512), 'vintage_suitcase': (3500, 512), 'WoodenChair_01': (3000, 512), 'side_table_01': (2500, 512), 'ClassicNightstand_01': (2500, 512), 'wooden_lantern_01': (3000, 256)}
UA = {'User-Agent': 'lab-asset-fetch/1.0'}


def get(url, path):
    if not os.path.exists(path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        d = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=50).read()
        open(path, 'wb').write(d)


def fetch(cache, n):
    m = json.loads(urllib.request.urlopen(urllib.request.Request(f'https://api.polyhaven.com/files/{n}', headers=UA), timeout=30).read())
    g = m['gltf']['1k']['gltf']
    get(g['url'], f'{cache}/{n}/{n}.gltf')
    for k, v in g['include'].items():
        if '..' in k or k.startswith('/'):
            continue
        get(v['url'], f'{cache}/{n}/{k}')


def convert(cache, n):
    import bpy
    from PIL import Image
    tris, size = LIST[n]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=f'{cache}/{n}/{n}.gltf')
    ob = [o for o in bpy.data.objects if o.type == 'MESH']
    tot = 0
    for o in ob:
        o.data.calc_loop_triangles(); tot += len(o.data.loop_triangles)
    out, mats = {}, []
    dg = None
    for o in ob:
        if tot > tris:
            d = o.modifiers.new('d', 'DECIMATE'); d.ratio = tris / tot
    dg = bpy.context.evaluated_depsgraph_get()
    G = {}
    for o in ob:
        e = o.evaluated_get(dg); me = e.to_mesh(); me.calc_loop_triangles()
        uv = me.uv_layers[0].data
        M = np.array(o.matrix_world)
        v = np.array([p.co[:] for p in me.vertices]) @ M[:3, :3].T + M[:3, 3]
        v = np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1)
        for t in me.loop_triangles:
            m = o.material_slots[t.material_index].material.name
            g = G.setdefault(m, dict(v=[], f=[], uv=[], off={}, n=0))
            if o.name not in g['off']:
                g['off'][o.name] = g['n']; g['v'].append(v); g['n'] += len(v)
            g['f'].append([g['off'][o.name] + i for i in t.vertices]); g['uv'].append([uv[l].uv[:] for l in t.loops])
    names = []
    for i, (m, g) in enumerate(G.items()):
        k = f'ph_{n}' + (f'_{i}' if i else '')
        names.append(k)
        out[k + ':v'] = np.concatenate(g['v']); out[k + ':f'] = np.array(g['f']); out[k + ':uv'] = np.array(g['uv'])
        nt = bpy.data.materials[m].node_tree
        ims = {}
        for nd in nt.nodes:
            if nd.type == 'TEX_IMAGE' and nd.image:
                ims[os.path.basename(nd.image.filepath or nd.image.name)] = bpy.path.abspath(nd.image.filepath)
        T = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../assets/tex/')
        for f, p in ims.items():
            for key, suf in (('_diff', 'd'), ('_nor_gl', 'n'), ('_arm', 'r')):
                if key in f:
                    im = Image.open(p)
                    has = suf == 'd' and im.mode == 'RGBA' and im.getextrema()[3][0] < 200
                    im = im.convert('RGBA' if has else 'RGB').resize((size, size), Image.LANCZOS)
                    im.save(T + f'{k}_{suf}.webp', quality=80, method=6)
        print(k, sorted(ims))
    allv = np.concatenate([out[k + ':v'] for k in names])
    print(n, tot, 'min', allv.min(0).round(2), 'max', allv.max(0).round(2))
    np.savez(f'{cache}/{n}.npz', **out)


if __name__ == '__main__':
    cache = sys.argv[1]
    for n in (sys.argv[2].split(',') if len(sys.argv) > 2 else LIST):
        try:
            fetch(cache, n); convert(cache, n)
        except Exception as e:
            print('FALHA', n, repr(e)[:200])
