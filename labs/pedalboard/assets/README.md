# Assets do Pedalboard

## Gravações (`audio/`)

Cada `.bank` guarda um cabeçalho JSON e as notas em MP3, montados por [`tests/pedalboard/bancos.py`](../../../tests/pedalboard/bancos.py). As notas foram cortadas, niveladas, afinadas e convertidas.

| Arquivo | Origem | Licença |
| --- | --- | --- |
| `single-*.bank` | [EGFxSet](https://doi.org/10.5281/zenodo.7044411), de Hegel Pedroza, Gerardo Meza e Iran R. Roman | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| `humbucker.bank` | Emilyguitar, Karoryfer Samples | CC0 1.0 |
| `baixo-jazz.bank` | Growlybass, Karoryfer Samples | CC0 1.0 |
| `baixo-dedo.bank` | Black And Blue Basses, Karoryfer Samples | CC0 1.0 |
| `aco.bank` | Meta Steel Guitar | CC0 1.0 |
| `nylon.bank` | [University of Iowa, Electronic Music Studios](https://theremin.music.uiowa.edu/MIS.html) | Uso livre |
| `bateria.bank` | Virtuosity Drums, Versilian Studios e Karoryfer Samples | CC0 1.0 |

## Imagens

Pedais, amplificadores, microfones, falantes e violões foram modelados e renderizados para o lab com Blender, em [`tests/blender/pedalboard/`](../../../tests/blender/pedalboard/). As medidas de cada pedal ficam em [`ui/skins.js`](../ui/skins.js), a mesma fonte usada pela página e pelo render.

As IRs de fábrica não são gravações: saem do modelo de [`ir/model.js`](../ir/model.js) no próprio navegador.
