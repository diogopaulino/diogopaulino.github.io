// Ferramentas de resposta ao impulso: espectro, fase mínima, reamostragem,
// alinhamento, deconvolução e casamento de timbre.

import { Biquad, FFT } from '../dsp/base.js';

const ffts = new Map();
const fft = n => { if (!ffts.has(n)) ffts.set(n, new FFT(n)); return ffts.get(n); };
const pow2 = n => 1 << Math.ceil(Math.log2(Math.max(2, n)));

function spectrum(x, size) {
    const re = new Float64Array(size), im = new Float64Array(size);
    for (let i = 0; i < Math.min(x.length, size); i++) re[i] = x[i];
    fft(size).run(re, im);
    return { re, im };
}

// Média da energia em fração de oitava, bin a bin (em módulo).
function octaves(power, octave) {
    const half = power.length - 1, sum = new Float64Array(half + 2), out = new Float64Array(half + 1), w = Math.pow(2, octave / 2);
    for (let k = 0; k <= half; k++) sum[k + 1] = sum[k] + power[k];
    for (let k = 0; k <= half; k++) {
        const a = Math.floor(k / w), b = Math.max(a + 1, Math.min(half + 1, Math.ceil(k * w) + 1));
        out[k] = Math.sqrt((sum[b] - sum[a]) / (b - a));
    }
    return out;
}
const powers = (s, half) => Float64Array.from({ length: half + 1 }, (_, k) => s.re[k] ** 2 + s.im[k] ** 2);

// Fase mínima pelo cepstro real: mesma cor, energia toda no começo.
export function minimumPhase(mag, size) {
    const re = new Float64Array(size), im = new Float64Array(size), f = fft(size), half = size / 2;
    for (let k = 0; k <= half; k++) { const v = Math.log(Math.max(mag[k], 1e-6)); re[k] = v; if (k && k < half) re[size - k] = v; }
    f.run(re, im, true);
    for (let i = 1; i < half; i++) { re[i] *= 2; re[size - i] = 0; }
    im.fill(0);
    f.run(re, im);
    for (let k = 0; k < size; k++) { const e = Math.exp(re[k]), a = im[k]; re[k] = e * Math.cos(a); im[k] = e * Math.sin(a); }
    f.run(re, im, true);
    return Float32Array.from(re);
}
export function toMinimumPhase(x) {
    const size = pow2(x.length) * 4;
    return minimumPhase(powers(spectrum(x, size), size / 2).map(Math.sqrt), size).slice(0, x.length);
}
export function smoothed(x, octave) {
    const size = Math.max(8192, pow2(x.length) * 2);
    return minimumPhase(octaves(powers(spectrum(x, size), size / 2), octave), size).slice(0, x.length);
}

// Curva em dB sobre frequências logarítmicas, com média em fração de oitava.
export function curve(x, fs, { points = 240, lo = 20, hi = 20000, octave = 1 / 12 } = {}) {
    const size = Math.max(16384, pow2(x.length)), half = size / 2, p = powers(spectrum(x, size), half), out = new Float32Array(points);
    const sum = new Float64Array(half + 2), w = Math.pow(2, octave / 2);
    for (let k = 0; k <= half; k++) sum[k + 1] = sum[k] + p[k];
    for (let i = 0; i < points; i++) {
        const f = lo * Math.pow(hi / lo, i / (points - 1)), c = f / fs * size;
        // Limites fracionários: a soma acumulada interpola entre os bins, sem degraus no grave.
        const at = v => { const q = Math.max(0, Math.min(half, v)), k = Math.floor(q); return sum[k] + (sum[k + 1] - sum[k]) * (q - k); };
        const reach = Math.max(1, c * (w - 1 / w)) / 2, a = Math.max(0, c + .5 - reach), b = Math.min(half, c + .5 + reach);
        out[i] = f > fs / 2 ? -120 : 10 * Math.log10((at(b) - at(a)) / (b - a) + 1e-14);
    }
    return out;
}

