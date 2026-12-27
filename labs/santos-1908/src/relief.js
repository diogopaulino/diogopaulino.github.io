/**
 * relief — relevo real de Santos (SRTM/NASA, reamostrado por tests/santos-1908/relief.py).
 *
 * assets/relevo.png: 512², altura em 16 bits (R·256 + G) em decímetros a partir de −10 m, nos eixos do
 * filme (x = sudoeste, z = noroeste). O espaçamento cresce com a distância:
 *   d(u) = D·(k·u + (1 − k)·u³),  u ∈ [−1, 1],  D = 15.500 m,  k = 0,12
 * A origem é o cais diante do armazém 14. Do lado da ilha o filme encurta a cidade: o Monte Serrat real
 * fica a ~1,2 km do cais e aqui a ~600 m (x' = x + 620·smoothstep(60, 560, x)).
 *
 * A linha d'água perto do porto é a do filme (cais reto, canal de 430 m), porque o porto atual foi
 * dragado e aterrado. O relevo entra só acima de 14 m, o que também apaga os prédios de hoje.
 *   ilha:           terra onde x > max(0, (−470 − z)·1,3)
 *   margem oposta:  terra onde x < −452 + curvas de maré − 0,4·(s + √(s² + 240²)),  s = −560 − z
 */
import { fbm2, smoothstep, clamp } from '../../shared/gfx/core.js';

const D = 15500;
const K = 0.12;
let N = 0;
let H = null;

export async function loadRelief() {
    const res = await fetch(new URL('../assets/relevo.png', import.meta.url));
    if (!res.ok) throw new Error(`relevo ${res.status}`);
    const img = await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
    const c = document.createElement('canvas');
    c.width = c.height = N = img.width;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0);
    const px = g.getImageData(0, 0, N, N).data;
    H = new Float32Array(N * N);
    for (let i = 0; i < H.length; i++) H[i] = (px[i * 4] * 256 + px[i * 4 + 1]) / 10 - 10;
}

/** Inverso de d(u) por Newton: a curva é monótona e converge em 6 passos. */
function param(d) {
    const v = clamp(d / D, -1, 1);
    let u = Math.cbrt(v);
    for (let i = 0; i < 6; i++) u -= (K * u + (1 - K) * u * u * u - v) / (K + 3 * (1 - K) * u * u);
    return u;
}

function dem(x, z) {
    if (!H) return 0;
    const fx = clamp((param(x) + 1) * 0.5 * (N - 1), 0, N - 1.001);
    const fz = clamp((param(z) + 1) * 0.5 * (N - 1), 0, N - 1.001);
    const i = fx | 0;
    const j = fz | 0;
    const a = fx - i;
    const b = fz - j;
    const o = j * N + i;
    return (H[o] * (1 - a) + H[o + 1] * a) * (1 - b) + (H[o + N] * (1 - a) + H[o + N + 1] * a) * b;
}

export const coastA = (z) => Math.max(0, (-470 - z) * 1.3);
/** Margem oposta com reentrâncias de mangue. */
export const coastB = (z) => {
    const s = -560 - z;
    return -452 + 24 * Math.sin(z / 210) + 13 * Math.sin(z / 83 + 1) - 0.4 * (s + Math.sqrt(s * s + 57600));
};
const wiggle = (z) => (fbm2(z / 150, 3.7, 3, 0, 41) - 0.5) * 46;

/** Altura do terreno (m). Negativo = fundo do mar. */
export function landHeight(x, z) {
    const dA = x - coastA(z);
    const dB = coastB(z) - x - Math.max(0, wiggle(z));
    const dC = z - 1300;
    const d = Math.max(dA, dB, dC);
    const real = dem(x > 0 ? x + 620 * smoothstep(60, 560, x) : x, z);
    // cabos e ilhas de verdade no horizonte do mar aberto
    if (d < -70) return real > 30 && Math.hypot(x, z) > 2500 ? real - 26 : -7;
    let h = clamp(d * 0.06, -7, dA > 0 ? 1.9 : 0.9);
    if (d > 0) {
        const near = smoothstep(120, 420, d);
        h += real * smoothstep(14, 46, real) * near;
        if (d > 30) h += (fbm2(x / 90, z / 90, 3, 0, 3) - 0.5) * Math.min(1.4, d * 0.01);
        // rugas que a malha de 30 m do satélite não registra
        if (h > 12) h += (fbm2(x / 70, z / 70, 3, 0, 31) - 0.5) * Math.min(26, h * 0.3);
    }
    return h;
}

export const DEPTH_GLSL = /* glsl */ `
float gfxSeaDepth(vec2 p) {
    float cA = max(0.0, (-470.0 - p.y) * 1.3);
    float s = -560.0 - p.y;
    float cB = -452.0 + 24.0 * sin(p.y / 210.0) + 13.0 * sin(p.y / 83.0 + 1.0) - 0.4 * (s + sqrt(s * s + 57600.0));
    float d = min(min(cA - p.x, p.x - cB), 1300.0 - p.y);
    float sea = 1.0 - smoothstep(-780.0, -430.0, p.y);
    return clamp(d * 0.1 + 0.5, -2.0, mix(1.35, 30.0, sea));
}
`;
