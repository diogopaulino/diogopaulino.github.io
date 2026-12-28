// Timbres prontos. Cada um escolhe instrumento, pedais, amplificador, IR e frase.

import { AMPS, PEDALS, defaults } from './dsp/catalog.js';

let count = 0;
export const uid = () => 'p' + (++count).toString(36) + Math.random().toString(36).slice(2, 6);
export const pedal = (type, params = {}, on = true) => ({ uid: uid(), type, on, params: { ...defaults(PEDALS[type]), ...params } });
export const amp = (id, params = {}, on = true) => ({ id, on, params: { ...defaults(AMPS[id]), ...params } });

const L = [
    // Guitarra
    ['asfalto', 'Asfalto', 'Rock clássico', 'guitarra', 'humbucker', 'brado', { gain: .58, treble: .55, mid: .65, bass: .45, presence: .5, master: .55 }, '4x12-verde', [['jade', { drive: .12, level: .75, tone: .5 }, 0]], [['catedral', { room: 0, decay: .35, mix: .28 }]], 'asfalto'],
    ['bigorna', 'Bigorna', 'Metal moderno', 'guitarra', 'humbucker', 'fornalha', { gain: .52, treble: .55, mid: .5, bass: .5, presence: .5, depth: .5, master: .5 }, '4x12-trinta', [['portao', { thresh: .34, release: .22 }], ['jade', { drive: .05, tone: .55, level: .85 }]], [], 'bigorna'],
    ['janela', 'Janela', 'Limpo com chorus', 'guitarra', 'single-middle-neck', 'cristal', { gain: .38, treble: .55, mid: .5, bass: .4 }, '2x12-aberta', [['aperto', { sustain: .4, level: .68 }]], [['coral', { rate: .3, depth: .5, mix: .7, mode: 1 }], ['catedral', { room: 1, decay: .5, mix: .42 }]], 'janela'],
    ['esquina', 'Esquina', 'Blues no limite', 'guitarra', 'single-neck', 'palha', { gain: .62, treble: .55, mid: .65, bass: .35, sag: .75 }, '1x12-aberta', [['ouro', { drive: .3, tone: .5, level: .62 }]], [['mola', { mix: .3, decay: .45, dwell: .35 }]], 'esquina'],
    ['calcada', 'Calçada', 'Funk seco', 'guitarra', 'single-bridge-middle', 'cristal', { gain: .4, treble: .6, mid: .45, bass: .35 }, '2x12-aberta', [['aperto', { sustain: .55, attack: .5, level: .66 }], ['orbita', { rate: .22, depth: .5, mix: .6 }, 0]], [['catedral', { room: 0, decay: .2, mix: .22 }]], 'calcada'],
    ['farol', 'Farol', 'Ambiente', 'guitarra', 'single-bridge-middle', 'sino', { gain: .4, treble: .55, bass: .35, mid: .5 }, '2x12-azul', [['ouro', { drive: .25, level: .55 }]], [['fita', { time: 608, repeat: .42, mix: .5, mod: .3, age: .3 }], ['aurora', { mix: .5, decay: .55, shimmer: .5 }]], 'farol'],
    ['mare', 'Maré alta', 'Surfe com molas', 'guitarra', 'single-bridge', 'cristal', { gain: .46, treble: .6, mid: .45, bass: .45 }, '2x12-aberta', [], [['mola', { dwell: .65, decay: .6, mix: .7, tone: .6 }], ['pulso', { rate: .62, depth: .35, mode: 0 }]], 'mare'],
    ['domingo', 'Domingo', 'Samba-rock', 'guitarra', 'single-neck', 'cristal', { gain: .4, treble: .45, mid: .6, bass: .4 }, '2x12-aberta', [['aperto', { sustain: .35, level: .68 }], ['boca', { sens: .4, mix: .6 }, 0]], [['mola', { mix: .18, decay: .35 }]], 'domingo'],
    ['poeira', 'Poeira', 'Fuzz e vibe', 'guitarra', 'single-neck', 'brado', { gain: .38, treble: .5, mid: .6, bass: .45, master: .6 }, '4x12-verde', [['poeira', { drive: .75, level: .42, type: 1 }], ['mare', { rate: .35, depth: .75 }]], [['balde', { time: 380, repeat: .3, mix: .3 }]], 'esquina'],
    ['muralha', 'Muralha', 'Parede de fuzz', 'guitarra', 'humbucker', 'brado', { gain: .34, treble: .5, bass: .4, mid: .85, master: .55 }, '4x12-sala', [['muralha', { drive: .6, tone: .55, level: .38 }]], [['jato', { rate: .15, depth: .6, mix: .5 }, 0], ['catedral', { room: 2, decay: .4, mix: .35 }]], 'asfalto'],
    ['estocolmo', 'Estocolmo', 'Serra no talo', 'guitarra', 'humbucker', 'brado', { gain: .3, treble: .5, mid: .55, bass: .5, master: .6 }, '4x12-cavada', [['portao', { thresh: .36, release: .25 }], ['serrote', { drive: 1, low: 1, high: 1, level: .3 }]], [], 'bigorna'],
    ['wah', 'Uauá', 'Solo com wah', 'guitarra', 'single-bridge', 'brado', { gain: .6, mid: .7, treble: .5, bass: .45 }, '4x12-verde', [['uaua', { auto: 1, rate: .22, q: .55 }], ['ratazana', { drive: .35, filter: .4, level: .5 }]], [['espelho', { time: 430, mix: .25, repeat: .35 }], ['catedral', { mix: .28 }]], 'esquina'],
    // Baixo
    ['marcha', 'Marcha', 'Baixo de rock', 'baixo', 'baixo-jazz', 'geladeira', { gain: .55, bass: .55, mid: .6, treble: .55 }, '8x10', [['aperto', { sustain: .4, level: .7 }]], [], 'marcha'],
    ['escada', 'Escada', 'Funk com filtro', 'baixo', 'baixo-jazz', 'cais', { gain: .5, bass: .55, mid: .45, treble: .55 }, '4x10', [['aperto', { sustain: .5, level: .68 }], ['boca', { sens: .5, range: .25, q: .4, mix: .75 }]], [], 'escada'],
    ['serra', 'Pé de serra', 'Baixo redondo', 'baixo', 'baixo-dedo', 'geladeira', { gain: .38, bass: .6, mid: .5, treble: .35 }, '1x15', [['aperto', { sustain: .35, level: .7 }]], [], 'forro'],
    ['trator', 'Trator', 'Baixo com drive', 'baixo', 'baixo-jazz', 'geladeira', { gain: .5, bass: .55, mid: .55, treble: .5 }, '8x10', [['trovao', { drive: .6, blend: .7, pres: .5, level: .6 }]], [], 'trator'],
    ['porao', 'Porão', 'Uma oitava abaixo', 'baixo', 'baixo-jazz', 'cais', { gain: .48, bass: .5, mid: .55 }, '4x10', [['porao', { dry: .7, oct1: .65, oct2: 0 }], ['muralha', { drive: .3, tone: .4, level: .4 }, 0]], [['coral', { mix: .35, depth: .3 }]], 'escada'],
    // Violão
    ['estrada', 'Estrada de terra', 'Folk de aço', 'violao', 'aco', 'varanda', {}, 'direto', [], [['catedral', { room: 1, decay: .35, mix: .3 }]], 'estrada'],
    ['rede', 'Rede', 'Bossa no nylon', 'violao', 'nylon', 'varanda', { treble: .5, bass: .5 }, 'direto', [], [['catedral', { room: 0, decay: .5, mix: .34 }]], 'rede'],
    ['fogueira', 'Fogueira', 'Dedilhado de aço', 'violao', 'aco', 'varanda', { treble: .55 }, 'direto', [['aperto', { sustain: .22, level: .7, blend: .7 }]], [['coral', { rate: .2, depth: .3, mix: .3, mode: 1 }], ['catedral', { room: 2, decay: .45, mix: .34 }]], 'fogueira'],
    ['serenata', 'Serenata', 'Clássico em sala', 'violao', 'nylon', 'varanda', {}, 'direto', [], [['catedral', { room: 3, decay: .3, mix: .28 }]], 'serenata']
];

