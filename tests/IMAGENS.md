# Playground · imagens e interação dos 46 labs

Comparei a [base do PR](https://github.com/diogopaulino/diogopaulino.github.io/tree/044b647dab1dc0a7c4b1dd9e33b17b6b2f96ec06) com [a versão testada](https://github.com/diogopaulino/diogopaulino.github.io/tree/38587de2e14ee9551b951a7d3a8745b1a97387a2). Mantive a home, a foto e o botão “Explorar labs” iguais à base. A home recebeu 49.480 bytes nas três medições.

[Antes e depois por lab](#comparativo-por-lab) · [716 medições](../.github/comparativos/imagens/metricas.csv) · [Auditoria inicial](PLAYGROUND.md) · [Segunda revisão](REFINO.md) · [Reprodução](#como-reproduzir)

## Capas do Mega Drive

Restaurei as capas originais do [catálogo do Mega Drive](../labs/videogame/games.js) e removi as ilustrações geradas. Percorri os 194 jogos no Chrome e confirmei 193 capas carregadas do [acervo Libretro](https://github.com/libretro-thumbnails/Sega_-_Mega_Drive_-_Genesis/tree/master/Named_Boxarts). Corrigi o endereço de Turrican. Fido Dido já estava sem capa no catálogo original e mantém o título do cartucho. Atualizei a [prévia da galeria](../labs/previews/full/videogame.jpg) e o [comparativo da restauração](../.github/comparativos/imagens/cena-videogame.webp).

As medições agregadas e o CSV abaixo documentam a rodada de imagens anterior à restauração. A nova coleta do Videogame registrou 2.871.838 bytes na sequência de quatro tamanhos e 7.440.148 bytes na sessão separada de desktop. O volume recebido varia com a rede e o momento da coleta.

## Galeria e imagens dos links

Refiz as 46 miniaturas com capturas do Chrome. Os WebPs de 512 × 328 ocupam juntos 609.230 bytes. As 46 imagens maiores em JPEG progressivo somam 5.227.383 bytes. A grade carrega as miniaturas. A prévia pede a imagem de 1280 × 800 do lab selecionado e recorre à miniatura se a transferência falhar. Open Graph, Twitter e JSON-LD usam a mesma imagem grande. A foto da home aparecia nos links de 43 labs.

[Prévia no celular](../.github/comparativos/imagens/previa-movel.webp) · [Prévia no desktop](../.github/comparativos/imagens/previa-desktop.webp)

Desenhei emblemas vetoriais para as 46 abas e apliquei 41 deles também nos cabeçalhos. Mantive as cinco assinaturas próprias restantes e o favicon de reserva.

![Emblemas dos 46 labs em fundo claro e escuro](../.github/comparativos/imagens/emblemas.png)

## Medições

| Entradas dos 46 labs | Base `044b647` | Rodada anterior `de03896` | Atual `38587de` |
| --- | ---: | ---: | ---: |
| Total recebido na sequência de quatro resoluções | 332,17 MB | 202,47 MB | 197,74 MB |
| Mediana do evento load | 49,5 ms | 44 ms | 44,5 ms |
| Mediana de memória JS em uso no desktop | 1,76 MiB | 1,73 MiB | 1,78 MiB |
| Mediana do p95 do intervalo de animação | 16,7 ms | 16,7 ms | 16,7 ms |
| Elementos abaixo de 44 px nas três vistas de celular | 295 | 97 | 100 |

O total caiu **40,47%** em relação à base e 4,73 MB em relação à rodada anterior. As 46 páginas foram abertas separadamente. Em cada página, comecei em 375 × 667, passei por 390 × 844 e 667 × 375 e terminei em 1280 × 800. Os bytes são cumulativos nessa sequência. O evento load é da primeira navegação e pode ocorrer antes do fim da preparação do cenário. A medição de 820 × 1180 foi independente.

- **Distribuição.** Na última rodada, 42 entradas passaram a receber mais dados e 4 receberam menos. A maior alta foi a do Piano, com 35.369 bytes a mais. A galeria passou de 384.625 para 397.287 bytes, fora do total dos labs.
- **Videogame.** O catálogo passou de 5.058.029 para 298.896 bytes. Em um teste separado daquela rodada com imagens externas ativas, recebeu 4.042.883 bytes. O volume externo varia com a rede e a largura. A consulta de disponibilidade da biblioteca falhou com `ERR_NAME_NOT_RESOLVED`. A busca e a abertura do seletor de arquivo local continuam disponíveis. Não testei execução de ROMs.
- **Xadrez.** Registrei 883 ms antes e 2.372 ms depois na coleta principal. Repeti em perfis novos, alternando as versões. Obtive 1.042, 1.105 e 1.118 ms antes, contra 1.506, 966 e 908 ms depois. Mantive o resultado da primeira coleta no CSV. A página carrega Babylon.js de um CDN e os tempos variam.
- **Cenas em uso.** Nas 46 sessões separadas de desktop, o total passou de 341,31 MB para 334,67 MB. A mediana do heap JS passou de 1,93 para 2,05 MiB. A mediana do p95 ficou em 16,7 ms. Essas amostras curtas de `requestAnimationFrame` incluem a sincronização da tela. Não demonstram 60 FPS sustentados ou custo de GPU.

## Comparativo por lab

A primeira coluna compara a entrada original da master com a atual no mesmo tamanho. A segunda compara o lab em uso na rodada anterior e na atual em 1280 × 800. A terceira abre a imagem do link compartilhado. A coluna de mudanças descreve a última rodada. As revisões anteriores estão em [Playground](PLAYGROUND.md) e [Refino](REFINO.md). Movimentos, horário, carregamento e cenários aleatórios variam entre capturas.

| Entrada | Em uso | Imagem do link | Última rodada | MB na entrada, base → atual |
| --- | --- | --- | --- | ---: |
| [Galeria · 375×667](../.github/comparativos/imagens/galeria.webp) | [Celular](../.github/comparativos/imagens/previa-movel.webp) | [Ampliar](../.github/comparativos/imagens/previa-desktop.webp) | Incluí navegação pelas prévias filtradas, seleção direta, deslize, setas e retorno do foco. As imagens grandes só entram quando a pessoa abre a prévia. | 0,36 → 0,40 |
| [Aurora Flow · 1280×800](../.github/comparativos/imagens/aurora-flow.webp) | [Comparar](../.github/comparativos/imagens/cena-aurora-flow.webp) | [1280 × 800](../labs/previews/full/aurora-flow.jpg) | Desenhei mares lunares e crateras com relevo de luz e sombra. Reutilizo o disco da Lua e ajusto o halo de cada cena em separado. | 0,18 → 0,18 |
| [Beige Box · 1280×800](../.github/comparativos/imagens/beige-box.webp) | [Comparar](../.github/comparativos/imagens/cena-beige-box.webp) | [1280 × 800](../labs/previews/full/beige-box.jpg) | Usei o quarto em funcionamento como imagem do link. O emblema reproduz o monitor e o prompt em duas cores. | 1,41 → 1,41 |
| [Calculator · 375×667](../.github/comparativos/imagens/calculator.webp) | [Comparar](../.github/comparativos/imagens/cena-calculator.webp) | [1280 × 800](../labs/previews/full/calculator.jpg) | A tecla da operação pendente fica marcada inclusive ao digitar pelo teclado físico. O destaque sai quando a expressão avança. | 0,19 → 0,19 |
| [Castelo Estelar · 1280×800](../.github/comparativos/imagens/castelo-estelar.webp) | [Comparar](../.github/comparativos/imagens/cena-castelo-estelar.webp) | [1280 × 800](../labs/previews/full/castelo-estelar.jpg) | Ajustei os materiais compartilhados do terreno e usei a trilha de pedras iluminada na prévia. O emblema traz as torres e a estrela. | 21,48 → 8,91 |
| [Claude Bros · 375×667](../.github/comparativos/imagens/claude-bros.webp) | [Comparar](../.github/comparativos/imagens/cena-claude-bros.webp) | [1280 × 800](../labs/previews/full/claude-bros.jpg) | Desenhei o emblema em pixels e usei uma cena da fase com plataformas e água na miniatura e no link. | 20,05 → 10,69 |
| [Cúpola 64 · 1280×800](../.github/comparativos/imagens/cupola-64.webp) | [Comparar](../.github/comparativos/imagens/cena-cupola-64.webp) | [1280 × 800](../labs/previews/full/cupola-64.jpg) | Usei o canal já disponível da textura de rugosidade para escurecer as cavidades nos materiais do terreno e dos objetos. | 1,28 → 1,30 |
| [CyberOS Terminal · 667×375](../.github/comparativos/imagens/cyberos.webp) | [Comparar](../.github/comparativos/imagens/cena-cyberos.webp) | [1280 × 800](../labs/previews/full/cyberos.jpg) | Redesenhei os quatro ícones do dock em SVG. Os controles mantêm rótulos e contraste na paleta de fósforo verde. | 0,21 → 0,22 |
| [Talk · 375×667](../.github/comparativos/imagens/english-duo.webp) | [Comparar](../.github/comparativos/imagens/cena-english-duo.webp) | [1280 × 800](../labs/previews/full/english-duo.jpg) | Substituí as bandeiras por amostras de escrita dos oito idiomas. A seleção e a aula usam os mesmos sinais e a sequência tem uma chama vetorial. | 0,30 → 0,30 |
| [Grão · 375×667](../.github/comparativos/imagens/grao.webp) | [Comparar](../.github/comparativos/imagens/cena-grao.webp) | [1280 × 800](../labs/previews/full/grao.jpg) | Desenhei os doze ícones de bebidas e alimentos. Os atalhos e o diário usam a mesma ilustração, mantendo a compatibilidade com registros anteriores. | 0,15 → 0,16 |
| [Gravity · 1280×800](../.github/comparativos/imagens/gravity.webp) | [Comparar](../.github/comparativos/imagens/cena-gravity.webp) | [1280 × 800](../labs/previews/full/gravity.jpg) | Reprojetei as bandas de gás pela latitude. A mancha gira sobre o disco e reaproveito o desenho das nuvens e sombras. | 0,27 → 0,27 |
| [O Guerreiro e o Castelo · 1280×800](../.github/comparativos/imagens/guerreiro-castelo.webp) | [Comparar](../.github/comparativos/imagens/cena-guerreiro-castelo.webp) | [1280 × 800](../labs/previews/full/guerreiro-castelo.jpg) | Escolhi o duelo junto à lareira para a apresentação. O novo escudo com espada identifica a aba e o lab. | 45,60 → 33,28 |
| [Image Editor · 1280×800](../.github/comparativos/imagens/image-editor.webp) | [Comparar](../.github/comparativos/imagens/cena-image-editor.webp) | [1280 × 800](../labs/previews/full/image-editor.jpg) | Incluí quatro fotos livres e preservei as ilustrações. Uso miniaturas de 288 px e abro o arquivo maior só ao selecionar o exemplo. | 0,36 → 0,21 |
| [Image Optimizer · 1280×800](../.github/comparativos/imagens/image-optimizer.webp) | [Comparar](../.github/comparativos/imagens/cena-image-optimizer.webp) | [1280 × 800](../labs/previews/full/image-optimizer.jpg) | A demonstração passa a comprimir duas fotos locais, uma com detalhes finos e outra com áreas regulares. Preservei a importação dos arquivos pessoais. | 0,17 → 0,17 |
| [João e o Pé de Feijão · 1280×800](../.github/comparativos/imagens/joao-e-o-pe-de-feijao.webp) | [Comparar](../.github/comparativos/imagens/cena-joao-e-o-pe-de-feijao.webp) | [1280 × 800](../labs/previews/full/joao-e-o-pe-de-feijao.jpg) | Refinei a trama do tecido e as transições do terreno no kit 3D. A prévia mostra o trajeto da vila com a vaca. | 43,06 → 27,77 |
| [A Jornada do Anel · 375×667](../.github/comparativos/imagens/jornada-do-anel.webp) | [Comparar](../.github/comparativos/imagens/cena-jornada-do-anel.webp) | [1280 × 800](../labs/previews/full/jornada-do-anel.jpg) | Ajustei os materiais compartilhados de veste e solo. A imagem do link acompanha o personagem na trilha, com os campos ao fundo. | 32,36 → 18,35 |
| [Jungle Run · 667×375](../.github/comparativos/imagens/jungle-run.webp) | [Comparar](../.github/comparativos/imagens/cena-jungle-run.webp) | [1280 × 800](../labs/previews/full/jungle-run.jpg) | Desenhei uma folha em duas cores e usei a corrida sob a Lua como apresentação da experiência. | 0,40 → 0,40 |
| [Jurassic · 1280×800](../.github/comparativos/imagens/jurassic.webp) | [Comparar](../.github/comparativos/imagens/cena-jurassic.webp) | [1280 × 800](../labs/previews/full/jurassic.jpg) | Refinei as fibras e a borda da íris das criaturas. Separei o cache dos materiais de pele quando muda a rugosidade ou o brilho. | 18,77 → 11,28 |
| [Kong Kong · 375×667](../.github/comparativos/imagens/kong-kong.webp) | [Comparar](../.github/comparativos/imagens/cena-kong-kong.webp) | [1280 × 800](../labs/previews/full/kong-kong.jpg) | Desenhei o barril em pixels e escolhi uma fase na mata com plataformas, moedas e bandeira para o link. | 0,25 → 0,25 |
| [Lunar Lander · 375×667](../.github/comparativos/imagens/lander.webp) | [Comparar](../.github/comparativos/imagens/cena-lander.webp) | [1280 × 800](../labs/previews/full/lander.jpg) | Desenhei o módulo em pixels. A prévia mostra o voo, a superfície lunar, os instrumentos e a área de pouso. | 0,16 → 0,16 |
| [Matrix · 1280×800](../.github/comparativos/imagens/matrix.webp) | [Comparar](../.github/comparativos/imagens/cena-matrix.webp) | [1280 × 800](../labs/previews/full/matrix.jpg) | Ajustei o espaço entre colunas pela largura mediana dos caracteres e limitei o halo à célula do glifo. | 0,15 → 0,15 |
| [A Menina da Lanterna · 1280×800](../.github/comparativos/imagens/menina-da-lanterna.webp) | [Comparar](../.github/comparativos/imagens/cena-menina-da-lanterna.webp) | [1280 × 800](../labs/previews/full/menina-da-lanterna.jpg) | Refinei o tecido e as marcas na pele dos personagens do kit 3D. Escolhi a cena da lanterna entre os campos. | 33,37 → 12,42 |
| [Campo Minado 95 · 375×667](../.github/comparativos/imagens/minesweeper.webp) | [Comparar](../.github/comparativos/imagens/cena-minesweeper.webp) | [1280 × 800](../labs/previews/full/minesweeper.jpg) | Desenhei em grade de 16 px a picareta, a bandeira, as minas, os erros e os rostos de abertura, derrota e vitória. | 0,12 → 0,12 |
| [Neon Rider · 1280×800](../.github/comparativos/imagens/neon-rider.webp) | [Comparar](../.github/comparativos/imagens/cena-neon-rider.webp) | [1280 × 800](../labs/previews/full/neon-rider.jpg) | Desenhei o sinal de direção em duas cores e usei a largada na pista com reflexos para apresentar o jogo. | 1,20 → 1,22 |
| [Nina · 1280×800](../.github/comparativos/imagens/nina.webp) | [Comparar](../.github/comparativos/imagens/cena-nina.webp) | [1280 × 800](../labs/previews/full/nina.jpg) | Refinei olhos e materiais de criatura no módulo compartilhado. A prévia mostra a raposa chegando à clareira. | 27,94 → 16,78 |
| [Orbis · 1280×800](../.github/comparativos/imagens/orbis.webp) | [Comparar](../.github/comparativos/imagens/cena-orbis.webp) | [1280 × 800](../labs/previews/full/orbis.jpg) | Corrigi a amostragem e as derivadas na emenda das texturas esféricas e as transições de iluminação do shader. | 1,13 → 1,13 |
| [Paint Lab · 1280×800](../.github/comparativos/imagens/paint.webp) | [Comparar](../.github/comparativos/imagens/cena-paint.webp) | [1280 × 800](../labs/previews/full/paint.jpg) | O cursor segue pressão e zoom pela mesma fórmula do traço da caneta. Evitei reescrever as dimensões quando o diâmetro fica igual. | 0,19 → 0,19 |
| [Partitura: Maestro Quest · 375×667](../.github/comparativos/imagens/partitura.webp) | [Comparar](../.github/comparativos/imagens/cena-partitura.webp) | [1280 × 800](../labs/previews/full/partitura.jpg) | Troquei as linhas repetidas do fundo por uma textura discreta de fibra de papel. A prévia mostra uma escala em reprodução. | 0,19 → 0,20 |
| [Piano · 375×667](../.github/comparativos/imagens/piano.webp) | [Comparar](../.github/comparativos/imagens/cena-piano.webp) | [1280 × 800](../labs/previews/full/piano.jpg) | Usei no gabinete a textura de madeira escura da biblioteca PBR local. Mantive a faixa de leitura dos acordes sobre o teclado. | 0,12 → 0,16 |
| [Poker · 375×667](../.github/comparativos/imagens/poker.webp) | [Comparar](../.github/comparativos/imagens/cena-poker.webp) | [1280 × 800](../labs/previews/full/poker.jpg) | Desenhei uma espada com detalhe dourado e usei a mesa em partida com cartas e fichas na apresentação do link. | 0,49 → 0,50 |
| [Pomodoro · 375×667](../.github/comparativos/imagens/pomodoro.webp) | [Comparar](../.github/comparativos/imagens/cena-pomodoro.webp) | [1280 × 800](../labs/previews/full/pomodoro.jpg) | O ponteiro acompanha o arco de tempo restante, inclusive ao estender ou reiniciar. A transição respeita a redução de movimento. | 0,20 → 0,21 |
| [PS5 Controller · 375×667](../.github/comparativos/imagens/ps5-controller.webp) | [Comparar](../.github/comparativos/imagens/cena-ps5-controller.webp) | [1280 × 800](../labs/previews/full/ps5-controller.jpg) | Passei o microrrelevo do controle para um mapa de canal único com mipmaps. A base ocupa 4.096 bytes antes dos níveis menores. | 8,04 → 8,04 |
| [Pulsar · 1280×800](../.github/comparativos/imagens/pulsar.webp) | [Comparar](../.github/comparativos/imagens/cena-pulsar.webp) | [1280 × 800](../labs/previews/full/pulsar.jpg) | Desenhei a poeira da nebulosa na camada de meia resolução. Corrigi os valores negativos da opacidade das estrelas. | 0,15 → 0,15 |
| [Quimera · 1280×800](../.github/comparativos/imagens/quimera.webp) | [Comparar](../.github/comparativos/imagens/cena-quimera.webp) | [1280 × 800](../labs/previews/full/quimera.jpg) | Ajustei os materiais do personagem compartilhado e a trama da roupa. A prévia mostra o personagem de frente e as opções de personalização. | 8,96 → 4,02 |
| [Rastro Vermelho · 375×667](../.github/comparativos/imagens/rastro-vermelho.webp) | [Comparar](../.github/comparativos/imagens/cena-rastro-vermelho.webp) | [1280 × 800](../labs/previews/full/rastro-vermelho.jpg) | Desenhei a silhueta de um chapéu de aba larga e escolhi a fogueira e o cavalo no acampamento para a apresentação. | 8,25 → 8,27 |
| [Ravi 1·2·3 · 375×667](../.github/comparativos/imagens/ravi-123.webp) | [Comparar](../.github/comparativos/imagens/cena-ravi-123.webp) | [1280 × 800](../labs/previews/full/ravi-123.jpg) | Desenhei os blocos numerados do emblema. Usei a festa com os números que a criança pode escolher como prévia. | 0,25 → 0,26 |
| [River Knight · 1280×800](../.github/comparativos/imagens/river-knight.webp) | [Comparar](../.github/comparativos/imagens/cena-river-knight.webp) | [1280 × 800](../labs/previews/full/river-knight.jpg) | Refinei a mistura das texturas nas encostas no perfil alto. A imagem do link mostra o barco navegando no cânion. | 29,62 → 15,83 |
| [Rock Kombat · 1280×800](../.github/comparativos/imagens/rock-kombat.webp) | [Comparar](../.github/comparativos/imagens/cena-rock-kombat.webp) | [1280 × 800](../labs/previews/full/rock-kombat.jpg) | Desenhei uma marca angular em duas tintas. O link mostra o combate em curso com a arena e os medidores dos lutadores. | 1,52 → 0,79 |
| [Santos, 1908 · 1280×800](../.github/comparativos/imagens/santos-1908.webp) | [Comparar](../.github/comparativos/imagens/cena-santos-1908.webp) | [1280 × 800](../labs/previews/full/santos-1908.jpg) | Desenhei o vapor visto de proa e escolhi uma tomada do navio com névoa para a apresentação do link. | 1,33 → 1,35 |
| [Santos Orla 3D · 1280×800](../.github/comparativos/imagens/santos-orla-3d.webp) | [Comparar](../.github/comparativos/imagens/cena-santos-orla-3d.webp) | [1280 × 800](../labs/previews/full/santos-orla-3d.jpg) | Alinhei o relevo e as juntas à pedra portuguesa, separando altura e cor do mosaico. Reduzi a área de cálculo das marcas na areia. | 5,45 → 3,69 |
| [Retro Snake · 375×667](../.github/comparativos/imagens/snake.webp) | [Comparar](../.github/comparativos/imagens/cena-snake.webp) | [1280 × 800](../labs/previews/full/snake.jpg) | Apliquei textura acetinada, sulcos no direcional, grelha com sombra e serigrafia verde ao portátil. | 0,12 → 0,13 |
| [Neon Invaders · 1280×800](../.github/comparativos/imagens/space-shooter.webp) | [Comparar](../.github/comparativos/imagens/cena-space-shooter.webp) | [1280 × 800](../labs/previews/full/space-shooter.jpg) | Desenhei a nave em pixels e usei uma onda de inimigos sobre a curva do planeta para apresentar o jogo. | 0,15 → 0,15 |
| [RakuRaku Dinokun · 375×667](../.github/comparativos/imagens/tamagotchi.webp) | [Comparar](../.github/comparativos/imagens/cena-tamagotchi.webp) | [1280 × 800](../labs/previews/full/tamagotchi.jpg) | Desenhei o aparelho em miniatura. A prévia em alta resolução mostra a carcaça amarela e a tela de ajuste do relógio. | 0,16 → 0,17 |
| [Tetris 90s · 375×667](../.github/comparativos/imagens/tetris.webp) | [Comparar](../.github/comparativos/imagens/cena-tetris.webp) | [1280 × 800](../labs/previews/full/tetris.jpg) | Refinei o plástico, as setas do direcional e as aberturas do alto-falante. Desenhei uma inscrição âmbar para o portátil. | 0,15 → 0,16 |
| [Videogame · 1280×800](../.github/comparativos/imagens/videogame.webp) | [Comparar](../.github/comparativos/imagens/cena-videogame.webp) | [1280 × 800](../labs/previews/full/videogame.jpg) | Restaurei as capas originais e preservei o carregamento sob demanda. A segunda coluna compara a versão ilustrada com a restaurada. | 10,44 → 2,87 |
| [Winamp JS · 1280×800](../.github/comparativos/imagens/winamp.webp) | [Comparar](../.github/comparativos/imagens/cena-winamp.webp) | [1280 × 800](../labs/previews/full/winamp.jpg) | Separei os níveis do espectro como LEDs e mantive o marcador de pico visível mesmo na amplitude máxima. | 0,18 → 0,18 |
| [Xadrez · 375×667](../.github/comparativos/imagens/xadrez.webp) | [Comparar](../.github/comparativos/imagens/cena-xadrez.webp) | [1280 × 800](../labs/previews/full/xadrez.jpg) | Desenhei uma coroa e substituí a imagem compartilhada por uma tomada do tabuleiro em perspectiva, com as peças e o painel da partida. | 5,66 → 5,66 |

## Exemplos em uso

Comparei [a rodada anterior](https://github.com/diogopaulino/diogopaulino.github.io/tree/de0389660c1d0ba39d48430d0a59f288a6459b19) com a atual depois de repetir a interação em 1280 × 800.

[Image Editor](../.github/comparativos/imagens/cena-image-editor.webp) · [Image Optimizer](../.github/comparativos/imagens/cena-image-optimizer.webp) · [Santos Orla 3D](../.github/comparativos/imagens/cena-santos-orla-3d.webp) · [Cúpola 64](../.github/comparativos/imagens/cena-cupola-64.webp) · [Gravity](../.github/comparativos/imagens/cena-gravity.webp) · [Aurora Flow](../.github/comparativos/imagens/cena-aurora-flow.webp)

## Fontes e produção

- [Fotos do editor e do otimizador, autores e licenças](../labs/image-editor/samples/README.md). As quatro imagens são de domínio público ou CC0.
- [Créditos dos materiais, modelos e ambientes do kit 3D](../labs/shared/assets/README.md). Reaproveitei no Piano a [madeira escura do Poly Haven](https://polyhaven.com/a/dark_wooden_planks).
- Desenhei os [emblemas](../labs/marks/), os símbolos em pixel art, a [fibra do papel](../labs/partitura/fibra.svg) e o [grão do plástico](../labs/shared/case-grain.svg) para o projeto.
- As imagens de apresentação são capturas reais dos labs. Usei as cenas em uso, com exceção do Talk, que abre na escolha de idioma. A grade usa um corte central de 1248 × 800 redimensionado para 512 × 328. Os JPEGs de compartilhamento preservam o quadro inteiro.

## Como reproduzir

Sirva a raiz com `python3 -m http.server 8000`. Use Node 22.15 ou posterior e o Chrome com perfil descartável na porta de depuração local 9222. Os testes modificam partidas, históricos e preferências nesse perfil. Reinicie com perfil limpo entre coletas.

```sh
node --test tests/{catalog,geometry,gamepad}.mjs labs/{poker,xadrez}/tests/*.mjs
CHECK_IMAGES=1 node tests/playground-browser.mjs
CAPTURE=/tmp/entrada node tests/playground-browser.mjs
CAPTURE=/tmp/tablet CAPTURE_MODE=tablet node tests/playground-browser.mjs
CAPTURE=/tmp/cenas CAPTURE_MODE=scene node tests/playground-browser.mjs
```

## Cobertura e limites

- Passaram 36 testes locais e os roteiros de navegador nas 48 páginas. Após os últimos ajustes, repeti os testes das páginas afetadas. Conferi a primeira lição nos oito idiomas, resultados de jogos, controles, arquivos de exemplo, histórico de camadas e a diferença de diâmetro do cursor por pressão simulada.
- Chrome 159 decodificou as 532 imagens independentes em `labs/`. Verifiquei os tamanhos das imagens da galeria e dos mapas de textura, as referências e limites dos buffers de 51 modelos glTF/GLB e os cabeçalhos de 6 arquivos HDR. A inspeção dos arquivos não substitui uma avaliação artística de cada modelo.
- As 240 vistas de entrada não tiveram excesso de largura. Abri também as 46 imagens ampliadas nas cinco resoluções, com 230 combinações. Conferi filtros, lista, setas, gesto de deslizar, escolha direta e retorno do foco.
- As 100 ocorrências de elementos compactos incluem botões com extensões em CSS, campos auxiliares e caixas de seleção com rótulos clicáveis. As três ocorrências adicionais vinham do seletor de capas, que removi depois da coleta. Os testes de área de toque nos portáteis, no Lander e no Campo Minado passaram. A checagem de nomes registrou 14 alertas, concentrados nos capítulos e no dossiê recolhidos. Veja os [limites da análise anterior](REFINO.md#cobertura-e-limites).
- Faltam testes de longa duração, uso da GPU, Safari, aparelhos físicos, leitor de tela, caneta, MIDI e gamepad reais. Não validei todas as combinações de telas, fases e comandos nem a conformidade integral com WCAG 2.2 AA. Preservei parte das texturas, personagens, animações e modelos existentes. As cenas de Santos continuam interpretações visuais.
