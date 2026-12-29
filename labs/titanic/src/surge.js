/**
 * surge — a água que o casco empurra, engole e solta, da ponte submersa até o mar se fechar sobre a popa.
 *
 * Onda: teoria linear de águas profundas (Cauchy–Poisson), ω² = g·k. Um volume V que passa a ocupar água à profundidade d responde na superfície com
 *   η(r, t) = V/2π · ∫ k · e^(−k²a²/4 − k·d) · cos(ω·t) · J₀(k·r) dk
 * O casco vira células de volume (meia-boca, quilha e altura medidas no modelo) somadas em fontes fixas a cada 11 m. Cada fonte guarda, por k,
 *   A(k, T) = ∫ e^(iωτ − γ(T − τ)) dB(k, τ),   B(k, τ) = Σ σ·dV·e^(−k·d)       (σ = fração da célula sob a água)
 * e o perfil radial de agora é η(r) = 1/2π · ∫ k · Re[e^(−iωT) A] · J₀(kr) dk. Nada depende do quadro anterior: pausar, voltar e saltar dão a mesma imagem.
 * Casco no caminho: a água espremida por um fundo chato sobe junto da linha de contato (Wagner), não debaixo dele. Cada fonte age metade em cada bordo, a b + 3 m do eixo.
 * Batida: a popa que cai de volta tem a sua própria onda, com o costado agindo como parede (`createSlam`).
 * Alagamento: a água que entra pela fratura e pelos conveses é um ralo que persegue o volume deslocado com atraso τ (popa 34 s, proa 5 s).
 *
 * Contorno: a linha d'água de cada secção é tabelada em T (posição, normal, velocidade do aço e do próprio contorno). Dela nascem a espuma,
 * as lâminas e as gotas, em voo balístico p = c + v·a − ½·g·a².
 */
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { at, T_BREAK, T_SINK } from './history.js?v=8';
import { MID, FUNNELS, funnelPose, hullPose, createHullPose } from './ship.js?v=8';

const G = 9.81;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ss = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- casco
/** Meia-boca em decímetros, medida em ship.glb: uma linha a cada 10 m da proa, colunas em y = −9, −4,5, 0, 4,5, 9 e 13,5 m. */
const BEAM = [
    0, 3, 4, 6, 8, 12, 9, 24, 30, 35, 44, 54, 20, 44, 52, 62, 74, 86, 32, 61, 74, 84, 97, 110, 47, 78, 91, 103, 116, 123, 64, 94, 107, 119, 128, 133, 83, 108, 120, 129, 137, 140,
    102, 121, 130, 136, 140, 141, 118, 130, 137, 140, 141, 141, 131, 138, 140, 141, 142, 141, ...Array(8).fill([138, 141, 141, 141, 141, 141]).flat(), 137, 138, 140, 141, 141, 141,
    126, 132, 136, 141, 141, 141, 109, 121, 128, 138, 141, 141, 88, 108, 116, 131, 141, 141, 67, 92, 101, 117, 140, 140, 48, 74, 82, 98, 134, 137, 31, 50, 61, 75, 124, 129, 17, 25, 34, 45, 107, 114, 4, 3, 6, 8, 76, 87, 0, 0, 0, 0, 6, 30];
const ROWS = BEAM.length / 6;
export const KEEL = -10.4;
export const top = (s) => (s < 43 ? 14 : s < 56 ? 10.5 : s < 208 ? 18.4 : s < 220 ? 15 : s < 236 ? 10.5 : 14);
export function beam(s, y) {
    const a = clamp(s / 10, 0, ROWS - 1.001);
    const b = clamp((y + 9) / 4.5, 0, 4.999);
    const i = Math.floor(a) * 6 + Math.floor(b);
    const u = a % 1;
    const v = b % 1;
    return ((BEAM[i] * (1 - v) + BEAM[i + 1] * v) * (1 - u) + (BEAM[i + 6] * (1 - v) + BEAM[i + 7] * v) * u) / 10;
}

// ---------------------------------------------------------------- fontes
export const T0 = at(15, 2, 13);
export const T1 = T_BREAK + 130;                                              // última fonte; daí em diante a onda só se afasta
export const GONE = T_SINK + 300;
const STEP = 11;
const BOW = 104;                                                              // z da primeira fonte
const ROW = 23;
const SRC = [...Array.from({ length: ROW }, (_, i) => [0, BOW - i * STEP]), ...Array.from({ length: 9 }, (_, i) => [-24, BOW - (i + 8) * STEP])];
const M = SRC.length;
const A2 = 7.5 * 7.5 / 4;
const DAMP = .013;                                                           // 1/s: arrebentação e turbulência que a teoria linear ignora
const TUBE = 24;                                                              // m de tubo das chaminés 1 e 2
const tubeM = new THREE.Matrix4();
const tubeP = createHullPose();
/** Prepara o tubo i em T; depois, `tube(i, q, out)` dá o eixo a q metros da base, no mundo, pela mesma pose que o navio desenha. */
const tubeSet = (T, i) => { funnelPose(T, i, tubeM); tubeM.premultiply(hullPose(T, tubeP).whole); };
const tube = (i, q, out) => out.set(0, 19.4 + q, FUNNELS[i].z - q * .12).applyMatrix4(tubeM);

/** Células do casco, 8 m × 7,2 m: [s, y, volume, secção]. O fator 0,95 desconta o arredondado do fundo. */
const CELLS = [];
for (let s = 4; s < 268; s += 8) for (let i = 0; i < 4; i++) {
    const h = (top(s) - KEEL) / 4;
    const y = KEEL + h * (i + .5);
    CELLS.push([s, y, beam(s, y) * 2 * 8 * h * .95, s < 141 ? 0 : 1, h]);
}

