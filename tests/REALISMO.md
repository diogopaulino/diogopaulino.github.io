# Jogos e simulações · imagem, movimento e desempenho

O catálogo tem 46 apps. Esta revisão concentra as mudanças em 21 jogos e simulações e no kit gráfico compartilhado. As imagens comparam a [base `da7add9`](https://github.com/diogopaulino/diogopaulino.github.io/tree/da7add9420ca4a5dac6ffa045210b08809c1dc92) com capturas feitas durante a revisão.

[Elenco, lareira e calçada](#elenco-lareira-e-calçada) · [Pradaria, grama e aldeia](#pradaria-grama-e-aldeia) · [Gladiador no celular](#gladiador-no-celular) · [Florestas, elenco e fumaça](#rodada-de-dezembro-de-2026--florestas-elenco-e-fumaça) · [Ver as cenas](#cenas) · [Comparar os modelos](#modelos-em-estúdio) · [Reproduzir os testes](#como-testar)

## Elenco, lareira e calçada

Base das capturas: `2ed8641`. Esta rodada passou por todos os labs 3D em 390 × 844 e 1280 × 800. Só mudaram os que tinham defeito visível.

| Antes | Depois |
| --- | --- |
| ![Elenco da Jornada antes](../.github/comparativos/labs-3d/jornada-rostos-antes.webp) | ![Elenco da Jornada depois](../.github/comparativos/labs-3d/jornada-rostos-depois.webp) |
| ![Lareira do Guerreiro antes](../.github/comparativos/labs-3d/lareira-antes.webp) | ![Lareira do Guerreiro depois](../.github/comparativos/labs-3d/lareira-depois.webp) |
| ![Calçada da Cupola antes](../.github/comparativos/labs-3d/cupola-antes.webp) | ![Calçada da Cupola depois](../.github/comparativos/labs-3d/cupola-depois.webp) |
| ![Pirata do Quimera antes](../.github/comparativos/labs-3d/quimera-antes.webp) | ![Pirata do Quimera depois](../.github/comparativos/labs-3d/quimera-depois.webp) |

- **Jornada do Anel, defeito grave.** No detalhe 1, usado por quase todo o elenco, o cabelo divide o material com a pele. O recorte do rosto antigo levava os dois: Galadriel, Elrond e o Condado inteiro estavam carecas e sem sobrancelhas. O kit agora marca as faixas de cabelo na malha, e `character-motion.mjs` confere essas faixas.
- **Jornada do Anel, rostos.** Elfos, hobbits e mulheres usavam o rosto de um homem mais velho. Ganharam duas cabeças jovens, feitas dos alvos CC0 do MakeHuman, com pele lisa e orelha pontuda. A íris segue a cor de cada personagem.
- **Jornada do Anel, cenários.** A neve de Caradhras perdeu os riscos pretos da textura, e a névoa das Portas de Durin não é mais cortada em linha reta pelo chão. Os 17 capítulos foram abertos e conferidos.
- **Cabelo e barba (kit).** A barba tem costeleta, tufos e transição na pele. Cabelo comprido para na gola quando há capa.
- **Guerreiro do Castelo.** A lareira tinha toras lisas e fogo quase invisível. Agora tem lenha com casca, brasas que pulsam, labaredas e fuligem.
- **Cupola 64.** A borda da calçada segue as pedras em vez de desbotar na grama, e a grama ficou mais cheia nos três perfis.
- **Quimera.** As luvas de couro do mago e do pirata pareciam mãos de outra pessoa. Ficaram claras.
- **Santos-Dumont.** A flâmula P.M.N.D.N. lê certo dos dois lados.
- **Truco.** As cartas recuperaram o vermelho e o preto que o tom do filme lavava.
- **Santos 1908.** Os textos usam a fonte do lab em vez de Georgia.

| Um quadro, 390 × 844, perfil leve | Desenhos | Triângulos antes | Triângulos depois |
| --- | ---: | ---: | ---: |
| Cupola 64 | 199 | 545.775 | 604.494 |
| Jornada do Anel (abertura) | 188 | 615.920 | 623.135 |

As cabeças jovens somam 240 KB ao download da Jornada. As imagens e contagens vêm do SwiftShader. FPS, calor e memória em aparelho físico não foram medidos.

Próximo passo: a escolha automática de qualidade no celular, que depende de medir aparelhos físicos.

## Pradaria, grama e aldeia

Base das capturas: `4092728`. O antes e o depois usam o mesmo quadro, com relógio virtual de 60 Hz e `Math.random` com semente. Celular em 390 × 844 no perfil leve; computador em 960 × 600 no perfil alto.

| Antes | Depois |
| --- | --- |
| ![Rastro Vermelho antes](../.github/comparativos/labs-3d/pradaria-antes.webp) | ![Rastro Vermelho depois](../.github/comparativos/labs-3d/pradaria-depois.webp) |
| ![Rastro, Nina, Menina e João no celular antes](../.github/comparativos/labs-3d/grama-celular-antes.webp) | ![Rastro, Nina, Menina e João no celular depois](../.github/comparativos/labs-3d/grama-celular-depois.webp) |
| ![Aldeia do Castelo Estelar antes](../.github/comparativos/labs-3d/aldeia-antes.webp) | ![Aldeia do Castelo Estelar depois](../.github/comparativos/labs-3d/aldeia-depois.webp) |
| ![Ilha do Jurassic em 1024 × 640 antes](../.github/comparativos/labs-3d/jurassic-antes.webp) | ![Ilha do Jurassic em 1024 × 640 depois](../.github/comparativos/labs-3d/jurassic-depois.webp) |

- **Rastro Vermelho.** O capim passou a dois anéis: touceiras juntas em volta do cavalo e moitas maiores até o limite, com teto de cerca de 1 m. No cânion ele continua ralo. Poeira cobre as trincas do chão em manchas, a folhagem saiu do verde de jardim para oliva e as mesas ganharam cor. No celular, arma e botões de tiro só ganham peso com bandidos vivos.
- **Grama no perfil leve (kit).** Nina, Menina, João e o Condado da Jornada usavam uma fração da densidade do perfil alto e mostravam lâminas soltas no chão.
- **Castelo Estelar.** As casas da aldeia ganharam embasamento de pedra, escoras, empena de madeira, caixilhos, folhas de janela e porta com alpendre.
- **João, no celular.** Vida e relíquias cabem numa linha, e a mãe deixou de ficar atrás da bússola. Deitado, os botões voltaram a ter 44 px.
- **Jurassic.** Entre 769 e 1439 px de largura, o marcador Berçário caía sobre o título.
- **Santos-Dumont.** Em 960 px a legenda saía pela direita, por baixo dos comandos; o objetivo ganhou fundo para ser lido sobre as nuvens.
- **Rostos (kit).** A ponta da sobrancelha descolava da têmpora de perfil.

| Um quadro | Desenhos | Triângulos antes | Triângulos depois |
| --- | ---: | ---: | ---: |
| Rastro Vermelho, alto | 347 → 348 | 1.862.222 | 2.021.822 |
| Rastro Vermelho, celular | 245 → 246 | 843.294 | 902.294 |
| Nina, celular | 109 | 301.459 | 443.248 |
| Menina da Lanterna, celular | 181 | 320.431 | 454.246 |
| João e o Pé de Feijão, celular | 108 | 227.179 | 293.535 |
| Jornada do Anel (Condado), celular | 273 | 1.063.837 | 1.152.661 |
| Castelo Estelar, alto | 135 → 137 | 403.551 | 516.639 |

As contagens vêm do SwiftShader. FPS, calor e memória em aparelho físico não foram medidos.

Cuidado ao capturar: pular desenhos entre quadros quebra o céu que se recalcula aos poucos. No Rastro isso apagava a névoa e escurecia as mesas, um defeito que o jogo não tem.

## Gladiador no celular

Base das capturas: `98a3e57`. O antes usa o perfil leve, que todo celular recebia. O depois usa o médio, que os aparelhos recentes passam a receber.

| Antes | Depois |
| --- | --- |
| ![Arena, parada e história antes, 390 × 844](../.github/comparativos/labs-3d/gladiador-celular-antes.webp) | ![Arena, parada e história depois, 390 × 844](../.github/comparativos/labs-3d/gladiador-celular-depois.webp) |
| ![Parada deitada antes, 667 × 375](../.github/comparativos/labs-3d/gladiador-deitado-antes.webp) | ![Parada deitada depois, 667 × 375](../.github/comparativos/labs-3d/gladiador-deitado-depois.webp) |

- **Imagem.** O quadro tinha 351 × 759 px numa tela 390 × 844 3×. Agora tem 780 × 1688 no médio e 585 × 1266 no leve, com antisserrilhado.
- **Controles.** O direcional nasce sob o polegar e corre além do aro. A barra de cinco controles virou um painel de ajustes.
- **Paradas.** O cartão cobria Aulo e, com o celular deitado, cortava o botão Seguir. A câmera agora procura o assunto do cartão e leva Aulo para a parte livre.
- **Aulo.** O clipe parado deslocava o corpo 74 cm para o lado. O desvio foi retirado da trilha do quadril. O cabelo perdeu os pontos brancos.
- **Estrada.** Mais luz do céu no lado da sombra e lucernas acesas na porta da pousada.
- **Entrada.** Barra de progresso, e os shaders são compilados antes do primeiro quadro.

| Um quadro, 390 × 844 | Desenhos antes | Desenhos depois | Triângulos antes | Triângulos depois, médio |
| --- | ---: | ---: | ---: | ---: |
| Arena | 81 | 88 | 653.127 | 843.169 |
| Estrada, 30 m | 89 | 113 | 677.403 | 1.318.045 |

O médio custa mais e desce sozinho se o quadro atrasar. As medidas vêm do SwiftShader com toque emulado; falta medir FPS, calor e memória em aparelho físico.

`node tests/gladiador-toque.mjs 390 844` repete o percurso com toque real no Chrome da suíte. Rode uma instância por vez.

## Rodada de dezembro de 2026 · florestas, elenco e fumaça

Base das capturas: `2679cf4`. As capturas usam relógio virtual de 60 Hz, `Math.random` com semente e o mesmo quadro nas duas versões.

| Antes | Depois |
| --- | --- |
| ![Árvores distantes antes](../.github/comparativos/labs-3d/arvores-alto-antes.webp) | ![Árvores distantes depois](../.github/comparativos/labs-3d/arvores-alto-depois.webp) |
| ![Elenco da Jornada antes](../.github/comparativos/labs-3d/elenco-antes.webp) | ![Elenco da Jornada depois](../.github/comparativos/labs-3d/elenco-depois.webp) |
| ![River Knight antes](../.github/comparativos/labs-3d/river-knight-antes.webp) | ![River Knight depois](../.github/comparativos/labs-3d/river-knight-depois.webp) |

- **Árvores distantes (kit).** Eram cartões cruzados, com as lâminas à mostra de cima. Agora um cartão por árvore escolhe entre oito azimutes e duas elevações, com normais e profundidade assadas para receber luz e fazer autossombra. São 4 triângulos por árvore em vez de 38. O atlas é refeito se o contexto WebGL cair.
- **Cabelo (kit).** A anisotropia gerava pontos brancos e uma faixa cinza nas mechas. Foi removida.
- **Jornada do Anel.** Oito arquivos davam 404 desde que Via Cássia virou Gladiador, e o elenco caía no rosto simplificado. Com os caminhos certos, foram corrigidos também a córnea opaca, a máscara de cor acesa em vermelho, a couraça enterrada na túnica e o queixo que atravessava as barbas. O tecido escaneado cede só o relevo; a cor é a do figurino.
- **River Knight.** A fumaça dos tiros encobria o barco. Ela agora se dissipa e deriva com o vento, e a esteira nasce atrás da popa.
- **Teste.** `catalog.mjs` acusa referência de um lab a uma pasta de outro que não existe.

| Um quadro, perfil alto, 960 × 600 | Desenhos | Triângulos antes | Triângulos depois |
| --- | ---: | ---: | ---: |
| João e o Pé de Feijão | 232 | 744.591 | 741.191 |
| Menina da Lanterna | 352 | 1.243.066 | 1.222.530 |
| Nina | 223 | 900.671 | 898.767 |
| Castelo Estelar | 135 | 406.815 | 403.551 |
| River Knight | 250 | 1.321.384 | 1.321.384 |
| Guerreiro do Castelo | 424 | 1.655.915 | 1.655.915 |
| Jornada do Anel | 169 → 205 | 750.576 | 857.032 |

A Jornada desenha mais porque o rosto detalhado voltou a carregar. As contagens vêm do SwiftShader com o perfil alto forçado; FPS e memória em aparelho físico não foram medidos.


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

As sete duplas abaixo mostram os próprios apps. Posições de elementos aleatórios, fases de animação e temas do navegador podem variar. Os [mapas da NASA e os créditos](../labs/universo/assets/README.md) acompanham o projeto. Orbis solicita 478.136 bytes de mapas em WebP ao selecionar a Terra e preserva as texturas procedurais se as imagens falharem.

### Orbis

A Terra em 2 de novembro de 2026, às 15h UTC da simulação. Compare a costa da África, o Saara, o brilho do oceano e a transição para a noite.

| Antes | Depois |
| --- | --- |
| ![Orbis antes](../.github/comparativos/realismo/orbis-antes.webp) | ![Orbis depois](../.github/comparativos/realismo/orbis-depois.webp) |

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
