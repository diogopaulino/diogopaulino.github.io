"""Falas curtas dos personagens com Kokoro-82M (Apache 2.0) em português.

    python voz.py <pasta com model.onnx, tokenizer.json e vozes .bin> <labs/slug>

Lê FALAS de src/falas.js ({quem: {ocasião: [textos]}}) e grava, por personagem, assets/voz/<quem>.mp3 com tudo em
sequência e assets/voz/falas.json com [início, duração] de cada fala. A voz de cada um está em VOZES.
"""
import json, pathlib, subprocess, sys
import numpy as np
from kokoro_onnx import Kokoro
mod, lab = map(pathlib.Path, sys.argv[1:3])
# personagem: (voz, velocidade, tom em semitons)
VOZES = dict(osmar=('pm_santa', .98, -.6), tonho=('pm_alex', 1.12, 0), jussara=('pf_dora', 1.08, 0),
    dirce=('pf_dora', .98, -1.6), marcelo=('pm_alex', 1.02, -1), beto=('pm_alex', 1.12, 3.2), sandra=('pf_dora', 1.12, .8), lucia=('pf_dora', 1.02, -.4),
    helio=('pm_santa', .95, -1), wagner=('pm_santa', 1.08, 1), carol=('pf_dora', 1.1, 3), tania=('pf_dora', 1.16, 1.8), chefe=('pm_santa', 1.02, .4))
np.savez(mod / 'vozes.npz', **{n: np.fromfile(mod / f'{n}.bin', '<f4').reshape(-1, 1, 256) for n in ('pm_alex', 'pf_dora', 'pm_santa')})
k = Kokoro(str(mod / 'model.onnx'), str(mod / 'vozes.npz'), vocab_config={'vocab': json.loads((mod / 'tokenizer.json').read_text())['model']['vocab']})
falas = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', f"import('{(lab / 'src/falas.js').resolve().as_uri()}').then(m => console.log(JSON.stringify(m.FALAS)))"]))
out = lab / 'assets/voz'; out.mkdir(parents=True, exist_ok=True); mapa = {}
for quem, grupos in falas.items():
    voz, vel, tom = VOZES[quem]; trilha = []; t = 0; mapa[quem] = {}
    for g, textos in grupos.items():
        mapa[quem][g] = []
        for x in textos:
            som, sr = k.create(x, voice=voz, speed=vel, lang='pt-br'); r = 2 ** (tom / 12)
            raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-f', 'f32le', '-ar', str(sr), '-ac', '1', '-i', '-', '-af',
                f'asetrate={int(sr * r)},aresample=24000,atempo={1 / r:.4f},silenceremove=start_periods=1:start_threshold=-42dB,areverse,silenceremove=start_periods=1:start_threshold=-42dB,areverse,acompressor=threshold=-20dB:ratio=3,loudnorm=I=-16:TP=-1.5,aresample=24000', '-f', 'f32le', '-'], input=som.astype('<f4').tobytes(), capture_output=True, check=True).stdout
            a = np.frombuffer(raw, '<f4'); mapa[quem][g].append([round(t, 3), round(len(a) / 24000, 3)]); trilha += [a, np.zeros(2400, '<f4')]; t += len(a) / 24000 + .1
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'f32le', '-ar', '24000', '-ac', '1', '-i', '-', '-b:a', '40k', str(out / f'{quem}.mp3')], input=np.concatenate(trilha).tobytes(), check=True); print(quem, round(t, 1), 's', flush=True)
json.dump(mapa, open(out / 'falas.json', 'w'), separators=(',', ':'))
