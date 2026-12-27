"""Exporta o quarto para glTF com UV0 (material) e UV1 (lightmap). A compressão fica em compacta.sh."""
import bpy, sys, os
W = os.environ['BEIGE_WORK']
bpy.ops.wm.open_mainfile(filepath=W + '/quarto-lm.blend')
for o in list(bpy.data.objects):
    if o.get('skip') or o.get('luz'):
        bpy.data.objects.remove(o)
for o in bpy.data.objects:
    for k in ('smooth', 'fixed_uv', 'ph', 'skipbake', 'decal'):
        if k in o:
            del o[k]
for m in bpy.data.materials:
    if 'tile' in m:
        del m['tile']
for k in list(bpy.context.scene.keys()):
    if k not in ('lamp_p', 'lamp_d'):
        try:
            del bpy.context.scene[k]
        except Exception:
            pass
os.makedirs(W + '/glb', exist_ok=True)
bpy.ops.export_scene.gltf(filepath=W + '/glb/quarto.gltf', export_format='GLTF_SEPARATE', export_extras=True, export_apply=False, export_yup=True,
                          export_animations=False, export_cameras=False, export_lights=False, export_tangents=False, export_image_format='AUTO', export_texture_dir='tex')
