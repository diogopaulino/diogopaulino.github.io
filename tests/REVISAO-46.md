# Playground · revisão dos 46 apps

A primeira entrega do PR [#228](https://github.com/diogopaulino/diogopaulino.github.io/pull/228) tratou de iluminação, movimento e desempenho em 21 jogos e simulações. Esta etapa passou pelos 46 apps. Os 20 que a galeria classifica como 3D receberam modelos, texturas renderizadas ou versões leves trabalhadas no Blender 4.3.2. Os consoles e jogos de pixel art preservam o estilo próprio.

Os pares abaixo comparam [a primeira entrega, em 97ec248](https://github.com/diogopaulino/diogopaulino.github.io/tree/97ec24867c7ec68a7f8a0533d05aceb919cce004) com a nova revisão. Para ver o ponto de partida anterior ao PR e as medições de animação, consulte [a primeira série](REALISMO.md).

A coluna da esquerda mostra o app antes. A da direita mostra o resultado. Clique em qualquer imagem para ampliá-la. São capturas do Chromium durante o uso. A câmera, a fase, a iluminação, o instante e o estado da partida podem variar. As vistas de Marte usam a mesma data e o mesmo horário da simulação. As imagens da seção de modelos foram renderizadas separadamente em estúdio.

[Modelos e medições](#modelos-e-medições) · [Aventuras](#aventuras) · [Mundos e simulações](#mundos-e-simulações) · [Ação e coleção](#ação-e-coleção) · [Arcade](#arcade) · [Tabuleiro e aprendizado](#tabuleiro-e-aprendizado) · [Cidades e música](#cidades-e-música) · [Ferramentas](#ferramentas) · [Validação](#validação)

## Modelos e medições

| Grupo | Triângulos originais | Triângulos no modo leve | Tamanho original | Tamanho leve |
| --- | ---: | ---: | ---: | ---: |
| Geometria de 13 peças de cenário | 506.032 | 208.408 | 13.955.812 B | 6.762.632 B |
| Três controles da vitrine PS5 | 5.856.606 | 614.928 | 16.046.028 B | 5.298.180 B |

Os números somam os arquivos das variantes. O navegador solicita os objetos da cena em uso. A primeira linha compara os arquivos de geometria BIN, com os mesmos mapas externos. A segunda compara GLBs completos, com imagens incorporadas idênticas. Os arquivos originais continuam disponíveis. Manter os dois níveis aumenta o tamanho do repositório.

O carregador compartilhado escolhe as peças leves no perfil baixo ou com economia de dados. A vitrine usa a versão compacta até 1.023 px, em dispositivos de toque com ponteiro primário impreciso, com economia de dados ou quando o navegador informa até 4 GB de memória. Uma falha ao buscar a versão compacta aciona a original. As mudanças de tamanho e de número de triângulos não estimam FPS.

| Malha original | Malha leve do Blender |
| --- | --- |
| [![Controle com 1.978.964 triângulos](../.github/comparativos/revisao-46/controle-hd.webp)](../.github/comparativos/revisao-46/controle-hd.webp) | [![Controle com 207.790 triângulos](../.github/comparativos/revisao-46/controle-leve.webp)](../.github/comparativos/revisao-46/controle-leve.webp) |
| [![Baú com 103.330 triângulos](../.github/comparativos/revisao-46/bau-hd.webp)](../.github/comparativos/revisao-46/bau-hd.webp) | [![Baú com 38.229 triângulos](../.github/comparativos/revisao-46/bau-leve.webp)](../.github/comparativos/revisao-46/bau-leve.webp) |

As comparações usam a mesma iluminação e ângulo de câmera para cada objeto. A coruja abaixo é um personagem novo de Nina, João e A Menina da Lanterna. A cabeça segue o jogador, os olhos piscam e a plumagem acompanha a respiração. As animações respeitam a preferência por movimento reduzido. As sete peças ao lado da coruja têm de 2.392 a 4.562 triângulos cada.

[![Coruja e peças de cenário das sete aventuras em estúdio](../.github/comparativos/revisao-46/aventuras.webp)](../.github/comparativos/revisao-46/aventuras.webp)

[Ampliar a coruja](../.github/comparativos/revisao-46/coruja.webp)

[Fontes e processo no Blender](blender/README.md) · [Créditos das texturas e dos mapas planetários](../labs/shared/assets/README.md)

## Aventuras

### [Nina](../labs/nina/)

Modelei no Blender uma casinha de passarinho com telhas, poleiro e flores para o piquenique. Ilustrei o vale ao pôr do sol com a raposa.

Na pausa, escolha o filhote pela pista do lugar. Testei a rota até Fofo, a prioridade das amoras quando a cesta está vazia e o painel de vitória.

| Antes | Depois |
|---|---|
| [![Nina antes](../.github/comparativos/revisao-46/nina-antes.webp)](../.github/comparativos/revisao-46/nina-antes.webp) | [![Nina depois](../.github/comparativos/revisao-46/nina-depois.webp)](../.github/comparativos/revisao-46/nina-depois.webp) |

### [João e o Pé de Feijão](../labs/joao-e-o-pe-de-feijao/)

Modelei no Blender o espantalho de chapéu de palha entre abóboras. A gravura acompanha o pé de feijão até o castelo nas nuvens.

Corrigi a entrega dos feijões na feira. Testei a bússola que indica a folha mais próxima em altura, a releitura das falas e as telas de pausa, derrota e vitória.

| Antes | Depois |
|---|---|
| [![João e o Pé de Feijão antes](../.github/comparativos/revisao-46/joao-e-o-pe-de-feijao-antes.webp)](../.github/comparativos/revisao-46/joao-e-o-pe-de-feijao-antes.webp) | [![João e o Pé de Feijão depois](../.github/comparativos/revisao-46/joao-e-o-pe-de-feijao-depois.webp)](../.github/comparativos/revisao-46/joao-e-o-pe-de-feijao-depois.webp) |

### [A Jornada do Anel](../labs/jornada-do-anel/)

Modelei no Blender um marco de carvalho com seta entalhada, anel de latão e lamparina no Condado. Desenhei o caminho entre montanhas.

A pausa informa a distância à meta e permite buscar a página do capítulo. Testei a troca de alvo, a releitura e a apresentação de derrota e vitória.

| Antes | Depois |
|---|---|
| [![A Jornada do Anel antes](../.github/comparativos/revisao-46/jornada-do-anel-antes.webp)](../.github/comparativos/revisao-46/jornada-do-anel-antes.webp) | [![A Jornada do Anel depois](../.github/comparativos/revisao-46/jornada-do-anel-depois.webp)](../.github/comparativos/revisao-46/jornada-do-anel-depois.webp) |

### [A Menina da Lanterna](../labs/menina-da-lanterna/)

Modelei no Blender um arco de andorinhas e estrelas de âmbar à entrada da aldeia. A capa mostra Clara sob a lua crescente.

A pausa permite procurar lembranças. Testei o desvio automático até os vaga-lumes quando a chama enfraquece, a releitura e os painéis de derrota e vitória.

| Antes | Depois |
|---|---|
| [![A Menina da Lanterna antes](../.github/comparativos/revisao-46/menina-da-lanterna-antes.webp)](../.github/comparativos/revisao-46/menina-da-lanterna-antes.webp) | [![A Menina da Lanterna depois](../.github/comparativos/revisao-46/menina-da-lanterna-depois.webp)](../.github/comparativos/revisao-46/menina-da-lanterna-depois.webp) |

### [O Guerreiro e o Castelo](../labs/guerreiro-castelo/)

Modelei no Blender um brasão com gema, espadas cruzadas e velas sobre a lareira. Ilustrei a travessia sob a tempestade.

O menu mostra o ponto salvo pelo nome e pede confirmação antes de substituí-lo. Testei cancelar sem perder o avanço, reler falas na pausa e abrir o epílogo.

| Antes | Depois |
|---|---|
| [![O Guerreiro e o Castelo antes](../.github/comparativos/revisao-46/guerreiro-castelo-antes.webp)](../.github/comparativos/revisao-46/guerreiro-castelo-antes.webp) | [![O Guerreiro e o Castelo depois](../.github/comparativos/revisao-46/guerreiro-castelo-depois.webp)](../.github/comparativos/revisao-46/guerreiro-castelo-depois.webp) |

### [Castelo Estelar](../labs/castelo-estelar/)

Modelei no Blender uma esfera armilar de anéis dourados, núcleo luminoso e pedestal canelado. Desenhei o castelo refletido no lago.

A fada pode guiar até a estrela escolhida na pausa. Testei a seleção, a restrição do portão até devolver as cinco primeiras estrelas e a tela final.

| Antes | Depois |
|---|---|
| [![Castelo Estelar antes](../.github/comparativos/revisao-46/castelo-estelar-antes.webp)](../.github/comparativos/revisao-46/castelo-estelar-antes.webp) | [![Castelo Estelar depois](../.github/comparativos/revisao-46/castelo-estelar-depois.webp)](../.github/comparativos/revisao-46/castelo-estelar-depois.webp) |

### [Cúpola 64](../labs/cupola-64/)

Modelei no Blender os dois estandartes com medalhões de estrela junto à escadaria. Ilustrei a ilha e o vitral.

A bússola rastreia a estrela escolhida ou seu requisito. Testei as rotas do telhado, da bomba-rei, das moedas vermelhas e das 50 moedas, além dos painéis de derrota e vitória.

| Antes | Depois |
|---|---|
| [![Cúpola 64 antes](../.github/comparativos/revisao-46/cupola-64-antes.webp)](../.github/comparativos/revisao-46/cupola-64-antes.webp) | [![Cúpola 64 depois](../.github/comparativos/revisao-46/cupola-64-depois.webp)](../.github/comparativos/revisao-46/cupola-64-depois.webp) |

## Mundos e simulações

### [Aurora Flow](../labs/aurora-flow/)

Relevo em três planos, neve facetada, pinheiros, vila iluminada e lago com reflexo ondulado das montanhas, das janelas e da aurora.

Verifiquei as seis cenas, pausa, meteoro, toque no lago e ajuste de brilho. Cada cena guarda os próprios ajustes e permite restaurar os originais.

| Antes | Depois |
|---|---|
| [![Aurora Flow antes](../.github/comparativos/revisao-46/aurora-flow-antes.webp)](../.github/comparativos/revisao-46/aurora-flow-antes.webp) | [![Aurora Flow depois](../.github/comparativos/revisao-46/aurora-flow-depois.webp)](../.github/comparativos/revisao-46/aurora-flow-depois.webp) |

### [Gravity](../labs/gravity/)

Faixa de poeira interestelar, granulação solar, disco de acreção com arcos, guias orbitais e projeção esférica dos mapas da NASA e do Solar System Scope ao ampliar.

Testei pausa, passo, seletor de corpos, acompanhamento, aproximação, retorno ao sistema, guias, reinício e desfazer entre cenários.

| Antes | Depois |
|---|---|
| [![Gravity antes](../.github/comparativos/revisao-46/gravity-antes.webp)](../.github/comparativos/revisao-46/gravity-antes.webp) | [![Gravity depois](../.github/comparativos/revisao-46/gravity-depois.webp)](../.github/comparativos/revisao-46/gravity-depois.webp) |

### [Orbis](../labs/orbis/)

Fotosfera e faixa de poeira galáctica, imagens planetárias sob demanda com correção de cor, miniaturas, diagrama orbital em tempo simulado e luas marcianas do Blender.

Confirmei o carregamento dos dez mapas e do modelo de Fobos e Deimos. Testei a passagem entre dia e noite, ajustes e restauração do planeta. A câmera aproveita a área livre entre os painéis.

| Antes | Depois |
|---|---|
| [![Orbis antes](../.github/comparativos/revisao-46/orbis-antes.webp)](../.github/comparativos/revisao-46/orbis-antes.webp) | [![Orbis depois](../.github/comparativos/revisao-46/orbis-depois.webp)](../.github/comparativos/revisao-46/orbis-depois.webp) |

### [Pulsar](../labs/pulsar/)

Feixes harmônicos para cada modo, orbes com volume e reflexos, satélites no ritmo do período e guias de altura e tempo ao arrastar.

Testei troca de modo, arraste, limpeza, restauração, desfazer, volume e marcação do BPM por toques. A pausa conserva a posição no compasso.

| Antes | Depois |
|---|---|
| [![Pulsar antes](../.github/comparativos/revisao-46/pulsar-antes.webp)](../.github/comparativos/revisao-46/pulsar-antes.webp) | [![Pulsar depois](../.github/comparativos/revisao-46/pulsar-depois.webp)](../.github/comparativos/revisao-46/pulsar-depois.webp) |

### [Quimera](../labs/quimera/)

Astrolábio original modelado no Blender, latão, opalas, alidade móvel, fundo de veludo e iluminação que acompanha o figurino.

Testei guardar e recuperar uma combinação, sortear, desfazer, voltar à original e alternar o enquadramento. A coleção guarda até 12 combinações no aparelho.

| Antes | Depois |
|---|---|
| [![Quimera antes](../.github/comparativos/revisao-46/quimera-antes.webp)](../.github/comparativos/revisao-46/quimera-antes.webp) | [![Quimera depois](../.github/comparativos/revisao-46/quimera-depois.webp)](../.github/comparativos/revisao-46/quimera-depois.webp) |

### [Matrix](../labs/matrix/)

A chuva digital ocupa a tela inteira. Os símbolos têm desenho vetorial próprio. Cada coluna acende uma linha por vez, deixa um rastro verde e se apaga em outra velocidade. O piso com reflexos continua disponível nos efeitos.

Testei pausa, ajustes, projeção por Enter, toque para sair do cinema e captura em PNG sem os controles. Quem já tinha preferências salvas pode usar **Restaurar** para ver os novos padrões.

| Antes | Depois |
|---|---|
| [![Matrix antes](../.github/comparativos/revisao-46/matrix-antes.webp)](../.github/comparativos/revisao-46/matrix-antes.webp) | [![Matrix depois](../.github/comparativos/revisao-46/matrix-depois.webp)](../.github/comparativos/revisao-46/matrix-depois.webp) |

#### Nova revisão da chuva digital

[Antes com o piso ligado](../.github/comparativos/matrix-anterior.webp) · [Depois em tela inteira](../.github/comparativos/matrix-atual.webp) · [Ver cinco segundos de movimento](../.github/comparativos/matrix-movimento.webp)

Este par compara a [revisão anterior do PR](https://github.com/diogopaulino/diogopaulino.github.io/tree/a774cd260eb68c228cb1c032740c6539bae075dc) com a nova chuva. As duas capturas usam o canvas do navegador em 1280 × 800, no modo cinema, após 2,5 segundos simulados a 60 Hz. O relógio e a semente inicial foram os mesmos. A distribuição dos símbolos mudou.

| Medição no Chromium sem aceleração gráfica | Anterior | Atual |
| --- | ---: | ---: |
| Primeira execução | 26,2 fps | 59,2 fps |
| Segunda execução | 32,0 fps | 58,1 fps |

Cronometrei 150 intervalos de `requestAnimationFrame` por execução após 2,8 segundos de aquecimento, em 1280 × 800 e escala de tela 1. O teste usou o modo cinema e as configurações padrão de cada versão. Os resultados representam o intervalo entre quadros neste ambiente, com o piso desligado na configuração atual. Ainda falta medir em celulares físicos.

### [CyberOS Terminal](../labs/cyberos/)

Monitor com textura de gabinete, globo vetorial inclinado, órbita com sinal pulsante e cores que acompanham o fósforo.

Testei pular a inicialização, abrir pastas pelos nomes no terminal, subir de diretório, trocar o fósforo e limpar a tela.

| Antes | Depois |
|---|---|
| [![CyberOS Terminal antes](../.github/comparativos/revisao-46/cyberos-antes.webp)](../.github/comparativos/revisao-46/cyberos-antes.webp) | [![CyberOS Terminal depois](../.github/comparativos/revisao-46/cyberos-depois.webp)](../.github/comparativos/revisao-46/cyberos-depois.webp) |

## Ação e coleção

### [Jurassic](../labs/jurassic/)

Bagageiro de expedição modelado no Blender, cintas, lona, estojo médico e seis silhuetas originais em SVG no HUD, diário e relatório.

O diário permite fixar uma espécie na bússola e volta a guiar automaticamente após o registro. Testei a seleção do tiranossauro, a pausa, o relatório de derrota e a vitória com seis espécies registradas.

| Antes | Depois |
|---|---|
| [![Jurassic antes](../.github/comparativos/revisao-46/jurassic-antes.webp)](../.github/comparativos/revisao-46/jurassic-antes.webp) | [![Jurassic depois](../.github/comparativos/revisao-46/jurassic-depois.webp)](../.github/comparativos/revisao-46/jurassic-depois.webp) |

### [Neon Rider](../labs/neon-rider/)

Suspensão traseira em Blender com molas helicoidais, carenagem e piscas. Passarelas de aço iluminadas, antenas e fachadas em dois planos.

A corrida tem três parciais com tempo e velocidade média no intervalo e nos resultados. Testei o cálculo, o reinício, a pausa e o controle com gamepad simulado.

| Antes | Depois |
|---|---|
| [![Neon Rider antes](../.github/comparativos/revisao-46/neon-rider-antes.webp)](../.github/comparativos/revisao-46/neon-rider-antes.webp) | [![Neon Rider depois](../.github/comparativos/revisao-46/neon-rider-depois.webp)](../.github/comparativos/revisao-46/neon-rider-depois.webp) |

### [Rastro Vermelho](../labs/rastro-vermelho/)

Alforjes, laço e cantil modelados no Blender e presos à sela. A carta e o minimapa usam curvas de nível calculadas a partir do terreno 3D.

Testei as consultas de destino, distância e risco na pausa. Completei os seis destinos e as duas emboscadas por teclado, conferi os relatórios, o reinício e o congelamento do relógio e da cena na pausa.

| Antes | Depois |
|---|---|
| [![Rastro Vermelho antes](../.github/comparativos/revisao-46/rastro-vermelho-antes.webp)](../.github/comparativos/revisao-46/rastro-vermelho-antes.webp) | [![Rastro Vermelho depois](../.github/comparativos/revisao-46/rastro-vermelho-depois.webp)](../.github/comparativos/revisao-46/rastro-vermelho-depois.webp) |

### [River Knight](../labs/river-knight/)

Rosa dos ventos alada de latão modelada no Blender, velas de linho com costuras e três brasões originais.

A personalização da vela acompanha a viagem. Testei a troca de brasão, os medidores independentes de escudo e fúria, a pausa e o diário final.

| Antes | Depois |
|---|---|
| [![River Knight antes](../.github/comparativos/revisao-46/river-knight-antes.webp)](../.github/comparativos/revisao-46/river-knight-antes.webp) | [![River Knight depois](../.github/comparativos/revisao-46/river-knight-depois.webp)](../.github/comparativos/revisao-46/river-knight-depois.webp) |

### [Rock Kombat](../labs/rock-kombat/)

Cartaz e fundo acompanham o palco, com ondulações de chuva no píer, luzes no Coliseu e iluminação verde na adega.

Testei a seleção de arena, a pausa, a opção de desligar os efeitos, uma partida completa e os vencedores e tempos de cada round no resultado.

| Antes | Depois |
|---|---|
| [![Rock Kombat antes](../.github/comparativos/revisao-46/rock-kombat-antes.webp)](../.github/comparativos/revisao-46/rock-kombat-antes.webp) | [![Rock Kombat depois](../.github/comparativos/revisao-46/rock-kombat-depois.webp)](../.github/comparativos/revisao-46/rock-kombat-depois.webp) |

### [Videogame](../labs/videogame/)

Ilustração vetorial original do controle de 16 bits, novas lombadas e cartuchos para títulos sem imagem. As capas do catálogo foram preservadas.

Testei busca, carregamento sob demanda, favoritos após recarregar e os estados vazios. Conferi recentes e o filtro CRT com uma sessão simulada. O servidor remoto de jogos indicou indisponibilidade.

| Antes | Depois |
|---|---|
| [![Videogame antes](../.github/comparativos/revisao-46/videogame-antes.webp)](../.github/comparativos/revisao-46/videogame-antes.webp) | [![Videogame depois](../.github/comparativos/revisao-46/videogame-depois.webp)](../.github/comparativos/revisao-46/videogame-depois.webp) |

### [PS5 Controller](../labs/ps5-controller/)

Três modelos compactados no Blender para telas menores, iluminação lateral de estúdio e galeria fotográfica com ampliação.

A vitrine permite girar por ângulos e consultar os dois lados. Validei o carregamento de um único modelo móvel, o giro de 90°, a luz lateral e as fotos de frente e verso com zoom 2×.

| Antes | Depois |
|---|---|
| [![PS5 Controller antes](../.github/comparativos/revisao-46/ps5-controller-antes.webp)](../.github/comparativos/revisao-46/ps5-controller-antes.webp) | [![PS5 Controller depois](../.github/comparativos/revisao-46/ps5-controller-depois.webp)](../.github/comparativos/revisao-46/ps5-controller-depois.webp) |

## Arcade

### [Claude Bros](../labs/claude-bros/)

Modelei no Blender 4.3.2 o moinho, as pás móveis e o balão listrado em três malhas com cores de vértice. O cartão de abertura ilustra o vale e deixa o personagem visível.

A barra marca onde Claude volta após uma queda. A pausa informa a ilha e permite reiniciar. Validei as três malhas no WebGL, pausa, reinício, vitória por teleporte de teste e 45 mil passos de simulação.

| Antes | Depois |
|---|---|
| [![Claude Bros antes](../.github/comparativos/revisao-46/claude-bros-antes.webp)](../.github/comparativos/revisao-46/claude-bros-antes.webp) | [![Claude Bros depois](../.github/comparativos/revisao-46/claude-bros-depois.webp)](../.github/comparativos/revisao-46/claude-bros-depois.webp) |

### [Jungle Run](../labs/jungle-run/)

Cada fase ganhou um cartão ilustrado e uma paisagem em paralaxe, com passarela suspensa, ruínas, cascatas e templos em diferentes horas do dia.

Pausa mostra percurso e coletas. O resultado inclui o percentual de itens e o recorde passou a incluir o bônus de vidas. Completei as quatro fases no teste automatizado e conferi a passagem para o modo infinito.

| Antes | Depois |
|---|---|
| [![Jungle Run antes](../.github/comparativos/revisao-46/jungle-run-antes.webp)](../.github/comparativos/revisao-46/jungle-run-antes.webp) | [![Jungle Run depois](../.github/comparativos/revisao-46/jungle-run-depois.webp)](../.github/comparativos/revisao-46/jungle-run-depois.webp) |

### [Kong Kong](../labs/kong-kong/)

Paredões com cachoeiras, folhagem, cristais nas cavernas, mapa costeiro com árvores e painéis de madeira. As camadas de cenário são reaproveitadas durante a fase.

O mapa indica as fases concluídas. A pausa mostra o objetivo local, letras, vidas e bananas. Testei seleção, toque simultâneo, rolamento e descida pelas plataformas.

| Antes | Depois |
|---|---|
| [![Kong Kong antes](../.github/comparativos/revisao-46/kong-kong-antes.webp)](../.github/comparativos/revisao-46/kong-kong-antes.webp) | [![Kong Kong depois](../.github/comparativos/revisao-46/kong-kong-depois.webp)](../.github/comparativos/revisao-46/kong-kong-depois.webp) |

### [Lunar Lander](../labs/lander/)

Ilustração técnica do módulo lunar, novo painel de voo com horizonte artificial e jato que ilumina e levanta poeira no ponto de impacto com o relevo.

O indicador calcula a potência necessária para sustentar a nave conforme a massa e o ângulo. Testei controle do motor, pausa, colisão, jato inclinado e três pousos por teclado automatizado.

| Antes | Depois |
|---|---|
| [![Lunar Lander antes](../.github/comparativos/revisao-46/lander-antes.webp)](../.github/comparativos/revisao-46/lander-antes.webp) | [![Lunar Lander depois](../.github/comparativos/revisao-46/lander-depois.webp)](../.github/comparativos/revisao-46/lander-depois.webp) |

### [Retro Snake](../labs/snake/)

Mata em camadas, console verde-menta e mascote de pixels. Os portais ou as faixas de perigo aparecem na aproximação das bordas conforme o modo.

Setas orientam a primeira curva e a derrota identifica a colisão. Testei mudança de direção, colisão, recorde ao encerrar e os 11 alvos de toque em três tamanhos de tela.

| Antes | Depois |
|---|---|
| [![Retro Snake antes](../.github/comparativos/revisao-46/snake-antes.webp)](../.github/comparativos/revisao-46/snake-antes.webp) | [![Retro Snake depois](../.github/comparativos/revisao-46/snake-depois.webp)](../.github/comparativos/revisao-46/snake-depois.webp) |

### [Neon Invaders](../labs/space-shooter/)

Arte lateral de fliperama com trilhas eletrônicas, montanhas, pôr do sol e uma nave original no painel de partida.

Cinco abates sem perder vida rendem um bônus. O painel acompanha a série e a carga do pulso. Testei tiro, dano, escudo, bônus de série, pulso e rotação da tela durante a onda.

| Antes | Depois |
|---|---|
| [![Neon Invaders antes](../.github/comparativos/revisao-46/space-shooter-antes.webp)](../.github/comparativos/revisao-46/space-shooter-antes.webp) | [![Neon Invaders depois](../.github/comparativos/revisao-46/space-shooter-depois.webp)](../.github/comparativos/revisao-46/space-shooter-depois.webp) |

### [Tetris 90s](../labs/tetris/)

Porto em pixel art ao entardecer com guindastes e reflexos na água. Carcaça violeta, LCD âmbar e faixas de tempo e progresso.

Uma faixa indica o tempo para ajustar a peça antes que trave. A pausa informa quantas linhas faltam para subir de nível. Testei reserva, rotação, passagem de nível, reinício e os 12 alvos de toque.

| Antes | Depois |
|---|---|
| [![Tetris 90s antes](../.github/comparativos/revisao-46/tetris-antes.webp)](../.github/comparativos/revisao-46/tetris-antes.webp) | [![Tetris 90s depois](../.github/comparativos/revisao-46/tetris-depois.webp)](../.github/comparativos/revisao-46/tetris-depois.webp) |

## Tabuleiro e aprendizado

### [Poker](../labs/poker/)

Fichas de cerâmica modeladas no Blender com aros dourados e marfim, figuras espelhadas em SVG, feltro bordado e assentos com indicação da vez.

Atalhos mostram quanto apostar após cobrir a aposta anterior. O ranking destaca a combinação formada. Testei lições, seleção de valor, ranking e passagem para a segunda mão.

| Antes | Depois |
|---|---|
| [![Poker antes](../.github/comparativos/revisao-46/poker-antes.webp)](../.github/comparativos/revisao-46/poker-antes.webp) | [![Poker depois](../.github/comparativos/revisao-46/poker-depois.webp)](../.github/comparativos/revisao-46/poker-depois.webp) |

### [Xadrez](../labs/xadrez/)

Veludo e bordado de curvas renderizados no Blender para as duas bandejas, cantoneiras em latão e marcadores de destino com contorno.

O Mestre oferece botões de casas legais e o painel calcula a vantagem material. Testei movimento pelo painel, desfazer e xeque-mate das pretas pelo teclado.

| Antes | Depois |
|---|---|
| [![Xadrez antes](../.github/comparativos/revisao-46/xadrez-antes.webp)](../.github/comparativos/revisao-46/xadrez-antes.webp) | [![Xadrez depois](../.github/comparativos/revisao-46/xadrez-depois.webp)](../.github/comparativos/revisao-46/xadrez-depois.webp) |

### [Campo Minado 95](../labs/minesweeper/)

Paisagem original de serra, pinheiros e lago, relevo dos quadrados e indicador segmentado de casas abertas.

Dicas explicam os números e realçam as células sem consultar as minas ocultas. Testei primeira abertura, pedido de dica, derrota, reinício e vitória em campo conhecido.

| Antes | Depois |
|---|---|
| [![Campo Minado 95 antes](../.github/comparativos/revisao-46/minesweeper-antes.webp)](../.github/comparativos/revisao-46/minesweeper-antes.webp) | [![Campo Minado 95 depois](../.github/comparativos/revisao-46/minesweeper-depois.webp)](../.github/comparativos/revisao-46/minesweeper-depois.webp) |

### [Dino de Bolso](../labs/tamagotchi/)

[Modo chaveiro em movimento](../.github/comparativos/dino-jogando.webp) · [Verso do aparelho](../.github/comparativos/dino-verso.webp) · [Fases e animações do visor](../.github/comparativos/dino-fases.png) · [No celular](../.github/comparativos/dino-celular.webp)

Modelei frente, verso, argola, corrente e teclas no Blender. O chaveiro tem três cores, uma estampa original e um visor de 38 × 24 pixels com três caminhos de evolução.

Testei o modo de cinco teclas, o relógio, as refeições, o minijogo de cinco rodadas, a evolução ao acordar, o retorno após uma ausência e o cancelamento do RESET. A partida e a cor da carcaça ficam guardadas no navegador.

| Antes | Depois |
|---|---|
| [![Dino de Bolso antes](../.github/comparativos/revisao-46/tamagotchi-antes.webp)](../.github/comparativos/revisao-46/tamagotchi-antes.webp) | [![Dino de Bolso depois](../.github/comparativos/revisao-46/tamagotchi-depois.webp)](../.github/comparativos/revisao-46/tamagotchi-depois.webp) |

### [Ravi 1·2·3](../labs/ravi-123/)

Cenários em pixel art com brinquedos, luz do abajur, tapetes bordados, flores, céu cintilante, toldo do mercado e bandeirolas na festa.

Caderno pausa o jogo e registra os preparativos. Teclado numérico de toque acompanha a cena. Testei seleção, sonho, caderno, xilofone, foto e reinício, usando o estado de teste para chegar à festa.

| Antes | Depois |
|---|---|
| [![Ravi 1·2·3 antes](../.github/comparativos/revisao-46/ravi-123-antes.webp)](../.github/comparativos/revisao-46/ravi-123-antes.webp) | [![Ravi 1·2·3 depois](../.github/comparativos/revisao-46/ravi-123-depois.webp)](../.github/comparativos/revisao-46/ravi-123-depois.webp) |

### [Talk](../labs/english-duo/)

Oito cartões-postais vetoriais originais com paisagens e arquitetura nos cartões de idioma e no cabeçalho das lições.

As respostas mostram frases traduzidas. O caderno traz as palavras da aula, erros primeiro, e leitura lenta quando há voz disponível. Completei uma lição em cada idioma e conferi revisão e retomada.

| Antes | Depois |
|---|---|
| [![Talk antes](../.github/comparativos/revisao-46/english-duo-antes.webp)](../.github/comparativos/revisao-46/english-duo-antes.webp) | [![Talk depois](../.github/comparativos/revisao-46/english-duo-depois.webp)](../.github/comparativos/revisao-46/english-duo-depois.webp) |

## Cidades e música

### [Beige Box](../labs/beige-box/)

Modelei no Blender uma caneca esmaltada com alça, filetes e café. Desenhei três pôsteres, prédios à luz da lua e sombras de contato na mesa. Corrigi o encaixe e a rotação das persianas.

Testei ligar o 486, mudar a luz, abrir e fechar a persiana, executar WIN, ampliar a tela e voltar à mesa no celular em duas orientações e no computador. O vidro do monitor agora deixa o clique chegar ao fósforo.

| Antes | Depois |
|---|---|
| [![Beige Box antes](../.github/comparativos/revisao-46/beige-box-antes.webp)](../.github/comparativos/revisao-46/beige-box-antes.webp) | [![Beige Box depois](../.github/comparativos/revisao-46/beige-box-depois.webp)](../.github/comparativos/revisao-46/beige-box-depois.webp) |

### [Piano](../labs/piano/)

Trabalhei a madeira, os parafusos de latão, as teclas e o painel de gravação com uma régua que mostra altura e duração das notas.

Testei gravar pelo teclado, ouvir a frase, baixar o MIDI e conferir os eventos de pedal no arquivo. A gravação de até 60 segundos começa na primeira nota e preserva a dinâmica e o pedal.

| Antes | Depois |
|---|---|
| [![Piano antes](../.github/comparativos/revisao-46/piano-antes.webp)](../.github/comparativos/revisao-46/piano-antes.webp) | [![Piano depois](../.github/comparativos/revisao-46/piano-depois.webp)](../.github/comparativos/revisao-46/piano-depois.webp) |

### [Partitura: Maestro Quest](../labs/partitura/)

Desenhei uma vinheta para o papel de música e ícones dos modos. A pauta indica as notas concluídas e destaca a próxima junto ao teclado.

Incluí prática guiada de seis escalas. Toquei as seis até o fim com 100% de acerto. Também testei a correção de um erro em Dó blues, o Sol bemol, o andamento e a parada.

| Antes | Depois |
|---|---|
| [![Partitura: Maestro Quest antes](../.github/comparativos/revisao-46/partitura-antes.webp)](../.github/comparativos/revisao-46/partitura-antes.webp) | [![Partitura: Maestro Quest depois](../.github/comparativos/revisao-46/partitura-depois.webp)](../.github/comparativos/revisao-46/partitura-depois.webp) |

### [Winamp JS](../labs/winamp/)

Desenhei cinco capas em pixel art e uma fita para arquivos locais. O encarte da faixa traz a forma de onda calculada pelo áudio e a capa aparece nos controles do sistema.

Agora dá para buscar na onda e mover faixas na fila. Testei tocar, reordenar a fila, buscar no meio da onda, escolher a faixa pelo teclado, pausar e parar.

| Antes | Depois |
|---|---|
| [![Winamp JS antes](../.github/comparativos/revisao-46/winamp-antes.webp)](../.github/comparativos/revisao-46/winamp-antes.webp) | [![Winamp JS depois](../.github/comparativos/revisao-46/winamp-depois.webp)](../.github/comparativos/revisao-46/winamp-depois.webp) |

### [Santos, 1908](../labs/santos-1908/)

Desenhei o Kasato Maru em gravura, defini a linha de pintura do casco e acrescentei madeira, aros metálicos e boias com cabo modeladas no Blender.

O diário de bordo reúne os sete capítulos, horários do filme e referências históricas. Testei entrar por Valongo, pausar, saltar ao Porto do café e manter a pausa. Verifiquei a geometria de seis tamanhos de casco e as seis boias do vapor.

| Antes | Depois |
|---|---|
| [![Santos, 1908 antes](../.github/comparativos/revisao-46/santos-1908-antes.webp)](../.github/comparativos/revisao-46/santos-1908-antes.webp) | [![Santos, 1908 depois](../.github/comparativos/revisao-46/santos-1908-depois.webp)](../.github/comparativos/revisao-46/santos-1908-depois.webp) |

### [Santos Orla 3D](../labs/santos-orla-3d/)

Ilustrei a baía, os canais e os oito pontos do roteiro a partir das coordenadas do mundo. Detalhei os sete postos de salvamento com esquadrias, toldos e boias modeladas no Blender em dois níveis de detalhe.

O roteiro abre pelo menu, pela pausa ou pela bússola. Testei fixar o Deck como destino da seta, ir direto à Basílica e conferir a visibilidade das boias nos sete postos nos perfis leve e alto.

| Antes | Depois |
|---|---|
| [![Santos Orla 3D antes](../.github/comparativos/revisao-46/santos-orla-3d-antes.webp)](../.github/comparativos/revisao-46/santos-orla-3d-antes.webp) | [![Santos Orla 3D depois](../.github/comparativos/revisao-46/santos-orla-3d-depois.webp)](../.github/comparativos/revisao-46/santos-orla-3d-depois.webp) |

## Ferramentas

### [Calculator](../labs/calculator/)

Visor em verde-petróleo, teclas com relevo e uma fileira para a memória. No modo científico em paisagem, a memória fica abaixo do visor.

Testei soma e subtração decimal na memória, recuperação do resultado e persistência. A tela de câmbio calcula o valor com taxa opcional. A limpeza do histórico pede um segundo toque.

| Antes | Depois |
|---|---|
| [![Calculator antes](../.github/comparativos/revisao-46/calculator-antes.webp)](../.github/comparativos/revisao-46/calculator-antes.webp) | [![Calculator depois](../.github/comparativos/revisao-46/calculator-depois.webp)](../.github/comparativos/revisao-46/calculator-depois.webp) |

### [Grão](../labs/grao/)

Fotografia ilustrativa de espresso gerada para o painel, recipientes distintos e curva com a dose proposta.

A simulação mostra o impacto previsto na hora de dormir antes do registro. Testei simular, registrar, desfazer e consultar a curva pelo teclado. O cálculo é uma estimativa.

| Antes | Depois |
|---|---|
| [![Grão antes](../.github/comparativos/revisao-46/grao-antes.webp)](../.github/comparativos/revisao-46/grao-antes.webp) | [![Grão depois](../.github/comparativos/revisao-46/grao-depois.webp)](../.github/comparativos/revisao-46/grao-depois.webp) |

### [Pomodoro](../labs/pomodoro/)

Ilustração gerada de um vale com névoa, relógio com ponteiro, tons por etapa e controle de som ambiente junto ao cronômetro.

Conferi início, hora de término, pausa, extensão de um minuto, som de chuva e tela sem tarefas. Tocar na aba ativa preserva a contagem. O painel de ajustes oferece três ritmos de trabalho.

| Antes | Depois |
|---|---|
| [![Pomodoro antes](../.github/comparativos/revisao-46/pomodoro-antes.webp)](../.github/comparativos/revisao-46/pomodoro-antes.webp) | [![Pomodoro depois](../.github/comparativos/revisao-46/pomodoro-depois.webp)](../.github/comparativos/revisao-46/pomodoro-depois.webp) |

### [Image Editor](../labs/image-editor/)

Histograma dos três canais e média de luminosidade calculados na prévia.

A correção automática analisa os tons da imagem. Testei aplicar na foto da borboleta e desfazer os dois ajustes em um só passo. O editor continua processando a imagem no navegador.

| Antes | Depois |
|---|---|
| [![Image Editor antes](../.github/comparativos/revisao-46/image-editor-antes.webp)](../.github/comparativos/revisao-46/image-editor-antes.webp) | [![Image Editor depois](../.github/comparativos/revisao-46/image-editor-depois.webp)](../.github/comparativos/revisao-46/image-editor-depois.webp) |

### [Image Optimizer](../labs/image-optimizer/)

Barras com o tamanho de entrada e de saída, percentual e economia em bytes.

Os perfis combinam formato, qualidade e limite de tamanho. Testei a troca para miniaturas de 512 px, recálculo e bloqueio dos links antigos. Baixei e validei um ZIP com quatro arquivos cujos nomes colidiam.

| Antes | Depois |
|---|---|
| [![Image Optimizer antes](../.github/comparativos/revisao-46/image-optimizer-antes.webp)](../.github/comparativos/revisao-46/image-optimizer-antes.webp) | [![Image Optimizer depois](../.github/comparativos/revisao-46/image-optimizer-depois.webp)](../.github/comparativos/revisao-46/image-optimizer-depois.webp) |

### [Paint Lab](../labs/paint/)

Quatro pontas com amostra visual da tinta e controle de espelhamento no painel do pincel.

Testei os traços no canvas, a pressão, o espelho, desfazer e refazer. O par de traços espelhados conta como uma única ação.

| Antes | Depois |
|---|---|
| [![Paint Lab antes](../.github/comparativos/revisao-46/paint-antes.webp)](../.github/comparativos/revisao-46/paint-antes.webp) | [![Paint Lab depois](../.github/comparativos/revisao-46/paint-depois.webp)](../.github/comparativos/revisao-46/paint-depois.webp) |

## Validação

As verificações locais cobriram 574 imagens, 85 modelos GLB ou glTF e seis ambientes HDR. As 92 capturas da galeria têm 512 × 328 e 1280 × 800 pixels. Os 41 testes dos motores de Poker e Xadrez, dos controles e das ultrapassagens passaram. O roteiro de Nina levou os sete animais para casa. Os de João, da Menina e da Jornada chegaram ao final dos cinco capítulos de cada história. O recurso de pular a abertura agora remove a cortina escura mesmo se o navegador estiver desenhando poucos quadros.

O Chromium abriu os apps em 375 × 667, 390 × 844, 667 × 375 e 1280 × 800. A automação verifica carregamento, erros no console, largura do documento e os controles específicos de cada roteiro. Alguns roteiros avançam a simulação em passos fixos. Para inspecionar certos estados, como telas finais, foram usados pontos de teste e cenários preparados. Isso não cobre todas as combinações de fases, entradas, dispositivos e opções.

A renderização WebGL usou SwiftShader. O desempenho sustentado, a autonomia, os controles físicos e o áudio em hardware real precisam de uma rodada em aparelhos. A biblioteca de Videogame foi testada com o catálogo, as capas e uma sessão simulada. O servidor de jogos não respondeu no ambiente de teste.

### Reproduzir

Na raiz do projeto, com Node.js e Chromium disponíveis, execute as verificações estáticas e inicie o servidor.

```sh
node tests/catalog.mjs
node tests/compact-models.mjs
node tests/geometry.mjs
node tests/adventure-physics.mjs
node tests/character-motion.mjs
node --test labs/poker/tests/*.test.mjs labs/xadrez/tests/*.test.mjs tests/controls.mjs tests/gamepad.mjs tests/overtake.mjs
python3 -m http.server 8000 --bind 127.0.0.1
```

Em outro terminal, use um perfil temporário. Os roteiros gravam progresso e preferências no navegador. As capturas da galeria ficam em [labs/previews](../labs/previews).

```sh
chromium --headless=new --enable-unsafe-swiftshader --remote-debugging-port=9222 --user-data-dir="$(mktemp -d)" about:blank &
export CHROME_URL=http://127.0.0.1:9222 LAB_URL=http://127.0.0.1:8000
export CHROME_TIMEOUT_MS=180000
CHECK_RENDER=1 CHECK_IMAGES=1 node tests/playground-browser.mjs
```

O prazo ampliado vale apenas para as respostas do Chromium em máquinas com renderização por CPU. Para testar um conjunto menor, passe os nomes das pastas, por exemplo `node tests/playground-browser.mjs orbis nina paint`.
