/**
 * Chão e alvenaria da orla num material só: areia, asfalto, pedra portuguesa, ciclovia,
 * gramado, concreto, píer de tábuas, paredes dos marcos, cantaria da Basílica, telhas e
 * corrimãos de aço na mesma malha, em fatias de ~200 m.
 *
 * Texturas em array (uma camada por superfície), duas leituras por pixel em vez de quatro:
 *   cor     RGB em sRGB
 *   relevo  R, G = inclinação (nx, ny) · B = rugosidade · A = cavidade (luz ambiente)
 *
 * Asfalto, concreto, grama, areia, reboco, telha, tábua e rocha vêm de superfícies reais
 * fotografadas (assets/piso, 4 × 2 células, fontes em creditos-mapa.txt), com a cor média
 * calibrada pelas fotos da orla. Sem rede, cada camada volta ao desenho calculado.
 * A pedra portuguesa é sempre calculada: a cor guarda R = tom da pedra e G, B = vetor até o
 * centro dela, e assim o desenho do calçadão recorta pedra a pedra, como no assentamento.
 *
 * Cada vértice traz a superfície (código) e um tom. O que é pintura e não textura sai de
 * conta em metros do mundo: faixas da pista, faixa de pedestres, bordas da ciclovia,
 * desenho do calçadão e a linha úmida da areia, que acompanha o espraiamento.
 *
 * Relevo sem tangentes: o UV é sempre um par de eixos do mundo, então a inclinação soma
 * direto na normal de mundo (chão: x, z; parede: eixo horizontal e y).
 *
 * As peças chegam no corte canônico e saem no real: `build` desloca cada vértice com
 * `warpZ` e guarda o z canônico em `aCz`. É por ele, e não pelo z do mundo, que o shader
 * acha a faixa da pista, o friso e a borda da ciclovia, que assim acompanham a avenida
 * onde ela abre ou desvia.
 */
import * as THREE from 'three';
import { clamp, lerp, smoothstep, seeded } from '../../shared/gfx/core.js';
import { LAND_Y, MOTO_BOX, ZONES, PLACES, warpZ } from './config.js';
import { shadowSubset } from './flora.js';
import { WASH_GLSL } from './batch.js';
import { wetGround } from './clima.js';
import { night } from './lights.js';
import { SWASH_GLSL } from './surf.js';
import { GROUND_WEAR, STONE_WEAR, wearTexture } from './desgaste.js';

/** Códigos de superfície. Os que passam de 5 reaproveitam uma camada de textura. */
export const S = {
    asphalt: 0, concrete: 1, mosaic: 2, grass: 3, sand: 4, plaster: 5,
    crosswalk: 6, bike: 7, metal: 8, avenue: 9, soil: 10, canal: 11, path: 12,
    wall: 13, ashlar: 14, tile: 15, planks: 16, rustic: 17, approach: 18, city: 19
};
const LAYERS = 9;
const TILE = 6;
const PLANKS = 7;
const ROCK = 8;
/** Pedras do calçadão no lado do módulo de 5,4 m: peças de ~9 cm, medidas em foto do piso. */
const STONES = 60;

/** Camada de cada célula das fotos, da esquerda para a direita e de cima para baixo. */
const PHOTO_CELLS = [S.asphalt, S.concrete, ROCK, S.grass, S.sand, S.plaster, TILE, PLANKS];
let photos = null;
/** Baixa as superfícies fotografadas; o chão espera por elas uma única vez. */
export async function loadGroundPhotos(low) {
    const cell = low ? 512 : 1024;
    const suffix = low ? '-512' : '';
    const read = async (file) => {
        const img = new Image();
        img.src = new URL(`../assets/piso/${file}`, import.meta.url).href;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = cell * 4;
        c.height = cell * 2;
        const g = c.getContext('2d', { willReadFrequently: true });
        g.drawImage(img, 0, 0);
        return g.getImageData(0, 0, c.width, c.height).data;
    };
    try {
        const [color, relief] = await Promise.all([read(`cor${suffix}.webp`), read(`relevo${suffix}.jpg`)]);
        photos = { cell, color, relief };
    } catch (err) {
        console.warn('Orla: piso sem as fotos, usando o desenho calculado', err);
    }
    return cell;
}

/** Ruído de valor periódico: `cells` células no lado, interpolação suave. */
function field(size, cells, seed) {
    const rnd = seeded(seed);
    const grid = Float32Array.from({ length: cells * cells }, rnd);
    const out = new Float32Array(size * size);
    const at = new Int32Array(size);
    const mix = new Float32Array(size);
    for (let i = 0; i < size; i++) {
        const f = (i / size) * cells;
        at[i] = Math.floor(f);
        const t = f - at[i];
        mix[i] = t * t * (3 - 2 * t);
    }
    for (let y = 0; y < size; y++) {
        const r0 = at[y] * cells;
        const r1 = ((at[y] + 1) % cells) * cells;
        const ty = mix[y];
        for (let x = 0; x < size; x++) {
            const c0 = at[x];
            const c1 = (c0 + 1) % cells;
            const a = grid[r0 + c0] + (grid[r0 + c1] - grid[r0 + c0]) * mix[x];
            const b = grid[r1 + c0] + (grid[r1 + c1] - grid[r1 + c0]) * mix[x];
            out[y * size + x] = a + (b - a) * ty;
        }
    }
    return out;
}