export function createField({ nk = 64, nr = 180, dr = 2.6 } = {}) {
    // nós igualmente espaçados em ω: a soma só se repete depois de 2π/Δω ≈ 170 s, quando o amortecimento já deixou a fonte em 1/9
    const dw = 2.3 / nk;
    const W = Float64Array.from({ length: nk }, (_, i) => (i + .5) * dw);
    const K = W.map((w) => w * w / G);
    // J₀ e J₁ pela integral de Bessel; as colunas já levam k·dk/2π, com dk = 2ω·dω/g, e a fonte gaussiana
    const J0 = new Float32Array(nr * nk);
    const J1 = new Float32Array(nr * nk);
    for (let i = 0; i < nr; i++) for (let j = 0; j < nk; j++) {
        const x = K[j] * i * dr;
        const n = 24 + Math.ceil(x * .6);
        let a = 0;
        let b = 0;
        for (let q = 0; q < n; q++) { const t = (q + .5) / n * Math.PI; a += Math.cos(x * Math.sin(t)); b += Math.cos(t - x * Math.sin(t)); }
        const w = K[j] * 2 * W[j] * dw / G / 6.2831853 * Math.exp(-K[j] * K[j] * A2) / n;
        J0[i * nk + j] = a * w;
        J1[i * nk + j] = b * w;
    }
    // e^(−k·d) a cada meio metro de profundidade
    const ND = 240;
    const E = new Float32Array(ND * nk);
    for (let d = 0; d < ND; d++) for (let j = 0; j < nk; j++) E[d * nk + j] = Math.exp(-K[j] * d * .5);

    // passo de 2 s com o casco inteiro, meio segundo nas quedas e depois da quebra
    const time = [];
    for (let T = T0; T < T1 + .1;) { time.push(T); T += T >= T_BREAK - 4 || FUNNELS.some((f) => T > f.hit - 1 && T < f.hit + 18) ? .5 : 2; }
    const N = time.length;

    const size = M * nk;
    const B = [new Float32Array(size), new Float32Array(size)];
    const Ar = new Float32Array(size);
    const Ai = new Float32Array(size);
    const pose = createHullPose();
    const m = [pose.bow, pose.stern];
    const va = new THREE.Vector3();
    const add = (b, i, e, c) => { if (c) for (let j = 0, o = i * nk; j < nk; j++) b[o + j] += c * E[e + j]; };
    /** Soma em `b` o volume `vol` visto da superfície a partir de (x, −d, z). */
    function splat(b, x, z, d, vol) {
        const e = Math.min(ND - 1, Math.max(0, Math.round(d * 2))) * nk;
        const f = clamp((BOW - z) / STEP, 0, ROW - 1.001);
        const i = Math.floor(f);
        const v = f - i;
        const side = i >= 8 && i < 16 ? clamp(-x / 24) : 0;
        add(b, i, e, vol * (1 - v) * (1 - side));
        add(b, i + 1, e, vol * v * (1 - side));
        if (side) { add(b, i + ROW - 8, e, vol * (1 - v) * side); add(b, i + ROW - 7, e, vol * v * side); }
    }
    const wet = [0, 0];
    const wide = new Float32Array(M);                                          // meia-boca na linha d'água junto de cada fonte
    /** Volume que o casco ocupa sob a água em T, já dividido entre as fontes. */
    function occupy(T, b) {
        b.fill(0);
        wide.fill(0);
        wet[0] = wet[1] = 0;
        hullPose(T, pose);
        for (let c = 0; c < CELLS.length; c++) {
            const [s, y, vol, j, h] = CELLS[c];
            const e = m[j].elements;
            const z = MID - s;
            const wy = e[5] * y + e[9] * z + e[13];
            const k = clamp(.5 - wy / h) * vol;
            const x = e[4] * y + e[8] * z + e[12];
            const wz = e[6] * y + e[10] * z + e[14];
            if (Math.abs(wy) < h) { const f = clamp((BOW - wz) / STEP, 0, ROW - 1.001); const i = Math.floor(f); const a = vol / h / (2 * STEP) * (1 - Math.abs(wy) / h); wide[i] += a * (1 - f + i); wide[i + 1] += a * (f - i); }
            if (!k) continue;
            wet[j] += k;
            splat(b, x, wz, Math.max(h * .25, -wy), k);
        }
        // chaminés caídas: 600 m³ em oito fatias, cada uma no lugar em que está; o tubo é aberto e se enche em poucos segundos
        FUNNELS.forEach((f, i) => {
            const a = T - f.hit;
            if (a < 0 || a > 17) return;
            tubeSet(T, i);
            for (let n = 0; n < 8; n++) { tube(i, (n + .5) * TUBE / 8, va); splat(b, va.x, va.z, Math.max(1.5, -va.y), 75 * clamp(.5 - va.y / 5.7) * (1 - ss(9, 17, a))); }
        });
    }
    // alagamento: volume acumulado que entrou em cada secção
    const flood = [new Float32Array(N), new Float32Array(N)];
    const env = [new Float32Array(N), new Float32Array(N)];
    for (let n = 0; n < N; n++) {
        occupy(time[n], B[0]);
        for (const j of [0, 1]) {
            env[j][n] = wet[j];
            if (!n) { flood[j][0] = wet[j]; continue; }
            const tau = time[n] < T_BREAK ? 24 : j ? 34 : 5;
            flood[j][n] = flood[j][n - 1] + (wet[j] - flood[j][n - 1]) * (1 - Math.exp(-(time[n] - time[n - 1]) / tau));
        }
    }
    /** Água que entra pela fratura da secção j, na pose do último `occupy`. */
    function drain(b, j, vol) {
        va.set(0, j ? -4 : -2, MID - (j ? 145 : 137)).applyMatrix4(m[j]);
        splat(b, va.x, va.z, clamp(-va.y, 1, 12), vol);
    }
    /** Avança A de a até b, com B linear no trecho: a integral de e^(iωτ) sai exata. */
    function leap(a, b, from, to, f0, f1) {
        if (f0) drain(to, 0, -f0);
        if (f1) drain(to, 1, -f1);
        const h = (b - a) / 2;
        const mid = (a + b) / 2 - T0;
        const old = Math.exp(-DAMP * (b - a));
        for (let j = 0; j < nk; j++) {
            const x = W[j] * h;
            const f = x < 1e-3 ? 1 : Math.sin(x) / x;
            const c = Math.cos(W[j] * mid) * f;
            const s = Math.sin(W[j] * mid) * f;
            for (let i = j; i < size; i += nk) { const d = to[i] - from[i]; Ar[i] = Ar[i] * old + d * c; Ai[i] = Ai[i] * old + d * s; }
        }
        if (f0) drain(to, 0, f0);
        if (f1) drain(to, 1, f1);
    }
    let n = -1;
    let cur = 0;
    const SAVE = 40;
    const saved = [];
    /** Leva A até o passo k; para trás, parte do último ponto guardado. */
    function seek(k) {
        if (n < 0 || k < n) {
            const c = Math.min(Math.floor(k / SAVE), saved.length - 1);
            if (c < 0) { Ar.fill(0); Ai.fill(0); n = 0; } else { Ar.set(saved[c][0]); Ai.set(saved[c][1]); n = c * SAVE; }
            occupy(time[n], B[cur]);
        }
        for (;;) {
            if (n % SAVE === 0 && saved.length === n / SAVE) saved.push([Ar.slice(), Ai.slice()]);
            if (n >= k) return;
            occupy(time[n + 1], B[1 - cur]);
            leap(time[n], time[n + 1], B[cur], B[1 - cur], flood[0][n + 1] - flood[0][n], flood[1][n + 1] - flood[1][n]);
            cur = 1 - cur;
            n++;
        }
    }
    /** Perfil radial de cada fonte: altura, inclinação, deslocamento horizontal e a divergência dele, a cada `dr` metros. */
    const prof = new Float32Array(M * nr * 4);
    const live = new Uint8Array(M);
    const beams = new Float32Array(M);                                         // distância do eixo a que cada fonte age
    const hr = new Float32Array(nk);
    const cs = new Float64Array(nk);
    const sn = new Float64Array(nk);
    const keepR = new Float32Array(size);
    const keepI = new Float32Array(size);
    function solve(T) {
        const x = clamp(T, T0, T1);
        let k = n < 0 || time[n] > x ? 0 : n;
        while (k < N - 1 && time[k + 1] <= x) k++;
        seek(k);
        const part = k < N - 1 && x > time[k] + 1e-4;
        if (part) {
            keepR.set(Ar); keepI.set(Ai);
            occupy(x, B[1 - cur]);
            const u = (x - time[k]) / (time[k + 1] - time[k]);
            leap(time[k], x, B[cur], B[1 - cur], (flood[0][k + 1] - flood[0][k]) * u, (flood[1][k + 1] - flood[1][k]) * u);
        }
        else occupy(x, B[1 - cur]);
        const fade = Math.exp(-DAMP * Math.max(0, T - T1)) * (1 - ss(GONE - 120, GONE, T));
        for (let j = 0; j < nk; j++) { cs[j] = Math.cos(W[j] * (T - T0)) * fade; sn[j] = Math.sin(W[j] * (T - T0)) * fade; }
        for (let i = 0; i < M; i++) {
            let peak = 0;
            const half = Math.min(14, wide[i < ROW ? i : i - ROW + 8]);
            beams[i] = half + 3 * ss(0, 6, half);
            for (let j = 0; j < nk; j++) hr[j] = Ar[i * nk + j] * cs[j] + Ai[i * nk + j] * sn[j];
            for (let r = 0; r < nr; r++) {
                let a = 0;
                let b = 0;
                const o = r * nk;
                for (let j = 0; j < nk; j++) { const v = hr[j]; a += v * J0[o + j]; b += v * J1[o + j]; }
                const w = r < nr * .72 ? 1 : 1 - ss(nr * .72, nr - 1, r);
                const q = (i * nr + r) * 4;
                prof[q] = a * w;
                prof[q + 2] = -b * w;
                if (Math.abs(a) > peak) peak = Math.abs(a);
            }
            for (let r = 0; r < nr; r++) { const q = (i * nr + r) * 4; prof[q + 1] = r ? ((r < nr - 1 ? prof[q + 4] : 0) - prof[q - 4]) / (2 * dr) : 0; prof[q + 3] = r && r < nr - 1 ? (prof[q + 6] - prof[q - 2]) / (2 * dr) + prof[q + 2] / (r * dr) : 0; }
            live[i] = peak > .002 ? 1 : 0;
        }
        if (part) { Ar.set(keepR); Ai.set(keepI); }
    }
    /** Água que o casco desloca agora, em m³/s, nas duas secções. */
    function stir(T) {
        let i = 1;
        while (i < N - 1 && time[i] < T) i++;
        if (T > T1) return 0;
        const d = time[i] - time[i - 1];
        return (Math.abs(env[0][i] - env[0][i - 1]) + Math.abs(env[1][i] - env[1][i - 1])) / d;
    }
    const got = { y: 0, x: 0, z: 0 };
    /** Altura e deslocamento da onda em (x, z), pelo mesmo perfil que a GPU lê. */
    function read(x, z) {
        got.x = got.y = got.z = 0;
        for (let i = 0; i < M; i++) {
            if (!live[i]) continue;
            const dz = z - SRC[i][1];
            for (let k = -1; k < 2; k += 2) {
                const dx = x - SRC[i][0] - k * beams[i];
                const r = Math.sqrt(dx * dx + dz * dz);
                const f = r / dr;
                if (f >= nr - 1) continue;
                const c = Math.floor(f);
                const o = (i * nr + c) * 4;
                const u = f - c;
                got.y += (prof[o] * (1 - u) + prof[o + 4] * u) / 2;
                const d = (prof[o + 2] * (1 - u) + prof[o + 6] * u) / Math.max(r, .01) / 2;
                got.x += d * dx;
                got.z += d * dz;
            }
        }
        return got;
    }
    return { solve, read, stir, prof, live, beams, nr, dr, time, env, flood };
}

