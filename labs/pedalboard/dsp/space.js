// Modulação, ecos e ambiência. Todos trabalham em estéreo; antes do amplificador
// o motor usa só o canal esquerdo.

import { Biquad, Delay, Noise, OnePole, Smooth, lfo } from './base.js';
import { Shifter } from './tone.js';

const TAU = 2 * Math.PI;

// Fase: quatro a oito passa-tudo com FETs. O sinal seco e o girado se cancelam
// em entalhes que sobem e descem.
export class Orbita {
    constructor(fs) { this.fs = fs; this.phase = 0; this.z = [new Float64Array(8), new Float64Array(8)]; this.fb = [0, 0]; }
    set(k) { this.rate = .06 * Math.pow(130, k.rate); this.depth = k.depth; this.res = k.res * .82; this.stages = [4, 6, 8][Math.round(k.stages)]; this.mix = k.mix; }
    process(l, r, n) {
        for (let i = 0; i < n; i++) {
            this.phase += this.rate / this.fs;
            for (let c = 0; c < 2; c++) {
                const buf = c ? r : l, z = this.z[c];
                const sweep = .5 + .5 * lfo(this.phase + c * .12, 1) * this.depth;
                const t = Math.tan(Math.PI * 180 * Math.pow(18, sweep) / this.fs), a = (t - 1) / (t + 1);
                let x = buf[i] + this.fb[c] * this.res;
                for (let s = 0; s < this.stages; s++) { const y = a * x + z[s]; z[s] = x - a * y; x = y; }
                this.fb[c] = Math.tanh(x);
                buf[i] = buf[i] * (1 - this.mix * .5) + x * this.mix * .5;
            }
        }
    }
}

// Vibe: lâmpada pulsando sobre quatro fotocélulas. Cada etapa tem um capacitor
// diferente, por isso o giro é irregular, e a lâmpada acende mais rápido do que apaga.
export class Mare {
    constructor(fs) { this.fs = fs; this.phase = 0; this.lamp = 0; this.z = [new Float64Array(4), new Float64Array(4)]; this.caps = [15e-9, 220e-9, 470e-12, 4.7e-9]; }
    set(k) { this.rate = .4 * Math.pow(22, k.rate); this.depth = k.depth; this.chorus = k.mode < .5; this.level = .6 + .8 * k.level; }
    process(l, r, n) {
        for (let i = 0; i < n; i++) {
            this.phase += this.rate / this.fs;
            const light = Math.pow(.5 + .5 * Math.sin(TAU * this.phase), 1.6);
            this.lamp += (light > this.lamp ? 26 : 13) / this.fs * (light - this.lamp) * 4;
            for (let c = 0; c < 2; c++) {
                const buf = c ? r : l, z = this.z[c], lit = c ? 1 - this.lamp * .85 : this.lamp;
                const ohm = 4700 + 240e3 * Math.pow(1 - .97 * (.35 + (lit - .35) * this.depth), 3);
                let x = buf[i];
                for (let s = 0; s < 4; s++) {
                    const w = 1 / (ohm * this.caps[s] * 2 * this.fs), a = (Math.min(w, 40) - 1) / (Math.min(w, 40) + 1);
                    const y = a * x + z[s]; z[s] = x - a * y; x = y;
                }
                buf[i] = (this.chorus ? (buf[i] + x) * .62 : x) * this.level;
            }
        }
    }
}

