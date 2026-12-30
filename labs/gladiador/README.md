# Gladiador

Despedida no Coliseu, caminhada pela Via Cássia na Etrúria e linha do tempo interativa do anfiteatro, com vista em corte do hipogeu e comparação do fim do século I com o presente. Aulo Vétio é um personagem fictício criado para este lab.

| Material | Origem | Licença |
| --- | --- | --- |
| Corpo, tronco dos gladiadores (`tronco.bin`), olhos e textura de pele de base | [MakeHuman](https://static.makehumancommunity.org/) via MPFB2 | CC0 |
| Texturas de pedra, solo, couro, lã, linho e telha | [Poly Haven](https://polyhaven.com/) | CC0 |
| Superfície do basalto da calçada | Recortes dos mapas fotográficos de [Volcanic Rock Tiles](https://polyhaven.com/a/volcanic_rock_tiles), Poly Haven | CC0 |
| Travertino da fachada, das bancadas e do pórtico | [Travertine 009](https://ambientcg.com/a/Travertine009), ambientCG | CC0 |
| Passo, trote e pose parada | [CMU Graphics Lab Motion Capture Database](http://mocap.cs.cmu.edu/). "The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217." | Uso livre, sem revenda dos dados |

Túnica, manto, armadura, sandálias, cabelo, barba e o atlas de plantas foram modelados no Blender por script. Os cartões de cabelo e barba usam um atlas original gerado por `tests/blender/gladiador/fios.py`. O manto e a saia usam integração de Verlet em tempo real. O contato dos pés combina os clipes do CMU com cinemática inversa. O contorno da sola acompanha o terreno e confirma o instante do som e da pegada. O som e a lira são sintetizados no navegador. A mixagem desloca a posição da água e dos passos e muda a reverberação ao atravessar a galeria.

O anfiteatro, a ruína e as outras épocas são gerados por código. Os duelos de demonstração usam cinemática inversa, molas e contato calculado pelo movimento das armas e dos escudos. O gesto de Aulo e as reações do público compartilham o mesmo evento de saudação.

## Critérios da reconstrução

A fachada, os acessos numerados, a divisão da plateia e as estruturas do hipogeu seguem vestígios arqueológicos e a documentação do Parque Arqueológico do Coliseu. A direção do sol usa a latitude de Roma (41,89° N), a orientação do eixo maior do edifício e uma declinação representativa do verão.

A capa é uma ilustração do período flaviano. Os tecidos, a aparência de Aulo e os bairros visíveis ao redor da arena combinam referências de época e escolhas de reconstrução. Cores originais do velário e de trajes individuais, acabamento exato das bancadas e aparência de cada rua têm documentação incompleta. A estrada condensa a viagem na Etrúria.

A inauguração exibe um tope provisório e o hipogeu de alvenaria aparece a partir de Domiciano. Os contrafortes do século XIX pertencem à vista atual. O coroamento do ano 80, o acabamento dos setores, os trechos reconstruídos do hipogeu e a extensão do desabamento medieval são interpretações visuais.

A Via Cássia tem oito paradas. O abaulamento da pista, os sulcos, as posições de espécies e o mobiliário da pousada são escolhas de reconstrução. Os materiais fotográficos mantêm os créditos da tabela. Na colheita, o talo permanece no solo. A coroa pronta aparece na porta da pousada. As lucernas acesas na entrada também são interpretação. No perfil alto, o ribeirão usa reflexão planar, com transparência modulada pela profundidade do leito.

## Rodar e medir

Sirva a raiz do repositório por HTTP e abra `/labs/gladiador/`. Pressione **E** para saudar ou colher com teclado. O botão de foto no celular prepara um link para baixar o quadro.

No toque, o direcional nasce onde o polegar esquerdo encosta e empurrar além do aro faz correr. O polegar direito alcança a ação, **Parar** e **Correr**, e arrastar o cenário gira a câmera. Hora do dia, Cinema, Foto e História ficam no painel de ajustes. Nas paradas, a câmera procura o assunto do cartão e leva Aulo para a parte livre da tela.

Os perfis `?tier=low`, `?tier=medium` e `?tier=high` usam a infraestrutura WebGL compartilhada. Sombras e efeitos são reduzidos em máquinas lentas. Sem o parâmetro, iPhones 3× com Safari 17 ou mais novo, iPads equivalentes e Androids com 8 GB e 8 núcleos entram no médio, que desce sozinho se o quadro atrasar. Os demais celulares usam o leve com densidade 1,5. Com `?teste`, consulte `window.__cassia.stage.stats()` para draw calls, triângulos, FPS, escala e perfil ativo. `window.__cassia.stage.renderer.info.memory` informa contagens de geometrias e texturas do Three.js.

## Fontes históricas e ambientais

- [Parco archeologico del Colosseo](https://colosseo.it/en/area/the-colosseum/), [Britannica](https://www.britannica.com/topic/Colosseum) e [Structurae](https://structurae.net/en/structures/colosseum) para as fases da obra, as reformas e os materiais
- [Arquibancadas e acessos](https://colosseo.it/en/marvels/the-cavea-of-the-colosseum-and-the-belvedere-terrace/) e [subsolo do Coliseu](https://colosseo.it/en/marvels/the-underground-levels-of-the-colosseum/), Parco archeologico del Colosseo
- [Metropolitan Museum](https://www.metmuseum.org/essays/gladiators-types-and-training) e [Encyclopaedia Romana](https://penelope.uchicago.edu/encyclopaedia_Romana/gladiators/gladiators.html) para o equipamento, o treino e a arbitragem dos duelos
- [Suetônio, Júlio César 45](https://penelope.uchicago.edu/Thayer/E/Roman/Texts/Suetonius/12Caesars/Julius*.html) e [Plutarco, César 5](https://penelope.uchicago.edu/Thayer/E/Roman/Texts/Plutarch/Lives/Caesar*.html)
- [Public Domain Review](https://publicdomainreview.org/collection/richard-deakin-flora-of-the-colosseum-of-rome) para o catálogo botânico de Richard Deakin
- [Enciclopedia Treccani](https://www.treccani.it/enciclopedia/via-cassia/) e [Stanford ORBIS](https://orbis.stanford.edu/) para a rede viária. A documentação da [Via Ápia](https://whc.unesco.org/en/list/1708/) oferece comparação material para a calçada.
- [Parco archeologico del Colosseo](https://colosseo.it/en/area/arch-of-constantine-and-meta-sudans/) e [Turismo Roma](https://www.turismoroma.it/en/places/meta-sudans) para a posição e a altura estimada da Meta Sudans.
- [OpenStreetMap](https://www.openstreetmap.org/relation/1834818) para estimar a orientação do eixo maior pelo perímetro do Coliseu
- [EUFORGEN](https://www.euforgen.org/species/salix-alba/) para o salgueiro branco de margem

## Comparativos

As capturas pareadas da revisão foram feitas no navegador. [Desktop](comparativos/desktop.webp) · [Celular](comparativos/celular.webp) · [Revisão do celular, dezembro de 2026](../../tests/REALISMO.md#gladiador-no-celular)
