# Monta os bancos de instrumento do Pedalboard a partir das gravações originais.
#
#   python bancos.py <knifty-guitar/bank> <pasta do baixo ou da bateria> <saída> [single|humbucker|aco|nylon|baixo|jazz|bateria]
#   baixo: black-and-blue-basses/Samples · jazz: growlybass · bateria: virtuosity_drums/Samples
#
# Cada .bank é: uint32 com o tamanho do cabeçalho, cabeçalho JSON e os MP3 em
# sequência. O cabeçalho guarda, por nota: corda, casa, camada de força, nota MIDI,
# desvio em centésimos, ganho até o nível comum, âncora do ataque (corrige o atraso
# do decodificador) e o laço de sustentação com o decaimento medido.
import json, re, struct, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import soundfile as sf

GUITARS, BASSES, OUT = map(Path, sys.argv[1:4])
FS = 48000
FRETS = [0, 2, 5, 8, 11, 14, 17, 20]
NAMES = {n: i for i, n in enumerate(['c', 'db', 'd', 'eb', 'e', 'f', 'gb', 'g', 'ab', 'a', 'bb', 'b'])}


def level(x, a, b):
    part = x[int(a * FS):int(b * FS)]
    return np.sqrt(np.mean(part ** 2)) + 1e-9 if len(part) else 1e-9


def pitch(x, near):
    """Desvio em centésimos pelo pico de autocorrelação, em torno da nota esperada."""
    f = 440 * 2 ** ((near - 69) / 12)
    seg = x[int(.25 * FS):int(1.05 * FS)] * np.hanning(int(.8 * FS))
    n = 2 ** 18
    ac = np.fft.irfft(np.abs(np.fft.rfft(seg, n)) ** 2)
    k = 4  # vários períodos: melhora a precisão
    lo, hi = int(k * FS / f * .955), int(k * FS / f * 1.047)
    i = lo + int(np.argmax(ac[lo:hi]))
    a, b, c = ac[i - 1:i + 2]
    return 1200 * np.log2(k * FS / (i + .5 * (a - c) / (a - 2 * b + c)) / f)


def loop(x, end):
    """Laço de sustentação: dois trechos quase idênticos perto do fim."""
    w = int(.05 * FS)
    e = int(end * FS)
    ref = x[e - w:e]
    best, at = -1, 0
    for s in range(e - int(.95 * FS), e - int(.3 * FS)):
        if (s & 3) == 0:
            seg = x[s - w:s]
            c = np.dot(seg, ref) / (np.linalg.norm(seg) * np.linalg.norm(ref) + 1e-12)
            if c > best:
                best, at = c, s
    for s in range(at - 4, at + 5):
        seg = x[s - w:s]
        c = np.dot(seg, ref) / (np.linalg.norm(seg) * np.linalg.norm(ref) + 1e-12)
        if c > best:
            best, at = c, s
    keep = float(np.clip(np.linalg.norm(ref) / (np.linalg.norm(x[at - w:at]) + 1e-12), .3, .995))
    return at / FS, e / FS, keep, best


def encode(x, quality):
    p = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(FS), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame',
                        '-q:a', str(quality), '-f', 'mp3', '-'], input=x.astype('<f4').tobytes(), stdout=subprocess.PIPE, check=True)
    return p.stdout


def make(job):
    path, note, seconds, end, meta, cents, quality = job
    x, fs = sf.read(path)
    if fs != FS:
        from scipy.signal import resample_poly
        x = resample_poly(x, 160, 147)
    first = int(np.argmax(np.abs(x) > .06 * np.abs(x).max()))
    x = x[max(0, first - int(.006 * FS)):][:int(seconds * FS)]
    end = min(end, len(x) / FS - .06)
    x = x * (.7 / np.abs(x).max())
    fade = int(.05 * FS)
    x[-fade:] *= np.linspace(1, 0, fade)
    c = pitch(x, note) if cents is None else cents
    entry = dict(meta, n=note, c=round(c, 1), g=round(.1 / level(x, .02, .32), 3),
                 a=int(np.argmax(np.abs(x) > .2 * np.abs(x[:int(.1 * FS)]).max())) / FS)
    if level(x, end - .3, end) > .0025:
        s, e, keep, match = loop(x, end)
        if match > .8:
            entry.update(ls=round(s, 6), le=round(e, 6), k=round(keep, 3))
    return entry, encode(x, quality)


