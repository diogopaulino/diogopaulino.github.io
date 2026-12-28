# Fábrica do lab Santos, 1908

Os arquivos de `labs/santos-1908/assets/` saem destes scripts. O site não depende deles: o que vai ao ar é o resultado versionado.

| Saída | Script | O que faz |
| --- | --- | --- |
| `assets/people/` | `build_people.py` + `build_clips.py` + `pack.mjs` | 21 figuras com corpo anatômico, roupa de época, atlas de textura e os clipes de movimento |
| `assets/tex/` | `surfaces.py` | Tijolo, granito, zinco, costado rebitado, juta, convés, telhas e cal, em mapas PBR que se repetem |
| `assets/props.bin` | `props.mjs` | Barril, caixote, cesto e balde do Poly Haven com malha simplificada |
| `assets/**/512/` | `low.mjs` | Versões do modo leve: texturas de 512 px e pessoas sem o nível de malha mais pesado |
| `assets/relevo.png` | `relief.py` | Relevo real de 31 × 31 km em volta do porto |
| `assets/arvores.webp`, `assets/arvores_luz.webp` | `trees.py` | 16 árvores crescidas galho a galho (mata, palmeira, mangue), com a luz gravada em seis direções |
| `mapa.svg` | `mapa.mjs` | Contorno dos continentes do prólogo |
| `assets/nuvens.webp` | `clouds.py` | Panorama de nuvens volumétricas com o sol de 18 de junho, 9h30 |

## Fontes

| Fonte | Uso | Licença |
| --- | --- | --- |
| [MakeHuman](https://github.com/makehumancommunity/makehuman) e [MPFB2](https://github.com/makehumancommunity/mpfb2) | malha base, alvos de idade, etnia e peso, esqueleto e olhos | assets CC0 |
| [humanforge](https://github.com/abdulrehman043/humanforge), pasta `assets/human` | peles, cabelos, roupas e calçados da comunidade MakeHuman já convertidos | CC0 |
| [CMU Graphics Lab Motion Capture Database](http://mocap.cs.cmu.edu), em BVH por [una-dinosauria/cmu-mocap](https://github.com/una-dinosauria/cmu-mocap) | caminhada, espera, conversa, aceno, varrição, carga | uso livre. O projeto recebeu apoio da NSF EIA-0196217 |
| [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) (SRTM/NASA) | relevo | domínio público |
| [Natural Earth](https://www.naturalearthdata.com) 1:110m, pelo pacote [world-atlas](https://github.com/topojson/world-atlas) | mapa | domínio público |
| [Poly Haven](https://polyhaven.com) (`labs/shared/assets/tex`) | grão fotográfico das superfícies | CC0 |

Chapéus, saias, estampas, barbas e sujeira de roupa são desenhados em `cloth.py`. O elenco está em `cast.py`.

## Refazer

Python 3.11+ com `numpy scipy pillow trimesh embreex` e Node com `meshoptimizer`, instalados fora do repositório.

```bash
python3 -I tests/santos-1908/surfaces.py labs/shared/assets/tex labs/santos-1908/assets/tex
python3 -I tests/santos-1908/clouds.py labs/santos-1908/assets/nuvens.webp
python3 -I tests/santos-1908/trees.py labs/santos-1908/assets
python3 -I tests/santos-1908/relief.py --list            # tiles z/x/y a baixar de elevation-tiles-prod/terrarium
python3 -I tests/santos-1908/relief.py <tiles> labs/santos-1908/assets/relevo.png
python3 tests/santos-1908/build_people.py <mpfb2/src/mpfb/data> <humanforge/assets/human> <makehuman/data/eyes/low-poly> <bruto>
python3 -I tests/santos-1908/build_clips.py <cmu-mocap/data> <bruto>
node tests/santos-1908/pack.mjs <bruto> labs/santos-1908/assets/people <node_modules/meshoptimizer/index.js>
node tests/santos-1908/props.mjs labs/shared/assets/models labs/santos-1908/assets/props.bin <node_modules/meshoptimizer/index.js>
node tests/santos-1908/mapa.mjs <node_modules com world-atlas e topojson-client> labs/santos-1908/mapa.svg
node tests/santos-1908/low.mjs labs/santos-1908/assets <node_modules/meshoptimizer/index.js>   # por último
```

`build_people.py` aceita nomes no fim (`jm1 jf2`) para refazer só algumas figuras. `build_clips.py` precisa rodar antes de `pack.mjs`. Para trocar só os movimentos, sem refazer as figuras: `node tests/santos-1908/swap.mjs <bruto> labs/santos-1908/assets/people <node_modules/meshoptimizer/index.js>`.
