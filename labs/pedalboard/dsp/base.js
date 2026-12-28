// Blocos básicos de processamento. Tudo aqui roda dentro do AudioWorklet:
// nada aloca memória depois da construção.

export const clamp = (x, lo, hi) => x < lo ? lo : x > hi ? hi : x;
export const db = value => Math.pow(10, value / 20);
// Potenciômetro logarítmico: 10% da resistência no meio do curso.
export const audioTaper = x => (Math.pow(81, x) - 1) / 80;
export const reverseTaper = x => 1 - audioTaper(1 - x);

export class Biquad {
    constructor() { this.b0 = 1; this.b1 = this.b2 = this.a1 = this.a2 = this.s1 = this.s2 = 0; }
    clear() { this.s1 = this.s2 = 0; }
    // Fórmulas RBJ. Tipos: lp, hp, bp, notch, ap, peak, low, high.
    set(type, freq, q, gain, fs) {
        const w = 2 * Math.PI * clamp(freq, 1, fs * .49) / fs;
        const c = Math.cos(w), alpha = Math.sin(w) / (2 * q), A = Math.pow(10, gain / 40);
        let b0, b1, b2, a0 = 1 + alpha, a1 = -2 * c, a2 = 1 - alpha;
        switch (type) {
            case 'lp': b1 = 1 - c; b0 = b2 = b1 / 2; break;
            case 'hp': b1 = -1 - c; b0 = b2 = -b1 / 2; break;
            case 'bp': b0 = alpha; b1 = 0; b2 = -alpha; break;
            case 'notch': b0 = b2 = 1; b1 = a1; break;
            case 'ap': b0 = 1 - alpha; b1 = a1; b2 = 1 + alpha; break;
            case 'peak': b0 = 1 + alpha * A; b1 = a1; b2 = 1 - alpha * A; a0 = 1 + alpha / A; a2 = 1 - alpha / A; break;
            default: {
                const r = 2 * Math.sqrt(A) * alpha, k = type === 'low' ? 1 : -1;
                b0 = A * (A + 1 - k * (A - 1) * c + r);
                b1 = k * 2 * A * (A - 1 - k * (A + 1) * c);
                b2 = A * (A + 1 - k * (A - 1) * c - r);
                a0 = A + 1 + k * (A - 1) * c + r;
                a1 = -k * 2 * (A - 1 + k * (A + 1) * c);
                a2 = A + 1 + k * (A - 1) * c - r;
            }
        }
        this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = a1 / a0; this.a2 = a2 / a0;
        return this;
    }
    tick(x) {
        const y = this.b0 * x + this.s1;
        this.s1 = this.b1 * x - this.a1 * y + this.s2;
        this.s2 = this.b2 * x - this.a2 * y;
        return y;
    }
    run(buf, n) { for (let i = 0; i < n; i++) buf[i] = this.tick(buf[i]); }
    // Módulo da resposta em dB, para gráficos e testes.
    gain(freq, fs) {
        const w = 2 * Math.PI * freq / fs, c1 = Math.cos(w), s1 = Math.sin(w), c2 = Math.cos(2 * w), s2 = Math.sin(2 * w);
        const nr = this.b0 + this.b1 * c1 + this.b2 * c2, ni = this.b1 * s1 + this.b2 * s2;
        const dr = 1 + this.a1 * c1 + this.a2 * c2, di = this.a1 * s1 + this.a2 * s2;
        return 10 * Math.log10((nr * nr + ni * ni) / (dr * dr + di * di) + 1e-30);
    }
}

export class OnePole {
    constructor(freq = 0, fs = 48000) { this.z = 0; this.a = 1; if (freq) this.set(freq, fs); }
    set(freq, fs) { this.a = 1 - Math.exp(-2 * Math.PI * freq / fs); return this; }
    lp(x) { return this.z += this.a * (x - this.z); }
    hp(x) { return x - (this.z += this.a * (x - this.z)); }
    clear() { this.z = 0; }
}

// Suaviza um botão para girar sem zíper.
export class Smooth {
    constructor(value = 0, ms = 20, fs = 48000) { this.v = this.t = value; this.a = 1 - Math.exp(-1000 / (ms * fs)); }
    to(value) { this.t = value; }
    jump(value) { this.v = this.t = value; }
    next() { return this.v += this.a * (this.t - this.v); }
}

