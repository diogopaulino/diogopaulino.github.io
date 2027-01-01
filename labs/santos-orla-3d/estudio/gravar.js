/**
 * Estúdio das músicas do rádio: toca as partituras de faixas.js fora do tempo real e devolve o
 * áudio. Fica fora do jogo: cada faixa leva dezenas de segundos para gravar, então o que vai ao ar
 * são os mp3 de assets/musica. Mudou uma partitura, grave de novo com record() e exporte.
 *
 *   corda     Karplus-Strong: ruído de N = fs/f amostras num laço com média móvel. Brilho = quanto
 *             do ruído passa no ataque; perda por volta = 0,5^(1/(f·meia-vida))
 *   pesada    a mesma corda (tônica, quinta, oitava) por tanh(9x) e a caixa: 90 Hz a 4,3 kHz
 *   bumbo     seno de 135 a 46 Hz em 60 ms     caixa  ruído em 1,9 kHz + tom de 185 Hz
 *   humano    ±7 ms e ±12% de força por nota, sempre iguais na mesma faixa
 */
const hz = (n) => 440 * 2 ** ((n - 69) / 12);
const OFFSET = { r: 0, o: 12, 5: 7, 7: 10, 3: 3, 4: 5 };

function seeded(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function pluck(rate, note, seconds, bright, half, rnd) {
    const f = hz(note), period = rate / f - 0.5, n = Math.floor(period), frac = period - n;
    const out = new Float32Array(Math.floor(seconds * rate));
    const loss = 0.5 ** (1 / (f * half));
    const burst = new Float32Array(n + 2);
    let low = 0;
    for (let i = 0; i < burst.length; i++) burst[i] = low += (rnd() * 2 - 1 - low) * bright;
    // a palheta perto da ponte cancela um harmônico em cada sete
    const nut = Math.max(1, Math.round(n / 7));
    let last = 0;
    for (let i = 0; i < out.length; i++) {
        const x = i < burst.length ? burst[i] - (i >= nut ? burst[i - nut] * 0.8 : 0) : 0;
        const a = i > n ? out[i - n - 1] : 0, b = i > n + 1 ? out[i - n - 2] : 0;
        const y = a + (b - a) * frac;
        out[i] = x + loss * 0.5 * (y + last);
        last = y;
    }
    let peak = 0;
    for (const v of out) peak = Math.max(peak, Math.abs(v));
    const end = Math.min(out.length, 400);
    for (let i = 0; i < out.length; i++) out[i] = out[i] / (peak || 1) * Math.min(1, (out.length - i) / end);
    return out;
}

export async function record(track, rate) {
    const step = 60 / track.bpm / 4;
    const bars = track.sections.reduce((n, s) => n + s.bars, 0);
    const length = bars * 16 * step;
    const ctx = new OfflineAudioContext(2, Math.ceil(length * rate), rate);
    const rnd = seeded(track.bpm * 977);
    const jitter = () => (rnd() - 0.5) * 0.014;
    const force = () => 0.88 + rnd() * 0.24;

    const out = ctx.createDynamicsCompressor();
    out.threshold.value = -16;
    out.ratio.value = 3.2;
    out.attack.value = 0.006;
    out.release.value = 0.16;
    out.connect(ctx.destination);
    const bus = (gain, pan = 0, ...chain) => {
        const g = ctx.createGain(), s = ctx.createStereoPanner();
        g.gain.value = gain;
        s.pan.value = pan;
        [g, ...chain, s, out].reduce((a, b) => (a.connect(b), b));
        return g;
    };
    const filter = (type, freq, q = 0.7, gain = 0) => {
        const f = ctx.createBiquadFilter();
        f.type = type;
        f.frequency.value = freq;
        f.Q.value = q;
        f.gain.value = gain;
        return f;
    };
    const drive = (k) => {
        const w = ctx.createWaveShaper(), c = new Float32Array(1024);
        for (let i = 0; i < 1024; i++) c[i] = Math.tanh(k * (i / 511.5 - 1));
        w.curve = c;
        w.oversample = '2x';
        return w;
    };
    const level = (v) => {
        const g = ctx.createGain();
        g.gain.value = v;
        return g;
    };
    const drums = bus(0.95), bassBus = bus(0.62, 0, filter('lowpass', 1500), filter('peaking', 90, 1, 3));
    const clean = bus(0.3, -0.28, filter('highpass', 210), filter('peaking', 2300, 0.9, 3));
    // coro: a mesma guitarra atrasada 11 a 15 ms do outro lado
    const late = ctx.createDelay(0.05), lfo = ctx.createOscillator(), deep = ctx.createGain(), wide = bus(0.6, 0.55);
    late.delayTime.value = 0.013;
    lfo.frequency.value = 0.55;
    deep.gain.value = 0.002;
    lfo.connect(deep).connect(late.delayTime);
    lfo.start();
    clean.connect(late).connect(wide);
    wide.gain.value = 0.22;
    const heavy = [-0.62, 0.62].map((pan) => bus(0.9, pan, drive(9), filter('highpass', 90), filter('peaking', 700, 0.8, -3), filter('lowpass', 4300, 0.8), level(0.17)));
    const leadEcho = ctx.createDelay(1), echoBack = ctx.createGain(), lead = bus(0.55, 0.12, drive(3.2), filter('highpass', 260), filter('lowpass', 3600, 0.9), level(0.3)), echo = bus(0.2, -0.3);
    leadEcho.delayTime.value = step * 3;
    echoBack.gain.value = 0.32;
    lead.connect(leadEcho).connect(echo);
    leadEcho.connect(echoBack).connect(leadEcho);

    const noise = ctx.createBuffer(1, rate, rate), nd = noise.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = rnd() * 2 - 1;
    const strings = new Map();
    const string = (kind, note) => {
        const key = kind + note;
        if (!strings.has(key)) {
            const [seconds, bright, half] = { bass: [1.4, 0.26, 0.5], clean: [1.8, 0.7, 0.42], dist: [2.6, 0.6, 1.5], mute: [0.24, 0.32, 0.035], lead: [3, 0.55, 1.4] }[kind];
            const data = pluck(rate, note, seconds, bright, half, rnd);
            const b = ctx.createBuffer(1, data.length, rate);
            b.copyToChannel(data, 0);
            strings.set(key, b);
        }
        return strings.get(key);
    };
    const play = (buffer, dest, t, gain, dur, bend = 0) => {
        t = Math.max(0, t);
        if (t >= length) return;
        const s = ctx.createBufferSource(), g = ctx.createGain();
        s.buffer = buffer;
        g.gain.setValueAtTime(gain, t);
        g.gain.setValueAtTime(gain, t + Math.max(0.01, dur - 0.03));
        g.gain.linearRampToValueAtTime(0, t + dur);
        if (bend) {
            s.playbackRate.setValueAtTime(2 ** (-bend / 12), t);
            s.playbackRate.linearRampToValueAtTime(1, t + 0.09);
        }
        s.connect(g).connect(dest);
        s.start(t);
        s.stop(t + dur + 0.01);
    };
    const hiss = (t, freq, dur, gain, type = 'highpass') => {
        if (t >= length) return;
        const s = ctx.createBufferSource(), f = filter(type, freq), g = ctx.createGain();
        s.buffer = noise;
        s.loop = true;
        g.gain.setValueAtTime(gain, t);
        g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
        s.connect(f).connect(g).connect(drums);
        s.start(t, rnd() * 0.8);
        s.stop(t + dur);
    };
    const thump = (t, from, to, fall, dur, gain) => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.setValueAtTime(from, t);
        o.frequency.exponentialRampToValueAtTime(to, t + fall);
        g.gain.setValueAtTime(gain, t);
        g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
        o.connect(g).connect(drums);
        o.start(t);
        o.stop(t + dur);
    };
    const LEVEL = { X: 1, x: 0.72, g: 0.24, o: 0.8 };

    let base = 0;
    for (const sec of track.sections) {
        if (sec.crash) hiss(base, 5200, 1.7, 0.34);
        for (let bar = 0; bar < sec.bars; bar++) {
            const chord = sec.chords[bar % sec.chords.length];
            const last = bar === sec.bars - 1;
            for (let i = 0; i < 16; i++) {
                const t = base + (bar * 16 + i) * step;
                const at = Math.max(0, t + jitter() * 0.5);
                const d = sec.drums;
                // virada no fim de cada seção
                const fill = d && last && i >= 12;
                if (fill) {
                    thump(at, 260 - (i - 12) * 42, 120 - (i - 12) * 16, 0.09, 0.24, 0.62);
                    hiss(at, 1900, 0.1, 0.24 * force(), 'bandpass');
                } else if (d) {
                    const k = LEVEL[d.kick[i]], s = LEVEL[d.snare[i]];
                    if (k) { thump(at, 135, 46, 0.06, 0.3, 0.95 * k); hiss(at, 3200, 0.012, 0.16 * k); }
                    if (s) {
                        hiss(at, 1900, 0.06 + 0.12 * s, 0.75 * s * force(), 'bandpass');
                        hiss(at, 5200, 0.05 + 0.08 * s, 0.24 * s);
                        thump(at, 235, 185, 0.03, 0.11, 0.42 * s);
                    }
                    if (LEVEL[d.rim?.[i]]) thump(at, 1750, 1500, 0.01, 0.035, 0.24);
                }
                const h = d?.hat[i];
                if (LEVEL[h]) hiss(at, 7600, h === 'o' ? 0.26 : 0.045, 0.15 * LEVEL[h] * force());

                const b = sec.bass?.[i];
                if (b && b in OFFSET) {
                    let n = 1;
                    while (sec.bass[i + n] === '-') n++;
                    const root = chord[0] < 33 ? chord[0] : chord[0] > 40 ? chord[0] - 12 : chord[0];
                    play(string('bass', root + OFFSET[b]), bassBus, at, 0.95 * force(), Math.max(1.05, n) * step * 1.15);
                }
                const c = sec.skank?.[i];
                if (c === 'x' || c === 'a') chord.slice(1).forEach((note, j) => {
                    const up = i % 4 === 2;
                    play(string('clean', note), clean, at + (up ? 3 - j : j) * 0.008, 0.62 * force(), c === 'a' ? step * 7 : step * 0.85);
                });
                const g = sec.dist?.[i];
                if (g === 'X' || g === 'm') {
                    let n = 1;
                    while (sec.dist[i + n] === '-') n++;
                    const root = chord[0] < 34 ? chord[0] + 12 : chord[0];
                    heavy.forEach((dest, side) => {
                        for (const o of [0, 7, 12]) play(string(g === 'm' ? 'mute' : 'dist', root + o), dest, at + side * 0.009 + jitter() * 0.4, (g === 'm' ? 0.2 : 0.15) * force(), n * step * 0.98);
                    });
                }
            }
        }
        for (const [i, n, note] of sec.lead ?? []) play(string('lead', note), lead, Math.max(0, base + i * step + jitter()), 0.5 * force(), n * step, n > 6 ? 1 : 0);
        base += sec.bars * 16 * step;
    }
    const mixed = await ctx.startRendering();
    let peak = 0;
    for (let c = 0; c < 2; c++) for (const v of mixed.getChannelData(c)) if (Math.abs(v) > peak) peak = Math.abs(v);
    for (let c = 0; c < 2; c++) {
        const data = mixed.getChannelData(c);
        for (let i = 0; i < data.length; i++) data[i] *= 0.86 / (peak || 1);
    }
    return mixed;
}