// ---------------------------------------------------------------- onda da batida
export const SLAM = { z0: -10, dz: -8, nz: 17, dd: 1.5, nd: 64, from: T_BREAK - 1, to: T_BREAK + 42 };
const LIFT = 2.2;                                                             // m: crista mais alta que isso já desabou
export const crest = (y) => y / (1 + (y / LIFT) ** 4) ** .25;
/**
 * O fundo da popa que cai expulsa 10 a 17 m² de água por segundo em cada bordo, trecho a trecho. O costado é uma parede: a água só sai para fora, e perto dele
 * a onda é plana. Área ΔS solta em τ dá, à distância d do costado,
 *   η(d, t) = 2ΔS/π · ∫ e^(−k²β²/4) · e^(−k·prof) · cos(kd) · cos(ω(t − τ)) dk,   β = 2,4 m
 * As fontes de `createField` não têm parede: a onda de λ ≈ 2 bocas que sai de um bordo anula a do outro. Aqui entra só a diferença, isto é, a conta acima menos
 *   ΔS/π · ∫ e^(−k²a²/4) · [cos(k(d − 3)) + cos(k(d + 2b + 3))] · …,   a = 7,5 m, b = meia-boca
 * Enquanto o fundo chato entra, a água se empilha na borda do contato e a boca molhada cresce π/2 mais que a geométrica (Wagner, 1932): o fator `pile`.
 * A crista sobe junto da chapa, solta-se e corre; o cavado vem atrás e a água volta a subir no costado.
 * As somas em τ ficam prontas por linha de tempo; avaliar T custa o mesmo em qualquer ponto.
 */
export function createSlam() {
    const { z0, dz, nz, dd, nd, from, to } = SLAM;
    const nk = 40;
    const dw = 3.6 / nk;
    const damp = .025;                                                       // 1/s: onda curta e íngreme arrebenta e perde força mais depressa
    const W = Float64Array.from({ length: nk }, (_, i) => (i + .5) * dw);
    const K = W.map((w) => w * w / G);
    const rows = Math.round((to - from) / ROW_DT) + 1;
    const cells = [];
    for (let s = 142; s < 268; s += 2) { const h = (top(s) - KEEL) / 16; for (let i = 0; i < 16; i++) { const y = KEEL + h * (i + .5); cells.push([s, y, beam(s, y) * 2 * h * .95 / Math.abs(dz), h]); } }      // área por bordo, já por metro de faixa
    const pose = createHullPose();
    const S = nz * nk;
    const occ = (T, b) => {
        b.fill(0);
        const e = hullPose(T, pose).stern.elements;
        for (const [s, y, a, h] of cells) {
            const z = MID - s;
            const wy = e[5] * y + e[9] * z + e[13];
            const k = clamp(.5 - wy / h) * a;
            if (!k) continue;
            const f = clamp((e[6] * y + e[10] * z + e[14] - z0) / dz, 0, nz - 1.001);
            const i = Math.floor(f);
            const d = Math.max(h * .25, -wy);
            const pile = 1 + .57 * Math.exp(-Math.max(0, -wy) / 4);
            for (let j = 0; j < nk; j++) { const v = k * pile * Math.exp(-K[j] * d); b[i * nk + j] += v * (1 - f + i); b[(i + 1) * nk + j] += v * (f - i); }
        }
    };
    const re = new Float32Array(S * rows);
    const im = new Float32Array(S * rows);
    let a = new Float32Array(S);
    let b = new Float32Array(S);
    occ(T_BREAK, a);
    for (let r = 1; r < rows; r++) {
        const T = from + r * ROW_DT;
        occ(Math.max(T_BREAK, T), b);
        const on = 1 - ss(to - 10, to, T);
        for (let j = 0; j < nk; j++) {
            const h = W[j] * ROW_DT / 2;
            const mid = W[j] * (r - .5) * ROW_DT;
            const f = Math.sin(h) / h * on;
            const old = Math.exp(-damp * ROW_DT);
            for (let i = j; i < S; i += nk) { const v = (b[i] - a[i]) * f; re[r * S + i] = re[(r - 1) * S + i] * old + v * Math.cos(mid); im[r * S + i] = im[(r - 1) * S + i] * old + v * Math.sin(mid); }
        }
        [a, b] = [b, a];
    }
    // meia-boca na flutuação, faixa a faixa, com a popa já deitada: é daí que d se mede
    const half = new Float32Array(nz);
    { hullPose(T_BREAK + 20, pose); const v = new THREE.Vector3(); for (let i = 0; i < nz; i++) for (let s = 141; s < 268; s += .5) for (let y = KEEL; y < 14; y += .5) { v.set(0, y, MID - s).applyMatrix4(pose.stern); if (Math.abs(v.y) < .5 && Math.abs(v.z - z0 - i * dz) < 4.2) half[i] = Math.max(half[i], beam(s, y)); } }
    const C = new Float32Array(nz * nd * nk);
    for (let z = 0; z < nz; z++) for (let i = 0; i < nd; i++) for (let j = 0; j < nk; j++) {
        const d = i * dd;
        const wall = 2 * Math.exp(-K[j] * K[j] * 1.44) * Math.cos(K[j] * d);
        const open = Math.exp(-K[j] * K[j] * A2) * (Math.cos(K[j] * (d - 3)) + Math.cos(K[j] * (d + 2 * half[z] + 3)));
        C[(z * nd + i) * nk + j] = (wall - open) * 2 * W[j] * dw / G / Math.PI / (1 + (d / 90) ** 2) ** .25;
    }
    const eta = new Float32Array(nz * nd);
    const hk = new Float32Array(nk);
    const out = { eta, half, on: false };
    out.solve = (T) => {
        out.on = T > T_BREAK && T < T_BREAK + 95;
        if (!out.on) return;
        const t = T - from;
        const f = Math.min(rows - 1.001, t / ROW_DT);
        const r = Math.floor(f);
        const u = f - r;
        const g0 = Math.exp(-damp * (t - r * ROW_DT)) * (1 - ss(80, 95, T - T_BREAK));
        const g1 = Math.exp(-damp * (t - (r + 1) * ROW_DT)) * (1 - ss(80, 95, T - T_BREAK));
        for (let i = 0; i < nz; i++) {
            for (let j = 0; j < nk; j++) {
                const o = r * S + i * nk + j;
                const c = Math.cos(W[j] * t);
                const s = Math.sin(W[j] * t);
                hk[j] = (re[o] * c + im[o] * s) * g0 * (1 - u) + (re[o + S] * c + im[o + S] * s) * g1 * u;
            }
            for (let d = 0; d < nd; d++) { let y = 0; const o = (i * nd + d) * nk; for (let j = 0; j < nk; j++) y += hk[j] * C[o + j]; eta[i * nd + d] = y; }
        }
    };
    /** Altura (m) em (x, z), antes do limite de `crest`. Fora das pontas, a mesma onda dá a volta e se espalha. */
    out.read = (x, z) => {
        if (!out.on) return 0;
        const f = clamp((z - z0) / dz, 0, nz - 1.001);
        const i = Math.floor(f);
        const u = f - i;
        const past = z - z0 - f * dz;
        const wide = half[i] * (1 - u) + half[i + 1] * u;
        const d = Math.hypot(Math.max(0, Math.abs(x + 1) - wide), past) / dd;
        if (d >= nd - 1) return 0;
        const j = Math.floor(d);
        const v = d - j;
        const o = i * nd + j;
        const y = (eta[o] * (1 - v) + eta[o + 1] * v) * (1 - u) + (eta[o + nd] * (1 - v) + eta[o + nd + 1] * v) * u;
        return y * (1 - ss(nd * .7, nd - 1, d)) / Math.sqrt(1 + Math.abs(past) / 10);
    };
    return out;
}

