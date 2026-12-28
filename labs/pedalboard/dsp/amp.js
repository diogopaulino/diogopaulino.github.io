// Amplificadores valvulados. Sinais em volts dentro do circuito.
//
// Pré: cada triodo resolve a reta de carga com o modelo de Koren
//   E1 = Vp/kp · ln(1 + exp(kp·(1/µ + Vg/√(kvb + Vp²))))      Ip = 2·E1^x / kg1
// e guarda duas memórias: o capacitor de acoplamento (que carrega quando a grade
// conduz e causa a distorção "engasgada") e o capacitor de catodo.
// Potência: par push-pull com curva de pentodo, fonte que cede (sag), transformador,
// carga do falante e realimentação negativa com presença e ressonância.

import { Biquad, OnePole, Oversampler, audioTaper, clamp } from './base.js';
import { Circuit } from './circuit.js';

const TRIODES = {
    ax7: { mu: 100, ex: 1.4, kg1: 1060, kp: 600, kvb: 300 },
    ay7: { mu: 44, ex: 1.4, kg1: 1180, kp: 409, kvb: 300 }
};
const PENTODES = {
    el34: { mu: 11, ex: 1.35, kg1: 650, kp: 60, kvb: 24 },
    '6l6': { mu: 8.7, ex: 1.35, kg1: 1460, kp: 48, kvb: 12 },
    '6v6': { mu: 10.7, ex: 1.31, kg1: 1672, kp: 41.16, kvb: 12.7 },
    el84: { mu: 21.29, ex: 1.24, kg1: 401.7, kp: 111.04, kvb: 17.9 },
    '6550': { mu: 7.9, ex: 1.35, kg1: 890, kp: 60, kvb: 24 }
};

const triode = (t, vg, vp) => {
    vp = Math.max(vp, 1);
    const e = vp / t.kp * Math.log1p(Math.exp(Math.min(t.kp * (1 / t.mu + vg / Math.sqrt(t.kvb + vp * vp)), 200)));
    return 2 * Math.pow(e, t.ex) / t.kg1;
};
const pentode = (t, vg, vp, vs) => {
    const e = vs / t.kp * Math.log1p(Math.exp(Math.min(t.kp * (1 / t.mu + vg / vs), 200)));
    return 2 * Math.pow(e, t.ex) / t.kg1 * Math.atan(Math.max(vp, 0) / t.kvb);
};
// Raiz de f decrescente em [lo, hi].
const bisect = (f, lo, hi) => {
    for (let i = 0; i < 44; i++) { const m = (lo + hi) / 2; if (f(m) > 0) lo = m; else hi = m; }
    return (lo + hi) / 2;
};

const POINTS = 2048;
const cache = new Map();
const remember = (id, make) => { if (!cache.has(id)) cache.set(id, make()); return cache.get(id); };