def write(name, title, credit, jobs):
    with ThreadPoolExecutor(4) as pool:
        done = list(pool.map(make, jobs))
    at, notes, blobs = 0, [], []
    for entry, blob in done:
        notes.append(dict(entry, o=at, l=len(blob)))
        at += len(blob)
        blobs.append(blob)
    head = json.dumps(dict(id=name, title=title, credit=credit, notes=notes), separators=(',', ':'), ensure_ascii=False).encode()
    (OUT / f'{name}.bank').write_bytes(struct.pack('<I', len(head)) + head + b''.join(blobs))
    cents = [abs(n['c']) for n in notes]
    print(name, len(notes), 'notas', round(at / 1e6, 2), 'MB', 'laços', sum('ls' in n for n in notes), 'desvio máx', max(cents))


def by_string(bank, layers, seconds, end, quality):
    info = json.loads((GUITARS / bank / 'bank.json').read_text())
    pick = {(s['s'], s['fr'], s['v']): s for s in info['samples']}
    jobs = []
    for s in range(6):
        for f in FRETS:
            for v, layer in enumerate(layers):
                hit = next((pick[(s, f + d, layer)] for d in (0, 1, -1, 2) if (s, f + d, layer) in pick), None)
                if hit:
                    jobs.append((GUITARS / bank / hit['f'], hit['n'], seconds, end, dict(s=s, f=hit['fr'], v=v), hit['c'], quality))
    return jobs


def by_pitch(files, seconds, end, quality):
    return [(p, n, seconds, end, dict(s=-1, f=0, v=v), c, quality) for p, n, v, c in files]


only = sys.argv[4:]
EGFX = 'EGFxSet, de Pedroza, Meza e Roman (CC BY 4.0)'
for suffix, label in [('bridge', 'Ponte'), ('bridge-middle', 'Ponte + meio'), ('middle', 'Meio'), ('middle-neck', 'Meio + braço'), ('neck', 'Braço')]:
    if not only or 'single' in only:
        write(f'single-{suffix}', label, EGFX, by_string(f'strat-{suffix}', [0], 4.3, 3.9, 1))
if not only or 'humbucker' in only:
    info = json.loads((GUITARS / 'emily' / 'bank.json').read_text())
    files = []
    for s in info['samples']:
        take = int(s['f'].split('t')[1][0])
        if s['v'] in (1, 3) and take < 2:
            files.append((GUITARS / 'emily' / s['f'], s['n'], 0 if s['v'] == 1 else 1, s['c']))
    write('humbucker', 'Humbucker', 'Emilyguitar, Karoryfer Samples (CC0)', by_pitch(files, 4.15, 3.85, 1))
if not only or 'aco' in only:
    write('aco', 'Aço', 'Meta Steel Guitar (CC0)', by_string('steel', [1, 2], 4.6, 4.3, 3))
if not only or 'nylon' in only:
    write('nylon', 'Nylon', 'University of Iowa MIS (uso livre)', by_string('nylon', [1, 2], 4.4, 4.1, 3))
# Baixos: os nomes dos arquivos são escritos uma oitava acima do som.
def bass(files, layers, keep=lambda n: True):
    out = []
    for p in sorted(files):
        note, octave, dyn, take = re.match(r'(?:.*_)?([a-g]b?)(\d)_([a-z]+)_rr(\d)', p.name).groups()
        n = NAMES[note] + 12 * int(octave)
        if dyn in layers and int(take) <= layers[dyn][1] and n >= 22 and keep(n):
            out.append((p, n, layers[dyn][0], None))
    return by_pitch(out, 4.7, 4.4, 1)


