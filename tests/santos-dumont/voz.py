"""Narração do lab, com Kokoro-82M (Apache 2.0) em português.

    python voz.py <pasta com model.onnx e vozes .bin> <labs/santos-dumont>

Lê as falas de src/historia.js, grava assets/voz/<id>.mp3 e remove as que não existem mais.
"""
import json, pathlib, subprocess, sys
import numpy as np
from kokoro_onnx import Kokoro

mod, lab = map(pathlib.Path, sys.argv[1:3])
vozes = {n: np.fromfile(mod / f'{n}.bin', '<f4').reshape(-1, 1, 256) for n in ('pm_alex', 'pf_dora')}
np.savez(mod / 'vozes.npz', **vozes)
vocab = json.loads((mod / 'tokenizer.json').read_text())['model']['vocab']
k = Kokoro(str(mod / 'model.onnx'), str(mod / 'vozes.npz'), vocab_config={'vocab': vocab})
falas = json.loads(subprocess.check_output(['node', '--input-type=module', '-e',
    f"import('{(lab / 'src/historia.js').resolve().as_uri()}').then(m => console.log(JSON.stringify(m.FALAS)))"]))
out = lab / 'assets/voz'
out.mkdir(parents=True, exist_ok=True)
for id_, f in falas.items():
    santos = f['quem'] == 'santos'
    # termos que o fonetizador lê errado; a legenda continua com a grafia certa
    t = f['texto']
    for a, b in {'Saint-Cloud': 'San Clú', 'Eiffel': 'Eifél', 'Bois de Boulogne': 'Buá de Bulónhe', 'o Bois': 'o Buá', 'Longchamp': 'Lonxã', 'Aéro-Club': 'Aeroclube',
                 'Trocadéro': 'Trocaderô', 'Passy': 'Passí', 'Bagatelle': 'Bagatéle', 'Henry Farman': 'Anrí Farmã', 'catorze bis': 'catorze bís'}.items():
        t = t.replace(a, b)
    som, sr = k.create(t, voice='pm_alex' if santos else 'pf_dora', speed=1.0 if santos else 1.04, lang='pt-br')
    # a voz dele sai com um leve corte de graves e agudos, para separar as duas no ouvido
    af = ('highpass=f=110,lowpass=f=7600,' if santos else '') + 'loudnorm=I=-17:TP=-1.5,afade=t=in:d=0.02'
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'f32le', '-ar', str(sr), '-ac', '1', '-i', '-', '-af', af, '-ar', '24000', '-b:a', '48k', str(out / f'{id_}.mp3')], input=som.astype('<f4').tobytes(), check=True)
    print(id_, round(len(som) / sr, 1), 's')
for f in out.glob('*.mp3'):
    if f.stem not in falas:
        f.unlink()
