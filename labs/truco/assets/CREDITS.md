# Boteco, pessoas e vozes

A cena é renderizada em Cycles por [tests/blender/truco-locadora](../../../tests/blender/truco-locadora/), com as medidas de [layout.js](../src/layout.js).

| O quê | Origem | Licença |
| --- | --- | --- |
| Pessoas | [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox) | MIT, © Microsoft Corporation |
| Vozes | [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M), vozes sintéticas em português | Apache 2.0 |
| Cadeira, TV, caixa registradora, jarra, planta, bancos e texturas de madeira, azulejo e piso | [Poly Haven](https://polyhaven.com) | CC0 |
| Letreiros e rótulos | Desenho próprio, com fontes do [Google Fonts](https://fonts.google.com) | OFL |

- `boteco-wide*.webp` e `boteco-tall*.webp`: a sala na paisagem e no retrato
- `gente-*.webp` e `gente.json`: expressões e mãos de cada um, com a posição na imagem
- `luz.bin`: luz da mesma sala medida sobre a mesa, 128×64 em RGBA half-float
- `voz/`: uma faixa por pessoa e o índice das falas

As cartas são desenho próprio em canvas ([faces.js](../src/faces.js)). Copos, garrafas e mesa são modelados para a cena. Marcas e rótulos são inventados.
