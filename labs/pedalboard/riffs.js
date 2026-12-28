// Frases prontas, escritas para o lab. Cada uma vira uma lista de eventos em
// batidas; o motor dispara no relógio do áudio.
// Cordas: 0 é a mais grave. Casas −1 não soam.

import { Noise } from './dsp/base.js';

const GROOVES = {
    rock: { name: 'Rock', steps: 16, lines: { bumbo: 'X.......X.x.....', caixa: '....X.......X...', chimbal: 'x.x.x.x.x.x.x.x.' } },
    reto: { name: 'Rock reto', steps: 32, lines: { bumbo: 'X.....x.X.......X.....x.X..x....', caixa: '....X.......X.......X.......X.o.', chimbal: 'x.x.x.x.x.x.x.x.x.x.x.x.x.x.x...', aberto: '..............................x.', ataque: 'x...............................' } },
    metal: { name: 'Metal', steps: 16, lines: { bumbo: 'X.xxX.xxX.xxX.xx', caixa: '....X.......X...', conducao: 'x...x...x...x...' } },
    funk: { name: 'Funk', steps: 16, swing: .12, lines: { bumbo: 'X..x..x...X..x..', caixa: '....X..o.o..X..o', chimbal: 'xoxoxoxoxoxoxox.', aberto: '...............x' } },
    blues: { name: 'Shuffle', steps: 12, triplet: true, lines: { bumbo: 'X.....X.x...', caixa: '...X.....X..', conducao: 'x.xx.xx.xx.x' } },
    baiao: { name: 'Baião', steps: 16, lines: { bumbo: 'X..X....X..X....', aro: '......x...x...x.', chimbal: 'x.x.x.x.x.x.x.x.' } },
    samba: { name: 'Samba', steps: 16, lines: { bumbo: 'o..xX..xo..xX..x', aro: 'x.x..x.x.x..x.x.', chimbal: 'xoxxxoxxxoxxxoxx' } },
    balada: { name: 'Balada', steps: 16, lines: { bumbo: 'X......xX.......', aro: '....x.......x...', chimbal: 'x.o.x.o.x.o.x.o.' } },
    surfe: { name: 'Surfe', steps: 16, lines: { bumbo: 'X.....x.X.......', caixa: '....X.x.....X...', conducao: 'x.x.x.x.x.x.x.x.' } }
};
export { GROOVES };

function write(build, beats, seed) {
    const events = [], rnd = new Noise(seed), ends = new Map();
    const add = e => events.push(e);
    const n = (b, s, f, len = .5, v = .8, art = '') => {
        const at = Math.max(0, b + rnd.next() * .008);
        add({ b: at, s, f, v: Math.min(1, Math.max(.1, v + rnd.next() * .05)), art });
        ends.set(s + ':' + at, { b: b + len, s });
    };
    const ch = (b, frets, len = .5, v = .8, dir = 1, art = '', spread = .022) => {
        const live = frets.map((f, s) => [s, f]).filter(([, f]) => f >= 0);
        if (dir < 0) live.reverse();
        live.forEach(([s, f], i) => n(b + i * spread, s, f, len - i * spread, v * (1 - i * .025), art));
    };
    build({ n, ch, bend: (b, s, bend) => add({ b, s, bend }), vib: (b, s, vib) => add({ b, s, vib }) });
    // Uma nota só é cortada se outra não tiver começado na mesma corda antes.
    for (const { b, s } of ends.values()) if (!events.some(e => e.f !== undefined && e.s === s && Math.abs(e.b - b) < .03)) add({ b: b % beats, s, off: true });
    return events.sort((x, y) => x.b - y.b);
}

