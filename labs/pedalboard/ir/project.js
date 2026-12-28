// Projeto de IR: até quatro camadas (caixa modelada, corpo de violão ou arquivo)
// misturadas e editadas sem perda. Guardar o projeto é guardar só os parâmetros;
// a IR é renderizada de novo a cada mudança.

import { body, cabinet } from './model.js';
import { delayed, filtered, loudness, onset, resample, smoothed, toMinimumPhase } from './tools.js';

export const MAX_LAYERS = 4;
export const BANDS = [
    { type: 'hp', freq: 70, q: .7, gain: 0, on: false }, { type: 'low', freq: 120, q: .7, gain: 0, on: true },
    { type: 'peak', freq: 450, q: 1, gain: 0, on: true }, { type: 'peak', freq: 2600, q: 1.2, gain: 0, on: true },
    { type: 'high', freq: 4500, q: .7, gain: 0, on: true }, { type: 'lp', freq: 9000, q: .7, gain: 0, on: false }
];
export const EDIT = { start: 0, length: 85, fade: .5, size: 100, minimum: false, smooth: 0, gain: 0 };

export const layer = (src, extra = {}) => ({ src, gain: 0, pan: 0, delay: 0, invert: false, mute: false, ...extra });
export const project = (name, layers, edit = {}, bands = {}) => ({ name, layers, edit: { ...EDIT, ...edit }, bands: BANDS.map((b, i) => ({ ...b, ...bands[i] })) });
export const caixa = o => ({ kind: 'caixa', ...o });
export const corpo = o => ({ kind: 'corpo', ...o });

// Uma camada pronta para somar. files: Map id → { fs, channels }.
export function source(src, fs, files) {
    if (src.kind === 'caixa') return [cabinet(src, fs, 8192)];
    if (src.kind === 'corpo') return [body(src, fs, 8192)];
    const file = files?.get(src.id);
    if (!file) throw new Error(`O arquivo ${src.name || 'da camada'} não está neste navegador.`);
    return file.channels.slice(0, 2).map(c => {
        const x = c.subarray(Math.max(0, onset(c) - Math.round(file.fs * .0005)));
        return resample(x.slice(0, Math.round(file.fs * .5)), fs / file.fs);
    });
}

export function render(p, fs, files, cache = new Map()) {
    const active = p.layers.filter(l => !l.mute), solo = active.filter(l => l.solo), list = solo.length ? solo : active;
    if (!list.length) return { left: Float32Array.of(1), right: null, fs };
    const max = Math.round(fs * .5);
    const parts = list.map(l => {
        const id = JSON.stringify(l.src) + fs;
        if (!cache.has(id)) { if (cache.size > 24) cache.delete(cache.keys().next().value); cache.set(id, source(l.src, fs, files)); }
        const raw = cache.get(id);
        // Todas entram com o mesmo volume percebido: o ganho da camada vale o que diz.
        const g = Math.pow(10, (l.gain - loudness(raw[0], fs)) / 20) * (l.invert ? -1 : 1);
        return { raw, g, l };
    });
    const length = Math.min(max, Math.max(...parts.map(({ raw, l }) => raw[0].length + Math.ceil(l.delay * fs / 1000) + 1)));
    const wide = parts.some(({ raw, l }) => raw.length > 1 || Math.abs(l.pan) > .01);
    const left = new Float32Array(length), right = wide ? new Float32Array(length) : null;
    for (const { raw, g, l } of parts) {
        const a = delayed(raw[0], l.delay * fs / 1000, length), b = raw[1] ? delayed(raw[1], l.delay * fs / 1000, length) : a;
        const gl = g * Math.min(1, 1 - l.pan), gr = g * Math.min(1, 1 + l.pan);
        for (let i = 0; i < length; i++) { left[i] += a[i] * (wide ? gl : g); if (right) right[i] += b[i] * gr; }
    }
    const e = p.edit;
    const finish = x => {
        if (e.size !== 100) x = resample(x, e.size / 100);
        x = x.slice(Math.round(e.start * fs / 1000));
        if (e.minimum) x = toMinimumPhase(x);
        if (e.smooth > .005) x = smoothed(x, e.smooth);
        const bands = p.bands.filter(b => b.on && (b.type === 'hp' || b.type === 'lp' || Math.abs(b.gain) > .05));
        if (bands.length) x = filtered(x, fs, bands);
        const n = Math.min(x.length, Math.max(64, Math.round(e.length * fs / 1000))), out = x.slice(0, n), from = Math.floor(n * (1 - Math.max(.03, e.fade)));
        for (let i = from; i < n; i++) out[i] *= .5 + .5 * Math.cos(Math.PI * (i - from) / (n - from));
        return out;
    };
    const l = finish(left), r = right && finish(right);
    const level = r ? Math.max(loudness(l, fs), loudness(r, fs)) : loudness(l, fs), g = Math.pow(10, (e.gain - level) / 20);
    for (let i = 0; i < l.length; i++) { l[i] *= g; if (r) r[i] *= g; }
    return { left: l, right: r, fs };
}

