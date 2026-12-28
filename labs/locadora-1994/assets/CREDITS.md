# Loja, fregueses, capas e vozes

Tudo é renderizado em Cycles por [tests/blender/truco-locadora](../../../tests/blender/truco-locadora/), com as medidas de [layout.js](../src/layout.js).

| O quê | Origem | Licença |
| --- | --- | --- |
| Pessoas | [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox) | MIT, © Microsoft Corporation |
| Vozes | [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M), vozes sintéticas em português | Apache 2.0 |
| Caixa registradora, TV, luminária, planta, prancheta, grampeador, madeira do tampo e fundos das capas | [Poly Haven](https://polyhaven.com) | CC0 |
| Letreiros, cartazes e títulos | Desenho próprio, com fontes do [Google Fonts](https://fonts.google.com) | OFL |

- `balcao*.webp` e `parede*.webp`: as duas vistas da loja
- `gente/` e `gente.json`: cada freguês de pé, dez quadros de rosto e a passada, com a posição na imagem
- `capas/`: capa e lombada de cada filme, lado a lado
- `luz.bin`: luz da loja medida sobre o tampo, 128×64 em RGBA half-float
- `voz/`: uma faixa por pessoa e o índice das falas

Os filmes, as distribuidoras e a locadora são inventados.
