# Playground · auditoria dos 46 labs

[Segunda revisão dos 46 labs, capturas e medições atualizadas](REFINO.md)

[Antes e depois por página](#mudanças-por-página-e-medições-finais) · [432 medições em CSV](../.github/comparativos/playground/metricas.csv) · [Testes](#cobertura-e-reprodução)

Comparei a `master` em `044b647` com a revisão dos labs em `f0e3142` e a home restaurada em `6bb04cc`. Comecei a auditoria em `3100f9e`, que já incluía o [PR #226](https://github.com/diogopaulino/diogopaulino.github.io/pull/226) de Rock Kombat. Esse PR entrou na branch intermediária depois que ela chegou à `master`. Para comparar com a base do PR atual, repeti na `master` as capturas da home, da galeria e de Rock Kombat. Os outros 45 labs e os módulos compartilhados eram idênticos nas duas bases. Na base inicial da auditoria, o total recebido pelos labs era 331,44 MB.

## Como medi

Servi a raiz por HTTP e abri cada página no Chrome 159 com um perfil de teste e cache desativado. Registrei capturas em 375×667, 390×844, 667×375 e 1280×800, nessa ordem, com toque emulado nas três primeiras. Home e galeria também passaram pelas quatro larguras. O primeiro carregamento foi em 375×667. As outras três medidas são rotações ou redimensionamentos da mesma aba.

Cada marca indica que abri a experiência nos quatro tamanhos. A prioridade combina impacto e complexidade, nessa ordem, em alta (A), média (M) ou baixa (B). A coluna MB soma os bytes recebidos até a amostra desktop, inclusive carregamentos assíncronos. O evento load não inclui a preparação de todas as cenas. O heap mede apenas JavaScript. O p95 mede intervalos entre callbacks de requestAnimationFrame na tela inicial e não representa o custo da GPU nem uma partida completa.

| Lab | Impacto/complexidade | Foco da revisão | MB | load (ms) | Heap (MiB) | p95 (ms) |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| ✓ [aurora-flow](../labs/aurora-flow/) | M/B | Ritmo da animação e pausa | 0.18 | 32 | 1.9 | 16.8 |
| ✓ [beige-box](../labs/beige-box/) | M/M | Câmera, nitidez e luz do quarto | 1.41 | 824 | 7.8 | 16.7 |
| ✓ [calculator](../labs/calculator/) | M/B | Cópia, histórico e alvos de toque | 0.19 | 38 | 1.1 | 16.7 |
| ✓ [castelo-estelar](../labs/castelo-estelar/) | A/M | Texturas, sombra e contato dos pés | 21.48 | 716 | 11.6 | 16.7 |
| ✓ [claude-bros](../labs/claude-bros/) | A/M | Texturas, sombras e resposta de áudio | 20.05 | 612 | 14.3 | 16.7 |
| ✓ [cupola-64](../labs/cupola-64/) | M/B | Controles de qualidade e detalhe de água | 1.28 | 50 | 9.1 | 16.7 |
| ✓ [cyberos](../labs/cyberos/) | M/B | Terminal em paisagem e atalhos | 0.21 | 32 | 1.1 | 16.7 |
| ✓ [english-duo](../labs/english-duo/) | M/M | Acesso à escolha do idioma e hierarquia da lição | 0.30 | 16 | 1.1 | 16.7 |
| ✓ [grao](../labs/grao/) | M/B | Leitura da curva e registro rápido | 0.15 | 44 | 1.5 | 16.8 |
| ✓ [gravity](../labs/gravity/) | M/M | Avanço da simulação e leitura científica | 0.27 | 36 | 2.0 | 16.7 |
| ✓ [guerreiro-castelo](../labs/guerreiro-castelo/) | A/M | Carga dos materiais e recuperação da cena | 45.60 | 352 | 12.6 | 16.7 |
| ✓ [image-editor](../labs/image-editor/) | M/B | Fluxo de comparação e exportação | 0.36 | 34 | 1.1 | 16.8 |
| ✓ [image-optimizer](../labs/image-optimizer/) | M/M | Lote real e retorno sobre a compressão | 0.17 | 31 | 1.1 | 16.8 |
| ✓ [joao-e-o-pe-de-feijao](../labs/joao-e-o-pe-de-feijao/) | A/M | Carga, apoio no terreno e capítulos | 43.06 | 322 | 35.7 | 16.7 |
| ✓ [jornada-do-anel](../labs/jornada-do-anel/) | A/M | Carga, apoio no terreno e leitura da bússola | 32.36 | 158 | 39.6 | 16.8 |
| ✓ [jungle-run](../labs/jungle-run/) | M/M | Navegação pelas fases e toque | 0.40 | 234 | 5.2 | 16.8 |
| ✓ [jurassic](../labs/jurassic/) | A/M | Suspensão e controle do jipe | 18.77 | 45 | 66.8 | 16.7 |
| ✓ [kong-kong](../labs/kong-kong/) | M/M | Mapa e entradas de jogo | 0.25 | 36 | 1.7 | 16.7 |
| ✓ [lander](../labs/lander/) | A/M | Instrumentos de pouso e menu em tela baixa | 0.16 | 33 | 1.5 | 16.8 |
| ✓ [matrix](../labs/matrix/) | M/B | Entrada, pausa e saída do modo cinema | 0.15 | 45 | 1.7 | 16.7 |
| ✓ [menina-da-lanterna](../labs/menina-da-lanterna/) | A/M | Apoio no relevo e orientação no escuro | 33.37 | 85 | 32.5 | 16.7 |
| ✓ [minesweeper](../labs/minesweeper/) | A/M | Precisão na grade pequena | 0.12 | 35 | 1.1 | 16.7 |
| ✓ [neon-rider](../labs/neon-rider/) | A/M | Transferência de carga e precisão da pilotagem | 1.20 | 860 | 15.0 | 16.7 |
| ✓ [nina](../labs/nina/) | A/M | Carga do vale, movimento e ajustes de som | 27.94 | 80 | 30.1 | 16.8 |
| ✓ [orbis](../labs/orbis/) | M/M | Seleção de astro e relógio em paisagem | 1.13 | 82 | 7.8 | 16.8 |
| ✓ [paint](../labs/paint/) | A/M | Precisão da caneta e último ponto do traço | 0.19 | 28 | 0.8 | 16.8 |
| ✓ [partitura](../labs/partitura/) | M/M | Espaço entre pauta e teclado e controles de áudio | 0.19 | 43 | 1.2 | 16.7 |
| ✓ [piano](../labs/piano/) | M/M | Teclas, pedal e resposta do áudio | 0.12 | 27 | 1.1 | 16.7 |
| ✓ [poker](../labs/poker/) | M/M | Legibilidade da mesa e da aposta | 0.49 | 68 | 1.1 | 16.7 |
| ✓ [pomodoro](../labs/pomodoro/) | M/B | Controle da sessão e retorno à aba | 0.20 | 142 | 1.1 | 16.7 |
| ✓ [ps5-controller](../labs/ps5-controller/) | A/M | Carga da vitrine e navegação entre edições | 8.04 | 117 | 9.8 | 16.8 |
| ✓ [pulsar](../labs/pulsar/) | M/M | Transporte e controle sonoro | 0.15 | 28 | 1.1 | 16.7 |
| ✓ [quimera](../labs/quimera/) | A/M | Iluminação de rosto e seletor de partes | 8.96 | 321 | 13.7 | 16.7 |
| ✓ [rastro-vermelho](../labs/rastro-vermelho/) | A/A | Resposta do cavalo e ambientação | 8.25 | 61 | 24.1 | 16.7 |
| ✓ [ravi-123](../labs/ravi-123/) | M/B | Teclas, orientação e foco | 0.25 | 46 | 1.8 | 16.7 |
| ✓ [river-knight](../labs/river-knight/) | A/M | Carga e controles de dificuldade | 29.62 | 573 | 33.6 | 16.8 |
| ✓ [rock-kombat](../labs/rock-kombat/) | M/M | Controle alternativo e pausa | 1.52 | 33 | 0.8 | 16.7 |
| ✓ [santos-1908](../labs/santos-1908/) | A/A | Detalhe documentado do cais e da amarração | 1.33 | 363 | 22.9 | 16.7 |
| ✓ [santos-orla-3d](../labs/santos-orla-3d/) | A/A | Balaustrada e arrebentação | 5.45 | 53 | 28.7 | 16.8 |
| ✓ [snake](../labs/snake/) | A/M | Alcance do direcional e som | 0.12 | 131 | 1.1 | 16.8 |
| ✓ [space-shooter](../labs/space-shooter/) | M/M | Localização dos disparos e explosões | 0.15 | 49 | 1.3 | 16.7 |
| ✓ [tamagotchi](../labs/tamagotchi/) | A/B | Teclas físicas em tela pequena | 0.16 | 35 | 1.2 | 16.8 |
| ✓ [tetris](../labs/tetris/) | A/M | Direcional, resposta de áudio e toque | 0.15 | 27 | 1.3 | 16.8 |
| ✓ [videogame](../labs/videogame/) | A/M | Biblioteca indisponível e download de capas | 10.44 | 48 | 1.7 | 16.7 |
| ✓ [winamp](../labs/winamp/) | M/M | Controles de reprodução e teclado | 0.18 | 146 | 1.1 | 16.8 |
| ✓ [xadrez](../labs/xadrez/) | A/M | Enquadramento do tabuleiro e retorno visual | 5.66 | 1135 | 65.1 | 16.8 |

## Achados da primeira rodada

- O perfil de toque com um contato e agente de desktop recebeu as texturas de 1k. Os maiores downloads incluem modelos glTF e mapas PBR independentes. O seletor de qualidade precisa continuar respeitando a escolha manual.
- O palco já usa pós-processamento e ajusta a resolução. Ao perder o contexto, os mapas de ambiente gerados na GPU precisam ser refeitos. A simulação não deve avançar às cegas.
- A régua de 44 px sinalizou controles compactos, inclusive campos auxiliares invisíveis, botões de portáteis com áreas estendidas e seletores nativos. A inspeção geométrica sozinha não comprova conformidade WCAG.
- A sondagem da biblioteca de Videogame retornou `ERR_NAME_NOT_RESOLVED`. A busca e a abertura de arquivos locais têm que continuar disponíveis. A rede externa também afeta o carregamento de PixiJS, Babylon.js e GSAP.
- A busca da galeria depende de uma substring contínua. O endereço não preserva o filtro ao ser compartilhado.

## Resultado da revisão

Usei o mesmo Chrome 159 em modo headless, servido pela raiz em HTTP. Repeti as medições das páginas que mudaram após a primeira rodada de verificação. A coluna MB é decimal. As medianas consideram os 46 labs e excluem a home e a galeria.

| Amostra | Antes | Depois |
| --- | ---: | ---: |
| MB recebidos, soma das 46 navegações | 332,17 | 200,14 |
| Mediana do evento load, ms | 49,5 | 47,0 |
| Mediana do heap JS, MiB | 1,76 | 1,79 |
| Mediana do p95 de rAF na entrada, ms | 16,7 | 16,7 |
| Ocorrências de controles abaixo de 44 px nas três telas de celular | 295 | 97 |
| Páginas com estouro horizontal nas quatro resoluções | 0 | 0 |
| Peso dos 46 previews, bytes no disco | 642.520 | 639.876 |

A queda de 39,7% nos bytes está concentrada nos mundos que passaram a escolher o perfil de toque e no carregamento das capas de Videogame. A troca de perfil pode reduzir a resolução das texturas. O ensaio começa em um viewport de celular com ponteiro grosso, um contato emulado, DPR 1 e agente de desktop. Uma visita iniciada no desktop ou no telefone físico pode escolher outro perfil. As miniaturas são capturas da interação, redimensionadas para 512×328 e codificadas em WebP. A home manteve os mesmos 49.480 bytes nas duas medições. Na galeria a amostra passou de 0,36 a 0,41 MB.

O evento load demorou mais em 27 labs, com destaque para Neon Rider (860 → 1.502 ms) e Xadrez (1.135 → 1.557 ms). Houve uma amostra por versão, com outras sessões de teste em paralelo e recursos externos em algumas páginas. Não dá para atribuir as oscilações de tempo ou heap a uma mudança específica. Alguns carregamentos ainda estavam em andamento na captura. Os intervalos de entrada usam 49 amostras por página.

## Mudanças por página e medições finais

Cada link na primeira coluna abre uma comparação lado a lado na mesma resolução. As cenas mostram o jogo após os mesmos comandos, sem sincronizar os quadros. Em Santos Orla 3D, usei o modo Morador e o mesmo ponto da Ponta da Praia nas duas versões (`__orla.tp(275, 43.6, 0.88, 0.37)`). Os links com o nome Entrada mostram a tela inicial. O áudio, a física e os atalhos podem mudar sem diferença visível na imagem.

As setas mostram o antes e o depois da navegação de teste iniciada em 375×667. Heap e p95 são os valores finais. As medidas de entrada são independentes das capturas em jogo.

| Página e captura | Mudança | MB | load (ms) | Heap JS (MiB) | rAF p95 (ms) |
| --- | --- | ---: | ---: | ---: | ---: |
| [home](../) <br>[Entrada 1280×800](../.github/comparativos/playground/home.webp) | Mantive a página inicial original com a foto, os links de perfil e o botão “Explorar labs”. | 0.05 | 20 → 18 | 0.87 | 16.7 |
| [galeria](../labs/) <br>[Entrada 1280×800](../.github/comparativos/playground/galeria.webp) | Busca com múltiplos termos, filtro 3D, lista compacta, endereço compartilhável, novos textos e 46 capturas WebP. | 0.36 → 0.41 | 31 | 1.16 | 16.7 |
| [aurora-flow](../labs/aurora-flow/) <br>[Entrada 1280×800](../.github/comparativos/playground/aurora-flow.webp) | Tempo real no fluxo, amortecimento exponencial da luz e sorteio de meteoros por evento, independente da taxa da tela. | 0.18 | 32 → 35 | 2.37 | 16.7 |
| [beige-box](../labs/beige-box/) <br>[Entrada 1280×800](../.github/comparativos/playground/beige-box.webp) | Ajuste do viés das sombras do quarto para reduzir artefatos de contato. | 1.41 | 824 → 1132 | 11.03 | 16.7 |
| [calculator](../labs/calculator/) <br>[Entrada 375×667](../.github/comparativos/playground/calculator.webp) | Cópia do histórico inteiro com expressões e valores decimais, sem alterar o cálculo em andamento. | 0.19 | 38 → 30 | 1.07 | 16.8 |
| [castelo-estelar](../labs/castelo-estelar/) <br>[Cena 1280×800](../.github/comparativos/playground/castelo-estelar.webp) | Pés apoiados na altura do terreno, ajuste da bússola e teste de recuperação do contexto WebGL. | 21.48 → 8.89 | 716 → 1089 | 15.61 | 16.7 |
| [claude-bros](../labs/claude-bros/) <br>[Entrada 375×667](../.github/comparativos/playground/claude-bros.webp) | Gamepad padrão, teclas simultâneas e seleção de texturas pelo perfil de toque. | 20.05 → 10.69 | 612 → 676 | 11.19 | 16.7 |
| [cupola-64](../labs/cupola-64/) <br>[Entrada 375×667](../.github/comparativos/playground/cupola-64.webp) | Área de toque dos ajustes de qualidade e volume, porcentagem anunciada e melhorias compartilhadas de pós-processamento. | 1.28 → 1.29 | 50 → 43 | 9.44 | 16.8 |
| [cyberos](../labs/cyberos/) <br>[Entrada 667×375](../.github/comparativos/playground/cyberos.webp) | Histórico recupera o texto em edição, Tab libera o foco na linha vazia e Shift+Tab sai do terminal. | 0.21 | 32 → 29 | 1.15 | 16.8 |
| [english-duo](../labs/english-duo/) <br>[Entrada 667×375](../.github/comparativos/playground/english-duo.webp) | Reprodução lenta quando há síntese de voz e escolha de idioma compacta em paisagem. | 0.30 | 16 → 41 | 1.11 | 16.7 |
| [grao](../labs/grao/) <br>[Entrada 375×667](../.github/comparativos/playground/grao.webp) | Inspeção da curva por teclado em passos de 15 ou 60 minutos, com horário e valor acessíveis. | 0.15 | 44 → 45 | 1.53 | 16.7 |
| [gravity](../labs/gravity/) <br>[Entrada 1280×800](../.github/comparativos/playground/gravity.webp) | Shift+N avança um passo físico do integrador, com indicação do tempo simulado. | 0.27 | 36 → 38 | 2.01 | 16.7 |
| [guerreiro-castelo](../labs/guerreiro-castelo/) <br>[Cena 1280×800](../.github/comparativos/playground/guerreiro-castelo.webp) | Impacto dos passos por fase e postura, texturas por perfil de toque e tratamento de falhas na carga de materiais. | 45.60 → 33.27 | 352 → 350 | 17.02 | 16.7 |
| [image-editor](../labs/image-editor/) <br>[Entrada 667×375](../.github/comparativos/playground/image-editor.webp) | Exportação usa o nome da imagem de origem e libera a URL temporária ao expirar o carregamento. | 0.36 | 34 → 22 | 1.10 | 16.8 |
| [image-optimizer](../labs/image-optimizer/) <br>[Entrada 1280×800](../.github/comparativos/playground/image-optimizer.webp) | Recompressão ao soltar o controle, bloqueio de downloads desatualizados e economia de bytes por lote. | 0.17 | 31 → 23 | 1.10 | 16.8 |
| [joao-e-o-pe-de-feijao](../labs/joao-e-o-pe-de-feijao/) <br>[Cena 1280×800](../.github/comparativos/playground/joao-e-o-pe-de-feijao.webp) | Pés adaptados ao relevo, passos sobre folhas, grama e pedra e impacto proporcional à queda. | 43.06 → 27.75 | 322 → 372 | 15.41 | 16.8 |
| [jornada-do-anel](../labs/jornada-do-anel/) <br>[Cena 1280×800](../.github/comparativos/playground/jornada-do-anel.webp) | Apoio em rampas e pontes, som por piso e intensidade na corrida ou aterrissagem. | 32.36 → 18.34 | 158 → 147 | 19.53 | 16.8 |
| [jungle-run](../labs/jungle-run/) <br>[Entrada 375×667](../.github/comparativos/playground/jungle-run.webp) | Navegação de fases pelo teclado e preservação da progressão. | 0.40 | 234 → 336 | 5.15 | 16.7 |
| [jurassic](../labs/jurassic/) <br>[Cena 1280×800](../.github/comparativos/playground/jurassic.webp) | Subpassos de física na suspensão do jipe para estabilizar o safári em quadros longos. | 18.77 → 11.26 | 45 → 44 | 54.87 | 16.8 |
| [kong-kong](../labs/kong-kong/) <br>[Entrada 375×667](../.github/comparativos/playground/kong-kong.webp) | Direcional digital ou analógico, salto e rolamento pelo gamepad. Em tablet, o palco reserva espaço para controles. | 0.25 | 36 → 47 | 1.79 | 16.7 |
| [lander](../labs/lander/) <br>[Entrada 375×667](../.github/comparativos/playground/lander.webp) | Aviso de frenagem com base na descida, gravidade, massa e empuxo disponíveis. | 0.16 | 33 → 37 | 1.51 | 16.8 |
| [matrix](../labs/matrix/) <br>[Entrada 1280×800](../.github/comparativos/playground/matrix.webp) | Abertura cancelável com um único temporizador e halo em duas escalas para a chuva digital. | 0.15 | 45 → 43 | 1.60 | 16.8 |
| [menina-da-lanterna](../labs/menina-da-lanterna/) <br>[Cena 1280×800](../.github/comparativos/playground/menina-da-lanterna.webp) | Pés no relevo e passos distintos na mata, nas tábuas da ponte e na grama. | 33.37 → 12.40 | 85 → 90 | 24.87 | 16.8 |
| [minesweeper](../labs/minesweeper/) <br>[Entrada 375×667](../.github/comparativos/playground/minesweeper.webp) | Células de pelo menos 44 px no toque e rolagem interna para tabuleiros maiores. | 0.12 | 35 | 1.05 | 16.7 |
| [neon-rider](../labs/neon-rider/) <br>[Cena 1280×800](../.github/comparativos/playground/neon-rider.webp) | Suspensão dianteira com mola e amortecimento e normais externas nos braços do piloto. | 1.20 → 1.21 | 860 → 1502 | 13.05 | 16.7 |
| [nina](../labs/nina/) <br>[Entrada 1280×800](../.github/comparativos/playground/nina.webp) | Inclinação da raposa nas curvas e ajuste do carregamento para toque. | 27.94 → 16.76 | 80 → 114 | 18.55 | 16.8 |
| [orbis](../labs/orbis/) <br>[Entrada 667×375](../.github/comparativos/playground/orbis.webp) | Page Up e Page Down avançam ou recuam um dia UTC, com Shift para uma hora. Controles maiores em paisagem. | 1.13 | 82 → 84 | 7.31 | 16.7 |
| [paint](../labs/paint/) <br>[Entrada 1280×800](../.github/comparativos/playground/paint.webp) | Suavização baseada no tempo das amostras da caneta e inclusão do ponto de soltura. | 0.19 | 28 → 29 | 0.81 | 16.8 |
| [partitura](../labs/partitura/) <br>[Entrada 667×375](../.github/comparativos/playground/partitura.webp) | Cinco andamentos de 60 a 180 BPM para escalas ascendentes e descendentes, sincronizados com o realce na pauta. | 0.19 → 0.20 | 43 → 36 | 1.23 | 16.8 |
| [piano](../labs/piano/) <br>[Entrada 375×667](../.github/comparativos/playground/piano.webp) | Pedais independentes por origem, dispositivo e canal MIDI. Soltura das notas na desconexão. | 0.12 → 0.13 | 27 → 33 | 1.13 | 16.7 |
| [poker](../labs/poker/) <br>[Entrada 375×667](../.github/comparativos/playground/poker.webp) | Saldo e valor da aposta com retorno acessível ao ajustar a jogada. | 0.49 | 68 → 65 | 1.10 | 16.7 |
| [pomodoro](../labs/pomodoro/) <br>[Entrada 667×375](../.github/comparativos/playground/pomodoro.webp) | Horário previsto de término atualizado ao estender, pausar e retomar. Atalhos sem repetição acidental. | 0.20 | 142 → 169 | 1.11 | 16.7 |
| [ps5-controller](../labs/ps5-controller/) <br>[Entrada 375×667](../.github/comparativos/playground/ps5-controller.webp) | Ajuste da carga antecipada em dispositivos de toque e do tratamento de atalhos. | 8.04 | 117 → 322 | 16.67 | 16.8 |
| [pulsar](../labs/pulsar/) <br>[Entrada 667×375](../.github/comparativos/playground/pulsar.webp) | Andamento por toque ou tecla T. A troca de modo preserva a fase do compasso. | 0.15 | 28 → 34 | 1.12 | 16.7 |
| [quimera](../labs/quimera/) <br>[Entrada 1280×800](../.github/comparativos/playground/quimera.webp) | Luz de preenchimento no rosto e área útil maior nos seletores de peças. | 8.96 → 4.02 | 321 → 343 | 14.93 | 16.8 |
| [rastro-vermelho](../labs/rastro-vermelho/) <br>[Cena 1280×800](../.github/comparativos/playground/rastro-vermelho.webp) | Fase da montaria vinculada à animação do cavalo e correção da tensão das rédeas. | 8.25 | 61 → 57 | 25.04 | 16.8 |
| [ravi-123](../labs/ravi-123/) <br>[Entrada 375×667](../.github/comparativos/playground/ravi-123.webp) | Prevenção de acionamentos duplicados por toque e ajuste do foco ao usar o teclado. | 0.25 | 46 → 45 | 1.78 | 16.8 |
| [river-knight](../labs/river-knight/) <br>[Cena 1280×800](../.github/comparativos/playground/river-knight.webp) | Empuxo em três pontos da quilha e correção da orientação das malhas dos membros. | 29.62 → 15.81 | 573 → 482 | 25.85 | 16.8 |
| [rock-kombat](../labs/rock-kombat/) <br>[Entrada 1280×800](../.github/comparativos/playground/rock-kombat.webp) | O PR #226 trouxe turnê, treino e duelo local. Nesta revisão, adicionei dois gamepads independentes e pausa pelo controle. | 1.52 → 0.79 | 33 → 35 | 0.85 | 16.8 |
| [santos-1908](../labs/santos-1908/) <br>[Entrada 1280×800](../.github/comparativos/playground/santos-1908.webp) | Inscrição de popa do Kasato Maru, alinhamento das espias com o cais e acesso ao dossiê. | 1.33 | 363 → 351 | 19.60 | 16.7 |
| [santos-orla-3d](../labs/santos-orla-3d/) <br>[Cena 1280×800](../.github/comparativos/playground/santos-orla-3d.webp) | Balaustrada da Ponta da Praia com vãos reais na malha, pilares e moldura modelados a partir de fotografia. | 5.45 → 3.68 | 53 → 48 | 28.10 | 16.7 |
| [snake](../labs/snake/) <br>[Entrada 375×667](../.github/comparativos/playground/snake.webp) | Posição estéreo do alimento e transição de volume sem salto brusco de ganho. | 0.12 | 131 → 135 | 1.06 | 16.7 |
| [space-shooter](../labs/space-shooter/) <br>[Entrada 375×667](../.github/comparativos/playground/space-shooter.webp) | Disparos e explosões posicionados no estéreo conforme a posição horizontal na arena. | 0.15 | 49 → 47 | 1.31 | 16.8 |
| [tamagotchi](../labs/tamagotchi/) <br>[Entrada 375×667](../.github/comparativos/playground/tamagotchi.webp) | Ajuste das regiões tocáveis nas laterais e nos três botões inferiores. | 0.16 | 35 → 41 | 1.19 | 16.7 |
| [tetris](../labs/tetris/) <br>[Entrada 375×667](../.github/comparativos/playground/tetris.webp) | Posição estéreo dos efeitos de movimento e encaixe da peça. | 0.15 | 27 → 42 | 1.26 | 16.7 |
| [videogame](../labs/videogame/) <br>[Entrada 375×667](../.github/comparativos/playground/videogame.webp) | Busca mantém capas já carregadas, fila de download limitada à área próxima e nova tentativa de conexão com a biblioteca. | 10.44 → 2.87 | 48 → 45 | 1.68 | 16.8 |
| [winamp](../labs/winamp/) <br>[Entrada 667×375](../.github/comparativos/playground/winamp.webp) | Reprodução aleatória sem repetir na mesma volta, histórico para voltar e respeito ao fim da lista sem repetição. | 0.18 | 146 → 160 | 1.15 | 16.7 |
| [xadrez](../labs/xadrez/) <br>[Cena 1280×800](../.github/comparativos/playground/xadrez.webp) | Vista superior, redesenho do tabuleiro após rotação e proteção dos atalhos nativos. | 5.66 | 1135 → 1557 | 60.13 | 16.7 |

## Sete cenas abertas

Em uma navegação adicional a 1280×800, iniciei a exploração ou a primeira fase e aguardei a abertura. Em cada cena, medi cerca de 7 s de callbacks consecutivos com performance.now(). Consultei também as estatísticas do palco a cada meio segundo com debug habilitado, no perfil alto. A leitura de chamadas de desenho e triângulos inclui os passes auxiliares. O modo de depuração pode mudar o ajuste automático. Não há linha de base equivalente para essas sete cenas em jogo.

| Cena | Intervalos | p50 (ms) | p95 (ms) | Acima de 50 ms | Chamadas, mediana | Triângulos, mediana |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Castelo Estelar | 420 | 16,7 | 20,1 | 0 | 173 | 998.705 |
| João e o Pé de Feijão | 412 | 16,7 | 18,3 | 0 | 282 | 1.105.833 |
| Jornada do Anel | 420 | 16,7 | 19,5 | 0 | 386 | 1.626.691 |
| Jurassic | 419 | 16,6 | 18,5 | 0 | 383 | 1.047.036 |
| A Menina da Lanterna | 420 | 16,7 | 18,6 | 0 | 400 | 1.685.638 |
| Nina | 420 | 16,7 | 19,5 | 0 | 251 | 1.469.362 |
| River Knight | 392 | 16,6 | 18,2 | 3 | 265 | 1.640.226 |

Seis cenas ficaram acima da referência de 250 chamadas do perfil alto indicada em stage.js. River Knight, Jornada do Anel e A Menina da Lanterna também passaram de 1,5 milhão de triângulos. Em River Knight, a razão de pixels chegou a 0,9. Estes intervalos medem a cadência do navegador. Não há medição direta de tempo da GPU nem garantia de 60 ou 30 FPS.

## Cobertura e reprodução

- A suíte funcional passou nas 48 páginas. Repeti os testes das páginas alteradas nas revisões finais. Há cobertura de campanhas, resgate, fases de plataforma, lutas, pouso, tabuleiros, idiomas, imagens em lote, histórico, pedal, andamento e controles de reprodução. O teste de Castelo Estelar força perda e restauração do contexto WebGL quando a extensão está disponível.
- Registrei também 48 capturas a 820×1180 com toque emulado. Não houve estouro horizontal de página. Testei a lista compacta e o modo escuro na home e na galeria onde aplicável.
- A única falha de rede registrada nas entradas foi a consulta de disponibilidade da biblioteca de Videogame. O endereço de armazenamento retornou ERR_NAME_NOT_RESOLVED antes e depois. Testei busca e carga de capas. O catálogo remoto e a execução de ROMs não foram validados.
- As 97 ocorrências de controles compactos incluem repetições por tamanho, campos auxiliares e botões com área de toque ampliada em CSS. Não validei integralmente WCAG 2.2 AA, todas as combinações de comandos, hardware MIDI ou gamepad real, áudio em alto-falantes, Safari, aparelhos móveis físicos ou uso prolongado de memória. O teste de gamepad é simulado. O teste de síntese verifica picos digitais em quatro superfícies.
- A revisão mantém os modelos e universos existentes. Há melhorias específicas de geometria, física, som, carregamento e interface. Não reconstruí por completo os personagens e os ambientes dos 46 labs. As proporções de Santos são interpretações visuais. [Referências e créditos de modelagem](../labs/shared/assets/README.md).

Para reproduzir, sirva a raiz com `python3 -m http.server 8000` e abra o Chrome com um perfil de teste separado e `--remote-debugging-port=9222`. Use Node 22.15 ou superior. A variável CAPTURE troca os testes de interação pela coleta das quatro resoluções e salva JPEG e JSON fora do site. Use um perfil limpo por versão ao comparar.

```sh
node tests/catalog.mjs
node tests/geometry.mjs
node tests/gamepad.mjs
node tests/playground-browser.mjs
CAPTURE=/tmp/playground-capturas node tests/playground-browser.mjs
```

Os argumentos opcionais do teste de navegador selecionam páginas, por exemplo `node tests/playground-browser.mjs home galeria paint piano`. LAB_URL e CHROME_URL permitem escolher outras portas.
