# Boteco do Truco e loja da Locadora 1994

Gera as imagens, as folhas de personagem, as capas e as vozes do [Truco](../../../labs/truco/) e da [Locadora 1994](../../../labs/locadora-1994/). Nada daqui vai ao ar.

Trabalhe em uma cópia fora do repositório, com `LAYOUT=<repo>/labs/truco/src/layout.js` e `LAB=<repo>/labs/locadora-1994`. Precisa de Python com `bpy` 5.x, `numpy`, `pillow` e `opencv-python-headless`. Os renders usam só CPU e levam cerca de uma hora e meia em quatro núcleos.

```sh
python get.py && python hdris.py              # modelos, texturas e ambientes em ph/
# avatares da Microsoft Rocketbox em rocketbox/Assets/Avatars, fontes do Google Fonts em fonts/
python art_verso.py && python art_boteco.py && python art_loja.py

python placas.py wide 150 saida               # boteco, rostos, mãos e luz da mesa
python placas.py tall 100 saida
python pack.py saida <repo>/labs/truco

python atores.py atores                       # retratos com fundo transparente
python capas.py <repo>/labs/locadora-1994/src/filmes.js atores capas
python loja.py balcao 1 110 saida/balcao.png
python loja.py parede 1 90 saida/parede.png
python sonda_loja.py saida/sonda.hdr
python clientes.py 64 saida/gente
python pack_loja.py saida capas <repo>/labs/locadora-1994

python voz.py <pasta da Kokoro> <repo>/labs/truco   # também serve para a locadora
```

| Arquivo | Papel |
| --- | --- |
| [cena.py](cena.py) | Materiais, formas, luzes, câmera e render em comum. |
| [gente.py](gente.py) | Avatares Rocketbox prontos para o Cycles: pele, olhos, cabelo, pose por osso e expressão. |
| [boteco.py](boteco.py) | Boteco e os três jogadores. Lê as medidas de `labs/truco/src/layout.js`. |
| [placas.py](placas.py) | Placa do boteco e recortes de rosto e mão. Pula o que já existe, então dá para retomar. |
| [loja.py](loja.py) | Balcão e parede de filmes. Lê `layout.js` e `filmes.js` da locadora. |
| [clientes.py](clientes.py) | Nove fregueses com a luz da loja: de pé, expressões e passada de frente e de costas. |
| [atores.py](atores.py), [fundo.py](fundo.py), [capas.py](capas.py) | Retratos, fundos e letreiro das capas inventadas. |
| [pack.py](pack.py), [pack_loja.py](pack_loja.py) | WebP em dois tamanhos, folhas, JSON com as posições e sonda de luz. |
| [voz.py](voz.py) | Uma faixa por pessoa e o índice das falas, a partir de `src/falas.js`. |

Origem e licença de cada material: [Truco](../../../labs/truco/assets/CREDITS.md) e [Locadora 1994](../../../labs/locadora-1994/assets/CREDITS.md).
