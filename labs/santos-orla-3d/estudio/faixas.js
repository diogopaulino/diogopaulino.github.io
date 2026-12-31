/**
 * Faixas do rádio: composições originais, só instrumentais, no clima do rock de Santos dos anos
 * 90 e 2000 (reggae no verso, rap e funk na levada, guitarra pesada no refrão). Nenhuma melodia,
 * letra ou gravação de terceiros.
 *
 * NOTAÇÃO (16 passos por compasso)
 *   baixo   r tônica · o oitava · 5 quinta · 7 sétima menor · 3 terça menor · 4 quarta · . pausa
 *           minúscula solta curta; o passo seguinte com "-" segura a nota
 *   bateria X forte · x normal · g fantasma · o aberto · . pausa
 *   guitarra limpa (`skank`)  x acorde seco · a acorde que soa
 *   pesada (`dist`)           X quinta aberta · m abafada · - segura
 *   solo    [passo desde o começo da seção, duração em passos, nota MIDI]
 *   acorde  [tônica do baixo, ...notas da guitarra]
 */
const Em7 = [28, 52, 55, 59, 62], A7 = [33, 52, 55, 61, 64], C7M = [36, 52, 55, 59, 64], B7 = [35, 51, 54, 57, 63];
const Dm7 = [38, 53, 57, 60, 65], G7 = [31, 53, 55, 59, 65], Bb7M = [34, 53, 57, 58, 62], A7b = [33, 52, 55, 57, 61];
const G = [31, 50, 55, 59, 62], D = [38, 50, 54, 57, 62], Em = [28, 52, 55, 59, 64], C = [36, 52, 55, 60, 64], Am7 = [33, 52, 55, 57, 60];
const p = (root) => [root];

const REGGAE = { kick: '........X.......', snare: '........X..g....', hat: 'x.x.xgx.x.x.x.xg', rim: '..........x.....' };
const ROCK = { kick: 'X.....x.X.x.....', snare: '....X..g....X..g', hat: 'x.x.x.x.x.x.x.o.' };
const RAP = { kick: 'X..x..X...x.....', snare: '....X..g.g..X...', hat: 'xgx.xgxgx.xgxgxo' };
const PUNK = { kick: 'X..xX...X..xX...', snare: '..X...X...X...X.', hat: 'x.x.x.x.x.x.x.x.' };
const HALF = { kick: 'X.........x.....', snare: '........X.......', hat: 'x...x...x...x...' };

