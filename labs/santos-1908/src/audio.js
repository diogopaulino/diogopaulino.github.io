/**
 * audio — som do porto 100% sintetizado (A01–A02), sem arquivos.
 *
 * Camas contínuas (volume segue a câmera e o capítulo, ver BEDS):
 *   mar        ruído rosa em passa-baixa, com vaga de 8 s
 *   marola     estalos curtos de água no costado e no muro
 *   vento      ruído em banda estreita que sobe e desce
 *   gente      burburinho: ruído passado por três formantes de vogal que mudam a cada sílaba (~4 Hz)
 *   máquina    o motor de tríplice expansão do navio: 68 rpm → 1,13 batidas/s, três cilindros
 * Eventos sorteados com semente e agenda em tempo de filme: pregão, martelo em rebite, cascos de mula,
 *   roda de carroça em paralelepípedo, saca no chão, guindaste, gaivota.
 * Eventos fixos: apito do navio (96 s e 101,5 s), sino de bordo, apito da locomotiva, escape da locomotiva
 *   em 4 batidas por volta da roda.
 * Eco: resposta impulsiva sintética curta (paredão dos armazéns), com cauda de 1,6 s.
 */
const SEEDED = (s) => () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };

/** Nível de cada cama por capítulo: [mar, marola, vento, gente, máquina]. */
const BEDS = {
    sea: [0.24, 0.05, 0.1, 0.0, 0.1],
    estuary: [0.14, 0.14, 0.08, 0.06, 0.14],
    port: [0.08, 0.13, 0.05, 0.52, 0.03],
    dock: [0.08, 0.2, 0.05, 0.54, 0.08],
    deck: [0.07, 0.14, 0.06, 0.75, 0.05],
    rail: [0.03, 0.0, 0.05, 0.6, 0.0],
    rise: [0.12, 0.03, 0.18, 0.28, 0.0]
};
/** Eventos por minuto em cada capítulo. */
const RATE = {
    gull: { sea: 7, estuary: 9, port: 8, dock: 9, deck: 7, rail: 2, rise: 6 },
    hammer: { estuary: 2, port: 9, dock: 7, deck: 5, rail: 5, rise: 2 },
    hoof: { port: 7, dock: 4, deck: 2, rail: 6 },
    sack: { port: 22, dock: 9, deck: 5 },
    call: { port: 9, dock: 10, deck: 7, rail: 8 },
    crane: { port: 4, dock: 4, deck: 2 }
};