const P = (s, f) => { const c = [-1, -1, -1, -1, -1, -1]; c[s] = f; c[s + 1] = f + 2; if (s < 3) c[s + 2] = f + 2; return c; };
const RIFFS = {
    // Guitarra
    asfalto: ['Asfalto', 'guitarra', 118, 16, 'reto', ({ n, ch }) => {
        for (const [o, list] of [[0, [[0, 1, 0], [1.5, 1, 0], [2, 0, 3], [3, 0, 5]]], [4, [[0, 1, 0], [1.5, 1, 0], [2, 1, 5], [3, 1, 3]]], [8, [[0, 1, 0], [1.5, 1, 0], [2, 0, 3], [3, 0, 5]]], [12, [[0, 1, 5], [1, 1, 3], [2, 0, 3]]]]) {
            for (const [b, s, f] of list) ch(o + b, P(s, f), b === 0 ? 1.4 : .9, .92);
            n(o + .5, 1, 0, .4, .6, 'mute'); n(o + 1, 1, 0, .4, .6, 'mute');
            n(o + 2.5, 1, 0, .4, .6, 'mute');
        }
        n(15, 2, 2, .5, .9); n(15.5, 2, 0, .5, .8, 'legato');
    }],
    bigorna: ['Bigorna', 'guitarra', 148, 16, 'metal', ({ n, ch }) => {
        for (const o of [0, 4, 8, 12]) {
            for (const b of [0, .5, .75, 1, 1.5, 1.75, 2, 2.5, 2.75]) { n(o + b, 0, 0, .22, b % 1 ? .75 : .95, 'mute'); }
            const end = { 0: [[3, 0, 1], [3.5, 0, 3]], 4: [[3, 0, 5], [3.5, 0, 6]], 8: [[3, 0, 1], [3.5, 0, 3]], 12: [[2, 1, 7], [3, 1, 6], [3.5, 1, 5]] }[o];
            for (const [b, s, f] of end) ch(o + b, P(s, f), .48, 1);
        }
    }],
    janela: ['Janela', 'guitarra', 82, 16, 'balada', ({ n }) => {
        [[-1, 3, 2, 0, 0, 0], [-1, 0, 2, 2, 1, 3], [1, -1, 3, 2, 1, 0], [3, -1, 0, 0, 1, 3]].forEach((c, k) => {
            const root = c[1] >= 0 && c[0] < 0 ? 1 : 0;
            [root, 3, 4, 5, 2, 4, 3, 5].forEach((s, i) => n(k * 4 + i * .5, s, Math.max(0, c[s]), 3.9 - i * .5, i ? .55 + .1 * (i === 3) : .75));
        });
    }],
    esquina: ['Esquina', 'guitarra', 66, 16, 'blues', ({ n, bend, vib }) => {
        const t = 1 / 3;
        n(.0, 3, 5, .6, .7); n(2 * t, 3, 7, .3, .8); bend(2 * t + .02, 3, 2); n(1 + t, 4, 5, .6, .85); n(2, 4, 8, .5, .9); n(2 + 2 * t, 4, 5, .4, .7); n(3, 3, 7, 1, .8); vib(3.3, 3, .5);
        n(4 + t, 3, 5, .3, .6); n(4 + 2 * t, 2, 7, .4, .7); n(5, 3, 5, .3, .7); n(5 + t, 3, 7, 1.2, .95); bend(5 + t + .05, 3, 2); vib(6, 3, .4); n(6 + 2 * t, 3, 5, .3, .6); n(7, 2, 7, .9, .75); vib(7.2, 2, .5);
        n(8, 4, 8, .6, 1); bend(8.05, 4, 2); n(8 + 2 * t, 4, 8, .3, .8); bend(9, 4, 0); n(9 + t, 4, 5, .3, .7); n(9 + 2 * t, 3, 7, .3, .7); n(10, 3, 5, .3, .7); n(10 + t, 3, 7, .3, .7); n(10 + 2 * t, 4, 5, .3, .75); n(11, 5, 5, 1, .85); vib(11.2, 5, .6);
        n(12 + t, 5, 8, .3, .95); bend(12 + t + .04, 5, 1); n(12 + 2 * t, 5, 5, .3, .75); n(13, 4, 8, .4, .8); n(13 + 2 * t, 4, 5, .3, .7); n(14, 3, 7, .4, .8); n(14 + 2 * t, 3, 5, .3, .65); n(15, 2, 7, .95, .8); vib(15.2, 2, .6);
    }],
    calcada: ['Calçada', 'guitarra', 104, 8, 'funk', ({ ch }) => {
        const a = [-1, -1, 5, 5, 5, 5], b = [-1, -1, 7, 7, 7, 7];
        '1.x1xx1x.x1xx1x1'.split('').forEach((c, i) => { if (c === '1') ch(i / 4, a, .2, .85, i & 1 ? -1 : 1, '', .01); if (c === 'x') ch(i / 4, a, .1, .55, i & 1 ? -1 : 1, 'dead', .01); });
        '1.x1xx1x.x1x2x2x'.split('').forEach((c, i) => { const o = 4 + i / 4; if (c === '1' || c === '2') ch(o, c === '1' ? a : b, .2, .85, i & 1 ? -1 : 1, '', .01); if (c === 'x') ch(o, a, .1, .55, i & 1 ? -1 : 1, 'dead', .01); });
    }],
    farol: ['Farol', 'guitarra', 74, 16, 'balada', ({ n, ch }) => {
        [[3, 9, 4, 10, 5, 7], [3, 9, 4, 9, 5, 7], [3, 7, 4, 9, 5, 5], [3, 6, 4, 7, 5, 4]].forEach((c, k) => {
            const o = k * 4; ch(o, [-1, [7, 7, 5, 4][k], -1, -1, -1, -1], 3.8, .6);
            [0, .75, 1.5, 2.25, 3, 3.5].forEach((b, i) => n(o + b + .02, c[(i % 3) * 2], c[(i % 3) * 2 + 1], .7, .75 - (i % 2) * .15));
        });
    }],
    mare: ['Maré alta', 'guitarra', 156, 16, 'surfe', ({ n }) => {
        const line = [[0, 0], [0, 0], [0, 3], [0, 3], [1, 0], [1, 0], [1, 2], [1, 2], [1, 3], [1, 3], [1, 2], [1, 2], [1, 0], [1, 0], [0, 3], [0, 3]];
        for (let i = 0; i < 64; i++) { const [s, f] = line[(i >> 1) % 16], up = i >= 32 ? 5 : 0; n(i / 4, up && f + up > 8 && s === 1 ? 2 : s, up && f + up > 8 && s === 1 ? f : f + up, .24, i % 2 ? .55 : .8); }
    }],
    domingo: ['Domingo', 'guitarra', 98, 16, 'samba', ({ ch, n }) => {
        [[5, -1, 5, 6, 5, -1], [-1, 5, 7, 5, 7, -1], [-1, 3, 5, 4, 5, -1], [-1, 5, 7, 6, 8, -1]].forEach((c, k) => {
            const root = c[0] >= 0 ? 0 : 1, top = c.map((f, s) => s > 1 ? f : -1);
            for (const [b, l] of [[.75, .2], [1.5, .45], [2.25, .2], [3, .2], [3.5, .4]]) ch(k * 4 + b, top, l, .7, b % 1 === .5 ? -1 : 1, '', .008);
            n(k * 4, root, c[root], .7, .75); n(k * 4 + 2, root, c[root], .7, .65);
        });
    }],
    // Baixo
    marcha: ['Marcha', 'baixo', 124, 16, 'reto', ({ n }) => { [[0, 5], [0, 3], [1, 3], [0, 0]].forEach(([s, f], k) => { for (let i = 0; i < 8; i++) n(k * 4 + i / 2, s, i === 7 ? f + 2 : f, .45, i % 2 ? .7 : .9); }); }],
    escada: ['Escada', 'baixo', 100, 8, 'funk', ({ n }) => {
        for (const [b, s, f, l, v, a] of [[0, 0, 5, .4, .95], [.5, 0, 5, .1, .5, 'dead'], [.75, 2, 7, .2, .85], [1.25, 0, 5, .1, .45, 'dead'], [1.5, 1, 7, .3, .8], [2, 0, 5, .2, .9], [2.5, 0, 8, .2, .75], [2.75, 1, 5, .2, .8], [3.25, 1, 7, .2, .75], [3.5, 2, 5, .4, .8],
            [4, 0, 5, .4, .95], [4.5, 0, 5, .1, .5, 'dead'], [4.75, 2, 7, .2, .85], [5.5, 2, 5, .2, .8], [5.75, 1, 7, .2, .75], [6, 0, 3, .4, .95], [6.5, 0, 3, .1, .5, 'dead'], [6.75, 1, 5, .3, .85], [7.25, 0, 3, .2, .7], [7.5, 0, 4, .4, .85]]) n(b, s, f, l, v, a);
    }],
    forro: ['Pé de serra', 'baixo', 108, 8, 'baiao', ({ n }) => { [[1, 0, 2, 2], [1, 5, 2, 7]].forEach(([s, f, s2, f2], k) => { const o = k * 4; n(o, s, f, .7, .9); n(o + .75, s2, f2, .5, .8); n(o + 1.5, s, f, .4, .7); n(o + 2, s, f, .7, .9); n(o + 2.75, s2, f2, .5, .85); n(o + 3.5, s2, f2 - 2, .4, .7); }); }],
    trator: ['Trator', 'baixo', 92, 8, 'rock', ({ n, vib }) => { for (const [b, s, f, l, v] of [[0, 0, 0, .9, 1], [1, 0, 0, .4, .8], [1.5, 0, 3, .4, .9], [2, 0, 5, .9, 1], [3, 0, 3, .4, .85], [3.5, 0, 0, .9, .9], [4.5, 0, 0, .4, .8], [5, 0, 6, .45, .95], [5.5, 0, 5, .4, .9], [6, 0, 3, 1.4, 1], [7.5, 0, 1, .45, .9]]) n(b, s, f, l, v); vib(6.4, 0, .3); }],
    // Violão
    rede: ['Rede', 'nylon', 66, 16, null, ({ n, ch }) => {
        [[5, -1, 5, 5, 5, -1], [-1, 5, 4, 5, 5, -1], [-1, 5, 7, 5, 6, -1], [3, -1, 3, 4, 3, -1]].forEach((c, k) => {
            const o = k * 4, root = c[0] >= 0 ? 0 : 1, top = c.map((f, s) => s > 1 ? f : -1);
            for (const b of [0, 1, 2, 3]) n(o + b, root, c[root], .9, b % 2 ? .6 : .72);
            for (const [b, l] of [[0, .45], [.5, .6], [1.25, .6], [2, .4], [2.75, .4], [3.25, .6]]) ch(o + b, top, l, .62, 1, '', .006);
        });
    }],
    estrada: ['Estrada de terra', 'aco', 104, 16, 'balada', ({ ch }) => {
        [[3, 2, 0, 0, 3, 3], [-1, 3, 2, 0, 3, 3], [0, 2, 2, 0, 3, 3], [-1, -1, 0, 2, 3, 2]].forEach((c, k) => {
            for (const [b, d, v] of [[0, 1, .9], [1, 1, .7], [1.5, -1, .55], [2.5, -1, .6], [3, 1, .75], [3.5, -1, .55]]) ch(k * 4 + b, d < 0 ? c.map((f, s) => s < 2 ? -1 : f) : c, 1.4, v, d);
        });
    }],
    fogueira: ['Fogueira', 'aco', 92, 16, null, ({ n }) => {
        [[-1, 3, 2, 0, 1, 0], [-1, 0, 2, 2, 1, 0], [-1, -1, 3, 2, 1, 1], [3, 2, 0, 0, 0, 3]].forEach((c, k) => {
            const o = k * 4, low = c.findIndex(f => f >= 0), alt = low + (low < 2 ? 1 : 1);
            [[0, low], [.5, 4], [1, alt], [1.5, 3], [2, low], [2.5, 5], [3, alt], [3.5, 4]].forEach(([b, s]) => n(o + b, s, Math.max(0, c[s]), 1.6, b % 1 ? .62 : .75));
        });
    }],
    serenata: ['Serenata', 'nylon', 76, 16, null, ({ n }) => {
        [[0, 0, [0, 1, 2]], [1, 0, [0, 1, 2]], [1, 2, [4, 4, 2]], [0, 0, [1, 0, 0]]].forEach(([s, f, top], k) => {
            const o = k * 4, arp = [[3, top[2]], [4, top[1]], [5, top[0]], [4, top[1]]];
            n(o, s, f, 3.9, .8);
            for (let i = 0; i < 16; i++) { const [str, fr] = arp[i % 4]; n(o + i / 4, str, fr, .9, i % 4 === 2 ? .72 : .5); }
        });
    }]
};

export const RIFF_LIST = Object.entries(RIFFS).map(([id, [name, kind, bpm, beats, groove]]) => ({ id, name, kind, bpm, beats, groove }));
export function riff(id) {
    const [name, kind, bpm, beats, groove, build] = RIFFS[id];
    return { id, name, kind, bpm, beats, groove, loop: true, events: write(build, beats, 17 + id.length * 31) };
}
