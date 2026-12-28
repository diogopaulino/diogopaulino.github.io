// Modelo de caixa, falante e microfone que gera respostas ao impulso.
//
// 1. A curva do falante (medida típica de cada família) recebe os modos de ruptura
//    do cone: dezenas de ressonâncias acima de 600 Hz, cuja força muda com o ponto
//    para onde o microfone olha.
// 2. Somam-se a caixa (aberta ou fechada), a proximidade, o ângulo e o microfone.
// 3. A curva vira uma IR de fase mínima.
// 4. Os outros falantes, o chão e a sala chegam depois, cada um com seu atraso.

import { Noise } from '../dsp/base.js';
import { convolve, delayed, minimumPhase } from './tools.js';

const SOUND = 343;

// curve: [Hz, dB] no eixo, de perto. res: ressonância livre. modes: aspereza do cone.
export const SPEAKERS = {
    verde: { name: 'Britânico verde 25 W', inch: 12, res: 75, modes: 3.4, seed: 11, curve: [[40, -14], [75, -1], [110, 1.5], [200, 0], [400, -2], [700, -1.5], [1000, .5], [1500, 3], [2100, 5], [2700, 6], [3300, 2.5], [4000, 4], [4800, 1], [5600, -9], [7000, -19], [10000, -31], [16000, -46]] },
    trinta: { name: 'Britânico 60 W moderno', inch: 12, res: 72, modes: 3.8, seed: 29, curve: [[40, -13], [75, 0], [110, 1.5], [200, 0], [400, -1.5], [700, -.5], [1000, 1], [1500, 4], [2100, 7.5], [2600, 6.5], [3300, 6], [4200, 6], [5000, 2], [6000, -9], [7500, -18], [10000, -29], [16000, -46]] },
    azul: { name: 'Alnico azul 15 W', inch: 12, res: 75, modes: 3.2, seed: 47, curve: [[40, -15], [75, -1], [110, .5], [200, -.5], [400, -1.5], [700, 0], [1000, 1.5], [1500, 3], [2200, 5.5], [3000, 5], [3800, 6.5], [4800, 5], [5800, -2], [7000, -11], [10000, -24], [16000, -42]] },
    setenta: { name: 'Britânico 75 W cavado', inch: 12, res: 85, modes: 3.6, seed: 71, curve: [[40, -14], [85, 1.5], [120, 3], [200, 1], [400, -3], [700, -4], [1000, -2.5], [1500, 0], [2200, 3], [3000, 5], [3800, 7], [4800, 5.5], [5800, -3], [7200, -14], [10000, -26], [16000, -44]] },
    americano: { name: 'Americano de cerâmica', inch: 12, res: 95, modes: 3, seed: 83, curve: [[40, -18], [95, 0], [130, 1], [200, 0], [400, -2], [700, -2], [1000, -.5], [1500, 1.5], [2200, 4], [3000, 5.5], [3800, 4.5], [5000, 5.5], [6200, 0], [7500, -9], [10000, -20], [16000, -38]] },
    estudio: { name: 'Americano de alta potência', inch: 12, res: 60, modes: 1.8, seed: 97, curve: [[40, -9], [60, -1], [100, 1], [200, .5], [400, 0], [700, 0], [1000, 0], [1500, 1], [2200, 2.5], [3000, 3.5], [4000, 3], [5200, 0], [6500, -7], [8000, -14], [10000, -20], [16000, -36]] },
    dez: { name: 'Tweed de 10 polegadas', inch: 10, res: 100, modes: 3.2, seed: 103, curve: [[40, -20], [100, 0], [150, 1.5], [250, 0], [450, -1], [800, .5], [1200, 1.5], [2000, 3.5], [2800, 5.5], [3600, 5], [4800, 4], [6000, -1], [7500, -10], [10000, -21], [16000, -40]] },
    baixo10: { name: 'Baixo clássico de 10', inch: 10, res: 58, modes: 2.6, seed: 131, curve: [[30, -13], [58, 0], [90, 3], [140, 2.5], [250, 0], [450, -2.5], [800, -1.5], [1200, 1], [1900, 4], [2600, 3.5], [3400, 0], [4300, -6], [5500, -14], [8000, -26], [16000, -48]] },
    baixo15: { name: 'Baixo de 15', inch: 15, res: 42, modes: 2.4, seed: 151, curve: [[25, -12], [42, 1], [70, 3.5], [120, 2], [220, 0], [450, -1.5], [800, 0], [1300, 2.5], [1900, 2], [2600, -4], [3400, -12], [5000, -22], [8000, -34], [16000, -54]] },
    neodimio: { name: 'Neodímio com corneta', inch: 10, res: 50, modes: 1.5, seed: 173, curve: [[30, -8], [50, 1], [90, 2], [200, 0], [450, -1], [900, 0], [1800, 1], [3000, 1.5], [4500, 1], [7000, 1], [10000, 0], [13000, -3], [16000, -9]] }
};

