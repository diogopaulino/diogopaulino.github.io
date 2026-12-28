// Dinâmica, filtros e altura: compressor, portão, wah, equalizador, oitava.

import { Biquad, Delay, OnePole, Smooth, db } from './base.js';

// Compressor OTA: o detector lê a própria saída (realimentado), por isso o ataque
// respira com a palheta. `blend` soma o sinal seco (compressão paralela).
export class Aperto {
    constructor(fs) { this.fs = fs; this.env = 0; this.hp = new OnePole(30, fs); this.tilt = new OnePole(2600, fs); }
    set(k) {
        this.drive = 1.5 + 38 * k.sustain * k.sustain;
        this.att = 1 - Math.exp(-1 / (this.fs * (.0008 + .03 * k.attack * k.attack)));
        this.rel = 1 - Math.exp(-1 / (this.fs * .16));
        this.level = 2 * k.level * k.level;
        this.blend = k.blend;
        this.makeup = 1 + 2.6 * k.sustain;
    }
    process(buf, n) {
        for (let i = 0; i < n; i++) {
            const dry = buf[i], x = this.hp.hp(dry), gain = 1 / (1 + this.env * this.drive * 3);
            let wet = x * gain * this.makeup;
            const level = Math.abs(wet);
            this.env += (level > this.env ? this.att : this.rel) * (level - this.env);
            // O OTA perde um pouco de brilho quando fecha o ganho.
            const dull = this.tilt.lp(wet);
            wet = dull + (wet - dull) * (.55 + .45 * gain);
            buf[i] = (wet * this.blend + dry * (1 - this.blend)) * this.level;
        }
    }
}

// Portão de ruído. O detector ouve o instrumento limpo, antes da distorção.
export class Portao {
    constructor(fs) { this.fs = fs; this.env = 0; this.g = 0; this.open = false; this.hold = 0; }
    set(k) {
        this.on = db(-78 + 48 * k.thresh);
        this.off = this.on * .5;
        this.rel = 1 - Math.exp(-1 / (this.fs * (.008 + .35 * k.release * k.release)));
        this.floor = db(-90 * k.depth);
    }
    process(buf, n, side) {
        const src = side || buf;
        for (let i = 0; i < n; i++) {
            const a = Math.abs(src[i]);
            this.env = a > this.env ? a : this.env * (1 - 45 / this.fs);
            if (this.env > this.on) { this.open = true; this.hold = this.fs * .02; } else if (this.env < this.off && --this.hold < 0) this.open = false;
            this.g += this.open ? (1 - this.g) * .02 : (this.floor - this.g) * this.rel;
            buf[i] *= this.g;
        }
    }
}

// Filtro de estado variável (topologia de Zavalishin): estável girando rápido.
class Svf {
    constructor(fs) { this.fs = fs; this.a = this.b = 0; }
    tick(x, freq, q) {
        const g = Math.tan(Math.PI * Math.min(freq, this.fs * .4) / this.fs), k = 1 / q;
        const hp = (x - (k + g) * this.a - this.b) / (1 + g * (g + k));
        const bp = g * hp + this.a, lp = g * bp + this.b;
        this.a = g * hp + bp;
        this.b = g * bp + lp;
        this.hp = hp; this.lp = lp;
        return this.bp = bp;
    }
}

// Wah de indutor: o pedal leva a ressonância de 380 Hz a 2,3 kHz e o Q cai
// conforme sobe, como no circuito com indutor de 500 mH.
export class Uaua {
    constructor(fs) { this.svf = new Svf(fs); this.pos = new Smooth(.5, 12, fs); this.fs = fs; this.phase = 0; this.body = new OnePole(90, fs); }
    set(k) { this.pos.to(k.pedal); this.q = 3 + 7 * k.q; this.auto = k.auto; this.rate = .3 * Math.pow(20, k.rate); this.level = .5 + k.level; }
    process(buf, n) {
        for (let i = 0; i < n; i++) {
            let p = this.pos.next();
            if (this.auto > .5) {
                this.phase += this.rate / this.fs;
                p = .5 - .5 * Math.cos(2 * Math.PI * this.phase);
            }
            const freq = 380 * Math.pow(6.1, p), q = this.q * (1.15 - .5 * p);
            const x = this.body.hp(buf[i]), y = this.svf.tick(x, freq, q);
            const out = (y * 2.3 + this.svf.lp * .28) * this.level;
            buf[i] = out / Math.sqrt(1 + out * out * .04);
        }
    }
}

// Filtro de envelope: a força do toque abre o filtro.
export class Boca {
    constructor(fs) { this.fs = fs; this.svf = new Svf(fs); this.env = 0; }
    set(k) {
        this.sens = 2 + 40 * k.sens * k.sens;
        this.q = 1.5 + 9 * k.q;
        this.decay = 1 - Math.exp(-1 / (this.fs * (.04 + .5 * k.decay)));
        this.base = 90 + 500 * k.range;
        this.span = 3.2 + 1.6 * k.range;
        this.down = k.dir > .5;
        this.mix = k.mix;
    }
    process(buf, n) {
        const att = 1 - Math.exp(-1 / (this.fs * .004));
        for (let i = 0; i < n; i++) {
            const x = buf[i], a = Math.abs(x) * this.sens;
            this.env += (a > this.env ? att : this.decay) * (a - this.env);
            const e = Math.min(1, this.env / (1 + this.env * .4)), t = this.down ? 1 - e : e;
            this.svf.tick(x, this.base * Math.pow(2, this.span * t), this.q);
            const wet = this.svf.lp * .9 + this.svf.bp * .7;
            buf[i] = x * (1 - this.mix) + wet * this.mix * 1.3;
        }
    }
}

