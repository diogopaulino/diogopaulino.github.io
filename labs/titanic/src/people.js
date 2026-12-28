/**
 * people — as 2.208 pessoas do Titanic, uma a uma, da partida ao resgate.
 *
 * Cada pessoa tem classe, corpo, roupa e um destino fixo: lugar em um dos 20 botes (712) ou a bordo até o fim (1.496).
 * O alvo de cada uma é função do tempo histórico T (onde deveria estar); o corpo caminha até lá pela malha de conveses
 * (nav.bin) em velocidade humana. Se T salta, todos aparecem direto no alvo.
 *
 * Regras do naufrágio:
 *  - saem ao convés entre 00:10 e 02:12, conforme a classe; cerca de um terço dos que morrem nunca chega ao ar livre;
 *  - embarcam entre 4,5 min antes e a hora do lançamento de cada bote, na proporção da lotação;
 *  - quando a água chega a menos de 8–40 m do lugar de alguém, a pessoa corre para a popa;
 *  - o convés inclinado derruba, arrasta e joga gente ao mar: regras em falls.js;
 *  - na água, a −2 °C, os movimentos cessam entre 5 e 35 min. Nada é mostrado de perto nem depois das 03:20.
 */
import * as THREE from 'three';
import { BASE, loadJSON } from './assets.js';
import { createCrowd, loadPeople, wardrobe, BELT } from './crowd.js';
import { at, BOATS, T_START, T_BREAK, T_SINK, T_HIT, T_LIGHTS } from './history.js';
import { MID } from './ship.js';
import { createFalls, createSlope, readSlope, rnd } from './falls.js';

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ss = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const TAU = Math.PI * 2;
const ABOARD = { 1: [175, 144, 6], 2: [168, 93, 24], 3: [462, 165, 79], crew: [869, 23, 0] };          // homens, mulheres, crianças: 2.208 no total
const SAVED = { 1: [57, 139, 5], 2: [14, 80, 24], 3: [75, 78, 28], crew: [192, 20, 0] };                 // 712, ajustado aos arredondamentos entre fontes
// tripulantes por bote (estimativa pelos depoimentos)
const HANDS = { 7: 3, 5: 7, 3: 15, 8: 4, 1: 7, 6: 2, 16: 16, 14: 12, 12: 2, 9: 13, 11: 19, 13: 26, 15: 35, 2: 4, 10: 5, 4: 8, C: 5, D: 3, A: 9, B: 17 };
const PULL = { 1: [7, 5, 3, 8, 1, 6, 2, 4, 10, 'D', 11, 'A', 'B'], 2: [14, 12, 9, 16, 11, 10, 13, 4, 'B', 15], 3: [16, 13, 15, 'C', 12, 10, 14, 'D', 2, 'A', 'B', 9, 11, 4] };
export const TOTAL = 2208;
export const LOST = 1496;

async function loadNav() {
    const buf = await fetch(BASE + 'nav.bin').then((r) => r.arrayBuffer());
    const n = new DataView(buf).getUint32(0, true);
    const h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
    return { h, d: new DataView(buf, 4 + n) };
}

/** Malha de caminhada: vizinhos, campos de distância por alvo e escadas entre áreas. */
function createNav({ h, d }) {
    const N = h.n;
    const X = new Float32Array(N); const Y = new Float32Array(N); const Z = new Float32Array(N); const A = new Uint8Array(N);
    const map = new Map();
    for (let i = 0; i < N; i++) {
        const ix = d.getUint8(i * 6); const iz = d.getUint16(i * 6 + 2, true);
        X[i] = h.x0 + (ix + .5) * h.cell; Z[i] = h.z0 + (iz + .5) * h.cell; Y[i] = d.getInt16(i * 6 + 4, true) / 100; A[i] = d.getUint8(i * 6 + 1);
        const k = iz * 64 + ix;
        if (!map.has(k)) map.set(k, []);
        map.get(k).push(i);
    }
    const find = (x, z, y, tol = .56) => {
        const l = map.get(Math.floor((z - h.z0) / h.cell) * 64 + Math.floor((x - h.x0) / h.cell));
        if (!l) return -1;
        let b = -1; let e = tol;
        for (const i of l) { const q = Math.abs(Y[i] - y); if (q <= e) { e = q; b = i; } }
        return b;
    };
    const column = (x, z) => map.get(Math.floor((z - h.z0) / h.cell) * 64 + Math.floor((x - h.x0) / h.cell));
    /** Convés mais alto até `top`; próximo convés abaixo de y; qualquer convés entre dois níveis. */
    const floor = (x, z, top) => { let b = -1; const l = column(x, z); if (l) for (const i of l) if (Y[i] <= top && (b < 0 || Y[i] > Y[b])) b = i; return b; };
    const below = (x, z, y) => floor(x, z, y - .9);
    const roof = (x, z, a, b) => { const l = column(x, z); if (l) for (const i of l) if (Y[i] > a && Y[i] < b) return i; return -1; };
    const D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
    const nb = new Int32Array(N * 8).fill(-1);
    for (let i = 0; i < N; i++) {
        for (let k = 0; k < 4; k++) nb[i * 8 + k] = find(X[i] + D8[k][0] * h.cell, Z[i] + D8[k][1] * h.cell, Y[i]);
        for (let k = 4; k < 8; k++) if (nb[i * 8 + (D8[k][0] > 0 ? 0 : 1)] >= 0 && nb[i * 8 + (D8[k][1] > 0 ? 2 : 3)] >= 0) nb[i * 8 + k] = find(X[i] + D8[k][0] * h.cell, Z[i] + D8[k][1] * h.cell, Y[i]);
    }
    /** Célula mais próxima de um ponto. */
    const close = (x, y, z, r = 9, dy = 1.2) => {
        let b = -1; let e = 1e9;
        for (let i = 0; i < N; i++) { if (Math.abs(Y[i] - y) > dy || Math.abs(Z[i] - z) > r) continue; const q = (X[i] - x) ** 2 + (Z[i] - z) ** 2; if (q < e) { e = q; b = i; } }
        return b;
    };
    // escadas de 1912 entre os conveses abertos, simplificadas: [x, y, s] de baixo e de cima, dos dois bordos
    const link = new Map();
    const stairs = [[[10.6, 10.3, 52], [10.6, 15.6, 60]], [[11.2, 15.6, 63.6], [10.4, 18.4, 61]], [[6, 10.4, 41], [6, 13.6, 38]], [[9.6, 15.5, 207], [9.6, 18.4, 203.6]], [[9, 12.8, 212], [9, 15.5, 208]], [[9.5, 10.4, 221.4], [9.5, 12.9, 218]], [[7, 10.5, 235.6], [7, 13.4, 239]]];
    for (const [a, b] of stairs) for (const s of [1, -1]) {
        const i = close(a[0] * s, a[1], MID - a[2]); const j = close(b[0] * s, b[1], MID - b[2]);
        if (i < 0 || j < 0) continue;
        if (!link.has(i)) link.set(i, []);
        if (!link.has(j)) link.set(j, []);
        link.get(i).push(j); link.get(j).push(i);
    }
    const queue = new Int32Array(N);
    /** Distância em passos até o conjunto de alvos (busca em largura, diagonais contam 1). */
    function field(goals) {
        const f = new Uint16Array(N).fill(65535);
        let a = 0; let b = 0;
        for (const g of goals) if (g >= 0) { f[g] = 0; queue[b++] = g; }
        while (a < b) {
            const i = queue[a++]; const v = f[i] + 1;
            for (let k = 0; k < 8; k++) { const j = nb[i * 8 + k]; if (j >= 0 && f[j] > v) { f[j] = v; queue[b++] = j; } }
            const l = link.get(i);
            if (l) for (const j of l) if (f[j] > v + 7) { f[j] = v + 7; queue[b++] = j; }
        }
        return f;
    }
    const cells = (fn) => { const l = []; for (let i = 0; i < N; i++) if (fn(X[i], Y[i], MID - Z[i], A[i], i)) l.push(i); return l; };
    // beirada: vizinho para fora não existe → bom lugar para se debruçar
    const edge = new Int8Array(N);
    for (let i = 0; i < N; i++) if (Math.abs(X[i]) > 5) { const s = Math.sign(X[i]); if (nb[i * 8 + (s > 0 ? 0 : 1)] < 0) edge[i] = s; }
    // onde dá para se agarrar: amurada, balaústre, ventilador, guincho. Guarda o rumo do apoio; NaN = nada por perto
    const grab = new Float32Array(N).fill(NaN);
    for (let i = 0; i < N; i++) {
        let x = 0; let z = 0;
        for (let k = 0; k < 4; k++) if (nb[i * 8 + k] < 0) { x += D8[k][0]; z += D8[k][1]; }
        if (x || z) grab[i] = Math.atan2(x, z);
    }
    return { N, X, Y, Z, A, nb, grab, link, field, cells, close, find, floor, below, roof, edge };
}

