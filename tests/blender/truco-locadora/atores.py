"""Retratos em fundo transparente para as capas dos filmes.  atores.py <saida> [nomes...]"""
import sys, time
from gente import *
D = os.path.abspath(sys.argv[1]) + '/'; os.makedirs(D, exist_ok=True)
A, P, C = 'Adults/', 'Professions/', 'Children/'
SORRI = dict(AK_44_MouthSmileLeft=.8, AK_45_MouthSmileRight=.8, AK_07_CheekSquintLeft=.6, AK_08_CheekSquintRight=.6, AK_25_JawOpen=.12)
MEDO = dict(AK_25_JawOpen=.6, AK_21_EyeWideLeft=1, AK_22_EyeWideRight=1, AK_03_BrowInnerUp=1, AK_04_BrowOuterUpLeft=.7, AK_05_BrowOuterUpRight=.7)
BRAVO = dict(AK_01_BrowDownLeft=1, AK_02_BrowDownRight=1, AK_19_EyeSquintLeft=.6, AK_20_EyeSquintRight=.6, AK_50_NoseSneerLeft=.4, AK_51_NoseSneerRight=.4, AK_36_MouthPressLeft=.5, AK_37_MouthPressRight=.5)
TRISTE = dict(AK_03_BrowInnerUp=.8, AK_30_MouthFrownLeft=.4, AK_31_MouthFrownRight=.4, AK_11_EyeLookDownLeft=.4, AK_12_EyeLookDownRight=.4)
SURPRESO = dict(AK_25_JawOpen=.45, AK_32_MouthFunnel=.5, AK_03_BrowInnerUp=.9, AK_04_BrowOuterUpLeft=1, AK_05_BrowOuterUpRight=1, AK_21_EyeWideLeft=.8, AK_22_EyeWideRight=.8)
SERIO = dict(AK_01_BrowDownLeft=.4, AK_02_BrowDownRight=.4)
# nome: (pessoa, expressão, luz, giro do corpo, giro da cabeça, abertura em metros)
T = dict(caminhoneiro=(P + 'Wood_Male_01', BRAVO, 'por', -25, 12, .62), soldado=(P + 'Military_Male_04', BRAVO, 'acao', 20, -10, .7), dirceu=(A + 'Male_Adult_03', SERIO, 'noite', 25, -8, .62), pedreiro=(P + 'Construction_Male_04', BRAVO, 'acao', -20, 10, .8),
    executivo=(A + 'Male_Adult_11', MEDO, 'noite', -18, 8, .62), forasteiro=(A + 'Male_Adult_08', SERIO, 'por', 22, -10, .66), mecanica=(A + 'Female_Adult_13', SERIO, 'por', 24, -12, .66), piloto=(P + 'Pilot_Male_02', SURPRESO, 'dia', -12, 8, .66), swat=(P + 'Police_Male_03', SERIO, 'noite', 15, -8, .8),
    enfermeira=(P + 'Medical_Female_02', BRAVO, 'baixo', 8, -4, .56), vovo=(P + 'Business_Female_02', SORRI, 'baixo', -14, 8, .58), cirurgiao=(P + 'Medical_Male_04', BRAVO, 'baixo', 0, 0, .56), padre=(A + 'Male_Adult_14', MEDO, 'baixo', 18, -10, .6), grito=(A + 'Female_Adult_08', MEDO, 'noite', -20, 8, .56), menina=(C + 'Female_Child_01', dict(AK_01_BrowDownLeft=.6, AK_02_BrowDownRight=.6, AK_44_MouthSmileLeft=.5, AK_45_MouthSmileRight=.5), 'baixo', 6, -4, .5), tradutora=(A + 'Female_Adult_05', TRISTE, 'noite', 30, -14, .58),
    noivo=(A + 'Male_Adult_16', SURPRESO, 'dia', -16, 10, .66), sogro=(P + 'Business_Male_07', dict(BRAVO, AK_44_MouthSmileLeft=.4), 'dia', 18, -8, .72), sindica=(P + 'Business_Female_02', BRAVO, 'dia', 16, -8, .66), bagunceiro=(A + 'Male_Adult_17', SORRI, 'dia', -16, 8, .66), chef=(P + 'Chef_Female_01', SURPRESO, 'dia', 10, -6, .74), marido=(A + 'Male_Adult_20', TRISTE, 'dia', -10, 6, .68), esposa=(A + 'Female_Adult_01', SORRI, 'dia', 16, -8, .66), officeboy=(A + 'Male_Adult_09', SORRI, 'dia', -14, 8, .68), padre2=(A + 'Male_Adult_14', SURPRESO, 'dia', 12, -6, .66),
    carteiro=(A + 'Male_Adult_03', TRISTE, 'por', -28, 14, .6), helena=(A + 'Female_Adult_17', SORRI, 'por', 30, -16, .58), rapaz=(A + 'Male_Adult_16', SORRI, 'por', -24, 12, .6), moca=(A + 'Female_Adult_08', SORRI, 'por', 24, -12, .6), dancarina=(A + 'Female_Party_02', SORRI, 'por', 26, -14, .66), negro=(A + 'Male_Adult_12', SORRI, 'por', -22, 10, .62), farol=(A + 'Female_Adult_05', TRISTE, 'por', -30, 16, .6), viuva=(P + 'Business_Female_02', SORRI, 'por', 22, -10, .62), viuvo=(P + 'Business_Male_07', SORRI, 'por', -22, 10, .66), clara=(C + 'Female_Child_01', SORRI, 'por', -18, 10, .56),
    cromo=(A + 'Male_Adult_08', SERIO, 'frio', 0, 0, .58), detetive=(A + 'Male_Adult_12', SERIO, 'frio', 22, -10, .62), astronauta=(A + 'Female_Adult_13', MEDO, 'frio', -20, 8, .58), catador=(P + 'Wood_Male_01', SORRI, 'frio', -16, 8, .66), cientista=(P + 'Medical_Female_02', MEDO, 'frio', -18, 8, .62), memoria=(A + 'Male_Adult_11', SERIO, 'frio', 12, -6, .54),
    menino=(C + 'Male_Child_01', SORRI, 'dia', -14, 8, .6), menino2=(C + 'Male_Child_02', SURPRESO, 'dia', 14, -8, .6), garota=(C + 'Female_Child_01', SURPRESO, 'dia', 12, -6, .58), avo=(P + 'Business_Male_07', SORRI, 'dia', 16, -8, .7))