// Volume de saída de cada timbre, medido tocando a própria frase (tests/pedalboard).
export const TRIM = { asfalto: 0.33, bigorna: 0.39, janela: 0.58, esquina: 0.33, calcada: 0.36, farol: 0.39, mare: 0.30, domingo: 0.35, poeira: 0.30, muralha: 0.35, estocolmo: 0.30, wah: 0.33, marcha: 0.39, escada: 0.46, serra: 0.53, trator: 0.42, porao: 0.39, estrada: 0.34, rede: 0.40, fogueira: 0.47, serenata: 0.41 };

export const PRESETS = L.map(([id, name, note, kind, bank, ampId, ampParams, ir, pre, post, riff]) => ({ id, name, note, kind, bank, amp: ampId, ampParams, ir, pre, post, riff }));
// Pedais desligados que completam a pedaleira até cinco, contando o afinador: cabem todos
// na tela e um pisão já muda o som.
const SPARE = {
    asfalto: ['uaua', 'empurrao', 'orbita'], bigorna: ['uaua', 'regua'], janela: ['ouro', 'orbita'], esquina: ['uaua', 'poeira'], calcada: ['boca', 'tangerina'],
    farol: ['aperto', 'muralha'], mare: ['empurrao', 'poeira'], domingo: ['ouro', 'orbita'], poeira: ['uaua', 'orbita'], muralha: ['salto', 'orbita'], estocolmo: ['uaua', 'regua'], wah: ['empurrao'],
    marcha: ['trovao', 'porao'], escada: ['porao', 'trovao'], serra: ['regua'], trator: ['aperto', 'boca'], porao: ['aperto'],
    estrada: ['aperto', 'regua'], rede: ['regua'], fogueira: ['regua'], serenata: ['regua']
};
export const build = p => ({
    preset: p.id, name: p.name, kind: p.kind, bank: p.bank, tuning: 'std', volume: 1, tone: 1, riff: p.riff,
    pre: [pedal('afinador'), ...p.pre.map(([t, k, on = 1]) => pedal(t, k, !!on)), ...(SPARE[p.id] || []).slice(0, Math.max(0, 4 - p.pre.length)).map(t => pedal(t, {}, false))], post: p.post.map(([t, k, on = 1]) => pedal(t, k, !!on)),
    amp: amp(p.amp, { ...p.ampParams, level: TRIM[p.id] ?? .6 }), ir: { factory: p.ir }, cab: { on: true, level: 1 }
});

// Bancos por instrumento. scale: volts por gravação, na proporção dos captadores.
export const BANKS = {
    guitarra: [['single-bridge', 'Ponte'], ['single-bridge-middle', 'Ponte + meio'], ['single-middle', 'Meio'], ['single-middle-neck', 'Meio + braço'], ['single-neck', 'Braço'], ['humbucker', 'Humbucker']],
    baixo: [['baixo-jazz', 'Jazz'], ['baixo-dedo', 'Vintage']],
    violao: [['aco', 'Aço'], ['nylon', 'Nylon']]
};
export const SCALE = { humbucker: 1.7, aco: 1.1, nylon: 1.1, 'baixo-dedo': 1.5, 'baixo-jazz': 1.6 };