// ---------------------------------------------------------------- linha d'água de cada secção
export const RIM = 88;                                                        // pontos do contorno: 36 por bordo, 8 em cada ponta
const SIDE = 36;
const CAP = 8;
const FIRST = T_BREAK - 72;                                                   // tabela de meio em meio segundo daqui até T1; antes, de 2 em 2 s
export const ROW_DT = .5;
export const ROWS_T = Math.ceil((T1 - FIRST) / ROW_DT);
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

/**
 * Contorno do casco cortado pela água. A linha central é o corte do plano da água com o perfil (quilha, convés, roda de proa ou fratura);
 * dela saem os dois bordos pela meia-boca. Por ponto: posição, velocidade do jato, espuma, lançamento e empuxo.
 *   empuxo = V·N      velocidade com que a chapa avança contra a água (V do aço, N para fora)
 *   jato   ≈ 2·empuxo / √(sen do ângulo entre chapa e água), a lâmina que Wagner previu para fundo que bate
 */
export function createRim() {
    const a = createHullPose();
    const b = createHullPose();
    const c = createHullPose();
    const p = new THREE.Vector3();
    const v = new THREE.Vector3();
    const n = new THREE.Vector3();
    const q = new THREE.Vector3();
    const out = { pos: new Float32Array(RIM * 3), vel: new Float32Array(RIM * 3), nor: new Float32Array(RIM * 2), foam: new Float32Array(RIM), jet: new Float32Array(RIM), push: new Float32Array(RIM), len: 0, wet: false };
    /** Trecho [t0, t1] da linha central dentro do perfil, em metros a partir do pé da perpendicular. */
    function cut(e, j, broken, o) {
        const l = Math.hypot(e[5], e[9]);
        o.y = -e[13] * e[5] / (l * l); o.z = -e[13] * e[9] / (l * l); o.dy = e[9] / l; o.dz = -e[5] / l; o.a = NaN;
        const s0 = broken && j ? 141 : 3;
        const s1 = broken && !j ? 141 : 265;
        const inside = (t) => { const s = MID - (o.z + o.dz * t); const y = o.y + o.dy * t; return s >= s0 && s <= s1 && y >= KEEL && y <= top(s); };
        for (let t = -330; t <= 330; t += 2) if (inside(t)) { if (Number.isNaN(o.a)) o.a = t; o.b = t; }
        if (Number.isNaN(o.a) || o.b - o.a < 2) return false;
        for (let d = 1; d > .008; d /= 2) { if (inside(o.a - d)) o.a -= d; if (inside(o.b + d)) o.b += d; }
        return true;
    }
    const L = {};
    const K = {};
    out.at = (T, j) => {
        const broken = T >= T_BREAK;
        out.foam.fill(0); out.jet.fill(0); out.push.fill(0);
        out.wet = false;
        if (!broken && j) return out;
        const h = .25;
        hullPose(T, a);
        hullPose(broken ? Math.max(T_BREAK, T - h) : T - h, b);
        hullPose(broken ? T + h : Math.min(T_BREAK - 1e-3, T + h), c);
        const key = j ? 'stern' : 'bow';
        const m = a[key];
        const e = m.elements;
        const span = broken && T - h < T_BREAK ? h + T - T_BREAK : 2 * h;
        if (!cut(e, j, broken, L)) return out;
        const more = cut(c[key].elements, j, broken, K);
        out.wet = true;
        out.len = L.b - L.a;
        // quanto as pontas do corte correm: o convés engolido (a) e a quilha que bate (b)
        const run = [0, 0];
        if (more) for (const i of [0, 1]) { const g = i ? 'b' : 'a'; p.set(0, L.y + L.dy * L[g], L.z + L.dz * L[g]).applyMatrix4(m); q.set(0, K.y + K.dy * K[g], K.z + K.dz * K[g]).applyMatrix4(c[key]); run[i] = Math.min(9, p.distanceTo(q) / h); }
        for (let i = 0; i < RIM; i++) {
            const cap = i >= SIDE && i < SIDE + CAP ? 1 : i >= SIDE * 2 + CAP ? 0 : -1;
            const side = i < SIDE ? 1 : -1;
            const u = cap === 1 ? 1 : cap === 0 ? 0 : i < SIDE ? i / (SIDE - 1) : 1 - (i - SIDE - CAP) / (SIDE - 1);
            const t = L.a + .4 + (L.b - L.a - .8) * u;
            let y = L.y + L.dy * t;
            let z = L.z + L.dz * t;
            const across = cap === 1 ? 1 - 2 * (i - SIDE + .5) / CAP : cap === 0 ? -1 + 2 * (i - SIDE * 2 - CAP + .5) / CAP : side;
            let x = 0;
            for (let k = 0; k < 3; k++) { x = across * beam(MID - z, y); const w = e[1] * x + e[5] * y + e[9] * z + e[13]; y = clamp(y - w * e[5], KEEL, top(MID - z)); z -= w * e[9]; }
            const s = MID - z;
            let kind = 0;                                                     // 0 costado, 1 fundo, 2 convés, 3 fratura ou ponta
            if (cap >= 0) kind = y < KEEL + 1.6 ? 1 : y > top(s) - 2.4 ? 2 : 3;
            if (kind === 1) n.set(0, -1, 0); else if (kind === 2) n.set(0, 1, 0); else if (kind === 3) n.set(0, 0, cap ? -1 : 1);
            else n.set(side, beam(s, y - .6) - beam(s, y + .6), beam(s + .6, y) - beam(s - .6, y)).normalize();
            p.set(x, y, z);
            v.copy(p).applyMatrix4(c[key]).sub(q.copy(p).applyMatrix4(b[key])).divideScalar(span);
            p.applyMatrix4(m);
            n.transformDirection(m);
            const push = v.dot(n);
            const flat = Math.hypot(n.x, n.z);
            // para onde a água sai: normal ao costado; no fundo e no convés, para os lados e no sentido em que o corte corre
            if (kind === 1 || kind === 2) { q.set(across, 0, cap ? -.6 : .35).transformDirection(m); } else q.copy(n);
            const ql = Math.hypot(q.x, q.z) || 1;
            const nx = q.x / ql;
            const nz = q.z / ql;
            const hit = Math.max(0, push);
            const slip = Math.hypot(v.x - n.x * push, v.y - n.y * push, v.z - n.z * push);
            const gulp = kind === 2 ? run[cap] : 0;
            const speed = Math.min(14, 2.6 * hit / Math.sqrt(Math.max(.16, flat)) + (kind === 1 ? .45 * run[1] : 0) * ss(.3, 1.5, hit) + gulp * (broken ? .55 : 2.2) + slip * .4);
            const o = i * 3;
            out.pos[o] = p.x; out.pos[o + 1] = 0; out.pos[o + 2] = p.z;
            out.vel[o] = nx * speed * .55 + v.x * .4; out.vel[o + 1] = speed * .78; out.vel[o + 2] = nz * speed * .55 + v.z * .4;
            out.nor[i * 2] = nx; out.nor[i * 2 + 1] = nz;
            out.push[i] = push;
            out.jet[i] = Math.max(ss(.5, 2.6, hit), (broken ? .4 : .3) * ss(broken ? 1.5 : .4, broken ? 6 : 1.8, gulp), broken ? .24 * ss(1.4, 5, slip) : 0);
            out.foam[i] = Math.min(1.4, .06 + .5 * ss(.2, 2.4, hit) + (broken ? .75 * ss(.4, 5, gulp) : .6 * ss(.03, .3, gulp)) + .9 * ss(.4, 4, slip) + (kind === 3 && broken ? .5 * Math.exp(-(T - T_BREAK) / 30) : 0) + (broken && T > T_BREAK + 40 ? .16 : 0));
        }
        // no bojo, junto de onde a quilha bate, a água espremida abre em leque para os dois bordos
        const c0 = SIDE + (CAP >> 1);
        if (out.jet[c0] > .02 && out.push[c0] > .3) for (let i = 0; i < SIDE * 2 + CAP; i++) {
            if (i >= SIDE && i < SIDE + CAP) continue;
            const u = i < SIDE ? i / (SIDE - 1) : 1 - (i - SIDE - CAP) / (SIDE - 1);
            const f = Math.exp(-(1 - u) * out.len / 10);
            if (f < .03) continue;
            const speed = (out.vel[c0 * 3 + 1] / .78) * f;
            out.jet[i] = Math.max(out.jet[i], out.jet[c0] * f);
            out.foam[i] = Math.max(out.foam[i], out.foam[c0] * f);
            out.vel[i * 3] += out.nor[i * 2] * speed * .75; out.vel[i * 3 + 1] = Math.max(out.vel[i * 3 + 1], speed * .7); out.vel[i * 3 + 2] += out.nor[i * 2 + 1] * speed * .75;
        }
        return out;
    };
    /** Ponto do bojo `d` metros além do corte, já fora da água; null se a quilha não está emersa ali. */
    out.keel = (d, side, T) => {
        const t = L.b + d;
        const z = L.z + L.dz * t;
        if (L.y + L.dy * L.b > KEEL + 2 || MID - z > 255) return null;
        p.set(side * beam(MID - z, KEEL + 2) * .92, KEEL + .6, z).applyMatrix4(hullPose(T, a).stern);
        return p.y > .4 && p.y < 16 ? p : null;
    };
    /** Comprimento (m) de água que cada ponto representa. */
    out.seg = (i) => (i < SIDE || (i >= SIDE + CAP && i < SIDE * 2 + CAP) ? out.len / SIDE : 3.4);
    return out;
}

