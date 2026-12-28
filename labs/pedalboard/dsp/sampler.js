// O instrumentista: toca as gravações nota a nota, com uma voz por corda.
//
// A gravação mais próxima da casa pedida é lida com interpolação cúbica. Bend,
// vibrato e slide mudam a velocidade de leitura, como a corda faria. Abafado,
// nota morta, ligado e harmônico saem da mesma gravação, por filtro e envelope.

import { Biquad, Delay, OnePole, clamp } from './base.js';

export const TUNINGS = {
    guitarra: { std: [40, 45, 50, 55, 59, 64], drop: [38, 45, 50, 55, 59, 64], half: [39, 44, 49, 54, 58, 63], dstd: [38, 43, 48, 53, 57, 62], dropc: [36, 43, 48, 53, 57, 62] },
    baixo: { std: [28, 33, 38, 43], drop: [26, 33, 38, 43], half: [27, 32, 37, 42], dstd: [26, 31, 36, 41] },
    violao: { std: [40, 45, 50, 55, 59, 64], drop: [38, 45, 50, 55, 59, 64], half: [39, 44, 49, 54, 58, 63], open: [38, 43, 50, 55, 59, 62] }
};

class Voice {
    constructor(fs) {
        this.fs = fs; this.on = false;
        this.lp = new Biquad(); this.comb = new Delay(fs / 20); this.hp = new OnePole(180, fs);
    }
    start({ sample, note, midi, vel, art, gain, soft }) {
        const { fs } = this;
        this.data = sample; this.note = note; this.midi = this.goal = midi; this.glide = 0;
        this.bend = this.bendTo = 0; this.vib = 0; this.phase = 0; this.age = 0;
        this.pos = (note.at ?? 0) + (art === 'hammer' ? .014 * fs : 0);
        this.pass = 1;
        this.amp = gain * (art === 'hammer' ? .62 : 1);
        this.env = art === 'hammer' ? .15 : 1;
        this.rise = art === 'hammer' ? 1 / (.006 * fs) : 0;
        this.fall = 1; this.drop = 1;
        this.art = art; this.filter = false;
        if (art === 'mute') {
            this.filter = true;
            this.lp.set('lp', 420 + 1500 * vel, .75, 0, fs);
            this.drop = Math.exp(-1 / (fs * (.05 + 2.8 / (midi + 8))));
        } else if (art === 'dead') {
            this.filter = true;
            this.lp.set('lp', 2100, .6, 0, fs);
            this.drop = Math.exp(-1 / (fs * .014));
        } else if (soft < 1) {
            this.filter = true;
            this.lp.set('lp', 1500 + 9000 * soft * soft, .6, 0, fs);
        }
        this.lp.clear(); this.comb.clear();
        this.on = true;
    }
    release(ms) { this.fall = Math.exp(-5 / (this.fs * ms / 1000)); }
    render(out, n) {
        const { data, note, fs } = this, loop = note.ls !== undefined, ls = note.lsf, le = note.lef, w = note.w;
        const base = Math.pow(2, (-note.n - note.c / 100) / 12);
        for (let i = 0; i < n; i++) {
            if (this.glide) { const d = this.goal - this.midi; if (Math.abs(d) <= Math.abs(this.glide)) { this.midi = this.goal; this.glide = 0; } else this.midi += this.glide; }
            if ((this.age & 15) === 0) {
                this.bend += .03 * (this.bendTo - this.bend);
                this.phase += 5.4 * 16 / fs;
                this.rate = base * Math.pow(2, (this.midi + this.bend + this.vib * (.5 - .5 * Math.cos(6.2832 * this.phase))) / 12);
            }
            const k = this.pos | 0, f = this.pos - k;
            if (k + 2 >= data.length) { this.on = false; break; }
            const y0 = data[k - 1] || 0, y1 = data[k], y2 = data[k + 1], y3 = data[k + 2];
            let y = ((((y3 - y0) * .5 + 1.5 * (y1 - y2)) * f + y0 - 2.5 * y1 + 2 * y2 - .5 * y3) * f + .5 * (y2 - y0)) * f + y1;
            if (loop && this.pos > le - w) {
                // Fusão entre o fim do laço e o começo, com o decaimento medido.
                const g = (this.pos - (le - w)) / w, p = this.pos - (le - ls), j = p | 0;
                const z = data[j] + (p - j) * (data[j + 1] - data[j]);
                y = y * (1 - g) + z * g * note.k;
                if (this.pos >= le) { this.pos -= le - ls; this.pass *= note.k; }
            }
            this.pos += this.rate;
            if (this.rise && this.env < 1) this.env = Math.min(1, this.env + this.rise);
            this.env *= this.fall * this.drop;
            y *= this.amp * this.pass * this.env;
            if (this.filter) y = this.lp.tick(y);
            if (this.art === 'harm') {
                // Tocar no meio da corda anula os harmônicos ímpares: soma com meio período.
                this.comb.push(y);
                y = (y + this.comb.read(.5 * fs / (440 * Math.pow(2, (this.midi - 69) / 12)))) * .8;
            }
            out[i] += y;
            this.age++;
        }
        if (this.env * this.pass < 2e-5) this.on = false;
    }
}

