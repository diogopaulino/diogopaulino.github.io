"""Marca os texels cujo centro cai dentro de um triângulo (o resto é margem do bake, sem dado próprio). python cobertura.py tamanho"""
import bpy, os, sys
import numpy as np, cv2
W = os.environ['BEIGE_WORK']
N, K = int(sys.argv[1]), 4
bpy.ops.wm.open_mainfile(filepath=W + '/quarto-lm.blend')
dg = bpy.context.evaluated_depsgraph_get()
for at in 'AB':
    m = np.zeros((N * K, N * K), 'uint8')
    for o in bpy.data.objects:
        if o.type != 'MESH' or o.get('lm') != at:
            continue
        d = o.evaluated_get(dg).to_mesh()
        d.calc_loop_triangles()
        uv = np.empty(len(d.loops) * 2, 'float32')
        d.uv_layers['LM'].data.foreach_get('uv', uv)
        t = np.empty(len(d.loop_triangles) * 3, 'int32')
        d.loop_triangles.foreach_get('loops', t)
        p = uv.reshape(-1, 2)[t].reshape(-1, 3, 2)
        p[..., 1] = 1 - p[..., 1]
        for q in np.round((p * N * K - .5) * 16).astype('int32'):
            cv2.fillConvexPoly(m, q, 1, cv2.LINE_8, 4)
    # o centro do texel fica entre as amostras K/2-1 e K/2: valem as duas
    s = m[K // 2 - 1::K, K // 2 - 1::K] & m[K // 2::K, K // 2::K]
    np.save(f'{W}/lm/cobertura_{at}.npy', s.astype(bool))
    print('COBERTURA', at, s.mean(), flush=True)