/** Altura do topo dos bancos sobre a quilha (m): cerca de 30 cm abaixo da borda, como nas fotos de 1912. */
const BENCH = { boat: 1, cutter: .78, col: .42 };

/**
 * Gente do cais 44: despedida na borda, filas da terceira classe, carregadores, quem desce do trem e quem sobe pelas passarelas.
 * Pontos em port-points.json, medidos a partir da face do cais. Quantidades de quem veio se despedir são estimativa.
 */
function createPierCrowd(port, crowd, C, R, k) {
    const TAU = Math.PI * 2;
    const all = [];
    const mk = (kind, role, o) => { const p = { kind, look: wardrobe(kind, role, R), h: [R(), R(), R(), R()], clip: C.idle, phase: R(), prev: C.idle, prevPhase: 0, mix: 0, ...o }; all.push(p); return p; };
    const kindOf = () => { const r = R(); return r < .5 ? 'm' : r < .88 ? 'w' : 'c'; };
    port.zones.forEach((z, zi) => {
        const porters = /Carregadores/.test(z.name); const line = /Fila/.test(z.name); const train = /trem/.test(z.name);
        const spots = [];
        for (let i = 0; i < Math.round(z.n * k); i++) {
            let x; let q; let tries = 0;
            do { x = z.x[0] + (line ? R() : R() ** 1.5) * (z.x[1] - z.x[0]); q = z.z[0] + R() * (z.z[1] - z.z[0]); } while (++tries < 14 && spots.some((s) => Math.hypot(s[0] - x, s[1] - q) < .62));
            spots.push([x, q]);
            mk(porters ? 'm' : kindOf(), porters ? 'dock' : line ? 3 : [1, 3, 'dock', 2][Math.floor(R() * 4)], { x, y: z.y ?? 4.2, z: q, face: z.face, porters, line, train, edge: x < 4.2 && zi < 3 });
        }
    });
    for (const g of port.gangways) {
        const L = Math.hypot(g.b[0] - g.a[0], g.b[1] - g.a[1]);
        const n = Math.max(2, Math.round(L / 1.35 * Math.max(.6, k)));
        for (let i = 0; i < n; i++) mk(g.classe ? kindOf() : 'm', g.classe || 'crew', { gang: g, L, at: i / n * L, side: (R() - .5) * Math.max(0, g.w - .9) });
    }
    const tones = [C.idle, C.talk, C.idle, C.lookout, C.talk];
    return (T, t, o) => {
        const come = Math.min(1, .3 + .7 * Math.max(0, (T - T_START) / 5400));          // a borda vai enchendo até a hora da partida
        for (const p of all) {
            let { x, y, z } = p; let yaw; let clip; let pace = 0;
            if (p.gang) {
                if (T > -240) continue;
                const u = (p.at + t * .62) % p.L; const f = u / p.L; const { a, b } = p.gang;
                x = a[0] + (b[0] - a[0]) * f; y = a[1] + (b[1] - a[1]) * f; z = a[2] + p.side; yaw = -Math.PI / 2; clip = C.walk; pace = .62;
            } else if (p.line) {
                if (T > -900) continue;
                yaw = p.face + (p.h[2] - .5) * .9; clip = tones[Math.floor(p.h[0] * 5)];
            } else if (p.porters) {
                const L = 14; const u = (t * .9 + p.h[0] * 2 * L) % (2 * L); const back = u > L;
                x += (back ? 2 * L - u : u) - 2; yaw = back ? -Math.PI / 2 : Math.PI / 2; clip = C.walk; pace = .9;
            } else {
                if (p.h[1] > come || (p.train && T > -600)) continue;
                const bye = T > -420 && !p.train;
                const beat = Math.floor(t / (7 + p.h[0] * 8) + p.h[2] * 5);
                const r = Math.abs(Math.sin(beat * 12.9898 + p.h[3] * 78.233) * 43758.5453) % 1;
                clip = bye && r < (p.edge ? .8 : .55) ? C.wave : tones[Math.floor(r * 5)];
                yaw = bye ? p.face + (p.h[2] - .5) * .7 : p.h[2] < .55 ? p.face + (p.h[3] - .5) * 1.2 : p.h[3] * TAU;
            }
            if (p.clip !== clip) { p.prev = p.clip; p.prevPhase = p.phase; p.mix = 1; p.clip = clip; p.t0 = t; }
            if (p.mix > 0) p.mix = Math.max(0, 1 - (t - p.t0) / .35);
            p.phase = (t * (pace ? pace / (pace * .9) : 1) / clip.sec + p.h[0]) % 1;
            crowd.add(p.look, o.x + x, o.y + y, o.z + z, 0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2), p, 0);
        }
    };
}

/** Lugares de um bote (referencial do bote, proa em +z): [x, y do piso do clipe, z, giro, função]. */
function boatSeats(kind) {
    const th = kind === 'cutter' ? [-2.3, -1.38, -.46, .46, 1.38] : [-2.7, -1.6, -.55, .55, 1.6, 2.7];
    const y = BENCH[kind] - .44;                                             // o clipe senta a 0,44 m do piso
    const w = kind === 'cutter' ? .8 : 1;
    const end = kind === 'cutter' ? 3 : 3.7;
    const seats = [[0, y + .12, -end, 0, 'steer']];
    const rows = kind === 'cutter' ? [-1.38, -.46, .46] : [-1.6, -.55, .55, 1.6];
    for (const z of rows) for (const s of [1, -1]) seats.push([s * .5 * w, y, z, Math.PI, 'row', s]);
    const rest = [];
    for (const z of th) for (const x of [-.98, .98]) if (Math.abs(z) < 2.5) rest.push([x * w, y, z, 0]);
    for (const z of [2.7, -2.7]) for (const x of [-.62, 0, .62]) rest.push([x * w, y, z * (end / 3.7), z > 0 ? Math.PI : 0]);
    for (const z of [2.15, 1.08, 0, -1.08, -2.15]) for (const x of [-.92, .92]) rest.push([x * w, y - .06, z, x > 0 ? -1.4 : 1.4]);
    for (const z of [2.1, 1.05, 0, -1.05, -2.1]) for (const x of [-.3, .3]) rest.push([x * w, y - .34, z, x > 0 ? 2.9 : .2]);
    for (const x of [-.32, .32]) rest.push([x * w, y - .1, end - .35, Math.PI]);
    for (const z of [3.1, -3.1]) for (const x of [-.5, 0, .5]) rest.push([x * w, y - .2, z * (end / 3.7), z > 0 ? 3 : .1]);
    for (const z of [1.35, .28, -.82, -1.85, 2.4]) for (const x of [-.7, 0, .7]) rest.push([x * w, y - .2, z, x > 0 ? -2 : 1.8]);
    return { seats, rest };
}

