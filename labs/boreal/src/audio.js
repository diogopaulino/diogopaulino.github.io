/**
 * Som e trilha 100 % sintetizados.
 *
 * Trilha original em sequência de semicolcheias. Cada capítulo define andamento, tônica, modo e
 * progressão; `intensity` (0–1) abre camadas: pad → arpejo → baixo → percussão → melodia.
 */
const MODES = { lidio: [0, 2, 4, 6, 7, 9, 11], dorico: [0, 2, 3, 5, 7, 9, 10], eolio: [0, 2, 3, 5, 7, 8, 10], jonio: [0, 2, 4, 5, 7, 9, 11] };
const SCORES = {
    menu: { bpm: 74, root: 50, mode: 'lidio', chords: [0, 4, 1, 5], lead: [4, -1, -1, 6, -1, 8, -1, -1, 7, -1, -1, 4, -1, -1, -1, -1] },
    saopaulo: { bpm: 112, root: 48, mode: 'lidio', chords: [0, 1, 5, 4], lead: [0, -1, 2, -1, 4, -1, -1, 6, 7, -1, 6, -1, 4, -1, 2, -1] },
    rio: { bpm: 96, root: 45, mode: 'dorico', chords: [0, 3, 6, 3], lead: [7, -1, -1, 6, -1, 4, -1, -1, 5, -1, 4, -1, 2, -1, -1, -1] },
    toquio: { bpm: 128, root: 52, mode: 'eolio', chords: [0, 5, 2, 6], lead: [0, -1, 7, -1, 6, -1, 4, -1, 5, -1, -1, 4, 2, -1, 4, -1] },
    paris: { bpm: 138, root: 47, mode: 'jonio', chords: [0, 5, 3, 4], lead: [4, 2, 4, -1, 7, -1, 4, -1, 5, 4, 5, -1, 8, -1, 7, -1] },
    santos: { bpm: 118, root: 45, mode: 'eolio', chords: [0, 5, 3, 4], lead: [0, -1, 2, 3, -1, 4, -1, -1, 6, -1, 4, -1, 3, -1, 2, -1] },
    polo: { bpm: 144, root: 41, mode: 'eolio', chords: [0, 0, 5, 1], lead: [7, -1, 7, -1, 8, -1, 6, -1, 4, -1, -1, 6, -1, 3, -1, -1] },
    orbita: { bpm: 104, root: 43, mode: 'lidio', chords: [0, 2, 5, 1], lead: [7, -1, -1, 8, -1, -1, 9, -1, 11, -1, -1, 9, -1, 8, -1, -1] }
};
const hz = (n) => 440 * Math.pow(2, (n - 69) / 12);

export class Audio {
    constructor() {
        this.volume = 0.7;
        this.muted = false;
        this.score = SCORES.menu;
        this.intensity = 0.2;
        this.step = 0;
        this.ringNote = 0;
    }

    init() {
        if (this.ctx) {
            if (this.ctx.state !== 'running') this.ctx.resume();
            return;
        }
        const C = window.AudioContext || window.webkitAudioContext;
        if (!C) return;
        const ctx = this.ctx = new C();
        this.master = ctx.createGain();
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -16;
        comp.ratio.value = 4;
        this.master.connect(comp).connect(ctx.destination);
        this.music = ctx.createGain();
        this.music.gain.value = 0.34;
        this.sfx = ctx.createGain();
        this.sfx.gain.value = 0.8;
        // reverberação: ruído com queda exponencial
        const len = ctx.sampleRate * 2.6, ir = ctx.createBuffer(2, len, ctx.sampleRate);
        for (let c = 0; c < 2; c++) {
            const d = ir.getChannelData(c);
            for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2);
        }
        const rev = this.rev = ctx.createConvolver();
        rev.buffer = ir;
        const wet = ctx.createGain();
        wet.gain.value = 0.32;
        this.music.connect(this.master);
        this.sfx.connect(this.master);
        this.music.connect(rev);
        this.sfx.connect(rev);
        rev.connect(wet).connect(this.master);

        const nb = this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
        const nd = nb.getChannelData(0);
        for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;

