"""Trilha do lab: compõe, sintetiza e grava as músicas em assets/audio/.
uso: python score.py <pasta_saida> [faixa ...]

Tema, partida, entardecer, tensão, impacto, elegia e profundezas são composições originais. Em domínio público, com arranjo próprio:
"Bethany" (Lowell Mason, 1856), "Danúbio Azul" (Johann Strauss II, 1866), o galope de "Orfeu no Inferno" (Jacques Offenbach, 1858)
e duas danças irlandesas tradicionais, "John Ryan's Polka" e "Drowsy Maggie".

Cordas, piano, harpa, trompas, coro e percussão: MuseScore General (MIT), tocada pelo fluidsynth.
Flauta de metal, gaita irlandesa, soprano e coro a quatro vozes: síntese escrita aqui. Precisa de fluidsynth, ffmpeg, numpy, scipy, mido e soundfile.

Laço sem emenda: a cauda de reverberação volta para o começo e o arquivo leva PAD segundos repetidos de cada lado.
"""
import os
import subprocess
import sys
import tempfile
import mido
import numpy as np
import soundfile as sf
from scipy.signal import butter, fftconvolve, sosfilt

SR = 44100
PAD = .25
SF = '/usr/share/sounds/sf3/MuseScore_General_Full.sf3'
rng = np.random.RandomState(1912)
NOTE = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}


def hz(m):
    return 440 * 2 ** ((m - 69) / 12)


def chord(name):
    """'F#m7/A' -> (classes de altura, baixo)."""
    body, _, low = name.partition('/')
    def root(s):
        r = NOTE[s[0]] + (s[1:2] == '#') - (s[1:2] == 'b')
        return r % 12, s[2:] if s[1:2] in ('#', 'b') and s[1:2] else s[1:]
    r, q = root(body)
    iv = {'': (0, 4, 7), 'm': (0, 3, 7), '7': (0, 4, 7, 10), 'm7': (0, 3, 7, 10), 'maj7': (0, 4, 7, 11), 'sus': (0, 5, 7), 'add9': (0, 4, 7, 14), 'madd9': (0, 3, 7, 14), 'dim': (0, 3, 6)}[q]
    return [(r + i) % 12 for i in iv], root(low)[0] if low else r


def voicing(names, centers):
    """Condução de vozes: cada voz vai para a nota do acorde mais próxima da anterior, sem dobrar vizinhas."""
    cur = list(centers)
    out = []
    for n in names:
        pcs, _ = chord(n)
        used, v = set(), []
        for c, home in zip(cur, centers):
            opts = [p for p in range(int(home) - 9, int(home) + 10) if p % 12 in pcs]
            best = min(opts, key=lambda p: abs(p - c) + .35 * abs(p - home) + (5 if p % 12 in used and len(used) < len(pcs) else 0) + (9 if p in v else 0))
            used.add(best % 12)
            v.append(best)
        cur = v
        out.append(v)
    return out


