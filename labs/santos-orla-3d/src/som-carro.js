/**
 * Som do volante, todo sintetizado: motor, pneu, batida, sirene e rádio.
 *
 * Motor de 4 cilindros: a explosão acontece 2 vezes por volta, f = rpm / 30. Três osciladores
 *   (f/2, f e 1,5·f) passam por um filtro que abre com a carga; o ruído de admissão soma no topo.
 * Sirene: varredura de 650 a 1450 Hz em 1,4 s (lenta) ou 0,32 s (rápida, a menos de 25 m).
 * Rádio: três estações com música gerada na hora. Um agendador escreve as notas 0,2 s à frente, em
 *   semicolcheias; o padrão de cada estação está em `music`. Melodias sorteadas numa escala
 *   pentatônica, sem copiar música existente.
 */
const mtof = (m) => 440 * 2 ** ((m - 69) / 12);

export const STATIONS = [
    { name: 'Canal 3 FM', style: 'bossa', bpm: 124, root: 57, chords: [[0, 3, 7, 10], [5, 8, 12, 15], [7, 10, 14, 17], [0, 3, 7, 10]] },
    { name: 'Rádio Emissário', style: 'baile', bpm: 130, root: 45, chords: [[0, 7, 12], [0, 7, 12], [3, 10, 15], [-2, 5, 10]] },
    { name: 'Surf Quebra-Mar', style: 'surf', bpm: 152, root: 52, chords: [[0, 7, 12, 15], [-4, 3, 8, 12], [-2, 5, 10, 14], [0, 7, 12, 15]] }
];
const SCALE = [0, 3, 5, 7, 10, 12, 15];

export class CarSound {
    constructor(audio) {
        this.audio = audio;
        this.station = 0;     // STATIONS.length = desligado
        this.sirenAt = 0;
    }

    build() {
        const { ctx, master, noise } = this.audio;
        this.ctx = ctx;
        const gain = (v, to) => {
            const g = ctx.createGain();
            g.gain.value = v;
            g.connect(to);
            return g;
        };
        this.engine = gain(0, master);
        this.tone = ctx.createBiquadFilter();
        this.tone.type = 'lowpass';
        this.tone.frequency.value = 400;
        this.tone.connect(this.engine);
        this.osc = [[0.5, 'sawtooth', 0.5], [1, 'square', 0.2], [1.5, 'sawtooth', 0.14]].map(([k, type, v]) => {
            const o = ctx.createOscillator();
            o.type = type;
            o.connect(gain(v, this.tone));
            o.start();
            return [o, k];
        });
        const loop = (type, freq, q) => {
            const src = ctx.createBufferSource();
            src.buffer = noise;
            src.loop = true;
            const f = ctx.createBiquadFilter();
            f.type = type;
            f.frequency.value = freq;
            f.Q.value = q;
            const g = gain(0, master);
            src.connect(f).connect(g);
            src.start();
            return { g: g.gain, f: f.frequency };
        };
        this.intake = loop('bandpass', 900, 0.6);
        this.skid = loop('bandpass', 1500, 5);
        this.roll = loop('lowpass', 240, 0.4);
        this.siren = ctx.createOscillator();
        this.siren.type = 'triangle';
        this.sirenPan = ctx.createStereoPanner();
        this.sirenGain = gain(0, this.sirenPan);
        this.sirenPan.connect(master);
        this.siren.connect(this.sirenGain);
        this.siren.start();
        this.radio = gain(0, master);
        this.dash = ctx.createBiquadFilter();
        this.dash.type = 'highpass';
        this.dash.frequency.value = 130;
        this.dash.connect(this.radio);
        this.tick = 0;
        this.nextNote = 0;
    }

    get on() {
        const { audio } = this;
        if (!audio.started || !audio.enabled || audio.ctx?.state !== 'running') return false;
        if (!this.ctx) this.build();
        return true;
    }