// Sinc com janela: muda a taxa de amostragem ou o "tamanho" da caixa.
export function resample(x, ratio) {
    if (Math.abs(ratio - 1) < 1e-6) return x;
    const n = Math.max(1, Math.round(x.length * ratio)), out = new Float32Array(n), cut = Math.min(1, ratio), reach = Math.ceil(24 / cut);
    for (let i = 0; i < n; i++) {
        const p = i / ratio, c = Math.floor(p);
        let s = 0;
        for (let k = Math.max(0, c - reach + 1); k <= Math.min(x.length - 1, c + reach); k++) {
            const t = p - k, u = Math.PI * t * cut;
            s += x[k] * (Math.abs(u) < 1e-9 ? 1 : Math.sin(u) / u) * (.5 + .5 * Math.cos(Math.PI * t / (reach + 1)));
        }
        out[i] = s * cut;
    }
    return out;
}

export function delayed(x, samples, length = x.length + Math.max(0, Math.ceil(samples))) {
    const out = new Float32Array(length), d = Math.floor(samples), f = samples - d;
    for (let i = 0; i < x.length; i++) {
        const k = i + d;
        if (k >= 0 && k < length) out[k] += x[i] * (1 - f);
        if (f && k + 1 >= 0 && k + 1 < length) out[k + 1] += x[i] * f;
    }
    return out;
}

export function convolve(a, b) {
    const n = a.length + b.length - 1, size = pow2(n), A = spectrum(a, size), B = spectrum(b, size);
    for (let k = 0; k < size; k++) { const r = A.re[k] * B.re[k] - A.im[k] * B.im[k]; A.im[k] = A.re[k] * B.im[k] + A.im[k] * B.re[k]; A.re[k] = r; }
    fft(size).run(A.re, A.im, true);
    return Float32Array.from(A.re.subarray(0, n));
}

export const peak = x => { let p = 0; for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > p) p = a; } return p; };

// Início do som: primeiro ponto acima de 5% do pico.
export function onset(x) {
    const limit = peak(x) * .05;
    return Math.max(0, x.findIndex(v => Math.abs(v) > limit));
}

// Atraso, em amostras, que melhor sobrepõe b a a, e se a polaridade está trocada.
export function align(a, b, range = 480) {
    const size = pow2(a.length + b.length), A = spectrum(a, size), B = spectrum(b, size);
    for (let k = 0; k < size; k++) { const r = A.re[k] * B.re[k] + A.im[k] * B.im[k], i = A.im[k] * B.re[k] - A.re[k] * B.im[k]; A.re[k] = r; A.im[k] = i; }
    fft(size).run(A.re, A.im, true);
    let best = 0, at = 0;
    for (let d = -range; d <= range; d++) { const v = A.re[(d + size) % size]; if (Math.abs(v) > Math.abs(best)) { best = v; at = d; } }
    return { shift: at, invert: best < 0 };
}

// Volume percebido: energia ponderada pelo ouvido e pelo espectro de uma guitarra.
export function loudness(x, fs) {
    const c = curve(x, fs, { points: 96, lo: 70, hi: 7000, octave: 1 / 6 });
    let e = 0;
    for (let i = 0; i < 96; i++) { const f = 70 * Math.pow(100, i / 95); e += Math.pow(10, c[i] / 10) * Math.pow(f / 700, -.55) / (1 + Math.pow(120 / f, 2)); }
    return 10 * Math.log10(e / 96 + 1e-14);
}

export function filtered(x, fs, bands) {
    const y = Float64Array.from(x);
    for (const b of bands) new Biquad().set(b.type, b.freq, b.q, b.gain || 0, fs).run(y, y.length);
    return Float32Array.from(y);
}

