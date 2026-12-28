"""Baixa do IGN (Géoplateforme, Licence Ouverte 2.0) o que cidade.py usa.

  python3 dados.py <pasta dos dados>

BD TOPO por WFS, em ladrilhos porque o servidor devolve no máximo 5000 feições por página, e RGE ALTI por WMS
em float32. Camada já baixada não é pedida de novo.
"""
import concurrent.futures as cf
import json
import sys
import urllib.parse
import urllib.request
from pathlib import Path

import numpy as np

LON, LAT = (2.195, 2.350), (48.833, 48.892)
CAMADAS = {'batiment': (6, 4), 'surface_hydrographique': (1, 1), 'zone_de_vegetation': (2, 2), 'troncon_de_route': (3, 2)}
PAGINA = 5000


def pede(base, q):
    for tentativa in range(4):
        try:
            return urllib.request.urlopen(base + urllib.parse.urlencode(q), timeout=60).read()
        except OSError:
            if tentativa == 3:
                raise


def ladrilho(camada, b):
    feicoes = []
    while True:
        d = json.loads(pede('https://data.geopf.fr/wfs/ows?', dict(
            SERVICE='WFS', VERSION='2.0.0', REQUEST='GetFeature', OUTPUTFORMAT='application/json', TYPENAMES=f'BDTOPO_V3:{camada}',
            COUNT=PAGINA, STARTINDEX=len(feicoes), SRSNAME='EPSG:4326', BBOX='%f,%f,%f,%f,urn:ogc:def:crs:EPSG::4326' % b)))
        feicoes += d['features']
        if len(d['features']) < PAGINA:
            return feicoes


def camada(pasta, nome, nx, ny):
    destino = pasta / f'{nome}.json'
    if destino.exists():
        return
    dx, dy = (LON[1] - LON[0]) / nx, (LAT[1] - LAT[0]) / ny
    caixas = [(LAT[0] + dy * j, LON[0] + dx * i, LAT[0] + dy * (j + 1), LON[0] + dx * (i + 1)) for i in range(nx) for j in range(ny)]
    with cf.ThreadPoolExecutor(8) as ex:
        unicas = {f['id']: f for lista in ex.map(lambda b: ladrilho(nome, b), caixas) for f in lista}
    destino.write_text(json.dumps(list(unicas.values())))
    print(nome, len(unicas), flush=True)


def relevo(pasta):
    bruto = pede('https://data.geopf.fr/wms-r/wms?', dict(
        SERVICE='WMS', VERSION='1.3.0', REQUEST='GetMap', LAYERS='ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES', STYLES='', CRS='EPSG:4326',
        BBOX='%f,%f,%f,%f' % (LAT[0], LON[0], LAT[1], LON[1]), WIDTH=960, HEIGHT=560, FORMAT='image/x-bil;bits=32'))
    a = np.frombuffer(bruto, '<f4').reshape(560, 960)
    np.save(pasta / 'alti.npy', a)
    print('relevo', a.min(), a.max())


if __name__ == '__main__':
    pasta = Path(sys.argv[1])
    pasta.mkdir(parents=True, exist_ok=True)
    for nome, (nx, ny) in CAMADAS.items():
        camada(pasta, nome, nx, ny)
    relevo(pasta)