/** Respiros: por onde o ar preso sai em rajada quando a água chega. [x, y, metros da proa], e o instante em que cada um submerge. */
function vents() {
    const l = [];
    const o = createHullPose();
    const p = new THREE.Vector3();
    const spots = Array.from({ length: 46 }, (_, i) => {
        const j = i < 18 ? 0 : 1;
        const s = j ? 143 + hash(i) * 118 : 58 + hash(i) * 82;
        return { x: (hash(i + 90) - .5) * 1.7 * Math.min(11, beam(s, 12)), y: s < 206 ? 12 + hash(i + 40) * 8 : top(s) - 1, z: MID - s, k: .5 + .5 * hash(i + 7), j, dry: false, done: false };
    });
    for (let T = T0; T < T1; T += .5) {
        hullPose(T, o);
        for (const q of spots) {
            if (q.done) continue;
            p.set(q.x, q.y, q.z).applyMatrix4(q.j ? o.stern : o.bow);
            if (p.y > .6) q.dry = true;
            if (q.dry && p.y < 0) { q.done = true; l.push({ x: p.x, z: p.z, T, k: q.k, j: q.j }); }
        }
    }
    return l;
}

/**
 * Tudo o que nasce do contorno, decidido uma vez: manchas de espuma e a lista de lançamentos para as gotas.
 * Mancha: [x, z, nascimento, vida] [vx, vz, raio, crescimento] [espuma, ar, ressalto, duração do ressalto].
 */
