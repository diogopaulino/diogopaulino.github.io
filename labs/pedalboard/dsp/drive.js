// Pedais de ganho: overdrive, distorção, fuzz. Os valores de componentes são os
// dos circuitos clássicos de cada família; os sinais estão em volts.

import { Biquad, OnePole, Oversampler, audioTaper, clamp } from './base.js';
import { Circuit, DIODES } from './circuit.js';

// Limite da alimentação (pilha de 9 V: cerca de ±4,2 V úteis), com joelho curto.
export const rail = (x, r) => {
    const a = Math.abs(x) / r;
    if (a < .8) return x;
    const y = r * (.8 + .2 * Math.tanh((a - .8) * 5));
    return x < 0 ? -y : y;
};
// Saturação assimétrica de um transistor: `up` e `down` em volts.
export const squash = (x, up, down) => x > 0 ? x / Math.sqrt(1 + x * x / (up * up)) : x / Math.sqrt(1 + x * x / (down * down));

class Driven {
    constructor(fs, os) {
        this.os = new Oversampler(os);
        this.fs = fs;
        this.hi = fs * os;
        this.dc = new OnePole(12, fs);
        this.level = 1;
    }
    process(buf, n) {
        const { os, dc } = this, hot = os.up(buf, n), size = n * os.factor;
        for (let i = 0; i < size; i++) hot[i] = this.tick(hot[i]);
        os.down(buf, n);
        for (let i = 0; i < n; i++) buf[i] = dc.hp(buf[i]) * this.level;
    }
}

// Overdrive verde: diodos dentro da realimentação do op-amp. Só o que passa de
// 720 Hz recebe todo o ganho, e a saída soma o sinal limpo ao recortado.
export class Jade extends Driven {
    constructor(fs, os) {
        super(fs, os);
        this.net = new Circuit([
            ['O', 'in', 'n', 'clip'], ['R', 'n', 'x', 4700], ['C', 'x', 0, 47e-9],
            ['R', 'n', 'clip', k => 51e3 + 500e3 * audioTaper(k.drive)], ['C', 'n', 'clip', 51e-12],
            ['D', 'n', 'clip', DIODES.silicon],
            ['R', 'clip', 'p', 1000], ['C', 'p', 0, 220e-9], ['R', 'p', 0, 10e3],
            ['O', 'p', 'q', 'out'], ['R', 'q', 'out', 1000],
            ['R', 'p', 'w', k => 20e3 * (1 - k.tone) + 1], ['R', 'w', 'q', k => 20e3 * k.tone + 1],
            ['R', 'w', 'z', 220], ['C', 'z', 0, 220e-9]
        ], this.hi);
    }
    set(k) { this.net.build(k); this.level = 1.6 * audioTaper(k.level); }
    tick(x) { return this.net.tick(x); }
}

// Overdrive transparente: caminho limpo somado a um recorte de germânio.
export class Ouro extends Driven {
    constructor(fs, os) {
        super(fs, os);
        this.net = new Circuit([
            ['C', 'in', 'a', 100e-9], ['R', 'a', 'b', 1500], ['C', 'b', 'c', 82e-9], ['R', 'b', 0, 22e3],
            ['R', 'c', 0, 15e3], ['O', 'c', 'n', 'g'], ['R', 'n', 'm', k => 2000 + 95e3 * (1 - audioTaper(k.drive))],
            ['C', 'm', 0, 390e-9], ['R', 'n', 'g', 422e3], ['C', 'n', 'g', 68e-12],
            ['R', 'g', 'd', 1000], ['C', 'd', 'out', 1e-6], ['R', 'out', 0, 47e3], ['D', 'out', 0, DIODES.germanium]
        ], this.hi);
        this.low = new OnePole(480, this.hi);
        this.shelf = new Biquad();
    }
    set(k) {
        this.net.build(k);
        this.wet = .35 + 1.5 * k.drive;
        this.clean = 1.15 - .55 * k.drive;
        this.shelf.set('high', 1800, .6, -9 + 22 * k.tone, this.hi);
        this.level = 2.4 * audioTaper(k.level);
    }
    tick(x) {
        const low = this.low.lp(x);
        return rail(this.shelf.tick(this.net.tick(x) * this.wet + x * this.clean + low * .7), 8);
    }
}

