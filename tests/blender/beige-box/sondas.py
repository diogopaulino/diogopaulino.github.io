"""Panorama HDR do quarto por grupo de luz: vira o ambiente refletido (e a luz dos objetos móveis)."""
import bpy, sys, os, math
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
W = os.environ['BEIGE_WORK']
bpy.ops.wm.open_mainfile(filepath=W + '/quarto-lm.blend')
import luzes
grps, width, spp = sys.argv[1].split(','), int(sys.argv[2]), int(sys.argv[3])
sc = bpy.context.scene
sc.render.engine = 'CYCLES'
c = sc.cycles
c.samples = spp
c.use_denoising = True
c.max_bounces = 7
c.sample_clamp_indirect = 10
c.caustics_reflective = c.caustics_refractive = False
sc.view_settings.view_transform = 'Raw'
sc.render.resolution_x, sc.render.resolution_y = width, width // 2
sc.render.image_settings.file_format = 'OPEN_EXR'
sc.render.image_settings.color_depth = '32'
cd = bpy.data.cameras.new('p')
cd.type = 'PANO'
cd.panorama_type = 'EQUIRECTANGULAR'
co = bpy.data.objects.new('p', cd)
sc.collection.objects.link(co)
sc.camera = co
co.rotation_euler = (math.pi / 2, 0, 0)
cd.clip_start = .02
for n in ('mv', 'skipbake'):
    for o in bpy.data.objects:
        if o.get(n) and o.get('slat') is None and not o.name.startswith(('outside', 'screen_')):
            o.hide_render = True


def visiveis(g):
    """As fontes precisam aparecer no reflexo com o brilho que iluminam."""
    for n in ('screen_pc', 'screen_tv', 'desk_lamp_arm_01_light', 'outside'):
        luzes.emission(n, (0, 0, 0), 0)
    f = {'dia': ('outside', (.80, .90, 1), 14), 'noite': ('outside', (.30, .30, .55), .35), 'mesa': ('desk_lamp_arm_01_light', (1, .77, .5), 160),
         'crt': ('screen_pc', (.72, .84, 1), 14), 'tv': ('screen_tv', (.62, .76, 1), 14)}.get(g)
    if f:
        luzes.emission(f[0], f[1], f[2])
    if g == 'teto':
        for l in bpy.data.objects:
            if l.get('luz'):
                l.visible_camera = True


for name, loc in (('quarto', (.15, -.10, 1.25)), ('mesa', (.10, .72, 1.02))):
    co.location = loc
    for g in grps:
        luzes.setup(g)
        visiveis(g)
        sc.render.filepath = f'{W}/lm/pano_{name}_{g}.exr'
        bpy.ops.render.render(write_still=True)
        print('PANO', name, g, flush=True)