export class Delay {
    constructor(size) { let n = 1; while (n < size + 4) n <<= 1; this.b = new Float32Array(n); this.m = n - 1; this.w = 0; }
    push(x) { this.b[this.w] = x; this.w = (this.w + 1) & this.m; }
    at(d) { return this.b[(this.w - 1 - d) & this.m]; }
    // Leitura fracionária com interpolação cúbica de Hermite (atraso mínimo de 1).
    read(d) {
        const i = Math.floor(d), f = d - i, p = this.w - 1 - i, b = this.b, m = this.m;
        const y0 = b[(p + 1) & m], y1 = b[p & m], y2 = b[(p - 1) & m], y3 = b[(p - 2) & m];
        const c1 = .5 * (y2 - y0), c2 = y0 - 2.5 * y1 + 2 * y2 - .5 * y3, c3 = .5 * (y3 - y0) + 1.5 * (y1 - y2);
        return ((c3 * f + c2) * f + c1) * f + y1;
    }
    clear() { this.b.fill(0); }
}

// Meia-banda polifásica IIR (dois ramos de passa-tudo): rejeição de 100 dB no
// primeiro estágio e 70 dB nos seguintes, com atraso de poucas amostras.
const STEEP = [[.036681502163648017, .2746317593794541, .56109896978791948, .769741833862266, .8922608180038789, .962094548378084],
    [.13654762463195771, .42313861743656667, .6775400499741616, .839889624849638, .9315419599631839, .9878163707328971]];
const SOFT = [[.07986642623635751, .5453536510711322], [.28382934487410993, .8344118914807379]];

class Branch {
    constructor(coefs) { this.c = Float64Array.from(coefs); this.z = new Float64Array(coefs.length + 1); }
    tick(x) {
        const { c, z } = this;
        let prev = z[0];
        z[0] = x;
        for (let i = 0; i < c.length; i++) {
            const y = prev + c[i] * (x - z[i + 1]);
            prev = z[i + 1];
            z[i + 1] = y;
            x = y;
        }
        return x;
    }
}

class HalfBand {
    constructor(coefs, size) { this.a = new Branch(coefs[0]); this.b = new Branch(coefs[1]); this.tmp = new Float64Array(size); }
    up(buf, n) {
        const { a, b, tmp } = this;
        for (let i = 0; i < n; i++) tmp[i] = buf[i];
        for (let i = 0; i < n; i++) { buf[2 * i] = a.tick(tmp[i]); buf[2 * i + 1] = b.tick(tmp[i]); }
    }
    down(buf, n) {
        const { a, b } = this;
        for (let i = 0; i < n; i++) buf[i] = .5 * (a.tick(buf[2 * i + 1]) + b.tick(buf[2 * i]));
    }
}

// Sobreamostragem de 1×, 2×, 4× ou 8× para os estágios que distorcem.
export class Oversampler {
    constructor(factor, block = 128) {
        this.factor = factor;
        this.buf = new Float64Array(block * factor);
        this.ups = [];
        this.downs = [];
        for (let f = 1; f < factor; f *= 2) {
            this.ups.push(new HalfBand(f === 1 ? STEEP : SOFT, block * f));
            this.downs.unshift(new HalfBand(f === 1 ? STEEP : SOFT, 0));
        }
    }
    up(src, n) {
        const { buf, ups } = this;
        for (let i = 0; i < n; i++) buf[i] = src[i];
        for (let i = 0; i < ups.length; i++, n *= 2) ups[i].up(buf, n);
        return buf;
    }
    down(dst, n) {
        const { buf, downs } = this;
        let size = n * this.factor;
        for (let i = 0; i < downs.length; i++) { size /= 2; downs[i].down(buf, size); }
        for (let i = 0; i < n; i++) dst[i] = buf[i];
    }
}

// FFT radix-2, usada na convolução, nos gráficos e no laboratório de IR.
export class FFT {
    constructor(size) {
        this.n = size;
        this.cos = new Float64Array(size / 2);
        this.sin = new Float64Array(size / 2);
        for (let i = 0; i < size / 2; i++) {
            this.cos[i] = Math.cos(2 * Math.PI * i / size);
            this.sin[i] = Math.sin(2 * Math.PI * i / size);
        }
        this.rev = new Uint32Array(size);
        const bits = Math.log2(size);
        for (let i = 0; i < size; i++) {
            let r = 0;
            for (let b = 0; b < bits; b++) if (i & (1 << b)) r |= 1 << (bits - 1 - b);
            this.rev[i] = r;
        }
    }
    run(re, im, inverse = false) {
        const { n, cos, sin, rev } = this;
        for (let i = 0; i < n; i++) {
            const j = rev[i];
            if (j > i) {
                let t = re[i]; re[i] = re[j]; re[j] = t;
                t = im[i]; im[i] = im[j]; im[j] = t;
            }
        }
        const sign = inverse ? 1 : -1;
        for (let len = 2; len <= n; len <<= 1) {
            const half = len >> 1, step = n / len;
            for (let i = 0; i < n; i += len) {
                for (let k = 0, t = 0; k < half; k++, t += step) {
                    const wr = cos[t], wi = sign * sin[t], a = i + k, b = a + half;
                    const xr = re[b] * wr - im[b] * wi, xi = re[b] * wi + im[b] * wr;
                    re[b] = re[a] - xr; im[b] = im[a] - xi;
                    re[a] += xr; im[a] += xi;
                }
            }
        }
        if (inverse) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
    }
}