// Chorus de balde (BBD): linha curta com filtro na entrada e na saída.
export class Coral {
    constructor(fs) {
        this.fs = fs; this.phase = 0; this.line = [new Delay(fs * .04), new Delay(fs * .04)];
        this.pre = [new Biquad(), new Biquad()].map(f => f.set('lp', 8500, .7, 0, fs));
        this.post = [new Biquad(), new Biquad()].map(f => f.set('lp', 8000, .7, 0, fs));
        this.hp = [new OnePole(90, fs), new OnePole(90, fs)];
    }
    set(k) { this.rate = .12 * Math.pow(45, k.rate); this.depth = k.depth * k.depth; this.mix = k.mix; this.voices = k.mode > .5 ? 3 : 1; }
    process(l, r, n) {
        const { fs } = this, base = .0062 * fs, wide = .0042 * fs * this.depth;
        for (let i = 0; i < n; i++) {
            this.phase += this.rate / fs;
            for (let c = 0; c < 2; c++) {
                const buf = c ? r : l, x = buf[i], line = this.line[c];
                line.push(this.pre[c].tick(x));
                let y = 0;
                for (let v = 0; v < this.voices; v++) y += line.read(base * (1 + v * .45) + wide * (1.02 + lfo(this.phase * (1 + v * .13) + v / 3 + c * .25, this.voices > 1 ? 0 : 1)));
                y = this.hp[c].hp(this.post[c].tick(y)) / Math.sqrt(this.voices);
                buf[i] = x * (1 - .3 * this.mix) + y * this.mix * .85;
            }
        }
    }
}

export class Jato {
    constructor(fs) { this.fs = fs; this.phase = 0; this.line = [new Delay(fs * .02), new Delay(fs * .02)]; this.fb = [0, 0]; this.lp = [new OnePole(9000, fs), new OnePole(9000, fs)]; this.hp = [new OnePole(120, fs), new OnePole(120, fs)]; }
    set(k) { this.rate = .04 * Math.pow(120, k.rate); this.depth = k.depth; this.manual = k.manual; this.regen = (k.regen - .5) * 1.86; this.mix = k.mix; }
    process(l, r, n) {
        const { fs } = this;
        for (let i = 0; i < n; i++) {
            this.phase += this.rate / fs;
            for (let c = 0; c < 2; c++) {
                const buf = c ? r : l, x = buf[i], sweep = .5 + .5 * lfo(this.phase + c * .2, 1);
                const d = Math.max(1.5, fs * .0005 * Math.pow(18, (1 - this.manual) * (1 - this.depth * .7) + this.depth * .7 * sweep));
                const y = this.line[c].read(d);
                this.line[c].push(Math.tanh(x + this.hp[c].hp(this.lp[c].lp(y)) * this.regen));
                buf[i] = (x + y * this.mix) * (1 - .3 * this.mix);
            }
        }
    }
}

// Trêmulo: polarização da válvula, fotocélula ou harmônico (graves e agudos alternados).
export class Pulso {
    constructor(fs) { this.fs = fs; this.phase = 0; this.cell = 0; this.low = [new OnePole(700, fs), new OnePole(700, fs)]; }
    set(k) { this.rate = .8 * Math.pow(15, k.rate); this.depth = k.depth; this.mode = Math.round(k.mode); this.pan = k.pan; this.level = .6 + .8 * k.level; }
    process(l, r, n) {
        const { fs } = this;
        for (let i = 0; i < n; i++) {
            this.phase += this.rate / fs;
            const s = Math.sin(TAU * this.phase);
            this.cell += (s > this.cell ? 60 : 24) / fs * (Math.tanh(s * 4) - this.cell) * 2;
            const wave = this.mode === 1 ? this.cell : s;
            const a = 1 - this.depth * (.5 + .5 * wave), b = 1 - this.depth * (.5 - .5 * wave);
            if (this.mode === 2) {
                const ll = this.low[0].lp(l[i]), rl = this.low[1].lp(r[i]);
                l[i] = (ll * a + (l[i] - ll) * b) * this.level * 1.2;
                r[i] = (rl * a + (r[i] - rl) * b) * this.level * 1.2;
            } else {
                l[i] *= a * this.level * (1 + this.depth * .35);
                r[i] *= (this.pan > .5 ? b : a) * this.level * (1 + this.depth * .35);
            }
        }
    }
}

