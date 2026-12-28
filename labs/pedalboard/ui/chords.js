// Acordes: escolhe a digitação que uma mão faria e adapta à afinação em uso.

import { TUNINGS } from '../dsp/sampler.js';

export const NOTES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
export const noteName = midi => NOTES[((midi % 12) + 12) % 12];

const OPEN = {
    '0': [-1, 3, 2, 0, 1, 0], '2': [-1, -1, 0, 2, 3, 2], '4': [0, 2, 2, 1, 0, 0], '7': [3, 2, 0, 0, 0, 3], '9': [-1, 0, 2, 2, 2, 0], '5': [1, 3, 3, 2, 1, 1],
    '2m': [-1, -1, 0, 2, 3, 1], '4m': [0, 2, 2, 0, 0, 0], '9m': [-1, 0, 2, 2, 1, 0]
};
// Formas com pestana: baixo na 6ª corda (E) e na 5ª (A).
const SHAPES = { '': [[0, 2, 2, 1, 0, 0], [-1, 0, 2, 2, 2, 0]], m: [[0, 2, 2, 0, 0, 0], [-1, 0, 2, 2, 1, 0]], dim: [null, [-1, 0, 1, 2, 1, -1]] };

export function shape(root, kind, power) {
    const e = (root - 4 + 12) % 12, a = (root - 9 + 12) % 12;
    if (power) return e < a ? [e, e + 2, e + 2, -1, -1, -1] : [-1, a, a + 2, a + 2, -1, -1];
    if (OPEN[root + kind]) return OPEN[root + kind];
    const useA = !SHAPES[kind][0] || a < e, [form, fret] = useA ? [SHAPES[kind][1], a] : [SHAPES[kind][0], e];
    return form.map(f => f < 0 ? -1 : f + fret);
}
// Graus do campo harmônico: maior ou menor natural.
const FIELD = { maior: [[0, ''], [2, 'm'], [4, 'm'], [5, ''], [7, ''], [9, 'm'], [10, '']], menor: [[0, 'm'], [3, ''], [5, 'm'], [7, 'm'], [7, ''], [8, ''], [10, '']] };
export const field = (key, mode) => FIELD[mode].map(([d, kind]) => ({ root: (key + d) % 12, kind, name: NOTES[(key + d) % 12] + (kind === 'dim' ? '°' : kind) }));

// Digitações pensadas na afinação padrão. Numa afinação solta de outro jeito, corrige
// corda a corda, mantendo a transposição geral (meio tom abaixo soa meio tom abaixo).
export function fit(kind, tuning) {
    const std = TUNINGS[kind].std, open = TUNINGS[kind][tuning] || std, all = open[open.length - 1] - std[std.length - 1];
    return (s, f) => f < 0 ? -1 : f + std[s] + all - open[s];
}
