# Santos Orla 3D

## Comparação com Santos

| Local | Referência e conferência |
| --- | --- |
| [Deck do Pescador](https://www.turismosantos.com.br/?q=pt-br/content/deck-do-pescador) | O píer avançava cerca de 23,5 m no mundo 3D. Agora avança 35 m a partir da mureta. Os dois módulos da entrada deixam uma passagem central. A largura do corredor, a profundidade da barra, os materiais e as proporções das fachadas são estimativas. |
| [Museu de Pesca](https://www.turismosantos.com.br/?q=pt-br/content/museu-de-pesca) | Na Ponta da Praia, do lado oposto da avenida em relação ao Deck. |
| [Jardim da orla](https://www.turismosantos.com.br/?q=pt-br/content/jardim-da-orla) | O jardim oficial se estende por 5.335 m. A avenida que o jogo representa em linha reta tem 7.517,4 m e inclui trechos sem jardim. |
| [Aquário](https://www.turismosantos.com.br/?q=pt-br/content/aquario) | Praça Vereador Luiz La Scala, na Ponta da Praia. |
| [Parque Municipal Roberto Mário Santini](https://www.turismosantos.com.br/?q=pt-br/content/parque-municipal-roberto-mario-santini) | Plataforma do Emissário, na praia do José Menino. |

A comparação com as referências municipais cobre os locais acima. A cidade segue estilizada. As alturas de muitos edifícios e a posição de parte dos equipamentos são aproximadas. Os [créditos do mapa](../../../labs/santos-orla-3d/assets/creditos-mapa.txt) detalham a cobertura e as estimativas.

| Deck antes | Deck depois |
| --- | --- |
| ![Vista anterior do píer](deck-antes.webp) | ![Píer com o novo avanço e o acesso central](deck.webp) |

[Entrada do Deck vista da rua](entrada.webp) · [Ficha no guia](guia.webp)

## Chegadas do guia

O teste percorreu os 58 destinos no Chromium. Em cada parada, carregou o setor, posicionou o personagem, avançou a simulação e consultou a colisão na posição de chegada com o raio do pedestre. A última passagem terminou com 58 posições livres. Isso verifica a chegada, sem cobrir todos os caminhos até cada ponto.

| Problema encontrado | Lugares corrigidos |
| --- | --- |
| A chegada ficava além da mureta | [Muretas](muretas.webp), [mirante da Fortaleza](fortaleza.webp) e travessia das balsas |
| O personagem chegava em cima de um obstáculo | Jardins, [Praça das Bandeiras](bandeiras.webp), [Concha Acústica](concha.webp), [Fonte do Sapo](fonte.webp), monumento a Tobias de Aguiar e Ilha das Palmas |

## Interface e controles

| Desktop | Celular |
| --- | --- |
| [![Dirigir com teclado](desktop.webp)](desktop.webp) | <img src="celular.webp" width="235" alt="Pedais e direção por toque"> |

[Missões em retrato](missoes.webp) · [Mapa em paisagem](mapa.webp)

- Em 375×667, 390×844, 667×375, 568×320, 820×1180, 640×520, 800×640 e 1280×800, conferir menu, configurações, partidas, missões, mapa, guia e ficha. A página não excedeu a largura da janela. A carta da cidade rola dentro do painel. Os 58 alvos de 44×44 px couberam sem se sobrepor.
- Na direção, acelerar, soltar, pausar, abrir a carteira e retomar. No celular, sair do táxi e usar a pausa para pegar e devolver a bike. No carro, a opção fica oculta.
- No mapa, usar **Ver bicos**, alternar entre missões e mapa e verificar o nome da avenida. Marcar as duas pontas do Deck e conferir se o traçado passa pela entrada.

## Acidentes, combate e missões

| Impacto lateral | Para-brisa laminado |
| --- | --- |
| ![Batida entre táxi e carro vermelho](acidente.webp) | ![Trincas no para-brisa](para-brisa.webp) |

- Repetir um contato frontal perto da quina a 30, 60, 120 e 240 Hz. O impacto deve acontecer uma vez. Um raspão paralelo tem resposta diferente. Verificar também frenagem, motocicleta, vidro lateral, abertura da porta e recarga da partida.
- Em [Cobrança](cobranca.webp), testar barreira, esquiva, troca de alvo e [fim da luta](vitoria.webp). Repetir a missão logo em seguida e conferir a turma completa.
- Em Resgate no Gonzaga, mirar e lançar a boia por [teclado](resgate.webp) e [toque](boia.webp). Retomar depois do primeiro resgate. Em [Na cola](foto.webp), testar a foto com o alvo fora e dentro do quadro. Em [Última balsa](balsa.webp), tentar parar na pista errada e na correta.

Os prints vêm do jogo. Algumas cenas foram preparadas em pontos de controle, com avanço de quadros e câmera de inspeção. A campanha foi testada por trechos.

## Desempenho e limites

- Em 80 mil passos de direção a 60 Hz com um sedã e dez veículos próximos, as consultas a obstáculos fixos passaram de 800 mil para 400 mil.
- No quadro do táxi em 1000×620, qualidade baixa, após 20 passos de 1/60 s, a primeira renderização da cena passou de 1.521.539 para 1.483.737 triângulos. Foram 152 chamadas de desenho nas duas medições.
- Essas contagens são locais. O Chromium usou SwiftShader e emulação de toque. Ainda é necessário medir FPS, memória, aquecimento, latência e áreas seguras em celulares e GPUs reais. Não houve validação de todos os aparelhos, de cada fachada ou de todas as combinações de ações.

## Como repetir

Na raiz do repositório, com Node 22.15 ou posterior, execute os comandos abaixo. O último inicia o servidor local.

```sh
node tests/catalog.mjs
node --test --test-concurrency=3 tests/santos-*.mjs
python3 -m http.server 8000
```

Abra [o jogo](http://localhost:8000/labs/santos-orla-3d/). Para o teste de navegador, inicie o Chromium em um perfil de teste com depuração local na porta 9222 e rode `node tests/playground-browser.mjs home galeria santos-orla-3d`.
