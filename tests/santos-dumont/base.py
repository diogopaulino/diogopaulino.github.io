"""Atalhos comuns aos modelos do Santos-Dumont, sobre as formas de tests/blender/neon-rider/malha.py.

O segundo canal de UV leva a família do material, que o navegador usa para somar grão e trama:
  0 liso, 10 seda envernizada, 11 vime, 12 pinho, 13 bambu, 14 latão, 15 aço e ferro, 16 pedra, 17 zinco,
  18 vidro, 19 couro, 20 tijolo, 21 ouro, 22 borracha
"""
import math
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(RAIZ / 'tests/blender/neon-rider'))
import malha as M  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402

M.LUZ.update(seda=10, vime=11, pinho=12, bambu=13, latao=14, aco=15, pedra=16, zinco=17, vidro=18, couro=19, tijolo=20, ouro=21, borracha=22)
Mat = M.Mat
SAIDA = Path(sys.argv[-1]) if len(sys.argv) > 1 else RAIZ / 'labs/santos-dumont/assets'

SEDA = Mat('e6d9b4', .52, 0, 'seda')
SEDA14 = Mat('ece5d2', .6, 0, 'seda')
PINHO = Mat('c79a5e', .55, 0, 'pinho')
FREIXO = Mat('a8743f', .5, 0, 'pinho')
BAMBU = Mat('c9a452', .42, 0, 'bambu')
VIME = Mat('b98a4e', .75, 0, 'vime')
VIMEE = Mat('7d5629', .7, 0, 'vime')
LATAO = Mat('c99b45', .26, 1, 'latao')
COBRE = Mat('b8693f', .3, 1, 'latao')
ACO = Mat('8b8d90', .36, 1, 'aco')
ACOE = Mat('3a3a3c', .45, .9, 'aco')
ALU = Mat('b9bcbf', .34, 1, 'aco')
FERRO = Mat('26262a', .55, .7, 'aco')
COURO = Mat('4a2c19', .5, 0, 'couro')
BORR = Mat('d8cfb9', .7, 0, 'borracha')
TINTA = Mat('14110f', .7, 0, 'nada')

n_ = [0]
def nm(p='o'):
    n_[0] += 1
    return f'{p}{n_[0]}'

def vara(a, b, r, mat=PINHO, lados=6, r2=None):
    return M.tubo(nm('v'), [a, b], r, mat, lados, raios=[r, r2 if r2 is not None else r])

def curva(pts, r, mat, lados=6, suave=4):
    return M.tubo(nm('c'), pts, r, mat, lados, suave)

def cx(c, t, mat, ch=0.0, rot=None, seg=2):
    return M.caixa(nm('b'), c, t, mat, ch, seg, rot)

def cil(a, b, r, mat, seg=20, ch=0.0):
    """Cilindro entre dois pontos, com quina chanfrada."""
    a, b = Vector(a), Vector(b)
    L = (b - a).length
    ch = min(ch, r * .5, L * .4)
    perfil = [(0, 0), (0, r - ch), (ch, r), (L - ch, r), (L, r - ch), (L, 0)] if ch else [(0, 0), (0, r), (0, r), (L, r), (L, r), (L, 0)]
    return torno(perfil, mat, a, b - a, seg)

def torno(perfil, mat, centro=(0, 0, 0), eixo=(0, 0, 1), seg=24, fechado=False, vinco=35):
    ob = M.torno(nm('t'), perfil, mat, seg, (0, 0, 0), 'z', fechado)
    q = Vector((0, 0, 1)).rotation_difference(Vector(eixo).normalized())
    ob.data.transform(Matrix.Translation(Vector(centro)) @ q.to_matrix().to_4x4())
    ob.data.shade_smooth()
    return M.vinco(ob, vinco)

def pano(grade, mat, esp=.004, sub=0, liso=True):
    ob = M.painel(nm('p'), grade, mat, esp, sub)
    if not liso:
        ob.data.shade_flat()
    return M.vinco(ob, 40)

def letras(frase, tam, mat, matriz, ext=.001):
    return M.texto(nm('l'), frase, tam, mat, matriz, ext)

def roda(c, r, mat_pneu=BORR, raios=36, largura=.045, eixo_l=.12):
    """Roda de bicicleta: pneu claro, aro, cubo e raios tangentes. Eixo em X."""
    c = Vector(c)
    rp = largura / 2
    obs = [torno([(math.cos(t) * rp, r - rp + math.sin(t) * rp) for t in [k * 6.2832 / 10 for k in range(10)]], mat_pneu, c, (1, 0, 0), 40, True, 80)]
    ra = r - largura * 1.05
    obs.append(torno([(-rp * .7, ra + .012), (-rp * .5, ra - .008), (rp * .5, ra - .008), (rp * .7, ra + .012)], ACO, c, (1, 0, 0), 40, True))
    obs.append(cil(c - Vector((eixo_l / 2, 0, 0)), c + Vector((eixo_l / 2, 0, 0)), .022, ACO, 12, .004))
    for k in range(raios):
        t = k * 6.2832 / raios
        s = 1 if k % 2 else -1
        t2 = t + (.9 if k % 4 < 2 else -.9)
        obs.append(vara(c + Vector((s * eixo_l * .38, math.cos(t2) * .022, math.sin(t2) * .022)), c + Vector((0, math.cos(t) * ra, math.sin(t) * ra)), .0016, ACO, 3))
    return obs