function* steps({ every = 1, skip = 1, slam = createSlam() } = {}) {
    const rim = createRim();
    const spots = [];
    const shots = [];                                                         // { T, x, z, vx, vy, vz, w, r }
    const table = new Float32Array(RIM * ROWS_T * 2 * 8);                      // por linha: posição e lançamento, velocidade e comprimento
    const spot = (x, z, T, life, vx, vz, r, grow, foam, air, lift, hold = 0) => spots.push([x, z, T, life, vx, vz, r, grow, foam, air, lift, hold]);
    let seed = 1;
    const rnd = () => hash(seed++);
    function mark(T, j, step) {
        for (let i = seed % skip; i < RIM; i += skip) {
            const f = rim.foam[i];
            const jet = rim.jet[i];
            if (f < .1 && rnd() > .25) continue;
            const x = rim.pos[i * 3] + rim.nor[i * 2] * 1.2;
            const z = rim.pos[i * 3 + 2] + rim.nor[i * 2 + 1] * 1.2;
            const out = .35 + 1.5 * jet + rnd() * .5;
            const r = 1.5 + skip * .6 + 2.2 * jet + rnd() * 1.2;
            spot(x + (rnd() - .5) * 2, z + (rnd() - .5) * 2, T + rnd() * step, 24 + 34 * rnd() + 34 * jet, rim.nor[i * 2] * out, rim.nor[i * 2 + 1] * out, r, .5 + .5 * rnd(), f * (step * skip) ** .8 * .42, f * .5 + jet * .5, clamp(rim.push[i] * .12, -.2, .3));
        }
    }
    /**
     * Frente de choque: o fundo que bate levanta um rolo junto do costado, e ele corre para fora a c = √(g·λ/2π) ≈ 5 m/s, perdendo altura.
     * Altura inicial h ≈ empuxo²/2g + 0,35·empuxo, com teto de 1,6 m; arrebenta (espuma) enquanto está alta.
     */
    function bore(T, step) {
        for (const i of [SIDE - 1, SIDE - 4, SIDE - 8, SIDE + CAP, SIDE + CAP + 3, SIDE + CAP + 7]) {
            const jet = rim.jet[i];
            if (jet < .08) continue;
            const h = Math.min(1.6, .3 + 1.9 * jet);
            const nx = rim.nor[i * 2];
            const nz = rim.nor[i * 2 + 1];
            for (let k = 0; k < 2; k++) {
                const g = (rnd() - .5) * 7;
                const v = 3.2 + rnd() * 2.4;
                spot(rim.pos[i * 3] + nx * 2.5 - nz * g, rim.pos[i * 3 + 2] + nz * 2.5 + nx * g, T + rnd() * step, 34 + rnd() * 46, nx * v, nz * v, 4 + rnd() * 2.6, .5, (.85 * jet + .12) * (every > 1.5 ? 1.7 : 1), .8 * jet, h * .14, 4);
            }
        }
    }
    for (let T = T0; T < FIRST; T += 3) { rim.at(T, 0); if (rim.wet) mark(T, 0, 3); }
    let last = 0;
    for (let k = 0; k < ROWS_T; k++) {
        if (k % 16 === 15) yield;
        const T = FIRST + k * ROW_DT;
        const foam = T - last >= every - 1e-6;
        if (foam) last = T;
        for (const j of [0, 1]) {
            rim.at(T, j);
            for (let i = 0; i < RIM; i++) {
                const seg = rim.wet ? rim.seg(i) : 0;
                const o = ((k * 2 + j) * RIM + i) * 8;
                table[o] = rim.pos[i * 3]; table[o + 1] = rim.pos[i * 3 + 2]; table[o + 2] = rim.wet ? rim.jet[i] : 0; table[o + 3] = seg;
                table[o + 4] = rim.vel[i * 3]; table[o + 5] = rim.vel[i * 3 + 1]; table[o + 6] = rim.vel[i * 3 + 2]; table[o + 7] = rim.wet ? rim.foam[i] : 0;
                const w = rim.wet ? rim.jet[i] * Math.max(1, seg) * (T >= T_BREAK && T < T_BREAK + 20 ? 2.4 : .7) : 0;            // a maior parte das gotas é da batida
                if (w > .02) shots.push({ T, x: rim.pos[i * 3], z: rim.pos[i * 3 + 2], vx: rim.vel[i * 3], vy: rim.vel[i * 3 + 1], vz: rim.vel[i * 3 + 2], w, r: Math.max(1, seg) });
            }
            if (rim.wet && foam) mark(T, j, every);
            // a popa que volta a subir escorre: fios d'água caem do bojo que acabou de sair, cada vez mais ralos para a ré
            if (rim.wet && j && T > T_BREAK + 22 && T < T_BREAK + 92) for (let d = 1.5; d < 30; d += 3.5) {
                const drip = rim.keel(d, d % 7 < 3.5 ? 1 : -1, T);
                if (drip) shots.push({ T, x: drip.x, y: drip.y, z: drip.z, vx: 0, vy: -.4, vz: 0, w: .9 * Math.exp(-d / 13), r: 1.6, drip: true });
            }
            if (rim.wet && T > T_BREAK && (k % (every > 1 ? 2 : 1)) === 0) bore(T, ROW_DT);
        }
    }
    yield;
    // a crista solta arrebenta enquanto está alta e larga espuma por onde passa: o rastro fica, a onda segue
    for (let T = T_BREAK + 4; T < T_BREAK + 34; T += .5 * every) {
        slam.solve(T);
        for (let i = 0; i < SLAM.nz; i++) for (let d = 2; d < SLAM.nd * .6; d++) {
            const o = i * SLAM.nd + d;
            const h = slam.eta[o];
            if (h < .3 || h < slam.eta[o - 1] || h < slam.eta[o + 1]) continue;
            for (const side of [-1, 1]) for (let q = 0; q < 2; q++) {
                const k = ss(.22, 1.1, h);
                if (rnd() > .35 + k) continue;
                spot(side * (slam.half[i] + d * SLAM.dd + (rnd() - .5) * 3) - 1, SLAM.z0 + (i + rnd() - .5) * SLAM.dz, T + rnd() * .5 * every, 22 + rnd() * 40, side * (.5 + rnd() * .9), (rnd() - .5) * .6, 1.8 + rnd() * 2.4, .45, (.2 + .75 * k) * Math.sqrt(every), .75 * k, 0);
            }
        }
    }
    // as gotas saem da água como ela está na hora, já erguida junto do costado
    {
        let row = NaN;
        for (const q of shots) if (!q.drip && q.T > T_BREAK && q.T < T_BREAK + 40) { if (q.T !== row) slam.solve(row = q.T); q.y = Math.max(0, crest(slam.read(q.x, q.z))); }
    }
    // ar que sai: rajadas curtas na hora, borbulhão por mais meio minuto
    for (const v of vents()) {
        const wild = v.T < T_BREAK ? .5 : 1;
        for (let a = 0; a < 5; a += .5) { const beat = Math.max(0, Math.sin(a * (2.2 + v.k * 2) + v.k * 9)); shots.push({ T: v.T + a, x: v.x, z: v.z, vx: 0, vy: (4 + 7 * v.k) * (1 - a / 7) * (.4 + .6 * beat), vz: 0, w: 2.4 * wild * beat * (1 - a / 5), r: 4.2, up: true }); }
        for (let a = 0; a < 34; a += 2 * every) spot(v.x + (rnd() - .5) * (4 + a * .4), v.z + (rnd() - .5) * (4 + a * .4), v.T + a, 12 + rnd() * 16, (rnd() - .5) * 1.6, (rnd() - .5) * 1.6, 2.2 + rnd() * 3, .9, .85 * wild * Math.exp(-a / 20), .9 * wild * Math.exp(-a / 26), .16 * wild * Math.exp(-a / 12));
    }
    // o último ar do casco: sobe em cúpulas cada vez mais raras por dois minutos
    const o = createHullPose();
    const p = new THREE.Vector3();
    for (const [j, from, s, span, tau] of [[0, 18, 110, 46, 16], [1, 119, 225, 26, 42]]) {
        hullPose(T_BREAK + Math.min(from, 121), o);
        p.set(0, 0, MID - s).applyMatrix4(j ? o.stern : o.bow);
        for (let a = 0; a < tau * 4; a += .35 * every * (1 + a / tau)) {
            const k = Math.exp(-a / tau);
            const g = rnd() * 6.283;
            const d = Math.sqrt(rnd()) * span * (.55 + .8 * hash(Math.floor(g * 1.6) + 11 + j * 7)) * (j ? .5 + .5 * k : 1);      // sem borda redonda
            const x = p.x + Math.cos(g) * d * (j ? 1 : .35);
            const z = p.z + Math.sin(g) * d;
            const big = rnd() < .16;
            spot(x, z, T_BREAK + from + a, 26 + rnd() * 60 * (j ? 1.5 : .6), (rnd() - .5) * .9, (rnd() - .5) * .9, 2.4 + rnd() * 4 + (big ? 3 : 0), .8, (.22 + .5 * k) * (big ? 1.2 : .8) * Math.sqrt(every), 1.1 * k + .15, (big ? .5 : .22) * k);
            if (big || rnd() < .4 * k) shots.push({ T: T_BREAK + from + a, x, z, vx: 0, vy: 2.4 + 4.2 * k * rnd() + (big ? 1.4 : 0), vz: 0, w: 2.2 * k + (big ? 1.4 : 0), r: 3 + rnd() * 3, up: true });
        }
    }
    // chaminés: cada metro do tubo levanta água dos dois lados na hora em que cruza a superfície, conforme a velocidade com que entra
    FUNNELS.forEach((f, i) => {
        const q0 = new THREE.Vector3();
        const q1 = new THREE.Vector3();
        const base = new THREE.Vector3();
        const n = 60;
        const dry = new Uint8Array(n);
        const h = .1;
        let shut = 0;
        for (let T = f.hit - 1; T < f.hit + 12; T += h) for (let k = 0; k < n; k++) {
            const q = (k + .5) * TUBE / n;
            tubeSet(T, i);
            tube(i, q, q1);
            if (q1.y > 2.4) { dry[k] = 1; continue; }
            if (dry[k] !== 1) continue;
            dry[k] = 2;
            shut = T;
            tube(i, 0, base);
            tubeSet(T - h, i);
            tube(i, q, q0);
            const v = Math.min(9, q0.distanceTo(q1) / h);
            const g = Math.hypot(q1.x - base.x, q1.z - base.z) || 1;
            const nx = (q1.z - base.z) / g;
            const nz = -(q1.x - base.x) / g;
            for (const side of [-1, 1]) {
                const out = (.8 + .55 * v) * (.6 + .8 * rnd());
                const x = q1.x + nx * side * 2.6;
                const z = q1.z + nz * side * 2.6;
                shots.push({ T: T + rnd() * .2, x, z, vx: nx * side * out + (q1.x - q0.x) / h * .25, vy: (1 + .95 * v) * (.6 + .7 * rnd()), vz: nz * side * out + (q1.z - q0.z) / h * .25, w: .5 + .42 * v, r: 1.8 });
                spot(x + nx * side, z + nz * side, T + rnd() * .3, 26 + rnd() * 36, nx * side * out * .5, nz * side * out * .5, 2.2 + rnd() * 1.8, .65, .16 + .06 * v, .5, .02 * v, 2.4);
            }
        }
        // a boca some por último e o ar do tubo volta de uma vez
        tubeSet(shut, i);
        tube(i, 3, base);
        for (let a = .6; a < 9; a += .45) {
            const k = Math.exp(-a / 3.4);
            const x = base.x + (rnd() - .5) * 6;
            const z = base.z + (rnd() - .5) * 6;
            shots.push({ T: shut + a, x, z, vx: 0, vy: 2 + 5 * k * (.5 + .5 * rnd()), vz: 0, w: 2.6 * k, r: 3, up: true });
            spot(x, z, shut + a, 22 + rnd() * 26, (rnd() - .5) * 1.4, (rnd() - .5) * 1.4, 2.4 + rnd() * 2, .9, .7 * k + .1, k, .3 * k);
        }
    });
    // a água se fecha sobre a popa: a cavidade enche pelas bordas e o centro sobe num ressalto baixo e largo
    hullPose(T_BREAK + 116, o);
    p.set(0, 0, MID - 262).applyMatrix4(o.stern);
    for (let i = 0; i < 54; i++) {
        const g = rnd() * 6.283;
        const d = 3 + rnd() * 9;
        const a = rnd() * 3.5;
        const x = p.x + Math.cos(g) * d;
        const z = p.z + Math.sin(g) * d;
        shots.push({ T: T_BREAK + 115 + a, x, z, vx: -Math.cos(g) * 1.6, vy: 3.5 + 4.5 * rnd() * (1 - a / 5), vz: -Math.sin(g) * 1.6, w: 1.8, r: 3.5, up: true });
        spot(x, z, T_BREAK + 115 + a, 40 + rnd() * 70, Math.cos(g) * (1 + rnd() * 1.4), Math.sin(g) * (1 + rnd() * 1.4), 3.5 + rnd() * 3, .9, 1.1, 1.3, .3 * Math.exp(-d / 7), 5);
    }
    shots.sort((x, y) => x.T - y.T);
    return { table, spots, shots, FIRST };
}

export function bake(o) {
    const g = steps(o);
    for (;;) { const n = g.next(); if (n.done) return n.value; }
}

/** Textura de dados RGBA de precisão cheia, lida por texelFetch. */
export function dataTex(data, w, h, type = THREE.FloatType, filter = THREE.NearestFilter) {
    const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, type);
    t.minFilter = t.magFilter = filter;
    t.needsUpdate = true;
    return t;
}

export const VIEW = { x: -12, z: -30, wave: 620, foam: 330 };                          // centro e lado (m) dos dois mapas

/**
 * Estado da superfície por quadro: `wave` = (deslocamento x, altura, deslocamento z, jacobiano), `tilt` = inclinação, `foam` = (espuma, ar, ressalto, quanto dela é fresca).
 * Fora da janela do naufrágio nada disso roda nem existe: as tabelas nascem no primeiro uso, ou antes, com a página ociosa.
 */