export const MICS = {
    d57: { name: 'Dinâmico cardioide', note: 'Médio-agudo na frente', prox: .8, curve: [[30, -16], [60, -8], [100, -4], [200, -1], [500, 0], [1500, .5], [2500, 2.5], [4000, 5], [5500, 6.5], [7500, 4], [10000, 2], [13000, -3], [18000, -14]] },
    d421: { name: 'Dinâmico de diafragma grande', note: 'Encorpado e aberto', prox: .75, curve: [[30, -7], [60, -2], [120, 0], [400, 0], [1500, .5], [3000, 2.5], [5000, 5], [8000, 5], [11000, 2], [15000, -4], [18000, -10]] },
    fita: { name: 'Fita', note: 'Escuro e macio', prox: 1.25, curve: [[30, -2], [60, 1], [150, .5], [1000, 0], [3000, -.5], [5000, -1.5], [8000, -3.5], [12000, -7], [18000, -15]] },
    capa: { name: 'Condensador de capa grande', note: 'Detalhe em cima e embaixo', prox: .7, curve: [[30, -3], [60, 0], [300, 0], [1500, -.5], [3500, .5], [6000, 2], [9000, 3.5], [12000, 3], [18000, -3]] },
    bumbo: { name: 'Dinâmico de graves', note: 'Para baixo: cava 500 Hz', prox: .9, curve: [[25, -4], [50, 4], [90, 5], [180, 0], [400, -5], [800, -4], [1500, 0], [3000, 5], [5000, 6], [8000, 2], [12000, -6], [18000, -18]] },
    plano: { name: 'Medição', note: 'Plano, sem proximidade', prox: 0, curve: [[20, 0], [20000, 0]] }
};

// offsets: os outros falantes em relação ao microfonado, em metros.
export const CABS = {
    '1x12': { name: '1×12', offsets: [], depth: .27, speaker: 'verde' },
    '2x12': { name: '2×12', offsets: [[.33, 0]], depth: .28, speaker: 'azul' },
    '4x12': { name: '4×12', offsets: [[.33, 0], [0, .33], [.33, .33]], depth: .36, speaker: 'trinta' },
    '4x10': { name: '4×10', offsets: [[.28, 0], [0, .28], [.28, .28]], depth: .4, speaker: 'neodimio' },
    '8x10': { name: '8×10', offsets: [[.28, 0], [0, .28], [.28, .28], [0, .56], [.28, .56], [0, .84], [.28, .84]], depth: .4, speaker: 'baixo10' },
    '1x15': { name: '1×15', offsets: [], depth: .42, speaker: 'baixo15' }
};

export const BODIES = {
    folk: { name: 'Folk de aço', air: 98, top: 196, seed: 5, bright: 1, gain: [8, 9, 5] },
    jumbo: { name: 'Jumbo', air: 88, top: 172, seed: 19, bright: 1.15, gain: [9, 8, 6] },
    auditorio: { name: 'Auditório', air: 108, top: 212, seed: 31, bright: 1.05, gain: [6, 7, 5] },
    classico: { name: 'Clássico de nylon', air: 96, top: 182, seed: 43, bright: .75, gain: [8, 9, 6] }
};

// Lê uma curva [Hz, dB] com transição macia entre os pontos.
function at(points, f) {
    const [first] = points, last = points[points.length - 1];
    if (f <= first[0]) return first[1] - 12 * Math.log2(first[0] / f);
    if (f >= last[0]) return last[1] - 24 * Math.log2(f / last[0]);
    let i = 1;
    while (points[i][0] < f) i++;
    const [fa, a] = points[i - 1], [fb, b] = points[i], t = Math.log(f / fa) / Math.log(fb / fa);
    return a + (b - a) * (.25 - .25 * Math.cos(Math.PI * t) + .5 * t);
}
const bump = (f, center, width) => Math.exp(-Math.pow(Math.log2(f / center) * width, 2));