if not only or 'baixo' in only:
    write('baixo-dedo', 'Vintage', 'Black And Blue Basses, Karoryfer Samples (CC0)', bass((BASSES / 'darkblack' / 'reg').glob('*.wav'), dict(mp=(0, 1), f=(1, 2)), lambda n: n % 3 == 1))
if not only or 'jazz' in only:
    write('baixo-jazz', 'Jazz', 'Growlybass, Karoryfer Samples (CC0)', bass((BASSES / 'sustain').glob('*.wav'), dict(p=(0, 1), f=(1, 2), ff=(2, 1))))
# Bateria: soma dos microfones de cima, próximos e da sala, numa trilha só por peça.
if 'bateria' in only:
    DRUMS = BASSES
    KIT = [('bumbo', 'kick', 'kick_snon_vl4_rr1', 1, .55), ('bumbo', 'kick', 'kick_snon_vl4_rr3', 1, .55), ('bumbo', 'kick', 'kick_snon_vl3_rr2', 0, .5),
           ('caixa', 'snare', 'snare_center_vl34', 1, .7), ('caixa', 'snare', 'snare_center_vl32', 1, .7), ('caixa', 'snare', 'snare_center_vl12', 0, .5),
           ('aro', 'snare', 'snare_crossstick_vl12', 1, .5), ('chimbal', 'hh', 'hh_closed_vl3_rr1', 1, .25), ('chimbal', 'hh', 'hh_closed_vl3_rr2', 1, .25),
           ('chimbal', 'hh', 'hh_closed_vl4_rr1', 1, .25), ('aberto', 'hh', 'hh_open_vl3_rr1', 1, 1.3), ('conducao', 'ride', 'ride_ride_vl2_rr1', 1, 1.8),
           ('conducao', 'ride', 'ride_ride_vl2_rr2', 1, 1.8), ('ataque', 'crash', 'crash_crash_vl3_rr1', 1, 2.4), ('tom', 'htom', 'htom_center_vl14', 1, .8), ('surdo', 'ltom', 'ltom_center_vl14', 1, 1)]
    MIX = {'kick': dict(oh=.8, kickmic=1.1, room=.35), 'snare': dict(oh=.9, snaremic=.9, room=.35), 'htom': dict(oh=1, kickmic=.2, room=.4), 'ltom': dict(oh=1, kickmic=.4, room=.4)}
    at, notes, blobs = 0, [], []
    for piece, folder, name, v, seconds in KIT:
        total = np.zeros(int(3 * FS))
        for mic, gain in MIX.get(folder, dict(oh=1, room=.3)).items():
            hit = [p for p in (DRUMS / mic / folder).glob(f'{mic}_{name}*.flac') if p.stem in (f'{mic}_{name}', f'{mic}_{name}_rr1')]
            x, fs = sf.read(hit[0], always_2d=True)
            x = x.mean(1)
            if fs != FS:
                from scipy.signal import resample_poly
                x = resample_poly(x, FS // 100, fs // 100)
            x = x[:len(total)] * gain
            total[:len(x)] += x
        first = int(np.argmax(np.abs(total) > .04 * np.abs(total).max()))
        x = total[max(0, first - 96):][:int(seconds * FS)]
        x *= .8 / np.abs(x).max()
        x[-int(.25 * len(x)):] *= np.linspace(1, 0, int(.25 * len(x))) ** 1.5
        blob = encode(x, 3)
        notes.append(dict(d=piece, v=v, g=1, a=int(np.argmax(np.abs(x) > .2 * np.abs(x[:int(.05 * FS)]).max())) / FS, o=at, l=len(blob)))
        at += len(blob)
        blobs.append(blob)
    head = json.dumps(dict(id='bateria', title='Bateria', credit='Virtuosity Drums, Versilian e Karoryfer (CC0)', notes=notes), separators=(',', ':'), ensure_ascii=False).encode()
    (OUT / 'bateria.bank').write_bytes(struct.pack('<I', len(head)) + head + b''.join(blobs))
    print('bateria', len(notes), round(at / 1e6, 2), 'MB')