        const loop = (type, f, q) => {
            const s = ctx.createBufferSource();
            s.buffer = nb;
            s.loop = true;
            const fl = ctx.createBiquadFilter();
            fl.type = type;
            fl.frequency.value = f;
            fl.Q.value = q;
            const g = ctx.createGain();
            g.gain.value = 0;
            s.connect(fl).connect(g).connect(this.sfx);
            s.start();
            return { f: fl, g };
        };
        this.wind = loop('bandpass', 420, 0.6);
        this.rush = loop('highpass', 2400, 0.4);
        const hum = this.hum = ctx.createGain();
        hum.gain.value = 0;
        for (const f of [110, 165.4, 220.7]) {
            const o = ctx.createOscillator();
            o.type = 'sine';
            o.frequency.value = f;
            o.connect(hum);
            o.start();
        }
        hum.connect(this.sfx);
        this.next = ctx.currentTime + 0.1;
        this.apply();
    }

    apply() {
        if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.04);
    }
    setVolume(v) { this.volume = v; this.apply(); }
    setMuted(m) { this.muted = m; this.apply(); }
    suspend(on) { if (this.ctx) on ? this.ctx.suspend() : this.ctx.resume(); }

    setScore(name) {
        this.score = SCORES[name] || SCORES.menu;
        this.step = 0;
        this.ringNote = 0;
    }

    note(type, midi, t, dur, gain, { cut = 2400, attack = 0.01, dest = this.music, detune = 0 } = {}) {
        const { ctx } = this;
        const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
        o.type = type;
        o.frequency.value = hz(midi);
        o.detune.value = detune;
        f.type = 'lowpass';
        f.frequency.setValueAtTime(cut, t);
        f.frequency.exponentialRampToValueAtTime(Math.max(120, cut * 0.35), t + dur);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(gain, t + attack);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(f).connect(g).connect(dest);
        o.start(t);
        o.stop(t + dur + 0.05);
    }

    hit(t, freq, q, dur, gain, type = 'bandpass', dest = this.music) {
        const { ctx } = this;
        const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
        s.buffer = this.noise;
        f.type = type;
        f.frequency.value = freq;
        f.Q.value = q;
        g.gain.setValueAtTime(gain, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        s.connect(f).connect(g).connect(dest);
        s.start(t, Math.random());
        s.stop(t + dur + 0.02);
    }

    boomNote(t, f0, f1, dur, gain, dest) {
        const { ctx } = this;
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.frequency.setValueAtTime(f0, t);
        o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.7);
        g.gain.setValueAtTime(gain, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g).connect(dest);
        o.start(t);
        o.stop(t + dur + 0.02);
    }

    /** Agenda as próximas semicolcheias com 0,15 s de antecedência. */
    update(dt, { speed = 0, boost = 0, field = 0 } = {}) {
        const { ctx } = this;
        if (!ctx || ctx.state !== 'running') return;
        const now = ctx.currentTime;
        const k = Math.min(1, speed / 130);
        this.wind.g.gain.setTargetAtTime(0.02 + k * 0.2, now, 0.1);
        this.wind.f.frequency.setTargetAtTime(260 + k * 900, now, 0.12);
        this.rush.g.gain.setTargetAtTime(boost * 0.07, now, 0.12);
        this.hum.gain.setTargetAtTime(field * 0.09, now, 0.06);
        if (this.next < now - 0.5) this.next = now + 0.05;
        while (this.next < now + 0.15) this.tick(this.next);
    }

    tick(t) {
        const s = this.score, six = 60 / s.bpm / 4, i = this.step++, I = this.intensity;
        this.next = t + six;
        const bar = Math.floor(i / 16), k = i % 16;
        const scale = MODES[s.mode];
        const deg = (d, oct = 0) => s.root + scale[((d % 7) + 7) % 7] + 12 * (Math.floor(d / 7) + oct);
        const ch = s.chords[bar % 4];
        if (k === 0) {
            for (const d of [0, 2, 4, 6]) {
                this.note('sawtooth', deg(ch + d, 0), t, six * 17, 0.05, { cut: 520 + I * 900, attack: six * 3, detune: -6 });
                this.note('sawtooth', deg(ch + d, 0), t, six * 17, 0.05, { cut: 520 + I * 900, attack: six * 3, detune: 7 });
            }
        }
        if (I > 0.12) {
            const pat = [0, 2, 4, 7, 4, 2, 6, 4];
            if (i % 2 === 0 || I > 0.6) this.note('triangle', deg(ch + pat[i % 8], 2), t, six * 2.2, 0.07 + 0.03 * I, { cut: 3200 });
        }
        if (I > 0.35 && [0, 3, 6, 8, 11, 14].includes(k)) this.note('sawtooth', deg(ch, -1), t, six * 2, 0.2, { cut: 420 + 500 * I });
        if (I > 0.45) {
            if (k === 0 || k === 8 || (I > 0.75 && k === 11)) this.boomNote(t, 120, 42, 0.32, 0.55, this.music);
            if (k === 4 || k === 12) this.hit(t, 1500, 0.7, 0.16, 0.22);
            if (I > 0.65 && k % 2 === 0) this.hit(t, 8200, 1.2, 0.04, 0.09, 'highpass');
        }
        if (I > 0.55 && bar % 4 !== 3) {
            const n = s.lead[k];
            if (n >= 0) {
                this.note('sawtooth', deg(ch + n, 1), t, six * 5, 0.1, { cut: 2600, attack: 0.05, detune: 5 });
                this.note('square', deg(ch + n, 1), t, six * 5, 0.035, { cut: 1800, attack: 0.05, detune: -5 });
            }
        }
    }

    play(name, k = 1) {
        const { ctx } = this;
        if (!ctx || ctx.state !== 'running') return;
        const t = ctx.currentTime, d = this.sfx;
        const scale = MODES[this.score.mode], root = this.score.root + 24;
        const deg = (n) => root + scale[n % 7] + 12 * Math.floor(n / 7);
        switch (name) {
            case 'ring': {
                const n = this.ringNote++ % 11;
                for (const [j, o] of [[0, 0], [1, 4]]) this.note('triangle', deg(n + o), t + j * 0.06, 0.8, 0.22, { cut: 6000, dest: d });
                this.note('sine', deg(n) + 12, t, 1.1, 0.12, { cut: 9000, dest: d });
                break;
            }
            case 'spark': for (let i = 0; i < 4; i++) this.note('sine', deg(i * 2 + 2), t + i * 0.045, 0.45, 0.16, { cut: 8000, dest: d }); break;
            case 'pulse':
                this.boomNote(t, 900, 180, 0.22, 0.22, d);
                this.hit(t, 2600, 1.4, 0.18, 0.16, 'bandpass', d);
                break;
            case 'boost': this.hit(t, 700, 0.5, 0.7, 0.5, 'lowpass', d); this.boomNote(t, 90, 34, 0.7, 0.6, d); break;
            case 'hit': this.hit(t, 420, 0.7, 0.35, 0.6 * k, 'lowpass', d); this.boomNote(t, 180, 50, 0.3, 0.45 * k, d); break;
            case 'reflect': this.note('square', deg(7), t, 0.35, 0.12, { cut: 5000, dest: d }); this.note('sine', deg(11), t, 0.7, 0.24, { cut: 9000, dest: d }); break;
            case 'explode': this.hit(t, 620, 0.4, 1.1, 0.8 * k, 'lowpass', d); this.boomNote(t, 110, 26, 1.1, 0.9 * k, d); break;
            case 'swing': this.hit(t, 1200, 1.1, 0.16, 0.24, 'bandpass', d); break;
            case 'dodge': this.hit(t, 3200, 0.8, 0.3, 0.26, 'bandpass', d); this.boomNote(t, 420, 160, 0.22, 0.12, d); break;
            case 'thunder':
                this.hit(t, 1400, 0.3, 0.5, 0.5, 'lowpass', d);
                for (let i = 0; i < 5; i++) this.hit(t + 0.1 + i * 0.32, 160 - i * 14, 0.5, 1.5, 0.75 - i * 0.11, 'lowpass', d);
                break;
            case 'power': for (let i = 0; i < 7; i++) this.note('triangle', deg(i), t + i * 0.09, 1, 0.17, { cut: 5200, dest: d }); this.boomNote(t, 60, 120, 1, 0.3, d); break;
            case 'warn': this.note('square', deg(3) - 12, t, 0.16, 0.08, { cut: 1600, dest: d }); this.note('square', deg(3) - 12, t + 0.2, 0.16, 0.08, { cut: 1600, dest: d }); break;
            case 'radio': this.hit(t, 1900, 3, 0.06, 0.12, 'bandpass', d); break;
            case 'win': [0, 2, 4, 7, 9, 11, 14].forEach((n, i) => this.note('sawtooth', deg(n) - 12, t + i * 0.11, 1.8, 0.09, { cut: 3800, attack: 0.03, dest: d })); break;
            case 'ui': this.note('sine', deg(4), t, 0.12, 0.12, { cut: 5000, dest: d }); break;
        }
    }
}