// Dois polos: os agudos são direcionais e somem fora do eixo e nas reflexões.
function dull(x, hz, fs) {
    const y = new Float32Array(x.length), a = 1 - Math.exp(-2 * Math.PI * hz / fs);
    let z = 0, w = 0;
    for (let i = 0; i < x.length; i++) { z += a * (x[i] - z); w += a * (z - w); y[i] = w; }
    return y;
}

export const CAB_DEFAULT = { cab: '4x12', speaker: 'verde', open: false, mic: 'd57', pos: .3, dist: 3, angle: 0, room: .08, size: .4, thump: .5, age: .3 };

// pos: 0 no centro do cone, 1 na borda. dist em cm. angle em graus. O resto de 0 a 1.
export function cabinet(options, fs, length = 4096) {
    const p = { ...CAB_DEFAULT, ...options }, spk = SPEAKERS[p.speaker], cab = CABS[p.cab], mic = MICS[p.mic];
    const size = 8192, half = size / 2, mag = new Float64Array(half + 1), rnd = new Noise(spk.seed * 7919 + 13), modes = [];
    // Modos do cone: frequência, largura, força e fase espacial.
    for (let f = 620 * 12 / spk.inch; f < 9000; f *= 1.075 + .06 * Math.abs(rnd.next())) modes.push({ f, q: 5 + 11 * Math.abs(rnd.next()), g: rnd.next() * spk.modes * Math.min(1, f / 1500 + .2), k: rnd.next() * 5 });
    for (const m of modes) m.g *= (1 - .35 * p.age) * (Math.cos(p.pos * m.k * 1.7 + m.k) * .75 + .35) * 1.5;
    const d = p.dist / 100 + .02, away = p.angle / 60, low = spk.res * (p.open ? 1.02 : 1.32);
    for (let k = 1; k <= half; k++) {
        const f = k * fs / size;
        let g = at(spk.curve, f) + at(mic.curve, f);
        for (const m of modes) {
            const r = (f / m.f - m.f / f) * m.q;
            if (r > -9 && r < 9) g += m.g / (1 + r * r);
        }
        // Fora do centro e fora do eixo, menos agudo e um pouco mais de médio-grave.
        const hi = (f / 2300) ** 2, side = (f / 3600) ** 2;
        g += p.pos * (1.6 * bump(f, 480, 1) - 11 * hi / (1 + hi)) - away * 7 * side / (1 + side) - p.age * 3 * Math.min(f / 5000, 1) ** 2;
        if (p.open) {
            // Aberta: a onda de trás cancela o grave e reforça perto de 210 Hz.
            const path = f * (cab.depth * 2 + .16) * 2 / SOUND;
            g += 20 * Math.log10(Math.min(1, .12 + path * .95)) + 2.2 * bump(f, 210, 1.6);
        } else {
            // Fechada: ressonância da caixa, corte rápido abaixo e ondas entre frente e fundo.
            const x = f / low, stand = SOUND / (2 * cab.depth);
            g += (1 + 5 * p.thump) * bump(f, low * 1.12, 1.9) - (x < 1 ? 7 * Math.pow(1 - x, 1.4) : 0);
            for (let n = 1; n < 4; n++) g += (n & 1 ? -1.6 : 1.2) / n / (1 + ((f / (stand * n) - stand * n / f) * 6) ** 2);
        }
        // Proximidade: perto do cone, microfones direcionais reforçam o grave.
        const wave = SOUND / (2 * Math.PI * f);
        g += mic.prox * 4 * Math.log10((1 + (wave / d) ** 2) / (1 + (wave / .3) ** 2));
        mag[k] = Math.pow(10, g / 20);
    }
    mag[0] = mag[1] * .1;
    const direct = minimumPhase(mag, size).slice(0, 2600), out = new Float32Array(length);
    const add = (x, delay, gain) => { const y = delayed(x, delay, length); for (let i = 0; i < length; i++) out[i] += y[i] * gain; };
    add(direct, 0, 1);
    if (cab.offsets.length) {
        const far = dull(direct, 900 + 2600 * Math.min(1, d / .6), fs);
        for (const [x, y] of cab.offsets) { const path = Math.hypot(d, Math.hypot(x, y) - p.pos * .1); add(far, (path - d) / SOUND * fs, d / path * .85); }
    }
    const floor = 2 * Math.hypot(.35, d / 2);
    add(dull(direct, 3800, fs), (floor - d) / SOUND * fs, d / floor * .6);
    if (p.open) add(dull(direct, 1500, fs), 1.5 / SOUND * fs, -.05 - .25 * p.room);
    if (p.room > .005) {
        const tail = new Float32Array(Math.min(length, Math.round(fs * (.04 + .32 * p.size)))), n = new Noise(977), t60 = .06 + .4 * p.size;
        for (let i = Math.round(fs * .003 * (1 + 2 * p.size)); i < tail.length; i++) tail[i] = n.next() * Math.exp(-6.9 * i / fs / t60) * Math.min(1, i / fs / .004) * .055;
        for (let i = 0; i < 7; i++) { const s = Math.round(fs * (.004 + .013 * p.size) * (1 + i * .83 + .3 * n.next())); if (s < tail.length) tail[s] += (i & 1 ? -1 : 1) * .34 / (1 + i * .6); }
        const wet = convolve(dull(direct, 4500, fs).slice(0, 1200), tail), g = p.room * p.room * 2.4 + p.room * .5;
        for (let i = 0; i < Math.min(length, wet.length); i++) out[i] += wet[i] * g;
    }
    return out;
}

