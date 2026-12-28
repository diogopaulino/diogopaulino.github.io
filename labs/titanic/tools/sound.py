"""Ruídos do lab: grava em assets/audio/ os laços de ambiente e os efeitos.
uso: python sound.py <pasta_saida> <pasta_gravacoes> <pasta_speech_commands> [som ...]

Gravações usadas como matéria-prima (créditos em fontes.md): ondas, sino de navio, apito a vapor, festa ao ar livre e
milhares de palavras soltas do Speech Commands, que viram vozerio e gritos ao longe com o vocoder WORLD.
O resto é modelagem física simples: chapas como bancos de modos ressonantes, atrito por adere-escorrega,
bolhas de Minnaert e explosões por onda N com cauda grave.
"""
import glob
import os
import subprocess
import sys
import tempfile
import numpy as np
import soundfile as sf
from scipy.ndimage import maximum_filter1d, uniform_filter1d
from scipy.signal import butter, fftconvolve, iirnotch, lfilter, resample_poly, sosfilt, sosfiltfilt

SR = 32000
PAD = .25
rng = np.random.RandomState(415)
RAW = SPEECH = ''


# ---------------------------------------------------------------- blocos
def T(d):
    return np.arange(int(d * SR)) / SR


def white(d):
    return rng.normal(size=int(d * SR))


def lp(x, f, o=2):
    return sosfilt(butter(o, min(f, SR * .49), 'lowpass', fs=SR, output='sos'), x, axis=0)


def hp(x, f, o=2):
    return sosfilt(butter(o, f, 'highpass', fs=SR, output='sos'), x, axis=0)


def bp(x, a, b, o=2):
    return sosfilt(butter(o, [a, min(b, SR * .49)], 'bandpass', fs=SR, output='sos'), x, axis=0)


def unit(x):
    return x / max(1e-9, np.sqrt((x ** 2).mean()))


def brown(d):
    return unit(hp(np.cumsum(white(d + .5)), 18)[int(.5 * SR):])


def slow(d, f, lo=0., hi=1.):
    """Variação aleatória suave entre lo e hi, com cerca de f mudanças por segundo."""
    n = int(d * SR)
    k = max(4, int(d * f) + 3)
    y = np.interp(np.linspace(0, k - 1, n), np.arange(k), rng.rand(k))
    w = max(3, int(SR / f / 2))
    return lo + (hi - lo) * uniform_filter1d(y, w)


def env(d, pts):
    x, y = zip(*pts)
    return np.interp(T(d), x, y)


def put(out, x, t, g=1., pan=0.):
    i = int(t * SR)
    if i >= len(out):
        return
    x = x[:len(out) - i]
    if out.ndim == 1:
        out[i:i + len(x)] += x * g
    else:
        if x.ndim == 1:
            x = x[:, None]
        out[i:i + len(x)] += x * g * np.array([np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)]) * 1.414


def modal(x, modes):
    """Banco de ressonadores: modes = [(Hz, T60 s, ganho)]."""
    y = np.zeros(len(x))
    for f, t60, g in modes:
        if f > SR * .47:
            continue
        r = np.exp(-6.91 / (t60 * SR))
        w = 2 * np.pi * f / SR
        y += lfilter([g * (1 - r) * 2], [1, -2 * r * np.cos(w), r * r], x)
    return y


def plate(lo, hi, n, t60, tilt=.6, seed=None):
    """Modos de uma chapa fina: densidade constante em frequência, agudos morrem antes."""
    r = np.random.RandomState(seed if seed is not None else rng.randint(1 << 30))
    f = np.sort(lo * (hi / lo) ** r.rand(n))
    return [(q, t60 * (lo / q) ** .45 * (.6 + .8 * r.rand()), (lo / q) ** tilt * (.4 + r.rand())) for q in f]


def stick(rate, jitter=.25, rough=.3):
    """Atrito adere-escorrega: pulsos na cadência `rate` (Hz por amostra), irregulares, com chiado do deslize."""
    ph = np.cumsum(rate * (1 + jitter * (slow(len(rate) / SR, 9, -1, 1)))) / SR
    k = np.diff(np.floor(ph), prepend=0) > 0
    x = np.zeros(len(rate))
    x[k] = rng.lognormal(0, .5, k.sum())
    return x + rough * np.abs(lfilter([1], [1, -.995], x * .12)) * rng.normal(size=len(x)) * .5


def bubbles(d, n, lo, hi, tmin=.003, tmax=.03, when=None):
    """Bolhas: seno que sobe um pouco e morre rápido (Minnaert)."""
    out = np.zeros(int(d * SR))
    for i in range(n):
        f = lo * (hi / lo) ** rng.rand()
        dur = np.clip(9 / f, tmin, tmax) * (1 + rng.rand())
        t = T(dur * 5)
        b = np.sin(2 * np.pi * f * t * (1 + t * rng.uniform(.2, 1.6))) * np.exp(-t / dur) * np.clip(t / .0015, 0, 1)
        put(out, b, (when() if when else rng.rand()) * (d - .05), (lo / f) ** .35 * rng.lognormal(0, .5))
    return out


def boom(f=34, d=1.8, crack=1., bright=2600):
    t = T(d)
    n = rng.normal(size=len(t))
    y = np.sin(2 * np.pi * (f * t + f * 1.6 * .09 * (1 - np.exp(-t / .09)))) * np.exp(-t * 2.6 / d * 1.4) * 1.1
    y += lp(n, 160) * np.exp(-t * 3.2 / d) * 2.6 + lp(n, 620) * np.exp(-t * 9 / d) * 1.3
    y += lp(n, bright) * np.exp(-t / .035) * crack
    return y * np.clip(t / .002, 0, 1)


