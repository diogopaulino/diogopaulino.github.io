"""Prepara uma escultura licenciada para o lab: orienta, põe na escala real, reduz a malha e assa
cor, relevo, oclusão e rugosidade a partir da malha original.

Uso: python3 preparar.py <nome> <pasta dos glb> <saída>   (a tabela de animais está em elenco.py)
"""
import sys, os, math
import numpy as np
import bpy
from mathutils import Matrix, Vector
from elenco import E

nome, src, out = sys.argv[1:4]
sp = E[nome]; T = sp.get('tri', 42000); TEX = sp.get('tex', 4096)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=f'{src}/{sp["glb"]}.glb')
if 'frame' in sp:
    sc.frame_set(sp['frame'])
bpy.context.view_layer.update(); dg = bpy.context.evaluated_depsgraph_get()
parts = []
for ob in list(sc.objects):
    if ob.type != 'MESH' or ob.name.startswith('Icosphere') or any(s in ob.name or any(m.material and s in m.material.name for m in ob.material_slots) for s in sp.get('fora', [])):
        continue
    if 'so' in sp and not any(s in ob.name for s in sp['so']):
        continue
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg); me.transform(ob.evaluated_get(dg).matrix_world)
    n = bpy.data.objects.new('p', me); parts.append(n)
for ob in list(sc.objects):
    bpy.data.objects.remove(ob)
for p in parts:
    sc.collection.objects.link(p)
    if p.data.uv_layers:
        p.data.uv_layers[0].name = 'orig'
    for l in list(p.data.uv_layers)[1:]:
        p.data.uv_layers.remove(l)
    p.select_set(True)
bpy.context.view_layer.objects.active = parts[0]; bpy.ops.object.join(); hi = bpy.context.object; hi.name = 'hi'
V = np.zeros(len(hi.data.vertices) * 3); hi.data.vertices.foreach_get('co', V); V = V.reshape(-1, 3)
R = np.array(Matrix.Rotation(math.radians(sp.get('yaw', 0)), 3, 'Z') @ Matrix.Rotation(math.radians(sp.get('pitch', 0)), 3, 'X')); V = V @ R.T
if 'corte' in sp:                       # caixa em frações do modelo: descarta base, pedestal ou vizinhos
    lo, h = V.min(0), np.ptp(V, 0); a, b = np.array(sp['corte'][0]), np.array(sp['corte'][1]); keep = ((V >= lo + a * h) & (V <= lo + b * h)).all(1)
else:
    keep = np.ones(len(V), bool)
lo, h_ = np.percentile(V[keep], .02, 0), np.percentile(V[keep], 99.98, 0); ax = sp.get('eixo', 1); ax = int(np.argmax(h_ - lo)) if ax == 'max' else ax; k = sp['comp'] / (h_[ax] - lo[ax])
V = (V - np.array([(lo[0] + h_[0]) / 2 if sp.get('centro', True) else 0, (lo[1] + h_[1]) / 2, lo[2]])) * k
hi.data.vertices.foreach_set('co', V.ravel()); hi.data.update()
if not keep.all():
    import bmesh
    bm = bmesh.new(); bm.from_mesh(hi.data); bm.verts.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[bm.verts[i] for i in np.where(~keep)[0]], context='VERTS'); bm.to_mesh(hi.data); bm.free()
if 'espelho' in sp:                     # um lado danificado no original: corta no plano médio e espelha o lado bom
    import bmesh
    x0, lado = sp['espelho']; bm = bmesh.new(); bm.from_mesh(hi.data)
    bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(x0, 0, 0), plane_no=(lado, 0, 0), clear_inner=True, dist=1e-6)
    g = bmesh.ops.duplicate(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:])['geom']
    for v in g:
        if isinstance(v, bmesh.types.BMVert):
            v.co.x = 2 * x0 - v.co.x
    bmesh.ops.reverse_faces(bm, faces=[f for f in g if isinstance(f, bmesh.types.BMFace)])
    bmesh.ops.remove_doubles(bm, verts=[v for v in bm.verts if abs(v.co.x - x0) < sp['comp'] * 1e-4], dist=sp['comp'] * 1e-5)
    for v in bm.verts:
        v.co.x -= x0
    bm.to_mesh(hi.data); bm.free()
hi.data.polygons.foreach_set('use_smooth', np.ones(len(hi.data.polygons), bool))
nt = len(hi.data.polygons)
# ── malha final ──
lo_ = hi.copy(); lo_.data = hi.data.copy(); sc.collection.objects.link(lo_); lo_.name = 'lo'
bpy.ops.object.select_all(action='DESELECT'); lo_.select_set(True); bpy.context.view_layer.objects.active = lo_
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=sp['comp'] * 1.2e-5); bpy.ops.mesh.quads_convert_to_tris(); bpy.ops.mesh.delete_loose(); bpy.ops.object.mode_set(mode='OBJECT')
n0 = len(lo_.data.polygons)
if n0 > T:
    m = lo_.modifiers.new('d', 'DECIMATE'); m.ratio = T / n0; bpy.ops.object.modifier_apply(modifier='d')
while lo_.data.uv_layers:
    lo_.data.uv_layers.remove(lo_.data.uv_layers[0])
