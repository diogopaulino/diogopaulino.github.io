/**
 * Labirinto Zero: tiro em primeira pessoa por raycasting, 320×240 ampliado sem filtro.
 *
 * Desenho: um raio por coluna com DDA na grade; chão e teto por varredura de linhas;
 * sprites ordenados e recortados pelo z-buffer das colunas. A luz das lâmpadas é
 * pré-calculada por fase num mapa de 8×8 amostras por célula, com sombra das paredes.
 *
 * Regras: ache a chave, abra a porta trancada e aperte o painel de saída. Dano por tiro:
 * 22 a 40, caindo até 60% com a distância. Pontos: vulto 100, carcaça 250, chefe 2000,
 * CD dourado 500, bônus de fase = 10 por ponto de vida + 1000 se terminar antes do tempo.
 */
import { blob, clamp, makeCanvas, mmss, path, rand, rect, rgrad, rrect, seeded, store, text, TITLE, vgrad } from '../gfx.js?v=1';

const VW = 320;
const VH = 200;
const TS = 64;
const FOC = 242; // (320 / 2) / 0,66: célula quadrada na tela com campo de visão de 67°
const LS = 8;

/*
 * # pedra  % tijolo com limo  = metal  & madeira  X saída  D porta  L trancada  S parede falsa
 * P jogador  v vulto  c carcaça  B chefe  a munição  h vida  k chave  g CD dourado  t lâmpada  p coluna  o barril
 */
const LEVELS = [
    {
        name: 'O PORÃO', par: 90, dir: 0, amb: 0.34, map: [
            '######################',
            '#P..t#......#...t....#',
            '#....#..a...#......g.#',
            '#....D..t...D..v.....#',
            '#..o.#......#........#',
            '######..v...#####D####',
            '%....%......%...t....%',
            '%.h..%%%D%%%%........%',
            '%....D..t...D...v..o.%',
            '%..v.%......%........%',
            '%t...%..p.a.%%%%%D%%%%',
            '%%D%%%......=...t....=',
            '%....%..v...=.v....c.=',
            '%.t..%......=........=',
            '%k..v%%%%%%%=.a...h..=',
            '%....S.g.h.%====L=====',
            '%%%%%%%%%%%%=...t...=#',
            '############=.......X#',
            '############==========',
            '######################'
        ]
    },
    {
        name: 'OS CORREDORES', par: 140, dir: 0, amb: 0.3, map: [
            '========================',
            '=P...=....t.....=..t...=',
            '=..t.D..........D...v..=',
            '=.a..=..p....p..=....a.=',
            '=======....v....=.v....=',
            '&....&..p....p..====D===',
            '&.t..&....t.....&......&',
            '&..v.D..........D..c.t.&',
            '&.h..&&&&&D&&&&&&......&',
            '&&D&&&...........&&&&&D&',
            '#....#.v..t...v..#....t#',
            '#.t..#...........#.v...#',
            '#..c.D....##.....D.....#',
            '#....#....##...a.#..h..#',
            '#.a..#.t......t..####D##',
            '##D###...........%.....%',
            '#....######D######...t.%',
            '#.t..#...t....v..%..c..%',
            '#k...#...........%.v...%',
            '#g..v#..c....a.h.%%%%%%%',
            '######........t..L..tX.%',
            '########################'
        ]
    },
    {
        name: 'O ANDAR ZERO', par: 180, dir: 0, amb: 0.27, map: [
            '%%%%%%%%%%%%%%%%%%%%%%%%',
            '%P..t%.....t....%......%',
            '%....D..v.....v.D..t.c.%',
            '%.a..%...p..p...%......%',
            '%%%%%%..........%..a...%',
            '#....#...p..p...####D###',
            '#.t..#.....t....#.....t#',
            '#..c.D....c.....D..v...#',
            '#.h..####DD######......#',
            '#....#..........#.v..h.#',
            '##D###..v.t...v.####S###',
            '#....#..........#..g...#',
            '#.t..D...a..h...#.g.t..#',
            '#..v.#..........#..a.h.#',
            '#k.c.#####LL############',
            '==========..============',
            '=====.t....a..h....t.===',
            '=..........p..p........=',
            '=..t...............t...=',
            '=.a........B.........h.=',
            '=..........p..p........=',
            '=====.t....a..a....t.===',
            '====================X===',
            '========================'
        ]
    }
];

/* ---------- texturas ---------- */

/** Ruído de valor com repetição a cada `p` células. */
function noise(seed, p) {
    const r = seeded(seed);
    const g = Array.from({ length: p * p }, () => r());
    const s = (t) => t * t * (3 - 2 * t);
    return (u, v) => {
        const x = ((u % 1) + 1) % 1 * p;
        const y = ((v % 1) + 1) % 1 * p;
        const i = x | 0;
        const j = y | 0;
        const a = s(x - i);
        const b = s(y - j);
        const q = (m, n) => g[(n % p) * p + (m % p)];
        return (q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b;
    };
}
const pack = (r, g, b) => (255 << 24) | (clamp(b, 0, 255) << 16) | (clamp(g, 0, 255) << 8) | clamp(r, 0, 255);
function tex(fn) {
    const t = new Uint32Array(TS * TS);
    for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) t[y * TS + x] = pack(...fn(x, y));
    return t;
}
let T = null;
function textures() {
    if (T) return T;
    const n8 = noise(11, 8);
    const n16 = noise(5, 16);
    const n4 = noise(29, 4);
    const n32 = noise(71, 32);
    const f = (x, y) => n4(x / TS, y / TS) * 0.45 + n8(x / TS, y / TS) * 0.3 + n16(x / TS, y / TS) * 0.25;
    // blocos com junta e chanfro: devolve [luz, id, dentro da junta]
    const blocks = (x, y, bw, bh, off, id0) => {
        const row = (y / bh) | 0;
        const xx = (x + (row % 2) * off) % TS;
        const col = (xx / bw) | 0;
        const u = xx % bw;
        const v = y % bh;
        const e = Math.min(u, v, bw - 1 - u, bh - 1 - v);
        const lit = e < 1 ? -0.5 : u < 2 || v < 2 ? 0.16 : u > bw - 3 || v > bh - 3 ? -0.18 : 0;
        const id = seeded(row * 31 + col * 17 + id0)();
        return [lit, id, e < 1];
    };
    const stone = (x, y) => {
        const [l, id] = blocks(x, y, 32, 16, 16, 3);
        const k = (0.62 + f(x, y) * 0.5 + (id - 0.5) * 0.2 + l) * (n32(x / TS, y / TS) * 0.18 + 0.9);
        return [126 * k, 118 * k, 108 * k];
    };
    const moss = (x, y) => {
        const [l, id, j] = blocks(x, y, 16, 8, 8, 9);
        const k = (0.6 + f(x, y) * 0.5 + (id - 0.5) * 0.3 + l * 0.8) * (0.9 + n32(x / TS, y / TS) * 0.2);
        const m = clamp((n8(x / TS + 0.3, y / TS) + y / TS * 0.55 - 0.72) * 3.4, 0, 1);
        const c = j ? [70, 66, 60] : [150, 74, 54];
        return [c[0] * k * (1 - m) + 58 * k * m, c[1] * k * (1 - m) + 96 * k * m, c[2] * k * (1 - m) + 40 * k * m];
    };
    const metal = (x, y) => {
        const u = x % 32;
        const e = Math.min(u, 31 - u, y, 63 - y);
        let k = 0.72 + n32(x / TS / 6, y / TS) * 0.16 + f(x, y) * 0.2 + (e < 1 ? -0.5 : e < 2 ? 0.2 : 0);
        for (const [a, b] of [[5, 6], [26, 6], [5, 57], [26, 57]]) {
            const d = Math.hypot(u - a, y - b);
            if (d < 2.4) k += d < 1.3 && u <= a ? 0.4 : -0.25;
        }
        const rust = clamp((n8(x / TS, y / TS + 0.2) - 0.6) * 4, 0, 1) * 0.7;
        if (y > 28 && y < 38 && y !== 28) {
            const st = ((x + y) % 16) < 8;
            const h = 0.6 + f(x, y) * 0.5;
            return st ? [205 * h, 158 * h, 28 * h] : [38 * h, 36 * h, 34 * h];
        }
        return [(108 + rust * 44) * k, (118 - rust * 24) * k, (130 - rust * 72) * k];
    };
    const wood = (x, y) => {
        const u = x % 16;
        const id = seeded(((x / 16) | 0) * 7 + 2)();
        const g = Math.sin((y / TS) * 6.283 * 2 + n8(x / TS * 2, y / TS) * 7 + id * 9) * 0.1 + n32(x / TS, y / TS / 5) * 0.28;
        const k = 0.62 + g + (u < 1 ? -0.4 : u < 2 ? 0.1 : 0) + (id - 0.5) * 0.2;
        const beam = y < 7 || y > 56;
        const q = beam ? k * 0.75 + (y === 7 || y === 56 ? -0.3 : 0) : k;
        return [158 * q, 100 * q, 54 * q];
    };
    const door = (lock) => (x, y) => {
        const e = Math.min(x, y, 63 - x, 63 - y);
        let k = 0.75 + n32(x / TS / 5, y / TS) * 0.14 + f(x, y) * 0.16 + (e < 2 ? -0.35 : e < 4 ? 0.2 : 0);
        const seam = Math.abs(x - 32);
        if (seam < 1) k -= 0.45;
        const px = x < 32 ? x : 63 - x;
        const inP = px > 7 && px < 27 && ((y > 8 && y < 26) || (y > 36 && y < 56));
        if (inP) k -= 0.14;
        if ((px === 7 || px === 27) && ((y > 8 && y < 26) || (y > 36 && y < 56))) k += 0.2;
        if (y > 29 && y < 33) return lock ? [220 * k, 40 * k, 24 * k] : [60 * k, 150 * k, 190 * k];
        if (lock && Math.hypot(x - 32, y - 31) < 7) {
            const h = Math.hypot(x - 32, y - 29) < 1.8 || (Math.abs(x - 32) < 1 && y > 29 && y < 35);
            return h ? [20, 14, 6] : [225 * (k + 0.1), 176 * (k + 0.1), 50 * k];
        }
        return lock ? [130 * k, 96 * k, 70 * k] : [96 * k, 112 * k, 122 * k];
    };
    const exit = (x, y) => {
        const b = metal(x, y > 27 && y < 39 ? 20 : y);
        if (x > 14 && x < 50 && y > 6 && y < 20) return y > 8 && y < 18 && x > 16 && x < 48 ? [30, 215 + n8(x / TS, y / TS) * 40, 96] : [16, 26, 18];
        if (x > 22 && x < 42 && y > 27 && y < 49) {
            const d = Math.hypot(x - 32, y - 38);
            if (d < 7) return d < 5.6 ? [250 - d * 12, 56 - d * 4, 40] : [40, 40, 44];
            return [196, 188, 60].map((v) => v * (0.75 + f(x, y) * 0.3));
        }
        return b;
    };
    const floor = (x, y) => {
        const u = x % 32;
        const v = y % 32;
        const e = Math.min(u, v, 31 - u, 31 - v);
        const k = 0.5 + f(x, y) * 0.55 + (e < 1 ? -0.3 : 0) + n32(x / TS, y / TS) * 0.1;
        return [112 * k, 102 * k, 90 * k];
    };
    const ceil = (x, y) => {
        const k = 0.42 + f(y, x) * 0.5 + n32(x / TS, y / TS) * 0.08 + (x % 64 < 2 || y % 64 < 2 ? -0.2 : 0);
        return [92 * k, 94 * k, 100 * k];
    };
    T = { '#': tex(stone), '%': tex(moss), '=': tex(metal), '&': tex(wood), D: tex(door(0)), L: tex(door(1)), X: tex(exit), floor: tex(floor), ceil: tex(ceil) };
    T.S = T['%'];
    // letreiro SAÍDA por cima do painel verde
    const [, c] = makeCanvas(TS, TS);
    text(c, 'SAÍDA', 32, 13.4, { size: 10, bold: true, align: 'center', mid: true, color: '#02280f' });
    const d = c.getImageData(0, 0, TS, TS).data;
    for (let i = 0; i < TS * TS; i++) if (d[i * 4 + 3] > 110) T.X[i] = pack(4, 46, 18);
    return T;
}