// Estágio de triodo. `ck` zero: catodo sem capacitor, resolvido dentro da tabela.
export class Tube {
    constructor(fs, { tube = 'ax7', b = 300, ra = 100e3, rk = 1500, ck = 22e-6, c = 22e-9, rg = 1e6, rs = 68e3, top = 16000 }) {
        const t = TRIODES[tube];
        const solve = (vg, vk) => ck
            ? bisect(i => triode(t, vg - vk, b - ra * i - vk) - i, 0, b / ra)
            : bisect(i => triode(t, vg - rk * i, b - ra * i - rk * i) - i, 0, b / (ra + rk));
        const bias = remember(['bias', tube, b, ra, rk].join(), () => bisect(i => triode(t, -rk * i, b - ra * i - rk * i) - i, 0, b / (ra + rk)));
        this.vk = this.vk0 = bias * rk;
        this.lo = -14; this.hi = ck ? 6 : 26;
        this.k = POINTS / (this.hi - this.lo);
        this.table = remember(['i', tube, b, ra, rk, !!ck].join(), () => Float64Array.from({ length: POINTS + 1 }, (_, n) => {
            const v = this.lo + n / this.k;
            return ck ? bisect(i => triode(t, v, b - ra * i - this.vk0) - i, 0, b / ra) : solve(v, 0);
        }));
        // Integral da curva, para a média entre duas amostras (menos aliasing).
        this.area = remember(['a', tube, b, ra, rk, !!ck].join(), () => { const a = new Float64Array(POINTS + 1); for (let n = 0; n < POINTS; n++) a[n + 1] = a[n] + (this.table[n] + this.table[n + 1]) / 2; return a; });
        this.t0 = (ck ? -this.vk0 : 0) - this.lo; this.t0 *= this.k; this.f0 = this.sum(this.t0);
        this.i0 = bias; this.ra = ra; this.rk = rk; this.bypass = ck > 0;
        this.dck = ck ? 1 / (fs * ck) : 0;
        this.dc = 1 / (fs * c); this.rg = rg; this.rin = rs + 2700; this.vc = 0;
        this.miller = new OnePole(Math.min(top, fs * .45), fs);
        this.x = 0;
    }
    tick(x) {
        x = this.miller.lp(x);
        let vg = x - this.vc, i = vg / this.rg;
        const over = this.bypass ? vg - this.vk : vg - this.hiGrid();
        // A grade começa a conduzir aos poucos, entre −0,3 e 0,3 V.
        if (over > -.3) { const g = over > .3 ? over : (over + .3) * (over + .3) / 1.2; i += g / this.rin; vg -= g * (1 - 2700 / this.rin); }
        this.vc += i * this.dc;
        let t = ((this.bypass ? vg - this.vk : vg) - this.lo) * this.k;
        t = t < 0 ? 0 : t > POINTS - .001 ? POINTS - .001 : t;
        const f = this.sum(t), d = t - this.t0;
        let ip;
        if (d > .5 || d < -.5) ip = (f - this.f0) / d;
        else { const m = (t + this.t0) / 2, n = m | 0; ip = this.table[n] + (m - n) * (this.table[n + 1] - this.table[n]); }
        this.t0 = t; this.f0 = f;
        if (this.bypass) this.vk += (ip - this.vk / this.rk) * this.dck;
        this.last = ip;
        return (this.i0 - ip) * this.ra;
    }
    sum(t) { const n = t | 0, r = t - n; return this.area[n] + r * (this.table[n] + .5 * r * (this.table[n + 1] - this.table[n])); }
    // Sem capacitor, o catodo acompanha a corrente e a grade conduz mais tarde.
    hiGrid() { return (this.last ?? this.i0) * this.rk; }
}

// Seguidor de catodo: quase linear, mas achata o topo quando a grade conduz.
class Follower {
    constructor(limit = 62) { this.limit = limit; }
    tick(x) { return x > 0 ? x / Math.pow(1 + Math.pow(x / this.limit, 2.4), 1 / 2.4) : x / Math.sqrt(1 + x * x / 32000); }
}
class Gain {
    constructor() { this.g = this.t = 0; this.fresh = true; }
    to(v) { this.t = v; if (this.fresh) { this.g = v; this.fresh = false; } }
    tick(x) { this.g += .0006 * (this.t - this.g); return x * this.g; }
}
class Net extends Circuit { }

// Potenciômetro de ganho com capacitor de brilho sobre o cursor.
const volume = (fs, pot, bright, series = 38e3) => new Net([
    ['R', 'in', 'a', series], ['R', 'a', 'out', k => pot * (1 - audioTaper(k.gain)) + 100], ['R', 'out', 0, k => pot * audioTaper(k.gain) + 60],
    ['C', 'a', 'out', k => k.bright > .5 ? bright : 1e-14]
], fs);

