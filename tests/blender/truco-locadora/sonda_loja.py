"""Luz medida em cima do tampo da locadora, para os objetos em WebGL.  sonda_loja.py <saida.hdr>"""
import sys, os
import loja as LJ
from loja import *
LJ.monta('balcao', 200); S = bpy.context.scene; c = S.camera; c.data.type = 'PANO'; c.data.panorama_type = 'EQUIRECTANGULAR'; c.data.dof.use_dof = False; c.location = (0, .7, 1.12); c.rotation_euler = (math.pi / 2, 0, 0)
S.render.resolution_x, S.render.resolution_y = 256, 128; S.render.image_settings.file_format = 'HDR'; S.view_settings.view_transform = 'Raw'; S.view_settings.look = 'None'; render(os.path.abspath(sys.argv[1]))