/* ---------- sprites ---------- */

const SS = 96;
let SPR = null;
function sprite(fn, w = SS, h = SS) {
    const [, c] = makeCanvas(w, h);
    fn(c);
    return { w, h, d: new Uint32Array(c.getImageData(0, 0, w, h).data.buffer) };
}
/** Vulto encapuzado que flutua; k = fase do balanço, m = modo. */
const vulto = (k, m) => (c) => {
    c.translate(48, 0);
    if (m === 'die') {
        c.globalAlpha = 1;
        c.translate(0, 40 * k);
        c.scale(1 + k * 0.5, 1 - k * 0.62);
        c.translate(0, k * 34);
    }
    const s = k * 4 - 2;
    const hurt = m === 'pain';
    const body = vgrad(c, 10, 94, hurt ? '#b04a5e' : '#7a70a6', hurt ? '#742a3e' : '#4c4376', '#231e3c');
    // manto esfarrapado
    path(c, `M0 6C-19 8 -20 26 -19 36C-28 44 -31 66 ${-30 + s} 92L${-22 + s} 84L${-15 - s} 94L-8 85L${s} 95L8 85L${15 - s} 94L${22 + s} 84L${30 + s} 92C31 66 28 44 19 36C20 26 19 8 0 6Z`, body, '#07060c', 1.6);
    path(c, `M-12 40Q-16 64 ${-14 + s} 86M0 44Q-2 66 ${s} 88M12 40Q16 64 ${14 + s} 86`, null, 'rgba(0,0,0,.45)', 2.4);
    path(c, 'M-19 36C-27 45 -30 62 -30 84L-24 70Q-23 50 -15 40Z', 'rgba(190,180,240,.28)');
    // capuz e olhos
    path(c, 'M0 11C-14 12 -15 26 -13 33Q-7 41 0 41Q7 41 13 33C15 26 14 12 0 11Z', '#05040a');
    const g = m === 'atk' ? '#ffd24a' : '#ff3a2a';
    for (const x of [-5.4, 5.4]) {
        blob(c, x, 26, 6, 5, rgrad(c, x, 26, 6, g, 'rgba(255,40,20,.35)', 'rgba(255,0,0,0)'));
        blob(c, x, 26, 2.3, 1.6, '#fff2c0', null, 1, x < 0 ? 0.35 : -0.35);
    }
    // mãos
    const up = m === 'atk' ? -20 : 0;
    for (const q of [-1, 1]) {
        path(c, `M${q * 17} 42Q${q * 31} ${50 + up * 0.6} ${q * 27} ${62 + up}L${q * 20} ${60 + up}Q${q * 22} 52 ${q * 11} 48Z`, body, '#07060c', 1.2);
        for (let i = 0; i < 3; i++) path(c, `M${q * (21 + i * 3)} ${60 + up}L${q * (20 + i * 4)} ${69 + up}`, null, '#cfc6a8', 1.9);
    }
    if (m === 'atk') blob(c, 0, 38, 15, 15, rgrad(c, 0, 38, 15, '#fff', '#ffd24a', 'rgba(255,90,20,.7)', 'rgba(255,60,0,0)'));
};
/** Carcaça: bruto blindado com chifres. `big` é o chefe. */
const carcaca = (k, m, big) => (c) => {
    c.translate(48, 0);
    if (m === 'die') {
        c.translate(0, 46 * k);
        c.scale(1 + k * 0.35, 1 - k * 0.6);
        c.translate(0, k * 30);
    }
    const s = (k - 0.5) * 10;
    const sk = m === 'pain' ? ['#ff9a80', '#b8402a', '#5a140a'] : big ? ['#7f93b8', '#3c4c72', '#141b30'] : ['#c98a5e', '#80482a', '#331a0e'];
    const skin = (y0, y1) => vgrad(c, y0, y1, ...sk);
    const st = '#120806';
    // pernas
    path(c, `M-15 60L${-19 + s} 78L${-20 + s} 92H${-7 + s}L-3 64Z`, skin(58, 94), st, 1.6);
    path(c, `M15 60L${19 - s * 0.4} 78L${20 - s} 92H${7 - s}L3 64Z`, skin(58, 94), st, 1.6);
    path(c, `M${-22 + s} 88H${-5 + s}V95H${-24 + s}ZM${22 - s} 88H${5 - s}V95H${24 - s}Z`, '#23262e', st, 1);
    // braços
    const a = m === 'atk' ? -26 : 0;
    for (const q of [-1, 1]) {
        path(c, `M${q * 20} 27Q${q * 37} 32 ${q * 36} ${50 + a}L${q * 33} ${66 + a}H${q * 23}L${q * 23} ${50 + a * 0.6}Z`, skin(26, 70), st, 1.6);
        for (let i = 0; i < 3; i++) path(c, `M${q * (24 + i * 4)} ${64 + a}L${q * (23 + i * 5)} ${74 + a}L${q * (27 + i * 4)} ${65 + a}Z`, '#efe6cc', st, 0.8);
        blob(c, q * 23, 28, 9, 7.5, vgrad(c, 20, 36, '#a9b2c2', '#565f72', '#23283a'), st, 1.4);
        path(c, `M${q * 23} 22L${q * 29} 11L${q * 28} 24Z`, '#d9cfae', st, 0.9);
    }
    // tronco com placa
    path(c, 'M-20 24Q0 16 20 24L16 60Q0 68 -16 60Z', skin(20, 66), st, 1.6);
    path(c, 'M-15 28Q0 22 15 28L12 48Q0 54 -12 48Z', vgrad(c, 24, 52, '#b4bccb', '#5a647a', '#2a3040'), st, 1.2);
    if (big) {
        text(c, '0', 0, 38, { size: 18, bold: true, align: 'center', mid: true, color: '#ff3a1a' });
        blob(c, 0, 38, 14, 14, rgrad(c, 0, 38, 14, 'rgba(255,60,20,.55)', 'rgba(255,60,20,0)'));
    } else path(c, 'M0 26V51M-9 38H9', null, '#1a1f2c', 1.6);
    // cabeça
    path(c, 'M-11 10Q-12 25 -6 28Q0 31 6 28Q12 25 11 10Q0 1 -11 10Z', skin(4, 30), st, 1.5);
    path(c, 'M-9 10Q-22 8 -21 -1Q-13 5 -5 5ZM9 10Q22 8 21 -1Q13 5 5 5Z', vgrad(c, 0, 12, '#fff3d0', '#a08a5a'), st, 1.1);
    for (const x of [-4.6, 4.6]) blob(c, x, 14, 2.6, 1.8, '#ffe23a', '#7a1a00', 0.8);
    path(c, m === 'atk' ? 'M-6 20Q0 18 6 20Q5 28 0 28Q-5 28 -6 20Z' : 'M-6 22Q0 20 6 22L5 25H-5Z', '#2a0504', st, 0.8);
    path(c, 'M-5 21L-3.5 24.5L-2 21M2 21L3.5 24.5L5 21', '#fff6dc');
};
function sprites() {
    if (SPR) return SPR;
    const set = (f, ...x) => ({ walk: [sprite(f(0, '', ...x)), sprite(f(1, '', ...x))], atk: sprite(f(0.5, 'atk', ...x)), pain: sprite(f(0.5, 'pain', ...x)), die: [sprite(f(0.3, 'die', ...x)), sprite(f(0.7, 'die', ...x)), sprite(f(1, 'die', ...x))] });
    SPR = {
        v: set(vulto), c: set(carcaca, false), B: set(carcaca, true),
        a: sprite((c) => {
            rrect(c, 6, 20, 52, 38, 3, vgrad(c, 20, 58, '#8a9a5a', '#4d5a2c', '#2c3418'), '#12160a', 2);
            rect(c, 6, 30, 52, 4, 'rgba(0,0,0,.35)');
            text(c, 'BALA', 32, 47, { size: 15, bold: true, align: 'center', mid: true, color: '#ffe9a0' });
            for (let i = 0; i < 5; i++) path(c, `M${14 + i * 8} 20V11Q${17 + i * 8} 4 ${20 + i * 8} 11V20Z`, vgrad(c, 4, 20, '#ffe08a', '#b87a1a'), '#3a2204', 1);
        }, 64, 64),
        h: sprite((c) => {
            rrect(c, 5, 18, 54, 42, 5, vgrad(c, 18, 60, '#ffffff', '#d5d8de', '#9da3ae'), '#2a2e38', 2);
            path(c, 'M22 18V11H42V18', null, '#2a2e38', 4);
            path(c, 'M27 25H37V34H46V44H37V53H27V44H18V34H27Z', '#e0261a', '#8a0f05', 1);
        }, 64, 64),
        k: sprite((c) => {
            blob(c, 32, 32, 30, 30, rgrad(c, 32, 32, 30, 'rgba(255,220,90,.5)', 'rgba(255,220,90,0)'));
            path(c, 'M32 34V58M32 50H42M32 57H40', null, '#5a3a00', 9);
            path(c, 'M32 34V58M32 50H41M32 57H39', null, '#ffd23a', 5.4);
            blob(c, 32, 22, 11, 11, null, '#5a3a00', 9);
            blob(c, 32, 22, 11, 11, null, '#ffd23a', 5.4);
        }, 64, 64),
        g: sprite((c) => {
            blob(c, 32, 34, 25, 25, rgrad(c, 24, 24, 44, '#fff8d0', '#ffd23a', '#c98a10'), '#5a3a00', 2);
            path(c, 'M32 34L50 18A25 25 0 0 1 57 32ZM32 34L14 50A25 25 0 0 1 7 36Z', 'rgba(255,255,255,.6)');
            blob(c, 32, 34, 8, 8, '#fff3c0', '#7a5200', 1.6);
            blob(c, 32, 34, 3, 3, '#2a1c00');
        }, 64, 64),
        t: sprite((c) => {
            rect(c, 31, 0, 2, 12, '#222');
            path(c, 'M18 22L26 10H38L46 22Z', vgrad(c, 10, 22, '#7d8794', '#2b313a'), '#0c0e12', 1.4);
            blob(c, 32, 23, 24, 15, rgrad(c, 32, 23, 24, 'rgba(255,240,180,.9)', 'rgba(255,200,90,.3)', 'rgba(255,180,60,0)'));
            blob(c, 32, 23, 8, 5, '#fffbe0');
        }, 64, 64),
        p: sprite((c) => {
            rect(c, 18, 0, 28, 96, vgrad(c, 0, 96, '#0000', '#0000'));
            const g = c.createLinearGradient(16, 0, 48, 0);
            [['0', '#3a3630'], ['0.3', '#a59c8c'], ['0.55', '#7d7566'], ['1', '#26231e']].forEach(([a, b]) => g.addColorStop(+a, b));
            rect(c, 18, 8, 28, 80, g);
            rect(c, 13, 0, 38, 9, g, '#1a1814');
            rect(c, 13, 87, 38, 9, g, '#1a1814');
            for (let i = 0; i < 4; i++) rect(c, 21 + i * 6.6, 10, 1.6, 76, 'rgba(0,0,0,.28)');
            path(c, 'M22 30L28 44L25 58M40 60L36 72', null, 'rgba(0,0,0,.5)', 1.2);
        }, 64, 96),
        o: sprite((c) => {
            const g = c.createLinearGradient(10, 0, 54, 0);
            [[0, '#1c3a1a'], [0.3, '#6fae52'], [0.6, '#3f7a30'], [1, '#142a10']].forEach(([a, b]) => g.addColorStop(a, b));
            path(c, 'M10 10Q32 4 54 10V58Q32 66 10 58Z', g, '#0a1408', 1.6);
            blob(c, 32, 10, 22, 5, '#4d8a3a', '#0a1408', 1.4);
            path(c, 'M10 24Q32 30 54 24M10 44Q32 50 54 44', null, 'rgba(0,0,0,.45)', 2.4);
            path(c, 'M32 29L41 44H23Z', '#ffd21a', '#2a1c00', 1.2);
            rect(c, 31, 34, 2, 5, '#2a1c00');
            rect(c, 31, 40.4, 2, 2, '#2a1c00');
        }, 64, 64),
        shot: sprite((c) => blob(c, 16, 16, 16, 16, rgrad(c, 16, 16, 16, '#fff', '#ffe07a', 'rgba(255,90,20,.85)', 'rgba(255,40,0,0)')), 32, 32),
        puff: sprite((c) => { for (let i = 0; i < 9; i++) blob(c, 16 + Math.cos(i * 2.4) * i, 16 + Math.sin(i * 2.4) * i, 4, 4, i % 2 ? 'rgba(255,220,140,.95)' : 'rgba(200,190,180,.8)'); }, 32, 32)
    };
    return SPR;
}