export function createSurge(renderer, { tier = 'high', time }) {
    const low = tier === 'low';
    const nw = low ? 128 : tier === 'medium' ? 176 : 256;
    const nf = low ? 160 : tier === 'medium' ? 224 : 320;
    const inv = [new THREE.Matrix4(), new THREE.Matrix4()];
    const beamT = new Uint16Array(6 * ROWS * 4);
    for (let i = 0; i < BEAM.length; i++) beamT[i * 4] = THREE.DataUtils.toHalfFloat(BEAM[i] / 10);
    const none = dataTex(new Float32Array(4), 1, 1);
    const u = {
        uSg: { value: 0 }, uSgW: { value: none }, uSgT: { value: none }, uSgF: { value: none }, uSgAct: { value: new THREE.Vector4() },
        uSec: { value: inv }, uSecOn: { value: new THREE.Vector2() }, uStar: { value: new THREE.Color(0, 0, 0) }, uStarD: { value: new THREE.Vector3(0, 1, 0) }, uBeam: { value: dataTex(beamT, 6, ROWS, THREE.HalfFloatType, THREE.LinearFilter) }
    };
    let made = null;
    /** Prepara tudo em fatias de poucos ms, para não travar o celular; quem precisar antes chama `make`, que termina de uma vez. */
    function* prepare() {
        const field = createField(low ? { nk: 48, nr: 128, dr: 3.6 } : {});
        yield;
        const slam = createSlam();
        yield;
        const { spots, shots, table } = yield* steps({ slam, ...(low ? { every: 2, skip: 3 } : tier === 'medium' ? { every: 1.5, skip: 2 } : { every: 1, skip: 2 }) });
        yield;
        const rt = new THREE.WebGLRenderTarget(nw, nw, { count: 2, type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
        const ft = new THREE.WebGLRenderTarget(nf, nf, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
        const half = new Uint16Array(field.prof.length);
        const prof = dataTex(half, field.nr, M, THREE.HalfFloatType, THREE.LinearFilter);
        const src = Array.from({ length: M }, (_, i) => new THREE.Vector4(SRC[i][0], SRC[i][1], 0, 0));
        const quad = new FullScreenQuad(new THREE.RawShaderMaterial({
            glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, uniforms: { uProf: { value: prof }, uSrc: { value: src } },
            vertexShader: 'precision highp float; in vec3 position; in vec2 uv; out vec2 vP; void main(){ vP = (uv - .5)*' + VIEW.wave.toFixed(1) + ' + vec2(' + VIEW.x.toFixed(1) + ', ' + VIEW.z.toFixed(1) + '); gl_Position = vec4(position, 1.); }',
            fragmentShader: `precision highp float; precision highp sampler2D; uniform sampler2D uProf; uniform vec4 uSrc[${M}]; in vec2 vP; layout(location = 0) out vec4 oD; layout(location = 1) out vec4 oS;
            void main(){
                vec3 w = vec3(0.); vec2 g = vec2(0.); float dv = 0.;
                for (int i = 0; i < ${M}; i++) {
                    vec4 c = uSrc[i]; if (c.w == 0.) continue; float row = (float(i) + .5)/${M}.;
                    for (float k = -1.; k < 2.; k += 2.) {
                        vec2 d = vP - c.xy - vec2(k*c.z, 0.); float r = length(d) + .01; vec4 t = textureLod(uProf, vec2((r/${field.dr.toFixed(2)} + .5)/${field.nr}., row), 0.)*step(r, ${((field.nr - 1.5) * field.dr).toFixed(1)});
                        vec2 e = d/r; w += vec3(e.x*t.z, t.x, e.y*t.z)*.5; g += e*t.y*.5; dv += t.w*.5;
                    }
                }
                vec2 q = abs(vP - vec2(${VIEW.x.toFixed(1)}, ${VIEW.z.toFixed(1)}))/${(VIEW.wave / 2).toFixed(1)}; float f = 1. - smoothstep(.8, .99, max(q.x, q.y));
                oD = vec4(w, dv)*f; oS = vec4(g*f, 0., 0.);
            }`
        }));
        spots.sort((a, b) => a[2] - b[2]);
        const wide = 512;
        const tall = Math.ceil(spots.length * 3 / wide) || 1;
        const list = new Float32Array(wide * tall * 4);
        spots.forEach((q, i) => list.set(q, i * 12));
        const birth = Float64Array.from(spots, (q) => q[2]);
        const end = Float64Array.from(spots, (q) => q[2] + q[3]);
        // para o float da placa, o instante conta a partir de T_BREAK
        for (let i = 0; i < spots.length; i++) list[i * 12 + 2] = birth[i] - T_BREAK;
        const g = new THREE.InstancedBufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
        g.setIndex([0, 1, 2, 0, 2, 3]);
        const su = { uList: { value: dataTex(list, wide, tall) }, uFirst: { value: 0 }, uT: { value: 0 } };
        const dots = new THREE.Mesh(g, new THREE.RawShaderMaterial({
            glslVersion: THREE.GLSL3, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: su,
            vertexShader: `precision highp float; precision highp sampler2D; uniform sampler2D uList; uniform int uFirst; uniform float uT; in vec3 position; out vec2 vQ; out vec4 vK;
            vec4 at(int i){ return texelFetch(uList, ivec2(i%${wide}, i/${wide}), 0); }
            void main(){
                int i = (uFirst + gl_InstanceID)*3; vec4 a = at(i), b = at(i + 1), c = at(i + 2); float t = uT - a.z; gl_Position = vec4(2., 2., 2., 1.); vQ = position.xy; vK = vec4(0.);
                if (t < 0. || t > a.w) return;
                float r = b.z + b.w*sqrt(t), k = t/a.w; vec2 p = a.xy + b.xy*6.*(1. - exp(-t/6.));
                vK = vec4(c.x*smoothstep(0., .5, t)*exp(-k*2.2)*(1. - k)*b.z/r*1.6, c.y*smoothstep(0., 1.2, t)*exp(-k*3.2)*(1. - k), c.z*smoothstep(0., .6, t)*exp(-t/(c.w > 0. ? c.w : 1.6)), (c.w > 0. ? c.x : 0.)*smoothstep(0., .4, t)*exp(-t/5.));
                gl_Position = vec4((p + position.xy*r*1.5 - vec2(${VIEW.x.toFixed(1)}, ${VIEW.z.toFixed(1)}))*2./${VIEW.foam.toFixed(1)}, 0., 1.);
            }`,
            fragmentShader: 'precision highp float; in vec2 vQ; in vec4 vK; out vec4 o; void main(){ float d = max(0., 1. - dot(vQ, vQ)); o = vK*d*d; }'
        }));
        dots.frustumCulled = false;
        const scene = new THREE.Scene();
        scene.add(dots);
        // a onda da batida entra no mesmo mapa: ressalto exato e, na face que avança, a espuma viva da crista que desaba
        const sh = new Uint16Array(SLAM.nz * SLAM.nd * 4);
        for (let i = 0; i < SLAM.nz * SLAM.nd; i++) sh[i * 4 + 1] = THREE.DataUtils.toHalfFloat(slam.half[Math.floor(i / SLAM.nd)]);
        const st = dataTex(sh, SLAM.nd, SLAM.nz, THREE.HalfFloatType, THREE.LinearFilter);
        const sheet = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.RawShaderMaterial({
            glslVersion: THREE.GLSL3, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { uEta: { value: st } },
            vertexShader: `precision highp float; in vec3 position; out vec2 vP; void main(){ vP = position.xy*${(VIEW.foam / 2).toFixed(1)} + vec2(${VIEW.x.toFixed(1)}, ${VIEW.z.toFixed(1)}); gl_Position = vec4(position.xy, 0., 1.); }`,
            fragmentShader: `precision highp float; precision highp sampler2D; uniform sampler2D uEta; in vec2 vP; out vec4 o;
            void main(){
                float f = clamp((vP.y - (${SLAM.z0.toFixed(1)}))/(${SLAM.dz.toFixed(1)}), 0., ${(SLAM.nz - 1.001).toFixed(3)}), past = abs(vP.y - (${SLAM.z0.toFixed(1)}) - f*(${SLAM.dz.toFixed(1)})), row = (f + .5)/${SLAM.nz}.;
                float d = length(vec2(max(0., abs(vP.x + 1.) - textureLod(uEta, vec2(.5, row), 0.).g), past))/${SLAM.dd.toFixed(1)}; if (d > ${SLAM.nd - 1}.) discard;
                float k = (1. - smoothstep(${(SLAM.nd * .7).toFixed(1)}, ${SLAM.nd - 1}., d))/sqrt(1. + past/10.), y = textureLod(uEta, vec2((d + .5)/${SLAM.nd}., row), 0.).r*k, y1 = textureLod(uEta, vec2((d + 1.7)/${SLAM.nd}., row), 0.).r*k;
                // a frente já nasce quebrada: o rolo da batida vai branco na face que avança, e se apaga quando a crista baixa
                float w = smoothstep(.22, .85, y)*smoothstep(-.05, .16, y - y1); o = vec4(w, w*.6, y, w*1.3);
            }`
        }));
        sheet.frustumCulled = false;
        sheet.visible = false;
        scene.add(sheet);
        u.uSgW.value = rt.textures[0]; u.uSgT.value = rt.textures[1]; u.uSgF.value = ft.texture;
        made = { field, slam, sh, st, sheet, rt, ft, half, prof, src, quad, scene, cam: new THREE.Camera(), g, su, birth, end, shots, table, from: FIRST - T_BREAK };
    }
    let work = null;
    function make() {
        work ??= prepare();
        while (!work.next().done);
        return made;
    }
    /** Compila os programas dos mapas assim que ficam prontos: sem isto, a primeira onda engasgava bem na cena da quebra. */
    function brew() {
        const back = renderer.getRenderTarget();
        const pan = new THREE.Scene();
        pan.add(new THREE.Mesh(made.sheet.geometry, made.quad.material));
        for (const [target, scene] of [[made.rt, pan], [made.ft, made.scene]]) { renderer.setRenderTarget(target); renderer.compileAsync(scene, made.cam).catch(() => {}); }
        renderer.setRenderTarget(back);
    }
    const slice = () => { if (made) return; work ??= prepare(); if (work.next().done) { brew(); api.ready?.(); } else setTimeout(slice, 40); };
    const pose = createHullPose();
    // leitura em CPU: nós a cada 5 m (7 no leve) calculados sob demanda, uma vez por quadro; gente e destroços vizinhos dividem os mesmos
    const CELL = low ? 7 : 5;
    const NG = low ? 92 : 128;
    const node = new Float32Array(NG * NG);
    const when = new Uint32Array(NG * NG);
    let frame = 0;
    const knot = (i, k) => { const o = k * NG + i; if (when[o] !== frame) { when[o] = frame; node[o] = made.field.read(VIEW.x + (i - NG / 2) * CELL, VIEW.z + (k - NG / 2) * CELL).y; } return node[o]; };
    const old = new THREE.Color();
    const black = new THREE.Color(0, 0, 0);
    let last = NaN;
    const api = {
        uniforms: u, span: VIEW.wave, near: VIEW.foam, at: `vec2(${VIEW.x.toFixed(1)}, ${VIEW.z.toFixed(1)})`, on: false, get made() { return made; }, make: () => made ?? make(),
        /** Onda do naufrágio em (x, z): metros acima (+) ou abaixo (−) do nível médio. 0 fora da janela. */
        surge(x, z) {
            if (!api.on) return 0;
            const a = (x - VIEW.x) / CELL + NG / 2;
            const b = (z - VIEW.z) / CELL + NG / 2;
            if (!(a >= 0 && b >= 0 && a < NG - 1 && b < NG - 1)) return 0;
            const i = Math.floor(a);
            const k = Math.floor(b);
            const u = a - i;
            const v = b - k;
            const far = (knot(i, k) * (1 - u) + knot(i + 1, k) * u) * (1 - v) + (knot(i, k + 1) * (1 - u) + knot(i + 1, k + 1) * u) * v;
            return made.slam.on ? far + crest(made.slam.read(x, z)) : far;
        },
        /** Entrada e saída da janela, sem salto: 1 no meio, 0 nas pontas. */
        ease: (T) => ss(T0, T0 + 60, T) * (1 - ss(GONE - 120, GONE, T)),
        /** Calcula a superfície em T. Chame uma vez por quadro, antes de quem usa `surge`. `contact` = quanto do contato com o casco é daqui (o resto é da linha d'água em repouso). */
        solve(T, contact = 1) {
            api.on = T > T0 + 1 && T < GONE;
            u.uSg.value = api.on ? 1 : 0;
            if (!api.on) return;
            const m = made ?? make();
            if (T === last) return;
            last = T;
            frame++;
            m.field.solve(T);
            m.slam.solve(T);
            hullPose(T, pose);
            inv[0].copy(pose.bow).invert();
            inv[1].copy(pose.stern).invert();
            const t = T - T_BREAK;
            u.uSecOn.value.set(t < 50 ? 1 : 0, t >= 0 && t < 124 ? 1 : 0);
            u.uSgAct.value.set(pose.broken ? 1 : 0, contact * api.ease(T), clamp(m.field.stir(T) / 1500), t);
            m.dirty = true;
        },
        /** Desenha os dois mapas; só quando T mudou. */
        render() {
            if (!api.on || !made.dirty) return;
            const m = made;
            m.dirty = false;
            const { prof, live, beams } = m.field;
            for (let i = 0; i < prof.length; i++) m.half[i] = THREE.DataUtils.toHalfFloat(prof[i]);
            m.prof.needsUpdate = true;
            m.sheet.visible = m.slam.on;
            if (m.slam.on) { for (let i = 0; i < m.slam.eta.length; i++) m.sh[i * 4] = THREE.DataUtils.toHalfFloat(m.slam.eta[i]); m.st.needsUpdate = true; }
            for (let i = 0; i < M; i++) { m.src[i].z = beams[i]; m.src[i].w = live[i]; }
            const back = renderer.getRenderTarget();
            const auto = renderer.autoClear;
            const al = renderer.getClearAlpha();
            renderer.getClearColor(old);
            renderer.setClearColor(black, 0);
            renderer.autoClear = true;
            renderer.setRenderTarget(m.rt);
            m.quad.render(renderer);
            let a = 0;
            let b = m.birth.length;
            while (a < b && m.end[a] < last) a++;
            { let lo = a; let hi = b; while (lo < hi) { const c = lo + hi >> 1; if (m.birth[c] <= last) lo = c + 1; else hi = c; } b = lo; }
            m.g.instanceCount = b - a;
            m.su.uFirst.value = a;
            m.su.uT.value = last - T_BREAK;
            renderer.setRenderTarget(m.ft);
            renderer.clear();
            if (b > a || m.slam.on) renderer.render(m.scene, m.cam);
            renderer.setRenderTarget(back);
            renderer.setClearColor(old, al);
            renderer.autoClear = auto;
        },
        /** GLSL do mar (ressalto local limitado a 2,2 m, como em `crest`): `sgAt` lê os mapas; `secD` devolve a distância (m) da superfície ao casco de cada secção. */
        glsl: `uniform float uSg; uniform sampler2D uSgW, uSgT, uSgF, uBeam; uniform mat4 uSec[2]; uniform vec2 uSecOn; uniform vec4 uSgAct; uniform vec3 uStar, uStarD;
            vec2 sgUv(vec2 p, float l){ return (p - vec2(${VIEW.x.toFixed(1)}, ${VIEW.z.toFixed(1)}))/l + .5; }
            vec4 sgFoam(vec2 p){ vec2 q = sgUv(p, ${VIEW.foam.toFixed(1)}), e = smoothstep(vec2(0.), vec2(.04), q)*smoothstep(vec2(0.), vec2(.04), 1. - q); vec4 f = textureLod(uSgF, q, 0.)*e.x*e.y; f.z /= pow(1. + pow(abs(f.z)/${LIFT.toFixed(1)}, 4.), .25); return f; }
            float deck_(float s){ return s < 43. ? 14. : s < 56. ? 10.5 : s < 208. ? 18.4 : s < 220. ? 15. : s < 236. ? 10.5 : 14.; }
            float secD(int j, vec3 w){
                vec3 l = (j == 0 ? uSec[0]*vec4(w, 1.) : uSec[1]*vec4(w, 1.)).xyz; float s = 134.53 - l.z;
                float b = textureLod(uBeam, vec2(((l.y + 9.)/4.5 + .5)/6., (s/10. + .5)/${ROWS}.), 0.).r;
                float end = uSgAct.x > .5 ? (j == 0 ? s - 141. : 141. - s) : -9.;
                return length(max(vec3(0.), vec3(abs(l.x) - b, max(${KEEL.toFixed(1)} - l.y, l.y - deck_(s)), max(end, max(-s, s - 268.)))));
            }`,
        dispose() { if (made) { made.rt.dispose(); made.ft.dispose(); made.quad.dispose(); made.g.dispose(); made.st.dispose(); } }
    };
    if (time) setTimeout(slice, time);
    return api;
}
