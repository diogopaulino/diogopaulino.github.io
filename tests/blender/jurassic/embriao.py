"""Esqueleto do embrião, sem a casca original, reduzido para a web. Uso: embriao.py <glb> <saída.glb>"""
import sys
import bpy, numpy as np
from montar import Glb

bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=sys.argv[1]); Vs, Fs, k = [], [], 0; dg = bpy.context.evaluated_depsgraph_get
for o in [o for o in bpy.data.objects if o.type == 'MESH' and 'polySurface487' in o.name]:
    m = o.modifiers.new('d', 'DECIMATE'); m.ratio = .24; e = o.evaluated_get(dg()); me = e.to_mesh(); me.calc_loop_triangles(); v = np.zeros(len(me.vertices) * 3); me.vertices.foreach_get('co', v); f = np.zeros(len(me.loop_triangles) * 3, np.int64); me.loop_triangles.foreach_get('vertices', f)
    M = np.array(o.matrix_world); v = v.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]; Vs.append(v); Fs.append(f.reshape(-1, 3) + k); k += len(v)
V = np.concatenate(Vs)[:, [0, 2, 1]] * [1, 1, -1]; F = np.concatenate(Fs); V -= (V.min(0) + V.max(0)) / 2; V /= np.ptp(V[:, 1])
n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); N = np.zeros_like(V)
for i in range(3):
    np.add.at(N, F[:, i], n)
N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-12
G = Glb(); lo, s = G.malha('embriao', V, N, F, np.zeros((len(V), 2))); G.j['nodes'] = [dict(name='embriao', mesh=0, translation=lo.tolist(), scale=[s] * 3)]; G.j['scenes'][0]['nodes'] = [0]; G.salvar(sys.argv[2]); print('ok', len(V), len(F))