// Caixa giratória: corneta e tambor com efeito Doppler, volume e brilho girando,
// e inércia diferente para acelerar e frear.
export class Ciranda {
    constructor(fs) {
        this.fs = fs; this.horn = this.drum = 0; this.hs = .8; this.ds = .7;
        this.split = new Biquad().set('lp', 800, .7, 0, fs); this.split2 = new Biquad().set('hp', 800, .7, 0, fs);
        this.hl = new Delay(fs * .01); this.dl = new Delay(fs * .01);
        this.dull = [new OnePole(2600, fs), new OnePole(2600, fs)];
    }
    set(k) { this.fast = k.speed > .5; this.depth = k.depth; this.mix = k.mix; this.drive = 1 + 4 * k.drive; }
    process(l, r, n) {
        const { fs } = this, ht = this.fast ? 6.8 : .8, dt = this.fast ? 5.9 : .67;
        for (let i = 0; i < n; i++) {
            this.hs += (ht - this.hs) / (fs * (this.fast ? .5 : .9));
            this.ds += (dt - this.ds) / (fs * (this.fast ? 2.4 : 2));
            this.horn += this.hs / fs; this.drum += this.ds / fs;
            const x = Math.tanh((l[i] + r[i]) * .5 * this.drive) / Math.sqrt(this.drive);
            this.hl.push(this.split2.tick(x)); this.dl.push(this.split.tick(x));
            for (let c = 0; c < 2; c++) {
                const buf = c ? r : l, hp = Math.sin(TAU * (this.horn + c * .25)), dp = Math.sin(TAU * (this.drum + c * .25));
                const h = this.hl.read(fs * .0009 * (1.2 + hp * this.depth)), d = this.dl.read(fs * .0006 * (1.2 + dp * this.depth));
                const away = .5 - .5 * hp, soft = this.dull[c].lp(h);
                const top = (h + (soft - h) * away * this.depth * .8) * (1 - .45 * this.depth * away);
                buf[i] = buf[i] * (1 - this.mix) + (top * 1.25 + d * (1 - .25 * this.depth * (.5 - .5 * dp))) * this.mix;
            }
        }
    }
}

// Base dos ecos: tempo com inércia (girar o botão entorta a afinação).
class Echo {
    constructor(fs, glide) {
        this.fs = fs;
        this.line = [new Delay(fs * 2.2), new Delay(fs * 2.2)];
        this.time = new Smooth(fs * .4, glide, fs);
        this.phase = 0;
    }
    base(k) { this.time.to(this.fs * k.time / 1000); this.fb = k.repeat * 1.08; this.mix = k.mix; this.modulation = k.mod ?? 0; }
}

// Eco analógico de balde: cada repetição passa por compressão, relógio lento e
// filtro, então fica mais escura e mais suja.
export class Balde extends Echo {
    constructor(fs) {
        super(fs, 160);
        this.pre = [0, 1].map(() => new Biquad());
        this.post = [0, 1].map(() => [new Biquad(), new Biquad()]);
        this.hp = [0, 1].map(() => new OnePole(110, fs));
        this.env = [0, 0]; this.dec = [0, 0];
        this.noise = new Noise(7);
    }
    set(k) {
        this.base(k);
        const f = Math.min(5200, 2100 + 950 / (k.time / 1000 + .05));
        this.pre.forEach(b => b.set('lp', f * 1.2, .7, 0, this.fs));
        this.post.forEach(p => { p[0].set('lp', f, .54, 0, this.fs); p[1].set('lp', f, 1.3, 0, this.fs); });
    }
    process(l, r, n) {
        const { fs } = this;
        for (let i = 0; i < n; i++) {
            this.phase += .55 / fs;
            const t = this.time.next();
            for (let c = 0; c < 2; c++) {
                const buf = c ? r : l, x = buf[i], d = t * (1 + c * .004 * this.modulation) + this.modulation * fs * .0019 * (1 + lfo(this.phase + c * .25, 1));
                let y = this.line[c].read(d);
                // Expansor na saída, compressor na entrada (compander 2:1).
                this.dec[c] += .002 * (Math.abs(y) - this.dec[c]);
                y = this.post[c][1].tick(this.post[c][0].tick(y)) * Math.min(2.5, this.dec[c] * 2.2 + .25);
                const send = this.hp[c].hp(x + y * this.fb);
                this.env[c] += .003 * (Math.abs(send) - this.env[c]);
                const packed = this.pre[c].tick(send) / (Math.min(2.5, Math.sqrt(this.env[c]) * 1.55 + .3));
                this.line[c].push(Math.tanh(packed) + this.noise.next() * .00006);
                buf[i] = x + y * this.mix * 1.4;
            }
        }
    }
}

