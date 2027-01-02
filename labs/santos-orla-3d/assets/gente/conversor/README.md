# Conversor Rocketbox → esqueleto do kit

Refaz os arquivos de `gente/` (`<id>.bin`, `<id>.webp`, `visitante-n.webp`, `index.json`) a partir dos
avatares originais. Só roda fora do site: nada daqui vai ao ar.

Precisa de Python 3 com `numpy` e `Pillow`, `git` e um compilador C++ (para o meshoptimizer).

## Passos

Trabalhe numa pasta fora do repositório do site (os originais somam ~860 MB):

```sh
CONV=/caminho/do/site/labs/<lab>/gente/conversor
mkdir gente-conv && cd gente-conv

# 1. só os FBX e as texturas de cor dos 18 avatares (clone parcial e esparso; sem LFS)
GIT_LFS_SKIP_SMUDGE=1 git clone --depth 1 --filter=blob:none --sparse \
    https://github.com/microsoft/microsoft-rocketbox rocketbox
python3 -I $CONV/lote.py --padroes | git -C rocketbox sparse-checkout set --no-cone --stdin

# 2. decimador (meshoptimizer 1.3, MIT) como biblioteca
git clone --depth 1 https://github.com/zeux/meshoptimizer
g++ -O2 -shared -fPIC -o libmeshopt.so meshoptimizer/src/*.cpp

# 3. converte tudo (≈ 1 min 40 s) e escreve index.json na pasta gente/
MESHOPT_LIB=$PWD/libmeshopt.so python3 -I $CONV/lote.py rocketbox $CONV/..

# 3b. roupa do visitante na pegada santista (regrava visitante.* e a sunga do h5; ≈ 5 s)
python3 -I $CONV/santista.py $CONV/..

# 4. movimento capturado (escreve movimento.bin; ≈ 7 s)
git -C rocketbox sparse-checkout add Assets/Animations/all_animations_max_motextr_xy Assets/Animations/all_animations_max_motextr_static
python3 -I $CONV/movimento.py rocketbox $CONV/../movimento.bin

# 5. raças de cães esculpidas sobre os dois cães da biblioteca (≈ 5 s cada)
MESHOPT_LIB=$PWD/libmeshopt.so python3 -I $CONV/racas.py rocketbox/Assets/Animals $CONV/../../caes
```

Para refazer só alguns, acrescente os ids no fim (`… lote.py rocketbox $CONV/.. h3 m4`). A saída é
determinística: os mesmos originais dão os mesmos bytes.

A lista de avatares (id, pasta de origem, sexo, faixa etária, pele, roupa) fica em `GENTE`, no
`lote.py`. Para trocar ou acrescentar gente, edite a lista, rode `--padroes` de novo e reconverta.
Um avatar só: `python3 -I converte.py <pasta do avatar> <id> <saída> [--heroi] [--crianca]`.

## O que cada arquivo faz

| Arquivo | Papel |
| --- | --- |
| `fbx.py` | leitor mínimo de FBX binário 7.x (nós, objetos, conexões) |
| `rocket.py` | malha, UV, normais, materiais, 80 ossos e pesos de um avatar, em metros |
| `kit.py` | os 17 ossos do kit (`gfx/human`), na mesma ordem e posição de repouso |
| `repoe.py` | repõe a malha sobre o esqueleto do kit e soma os pesos nos 17 ossos |
| `visivel.py` | acha os triângulos da cabeça que nunca aparecem (dentes, língua, fundo da boca) |
| `malha.py` | normais suaves, vértices finais, LODs (meshoptimizer), olhos e normais do LOD de longe |
| `atlas.py` | corpo + cabeça + cabelo num atlas só, com sangria e redução |
| `gnt.py` | escreve o `.bin` (formato GNT1, descrito também em `avatars.js`) |
| `converte.py` | um avatar do começo ao fim |
| `lote.py` | o conjunto todo + `index.json` |
| `santista.py` | veste o visitante: polo listrada, bermuda, pés descalços e chinelo |

## Como a conversão funciona

1. **Leitura.** O FBX traz uma malha só (`hipoly`, 6,6–9,9 mil triângulos, pose em A, 80 ossos).
   Os níveis `midpoly`/`lowpoly` citados no README da biblioteca são só nomes de camada: a
   geometria deles não vem no arquivo, então os LODs são decimados aqui.
2. **Reposição** (`repoe.py`). Escala global para o ombro cair a 1,425 m. Tronco, pescoço e
   cabeça passam por um empeno suave (altura quadril→ombro do kit, largura limitada a ±8–10 %).
   Braços e pernas são afins por segmento, ancorados nas articulações do kit:
   `x' = T + R·S·(x − J)`, com `S` esticando só ao longo do osso (comprimento do kit ÷ comprimento
   original) e `R` levando a direção original à do kit. A mistura entre segmentos usa os pesos do
   esqueleto completo (clavículas, torção), em duas fases: escala linear, depois quatérnios duais
   nas partes rígidas — é o que mantém o ombro cheio ao baixar o braço da pose A. O pé fica com a
   sola plana em y = 0 e a abertura lateral reduzida.
3. **Pesos.** Dedos → mão, dedos do pé → pé, clavícula → peito, as três vértebras → quadril /
   coluna / peito pelo perfil do kit, ossos da face → cabeça. Ficam os 2 maiores, renormalizados
   (no visitante, 0,7 % do peso em média fica de fora).
4. **Normais.** Recalculadas na pose nova, ponderadas pelo ângulo, por ponto soldado: contínuas
   através das costuras de UV e da emenda corpo/cabeça, mantendo as arestas duras do original.
5. **LODs.** 0 = original sem o interior da boca (teto de 8400 triângulos na multidão);
   1 ≈ 2600; 2 ≈ 700. A decimação não colapsa através de costuras de UV. Olhos, cartões de cabelo
   e corpo têm cota separada; no LOD 2 a cabeça é medida ampliada 2,3×, os cartões de cabelo saem
   (fica a calota pintada), cada olho vira um leque de 6 triângulos e as normais são refeitas
   sobre a malha decimada.
6. **Textura.** Atlas 2048² (corpo 62,5 % da largura, cabeça e cabelo empilhados no resto),
   reduzido a 1024² (visitante) ou 512² (multidão), WebP. O alfa só existe onde há cartão de cabelo.
   Retoque à mão no `h2.webp`: a estampa original do peito e da barra foi apagada, porque a tinta
   da camisa (corpo.js) a transformava em mancha.

## Medidas

O kit tem 0,325 m do ombro ao alto da cabeça; gente de verdade tem mais. Por isso a malha
convertida passa de 1,75 m na escala do esqueleto: `topo` (no cabeçalho e no `index.json`) é
essa altura, e a escala em cena é `altura desejada ÷ topo`. `alturaReal` é a altura do avatar
original (homens 1,80 m, mulheres 1,72 m, crianças 1,43–1,44 m).

## Esculturas

- `python3 -I estatuas.py <rocketbox> <saída> [ids]`: posa um avatar, troca a cabeça, soma as peças
  esculpidas (farda, barba, saia, cauda, chapéu, prancha) e grava `<id>.bin` (GNT1, 9000 e 1500
  triângulos), `<id>-n.webp` (relevo) e `<id>-p.webp` (pátina).
- `python3 -I livres.py <arquivo.glb> <id> <saída> --altura m …`: leva um modelo livre para o mesmo
  formato. `--senta` dobra as patas de trás de um felino em pé.
