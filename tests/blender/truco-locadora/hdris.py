"""Baixa em ph/hdri/ os ambientes da Poly Haven (CC0) usados de fundo nas capas."""
import json,urllib.request,subprocess,os
from concurrent.futures import ThreadPoolExecutor
UA={'User-Agent':'asset-fetch/1.0'}
j=lambda u: json.load(urllib.request.urlopen(urllib.request.Request(u,headers=UA),timeout=30))
W='''dikhololo_night satara_night rogland_clear_night preller_drive shanghai_bund potsdamer_platz hansaplatz neon_photostudio abandoned_parking abandoned_tank_farm_01 hospital_room old_hall empty_warehouse_01 old_depot peppermint_powerplant the_sky_is_on_fire snowy_forest_path_01 misty_pines goegap red_hill_straight rocky_ridge venice_sunset spiaggia_di_mondello simons_town_rocks umhlanga_sunrise blouberg_sunrise_1 autumn_park sunflowers lythwood_room small_harbor_01 canary_wharf leadenhall_market old_bus_depot christmas_photo_studio_01 christmas_photo_studio_07 circus_arena ballroom music_hall_01 theater_01 artist_workshop gym_01 aircraft_workshop_01 subway_entrance ninomaru_teien boiler_room cinema_hall winter_lake_01 medieval_cafe st_fagans_interior church_museum cathedral abandoned_church vintage_measuring_lab mosaic_tunnel tv_studio bush_restaurant stadium_01 moonlit_golf mud_road_puresky quarry_01 aerodynamics_workshop childrens_hospital combination_room anniversary_lounge hotel_room mealie_road farm_field lake_pier pump_station garden_nook zwartkops_pit railway_bridges modern_buildings_night blaubeuren_night solitude_night qwantani_night monbachtal_riverbank kiara_1_dawn'''.split()
A=j('https://api.polyhaven.com/assets?t=hdris'); W=[w for w in W if w in A]
def g(w):
    p=f'ph/hdri/{w}.hdr'
    if os.path.exists(p) and os.path.getsize(p): return
    subprocess.run(['curl','-sf','--retry','2','-m','90','-o',p,j(f'https://api.polyhaven.com/files/{w}')['hdri']['2k']['hdr']['url']])
os.makedirs('ph/hdri',exist_ok=True)
with ThreadPoolExecutor(10) as x: list(x.map(g,W))
