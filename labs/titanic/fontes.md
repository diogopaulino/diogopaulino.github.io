# Titanic: fontes, critérios e limites

## Navio e interiores

- *The Shipbuilder*, número especial Olympic e Titanic, junho de 1911 (domínio público, Internet Archive): dimensões, planos de convés, materiais e descrição de cada salão.
- Fotografias de 1911 e 1912 do Titanic e do Olympic em domínio público (Wikimedia Commons), incluindo as de Robert Welch e do padre Francis Browne.
- Painéis originais do Olympic preservados no White Swan Hotel, em Alnwick, como referência de cor da madeira, dos entalhes e dos dourados do Lounge.
- Fotos coloridas de réplicas de cenário usadas só para conferir luz e cor. Nenhuma foto de terceiros foi incluída no lab.

O Titanic teve poucos interiores fotografados. Onde não há registro dele, a reconstrução segue o navio-irmão Olympic, que saiu do mesmo projeto. É o caso da Grande Escadaria, do relógio com Honra e Glória e do domo.

## Viagem e naufrágio

- Inquéritos britânico e norte-americano de 1912: horários, posições, avisos de gelo, ordem dos botes.
- Horários em hora de bordo. A colisão é às 23h40 de 14 de abril e o naufrágio às 2h20 de 15 de abril.
- As contagens oficiais de 1912 divergem. O lab usa uma contagem revisada bastante citada: cerca de 2.208 a bordo, 712 sobreviventes e 1.496 mortos.
- Posição do destroço: 41°43,5' N, 49°56,8' O, a cerca de 3.800 metros. Encontrado em 1º de setembro de 1985 pela expedição de Robert Ballard e Jean-Louis Michel.

## O que é estimativa

- Minuto do lançamento de cada bote e lotação: os depoimentos divergem.
- Ângulo máximo e forma exata da ruptura do casco: seguem as análises posteriores a 1985, entre a segunda e a terceira chaminés.
- Forma do iceberg. Não há foto confirmada do bloco atingido.
- A noite era sem lua. A cena foi clareada para dar leitura.
- Cores do papel de parede, tapetes e estofados fora dos trechos documentados.

## Simulação

- Mar: transformada de Fourier na GPU em três escalas (espectro JONSWAP com marulho), espuma por dobra da onda, reflexo com Fresnel médio de Bruneton e brilho do sol de Cox-Munk.
- Céu: espalhamento atmosférico, posição do sol calculada para a data, a hora e a posição do navio, e estrelas de catálogo com magnitude real.
- Interiores: iluminação global calculada em Blender Cycles e gravada em mapas de luz.
- Geradores dos modelos em [`tools/`](tools/).

## Modelos e texturas

- Poly Haven (CC0): mobiliário de apoio e texturas PBR de madeira, tecido, metal, tijolo e concreto.
- O restante foi modelado para este lab.

O lugar do naufrágio é um memorial. As cenas não mostram vítimas.