/** Arma: grampeador pneumático de cano duplo, desenhado uma vez. */
let GUN = null;
function gun() {
    if (GUN) return GUN;
    const [cv, c] = makeCanvas(150, 120);
    // mãos com luva
    path(c, 'M46 120Q40 84 56 74L96 74Q112 84 108 120Z', vgrad(c, 74, 120, '#6b4a30', '#3a2415', '#1a0f08'), '#0a0604', 1.6);
    path(c, 'M50 92Q60 86 66 92M50 102Q60 96 66 102M90 90Q98 86 104 92M90 100Q98 96 104 102', null, 'rgba(0,0,0,.5)', 2);
    // corpo
    path(c, 'M55 84L60 28H92L97 84Z', vgrad(c, 28, 84, '#7f8794', '#4b525f', '#262b35'), '#0a0c10', 1.8);
    path(c, 'M58 60L60 30H66L65 60Z', 'rgba(255,255,255,.28)');
    path(c, 'M62 28L65 8H87L90 28Z', vgrad(c, 8, 28, '#a5adba', '#59616f'), '#0a0c10', 1.6);
    blob(c, 70.5, 9, 5, 4, '#0a0a0c', '#c7ced9', 1.2);
    blob(c, 81.5, 9, 5, 4, '#0a0a0c', '#c7ced9', 1.2);
    rect(c, 74, 0, 4, 9, '#c23a1a', '#3a0c04');
    for (let i = 0; i < 4; i++) rect(c, 66, 42 + i * 7, 20, 3, '#14171d');
    rrect(c, 71, 70, 10, 8, 1.5, '#27e833', '#063a0a');
    GUN = cv;
    return cv;
}

/* ---------- jogo ---------- */

const KIND = {
    v: { hp: 62, spd: 1.15, pts: 100, r: 0.28, h: 0.86, range: 7.5, cd: 1.7, dmg: 9 },
    c: { hp: 135, spd: 1.55, pts: 250, r: 0.32, h: 0.92, range: 1.15, cd: 1, dmg: 15 },
    B: { hp: 780, spd: 1.3, pts: 2000, r: 0.42, h: 1.0, range: 9, cd: 1.05, dmg: 14 }
};
const DIFF = [['Filhinho da mamãe', 0.5], ['Aluno da 8ª B', 1], ['Marcão da lan', 1.6]];