// Controle de tom passivo clássico (agudo, médio e grave interagindo).
const stack = (fs, { c1, c2, c3, r1, r2, r3, r4, source, load = 1e6 }) => new Net([
    ['R', 'in', 's0', source], ['C', 's0', 't', c1], ['R', 't', 'out', k => r1 * (1 - k.treble) + 10], ['R', 'out', 'a', k => r1 * k.treble + 10],
    ['R', 's0', 's', r4], ['C', 's', 'a', c2], ['C', 's', 'w', c3],
    ['R', 'a', 'm', k => r2 * audioTaper(k.bass) + 10], ['R', 'm', 'w', k => r3 * (1 - k.mid) + 10], ['R', 'w', 0, k => r3 * k.mid + 10],
    ['R', 'out', 0, load]
], fs);

class Shelf {
    constructor(fs, type, freq, q, range, knob) { Object.assign(this, { fs, type, freq, q, range, knob, f: new Biquad() }); }
    build(k) { this.f.set(this.type, typeof this.freq === 'function' ? this.freq(k) : this.freq, this.q, (k[this.knob] - .5) * 2 * this.range, this.fs); }
    tick(x) { return this.f.tick(x); }
}

class Power {
    constructor(fs, { tube, b, bias, raa, c = 47e-9, nfb = 2.4, sag = .22, rectifier = .02, ot = [38, 14000], res = [92, 6], drive = 1, pi = 60 }) {
        const t = PENTODES[tube], rl = raa / 4, vs = b * .97;
        Object.assign(this, { bias, nfb, sag, pi, rl });
        this.lo = bias * 2.6; this.k = POINTS / (4 - this.lo);
        this.table = remember(['p', tube, b, raa].join(), () => Float64Array.from({ length: POINTS + 1 }, (_, n) => {
            const v = this.lo + n / this.k;
            return bisect(i => pentode(t, v, b - rl * i, vs) - i, 0, b / rl);
        }));
        this.max = this.current(0);
        this.idle = this.current(bias);
        const d = .5;
        this.slope = (this.current(bias + d) - this.current(bias - d)) / d;       // A/V dos dois lados
        this.full = -bias;                                                         // pico de grade antes de conduzir
        this.norm = 1 / (this.max - this.current(2 * bias));
        this.a0 = this.slope * this.norm * this.full * drive;
        this.v1 = this.v2 = 0;
        this.dc = 1 / (fs * c); this.rg = 220e3; this.rin = 60e3;
        this.supply = this.res = 1;
        this.fast = 1 - Math.exp(-1 / (fs * rectifier)); this.slow = 1 - Math.exp(-1 / (fs * .14));
        this.hp = new OnePole(ot[0], fs); this.lp = new OnePole(ot[1], fs);
        this.load = [new Biquad().set('peak', res[0], 1.1, res[1], fs), new Biquad().set('high', 2600, .5, res[1] * .9, fs)];
        this.fbTop = new OnePole(1300, fs); this.fbLow = new OnePole(130, fs);
        this.v = 0; this.fs = fs;
    }
    build(k) { this.presence = .92 * (k.presence ?? 0); this.depth = .9 * (k.depth ?? 0); this.sagging = this.sag * (.3 + 1.7 * (k.sag ?? .5)); }
    current(v) {
        let t = (v - this.lo) * this.k;
        t = t < 0 ? 0 : t > POINTS - .001 ? POINTS - .001 : t;
        const n = t | 0, rise = this.table[n + 1] - this.table[n];
        this.steep = rise * this.k;
        return this.table[n] + (t - n) * rise;
    }
    side(v, name) {
        let g = v - this[name], i = g / this.rg;
        const over = g + this.bias;
        if (over > 0) { i += over / this.rin; g -= over * .97; }
        this[name] += i * this.dc;
        return this.current(g + this.bias);
    }
    // Corrente que sobra entre os dois lados para uma tensão v, e sua inclinação.
    push(v) {
        const d = v * this.full, q = 1 + d * d / (this.pi * this.pi), w = d / Math.sqrt(q), k = this.norm * this.supply;
        let g1 = w - this.v1 + this.bias, g2 = -w - this.v2 + this.bias, s1 = 1, s2 = 1;
        if (g1 > 0) { g1 *= .03; s1 = .03; }
        if (g2 > 0) { g2 *= .03; s2 = .03; }
        const i1 = this.current(g1); s1 *= this.steep;
        const i2 = this.current(g2); s2 *= this.steep;
        this.slew = (s1 + s2) * k * this.full / (q * Math.sqrt(q));
        this.w = w;
        return (i1 - i2) * k;
    }
    // Entrada normalizada: 1 leva as válvulas ao limite.
    // A realimentação é resolvida na mesma amostra (Newton). Com uma amostra de
    // atraso, o laço vira um oscilador ultrassônico nos amps de NFB alto.
    tick(x) {
        const { hp, lp, load: [low, high], fbTop, fbLow, presence, depth, nfb } = this;
        let v = x * (1 + nfb);
        if (nfb) {
            const rest = high.b0 * (low.b0 * (1 - lp.a) * lp.z - low.b0 * lp.a * (1 - hp.a) * hp.z + low.s1) + high.s1;
            const direct = high.b0 * low.b0 * lp.a * (1 - hp.a) / this.a0;
            const c = 1 - presence * (1 - fbTop.a) - depth * fbLow.a;
            v -= nfb * (c * rest / this.a0 + presence * (1 - fbTop.a) * fbTop.z - depth * (1 - fbLow.a) * fbLow.z);
            const target = v, k = nfb * c * direct;
            v = this.v;
            for (let i = 0; i < 4; i++) {
                const step = (v + k * this.push(v) - target) / (1 + k * this.slew);
                v -= step;
                if (step < 5e-4 && step > -5e-4) break;
            }
            this.v = v;
        } else this.push(v);
        const a = this.side(this.w, 'v1'), b = this.side(-this.w, 'v2');
        const want = 1 - this.sagging * Math.max(0, (a + b - 2 * this.idle) * this.norm);
        let y = (a - b) * this.norm * this.supply;
        this.res += this.slow * (want - this.res);
        this.supply += this.fast * (.45 * want + .55 * this.res - this.supply);
        y = high.tick(low.tick(lp.lp(hp.hp(y))));
        const o = y / this.a0;
        fbTop.lp(o); fbLow.lp(o);
        return y;
    }
}