export const BODY_DEFAULT = { body: 'folk', amount: .7, piezo: .6, air: .5, mic: 'capa', room: .12, size: .35 };

// Corpo de violão: ar da boca, tampo e dezenas de modos menores soando em paralelo.
// Tira o som de plástico do captador de rastilho e devolve a madeira.
export function body(options, fs, length = 8192) {
    const p = { ...BODY_DEFAULT, ...options }, b = BODIES[p.body], mic = MICS[p.mic], rnd = new Noise(b.seed * 104729 + 7), wood = new Float32Array(length);
    wood[0] = 1;
    const ring = (f, q, g) => {
        const tau = q / (Math.PI * f), w = 2 * Math.PI * f / fs, n = Math.min(length, Math.ceil(tau * 7 * fs));
        for (let i = 1; i < n; i++) wood[i] += p.amount * g * w * Math.exp(-i / fs / tau) * Math.sin(w * i);
    };
    ring(b.air, 9, b.gain[0] * .11 * (.5 + p.air));
    ring(b.top, 14, b.gain[1] * .09);
    ring(b.top * 1.93, 17, b.gain[2] * .075);
    for (let f = b.top * 2.4; f < 9000; f *= 1.045 + .05 * Math.abs(rnd.next())) ring(f, 16 + 22 * Math.abs(rnd.next()), rnd.next() * .2 * Math.pow(500 / (f + 300), .25) * b.bright);
    const size = 16384, half = size / 2, mag = new Float64Array(half + 1);
    for (let i = 1; i <= half; i++) {
        const f = i * fs / size;
        let g = at(mic.curve, f) + 4 * p.piezo * b.bright * bump(f, 7000, 1.1) - 9 * p.piezo * bump(f, 1700, .95);
        g += 2.5 * p.air * Math.min(1, f / 6000) - Math.max(0, f - 12000) / 1100 - (f < 80 ? 22 * Math.log2(80 / f) : 0);
        mag[i] = Math.pow(10, g / 20);
    }
    mag[0] = mag[1];
    let out = convolve(wood, minimumPhase(mag, size).slice(0, 2048)).slice(0, length);
    if (p.room > .005) {
        const n = new Noise(311), tail = new Float32Array(Math.min(length, Math.round(fs * (.05 + .12 * p.size)))), t60 = .08 + .5 * p.size;
        for (let i = Math.round(fs * .004); i < tail.length; i++) tail[i] = n.next() * Math.exp(-6.9 * i / fs / t60) * .18 * p.room;
        tail[0] = 1;
        out = convolve(out, tail).slice(0, length);
    }
    return out;
}
