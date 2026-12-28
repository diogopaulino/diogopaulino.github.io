# Sala do Futebol de Botão

Gera a sala de 1986 do [Futebol de Botão](../../../labs/futebol-de-botao/): móveis, impressos, luz assada no Cycles, reflexo panorâmico e as texturas publicadas em `labs/futebol-de-botao/assets/`. Nada daqui vai ao ar.

Trabalhe fora do repositório. Precisa de Python com `bpy` 5.3, `numpy`, `pillow`, `opencv-python-headless`, `fonttools` e, para comprimir, Node com `@gltf-transform/{core,extensions,functions}` e `draco3dgltf`.

```sh
python get.py                    # baixa os modelos e texturas CC0 em ph/
python art.py                    # desenha calendário, flâmulas, regras, relógio, TV e lata em art/
SPP=256 python bake.py           # monta a sala e assa a luz em out/ e assada.blend
PARTE=luz SPP=64 python bake.py  # refaz só o atlas e a luz por vértice
python export.py <repo>/labs/futebol-de-botao/assets
GT=<pasta com node_modules> node compacta.mjs <repo>/labs/futebol-de-botao/assets
```

| Arquivo | Papel |
| --- | --- |
| [room.py](room.py) | Paredes, janela, cobogó, cortina, mesa, filtro de barro, móveis e luzes. |
| [art.py](art.py) | Impressos e rótulos sem marca real. As fontes Titan One e Barlow entram como `.ttf` em `fonts/`. |
| [bake.py](bake.py) | Atlas de luz, luz por vértice, luz do tampo separada em sol, lustre e céu, e o panorama. |
| [oidn.py](oidn.py) | Tira o grão do atlas com a OIDN que acompanha o `bpy`. |
| [export.py](export.py) | Texturas em dois tamanhos, `sala.glb` e `sala.json`. |

O tampo fica em `z = 0,78 m`; no navegador ele é `y = 0`. A luz sai em irradiância/π, em 8 bits com curva cúbica.

Os modelos e texturas vêm da [Poly Haven](https://polyhaven.com), em CC0. A lista está em [labs/futebol-de-botao/assets/README.md](../../../labs/futebol-de-botao/assets/README.md).
