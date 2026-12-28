# Fábrica do lab Santos-Dumont

Os arquivos de `labs/santos-dumont/assets/` saem destes scripts. O site não depende deles: o que vai ao ar é o resultado versionado.

| Saída | Script | O que faz |
| --- | --- | --- |
| `paris.bin.gz`, `relevo.png`, `uso.webp`, `caminhos.webp` | `dados.py` + `cidade.py` | Baixa os mapas do IGN e volta a cidade para 1901: tira o que é posterior, limita as cornijas, redesenha fortificação, pontes e Bois |
| `numero6.glb`, `quatorze.glb`, `demoiselle.glb` | `aeronaves.py` | As três máquinas, em metros |
| `trocadero`, `arco`, `roda`, `galeria`, `hangar`, `invalidos`, `coracao`, `carro` (`.glb`) | `marcos.py` | Monumentos que o voo encontrava, vários já demolidos |
| `fachada*.webp` | `fachadas.py` | Atlas de vãos parisienses: cor, relevo e material |
| `arvores.webp`, `arvores_luz.webp` | `arvores.py` | Plátano, carvalho, castanheiro e choupo em outubro, com luz em seis direções |
| `nuvens.webp` | `nuvens.py` | Panorama de nuvens volumétricas com o sol de 19 de outubro, 14h45 |
| `people/` | `gente.py` | Figuras e movimentos separados de `labs/santos-1908` |
| `voz/` | `voz.py` | Narração das falas de `src/historia.js` |

A Torre Eiffel é montada barra a barra no navegador, em `src/torre.js`.

## Fontes

| Fonte | Uso | Licença |
| --- | --- | --- |
| [BD TOPO e RGE ALTI, IGN](https://geoservices.ign.fr) | prédios, água, vegetação, ruas e relevo | [Licence Ouverte 2.0](https://www.etalab.gouv.fr/licence-ouverte-open-licence/) |
| [My Airships, Alberto Santos-Dumont, 1904](https://archive.org/details/myairships00san) | medidas do Nº 6, ordem dos acontecimentos e falas do piloto, traduzidas e adaptadas | domínio público |
| [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M), vozes `pm_alex` e `pf_dora` | narração sintética | Apache 2.0 |
| [Poly Haven](https://polyhaven.com) (`labs/shared/assets/tex`) | grama, terra, pedra | CC0 |
| `labs/santos-1908` | figuras, árvores e nuvens | ver [a fábrica de lá](../santos-1908/README.md) |

A música do menu é a Gymnopédie nº 1, de Erik Satie (1888, domínio público), tocada por síntese em `src/audio.js`. A fonte de cada curiosidade está no próprio `src/historia.js`.

## Refazer

Python 3.11 com `bpy numpy scipy shapely pillow` e, só para a voz, `kokoro-onnx` e `ffmpeg`, instalados fora do repositório.

```bash
python3 tests/santos-dumont/dados.py <dados>
python3 tests/santos-dumont/cidade.py <dados> labs/santos-dumont/assets
python3 tests/santos-dumont/aeronaves.py labs/santos-dumont/assets
python3 tests/santos-dumont/marcos.py labs/santos-dumont/assets
python3 tests/santos-dumont/fachadas.py labs/santos-dumont/assets
python3 tests/santos-dumont/arvores.py labs/santos-dumont/assets
python3 tests/santos-dumont/nuvens.py labs/santos-dumont/assets/nuvens.webp
python3 tests/santos-dumont/gente.py labs/santos-1908/assets/people labs/santos-dumont/assets/people
python3 tests/santos-dumont/voz.py <kokoro> labs/santos-dumont
node tests/santos-dumont.mjs
```
