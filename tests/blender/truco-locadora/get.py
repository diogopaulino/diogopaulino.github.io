"""Baixa em ph/ os modelos, texturas e ambientes da Poly Haven (CC0) do boteco e da locadora."""
import json,subprocess,os,sys,urllib.request
from concurrent.futures import ThreadPoolExecutor
UA={'User-Agent':'asset-fetch/1.0'}
def j(u): return json.load(urllib.request.urlopen(urllib.request.Request(u,headers=UA),timeout=30))
def dl(a):
    u,p=a
    if os.path.exists(p) and os.path.getsize(p): return
    os.makedirs(os.path.dirname(p),exist_ok=True); subprocess.run(['curl','-sf','--retry','3','-o',p,u],check=True)
M='''plastic_monobloc_chair_01 wall_clock Television_01 television_02 ceiling_fan plastic_crate_01 plastic_crate_02 plastic_crate_03 wine_bottles_01 steel_frame_shelves_01 steel_frame_shelves_02 CashRegister_01 vintage_telephone_wall_clock mounted_fluorescent_lights korean_fire_extinguisher_01 lemon bar_chair_round_01 metal_stool_01 hanging_picture_frame_01 hanging_picture_frame_02 fancy_picture_frame_01 rollershutter_door modern_ceiling_lamp_01 cardboard_box_01 potted_plant_02 potted_plant_04 caged_hanging_light stationery_supplies clipboard vintage_stapler desk_lamp_arm_01 portable_cassette_player boombox electric_stove wooden_table_02 painted_wooden_stool WetFloorSign_01 metal_trash_can ceramic_vase_01 security_camera_01 office_notepads binder_notebook gaming_console gamepad cassette_player jug_01 vintage_video_camera'''.split()
T='''wood_table_worn wood_table_001 square_tiled_wall long_white_tiles interior_tiles old_mosaic_floor terrazzo_tiles painted_plaster_wall yellow_plaster peeling_painted_wall dirty_carpet laminate_floor_02 white_maple_veneer floor_tiles_06 worn_plaster_wall linoleum_brown beige_wall_001 plywood dark_wood brown_leather checkered_pavement_tiles granite_tile wood_cabinet_worn_long floor_pattern_01 marble_mosaic_tiles'''.split()
jobs=[]
def one(m):
    try: g=j(f'https://api.polyhaven.com/files/{m}')['gltf']['2k' if m in('plastic_monobloc_chair_01','CashRegister_01','television_02') else '1k']['gltf']
    except Exception as e: print('SEM',m,e); return []
    return [(g['url'],f'ph/{m}/{m}.gltf')]+[(v['url'],f'ph/{m}/{k}') for k,v in g['include'].items()]
def two(t):
    try: f=j(f'https://api.polyhaven.com/files/{t}')
    except Exception as e: print('SEM',t,e); return []
    return [(f[a]['2k']['jpg']['url'],f'ph/tex/{t}_{b}.jpg') for a,b in (('Diffuse','diff'),('nor_gl','nor'),('Rough','rough')) if a in f]
with ThreadPoolExecutor(12) as x:
    for r in x.map(one,M): jobs+=r
    for r in x.map(two,T): jobs+=r
    for h in ('cobblestone_street_night','moonless_golf'):
        jobs.append((j(f'https://api.polyhaven.com/files/{h}')['hdri']['2k']['hdr']['url'],f'ph/{h}.hdr'))
    list(x.map(dl,jobs))
print(len(jobs))
