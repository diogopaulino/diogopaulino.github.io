# Assets compartilhados dos labs

A biblioteca reúne céus HDR, texturas PBR e objetos fotogramétricos usados pelos labs 3D via [`../gfx/assets.js`](../gfx/assets.js). O Piano também reutiliza o albedo de 512 px de `dark_wooden_planks` no gabinete. As [fotografias de exemplo](../../image-editor/samples/README.md) têm créditos próprios.

| Pasta | Conteúdo | Origem | Licença |
| --- | --- | --- | --- |
| `hdri/` | 5 céus HDR equirretangulares, 1k (`.hdr`) | [Poly Haven](https://polyhaven.com/hdris) | CC0 1.0 |
| `tex/<nome>/` | 31 conjuntos PBR tileáveis, 1k: `diff.jpg` (albedo), `nor.jpg` (normal OpenGL), `arm.jpg` (AO · rugosidade · metal) | [Poly Haven](https://polyhaven.com/textures) | CC0 1.0 |
| `models/<nome>/` | 37 modelos glTF 1k (`.gltf` + `.bin` + `textures/`) | [Poly Haven](https://polyhaven.com/models) | CC0 1.0 |
| `models/fox/Fox.glb` | Raposa com esqueleto e 3 clipes | [Khronos glTF Sample Assets](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/Fox) | Modelo: CC0 1.0 (PixelMannen) · Rig e animação: CC BY 4.0 (tomkranis) · Conversão glTF: CC BY 4.0 (AsoboStudio, scurest) |

O nome de cada pasta é o identificador do asset no Poly Haven (`https://polyhaven.com/a/<nome>`).

## Planetas

Os mapas dos planetas ficam no [Helios](../../helios/assets/README.md), com as fontes de cada um. O [Lunar Lander](../../lander/assets/earth.webp) usa uma cópia reduzida do [Blue Marble](https://svs.gsfc.nasa.gov/2915/), da NASA, para desenhar um disco de 76 px.

## Processamento

- Resolução 1k em tudo: é o ponto em que a textura ainda segura um close em terceira pessoa e o conjunto
  inteiro cabe em ~80 MB.
- Os JPEG foram recomprimidos com qualidade 68 (`sips -s format jpeg -s formatOptions 68`), o que corta o
  peso pela metade sem artefato visível em albedo, normal ou `arm`.
- No perfil leve ou com economia de dados, o carregador usa as cópias de 512 × 512 em `tex/<nome>/512/`. O albedo é WebP e os mapas de dados são JPEG 4:4:4 para preservar a resolução dos canais. Inclua as três cópias ao adicionar um conjunto. Os modelos seguem a mesma regra em `models/<nome>/textures/512/`: com os mapas de 1024 px, um cenário cheio ocupava centenas de MB no iPhone e o Safari encerrava a página.
- Geometria e `.gltf` estão como vieram do Poly Haven.

## Como adicionar um asset

1. Baixe do Poly Haven em 1k (HDRI `.hdr`; textura `Diffuse` + `nor_gl` + `arm` em JPG; modelo em glTF).
2. Salve seguindo o layout acima, com os nomes `diff.jpg` / `nor.jpg` / `arm.jpg` no caso de textura.
3. Recomprima os JPEG e registre o nome em `TEXTURE_SETS`, `MODELS` ou `HDRIS` em `gfx/assets.js`.
4. Acrescente a origem e a licença nesta tabela se não for Poly Haven.

## Referências de modelagem

- [Muretas da Ponta da Praia, Prefeitura de Santos](https://www.santos.sp.gov.br/?q=noticia%2Fmuretas-acompanham-andancas-e-vida-de-santistas). Usei a fotografia de Isabela Carrari como referência para os vãos, pilares e molduras da balaustrada. As medidas da malha são aproximadas.
- [Kasato Maru no cais, acervo reproduzido pelo Novo Milênio](https://www.novomilenio.inf.br/santos/fotos088.htm). A foto da popa orientou a inscrição sobre o casco e a disposição das espias. A tipografia e as voltas de cabo são interpretações procedurais.

As fotos serviram apenas de referência. Não estão no repositório nem são carregadas pelos labs.

## Quarto do Beige Box

O [Beige Box](../../beige-box/) embute em `quarto.glb` cópias reduzidas de itens CC0 do [Poly Haven](https://polyhaven.com):

- Modelos: `alarm_clock_01`, `boombox`, `cardboard_box_01`, `ceiling_fan`, `desk_lamp_arm_01`, `football`, `postcard_set_01`, `rubber_duck_toy`, `side_table_01`, `small_wooden_table_01`, `stationery_supplies`, `television_02`, `throw_pillows_01` e `wooden_display_shelves_01`.
- Texturas: `cherry_veneer`, `cotton_jersey`, `curly_teddy_natural`, `fabric_pattern_05`, `herringbone_parquet`, `hessian_380` e `white_maple_veneer`.
- HDRIs, em recortes para a janela, o papel de parede do PC, os pôsteres e as fotos: `bismarckturm_hillside`, `cobblestone_street_night`, `illovo_beach_balcony`, `residential_garden`, `rooftop_night`, `shanghai_bund` e `umhlanga_sunrise`.

Gabinete, monitor, teclado, celular, console, impressora, móveis, impressos e demais peças foram modelados para o lab. As marcas são fictícias.

## Arte e versões leves

- A [documentação de modelagem](../../../tests/blender/README.md) reúne os arquivos do Blender para a coruja e os adereços, além das instruções de regeneração. Os GLTF leves em `models` usam os materiais e os mapas dos respectivos modelos originais.
- O Pomodoro usa [um vale ao amanhecer](../../pomodoro/vale.webp). A imagem foi gerada com IA para essa interface e convertida para WebP.
