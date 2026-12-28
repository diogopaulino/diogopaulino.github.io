# Créditos — gente da orla

## Microsoft Rocketbox Avatar Library

Os 18 avatares de `gente/` (malha, pesos e texturas) derivam da **Microsoft Rocketbox Avatar
Library**, publicada pela Microsoft sob licença MIT.

- Repositório: https://github.com/microsoft/microsoft-rocketbox (commit `0943055`)
- Artigo: Gonzalez-Franco, M. et al. "The Rocketbox library and the utility of freely available
  rigged avatars." *Frontiers in Virtual Reality*, 2020. DOI 10.3389/frvir.2020.561558

| id | avatar de origem | roupa |
| --- | --- | --- |
| `visitante` | Male_Adult_01 | polo alvinegra listrada, bermuda preta, chinelo branco |
| `h1` | Male_Adult_16 | camiseta azul, jeans, tênis |
| `h2` | Male_Adult_09 | camiseta preta, jeans, tênis |
| `h3` | Male_Adult_12 | jaqueta jeans, camiseta branca, jeans, tênis |
| `h4` | Male_Adult_14 | camisa cinza, calça cáqui, sapato |
| `h5` | Sports_Male_01 | sunga preta com faixas brancas, descalço |
| `h6` | Sports_Male_04 | regata azul, short branco, tênis de corrida |
| `h7` | Sports_Male_03 | camisa de futebol alvinegra, calção, chuteira |
| `m1` | Female_Adult_17 | camiseta verde, jeans claro, sapatilha |
| `m2` | Female_Adult_08 | camiseta cinza, jeans, bota curta |
| `m3` | Female_Adult_03 | regata roxa, calça preta, sapatilha |
| `m4` | Female_Party_02 | blusa estampada, minissaia preta, sandália |
| `m5` | Sports_Female_01 | biquíni, descalça |
| `m6` | Sports_Female_02 | regata cinza, calça esportiva preta, tênis |
| `m7` | Female_Adult_02 | suéter branco, saia jeans, sapato de salto |
| `c1` | Male_Child_02 | camiseta laranja, bermuda cargo, sandália |
| `c2` | Female_Child_01 | camiseta rosa, jeans claro, tênis |
| `c3` | Male_Child_01 | moletom azul, jeans, tênis |

Os dois cães de `caes/` vêm da mesma biblioteca (`Assets/Animals`), sob a mesma licença:

| id | modelo de origem |
| --- | --- |
| `beagle` | Dog_Beagle_01 |
| `pastor` | Dog_GermanShepard_01 |

Oito raças foram esculpidas por `conversor/racas.py` sobre essas duas malhas (proporções, focinho,
orelhas, cauda, pelo e pelagem pintada): `labrador`, `chocolate`, `salsicha`, `pug` e `poodle` a partir
do beagle; `caramelo`, `husky` e `collie` a partir do pastor.

Neles o esqueleto de 34 ossos foi reduzido a 17 (quadril, peito, pescoço, cabeça, cauda e
quatro pernas de três segmentos), com dois níveis de detalhe menores (≈ 1100 e ≈ 380
triângulos) e a textura de cor reduzida a 512² em WebP.

### O que foi alterado

- Só a malha `hipoly` e as texturas de cor (e o mapa de normais do visitante) foram usadas;
  blendshapes, mapas especulares e os demais avatares ficaram de fora.
- A malha foi reposta da pose em A para o esqueleto de 17 ossos do kit `gfx/human` (braços
  caídos, proporções de tronco, braços e pernas do kit, altura normalizada), e os pesos dos 80
  ossos originais foram somados nesses 17, com 2 ossos por vértice.
- As normais foram recalculadas; o interior da boca foi removido.
- Dois níveis de detalhe menores (≈ 2600 e ≈ 700 triângulos) foram gerados por decimação.
- As texturas de corpo, cabeça e cabelo (2048² cada, TGA) foram reunidas num atlas e reduzidas
  a 1024² (visitante) ou 512² (multidão), em WebP.
- O visitante foi repintado (listras alvinegras, bermuda preta com a onda do calçadão), trocou o tênis e as canelas pelas
  pernas descalças do `h5` e ganhou um chinelo de borracha branca modelado por `conversor/santista.py`; a sunga do `h5` perdeu a marca.
- Tudo foi gravado num formato binário próprio (`.bin`, descrito em `avatars.js`).

O passo a passo e os scripts estão em `gente/conversor/`.

- `movimento.bin` reúne 57 tomadas de captura de movimento da mesma biblioteca
  (`Assets/Animations`): andar, correr, esperar, conversar, usar o celular, sentar. Foram
  transferidas para os 17 ossos, cortadas em laço e gravadas em quatérnios (`conversor/movimento.py`).

### Licença (texto original)

```
MIT License

Copyright (c) 2020 Microsoft

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## meshoptimizer

A decimação dos níveis de detalhe usa o **meshoptimizer** 1.3 (https://github.com/zeux/meshoptimizer),
de Arseny Kapoulkine, licença MIT. É ferramenta de conversão: nenhum código dele vai ao ar.

```
MIT License

Copyright (c) 2016-2026 Arseny Kapoulkine

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Esculturas (`../esculturas/`)

Os corpos das estátuas e dos bustos saem dos avatares da mesma Rocketbox (MIT), posados, esculpidos
e reduzidos por `conversor/estatuas.py`. A pose, a roupa e a proporção seguem fotos dos monumentos;
as feições são genéricas, nenhum rosto é retrato.

Quatro peças partem de modelos livres do Sketchfab, reduzidos e repintados por `conversor/livres.py`:

| peça | modelo | autor | licença |
| --- | --- | --- | --- |
| `sapo` | [ニホンヒキガエル ♀ Japanese Toad, Bufo j. japonicus](https://sketchfab.com/3d-models/6b447a7d43f64559ad0b2bc05510af73) | ffishAsia-and-floraZia | CC BY 4.0 |
| `leao` | [Plastic Toy Lion RAWscan](https://sketchfab.com/3d-models/a03d5fcba1fe425abc29f0c8c7ca45ac) | spogna | CC BY 4.0 |
| `onca` | [jaguar](https://sketchfab.com/3d-models/91c61c329d2a4668816f81f08dfcd492) (posta sentada) | Ear.Rodriguez | CC BY 4.0 |
| `canhao` | [Cannon](https://sketchfab.com/3d-models/84d7315b51c9473cb3cfd1501a5e5e03) | longtail | CC BY 4.0 |