export const TRACKS = [
    {
        id: 'mare', name: 'Maré Cheia no Canal 1', style: 'reggae rock', bpm: 92,
        sections: [
            { bars: 2, chords: [Em7, A7], drums: null, skank: '..x...x...x...xa' },
            {
                bars: 8, chords: [Em7, A7, C7M, B7], drums: REGGAE, bass: 'r-.r..5-7-.5..3.', skank: '..x...x...x...x.',
                lead: [[66, 4, 71], [70, 3, 74], [74, 6, 76], [98, 3, 74], [101, 3, 71], [105, 7, 69]]
            },
            {
                bars: 8, chords: [p(40), p(43), p(45), p(36)], drums: ROCK, bass: 'r.r.r.r.r.r.r.5.', dist: 'X--mX--mX-X-mmX-', crash: true,
                lead: [[0, 6, 76], [6, 4, 79], [10, 6, 78], [16, 10, 74], [32, 6, 76], [38, 4, 81], [42, 6, 79], [48, 12, 74], [64, 6, 76], [70, 4, 79], [74, 6, 83], [80, 10, 81], [96, 6, 79], [102, 6, 76], [108, 16, 71]]
            },
            { bars: 4, chords: [Em7, A7, C7M, B7], drums: RAP, bass: 'r..r.o..7..5.3.r', skank: '....x..x....x.a-' },
            {
                bars: 8, chords: [Em7, A7, C7M, B7], drums: REGGAE, bass: 'r-.r..5-7-.o..5.', skank: '..x...x...x...x.',
                lead: [[0, 3, 83], [3, 3, 81], [6, 8, 79], [20, 4, 76], [24, 6, 79], [34, 3, 79], [37, 3, 81], [40, 10, 83], [56, 4, 81], [66, 6, 86], [72, 4, 83], [76, 6, 81], [84, 10, 79], [98, 4, 78], [102, 4, 75], [106, 12, 71]]
            },
            { bars: 8, chords: [p(40), p(43), p(45), p(36)], drums: ROCK, bass: 'r.r.r.r.r.r.r.5.', dist: 'X--mX--mX-X-mmX-', crash: true, lead: [[0, 12, 88], [16, 12, 86], [32, 6, 88], [38, 10, 91], [48, 14, 86], [64, 12, 88], [80, 12, 86], [96, 28, 83]] }
        ]
    },
    {
        id: 'canal', name: 'Rolê da Quebra-Mar', style: 'rap rock', bpm: 98,
        sections: [
            { bars: 2, chords: [Dm7, Dm7], drums: RAP, skank: '................' },
            { bars: 8, chords: [Dm7, Dm7, Bb7M, A7b], drums: RAP, bass: 'r..o..r.7.o.r.35', skank: '....x.......x..x' },
            {
                bars: 8, chords: [p(38), p(41), p(34), p(36)], drums: ROCK, bass: 'r.rr..r.r.rr..r.', dist: 'Xmm-X-mmXmm-X-X-', crash: true,
                lead: [[0, 4, 74], [4, 4, 77], [8, 8, 81], [24, 4, 79], [28, 4, 77], [32, 12, 74], [48, 12, 72], [64, 4, 74], [68, 4, 77], [72, 8, 84], [88, 4, 81], [92, 4, 79], [96, 26, 77]]
            },
            { bars: 8, chords: [Dm7, G7, Bb7M, A7b], drums: RAP, bass: 'r..o.r..5.7.o..r', skank: '..x.x.....x.x..a', lead: [[4, 3, 81], [8, 3, 84], [12, 8, 86], [36, 3, 84], [40, 3, 81], [44, 8, 79], [68, 3, 77], [72, 3, 79], [76, 10, 81], [100, 4, 79], [104, 4, 77], [108, 12, 73]] },
            { bars: 8, chords: [p(38), p(41), p(34), p(36)], drums: ROCK, bass: 'r.rr..r.r.rr..r.', dist: 'Xmm-X-mmXmm-X-X-', crash: true, lead: [[0, 12, 86], [16, 12, 84], [32, 12, 81], [48, 12, 79], [64, 12, 86], [80, 12, 89], [96, 28, 84]] }
        ]
    },
    {
        id: 'emissario', name: 'Drop no Emissário', style: 'skate punk', bpm: 176,
        sections: [
            { bars: 4, chords: [p(40), p(40), p(43), p(45)], drums: null, dist: 'mmmmmmmmX---X---' },
            { bars: 16, chords: [p(40), p(40), p(43), p(43), p(36), p(36), p(38), p(38)], drums: PUNK, bass: 'r.r.r.r.r.r.r.r.', dist: 'mmmmX-mmmmmmX-X-', crash: true },
            {
                bars: 16, chords: [p(43), p(43), p(38), p(38), p(40), p(40), p(36), p(36)], drums: PUNK, bass: 'r.r.r.r.o.r.5.r.', dist: 'X---X---X---X---', crash: true,
                lead: [[0, 8, 79], [8, 8, 83], [16, 16, 86], [32, 8, 78], [40, 8, 81], [48, 14, 86], [64, 8, 79], [72, 8, 83], [80, 16, 88], [96, 8, 86], [104, 8, 83], [112, 16, 79], [128, 8, 79], [136, 8, 83], [144, 16, 86], [160, 8, 90], [168, 24, 86], [192, 8, 83], [200, 8, 86], [208, 16, 88], [224, 28, 86]]
            },
            { bars: 8, chords: [p(40), p(43), p(45), p(38)], drums: HALF, bass: 'r-------..5-o-..', dist: 'X-------X---X-m-' , crash: true },
            { bars: 16, chords: [p(43), p(43), p(38), p(38), p(40), p(40), p(36), p(36)], drums: PUNK, bass: 'r.r.r.r.o.r.5.r.', dist: 'X---X---X-X-X---', crash: true, lead: [[0, 28, 91], [32, 28, 90], [64, 28, 88], [96, 28, 84], [128, 16, 91], [144, 14, 95], [160, 28, 93], [192, 28, 91], [224, 30, 88]] }
        ]
    },
    {
        id: 'balsa', name: 'Última Balsa', style: 'violão e reggae lento', bpm: 78,
        sections: [
            { bars: 4, chords: [G, D, Em, C], drums: null, skank: 'a..x..a.x..a..x.' },
            { bars: 8, chords: [G, D, Em, C], drums: REGGAE, bass: 'r--...5-r-..5-7.', skank: 'a.x...x.a.x...x.', lead: [[34, 4, 74], [38, 4, 71], [42, 6, 74], [50, 10, 76], [98, 4, 74], [102, 4, 71], [106, 6, 69], [114, 12, 67]] },
            { bars: 8, chords: [Am7, C, G, D], drums: ROCK, bass: 'r-r...r-r.5...r.', skank: 'a.xxa.xxa.xxa.xx', lead: [[0, 6, 76], [6, 6, 79], [12, 12, 81], [32, 6, 79], [38, 6, 76], [44, 14, 74], [64, 6, 76], [70, 6, 79], [76, 12, 83], [96, 6, 81], [102, 6, 79], [108, 16, 78]] },
            { bars: 8, chords: [G, D, Em, C], drums: REGGAE, bass: 'r--...5-r-..o-5.', skank: 'a.x...x.a.x...x.' }
        ]
    }
];