def space(x, rt=1.6, wet=.3, dark=3200, pre=.02, echoes=()):
    """Eco e reverberação do lugar: ao ar livre quase não há cauda, só repetições surdas."""
    if x.ndim == 1:
        x = np.stack([x, x], 1)
    n = int(rt * SR * 1.1)
    t = np.arange(n) / SR
    ir = np.stack([lp(rng.normal(size=n), dark) * .8 + lp(rng.normal(size=n), dark / 4) for _ in range(2)], 1) * np.exp(-6.91 * t / rt)[:, None] * np.clip(t / .02, 0, 1)[:, None]
    ir /= np.sqrt((ir ** 2).sum(0)).mean()
    y = np.vstack([x, np.zeros((n + int(pre * SR), 2))])
    w = fftconvolve(x, ir, axes=0)
    y[int(pre * SR):int(pre * SR) + len(w)] += w[:len(y) - int(pre * SR)] * wet
    for a, g, f in echoes:
        e = lp(x, f) * g
        i = int(a * SR)
        k = min(len(e), len(y) - i)
        y[i:i + k] += e[:k]
    return y


def loopify(x, L, xf=1.5):
    """Corta em L segundos com fusão de igual potência entre o fim e o começo."""
    n, k = int(L * SR), int(xf * SR)
    y = x[:n].copy()
    a = np.sin(np.linspace(0, np.pi / 2, k))
    a = a[:, None] if x.ndim == 2 else a
    y[:k] = x[:k] * a + x[n:n + k] * np.sqrt(1 - a * a)
    return y


def read(name):
    p = os.path.join(RAW, name)
    if not os.path.exists(p):
        return None
    with tempfile.TemporaryDirectory() as d:
        subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', p, '-ar', str(SR), '-ac', '2', d + '/a.wav'], check=True)
        return sf.read(d + '/a.wav', always_2d=True)[0]


# ---------------------------------------------------------------- vozes
_words = {}


def words(w):
    if w not in _words:
        _words[w] = sorted(glob.glob(f'{SPEECH}/{w}/*.wav'))
    return _words[w]