export class Sampler {
    constructor(fs) {
        this.fs = fs;
        this.voices = Array.from({ length: 14 }, () => new Voice(fs));
        this.held = new Array(6).fill(null);
        this.bank = null;
        this.turn = 0;
        this.scale = .8; this.volume = 1;
        this.tone = [new OnePole(16000, fs), new OnePole(16000, fs)];
        this.open = TUNINGS.guitarra.std;
    }
    // bank: { notes, data }, com as amostras já na taxa do contexto.
    load(bank, { open, scale }) {
        for (const v of this.voices) v.on = false;
        this.held.fill(null);
        for (const n of bank.notes) {
            n.lsf = n.ls * this.fs; n.lef = n.le * this.fs; n.w = .045 * this.fs;
        }
        this.bank = bank; this.open = open; this.scale = scale;
        this.layers = Math.max(...bank.notes.map(n => n.v)) + 1;
        this.perString = bank.notes.some(n => n.s >= 0);
    }
    // Volume e tom do instrumento: o tom é um passa-baixa que fecha como o capacitor.
    knobs({ volume, tone }) { this.volume = volume * volume; for (const t of this.tone) t.set(700 * Math.pow(26, tone), this.fs); }
    choose(string, midi, vel) {
        const layer = this.layers < 2 ? 0 : this.layers < 3 ? +(vel > .55) : (vel > .5) + (vel > .85);
        let a = null, b = null, da = 99, db = 99;
        for (const n of this.bank.notes) {
            if (n.v !== layer || (this.perString && n.s !== string)) continue;
            const d = Math.abs(n.n - midi) + (n.n > midi ? .1 : 0);
            if (d < da) { b = a; db = da; a = n; da = d; } else if (d < db) { b = n; db = d; }
        }
        // Reveza entre as duas gravações mais próximas para não soar repetido.
        this.turn++;
        return b && db < 2.6 && this.turn & 1 ? b : a;
    }
    play({ s = 0, f = 0, v = .8, art = '', midi }) {
        if (!this.bank) return;
        midi ??= this.open[s] + f;
        const old = this.held[s];
        if (old?.on && (art === 'slide' || art === 'legato')) {
            old.goal = midi; old.glide = (midi - old.midi) / (this.fs * (art === 'slide' ? .09 : .012)) || 0; old.fall = 1;
            return;
        }
        const note = this.choose(s, midi, v);
        if (!note) return;
        if (old?.on) old.release(art === 'hammer' ? 5 : 9);
        const voice = this.voices.find(x => !x.on) || this.voices.reduce((x, y) => x.age > y.age ? x : y);
        voice.start({ sample: this.bank.data[note.i], note, midi, vel: v, art, gain: note.g * this.scale * (.22 + .78 * Math.pow(v, 1.6)) * (art === 'mute' ? 1.15 : 1), soft: this.layers > 1 ? 1 : clamp(.35 + v, 0, 1) });
        this.held[s] = voice;
    }
    stop(s, ms = 70) { const v = this.held[s]; if (v?.on) v.release(ms); this.held[s] = null; }
    all(ms = 120) { for (let s = 0; s < 6; s++) this.stop(s, ms); }
    bend(s, semis) { const v = this.held[s]; if (v) v.bendTo = semis; }
    vibrato(s, depth) { const v = this.held[s]; if (v) v.vib = depth; }
    render(out, n) {
        for (const v of this.voices) if (v.on) v.render(out, n);
        const [a, b] = this.tone;
        for (let i = 0; i < n; i++) out[i] = b.lp(a.lp(out[i])) * this.volume;
    }
}
