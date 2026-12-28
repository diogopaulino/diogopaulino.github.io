"""Ponte entre FKit e o Blender: malhas trianguladas, orientação, luz do céu por vértice e canto pronto para o GLB."""
import numpy as np
import bpy
import bakekit
from kit import link
from fitkit import corner_normals, triangulate


def merged(items):
    """[(V, F, UV)] → uma malha só."""
    V, F, U = [], [], []; n = 0
    for v, f, u in items:
        if len(f):
            V.append(v); F.append(f + n); n += len(v); U.append(np.zeros((len(f), 3, 2)) if u is None else u)
    return np.concatenate(V), np.concatenate(F), np.concatenate(U)


def clean(V, F, *ex):
    g = np.linalg.norm(np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]), axis=1) > 1e-9
    return (V, F[g], *[e[g] for e in ex])


def split(K, pred, lod):
    """Peças (V, F, UV, material) do nível pedido."""
    o = []
    for i, (m, L, v, f, uv, flip) in enumerate(K.prims):
        if (L is None or L == lod) and pred(i, m):
            t, u = triangulate(v, f, uv)
            if flip:
                t = t[:, ::-1]; u = None if u is None else u[:, ::-1]
            o.append((v, t, u, m))
    return o


def group(K, pred, lod, val):
    """Junta peças pintadas: V, F e valor por face."""
    ps = split(K, pred, lod); V, F, _ = merged([p[:3] for p in ps]); return clean(V, F, np.concatenate([np.repeat(val(p[3])[None], len(p[1]), 0) for p in ps if len(p[1])]))


def to_mesh(name, V, F, U=None, mat=None):
    me = bpy.data.meshes.new(name); me.vertices.add(len(V)); me.vertices.foreach_set('co', np.stack([V[:, 0], -V[:, 2], V[:, 1]], 1).astype(np.float32).ravel())
    me.loops.add(len(F) * 3); me.loops.foreach_set('vertex_index', F.astype(np.int32).ravel()); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, len(F) * 3, 3, dtype=np.int32))
    if U is not None:
        me.uv_layers.new(name='UVMap').data.foreach_set('uv', U.astype(np.float32).ravel())
    me.update(calc_edges=True); me.materials.append(mat); return link(bpy.data.objects.new(name, me))


def verts(me):
    v = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', v); v = v.reshape(-1, 3).astype(float); return np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1)


def faces(me):
    a = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', a); return a.reshape(-1, 3)


def uvs(me, n):
    a = np.empty(len(me.loops) * 2, np.float32); me.uv_layers[n].data.foreach_get('uv', a); return a.reshape(-1, 2).astype(float)


def everyone(*k):
    return [o for o in bpy.data.objects if o.type == 'MESH' and o not in k]


def ao(o, spp, hide=()):
    """Luz do céu por canto (0–1), assada em cor de vértice; `hide` = malhas que não fazem sombra."""
    me = o.data; a = me.color_attributes.new('AO', 'FLOAT_COLOR', 'CORNER'); me.color_attributes.active_color = a
    sc = bakekit.light_setup(spp, (1, 1, 1), 1., 2); vis = {q.name for q in hide}
    for q in bpy.data.objects:
        q.hide_render = q.name in vis
    o.hide_render = False; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    b = sc.render.bake; b.use_pass_direct = b.use_pass_indirect = True; b.use_pass_color = False
    b.target = 'VERTEX_COLORS'; bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, target='VERTEX_COLORS'); b.target = 'IMAGE_TEXTURES'
    q = np.empty(len(me.loops) * 4, np.float32); a.data.foreach_get('color', q); return np.clip(q.reshape(-1, 4)[:, :3].mean(1), 0, 1.2)


def shaded(me, C, a=None, lo=.12):
    """V, F, normais e cor por canto × luz do céu (média entre cantos iguais, para soldar depois)."""
    V, F = verts(me), faces(me); n = corner_normals(V, F, 35.); c = np.repeat(C, 3, 0)
    if a is not None:
        key = np.concatenate([np.round(V[F].reshape(-1, 3) * 500), np.round(n.reshape(-1, 3) * 12)], 1).astype(np.int64); _, i = np.unique(key, axis=0, return_inverse=True); i = i.ravel(); m = np.bincount(i, a) / np.bincount(i)
        c[:, :3] *= np.sqrt(lo + (1 - lo) * np.clip(m[i], 0, 1))[:, None]
    return V, F, n, np.concatenate([np.round(c[:, :3] * 48) / 48, c[:, 3:]], 1)