    /** `car`: solto dirigido ou null; `siren`: { d, pan } da viatura mais próxima ou null. */
    update(car, siren) {
        if (!this.on) return;
        const t = this.ctx.currentTime;
        const set = (p, v, k = 0.05) => p.setTargetAtTime(v, t, k);
        const v = car?.v;
        set(this.engine.gain, v && !v.off ? 0.05 + 0.075 * v.load + 0.02 * Math.min(1, v.rpm / 5000) : 0, 0.08);
        if (v) {
            const f = Math.max(20, v.rpm / 30) * (car.kind === 3 ? 0.5 : 1);
            for (const [o, k] of this.osc) set(o.frequency, f * k, 0.03);
            set(this.tone.frequency, 260 + v.rpm * 0.16 + v.load * 900);
            set(this.intake.f, 500 + v.rpm * 0.22);
        }
        const paved = v && (v.surface === 'road' || v.surface === 'paved');
        set(this.intake.g, v ? v.load * 0.05 : 0);
        set(this.skid.g, paved ? Math.max(0, v.slip - 0.25) * 0.42 : 0);
        if (v) set(this.skid.f, 1150 + v.speed * 22);
        set(this.roll.g, v ? Math.min(1, v.speed / 30) * (paved ? 0.24 : 0.6) : 0);
        set(this.sirenGain.gain, siren ? 0.13 / (1 + (siren.d / 26) ** 2) : 0, 0.12);
        if (siren) {
            set(this.sirenPan.pan, siren.pan * 0.8);
            if (t > this.sirenAt) {
                const T = siren.d < 25 ? 0.32 : 1.4;
                const { frequency } = this.siren;
                frequency.cancelScheduledValues(t);
                frequency.setValueAtTime(650, t);
                frequency.linearRampToValueAtTime(1450, t + T * 0.5);
                frequency.linearRampToValueAtTime(650, t + T);
                this.sirenAt = t + T;
            }
        }
        const playing = v && !v.off && this.station < STATIONS.length;
        set(this.radio.gain, playing ? 0.34 : 0, 0.15);
        if (playing) this.music(STATIONS[this.station], t);
        else this.nextNote = 0;
    }

    /** Próxima estação; devolve o nome para o painel. */
    tune() {
        this.station = (this.station + 1) % (STATIONS.length + 1);
        this.tick = this.nextNote = 0;
        return STATIONS[this.station]?.name ?? 'Rádio desligado';
    }

