"""Céu de Paris em 19 de outubro de 1901, 14h45: sol a 19,5° de altura, no rumo 227° (SO).

  python3 nuvens.py <labs/santos-dumont/assets/nuvens.webp> [largura] [processos]

As nuvens volumétricas são as de tests/santos-1908/clouds.py; aqui mudam o sol e o campo sorteado.
"""
import re
import sys
import types
from pathlib import Path

fonte = Path(__file__).resolve().parents[1] / 'santos-1908/clouds.py'
codigo = fonte.read_text()
codigo, n = re.subn(r'SUN = np\.array\(\[[^\]]*\]\)', 'SUN = np.array([-.689, .334, .643])', codigo)
assert n == 1
codigo = codigo.replace("__name__ == '__main__'", 'True')
m = types.ModuleType('ceu')
sys.modules['ceu'] = m      # os processos filhos procuram as funções por este nome
exec(compile(codigo, str(fonte), 'exec'), m.__dict__)
