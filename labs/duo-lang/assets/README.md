# Imagens do Duo Lang

- `city/`, `cast/`, cenários e objetos: renders próprios em Blender (Cycles), gerados por `../tools/`.
- `toco/` (o mascote): `../tools/toco.py` recorta as duas poses de `../tools/toco.webp` e monta as outras expressões. Não usa o Blender, só `opencv-python-headless` e `numpy`.
- `words/`: [Fluent Emoji](https://github.com/microsoft/fluentui-emoji) em 3D, da Microsoft, sob licença MIT, redimensionado para 176 px. O nome do arquivo é o código do emoji.

Para gerar de novo, com o Blender 5.1 como módulo do Python (`pip install bpy pillow numpy`):

```sh
python tools/cities.py us,en,es,fr,de,it
python tools/cast.py nina idle,talk,happy,sad,blink   # e theo, iris, leo
python tools/toco.py
python tools/sets.py train,station,cafe               # os demais nomes estão em SETS
python tools/pack.py <pasta do Fluent Emoji 3D>
```

Os PNGs intermediários ficam em `assets/raw/` e não entram no repositório.

## Licença do Fluent Emoji

MIT License. Copyright (c) Microsoft Corporation.

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