function groundTextures(size) {
    const n = size * size;
    const mask = size - 1;
    const color = new Uint8Array(n * 4 * LAYERS);
    const relief = new Uint8Array(n * 4 * LAYERS);
    const k = size / 512;
    /** Altura → inclinação e cavidade; `shade(i)` devolve [r, g, b, rugosidade] em `out`. */
    const out = [0, 0, 0, 1];
    const bake = (layer, h, strength, shade) => {
        const base = layer * n * 4;
        const s = strength * k;
        for (let y = 0; y < size; y++) {
            const row = y * size;
            const up = ((y - 1) & mask) * size;
            const dn = ((y + 1) & mask) * size;
            for (let x = 0; x < size; x++) {
                const i = row + x;
                const l = h[row + ((x - 1) & mask)];
                const r = h[row + ((x + 1) & mask)];
                const nx = (l - r) * s;
                const ny = (h[up + x] - h[dn + x]) * s;
                const il = 1 / Math.sqrt(nx * nx + ny * ny + 1);
                const cavity = Math.max(0, (l + r + h[up + x] + h[dn + x]) * 0.25 - h[i]);
                shade(i, x, y);
                const o = base + i * 4;
                relief[o] = (nx * il * 0.5 + 0.5) * 255;
                relief[o + 1] = (ny * il * 0.5 + 0.5) * 255;
                relief[o + 2] = out[3] * 255;
                relief[o + 3] = (1 - Math.min(0.5, cavity * 2)) * 255;
                color[o] = clamp(out[0], 0, 1) * 255;
                color[o + 1] = clamp(out[1], 0, 1) * 255;
                color[o + 2] = clamp(out[2], 0, 1) * 255;
                color[o + 3] = 255;
            }
        }
    };
    /** Copia a célula fotografada; sombra das cavidades = luminância abaixo da média. */
    const fromPhoto = (layer) => {
        const cell = PHOTO_CELLS.indexOf(layer);
        if (!photos || photos.cell !== size || cell < 0) return false;
        const base = layer * n * 4;
        let sum = 0;
        for (let y = 0; y < size; y++) {
            const from = ((Math.floor(cell / 4) * size + y) * size * 4 + (cell % 4) * size) * 4;
            const to = base + y * size * 4;
            color.set(photos.color.subarray(from, from + size * 4), to);
            relief.set(photos.relief.subarray(from, from + size * 4), to);
            for (let x = 0; x < size; x += 8) sum += photos.color[from + x * 4 + 1];
        }
        const mean = sum / (size * size / 8);
        for (let o = base; o < base + n * 4; o += 4) relief[o + 3] = 255 * clamp(0.35 + 0.65 * color[o + 1] / mean, 0.5, 1);
        return true;
    };
    const set = (r, g, b, rough) => { out[0] = r; out[1] = g; out[2] = b; out[3] = rough; };
    const rnd = seeded(0x9d0e);
    const grain = Float32Array.from({ length: n }, rnd);
    const fine = field(size, size >> 1, 3);
    const mid = field(size, 42, 5);
    const wide = field(size, 7, 8);
    const h = new Float32Array(n);

    // ---- asfalto: brita clara e escura presa no ligante, sem trincas repetidas no tile ----
    if (!fromPhoto(S.asphalt)) {
        const stone = field(size, Math.round(size / 3.2), 21);
        for (let i = 0; i < n; i++) h[i] = smoothstep(0.42, 0.72, stone[i]) * 0.8 + grain[i] * 0.2;
        bake(S.asphalt, h, 1.5, (i) => {
            const chip = smoothstep(0.62, 0.86, stone[i]) * (0.3 + grain[i] * 0.7);
            const v = 0.29 + (wide[i] - 0.5) * 0.035 + (mid[i] - 0.5) * 0.03 + chip * 0.15 - (1 - h[i]) * 0.045;
            set(v * 1.01, v, v * 0.985, 0.9 - chip * 0.16);
        });
    }

    // ---- concreto: poros, manchas largas e junta seca na borda da placa ----
    if (!fromPhoto(S.concrete)) {
        const pores = new Float32Array(n);
        for (let q = 0; q < 900 * k * k; q++) pores[Math.floor(rnd() * n)] = 0.5 + rnd() * 0.5;
        const e = Math.max(1, Math.round(2.4 * k));
        for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
            const i = y * size + x;
            const edge = Math.min(x, y, size - 1 - x, size - 1 - y);
            h[i] = 0.7 + fine[i] * 0.1 + grain[i] * 0.06 + (mid[i] - 0.5) * 0.1 - pores[i] * 0.3 - (edge < e ? 0.5 : 0);
        }
        bake(S.concrete, h, 1.7, (i) => {
            const v = 0.74 + (wide[i] - 0.5) * 0.09 + (mid[i] - 0.5) * 0.05 + (grain[i] - 0.5) * 0.045 - (h[i] < 0.45 ? 0.22 : 0);
            set(v, v * 0.985, v * 0.955, 0.86 + (mid[i] - 0.5) * 0.12);
        });
    }

    // ---- pedra portuguesa: lascas de 4 a 6 lados encaixadas à mão, junta de cimento de poucos
    // milímetros, cada uma com contorno, tom e caimento próprios ----
    {
        const cells = STONES;
        const count = cells * cells;
        const cx = new Float32Array(count);
        const cy = new Float32Array(count);
        const tone = new Float32Array(count);
        const tipX = new Float32Array(count);
        const tipY = new Float32Array(count);
        for (let i = 0; i < count; i++) {
            const row = Math.floor(i / cells);
            cx[i] = 0.5 + (row & 1) * 0.5 + (rnd() - 0.5) * 0.66;
            cy[i] = 0.5 + (rnd() - 0.5) * 0.52;
            tone[i] = rnd();
            tipX[i] = (rnd() - 0.5) * 0.3;
            tipY[i] = (rnd() - 0.5) * 0.3;
        }
        const wrap = (v) => ((v % cells) + cells) % cells;
        /** Valor linear 0..1 no byte sRGB que a placa de vídeo devolve intacto. */
        const encode = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
        const own = new Uint16Array(n);
        const dx = new Float32Array(n);
        const dy = new Float32Array(n);
        for (let y = 0; y < size; y++) {
            const v = (y / size) * cells;
            const rv = Math.floor(v);
            for (let x = 0; x < size; x++) {
                const i = y * size + x;
                // borda lascada: o contorno treme alguns milímetros
                const u = (x / size) * cells + (fine[i] - 0.5) * 0.07;
                const w = v + (mid[i] - 0.5) * 0.08;
                const cu = Math.floor(u);
                let d1 = 9, d2 = 9, id = 0, ox = 0, oy = 0;
                for (let b = -1; b <= 1; b++) {
                    const row = wrap(rv + b) * cells;
                    for (let a = -2; a <= 1; a++) {
                        const c = row + wrap(cu + a);
                        const ex = cu + a + cx[c] - u;
                        const ey = rv + b + cy[c] - w;
                        // distância reta com a pedra um pouco mais comprida que alta: lado quase sempre reto
                        const d = Math.sqrt(ex * ex * 0.74 + ey * ey * 1.28);
                        if (d < d1) { d2 = d1; d1 = d; id = c; ox = ex; oy = ey; } else if (d < d2) d2 = d;
                    }
                }
                const face = smoothstep(0.02, 0.1, d2 - d1);
                own[i] = id;
                dx[i] = ox;
                dy[i] = oy;
                h[i] = face * (0.72 + 0.05 * smoothstep(0.05, 0.3, d2 - d1) + ox * tipX[id] + oy * tipY[id] + (tone[id] - 0.5) * 0.12 + (fine[i] - 0.5) * 0.1);
            }
        }
        bake(S.mosaic, h, 1.5, (i) => {
            // abaixo de 0,4 é junta; o recorte da cor lê esse limite
            const joint = 1 - smoothstep(0.25, 0.6, h[i]);
            const v = lerp(0.58 + tone[own[i]] * 0.3 + (grain[i] - 0.5) * 0.08 + (fine[i] - 0.5) * 0.1, 0.24, joint);
            set(encode(v), encode(0.5 + clamp(dx[i], -1, 1) * 0.5), encode(0.5 + clamp(dy[i], -1, 1) * 0.5), lerp(0.44 + tone[own[i]] * 0.24, 0.95, joint));
        });
    }

    // ---- grama: folhas curtas deitadas em todas as direções, tufos e palha seca ----
    if (!fromPhoto(S.grass)) {
        h.fill(0);
        const hue = new Float32Array(n);
        const blades = 15000 * k * k;
        for (let q = 0; q < blades; q++) {
            let x = rnd() * size;
            let y = rnd() * size;
            const a = rnd() * Math.PI * 2;
            const len = (5 + rnd() * 10) * k;
            const top = 0.35 + rnd() * 0.65;
            const tint = rnd();
            const bend = (rnd() - 0.5) * 0.12;
            for (let s = 0; s < len; s++) {
                const i = (Math.floor(y) & mask) * size + (Math.floor(x) & mask);
                const v = top * (0.45 + 0.55 * (s / len));
                if (v > h[i]) { h[i] = v; hue[i] = tint; }
                x += Math.cos(a + bend * s);
                y += Math.sin(a + bend * s);
            }
        }
        bake(S.grass, h, 1.5, (i) => {
            const v = 0.4 + h[i] * 0.72 + (mid[i] - 0.5) * 0.14;
            const dry = Math.max(0, hue[i] - 0.86) * 4.4 + Math.max(0, wide[i] - 0.66) * 0.9;
            set(v * (0.47 + dry * 0.42 + hue[i] * 0.09), v * (0.68 + dry * 0.1), v * (0.25 + dry * 0.12), 0.9);
        });
    }

    // ---- areia: grão fino e batido, marolinhas de vento e pegadas já gastas ----
    if (!fromPhoto(S.sand)) {
        for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
            const i = y * size + x;
            h[i] = 0.5 + (wide[i] - 0.5) * 0.5 + (mid[i] - 0.5) * 0.13 + fine[i] * 0.05 + grain[i] * 0.045
                + Math.sin(Math.PI * 2 * ((y / size) * 15 + wide[i] * 1.6)) * 0.018;
        }
        for (let q = 0; q < 74; q++) {
            const cx = rnd() * size;
            const cy = rnd() * size;
            const a = rnd() * Math.PI * 2;
            const rx = (8 + rnd() * 6) * k;
            const ry = rx * (0.4 + rnd() * 0.12);
            const deep = 0.1 + rnd() * 0.16;
            const c = Math.cos(a);
            const s = Math.sin(a);
            const reach = Math.ceil(rx * 1.5);
            for (let j = -reach; j <= reach; j++) for (let i = -reach; i <= reach; i++) {
                const ex = (i * c + j * s) / rx;
                const ey = (j * c - i * s) / ry;
                const d = ex * ex + ey * ey;
                if (d > 2.2) continue;
                // cova com a borda levemente empurrada para fora
                const o = (Math.floor(cy + j) & mask) * size + (Math.floor(cx + i) & mask);
                h[o] += d < 1 ? -deep * (1 - d) ** 1.4 : 0.045 * Math.sin((d - 1) / 1.2 * Math.PI);
            }
        }
        bake(S.sand, h, 2.6, (i) => {
            const v = 0.735 + (h[i] - 0.5) * 0.11 + (grain[i] - 0.5) * 0.075 + (grain[i] > 0.986 ? 0.1 : grain[i] < 0.012 ? -0.17 : 0);
            set(v * 1.005, v * 0.905, v * 0.755, 0.94);
        });
    }

    // ---- reboco de muro: massa rugosa e escorridos ----
    if (!fromPhoto(S.plaster)) {
        const streak = field(size, 26, 61);
        for (let i = 0; i < n; i++) h[i] = 0.5 + (mid[i] - 0.5) * 0.3 + fine[i] * 0.18 + grain[i] * 0.1;
        bake(S.plaster, h, 1.4, (i, x, y) => {
            const drip = streak[(y >> 4) * size + x] - 0.5;
            const v = 0.86 + (wide[i] - 0.5) * 0.09 + drip * 0.05 + (grain[i] - 0.5) * 0.03;
            set(v, v * 0.99, v * 0.965, 0.88);
        });
    }

    // ---- telha capa-canal: 10 canais por 8 fiadas, limo nas fiadas mais úmidas ----
    if (!fromPhoto(TILE)) {
        const tone = Float32Array.from({ length: 80 }, rnd);
        for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
            const cu = (x / size) * 10;
            const rv = (y / size) * 8;
            h[y * size + x] = Math.sin((cu % 1) * Math.PI) ** 0.7 * 0.75 + (rv % 1) * 0.22;
        }
        bake(TILE, h, 3, (i, x, y) => {
            const rv = (y / size) * 8;
            const id = tone[Math.floor(rv) * 10 + Math.floor((x / size) * 10)];
            const moss = smoothstep(0.58, 0.85, wide[i] * 0.6 + mid[i] * 0.4);
            const v = (0.62 + h[i] * 0.5) * (0.8 + id * 0.34) * (rv % 1 < 0.1 ? 0.66 : 1) * (0.95 + grain[i] * 0.1);
            set(v * lerp(0.7, 0.44, moss), v * lerp(0.47, 0.4, moss), v * lerp(0.37, 0.31, moss), 0.84);
        });
    }

    // ---- tábuas do píer: 14 réguas por módulo, veio comprido e topo desencontrado ----
    if (!fromPhoto(PLANKS)) {
        const boards = 14;
        const tone = Float32Array.from({ length: boards }, rnd);
        const butt = Float32Array.from({ length: boards }, rnd);
        const gap = 0.05;
        for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
            const bu = (x / size) * boards;
            const b = Math.floor(bu);
            const f = bu - b;
            const end = Math.abs((y / size + butt[b]) % 1 - 0.5) * size;
            const veio = fine[(((y >> 4) + b * 37) & mask) * size + x] * 0.6 + grain[(((y >> 5) + b * 11) & mask) * size + x] * 0.4;
            h[y * size + x] = (f < gap || f > 1 - gap ? 0 : 0.72) + (end < 1.5 * k ? -0.6 : 0) + veio * 0.2;
        }
        bake(PLANKS, h, 1.6, (i, x) => {
            const b = Math.floor((x / size) * boards);
            const v = (h[i] < 0.4 ? 0.25 : 0.62 + (h[i] - 0.8) * 1.1) * (0.82 + tone[b] * 0.3) * (0.92 + wide[i] * 0.16);
            // ipê tomado pela maresia: cinza prateado com fundo castanho
            set(v * 0.94, v * 0.82, v * 0.68, 0.8);
        });
    }

    // ---- rocha: só pela foto; sem ela, o reboco faz as vezes da superfície áspera ----
    if (!fromPhoto(ROCK)) {
        for (let i = 0; i < n; i++) h[i] = 0.5 + (mid[i] - 0.5) * 0.7 + fine[i] * 0.25 + grain[i] * 0.1;
        bake(ROCK, h, 2.6, (i) => {
            const v = 0.45 + (mid[i] - 0.5) * 0.2 + (grain[i] - 0.5) * 0.12;
            set(v * 1.08, v * 0.98, v * 0.88, 0.8);
        });
    }
    photos = null;

    const pack = (data, srgb) => {
        const t = new THREE.DataArrayTexture(data, size, size, LAYERS);
        t.format = THREE.RGBAFormat;
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.magFilter = THREE.LinearFilter;
        t.minFilter = THREE.LinearMipmapLinearFilter;
        t.generateMipmaps = true;
        t.anisotropy = 8;
        t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        t.needsUpdate = true;
        return t;
    };
    return { color: pack(color, true), relief: pack(relief, false) };
}

