# Jogos e simulações · imagem, movimento e desempenho

O catálogo tem 46 apps. Esta revisão concentra as mudanças em 21 jogos e simulações e no kit gráfico compartilhado. As imagens comparam a [base `da7add9`](https://github.com/diogopaulino/diogopaulino.github.io/tree/da7add9420ca4a5dac6ffa045210b08809c1dc92) com capturas feitas durante a revisão.

[Ver as cenas](#cenas) · [Comparar os modelos](#modelos-em-estúdio) · [Reproduzir os testes](#como-testar)

## Medições

| O que foi medido | Antes | Depois |
| --- | ---: | ---: |
| Atributos e índices das malhas principais de 141 variantes | 53.551.192 bytes | 46.557.240 bytes |
| Triângulos dessas malhas | 1.044.100 | 1.051.532 |
| Chamadas de desenho para três carros de Neon Rider | 89 | 21 |
| Triângulos dos três carros | 23.492 | 2.406 |
| Passagens do pós-processamento leve com brilho e neblina | 7 | 5 |
| Variação longitudinal do tornozelo durante o apoio, a 1,4 m/s | 186,8 mm | 3,6 mm |
| Variação longitudinal do tornozelo durante o apoio, a 4,6 m/s | 99,1 mm | 5,9 mm |

- **Personagens.** A soma inclui 54 heróis, 84 criaturas e 3 humanos distribuídos em três níveis de detalhe. A compactação dos índices e pesos dos ossos reduz os dados da geometria em 13,1% mesmo com 0,7% mais triângulos. O total exclui texturas, materiais e objetos auxiliares. Cada variante foi medida separadamente.
- **Trânsito.** A cena de teste contém os três primeiros veículos da frota, luz ambiente hemisférica e uma luz direcional. O contador do Three.js mede um quadro de 704 × 532 sem sombras, pista ou pós-processamento.
- **Renderização.** Com uma caixa em frente ao céu e o sol enquadrado, os perfis leve, médio e alto executam respectivamente 5, 12 e 14 passagens além da cena. Com brilho, neblina, oclusão e raios desativados, basta uma passagem de saída.
- **Apoio do pé.** O teste acompanha o tornozelo esquerdo no eixo de avanço a 120 passos de simulação por segundo. Mede a distância entre os extremos nas janelas de 25% a 75% do ciclo ao andar e 40% a 60% ao correr. O salto do Guerreiro também é testado a 30, 60, 120, 144 e 240 Hz, com tolerância de 1 cm para a altura de 1 m.

O Chromium usou SwiftShader para WebGL. Nesse modo de renderização por CPU, Rastro Vermelho limita a cena 3D a 75% da resolução em cada eixo. O painel e os controles mantêm a resolução nativa. Os resultados medem geometria, trabalho de renderização e simulação. FPS sustentados, consumo de bateria e uso total de memória da GPU ainda dependem de testes em aparelhos físicos.

## Cenas

As sete duplas abaixo mostram os próprios apps. Posições de elementos aleatórios, fases de animação e temas do navegador podem variar. Os [mapas da NASA e os créditos](../labs/shared/assets/README.md#terra-e-lua) acompanham o projeto. Orbis solicita 478.136 bytes de mapas em WebP ao selecionar a Terra e preserva as texturas procedurais se as imagens falharem.

### Orbis

A Terra em 2 de novembro de 2026, às 15h UTC da simulação. Compare a costa da África, o Saara, o brilho do oceano e a transição para a noite.

| Antes | Depois |
| --- | --- |
| ![Orbis antes](../.github/comparativos/realismo/orbis-antes.webp) | ![Orbis depois](../.github/comparativos/realismo/orbis-depois.webp) |

### Jungle Run

A lua ilumina as silhuetas em camadas. Os pés do corredor acompanham o piso, e a sombra responde ao salto.

| Antes | Depois |
| --- | --- |
| ![Jungle Run antes](../.github/comparativos/realismo/jungle-run-antes.webp) | ![Jungle Run depois](../.github/comparativos/realismo/jungle-run-depois.webp) |

### Neon Rider

Reflexos no asfalto e faróis durante a contagem. Os carros foram posicionados nas mesmas faixas e distâncias para comparar a visibilidade.

| Antes | Depois |
| --- | --- |
| ![Neon Rider antes](../.github/comparativos/realismo/neon-rider-antes.webp) | ![Neon Rider depois](../.github/comparativos/realismo/neon-rider-depois.webp) |

### Nina

Observe a grama perto da câmera e a área livre ao redor da missão. O direcional de toque fica oculto com o mouse ativo.

| Antes | Depois |
| --- | --- |
| ![Nina antes](../.github/comparativos/realismo/nina-antes.webp) | ![Nina depois](../.github/comparativos/realismo/nina-depois.webp) |

### Lunar Lander

A Terra usa uma versão reduzida do mapa orbital. As encostas distantes dão profundidade ao terreno de pouso.

| Antes | Depois |
| --- | --- |
| ![Lunar Lander antes](../.github/comparativos/realismo/lander-antes.webp) | ![Lunar Lander depois](../.github/comparativos/realismo/lander-depois.webp) |

### Neon Invaders

Os inimigos ganharam contornos luminosos e poses pré-renderizadas. No horizonte, a atmosfera recorta o planeta.

| Antes | Depois |
| --- | --- |
| ![Neon Invaders antes](../.github/comparativos/realismo/space-shooter-antes.webp) | ![Neon Invaders depois](../.github/comparativos/realismo/space-shooter-depois.webp) |

### Santos, 1908

Filme pausado aos 17 segundos. O rastro de espuma acompanha o casco do Kasato Maru e se desfaz na água.

| Antes | Depois |
| --- | --- |
| ![Santos, 1908 antes](../.github/comparativos/realismo/santos-1908-antes.webp) | ![Santos, 1908 depois](../.github/comparativos/realismo/santos-1908-depois.webp) |

## Modelos em estúdio

As quatro comparações a seguir usam os modelos dos jogos isolados em cenas Three.js. O fundo neutro facilita a leitura das silhuetas, materiais e articulações.

### Neon Rider · veículos

Três carrocerias com vidros, lanternas e reflexos. A câmera e a iluminação são as mesmas nas duas versões.

| Antes | Depois |
| --- | --- |
| ![Neon Rider · veículos antes](../.github/comparativos/realismo/pilotos-antes.webp) | ![Neon Rider · veículos depois](../.github/comparativos/realismo/pilotos-depois.webp) |

### Personagens compartilhados

Mesmas poses e câmeras. Observe a barra dos vestidos, o caimento das capas e a articulação das pernas.

| Antes | Depois |
| --- | --- |
| ![Personagens compartilhados antes](../.github/comparativos/realismo/personagens-antes.webp) | ![Personagens compartilhados depois](../.github/comparativos/realismo/personagens-depois.webp) |

### Jurassic · jipe

Capota de lona, costuras, numeração, luzes e estepe. Em movimento, a suspensão acompanha a inclinação do terreno.

| Antes | Depois |
| --- | --- |
| ![Jurassic · jipe antes](../.github/comparativos/realismo/jurassic-antes.webp) | ![Jurassic · jipe depois](../.github/comparativos/realismo/jurassic-depois.webp) |

### Rastro Vermelho · cavaleiro

A vista por trás mostra a trama do poncho e a manta enrolada na sela. A montaria acompanha o ritmo da passada.

| Antes | Depois |
| --- | --- |
| ![Rastro Vermelho · cavaleiro antes](../.github/comparativos/realismo/rastro-vermelho-antes.webp) | ![Rastro Vermelho · cavaleiro depois](../.github/comparativos/realismo/rastro-vermelho-depois.webp) |

## Como testar

Use Node 22.15+ e sirva a raiz do repositório. A suíte do navegador usa uma instância de teste do Chromium com depuração local.

```sh
node tests/catalog.mjs
node tests/geometry.mjs
node tests/character-motion.mjs
node tests/adventure-physics.mjs
node --test labs/poker/tests/*.test.mjs labs/xadrez/tests/*.test.mjs
python3 -m http.server 8000 --bind 127.0.0.1
```

Em outro terminal, na mesma pasta, rode a suíte do navegador.

```sh
chromium --headless=new --remote-debugging-port=9222 --user-data-dir="$(mktemp -d)" about:blank &
LAB_URL=http://127.0.0.1:8000 CHROME_URL=http://127.0.0.1:9222 CHECK_IMAGES=1 CHECK_RENDER=1 node tests/playground-browser.mjs
```

Em máquinas sem GPU, acrescente `--use-angle=swiftshader --enable-unsafe-swiftshader` ao Chromium de teste. A suíte aceita os nomes dos apps como argumentos. Use `galeria` para executar as medições de renderização e a verificação de imagens isoladamente.

O roteiro cobre a home, a galeria e as 46 rotas em 375 × 667, 390 × 844, 667 × 375 e 1280 × 800. Os testes específicos incluem a recuperação do WebGL após redimensionamento em Castelo Estelar, o registro das seis espécies em Jurassic e a conclusão dos cinco capítulos em cada uma das três aventuras narrativas. Em Rastro Vermelho, o teste percorre os seis destinos, continua a exploração e confirma que a pausa suspende o relógio e o desenho da cena.
