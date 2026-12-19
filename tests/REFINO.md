# Playground · segunda revisão dos 46 labs

[Imagens e medições da rodada seguinte](IMAGENS.md)

Comparei o [primeiro corte do PR](https://github.com/diogopaulino/diogopaulino.github.io/tree/137fdd634132c000a5a2ab15204dca6e0c8642af) com [a revisão de 19 de dezembro](https://github.com/diogopaulino/diogopaulino.github.io/tree/fa700a34650a517f21926bb7ddda21bbe5382cc0). A home preserva os arquivos da `master`, inclusive a foto e o botão “Explorar labs”.

[Auditoria e primeira rodada](PLAYGROUND.md) · [716 registros em CSV](../.github/comparativos/refino/metricas.csv) · [Como reproduzir](#como-reproduzir)

## Medições

Servi a raiz por HTTP no Chrome 159 com o cache desativado. Em cada página, comecei em 375×667 e passei por 390×844, 667×375 e 1280×800. Abri o tablet emulado de 820×1180 à parte. Mantive as capturas após a interação em uma sessão separada de 1280×800.

| Entrada dos 46 labs | Base do PR `044b647` | Primeira rodada `137fdd6` | Atual `fa700a3` |
| --- | ---: | ---: | ---: |
| Total recebido até a leitura desktop | 332,17 MB | 200,14 MB | 202,47 MB |
| Mediana do evento load | 49,5 ms | 47 ms | 44 ms |
| Mediana do heap JS | 1,76 MiB | 1,79 MiB | 1,73 MiB |
| Mediana do p95 entre callbacks de animação | 16,7 ms | 16,7 ms | 16,7 ms |
| Ocorrências de controles menores que 44 px nos três tamanhos de celular | 295 | 97 | 97 |

O conjunto recebeu **39,0% menos dados** em relação à base. Em relação à primeira rodada, recebeu **2,34 MB a mais**. Videogame respondeu por 2,19 MB dessa diferença, concentrados na mudança para desktop, com capas externas. Na passagem inicial a 375 px, a mesma página recebeu 2.868.176 bytes, contra 2.868.662 antes. A galeria passou de 406.454 para 384.625 bytes. A home recebeu 49.480 bytes nas três medições.

O evento load caiu em 31 labs e subiu em 11 nesta rodada. Há uma amostra por versão. O momento do carregamento, as respostas externas e a coleta de lixo variam. O heap subiu em 28 experiências. As maiores diferenças foram em Nina (+11,78 MiB) e Xadrez (+5,45 MiB). Convém repetir em sessões longas e medir memória de GPU. Nas cenas em uso, a mediana do p95 ficou em 16,7 ms nas duas rodadas. Cada janela de amostragem reúne até 49 intervalos de requestAnimationFrame. O valor inclui a sincronização da tela e não garante taxa de quadros durante uma partida inteira.

## Comparativo por experiência

Cada imagem compara o mesmo tamanho e o mesmo roteiro nas duas versões deste PR. A primeira coluna numérica mostra MB da versão atual. O tempo é o evento load da entrada, em ms, antes e depois desta rodada. As capturas são instantâneos. Horário, movimento, escolhas aleatórias e fases de carregamento podem variar. Alterações de áudio, atalhos e lógica são descritas na tabela.

| Experiência | O que alterei | MB | load (ms) |
| --- | --- | ---: | ---: |
| [Home original](../index.html) | Mantive o HTML, a foto, o botão e os arquivos da home idênticos aos da master. | 0,05 | 18 → 18 |
| [Galeria · entrada 1280×800](../.github/comparativos/refino/galeria.webp) | Substituí as 46 miniaturas por WebPs das experiências reais. O conjunto passou de 639.876 para 596.070 bytes. | 0,38 | 31 → 28 |
| [Aurora Flow · entrada 1280×800](../.github/comparativos/refino/aurora-flow.webp) | Setas percorrem a faixa de cenas. Home e End vão às pontas. Corrigi a ativação por Espaço e preservei atalhos do navegador. | 0,18 | 35 → 32 |
| [Beige Box · cena 1280×800](../.github/comparativos/refino/beige-box.webp) | Modelei nós e curvas nas fibras das tábuas. O relevo e a rugosidade acompanham o desenho, com emenda periódica nas bordas laterais. | 1,41 | 1132 → 206 |
| [Calculator · entrada 375×667](../.github/comparativos/refino/calculator.webp) | Incluí Ans para inserir o último resultado em uma conta. Corrigi o reaproveitamento depois de erro e ajustei contraste e espaçamento das teclas. | 0,19 | 30 → 32 |
| [Castelo Estelar · entrada 1280×800](../.github/comparativos/refino/castelo-estelar.webp) | Reposicionei o convite para explorar junto à cena iluminada. O resumo do passeio pode ser aberto sem tirar o volume e a qualidade do menu. | 8,90 | 1089 → 217 |
| [Claude Bros · entrada 1280×800](../.github/comparativos/refino/claude-bros.webp) | Desloquei a abertura para a esquerda em telas largas. A pausa mostra tempo, pontos e faíscas. Corrigi Enter e Espaço com foco nos controles. | 10,69 | 676 → 233 |
| [Cúpola 64 · entrada 1280×800](../.github/comparativos/refino/cupola-64.webp) | Liberei a vista da ilha e separei os objetivos dos ajustes. Refinei os reflexos das ondas e a espuma no contato com a margem. | 1,31 | 43 → 44 |
| [CyberOS Terminal · entrada 1280×800](../.github/comparativos/refino/cyberos.webp) | Ctrl+U e Ctrl+K apagam do cursor ao início ou ao fim da linha. Com seleção, só removem o trecho marcado. Atualizei a ajuda do terminal. | 0,21 | 29 → 29 |
| [Talk · entrada 375×667](../.github/comparativos/refino/english-duo.webp) | Compactei os oito idiomas para celular. Adicionei acesso direto ao último idioma com a quantidade de palavras a revisar. | 0,30 | 41 → 45 |
| [Grão · entrada 375×667](../.github/comparativos/refino/grao.webp) | Coloquei o registro antes dos gráficos no celular. No desktop, a curva e as doze bebidas aparecem lado a lado. A dose substitui o emoji como referência visual. | 0,15 | 45 → 42 |
| [Gravity · entrada 1280×800](../.github/comparativos/refino/gravity.webp) | Segurar e soltar o controle de avanço por pelo menos 450 ms no toque executa um único passo da simulação. Mantive o avanço por quadro no toque curto. | 0,27 | 38 → 34 |
| [O Guerreiro e o Castelo · entrada 1280×800](../.github/comparativos/refino/guerreiro-castelo.webp) | Recolhi os comandos rápidos, simplifiquei as ações e escondi Continuar quando não há partida salva. | 33,28 | 350 → 312 |
| [Image Editor · entrada 1280×800](../.github/comparativos/refino/image-editor.webp) | Aumentei a prévia e os exemplos antes da importação. Cada ajuste alterado tem um botão para restaurar seu valor e voltar ao controle. | 0,36 | 22 → 19 |
| [Image Optimizer · entrada 1280×800](../.github/comparativos/refino/image-optimizer.webp) | Adicionei uma demonstração com duas fotos locais, carregadas só a pedido. Se o usuário importar arquivos durante a espera, prevalecem os arquivos escolhidos. | 0,17 | 23 → 29 |
| [João e o Pé de Feijão · entrada 1280×800](../.github/comparativos/refino/joao-e-o-pe-de-feijao.webp) | O capítulo aparece mesmo com o seletor fechado. Indiquei seleção e bloqueios e reorganizei o menu sobre a paisagem. | 27,77 | 372 → 176 |
| [A Jornada do Anel · entrada 375×667](../.github/comparativos/refino/jornada-do-anel.webp) | A cena continua visível durante a escolha do capítulo. Separei instruções, seleção e ajustes e mantive a descrição da jornada próxima de Jogar. | 18,35 | 147 → 147 |
| [Jungle Run · entrada 667×375](../.github/comparativos/refino/jungle-run.webp) | Reduzi a área ocupada pelo cabeçalho e mantive os controles de tema e tela cheia compactos acima do menu de fases. | 0,40 | 336 → 175 |
| [Jurassic · entrada 1280×800](../.github/comparativos/refino/jurassic.webp) | Reorganizei o guia das espécies, os comandos e os ajustes do safári. A mesma revisão do oceano alcança as águas rasas da ilha. | 11,27 | 44 → 41 |
| [Kong Kong · cena 1280×800](../.github/comparativos/refino/kong-kong.webp) | Troquei as montanhas triangulares por floresta em duas distâncias, com paralaxe. Criei uma textura contínua para terra, raízes e grama e reutilizo as camadas por bioma. | 0,25 | 47 → 39 |
| [Lunar Lander · cena 1280×800](../.github/comparativos/refino/lander.webp) | Redesenhei a Terra, o regolito, as crateras e as sombras das pedras. Reutilizo a faixa de solo até mudar o terreno ou a resolução. | 0,16 | 37 → 44 |
| [Matrix · cena 1280×800](../.github/comparativos/refino/matrix.webp) | Simplifiquei os controles do cabeçalho para deixar mais espaço para a chuva de caracteres. | 0,15 | 43 → 35 |
| [A Menina da Lanterna · entrada 1280×800](../.github/comparativos/refino/menina-da-lanterna.webp) | Reorganizei a entrada sobre a floresta. O capítulo atual permanece visível e a seleção é indicada para tecnologia assistiva. | 12,42 | 90 → 90 |
| [Campo Minado 95 · entrada 375×667](../.github/comparativos/refino/minesweeper.webp) | Home e End movem o foco até as pontas da linha. Ctrl ou Command com essas teclas leva à primeira ou à última casa do campo. | 0,12 | 35 → 35 |
| [Neon Rider · cena 1280×800](../.github/comparativos/refino/neon-rider.webp) | Corrigi a direção da moto, a postura do piloto, o deslocamento do asfalto e o recorte no horizonte. Refiz pneus, luzes, fachadas, pista molhada e menu. | 1,22 | 1502 → 223 |
| [Nina · entrada 375×667](../.github/comparativos/refino/nina.webp) | Deixei a missão, a entrada no vale e a cena da raposa à vista. Instruções e ajustes abrem sob demanda. | 16,77 | 114 → 79 |
| [Orbis · cena 1280×800](../.github/comparativos/refino/orbis.webp) | Ao escolher uma data, preservo a hora UTC da observação e pauso a simulação para evitar que a aceleração ultrapasse a data. | 1,13 | 84 → 76 |
| [Paint Lab · cena 1280×800](../.github/comparativos/refino/paint.webp) | Implementei mesclagem com a camada inferior, inclusive por Ctrl/Command+E. A composição considera as opacidades, bloqueia camadas ocultas e permite desfazer e refazer. | 0,19 | 29 → 27 |
| [Partitura: Maestro Quest · cena 1280×800](../.github/comparativos/refino/partitura.webp) | Cancelar ou mudar o andamento de uma escala agora cancela as fontes de áudio já agendadas, inclusive durante a retomada do contexto. As notas tocadas à parte continuam independentes. | 0,20 | 36 → 38 |
| [Piano · entrada 375×667](../.github/comparativos/refino/piano.webp) | O tampo mostra as teclas pressionadas e identifica tríades e acordes de sétima comuns com inversões. Escape solta as vozes e o pedal travado. | 0,13 | 33 → 35 |
| [Poker · entrada 375×667](../.github/comparativos/refino/poker.webp) | Separei as regras da seleção da mesa, redesenhei o leque de cartas, o acabamento das fichas e os controles de entrada e retirei o desfoque sobre a mesa. | 0,49 | 65 → 69 |
| [Pomodoro · entrada 1280×800](../.github/comparativos/refino/pomodoro.webp) | F alterna o modo de cronômetro. Escape restaura o painel sem alterar o fim da sessão. Ajustei o mostrador e as ações em telas baixas. | 0,21 | 169 → 41 |
| [PS5 Controller · entrada 1280×800](../.github/comparativos/refino/ps5-controller.webp) | Evitei atualizações repetidas da leitura numérica dos analógicos quando o valor arredondado permanece igual. Mantive o desenho com a precisão anterior. | 8,04 | 322 → 122 |
| [Pulsar · entrada 1280×800](../.github/comparativos/refino/pulsar.webp) | Incluí volume independente com indicação em percentual, recuperação do volume zero e persistência local. | 0,15 | 34 → 28 |
| [Quimera · cena 1280×800](../.github/comparativos/refino/quimera.webp) | Corrigi a apresentação inicial de costas. Ao trocar acessórios traseiros o personagem ainda se vira. Arrastar interrompe a rotação automática durante o gesto. | 4,02 | 343 → 171 |
| [Rastro Vermelho · entrada 375×667](../.github/comparativos/refino/rastro-vermelho.webp) | Reorganizei o início da jornada sobre a paisagem. Separei ajuda e preferências e preservei o aviso de progresso salvo. | 8,26 | 57 → 58 |
| [Ravi 1·2·3 · entrada 667×375](../.github/comparativos/refino/ravi-123.webp) | As setas percorrem os números disponíveis. Enter confirma o número destacado, com indicação de foco no canvas. | 0,25 | 45 → 39 |
| [River Knight · entrada 1280×800](../.github/comparativos/refino/river-knight.webp) | Organizei dificuldade, início e comandos junto ao rio. O teste de navegação considera a margem antes de desviar, sem interferir nas regras de jogo. | 15,83 | 482 → 449 |
| [Rock Kombat · cena 1280×800](../.github/comparativos/refino/rock-kombat.webp) | Evitei disparar golpes ou trocar de menu ao usar atalhos do sistema ou compor texto. | 0,79 | 35 → 26 |
| [Santos, 1908 · entrada 1280×800](../.github/comparativos/refino/santos-1908.webp) | Mantive o porto no enquadramento da entrada e reuni o dossiê em uma seção própria. Corrigi a interpolação de profundidade do estuário e os reflexos. | 1,34 | 351 → 335 |
| [Santos Orla 3D · entrada 1280×800](../.github/comparativos/refino/santos-orla-3d.webp) | Refinei o contato da espuma com a areia, o brilho em águas rasas e a rugosidade a distância. Reduzi o cálculo de ruído em trechos sem espuma. | 3,68 | 48 → 50 |
| [Retro Snake · entrada 375×667](../.github/comparativos/refino/snake.webp) | Separei o toque na dificuldade e em Jogar. Ampliei a área dos botões de ação e de sistema no console reduzido. A pausa exibe pontos e recorde. O foco vai para Continuar. Atalhos do sistema deixam de virar comandos de direção. | 0,12 | 135 → 45 |
| [Neon Invaders · cena 1280×800](../.github/comparativos/refino/space-shooter.webp) | Desenhei o horizonte de um planeta, uma lua e o cinturão de poeira no fundo reutilizado, preservando o contraste dos tiros. | 0,15 | 47 → 46 |
| [RakuRaku Dinokun · entrada 375×667](../.github/comparativos/refino/tamagotchi.webp) | Centralizei a carcaça e eliminei o recorte do guia e da tecla direita em telas estreitas. Separei o redesenho imediato do LCD do avanço da caminhada. Apertar botões não acelera o personagem. O visor se atualiza ao retornar à aba. | 0,16 | 41 → 43 |
| [Tetris 90s · entrada 375×667](../.github/comparativos/refino/tetris.webp) | Separei as áreas de dificuldade, início e ajustes e ampliei os alvos de Guarda e Start. Mostrei pontos e linhas na pausa. Soltar um dedo não encerra a pressão do outro no mesmo comando. Escape no menu deixa de iniciar uma partida. | 0,15 | 42 → 33 |
| [Videogame · entrada 375×667](../.github/comparativos/refino/videogame.webp) | Coloquei a abertura de arquivo local no aviso de desconexão, junto da nova tentativa. A biblioteca remota permaneceu indisponível. | 5,06 | 45 → 38 |
| [Winamp JS · cena 1280×800](../.github/comparativos/refino/winamp.webp) | Evitei que segurar um atalho dispare repetidamente comandos de transporte ou de abertura de arquivo. As setas continuam ajustando posição e volume. | 0,18 | 160 → 37 |
| [Xadrez · entrada 375×667](../.github/comparativos/refino/xadrez.webp) | Organizei as instruções em Como jogar e liberei altura para os controles de partida. Ampliei a legibilidade dos créditos. | 5,66 | 1557 → 883 |

## Materiais e controles

- Reutilizei os mapas e as fotos de exemplo já distribuídos. Mantive os [créditos dos assets](../labs/shared/assets/README.md). O solo lunar, os veios da madeira, a mata e o horizonte espacial foram desenhados em código. A moto, a pista e as fachadas são elementos da cena. As capturas WebP da galeria não substituem cenas interativas.
- Agrupei o carregamento de mapas de terreno, evitei duplicar buffers e ampliar imagens de 512 px no perfil compacto. Ajustei a rugosidade das superfícies úmidas e a resposta das ondas. Usei os renderizadores existentes.
- No Partitura, algumas notas canceladas antes do ataque continuavam na lista de vozes. Passei a desconectá-las no cancelamento. Testei piano, violão e celesta em áudio offline, com uma nota audível de controle e silêncio ao interromper o agendamento. O teste passou em três repetições isoladas.
- No teste de River Knight, o piloto podia virar para a margem ao contornar obstáculos. Ajustei a escolha da rota. O mesmo critério de vitória passou em cinco repetições isoladas. Separei ainda a verificação dos menus 3D da navegação de cenas do Aurora Flow.

## Como reproduzir

Use um perfil descartável do Chrome com depuração local na porta 9222. Os testes de interação mexem em dados do perfil, incluindo partidas e preferências. Use uma sessão nova para cada coleta. Sirva a raiz com `python3 -m http.server 8000` e execute em outro terminal com Node 22.15 ou mais recente.

```sh
node --test tests/{catalog,geometry,gamepad}.mjs labs/{poker,xadrez}/tests/*.mjs
node tests/playground-browser.mjs
CAPTURE=/tmp/entradas node tests/playground-browser.mjs
CAPTURE=/tmp/tablet CAPTURE_MODE=tablet node tests/playground-browser.mjs
CAPTURE=/tmp/cenas CAPTURE_MODE=scene node tests/playground-browser.mjs
```

No CSV, separei as entradas das três versões, o tablet na última versão e as duas rodadas de cenas. Os valores em bytes são cumulativos dentro de cada página. As amostras de cenas começam direto no perfil desktop. Nas 46 cenas, o volume total recebido passou de 341,16 MB para 341,31 MB e a mediana do heap passou de 2,07 MiB para 1,93 MiB. O CSV inclui as 48 páginas nas entradas e os 46 labs nas cenas.

## Cobertura e limites

- As 240 vistas finais das entradas não excederam a largura da página. Os 36 testes de catálogo, geometria, gamepad e regras de mesa passaram. No Chrome, conferi fluxos como escolha de capítulos, pausa, vitória, pouso, edição, áudio, temas, lições e recuperação de contexto. Os roteiros variam por lab.
- A contagem de controles compactos considera o tamanho do elemento no layout. Dos 97 alertas, seis são campos auxiliares de Orbis e Beige Box. Os demais incluem botões com área ampliada por CSS.
- Validei também a área que recebe o toque com `elementFromPoint`. Nos 28 controles da tela inicial de Snake, Tetris e Tamagotchi, mais dois do Lander e um do Minesweeper, medi o trecho contínuo que atravessa o centro nos dois eixos. Na versão anterior, em 375×667, encontrei 37 px de altura na dificuldade de Snake, 39 px na de Tetris e 41 px de largura na tecla direita do Tamagotchi. Os 31 controles passaram em 375×667, 390×844 e 667×375 com pelo menos 44 px em cada eixo. Essa medição não testa todos os pontos de um quadrado nem substitui o toque em aparelho real.
- A heurística de rótulos também conta conteúdo de seções recolhidas. Inspecionei os alertas dos capítulos e do link do dossiê, que possuem texto ao expandir. Falta avaliação completa com leitores de tela e WCAG 2.2 AA.
- A consulta externa do Videogame falhou com `ERR_NAME_NOT_RESOLVED`. A busca, as capas e a opção de abrir arquivo local continuam disponíveis. Não validei execução de ROMs nem acesso à biblioteca remota.
- As dimensões e o toque foram emulados. Falta validar Safari, aparelhos iOS e Android físicos, gamepads, MIDI, áudio nos alto-falantes e uso prolongado. Não testei todas as combinações de comandos, fases e preferências. A revisão reaproveita modelos e animações. As cenas de Santos continuam interpretações visuais.