const n2 = (v) => v.toFixed(3);
const lane = (ZONES.roadN[1] - ZONES.roadN[0]) / 3;
/**
 * Máscaras lineares, geradas uma única vez. R cobre 52 m × uma pista com remendos
 * de asfalto e juntas seladas com piche. G cobre 18 m × uma faixa com a marcação
 * do ponto de ônibus. Mesma textura para as duas mãos. Os mipmaps seguram as linhas
 * finas quando vistas de longe no sentido da pista.
 */
function asphaltMasks() {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#000';
    g.fillRect(0, 0, c.width, c.height);
    const rnd = seeded(350);
    g.scale(c.width / 52, c.height / (lane * 3));
    g.lineJoin = 'round';
    g.lineCap = 'round';
    // Bordas serradas do recape, com selante mais escuro em volta.
    for (const [x, z, w, h] of [[1, 0.4, 2.3, 0.7], [8, 4.1, 4.5, 1.4], [18, 8, 1.5, 0.85], [27, 1.7, 2.6, 1.05], [41, 5.8, 0.8, 3.35]]) {
        g.beginPath();
        for (const [u, v, dx, dz] of [[x, z, w, 0], [x + w, z, 0, h], [x + w, z + h, -w, 0], [x, z + h, 0, -h]]) {
            const n = Math.ceil(Math.abs(dx + dz) * 6);
            for (let i = 0; i < n; i++) g.lineTo(u + dx * i / n + rnd() * 0.06, v + dz * i / n + rnd() * 0.06);
        }
        g.closePath();
        g.fillStyle = 'rgba(255,0,0,0.45)';
        g.fill();
        g.strokeStyle = '#f00';
        g.lineWidth = 0.045;
        g.stroke();
    }
    // A leitura é da esquerda (outra faixa) para a direita (guia).
    g.globalCompositeOperation = 'lighter';
    g.setTransform(c.width / 18, 0, 0, c.height / lane, 0, 0);
    g.strokeStyle = '#0f0';
    g.lineWidth = 0.14;
    g.beginPath();
    g.moveTo(0.14, lane - 0.12);
    g.lineTo(0.14, 0.28);
    g.lineTo(17.86, 0.28);
    g.lineTo(17.86, lane - 0.12);
    g.stroke();
    g.translate(9, 1.73);
    g.rotate(Math.PI / 2);
    g.scale(0.01, 0.055);
    g.fillStyle = '#0f0';
    g.font = '900 70px Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('ÔNIBUS', 0, 4, 220);
    const t = new THREE.CanvasTexture(c);
    t.flipY = false;
    t.wrapS = THREE.RepeatWrapping;
    t.anisotropy = 4;
    return t;
}