lo_.data.materials.clear(); mb = bpy.data.materials.new('bake'); mb.use_nodes = True; lo_.data.materials.append(mb)
import xatlas
lo_.data.calc_loop_triangles(); nv = len(lo_.data.vertices); P = np.zeros(nv * 3); lo_.data.vertices.foreach_get('co', P); P = P.reshape(-1, 3); F = np.zeros(len(lo_.data.loop_triangles) * 3, np.int32); lo_.data.loop_triangles.foreach_get('vertices', F); F = F.reshape(-1, 3)
at = xatlas.Atlas(); at.add_mesh(P.astype(np.float32), F.astype(np.uint32)); co = xatlas.ChartOptions(); co.max_iterations = 2; co.max_cost = 4; po = xatlas.PackOptions(); po.resolution = 2048; po.padding = 5; po.create_image = False; at.generate(co, po); vm, Fi, uv = at[0]
me = bpy.data.meshes.new('lo'); me.from_pydata(P[vm].tolist(), [], Fi.tolist()); ul = me.uv_layers.new(name='uv'); li = np.zeros(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', li); ul.data.foreach_set('uv', uv[li].ravel())
me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool))
# normais contínuas nas costuras do atlas
N0 = np.zeros((nv, 3)); fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
for i in range(3):
    np.add.at(N0, F[:, i], fn)
N0 /= np.linalg.norm(N0, axis=1, keepdims=True) + 1e-12; me.normals_split_custom_set_from_vertices(N0[vm].tolist()); lo_.data = me; me.materials.append(mb)
print('MALHA', nome, nt, '->', len(Fi), 'verts', len(vm), 'escala', round(k, 5), 'dim', np.ptp(P, 0).round(2).tolist(), flush=True)
# ── assar ──
sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.render.threads_mode = 'FIXED'; sc.render.threads = int(os.environ.get('THR', 4))
b = sc.render.bake; b.use_selected_to_active = True; b.cage_extrusion = sp['comp'] * sp.get('gaiola', .006); b.max_ray_distance = sp['comp'] * sp.get('gaiola', .006) * 2.2; b.margin = 12
nt_ = mb.node_tree; tn = nt_.nodes.new('ShaderNodeTexImage')
for ob in sc.objects:
    ob.select_set(ob is hi or ob is lo_)
bpy.context.view_layer.objects.active = lo_


def assa(tipo, res, spp, nome_, **kw):
    im = bpy.data.images.new(nome_, res, res, alpha=False, float_buffer=True, is_data=True); tn.image = im; nt_.nodes.active = tn; sc.cycles.samples = spp
    bpy.ops.object.bake(type=tipo, **kw); a = np.zeros(res * res * 4, np.float32); im.pixels.foreach_get(a); bpy.data.images.remove(im); return a.reshape(res, res, 4)[::-1, :, :3].copy()


def emite(canal):
    """Troca o material por emissão pura do canal pedido, para ler a textura sem luz."""
    for m in hi.data.materials:
        if not m or not m.use_nodes:
            continue
        t = m.node_tree; bs = next((n for n in t.nodes if n.type == 'BSDF_PRINCIPLED'), None); outn = next(n for n in t.nodes if n.type == 'OUTPUT_MATERIAL'); em = t.nodes.get('EM') or t.nodes.new('ShaderNodeEmission'); em.name = 'EM'
        for l in list(em.inputs[0].links):
            t.links.remove(l)
        if bs is None:
            continue
        s = bs.inputs[canal]
        if s.links:
            t.links.new(s.links[0].from_socket, em.inputs[0])
        else:
            q = s.default_value; em.inputs[0].default_value = tuple(q) if hasattr(q, '__len__') else (q, q, q, 1)
        t.links.new(em.outputs[0], outn.inputs[0])


def volta():
    for m in hi.data.materials:
        if m and m.use_nodes:
            t = m.node_tree; bs = next((n for n in t.nodes if n.type == 'BSDF_PRINCIPLED'), None); outn = next(n for n in t.nodes if n.type == 'OUTPUT_MATERIAL')
            if bs:
                t.links.new(bs.outputs[0], outn.inputs[0])


nor = assa('NORMAL', TEX, 4, 'n', normal_space='TANGENT'); print('normal', flush=True)
ao = assa('AO', TEX // 4, 48, 'a'); print('ao', flush=True)
emite('Base Color'); alb = assa('EMIT', TEX, 2, 'c'); emite('Roughness'); rou = assa('EMIT', TEX // 2, 1, 'r'); volta(); print('cor', flush=True)
NN = np.zeros(len(me.loops) * 3); me.corner_normals.foreach_get('vector', NN); NN = NN.reshape(-1, 3); Nv = np.zeros((len(vm), 3)); Nv[li] = NN
# Blender (Z para cima, frente em -Y) para glTF (Y para cima, frente em +Z)
g = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)
np.savez(f'{out}/{nome}.npz', V=g(P[vm]), N=g(Nv), F=Fi.astype(np.int32), uv=np.stack([uv[:, 0], 1 - uv[:, 1]], 1), nor=np.clip(nor * 255, 0, 255).astype(np.uint8), ao=np.clip(ao[..., 0] * 255, 0, 255).astype(np.uint8), alb=np.clip(alb, 0, 1).astype(np.float16), rou=np.clip(rou[..., 0] * 255, 0, 255).astype(np.uint8))
print('OK', nome, flush=True)
