/**
 * nav — malha de caminhada dos conveses abertos (tools/nav.mjs) e o que há para se segurar em cada beirada (tools/holds.mjs).
 * Células de 0,5 m no referencial do navio: x a bombordo, y a partir da linha d'água, z = MID − s.
 */
import { BASE } from './assets.js?v=8';
import { MID } from './ship.js?v=8';

/** Tipo do apoio: baixo (braçola, cabeço), guarda na altura da cintura, parede. */
export const LOW = 1;
export const RAIL = 2;
export const WALL = 3;

export async function loadNav() {
    const [buf, hold] = await Promise.all(['nav.bin', 'hold.bin'].map((f) => fetch(BASE + f).then((r) => (r.ok ? r.arrayBuffer() : null), () => null)));
    const n = new DataView(buf).getUint32(0, true);
    const h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
    return { h, d: new DataView(buf, 4 + n), hold: hold && new Uint8Array(hold) };
}

/** Malha de caminhada: vizinhos, campos de distância por alvo e escadas entre áreas. */
export function createNav({ h, d, hold }) {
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
    // escadas e uma passagem de 1912 entre os conveses abertos, simplificadas; sem todas elas não há caminho do convés dos botes à popa: [x, y, s] de baixo e de cima, dos dois bordos
    const link = new Map();
    const stairs = [[[10.6, 10.3, 52], [10.6, 15.6, 60]], [[12, 15.5, 62.3], [12, 15.5, 63.3]], [[11.2, 15.6, 63.6], [10.4, 18.4, 61]], [[6, 10.4, 41], [6, 13.6, 38]], [[9.6, 15.5, 207], [9.6, 18.4, 203.6]], [[10.4, 12.8, 212], [9, 15.5, 208]], [[9.5, 10.4, 221.4], [9.5, 12.9, 218]], [[7, 10.5, 235.6], [7, 13.4, 239]]];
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
    // borda do casco: dali para fora só há mar. Junto aos botes a malha acaba 3 m antes da beira, e ali ninguém cai nem pula
    const span = new Float32Array(1100); const zi = (i) => Math.floor((Z[i] - h.z0) / h.cell) + 4;
    for (let i = 0; i < N; i++) if (Y[i] < 19) for (let k = -3; k <= 3; k++) span[zi(i) + k] = Math.max(span[zi(i) + k], Math.abs(X[i]) - Math.abs(k) * .12);
    const lip = new Int8Array(N); for (let i = 0; i < N; i++) if (edge[i] && Math.abs(X[i]) > span[zi(i)] - .8) lip[i] = edge[i];
    const crest = new Float32Array(1100); for (let i = 0; i < N; i++) if (Y[i] < 19 && Math.abs(X[i]) > span[zi(i)] - 1.6) for (let k = -1; k <= 1; k++) crest[zi(i) + k] = Math.max(crest[zi(i) + k], Y[i]);
    const sole = new Float32Array(1100).fill(99); for (let i = 0; i < N; i++) sole[zi(i)] = Math.min(sole[zi(i)], Y[i]);
    /** Convés mais baixo aberto ao tempo em z: abaixo dele é interior do navio (−99 = sem convés). */
    const base = (z) => { const k = Math.floor((z - h.z0) / h.cell) + 4; return k >= 0 && k < 1100 && sole[k] < 99 ? sole[k] : -99; };
    /** Meia largura do casco em z (até o lado de fora da guarda) e altura do convés mais alto que chega até ali. */
    const beam = (z) => { const k = Math.floor((z - h.z0) / h.cell) + 4; return k >= 0 && k < 1100 && span[k] > 0 ? span[k] + .55 : 0; };
    const top = (z) => { const k = Math.floor((z - h.z0) / h.cell) + 4; return k >= 0 && k < 1100 ? crest[k] : 0; };
    // onde dá para se agarrar: amurada, braçola, ventilador, guincho. way = rumo da beirada; grab = rumo do apoio (NaN = nada por perto),
    // com tipo e distância medidos em tools/holds.mjs. Parede do lado de ré não serve: com a popa subindo, ela pende sobre a pessoa.
    const way = new Float32Array(N).fill(NaN); const grab = new Float32Array(N).fill(NaN); const type = new Uint8Array(N); const gap = new Float32Array(N);
    for (let i = 0; i < N; i++) {
        let x = 0; let z = 0;
        for (let k = 0; k < 4; k++) if (nb[i * 8 + k] < 0) { x += D8[k][0]; z += D8[k][1]; }
        if (!x && !z) continue;
        way[i] = Math.atan2(x, z); type[i] = hold ? hold[i] >> 6 : LOW; gap[i] = hold ? (hold[i] & 63) / 50 : .43;
        if (type[i] && !(type[i] === WALL && z < 0 && !x)) grab[i] = way[i];
    }
    return { N, X, Y, Z, A, nb, way, grab, type, gap, link, field, cells, close, find, floor, below, roof, edge, lip, beam, top, base };
}