const PAINT = /* glsl */ `
float bandAt(float d, float half_, float aa) {
    // Cobertura da faixa dentro do pixel: no horizonte uma linha fina deve sumir,
    // não se alargar até ocupar uma fração fixa da tela.
    return (1.0 - smoothstep(half_ - aa, half_ + aa, abs(d))) * min(1.0, 2.0 * half_ / aa);
}
/**
 * Seta de seguir em frente (5 m, como nas pistas da avenida): ponta em a = 0, haste até 5.
 * a corre contra o trânsito; b é a distância ao meio da faixa.
 */
float laneArrow(float a, float b, float aa) {
    float head = bandAt(a - 0.95, 0.95, aa) * (1.0 - smoothstep(-aa, aa, abs(b) - a * 0.24));
    return max(head, bandAt(a - 3.4, 1.6, aa) * bandAt(b, 0.09, aa));
}
/** Motocicleta de perfil, 1,6 m de largura por 2,2 m no sentido da pista. */
float motoMark(float a, float b, float aa) {
    float rings = bandAt(length(vec2((a - 1.55) * 0.62, abs(b) - 0.52)) - 0.22, 0.05, aa);
    float body = bandAt(a - 1.15, 0.16, aa) * bandAt(b + 0.05, 0.42, aa);
    float fork = bandAt(b - 0.52 + (1.55 - a) * 0.24, 0.05, aa) * bandAt(a - 1.0, 0.55, aa);
    float bar = bandAt(a - 0.48, 0.08, aa) * bandAt(b - 0.18, 0.16, aa);
    return max(max(rings, body), max(fork, bar));
}
/** Cobertura da tinta branca. Desgaste vem do grão da brita; edge são os metros até a faixa. */
float roadPaint(vec3 p, int code, float wear, float edge) {
    float ax = fwidth(p.x) + 0.004;
    float az = fwidth(p.z) + 0.004;
    float k = 0.0;
    if (code == 9) {
        float d = min(abs(p.x - ${n2(PLACES.anaCosta.x - 5)}), abs(p.x - ${n2(PLACES.anaCosta.x + 5)}));
        k = bandAt(d, 0.07, ax) * bandAt(fract(p.z / 6.0) - 0.25, 0.25, az / 6.0);
    } else {
        float base = p.z < ${n2(ZONES.median[0])} ? ${n2(ZONES.roadN[0])} : ${n2(ZONES.roadS[0])};
        float q = p.z - base;
        if (code == 18) {
            // retenção de 40 cm, linhas contínuas nos últimos 18 m e uma seta por pista
            // no semáforo, mais uma linha e a área de espera das motos, de 3,5 m, entre as duas
            float af = fwidth(edge) + 0.004;
            float box = step(50.0, edge);
            edge -= 100.0 * box;
            float line = 1.6 + ${n2(MOTO_BOX)} * box;
            float inside = step(0.3, q) * step(q, ${n2(lane * 3 - 0.3)});
            float solid = max(bandAt(q - ${n2(lane)}, 0.065, az), bandAt(q - ${n2(lane * 2)}, 0.065, az));
            float across = (fract(q / ${n2(lane)}) - 0.5) * ${n2(lane)};
            k = max(max(bandAt(edge - 1.6, 0.2, af), bandAt(edge - line, 0.2, af)) * inside, solid * step(line + 0.2, edge) * max(step(edge, 18.0), bandAt(fract(p.x / 7.0) - 0.25, 0.25, ax / 7.0)));
            // Não há seta de seguir em frente sobre as vagas à direita.
            float driving = p.z < ${n2(ZONES.median[0])} ? step(${n2(lane)}, q) : step(q, ${n2(lane * 2)});
            k = max(k, laneArrow(edge - line - 6.4, across, max(af, az)) * driving);
            k = max(k, box * motoMark(edge - 2.5, across * (p.z < ${n2(ZONES.median[0])} ? 1.0 : -1.0), max(af, az)) * driving);
        }
        else if (code == 6) k = bandAt(fract(q / 0.98) - 0.25, 0.25, az / 0.98) * step(0.35, q) * step(q, ${n2(lane * 3 - 0.35)});
        else {
            float dash = bandAt(fract(p.x / 7.0) - 0.25, 0.25, ax / 7.0);
            k = max(bandAt(q - ${n2(lane)}, 0.065, az), bandAt(q - ${n2(lane * 2)}, 0.065, az)) * dash;
        }
    }
    return k * smoothstep(0.02, 0.5, wear);
}`;

let textures = null;
/** Cor e relevo em array, também para quem veste rocha fora do chão (hills.js). */
export const groundArrays = (size = photos?.cell ?? 512) => (textures ||= groundTextures(size));
export const ROCK_LAYER = ROCK;