export function createAudio() {
    const st = { ctx: null, enabled: true, volume: 0.7, master: null, started: false, lastT: 0, fired: new Set(), next: {}, beat: 0, syl: 0 };
    const rnd = SEEDED(1908);

    function noiseBuffer(a, seconds) {
        const n = a.sampleRate * seconds;
        const buf = a.createBuffer(1, n, a.sampleRate);
        const d = buf.getChannelData(0);
        let b0 = 0;
        let b1 = 0;
        let b2 = 0;
        for (let i = 0; i < n; i++) {
            const w = Math.random() * 2 - 1;
            b0 = 0.997 * b0 + w * 0.03;
            b1 = 0.985 * b1 + w * 0.05;
            b2 = 0.95 * b2 + w * 0.09;
            d[i] = (b0 + b1 + b2 + w * 0.05) * 1.6;
        }
        return buf;
    }

    function impulse(a) {
        const n = Math.floor(a.sampleRate * 1.6);
        const buf = a.createBuffer(2, n, a.sampleRate);
        for (let c = 0; c < 2; c++) {
            const d = buf.getChannelData(c);
            let lp = 0;
            for (let i = 0; i < n; i++) {
                const t = i / a.sampleRate;
                lp += ((Math.random() * 2 - 1) - lp) * (0.5 * Math.exp(-t * 2.4) + 0.05);
                d[i] = lp * Math.exp(-t * 4.2) * (t < 0.018 ? 0 : 1);
            }
        }
        return buf;
    }

    function init() {
        if (st.ctx) {
            if (st.ctx.state === 'suspended') st.ctx.resume();
            return;
        }
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        const a = new Ctx();
        st.ctx = a;
        st.master = a.createGain();
        st.master.gain.value = st.enabled ? st.volume : 0;
        const comp = a.createDynamicsCompressor();
        comp.threshold.value = -20;
        comp.ratio.value = 3;
        st.master.connect(comp);
        comp.connect(a.destination);
        st.dry = a.createGain();
        st.dry.connect(st.master);
        st.wet = a.createConvolver();
        st.wet.buffer = impulse(a);
        const wetGain = a.createGain();
        wetGain.gain.value = 0.55;
        st.wet.connect(wetGain);
        wetGain.connect(st.master);
        st.noise = noiseBuffer(a, 5);

        const loop = (rate = 1) => {
            const src = a.createBufferSource();
            src.buffer = st.noise;
            src.loop = true;
            src.playbackRate.value = rate;
            src.start(0, Math.random() * 4);
            return src;
        };
        const filter = (type, f, q = 0.7) => {
            const n = a.createBiquadFilter();
            n.type = type;
            n.frequency.value = f;
            n.Q.value = q;
            return n;
        };
        const gain = (v) => { const g = a.createGain(); g.gain.value = v; return g; };
        const lfo = (hz, depth, param) => {
            const o = a.createOscillator();
            o.frequency.value = hz;
            const g = gain(depth);
            o.connect(g);
            g.connect(param);
            o.start();
        };
        st.bed = [0, 1, 2, 3, 4].map(() => { const g = gain(0); g.connect(st.dry); return g; });

        const sea = filter('lowpass', 620, 0.4);
        const swell = gain(0.75);
        loop(0.8).connect(sea);
        sea.connect(swell);
        swell.connect(st.bed[0]);
        lfo(0.125, 240, sea.frequency);
        lfo(0.083, 0.22, swell.gain);

        const lap = filter('bandpass', 900, 1.6);
        const slosh = gain(0.5);
        loop(1.1).connect(lap);
        lap.connect(slosh);
        slosh.connect(st.bed[1]);
        lfo(0.61, 420, lap.frequency);
        lfo(0.93, 0.42, slosh.gain);

        const wind = filter('bandpass', 520, 2.4);
        loop(1).connect(wind);
        wind.connect(st.bed[2]);
        lfo(0.07, 210, wind.frequency);
        lfo(0.19, 90, wind.frequency);

        // três grupos de conversa: ruído com formantes, cada grupo com o seu ritmo
        st.voices = [[420, 1150], [360, 980], [540, 1450]].map(([f1, f2], i) => {
            const src = loop(0.7 + i * 0.17);
            const env = gain(0);
            const p = a.createStereoPanner ? a.createStereoPanner() : gain(1);
            if (p.pan) p.pan.value = (i - 1) * 0.6;
            const v1 = filter('bandpass', f1, 7);
            const v2 = filter('bandpass', f2, 9);
            const g2 = gain(0.5);
            src.connect(v1);
            src.connect(v2);
            v1.connect(env);
            v2.connect(g2);
            g2.connect(env);
            env.connect(p);
            p.connect(st.bed[3]);
            return { env, v1, v2, f1, f2 };
        });

        st.engine = filter('lowpass', 190, 1.1);
        st.engine.connect(st.bed[4]);
        const hum = filter('lowpass', 95, 0.8);
        const hg = gain(0.5);
        loop(0.5).connect(hum);
        hum.connect(hg);
        hg.connect(st.bed[4]);
        st.started = true;
    }

    /** Saída de um evento: posição estéreo, distância (0 perto, 1 longe) e envio ao eco. */
    function out(pan = 0, far = 0.4) {
        const a = st.ctx;
        const g = a.createGain();
        const lp = a.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 9000 * (1 - far) ** 2 + 900;
        const p = a.createStereoPanner ? a.createStereoPanner() : a.createGain();
        if (p.pan) p.pan.value = pan;
        const s = a.createGain();
        s.gain.value = 0.25 + far * 0.75;
        g.gain.value = 1 - far * 0.75;
        g.connect(lp);
        lp.connect(p);
        p.connect(st.dry);
        p.connect(s);
        s.connect(st.wet);
        return g;
    }

    function burst(dest, t0, { f = 800, q = 1, type = 'bandpass', gain = 0.2, attack = 0.003, decay = 0.1 }) {
        const a = st.ctx;
        const src = a.createBufferSource();
        src.buffer = st.noise;
        const flt = a.createBiquadFilter();
        flt.type = type;
        flt.frequency.value = f;
        flt.Q.value = q;
        const g = a.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(gain, t0 + attack);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + decay);
        src.connect(flt);
        flt.connect(g);
        g.connect(dest);
        src.start(t0, Math.random() * 4);
        src.stop(t0 + attack + decay + 0.05);
    }

    function tone(dest, t0, hz, gain, decay, type = 'sine', attack = 0.002, bend = 1) {
        const a = st.ctx;
        const o = a.createOscillator();
        o.type = type;
        o.frequency.setValueAtTime(hz, t0);
        if (bend !== 1) o.frequency.exponentialRampToValueAtTime(hz * bend, t0 + decay);
        const g = a.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(gain, t0 + attack);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + decay);
        o.connect(g);
        g.connect(dest);
        o.start(t0);
        o.stop(t0 + attack + decay + 0.05);
    }

    const pan = () => rnd() * 1.6 - 0.8;
    const EVENTS = {
        gull() {
            const a = st.ctx;
            const d = out(pan(), 0.35 + rnd() * 0.5);
            const n = 2 + Math.floor(rnd() * 5);
            const base = 900 + rnd() * 350;
            for (let i = 0; i < n; i++) {
                const s = a.currentTime + i * (0.26 + rnd() * 0.08);
                const o = a.createOscillator();
                o.type = 'sawtooth';
                o.frequency.setValueAtTime(base * 1.1, s);
                o.frequency.linearRampToValueAtTime(base * 1.75, s + 0.05);
                o.frequency.exponentialRampToValueAtTime(base * 0.95, s + 0.24);
                const f = a.createBiquadFilter();
                f.type = 'bandpass';
                f.frequency.value = base * 2.1;
                f.Q.value = 2.2;
                const g = a.createGain();
                g.gain.setValueAtTime(0.0001, s);
                g.gain.exponentialRampToValueAtTime(0.05, s + 0.03);
                g.gain.exponentialRampToValueAtTime(0.0001, s + 0.26);
                o.connect(f);
                f.connect(g);
                g.connect(d);
                o.start(s);
                o.stop(s + 0.3);
            }
        },
        hammer() {
            const d = out(pan(), 0.55 + rnd() * 0.35);
            const n = 3 + Math.floor(rnd() * 5);
            const hz = 1400 + rnd() * 900;
            for (let i = 0; i < n; i++) {
                const s = st.ctx.currentTime + i * 0.46 + rnd() * 0.03;
                burst(d, s, { f: 2600, gain: 0.16, decay: 0.03 });
                for (const [m, k] of [[1, 0.05], [2.32, 0.03], [3.87, 0.018]]) tone(d, s, hz * m, k, 0.35 / m);
            }
        },
        hoof() {
            const far = 0.2 + rnd() * 0.5;
            const d = out(pan(), far);
            for (let i = 0; i < 14; i++) {
                // passo em quatro tempos: apoio lateral, 0,28 s entre cascos
                const s = st.ctx.currentTime + i * 0.28 + (i % 2) * 0.03 + rnd() * 0.015;
                burst(d, s, { f: 1500 + rnd() * 500, q: 3, gain: 0.13, decay: 0.035 });
                tone(d, s, 210 + rnd() * 60, 0.05, 0.06, 'triangle', 0.002, 0.7);
            }
            burst(d, st.ctx.currentTime, { f: 170, q: 0.8, gain: 0.1, attack: 1.2, decay: 3 });
        },
        sack() {
            const d = out(pan(), 0.15 + rnd() * 0.5);
            const s = st.ctx.currentTime;
            tone(d, s, 95 + rnd() * 25, 0.16, 0.14, 'sine', 0.004, 0.55);
            burst(d, s, { f: 420, q: 0.7, gain: 0.13, decay: 0.12 });
            burst(d, s + 0.03, { f: 3200, q: 0.8, gain: 0.03, decay: 0.2 }); // grão correndo dentro da juta
        },
        /** Voz ao longe: dente-de-serra com vibrato por dois formantes, duas ou três sílabas. */
        call() {
            const a = st.ctx;
            const d = out(pan(), 0.5 + rnd() * 0.35);
            const f0 = 120 + rnd() * 90;
            const n = 2 + Math.floor(rnd() * 2);
            let s = a.currentTime;
            for (let i = 0; i < n; i++) {
                const len = i === n - 1 ? 0.45 + rnd() * 0.3 : 0.16 + rnd() * 0.08;
                const o = a.createOscillator();
                o.type = 'sawtooth';
                o.frequency.setValueAtTime(f0 * (1.1 + i * 0.12), s);
                o.frequency.linearRampToValueAtTime(f0 * (i === n - 1 ? 0.95 : 1.25), s + len);
                const [f1, f2] = [[700, 1200], [480, 1750], [420, 850]][Math.floor(rnd() * 3)];
                const e = a.createGain();
                e.gain.setValueAtTime(0.0001, s);
                e.gain.linearRampToValueAtTime(0.3, s + 0.04);
                e.gain.linearRampToValueAtTime(0.0001, s + len);
                e.connect(d);
                for (const [f, k] of [[f1, 0.5], [f2, 0.3]]) {
                    const b = a.createBiquadFilter();
                    b.type = 'bandpass';
                    b.frequency.value = f;
                    b.Q.value = 6;
                    const bg = a.createGain();
                    bg.gain.value = k;
                    o.connect(b);
                    b.connect(bg);
                    bg.connect(e);
                }
                o.start(s);
                o.stop(s + len + 0.02);
                s += len + 0.03;
            }
        },
        crane() {
            const d = out(pan(), 0.45);
            const s = st.ctx.currentTime;
            for (let i = 0; i < 16; i++) burst(d, s + i * 0.14, { f: 900 + (i % 2) * 260, q: 1.2, gain: 0.07, decay: 0.07 });
            for (let i = 0; i < 26; i++) tone(d, s + i * 0.085, 780, 0.012, 0.03, 'square');
            burst(d, s + 2.3, { f: 3600, q: 0.5, gain: 0.09, attack: 0.08, decay: 0.9 });
        }
    };

    function horn(dur, hz = [117, 146.5, 118.2]) {
        const a = st.ctx;
        const t0 = a.currentTime;
        const d = out(0.1, 0.35);
        const f = a.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.setValueAtTime(300, t0);
        f.frequency.linearRampToValueAtTime(1100, t0 + 0.5);
        const g = a.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.2, t0 + 0.4);
        g.gain.setValueAtTime(0.2, t0 + dur - 0.5);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        f.connect(g);
        g.connect(d);
        for (const h of hz) {
            const o = a.createOscillator();
            o.type = 'sawtooth';
            o.frequency.setValueAtTime(h * 0.9, t0);
            o.frequency.linearRampToValueAtTime(h, t0 + 0.45);
            o.frequency.linearRampToValueAtTime(h * 0.95, t0 + dur);
            o.connect(f);
            o.start(t0);
            o.stop(t0 + dur + 0.05);
        }
        burst(d, t0, { f: 2600, q: 0.5, gain: 0.06, attack: 0.2, decay: dur });
    }

    function bell() {
        const t0 = st.ctx.currentTime;
        const d = out(-0.2, 0.3);
        for (const [m, g0, dec] of [[1, 0.09, 2.4], [2.01, 0.04, 1.8], [2.76, 0.05, 1.4], [5.4, 0.022, 0.7], [8.9, 0.01, 0.3]]) tone(d, t0, 620 * m, g0, dec);
    }

    // eventos pontuais do filme: [tempo, ação]
    const CUES = [
        [20, bell], [20.5, bell],
        [96, () => horn(3.2)], [101.5, () => horn(1.4)],
        [112, bell], [113.2, bell], [126, bell],
        [149, () => horn(1.1, [523, 659, 526])]
    ];

    const poisson = (perMin) => -Math.log(1 - rnd()) * 60 / perMin;

    return {
        init,
        setVolume(v) {
            st.volume = v;
            if (st.master) st.master.gain.value = st.enabled ? v : 0;
        },
        setEnabled(on) {
            st.enabled = on;
            if (st.master) st.master.gain.value = on ? st.volume : 0;
        },
        get enabled() { return st.enabled; },
        update(t, dt, chapterId, playing) {
            if (!st.started) return;
            const a = st.ctx;
            const mix = BEDS[chapterId] || BEDS.rise;
            st.bed.forEach((g, i) => g.gain.setTargetAtTime(playing ? mix[i] : 0, a.currentTime, playing ? 0.6 : 0.15));
            if (!playing) return;
            if (t < st.lastT) st.fired.clear(); // reinício / seek para trás
            st.lastT = t;
            if (!st.enabled) return;

            // sílabas: cada grupo abre e fecha a boca perto de 4 vezes por segundo, com pausas
            st.syl -= dt;
            if (st.syl <= 0) {
                st.syl = 0.12 + rnd() * 0.1;
                for (const v of st.voices) {
                    v.env.gain.setTargetAtTime(rnd() < 0.25 ? 0.05 : 0.35 + rnd() * 0.65, a.currentTime, 0.04);
                    v.v1.frequency.setTargetAtTime(v.f1 * (0.75 + rnd() * 0.8), a.currentTime, 0.05);
                    v.v2.frequency.setTargetAtTime(v.f2 * (0.75 + rnd() * 0.7), a.currentTime, 0.05);
                }
            }
            // máquina do navio: 68 rpm, três cilindros a 120°, até a parada na atracação
            if (mix[4] > 0.02 && t < 112) {
                st.beat -= dt;
                if (st.beat <= 0) {
                    st.beat += 60 / 68 / 3;
                    tone(st.engine, a.currentTime, 58, 0.5, 0.2, 'sine', 0.01, 0.7);
                    burst(st.engine, a.currentTime, { f: 160, q: 0.8, gain: 0.35, attack: 0.02, decay: 0.16 });
                }
            }
            for (const k in RATE) {
                const r = RATE[k][chapterId];
                if (!r) { st.next[k] = null; continue; }
                st.next[k] ??= poisson(r) * 0.5;
                st.next[k] -= dt;
                if (st.next[k] <= 0) {
                    EVENTS[k]();
                    st.next[k] = poisson(r);
                }
            }
            for (let i = 0; i < CUES.length; i++) {
                if (t >= CUES[i][0] && t < CUES[i][0] + 1 && !st.fired.has(i)) {
                    st.fired.add(i);
                    CUES[i][1]();
                }
            }
            if (chapterId === 'rail' && t >= 150) {
                st.chuff = (st.chuff ?? 0) - dt;
                if (st.chuff <= 0) {
                    // v = 0,2·t; quatro escapes por volta de uma roda de 1,68 m
                    const v = Math.max(0.35, Math.min(3.3, (t - 150) * 0.2));
                    const d = out(0.2, 0.12);
                    burst(d, a.currentTime, { f: 420, q: 0.7, gain: 0.34, attack: 0.015, decay: 0.16 + 0.12 / v });
                    burst(d, a.currentTime, { f: 1900, q: 0.6, gain: 0.08, attack: 0.02, decay: 0.2 });
                    st.chuff = (Math.PI * 1.68) / v / 4;
                }
            }
        },
        dispose() {
            try { st.ctx?.close(); } catch { /* já fechado */ }
        }
    };
}
