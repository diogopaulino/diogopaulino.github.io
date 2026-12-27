"""Grava labs/beige-box/src/room/teclas.js com o layout do teclado. python teclas-js.py"""
import os, json, teclado as t
p = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../labs/beige-box/src/room/teclas.js')
L = [[k['code'], k['x'], k['y'], k['w'], k['h']] for k in t.K]
open(p, 'w').write('// Gerado por tests/blender/beige-box/teclas-js.py: [code, x, y, largura, altura] em unidades de tecla.\n'
                   f'export const LARGURA = {t.W}, ALTURA = {t.H};\nexport const TECLAS = ' + json.dumps(L, separators=(',', ':')) + ';\n')
