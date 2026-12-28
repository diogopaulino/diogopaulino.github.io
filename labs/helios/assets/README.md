# Mapas do Helios

Todos os mapas são equirretangulares, com a longitude 0 no centro. Os arquivos `-r` guardam o relevo: declive para leste em cima, declive para norte embaixo e, na Terra, a máscara de água na terceira faixa. Foram calculados a partir dos modelos de elevação citados.

| Arquivos | Fonte | Licença |
| --- | --- | --- |
| `mercury`, `mercury-r` | MESSENGER, cor e elevação, [USGS Astrogeology](https://astrogeology.usgs.gov/) | Domínio público |
| `venus` | Topo das nuvens, [Solar System Scope](https://www.solarsystemscope.com/textures/) | CC BY 4.0 |
| `earth`, `earth-night` | Blue Marble e Black Marble, NASA, na versão distribuída pelo [three-globe](https://github.com/vasturiano/three-globe) | Domínio público |
| `clouds` | Nuvens de Tom Patterson ([Shaded Relief](https://www.shadedrelief.com/)), via [webgl-earth](https://github.com/turban/webgl-earth) e three-globe | Domínio público |
| `earth-r` | [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) da AWS | Dados abertos, várias fontes |
| `moon`, `moon-r` | Cor: [CGI Moon Kit](https://svs.gsfc.nasa.gov/4720/), NASA, mosaico LROC. Elevação: LOLA, USGS | Domínio público |
| `mars`, `mars-r` | Mosaico colorido Viking e elevação MOLA, USGS | Domínio público |
| `phobos` | Mars Express SRC, USGS | Domínio público |
| `jupiter`, `saturn`, `saturn-rings`, `sun` | Solar System Scope | CC BY 4.0 |
| `uranus`, `neptune` | Solar System Scope, com a cor recalibrada segundo [Irwin et al. (2024)](https://doi.org/10.1093/mnras/stad3761) | CC BY 4.0 |
| `io`, `europa`, `ganymede`, `callisto` | Galileo e Voyager, USGS | Domínio público |
| `enceladus`, `rhea`, `titan` | Cassini, USGS (Titã em infravermelho) | Domínio público |
| `triton` | Voyager 2, USGS | Domínio público |
| `pluto`, `pluto-r`, `charon` | New Horizons, USGS | Domínio público |
| `milkyway` | Solar System Scope, sem as estrelas e suavizado | CC BY 4.0 |
| `stars.bin` | 5.044 estrelas do catálogo de [d3-celestial](https://github.com/ofrohn/d3-celestial), Olaf Frohn | BSD 3-Clause |
| `atlas` | Miniaturas dos mapas acima | A de cada mapa |

Todos foram redimensionados e convertidos para WebP. As áreas que nenhuma sonda fotografou (sul de Plutão e de Caronte, norte de Tritão) foram preenchidas com a cor média. Deimos, Titânia e Oberon não têm mapa: o relevo é ilustrativo, gerado no shader.

`stars.bin` usa 8 bytes por estrela, em little-endian: direção na cena (3 × int16 / 32767), magnitude (uint8 / 25 − 2) e índice de cor B−V (uint8 / 90 − 0,5).