    note(type, freq, t, dur, peak, cut = 0) {
        const { ctx } = this;
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = type;
        o.frequency.value = freq;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(peak, t + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        if (cut) {
            const f = ctx.createBiquadFilter();
            f.type = 'lowpass';
            f.frequency.value = cut;
            o.connect(f).connect(g);
        } else o.connect(g);
        g.connect(this.dash);
        o.start(t);
        o.stop(t + dur + 0.02);
        return o;
    }

    hit(t, dur, peak, freq, type = 'highpass', to = this.dash) {
        const { ctx } = this;
        const s = ctx.createBufferSource();
        const f = ctx.createBiquadFilter();
        const g = ctx.createGain();
        s.buffer = this.audio.noise;
        f.type = type;
        f.frequency.value = freq;
        g.gain.setValueAtTime(Math.max(0.0002, peak), t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        s.connect(f).connect(g).connect(to);
        s.start(t, Math.random() * 2);
        s.stop(t + dur + 0.02);
    }

    kick(t, peak) {
        this.note('sine', 120, t, 0.2, peak).frequency.exponentialRampToValueAtTime(44, t + 0.12);
    }

    music(st, now) {
        const step = 15 / st.bpm;
        if (!this.nextNote || this.nextNote < now - 0.3) this.nextNote = now + 0.05;
        while (this.nextNote < now + 0.2) {
            const t = this.nextNote;
            const i = this.tick % 16;
            const bar = Math.floor(this.tick / 16);
            const chord = st.chords[bar % st.chords.length];
            const sung = Math.floor(bar / 4) % 2 === 1;
            if (i === 0 && bar % 4 === 0) this.line = Array.from({ length: 16 }, () => (Math.random() < 0.42 ? SCALE[Math.floor(Math.random() * SCALE.length)] : null));
            if (st.style === 'bossa') {
                if (i % 2 === 0) this.hit(t, 0.03, i % 4 ? 0.03 : 0.05, 7000);
                if ([0, 6, 8, 14].includes(i)) this.note('sine', mtof(st.root - 24 + chord[i % 8 ? 2 : 0]), t, 0.34, 0.34);
                if ([0, 3, 6, 10, 12].includes(i)) chord.forEach((n) => this.note('triangle', mtof(st.root + n), t, 0.26, 0.07, 1900));
                if ([3, 6, 12].includes(i)) this.note('square', 1650, t, 0.03, 0.03);
            } else if (st.style === 'baile') {
                if ([0, 3, 6, 11].includes(i)) this.kick(t, 0.6);
                if ([4, 7, 12, 14].includes(i)) this.hit(t, 0.09, 0.2, 1700, 'bandpass');
                if ([3, 6, 10, 13].includes(i)) this.note('triangle', i % 2 ? 330 : 262, t, 0.1, 0.22);
                if (i % 8 === 0) this.note('sawtooth', mtof(st.root - 12 + chord[0]), t, 0.42, 0.2, 420);
            } else {
                if (i % 8 === 0 || i === 10) this.kick(t, 0.5);
                if (i % 8 === 4) this.hit(t, 0.12, 0.26, 1500);
                if (i % 2 === 0) this.hit(t, 0.04, 0.06, 6000);
                if (i % 2 === 0) this.note('sawtooth', mtof(st.root - 12 + chord[0]), t, 0.18, 0.18, 700);
                if (i % 4 === 2) chord.forEach((n) => this.note('sawtooth', mtof(st.root + 12 + n), t, 0.14, 0.035, 2600));
            }
            const n = sung ? this.line?.[i] : null;
            if (n != null) this.note(st.style === 'surf' ? 'sawtooth' : 'triangle', mtof(st.root + 12 + n + chord[0]), t, 0.3, 0.12, 2800);
            this.tick++;
            this.nextNote += step;
        }
    }

    /** Batida de `v` m/s a `d` m. */
    crash(v, d = 0) {
        if (!this.on) return;
        const t = this.ctx.currentTime;
        const k = Math.min(1, v / 14) / (1 + d / 14);
        const { master } = this.audio;
        this.hit(t, 0.16 + k * 0.3, 0.7 * k, 900, 'lowpass', master);
        if (v > 5) this.hit(t + 0.03, 0.5, 0.22 * k, 3200, 'highpass', master);
    }

    thud(k = 0.3) {
        if (this.on) this.hit(this.ctx.currentTime, 0.09, 0.4 * k, 420, 'lowpass', this.audio.master);
    }

    /** Madeira, plástico ou vidro se partindo a `d` m. */
    snap(glass, v, d = 0) {
        if (!this.on) return;
        const t = this.ctx.currentTime;
        const k = Math.min(1, 0.35 + v / 20) / (1 + d / 14);
        const { master } = this.audio;
        this.hit(t, 0.12, 0.7 * k, 620, 'lowpass', master);
        for (let i = 0; i < 4; i++) this.hit(t + 0.02 + i * (0.035 + Math.random() * 0.04), glass ? 0.09 : 0.05, (0.34 - i * 0.06) * k, glass ? 4200 + i * 900 : 1300 + i * 420, glass ? 'highpass' : 'bandpass', master);
    }

    /** Tiro a `d` m: estalo, corpo grave e a cauda que volta dos prédios. */
    shot(id, d = 0) {
        if (!this.on) return;
        const t = this.ctx.currentTime + d / 340;
        const k = { pistola: 0.75, metralha: 0.5, espingarda: 1.1 }[id] / (1 + d / 22);
        const { master } = this.audio;
        this.hit(t, 0.05, 0.8 * k, 1900, 'highpass', master);
        this.hit(t, id === 'espingarda' ? 0.34 : 0.17, 0.9 * k, 760, 'lowpass', master);
        this.hit(t + 0.07, 0.7, 0.13 * k, 520, 'lowpass', master);
    }

    boom(d = 0) {
        if (!this.on) return;
        const t = this.ctx.currentTime + d / 340;
        const k = 1 / (1 + d / 45);
        const { master } = this.audio;
        this.hit(t, 1.5, k, 190, 'lowpass', master);
        this.hit(t, 0.3, 0.7 * k, 1100, 'lowpass', master);
        this.hit(t + 0.2, 2.4, 0.3 * k, 380, 'lowpass', master);
    }

    ping(d = 0) { if (this.on) this.hit(this.ctx.currentTime, 0.09, 0.2 / (1 + d / 14), 3400, 'bandpass', this.audio.master); }
    click() { if (this.on) this.hit(this.ctx.currentTime, 0.03, 0.22, 2600, 'bandpass', this.audio.master); }
    whoosh() { if (this.on) this.hit(this.ctx.currentTime, 0.13, 0.12, 700, 'bandpass', this.audio.master); }
    reload(s = 1) {
        if (!this.on) return;
        const t = this.ctx.currentTime;
        for (const at of [0.05, s * 0.55, s * 0.85]) this.hit(t + at, 0.05, 0.24, 2100, 'bandpass', this.audio.master);
    }

    door() {
        if (!this.on) return;
        const t = this.ctx.currentTime;
        this.hit(t, 0.05, 0.16, 1800, 'bandpass', this.audio.master);
        this.hit(t + 0.22, 0.12, 0.5, 320, 'lowpass', this.audio.master);
    }

    cash() {
        if (!this.on) return;
        const t = this.ctx.currentTime;
        [1318, 1760, 2637].forEach((f, i) => this.audio._tone('sine', f, t + i * 0.06, 0.35, 0.05));
    }

    /** A retreta do último capítulo: dobrado em Fá, 16 compassos, escrito para o jogo. */
    concert() {
        if (!this.on) return;
        const beat = 60 / 104;
        const t0 = this.ctx.currentTime + 0.3;
        const line = [[65, 1], [69, 0.5], [72, 0.5], [77, 1.5], [76, 0.5], [74, 1], [72, 1], [69, 2], [70, 1], [74, 0.5], [77, 0.5], [79, 1.5], [77, 0.5], [76, 1], [74, 1], [72, 2],
            [65, 1], [69, 0.5], [72, 0.5], [81, 1.5], [79, 0.5], [77, 1], [74, 1], [70, 1], [72, 1], [69, 1], [67, 1], [65, 3]];
        let at = 0;
        for (const [n, d] of line) {
            this.audio._tone('sawtooth', mtof(n), t0 + at * beat, d * beat * 1.05, 0.05, 1900);
            this.audio._tone('triangle', mtof(n - 12), t0 + at * beat, d * beat * 1.05, 0.05, 1200);
            at += d;
        }
        const bass = [41, 41, 46, 41, 46, 43, 48, 48, 41, 41, 46, 46, 46, 41, 48, 41];
        for (let i = 0; i * 2 < at; i++) {
            this.audio._tone('sawtooth', mtof(bass[i % 16]), t0 + i * 2 * beat, beat * 0.8, 0.07, 500);
            for (const n of [12, 16, 19]) this.audio._tone('sawtooth', mtof(bass[i % 16] + n), t0 + (i * 2 + 1) * beat, beat * 0.35, 0.018, 1500);
        }
    }

    /** Frase curta de metais: missão cumprida (`won`) ou fracasso. */
    sting(won) {
        if (!this.on) return;
        const t = this.ctx.currentTime + 0.05;
        const seq = won ? [[0, [55, 62, 67]], [0.22, [57, 64, 69]], [0.44, [60, 67, 72, 76]]] : [[0, [52, 55, 58]], [0.35, [48, 51, 54]]];
        for (const [at, notes] of seq) for (const n of notes) this.audio._tone('sawtooth', mtof(n), t + at, at === seq.at(-1)[0] ? 1.6 : 0.24, 0.035, 1700);
    }
}