// Eco de fita: três cabeças, saturação magnética, flutuação do motor (wow) e do
// cabrestante (flutter).
export class Fita extends Echo {
    constructor(fs) {
        super(fs, 320);
        this.eq = [0, 1].map(() => [new Biquad().set('peak', 110, .7, 2.5, fs), new Biquad(), new OnePole(75, fs)]);
        this.noise = new Noise(23); this.wander = new OnePole(1.1, fs); this.scrape = new OnePole(22, fs);
    }
    set(k) { this.base(k); this.drive = 1 + 3 * k.age; this.eq.forEach(e => e[1].set('lp', 7200 - 4600 * k.age, .65, 0, this.fs)); this.heads = Math.round(k.heads); this.age = k.age; }
    process(l, r, n) {
        const { fs } = this;
        for (let i = 0; i < n; i++) {
            this.phase += 1 / fs;
            const rnd = this.noise.next(), wow = Math.sin(TAU * .62 * this.phase) * .6 + this.wander.lp(rnd) * 14;
            const flutter = Math.sin(TAU * 6.4 * this.phase) * .16 + this.scrape.lp(rnd) * 1.2;
            const t = this.time.next(), shake = fs * .0011 * (.12 + this.modulation) * (wow + flutter);
            for (let c = 0; c < 2; c++) {
                const buf = c ? r : l, x = buf[i], line = this.line[c], e = this.eq[c];
                let y = line.read(t + shake * (1 + c * .06) + 8);
                if (this.heads > 0) y = y * .75 + line.read(t * (c ? .5 : .333) + shake * .5 + 8) * .6;
                if (this.heads > 1) y = y * .8 + line.read(t * .667 + shake * .7 + 8) * .55;
                y = e[2].hp(e[1].tick(e[0].tick(y)));
                const send = (x + y * this.fb * (this.heads ? .8 : 1)) * this.drive;
                line.push(send / Math.sqrt(1 + send * send * .9) / this.drive * (1 + .08 * this.age));
                buf[i] = x + y * this.mix * 1.15;
            }
        }
    }
}

// Eco digital: limpo, com pingue-pongue e corte de graves e agudos nas repetições.
export class Espelho extends Echo {
    constructor(fs) { super(fs, 90); this.lp = [new OnePole(), new OnePole()]; this.hp = [new OnePole(), new OnePole()]; }
    set(k) { this.base(k); this.fb = Math.min(.98, k.repeat); this.pong = k.pong > .5; this.lp.forEach(f => f.set(1800 * Math.pow(8, k.tone), this.fs)); this.hp.forEach(f => f.set(60 + 240 * (1 - k.tone), this.fs)); }
    process(l, r, n) {
        const { fs, line, lp, hp } = this;
        for (let i = 0; i < n; i++) {
            this.phase += .7 / fs;
            const t = this.time.next(), m = this.modulation * fs * .0022;
            const a = hp[0].hp(lp[0].lp(line[0].read(t + m * (1 + lfo(this.phase))))), b = hp[1].hp(lp[1].lp(line[1].read(t + m * (1 + lfo(this.phase + .3)))));
            if (this.pong) { line[0].push((l[i] + r[i]) * .6 + b * this.fb); line[1].push(a * this.fb); } else { line[0].push(l[i] + a * this.fb); line[1].push(r[i] + b * this.fb); }
            l[i] += a * this.mix; r[i] += b * this.mix;
        }
    }
}