# ---------------------------------------------------------------- instrumentos de amostra
def play(notes, preset, dyn=None, gain=1., human=.008):
    """notes: (início s, duração s, altura, intensidade 0..1). dyn(t) 0..1 = pressão do arco nos timbres Expr. (CC2)."""
    if not notes:
        return np.zeros((10, 2))
    bank, prog = preset
    mid = mido.MidiFile(ticks_per_beat=500)
    tr = mido.MidiTrack()
    mid.tracks.append(tr)
    ch = 9 if bank == 128 else 0                                          # canal 10 = percussão
    ev = [(0, 1, mido.Message('program_change', channel=ch, program=prog))]
    if not ch:
        ev.append((0, 0, mido.Message('control_change', control=0, value=bank)))
    timed = sorted([max(.02, t + rng.normal() * human), t + d, int(p), v] for t, d, p, v in notes)
    follow = {}
    for n in reversed(timed):                                             # nota repetida: a anterior solta antes, senão o fim dela cala a nova
        n[1] = max(n[0] + .03, min(n[1], follow.get(n[2], 1e9) - .015))
        follow[n[2]] = n[0]
    end = max(n[1] for n in timed)
    for t, off, p, v in timed:
        ev.append((t, 3, mido.Message('note_on', channel=ch, note=p, velocity=int(np.clip(v, .05, 1) * 127))))
        ev.append((off, 2, mido.Message('note_off', channel=ch, note=p)))
    if dyn:
        for t in np.arange(0, end + 1, .03):
            x = int(np.clip(dyn(t), 0, 1) * 127)
            ev.append((t, 2, mido.Message('control_change', channel=ch, control=2, value=x)))
    ev.append((end + 4, 9, mido.Message('control_change', channel=ch, control=7, value=100)))
    ev.sort(key=lambda e: (e[0], e[1]))
    last = 0
    for t, _, m in ev:
        k = int(round(t * 1000))
        tr.append(m.copy(time=k - last))
        last = k
    with tempfile.TemporaryDirectory() as d:
        mid.save(d + '/a.mid')
        subprocess.run(['fluidsynth', '-ni', '-q', '-R', '0', '-C', '0', '-g', '.7', '-r', str(SR), '-o', 'synth.midi-bank-select=gs', '-F', d + '/a.wav', SF, d + '/a.mid'], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        a, _ = sf.read(d + '/a.wav', always_2d=True)
    return a * gain


# ---------------------------------------------------------------- solistas sintetizados
def smooth_noise(n, f):
    k = max(2, int(n / SR * f) + 3)
    return np.interp(np.arange(n), np.linspace(0, n, k), rng.normal(size=k))


def line(notes, glide):
    """Altura contínua (MIDI) e envelope de uma frase monofônica; glide em segundos."""
    end = max(t + d for t, d, *_ in notes) + 1.2
    n = int(end * SR)
    pitch = np.zeros(n)
    pitch[:] = notes[0][2]
    for i, (t, d, p, v) in enumerate(notes):
        a = int(t * SR)
        g = max(1, int(glide * SR))
        prev = pitch[max(0, a - 1)]
        s = np.clip((np.arange(n - a)) / g, 0, 1)
        gap = i and t - (notes[i - 1][0] + notes[i - 1][1]) > .06
        pitch[a:] = p if gap or not i else prev + (p - prev) * (s * s * (3 - 2 * s))
    return n, pitch


def envelope(n, notes, att, rel, dip=.0, swell=.18):
    env = np.zeros(n)
    for i, (t, d, p, v) in enumerate(notes):
        a, b = int(t * SR), int((t + d) * SR)
        tied = i and t - (notes[i - 1][0] + notes[i - 1][1]) < .03
        k = np.arange(b - a) / SR
        rise = np.clip(k / att, 0, 1) ** 1.3
        e = v * (1 + swell * np.sin(np.pi * np.clip(k / max(d, .1), 0, 1)) - swell * .4)
        if tied:
            start = env[a - 1] if a else 0
            e = np.where(k < att, start * (1 - rise) + e * rise, e) * (1 - dip * np.exp(-((k - .02) / .018) ** 2))
        else:
            e = e * rise
        env[a:b] = e
        r = int(rel * SR)
        tail = env[b - 1] * np.exp(-np.arange(min(r * 5, n - b)) / r * 1.)
        env[b:b + len(tail)] = np.maximum(env[b:b + len(tail)], tail)
    return env


def additive(f0, env, amps):
    """Soma de harmônicos; amps(k, f) devolve o ganho do harmônico k na frequência f."""
    ph = 2 * np.pi * np.cumsum(f0) / SR
    out = np.zeros(len(f0))
    for k in range(1, 40):
        f = f0 * k
        if f.min() > 15000:
            break
        out += np.sin(ph * k + k * k * .7) * amps(k, f) * np.clip((16000 - f) / 2000, 0, 1)
    return out * env


def band(x, lo, hi):
    return sosfilt(butter(2, [lo, hi], 'bandpass', fs=SR, output='sos'), x)


def whistle(notes, gain=1.):
    """Flauta de metal: quase senoidal, sopro na borda e ornamento curto (nota de corte) nas repetições e saltos."""
    orn = []
    for i, (t, d, p, v) in enumerate(notes):
        if i and d > .3 and (p == notes[i - 1][2] or abs(p - notes[i - 1][2]) > 4):
            orn += [(t, .045, p + 3, v * .7), (t + .045, d - .045, p, v)]
        else:
            orn.append((t, d, p, v))
    n, pitch = line(orn, .028)
    env = envelope(n, orn, .035, .05, .35, .22)
    t = np.arange(n) / SR
    vib = np.zeros(n)
    for a, d, p, v in orn:
        if d > .7:
            i, j = int(a * SR), int((a + d) * SR)
            vib[i:j] = np.clip((np.arange(j - i) / SR - .3) / .5, 0, 1)
    pitch = pitch + (.13 * np.sin(2 * np.pi * 5.1 * t)) * vib + .04 * smooth_noise(n, 7) - .25 * np.exp(-env * 9) * (env > .001)
    f = hz(pitch)
    x = additive(f, env * (1 + .10 * vib * np.sin(2 * np.pi * 5.1 * t + 1)), lambda k, _: {1: 1., 2: .17, 3: .07, 4: .02, 5: .012}.get(k, 0.))
    wind = rng.normal(size=n)
    breath = band(wind, 1800, 7000) * .045 + band(wind, 700, 1700) * .02
    chiff = np.gradient(env) * SR
    x = x + breath * env ** .7 + breath * np.clip(chiff, 0, 14) * .16
    return np.stack([x, x], 1) * gain * .3


def pipes(notes, gain=1., drone=None):
    """Gaita irlandesa: palheta dupla, rica em harmônicos, intensidade constante, notas destacadas por ornamento."""
    orn = []
    for i, (t, d, p, v) in enumerate(notes):
        if d > .4:
            orn += [(t, .04, p + 2, v), (t + .04, d * .5 - .04, p, v), (t + d * .5, .035, p + 3, v * .9), (t + d * .5 + .035, d * .5 - .035, p, v)] if d > .75 else [(t, .04, p + 2, v), (t + .04, d - .04, p, v)]
        else:
            orn.append((t, d, p, v))
    n, pitch = line(orn, .012)
    env = envelope(n, orn, .018, .03, .2, .05)
    pitch = pitch + .03 * smooth_noise(n, 6) + .07 * np.sin(2 * np.pi * 5.6 * np.arange(n) / SR) * np.clip(smooth_noise(n, .8), 0, 1)
    reed = lambda k, f: (1 / k ** .55) * (.35 + 1.3 * np.exp(-((f - 1250) / 520) ** 2) + .9 * np.exp(-((f - 2700) / 700) ** 2)) * np.exp(-f / 5200)
    x = additive(hz(pitch), env, reed) * .22
    if drone:
        m = np.interp(np.arange(n), [0, SR * .8, n - SR * 1.6, n - 1], [0, 1, 1, 0])
        for p, g in drone:
            x += additive(np.full(n, hz(p)) * (1 + .0006 * smooth_noise(n, 3)), m, lambda k, f: (1 / k ** .8) * np.exp(-f / 2400)) * g
    return np.stack([x, x], 1) * gain


FORM = {'oo': [(360, 1., 90), (780, .32, 110), (2500, .05, 200), (3300, .03, 260)], 'ah': [(820, 1., 130), (1250, .62, 150), (2850, .24, 240), (3500, .16, 280)], 'ee': [(420, 1., 100), (1900, .3, 190), (2800, .22, 240), (3600, .12, 280)]}


def voice(notes, gain=1., vowel='oo', to='ah', takes=1, spread=.12):
    """Soprano sem palavras: fonte glótica com queda de 12 dB/oitava moldada por formantes; a vogal abre no meio da nota."""
    out = 0
    for q in range(takes):
        n, pitch = line(notes, .11 + .03 * q)
        env = envelope(n, notes, .16, .16, 0, .34)
        t = np.arange(n) / SR
        depth = np.zeros(n)
        opening = np.zeros(n)
        for a, d, p, v in notes:
            i, j = int(a * SR), int((a + d) * SR)
            k = np.arange(j - i) / SR
            depth[i:j] = np.clip((k - .22) / .55, 0, 1)
            opening[i:j] = np.sin(np.pi * np.clip(k / max(d, .1), 0, 1)) ** .8 * min(1, d / 1.4)
        w = int(.12 * SR)
        opening = np.convolve(opening, np.ones(w) / w, 'same')
        rate = 5.35 + .25 * smooth_noise(n, 1.2) + .15 * q
        vib = np.sin(2 * np.pi * np.cumsum(rate) / SR + q)
        f = hz(pitch + .34 * vib * depth + .05 * smooth_noise(n, 9) + rng.normal() * .04 * (takes > 1))
        def shape(k, fk):
            tot = 0
            for (c0, g0, b0), (c1, g1, b1) in zip(FORM[vowel], FORM[to]):
                c = c0 + (c1 - c0) * opening
                if c0 < 900 and g0 == 1.:
                    c = np.maximum(c, f * 1.04)                          # soprano: o primeiro formante acompanha a nota
                g = g0 + (g1 - g0) * opening
                b = (b0 + (b1 - b0) * opening) * 1.6
                tot = tot + g / (1 + ((fk - c) / b) ** 2)
            return tot * k ** -1.25
        x = additive(f, env * (1 + .13 * vib * depth), shape)
        air = band(rng.normal(size=n), 1500, 6500) * env ** .8 * .028
        pan = (q - (takes - 1) / 2) * spread
        out = out + np.stack([(x + air) * (1 - pan), (x + air) * (1 + pan)], 1) / takes ** .6
    return out * gain * .42


# F1..F5: Hz, dB, largura. Soprano e contralto em "u" viram um platô grave: som quase puro, de voz branca
VOWEL = {
    'S': {'ah': [(800, 0, 90), (1150, -6, 100), (2900, -30, 130), (3900, -22, 150), (4950, -46, 160)], 'oo': [(700, 0, 420), (2700, -34, 200), (3800, -42, 220)]},
    'A': {'ah': [(760, 0, 90), (1150, -5, 100), (2800, -22, 130), (3500, -34, 150), (4950, -54, 160)], 'oo': [(520, 0, 330), (1000, -18, 200), (2700, -32, 200)]},
    'T': {'ah': [(650, 0, 80), (1080, -6, 90), (2650, -9, 120), (2900, -10, 130), (3250, -22, 140)], 'oo': [(350, 0, 120), (640, -10, 120), (2700, -21, 140), (2900, -20, 160)]},
    'B': {'ah': [(600, 0, 70), (1040, -7, 80), (2250, -11, 110), (2450, -11, 120), (2750, -20, 130)], 'oo': [(300, 0, 110), (520, -9, 110), (2400, -30, 130), (2675, -28, 150)]}
}


def saw(f):
    """Dente de serra sem serrilhado (PolyBLEP): a fonte glótica de cada cantor."""
    dt = f / SR
    ph = (rng.rand() + np.cumsum(dt)) % 1
    y = 2 * ph - 1
    a = ph < dt
    x = ph[a] / dt[a]
    y[a] -= 2 * x - x * x - 1
    a = ph > 1 - dt
    x = (ph[a] - 1) / dt[a]
    y[a] -= x * x + 2 * x + 1
    return y


def tract(x, form, tilt):
    n = len(x)
    X = np.fft.rfft(x, n)
    f = np.fft.rfftfreq(n, 1 / SR)
    g = sum(10 ** (db / 20) / np.sqrt(1 + ((f - c) / b) ** 2) for c, db, b in form) + .012
    return np.fft.irfft(X * g / np.sqrt(1 + (f / tilt) ** 2) * (f > 60), n)


def choir(parts, dyn, n=5, opening=None, vib=.2, gain=1.):
    """Coro sem palavras. parts: {'S','A','T','B'} -> notas; dyn(t) = intensidade; opening(t) = 0 "u" … 1 "a".
    Cada cantor entra com atraso, afinação e vibrato próprios; a massa vem dessas diferenças."""
    end = max(t + d for v in parts.values() for t, d, *_ in v) + 3
    N = int(end * SR)
    out = np.zeros((N, 2))
    grid = np.arange(0, end, .02)
    k = np.arange(N) / SR
    level = np.interp(k, grid, [dyn(t) for t in grid])
    wide = np.interp(k, grid, [(opening or dyn)(t) for t in grid])
    for name, notes in parts.items():
        L, R = np.zeros(N), np.zeros(N)
        for q in range(n):
            late = rng.uniform(0, .045)
            mine = [(max(0, t + late + rng.normal() * .012), d, p, v) for t, d, p, v in notes]
            m, pitch = line(mine, rng.uniform(.07, .15))
            m = min(m, N)
            pitch = pitch[:m]
            env = envelope(m, mine, rng.uniform(.2, .34), .3, .12, .3)
            rate = 5.1 + .5 * rng.rand() + .3 * smooth_noise(m, .8)
            wob = np.sin(2 * np.pi * np.cumsum(rate) / SR + rng.rand() * 6) * vib * rng.uniform(.5, 1.2) * np.clip(.6 + .4 * smooth_noise(m, .5), 0, 1.4)
            x = saw(hz(pitch + wob + .05 * smooth_noise(m, 5) + rng.normal() * .055)) * env
            x += band(rng.normal(size=m), 1400, 7000) * env ** .8 * .10
            pan = (q / max(1, n - 1) - .5) * 1.3 + {'S': -.18, 'A': .15, 'T': -.12, 'B': .18}[name]
            L[:m] += x * np.cos((np.clip(pan, -1, 1) + 1) * np.pi / 4)
            R[:m] += x * np.sin((np.clip(pan, -1, 1) + 1) * np.pi / 4)
        for c, x in enumerate((L, R)):
            a, u = (tract(x, VOWEL[name][w], {'S': 900, 'A': 750, 'T': 700, 'B': 600}[name]) for w in ('ah', 'oo'))
            a, u = (y / (np.sqrt((y ** 2).mean()) + 1e-9) for y in (a, u))
            out[:, c] += (a * wide + u * (1 - wide)) * level * {'S': 1., 'A': .8, 'T': .72, 'B': .8}[name]
    return out * gain * .1


def satb(names, t0, bar, centers=(74, 67, 60, 48), vel=.6):
    return dict(zip('SATB', held(names, t0, bar, centers, vel)))


ABC = {c: i for c, i in zip('CDEFGABcdefgab', (60, 62, 64, 65, 67, 69, 71, 72, 74, 76, 77, 79, 81, 83))}


def abc(text, unit, sharps='', t0=0., vel=.72, legato=.9):
    """Notação ABC mínima (oitavas ' e ',', durações n, /, n/2): devolve (notas, fim)."""
    import re
    out, t = [], t0
    pos = 0
    for a, n, o, d in re.findall(r"([=^_]?)([A-Ga-gz])([',]*)(\d*/?\d*)", text.replace('|', '').replace(' ', '')):
        num, _, den = d.partition('/')
        q = (float(num) if num else 1.) / (float(den) if den else 2. if '/' in d else 1.)
        if n != 'z':
            p = ABC[n] + 12 * (o.count("'") - o.count(',')) + (n.upper() in sharps and a != '=') + (a == '^') - (a == '_')
            out.append((t, q * unit * legato, p, vel * (1.12 if abs(pos % 2) < .01 else .92)))
        t += q * unit
        pos += q
    return out, t


# ---------------------------------------------------------------- espaço e mixagem
def hall(rt=2.6, pre=.022, bright=5200, seed=5):
    r = np.random.RandomState(seed)
    n = int((rt * 1.15) * SR)
    t = np.arange(n) / SR
    ir = np.zeros((n, 2))
    for lo, hi, k in ((60, 300, 1.12), (300, 1500, 1.), (1500, bright, .72), (bright, 14000, .4)):
        for c in range(2):
            ir[:, c] += band(r.normal(size=n), lo, hi) * np.exp(-6.91 * t / (rt * k)) * (1.1 if hi < 2000 else .7)
    ir *= np.clip(t / .035, 0, 1)[:, None] ** .6
    for _ in range(14):
        a = int((.008 + .06 * r.rand()) * SR)
        ir[a, r.randint(2)] += r.choice([-1, 1]) * (.9 - a / SR * 9) * 6
    ir /= np.sqrt((ir ** 2).sum(0)).mean()
    return np.vstack([np.zeros((int(pre * SR), 2)), ir])


class Mix:
    def __init__(self, length, rt=2.6, bright=5200):
        self.L = int(length * SR)
        n = self.L + int(7 * SR)
        self.dry, self.send, self.rt, self.bright = np.zeros((n, 2)), np.zeros((n, 2)), rt, bright

    def add(self, a, gain=1., pan=0., wet=.3, lo=None, hi=None, width=1.):
        a = np.asarray(a, float)[:len(self.dry)]
        # todo naipe entra com o mesmo volume médio nos trechos em que toca; `gain` é a hierarquia da mixagem
        fr = np.sqrt((a[:len(a) // 2048 * 2048].reshape(-1, 2048 * 2) ** 2).mean(1)) if len(a) > 4096 else np.ones(1)
        a = a * .1 / max(1e-6, np.sqrt((fr[fr > fr.max() * .12] ** 2).mean()))
        if lo:
            a = sosfilt(butter(1, lo, 'highpass', fs=SR, output='sos'), a, axis=0)
        if hi:
            a = sosfilt(butter(1, hi, 'lowpass', fs=SR, output='sos'), a, axis=0)
        mid = a.mean(1, keepdims=True)
        a = mid + (a - mid) * width
        a = a * gain * np.array([np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)]) * 1.414
        self.dry[:len(a)] += a * (1 - wet * .45)
        self.send[:len(a)] += a * wet

    def loop(self):
        """Soma a reverberação e dobra a cauda sobre o começo."""
        x = self.dry + fftconvolve(self.send, hall(self.rt, bright=self.bright), axes=0)[:len(self.dry)]
        out = x[:self.L].copy()
        k = len(x) - self.L
        out[:min(k, self.L)] += x[self.L:self.L + min(k, self.L)]
        return out


def master(x, rms=-19., ceil=.84, lo=32):
    """Nível por RMS, limitador suave (janela de 6 ms) e corte de subgraves; tudo circular para não marcar a emenda."""
    n = len(x)
    y = np.vstack([x[-SR:], x, x[:SR]])
    y = sosfilt(butter(2, lo, 'highpass', fs=SR, output='sos'), y, axis=0)
    y *= 10 ** (rms / 20) / np.sqrt((y ** 2).mean())
    pk = np.abs(y).max(1)
    w = int(.006 * SR)
    from scipy.ndimage import maximum_filter1d, uniform_filter1d
    g = np.minimum(1, ceil / np.maximum(maximum_filter1d(pk, w * 2 + 1), 1e-9))
    y *= uniform_filter1d(g, w)[:, None]
    return np.clip(y[SR:SR + n], -ceil, ceil)


def save(out, name, x, kbps, rate=44100, mono=False):
    p = int(PAD * SR)
    y = np.vstack([x[-p:], x, x[:p]])
    if mono:
        y = y.mean(1, keepdims=True)
    with tempfile.TemporaryDirectory() as d:
        sf.write(d + '/a.wav', y, SR, subtype='FLOAT')
        subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', d + '/a.wav', '-ar', str(rate), '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', '-compression_level', '0', '-map_metadata', '-1', '-write_xing', '1', f'{out}/{name}.mp3'], check=True)
    print(f'{name}: laço {len(x) / SR:.3f} s, {os.path.getsize(f"{out}/{name}.mp3") / 1024:.0f} KB')


def seq(text, t0, beat, vel=.7, legato=.98):
    """'78:2 76:1 -:1' -> notas; altura MIDI:tempos."""
    out, t = [], t0
    for tok in text.replace('|', ' ').split():
        p, d = tok.split(':')
        d = float(d) * beat
        if p != '-':
            out.append((t, d * legato, int(p), vel))
        t += d
    return out


def held(names, t0, bar, centers, vel=.6, over=1.03, bars=1):
    """Acordes sustentados por voz: listas de notas, juntando repetições."""
    V = voicing(names, centers)
    vs = [[] for _ in centers]
    for i, v in enumerate(V):
        for k, p in enumerate(v):
            a = vs[k][-1] if vs[k] else None
            if a and a[2] == p and i % 4:
                vs[k][-1] = (a[0], a[1] + bar * bars, p, vel)
            else:
                vs[k].append((t0 + i * bar * bars, bar * bars * over, p, vel))
    return vs


def bass(names, t0, bar, base=36, vel=.6):
    out = []
    for i, n in enumerate(names):
        p = base + (chord(n)[1] - base) % 12
        out.append((t0 + i * bar, bar * 1.02, p if p < base + 9 else p - 12, vel))
    return out


def curve(points):
    x, y = zip(*points)
    return lambda t: float(np.interp(t, x, y))


V1, V2, VA, VC, DB = (21, 49), (26, 49), (31, 49), (41, 49), (51, 49)


def strings(m, names, t0, bar, dyn, gain=1., top=True, wet=.4):
    v2, va, vc = held(names, t0, bar, [69, 62, 54])
    m.add(play(v2, V2, dyn), .5 * gain, -.3, wet)
    m.add(play(va, VA, dyn), .55 * gain, .15, wet)
    m.add(play(vc, VC, dyn), .6 * gain, .35, wet)
    m.add(play(bass(names, t0, bar, 38), DB, dyn), .55 * gain, .3, wet * .7)
    if top:
        v1 = held(names, t0, bar, [76])[0]
        m.add(play(v1, V1, lambda t: dyn(t) * .8), .3 * gain, -.45, wet)


# ---------------------------------------------------------------- peças
A_MEL = '78:2 76:1 | 74:1.5 71:1.5 | 79:2 78:.5 76:.5 | 76:3 | 78:1 83:2 | 81:1.5 78:1.5 | 79:1 78:1 74:1 | 76:3'
B_MEL = '81:2 83:.5 81:.5 | 79:1.5 74:1.5 | 83:2 79:1 | 81:1.5 76:1.5 | 86:2 85:1 | 83:1.5 79:1.5 | 78:1 79:1 76:1 | 74:3'
A_CH = ['Bm', 'G', 'Em', 'Asus', 'Bm', 'F#m', 'G', 'A']
B_CH = ['D/F#', 'G', 'Em7', 'A', 'Bm', 'G', 'Asus', 'D']


def up(notes, k):
    return [(t, d, p + k, v) for t, d, p, v in notes]


def arps(names, t0, bar, low, vel=.42, n=6, shape=(0, 1, 2, 3, 2, 1)):
    """Piano ou harpa: acorde arpejado em colcheias, com pedal."""
    out = []
    for i, nm in enumerate(names):
        pcs, b = chord(nm)
        root = low + (b - low) % 12
        lad = [root] + [p for p in range(root + 5, root + 32) if p % 12 in pcs]
        for j in range(n):
            t = t0 + (i + j / n) * bar
            out.append((t, bar * (1.1 - j / n) + .35, lad[shape[j % len(shape)]], vel * (1.12 if j == 0 else .86 + .1 * np.sin(j * 2.1 + i))))
    return out


def theme():
    """Tema: 3/4 a 76, si menor / ré maior. Piano e flauta, voz, orquestra inteira e volta ao piano."""
    b = 60 / 76
    bar = 3 * b
    at = lambda k: k * bar
    m = Mix(at(32), 2.9)
    intro, coda = ['Bm', 'G', 'D/F#', 'A'], ['G', 'A', 'Bm', 'Bm']
    names = intro + A_CH + B_CH + A_CH + coda
    dyn = curve([(0, .22), (at(4), .3), (at(8), .4), (at(12), .42), (at(16), .55), (at(19.5), .8), (at(20.2), .86), (at(25), .95), (at(27.8), .8), (at(29), .5), (at(32), .24)])
    strings(m, names, 0, bar, dyn, 1.)
    m.add(play(arps(names[:20], 0, bar, 47), (8, 0), human=.012), .62, -.1, .3)
    m.add(play(arps(names[28:], at(28), bar, 47), (8, 0), human=.012), .55, -.1, .35)
    m.add(play(arps(names[12:28], at(12), bar, 42, .5, 6, (0, 2, 3, 4, 5, 3)), (0, 46)), .45, .5, .4)
    m.add(whistle(seq(A_MEL, at(4), b, .72)), .62, .08, .5)
    m.add(voice(seq(B_MEL, at(12), b, .8, 1.), takes=2), .62, -.04, .6)
    mel = seq(A_MEL, at(20), b, .9, 1.02)
    loud = curve([(at(19.8), .7), (at(21), .92), (at(25), 1.), (at(28), .75)])
    m.add(play(mel, V1, loud), .95, -.35, .42)
    m.add(play(up(mel, -12), V2, loud), .55, -.15, .42)
    m.add(choir(satb(B_CH, at(12), bar, (71, 66, 59, 47)), curve([(at(12), .3), (at(16), .6), (at(19.6), 1.), (at(20), .7)]), 4, lambda t: .25), .42, 0, .85)
    full = satb(A_CH, at(20), bar, (74, 69, 62, 50))
    full['S'] = seq(A_MEL, at(20), b, .8, 1.02)
    m.add(choir(full, loud, 6, lambda t: .8), .74, 0, .75)
    m.add(choir({'S': seq('78:3 | 79:3 | 78:3 | 78:3', at(28), b, .6, 1.02), 'A': seq('71:3 | 73:3 | 74:6', at(28), b, .6, 1.02)}, curve([(at(28), .7), (at(32), .15)]), 4, lambda t: .1), .3, 0, .95)
    horn = seq('66:3 | 67:2 71:1 | 67:3 | 69:2 64:1 | 66:1.5 71:1.5 | 69:3 | 71:1 69:1 67:1 | 64:1.5 69:1.5', at(20), b, .7, 1.)
    m.add(play(horn, (17, 60), lambda t: loud(t) * .72), .5, -.25, .5)
    timp = [(at(19) + i * bar / 12, .12, 45, .16 + .035 * i) for i in range(12)] + [(at(20 + i), 1.6, 47 if chord(c)[1] == 11 else 43 if chord(c)[1] == 7 else 45, .5) for i, c in enumerate(A_CH) if i in (0, 3, 4, 7)]
    m.add(play(timp, (0, 47)), .5, .2, .45)
    m.add(play(seq('54:2 52:1 | 50:1.5 47:1.5 | 55:2 54:1 | 52:1 57:2', at(12), b, .7, 1.01) + seq('55:3 | 57:2 52:1 | 54:3 | 50:3', at(28), b, .7, 1.01), (17, 42), lambda t: .62), .5, .3, .45)
    m.add(whistle(seq('74:1.5 71:1.5 | 73:1 76:2 | 74:6', at(28), b, .5)), .45, .1, .6)
    return m.loop(), -19.5


def voyage():
    """Partida: 6/8 a 80, sol maior. Ostinato de violas, gaita e flauta em alternância, trompas na parte B."""
    q = 60 / 80 / 3                                                       # colcheia
    bar = 6 * q
    at = lambda k: k * bar
    m = Mix(at(32), 2.2, 6500)
    A = ['G', 'D/F#', 'Em', 'C', 'G/B', 'C', 'Am7', 'Dsus']
    B = ['C', 'D', 'Em', 'Em7', 'C', 'G/B', 'Am', 'D']
    names = A + A + B + A
    a = '74:3 79:3 | 78:1 76:1 74:1 69:3 | 71:3 76:3 | 74:1 72:1 71:1 67:3 | 74:3 79:1 81:1 83:1 | 84:3 83:1 81:1 79:1 | 81:3 76:3 | 78:3 74:3'
    bm = '76:3 79:3 | 78:3 81:3 | 83:6 | 79:3 78:1 76:1 74:1 | 76:3 79:1 81:1 83:1 | 86:3 83:3 | 84:1 83:1 81:1 76:3 | 78:6'
    dyn = curve([(0, .34), (at(8), .5), (at(15.5), .62), (at(16.5), .8), (at(23.5), .84), (at(24), .92), (at(31), .8), (at(32), .4)])
    strings(m, names, 0, bar, lambda t: dyn(t) * .82, .9, wet=.32)
    ost = []
    for i, nm in enumerate(names):
        pcs = chord(nm)[0]
        lad = [p for p in range(55, 80) if p % 12 in pcs]
        for j, k in enumerate((0, 2, 1, 3, 2, 1)):
            ost.append((at(i) + j * q, q * .8, lad[k], (.62 if j % 3 == 0 else .44) * (.8 + .35 * dyn(at(i)))))
    m.add(play(ost, (30, 48)), .62, .2, .28)
    m.add(play(up(ost[len(ost) // 2:], 12), (20, 45)), .4, -.35, .3)
    low = [(at(i) + j * 3 * q, 2.6 * q, 36 + (chord(nm)[1] - 0) % 12 - (12 if chord(nm)[1] > 9 else 0) + 12, .55) for i, nm in enumerate(names) for j in range(2)]
    m.add(play(low, (40, 45)), .55, .3, .25)
    m.add(pipes(seq(a, 0, q, .7), drone=[(43, .035), (50, .03), (55, .022)]), .72, -.12, .42)
    m.add(whistle(seq(a, at(8), q, .75)), .62, .14, .42)
    m.add(pipes(seq('67:6 | 66:6 | 67:6 | 64:6 | 67:6 | 67:6 | 69:6 | 69:3 66:3', at(8), q, .5)), .35, -.2, .45)
    hb = up(seq(bm, at(16), q, .85, 1.), -12)
    m.add(play(hb, (17, 60), lambda t: .82), .85, -.2, .45)
    m.add(play(up(hb, 12), V1, lambda t: .8), .75, -.4, .4)
    mel = seq(a, at(24), q, .9, 1.)
    m.add(play(mel, V1, lambda t: .92), .85, -.4, .4)
    m.add(play(up(mel, -12), (17, 60), lambda t: .7), .5, -.2, .45)
    m.add(whistle(up(mel, 0)), .42, .15, .45)
    m.add(pipes(seq(a, at(24), q, .6)), .4, -.1, .45)
    rise = curve([(at(8), .3), (at(15.8), .55), (at(16.2), .8), (at(24), 1.), (at(31), .9), (at(32), .4)])
    m.add(choir(satb(A + B + A, at(8), bar, (74, 67, 59, 50)), rise, 5, lambda t: min(.85, rise(t))), .6, 0, .65)
    m.add(voice(seq('79:6 | 81:6 | 83:6 | 83:3 79:3 | 79:6 | 83:6 | 84:6 | 81:6', at(16), q, .7, 1.), 1., 'oo', 'ah', 2, .3), .26, .1, .75)
    drum = []
    for i in range(32):
        g = .3 if i < 8 else .42 if i < 16 else .55
        for j, v in ((0, 1), (2, .4), (3, .75), (5, .45)):
            drum.append((at(i) + j * q, .3, 41 if j in (0, 3) else 45, g * v))
    m.add(play(drum, (0, 117)), .5, .05, .3, hi=1800)
    m.add(play([(at(k), 2, 43 if k != 24 else 43, .6) for k in (16, 24)] + [(at(23) + i * bar / 12, .12, 38, .2 + .035 * i) for i in range(12)], (0, 47)), .5, .2, .45)
    m.add(play([(at(24), 4, 49, .42), (at(16), 4, 49, .3)], (128, 48)), .3, .1, .5)
    return m.loop(), -19.


def dread():
    """Tensão: 4/4 a 66, dó menor frígio. Pedal grave, batimento de tímpano, ostinato de violoncelo e aglomerados."""
    b = 60 / 66
    bar = 4 * b
    at = lambda k: k * bar
    m = Mix(at(16), 3.6, 3600)
    dyn = curve([(0, .35), (at(3), .55), (at(4), .4), (at(7.7), .8), (at(8.2), .5), (at(11.8), .9), (at(12.3), .7), (at(14.8), 1.), (at(15.3), .5), (at(16), .35)])
    m.add(play([(at(i * 4), bar * 4.05, p, .7) for i in range(4) for p in (24, 36)], (51, 44), dyn), 1.0, .2, .35, hi=1600)
    m.add(play([(at(i * 4), bar * 4.05, p, .6) for i in range(4) for p in (36, 43)], VC, lambda t: dyn(t) * .8), .6, .3, .4)
    cell = [48, 48, 49, 48, 51, 48, 49, 47]
    ost = []
    for i in range(3, 15):
        for j, p in enumerate(cell):
            g = .3 + .045 * (i - 3)
            ost.append((at(i) + j * b / 2, b * .4, p + (0 if i < 12 else (0, 0, 1, 1)[i % 4]), g * (1.25 if j % 4 == 0 else .85)))
    m.add(play(ost, (40, 48)), .85, .32, .3)
    m.add(play(up(ost[32:], -12), (50, 48)), .7, .3, .3)
    heart = [(at(i) + t, .9, 36, v * (.5 + .7 * dyn(at(i)))) for i in range(16) for t, v in ((0, .55), (.42, .36))]
    m.add(play(heart, (0, 47)), .6, 0, .4, hi=700)
    hi = curve([(0, 0), (at(4), 0), (at(7.6), .62), (at(8), 0), (at(9), .1), (at(11.7), .75), (at(12), .1), (at(14.9), .95), (at(15.2), 0), (at(16), 0)])
    for p, pan in ((79, -.5), (80, -.2), (83, .2), (84, .45)):
        m.add(play([(at(4), bar * 11.4, p, .6)], (21, 44), hi), .36, pan, .55)
    blocks = [(4, (48, 51, 55)), (6, (49, 53, 56)), (8, (48, 51, 55)), (10, (47, 51, 54)), (12, (49, 53, 56)), (14, (48, 51, 56))]
    swell = curve([p for i, _ in blocks for p in ((at(i), .1), (at(i + 1.6), .62 + .025 * i), (at(i + 1.98), .1))])
    cluster = {n: [(at(i), bar * 2, ns[k] + o, .6) for i, ns in blocks] for n, k, o in (('S', 2, 12), ('A', 1, 12), ('T', 2, 0), ('B', 0, 0))}
    m.add(choir(cluster, swell, 5, lambda t: min(1, swell(t) * 1.3), .3), .62, 0, .75)
    m.add(choir({'T': [(at(i * 4), bar * 4.02, 55, .6) for i in range(4)], 'B': [(at(i * 4), bar * 4.02, 48, .6) for i in range(4)]}, lambda t: .35 + .3 * dyn(t), 4, lambda t: 0), .4, 0, .7)
    for k in range(3):
        vs = [(at(i), bar * 2, ns[k], .6) for i, ns in blocks]
        m.add(play(up(vs, -12), (17, 57), lambda t: swell(t) * .62), .34, (-.2, .1, .3)[k], .5, hi=1500)
    m.add(play([(at(k), 5, 36, .75) for k in (8, 12, 15)], (8, 116)), .6, 0, .5)
    rise = seq('60:4 | 61:4 | 63:2 61:2 | 60:4', at(8), b, .6, 1.02)
    m.add(voice(rise, .8, 'oo', 'ah', 2, .4), .3, -.1, .8)
    return m.loop(), -20.


def elegy():
    """Elegia: 3/4 a 50, o tema devagar. Voz só, depois violoncelo com harpa, e o piano fecha nota a nota."""
    b = 60 / 50
    bar = 3 * b
    at = lambda k: k * bar
    m = Mix(at(17), 3.8, 4200)
    names = ['Bm', 'G', 'Em', 'F#sus', 'Bm', 'F#m', 'G', 'A', 'D/F#', 'G', 'Em7', 'A', 'Bm', 'G', 'Em', 'Bmadd9', 'Bm']
    dyn = curve([(0, .18), (at(4), .34), (at(8), .4), (at(12.5), .6), (at(14.5), .4), (at(17), .18)])
    strings(m, names, 0, bar, dyn, .85, wet=.55)
    m.add(voice(seq('78:2 76:1 | 74:1.5 71:1.5 | 79:2 78:.5 76:.5 | 73:3 | 78:1 83:2 | 81:1.5 78:1.5 | 79:1 78:1 74:1 | 76:3', at(0), b, .75, 1.), 1., 'oo', 'ah', 1), .72, -.05, .75)
    cello = up(seq('81:2 83:.5 81:.5 | 79:1.5 74:1.5 | 83:2 79:1 | 81:1.5 76:1.5 | 86:2 85:1 | 83:1.5 79:1.5 | 78:1 76:1 71:1 | 74:3', at(8), b, .8, 1.02), -24)
    cd = curve([(at(8), .55), (at(12), .85), (at(13.5), .8), (at(16), .35)])
    m.add(play(cello, (17, 42), cd), 1.0, .18, .5)
    m.add(play(arps(names[8:15], at(8), bar, 47, .34, 6, (0, 1, 2, 4, 3, 2)), (0, 46)), .5, -.4, .55)
    veil = curve([(0, .35), (at(4), .6), (at(7.5), .5), (at(8), .7), (at(12.5), 1.), (at(14.5), .7), (at(17), .3)])
    m.add(choir(satb(names, 0, bar, (74, 66, 59, 47)), veil, 6, lambda t: .3 * veil(t), .14), .62, 0, .9)
    m.add(play(seq('-:1 66:1 71:1 | -:1.5 73:1.5', at(15), b, .32), (8, 0)), .6, -.1, .6)
    m.add(play([(at(i), 5, 35, .3) for i in (0, 8)], (0, 47)), .4, 0, .5, hi=500)
    return m.loop(), -21.


def salon(m, parts, wet=.2):
    """Naipe da orquestra de bordo: violinos, violoncelo, contrabaixo e piano de armário, de perto e ao ar livre."""
    for notes, preset, dyn, g, pan in parts:
        m.add(play(notes, preset, dyn, human=.014), g, pan, wet)


def hymn():
    """Bethany em 6/4, sol maior, a quatro vozes. Primeira estrofe só cordas; a segunda metade ganha a oitava de violino."""
    b = 60 / 88
    A1 = [('71:3', 'G'), ('69:2', 'D/F#'), ('67:1', 'Em'), ('67:2', 'C'), ('64:1', 'C'), ('64:3', 'C')]
    end1 = [('62:3', 'G'), ('67:2', 'G/B'), ('71:1', 'G'), ('69:4', 'D'), ('-:2', 'D7')]
    end2 = [('62:2', 'G/D'), ('67:1', 'G/D'), ('66:2', 'D7'), ('69:1', 'D7'), ('67:5', 'G'), ('-:1', 'G')]
    C1 = [('74:3', 'G'), ('76:2', 'C'), ('74:1', 'G'), ('74:2', 'G/B'), ('71:1', 'G')]
    P = A1 + end1 + A1 + end2 + C1 + [('74:3', 'G')] + C1 + [('69:3', 'D7')] + A1 + end2
    mel, chords, t = [], [], .02
    for tok, c in P:
        p, d = tok.split(':')
        d = float(d) * b * (1.25 if tok in ('67:5', '-:1') else 1)
        if p != '-':
            mel.append((t, d * .99, int(p), .75))
        chords.append((t, d, c))
        t += d
    L = t + .4
    m = Mix(L, 1.5, 4200)
    V = voicing([c for _, _, c in chords], [62, 57])
    joined = [[], []]
    for (t0, d, c), v in zip(chords, V):
        for k in (0, 1):
            j = joined[k]
            if j and j[-1][2] == v[k] and j[-1][1] < 2.2:
                j[-1] = (j[-1][0], t0 + d - j[-1][0], v[k], .55)
            else:
                j.append((t0, d * 1.0, v[k], .55))
    low = []
    for t0, d, c in chords:
        p = 43 + (chord(c)[1] - 43) % 12
        p = p - 12 if p > 50 else p
        if low and low[-1][2] == p and low[-1][1] < 2.4:
            low[-1] = (low[-1][0], t0 + d - low[-1][0], p, .6)
        else:
            low.append((t0, d, p, .6))
    breath = lambda t: .62 + .16 * np.sin(2 * np.pi * t / (24 * b) - 1.2) + (.1 if t > L / 2 else 0)
    half = [n for n in mel if n[0] > L * .5]
    # na segunda metade, quem ficou no convés canta junto, sem palavras
    sung = {'S': half, 'A': [n for n in joined[0] if n[0] > L * .5], 'T': [n for n in joined[1] if n[0] > L * .5], 'B': [n for n in low if n[0] > L * .5]}
    m.add(choir(sung, curve([(0, 0), (L * .5, .5), (L * .8, 1.), (L, .7)]), 6, lambda t: .35, .16), .6, 0, .6)
    salon(m, [(mel, (17, 40), breath, .9, -.25), ([(t0 + .015, d, p, v) for t0, d, p, v in mel], (17, 110), lambda t: breath(t) * .7, .32, -.4), (up(half, 12), (17, 40), lambda t: breath(t) * .6, .4, -.1),
              (joined[0], (17, 41), lambda t: breath(t) * .7, .6, .05), (joined[1], (17, 42), lambda t: breath(t) * .72, .62, .25), (low, (17, 42), lambda t: breath(t) * .8, .6, .35), (up(low, -12), (17, 43), lambda t: breath(t) * .7, .5, .4)])
    return m.loop(), -20.


def waltz():
    """Danúbio Azul, primeira valsa em ré: melodia no violino, resposta em cordas dobradas, baixo no 1 e piano no 2 e 3."""
    q = 60 / 172
    bar = 3 * q
    tune = '62:1 66:1 69:1|69:2 R81:1|R81:2 R78:1|R78:2 62:1|62:1 66:1 69:1|69:2 R81:1|R81:2 R79:1|R79:2 61:1|61:1 64:1 71:1|71:2 R83:1|R83:2 R79:1|R79:2 61:1|61:1 64:1 71:1|71:2 R83:1|R83:2 R78:1|R78:2 62:1|' \
           '62:1 66:1 69:1|74:2 R86:1|R86:2 R81:1|R81:2 62:1|62:1 66:1 69:1|74:2 R86:1|R86:2 R83:1|R83:2 64:1|64:1 67:1 71:1|71:2 68:.5 69:.5|78:3|74:2 66:1|66:2 64:1|71:2 69:1|62:2 62:1|62:2 62:1'
    harm = ['D'] * 6 + ['A7'] * 8 + ['D'] * 8 + ['G'] * 2 + ['Em'] * 2 + ['D'] * 2 + ['A7'] * 2 + ['D'] * 2
    m = Mix(bar * 64, 1.7, 5200)
    lead, ans, bs, pah, cel = [], [], [], [], []
    for rep in (0, 1):
        # a segunda volta respira: leve rubato na entrada de cada frase
        for i, bt in enumerate(tune.split('|')):
            k = rep * 32 + i
            t = k * bar + (.03 if i % 8 == 0 else 0)
            for tok in bt.split():
                r = tok[0] == 'R'
                p, d = tok.lstrip('R').split(':')
                d = float(d) * q
                if r:
                    ans += [(t, .16 if d < 1.5 * q else .2, int(p) + dp, .55) for dp in (0, (-3 if int(p) % 12 in (9, 2, 6) else -4))]
                else:
                    lead.append((t, d * .96, int(p) + 12 * 0, .78 if d > q else .66))
                t += d
            pcs, root = chord(harm[i])
            lo = 38 + (root - 38) % 12
            alt = lo + 7 if i % 2 else lo
            bs.append((k * bar, q * .85, alt - (12 if alt > 45 else 0), .7))
            tri = sorted(p for p in range(56, 68) if p % 12 in pcs)[:3]
            # segundo tempo ligeiramente adiantado, à vienense
            for j, off in ((1, -.028), (2, .0)):
                pah += [(k * bar + j * q + off, q * .42, p, .42 if j == 1 else .36) for p in tri]
            cel.append((k * bar, bar * .98, 50 + (pcs[1 + i % 2] - 50) % 12, .5))
    second = [n for n in lead if n[0] >= bar * 32]
    salon(m, [(lead, (17, 40), lambda t: .8, .95, -.25), (lead, (17, 42), lambda t: .55, .42, .2), (up(second, 12), (17, 73), lambda t: .6, .34, .1), (ans, (20, 48), None, .55, -.4), (up(ans, 12)[::2], (17, 73), lambda t: .5, .16, .15),
              (bs, (40, 45), None, .6, .35), (up(bs, -0), (17, 43), lambda t: .6, .5, .35), (pah, (0, 0), None, .5, .1), (pah, (30, 48), None, .3, .2), (cel, (17, 42), lambda t: .42, .34, .3)], .26)
    return m.loop(), -20.


def dusk():
    """Entardecer: 4/4 a 66, fá maior. Piano, flauta e soprano; o coro abre como o céu na segunda metade."""
    b = 60 / 66
    bar = 4 * b
    at = lambda k: k * bar
    m = Mix(at(20), 4., 5600)
    H1 = ['F', 'C/E', 'Bb', 'F/A', 'Dm', 'Bb', 'F/C', 'Csus']
    H2 = ['Bb', 'C', 'Am', 'Dm', 'Gm', 'Bb', 'Csus', 'F']
    names = ['F', 'Bb'] + H1 + H2 + ['Bb', 'F']
    m1 = '72:1.5 69:.5 77:2 | 76:1 74:1 72:2 | 70:1.5 72:.5 74:1 77:1 | 72:4 | 74:1.5 77:.5 81:2 | 79:1 77:1 74:2 | 77:1 76:.5 74:.5 69:2 | 67:3 -:1'
    m2 = '81:2 82:1 81:1 | 79:3 76:1 | 76:1.5 77:.5 79:1 76:1 | 77:4 | 82:1.5 81:.5 79:1 77:1 | 74:2 77:2 | 79:2 77:1 76:1 | 77:4'
    dyn = curve([(0, .2), (at(2), .26), (at(9), .45), (at(10), .6), (at(14), .88), (at(16), .8), (at(18), .45), (at(20), .2)])
    strings(m, names, 0, bar, dyn, .8, wet=.5)
    m.add(play(arps(names, 0, bar, 41, .4, 8, (0, 2, 3, 4, 5, 4, 3, 2)), (8, 0), human=.014), .66, -.1, .4)
    m.add(play(arps(names[10:18], at(10), bar, 53, .36, 8, (0, 1, 2, 3, 4, 3, 2, 1)), (0, 46)), .36, .45, .5)
    m.add(whistle(seq(m1, at(2), b, .66)), .56, .1, .6)
    m.add(voice(seq(m2, at(10), b, .8, 1.), takes=2), .56, -.05, .7)
    sky = curve([(at(4), 0), (at(6), .4), (at(10), .7), (at(14), 1.), (at(17), .8), (at(20), .2)])
    m.add(choir(satb(names[4:], at(4), bar, (77, 69, 60, 48)), sky, 6, lambda t: .75 * sky(t) ** 2, .15), .66, 0, .85)
    m.add(play(seq('65:2 67:1 69:1 | 67:4 | 64:2 67:2 | 69:4 | 70:2 67:2 | 65:4 | 67:2 64:2 | 65:4', at(10), b, .7, 1.), (17, 60), lambda t: dyn(t) * .8), .42, -.25, .55)
    m.add(whistle(seq('-:2 77:1 74:1 | 72:4', at(18), b, .45)), .34, .15, .7)
    return m.loop(), -20.


def impact():
    """Impacto: 4/4 a 138, ré menor. Ostinato de cordas graves, tambores, metais e coro em blocos."""
    b = 60 / 138
    bar = 4 * b
    at = lambda k: k * bar
    m = Mix(at(28), 2.4, 6000)
    names = ['Dm', 'Dm', 'Bb', 'Bb', 'Gm', 'Gm', 'A', 'A'] * 3 + ['Dm', 'Bb', 'Gm', 'A']
    dyn = curve([(0, .6), (at(8), .78), (at(16), .95), (at(24), 1.), (at(27.6), .9), (at(28), .6)])
    ost, up_ = [], []
    for i, nm in enumerate(names):
        r = 38 + (chord(nm)[1] - 38) % 12
        r = r - 12 if r > 46 else r
        pcs = sorted((p for p in range(r + 1, r + 14) if p % 12 in chord(nm)[0]))
        for j, k in enumerate((0, 0, 7, 0, 1, 0, 0, 7, 0, 0, 1, 0, 2, 0, 1, 0)):
            p = r if k == 0 else r + 12 if k == 7 else pcs[min(k, len(pcs) - 1)]
            ost.append((at(i) + j * b / 4, b * .22, p, (.8 if j % 4 == 0 else .55) * dyn(at(i))))
            if i >= 8:
                up_.append((at(i) + j * b / 4, b * .22, p + 24, (.7 if j % 4 == 0 else .46) * dyn(at(i))))
    m.add(play(ost, (40, 48)), .8, .25, .2)
    m.add(play(ost, (50, 48)), .5, .3, .2)
    m.add(play(up_, (30, 48)), .62, -.25, .25)
    m.add(play([(at(i) + t * b, 1.4, 38, v * dyn(at(i))) for i in range(28) for t, v in ((0, .95), (1.5, .6), (2.5, .75), (3.5, .5))], (0, 116)), .82, 0, .35)
    m.add(play([(at(i) + t * b, .5, 48, v) for i in range(8, 28) for t, v in ((.5, .4), (1, .55), (2, .45), (3, .6), (3.25, .4))], (0, 117)), .4, .2, .3)
    stab = curve([(0, .75), (at(16), .85), (at(28), .95)])
    for k, c in enumerate((50, 57, 62)):
        vs = held(names[8:], at(8), bar, [c], .85)[0]
        m.add(play([(t, min(d, bar * .7), p, v) for t, d, p, v in vs], (17, 57 if k < 2 else 60), stab), .5, (-.2, .15, -.3)[k], .4)
    m.add(play(seq('74:3 72:1 | 70:4 | 74:3 77:1 | 74:4 | 79:3 77:1 | 74:4 | 73:2 76:2 | 81:4', at(16), b, .9, 1.), V1, dyn), .6, -.4, .35)
    hit = {'S': seq('74:6 72:2 | 70:8 | 74:6 77:2 | 76:4 73:4'.replace('|', ''), at(16), b, .8, 1.), 'A': held(names[16:24], at(16), bar, [65])[0], 'T': held(names[8:24], at(8), bar, [57])[0], 'B': held(names[8:24], at(8), bar, [46])[0]}
    m.add(choir(hit, curve([(at(8), .6), (at(16), .85), (at(23.5), 1.), (at(24.2), .2)]), 6, lambda t: 1., .3), .78, 0, .55)
    m.add(play([(at(k), 3, 49, .7) for k in (8, 16, 24)], (128, 48)), .3, .1, .4)
    m.add(play([(at(23) + i * bar / 16, .1, 38, .25 + .04 * i) for i in range(16)] + [(at(27) + i * bar / 16, .1, 38, .2 + .03 * i) for i in range(16)], (0, 47)), .5, .2, .4)
    return m.loop(), -18.5


def depths():
    """Profundezas: 4/4 a 50, ré menor sobre pedal. Coro a capela, soprano sozinha e a gaita ao longe."""
    b = 60 / 50
    bar = 4 * b
    at = lambda k: k * bar
    m = Mix(at(13), 5.2, 4200)
    names = ['Dm', 'Bb/D', 'Gm/D', 'Dm', 'Bb', 'F/A', 'C', 'Asus', 'Dm', 'Bb', 'C', 'Dm', 'Dm']
    veil = curve([(0, .4), (at(3), .7), (at(4), .6), (at(6.5), 1.), (at(8), .7), (at(11), .85), (at(13), .4)])
    m.add(play([(at(i) - (0 if not i else .05), bar * 1.05, 26, .6) for i in range(13)] + [(at(i), bar * 1.05, 38, .5) for i in range(13)], (51, 44), lambda t: .4 + .2 * veil(t)), .6, .1, .5, hi=900)
    m.add(choir(satb(names, 0, bar, (74, 65, 57, 45)), veil, 7, lambda t: .3 * veil(t), .12), .95, 0, .95)
    m.add(choir({'S': [(at(i), bar * 2.02, p, .5) for i, p in ((0, 81), (2, 82), (4, 81), (6, 79), (8, 81), (10, 79))]}, lambda t: veil(t) * .7, 5, lambda t: 0, .08), .3, .1, 1.)
    m.add(voice(seq('-:16 | 74:3 77:1 | 76:2 72:2 | 74:1 72:1 67:2 | 69:4', 0, b, .75, 1.), 1., 'oo', 'ah', 1), .6, -.05, .85)
    m.add(pipes(seq('62:1.5 65:.5 67:1 69:1 | 70:2 69:1 67:1 | 64:1.5 65:.5 67:2 | 62:4', at(8), b, .55)), .3, .25, .85, hi=3200)
    m.add(play([(at(i), 6, 30, .3) for i in (0, 4, 8)], (0, 116)), .34, 0, .8, hi=300)
    return m.loop(), -21.5


def ceili():
    """Festa na terceira classe: polca e reel com rabeca, gaita, flauta, sanfona, bodhrán, palmas e pés no assoalho."""
    u = 60 / 126 / 2                                                      # colcheia da polca
    polka_a = "ddB/c/d/B/|AFAF|ddB/c/d/B/|AFED|ddB/c/d/B/|AFAd/e/|fdec|d2d2|"
    polka_b = "fdde/f/|gfed|cAAB/c/|dBAF|fdde/f/|gfed|cABc|d2d2|"
    reel_a = "E2BEdEBE|E2BEAFDF|E2BEdEBE|BABcdAFD|E2BEdEBE|E2BEAFDF|E2BEdEBE|BABcdAFD|"
    reel_b = "d2fdc2ec|defgafge|d2fdc2ec|BABcdAFA|d2fdc2ec|defgafge|afgefdec|BABcdAFD|"
    p1, t = abc((polka_a * 2 + polka_b * 2) , u, 'FC')
    p2, t2 = abc(polka_a * 2 + polka_b * 2, u, 'FC', t)
    r = 60 / 112 / 4                                                      # semicolcheia do reel, na mesma batida de dança
    r1, t3 = abc(reel_a + reel_b, r, 'FC', t2)
    r2, end = abc(reel_a + reel_b, r, 'FC', t3)
    m = Mix(end, 1.1, 5200)
    fid = lambda t: .82
    m.add(play(p1 + p2 + r1 + r2, (17, 110), fid, human=.01), .9, -.3, .22)
    m.add(whistle(up(p2, 12) + up(r2, 12)), .5, .25, .25)
    m.add(play(p2 + r1 + r2, (18, 21), lambda t: .7, human=.012), .5, .35, .22)
    m.add(pipes(r2, drone=[(38, .03), (50, .025)]), .34, .05, .25)
    dan, bas, bod, feet, clap = [], [], [], [], []
    HP = ['D', 'D', 'D', 'A', 'D', 'D', 'A', 'D'] * 2 + ['D', 'G', 'A', 'D', 'D', 'G', 'A', 'D'] * 2
    HR = ['Em', 'D', 'Em', 'D'] * 2 + ['D', 'D', 'D', 'A'] * 2
    k = 0.
    for names, step in ((HP * 2, u * 2), (HR * 2, r * 4)):
        for i, nm in enumerate(names):
            pcs, root = chord(nm)
            lo = 38 + (root - 38) % 12
            for h in range(2):
                bt = k + h * step
                bas.append((bt, step * .8, lo if h == 0 else lo + (7 if lo < 43 else -5), .7))
                dan += [(bt + step / 2 + .006 * j, step * .35, p, .5) for j, p in enumerate(sorted(p for p in range(55, 68) if p % 12 in pcs))]
                feet.append((bt, .3, 36, .8 if h == 0 else .55))
                clap.append((bt + step / 2, .2, 39, .5))
                bod += [(bt + step * q / 4, .2, 45 if q else 41, (.8, .3, .55, .36)[q]) for q in range(4)]
            k += 2 * step
    m.add(play(dan, (0, 25), human=.008), .42, .3, .2)
    m.add(play(dan[::2], (0, 105), human=.01), .24, -.15, .2)
    m.add(play(bas, (0, 32)), .5, .1, .15)
    m.add(play(bod, (0, 117), human=.006), .62, .1, .2, hi=2400)
    m.add(play(feet, (128, 0), human=.012), .5, -.05, .3, hi=700)
    m.add(play([c for c in clap if c[0] > p2[0][0]], (128, 0), human=.016), .26, 0, .4)
    return m.loop(), -18.5


def galop():
    """Orfeu no Inferno, galope: a orquestra de bordo tocando alegre para acalmar a fila dos botes."""
    q = 60 / 132 / 2                                                      # colcheia
    A1 = '62:4 | 64:1 67:1 66:1 64:1 | 69:2 69:2 | 69:1 71:1 66:1 67:1 | 64:2 64:2 | 64:1 67:1 66:1 64:1 | 62:1 74:1 73:1 71:1 | 69:1 67:1 66:1 64:1'
    A2 = '62:4 | 64:1 67:1 66:1 64:1 | 69:2 69:2 | 69:1 71:1 66:1 67:1 | 64:2 64:2 | 64:1 67:1 66:1 64:1 | 62:1 69:1 64:1 66:1 | 62:2 -:2'
    B = '67:4 | 69:1 72:1 71:1 69:1 | 74:2 74:2 | 74:1 76:1 71:1 72:1 | 69:2 69:2 | 69:1 72:1 71:1 69:1 | 67:1 71:1 69:1 67:1 | 66:1 64:1 61:1 64:1'
    HA = ['D', 'A7', 'D', 'D', 'A7', 'A7', 'D', 'A7']
    HB = ['G', 'D7', 'G', 'G', 'D7', 'D7', 'G', 'A7']
    form = [(A1, HA), (A2, HA[:7] + ['D']), (B, HB), (A2, HA[:7] + ['D'])] * 2
    bar = 4 * q
    m = Mix(bar * 8 * len(form), 1.4, 4800)
    lead, bs, pah, cel = [], [], [], []
    for n, (tune, harm) in enumerate(form):
        lead += seq(tune, n * 8 * bar, q, .74, .82)
        for i, nm in enumerate(harm):
            t = (n * 8 + i) * bar
            pcs, root = chord(nm)
            lo = 38 + (root - 38) % 12
            tri = sorted(p for p in range(57, 69) if p % 12 in pcs)[:3]
            for h in range(2):
                bs.append((t + h * 2 * q, q * .8, lo if h == 0 else lo + (7 if lo < 43 else -5), .66))
                pah += [(t + (h * 2 + 1) * q, q * .5, p, .42) for p in tri]
            cel.append((t, bar * .95, 50 + (pcs[1] - 50) % 12, .5))
    back = [x for x in lead if x[0] >= bar * 32]
    salon(m, [(lead, (17, 40), lambda t: .8, .95, -.25), (up(back, 12), (17, 40), lambda t: .55, .4, -.1), (up(lead, -12), (17, 42), lambda t: .5, .34, .2),
              (bs, (40, 45), None, .62, .35), (pah, (0, 0), None, .55, .1), (pah, (30, 48), None, .3, .2), (cel, (17, 42), lambda t: .45, .34, .3)], .24)
    return m.loop(), -20.


PIECES = {'dusk': (dusk, 72, 44100, False), 'impact': (impact, 72, 44100, False), 'depths': (depths, 64, 44100, False), 'ceili': (ceili, 64, 32000, True), 'galop': (galop, 56, 32000, True),
          'theme': (theme, 72, 44100, False), 'voyage': (voyage, 72, 44100, False), 'dread': (dread, 64, 44100, False), 'elegy': (elegy, 64, 44100, False), 'hymn': (hymn, 56, 32000, True), 'waltz': (waltz, 56, 32000, True)}

if __name__ == '__main__':
    out = sys.argv[1]
    for name in sys.argv[2:] or PIECES:
        fn, kbps, rate, mono = PIECES[name]
        x, rms = fn()
        save(out, name, master(x, rms), kbps, rate, mono)
