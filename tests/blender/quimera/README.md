# Quimera

Gera as peças de `labs/quimera/assets/` com o módulo `bpy` do Python (`pip install bpy numpy scipy pillow`). Rode numa pasta de trabalho com `glb/<8 primeiros caracteres do id>.glb` (Sketchfab, endereços em `labs/quimera/assets/README.md`) e `ph/<nome>/` (Poly Haven, glTF em 2k).

| Ordem | Script | Papel |
| --- | --- | --- |
| 1 | `preparar.py <fonte>` | Aplica pose e escala em metros e grava `prep/<fonte>.blend`. A lista fica em `fontes.py`. |
| 2 | `guias.py` e `cowboy.py` | Medem o eixo das empunhaduras originais e dobram o esqueleto do caubói. |
| 3 | `corpo.py <nome>` e `cabeca.py <nome>` | Cortam no pescoço, dobram o braço, fecham a mão na pega e devolvem os encaixes usados em `src/config.js`. |
| 4 | `cetro_sabre.py` | Cajado e sabre, de malhas densas. |
| 5 | `assar.py <nome>[:faces[:pixels]]` | Reduz a malha, abre uma UV única e assa cor, normal, AO, rugosidade, metal e a máscara da tinta. |
| 6 | `acessorios.py` | Demais acessórios, com a origem na pega. |
| 7 | `instalar.sh` | Copia `out/` para os nomes do lab. |

A máscara de tecido viaja no canal de emissão do glTF, com a luminância média em `emissiveFactor.r`. O `src/figure.js` tira os dois do material e usa para trocar a cor.

Depois de `instalar.sh`, `luvas.py ../../../labs/quimera/assets` clareia as luvas do mago e do pirata. Rode uma vez só por GLB novo: o script age sobre o couro escuro original.