// Varredura exponencial (Farina) para medir uma caixa de verdade.
export function makeSweep(fs, seconds = 6, lo = 25, hi = Math.min(20000, fs * .46)) {
    const n = Math.round(fs * seconds), k = Math.log(hi / lo), x = new Float32Array(n), fade = fs * .03;
    for (let i = 0; i < n; i++) x[i] = .5 * Math.sin(2 * Math.PI * lo * seconds / k * (Math.exp(i / n * k) - 1)) * Math.min(1, i / fade, (n - i) / fade);
    return x;
}
// Divide o que o microfone gravou pela varredura. `quality` é a distância, em dB,
// entre o pico e o ruído que vem antes dele: diz se a captura presta.
export function deconvolve(take, sweep, fs, length = 8192) {
    const size = pow2(take.length + sweep.length), T = spectrum(take, size), S = spectrum(sweep, size);
    let top = 0;
    for (let k = 0; k < size / 2; k++) top = Math.max(top, S.re[k] ** 2 + S.im[k] ** 2);
    for (let k = 0; k < size; k++) {
        const d = S.re[k] ** 2 + S.im[k] ** 2 + top * 1e-5, r = (T.re[k] * S.re[k] + T.im[k] * S.im[k]) / d;
        T.im[k] = (T.im[k] * S.re[k] - T.re[k] * S.im[k]) / d; T.re[k] = r;
    }
    fft(size).run(T.re, T.im, true);
    let at = 0, top2 = 0;
    for (let i = 0; i < size / 2; i++) if (Math.abs(T.re[i]) > top2) { top2 = Math.abs(T.re[i]); at = i; }
    if (!top2) throw new Error('O microfone não captou nada.');
    const start = Math.max(0, at - Math.round(fs * .001)), ir = new Float32Array(length);
    for (let i = 0; i < length; i++) ir[i] = T.re[start + i] / top2;
    let noise = 0, n = 0;
    for (let i = Math.max(0, start - 2400); i < start - 48; i++, n++) noise += T.re[i] ** 2;
    return { ir, quality: n > 200 ? 20 * Math.log10(top2) - 10 * Math.log10(noise / n + 1e-20) : 60, latency: at / fs };
}

// Espectro médio de um trecho longo (método de Welch).
export function average(x) {
    const size = 8192, half = size / 2, sum = new Float64Array(half + 1), re = new Float64Array(size), im = new Float64Array(size);
    let frames = 0;
    for (let o = 0; o + size <= x.length; o += half) {
        let e = 0;
        for (let i = 0; i < size; i++) { const v = x[o + i]; e += v * v; re[i] = v * (.5 - .5 * Math.cos(2 * Math.PI * i / size)); }
        if (e / size < 1e-7) continue;
        im.fill(0);
        fft(size).run(re, im);
        for (let k = 0; k <= half; k++) sum[k] += re[k] * re[k] + im[k] * im[k];
        frames++;
    }
    if (!frames) throw new Error('O trecho está em silêncio ou é curto demais.');
    return sum.map(v => v / frames);
}
// IR que leva o timbre médio `from` ao de `to`. Não corrige onde não há sinal.
export function match(from, to, fs, { amount = 1, octave = 1 / 3, limit = 18 } = {}) {
    const half = from.length - 1, size = half * 2, level = m => octaves(m, octave).map(v => 20 * Math.log10(v + 1e-9));
    const a = level(from), b = level(to), bin = f => Math.min(half, Math.round(f / fs * size)), mag = new Float64Array(half + 1);
    let mean = 0, norm = 0;
    for (let k = bin(150); k <= bin(4000); k++) { mean += (b[k] - a[k]) / k; norm += 1 / k; }
    mean /= norm;
    for (let k = 0; k <= half; k++) {
        const f = k * fs / size, edge = Math.min(1, f / 60) * (f > 9000 ? Math.max(0, 1 - (f - 9000) / 6000) : 1);
        mag[k] = Math.pow(10, Math.max(-limit * 1.6, Math.min(limit, (b[k] - a[k] - mean) * amount)) * edge / 20);
    }
    return minimumPhase(mag, size);
}

// Decaimento espectral: uma curva por instante, para o gráfico em cascata.
export function waterfall(x, fs, { rows = 26, step = .0007, points = 130, lo = 60, hi = 10000 } = {}) {
    return Array.from({ length: rows }, (_, i) => {
        const at = Math.round(i * step * fs), part = new Float32Array(Math.max(16, x.length - at));
        for (let k = 0; k < part.length; k++) part[k] = (x[at + k] || 0) * (i && k < 24 ? k / 24 : 1);
        return curve(part, fs, { points, lo, hi, octave: 1 / 10 });
    });
}
