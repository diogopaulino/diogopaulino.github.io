"""Adesivos e impressos: planos com UV apontando para os atlas gerados por atlas.py."""
import json, math
from lib import *
_uv = json.load(open(f'{GEN}/atlas.json'))


def decal_mat():
    m = mat('decal', (1, 1, 1), .5, tex=f'{GEN}/atlas_d.png', cut=True)
    m.surface_render_method = 'BLENDED'
    return m


def decal(parent, n, w, loc, rot=(0, 0, 0)):
    u = _uv['d'][n]
    o = quad('dc_' + n, w, w / u[4], loc, decal_mat(), parent, rot, u[:4])
    o['decal'] = 1
    return o


def print_mat():
    return mat('print', (1, 1, 1), .62, tex=f'{GEN}/atlas_p.png', two=True)


def print_quad(parent, n, w, h, loc, rot=(0, 0, 0), m=None):
    return quad('pr_' + n, w, h, loc, m or print_mat(), parent, rot, _uv['p'][n][:4])