LUZ = dict(por=[((-.9, -.7, .7), 24, (1, .66, .38), .4), ((.9, -.9, .1), 5, (.5, .6, 1), .8), ((.6, 1, .7), 40, (1, .6, .3), .4)], acao=[((-.7, -1, .8), 26, (1, .84, .66), .4), ((1.1, .4, .4), 34, (1, .42, .16), .4), ((-1.1, .5, .3), 20, (.4, .6, 1), .4)],
    noite=[((-.8, -.9, .7), 17, (.72, .84, 1), .35), ((1, .3, .3), 30, (1, .32, .2), .35), ((-.9, .8, .5), 26, (.3, .5, 1), .4)], baixo=[((.05, -.6, -.55), 9, (.75, 1, .82), .2), ((.9, .6, .5), 20, (.4, .6, .9), .3)],
    dia=[((-.6, -1.2, .8), 30, (1, .96, .9), .8), ((.9, -.9, .4), 12, (.9, .95, 1), .9), ((.5, 1, .8), 24, (1, .95, .88), .5)], frio=[((-.7, -1, .6), 18, (.55, .8, 1), .4), ((1, .2, .2), 34, (1, .25, .6), .4), ((-1, .6, .4), 30, (.2, .8, 1), .4)])
for n in sys.argv[2:] or T:
    if os.path.exists(D + n + '.png'): continue
    t = time.time(); ident, ex, luz, corpo, cab, ab = T[n]; bpy.ops.wm.read_factory_settings(use_empty=True); s = bpy.context.scene; p = load(ident); face(p, **ex)
    for lado, k in (('L', 1), ('R', -1)): aim(p, lado + ' UpperArm', at(p, lado + ' UpperArm') + Vector((k * .22, 0, -1)))
    p['arm'].rotation_mode = 'XYZ'; p['arm'].rotation_euler[2] += math.radians(corpo); turn(p, 'Neck', Quaternion((0, 0, 1), math.radians(cab * .5))); turn(p, 'Head', Quaternion((0, 0, 1), math.radians(cab * .7))); h = at(p, 'Head')
    r = s.render; r.engine = 'CYCLES'; s.cycles.samples = 48; s.cycles.use_denoising = True; s.cycles.adaptive_threshold = .02; r.resolution_x, r.resolution_y = 560, 720; r.film_transparent = True
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.03, .033, .045, 1) if luz != 'dia' else (.3, .32, .35, 1)
    for loc, e, c, sz in LUZ[luz]:
        l = bpy.data.lights.new('l', 'AREA'); l.energy = e; l.color = c; l.size = sz; o = bpy.data.objects.new('l', l); s.collection.objects.link(o); o.location = h + Vector(loc); o.rotation_euler = (h - o.location).to_track_quat('-Z', 'Y').to_euler()
    c = bpy.data.cameras.new('c'); c.sensor_fit = 'VERTICAL'; c.angle_y = 2 * math.atan(ab / 2 / 1.8); co = bpy.data.objects.new('c', c); s.collection.objects.link(co); s.camera = co; tg = h + Vector((0, 0, .06 - (ab - .5) * .38)); co.location = tg + Vector((0, -1.8, .02)); co.rotation_euler = (tg - co.location).to_track_quat('-Z', 'Y').to_euler()
    s.view_settings.view_transform = 'AgX'; s.view_settings.look = 'AgX - Medium High Contrast'; r.filepath = D + n + '.png'
    with contextlib.redirect_stdout(io.StringIO()): bpy.ops.render.render(write_still=True)
    print(n, round(time.time() - t, 1), flush=True)