// Convolução particionada (overlap-save) com partição do tamanho do bloco do
// worklet: a IR roda sem acrescentar latência.
export class Convolver {
    constructor(maxLength = 8192, block = 128) {
        this.block = block;
        this.n = block * 2;
        this.fft = new FFT(this.n);
        this.max = Math.ceil(maxLength / block);
        this.xr = new Float32Array(this.max * (block + 1));
        this.xi = new Float32Array(this.max * (block + 1));
        this.prev = new Float64Array(block);
        this.re = new Float64Array(this.n);
        this.im = new Float64Array(this.n);
        this.mix = new Float64Array(block);
        this.pos = 0;
        this.kernel = this.old = null;
        this.fade = false;
    }
    // Prepara o espectro de uma IR. É feito fora do áudio, na troca.
    static prepare(ir, block = 128) {
        const fft = new FFT(block * 2), parts = Math.max(1, Math.ceil(ir.length / block)), bins = block + 1;
        const hr = new Float32Array(parts * bins), hi = new Float32Array(parts * bins);
        const re = new Float64Array(block * 2), im = new Float64Array(block * 2);
        for (let p = 0; p < parts; p++) {
            re.fill(0); im.fill(0);
            for (let i = 0; i < block; i++) re[i] = ir[p * block + i] || 0;
            fft.run(re, im);
            for (let k = 0; k < bins; k++) { hr[p * bins + k] = re[k]; hi[p * bins + k] = im[k]; }
        }
        return { hr, hi, parts };
    }
    // Troca com fusão de um bloco, para editar a IR tocando sem estalo.
    set(kernel) { this.old = this.kernel; this.kernel = kernel; this.fade = !!this.old; }
    render(kernel, out) {
        const { block, n, re, im, xr, xi, max, pos } = this, bins = block + 1;
        const parts = Math.min(kernel.parts, max), { hr, hi } = kernel;
        re.fill(0); im.fill(0);
        for (let p = 0; p < parts; p++) {
            const x = ((pos - p + max) % max) * bins, h = p * bins;
            for (let k = 0; k < bins; k++) {
                const ar = xr[x + k], ai = xi[x + k], br = hr[h + k], bi = hi[h + k];
                re[k] += ar * br - ai * bi;
                im[k] += ar * bi + ai * br;
            }
        }
        for (let k = 1; k < block; k++) { re[n - k] = re[k]; im[n - k] = -im[k]; }
        this.fft.run(re, im, true);
        for (let i = 0; i < block; i++) out[i] = re[block + i];
    }
    process(input, output) {
        const { block, re, im, prev, mix } = this, bins = block + 1;
        for (let i = 0; i < block; i++) { re[i] = prev[i]; re[block + i] = prev[i] = input[i]; }
        im.fill(0);
        this.fft.run(re, im);
        const at = this.pos * bins;
        for (let k = 0; k < bins; k++) { this.xr[at + k] = re[k]; this.xi[at + k] = im[k]; }
        if (!this.kernel) {
            for (let i = 0; i < block; i++) output[i] = prev[i];
        } else {
            if (this.fade) this.render(this.old, mix);
            this.render(this.kernel, output);
            if (this.fade) {
                for (let i = 0; i < block; i++) { const g = (i + 1) / block; output[i] = output[i] * g + mix[i] * (1 - g); }
                this.fade = false;
                this.old = null;
            }
        }
        this.pos = (this.pos + 1) % this.max;
    }
}

// Oscilador lento das modulações: 0 seno, 1 triângulo, 2 quadrada suavizada.
export const lfo = (phase, shape = 0) => {
    const p = phase - Math.floor(phase);
    if (shape === 1) return 1 - 4 * Math.abs(p - .5);
    if (shape === 2) return Math.tanh(8 * Math.sin(2 * Math.PI * p));
    return Math.sin(2 * Math.PI * p);
};

// Ruído reprodutível: os testes batem amostra por amostra.
export class Noise {
    constructor(seed = 1) { this.s = seed; }
    next() {
        this.s ^= this.s << 13; this.s ^= this.s >>> 17; this.s ^= this.s << 5;
        return this.s / 2147483648;
    }
}