export class Maze {
    constructor(os) {
        this.os = os;
        [this.cv, this.c] = makeCanvas(VW, 240);
        this.img = this.c.createImageData(VW, VH);
        this.px = new Uint32Array(this.img.data.buffer);
        this.z = new Float32Array(VW);
        this.keys = new Set();
        this.mode = 'title';
        this.diff = 1;
        this.t = 0;
        this.look = 0;
        this.best = store.get('maze-best', 0);
        this.tx = textures();
        this.sp = sprites();
        this.load(0);
    }

    start() {
        Object.assign(this, { hp: 100, ammo: 24, score: 0, kills: 0, mode: 'play' });
        this.load(0);
    }

    load(i) {
        const L = LEVELS[i];
        this.lv = i;
        this.L = L;
        this.H = L.map.length;
        this.W = Math.max(...L.map.map((r) => r.length));
        this.map = L.map.map((r) => [...r.padEnd(this.W, '#')]);
        this.doors = new Map();
        this.ents = [];
        this.shots = [];
        this.fxs = [];
        this.hasKey = false;
        this.lt = 0;
        this.foes = 0;
        this.lvKills = 0;
        this.msg = null;
        this.flash = this.hurtT = this.bob = this.kick = 0;
        this.cool = 0;
        this.seen = new Uint8Array(this.W * this.H);
        const lamps = [];
        for (let y = 0; y < this.H; y++) for (let x = 0; x < this.W; x++) {
            const ch = this.map[y][x];
            if ('#%=&XS'.includes(ch)) continue;
            if (ch === 'D' || ch === 'L') {
                this.doors.set(y * this.W + x, { o: 0, t: 0, lock: ch === 'L', dir: 0 });
                continue;
            }
            this.map[y][x] = '.';
            const X = x + 0.5;
            const Y = y + 0.5;
            if (ch === 'P') Object.assign(this, { x: X, y: Y, a: L.dir });
            else if (ch === 't') {
                lamps.push([X, Y]);
                this.ents.push({ k: 't', x: X, y: Y, h: 0.42, top: true, lit: true });
            } else if (KIND[ch]) {
                this.foes++;
                const q = KIND[ch];
                this.ents.push({ k: ch, foe: q, x: X, y: Y, h: q.h, hp: q.hp * (ch === 'B' ? 0.7 + this.diffK * 0.3 : 1), st: 'idle', t: Math.random(), cd: rand(0.4, 1.4) });
            } else if (ch !== '.') this.ents.push({ k: ch, x: X, y: Y, h: { p: 1, o: 0.55, g: 0.34, k: 0.4 }[ch] || 0.36, solid: ch === 'p' || ch === 'o', item: 'ahkg'.includes(ch), lit: ch === 'k' || ch === 'g' });
        }
        this._light(lamps);
        this.flow = new Int16Array(this.W * this.H);
        this.fc = -1;
        this.say(`Fase ${i + 1}: ${L.name}`, 3);
    }

    get diffK() {
        return DIFF[this.diff][1];
    }

    say(s, t = 2) {
        this.msg = { s, t };
    }

