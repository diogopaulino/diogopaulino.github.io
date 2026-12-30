# Boteco do Truco

Gera as imagens, as folhas de personagem e as vozes do [Truco](../../../labs/truco/). Nada daqui vai ao ar.

Trabalhe em uma cópia fora do repositório, com `LAYOUT=<repo>/labs/truco/src/layout.js`. Precisa de Python com `bpy` 5.x, `numpy`, `pillow` e `opencv-python-headless`. Os renders usam só CPU.

```sh
python get.py                                 # modelos, texturas e ambientes em ph/
# avatares da Microsoft Rocketbox em rocketbox/Assets/Avatars, fontes do Google Fonts em fonts/
python art_verso.py && python art_boteco.py

python placas.py wide 150 saida               # boteco, rostos, mãos e luz da mesa
python placas.py tall 100 saida
python pack.py saida <repo>/labs/truco

python voz.py <pasta da Kokoro> <repo>/labs/truco
```

| Arquivo | Papel |
| --- | --- |
| [cena.py](cena.py) | Materiais, formas, luzes, câmera e render em comum. |
| [gente.py](gente.py) | Avatares Rocketbox prontos para o Cycles: pele, olhos, cabelo, pose por osso e expressão. |
| [boteco.py](boteco.py) | Boteco e os três jogadores. Lê as medidas de `labs/truco/src/layout.js`. |
| [placas.py](placas.py) | Placa do boteco e recortes de rosto e mão. Pula o que já existe, então dá para retomar. |
| [pack.py](pack.py) | WebP em dois tamanhos, folhas, JSON com as posições e sonda de luz. |
| [voz.py](voz.py) | Uma faixa por pessoa e o índice das falas, a partir de `src/falas.js`. |

Origem e licença de cada material: [Truco](../../../labs/truco/assets/CREDITS.md).
