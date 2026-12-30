# Créditos do elenco

- Malhas anatômicas de rosto, olhos e cílios do [MakeHuman](https://static.makehumancommunity.org/), em domínio público CC0. A cabeça foi isolada da malha usada em [Gladiador](../../../gladiador/README.md) e adaptada ao esqueleto e às proporções de cada personagem.
- Peitorais adaptados de [Heavy Knight](https://sketchfab.com/3d-models/2343cc4a52be4f1eaa64c995886f8273), de JakeHoughton, e [Viking lamellar armor](https://sketchfab.com/3d-models/297c2536534c4045aa0be028d10d39d4), de nordwar, sob [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.pt-br). Reaproveitados do [Quimera](../../../quimera/assets/README.md), recortados em peças inteiras, redimensionados e presos ao esqueleto do jogo.
- Cavalo com esqueleto e clipes de Quaternius, CC0. Pelagem e malha suavizada vêm do [Rastro Vermelho](../../../rastro-vermelho/).
- Texturas de lã, linho, couro, metal e modelos fotogramétricos de rocha do [Poly Haven](https://polyhaven.com/), CC0. Veja o [inventário compartilhado](../../../shared/assets/README.md).

O arquivo `rosto.glb` é regenerado por `node tests/blender/jornada-do-anel/rosto.mjs` na raiz do projeto.

`jovens.glb` e `pele-jovem.webp` são as cabeças jovens (elfos, hobbits e mulheres). A forma vem dos alvos de idade, sexo e orelha do [MPFB2](https://github.com/makehumancommunity/mpfb2), CC0, aplicados sobre `rosto.glb` pelo UV. A pele parte de `pele.webp` do Gladiador, sem barba, manchas e rugas. Para refazer: `python3 tests/blender/jornada-do-anel/jovens.py <mpfb2/src/mpfb/data>`, com `numpy` e `pillow`.