// Distorção laranja: transistor de reforço, op-amp e diodos para o terra.
export class Tangerina extends Driven {
    constructor(fs, os) {
        super(fs, os);
        this.input = new OnePole(33, this.hi);
        this.miller = new OnePole(7200, this.hi);
        this.gain = new Circuit([
            ['O', 'in', 'n', 'out'], ['R', 'n', 'x', k => 4700 + 100e3 * (1 - k.drive)], ['C', 'x', 0, 470e-9],
            ['R', 'n', 'out', k => 100e3 * k.drive + 10], ['C', 'n', 'out', 250e-12]
        ], this.hi);
        this.clip = new Circuit([
            ['R', 'in', 'd', 2200], ['C', 'd', 0, 10e-9], ['D', 'd', 0, DIODES.silicon], ['E', 'd', 'e', 1],
            ['R', 'e', 'a', 6800], ['C', 'a', 0, 100e-9], ['C', 'e', 'b', 22e-9], ['R', 'b', 0, 6800],
            ['R', 'a', 'out', k => 20e3 * k.tone + 1], ['R', 'out', 'b', k => 20e3 * (1 - k.tone) + 1], ['R', 'out', 0, 100e3]
        ], this.hi);
    }
    set(k) { this.gain.build(k); this.clip.build(k); this.level = 3.2 * audioTaper(k.level); }
    tick(x) {
        const boost = squash(this.miller.lp(this.input.hp(x)) * 36, 3.6, 4.6);
        return this.clip.tick(rail(this.gain.tick(boost), 4.2));
    }
}

// Distorção de op-amp lento: com ganho alto, a banda e a velocidade do LM308
// arredondam o ataque antes de os diodos recortarem.
export class Ratazana extends Driven {
    constructor(fs, os) {
        super(fs, os);
        this.gain = new Circuit([
            ['O', 'in', 'n', 'out'], ['R', 'n', 'x', 47], ['C', 'x', 0, 2.2e-6], ['R', 'n', 'y', 560], ['C', 'y', 0, 4.7e-6],
            ['R', 'n', 'out', k => 150e3 * audioTaper(k.drive) + 50], ['C', 'n', 'out', 100e-12]
        ], this.hi);
        this.clip = new Circuit([
            ['C', 'in', 'h', 4.7e-6], ['R', 'h', 'd', 1000], ['D', 'd', 0, DIODES.silicon],
            ['R', 'd', 'out', k => 1500 + 100e3 * audioTaper(k.filter)], ['C', 'out', 0, 3.3e-9], ['R', 'out', 0, 1e6]
        ], this.hi);
        this.band = new OnePole();
        this.last = 0;
    }
    set(k) {
        this.gain.build(k);
        this.clip.build(k);
        const gain = 1 + (150e3 * audioTaper(k.drive) + 50) / 43.4;
        this.band.set(Math.min(1.2e6 / gain, this.hi * .45), this.hi);
        this.level = 2.4 * audioTaper(k.level);
        this.slew = .3e6 / this.hi;
    }
    tick(x) {
        const want = rail(this.band.lp(this.gain.tick(x)), 4.3);
        this.last += clamp(want - this.last, -this.slew, this.slew);
        return this.clip.tick(this.last);
    }
}

// Fuzz de dois transistores: um lado recorta seco, o outro arredonda, e a
// polarização se desloca com o sinal. Baixe o volume da guitarra e ele limpa.
export class Poeira extends Driven {
    constructor(fs, os) {
        super(fs, os);
        this.inp = new OnePole(70, this.hi);
        this.load = new OnePole(3400, this.hi);
        this.env = new OnePole(9, this.hi);
        this.out = new OnePole(55, this.hi);
        this.top = new OnePole(6000, this.hi);
    }
    set(k) {
        const silicon = k.type > .5;
        this.g = (silicon ? 90 : 45) * (.04 + .96 * audioTaper(k.drive));
        this.bias = (k.bias - .5) * 1.4 + .25;
        this.up = silicon ? .9 : 1.5;
        this.down = silicon ? 3.2 : 2.8;
        this.load.set(silicon ? 7500 : 3200, this.hi);
        this.top.set(silicon ? 9000 : 5200, this.hi);
        this.level = .75 * audioTaper(k.level);
    }
    tick(x) {
        const first = squash(this.load.lp(this.inp.hp(x)) * 9, 2.2, .75);
        const drift = this.env.lp(Math.abs(first));
        const y = squash(-first * this.g / 5 + this.bias - drift * .9, this.up, this.down);
        return this.top.lp(this.out.hp(y)) * 1.1;
    }
}