    /** Mapa de luz: soma 1/(1+d²) das lâmpadas visíveis, com sombra por marcha de raio. */
    _light(lamps) {
        const w = this.W * LS;
        const h = this.H * LS;
        const L = new Uint8Array(w * h);
        const wall = (x, y, own) => this.map[y | 0][x | 0] !== '.' && (y | 0) * this.W + (x | 0) !== own;
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
            const x = (i + 0.5) / LS;
            const y = (j + 0.5) / LS;
            const own = (y | 0) * this.W + (x | 0); // o vão da porta não faz sombra em si mesmo
            let v = this.L.amb;
            for (const [a, b] of lamps) {
                const dx = a - x;
                const dy = b - y;
                const d2 = dx * dx + dy * dy;
                if (d2 > 42) continue;
                const n = Math.ceil(Math.sqrt(d2) * 5);
                let ok = 1;
                for (let q = 1; q < n; q++) {
                    if (wall(x + (dx * q) / n, y + (dy * q) / n, own)) {
                        ok = 0;
                        break;
                    }
                }
                if (ok) v += 1.7 / (1 + d2 * 0.34);
            }
            L[j * w + i] = Math.min(255, v * 200);
        }
        this.lm = L;
        this.lw = w;
    }

    solid(x, y) {
        const i = x | 0;
        const j = y | 0;
        const ch = this.map[j]?.[i];
        if (ch === '.') return false;
        if (ch === 'D' || ch === 'L') return this.doors.get(j * this.W + i).o < 0.75;
        return true;
    }

    _free(x, y, r, me) {
        if (this.solid(x - r, y - r) || this.solid(x + r, y - r) || this.solid(x - r, y + r) || this.solid(x + r, y + r)) return false;
        for (const e of this.ents) {
            if (e === me || !(e.solid || (e.foe && e.st !== 'dead'))) continue;
            const d = Math.hypot(e.x - x, e.y - y);
            if (d < r + 0.24 && d < Math.hypot(e.x - (me ? me.x : this.x), e.y - (me ? me.y : this.y))) return false;
        }
        if (me && Math.hypot(this.x - x, this.y - y) < r + 0.26) return false;
        return true;
    }

    sees(x0, y0, x1, y1) {
        const d = Math.hypot(x1 - x0, y1 - y0);
        const n = Math.ceil(d * 24); // passo fino: na quina, quem vê também precisa conseguir acertar
        for (let i = 1; i < n; i++) if (this.solid(x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n)) return false;
        return true;
    }

    /** Campo de distâncias até o jogador: os inimigos descem a rampa e contornam paredes. */
    _flow() {
        const c = (this.y | 0) * this.W + (this.x | 0);
        if (c === this.fc) return;
        this.fc = c;
        this.flow.fill(9999);
        this.flow[c] = 0;
        const q = [c];
        for (let h = 0; h < q.length; h++) {
            const i = q[h];
            for (const d of [1, -1, this.W, -this.W]) {
                const j = i + d;
                const ch = this.map[(j / this.W) | 0]?.[j % this.W];
                if (!ch || !('.D'.includes(ch)) || this.flow[j] !== 9999) continue;
                this.flow[j] = this.flow[i] + 1;
                q.push(j);
            }
        }
    }

    use() {
        const x = this.x + Math.cos(this.a) * 0.9;
        const y = this.y + Math.sin(this.a) * 0.9;
        const i = x | 0;
        const j = y | 0;
        const ch = this.map[j][i];
        const os = this.os;
        if (ch === 'D' || ch === 'L') {
            const d = this.doors.get(j * this.W + i);
            if (d.lock && !this.hasKey) {
                this.say('Trancada. Precisa da chave dourada.');
                os.sound('error');
                return;
            }
            // portas duplas abrem juntas
            for (const q of [j * this.W + i, j * this.W + i + 1, j * this.W + i - 1]) {
                const e = this.doors.get(q);
                if (e && e.lock === d.lock) {
                    e.dir = e.o > 0.5 && e === d ? -1 : 1;
                    e.t = 5;
                }
            }
            os.sound('door');
        } else if (ch === 'S') {
            this.map[j][i] = '.';
            this.score += 200;
            this.fc = -1;
            this.say('Parede falsa! +200');
            os.sound('door');
        } else if (ch === 'X') {
            if (this.lv === 2 && this.ents.some((e) => e.k === 'B' && e.st !== 'dead')) {
                this.say('O painel só obedece ao Zero. Resolva isso com ele.');
                os.sound('error');
                return;
            }
            this.finish();
        }
    }

    finish() {
        this.bonus = this.hp * 10 + (this.lt < this.L.par ? 1000 : 0);
        this.score += this.bonus;
        this.mode = this.lv === LEVELS.length - 1 ? 'win' : 'clear';
        this.keys.clear();
        this.t = 0;
        this.os.sound('win');
        this._best();
    }

    _best() {
        if (this.score <= this.best) return;
        this.best = this.score;
        store.set('maze-best', this.best);
    }

    fire() {
        if (this.cool > 0) return;
        if (this.ammo <= 0) {
            this.cool = 0.35;
            this.say('Sem munição! Corre!');
            this.os.sound('click');
            return;
        }
        this.ammo--;
        this.cool = 0.32;
        this.kick = 1;
        this.flash = 1;
        this.os.sound('shoot');
        const ca = Math.cos(this.a);
        const sa = Math.sin(this.a);
        const wall = this.z[VW / 2];
        let hit = null;
        let hd = wall;
        for (const e of this.ents) {
            if (!e.foe && e.k !== 'o') continue;
            if (e.st === 'dead' || e.st === 'die') continue;
            const dx = e.x - this.x;
            const dy = e.y - this.y;
            const d = dx * ca + dy * sa;
            const s = Math.abs(-dx * sa + dy * ca);
            if (d > 0.1 && d < hd && s < (e.foe ? e.foe.r + 0.04 : 0.22)) {
                hit = e;
                hd = d;
            }
            if (e.foe && e.st === 'idle' && Math.hypot(dx, dy) < 7) e.st = 'walk'; // ouviu o tiro
        }
        const fd = hd - 0.1;
        this.fxs.push({ k: 'puff', x: this.x + ca * fd, y: this.y + sa * fd, h: 0.22, z: 0.42, t: 0.2, lit: true });
        if (!hit) return;
        if (hit.k === 'o') return void this._boom(hit);
        this._damage(hit, rand(22, 40) * clamp(1.1 - hd * 0.05, 0.6, 1));
    }

    /** Barril explode: dano em área, inclusive em quem atirou. */
    _boom(e) {
        this.ents.splice(this.ents.indexOf(e), 1);
        this.os.sound('bomb');
        this.flash = 2;
        this.fxs.push({ k: 'shot', x: e.x, y: e.y, h: 1.3, z: 0, t: 0.35, lit: true });
        for (const q of [...this.ents]) {
            const d = Math.hypot(q.x - e.x, q.y - e.y);
            if (d > 2.4) continue;
            if (q.foe && q.st !== 'dead' && q.st !== 'die') this._damage(q, 130 * (1 - d / 3));
            else if (q.k === 'o') this._boom(q);
        }
        const d = Math.hypot(this.x - e.x, this.y - e.y);
        if (d < 2.2) this.hurt(40 * (1 - d / 2.6));
    }

    _damage(e, v) {
        e.hp -= v;
        if (e.hp > 0) {
            if (e.k !== 'B' || Math.random() < 0.18) {
                e.st = 'pain';
                e.t = 0.22;
            } else if (e.st === 'idle') e.st = 'walk';
            return;
        }
        e.st = 'die';
        e.t = 0;
        this.kills++;
        this.lvKills++;
        this.score += e.foe.pts;
        this.os.sound('hurt');
        if (e.k === 'B') this.say('O ZERO CAIU! O painel de saída está livre.', 5);
        else if (Math.random() < 0.4) this.ents.push({ k: 'a', x: e.x, y: e.y, h: 0.36, item: true, few: true });
    }

    hurt(v) {
        if (this.mode !== 'play') return;
        this.hp = Math.max(0, this.hp - Math.ceil(v * this.diffK));
        this.hurtT = 0.5;
        this.os.sound('hurt');
        if (this.hp > 0) return;
        this.mode = 'dead';
        this.t = 0;
        this.keys.clear();
        this._best();
    }

    tick(dt) {
        this.t += dt;
        if (this.mode !== 'play') return;
        this.lt += dt;
        const K = this.keys;
        if (K.size) this.os.idle = 0; // tecla segurada não repete evento, mas conta como atividade
        const os = this.os;
        for (const k of ['cool', 'hurtT']) this[k] = Math.max(0, this[k] - dt);
        this.flash = Math.max(0, this.flash - dt * 7);
        this.kick = Math.max(0, this.kick - dt * 5);
        if (this.msg && (this.msg.t -= dt) <= 0) this.msg = null;
        // giro: teclado mais desvio do mouse em relação ao centro da janela
        const turn = (K.has('arrowright') ? 1 : 0) - (K.has('arrowleft') ? 1 : 0);
        this.tv = (this.tv || 0) + (turn * 2.5 + this.look * 2.9 - (this.tv || 0)) * Math.min(1, dt * 14);
        this.a += this.tv * dt;
        const f = (K.has('w') || K.has('arrowup') ? 1 : 0) - (K.has('s') || K.has('arrowdown') ? 1 : 0);
        const s = (K.has('d') ? 1 : 0) - (K.has('a') ? 1 : 0);
        const n = f && s ? 0.72 : 1;
        const sp = (os.mods.shift ? 3.9 : 2.8) * n;
        const vx = (Math.cos(this.a) * f - Math.sin(this.a) * s) * sp * dt;
        const vy = (Math.sin(this.a) * f + Math.cos(this.a) * s) * sp * dt;
        if (vx && this._free(this.x + vx, this.y, 0.21)) this.x += vx;
        if (vy && this._free(this.x, this.y + vy, 0.21)) this.y += vy;
        if (f || s) {
            const b = this.bob;
            this.bob += dt * sp * 2.6;
            if (Math.floor(b / Math.PI) !== Math.floor(this.bob / Math.PI)) os.sound('step');
        }
        if (K.has('control') || K.has('mouse')) this.fire();
        this.seen[(this.y | 0) * this.W + (this.x | 0)] = 1;
        for (const [i, d] of this.doors) {
            if (d.dir) {
                d.o = clamp(d.o + d.dir * dt * 1.7, 0, 1);
                if (d.o === 0 || d.o === 1) d.dir = 0;
            } else if (d.o === 1 && !d.lock && (d.t -= dt) <= 0) {
                const cx = (i % this.W) + 0.5;
                const cy = ((i / this.W) | 0) + 0.5;
                const near = (e) => Math.abs(e.x - cx) < 0.85 && Math.abs(e.y - cy) < 0.85;
                if (near(this) || this.ents.some((e) => e.foe && near(e))) d.t = 1;
                else d.dir = -1;
            }
        }
        this._flow();
        for (const e of [...this.ents]) {
            if (e.foe) this._foe(e, dt);
            else if (e.item && Math.hypot(e.x - this.x, e.y - this.y) < 0.5) this._pick(e);
            if (this.mode !== 'play') return;
        }
        for (const q of this.fxs) q.t -= dt;
        this.fxs = this.fxs.filter((q) => q.t > 0);
        for (const q of this.shots) {
            q.x += q.vx * dt;
            q.y += q.vy * dt;
            if (this.solid(q.x, q.y)) q.dead = true;
            else if (Math.hypot(q.x - this.x, q.y - this.y) < 0.32) {
                q.dead = true;
                this.hurt(q.dmg * rand(0.7, 1.2));
            }
        }
        this.shots = this.shots.filter((q) => !q.dead);
    }

    _pick(e) {
        if (e.k === 'h' && this.hp >= 100) return;
        this.ents.splice(this.ents.indexOf(e), 1);
        this.os.sound('pickup');
        if (e.k === 'a') {
            const n = e.few ? 6 : 14;
            this.ammo = Math.min(99, this.ammo + n);
            this.say(`+${n} grampos`, 1.4);
        } else if (e.k === 'h') {
            this.hp = Math.min(100, this.hp + 25);
            this.say('Maleta de primeiros socorros: +25', 1.4);
        } else if (e.k === 'k') {
            this.hasKey = true;
            this.say('Chave dourada! Procure a porta trancada.', 3);
        } else {
            this.score += 500;
            this.say('CD dourado: +500', 1.6);
        }
    }

    _foe(e, dt) {
        const q = e.foe;
        const dx = this.x - e.x;
        const dy = this.y - e.y;
        const d = Math.hypot(dx, dy);
        e.t += e.st === 'pain' || e.st === 'atk' ? -dt : dt;
        switch (e.st) {
            case 'dead': return;
            case 'die':
                if (e.t > 0.5) {
                    e.st = 'dead';
                    e.solid = false;
                }
                return;
            case 'idle':
                if (d < 9 && this.sees(e.x, e.y, this.x, this.y)) e.st = 'walk';
                return;
            case 'pain':
                if (e.t <= 0) e.st = 'walk';
                return;
            case 'atk':
                if (e.t > 0) return;
                e.st = 'walk';
                e.cd = q.cd * rand(0.8, 1.4);
                if (e.k === 'c' || (e.k === 'B' && d < 1.3)) {
                    if (d < 1.35) this.hurt(q.dmg * rand(0.7, 1.2));
                    return;
                }
                for (const o of e.k === 'B' ? [-0.2, 0, 0.2] : [rand(-0.05, 0.05)]) {
                    const an = Math.atan2(dy, dx) + o;
                    this.shots.push({ k: 'shot', x: e.x, y: e.y, vx: Math.cos(an) * 4.2, vy: Math.sin(an) * 4.2, h: 0.3, z: 0.38, dmg: q.dmg, lit: true });
                }
                return;
            default:
        }
        e.cd -= dt;
        const see = this.sees(e.x, e.y, this.x, this.y);
        if (see && d < q.range && e.cd <= 0) {
            e.st = 'atk';
            e.t = e.k === 'c' ? 0.3 : 0.42;
            return;
        }
        if (d < (e.k === 'v' ? 2 : 0.85) && see) return;
        // direção: reta se vê o jogador; senão, a célula vizinha mais próxima dele
        let tx = this.x;
        let ty = this.y;
        if (!see || d > 5) {
            const ci = (e.y | 0) * this.W + (e.x | 0);
            let best = ci;
            for (const o of [1, -1, this.W, -this.W]) if (this.flow[ci + o] < this.flow[best]) best = ci + o;
            if (this.flow[ci] === 9999) return;
            tx = (best % this.W) + 0.5;
            ty = ((best / this.W) | 0) + 0.5;
            const door = this.doors.get(best);
            if (door && door.o < 0.75) {
                if (!door.dir && !door.lock) {
                    door.dir = 1;
                    door.t = 3;
                    if (d < 8) this.os.sound('door');
                }
                return;
            }
        }
        const l = Math.hypot(tx - e.x, ty - e.y) || 1;
        const mx = ((tx - e.x) / l) * q.spd * dt;
        const my = ((ty - e.y) / l) * q.spd * dt;
        if (this._free(e.x + mx, e.y, q.r * 0.8, e)) e.x += mx;
        if (this._free(e.x, e.y + my, q.r * 0.8, e)) e.y += my;
    }

    /* ---------- desenho ---------- */

    render() {
        const { px, z, map, W: mw, lm, lw, tx } = this;
        const ca = Math.cos(this.a);
        const sa = Math.sin(this.a);
        const plx = -sa * 0.661;
        const ply = ca * 0.661;
        const eye = Math.sin(this.bob * 2) * 1.6;
        const hor = VH / 2 + eye + this.kick * 3;
        const boost = 256 + this.flash * 120;
        const flick = 1 + Math.sin(this.t * 13) * 0.02 + Math.sin(this.t * 31) * 0.015;
        const X = this.x;
        const Y = this.y;
        const lum = (x, y, d) => {
            const l = lm[((y * LS) | 0) * lw + ((x * LS) | 0)] || 0;
            return Math.min(300, ((l * flick + this.flash * 60) * boost) / 256 / (1 + d * 0.075)) | 0;
        };
        // chão e teto
        for (let y = 0; y < VH; y++) {
            const up = y < hor;
            const den = up ? hor - y : y - hor + 0.5;
            if (den < 1.5) {
                px.fill(0xff000000, y * VW, (y + 1) * VW);
                continue;
            }
            const d = (FOC * 0.5) / den;
            const t = up ? tx.ceil : tx.floor;
            let fx = X + d * (ca - plx);
            let fy = Y + d * (sa - ply);
            const ax = (d * 2 * plx) / VW;
            const ay = (d * 2 * ply) / VW;
            const fog = boost / 256 / (1 + d * 0.075);
            let o = y * VW;
            for (let x = 0; x < VW; x++, o++, fx += ax, fy += ay) {
                if (fx < 0 || fy < 0 || fx >= mw || fy >= this.H) {
                    px[o] = 0xff000000;
                    continue;
                }
                const s = Math.min(300, (lm[((fy * LS) | 0) * lw + ((fx * LS) | 0)] * flick + this.flash * 60) * fog) | 0;
                const c = t[(((fy * TS) & 63) << 6) | ((fx * TS) & 63)];
                const rb = (c & 0xff00ff) * s;
                px[o] = s > 255 ? sat(c, s) : 0xff000000 | ((rb >>> 8) & 0xff00ff) | ((((c >>> 8) & 255) * s) & 0xff00);
            }
        }
        // paredes
        for (let x = 0; x < VW; x++) {
            const k = (2 * x) / VW - 1;
            const rx = ca + plx * k;
            const ry = sa + ply * k;
            let i = X | 0;
            let j = Y | 0;
            const dx = Math.abs(1 / rx);
            const dy = Math.abs(1 / ry);
            const sx = rx < 0 ? -1 : 1;
            const sy = ry < 0 ? -1 : 1;
            let nx = (rx < 0 ? X - i : i + 1 - X) * dx;
            let ny = (ry < 0 ? Y - j : j + 1 - Y) * dy;
            let side = 0;
            let d = 0;
            let ch = '#';
            let u = 0;
            for (let n = 0; n < 60; n++) {
                if (nx < ny) {
                    d = nx;
                    nx += dx;
                    i += sx;
                    side = 0;
                } else {
                    d = ny;
                    ny += dy;
                    j += sy;
                    side = 1;
                }
                ch = map[j]?.[i] || '#';
                if (ch === '.') continue;
                if (ch === 'D' || ch === 'L') {
                    // a folha fica no meio da célula e corre para o lado
                    const m = d + (side ? dy : dx) / 2;
                    const w = side ? X + rx * m : Y + ry * m;
                    const cell = side ? i : j;
                    const op = this.doors.get(j * mw + i).o;
                    const fr = w - cell;
                    if (fr < op || fr >= 1) continue;
                    d = m;
                    u = fr - op;
                } else {
                    const w = side ? X + rx * d : Y + ry * d;
                    u = w - Math.floor(w);
                    if (side ? ry < 0 : rx > 0) u = 1 - u;
                }
                break;
            }
            d = Math.max(d, 0.05);
            z[x] = d;
            const h = FOC / d;
            const y0 = hor - h / 2;
            const a = Math.max(0, Math.ceil(y0));
            const b = Math.min(VH, Math.ceil(y0 + h));
            const t = tx[ch] || tx['#'];
            const tu = Math.min(63, (u * TS) | 0);
            const st = TS / h;
            let v = (a - y0) * st;
            const e = d - 0.07;
            const s = (lum(X + rx * e, Y + ry * e, d) * (side ? 0.8 : 1)) | 0;
            for (let y = a, o = a * VW + x; y < b; y++, o += VW, v += st) {
                const c = t[((v & 63) << 6) | tu];
                px[o] = s > 255 ? sat(c, s) : 0xff000000 | ((((c & 0xff00ff) * s) >>> 8) & 0xff00ff) | ((((c >>> 8) & 255) * s) & 0xff00);
            }
        }
        // sprites, de trás para a frente
        const list = [...this.ents, ...this.shots, ...this.fxs];
        for (const e of list) e.d = (e.x - X) * ca + (e.y - Y) * sa;
        list.sort((p, q) => q.d - p.d);
        for (const e of list) {
            if (e.d < 0.18) continue;
            const sd = -(e.x - X) * sa + (e.y - Y) * ca;
            const im = this._frame(e);
            const h = (FOC * e.h) / e.d;
            const w = (h * im.w) / im.h;
            const cx = VW / 2 + (sd / e.d) * FOC;
            if (cx + w / 2 < 0 || cx - w / 2 >= VW) continue;
            const ground = hor + (FOC * 0.5) / e.d;
            const fl = e.k === 'v' && e.st !== 'dead' && e.st !== 'die' ? Math.sin(this.t * 3 + e.x) * 0.03 + 0.05 : e.item ? Math.sin(this.t * 3 + e.x * 2) * 0.03 + 0.04 : 0;
            const y1 = e.top ? hor - (FOC * 0.5) / e.d + h : ground - ((e.z || 0) + fl) * (FOC / e.d);
            const y0 = y1 - h;
            const s = e.lit ? 256 : Math.min(300, lum(e.x, e.y, e.d) + 26); // um pouco acima do cenário, para ler a silhueta
            const x0 = Math.max(0, Math.ceil(cx - w / 2));
            const x1 = Math.min(VW, Math.ceil(cx + w / 2));
            const ya = Math.max(0, Math.ceil(y0));
            const yb = Math.min(VH, Math.ceil(y1));
            for (let x = x0; x < x1; x++) {
                if (e.d >= z[x]) continue;
                const su = (((x - cx + w / 2) * im.w) / w) | 0;
                for (let y = ya, o = ya * VW + x; y < yb; y++, o += VW) {
                    const c = im.d[((((y - y0) * im.h) / h) | 0) * im.w + su];
                    const al = c >>> 24;
                    if (al < 12) continue;
                    const r = Math.min(255, ((c & 255) * s) >> 8);
                    const g = Math.min(255, (((c >>> 8) & 255) * s) >> 8);
                    const b = Math.min(255, (((c >>> 16) & 255) * s) >> 8);
                    if (al > 243) px[o] = 0xff000000 | (b << 16) | (g << 8) | r;
                    else {
                        const p = px[o];
                        const q = 255 - al;
                        px[o] = 0xff000000 | (((b * al + ((p >>> 16) & 255) * q) / 255) << 16) | (((g * al + ((p >>> 8) & 255) * q) / 255) << 8) | ((r * al + (p & 255) * q) / 255);
                    }
                }
            }
        }
        this.c.putImageData(this.img, 0, 0);
    }

    _frame(e) {
        const s = this.sp[e.k];
        if (!e.foe) return s;
        if (e.st === 'atk') return s.atk;
        if (e.st === 'pain') return s.pain;
        if (e.st === 'dead') return s.die[2];
        if (e.st === 'die') return s.die[Math.min(2, (e.t / 0.17) | 0)];
        return s.walk[e.st === 'idle' ? 0 : (e.t * 4) & 1];
    }

    paint() {
        const c = this.c;
        if (this.mode === 'title') return void this._title(c);
        this.render();
        // arma e clarão
        const bx = Math.sin(this.bob) * 5;
        const by = Math.abs(Math.cos(this.bob)) * 4 + this.kick * 9;
        c.save();
        c.beginPath();
        c.rect(0, 0, VW, VH);
        c.clip();
        if (this.mode === 'play') {
            if (this.flash > 0.45) blob(c, 160 + bx, 112 + by, 34, 30, rgrad(c, 160 + bx, 112 + by, 34, '#fff', 'rgba(255,230,120,.9)', 'rgba(255,140,20,.4)', 'rgba(255,100,0,0)'));
            c.drawImage(gun(), Math.round(84 + bx), Math.round(104 + by));
        }
        if (this.hurtT > 0) rect(c, 0, 0, VW, VH, `rgba(200,10,0,${this.hurtT * 0.7})`);
        c.restore();
        if (this.mode === 'play' && !this.paused) {
            rect(c, 159, 95, 2, 4, 'rgba(255,255,255,.7)');
            rect(c, 159, 102, 2, 4, 'rgba(255,255,255,.7)');
            rect(c, 154, 100, 4, 1, 'rgba(255,255,255,.7)');
            rect(c, 162, 100, 4, 1, 'rgba(255,255,255,.7)');
        }
        if (this.msg) text(c, this.msg.s, VW / 2, 14, { size: 11, bold: true, align: 'center', color: '#ffe28a', shadow: '#000', max: 310 });
        if (this.mapOn) this._map(c);
        const B = this.ents.find((e) => e.k === 'B');
        if (B && B.st !== 'idle' && B.st !== 'dead') {
            text(c, 'ZERO', 60, 185, { size: 11, bold: true, mid: true, color: '#ff8a6a', shadow: true });
            rect(c, 96, 180, 166, 9, '#200', '#844');
            rect(c, 97, 181, 164 * clamp(B.hp / (B.foe.hp * (0.7 + this.diffK * 0.3)), 0, 1), 7, vgrad(c, 180, 189, '#ff7a4a', '#b0180a'));
        }
        this._hud(c);
        if (this.mode !== 'play') this._card(c);
        else if (this.paused) {
            rect(c, 0, 0, VW, VH, 'rgba(0,0,0,.6)');
            text(c, this.noDisc ? 'INSIRA O CD' : 'PAUSA', VW / 2, 84, { size: 24, bold: true, align: 'center', color: '#fff', fam: TITLE });
            text(c, this.noDisc ? 'O jogo precisa do disco "Labirinto Zero" em D:' : 'Clique ou aperte ESC para voltar', VW / 2, 116, { size: 10, align: 'center', color: '#ddd' });
        }
    }

    _hud(c) {
        rect(c, 0, VH, VW, 40, vgrad(c, VH, 240, '#5c6470', '#343a44', '#1b1f26'));
        rect(c, 0, VH, VW, 1, '#98a2b0');
        const cell = (x, w, lb, v, col) => {
            rect(c, x, VH + 4, w, 32, 'rgba(0,0,0,.4)', 'rgba(255,255,255,.14)');
            text(c, lb, x + w / 2, VH + 6, { size: 8, bold: true, align: 'center', color: '#a9b4c4' });
            text(c, v, x + w / 2, VH + 25.5, { size: 17, bold: true, align: 'center', mid: true, color: col, shadow: '#000' });
        };
        cell(4, 42, 'FASE', String(this.lv + 1), '#fff');
        cell(49, 76, 'PONTOS', String(this.score || 0), '#ffe28a');
        cell(163, 56, 'VIDA', `${this.hp ?? 100}%`, this.hp > 60 ? '#7cf07a' : this.hp > 25 ? '#ffd23a' : '#ff5a3a');
        cell(222, 56, 'GRAMPOS', String(this.ammo ?? 24), this.ammo ? '#8fd8ff' : '#ff5a3a');
        rect(c, 281, VH + 4, 35, 32, 'rgba(0,0,0,.4)', 'rgba(255,255,255,.14)');
        text(c, 'CHAVE', 298.5, VH + 6, { size: 8, bold: true, align: 'center', color: '#a9b4c4' });
        if (this.hasKey) {
            blob(c, 292, VH + 25, 4, 4, null, '#ffd23a', 2.6);
            path(c, `M296 ${VH + 25}H308V${VH + 29}M303 ${VH + 25}V${VH + 28.5}`, null, '#ffd23a', 2.6);
        }
        // rosto que piora com a vida
        const hp = this.hp ?? 100;
        const x = 144;
        const y = VH + 21;
        rect(c, 128, VH + 4, 32, 32, '#1a120c', 'rgba(255,255,255,.14)');
        c.save();
        c.beginPath();
        c.rect(128, VH + 4, 32, 32);
        c.clip();
        path(c, `M${x - 12} ${y - 2}Q${x - 14} ${y - 17} ${x} ${y - 16}Q${x + 14} ${y - 17} ${x + 12} ${y - 2}Z`, '#4a2a14');
        blob(c, x, y + 1, 9.5, 12, rgrad(c, x - 3, y - 4, 16, '#ffd9b0', '#e0a878', '#a8703f'));
        path(c, `M${x - 10} ${y - 6}L${x - 6} ${y - 11}L${x - 2} ${y - 6}L${x + 2} ${y - 11}L${x + 6} ${y - 6}L${x + 10} ${y - 9}V${y - 13}H${x - 10}Z`, '#4a2a14');
        const lk = clamp(Math.sin(this.t * 0.9) * 2.4, -1.3, 1.3);
        for (const q of [-4, 4]) {
            if (hp <= 0) path(c, `M${x + q - 2} ${y - 3}l4 4m0 -4l-4 4`, null, '#200', 1.3);
            else {
                blob(c, x + q, y - 1, 2.4, this.hurtT ? 2.6 : 1.8, '#fff');
                blob(c, x + q + lk, y - 1, 1.2, 1.4, '#20140a');
            }
        }
        path(c, this.hurtT ? `M${x - 3} ${y + 6}Q${x} ${y + 4} ${x + 3} ${y + 6}V${y + 9}H${x - 3}Z` : hp > 40 ? `M${x - 3.6} ${y + 6}Q${x} ${y + 8.4} ${x + 3.6} ${y + 6}` : `M${x - 3.6} ${y + 8}Q${x} ${y + 5.6} ${x + 3.6} ${y + 8}`, this.hurtT ? '#5a0a08' : null, '#5a1a10', 1.4);
        if (hp < 70) path(c, `M${x + 6} ${y - 8}Q${x + 7} ${y - 3} ${x + 5} ${y + 1}`, null, '#c01a10', 1.6);
        if (hp < 40) path(c, `M${x - 7} ${y - 6}Q${x - 6} ${y + 2} ${x - 8} ${y + 8}M${x + 1} ${y + 2}V${y + 6}`, null, '#c01a10', 1.8);
        c.restore();
    }

    _map(c) {
        const s = Math.min(8, 170 / this.H);
        const x0 = (VW - this.W * s) / 2;
        const y0 = (VH - this.H * s) / 2;
        rect(c, x0 - 4, y0 - 4, this.W * s + 8, this.H * s + 8, 'rgba(4,14,8,.82)', '#2a7a3a');
        for (let j = 0; j < this.H; j++) for (let i = 0; i < this.W; i++) {
            let vis = false;
            for (let b = -3; b < 4 && !vis; b++) for (let a = -3; a < 4; a++) if (this.seen[(j + b) * this.W + i + a] && i + a >= 0 && i + a < this.W) vis = true;
            if (!vis) continue;
            const ch = this.map[j][i];
            if (ch === '.') continue;
            rect(c, x0 + i * s, y0 + j * s, s - 0.5, s - 0.5, { D: '#5ab4e0', L: '#ff5a3a', X: '#4aff7a' }[ch] || '#3f8a4a');
        }
        c.save();
        c.translate(x0 + this.x * s, y0 + this.y * s);
        c.rotate(this.a);
        path(c, 'M5 0L-4 -3.4L-2 0L-4 3.4Z', '#ffe23a');
        c.restore();
    }

    _title(c) {
        rect(c, 0, 0, VW, 240, vgrad(c, 0, 240, '#050208', '#1c0a10', '#4a1208'));
        // corredor em perspectiva com luz no fundo
        const t = this.t;
        for (let i = 9; i > 1; i--) {
            const k = 1 / (i - ((t * 0.7) % 1) + 0.35);
            const w = 250 * k;
            const h = 180 * k;
            const v = clamp(1.25 - (i - ((t * 0.7) % 1)) / 8, 0, 1);
            c.strokeStyle = `rgba(255,${(90 + v * 60) | 0},40,${v * 0.8})`;
            c.lineWidth = 1 + k * 2.4;
            c.strokeRect(160 - w / 2, 118 - h / 2, w, h);
        }
        blob(c, 160, 118, 46, 46, rgrad(c, 160, 118, 46, 'rgba(255,240,190,.95)', 'rgba(255,130,30,.5)', 'rgba(255,60,0,0)'));
        const e = this.sp.B.walk[(t * 2) & 1];
        if (!this.tb) {
            const [cv, q] = makeCanvas(SS, SS);
            this.tb = [cv, q];
        }
        this.tb[1].putImageData(new ImageData(new Uint8ClampedArray(e.d.buffer), SS, SS), 0, 0);
        c.drawImage(this.tb[0], 112, 74, SS, SS);
        for (const [dx, col] of [[2, '#000'], [0, vgrad(c, 14, 48, '#fff3b0', '#ffb02a', '#d8380a')]]) {
            text(c, 'LABIRINTO', 160 + dx, 8 + dx, { size: 30, bold: true, fam: TITLE, align: 'center', color: col });
            text(c, 'Z E R O', 160 + dx, 41 + dx, { size: 22, bold: true, fam: TITLE, align: 'center', color: dx ? col : vgrad(c, 42, 66, '#ffe28a', '#ff5a1a') });
        }
        DIFF.forEach(([n], i) => {
            const y = 176 + i * 17;
            const on = this.diff === i;
            if (on) rect(c, 80, y - 2, 160, 16, 'rgba(255,120,20,.35)', '#ff9a3a');
            text(c, n, 160, y + 6, { size: 11, bold: on, mid: true, align: 'center', color: on ? '#fff' : '#d8a080', shadow: '#000' });
        });
        text(c, `Recorde: ${this.best}`, 6, 229, { size: 9, color: '#c08a70' });
        if (t % 1 < 0.6) text(c, 'ENTER ou clique para começar', 314, 229, { size: 9, color: '#ffd9a0', align: 'right' });
    }

    _card(c) {
        rect(c, 0, 0, VW, VH, this.mode === 'dead' ? 'rgba(70,0,0,.62)' : 'rgba(0,10,4,.7)');
        const m = { dead: ['VOCÊ FOI ARQUIVADO', '#ff6a4a'], clear: [`FASE ${this.lv + 1} CONCLUÍDA`, '#8aff9a'], win: ['VOCÊ ESCAPOU!', '#ffe23a'] }[this.mode];
        text(c, m[0], VW / 2, 26, { size: 22, bold: true, fam: TITLE, align: 'center', color: m[1], shadow: '#000' });
        const L = this.mode === 'dead' ? ['O Zero carimbou sua ficha e guardou na gaveta.', '', `Pontos: ${this.score}   Recorde: ${this.best}`]
            : [`Inimigos: ${this.lvKills} de ${this.foes}`, `Tempo: ${mmss(this.lt)}   (meta ${mmss(this.L.par)})`, `Bônus: ${this.bonus}`, `Pontos: ${this.score}   Recorde: ${this.best}`];
        if (this.mode === 'win') L.push('', 'A saída dava no quarto do Rafa.', 'São 14h, é sábado, e a internet é de pulso único.');
        L.forEach((s, i) => { if (this.t > 0.3 + i * 0.22) text(c, s, VW / 2, 62 + i * 16, { size: 11, align: 'center', color: '#fff' }); });
        if (this.t > 1.2 && this.t % 1 < 0.6) text(c, this.mode === 'clear' ? 'ENTER ou clique: próxima fase' : 'ENTER ou clique: menu', VW / 2, 182, { size: 10, bold: true, align: 'center', color: '#ffd9a0' });
    }

    go() {
        if (this.mode === 'title') return void this.start();
        if (this.t < 0.8) return;
        if (this.mode === 'clear') {
            this.load(this.lv + 1);
            this.mode = 'play';
        } else if (this.mode === 'dead' || this.mode === 'win') {
            this.mode = 'title';
            this.t = 0;
        }
    }
}
/** Clarão acima de 100%: satura por canal. */
function sat(c, s) {
    return 0xff000000 | (Math.min(255, (((c >>> 16) & 255) * s) >> 8) << 16) | (Math.min(255, (((c >>> 8) & 255) * s) >> 8) << 8) | Math.min(255, ((c & 255) * s) >> 8);
}