// Mola: a dispersão da mola faz os agudos chegarem depois dos graves. Cada mola é
// uma cascata de passa-tudo esticados (modelo de Välimäki e Parker) numa volta.
class Spring {
    constructor(fs, ms, stretch, a, seed) {
        this.k = Math.round(stretch * fs / 48000);
        this.stages = 72;
        this.a = a;
        this.z = new Float64Array(this.stages * this.k);
        this.at = 0;
        this.loop = new Delay(fs * .12);
        this.d = fs * ms / 1000;
        this.fs = fs;
        this.lp = [new Biquad().set('lp', 4300, .6, 0, fs), new Biquad().set('lp', 4300, 1, 0, fs)];
        this.hp = new OnePole(130, fs);
        this.noise = new Noise(seed);
        this.wob = new OnePole(3, fs);
        this.chirp = new Delay(fs * .02);
    }
    tick(x, decay) {
        const back = this.loop.read(this.d + this.wob.lp(this.noise.next()) * 90);
        let y = this.hp.hp(x - back * decay);
        const { a, k, z, stages } = this, at = this.at;
        for (let s = 0, o = at; s < stages; s++, o += k) {
            const w = z[o], v = y - a * w;
            z[o] = v;
            y = a * v + w;
        }
        this.at = at + 1 >= k ? 0 : at + 1;
        y = this.lp[1].tick(this.lp[0].tick(y));
        // Eco curto dentro da mola: engrossa a cauda.
        this.chirp.push(y);
        y = y * .8 + this.chirp.at(this.fs * .0091 | 0) * .35;
        this.loop.push(y);
        return y;
    }
}
export class Mola {
    constructor(fs) {
        this.fs = fs;
        this.tank = [new Spring(fs, 41, 5, .62, 3), new Spring(fs, 47, 5, .58, 5), new Spring(fs, 36, 6, .66, 9)];
        this.tone = [new OnePole(), new OnePole()];
    }
    set(k) { this.decay = .45 + .42 * k.decay; this.mix = k.mix; this.dwell = .6 + 3 * k.dwell; this.tone.forEach(t => t.set(1500 * Math.pow(4, k.tone), this.fs)); }
    process(l, r, n) {
        for (let i = 0; i < n; i++) {
            const x = Math.tanh((l[i] + r[i]) * .5 * this.dwell) * .55;
            const a = this.tank[0].tick(x, this.decay), b = this.tank[1].tick(x, this.decay), c = this.tank[2].tick(x, this.decay);
            l[i] += this.tone[0].lp(a + c * .7) * this.mix * 1.5;
            r[i] += this.tone[1].lp(b + c * .7) * this.mix * 1.5;
        }
    }
}

