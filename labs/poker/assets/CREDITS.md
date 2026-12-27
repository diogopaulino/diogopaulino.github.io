# Sala, cartas e fichas

A sala, a mesa e o copo são modelados em [room.py](../tools/room.py) e renderizados em Cycles, com as medidas de [layout.js](../src/layout.js). O couro e a madeira usam as texturas CC0 brown_leather e dark_wooden_planks do Poly Haven. [Fontes e créditos](../../shared/assets/README.md).

- `mesa-wide*.webp` e `mesa-tall*.webp`: a sala vista na paisagem e no retrato
- `luz.bin`: a luz da mesma sala medida sobre a mesa, 128×64 em RGBA half-float, usada nos reflexos das cartas e fichas

As cartas, as figuras e as fichas são desenho próprio em canvas ([faces.js](../src/faces.js)).
