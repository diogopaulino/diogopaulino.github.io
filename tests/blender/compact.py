"""blender -b -t 2 -P tests/blender/compact.py (Blender 4.3).
Gera somente geometria. Mantém a hierarquia, os materiais e as imagens originais.
"""
import json
from pathlib import Path
import bpy
import numpy as np

ROOT = Path(__file__).resolve().parents[2] / 'labs/shared/assets/models'
TYPES = {5126: '<f4', 5125: '<u4', 5123: '<u2'}
WIDTH = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}


def simplify(points, faces, uv, normals, ratio):
    mesh = bpy.data.meshes.new('surface')
    mesh.from_pydata(points.tolist(), [], faces.tolist())
    mesh.update()
    mesh.polygons.foreach_set('use_smooth', np.ones(len(faces), dtype=bool))
    mesh.normals_split_custom_set_from_vertices(normals.tolist())
    layer = mesh.uv_layers.new()
    layer.data.foreach_set('uv', uv[faces.ravel()].ravel().copy())
    obj = bpy.data.objects.new('source', mesh)
    bpy.context.collection.objects.link(obj)
    # As ilhas UV já vêm separadas no glTF.
    mod = obj.modifiers.new('Detalhe à distância', 'DECIMATE')
    mod.ratio = ratio
    mod.use_collapse_triangulate = True
    tmp = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
    data = tmp.to_mesh()
    assert len(data.loops) == len(data.polygons) * 3
    indices = np.empty(len(data.loops), np.int32)
    data.loops.foreach_get('vertex_index', indices)
    xyz = np.empty((len(data.vertices), 3), np.float32)
    data.vertices.foreach_get('co', xyz.ravel())
    normals = np.empty((len(indices), 3), np.float32)
    data.corner_normals.foreach_get('vector', normals.ravel())
    uvs = np.empty((len(indices), 2), np.float32)
    data.uv_layers.active.data.foreach_get('uv', uvs.ravel())
    # Colapsos em triângulos quase planos podem anular a normal de um
    # canto. Recupere a direção das faces vizinhas só nesses vértices.
    invalid = np.abs(np.linalg.norm(normals, axis=1) - 1) > .001
    if invalid.any():
        faces = indices.reshape(-1, 3)
        a, b, c = xyz[faces].transpose(1, 0, 2)
        areas = np.cross(b - a, c - a)
        adjacent = np.zeros_like(xyz)
        for i in range(3):
            np.add.at(adjacent, faces[:, i], areas)
        repaired = adjacent[indices[invalid]]
        lengths = np.linalg.norm(repaired, axis=1, keepdims=True)
        # Pontos no fim de uma costura podem ficar isolados no colapso.
        # Nesses casos, mantenha a direção da superfície mais próxima.
        for j in np.flatnonzero(lengths.ravel() == 0):
            point = xyz[indices[invalid][j]]
            nearest = np.argmin(np.sum((xyz[indices[~invalid]] - point) ** 2, axis=1))
            repaired[j] = normals[~invalid][nearest]
            lengths[j] = np.linalg.norm(repaired[j])
        normals[invalid] = repaired / lengths
    tmp.to_mesh_clear()
    bpy.data.objects.remove(obj, do_unlink=True)
    bpy.data.meshes.remove(mesh)
    # Um índice por combinação de posição, normal e UV. A quantização
    # só une normais indistinguíveis, sem soldar costuras da textura.
    packed = np.column_stack([xyz[indices], normals.round(4), uvs])
    triangles = xyz[indices].reshape(-1, 3, 3)
    a, b, c = triangles.transpose(1, 0, 2)
    valid = np.any(np.cross(b - a, c - a) != 0, axis=1)
    packed = packed[valid.repeat(3)]
    unique, inv = np.unique(packed, axis=0, return_inverse=True)
    return unique[:, :3], inv.reshape(-1, 3), unique[:, 6:], unique[:, 3:6]


def compact(path):
    gltf = json.loads(path.read_text())
    primitives = [p for m in gltf['meshes'] for p in m['primitives']]
    n = sum(gltf['accessors'][p['indices']]['count'] // 3 for p in primitives)
    if n < 18000 or any('targets' in p for p in primitives):
        return
    assert not gltf.get('skins') and not gltf.get('animations')
    accessors = gltf['accessors']
    source = (path.parent / gltf['buffers'][0]['uri']).read_bytes()
    output = bytearray()
    views = []

    def read(i):
        a = accessors[i]
        v = gltf['bufferViews'][a['bufferView']]
        assert 'byteStride' not in v
        pos = v.get('byteOffset', 0) + a.get('byteOffset', 0)
        size = WIDTH[a['type']]
        return np.frombuffer(source, TYPES[a['componentType']], a['count'] * size, pos).reshape(-1, size)

    def write(i, values, dtype):
        assert np.all(np.isfinite(values))
        output.extend(bytes(-len(output) % 4))
        raw = values.astype(TYPES[dtype]).tobytes()
        a = accessors[i]
        a.update(count=values.size // WIDTH[a['type']], byteOffset=0, bufferView=len(views), componentType=dtype)
        for key, calc in [('min', np.min), ('max', np.max)]:
            if key in a:
                a[key] = calc(values.reshape(-1, WIDTH[a['type']]), axis=0).tolist()
        views.append(dict(buffer=0, byteOffset=len(output), byteLength=len(raw),
                          target=34963 if dtype != 5126 else 34962))
        output.extend(raw)

    done = 0
    for p in primitives:
        attrs = p['attributes']
        assert set(attrs) == {'POSITION', 'NORMAL', 'TEXCOORD_0'}
        ids = [attrs['POSITION'], p['indices'], attrs['TEXCOORD_0'], attrs['NORMAL']]
        points, faces, uv, normals = [read(i) for i in ids]
        faces = faces.reshape(-1, 3)
        # Preserve peças finas, maçanetas e cordas. Rejeite uma redução
        # caso altere qualquer extremo em mais de 1% da dimensão maior.
        if len(faces) >= 900:
            ratio = .52 if path.stem in ['dutch_ship_medium', 'Chandelier_01', 'large_iron_gate'] else .37
            result = simplify(points, faces, uv, normals, ratio)
            limit = np.ptp(points, axis=0).max() * .01
            if len(result[1]) and all(abs(fn(result[0], axis=0) - fn(points, axis=0)).max() <= limit for fn in (np.min, np.max)):
                points, faces, uv, normals = result
        assert faces.max() < len(points)
        for idx, data, kind in zip(ids, [points, faces, uv, normals], [5126, 5123 if len(points) < 65535 else 5125, 5126, 5126]):
            write(idx, data, kind)
        done += len(faces)
    assert len(views) == len(accessors)
    print(path.stem, n, done, len(source), len(output), flush=True)
    if len(output) >= len(source) or done >= n:
        return
    gltf['asset']['generator'] = 'Blender 4.3 / compact.py'
    gltf['bufferViews'] = views
    gltf['buffers'] = [dict(uri='low.bin', byteLength=len(output))]
    (path.parent / 'low.bin').write_bytes(output)
    (path.parent / 'low.gltf').write_text(json.dumps(gltf, separators=(',', ':')) + '\n')


if __name__ == '__main__':
    for path in sorted(ROOT.glob('*/*.gltf')):
        if path.stem != 'low':
            compact(path)
