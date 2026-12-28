import json,subprocess,os,sys,urllib.request
from concurrent.futures import ThreadPoolExecutor
UA={'User-Agent':'asset-fetch/1.0'}
def j(u): return json.load(urllib.request.urlopen(urllib.request.Request(u,headers=UA)))
def dl(u,p):
    if os.path.exists(p) and os.path.getsize(p): return
    os.makedirs(os.path.dirname(p),exist_ok=True); subprocess.run(['curl','-sf','--retry','3','-o',p,u],check=True)
M='Television_01 modern_wooden_cabinet mid_century_lounge_chair vintage_day_bed throw_pillows_01 boombox ceiling_fan modern_ceiling_lamp_01 wall_clock potted_plant_01 potted_plant_02 potted_plant_04 football jug_01 wooden_stool_01 painted_wooden_chair_01 decorative_book_set_01 food_lime_01 side_table_tall_01 small_wooden_table_01 hanging_picture_frame_02 cassette_player'.split()
T='diagonal_parquet beige_wall_001 wood_table_001 rosewood_veneer1 oak_wood_planks plywood fabric_pattern_05 painted_plaster_wall terrazzo_tiles'.split()
jobs=[]
for m in M:
    try: g=j(f'https://api.polyhaven.com/files/{m}')['gltf']['1k']['gltf']
    except Exception as e: print('SEM',m,e); continue
    jobs.append((g['url'],f'ph/{m}/{m}.gltf'))
    for k,v in g['include'].items(): jobs.append((v['url'],f'ph/{m}/{k}'))
for t in T:
    f=j(f'https://api.polyhaven.com/files/{t}')
    for a,b in (('Diffuse','diff'),('nor_gl','nor'),('Rough','rough'),('arm','arm')):
        if a in f: jobs.append((f[a]['2k']['jpg']['url'],f'ph/tex/{t}_{b}.jpg'))
list(ThreadPoolExecutor(8).map(lambda a:dl(*a),jobs)); print(len(jobs))
