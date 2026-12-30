# Modelos do playground

Os binários e texturas já estão prontos para os navegadores. O Blender 4.3.2 foi usado fora do site para gerar as peças. Os scripts escrevem nos caminhos dos modelos publicados. Execute apenas o script da família que deseja regerar, em uma árvore de trabalho limpa.

```sh
blender -b --factory-startup -t 2 --python-exit-code 1 -P tests/blender/forest.py
node tests/compact-models.mjs
```

| Script | Resultado |
| --- | --- |
| [forest.py](forest.py) | Coruja com quatro malhas, pivôs para a cabeça e os olhos, tronco, folhas e cogumelos. |
| [aventuras.py](aventuras.py) | Sete peças de cenário, com madeiras, metais e cores de vértice. |
| [astrolabio.py](astrolabio.py) | Aros, graduações e ornamentos do Castelo Estelar. |
| [driving.py](driving.py) | Bagageiro, alforjes e rosa dos ventos. |
| [water-blender.py](water-blender.py) | Boias de salvamento em dois níveis de detalhe. |
| [pocket.py](pocket.py) | Frente e verso do Dino de Bolso em três acabamentos, mais as teclas em uma camada transparente. O visor e a estampa são aplicados pelo navegador. |
| [room.py](../../labs/poker/tools/room.py) | Sala e mesa do Poker em Cycles, na paisagem e no retrato, e o mapa de luz das cartas e fichas. |
| [weave-tray.py](../../labs/xadrez/tools/weave-tray.py) | Textura renderizada de veludo e bordado das bandejas do Xadrez. |
| [Duo Lang](../../labs/duo-lang/tools/) | Cidades, elenco, cenários, objetos e mascote do Duo Lang em Cycles. O `pack.py` recorta, comprime em WebP e escreve a posição de cada peça. |
| [compact.py](compact.py) | Versões leves de 13 peças do [acervo](../../labs/shared/assets/README.md). |
| [beige-box/](beige-box) | Quarto de 2004 do [Beige Box](../../labs/beige-box/): modelos, impressos, luz assada e GLB comprimido. |
| [neon-rider/](neon-rider) | Moto e piloto, sete veículos e o mobiliário de rua do [Neon Rider](../../labs/neon-rider/). |
| [futebol-de-botao/](futebol-de-botao) | Sala de 1986 do [Futebol de Botão](../../labs/futebol-de-botao/): móveis, impressos e luz assada no Cycles. |
| [truco-locadora/](truco-locadora) | Boteco do [Truco](../../labs/truco/): cena, pessoas e vozes. |
| [quimera/](quimera) | Cabeças, corpos e acessórios do [Quimera](../../labs/quimera/): corte, pose, texturas assadas e máscara de cor. |
| [jurassic/](jurassic) | Animais, fósseis, ninho e a ilha do [Jurassic](../../labs/jurassic/): malha reduzida, texturas assadas, esqueleto e o sobrevoo. |
| [gladiador/](gladiador) | Personagem, roupa, cabelo, atlas de plantas e texturas do [Gladiador](../../labs/gladiador/). |
| [jornada-do-anel/](jornada-do-anel) | Rostos do elenco da [Jornada do Anel](../../labs/jornada-do-anel/): `rosto.mjs` recorta a cabeça adulta e `jovens.py` gera as jovens e a pele lisa. |

## Gladiador