export async function createPeople({ ship, scene, tier = 'high', max }) {
    const [lib, navData, port] = await Promise.all([loadPeople(), loadNav(), loadJSON('port-points.json')]);
    const nav = createNav(navData);
    const crowd = createCrowd(lib, { tier, max: max ?? (tier === 'low' ? 1500 : 2700) });
    scene.add(crowd.group);
    const C = lib.clips;
    let seed = 1912;
    const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    const pick = (l) => l[Math.floor(R() * l.length) % l.length];

    // ---- áreas de cada classe (s em metros a partir da proa)
    const lane = (x) => Math.abs(x) > 8.7;
    const zone = {
        fwd: nav.cells((x, y, s) => y > 18 && y < 19 && lane(x) && s > 64 && s < 112),
        mid: nav.cells((x, y, s) => y > 18 && y < 19 && lane(x) && s > 112 && s < 158),
        aft: nav.cells((x, y, s) => y > 18 && y < 19 && lane(x) && s > 158 && s < 203),
        a: nav.cells((x, y, s) => y > 15.2 && y < 16 && Math.abs(x) > 10 && s > 66 && s < 150),
        wellF: nav.cells((x, y, s) => y > 10 && y < 11 && s > 40 && s < 53),
        fore: nav.cells((x, y, s) => y > 13.2 && y < 15.6 && s > 8 && s < 39),
        bAft: nav.cells((x, y, s) => y > 12.6 && y < 13.1 && s > 199 && s < 219),
        wellA: nav.cells((x, y, s) => y > 10 && y < 11 && s > 219 && s < 237),
        poop: nav.cells((x, y, s) => y > 13 && y < 14.6 && s > 238 && s < 267)
    };
    const rail = Object.fromEntries(Object.entries(zone).map(([k, l]) => [k, l.filter((i) => nav.edge[i])]));
    // campos de caminhada criados sob demanda: um por bote e um por âncora de 10 m
    const fields = new Map();
    const fieldTo = (key, goals) => { let f = fields.get(key); if (!f) { f = nav.field(goals); fields.set(key, f); } return f; };
    const anchorOf = (c) => `${nav.A[c]}:${Math.round(nav.Z[c] / 10)}:${nav.X[c] > 3 ? 1 : nav.X[c] < -3 ? -1 : 0}`;
    const anchors = new Map();
    const toCell = (c) => {
        const k = anchorOf(c);
        if (!anchors.has(k)) anchors.set(k, c);
        return fieldTo(k, [anchors.get(k)]);
    };
    const boatIx = Object.fromEntries(BOATS.map((b, i) => [b.n, i]));
    const station = BOATS.map((b) => { const o = ship.boats.find((q) => q.n === b.n); return nav.close(b.side * (o.roofed ? 6 : 9.6), 18.4, o.home.z + (o.roofed ? 2 : 0), 12); });
    const around = station.map((c, i) => nav.cells((x, y, s, a, j) => Math.abs(y - nav.Y[c]) < .6 && Math.hypot(x - nav.X[c], nav.Z[j] - nav.Z[c]) < 6.5 && x * BOATS[i].side > 6));

    // ---- lotação dos botes: primeiro a tripulação, depois as classes na ordem em que aparecem nos relatos
    const pool = {};
    for (const k in SAVED) pool[k] = [...SAVED[k]];
    const crews = BOATS.map((b) => ({ list: [], left: b.people }));
    const seatIn = (n, kind, cls) => { const q = crews[boatIx[n]]; if (q.left <= 0) return false; q.list.push([kind, cls]); q.left--; return true; };
    for (const n in HANDS) for (let i = 0; i < HANDS[n] && pool.crew[0] > 0; i++) if (seatIn(n, 'm', 'crew')) pool.crew[0]--;
    for (const cls of [1, 2, 3]) {
        for (let turn = 0; turn < 90; turn++) for (const n of PULL[cls]) {
            const q = pool[cls]; const men = ['A', 'B', 15, 13, 7, 5, 3, 1].includes(n);
            const g = n === 'B' ? (q[0] > 0 ? 0 : -1) : men && q[0] > 0 && (turn % 2 === 0 || !(q[1] + q[2])) ? 0 : q[1] > 0 ? 1 : q[2] > 0 ? 2 : q[0] > 0 && turn > 20 ? 0 : -1;
            if (g < 0) continue;
            const kind = g === 1 && q[2] > 0 && turn % 3 === 2 ? 2 : g;
            if (seatIn(n, 'mwc'[kind], cls)) q[kind]--;
        }
    }
    const left = [];
    for (const k in pool) pool[k].forEach((n, g) => { for (let i = 0; i < n; i++) left.push(['mwc'[g], k === 'crew' ? k : +k]); });
    for (const q of crews) while (q.left > 0 && left.length) { const at = q === crews[boatIx.B] ? left.findLastIndex(([k]) => k === 'm') : -1; q.list.push(left.splice(at, 1)[0]); q.left--; }

    // ---- as pessoas
    const people = [];
    const person = (kind, cls, boat, seat) => {
        const role = cls !== 'crew' ? cls : kind === 'w' ? 'steward' : pick(['crew', 'crew', 'stoker', 'stoker', 'steward', 'steward', 'steward']);
        const look = wardrobe(kind, role, R);
        const p = { id: people.length, kind, cls, role, look, boat, seat, h: [R(), R(), R(), R()], x: 0, y: 0, z: 0, yaw: R() * TAU, cell: -1, mode: '', goal: -1, clip: C.idle, phase: R(), prev: C.idle, prevPhase: 0, mix: 0, v: 0, tb: Infinity, tw: Infinity, tOut: Infinity, water: null, slot: -1, aftSlot: -1, railSlot: -1, act: null, up: 1, vx: 0, vz: 0, held: false };
        people.push(p);
        return p;
    };
    BOATS.forEach((b, bi) => {
        const kindB = b.n === '1' || b.n === '2' ? 'cutter' : isNaN(+b.n) ? 'col' : 'boat';
        const { seats, rest } = boatSeats(kindB);
        const l = crews[bi].list.sort((p, q) => (q[1] === 'crew') - (p[1] === 'crew'));
        const roofed = b.n === 'A' || b.n === 'B';
        const rowers = roofed ? 0 : Math.min(seats.length - 1, kindB === 'cutter' ? 4 : b.people < 30 ? 4 : 8);
        l.forEach(([kind, cls], i) => {
            const p = person(kind, cls, bi, i);
            // no B, virado, os homens passaram a noite de pé em fila dupla sobre o fundo do casco (Gracie, 1913)
            const s = b.n === 'B' ? [(i % 2 ? .27 : -.27) + (p.h[2] - .5) * .08, .085, ((i >> 1) - (l.length - 1) / 4) * .47, 0, 'stand'] : roofed ? [((i * 7) % 5 - 2) * .42, -.12, ((i * 3) % 9 - 4) * .62, i * 2.1, 'stand'] : i === 0 ? seats[0] : i <= rowers ? seats[i] : rest[i - rowers - 1] ?? [((i * 5) % 5 - 2) * .3, .05, ((i * 3) % 7 - 3) * .55, i, 'stand'];
            p.place = s;
            // embarque em ordem, dentro da janela em que o bote enche; A e B saem flutuando e são alcançados a nado
            p.tb = roofed ? b.t + 40 + i * 24 : b.t - 270 + 250 * (i + .5) / l.length;
            p.tOut = roofed ? at(15, 1, 10) + R() * 2400 : Math.max(at(15, 0, 8), Math.min(p.tb - 420, at(15, 0, 12) + R() * (cls === 1 ? 1500 : 3000)));
        });
    });
    for (const cls of [1, 2, 3, 'crew']) ABOARD[cls].forEach((n, g) => {
        const lost = n - people.filter((p) => p.cls === cls && p.kind === 'mwc'[g]).length;
        for (let i = 0; i < lost; i++) {
            const p = person('mwc'[g], cls, -1, -1);
            const inside = R() < (cls === 1 ? .12 : cls === 2 ? .2 : cls === 3 ? .4 : .42);
            const late = cls === 3 || cls === 'crew';
            p.tOut = inside ? Infinity : late ? at(15, 0, 35) + (R() ** .55) * 5800 : at(15, 0, 12) + R() * 3300;
        }
    });
    while (people.length < TOTAL) person('m', 'crew', -1, -1);
    people.length = TOTAL;

    // ---- serviços: orquestra, talhas, oficiais, vigias
    const lostCrew = people.filter((p) => p.boat < 0 && p.cls === 'crew' && p.kind === 'm');
    const job = (p, role, o) => { p.role = role; p.look = wardrobe('m', role, R); Object.assign(p, o); };
    const bandAt = nav.close(8.9, 18.4, MID - 96, 6);
    for (let i = 0; i < 8; i++) { const p = lostCrew.pop(); job(p, 'band', { tOut: at(15, 0, 15), band: i, slot: nav.close(nav.X[bandAt] + (i % 4) * .8 - .4, 18.4, nav.Z[bandAt] + (i >> 2) * 1.2 - .5, 5) }); }
    const davits = [];
    BOATS.forEach((b, bi) => { if (b.n !== 'A' && b.n !== 'B') davits.push([b, bi]); });
    for (const side of [1, -1]) for (let g = 0; g < 3; g++) for (let k = 0; k < 7; k++) {
        const p = lostCrew.pop();
        job(p, k === 6 ? 'officer' : 'crew', { tOut: at(15, 0, 6), gang: davits.filter(([b]) => b.side === side).filter((_, i) => i % 3 === g).map(([b, bi]) => ({ t0: b.t - 460, t1: b.t + 330, bi })), hand: k });
    }
    for (let i = 0; i < 4; i++) { const p = lostCrew.pop(); job(p, 'officer', { tOut: -Infinity, watch: i, slot: nav.close([9.8, -9.8, 10.6, -10.6][i], 18.4, MID - (i < 2 ? 62.5 : 66), 7) }); }

    // lugares fixos por pessoa
    const ZONES = { 1: ['fwd', 'fwd', 'mid', 'a'], 2: ['aft', 'aft', 'mid', 'bAft'], 3: ['wellA', 'poop', 'aft', 'wellF'], crew: ['aft', 'mid', 'fwd', 'poop', 'bAft'] };
    const spare = Object.fromEntries(Object.entries(zone).map(([k, l]) => [k, shuffle([...l], R)]));
    const take = (z) => { const l = spare[z]; if (!l.length) spare[z] = shuffle([...zone[z]], R); return spare[z].pop() ?? zone.poop[0]; };
    const hold = Object.fromEntries(['poop', 'wellA', 'bAft'].map((k) => [k, shuffle(zone[k].filter((i) => nav.grab[i] === nav.grab[i]), R)]));
    for (const p of people) {
        if (p.slot < 0) p.slot = take(pick(ZONES[p.cls]));
        // refúgio na ré: quanto mais perto do fim, mais gente na popa
        const back = p.h[1] < .62 ? 'poop' : p.h[1] < .82 ? 'wellA' : 'bAft';
        p.aftSlot = take(back);
        if (rnd(p, 1) < .55) p.railSlot = hold[back].pop() ?? -1;               // alcança a amurada e se agarra
        p.grip = 52 + rnd(p, 11) ** .8 * 34;
        p.leapT = p.boat < 0 && rnd(p, 12) < .1 ? at(15, 2, 5) + rnd(p, 13) * 780 : Infinity;     // pula antes do fim
        p.day = pick(ZONES[p.cls === 'crew' ? 'crew' : p.cls]);
        p.margin = 10 + p.h[2] * 42;
        p.slip = 17 + p.h[3] * 15;
        p.tau = 300 + p.h[0] * 1800;
        p.near = p.boat >= 0 ? pick(around[p.boat]) ?? station[p.boat] : -1;
    }
    const byOut = people.map((p) => p.tOut).filter(isFinite).sort((a, b) => a - b);

    const share = { low: .28, medium: .6 }[tier] ?? 1;
    const pier = createPierCrowd(port, crowd, C, R, share);
    const origin = new THREE.Vector3();
    let tenders = null;

    // ---- remos
    const oarGeo = oarGeometry();
    const oars = new THREE.InstancedMesh(oarGeo, new THREE.MeshStandardMaterial({ color: 0xb58d5a, roughness: .6 }), 150);
    oars.frustumCulled = false; oars.castShadow = tier !== 'low';
    scene.add(oars);

    // ---- estado por quadro
    const m = new THREE.Matrix4(); const m2 = new THREE.Matrix4();
    const v = new THREE.Vector3(); const v2 = new THREE.Vector3(); const v3 = new THREE.Vector3();
    const q = new THREE.Quaternion(); const q2 = new THREE.Quaternion(); const qs = new THREE.Quaternion(); const qUp = new THREE.Quaternion();
    const Y = new THREE.Vector3(0, 1, 0);
    let last = null;
    let clockT = 0;
    let waterS = 0;
    const live = { deck: 0, sea: 0, splash: [], thud: 0 };
    const fore = createSlope(); const aft = createSlope();

    /** s da linha d'água numa altura do convés: tudo à frente dela está submerso. */
    function waterline(mat, y) {
        const e = mat.elements; const d = e[9];
        if (Math.abs(d) < 1e-4) return e[13] + e[5] * y > 0 ? -999 : 999;
        const z = -(e[13] + e[5] * y) / d;
        return d < 0 ? MID - z : -999;
    }
    const worldY = (mat, x, y, z) => { const e = mat.elements; return e[1] * x + e[5] * y + e[9] * z + e[13]; };

    /** Modo e alvo históricos da pessoa em T. */
    function wish(p, T) {
        if (T < at(14, 23, 45)) return day(p, T);
        if (T >= p.tb) return 'boat';
        if (T >= p.tw) return 'sea';
        if (T < p.tOut) return T < T_HIT + 900 && p.watch !== undefined ? 'slot' : 'in';
        if (p.gang) { const g = p.gang.find((o) => T > o.t0 && T < o.t1); if (g) { p.duty = g; return 'gang'; } }
        if (p.boat >= 0 && T > p.tb - 420) return 'near';
        if (T > at(15, 1, 40) && (MID - nav.Z[p.slot]) < waterS + p.margin && p.h[0] > .1) return 'aft';
        if (T > at(15, 2, 4) && p.h[1] < (T - at(15, 2, 4)) / 700) return 'aft';
        return 'slot';
    }

    /** Vida a bordo antes do choque: quantos ao ar livre em cada hora, e o passeio de cada um. */
    function day(p, T) {
        if (p.watch !== undefined || p.band !== undefined) return p.watch !== undefined ? 'slot' : 'in';
        const h = ((T / 3600 + 12) % 24 + 24) % 24;
        const leaving = T < 0 ? ss(T_START, -900, T) : T < 2400 ? 1 : T < 5400 ? .5 : 0;      // antes das 12h o convés vai enchendo
        const calls = (T > at(10, 18, 20) && T < at(10, 20, 20)) || (T > at(11, 11) && T < at(11, 13, 50)) ? .35 : 0;
        const share = Math.max(leaving * .44, calls, .15 * ss(8.4, 10.5, h) * (1 - ss(17.5, 19.2, h)) * (T > at(14, 9) ? .6 : 1), .008);
        if (p.cls === 'crew' && p.h[0] > .35) return 'in';
        if (p.h[1] > share) return 'in';
        p.wave = T > -900 && T < 1500 && p.h[2] < .6;
        return 'day';
    }
    const strollCell = (p, T) => {
        const per = 42 + p.h[2] * 55; const k = Math.floor(T / per + p.h[3] * 9);
        const l = (p.wave || (k + p.id) % 3 === 0) && rail[p.day].length ? rail[p.day] : zone[p.day];
        return l[Math.floor(frac(Math.sin(p.id * 12.9898 + k * 78.233) * 43758.5453) * l.length)];
    };
    const frac = (x) => x - Math.floor(x);

    function target(p, T, mode) {
        if (mode === 'day') return p.wave ? rail[p.day][Math.floor(p.h[3] * rail[p.day].length)] ?? p.slot : strollCell(p, T);
        if (mode === 'near') return p.near;
        if (mode === 'aft') return T > at(15, 2, 11) && p.railSlot >= 0 ? p.railSlot : p.aftSlot;
        if (mode === 'gang') return p.duty.cell?.[p.hand] ?? (p.duty.cell = gangCells(p.duty.bi))[p.hand];
        return p.slot;
    }
    const gangCells = (bi) => { const b = BOATS[bi]; const o = ship.boats.find((k) => k.n === b.n); return [-3.4, -3.9, -4.6, 3.4, 3.9, 4.6, 0].map((dz, i) => nav.close(b.side * (i === 6 ? 9 : 9.9 - (i % 3) * .75), 18.4, o.home.z + dz, 6)); };

    function setClip(p, c, fade = .3) {
        if (p.clip === c) return;
        p.prev = p.clip; p.prevPhase = p.phase; p.mix = fade > 0 ? 1 : 0; p.fade = fade; p.clip = c; p.phase = p.h[1];
    }

    const falls = createFalls({ nav, clips: C, R, live, setClip, people });

    /** Anda um passo pela malha na direção do alvo. Devolve a distância que falta (aprox.). */
    function step(p, goal, speed, dt) {
        if (p.cell < 0) { p.cell = goal; p.x = nav.X[goal]; p.z = nav.Z[goal]; p.y = nav.Y[goal]; return 0; }
        const far = Math.hypot(nav.X[goal] - p.x, nav.Z[goal] - p.z) + Math.abs(nav.Y[goal] - p.y) * 3;
        if (p.climb) {                                                       // no meio de uma escada
            p.climb.t += speed * .7 * dt / p.climb.l; const k = Math.min(1, p.climb.t);
            p.x = lerp(p.climb.a[0], p.climb.b[0], k); p.y = lerp(p.climb.a[1], p.climb.b[1], k); p.z = lerp(p.climb.a[2], p.climb.b[2], k);
            if (k >= 1) { p.cell = p.climb.c; p.climb = null; }
            return far;
        }
        if (far < .25) return 0;
        let tx = nav.X[goal]; let tz = nav.Z[goal];
        const f = toCell(goal);
        const same = nav.A[goal] === nav.A[p.cell] && far < 5;
        if (!same || f[p.cell] > 12) {
            let c = p.cell;
            for (let n = 0; n < 3; n++) {
                let b = f[c]; let bj = -1;
                for (let k = 0; k < 8; k++) { const j = nav.nb[c * 8 + ((k + p.id) & 7)]; if (j >= 0 && f[j] < b) { b = f[j]; bj = j; } }
                const l = nav.link.get(c);
                if (l && n === 0) for (const j of l) if (f[j] < b - 2) { p.climb = { t: 0, l: Math.max(1, Math.hypot(nav.X[j] - p.x, nav.Y[j] - p.y, nav.Z[j] - p.z)), a: [p.x, p.y, p.z], b: [nav.X[j], nav.Y[j], nav.Z[j]], c: j }; p.yaw = Math.atan2(nav.X[j] - p.x, nav.Z[j] - p.z); return far; }
                if (bj < 0) break;
                c = bj;
            }
            tx = nav.X[c]; tz = nav.Z[c]; p.next = c;
            if (c === p.cell) { tx = nav.X[goal]; tz = nav.Z[goal]; }
        }
        let dx = tx - p.x; let dz = tz - p.z; const l = Math.hypot(dx, dz) || 1; const s = Math.min(l, speed * dt);
        dx *= s / l; dz *= s / l;
        const wide = p.h[2] * .5 - .25;                                       // cada um segue uma linha um pouco ao lado
        if (l > 1) { const ox = -dz * wide; dz += dx * wide; dx += ox; }
        const go = (x, z) => { const c = nav.find(x, z, p.y, .8); if (c < 0) return false; p.x = x; p.z = z; p.cell = c; return true; };
        const moved = go(p.x + dx, p.z + dz) || go(p.x + dx, p.z) || go(p.x, p.z + dz);
        if (!moved) { p.stuck = (p.stuck ?? 0) + dt; if (p.stuck > 1.5) { p.stuck = 0; const j = [...nav.nb.subarray(p.cell * 8, p.cell * 8 + 8)].filter((k) => k >= 0); if (j.length) { const k = j[Math.floor(R() * j.length)]; p.x = nav.X[k]; p.z = nav.Z[k]; p.cell = k; } } } else p.stuck = 0;
        p.y += (nav.Y[p.cell] - p.y) * Math.min(1, dt * 9);
        const a = Math.atan2(dx, dz); p.yaw += Math.atan2(Math.sin(a - p.yaw), Math.cos(a - p.yaw)) * Math.min(1, dt * 7);
        return far;
    }

    function drop(p, wx, wy, wz, vx = 0, vz = 0) { p.act = null; p.water = { x: wx, y: wy, z: wz, vx, vz, vy: 0, t: 0 }; p.fly = wy > .4; }

    /** Lugar na água para quem já estava nela quando o tempo saltou. */
    function floatAt(p, T) {
        const a = p.h[0] * TAU; const r = 6 + Math.sqrt(p.h[1]) * 62; const f = Math.min(1, (T - p.tw) / 2400);
        const x = Math.sin(a) * r * (1 + f * .8);
        drop(p, T < T_SINK && Math.abs(x) < 17 ? x + Math.sign(x) * 17 : x, 0, MID - 172 + Math.cos(a) * r * (1.2 + f), 0, 0);
        p.fly = false; p.water.t = Math.max(3, T - p.tw);
    }

    // hora em que cada um entra na água: calculada uma vez, percorrendo a atitude do casco
    {
        for (const p of people) {
            if (p.boat >= 0 && BOATS[p.boat].n !== 'A' && BOATS[p.boat].n !== 'B') continue;
            if (p.tOut === Infinity) { p.tw = Infinity; continue; }
            p.tw = p.boat >= 0 ? at(15, 2, 14, 30) + p.h[1] * 50 : T_SINK + 2 + p.h[2] * 8;
            p.dyn = true;
        }
    }

    /** T, passo visual, tempo do mar (s), câmera. Devolve o censo do momento. */
    function update(T, realDt, st, camera, height, env) {
        const dT = last === null ? Infinity : T - last;
        last = T;
        const rate = realDt > 0 ? Math.abs(dT) / realDt : 0;
        const jump = !isFinite(dT) || dT < -.5 || Math.abs(dT) > Math.max(12, realDt * 700);
        const dt = jump || dT === 0 ? 0 : realDt * (rate <= 5.5 ? Math.max(rate, .0) : 2.2);
        const move = dt > 0 ? 1 : 0;
        clockT += dt || 0;
        const broken = T >= T_BREAK;
        const sunk = T > T_SINK + 3;
        const whole = ship.group.matrixWorld;
        const sternM = broken && ship.stern ? ship.stern.matrixWorld : whole;
        const bowM = broken && ship.bow ? ship.bow.matrixWorld : whole;
        waterS = waterline(broken ? sternM : whole, 18.4);
        readSlope(aft, sternM, broken); readSlope(fore, bowM, false);
        falls.frame();
        crowd.begin(camera, height);
        live.deck = 0; live.sea = 0; live.splash.length = 0; live.thud = 0;
        const night = env.night;
        const lampOn = env.power * night;
        const belts = T > at(15, 0, 20);
        const cold = T > at(14, 19) && T < at(15, 9);

        for (const p of people) {
            let mode = wish(p, T);
            if (mode === 'in' || (mode !== 'boat' && sunk && p.tw === Infinity)) { p.mode = 'in'; p.cell = -1; p.climb = null; continue; }
            if (p.boat >= 0 && mode === 'boat') { seat(p, T, st, move, dt, lampOn, jump); continue; }
            if (jump) { p.water = null; p.fly = false; p.act = null; p.up = 1; p.held = false; p.cell = -1; p.climb = null; }
            // ---- na água
            if (mode === 'sea' || p.water) {
                if (T > at(15, 3, 20)) { p.mode = 'sea'; continue; }
                if (!p.water) { if (jump || p.cell < 0) floatAt(p, T); else { v.set(p.x, p.y, p.z).applyMatrix4(MID - p.z < 141 ? bowM : sternM); drop(p, v.x, Math.max(0, v.y), v.z); } }
                if (p.fly && falls.fly(p, dt, p.water.z > MID - 141 ? fore : aft)) p.mode = mode; else { swimmer(p, T, dt, st); continue; }
            }
            // ---- a bordo
            const entering = p.cell < 0;
            const goal = target(p, T, mode);
            if (goal === undefined || goal < 0) continue;
            if (entering) { p.cell = goal; p.x = nav.X[goal] + (p.h[0] - .5) * .4; p.z = nav.Z[goal] + (p.h[1] - .5) * .4; p.y = nav.Y[goal]; p.arrived = true; if (mode !== 'day') p.yaw = p.h[2] * TAU; }
            if (entering && jump && T > T_HIT && falls.settle(p, MID - p.z < 141 ? fore : aft, goal === p.railSlot) === 2) { p.cell = -1; floatAt(p, T); swimmer(p, T, dt, st); continue; }
            const s = MID - p.z;
            const sec = broken && s < 141 ? bowM : sternM;
            const wy = worldY(sec, p.x, p.y, p.z);
            if (T > T_HIT && wy < .25) { v.set(p.x, p.y, p.z).applyMatrix4(sec); drop(p, v.x + (p.h[0] - .5) * 3, 0, v.z - 1 - p.h[1] * 3); swimmer(p, T, dt, st); continue; }
            const hurry = T > at(15, 1, 30) && T < T_SINK ? ss(at(15, 1, 30), at(15, 2, 12), T) : 0;
            const run = mode === 'aft' && (T > at(15, 2, 8) || waterS > s - 14);
            const pace = mode === 'day' ? 1.05 + p.h[0] * .35 : run ? 2.4 + p.h[0] * 1.1 : 1.25 + p.h[0] * .4 + hurry * .5;
            const sl = broken && s < 141 ? fore : aft;
            const deg = T > T_HIT ? sl.deg : 0;
            const state = T > T_HIT ? falls.act(p, T, dt, sl, wy) : 0;
            if (state === 2) { swimmer(p, T, dt, st); continue; }
            if (state === 0) {
                // subindo: devagar, curvado e, no fim, de quatro
                const up = -(Math.sin(p.yaw) * sl.x + Math.cos(p.yaw) * sl.z) / Math.max(.01, sl.sin);
                const steep = deg > 7 && up > .3;
                const crawl = steep && deg > 17 + rnd(p, 14) * 8;
                const want = crawl ? .5 : steep ? Math.min(pace, 1.75) * (1 - deg / 60) : pace * (1 - Math.min(.6, deg / 45));
                const ahead = mode === 'day' || deg > 14 ? 1 : falls.near(p.next ?? -1, p.id) ? .6 : 1;
                const x0 = p.x; const z0 = p.z; const y0 = p.y;
                let left = 1;
                if (p.arrived && mode === p.mode && goal === p.goal) left = 0; else if (dt > 0) {
                    const far = Math.hypot(nav.X[goal] - p.x, nav.Z[goal] - p.z) + Math.abs(nav.Y[goal] - p.y) * 3;
                    const aim = Math.min(want * ahead, .4 + far * 1.3);
                    p.v += clamp(aim - p.v, -3.5 * dt, 1.9 * dt);
                    left = step(p, goal, p.v, dt);
                } else if (entering) left = 0;
                p.arrived = left < .35 && !p.climb;
                if (goal !== p.goal) { p.goal = goal; p.arrived = p.arrived && entering; }
                if (p.arrived) p.v = 0;
                p.held = p.arrived && T > at(15, 1, 50) && nav.grab[p.cell] === nav.grab[p.cell] && (goal === p.railSlot || rnd(p, 15) < .5);
                // o ciclo do passo segue o chão percorrido, para o pé não patinar
                const gone = Math.hypot(p.x - x0, p.y - y0, p.z - z0);
                if (dt > 0) p.gait = p.gait + (gone / dt - p.gait) * Math.min(1, dt * 8) || 0;
                if (!p.arrived) { setClip(p, crawl ? C.crawl : steep ? C.climb : run || pace > 2 ? C.run : mode === 'day' && p.h[3] < .3 && p.kind === 'm' ? C.stroll : C.walk, .3); if (crawl) p.up = Math.max(0, p.up - dt * 6); } else stand(p, T, mode, hurry, deg, cold);
                const walking = p.clip.speed;
                p.phase = (p.phase + (walking ? p.gait * dt / (walking * lib.rigs[p.look.rig].hip * p.look.scale) / p.clip.sec : dt * (1 + hurry * .35) / p.clip.sec)) % 1;
            }
            falls.mark(p);
            p.mode = mode;
            if (p.mix > 0) p.mix = Math.max(0, p.mix - dt / (p.fade || .3));
            live.deck++;
            // de pé, o corpo busca a vertical do mundo; caído, acompanha o convés
            const hung = p.act === 'hang' || p.act === 'slip';
            v.set(p.x, p.y + (hung ? .25 + rnd(p, 16) * .8 : 0), p.z).applyMatrix4(sec);
            qs.setFromRotationMatrix(sec);
            q2.setFromAxisAngle(Y, p.yaw).premultiply(qs);
            const e = sec.elements;
            qUp.setFromAxisAngle(Y, hung ? Math.atan2(-e[4], -e[6]) + (rnd(p, 17) - .5) * .9 : falls.worldYaw(p.yaw, sl));
            q.copy(q2).slerp(qUp, p.up * (hung ? 1 : .92));
            p.look.mask = belts && p.role !== 'band' && p.h[3] < ss(at(15, 0, 15), at(15, 1, 0), T) * .93 ? p.look.bare | BELT : p.look.bare;
            aside(v, camera.position, env.near ? 1 : 1.7);
            crowd.add(p.look, v.x, v.y, v.z, q.x, q.y, q.z, q.w, p, (s > 60 && s < 210 ? .62 : .34) * lampOn);
        }
        if (env.quay?.visible) pier(T, clockT, env.quay.position);
        if (tenders && T > at(10, 17, 40) && T < at(10, 20, 5)) tenders.cherbourg(T, clockT, origin);
        if (tenders && T > at(11, 10, 30) && T < at(11, 13, 26)) tenders.queenstown(T, clockT, origin);
        const o = rowOars(T, st);
        oars.count = o;
        oars.instanceMatrix.needsUpdate = true;
        crowd.end();
        return live;
    }

    function stand(p, T, mode, hurry, deg, cold) {
        const f = frac(p.h[0] * 7 + Math.floor(clockT / (9 + p.h[1] * 9) + p.h[2] * 5) * .37);
        const e = nav.edge[p.cell];
        if (p.band !== undefined && T > at(15, 0, 15) && T < at(15, 2, 13)) { setClip(p, C.violin); face(p, 0, 1.6 + (p.band % 3) * .3); return; }
        if (mode === 'gang') { if (p.hand === 6) { setClip(p, f < .5 ? C.wave : C.talk); face(p, BOATS[p.duty.bi].side * Math.PI / 2); } else { setClip(p, C.haul); face(p, BOATS[p.duty.bi].side * Math.PI / 2); } return; }
        if (deg > 9 && p.held) { setClip(p, C.cling, .4); face(p, nav.grab[p.cell]); return; }
        if (deg > 6 && T > T_HIT && rnd(p, 18) < (deg - 6) / 11) { setClip(p, f < .3 ? C.panic : C.stagger, .4); return; }
        if (mode === 'day') {
            if (p.wave) { setClip(p, f < .62 ? C.wave : C.lookout); face(p, Math.sign(p.x) * Math.PI / 2); return; }
            if (e) { setClip(p, C.lookout); face(p, e * Math.PI / 2); } else setClip(p, f < .4 ? C.talk : C.idle);
            return;
        }
        if (mode === 'near' || (mode === 'slot' && p.boat >= 0)) { if (mode === 'near') face(p, Math.sign(p.x) * Math.PI / 2); setClip(p, f < hurry * .5 ? C.panic : f < .55 ? C.idle : f < .75 ? C.talk : C.huddle); return; }
        setClip(p, f < hurry * .72 ? C.panic : e && f > .7 ? C.lookout : f < .5 ? C.talk : cold && f > .82 ? C.huddle : C.idle);
        if (e && f > .7) face(p, e * Math.PI / 2);
    }
    const face = (p, a, jitter = 0) => { a += jitter ? (p.h[2] - .5) * jitter : (p.h[2] - .5) * .5; p.yaw += Math.atan2(Math.sin(a - p.yaw), Math.cos(a - p.yaw)) * .12; };

    function swimmer(p, T, dt, st) {
        const w = p.water; p.mode = 'sea'; p.cell = -1; p.climb = null;
        live.sea++;
        const hgt = p.h[2] * .05;
        if (p.fly) {
            if (w.y < .1) { p.fly = false; w.y = 0; w.t = 0; w.dive = clamp(-w.vy / 16); if (w.yaw !== undefined) p.yaw = w.yaw; if (live.splash.length < 12) live.splash.push([w.x, w.z, Math.min(1, .25 - w.vy / 16)]); }
            else if (p.clip !== C.leap && p.clip !== C.fall) setClip(p, C.fall, .15);
        } else {
            w.t += dt ? Math.max(dt, 0) : 0;
            const e = Math.max(w.t, T - Math.max(p.tw, T_SINK));
            const still = e > p.tau;
            const sw = !still && p.h[3] < .4 && e < p.tau * .5;
            setClip(p, still ? C.drift : sw ? C.swim : C.tread, 1.2);
            const a = p.h[0] * TAU + Math.sin(st * .05 + p.h[1] * 9) * .6; const k = (sw ? .42 : .03) * dt;
            w.x += Math.sin(a) * k; w.z += Math.cos(a) * k;
            if (sw) p.yaw = a;
        }
        p.phase = (p.phase + dt * (1 - .35 * clamp((T - p.tw) / 900)) / p.clip.sec) % 1;
        if (p.mix > 0) p.mix = Math.max(0, p.mix - dt / (p.fade || .3));
        q.setFromAxisAngle(Y, p.yaw);
        if (p.fly) falls.pose(p, q, v3); else v3.set(0, w.dive && w.t < 2.2 ? -2.6 * w.dive * Math.sin(Math.PI * w.t / 2.2) : 0, 0);        // afunda e volta à tona
        p.look.mask = p.h[3] < .93 ? p.look.bare & ~(p.kind === 'm' ? 0x3c : 0x118) | BELT : p.look.bare;
        crowd.add(p.look, w.x + v3.x, w.y + v3.y + (p.fly ? 0 : hgt + Math.sin(st * .9 + p.h[0] * 20) * .05), w.z + v3.z, q.x, q.y, q.z, q.w, p, 0);
    }

    /** Quem está perto da câmera abre caminho: d = 0 vira `gap` metros e, a partir de 1,7 × gap, ninguém se mexe. */
    function aside(at, eye, gap) {
        const dx = at.x - eye.x;
        const dz = at.z - eye.z;
        const d = Math.hypot(dx, dz);
        if (d > 1.7 * gap || Math.abs(at.y - eye.y) > 2.6) return;
        const k = (gap + d * .41) / Math.max(d, .02);
        at.x = eye.x + dx * k;
        at.z = eye.z + dz * k;
    }

    function seat(p, T, st, move, dt, lampOn, jump) {
        const b = ship.boats.find((o) => o.n === BOATS[p.boat].n) ?? null;
        if (!b || !b.g.visible) { p.mode = 'boat'; return; }
        if (p.mode !== 'boat' || jump) { p.climb = null; p.water = null; p.board = p.mode === 'boat' || jump || p.cell < 0 ? null : { t: 0, x: p.x, y: p.y, z: p.z }; p.mode = 'boat'; }
        const [x, y, z, yaw, role] = p.place;
        const rowing = role === 'row' && b.afloat && b.rowing > 0;
        const flip = b.n === 'B';
        if (rowing) { p.clip = C.row; p.mix = 0; p.phase = frac(st / C.row.sec * (.8 + .25 * b.rowing) + p.boat * .37); } else {
            setClip(p, role === 'steer' ? C.steer : role === 'stand' ? (p.h[0] < .5 ? C.huddle : C.idle) : p.h[0] < .72 ? C.sitcold : C.sit, .4);
            p.phase = (p.phase + dt / p.clip.sec) % 1;
            if (p.mix > 0) p.mix = Math.max(0, p.mix - dt / .4);
        }
        v.set(x, flip ? -y - .1 : y, z).applyMatrix4(b.g.matrixWorld);
        if (flip) { v2.set(x, 0, z).applyMatrix4(b.g.matrixWorld); v.set(v2.x, b.g.position.y + y, v2.z); }
        q.setFromAxisAngle(Y, yaw + (role === 'row' || role === 'steer' ? 0 : (p.h[1] - .5) * .5));
        if (!flip) q.premultiply(qs.setFromRotationMatrix(m.extractRotation(b.g.matrixWorld))); else q.premultiply(q2.setFromAxisAngle(Y, b.g.rotation.y));
        if (p.board) {                                                        // passo da amurada para o bote
            p.board.t += dt / 1.3; const k = Math.min(1, p.board.t);
            v2.set(p.board.x, p.board.y, p.board.z).applyMatrix4(ship.group.matrixWorld);
            v.lerpVectors(v2, v, ss(0, 1, k)); v.y += Math.sin(k * Math.PI) * .45;
            if (k < .9) setClip(p, C.walk, .2);
            if (k >= 1 || dt === 0) p.board = null;
        }
        const deck = ship.group.matrixWorld.elements[13] + 18;
        const lamp = (b.afloat ? .16 * Math.exp(-Math.abs(Math.abs(v.x) - 16) / 26) : lerp(.2, .5, clamp(v.y / deck))) * lampOn * (T < T_LIGHTS ? 1 : 0);
        p.look.mask = p.h[3] < .95 || p.cls === 'crew' ? p.look.bare | BELT : p.look.bare;
        crowd.add(p.look, v.x, v.y, v.z, q.x, q.y, q.z, q.w, p, lamp);
    }

    /** Remada: a mesma curva do clipe "row" (people_anim.py). a = avanço do punho, h = altura. */
    const ease = (a, b, x) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };
    const HK = [[0, .02], [.06, .09], [.22, .1], [.4, .08], [.48, -.02], [.7, -.05], [.92, -.05], [1, .02]];
    const oarH = (t) => { let i = 1; while (HK[i][0] < t) i++; const [a, x] = HK[i - 1]; const [b, y] = HK[i]; return x + (y - x) * ease(a, b, t); };
    const blades = [];
    function rowOars(T, st) {
        let n = 0; blades.length = 0;
        for (const p of people) {
            if (p.mode !== 'boat' || p.place[4] !== 'row') continue;
            const b = ship.boats.find((o) => o.n === BOATS[p.boat].n);
            if (!b.afloat || !b.g.visible || n >= 150) continue;
            const [x, y, z, , , side] = p.place;
            const t = b.rowing > 0 ? frac(st / C.row.sec * (.8 + .25 * b.rowing) + p.boat * .37) : .7;
            const a = 1 - ease(.02, .42, t) + ease(.5, .98, t);
            v.set(x, y + lib.seat + .48 + oarH(t), z - .16 - .46 * a);
            v2.set(side * (b.cut ? 1.06 : b.col ? 1.2 : 1.36), b.col ? .82 : b.cut ? 1.12 : 1.28, z - .3);
            v3.copy(v2).sub(v).normalize();
            // o eixo do remo é +x do modelo, punho na origem
            m.makeBasis(v3, v.clone().crossVectors(new THREE.Vector3(0, 0, 1), v3).normalize(), new THREE.Vector3().crossVectors(v3, v.clone().crossVectors(new THREE.Vector3(0, 0, 1), v3).normalize()));
            v.set(x, y + lib.seat + .48 + oarH(t), z - .16 - .46 * a);
            m.setPosition(v);
            m2.multiplyMatrices(b.g.matrixWorld, m);
            oars.setMatrixAt(n++, m2);
            // a pá marca a água uma vez ao entrar e outra ao sair
            const wet = b.rowing > 0 && t > .04 && t < .46;
            if (wet !== p.wet) {
                if (p.wet !== undefined && b.rowing > 0) { v.set(3.9, 0, 0).applyMatrix4(m2); blades.push([v.x, v.z, wet ? .8 : .4]); }
                p.wet = wet;
            }
        }
        return n;
    }

    /** Censo pela história (não pelo que está desenhado): a bordo, nos botes, na água, botes lançados. */
    function census(T) {
        let boats = 0; let sea = 0; let down = 0;
        for (const b of BOATS) if (T >= b.t) down++;
        for (const p of people) if (T >= p.tb) boats++;
        if (T > T_SINK) sea = Math.max(0, Math.round((TOTAL - boats) * .72 * (1 - ss(T_SINK + 300, T_SINK + 2400, T))));
        else if (T > at(15, 2, 14)) sea = Math.round(LOST * .3 * ss(at(15, 2, 14), T_SINK, T));
        const aboard = T >= T_SINK ? 0 : TOTAL - boats - sea;
        return { aboard, boats, sea, down, lost: TOTAL - aboard - boats - sea };
    }

    /** Quem está nos barcos auxiliares das duas escalas; pontos em calls-points.json. */
    function visit(points) {
        tenders = {};
        for (const k in points) tenders[k] = createPierCrowd({ zones: points[k], gangways: [] }, crowd, C, R, share);
    }

    return { update, visit, census, crowd, people, blades, live, nav, oars, lib, byOut, dispose() { crowd.dispose(); oarGeo.dispose(); } };
}

function shuffle(l, R) { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; }

/** Remo de freixo de 4,3 m: punho em x = 0, pá no fim. */
function oarGeometry() {
    const loom = new THREE.CylinderGeometry(.024, .034, 3.5, 7).rotateZ(-Math.PI / 2).translate(1.65, 0, 0);
    const blade = new THREE.BoxGeometry(.95, .02, .15, 3, 1, 1).translate(3.8, 0, 0);
    const g = new THREE.BufferGeometry();
    const P = []; const N = []; const I = []; let o = 0;
    for (const s of [loom, blade]) { P.push(...s.attributes.position.array); N.push(...s.attributes.normal.array); I.push(...[...s.index.array].map((i) => i + o)); o += s.attributes.position.count; }
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I);
    return g;
}
