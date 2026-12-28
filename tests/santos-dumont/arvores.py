"""Árvores de Paris em 19 de outubro, para cartões que encaram a câmera.

  python3 arvores.py <labs/santos-dumont/assets>

O desenho e a luz em seis direções são os de tests/santos-1908/trees.py; aqui mudam as espécies, o porte
e a cor de outono. Linhas: plátano, carvalho, castanheiro, choupo-da-lombardia. Colunas: indivíduos,
do mais verde ao mais amarelado.
"""
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'santos-1908'))
import trees as T  # noqa: E402

PAR = dict(platano=dict(trunk=.26, spread=.60, up=.34, first=7, r=.022, lv=6, k=.73, n=40000),
           carvalho=dict(trunk=.18, spread=.70, up=.20, first=7, r=.026, lv=6, k=.74, n=46000),
           castanheiro=dict(trunk=.17, spread=.60, up=.36, first=8, r=.022, lv=6, k=.73, n=50000),
           choupo=dict(trunk=.10, spread=.26, up=1.25, first=8, r=.016, lv=6, k=.82, n=36000))
CASCA = dict(platano=(.17, .15, .11), carvalho=(.06, .05, .04), castanheiro=(.07, .058, .045), choupo=(.09, .08, .06))
VERDE = dict(platano=((.045, .058, .014), (.150, .150, .040)), carvalho=((.032, .046, .013), (.105, .105, .030)),
             castanheiro=((.050, .050, .012), (.165, .120, .030)), choupo=((.070, .080, .014), (.220, .200, .045)))
OUTONO = dict(platano=((.110, .078, .017), (.330, .215, .050)), carvalho=((.085, .046, .015), (.235, .125, .036)),
              castanheiro=((.120, .050, .014), (.320, .150, .038)), choupo=((.170, .130, .020), (.430, .310, .055)))


def folhosa(rnd, kind):
    p, segs, tips = PAR[kind], [], []
    alto = kind == 'choupo'

    def grow(a, d, ln, r, lv):
        for i in range(3):
            d = T.unit(d + rnd.normal(size=3) * .13 + np.array([0, .05 + .12 * alto, 0]))
            b = a + d * ln / 3
            segs.append((a, b, r * (1 - .25 * i / 3)))
            a = b
            if lv >= p['lv'] - 1:
                tips.append((a, d))
        if lv >= p['lv']:
            return
        m = 2 + (rnd.random() < .75)
        a0 = rnd.random() * 6.28
        u, v = T.basis(d, rnd)
        for i in range(m):
            t = a0 + i * 6.283 / m + rnd.normal() * .3
            s = p['spread'] * (.75 + rnd.random() * .5)
            e = T.unit(d * (1 - s * .55) + (u * np.cos(t) + v * np.sin(t)) * s + np.array([0, p['up'] * .28, 0]))
            grow(a, e, ln * p['k'] * (.8 + rnd.random() * .4), r * .54, lv + 1)

    d = T.unit(np.array([rnd.normal() * .05, 1, rnd.normal() * .05]))
    tronco = p['trunk'] if not alto else .72
    for j in range(8):
        u = j / 8
        segs.append((d * tronco * u, d * tronco * (u + .125), p['r'] * (1 + .7 * (1 - u) ** 4) * (1 - .55 * u * alto)))
    u, v = T.basis(d, rnd)
    andares = p['first'] if not alto else 26
    for i in range(andares):
        t = i * (6.283 / p['first'] if not alto else 2.4) + rnd.normal() * .25
        s = p['spread'] * (.35 if i == 0 and not alto else 1.05)
        e = T.unit(d * (1.1 - s * .6) + (u * np.cos(t) + v * np.sin(t)) * s)
        y = tronco - rnd.random() * tronco * .4 if not alto else tronco * (.12 + .88 * i / andares)
        grow(d * y, e, (.16 if not alto else .085) * (.85 + rnd.random() * .3), p['r'] * (.66 if not alto else .3), 2 if not alto else 3)
    P, D = np.array([t[0] for t in tips]), np.array([t[1] for t in tips])
    per = max(6, int(p['n'] / len(P)))
    k = np.repeat(np.arange(len(P)), per)
    n = len(k)
    off = rnd.normal(size=(n, 3)) * np.array([.028, .017, .028]) * (.6 if alto else 1)
    N = T.unit(rnd.normal(size=(n, 3)) * .55 + np.array([0, 1., 0]) + T.unit(off) * .35)
    ax = T.unit(np.cross(N, rnd.normal(size=(n, 3))) + D[k] * .4)
    size = (.0135 if kind != 'choupo' else .0095) * (.7 + .6 * rnd.random(n))
    return segs, P[k] + off, N, ax, size, np.repeat(rnd.random(len(P)), per) * .6 + rnd.random(n) * .4


desenha = T.tree


def arvore(args):
    si, vi = args
    kind = T.SPECIES[si]
    q = (.22, .5, .78, 1.0)[vi]
    T.PAL[kind] = tuple(tuple(a * (1 - q) + b * q for a, b in zip(v, o)) for v, o in zip(VERDE[kind], OUTONO[kind]))
    return desenha(args)


T.SPECIES = ['platano', 'carvalho', 'castanheiro', 'choupo']
T.broadleaf = folhosa
T.tree = arvore
if __name__ == '__main__':
    T.main()