// IRs de fábrica.
export const FACTORY = {
    '1x12-aberta': project('Tweed 1×12 aberta', [layer(caixa({ cab: '1x12', speaker: 'americano', open: true, mic: 'd57', pos: .35, dist: 4 })), layer(caixa({ cab: '1x12', speaker: 'americano', open: true, mic: 'fita', pos: .5, dist: 12, room: .16 }), { gain: -4 })]),
    '2x12-aberta': project('Americana 2×12 aberta', [layer(caixa({ cab: '2x12', speaker: 'americano', open: true, mic: 'd421', pos: .3, dist: 5 })), layer(caixa({ cab: '2x12', speaker: 'americano', open: true, mic: 'capa', pos: .4, dist: 25, room: .25 }), { gain: -6 })]),
    '2x12-azul': project('Azul 2×12', [layer(caixa({ cab: '2x12', speaker: 'azul', open: true, mic: 'd57', pos: .35, dist: 3 })), layer(caixa({ cab: '2x12', speaker: 'azul', open: true, mic: 'fita', pos: .3, dist: 8, room: .15 }), { gain: -2 })]),
    '4x12-verde': project('Verde 4×12', [layer(caixa({ cab: '4x12', speaker: 'verde', mic: 'd57', pos: .28, dist: 2.5 })), layer(caixa({ cab: '4x12', speaker: 'verde', mic: 'fita', pos: .45, dist: 6 }), { gain: -3 })]),
    '4x12-trinta': project('Moderna 4×12', [layer(caixa({ cab: '4x12', speaker: 'trinta', mic: 'd57', pos: .42, dist: 2, thump: .65 })), layer(caixa({ cab: '4x12', speaker: 'trinta', mic: 'd421', pos: .55, dist: 3, thump: .65 }), { gain: -3 })]),
    '4x12-cavada': project('Cavada 4×12', [layer(caixa({ cab: '4x12', speaker: 'setenta', mic: 'd57', pos: .45, dist: 2.5, thump: .6 }))]),
    '4x12-sala': project('Verde na sala', [layer(caixa({ cab: '4x12', speaker: 'verde', mic: 'd57', pos: .3, dist: 3 }), { pan: 0 }), layer(caixa({ cab: '4x12', speaker: 'verde', mic: 'capa', pos: .5, dist: 85, room: .7, size: .6 }), { gain: -7, pan: -.8, delay: 0 }), layer(caixa({ cab: '4x12', speaker: 'verde', mic: 'capa', pos: .3, dist: 95, room: .75, size: .66 }), { gain: -7, pan: .8, delay: .6 })], { length: 160, fade: .6 }),
    '8x10': project('Geladeira 8×10', [layer(caixa({ cab: '8x10', speaker: 'baixo10', mic: 'd421', pos: .4, dist: 6 })), layer(caixa({ cab: '8x10', speaker: 'baixo10', mic: 'bumbo', pos: .3, dist: 3 }), { gain: -4 })]),
    '4x10': project('Neodímio 4×10', [layer(caixa({ cab: '4x10', speaker: 'neodimio', mic: 'capa', pos: .3, dist: 12 }))]),
    '1x15': project('Baixo 1×15', [layer(caixa({ cab: '1x15', speaker: 'baixo15', mic: 'd421', pos: .35, dist: 5 }))]),
    'corpo-folk': project('Corpo folk', [layer(corpo({ body: 'folk' }))], { length: 150 }),
    'corpo-classico': project('Corpo de nylon', [layer(corpo({ body: 'classico' }))], { length: 150 }),
    direto: project('Sem caixa', [])
};