export function groundMaterial(size, uTime) {
    const tex = groundArrays(size);
    const masks = asphaltMasks();
    const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, envMapIntensity: 0.95 });
    m.name = 'orlaGround';
    m.onBeforeCompile = (sh) => {
        sh.uniforms.uColor = { value: tex.color };
        sh.uniforms.uAsphalt = { value: masks };
        sh.uniforms.uRelief = { value: tex.relief };
        sh.uniforms.uSandTime = uTime;
        sh.uniforms.uWear = { value: wearTexture() };
        sh.uniforms.uNight = night;
        sh.uniforms.uWetRoad = wetGround;
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nattribute vec2 aUv;\nattribute vec4 aGround;\nattribute float aCz;\nvarying vec4 vGround;\nvarying vec3 vWp;\nvarying vec3 vCp;\nvarying vec2 vGuv;')
            .replace('#include <begin_vertex>', `#include <begin_vertex>
                vGround = vec4(aGround.rgb, aGround.a * 255.0);
                vGuv = aUv;
                vWp = (modelMatrix * vec4(position, 1.0)).xyz;
                vCp = vec3(vWp.x, vWp.y, aCz);`)
            // caminhos, canteiros e mosaico assentam sobre a grama: folga de profundidade ao longe
            .replace('#include <project_vertex>', `#include <project_vertex>
                if (vGround.a > 11.5 && vGround.a < 12.5 || vGround.a > 9.5 && vGround.a < 10.5 || vGround.a > 1.5 && vGround.a < 2.5) gl_Position.z -= 0.00006 * gl_Position.w;`);
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', `#include <common>
                uniform highp sampler2DArray uColor;
                uniform sampler2D uAsphalt;
                uniform highp sampler2DArray uRelief;
                uniform float uSandTime;
                uniform float uWetRoad;
                ${SWASH_GLSL}
                uniform float uNight;
                varying vec4 vGround;
                varying vec3 vWp;
                varying vec3 vCp;
                varying vec2 vGuv;
                int groundCode;
                vec4 relief;
                float groundBump, groundWet, groundGloss;
                ${GROUND_WEAR}
                ${STONE_WEAR}
                ${PAINT}
                ${WASH_GLSL}`)
            .replace('#include <map_fragment>', `
                groundCode = int(vGround.a + 0.5);
                int layer = groundCode < 6 ? groundCode : (groundCode == 6 || groundCode == 9 || groundCode == 18) ? 0 : groundCode == 19 ? 2
                    : groundCode == 13 || groundCode == 14 || groundCode == 17 ? 5 : groundCode == 15 ? 6 : groundCode == 16 ? 7 : 1;
                // telha e tábua da foto trazem menos peças por módulo que o desenho da malha
                // grama, areia e pista medem no mundo: não esticam onde a faixa real alarga
                vec2 guv = groundCode == 19 ? vWp.xz / 5.4 : layer == 3 ? vWp.xz / 4.0 : layer == 4 ? vWp.xz / 3.6 : layer == 0 ? vWp.xz / 5.0
                    : vGuv * (layer == 6 ? 0.4 : layer == 7 ? 2.4 : 1.0);
                vec3 at = vec3(guv, float(layer));
                relief = texture(uRelief, at);
                vec3 base = texture(uColor, at).rgb;
                groundBump = 0.55;
                groundWet = 0.0;
                groundGloss = 0.0;
                wearH = 0.0;
                vec4 worn4 = ruin(vWp.xz);
                // superfícies largas: segunda leitura girada e ampliada apaga a repetição
                float macro = 1.0;
                if (layer == 0 || layer == 3 || layer == 4) {
                    vec3 far = texture(uColor, vec3(guv.yx * 0.173 + 0.31, float(layer))).rgb;
                    vec3 wide = texture(uColor, vec3(guv * 0.031 + 0.67, float(layer))).rgb;
                    vec3 mean = layer == 0 ? vec3(0.12, 0.118, 0.113) : layer == 3 ? vec3(0.144, 0.21, 0.04) : vec3(0.5, 0.414, 0.291);
                    base *= mix(vec3(1.0), clamp(far * wide / (mean * mean), 0.4, 1.9), layer == 4 ? 0.5 : layer == 0 ? 0.2 : 0.45);
                }
                base *= vGround.rgb;`)
            .replace('#include <color_fragment>', `
                if (layer == 0) {
                    vec3 cut = utilityCut(vWp.xz);
                    vec3 bed = vec3(0.2, 0.185, 0.165) * (0.45 + 1.3 * texture(uWear, vWp.xz / 0.9).r);
                    base *= 1.0 + (worn4.w - 0.5) * 0.16;
                    base = mix(base, base * mix(0.76, 1.16, cut.z), cut.x * 0.8) * (1.0 - 0.35 * cut.y);
                    base = mix(base * (1.0 - 0.62 * worn4.y), bed, worn4.z);
                    wearH -= worn4.z * 0.035 + worn4.y * 0.006 - cut.x * 0.004;
                    float wear = relief.a * 1.2 - 0.3 + base.r * 2.0;
                    float paint = roadPaint(vCp, groundCode, wear, vGuv.x);
                    float yellow = 0.0;
                    if (vCp.z > ${n2(ZONES.roadN[0] - 0.1)} && vCp.z < ${n2(ZONES.roadS[1] + 0.1)} && (vCp.z < ${n2(ZONES.roadN[1] + 0.02)} || vCp.z > ${n2(ZONES.roadS[0] - 0.02)})) {
                        // Metros da esquerda à direita de quem dirige nas duas mãos.
                        bool west = vCp.z < ${n2(ZONES.median[0])};
                        float q = west ? ${n2(ZONES.roadN[1])} - vCp.z : vCp.z - ${n2(ZONES.roadS[0])};
                        float offset = west ? 21.0 : 0.0;
                        float tar = texture(uAsphalt, vec2((vCp.x + offset) / 52.0, q / ${n2(lane * 3)})).r;
                        // Trilha polida dos pneus, borracha acumulada antes da retenção e sarjeta.
                        float across = fract(q / ${n2(lane)}) - 0.5;
                        float tyre = (abs(across) - 0.24) * 11.5;
                        float track = exp(-tyre * tyre) * (1.0 - 0.5 * tar);
                        float brake = groundCode == 18 ? 1.0 - smoothstep(1.8, 16.0, mod(vGuv.x, 100.0)) : 0.0;
                        float oil = exp(-across * across * 81.0);
                        float gutter = 1.0 - smoothstep(0.0, 0.5, min(q, ${n2(lane * 3)} - q));
                        base *= 1.0 + track * (0.1 - brake * 0.29) - oil * 0.13 - gutter * 0.28 - tar * 0.38;
                        groundGloss = track * 0.12 + tar * 0.08;
                        if (vGuv.y >= 0.0) {
                            float bay = q / ${n2(lane)} - 2.0;
                            yellow = texture(uAsphalt, vec2(vGuv.y, bay)).g * step(0.0, bay);
                        }
                        // A tinta perde cobertura primeiro sob as rodas.
                        paint *= 1.0 - track * 0.23 - tar * 0.42;
                    }
                    paint *= (1.0 - worn4.z) * (1.0 - cut.x * 0.9) * (1.0 - worn4.y * 0.8) * (1.0 - 0.4 * worn4.x * smoothstep(0.45, 0.7, worn4.w));
                    base = mix(base, vec3(0.72, 0.715, 0.68), paint * 0.9);
                    base = mix(base, vec3(0.94, 0.56, 0.045), yellow * smoothstep(0.02, 0.5, wear) * 0.9);
                    groundGloss = max(groundGloss, max(paint, yellow) * 0.14);
                } else if (groundCode == 19) {
                    // calçada dos prédios: pedra preta e branca, ladrilho e piso tátil (ver cityPaving)
                    int look = int(vGuv.x + 0.5);
                    float aa = max(fwidth(vWp.x), fwidth(vWp.z)) * 0.8 + 0.004;
                    if (look == 4) {
                        // piso tátil de alerta: placa de 25 cm com 25 bolachas em relevo
                        vec2 q = fract(vWp.xz / 0.05) - 0.5;
                        float dots = (1.0 - smoothstep(0.2, 0.32, length(q))) * (1.0 - smoothstep(0.01, 0.035, aa));
                        base = vec3(0.52, 0.3, 0.035) * (0.82 + dots * 0.32) * mix(1.0, base.r / 0.72, 0.5);
                        groundBump = 0.2;
                    } else if (look == 3) {
                        // ladrilho hidráulico de 20 cm, nove gomos por peça
                        vec2 t = vWp.xz / 0.2;
                        vec2 e = abs(fract(t) - 0.5);
                        vec2 g = abs(fract(t * 3.0) - 0.5);
                        float sharp = 1.0 - smoothstep(0.02, 0.06, aa);
                        float joint = max(smoothstep(0.47, 0.49, max(e.x, e.y)), smoothstep(0.4, 0.48, max(g.x, g.y)) * 0.55) * sharp;
                        float piece = fract(sin(dot(floor(t), vec2(12.9898, 78.233))) * 43758.5453);
                        vec2 lot = texture(uRelief, vec3(vWp.xz * 0.13, 1.0)).ab;
                        base = vec3(0.4, 0.375, 0.335) * (0.9 + 0.14 * piece * sharp) * (0.72 + 0.34 * lot.x) * (1.0 - 0.45 * joint);
                        // peça trincada e peça que saiu e virou cimento
                        float gone = step(0.965, wearHash(floor(t) + 0.5)) * worn4.x * sharp;
                        base *= (1.0 - 0.5 * worn4.y) * (0.9 + 0.2 * worn4.w);
                        base = mix(base, vec3(0.3, 0.29, 0.27) * (0.7 + 0.5 * lot.y), max(gone, worn4.z));
                        wearH -= gone * 0.012 + worn4.z * 0.012 + worn4.y * 0.003;
                        groundBump = 0.25;
                    } else {
                        vec2 toStone = (base.gb / max(vGround.gb, vec2(0.01)) * 2.0 - 1.0) * (${n2(5.4 / STONES)});
                        vec2 q = vec2(vWp.x, vCp.z - (${n2((ZONES.cityWalk[0] + ZONES.cityWalk[1]) / 2)})) + toStone * (1.0 - smoothstep(0.012, 0.05, aa));
                        float ink;
                        if (look == 0) {
                            // onda: faixas de 62 cm acompanhando um seno de 3,4 m
                            float w = (q.y + 0.42 * sin(q.x * 1.848)) / 1.24;
                            ink = bandAt(fract(w) - 0.5, 0.25, aa / 1.24);
                        } else if (look == 1) {
                            // Praça da Independência: duas faixas pretas e círculos entre elas
                            float ring = length(vec2(mod(q.x, 2.9) - 1.45, q.y));
                            ink = max(bandAt(abs(q.y) - 1.72, 0.16, aa), max(bandAt(ring - 0.86, 0.13, aa), 1.0 - smoothstep(0.34 - aa, 0.34 + aa, ring)));
                        } else {
                            // moldura e losangos vazados
                            float dia = abs(mod(q.x, 2.2) - 1.1) + abs(q.y);
                            ink = max(bandAt(abs(q.y) - 1.86, 0.07, aa), max(bandAt(dia - 0.86, 0.1, aa), 1.0 - smoothstep(0.24 - aa, 0.24 + aa, dia)));
                        }
                        ink = mix(ink, look == 0 ? 0.5 : 0.24, smoothstep(0.35, 0.9, aa));
                        float tone = base.r / 0.72;
                        float seam = (1.0 - smoothstep(0.3, 0.46, base.r / max(vGround.r, 0.01))) * (1.0 - smoothstep(0.01, 0.04, aa));
                        base = mix(vec3(0.6, 0.582, 0.54), vec3(0.062, 0.064, 0.068), ink) * mix(1.0, tone, 0.8);
                        base = mix(base, vec3(0.27, 0.25, 0.215), seam * 0.8) * vGround.r;
                        base = looseStones(base, vWp.xz + toStone, worn4, aa);
                        groundBump = 0.55;
                    }
                } else if (layer == 2) {
                    // calçadão de Santos, conferido em foto: faixas ao comprido, uma vermelha de círculos
                    // brancos e uma branca de círculos vermelhos, em quadros de canto redondo, defasadas
                    // meio quadro. Quem separa os quadros é um filete da cor da faixa vizinha.
                    // O desenho é avaliado no centro de cada pedra: nenhuma sai meio branca, meio vermelha.
                    vec2 toStone = (base.gb / max(vGround.gb, vec2(0.01)) * 2.0 - 1.0) * (${n2(5.4 / STONES)});
                    float aa = max(fwidth(vWp.x), fwidth(vWp.z)) * 0.8 + 0.004;
                    bool beach = vCp.z > 20.0;
                    // y a partir da beira: da areia para o jardim no passeio, da ciclovia para a rua na calçada
                    vec2 q = vCp.z < -1000.0 ? vWp.xz : vec2(vWp.x, beach ? ${n2(ZONES.wall)} - vCp.z : ${n2(ZONES.walk[1])} - vCp.z);
                    q += toStone * vec2(1.0, vCp.z < -1000.0 ? 1.0 : -1.0) * (1.0 - smoothstep(0.012, 0.05, aa));
                    vec2 size = beach ? vec2(3.1, 2.1) : vec2(2.7, 1.5);
                    float row = (q.y - (beach ? 0.3 : -0.75)) / size.y;
                    float band = floor(row);
                    float whiteBand = mod(band, 2.0);
                    vec2 m = vec2(mod(q.x + whiteBand * size.x * 0.5, size.x) - size.x * 0.5, (row - band - 0.5) * size.y);
                    vec2 e = abs(m) - (size * 0.5 - vec2(0.3, 0.24));
                    float panel = length(max(e, 0.0)) + min(max(e.x, e.y), 0.0) - 0.24;
                    vec2 r = beach ? vec2(0.56, 0.6) : vec2(0.45, 0.42);
                    float disc = (length(m / r) - 1.0) * r.y;
                    float own = smoothstep(aa, -aa, panel) * smoothstep(-aa, aa, disc);
                    float white = mix(1.0 - own, own, whiteBand);
                    float cement = 0.0;
                    if (beach) {
                        white = max(white, smoothstep(aa, -aa, q.y - 0.3));
                        // tira de cimento entre o mosaico e a guia do jardim
                        cement = smoothstep(-aa, aa, ${n2(ZONES.wall)} - vCp.z - 4.5);
                    }
                    // muito longe o desenho vira a cor média
                    white = mix(white, beach ? 0.54 : 0.5, smoothstep(0.5, 1.4, aa));
                    float tone = base.r / 0.72;
                    float seam = (1.0 - smoothstep(0.3, 0.46, base.r / max(vGround.r, 0.01))) * (1.0 - smoothstep(0.01, 0.04, aa));
                    float chip = fract(relief.b * 37.0);
                    vec3 stoneRed = mix(vec3(0.245, 0.118, 0.086), vec3(0.37, 0.212, 0.158), chip);
                    vec3 stoneWhite = mix(vec3(0.56, 0.545, 0.505), vec3(0.68, 0.65, 0.58), chip);
                    base = mix(stoneRed, stoneWhite, white) * mix(1.0, tone, 0.8);
                    base = mix(base, vec3(0.31, 0.277, 0.228) * (0.75 + 0.4 * texture(uWear, vWp.xz / 0.9).r), seam * 0.85) * vGround.r;
                    base = looseStones(base, vWp.xz + toStone, worn4, aa);
                    groundBump = 0.38;
                    if (cement > 0.0) {
                        vec3 slab = vec3(0.46, 0.42, 0.35) * (0.72 + 0.36 * texture(uWear, vWp.xz / 2.3).r) * (0.86 + 0.2 * texture(uWear, vWp.xz / 0.37).r);
                        slab *= 1.0 - 0.4 * worn4.y;
                        float kerb = smoothstep(-0.01, 0.01, ${n2(ZONES.wall)} - vCp.z - 5.62);
                        slab = mix(slab, vec3(0.36, 0.17, 0.14) * (0.7 + 0.5 * worn4.x), kerb);
                        base = mix(base, slab, cement);
                        groundBump = mix(0.55, 0.0, cement);
                        relief.a = mix(relief.a, 0.92, cement);
                        wearH = mix(wearH, -0.004 * worn4.y, cement);
                    }
                } else if (layer == 3) {
                    // gramado aparado: verde-oliva, com manchas secas largas
                    float dry = smoothstep(0.35, 0.8, texture(uRelief, vec3(vWp.xz * 0.021 + 0.4, 3.0)).a);
                    base = mix(vec3(dot(base, vec3(0.3, 0.6, 0.1))), base, 0.82) * mix(vec3(0.94, 0.96, 0.9), vec3(1.26, 1.1, 0.92), dry * 0.55);
                    // terra à mostra onde se pisa, tufos de mato e pontas queimadas
                    vec4 near = texture(uWear, vWp.xz / 5.3), sod = texture(uWear, vWp.zx / 17.9 + 0.2);
                    float bald = smoothstep(0.8, 0.96, sod.r + (near.r - 0.5) * 0.5 + (relief.a - 0.75) * 0.3);
                    float tuft = texture(uWear, vWp.xz / 3.1 + 0.5).b * (1.0 - bald);
                    vec3 earth = vec3(0.27, 0.19, 0.115) * (0.6 + 0.75 * near.r);
                    base = mix(base, vec3(0.115, 0.2, 0.03) * (0.6 + 0.9 * relief.a), tuft * 0.6);
                    base = mix(base, base * vec3(1.5, 1.22, 0.8), smoothstep(0.55, 0.85, near.r) * 0.4);
                    base = mix(base, earth, bald * 0.82);
                    wearH += tuft * 0.03 - bald * 0.018;
                    groundBump = 0.85;
                }
                else if (layer == 4) {
                    float sw = orlaSwash(vWp.x, uSandTime) * 0.6;
                    float n = sin(vWp.x * 0.071) * 1.4 + sin(vWp.x * 0.193 + 1.0) * 0.85 + sin(vWp.x * 0.53) * 0.32;
                    float h = vWp.y - n * 0.024 - sw * 0.45;
                    // faixa úmida compacta + lâmina recém-lavada que espelha o céu
                    groundWet = 1.0 - smoothstep(0.1, 0.6, h);
                    float mirror = 1.0 - smoothstep(0.02, 0.24, h);
                    // linha de detrito da maré alta: conchinhas e folhas
                    float wrack = exp(-pow((h - 0.62) * 16.0, 2.0)) * (0.35 + 0.65 * step(0.62, relief.b * 0.2 + fract(sin(dot(floor(vWp.xz * 7.0), vec2(12.9, 78.2))) * 43758.5)));
                    // bege medido em fotos da praia ao sol: sRGB 187 172 145 na areia fofa
                    base *= vec3(0.93, 0.825, 0.7);
                    base = mix(base, vec3(0.19, 0.15, 0.1), wrack * 0.34);
                    // junto à mureta a areia fica solta e mais clara
                    base *= 1.0 + 0.1 * (1.0 - smoothstep(${n2(ZONES.sandTop)}, ${n2(ZONES.sandTop + 23)}, vCp.z));
                    base *= mix(vec3(1.0), vec3(0.4, 0.385, 0.375), groundWet);
                    groundBump = 1.05 * (1.0 - groundWet * 0.9);
                    groundGloss = max(groundWet * groundWet * 0.76, mirror * 0.94);
                } else if (groundCode == 7) {
                    float edge = min(abs(vCp.z - ${n2(ZONES.bike[0])}), abs(vCp.z - ${n2(ZONES.bike[1])}));
                    float aa = fwidth(vCp.z) + 0.004;
                    float mid = abs(vCp.z - ${n2((ZONES.bike[0] + ZONES.bike[1]) / 2)});
                    float tyre = exp(-pow((mid - 0.72) * 3.6, 2.0));
                    // piso rosado desbotado de sol, cinza onde a roda gastou; nas travessias, tinta
                    // mais nova e a zebra do pedestre
                    float red = step(0.95, vGround.r);
                    float bare = tyre * 0.3 + smoothstep(0.45, 0.95, relief.a) * 0.22;
                    float fade = clamp(bare * 0.9 + (worn4.w - 0.4) * 0.5 + (texture(uWear, vWp.xz / 13.7).r - 0.5) * 0.7, 0.0, 1.0);
                    vec3 road = mix(vec3(0.42, 0.205, 0.165), vec3(0.37, 0.31, 0.265), fade) * (0.7 + 0.75 * base.r);
                    base = mix(road, mix(vec3(0.33, 0.082, 0.078) * (0.6 + 0.9 * base.r), road * 1.6, bare * 0.65), red);
                    float worn = smoothstep(0.3, 0.75, relief.a);
                    // guia de concreto rente ao piso
                    base = mix(base, vec3(0.42, 0.385, 0.33) * (0.6 + 0.9 * base.r / 0.4 * 0.4), 1.0 - smoothstep(0.11 - aa, 0.11 + aa, edge));
                    float dash = bandAt(fract(vWp.x / 4.0) - 0.275, 0.275, (fwidth(vWp.x) + 0.004) / 4.0);
                    base = mix(base, vec3(0.78, 0.55, 0.06), bandAt(mid, 0.05, aa) * dash * 0.95 * worn * (1.0 - red * step(abs(vGuv.x), 2.2)));
                    float zebra = red * bandAt(vGuv.x, 1.5, fwidth(vGuv.x) + 0.004) * bandAt(fract((vCp.z - ${n2(ZONES.bike[0])}) / 0.75) - 0.5, 0.27, aa / 0.75);
                    base = mix(base, vec3(0.74, 0.72, 0.66), zebra * 0.92 * worn);
                    base *= (1.0 - 0.45 * worn4.y) * (0.92 + 0.15 * worn4.w);
                    base = mix(base, vec3(0.2, 0.18, 0.16) * (0.6 + 0.8 * worn4.w), worn4.z);
                    wearH -= worn4.z * 0.016 + worn4.y * 0.005;
                    groundBump = 0.3;
                    groundGloss = tyre * 0.06;
                } else if (groundCode == 11) {
                    // calha: limo até a marca da maré e escorridos
                    float slime = 1.0 - smoothstep(0.92, 1.3 + (base.r - 0.5) * 0.9, vWp.y);
                    base = mix(base, base * vec3(0.4, 0.45, 0.28), slime * 0.8);
                    groundGloss = slime * 0.4;
                } else if (groundCode == 14) {
                    // cantaria: blocos de 1,15 × 0,46 m contrafiados, cada um com seu tom
                    vec3 fn = abs(cross(dFdx(vWp), dFdy(vWp)));
                    vec2 q = vec2(fn.x > fn.z ? vWp.z : vWp.x, vWp.y) / vec2(1.15, 0.46);
                    float course = floor(q.y);
                    q.x += 0.5 * mod(course, 2.0);
                    vec2 e = abs(fract(q) - 0.5);
                    vec2 aa = fwidth(q) + 0.002;
                    float sharp = 1.0 - smoothstep(0.08, 0.42, max(aa.x, aa.y));
                    float joint = max(smoothstep(0.488 - aa.x, 0.488 + aa.x, e.x), smoothstep(0.47 - aa.y, 0.47 + aa.y, e.y));
                    float block = fract(sin(dot(vec2(floor(q.x), course), vec2(12.9898, 78.233))) * 43758.5453);
                    base *= mix(1.0, (0.86 + 0.24 * block) * (1.0 - 0.36 * joint), sharp);
                    groundBump = 0.7;
                } else if (groundCode == 1) {
                    // junta de dilatação da placa de concreto, com encardido em volta
                    vec2 e = 0.5 - abs(fract(vGuv) - 0.5);
                    vec2 aa = fwidth(vGuv) + 0.0006;
                    float d = min(e.x / aa.x, e.y / aa.y);
                    float near = 1.0 - smoothstep(0.004, 0.03, max(aa.x, aa.y));
                    base *= 1.0 - (1.0 - smoothstep(0.6, 1.8, d)) * 0.5 * near - exp(-min(e.x, e.y) * 60.0) * 0.1;
                    // trinca com mato, mancha e canto quebrado
                    float weed = worn4.y * smoothstep(0.5, 0.75, texture(uWear, vWp.xz / 2.3).r);
                    base *= (1.0 - 0.45 * worn4.y) * (0.9 + 0.18 * worn4.w);
                    base = mix(base, vec3(0.1, 0.16, 0.035), weed * 0.45);
                    base = mix(base, vec3(0.25, 0.21, 0.165) * (0.6 + 0.8 * worn4.w), worn4.z * 0.85);
                    wearH -= worn4.y * 0.006 + worn4.z * 0.014;
                } else if (groundCode == 15) groundBump = 1.0;
                else if (groundCode == 16) groundBump = 0.7;
                else if (groundCode == 13) {
                    // parede pintada: a massa aparece menos que no muro cru
                    base = mix(vGround.rgb * 0.7, base, 0.45);
                    groundBump = 0.3;
                } else if (groundCode == 17) {
                    // bossagem pintada: fiadas de 0,42 m com junta rebaixada, blocos de 1,3 m
                    vec3 fn = abs(cross(dFdx(vWp), dFdy(vWp)));
                    vec2 q = vec2(fn.x > fn.z ? vWp.z : vWp.x, vWp.y) / vec2(1.3, 0.42);
                    q.x += 0.5 * mod(floor(q.y), 2.0);
                    vec2 e = abs(fract(q) - 0.5);
                    vec2 aa = fwidth(q) + 0.002;
                    float sharp = 1.0 - smoothstep(0.1, 0.5, max(aa.x, aa.y));
                    float joint = max(smoothstep(0.492 - aa.x, 0.492 + aa.x, e.x) * 0.7, smoothstep(0.462 - aa.y, 0.462 + aa.y, e.y));
                    base = mix(vGround.rgb * 0.92, base, 0.3) * (1.0 - 0.3 * joint * sharp);
                    groundBump = 0.25;
                } else if (groundCode == 5) groundBump = 0.4;
                // Superfícies porosas escurecem e o relevo ainda aparece nas zonas
                // altas. A água nos sulcos reduz a rugosidade e reflete o céu.
                if (uWetRoad > .005 && (layer <= 2 || groundCode == 12)) {
                    float puddle = texture(uColor, vec3(vWp.xz * .062, 3.)).g;
                    float pooled = smoothstep(.1, .24, puddle + .075 * (1. - relief.a));
                    float wash = uWetRoad * (.58 + .42 * pooled);
                    base *= 1. - wash * .49;
                    groundGloss = mix(groundGloss, .91, wash);
                    groundBump *= 1. - wash * .73;
                }
                diffuseColor.rgb = groundCode == 8 ? vGround.rgb : base;`)
            .replace('#include <roughnessmap_fragment>', `
                float roughnessFactor = groundCode == 8 ? 0.36 : mix(mix(max(relief.b, 0.8), relief.b, min(1.0, uWetRoad * 2.0)), 0.05, groundGloss);`)
            .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = groundCode == 8 ? 0.8 : 0.0;')
            .replace('#include <normal_fragment_maps>', `
                {
                    // relevo do desgaste (altura em metros) direto das derivadas na tela
                    vec3 px = dFdx(vWp), py = dFdy(vWp), wn = (vec4(normal, 0.0) * viewMatrix).xyz;
                    vec3 r1 = cross(py, wn), r2 = cross(wn, px);
                    float det = dot(px, r1);
                    vec3 grad = sign(det) * (dFdx(wearH) * r1 + dFdy(wearH) * r2);
                    float seen = 1.0 - smoothstep(0.01, 0.06, length(px));
                    normal = normalize((viewMatrix * vec4(abs(det) * wn - grad * seen, 0.0)).xyz);
                }
                if (groundCode != 8) {
                    vec2 tilt = (relief.xy * 2.0 - 1.0) * groundBump;
                    vec3 wn = (vec4(normal, 0.0) * viewMatrix).xyz;
                    vec3 an = abs(wn);
                    // telhado: a fiada acompanha a água, então o par (x, z) gira junto
                    if (groundCode == 15 && an.x > an.z) tilt = tilt.yx;
                    wn += an.y >= max(an.x, an.z) ? vec3(tilt.x, 0.0, tilt.y) : an.x >= an.z ? vec3(0.0, tilt.y, tilt.x) : vec3(tilt.x, tilt.y, 0.0);
                    normal = normalize((viewMatrix * vec4(wn, 0.0)).xyz);
                }`)
            .replace('#include <emissivemap_fragment>', `
                if (uNight > 0.01 && (groundCode == 13 || groundCode == 14 || groundCode == 17)) {
                    float up = (vec4(normal, 0.0) * viewMatrix).y;
                    totalEmissiveRadiance += diffuseColor.rgb * orlaWash(vWp.y - ${n2(LAND_Y)}, up) * (groundCode == 13 ? 0.62 : 1.0) * uNight;
                }`)
            .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
                if (groundCode != 8) {
                    // a areia clara em volta rebate luz na face sombreada da calha
                    if (groundCode == 11) reflectedLight.indirectDiffuse *= 2.1;
                    reflectedLight.indirectDiffuse *= relief.a;
                    reflectedLight.indirectSpecular *= relief.a;
                }`);
    };
    m.customProgramCacheKey = () => 'orlaGround';
    return m;
}