def utter(w, f0=1., stretch=1., rise=0., breath=0., pick=None, high=None, bright=1.):
    """Uma palavra de alguém, com altura, duração e esforço alterados. high = Hz alvo do topo do grito."""
    import pyworld as pw
    fs = 16000
    for _ in range(14):
        L = words(w)
        x, _sr = sf.read(L[rng.randint(len(L)) if pick is None else pick])
        x = x / (np.abs(x).max() + 1e-6)
        f, t = pw.harvest(x, fs, f0_floor=70, f0_ceil=500)
        v = f > 0
        if v.sum() < 25 or np.sqrt((x ** 2).mean()) < .02:
            pick = None
            continue
        sp = pw.cheaptrick(x, f, t, fs)
        ap = pw.d4c(x, f, t, fs)
        a, b = np.flatnonzero(v)[[0, -1]]
        a, b = max(0, a - 12), min(len(f), b + 14)
        n = b - a
        # só o miolo sonoro estica: consoantes mantêm a duração
        warp = np.interp(np.linspace(0, 1, int(n * stretch)), [0, .2 / max(1, stretch) ** .5, 1 - .15 / max(1, stretch) ** .5, 1], [0, .22, .82, 1]) * (n - 1) + a
        i = np.clip(warp.astype(int), 0, len(f) - 1)
        g = np.where(f[i] > 0, np.interp(i, np.flatnonzero(v), f[v]), 0)
        k = np.linspace(0, 1, len(i))
        med = np.median(f[v])
        if high:
            shape = np.interp(k, [0, .25, .7, 1], [.72, 1., .96, .62]) * (1 + .02 * np.sin(k * len(k) * .005 * 2 * np.pi * 6.2) + .012 * np.interp(k, np.linspace(0, 1, 18), rng.normal(size=18)))
            g = np.where(g > 0, (g / med) ** .25 * high * shape, 0)
        else:
            g = g * f0 * (1 + rise * np.sin(np.pi * k))
        S = sp[i].copy()
        A = np.clip(ap[i] + breath, 0, 1)
        fr = np.linspace(0, fs / 2, S.shape[1])
        S *= (np.clip(fr / 900, .25, 4) ** (1.1 * bright))[None, :]              # voz gritada: menos grave, mais 1–3 kHz
        y = pw.synthesize(g.copy(order='C'), S.copy(order='C'), A.copy(order='C'), fs)
        y = resample_poly(y, SR // fs, 1)
        m = np.abs(y).max()
        if not np.isfinite(m) or m < 1e-5:
            pick = None
            continue
        e = min(len(y) // 4, int(.03 * SR))
        y[:e] *= np.linspace(0, 1, e)
        y[-e:] *= np.linspace(1, 0, e)
        return y / (np.sqrt((y ** 2).mean()) + 1e-9) * .1
    return np.zeros(100)


def crowd():
    """Vozerio de convés: trezentas falas sobrepostas em volta de quem ouve, com a gravação da festa ao fundo."""
    L = 20
    out = np.zeros((int((L + 4) * SR), 2))
    ws = ['yes', 'no', 'right', 'left', 'go', 'stop', 'up', 'down']
    for i in range(330):
        far = rng.rand() ** .6
        y = utter(ws[i % 8], rng.uniform(.9, 1.25), rng.uniform(.8, 1.3), rng.uniform(-.1, .25), .05, bright=.5)
        y = lp(y, 900 + 3600 * (1 - far))
        put(out, y, rng.rand() * (L + 2.5), (1.1 - far) ** 1.3 * rng.lognormal(0, .35), rng.uniform(-.9, .9))
    f = read('Festival_concert_people_crowd.ogg')
    out = space(out, .9, .35, 2600)
    if f is not None:
        f = hp(f, 260)[int(8 * SR):][:len(out)]
        out[:len(f)] += unit(f) * .35 * np.sqrt((out ** 2).mean())
    return loopify(hp(out, 140), L, 2), -22


def panic():
    """Multidão em pânico, ouvida de longe: chamados, choro e gritos longos, abafados pelo ar e somados até perder a palavra."""
    L = 24
    n = int((L + 4) * SR)
    near, far = np.zeros((n, 2)), np.zeros((n, 2))
    for i in range(420):
        w = ('no', 'go', 'stop', 'up', 'no', 'down')[i % 6]
        y = utter(w, rng.uniform(1.25, 1.95), rng.uniform(1.1, 2.), rng.uniform(.0, .45), .08, bright=1.)
        put(far, lp(y, rng.uniform(1300, 2600)), rng.rand() * (L + 2.5), rng.lognormal(0, .45), rng.uniform(-.8, .8))
    for i in range(64):
        w = ('no', 'go', 'up', 'no')[i % 4]
        y = utter(w, high=rng.choice([rng.uniform(300, 460), rng.uniform(430, 760)]), stretch=rng.uniform(1.9, 4.2), breath=.16)
        put(near, lp(y, rng.uniform(1500, 3000)), rng.rand() * (L + 1), .9 * rng.lognormal(0, .5), rng.uniform(-.7, .7))
    x = unit(far) * .1 + unit(near) * .052
    x = space(x, 2.2, .55, 1900, .03, [(.21, .25, 1200)])
    f = read('Festival_concert_people_crowd.ogg')
    if f is not None:
        f = bp(f, 500, 2600)[int(20 * SR):][:len(x)]
        x[:len(f)] += unit(f) * .03
    run = np.zeros(len(x))                                                       # correria: passos em tábua, muitos e distantes
    for t in np.sort(rng.rand(420)) * (L + 3):
        put(run, bp(white(.05), 90, 700) * np.exp(-T(.05) / .012), t, rng.lognormal(0, .5))
    x += (unit(run) * .016)[:, None]
    return loopify(hp(x, 150), L, 2.5), -20


def shout():
    """Quatro chamados curtos de oficiais, ao longe e contra o vento. Um a cada 2,5 s."""
    out = np.zeros((int(10 * SR), 2))
    men = {}
    import pyworld as pw
    for w in ('go', 'down', 'stop', 'up', 'no'):
        ok = []
        for k in rng.permutation(len(words(w)))[:60]:
            x, fs = sf.read(words(w)[k])
            f, _ = pw.dio(x, fs, f0_floor=70, f0_ceil=400)
            v = f[f > 0]
            if len(v) > 40 and 85 < np.median(v) < 135 and np.sqrt((x ** 2).mean()) > .05:
                ok.append(k)
        men[w] = ok
    for i, ws in enumerate((('go', 'down'), ('stop', 'no'), ('down', 'go', 'up'), ('no', 'up'))):
        t = i * 2.5 + .02
        for j, w in enumerate(ws):
            y = utter(w, 1.75 - .12 * j, 1.35 + .3 * (j == len(ws) - 1), .22, .05, pick=int(rng.choice(men[w])), bright=1.1)
            put(out, bp(y, 260, 2300), t, 1.)
            t += len(y) / SR * .78
    y = space(out, 1.1, .4, 1800, .03, [(.16, .28, 1300), (.37, .16, 900)])
    return y[:len(out)], -20


# ---------------------------------------------------------------- casco e gelo
def rivet(bright=1.):
    d = .5
    x = np.zeros(int(d * SR))
    x[:24] = np.hanning(24)
    return modal(x, plate(500, 6500, 14, .16, .3)) * 40 * bright + modal(x, plate(90, 400, 6, .22, .3)) * 30


def lump(size=.5):
    """Bloco de gelo batendo no convés de madeira e se partindo."""
    d = .6
    t = T(d)
    n = rng.normal(size=len(t))
    y = np.sin(2 * np.pi * (95 / (.5 + size)) * t) * np.exp(-t / .05) * size * 1.6 + lp(n, 420) * np.exp(-t / .03) * size * 2
    for _ in range(int(5 + 9 * size)):
        a = rng.exponential(.07)
        c = bp(rng.normal(size=int(.03 * SR)), 1800, 9000) * np.exp(-T(.03) / rng.uniform(.0015, .006))
        put(y, c, a, .8 * np.exp(-a / .16))
    return y


def scrape(d, rate, body, gate, rough=.5):
    return modal(stick(rate, .4, rough) * gate, body)


def crash():
    """Colisão: dez segundos de raspada. O casco ronca, a chapa range e o gelo despenca no poço de proa."""
    d = 10.5
    hit = env(d, [(0, 0), (.12, 1), (1.2, .85), (4, 1), (6.8, .7), (8.2, .25), (9.4, 0), (d, 0)])
    rub = hit * slow(d, 5, .35, 1.15)
    low = lp(brown(d), 74) * 1.5 + np.sin(2 * np.pi * np.cumsum(29 + 5 * slow(d, 1.5, -1, 1)) / SR) * .8
    y = unit(low * rub) * .115
    y += unit(scrape(d, 23 + 15 * slow(d, .8), plate(55, 900, 46, .5, .55), rub)) * .1
    y += unit(scrape(d, 70 + 60 * slow(d, 1.2), plate(260, 3200, 40, .24, .5), rub * slow(d, 2.2, 0, 1) ** 2, .9)) * .042
    y += unit(bp(white(d), 700, 5200) * rub * slow(d, 14, .1, 1) ** 2) * .035                # gelo moendo
    st = np.stack([y * (1 - .35 * T(d) / d), y * (.65 + .35 * T(d) / d)], 1)
    put(st, boom(31, 2.2, .5, 900), .02, .24)
    for _ in range(26):
        put(st, rivet(), .15 + rng.rand() * 7.2, .02 * rng.lognormal(0, .5), rng.uniform(-.6, .6))
    for _ in range(44):
        s = rng.rand() ** 2
        put(st, lump(.25 + s), .9 + rng.beta(1.3, 2) * 8.4, .035 * (.5 + s), rng.uniform(-.8, .5))
    return space(st, 1.7, .32, 2400)[:int(11.4 * SR)], -15


def groans():
    """Três gemidos de aço, um a cada 6 s."""
    out = np.zeros((int(18 * SR), 2))
    for i, (a, b, c) in enumerate(((38, 62, 44), (72, 41, 58), (30, 47, 33))):
        d = 4.6
        rate = env(d, [(0, a), (d * .45, b), (d, c)]) * (1 + .05 * slow(d, 6, -1, 1))
        g = np.sin(np.pi * np.clip(T(d) / d, 0, 1)) ** 1.4 * slow(d, 4, .4, 1)
        body = plate(70 + 25 * i, 1100, 26, 1.3, .8)
        # as formantes do vão sobem junto: é o que dá o uivo
        y = unit(scrape(d, rate, body, g, .15)) + .5 * unit(modal(stick(rate, .05, .05) * g, [(f * k, .5, 1 / k) for k in (1, 2, 3.02) for f in (143 + 40 * i, 211 + 31 * i)]))
        y += .5 * unit(np.sin(2 * np.pi * np.cumsum(rate) / SR) * g)
        put(out, space(lp(y, 1500), 2.9, .75, 1100)[:int(5.95 * SR)] * env(5.95, [(0, 1), (5, 1), (5.9, 0)])[:, None], i * 6, .1)
    return out, -19


def rupture():
    """Ruptura do casco: estalos em cascata, aço rasgando, vapor, carvão rolando e a popa caindo de volta no mar."""
    d = 14.5
    st = np.zeros((int(d * SR), 2))
    for t, g in ((0, 1), (.28, .5), (.74, .85), (1.25, .55), (1.9, 1), (2.3, .5), (3.1, .8), (4.2, .65), (5.3, .75), (6.6, .5)):
        put(st, boom(rng.uniform(26, 44), 2., 1.6, 4200), t, .3 * g, rng.uniform(-.3, .3))
        x = np.zeros(int(1.2 * SR))
        x[:20] = np.hanning(20)
        put(st, modal(x, plate(140, 5200, 40, .7, .35)) * 30, t, .05 * g, rng.uniform(-.5, .5))
    tear = env(d, [(0, 0), (.2, .7), (2, 1), (5, .9), (7.4, .5), (8.6, .15), (12, 0), (d, 0)])
    y = unit(scrape(d, 34 + 38 * slow(d, 1.1), plate(60, 1500, 50, .7, .5), tear * slow(d, 5, .25, 1.1), .6)) * .13
    y += unit(scrape(d, 120 + 150 * slow(d, 2), plate(420, 4600, 46, .3, .3), tear * slow(d, 3, 0, 1) ** 2, 1.)) * .055
    y += unit(lp(brown(d), 210) * env(d, [(0, 0), (.4, .8), (3, 1), (7, .8), (8.4, 1), (12, .3), (d, 0)])) * .1
    y += unit(bp(white(d), 900, 9000) * env(d, [(0, 0), (1, .1), (2, 1), (6, .8), (11, .3), (d, 0)]) * slow(d, 7, .6, 1)) * .038          # vapor
    y += unit(bp(white(d), 250, 2600) * env(d, [(0, 0), (1.4, .4), (4, 1), (6, .4), (8.1, .3), (8.5, 1), (11, .6), (d, 0)]) * slow(d, 16, 0, 1) ** 2) * .05   # carvão, louça, mar
    st += y[:, None]
    for _ in range(170):
        put(st, rivet(rng.uniform(.4, 1.2)), rng.beta(1.2, 2.2) * 9, .014 * rng.lognormal(0, .6), rng.uniform(-.8, .8))
    put(st, boom(24, 3.4, .25, 700), 8.2, .5)
    put(st, water(4.6, 1.), 8.3, .16)
    return space(st, 2.3, .34, 2600, .03, [(.62, .16, 800)])[:int(15 * SR)] * env(15, [(0, 1), (12.5, 1), (15, 0)])[:, None], -14


def water(d, heavy=.6):
    """Queda na água: pancada, cortina que sobe e volta, e bolhas."""
    t = T(d)
    n = rng.normal(size=len(t))
    y = lp(n, 240) * np.exp(-t / .16) * 3 * heavy + bp(n, 300, 4200) * (np.exp(-t / .32) + .55 * np.exp(-((t - .85) / .42) ** 2) + .3 * np.exp(-t / 1.4)) * np.clip(t / .025, 0, 1)
    y += bp(rng.normal(size=len(t)), 2500, 11000) * np.exp(-((t - .6) / .55) ** 2) * .22
    y += unit(bubbles(d, int(150 * d / 3), 240, 2600, when=lambda: rng.beta(1.2, 3))) * .26
    return y * np.clip((d - t) / .6, 0, 1)


def splash():
    return space(water(3.4, .8) * .12, .9, .22, 2600), -19


def plunge():
    """Popa mergulhando: o ar foge pelos conveses, a água fecha por cima e sobra a fervura."""
    d = 14
    y = unit(bp(white(d), 160, 2200) * env(d, [(0, 0), (2, .5), (6, 1), (9, .7), (d, 0)]) * slow(d, 6, .35, 1)) * .07
    y += unit(lp(brown(d), 120) * env(d, [(0, 0), (3, .8), (7.5, 1), (11, .3), (d, 0)])) * .1
    y += unit(bp(white(d), 1200, 8000) * env(d, [(0, 0), (1, .7), (5, 1), (7.8, .2), (d, 0)]) * slow(d, 3, .3, 1)) * .03
    y += unit(bubbles(d, 1500, 90, 900, .006, .07, lambda: rng.beta(2.4, 1.9))) * .08
    y += unit(scrape(d, 30 + 16 * slow(d, .7), plate(60, 700, 24, 1.1, .7), env(d, [(0, .5), (3, 1), (7, .6), (9, 0), (d, 0)]) * slow(d, 2, 0, 1), .2)) * .05
    return space(y, 2., .3, 1800), -17


def twang(f0=5200, f1=150, d=.7):
    """Estai de aço que se parte: o agudo chega antes do grave pelo próprio cabo."""
    t = T(d)
    f = f1 + (f0 - f1) * np.exp(-t / .045)
    y = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / .13)
    x = np.zeros(len(t))
    x[:16] = np.hanning(16)
    return y * .8 + modal(x, plate(500, 6500, 18, .4, .15)) * 12 + bp(rng.normal(size=len(t)), 1500, 12000) * np.exp(-t / .009) * 2.4


def funnel():
    """Chaminé: estais arrebentam um a um, a base geme e sessenta toneladas batem na água."""
    d = 9
    st = np.zeros((int(d * SR), 2))
    for t, g in ((0, .8), (.42, .6), (.7, 1), (1.05, .7), (1.2, .9), (1.9, .5)):
        put(st, twang(rng.uniform(3800, 6500), rng.uniform(110, 210)), t, .09 * g, rng.uniform(-.6, .6))
    g = env(d, [(0, 0), (.6, .4), (2.6, 1), (3.9, .8), (4.3, 0), (d, 0)])
    st += (unit(scrape(d, 26 + 30 * np.clip(T(d) / 4, 0, 1), plate(75, 1300, 34, 1., .6), g * slow(d, 6, .4, 1), .4)) * .12)[:, None]
    put(st, boom(30, 2.6, .8, 1800), 4.25, .55)
    put(st, water(4.5, 1.2), 4.3, .24)
    return space(st, 1.8, .3, 2600, .03, [(.55, .15, 900)])[:int(d * SR)] * env(d, [(0, 1), (7.6, 1), (d, 0)])[:, None], -16


# ---------------------------------------------------------------- sinais
def rocket():
    """Foguete de socorro: tranco no tubo, chiado que se afasta e, 5,9 s depois, o estouro com eco no mar."""
    d = 12
    st = np.zeros((int(d * SR), 2))
    put(st, boom(60, .7, 1.2, 3000), 0, .22)
    t = T(6)
    n = rng.normal(size=len(t))
    far = np.exp(-t / 1.7)
    y = bp(n, 700, 6500) * far * np.clip(t / .06, 0, 1) * slow(6, 24, .55, 1) + bp(n, 260, 900) * np.exp(-t / .8) * .8
    put(st, y, 0.03, .085)
    b = boom(46, 2.4, 2.4, 5200)
    put(st, b, 5.9, .5)
    for a, g, f in ((.31, .5, 1400), (.74, .36, 900), (1.35, .26, 620), (2.2, .16, 420)):
        put(st, lp(b, f), 5.9 + a, .5 * g, rng.uniform(-.8, .8))
    for _ in range(60):
        put(st, bp(white(.02), 2500, 9000) * np.exp(-T(.02) / .002), 6.05 + rng.gamma(2, .42), .05 * rng.rand(), rng.uniform(-.6, .6))
    return hp(space(st, 2.6, .22, 1300), 42)[:int(d * SR)] * env(d, [(0, 1), (10, 1), (d, 0)])[:, None], -17


def horn():
    """Apito de três sinos: cada um é uma coluna de vapor (ruído em ressonador estreito) mais harmônicos que assentam na nota."""
    d = 6.6
    t = T(d)
    e = env(d, [(0, 0), (.09, .5), (.35, 1), (4.7, 1), (5.15, .25), (5.6, 0), (d, 0)])
    sag = 1 - .075 * np.exp(-t / .13) - .05 * np.clip((t - 4.8) / .6, 0, 1)
    y = np.zeros(len(t))
    for f, g, lag in ((103.8, 1., 0), (130.8, .85, .05), (155.6, .8, .09)):
        fr = f * sag * (1 + .0022 * slow(d, 7, -1, 1))
        ph = 2 * np.pi * np.cumsum(fr) / SR
        a = np.interp(t - lag, t, e)
        for k, h in ((1, 1.), (2, .62), (3, .5), (4, .2), (5, .22), (6, .09), (7, .1), (9, .05)):
            y += np.sin(ph * k + k) * h * g * a * (1 + .12 * slow(d, 11, -1, 1))
        for k in (1, 3, 5):
            y += unit(modal(white(d), [(f * k, .12, 1)])) * a * g * .16 / k ** .5
    y = np.tanh(y * .32) * 2.2
    y += bp(white(d), 900, 7500) * (e * .06 + env(d, [(0, 0), (.02, .5), (.25, .05), (5, .05), (5.3, .3), (6.2, 0), (d, 0)]) * .5)
    s = read('WWS_SteamWhistle.ogg')                                              # textura de um apito real, três vezes mais grave
    if s is not None:
        m = s.mean(1)
        fr = uniform_filter1d(np.abs(m), 3200)
        k = int(np.argmax(fr > fr.max() * .4))
        m = resample_poly(m[k:k + int(2.2 * SR)], 5, 2)
        m = m[:int(4.9 * SR)]
        z = np.zeros(len(t))
        z[:len(m)] = m
        y += unit(z) * e * .28
    return space(y * .1, 2.8, .34, 1700, .03, [(.48, .3, 900), (1.1, .2, 600)])[:int(9.2 * SR)] * env(9.2, [(0, 1), (7, 1), (9.2, 0)])[:, None], -16


def bell():
    """Sino da gávea, três batidas. Golpe gravado no sino do vapor Sołdek."""
    s = read('WWS_ShipSodekshipsbell.ogg').mean(1)
    a = int(4.40 * SR)
    k = a + int(np.argmax(np.abs(s[a:a + int(.12 * SR)])))
    x = s[k - int(.004 * SR):k + int(1.35 * SR)]
    x = hp(x, 200) / np.abs(x).max()
    x *= env(len(x) / SR + .001, [(0, 1), (.9, 1), (1.35, 0)])[:len(x)]
    out = np.zeros(int(4.2 * SR))
    for i, g in enumerate((.85, 1, .95)):
        put(out, x, i * .52, g)
    return space(out * .3, 1.4, .25, 3800)[:int(4.6 * SR)], -19


def kit():
    """Folha de sons curtos. Cada um começa num múltiplo de 1,5 s: passo ×6, porta, cabo ×2, faísca ×2, apito, remo solto."""
    out = np.zeros(int(20 * SR))
    for i in range(6):
        d = .32
        t = T(d)
        n = rng.normal(size=len(t))
        heel = lp(n, 1500 + 300 * i) * np.exp(-t / .006) * .9 + np.sin(2 * np.pi * rng.uniform(92, 124) * t) * np.exp(-t / .034) * 1.
        toe = bp(n, 300, 2600) * np.exp(-((t - rng.uniform(.075, .1)) / .016) ** 2) * .22
        put(out, heel + toe + modal(np.where(t < .001, 1., 0), plate(180, 900, 7, .09, .5)) * 14, i * 1.5 + .01, .1)
    t0 = 9.01                                                                     # porta: trinco, dobradiça, batente
    x = np.zeros(int(1.4 * SR))
    for a, g in ((0, .5), (.07, .8)):
        put(x, bp(white(.05), 900, 6000) * np.exp(-T(.05) / .005), a, g)
    put(x, scrape(.55, env(.55, [(0, 60), (.3, 130), (.55, 85)]), plate(320, 1700, 10, .06, .2), env(.55, [(0, 0), (.15, 1), (.5, .4), (.55, 0)]), .1) * .9, .16, .5)
    put(x, boom(72, .5, .7, 1500), .86, .55)
    put(out, x, t0, .13)
    for i in range(2):
        put(out, twang(4600 + 900 * i, 140 + 60 * i, .9), 10.51 + 1.5 * i, .09)
    for i in range(2):                                                            # arco elétrico
        d = 1.2
        g = (slow(d, 38, 0, 1) > .52).astype(float) * env(d, [(0, 1), (.7, .8), (d, 0)])
        z = bp(white(d), 1700, 13000) * lfilter([.03], [1, -.97], g) + bp(np.where(rng.rand(int(d * SR)) < .012, rng.normal(size=int(d * SR)) * 9, 0), 900, 12000) * g
        put(out, unit(z) * .09, 13.51 + 1.5 * i)
        put(out, boom(80, .3, 1.5, 6000), 13.51 + 1.5 * i, .08)
    d = 1.4                                                                       # apito de oficial
    t = T(d)
    g = env(d, [(0, 0), (.02, 1), (.34, 1), (.38, 0), (.5, 0), (.53, 1), (1.25, .9), (1.32, 0), (d, 0)])
    tr = .55 + .45 * np.sin(2 * np.pi * np.cumsum(31 + 3 * slow(d, 4, -1, 1)) / SR)
    z = (np.sin(2 * np.pi * np.cumsum(2680 + 70 * tr) / SR) + .5 * np.sin(2 * np.pi * np.cumsum(2930 + 60 * tr) / SR) + bp(white(d), 2200, 3800) * .5) * tr * g
    put(out, space(z, .8, .3, 3600).mean(1)[:int(1.48 * SR)], 16.51, .05)
    out = hp(out, 70)[:int(18 * SR)]
    for i, pk in enumerate((.5,) * 6 + (.7, .75, .75, .55, .55, .5)):
        a, b = int(i * 1.5 * SR), int((i + 1) * 1.5 * SR)
        out[a:b] *= pk / np.abs(out[a:b]).max()
    return out, None


# ---------------------------------------------------------------- laços de ambiente
def sea():
    """Mar aberto: três trechos da mesma gravação de ondas defasados, para tirar o ritmo de praia, e marola no costado."""
    L = 24
    s = read('Oceanwavescrushing.ogg')
    for f in (89.8, 268.6):                                                       # zumbido do gravador
        s = lfilter(*iirnotch(f, 22, SR), s, axis=0)
    n = int((L + 3) * SR)
    x = sum(np.roll(unit(lp(s[int(a * SR):int(a * SR) + n], f)), 1, 1)[:, ::k] * g for a, f, g, k in ((3, 2400, .55, 1), (38, 1500, .8, -1), (80, 1100, .8, 1)))
    lap = bubbles(L + 3, 420, 260, 1500) + bp(white(L + 3), 300, 2200) * slow(L + 3, 1.1, 0, 1) ** 4 * 1.4
    y = unit(x) * .1 + (unit(lap) * .035)[:, None]
    y += (unit(lp(brown(L + 3), 150)) * .04 * slow(L + 3, .35, .5, 1))[:, None]
    return loopify(hp(y, 40), L, 2.5), -20


def engine():
    """Máquinas de tripla expansão a 75 rpm sentidas pelo casco, com a turbina central por baixo. Dez voltas."""
    rev = 60 / 75
    L = rev * 10
    n = int(L * SR)
    out = np.zeros(n * 2)
    for k in range(20):
        for c, (ph, g) in enumerate(((0, 1), (.25, .7), (.5, .9), (.75, .65))):
            t0 = (k + ph) * rev
            t = T(.5)
            j = np.random.RandomState(k % 10 * 4 + c)
            th = (np.sin(2 * np.pi * (43 + 4 * c) * t) * np.exp(-t / .1) + lp(j.normal(size=len(t)), 130) * np.exp(-t / .07) * 1.2) * np.clip(t / .012, 0, 1)
            put(out, th, t0, g)
            if c in (1, 3):
                x = np.zeros(len(t))
                x[:30] = np.hanning(30)
                put(out, modal(x, plate(240, 1900, 12, .12, .6, 7 + c)) * 9, t0 + .03, .35)
                put(out, bp(j.normal(size=len(t)), 500, 2600) * np.exp(-t / .09) * np.clip(t / .03, 0, 1), t0 + .09, .12)
    x = out[n:2 * n]
    t = np.arange(n) / SR
    hum = sum(np.sin(2 * np.pi * round(f * L) / L * t + f) * g for f, g in ((22, .5), (44, .32), (66, .16), (110, .07), (165, .05)))
    bed = loopify(lp(brown(L + 2), 110), L, 1.5)
    y = unit(x) * .1 + hum * .05 + unit(bed) * .045
    y = np.tile(y, 2)
    return np.stack([lp(y, 2400), lp(np.roll(y, 90), 2400)], 1)[n:], -18


def flood():
    L = 12
    d = L + 2
    y = unit(bp(white(d), 180, 1500) * slow(d, 3, .5, 1)) * .1 + unit(bp(white(d), 1500, 7000) * slow(d, 5, .3, 1)) * .03 + unit(lp(brown(d), 140)) * .05
    y += unit(bubbles(d, 1600, 120, 1400, .004, .05)) * .05
    y = modal(y, [(118, .3, .8), (203, .25, .6), (341, .2, .4)]) * 6 + y
    return loopify(space(y, 1.5, .45, 2200), L), -19


def creak():
    """Casco sob esforço: rangidos de madeira e aço, espaçados e nunca iguais."""
    L = 20
    out = np.zeros((int((L + 5) * SR), 2))
    for i in range(21):
        d = rng.uniform(.5, 2.4)
        a, b = rng.uniform(14, 60), rng.uniform(20, 95)
        wood = i % 3
        body = plate(260, 2100, 16, .07, .4) if wood else plate(70, 900, 20, .8, .8)
        y = scrape(d, np.linspace(a, b, int(d * SR)), body, np.sin(np.pi * T(d) / d) ** 1.2 * slow(d, 7, .2, 1), .12)
        put(out, unit(y), rng.rand() * (L + 2), .05 if wood else .08, rng.uniform(-.8, .8))
    out += (unit(lp(brown(L + 5), 90)) * .02)[:, None]
    return loopify(space(out, 2., .5, 1700), L, 2), -22


def oars():
    """Um bote remando: tolete range, pá entra, puxada, pingos na volta. Cinco remadas, seis remos nunca juntos."""
    st = 2.8
    L = st * 5
    n = int(L * SR)
    out = np.zeros((n * 2, 2))
    for k in range(10):
        r = np.random.RandomState(k % 5)
        for q in range(6):
            t0 = k * st + r.normal() * .09 + q * .02
            pan = -.6 if q % 2 else .6
            t = T(1.3)
            nn = r.normal(size=len(t))
            dip = bp(nn, 350, 3200) * np.exp(-t / .09) * np.clip(t / .012, 0, 1) * 1.1
            pull = bp(nn, 220, 1300) * np.exp(-((t - .5) / .3) ** 2) * .4
            exit_ = bp(nn, 700, 5200) * np.exp(-((t - .98) / .07) ** 2) * .4
            put(out, dip + pull + exit_, max(0, t0 + .1), .045 * (.6 + .6 * r.rand()), pan)
            if q < 4:
                x = np.zeros(int(.2 * SR))
                x[:20] = np.hanning(20)
                put(out, modal(x, plate(170, 1300, 9, .06, .4, 90 + q)) * 24, max(0, t0 + .02), .05, pan)
                put(out, modal(x, plate(210, 1500, 9, .05, .4, 120 + q)) * 24, max(0, t0 + 1.1), .035, pan)
            if q == k % 5:
                sq = modal(stick(np.linspace(75, 135, int(.45 * SR)), .1, .05) * np.sin(np.pi * T(.45) / .45), plate(500, 2100, 9, .05, .2, 5))
                put(out, unit(sq), max(0, t0 + .3), .035, pan)
            for _ in range(5):
                f = r.uniform(700, 2300)
                b = T(.06)
                put(out, np.sin(2 * np.pi * f * b * (1 + 3 * b)) * np.exp(-b / .012), max(0, t0 + 1.25 + r.rand() * 1.1), .012, pan)
    return space(out, .5, .12, 2600)[n:2 * n], -21


def gull(kind, base):
    """Grito de gaivota-prateada: tom rico que salta para cima e cai, em série cada vez mais curta."""
    out = np.zeros(int(4 * SR))
    t0 = 0.
    k = 7 if kind else 3
    for i in range(k):
        d = (.42 if kind else .7) * (1 - .06 * i)
        t = T(d)
        u = t / d
        f = base * (1 + .55 * np.sin(np.pi * np.clip(u * 1.25, 0, 1)) ** .7 - .25 * u) * (1 + .012 * np.sin(2 * np.pi * 32 * t))
        ph = 2 * np.pi * np.cumsum(f) / SR
        y = sum(np.sin(ph * h + h) * g for h, g in ((1, .55), (2, 1.), (3, .75), (4, .42), (5, .2), (6, .1)))
        put(out, y * np.sin(np.pi * u) ** .6 * (1 + .3 * bp(rng.normal(size=len(t)), 200, 900)), t0, 1 - .06 * i)
        t0 += d * (1.22 if kind else 1.5)
    return out


def port():
    """Cais 44: gaivotas, gente na plataforma, correntes de guindaste, um apito de rebocador e marola na estacada."""
    L = 24
    out = np.zeros((int((L + 5) * SR), 2))
    for i in range(9):
        y = lp(gull(i % 2, rng.uniform(620, 840)), rng.uniform(2600, 5200))
        put(out, y, i * 2.75 + rng.rand(), .012 * rng.lognormal(0, .5), rng.uniform(-.9, .9))
    c, _ = crowd()
    c = np.vstack([c, c])[:len(out)]
    out += unit(lp(c, 2400)) * .028
    for t0 in (6.2, 17.4, 18.3):                                                    # corrente e roldana
        for j in range(16):
            x = np.zeros(int(.3 * SR))
            x[:14] = np.hanning(14)
            put(out, modal(x, plate(700, 4200, 8, .1, .2, 40 + j % 4)) * 20, t0 + j * .07 + rng.rand() * .02, .006, .5)
    t = T(2.2)
    e = env(2.2, [(0, 0), (.1, 1), (1.6, 1), (2., 0), (2.2, 0)])
    tug = sum(np.sin(2 * np.pi * f * h * t + h) / h for f in (311, 392) for h in (1, 2, 3)) * e + bp(white(2.2), 900, 4000) * e * .3
    put(out, lp(tug, 1400), 11.5, .008, -.7)
    out = space(out, 1.5, .4, 2400)
    out[:, :] += (unit(bubbles(len(out) / SR, 420, 240, 1300)) * .006)[:, None]
    return loopify(out, L, 2.5), -22


def fire():
    L = 9
    d = L + 2
    y = unit(lp(brown(d), 260) * slow(d, 5, .6, 1)) * .1 + unit(bp(white(d), 300, 1800) * slow(d, 9, .3, 1)) * .03
    for _ in range(170):
        put(y, bp(white(.03), 900, 9000) * np.exp(-T(.03) / rng.uniform(.001, .005)), rng.rand() * d, .05 * rng.lognormal(0, .8))
    return loopify(space(y, 1.1, .35, 2600), L), -20


# Equilíbrio de graves (<140 Hz), médios e agudos (>900 Hz), em dB: sem isso o corpo dos estrondos some em celular e notebook.
TONE = {'crash': (-1, 0, -5), 'groans': (-4, 0, -14), 'rupture': (1, 0, -4), 'plunge': (-1, 0, -4), 'funnel': (-1, 0, -4), 'rocket': (0, 0, -3), 'splash': (-7, 0, -2), 'engine': (2, 0, -10),
        'flood': (-4, 0, -4), 'creak': (-8, 0, -7), 'oars': (-12, 0, -3), 'fire': (-2, 0, -3)}


def tone(x, want):
    pad = SR // 2
    y = np.vstack([x[-pad:], x, x[:pad]])
    low = sosfiltfilt(butter(2, 140, 'lowpass', fs=SR, output='sos'), y, axis=0)[pad:-pad]
    high = sosfiltfilt(butter(2, 900, 'highpass', fs=SR, output='sos'), y, axis=0)[pad:-pad]
    return sum(b / np.sqrt((b ** 2).mean()) * 10 ** (g / 20) for b, g in zip((low, x - low - high, high), want))


# nome: (função, laço?, kbps, mono)
SOUNDS = {
    'sea': (sea, True, 56, False), 'engine': (engine, True, 48, True), 'flood': (flood, True, 48, True), 'creak': (creak, True, 48, False), 'oars': (oars, True, 48, False),
    'port': (port, True, 56, False), 'fire': (fire, True, 48, True), 'crowd': (crowd, True, 56, False), 'panic': (panic, True, 56, False),
    'crash': (crash, False, 64, False), 'groans': (groans, False, 48, True), 'rupture': (rupture, False, 64, False), 'splash': (splash, False, 48, True), 'plunge': (plunge, False, 56, False),
    'funnel': (funnel, False, 56, False), 'rocket': (rocket, False, 56, False), 'horn': (horn, False, 56, False), 'bell': (bell, False, 56, True), 'shout': (shout, False, 48, True), 'kit': (kit, False, 64, True)
}


def master(name, x, rms, loop, ceil=.86):
    if x.ndim == 1:
        x = x[:, None]
    if name in TONE:
        x = tone(x, TONE[name])
    if rms is None:
        x = x / np.abs(x).max() * .8
    else:
        fr = np.sqrt((x[:len(x) // 1600 * 1600].reshape(-1, 1600 * x.shape[1]) ** 2).mean(1))
        x = x * 10 ** (rms / 20) / np.sqrt((fr[fr > fr.max() * .1] ** 2).mean())
    n = len(x)
    y = np.vstack([x[-SR // 2:], x, x[:SR // 2]]) if loop else np.vstack([np.zeros((SR // 2, x.shape[1])), x, np.zeros((SR // 2, x.shape[1]))])
    w = int(.004 * SR)
    g = np.minimum(1, ceil / np.maximum(maximum_filter1d(np.abs(y).max(1), w * 2 + 1), 1e-9))
    y = y * uniform_filter1d(g, w)[:, None]
    return np.clip(y[SR // 2:SR // 2 + n], -ceil, ceil)


def save(out, name, x, loop, kbps, mono):
    if mono:
        x = x.mean(1, keepdims=True)
    if loop:
        p = int(PAD * SR)
        y = np.vstack([x[-p:], x, x[:p]])
    else:
        e = int(.05 * SR)
        y = x.copy()
        y[-e:] *= np.linspace(1, 0, e)[:, None]
    with tempfile.TemporaryDirectory() as d:
        sf.write(d + '/a.wav', y, SR, subtype='FLOAT')
        subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', d + '/a.wav', '-ar', str(SR), '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', '-compression_level', '0', '-map_metadata', '-1', f'{out}/{name}.mp3'], check=True)
    r = 20 * np.log10(np.sqrt((x ** 2).mean()) + 1e-9)
    print(f'{name}: {len(x) / SR:.4f} s, pico {np.abs(x).max():.2f}, rms {r:.1f} dB, {os.path.getsize(f"{out}/{name}.mp3") / 1024:.0f} KB', flush=True)


if __name__ == '__main__':
    out, RAW, SPEECH = sys.argv[1:4]
    for name in sys.argv[4:] or SOUNDS:
        rng = np.random.RandomState(sum(map(ord, name)))
        fn, loop, kbps, mono = SOUNDS[name]
        x, rms = fn()
        save(out, name, master(name, x, rms, loop), loop, kbps, mono)