export const EQ_BANDS = [63, 125, 250, 500, 1000, 2000, 4000, 8000];
export class Regua {
    constructor(fs) { this.fs = fs; this.f = EQ_BANDS.map(() => new Biquad()); this.dc = new OnePole(10, fs); }
    set(k) {
        this.f.forEach((f, i) => f.set('peak', EQ_BANDS[i], 1.1, (k['b' + i] - .5) * 30, this.fs));
        this.level = db((k.level - .5) * 30);
    }
    process(buf, n) {
        for (const f of this.f) f.run(buf, n);
        // A bateria de 9 V é o teto do circuito.
        for (let i = 0; i < n; i++) { const x = buf[i] * this.level; buf[i] = this.dc.hp(x / Math.sqrt(1 + x * x / 81)); }
    }
}

// Oitavador analógico: um divisor vira a polaridade da própria nota a cada ciclo,
// então o timbre do instrumento sobrevive uma e duas oitavas abaixo.
export class Porao {
    constructor(fs) {
        this.fs = fs;
        this.track = [new Biquad(), new Biquad()];
        this.dc = new OnePole(35, fs);
        this.smooth = [new Biquad(), new Biquad()];
        this.peak = this.low = 0;
        this.one = this.two = 1;
        this.a = this.b = 1;
        this.armed = false;
    }
    set(k) {
        this.dry = k.dry * k.dry * 1.4; this.g1 = k.oct1 * k.oct1 * 2; this.g2 = k.oct2 * k.oct2 * 2;
        this.track[0].set('lp', 260 + 380 * k.range, .8, 0, this.fs);
        this.track[1].set('lp', 260 + 380 * k.range, .8, 0, this.fs);
        this.smooth[0].set('lp', 700, .7, 0, this.fs);
        this.smooth[1].set('lp', 420, .7, 0, this.fs);
    }
    process(buf, n) {
        const fall = 1 - 14 / this.fs;
        for (let i = 0; i < n; i++) {
            const x = buf[i], t = this.track[1].tick(this.track[0].tick(this.dc.hp(x)));
            this.peak = Math.max(this.peak * fall, t);
            this.low = Math.min(this.low * fall, t);
            // Comparador com histerese: conta um ciclo por pico positivo.
            if (this.armed && t > this.peak * .7 && this.peak > .0015) {
                this.armed = false;
                this.one = -this.one;
                if (this.one > 0) this.two = -this.two;
            } else if (t < this.low * .4) this.armed = true;
            this.a += .06 * (this.one - this.a);
            this.b += .04 * (this.two - this.b);
            buf[i] = x * this.dry + this.smooth[0].tick(t * this.a) * this.g1 + this.smooth[1].tick(t * this.a * this.b) * this.g2;
        }
    }
}

// Mudança de altura no tempo: duas cabeças de leitura. Quando uma chega ao fim da
// janela, salta para o ponto de maior semelhança, sem o tremor do método simples.
export class Shifter {
    constructor(fs, ms = 45) {
        this.fs = fs;
        this.max = Math.round(fs * ms / 1000);
        this.line = new Delay(this.max * 3);
        this.pos = this.max * .5;
        this.next = 0;
        this.fade = 1;
        this.len = Math.round(fs * .006);
        this.ratio = 1;
    }
    find(from, to) {
        // Procura em [from, to] o atraso mais parecido com o trecho atual.
        const span = 96, step = 3;
        let best = from, score = -Infinity;
        for (let d = from; d <= to; d += 4) {
            let dot = 0, e = 1e-9;
            for (let i = 0; i < span; i++) {
                const a = this.line.at(this.pos + i * step | 0), b = this.line.at(d + i * step);
                dot += a * b; e += b * b;
            }
            const s = dot / Math.sqrt(e);
            if (s > score) { score = s; best = d; }
        }
        return best;
    }
    tick(x) {
        this.line.push(x);
        const drift = 1 - this.ratio, lo = 40, hi = this.max;
        this.pos += drift;
        if (this.fade >= 1) {
            if (this.pos < lo + this.len * Math.abs(drift) && drift < 0) this.jump(this.find(hi * .45 | 0, hi));
            else if (this.pos > hi && drift > 0) this.jump(this.find(lo, hi * .55 | 0));
        }
        let y = this.line.read(Math.max(1, this.pos));
        if (this.fade < 1) {
            this.old += drift;
            const g = .5 - .5 * Math.cos(Math.PI * this.fade);
            y = y * g + this.line.read(Math.max(1, this.old)) * (1 - g);
            this.fade += 1 / this.len;
        }
        return y;
    }
    jump(to) { this.old = this.pos; this.pos = to; this.fade = 0; }
}

// Salto: intervalo fixo ou varrido pelo pedal, mais uma voz levemente desafinada.
export class Salto {
    constructor(fs) { this.voice = new Shifter(fs); this.semi = new Smooth(0, 18, fs); }
    set(k) { this.semi.to(k.interval * k.pedal); this.mix = k.mix; }
    process(buf, n) {
        for (let i = 0; i < n; i++) {
            this.voice.ratio = Math.pow(2, this.semi.next() / 12);
            const wet = this.voice.tick(buf[i]);
            buf[i] = buf[i] * (1 - this.mix) + wet * this.mix;
        }
    }
}

export class Mudo {
    set(k) { this.mute = k.mute > .5; this.g ??= 1; }
    process(buf, n) {
        for (let i = 0; i < n; i++) { this.g += .005 * ((this.mute ? 0 : 1) - this.g); buf[i] *= this.g; }
    }
}