/**
 * Junta geometrias num buffer só e fatia o índice em X. Triângulo comprido (pista, calçada)
 * vai para a fatia de base, sempre visível. Dentro de cada fatia, quem projeta sombra vem
 * primeiro, então o passe de sombra desenha só esse prefixo.
 */
export class GroundBatch {
    constructor() {
        this.items = [];
    }

    /**
     * @param {THREE.BufferGeometry|THREE.BufferGeometry[]} list com position, normal e uv
     * (m / escala); `color` por vértice, se houver, multiplica o tom. `at` desloca o conjunto.
     * Cada vértice vai do corte canônico ao real com `warpZ`, salvo se a geometria pedir
     * outra coisa em `userData`:
     *   real    peça já desenhada no corte real (ruas do mapa, marcos): fica onde está;
     *   anchor  z canônico de referência: a peça é levada inteira para onde esse z cai,
     *           sem esticar (guia, mureta, canteiro, quiosque).
     */
    add(list, code, tint = 0xffffff, cast = false, at = null) {
        const c = new THREE.Color(tint);
        for (const g of Array.isArray(list) ? list : [list]) {
            if (at) g.translate(at.x, at.y, at.z);
            this.items.push({ g, code, c, cast, real: g.userData.real === true, anchor: g.userData.anchor });
        }
    }

