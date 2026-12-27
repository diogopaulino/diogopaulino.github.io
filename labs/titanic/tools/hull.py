"""Forma do casco do Titanic, em metros.

s = distância à roda de proa (0) até a popa (269,06) · h = altura sobre a quilha.
Medidas: 269,06 m × 28,19 m, calado 10,54 m (Harland & Wolff); alturas dos conveses, chaminés,
mastros e botes lidas do perfil publicado em 1911 e conferidas com o total de 53,3 m quilha–chaminé.
No espaço do app: y = h − 10,54 (0 = linha d'água) e z = 134,53 − s (proa em +z).
"""
import math
import numpy as np

L = 269.06
HB = 14.095
T0 = 10.54
MID = L / 2
DECK = dict(boat=28.9, A=26.0, B=23.25, C=20.5, D=17.6, E=14.5, F=11.8, G=9.3, tank=1.6)
S_FC, S_WELL, S_SUP, S_BEND, S_CEND, S_POOP = 39.8, 54.3, 57.0, 198.0, 220.5, 236.7
FUNNELS = (75.0, 111.4, 148.3, 182.8)
S_BREAK = 141.0
BOATS = {1: 68.6, 3: 79.2, 5: 89.5, 7: 100.3, 9: 168.3, 11: 178.5, 13: 188.6, 15: 198.7}


def ss(a, b, x):
    t = min(1, max(0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)


def sheer(s):
    return 2.8 * max(0, (80 - s) / 80) ** 2 + 1.7 * max(0, (s - 190) / 79) ** 2


def stem(h):
    """Perfil da proa: s do contorno na altura h."""
    a = 1.15 * max(0, 1 - h / 26)
    if h < 7.5:
        k = 1 - h / 7.5
        a += 14.5 * (1 - math.sqrt(max(0, 1 - k ** 2.6)))
    return a


def sternline(h):
    """Perfil da popa: cadaste a 260 m, painel em leque até 269."""
    if h < 17.2:
        return 259.6
    k = min(1, (h - 17.2) / 5.2)
    return 259.6 + (L - 259.6) * (1 - (1 - k) ** 2.0) ** .62


def half(s, h):
    """Meia-boca na estação s e altura h."""
    a, b = stem(h), sternline(h)
    if s <= a or s >= b:
        return 0.0
    u = max(0, min(1, h / 24))
    # entrada (proa) e saída (popa): finas na água, cheias no convés
    Le = 112 - 42 * u ** 1.3
    pe = 1.72 + .75 * u ** 2
    e = min(1, (s - a) / Le)
    f = 1 - (1 - e) ** pe
    Lr = 96 - 34 * ss(8, 20, h)
    r = min(1, (b - s) / Lr)
    q = ss(15.5, 21.5, h)
    g0 = 1 - (1 - r) ** 2.05
    g1 = (1 - (1 - r) ** 2.7) ** .56
    g = g0 * (1 - q) + g1 * q
    y = HB * min(1, f * 1.0) * g
    # fundo: porão com raio de 3 m a meia-nau, seções em V/U nas extremidades
    if h < T0:
        full = ss(18, 96, s) * (1 - ss(176, 246, s))
        R = 3.1
        if h < R:
            k1 = (HB - R + math.sqrt(max(0, R * R - (R - h) ** 2))) / HB
        else:
            k1 = 1
        n = 2.0
        H = T0
        k2 = (1 - (1 - min(1, h / H)) ** n) ** (1 / 1.55)
        y *= k1 * full + k2 * (1 - full)
        y = max(y, .22 if h < 1.2 else 0)
    return y


def P(s, h, side=1, off=0.0):
    """Ponto no costado (coordenadas do app). side = +1 bombordo, −1 boreste."""
    y = half(s, h)
    p = np.array([side * y, h - T0, MID - s])
    if off:
        p = p + normal(s, h, side) * off
    return p


def normal(s, h, side=1):
    d = .25
    a = np.array([side * half(s + d, h), h, -(s + d)]) - np.array([side * half(s - d, h), h, -(s - d)])
    b = np.array([side * half(s, h + d), h + d, -s]) - np.array([side * half(s, h - d), h - d, -s])
    n = np.cross(a, b)
    n /= np.linalg.norm(n) + 1e-9
    return n if n[0] * side > 0 else -n


def bound(s):
    return 21.0 + sheer(s)


def top(s):
    """Borda superior do costado branco."""
    sh = sheer(s)
    fc = DECK['B'] + sh + .12
    well = DECK['C'] + sh + 1.25
    sup = DECK['B'] + sh + .12
    if s < S_WELL:
        t = fc + (well - fc) * ss(S_FC - .2, S_FC + 2.6, s)
        return t + (sup - .1 - t) * ss(S_WELL - 2.6, S_WELL, s)
    if s < S_CEND:
        return DECK['B'] + sh + .02
    t = DECK['B'] + sh + (well - DECK['B'] - sh) * ss(S_CEND, S_CEND + 2.6, s)
    return t + (DECK['B'] + sh + 1.0 - t) * ss(S_POOP - 2.8, S_POOP, s)