Aulo Vétio é montado em cadeia pelo módulo `bpy` 5 do Python (`pip install bpy numpy scipy opencv-python pillow`). `VIA_WORK` aponta para uma pasta fora do repositório com `mpfb/` (extensão [MPFB2](https://static.makehumancommunity.org/mpfb.html)), `packs/` (pacotes de pele CC0 do MakeHuman), `bvh/` (captura da CMU em BVH), `ph/` (originais do [Poly Haven](https://polyhaven.com)) e uma pasta `out/` vazia. `compacta.mjs` precisa de `@gltf-transform/core`, `extensions`, `functions` e `meshoptimizer`.

```sh
cd tests/blender/gladiador
python corpo.py && python pano.py && python manto.py && python roupa.py && python cabelo.py && python exporta.py
node compacta.mjs $VIA_WORK/out/aulo_bruto.glb ../../../labs/gladiador/assets/aulo.glb
python plantas.py && python cicatriz.py && python texturas.py && python pele.py && python fios.py
```

## Jurassic

`elenco.py` lista cada peça e o ajuste de pose, `preparar.py` reduz a malha e assa as texturas, `rigs.py` e `montar.py` criam o esqueleto e o GLB, `umidade.py` separa dentes, bocas e olhos para o material molhado. `proporcao.py` corrige comprimento e grossura de cada parte do corpo segundo os fósseis e `pele.py` gera as texturas de escama e couro. As esculturas e os escaneamentos de origem não ficam no repositório: autores, licenças e endereços estão em `labs/jurassic/src/creditos.js`. A ilha usa o relevo real da costa do Kauai (USGS 3DEP, domínio público), que `relevo.py` baixa, e a vegetação fotoescaneada do Poly Haven.

```sh
cd tests/blender/jurassic
python relevo.py kauai.npy
python ilha.py <pasta-poly-haven> kauai.npy <saida> mapa      # imagem da tela inicial
python ilha.py <pasta-poly-haven> kauai.npy <saida> retrato   # versão para celular em pé
python ilha.py <pasta-poly-haven> kauai.npy <saida> video 1 240
python ilha.py <pasta-poly-haven> kauai.npy <saida> altomar   # fundo em 360 graus
```

## Neon Rider

As peças são montadas em metros pelo módulo `bpy` do Python (`pip install bpy numpy`), com cor e acabamento por vértice e oclusão assada no canal alfa. Os prédios não estão aqui: a cidade é montada no navegador por `labs/neon-rider/src/city.js`.

```sh
cd tests/blender/neon-rider
python moto.py && python carros.py && python rua.py
```

`malha.py` reúne as formas, a oclusão e o exportador GLB quantizado que os três usam.

## Beige Box

O quarto é montado e iluminado no Blender 5 pelo módulo `bpy` do Python (`pip install bpy numpy opencv-python pillow`). O navegador recebe um GLB, mapas de luz por fonte (dia, noite, teto, luminária, monitor e TV) e panoramas para os reflexos. Os pesos das fontes mudam em tempo real.

`BEIGE_WORK` aponta para uma pasta de trabalho fora do repositório. Os originais do [Poly Haven](https://polyhaven.com) ficam em `$BEIGE_WORK/ph`. `GT` aponta para uma pasta com `@gltf-transform/core`, `@gltf-transform/extensions`, `@gltf-transform/functions`, `meshoptimizer` e `sharp`, usados só nesta ferramenta.

```sh
cd tests/blender/beige-box
A=../../../labs/beige-box/assets
python texturas.py && python recortes.py && node impressos.cjs && python atlas.py
python cena.py && python desdobra.py && python exporta.py && node compacta.mjs $A
python sondas.py dia,noite,teto,mesa,crt,tv 1024 40
python assa.py guia,dia AB 2048 40
python assa.py teto,mesa,noite AB 2048 36
python assa.py crt,tv AB 1024 96
python cobertura.py 2048 && python mapas.py $A
```

| Script | Papel |
| --- | --- |
| `pc.py`, `objetos.py`, `quarto.py`, `cena.py` | Medidas reais em metros: gabinete ATX, monitor de 17", teclado ABNT2, disquete de 3½", CD de 120 mm, móveis e arquitetura. |
| `texturas.py`, `recortes.py`, `impressos.html`, `atlas.py`, `adesivos.py` | Materiais, pôsteres, etiquetas, encartes e serigrafias, com marcas fictícias. |
| `luzes.py`, `assa.py`, `sondas.py` | Uma imagem de irradiância por fonte de luz e os panoramas de reflexo, no Cycles. |
| `cobertura.py`, `mapas.py` | Separa os texels válidos da margem, limpa o ruído no espaço do quarto e grava WebP mais `luz.json`. |
| `teclas-js.py` | Posição de cada tecla para o teclado clicável. |

## Redução de geometria

O script de compactação lê posições, triângulos, UV e normais do glTF. O modificador Decimate é aplicado a cada primitiva grande. As costuras já estão separadas no arquivo original. O script preserva as peças pequenas e rejeita a simplificação de uma parte quando um limite se desloca mais de 1% de sua maior dimensão. A ordem de colapso das arestas pode variar entre execuções. A verificação compara a estrutura e os dados, sem depender da ordem dos vértices.

Os três controles da vitrine seguem um processo separado. As malhas Draco foram decodificadas fora do site, passaram pela função de simplificação do Blender com razão de 0,105 e voltaram ao GLB com precisão de 15 bits para posições, 11 para normais e 14 para UV. Foram mantidos os blocos de imagem originais. O teste em Node lê as contagens dos acessores e compara os blocos das imagens byte a byte. A validação visual usa o decodificador Draco do próprio app. O script de peças compartilhadas não regrava os controles.