export function openMaze(os) {
    if (os.disc?.kind !== 'game') {
        os.alert({ title: 'Labirinto Zero', text: 'Insira o CD "Labirinto Zero" na unidade D: para jogar.\n(É só pra conferir que você comprou. Ou que o Thiagão comprou.)', icon: 'maze', sound: 'error' });
        return null;
    }
    return os.single('maze', () => {
        os.cdLed(1);
        const g = new Maze(os);
        const BAR = 46;
        const view = [0, 0, 640, 480];
        const win = os.wm.open({
            title: 'Labirinto Zero', icon: 'maze', resizable: true, bg: '#000', cw: 640, ch: 480 + BAR, minW: 420, minH: 380, x: 188, y: 60, hideCursor: false, game: g,
            onDisc(d) {
                g.noDisc = d?.kind !== 'game';
                if (g.mode === 'play') g.paused = g.noDisc;
                win.dirty = true;
            },
            blur() {
                g.keys.clear();
                g.look = 0;
                if (g.mode === 'play') g.paused = true;
            },
            leave() { g.look = 0; },
            // o ponteiro da mesa é absoluto: quanto mais longe do centro, mais rápido gira
            move(x, y) {
                const k = (x - 4 - view[0] - view[2] / 2) / (view[2] / 2);
                const inside = Math.abs(k) <= 1 && y - 29 > view[1] && y - 29 < view[1] + view[3];
                const d = Math.max(0, Math.abs(k) - 0.16) / 0.84;
                g.look = inside && g.mode === 'play' && !g.paused ? Math.sign(k) * d * d : 0;
            },
            key(ev) {
                const k = ev.key.toLowerCase();
                if (k === 'enter' || (k === ' ' && g.mode !== 'play')) {
                    if (g.paused && !g.noDisc) g.paused = false;
                    else if (g.mode !== 'play') g.go();
                    return true;
                }
                if (g.mode === 'title' && k.startsWith('arrow')) {
                    g.diff = (g.diff + (k === 'arrowup' ? 2 : 1)) % 3;
                    os.sound('click');
                    return true;
                }
                if (g.mode !== 'play') return false;
                if (k === 'escape' || k === 'p') {
                    if (!g.noDisc) g.paused = !g.paused;
                } else if (k === ' ' || k === 'e') g.paused || g.use();
                else if (k === 'tab' || k === 'm') g.mapOn = !g.mapOn;
                else g.keys.add(k);
                return true;
            },
            keyup(ev) { g.keys.delete(ev.key.toLowerCase()); },
            tick(dt) {
                if (win.minimized) return;
                if (g.paused && g.mode === 'play') return;
                g.tick(dt);
                if (g.mode === 'play' && Math.random() < dt * 0.4) os.cdLed(0.6);
                win.dirty = true;
            },
            paint(ui, w, h) {
                const c = ui.c;
                g.paint();
                const k = Math.min(w / 320, (h - BAR) / 240);
                const vw = Math.round(320 * k);
                const vh = Math.round(240 * k);
                Object.assign(view, [((w - vw) / 2) | 0, ((h - BAR - vh) / 2) | 0, vw, vh]);
                rect(c, 0, 0, w, h - BAR, '#000');
                c.imageSmoothingEnabled = false;
                c.drawImage(g.cv, view[0], view[1], vw, vh);
                c.imageSmoothingEnabled = true;
                ui.hot('v', view[0], view[1], vw, vh, {
                    cursor: g.mode === 'play' && !g.paused ? 'aim' : 'hand',
                    down: (e) => {
                        if (g.mode === 'title') {
                            const i = Math.floor((e.y / k - 174) / 17);
                            if (i >= 0 && i < 3) g.diff = i;
                        }
                        if (g.paused && !g.noDisc) g.paused = false;
                        else if (g.mode === 'play') g.keys.add('mouse');
                        else g.go();
                    },
                    up: () => g.keys.delete('mouse')
                });
                // controles na tela, para toque
                const y = h - BAR;
                rect(c, 0, y, w, BAR, vgrad(c, y, h, '#3a3f49', '#1d2027'));
                const B = [['arrowleft', '', 'M15 5L7 12L15 19Z'], ['w', '', 'M5 15L12 7L19 15Z'], ['s', '', 'M5 9L12 17L19 9Z'], ['arrowright', '', 'M9 5L17 12L9 19Z']];
                let x = 6;
                const btn = (id, bw, label, d, down, up) => {
                    rrect(c, x, y + 5, bw, 36, 5, vgrad(c, y + 5, y + 41, ui.held(id) ? '#20242c' : '#6b7482', '#2e343e'), '#0c0e12');
                    if (d) {
                        c.save();
                        c.translate(x + bw / 2 - 12, y + 11);
                        path(c, d, '#ffe28a');
                        c.restore();
                    } else text(c, label, x + bw / 2, y + 23, { mid: true, bold: true, align: 'center', color: '#ffe28a', max: bw - 6 });
                    ui.hot(id, x, y, bw + 4, BAR, { down, up });
                    x += bw + 5;
                };
                for (const [id, , d] of B) btn(`b-${id}`, 50, '', d, () => g.keys.add(id), () => g.keys.delete(id));
                x = Math.max(x + 4, w - 6 - 74 * 3 - 52);
                btn('b-map', 48, 'Mapa', null, () => { g.mapOn = !g.mapOn; });
                btn('b-use', 74, 'Abrir', null, () => (g.mode === 'play' && !g.paused ? g.use() : g.go()));
                btn('b-fire', 84, 'FOGO', null, () => (g.mode === 'play' && !g.paused ? g.keys.add('control') : g.go()), () => g.keys.delete('control'));
            }
        });
        return win;
    });
}
export { LEVELS };
