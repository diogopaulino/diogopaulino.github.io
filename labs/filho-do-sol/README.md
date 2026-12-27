# Filho do Sol

Aventura de voo em terceira pessoa, em português, criada para o Playground de Diogo Paulino. Ícaro e Lia tentam recuperar o controle de uma rede de espelhos solares em 1987. O vilão que dá nome ao jogo, o Filho do Sol, é uma inteligência artificial que armazena a energia destinada às cidades.

## Executar

Na raiz do repositório, execute `python3 -m http.server 3000` e abra [o jogo](http://localhost:3000/labs/filho-do-sol/) em Chrome, Edge, Firefox ou Safari recentes com WebGL 2, módulos ES e import maps. Sirva a raiz inteira para que os mapas, as fontes e o Three.js compartilhados sejam encontrados. O app dispensa build, npm, serviços de terceiros e chaves de API. O menu toca a trilha após a primeira interação. A primeira viagem carrega a engine e prepara os shaders.

O repositório publica páginas estáticas. Escolhi Three.js 0.185.1, já distribuído localmente, para manter o deploy do GitHub Pages e o acesso pelo celular. Unreal Editor e GPU dedicada não estavam disponíveis na máquina de validação. O Blender estava instalado. As malhas e animações são construídas diretamente em JavaScript para permitir que os parâmetros variem em tempo real. Não houve exportação do Blender, captura de movimento ou fotogrametria de atores.

## Primeira missão

1. Selecione **Nova campanha** e **Iniciar voo**. Mantenha **W** até atravessar o anel. Com assistência ligada, avançar orienta a trajetória e freia perto do objetivo. Arrastar a câmera suspende a assistência temporariamente.
2. Siga o marcador e segure **H** até completar a escuta. Vá até a cápsula, segure **E** para rebocar e leve-a ao sinal azul. A interface sinaliza a próxima ação e a distância em metros.
3. Em duelos, alterne golpes e defesa. O gelo enfraquece o escudo do Filho do Sol. Dois agarrões de perto também podem rompê-lo. Bloqueie logo antes do impacto para contra-atacar. Se o inimigo ficar longe, pode atacar a rede. O eclipse reduz a carga do adversário e a recarga do traje.
4. No porto, intercepte a torre antes de ela atingir a água. Corrija a inclinação com os comandos laterais e aproxime-se do destino com menos de 21° de inclinação.

| Comando | Teclado ou mouse | Controle padrão |
|---|---|---|
| Voo e câmera | W A S D, arrastar e rolar | Analógicos esquerdo e direito |
| Subir e descer | Espaço e C | RB e LB ou R1 e L1 |
| Turbo | Shift esquerdo | Y ou △ |
| Ação e agarrão | E | A ou × |
| Combo de socos e chute | J | X ou □ |
| Bloquear e esquivar | K e Q | LT e B ou L2 e ○ |
| Calor e gelo | F e R | RT ou R2 e direcional para cima |
| Raios X e audição | X e H | Direcional para esquerda e para baixo |
| Pausa | Esc | Start ou Options |
| Fotografia | P ou menu de pausa | Menu de pausa |

No celular, arraste o disco esquerdo para voar e o cenário para mirar. Os botões à direita mudam conforme a tarefa. As configurações permitem remapear o teclado, ajustar sensibilidade, volume e qualidade, desligar assistência e legendas e reduzir movimento da câmera. O perfil gráfico muda a resolução e as sombras. Detalhes de terreno e texturas mudam ao carregar o cenário.

## Campanha e modos

A campanha contém 70 objetivos curtos em seis mapas. A divisão é própria do jogo. O [caderno de pesquisa](REFERENCIAS.md) usa a numeração do pedido cinematográfico, independente desta campanha.

| Ato | Local | Objetivos | Destaque |
|---|---|---:|---|
| A última transmissão | Estação Aurora | 10 | Reboque orbital e sondas |
| O farol à deriva | Porto Celeste | 11 | Torre de 22 metros e equilíbrio |
| Pedra e vento | Serra de Mutianyu | 11 | Evacuação e transporte de granito |
| Um rio de fogo | Etna | 12 | Resfriamento de rios de lava |
| O lado da sombra | Lua | 13 | Inércia, refletores e defesa |
| O coração da luz | Coroa solar | 13 | Formação do Filho do Sol e eclipse |

O jogo salva no começo de cada objetivo, no armazenamento local do navegador. Voltar pelo menu **Continuar** restaura o ponto, a integridade e o número de pessoas salvas. A posição de voo, os efeitos passageiros e as ações parciais são reiniciados. Nova campanha pede confirmação quando já existe uma partida. O modo **Capítulos** inicia no objetivo escolhido e segue até o fim do ato sem substituir o progresso. Os três **Desafios** são cronometrados e independentes.

Em **Modo livre**, escolha destino, piloto, luz e clima. Pausar permite convocar um resgate ou duelo e escolher outra região. Sem missão ativa, subir a 310 m sobre uma região de superfície carrega a órbita e descer ao limite inferior traz o piloto de volta. Esta é uma troca de mapas em escala reduzida. O resgate automático acontece perto do corredor central. As fotos são PNGs na resolução de renderização.

## Organização e créditos

- `main.js` gerencia telas, controles, persistência e o relógio de animação. `story.js` contém o roteiro, os pontos de interesse e os desafios.
- `engine.js` implementa voo, câmera, combate, objetivos e passagem de áreas. `hero.js` articula os trajes e integra a capa com uma cadeia Verlet. `props.js` constrói objetos de missão. `world.js` gera e descarta terrenos e lotes instanciados. `sky.js` desenha a atmosfera, a Terra e o eclipse. `effects.js` reaproveita partículas e marcas de impacto.
- A arte do menu foi gerada para o projeto com ImageGen. A marca em SVG, os pilotos, os objetos e os cenários procedurais são originais. O tema instrumental foi criado com Sound e editado para 58 segundos com saída gradual. `audio.js` sintetiza os efeitos com Web Audio.
- [Three.js e RoomEnvironment](../shared/vendor/three-0.185.1/LICENSE) sob licença MIT. [Barlow](../../assets/fonts/barlow/LICENSE.txt) sob SIL OFL. [Materiais Poly Haven CC0 e mapas da NASA](../shared/assets/README.md). Blue Marble de Eric Sokolowsky, NASA GSFC Scientific Visualization Studio. Black Marble de Joshua Stevens, NASA Earth Observatory, com dados Suomi NPP VIIRS e Miguel Román, NASA GSFC.

## Validação e limites

Use `node tests/catalog.mjs` na raiz. Para repetir a simulação no navegador, abra o menu do jogo servido por HTTP, recarregue a página antes de cada rodada e execute no console:

```js
await (await import('/tests/filho-do-sol.mjs')).verify(1 / 60, true)
```

O teste injeta comandos lógicos de voo e ação, confere os pontos de progresso e exige vitória nas 83 etapas, incluindo as 13 dos desafios. O segundo parâmetro habilita um desenho por mapa. O piloto usa assistência. Esse teste não mede FPS nem avalia a qualidade cinematográfica. Recarregue a página para jogar depois do teste.

No Chromium com SwiftShader, a simulação passou com passos de 1/60 s, 40 ms e 80 ms. Também foram inspecionados os seis ambientes e poses dos pilotos. Foram verificados o remapeamento de teclas, a retomada após recarga e a exportação de foto. O computador de testes só oferece renderização por software. O desempenho em GPU dedicada e os controles físicos Xbox e PlayStation precisam de validação em aparelhos reais.

A direção é estilizada. Os capacetes fechados dispensam rostos animados. Não há atores ou personagens do filme, reconstrução de cenas, dublagem, interiores de redação, réplica da Estátua da Liberdade ou simulação física de escala planetária. A campanha reutiliza mecânicas entre objetivos. Os civis seguem rotas locais e os resgates usam cápsulas. A colisão usa volumes aproximados, a carga acompanha o piloto por pontos de encaixe e a capa pode atravessar outras malhas. Os impactos usam efeitos locais e marcas de superfície. Não há destruição estrutural completa, ray tracing, iluminação global dinâmica ou acabamento AAA fotorrealista.