    build(material, x0, x1, slices = 4) {
        let verts = 0;
        let corners = 0;
        for (const { g } of this.items) {
            verts += g.attributes.position.count;
            corners += g.index ? g.index.count : g.attributes.position.count;
        }
        const position = new Float32Array(verts * 3);
        const normal = new Int8Array(verts * 4);
        const uv = new Float32Array(verts * 2);
        const ground = new Uint8Array(verts * 4);
        const canon = new Float32Array(verts);
        // passo 1: atributos e a fatia de cada triângulo; passo 2: índices no lugar certo
        const slot = new Uint8Array(corners / 3);
        const tri = new Uint32Array(corners);
        const sizes = new Uint32Array((slices + 1) * 2);
        const boxes = Array.from({ length: slices + 1 }, () => new THREE.Box3());
        const width = (x1 - x0) / slices;
        let base = 0;
        let t = 0;
        for (const { g, code, c, cast, real, anchor } of this.items) {
            if (!g.attributes.normal) g.computeVertexNormals();
            const src = g.attributes.position.array;
            const count = g.attributes.position.count;
            position.set(src, base * 3);
            uv.set(g.attributes.uv.array, base * 2);
            const nor = g.attributes.normal.array;
            const col = g.attributes.color?.array;
            const r = c.r * 255;
            const gr = c.g * 255;
            const b = c.b * 255;
            for (let i = 0; i < count; i++) {
                const o = (base + i) * 4;
                const j = i * 3;
                normal[o] = Math.round(nor[j] * 127);
                normal[o + 1] = Math.round(nor[j + 1] * 127);
                normal[o + 2] = Math.round(nor[j + 2] * 127);
                ground[o] = col ? r * col[j] : r;
                ground[o + 1] = col ? gr * col[j + 1] : gr;
                ground[o + 2] = col ? b * col[j + 2] : b;
                ground[o + 3] = code;
                const p = (base + i) * 3 + 2;
                if (real) canon[base + i] = -1e4;
                else {
                    canon[base + i] = position[p];
                    position[p] = anchor === undefined ? warpZ(position[p - 2], position[p])
                        : warpZ(position[p - 2], anchor) + position[p] - anchor;
                }
            }
            const index = g.index?.array;
            const n = (index ? index.length : count) / 3;
            for (let k = 0; k < n; k++) {
                const a = base + (index ? index[k * 3] : k * 3);
                const b2 = base + (index ? index[k * 3 + 1] : k * 3 + 1);
                const c2 = base + (index ? index[k * 3 + 2] : k * 3 + 2);
                const xa = position[a * 3];
                const xb = position[b2 * 3];
                const xc = position[c2 * 3];
                const lo = Math.min(xa, xb, xc);
                const hi = Math.max(xa, xb, xc);
                // com uma fatia só não há o que separar: a peça larga fica nela (um draw call a menos)
                const cell = slices > 1 && hi - lo > 90 ? slices : Math.min(slices - 1, Math.max(0, Math.floor(((lo + hi) / 2 - x0) / width)));
                slot[t] = cell * 2 + (cast ? 0 : 1);
                sizes[slot[t]] += 3;
                tri[t * 3] = a;
                tri[t * 3 + 1] = b2;
                tri[t * 3 + 2] = c2;
                const box = boxes[cell];
                box.expandByPoint(P.set(xa, position[a * 3 + 1], position[a * 3 + 2]));
                box.expandByPoint(P.set(xb, position[b2 * 3 + 1], position[b2 * 3 + 2]));
                box.expandByPoint(P.set(xc, position[c2 * 3 + 1], position[c2 * 3 + 2]));
                t++;
            }
            base += count;
            g.dispose();
        }
        const attributes = {
            position: new THREE.BufferAttribute(position, 3), normal: new THREE.BufferAttribute(normal, 4, true),
            aUv: new THREE.BufferAttribute(uv, 2), aGround: new THREE.BufferAttribute(ground, 4, true),
            aCz: new THREE.BufferAttribute(canon, 1)
        };
        this.items.length = 0;
        // cada fatia: projetores de sombra primeiro, depois o que só recebe
        const indices = [];
        const cursor = new Uint32Array((slices + 1) * 2);
        for (let cell = 0; cell <= slices; cell++) {
            indices.push(new Uint32Array(sizes[cell * 2] + sizes[cell * 2 + 1]));
            cursor[cell * 2 + 1] = sizes[cell * 2];
        }
        for (let k = 0; k < t; k++) {
            const out = indices[slot[k] >> 1];
            const at = cursor[slot[k]];
            out[at] = tri[k * 3];
            out[at + 1] = tri[k * 3 + 1];
            out[at + 2] = tri[k * 3 + 2];
            cursor[slot[k]] = at + 3;
        }
        const meshes = [];
        for (let cell = 0; cell <= slices; cell++) {
            if (!indices[cell].length) continue;
            const g = new THREE.BufferGeometry();
            for (const [name, attribute] of Object.entries(attributes)) g.setAttribute(name, attribute);
            g.setIndex(new THREE.BufferAttribute(indices[cell], 1));
            g.boundingBox = boxes[cell];
            g.boundingSphere = boxes[cell].getBoundingSphere(new THREE.Sphere());
            g.userData.shadowIndices = sizes[cell * 2];
            const mesh = new THREE.Mesh(g, material);
            mesh.name = `ground:${cell}`;
            mesh.receiveShadow = true;
            mesh.castShadow = sizes[cell * 2] > 0;
            mesh.matrixAutoUpdate = false;
            shadowSubset(mesh);
            meshes.push(mesh);
        }
        return meshes;
    }
}
const P = new THREE.Vector3();
