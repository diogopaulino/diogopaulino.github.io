# Jogabilidade · 17 jogos

Comparei a [rodada de imagens](https://github.com/diogopaulino/diogopaulino.github.io/tree/15ad21e05d9e47c85746a63961af90fd117c86a9) com [os ajustes de jogabilidade](https://github.com/diogopaulino/diogopaulino.github.io/tree/529bd7478310c305f9ff52d3e9d24ed1a160f694). Mantive a home, a foto e o acesso aos labs iguais aos da base do PR.

[Antes e depois nos 46 labs](IMAGENS.md#comparativo-por-lab) · [Alterações por jogo](#por-jogo) · [204 medições](../.github/comparativos/jogabilidade/metricas.csv) · [Testes de partida](action-controls.mjs)

## Antes e depois

As imagens registram o mesmo procedimento nas duas versões. A ordem, os alvos e a posição dos veículos podem variar conforme a simulação. Os três jogos continuam sendo renderizados durante a partida.

### River Knight

A dica e a mensagem de largada cobriam a mira. Separei os avisos dos controles e coloquei a recarga no botão do canhão. Nas duas versões dei um comando de disparo 75 ms antes de terminar a recarga e avancei oito passos de 1/60 s. O tiro só saiu na segunda versão.

![River Knight em 375 por 667](../.github/comparativos/jogabilidade/rio-375.webp)

[Conferir o mesmo teste em 667 × 375](../.github/comparativos/jogabilidade/rio-667.webp)

### Neon Invaders

Escolhi a dificuldade normal e segurei o disparo por 310 passos de 1/120 s com a mesma sequência de números pseudoaleatórios. Pausei, retomei e forcei o encerramento para inspecionar os resultados.

![Neon Invaders em 390 por 844, com disparo contínuo](../.github/comparativos/jogabilidade/missao-390.webp)

[Entrada](../.github/comparativos/jogabilidade/inicio-375.webp) · [Partida no desktop](../.github/comparativos/jogabilidade/missao-1280.webp) · [Pausa](../.github/comparativos/jogabilidade/pausa-375.webp) · [Resultado](../.github/comparativos/jogabilidade/fim-667.webp)

### Neon Rider

Pausei depois de 480 passos de 1/120 s, incluindo a contagem de largada. Verifiquei o marcador de distância, os botões, o estado da corrida e a retomada pelo controle.

![Neon Rider em 667 por 375](../.github/comparativos/jogabilidade/moto-667.webp)

[Ver a pausa em 375 × 667](../.github/comparativos/jogabilidade/moto-375.webp)

## Casos reproduzidos no Chrome

| Cenário | Antes | Depois |
| --- | --- | --- |
| Dois tiros atingem a nave no mesmo passo | Exceção ao ler o segundo tiro | Uma vida perdida e simulação ativa |
| Dois toques em 16,7 ms | Dois tiros | Um tiro dentro da cadência |
| Virar de 390 × 844 para 667 × 375 com a formação avançada 95 px | Uma vida perdida, 32 inimigos viravam 24 | Mesmas vidas e 32 inimigos dentro do campo |
| Segurar ← e A, depois soltar A | Tetris, Cúpola e River Knight paravam | Os três mantêm a direção |
| Soltar um de dois dedos no propulsor | Motor desligado | Motor ligado até a última soltura |
| Manter P na Cúpola | A repetição retomava o jogo | Jogo continua pausado |
| Pressionar Start, soltar e pressionar de novo | Neon Rider e Rock Kombat ficavam pausados | Ambos retomam |
| Bloquear a leitura de controles no Neon Rider | A leitura gerava exceção | Teclado continua dirigindo |
| Cancelar toque no Campo Minado sem evento de perda de captura | Bandeira após 450 ms | Casa fechada após 510 ms |
| Dois dedos no botão esquerdo do Tamagotchi | Primeiro dedo liberava o botão | O segundo mantém a pressão |
| Soltar a seta no Tamagotchi com Ctrl pressionado | Botão preso | Botão livre |

## Por jogo

Os tempos são de sessões iniciadas diretamente em 1280 × 800. A coluna de carga mostra o evento `load`, que pode ocorrer antes da montagem da cena. A última coluna mostra o percentil 95 dos intervalos de `requestAnimationFrame` já com a experiência em uso. Nas duas colunas os valores estão em milissegundos, antes → depois.

| Jogo | Alteração | Carga | p95 |
| --- | --- | ---: | ---: |
| Neon Invaders | Implementei a defesa por pulso a cada oito abates. A nave ganha 25 pontos por tiro interceptado. A mira mostra a trajetória antes da salva. Corrigi disparos sobrepostos e a troca de orientação e refiz a pausa, a tela de resultado e o painel de comandos. | 50 → 50 | 16,8 → 16,7 |
| River Knight | Concentrei os instrumentos no topo e deixei livre a linha de mira. O anel do canhão indica a recarga. Um toque até 120 ms antes do fim da recarga fica na fila. Pausar limpa a fila. | 570 → 569 | 16,8 → 16,7 |
| Neon Rider | Passei a medir a distância entre as laterais durante toda a ultrapassagem. Uma passagem limpa a menos de 90 cm e acima de 80 km/h devolve 8% de nitro. Outra em até 3 s devolve 12% e as seguintes chegam a 16%. Uma colisão quebra a série. A pausa mostra o percurso e suspende o desenho da pista. | 235 → 231 | 16,8 → 16,7 |
| Cúpola 64 | Separei teclas equivalentes e dedos de salto, agachamento e câmera. A pausa funciona mesmo com a tecla mantida. No controle, A pula, B agacha e LB e RB giram a câmera. | 47 → 43 | 16,7 → 16,7 |
| Lunar Lander | Mantive a propulsão enquanto houver um dedo ou tecla pressionada. Acrescentei controle da atitude e do acelerador pelo gamepad. O piloto de teste pousou nos três níveis. | 43 → 36 | 16,7 → 16,7 |
| Tetris 90s | Durante a animação da linha, a reserva e o último giro valem para a peça que vai entrar. A queda instantânea fica na peça anterior. Toque, teclado e gamepad compartilham a repetição lateral. | 33 → 37 | 16,7 → 16,8 |
| Retro Snake | Liguei o direcional e o analógico à fila de curvas. Filtrei repetições do teclado para preservar a ordem das viradas e evitar uma segunda pausa. | 43 → 45 | 16,7 → 16,8 |
| Jungle Run | Separei salto, corrida e escalada entre tela e controle físico. O toque no cenário também prepara o salto. O roteiro completou quatro fases e entrou na quinta. | 164 → 196 | 16,8 → 16,7 |
| Claude Bros | Mantive movimento e salto enquanto ao menos um dedo segura o botão. Tratei a perda da captura do toque, inclusive quando o navegador recusa a captura inicial. | 317 → 323 | 16,8 → 16,7 |
| Kong Kong | Preservei o comando do segundo dedo e separei a pressão contínua do impulso de pular, subir ou rolar. Limpei os estados visuais ao interromper o gesto. | 32 → 33 | 16,7 → 16,8 |
| Jurassic | Acrescentei direção e câmera analógicas, aceleração e freio proporcionais nos gatilhos, freio de mão, faróis e observação. O gesto do segundo dedo deixou de deslocar o primeiro. | 41 → 48 | 16,7 → 16,7 |
| A Jornada do Anel | Separei os analógicos de movimento e câmera. A pula, B ataca e X interage. Durante um diálogo o botão avança a conversa sem preparar um salto. Nomeei os capítulos para leitores de tela. | 149 → 142 | 16,7 → 16,7 |
| A Menina da Lanterna | A aciona a luz e X interage. Corrigi a corrida presa, limpei os comandos da pausa e ampliei os botões de som e pausa. Cada capítulo anuncia a ordem e o título. | 80 → 82 | 16,7 → 16,7 |
| João e o Pé de Feijão | Separei o gesto da câmera do direcional e preservei a duração do salto quando um segundo dedo sai. A pula e X interage. Ampliei os botões e identifiquei os capítulos bloqueados. | 674 → 181 | 16,7 → 16,7 |
| Rock Kombat | O Start agora pausa e retoma a luta após ser solto. Na pausa, só leio o controle conectado. O combate para se a janela perde o foco. Protegi o direcional quando a captura de toque falha. | 24 → 25 | 16,7 → 16,8 |
| Campo Minado 95 | Cancelei o temporizador da bandeira ao interromper o gesto, sair da janela ou ocultar a página. A prévia das casas vizinhas é liberada junto com o gesto. | 35 → 35 | 16,8 → 16,8 |
| RakuRaku Dinokun | Separei dedos e teclas nos comandos do aparelho. Um cancelamento deixa de executar o comando. Soltar a tecla com um modificador ou depois de trocar o foco libera o botão e cancela atalhos pendentes. | 34 → 41 | 16,7 → 16,7 |
## Medição e limites

| 17 sessões em uso por versão | Antes | Depois |
| --- | ---: | ---: |
| Total recebido, em bytes | 183.254.525 | 183.362.299 |
| Mediana do evento de carga | 47 ms | 48 ms |
| Mediana de memória JavaScript em uso | 5,57 MiB | 5,45 MiB |
| Mediana do p95 de intervalo entre quadros | 16,7 ms | 16,7 ms |
| Maior p95 | 16,8 ms | 16,8 ms |

O custo adicional foi de 107.774 bytes somando as 17 sessões. O teste do Jungle Run foi de 164 para 196 ms. João e o Pé de Feijão foi de 674 para 181 ms. Uma coleta por versão não permite atribuir essas diferenças ao código. Coletei 49 intervalos por jogo, 833 por versão. O p95 inclui a espera pela atualização da tela. Não medi tempo de GPU ou FPS sustentado.

O CSV reúne 17 jogos × 6 vistas × 2 versões. Na entrada, comecei em 375 × 667, passei por 390 × 844 e 667 × 375 e terminei em 1280 × 800 na mesma página. Os bytes dessa série são cumulativos. Para o tablet em 820 × 1180 e para a partida em desktop, abri páginas separadas. Durante a rodada, repeti as coletas afetadas pelos ajustes visuais e rodei a série de partidas com o código final. Usei Chrome 159 no macOS, sem cache, em perfis descartáveis.

- Nenhuma das 102 vistas novas apresentou excesso de largura, erro de página ou falha de rede registrada pelo coletor.
- A checagem de nomes passou de 15 alertas para zero. Os botões de capítulos agora identificam o título, o número e o bloqueio.
- Registrei 239 ocorrências de caixas com alguma dimensão menor que 44 px, contra 245. Incluem controles repetidos por resolução, caixas de seleção e teclas com área ampliada por CSS. Verifiquei com `elementFromPoint` as áreas acionáveis dos controles selecionados em Snake, Tetris, Tamagotchi, Lander e Campo Minado. A avaliação integral de acessibilidade continua pendente.
- Simulei contatos, bloqueio da Gamepad API e controles com mapeamento padrão. Nas quatro aventuras, iniciei pelo controle, testei movimento analógico, pausa e retomada. Faltam dispositivos físicos, Safari, vibração, MIDI, caneta, leitura de tela e sessões prolongadas. Os roteiros cobrem trajetos específicos.
- Os ícones novos do River Knight e do Neon Invaders são vetores desenhados no HTML dos jogos. As duas prévias vieram das partidas. Mantive os [créditos dos recursos compartilhados](../labs/shared/assets/README.md).

## Como reproduzir

Sirva a raiz e use um perfil descartável do Chrome com depuração local na porta 9222. Os testes mexem nos dados de jogo desse perfil. Usei Node 22.19 sem instalar pacotes.

```sh
python3 -m http.server 8000
```

Em outro terminal, na raiz do projeto, rode as verificações.

```sh
node --test tests/{catalog,geometry,gamepad,controls,overtake}.mjs labs/{poker,xadrez}/tests/*.mjs
CHECK_IMAGES=1 node tests/playground-browser.mjs
CAPTURE=/tmp/entrada node tests/playground-browser.mjs
CAPTURE_MODE=tablet CAPTURE=/tmp/tablet node tests/playground-browser.mjs
CAPTURE_MODE=scene CAPTURE=/tmp/partida node tests/playground-browser.mjs
```

Passaram 43 testes locais e os roteiros de 48 páginas por HTTP, incluindo os 46 labs. Repeti os testes dos jogos alterados depois da rodada geral e conferi de novo a galeria após substituir as prévias. A auditoria de recursos decodificou 532 imagens, verificou referências de 51 modelos e inspecionou cabeçalhos de 6 HDRs.