// Saída linear dos prés de baixo e violão, com limitador suave.
class Linear {
    build() { }
    tick(x) { return x / Math.sqrt(1 + x * x * .35); }
}

const FENDER = { c1: 250e-12, c2: 100e-9, c3: 47e-9, r1: 250e3, r2: 250e3, r3: 10e3, r4: 100e3, source: 38e3 };
const VOX = { c1: 56e-12, c2: 22e-9, c3: 22e-9, r1: 1e6, r2: 1e6, r3: 10e3, r4: 100e3, source: 1300 };
const TWEED = { c1: 250e-12, c2: 20e-9, c3: 20e-9, r1: 250e3, r2: 1e6, r3: 25e3, r4: 56e3, source: 1300 };
const BRITISH = { c1: 470e-12, c2: 22e-9, c3: 22e-9, r1: 220e3, r2: 1e6, r3: 22e3, r4: 33e3, source: 1300 };
const MODERN = { c1: 470e-12, c2: 22e-9, c3: 22e-9, r1: 250e3, r2: 1e6, r3: 25e3, r4: 47e3, source: 1300 };

// Cada modelo devolve a cadeia do pré e o estágio de potência. `trim` liga os dois:
// divide a tensão do pré pela que satura a potência.
const MODELS = {
    cristal: fs => ({
        pre: [new Tube(fs, { rk: 1500, ck: 25e-6, b: 320 }), stack(fs, FENDER), volume(fs, 1e6, 120e-12, 1000),
            new Tube(fs, { rk: 1500, ck: 25e-6, b: 320, c: 100e-9 }), { tick: x => x * .16 }, new Tube(fs, { rk: 1500, ck: 25e-6, b: 320, rs: 220e3, top: 11000 })],
        trim: 1 / 52, power: new Power(fs, { tube: '6l6', b: 440, bias: -46, raa: 4200, nfb: 2.8, sag: .1, rectifier: .008, res: [88, 7], ot: [30, 16000] })
    }),
    sino: fs => ({
        pre: [new Tube(fs, { rk: 1500, ck: 25e-6, b: 280, ra: 220e3 }), volume(fs, 500e3, 120e-12, 60e3),
            new Tube(fs, { rk: 1500, ck: 25e-6, b: 280, c: 47e-9, rs: 1e4 }), new Follower(55), stack(fs, VOX)],
        trim: 1 / 5.2, power: new Power(fs, { tube: 'el84', b: 320, bias: -10.5, raa: 4000, nfb: 0, sag: .34, rectifier: .028, res: [85, 4], ot: [45, 12000], pi: 26 })
    }),
    palha: fs => ({
        pre: [new Tube(fs, { tube: 'ay7', rk: 820, ck: 25e-6, b: 250 }), volume(fs, 1e6, 100e-12, 60e3),
            new Tube(fs, { rk: 820, ck: 25e-6, b: 250, c: 20e-9, top: 12000 }), new Follower(48), stack(fs, TWEED)],
        trim: 1 / 5, power: new Power(fs, { tube: '6v6', b: 360, bias: -24, raa: 6600, nfb: .8, sag: .46, rectifier: .04, res: [95, 5], ot: [48, 11000], pi: 44 })
    }),
    brado: fs => ({
        pre: [new Tube(fs, { rk: 2700, ck: .68e-6 }), new Net([['R', 'in', 'a', 470e3], ['C', 'in', 'a', 470e-12], ['R', 'a', 'out', 1e3], ['R', 'out', 0, 1e6]], fs).build({}),
            volume(fs, 1e6, 1e-9, 1000), new Tube(fs, { rk: 10e3, ck: 0, rs: 68e3, top: 14000 }), new Net([['R', 'in', 'out', 470e3], ['C', 'in', 'out', 470e-12], ['R', 'out', 0, 470e3]], fs).build({}),
            new Tube(fs, { rk: 820, ck: 0, rs: 230e3, top: 12000 }), new Follower(70), stack(fs, BRITISH)],
        trim: 1 / 15, power: new Power(fs, { tube: 'el34', b: 460, bias: -38, raa: 1700 * 2, nfb: 2.2, sag: .2, rectifier: .012, res: [105, 6], ot: [40, 13000] })
    }),
    fornalha: fs => ({
        pre: [new Net([['C', 'in', 'a', k => k.tight > .5 ? 1.5e-9 : 22e-9], ['R', 'a', 0, 470e3], ['R', 'a', 'out', 34e3], ['R', 'out', 0, 2.2e6]], fs),
            new Tube(fs, { rk: 1800, ck: 1e-6, b: 340, ra: 220e3 }), volume(fs, 1e6, 1e-9, 60e3), new Tube(fs, { rk: 1800, ck: 1e-6, b: 340, rs: 220e3, top: 9500 }),
            new Net([['C', 'in', 'a', 2.2e-9], ['R', 'a', 'out', 470e3], ['C', 'a', 'out', 270e-12], ['R', 'out', 0, 220e3]], fs).build({}),
            new Tube(fs, { rk: 39e3, ck: 0, b: 340, rs: 100e3, top: 12000 }), { tick: x => x * .42 }, new Tube(fs, { rk: 1800, ck: 0, b: 340, rs: 220e3, top: 9000 }), new Follower(75), stack(fs, MODERN)],
        trim: 1 / 17, power: new Power(fs, { tube: '6l6', b: 480, bias: -50, raa: 3800, nfb: 1.8, sag: .12, rectifier: .006, res: [78, 7.5], ot: [30, 13500] })
    }),
    geladeira: fs => ({
        pre: [new Tube(fs, { rk: 1500, ck: 25e-6, b: 300, c: 47e-9 }), volume(fs, 1e6, 150e-12), new Tube(fs, { rk: 1500, ck: 25e-6, b: 300, c: 100e-9, top: 9000 }), { tick: x => x * .1 },
            new Shelf(fs, 'low', 70, .7, 13, 'bass'), new Shelf(fs, 'peak', k => [220, 450, 800, 1600, 3000][Math.round(k.voice * 4)], .8, 13, 'mid'), new Shelf(fs, 'high', 3200, .7, 15, 'treble')],
        trim: 1 / 3.6, power: new Power(fs, { tube: '6550', b: 680, bias: -72, raa: 2000, c: 220e-9, nfb: 2.6, sag: .1, rectifier: .01, res: [58, 5], ot: [14, 11000], pi: 105 })
    }),
    cais: fs => ({
        pre: [volume(fs, 1e6, 0), { tick: x => x * 90 / Math.sqrt(1 + x * x * 700) }, new Shelf(fs, 'low', 60, .7, 15, 'bass'), new Shelf(fs, 'peak', 320, .7, 12, 'mid'),
            new Shelf(fs, 'peak', k => 500 * Math.pow(8, k.voice), .8, 12, 'presence'), new Shelf(fs, 'high', 5000, .7, 15, 'treble')],
        trim: 1 / 2.4, power: new Linear()
    }),
    varanda: fs => ({
        pre: [new Biquad().set('hp', 45, .7, 0, fs), volume(fs, 1e6, 0, 1000), { tick: x => x * 90 }, new Shelf(fs, 'low', 150, .7, 12, 'bass'), new Shelf(fs, 'peak', k => 400 * Math.pow(6, k.voice), .9, 12, 'mid'),
            new Shelf(fs, 'high', 6500, .6, 12, 'treble'), new Shelf(fs, 'peak', 3400, .8, 8, 'presence')],
        trim: 1 / 2.4, power: new Linear()
    })
};
export const AMP_IDS = Object.keys(MODELS);
// Compensa a diferença de potência entre os modelos, para o botão Saída valer igual.
const BOOST = { cristal: 4, sino: 2.5, palha: 1.2, brado: 1, fornalha: 1.2, geladeira: 2.5, cais: 8, varanda: 6 };

