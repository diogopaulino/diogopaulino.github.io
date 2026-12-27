# Modelos do playground

Os binários e texturas já estão prontos para os navegadores. O Blender 4.3.2 foi usado fora do site para gerar as peças. Os scripts escrevem nos caminhos dos modelos publicados. Execute apenas o script da família que deseja regerar, em uma árvore de trabalho limpa.

```sh
blender -b --factory-startup -t 2 --python-exit-code 1 -P tests/blender/forest.py
node tests/compact-models.mjs
```

| Script | Resultado |
| --- | --- |
| [forest.py](forest.py) | Coruja com quatro malhas, pivôs para a cabeça e os olhos, tronco, folhas e cogumelos. O mesmo script cria Fobos e Deimos para Orbis. |
| [aventuras.py](aventuras.py) | Sete peças de cenário, com madeiras, metais e cores de vértice. |
| [astrolabio.py](astrolabio.py) | Aros, graduações e ornamentos do cenário de Quimera. |
| [driving.py](driving.py) | Bagageiro, suspensão da moto, alforjes e rosa dos ventos. |
| [water-blender.py](water-blender.py) | Boias de salvamento em dois níveis de detalhe e caneca de Beige Box. |
| [windmill.py](windmill.py) | Estrutura do moinho, rotor separado e balão. |
| [pocket.py](pocket.py) | Frente e verso do Dino de Bolso em três acabamentos, mais as teclas em uma camada transparente. O visor e a estampa são aplicados pelo navegador. |
| [chips.py](../../labs/poker/tools/chips.py) | Render das fichas do Poker. |
| [weave-tray.py](../../labs/xadrez/tools/weave-tray.py) | Textura renderizada de veludo e bordado das bandejas do Xadrez. |
| [Talk](../../labs/english-duo/tools/) | Cidades, elenco, cenários, objetos e mascote do Talk em Cycles. O `pack.py` recorta, comprime em WebP e escreve a posição de cada peça. |
| [compact.py](compact.py) | Versões leves de 13 peças do [acervo](../../labs/shared/assets/README.md). |

## Redução de geometria

O script de compactação lê posições, triângulos, UV e normais do glTF. O modificador Decimate é aplicado a cada primitiva grande. As costuras já estão separadas no arquivo original. O script preserva as peças pequenas e rejeita a simplificação de uma parte quando um limite se desloca mais de 1% de sua maior dimensão. A ordem de colapso das arestas pode variar entre execuções. A verificação compara a estrutura e os dados, sem depender da ordem dos vértices.

Os três controles da vitrine seguem um processo separado. As malhas Draco foram decodificadas fora do site, passaram pela função de simplificação do Blender com razão de 0,105 e voltaram ao GLB com precisão de 15 bits para posições, 11 para normais e 14 para UV. Foram mantidos os blocos de imagem originais. O teste em Node lê as contagens dos acessores e compara os blocos das imagens byte a byte. A validação visual usa o decodificador Draco do próprio app. O script de peças compartilhadas não regrava os controles.
