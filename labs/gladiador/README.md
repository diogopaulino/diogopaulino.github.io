# Gladiador

Despedida no Coliseu, caminhada pela Via Cássia na Etrúria e linha do tempo interativa do anfiteatro, com vista em corte do hipogeu e comparação do fim do século I com o presente. Aulo Vétio é um personagem fictício criado para este lab.

| Material | Origem | Licença |
| --- | --- | --- |
| Corpo, tronco dos gladiadores (`tronco.bin`), olhos e textura de pele de base | [MakeHuman](https://static.makehumancommunity.org/) via MPFB2 | CC0 |
| Texturas de pedra, solo, couro, lã, linho e telha | [Poly Haven](https://polyhaven.com/) | CC0 |
| Superfície do basalto da calçada | Recortes dos mapas fotográficos de [Volcanic Rock Tiles](https://polyhaven.com/a/volcanic_rock_tiles), Poly Haven | CC0 |
| Travertino da fachada, das bancadas e do pórtico | [Travertine 009](https://ambientcg.com/a/Travertine009), ambientCG | CC0 |
| Passo, trote e pose parada | [CMU Graphics Lab Motion Capture Database](http://mocap.cs.cmu.edu/). "The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217." | Uso livre, sem revenda dos dados |

Túnica, manto, armadura, sandálias, cabelo, barba e o atlas de plantas foram modelados no Blender por script. O manto e a saia são simulados em tempo real por integração de Verlet (`src/aulo.js`); som e lira são sintetizados no navegador (`src/som.js`).

O anfiteatro é procedural (`src/arena.js`), assim como a ruína e as outras épocas (`src/ruina.js`). Os combates usam cinemática inversa e molas, sem captura (`src/luta.js`).

## Critérios da reconstrução

A fachada, os acessos numerados, a divisão da plateia e as estruturas do hipogeu seguem vestígios arqueológicos e a documentação do Parque Arqueológico do Coliseu. A direção do sol usa a latitude de Roma (41,89° N), a orientação do eixo maior do edifício e uma declinação representativa do verão.

A capa é uma ilustração do período flaviano. Os tecidos, a aparência de Aulo e os bairros visíveis ao redor da arena combinam referências de época e escolhas de reconstrução. Cores originais do velário e de trajes individuais, acabamento exato das bancadas e aparência de cada rua têm documentação incompleta. A estrada condensa a viagem na Etrúria.

Os ciprestes, as oliveiras, os pinheiros-mansos e os salgueiros da várzea têm silhuetas próprias. Na colheita, o talo permanece no solo. A coroa pronta aparece na porta da pousada. No perfil gráfico alto, o ribeirão usa uma câmera refletida para mostrar as margens e a vegetação na água. O foco suaviza o fundo só nos planos próximos do modo Cinema.

## Fontes históricas e ambientais

- [Parco archeologico del Colosseo](https://colosseo.it/en/area/the-colosseum/), [Britannica](https://www.britannica.com/topic/Colosseum) e [Structurae](https://structurae.net/en/structures/colosseum) para as fases da obra, as reformas e os materiais
- [Arquibancadas e acessos](https://colosseo.it/en/marvels/the-cavea-of-the-colosseum-and-the-belvedere-terrace/) e [subsolo do Coliseu](https://colosseo.it/en/marvels/the-underground-levels-of-the-colosseum/), Parco archeologico del Colosseo
- [Metropolitan Museum](https://www.metmuseum.org/essays/gladiators-types-and-training) e [Encyclopaedia Romana](https://penelope.uchicago.edu/encyclopaedia_Romana/gladiators/gladiators.html) para o equipamento, o treino e a arbitragem dos duelos
- [Suetônio, Júlio César 45](https://penelope.uchicago.edu/Thayer/E/Roman/Texts/Suetonius/12Caesars/Julius*.html) e [Plutarco, César 5](https://penelope.uchicago.edu/Thayer/E/Roman/Texts/Plutarch/Lives/Caesar*.html)
- [Public Domain Review](https://publicdomainreview.org/collection/richard-deakin-flora-of-the-colosseum-of-rome) para o catálogo botânico de Richard Deakin
- [Enciclopedia Treccani](https://www.treccani.it/enciclopedia/via-cassia/) para o percurso da Via Cássia
- [OpenStreetMap](https://www.openstreetmap.org/relation/1834818) para estimar a orientação do eixo maior pelo perímetro do Coliseu
- [EUFORGEN](https://www.euforgen.org/species/salix-alba/) para o salgueiro branco de margem
