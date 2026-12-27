"""Render de conferência em Cycles. python previa.py grupo camera[,camera] amostras largura"""
import bpy, sys, os, math
from mathutils import Vector
W = os.environ['BEIGE_WORK']
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
bpy.ops.wm.open_mainfile(filepath=W + '/quarto.blend')
import luzes
grp, cams, spp, width = sys.argv[1], sys.argv[2].split(','), int(sys.argv[3]), int(sys.argv[4])
luzes.setup(grp)
sc = bpy.context.scene
sc.render.engine = 'CYCLES'
c = sc.cycles
c.samples = spp
c.use_denoising = True
c.max_bounces = 8
c.diffuse_bounces = 5
c.caustics_reflective = c.caustics_refractive = False
c.sample_clamp_indirect = 6
sc.render.resolution_x, sc.render.resolution_y = width, int(width * .625)
sc.view_settings.view_transform = 'AgX'
sc.view_settings.look = 'AgX - Medium High Contrast'
sc.view_settings.exposure = float(os.environ.get('EV', '0'))
CAM = dict(geral=((.62, -1.28, 1.42), (-.02, 1.2, .93), 62), mesa=((.12, .28, 1.22), (.02, 1.15, .90), 58), pc=((-.45, .30, 1.12), (-.50, 1.1, .92), 48), direita=((.35, .32, 1.15), (.62, 1.1, .78), 46),
           tv=((.10, -.35, 1.15), (1.6, -.45, .72), 62), cama=((.9, .9, 1.55), (-1.2, -1.0, .6), 66), porta=((-.6, 1.0, 1.4), (.5, -1.9, 1.0), 70), teclado=((-.05, .56, 1.02), (-.02, .95, .76), 46), impressora=((.70, .45, 1.1), (1.2, 1.15, .62), 52),
           celular=((.535, .80, .93), (.547, .91, .745), 40), pads=((.55, -.75, .55), (.85, -.45, .05), 45), torre=((-.66, .55, 1.05), (-.70, 1.0, .97), 42))
CAM.update(telefone=((-.32, -1.02, .98), (-.60, -1.68, .56), 40), som=((.72, -.92, 1.52), (1.60, -1.36, 1.38), 52), prateleira=((-.10, .55, 1.62), (-.18, 1.38, 1.66), 60), janela=((-.4, .4, 1.42), (-1.8, .54, 1.45), 56))
cd = bpy.data.cameras.new('c')
co = bpy.data.objects.new('c', cd)
sc.collection.objects.link(co)
sc.camera = co
cd.clip_start = .02
for n in cams:
    a, b, f = CAM[n]
    co.location = a
    co.rotation_euler = (Vector(b) - Vector(a)).to_track_quat('-Z', 'Y').to_euler()
    cd.lens_unit = 'FOV'
    cd.angle = math.radians(f)
    sc.render.filepath = f'{W}/r_{grp}_{n}.png'
    bpy.ops.render.render(write_still=True)