export class Amp {
    constructor(fs, os, id) {
        this.os = new Oversampler(os);
        const m = MODELS[id](fs * os);
        this.pre = m.pre; this.trim = m.trim; this.power = m.power;
        this.master = new Gain(); this.level = new Gain();
        this.dc = new OnePole(8, fs);
        this.id = id;
    }
    set(k) {
        for (const p of this.pre) if (p.build && !(p instanceof Tube)) p.build(k);
        this.power.build(k);
        this.master.to(audioTaper(k.master) * this.trim * 2.2);
        this.level.to(3 * BOOST[this.id] * audioTaper(k.level));
        return this;
    }
    process(buf, n) {
        const { os, pre, power, master, level, dc } = this, hot = os.up(buf, n), size = n * os.factor, stages = pre.length;
        for (let i = 0; i < size; i++) {
            let x = hot[i];
            for (let s = 0; s < stages; s++) x = pre[s].tick(x);
            hot[i] = power.tick(master.tick(x));
        }
        os.down(buf, n);
        for (let i = 0; i < n; i++) { const y = dc.hp(buf[i]); buf[i] = level.tick(Number.isFinite(y) ? y : 0); }
    }
    // Consumo da fonte, de 0 a 1: acende as válvulas na tela.
    get heat() { return this.power.supply === undefined ? 0 : clamp((1 - this.power.supply) * 6, 0, 1); }
}