// Reverberação por rede de realimentação: difusores na entrada e oito linhas
// moduladas misturadas por uma matriz de Hadamard, com absorção por frequência.
const LINES = [1423, 1637, 1879, 2137, 2441, 2797, 3121, 3541];
const DIFF = [113, 162, 241, 399, 127, 173, 263, 419];
class Tank {
    constructor(fs) {
        const s = fs / 48000;
        this.fs = fs;
        this.lines = LINES.map(d => new Delay(d * s * 2.3 + 80));
        this.len = LINES.map(d => d * s);
        this.damp = LINES.map(() => new OnePole());
        this.bass = LINES.map(() => new OnePole(90, fs));
        this.g = new Float64Array(8);
        this.v = new Float64Array(8);
        this.ap = DIFF.map(d => { const line = new Delay(d * s * 2 + 4); line.len = d * s | 0; return line; });
        this.pre = [new Delay(fs * .15), new Delay(fs * .15)];
        this.phase = 0;
        this.l = this.r = 0;
    }
    set(seconds, size, tone, pre) {
        this.size = size;
        this.predelay = pre * this.fs + 1 | 0;
        for (let i = 0; i < 8; i++) {
            this.g[i] = Math.pow(10, -3 * this.len[i] * size / this.fs / seconds);
            this.damp[i].set(1600 * Math.pow(7.5, tone), this.fs);
        }
    }
    diffuse(x, from) {
        for (let i = from; i < from + 4; i++) {
            const line = this.ap[i], w = line.at(line.len - 1), v = x + w * .62;
            line.push(v);
            x = w - v * .62;
        }
        return x;
    }
    tick(l, r, extra = 0) {
        const { v, lines, len, g } = this;
        this.pre[0].push(l); this.pre[1].push(r);
        const a = this.diffuse(this.pre[0].at(this.predelay), 0) + extra, b = this.diffuse(this.pre[1].at(this.predelay), 4) + extra;
        this.phase += .73 / this.fs;
        for (let i = 0; i < 8; i++) {
            const wob = 7 * Math.sin(TAU * (this.phase * (1 + i * .17) + i * .125));
            const y = this.damp[i].lp(lines[i].read(len[i] * this.size + wob + 8));
            v[i] = (y - this.bass[i].lp(y) * .25) * g[i];
        }
        this.l = v[0] - v[2] + v[4] - v[6]; this.r = v[1] - v[3] + v[5] - v[7];
        for (let h = 1; h < 8; h <<= 1) for (let i = 0; i < 8; i += h << 1) for (let j = i; j < i + h; j++) { const p = v[j], q = v[j + h]; v[j] = p + q; v[j + h] = p - q; }
        for (let i = 0; i < 8; i++) lines[i].push(v[i] * .35355339 + (i & 1 ? b : a) * .5);
    }
}

// Catedral: sala, placa, salão ou catedral.
const ROOMS = [[.55, .5, .004], [1.9, .72, .002], [2.6, 1.15, .022], [6.5, 1.9, .045]];
export class Catedral {
    constructor(fs) { this.fs = fs; this.tank = new Tank(fs); this.hp = [new OnePole(130, fs), new OnePole(130, fs)]; }
    set(k) { const [t, s, p] = ROOMS[Math.round(k.room)]; this.tank.set(t * (.35 + 1.9 * k.decay * k.decay + .3 * k.decay), s, k.tone, p + .1 * k.pre * k.pre); this.mix = k.mix * k.mix * 1.4; }
    process(l, r, n) {
        for (let i = 0; i < n; i++) {
            this.tank.tick(this.hp[0].hp(l[i]), this.hp[1].hp(r[i]));
            l[i] += this.tank.l * this.mix; r[i] += this.tank.r * this.mix;
        }
    }
}

// Aurora: a cauda volta uma oitava acima e realimenta o próprio reverb.
export class Aurora {
    constructor(fs) { this.fs = fs; this.tank = new Tank(fs); this.up = new Shifter(fs, 60); this.up.ratio = 2; this.lp = new OnePole(5200, fs); this.hp = new OnePole(220, fs); this.swell = 0; }
    set(k) { this.tank.set(3 + 9 * k.decay, 1.7, k.tone, .03); this.shimmer = k.shimmer * .75; this.mix = k.mix * 1.1; this.slow = k.swell; this.up.ratio = k.interval > .5 ? 1.4983 : 2; }
    process(l, r, n) {
        const rate = 1 / (this.fs * (.01 + 1.2 * this.slow));
        for (let i = 0; i < n; i++) {
            const x = (l[i] + r[i]) * .5, a = Math.abs(x);
            this.swell += (a > .01 ? 1 - this.swell : -this.swell * .4) * rate;
            const s = this.slow > .02 ? this.swell : 1;
            const wet = this.hp.hp(this.lp.lp(this.up.tick((this.tank.l + this.tank.r) * .5)));
            this.tank.tick(l[i] * s, r[i] * s, Math.tanh(wet * this.shimmer));
            l[i] += this.tank.l * this.mix; r[i] += this.tank.r * this.mix;
        }
    }
}
