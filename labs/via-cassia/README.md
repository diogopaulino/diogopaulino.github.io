# Via Cássia

Despedida no Coliseu, caminhada por uma estrada romana na Etrúria e linha do tempo do anfiteatro. O personagem Aulo Vétio, a roupa, o roteiro e a música foram criados para este lab.

| Material | Origem | Licença |
| --- | --- | --- |
| Corpo, tronco dos gladiadores (`tronco.bin`), olhos e textura de pele de base | [MakeHuman](https://static.makehumancommunity.org/) via MPFB2 | CC0 |
| Texturas de pedra, solo, couro, lã, linho e telha | [Poly Haven](https://polyhaven.com/) | CC0 |
| Passo, trote e pose parada | [CMU Graphics Lab Motion Capture Database](http://mocap.cs.cmu.edu/). "The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217." | Uso livre, sem revenda dos dados |

Túnica, manto, armadura, sandálias, cabelo, barba e o atlas de plantas foram modelados no Blender por script. O manto e a saia são simulados em tempo real por integração de Verlet (`src/aulo.js`); som e lira são sintetizados no navegador (`src/som.js`).

O anfiteatro é procedural (`src/arena.js`), assim como a ruína e as outras épocas (`src/ruina.js`). Os combates usam cinemática inversa e molas, sem captura (`src/luta.js`).

## Fontes históricas

- [Museu do Coliseu](https://colosseum.museum/the-museum/the-colosseum) e [Structurae](https://structurae.net/en/structures/colosseum): obra, incêndio de 217, terremoto de 1349 e materiais
- [Metropolitan Museum](https://www.metmuseum.org/essays/gladiators-types-and-training): tipos de gladiador e treino
- [Encyclopaedia Romana](https://penelope.uchicago.edu/encyclopaedia_Romana/gladiators/gladiators.html): combates, árbitros e mortalidade
- [Suetônio, Júlio César 45](https://penelope.uchicago.edu/Thayer/E/Roman/Texts/Suetonius/12Caesars/Julius*.html) e [Plutarco, César 5](https://penelope.uchicago.edu/Thayer/E/Roman/Texts/Plutarch/Lives/Caesar*.html)
- [Public Domain Review](https://publicdomainreview.org/collection/richard-deakin-flora-of-the-colosseum-of-rome): as 420 plantas de Deakin
- [Artribune](https://www.artribune.com/professioni-e-professionisti/politica-e-pubblica-amministrazione/2026/12/rapporto-minicifre-2026-attivita-culturale-italia/): público do parque em 2025
