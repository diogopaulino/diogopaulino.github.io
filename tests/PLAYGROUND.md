# Playground · auditoria dos 46 labs

Base `3100f9e`. Servi a raiz por HTTP e abri cada página no Chrome 159 com um perfil de teste e cache desativado. Registrei capturas em 375×667, 390×844, 667×375 e 1280×800, nessa ordem, com toque emulado nas três primeiras. Home e galeria também passaram pelas quatro larguras. O primeiro carregamento foi em 375×667. As outras três medidas são rotações ou redimensionamentos da mesma aba.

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
| ✓ [rock-kombat](../labs/rock-kombat/) | M/M | Controle alternativo e pausa | 0.79 | 39 | 0.8 | 16.7 |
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
- A busca da galeria depende de uma substring contínua. O endereço não preserva o filtro ao ser compartilhado. A home não oferece acesso direto a nenhuma experiência.