// Fuzz de quatro transistores: duas etapas com diodos na realimentação e o
// controle de tom que cava os médios em 1 kHz.
export class Muralha extends Driven {
    constructor(fs, os) {
        super(fs, os);
        const stage = () => new Circuit([
            ['C', 'in', 'a', 100e-9], ['R', 'a', 'b', 8200], ['R', 'b', 0, 100e3], ['E', 'b', 'out', -72],
            ['R', 'b', 'out', 470e3], ['C', 'b', 'out', 470e-12], ['C', 'b', 'd', 100e-9], ['D', 'd', 'out', DIODES.silicon]
        ], this.hi).build({});
        this.one = stage();
        this.two = stage();
        this.first = new Circuit([
            ['C', 'in', 'a', 1e-6], ['R', 'a', 'b', 39e3], ['R', 'b', 0, 100e3], ['E', 'b', 'out', -40],
            ['R', 'b', 'out', 470e3], ['C', 'b', 'out', 470e-12]
        ], this.hi).build({});
        this.tone = new Circuit([
            ['R', 'in', 'a', 39e3], ['C', 'a', 0, k => k.mid > .5 ? 5.6e-9 : 10e-9], ['C', 'in', 'b', 3.9e-9], ['R', 'b', 0, 22e3],
            ['R', 'a', 'out', k => 100e3 * k.tone + 1], ['R', 'out', 'b', k => 100e3 * (1 - k.tone) + 1], ['R', 'out', 0, 390e3]
        ], this.hi);
    }
    set(k) {
        this.tone.build(k);
        this.sustain = .01 + .99 * audioTaper(k.drive);
        this.level = 4.2 * audioTaper(k.level);
    }
    tick(x) {
        const a = rail(this.first.tick(x), 4) * this.sustain;
        return this.tone.tick(rail(this.two.tick(rail(this.one.tick(a), 4)), 4));
    }
}

// Serra sueca: ganho enorme e três ressonâncias que reforçam 90 Hz e 1 kHz.
export class Serrote extends Driven {
    constructor(fs, os) {
        super(fs, os);
        this.hp = new OnePole(60, this.hi);
        this.pre = new Biquad().set('peak', 900, .7, 9, this.hi);
        this.lp = new OnePole(5200, this.hi);
        this.clip = new Circuit([
            ['R', 'in', 'd', 2200], ['C', 'd', 0, 4.7e-9], ['D', 'd', 0, { ...DIODES.silicon, up: 1, down: 2 }], ['E', 'd', 'out', 1]
        ], this.hi).build({});
        this.eq = [new Biquad(), new Biquad(), new Biquad(), new Biquad().set('lp', 7800, .7, 0, this.hi)];
    }
    set(k) {
        this.g = 14 + 900 * audioTaper(k.drive);
        this.eq[0].set('peak', 92, .9, -14 + 30 * k.low, this.hi);
        this.eq[1].set('peak', 960, 1.4, -12 + 26 * k.high, this.hi);
        this.eq[2].set('peak', 1300, 1.5, -12 + 26 * k.high, this.hi);
        this.level = 1.1 * audioTaper(k.level);
    }
    tick(x) {
        const y = squash(this.lp.lp(this.pre.tick(this.hp.hp(x)) * this.g), 3.4, 4.1);
        let out = this.clip.tick(y * 2);
        for (const f of this.eq) out = f.tick(out);
        return out * .55;
    }
}

// Pré de baixo: satura só os médios e agudos e soma o grave limpo de volta.
export class Trovao extends Driven {
    constructor(fs, os) {
        super(fs, os);
        this.split = new OnePole(180, this.hi);
        this.pres = new Biquad();
        this.eq = [new Biquad(), new Biquad(), new Biquad().set('lp', 6500, .7, 0, this.hi)];
        this.cap = new OnePole(18, this.hi);
    }
    set(k) {
        this.g = 1.5 + 90 * audioTaper(k.drive);
        this.pres.set('high', 1600, .7, 18 * k.pres, this.hi);
        this.eq[0].set('low', 90, .8, -12 + 24 * k.low, this.hi);
        this.eq[1].set('high', 2600, .7, -12 + 24 * k.high, this.hi);
        this.mix = k.blend;
        this.level = 1.6 * audioTaper(k.level);
    }
    tick(x) {
        const low = this.split.lp(x);
        let y = this.pres.tick(x - low * .75) * this.g;
        y = squash(y + .25, 1.1, 1.5);
        y = squash(this.cap.hp(y) * 1.8, 1.3, 1.1) * .62 + low * .8;
        let out = x * (1 - this.mix) * 1.25 + y * this.mix;
        for (const f of this.eq) out = f.tick(out);
        return out;
    }
}

// Reforço: limpo até 24 dB, ou o clássico reforço de agudos de germânio.
export class Empurrao extends Driven {
    constructor(fs, os) {
        super(fs, os);
        this.cut = new OnePole(1900, this.hi);
        this.tilt = new Biquad();
    }
    set(k) {
        this.treble = k.mode > .5;
        this.g = Math.pow(10, k.gain * 24 / 20);
        this.tilt.set('high', 1200, .5, -10 + 20 * k.tone, this.hi);
    }
    tick(x) {
        if (this.treble) return squash((this.cut.hp(x) + x * .12) * this.g * 1.6 + .15, 2.6, 4.4) - .15;
        return rail(this.tilt.tick(x) * this.g, 8);
    }
}
