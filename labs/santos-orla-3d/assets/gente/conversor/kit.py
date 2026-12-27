"""Esqueleto do kit gfx/human (17 ossos): mesma ordem e mesmas posições de repouso."""
import numpy as np

BONES = [
    ('hips', -1, 0, 0.96, 0), ('spine', 0, 0, 1.08, 0), ('chest', 1, 0, 1.26, 0), ('neck', 2, 0, 1.47, 0.005), ('head', 3, 0, 1.55, 0.012),
    ('armL', 2, 0.188, 1.425, 0), ('foreL', 5, 0.2, 1.14, 0), ('handL', 6, 0.205, 0.885, 0.008),
    ('armR', 2, -0.188, 1.425, 0), ('foreR', 8, -0.2, 1.14, 0), ('handR', 9, -0.205, 0.885, 0.008),
    ('thighL', 0, 0.09, 0.915, 0), ('shinL', 11, 0.095, 0.5, 0.004), ('footL', 12, 0.095, 0.085, -0.008),
    ('thighR', 0, -0.09, 0.915, 0), ('shinR', 14, -0.095, 0.5, 0.004), ('footR', 15, -0.095, 0.085, -0.008)
]
NAMES = [b[0] for b in BONES]
B = {n: i for i, n in enumerate(NAMES)}
REST = {b[0]: np.array(b[2:5], dtype=np.float64) for b in BONES}
PARENT = [b[1] for b in BONES]

# direção da mão em repouso no kit (punho → ponta dos dedos), lado esquerdo
HAND_DIR = np.array([-0.032, -0.994, 0.103])
SHOULDER_Y = REST['armL'][1]
HIP_Y = REST['thighL'][1]
ANKLE_Y = REST['footL'][1]


def trunk_weights(y):
    """Perfil de pesos do tronco do kit (figure.js → trunkW) na altura y."""
    if y < 1.0:
        return {'hips': 1.0}
    if y < 1.12:
        t = (1.12 - y) / 0.12
        return {'hips': t, 'spine': 1 - t}
    if y < 1.26:
        t = (1.26 - y) / 0.14
        return {'spine': t, 'chest': 1 - t}
    return {'chest': 1.0}
