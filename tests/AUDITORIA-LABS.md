# Revisão de uso dos Labs

A comparação parte da [master em 06d94d4](https://github.com/diogopaulino/diogopaulino.github.io/tree/06d94d40d7e3d67b24c0b3f720726f89edad028b). Servi as duas versões por HTTP. Os tamanhos de referência foram 375×667, 390×844, 667×375 e 1280×800 no Chromium. As verificações de interface incluem teclado, mouse e toque emulado. Os resultados informam quais interações e regras foram exercitadas.

## Antes e depois

| Página | Antes | Depois |
| --- | --- | --- |
| Galeria | Prévias e lista só exibiam ícones em celulares de largura comum. A rolagem dos filtros dividia espaço com o atalho de busca. Na falha de uma imagem grande, a miniatura herdava o texto alternativo de outro enquadramento. | Os dois modos têm rótulos em retrato nas larguras verificadas. Os filtros rolam numa faixa própria, com indicação de continuação e busca fixa ao lado. A miniatura usa seu próprio texto alternativo. O modo de economia de dados dispensa a antecipação da próxima imagem grande. |
| Página 404 | Trocar do tema escuro salvo para o tema claro mantinha a barra do navegador escura. | A cor de tema acompanha o seletor. Verifiquei também as rotas antigas para Game Boy, Duo Lang e Universo, e o retorno à galeria. |
| Via Cássia | Ao chegar a uma parada, Andar ainda era anunciado como pressionado. Pressionar Andar deixava o cartão da parada aberto. | O comando informa o estado real e continua a caminhada. Os controles aguardam a entrada para entrar na ordem de Tab, e o relógio da cena aparece no celular. |
| Jurassic | Ao girar o celular após recolher as Pegadas, os comandos desapareciam. Um fragmento malformado podia interromper a inicialização. | A paisagem mantém o acesso ao painel das Pegadas. Recolher o painel também retira os controles ocultos da navegação. Um fragmento inválido abre a tela inicial. Deitado, arrastar a alça para cima não esconde os comandos da cena. |
| Santos-Dumont | A barra de espaço ligava o motor com o foco em Som ou Pausar. | Espaço aciona o comando com foco. No voo, o mesmo atalho continua com a função anunciada pelo simulador, também ao retomar da pausa ou depois de um clique no HUD. |
| Locadora 1994 | Abrir a prateleira perdia o foco e as setas não alcançavam as fitas. | O foco vai para a primeira fita. As setas funcionam a partir dela. |
| Lunar Lander | As letras sublinhadas N e C no HUD não correspondiam a atalhos ativos. | N inicia um jogo e C retoma o voo. P, Esc e o atalho anterior R continuam disponíveis no contexto correspondente. |
| Campo Minado 95 | Ao fechar o resultado com Esc ou recomeçar, o foco podia ficar no corpo da página. | O foco volta à última célula usada, sem rolar o tabuleiro, com a navegação por setas pronta para uso. |
| Videogame | A sonda podia aceitar um erro HTTP como biblioteca disponível. Uma barra no parâmetro da URL mudava o caminho dos núcleos. | A sonda exige resposta HTTP válida e o CORS necessário ao carregamento. O caminho dos núcleos vem da página. A leitura pendente de um save verifica se o emulador ainda é o mesmo. |
| Partitura | Tab podia sair das Conquistas. Os ajustes cobriam respostas em telas baixas. | O diálogo mantém o foco e o devolve ao fechar, com os avisos visíveis sobre ele. Os ajustes entram no fluxo da página. |
| Piano | Segurar Enter no pedal e mudar o foco mantinha o sustain ligado. | O sustain do teclado é liberado ao perder o foco. O navegador pode ampliar o instrumento. |
| Winamp JS | O restaurador da janela recolhida era quase invisível no toque. A importação podia interpretar metadados como faixas e ordenar PLS pela posição no arquivo. | O restaurador é visível, com alvo de 44×44 px. M3U ignora linhas de metadados sem perder músicas cujo nome começa com #, e PLS respeita a numeração FileN. |
| Pedalboard | Inicializações e interações rápidas podiam competir entre si. Uma interrupção podia deixar uma corda ativa. | O primeiro ataque espera o banco mais recente, mesmo quando a pessoa troca de timbre durante a carga. O braço solta as cordas ao perder a interação, e uma falha ao trocar de entrada preserva a anterior. |
| Pulsar | Pausar no intervalo de inicialização podia deixar o transporte ativo. O início por teclado perdia o foco. | O estado de pausa vale desde a solicitação. A grade recebe o foco e notas válidas são recuperadas de partituras salvas com itens inválidos. |
| Aurora Flow | Ajustar vento durante a pausa e exportar sem imagem podiam deixar estados inconsistentes. | O quadro pausado reflete o ajuste. A exportação sinaliza falhas e restaura a qualidade da cena. |
| Image Editor | Um recorte quadrado numa imagem muito estreita podia travar o editor. Enter podia ativar o recorte em vez do botão selecionado. | Proporções extremas têm recorte válido. Enter preserva a ação com foco no teclado e aplica o corte depois do uso com ponteiro, e substituir uma edição ativa pede confirmação. |
| Image Optimizer | Uma conversão maior que o original podia voltar com a extensão do arquivo de entrada. | A exportação respeita o formato escolhido e apresenta o tamanho resultante. |
| Paint Lab | Um salvamento pendente podia disputar com uma edição ou limpeza posterior. | O autosave preserva a ordem das atualizações e grava mesmo durante traços contínuos. A edição espera a restauração do desenho salvo, que não pode mais ser sobrescrito por um traço precoce. |
| Pomodoro | Pré-visualizar outro som ambiente podia guardar um estado de mudo temporário. | Ao encerrar a prévia, vale a preferência atual de som. |
| Duo Lang | Uma rota com fragmento inválido podia interromper a navegação. Uma solicitação antiga podia limpar a escolha mais recente. | Fragmentos inválidos voltam ao catálogo de idiomas e erros são exibidos só para a escolha ativa. |
| Calculator | Enter sobre um dígito podia executar igualdade. A conversão era descrita como ao vivo. | Enter aciona a tecla com foco. A conversão mostra data e fonte da cotação, conforme os dados disponíveis. |
| Poker | O ajuste de resolução sem efeito abaixo de 1× limitava a adaptação a quadros lentos. | A escala pode cair abaixo de 1×. Na renderização por software, o perfil leve começa com escala menor e usa menos amostras. |

## Capturas

As imagens mostram a mesma ação em cada par. Horário, câmera e quadros de animação podem variar nos jogos.

| Jornada | Antes | Depois |
| --- | --- | --- |
| Galeria em 375×667 | [![Galeria em 375×667 (antes)](../.github/comparativos/auditoria-labs/galeria-mobile-antes.webp)](../.github/comparativos/auditoria-labs/galeria-mobile-antes.webp) | [![Galeria em 375×667 (depois)](../.github/comparativos/auditoria-labs/galeria-mobile-depois.webp)](../.github/comparativos/auditoria-labs/galeria-mobile-depois.webp) |
| Filtros durante a rolagem | [![Filtros durante a rolagem (antes)](../.github/comparativos/auditoria-labs/galeria-filtros-antes.webp)](../.github/comparativos/auditoria-labs/galeria-filtros-antes.webp) | [![Filtros durante a rolagem (depois)](../.github/comparativos/auditoria-labs/galeria-filtros-depois.webp)](../.github/comparativos/auditoria-labs/galeria-filtros-depois.webp) |
| Via Cássia, retomada após uma parada | [![Via Cássia, retomada após uma parada (antes)](../.github/comparativos/auditoria-labs/via-cassia-antes.webp)](../.github/comparativos/auditoria-labs/via-cassia-antes.webp) | [![Via Cássia, retomada após uma parada (depois)](../.github/comparativos/auditoria-labs/via-cassia-depois.webp)](../.github/comparativos/auditoria-labs/via-cassia-depois.webp) |
| Lunar Lander, depois de pressionar N | [![Lunar Lander, depois de pressionar N (antes)](../.github/comparativos/auditoria-labs/lander-antes.webp)](../.github/comparativos/auditoria-labs/lander-antes.webp) | [![Lunar Lander, depois de pressionar N (depois)](../.github/comparativos/auditoria-labs/lander-depois.webp)](../.github/comparativos/auditoria-labs/lander-depois.webp) |
| Campo Minado, depois de fechar o resultado | [![Campo Minado, depois de fechar o resultado (antes)](../.github/comparativos/auditoria-labs/campo-minado-antes.webp)](../.github/comparativos/auditoria-labs/campo-minado-antes.webp) | [![Campo Minado, depois de fechar o resultado (depois)](../.github/comparativos/auditoria-labs/campo-minado-depois.webp)](../.github/comparativos/auditoria-labs/campo-minado-depois.webp) |
| Partitura, ajustes abertos em 667×375 | [![Partitura, ajustes abertos em 667×375 (antes)](../.github/comparativos/auditoria-labs/partitura-antes.webp)](../.github/comparativos/auditoria-labs/partitura-antes.webp) | [![Partitura, ajustes abertos em 667×375 (depois)](../.github/comparativos/auditoria-labs/partitura-depois.webp)](../.github/comparativos/auditoria-labs/partitura-depois.webp) |
| Piano, foco movido enquanto Enter está pressionado | [![Piano, foco movido enquanto Enter está pressionado (antes)](../.github/comparativos/auditoria-labs/piano-antes.webp)](../.github/comparativos/auditoria-labs/piano-antes.webp) | [![Piano, foco movido enquanto Enter está pressionado (depois)](../.github/comparativos/auditoria-labs/piano-depois.webp)](../.github/comparativos/auditoria-labs/piano-depois.webp) |
| Winamp, janela recolhida em 390×844 | [![Winamp, janela recolhida em 390×844 (antes)](../.github/comparativos/auditoria-labs/winamp-antes.webp)](../.github/comparativos/auditoria-labs/winamp-antes.webp) | [![Winamp, janela recolhida em 390×844 (depois)](../.github/comparativos/auditoria-labs/winamp-depois.webp)](../.github/comparativos/auditoria-labs/winamp-depois.webp) |
| Pulsar, pausa solicitada enquanto o áudio iniciava | [![Pulsar, pausa solicitada enquanto o áudio iniciava (antes)](../.github/comparativos/auditoria-labs/pulsar-antes.webp)](../.github/comparativos/auditoria-labs/pulsar-antes.webp) | [![Pulsar, pausa solicitada enquanto o áudio iniciava (depois)](../.github/comparativos/auditoria-labs/pulsar-depois.webp)](../.github/comparativos/auditoria-labs/pulsar-depois.webp) |
| Image Editor, corte quadrado de imagem de 900×16 px | [![Image Editor, corte quadrado de imagem de 900×16 px (antes)](../.github/comparativos/auditoria-labs/editor-antes.webp)](../.github/comparativos/auditoria-labs/editor-antes.webp) | [![Image Editor, corte quadrado de imagem de 900×16 px (depois)](../.github/comparativos/auditoria-labs/editor-depois.webp)](../.github/comparativos/auditoria-labs/editor-depois.webp) |
| Image Optimizer, conversão pedida para JPG | [![Image Optimizer, conversão pedida para JPG (antes)](../.github/comparativos/auditoria-labs/optimizer-antes.webp)](../.github/comparativos/auditoria-labs/optimizer-antes.webp) | [![Image Optimizer, conversão pedida para JPG (depois)](../.github/comparativos/auditoria-labs/optimizer-depois.webp)](../.github/comparativos/auditoria-labs/optimizer-depois.webp) |
| Paint Lab, conclusão de uma importação após Novo desenho | [![Paint Lab, conclusão de uma importação após Novo desenho (antes)](../.github/comparativos/auditoria-labs/paint-antes.webp)](../.github/comparativos/auditoria-labs/paint-antes.webp) | [![Paint Lab, conclusão de uma importação após Novo desenho (depois)](../.github/comparativos/auditoria-labs/paint-depois.webp)](../.github/comparativos/auditoria-labs/paint-depois.webp) |
| Calculator, data da cotação de referência | [![Calculator, data da cotação de referência (antes)](../.github/comparativos/auditoria-labs/cotacao-antes.webp)](../.github/comparativos/auditoria-labs/cotacao-antes.webp) | [![Calculator, data da cotação de referência (depois)](../.github/comparativos/auditoria-labs/cotacao-depois.webp)](../.github/comparativos/auditoria-labs/cotacao-depois.webp) |
| Jurassic, acesso às Pegadas após girar | [![Jurassic, acesso às Pegadas após girar (antes)](../.github/comparativos/auditoria-labs/jurassic-landscape-antes.webp)](../.github/comparativos/auditoria-labs/jurassic-landscape-antes.webp) | [![Jurassic, acesso às Pegadas após girar (depois)](../.github/comparativos/auditoria-labs/jurassic-landscape-depois.webp)](../.github/comparativos/auditoria-labs/jurassic-landscape-depois.webp) |
| Locadora, foco ao entrar na estante | [![Locadora, foco ao entrar na estante (antes)](../.github/comparativos/auditoria-labs/locadora-antes.webp)](../.github/comparativos/auditoria-labs/locadora-antes.webp) | [![Locadora, foco ao entrar na estante (depois)](../.github/comparativos/auditoria-labs/locadora-depois.webp)](../.github/comparativos/auditoria-labs/locadora-depois.webp) |
| Santos-Dumont, comandos do 14-Bis por teclado | [![Santos-Dumont, comandos do 14-Bis por teclado (antes)](../.github/comparativos/auditoria-labs/santos-dumont-antes.webp)](../.github/comparativos/auditoria-labs/santos-dumont-antes.webp) | [![Santos-Dumont, comandos do 14-Bis por teclado (depois)](../.github/comparativos/auditoria-labs/santos-dumont-depois.webp)](../.github/comparativos/auditoria-labs/santos-dumont-depois.webp) |
| Aurora Flow, ajustes de vento com a cena pausada | [![Aurora Flow, ajustes de vento com a cena pausada (antes)](../.github/comparativos/auditoria-labs/aurora-antes.webp)](../.github/comparativos/auditoria-labs/aurora-antes.webp) | [![Aurora Flow, ajustes de vento com a cena pausada (depois)](../.github/comparativos/auditoria-labs/aurora-depois.webp)](../.github/comparativos/auditoria-labs/aurora-depois.webp) |
| Poker, orçamento de resolução em 1280×800 | [![Poker durante uma mão (antes)](../.github/comparativos/auditoria-labs/poker-antes.webp)](../.github/comparativos/auditoria-labs/poker-antes.webp) | [![Poker durante uma mão (depois)](../.github/comparativos/auditoria-labs/poker-depois.webp)](../.github/comparativos/auditoria-labs/poker-depois.webp) |

## Validação de jornada

A suíte de navegador passou em 47 labs, em execuções por grupo. O CyberOS passou por uma verificação da interface com toque e clique nas mesmas dimensões.

- **Home, galeria e 404.** Tema e persistência, animação do perfil, abertura dos três destinos sociais com resposta controlada, entrada na galeria, busca por vários termos com e sem acento, seis filtros, lista persistida, estado vazio, atalhos, recuperação de foco e galeria ampliada. A suíte abriu a imagem grande de cada card e conferiu tamanho, destino e texto alternativo. Simulei também falha da imagem ampliada. A página 404 devolve a navegação para a galeria e encaminha seis endereços antigos.
- **Jogos 2D e retrô.** Em Ravi 1·2·3, usei o relógio acelerado de teste e os botões da interface para percorrer as 16 cenas até a foto e o fim da festa em desktop e celular. O modo normal do Neon Invaders foi exercitado com direcional em retrato, arraste em paisagem e teclado em desktop. Usei uma carga de pulso controlada para validar o botão sem depender da mira. No Lunar Lander, a suíte pousou em três missões seguidas. No Campo Minado, forcei um tabuleiro repetível, cheguei aos resultados de vitória e derrota e conferi o retorno do foco. No Videogame, validei favoritos, recarga, recentes, busca e escolha de arquivo local. Com o núcleo simulado, testei seleção SNES/Mega Drive, erro, pausa, gravação e restauração pelo IndexedDB, reinício e saída. Um save pendente de outro jogo preservou a nova sessão. A suíte de navegador do Game Boy aguardou o fim da abertura antes de testar os controles. A suíte do motor exerceu os sete cartuchos, a pausa e a gravação do recorde.
- **Áudio e música.** A matriz de 25 combinações de lab e tamanho passou 129 verificações, sem exceções de página ou rolagem horizontal. Incluiu MIDI simulado, entrada simulada, exportação de IR em WAV, importação de playlist, sustain, troféus e pausa durante a inicialização. No Pedalboard, atrasar a troca de banco confirmou que o primeiro ataque só chega após o banco mais recente e que o editor de IR usa a mesma instância de áudio. O tap tempo do Pulsar passou em execução isolada e com timestamps controlados depois de oscilar sob concorrência.
- **Ferramentas, arte e aprendizado.** A suíte passou em Aurora Flow, Calculator, Duo Lang, Image Editor, Image Optimizer, Matrix, Paint e Pomodoro. No CyberOS, testei cor, áudio, ajuda e limpeza do terminal, entrada nas telas de quebra-cabeça e o link do Oráculo para o Image Optimizer. As regressões adicionais incluem um corte de 900×16 para 16×16 px, dois JPEGs válidos em um ZIP de entradas de mesmo nome, uma importação atrasada descartada ao criar um desenho novo e o áudio ambiente voltando a ganho zero após duas prévias com som desligado.
- **Catálogo.** `node tests/catalog.mjs` conferiu catálogo, metadados e prévias. Outra verificação local encontrou 415 caminhos internos em 51 páginas, com zero referências ausentes. O axe verificou regras automatizadas WCAG A e AA nas três páginas de entrada no Chromium. As páginas também foram exercitadas com teclado e ponteiro. No WebKit 26.5 para Linux, home, galeria, 404, Partitura, Image Editor e Campo Minado passaram nas quatro dimensões de referência, totalizando 24 combinações.

## Cobertura dos mundos e jogos 3D

As 25 rotas passaram na suíte de navegador do repositório. A suíte mede os quatro tamanhos de referência e executa as jornadas programadas de cada rota. O Poker passou numa nova rodada depois da correção de desempenho. A sondagem adicional de entrada abriu as 25 rotas no perfil leve em desktop. Nove delas também confirmaram mudanças de estado por ativação de controles no DOM em celular emulado.

| Rota | Suíte padrão | Verificação adicional |
| --- | --- | --- |
| titanic | Passou | História, três abas do menu, 2×, narração e scanner do destroço no celular |
| santos-orla-3d | Passou | Validação da suíte padrão |
| santos-1908 | Passou | Prólogo, capítulos, história, pausa, velocidade e reinício no celular |
| via-cassia | Passou | Retomada, relógio, câmera, som, foto e retorno ao começo |
| santos-dumont | Passou | 14-Bis por teclado nos quatro perfis |
| futebol-de-botao | Passou | Validação da suíte padrão |
| xadrez | Passou | Controle inicial acionado por clique no desktop |
| truco | Passou | Controle inicial acionado por clique no desktop |
| poker | Passou | Mesa WebGL e segunda mão com a otimização |
| rastro-vermelho | Passou | Validação da suíte padrão |
| cupola-64 | Passou | Validação da suíte padrão |
| menina-da-lanterna | Passou | Validação da suíte padrão |
| nina | Passou | Transição após ativação pelo DOM no celular |
| quimera | Passou | Controle inicial acionado por clique no desktop |
| castelo-estelar | Passou | Transição após ativação pelo DOM no celular |
| jurassic | Passou | Gaveta, rotação, teclado, toque e rota inválida |
| universo | Passou | Controle inicial acionado por clique no desktop |
| neon-rider | Passou | Transição após ativação pelo DOM no celular |
| guerreiro-castelo | Passou | Transição após ativação pelo DOM no celular |
| river-knight | Passou | Transição após ativação pelo DOM no celular |
| jornada-do-anel | Passou | Todos os 17 capítulos na suíte e transição no celular |
| joao-e-o-pe-de-feijao | Passou | Os cinco capítulos na suíte e transição no celular |
| locadora-1994 | Passou | Estante, capa, setas, som e reinício nos quatro perfis |
| beige-box | Passou | Transição após ativação pelo DOM no celular |
| claude-bros | Passou | Transição após ativação pelo DOM no celular |

Os testes de física, regras e recursos dos mundos passaram 49 verificações. Os testes de Game Boy, gamepad e ciclo de entrada passaram 16 verificações, incluindo os cartuchos e a pausa.

## Fidelidade e desempenho

- O piloto de teste do Santos-Dumont completou o percurso do Prêmio Deutsch em 28min17s. O 14-Bis simulado decolou a 36,2 km/h após 22 m. No teste assistido, voou 299 m antes de pousar. São medições internas do simulador nas entradas exercitadas. O modelo de Titanic cobre 160 minutos entre a colisão e o fim do naufrágio e situa o destroço a cerca de 3.800 m. Em Santos, 1908, a manobra testada reduziu 3,6 m/s a zero ao longo de cerca de 718 m. A documentação lista as fontes históricas e as passagens condensadas pelo filme.
- No Lunar Lander, o cálculo usa gravidade lunar de 1,62 m/s², empuxo do motor em newtons e consumo de propelente em quilogramas, com passo de 1/120 s. No Universo, os testes conferiram efemérides, eclipses e conservação no integrador. A estimativa de velocidade de Jurassic usa a relação entre passada e altura do quadril citada no próprio lab.
- A Via Cássia usa hora decimal, e a interface passou a exibir 12h33 quando a régua está em 12,55. O acervo da Locadora é fictício. O teste interno de atendimento com escolhas cuidadosas alcançou 5 estrelas e R$ 29,20. A estratégia que escolhe por chute alcançou 0,9 estrela e R$ 9,70.
- Na galeria, com a economia de dados simulada, abrir a primeira prévia requisitou duas imagens grandes na base e uma na revisão. Mudar a imagem continua carregando a escolhida. O Image Editor evita renderizar o filtro com intensidade zero. No Paint, a fila de autosave evita que escritas de estados anteriores substituam o novo desenho.
- O Poker reduziu o buffer WebGL de 1280×800 para 896×560 na mesma janela em SwiftShader com três adversários. São 501.760 pixels por quadro perante 1.024.000 na base, uma redução de 51% no buffer. A primeira mão do teste chegou à segunda na revisão. A concorrência de tarefas impede usar a duração como medição comparável de FPS.
- Os testes de realismo cobrem comportamento do modelo e apresentação observável. Medições de FPS em GPU física, latência de instrumentos físicos e validação histórica independente exigiriam outro ambiente.

## Reproduzir

1. Na raiz, sirva o site com `python3 -m http.server 8000`.
2. Rode `node tests/catalog.mjs` e as suítes de modelo listadas em [JOGABILIDADE.md](JOGABILIDADE.md) e [REALISMO.md](REALISMO.md).
3. Abra um Chromium com perfil de teste e porta de depuração. Rode `LAB_URL=http://127.0.0.1:8000 CHROME_URL=http://127.0.0.1:9222 node tests/playground-browser.mjs`. Passe os slugs como argumentos para executar só as jornadas correspondentes.
4. Para reproduzir a rotação de Jurassic, recolha Pegadas em retrato, vire para paisagem e abra o painel. Na Via Cássia, chegue ao miliário e pressione Andar uma vez. No 14-Bis, use Tab e Espaço em Som e Pausar.
5. Para os casos de arquivo, tente converter um PNG pequeno para JPG com a opção de economia ligada, recorte 1:1 uma imagem muito estreita e teste Novo desenho no Paint durante uma importação.

A emulação principal usou Chromium e renderização WebGL por software na máquina Cloud, com uma rodada adicional em WebKit para Linux. No Videogame, a indisponibilidade do servidor e o erro de importação foram simulados. Os testes de áudio usaram navegador e dispositivos simulados. Partidas extensas, hardware físico, todas as combinações possíveis de ações e aparelhos reais ficaram fora da cobertura.
