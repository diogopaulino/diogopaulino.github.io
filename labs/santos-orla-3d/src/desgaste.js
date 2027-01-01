/**
 * Desgaste de tudo que fica na rua. Uma textura só (512², repete sem emenda), lida em metros do
 * mundo em escalas que não combinam entre si, então nenhum trecho sai igual a outro:
 *   R  mancha larga (ruído em 5 oitavas)     G  trinca: borda de Voronoi torta e interrompida
 *   B  falha: buraco ou lasca de borda dura  A  risco fino
 * O chão (ground.js) e o mobiliário (batch.js) usam o mesmo mapa.
 */
import * as THREE from 'three';
import { seeded } from '../../shared/gfx/core.js';

const SIZE = 512;
let map = null;

export function wearTexture() {
    if (map) return map;
    const rnd = seeded(0x3e57);
    const smooth = (t) => t * t * (3 - 2 * t);
    const step = (a, b, x) => smooth(Math.min(1, Math.max(0, (x - a) / (b - a))));
    // ruído de valor que fecha na borda
    const lattice = (cells) => ({ cells, v: Float32Array.from({ length: cells * cells }, rnd) });
    const read = ({ cells, v }, x, y) => {
        const fx = (x / SIZE) * cells, fy = (y / SIZE) * cells, x0 = Math.floor(fx), y0 = Math.floor(fy);
        const u = smooth(fx - x0), w = smooth(fy - y0), i = x0 % cells, j = y0 % cells, i1 = (i + 1) % cells, j1 = (j + 1) % cells;
        const a = v[j * cells + i] * (1 - u) + v[j * cells + i1] * u, b = v[j1 * cells + i] * (1 - u) + v[j1 * cells + i1] * u;
        return a * (1 - w) + b * w;
    };
    const octaves = [5, 11, 23, 47, 97].map(lattice), bendX = lattice(13), bendY = lattice(13), tear = [lattice(7), lattice(29)], edge = [lattice(41), lattice(103)], line = lattice(256);
    const cells = 9, sites = Array.from({ length: cells * cells }, () => [rnd(), rnd()]);
    // lascas pequenas e de contorno quebrado: bolha grande e redonda parece tinta derramada
    const chips = Array.from({ length: 54 }, (_, i) => ({ x: rnd() * SIZE, y: rnd() * SIZE, r: i < 5 ? 6 + rnd() * 4 : 1.6 + rnd() * 3.2, k: 0.5 + rnd() * 1.1 }));
    const data = new Uint8Array(SIZE * SIZE * 4);
    const near = (d) => d - SIZE * Math.round(d / SIZE);
    for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
        let blot = 0, sum = 0;
        octaves.forEach((o, k) => { const a = 0.62 ** k; blot += read(o, x, y) * a; sum += a; });
        const px = ((x / SIZE) * cells + (read(bendX, x, y) - 0.5) * 0.7 + (read(edge[0], x, y) - 0.5) * 0.13 + cells) % cells;
        const py = ((y / SIZE) * cells + (read(bendY, x, y) - 0.5) * 0.7 + (read(edge[0], y, x) - 0.5) * 0.13 + cells) % cells;
        let d1 = 9, d2 = 9;
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
            const cx = Math.floor(px) + i, cy = Math.floor(py) + j, s = sites[((cy + cells) % cells) * cells + ((cx + cells) % cells)];
            const d = Math.hypot(cx + s[0] - px, cy + s[1] - py);
            if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
        }
        const crack = (1 - step(0.006, 0.03, d2 - d1)) * step(0.5, 0.64, read(tear[0], x, y) * 0.65 + read(tear[1], x, y) * 0.35);
        let chip = 0;
        const rough = (read(edge[0], x, y) - 0.5) * 1.1 + (read(edge[1], x, y) - 0.5) * 0.9;
        for (const c of chips) {
            const dx = near(x - c.x), dy = near(y - c.y) * c.k;
            if (Math.abs(dx) > c.r * 2 || Math.abs(dy) > c.r * 2) continue;
            chip = Math.max(chip, 1 - step(0.7, 1.1, Math.hypot(dx, dy) / c.r + rough));
        }
        const o = (y * SIZE + x) * 4;
        data[o] = 255 * step(0.2, 0.8, blot / sum);
        data[o + 1] = 255 * crack;
        data[o + 2] = 255 * chip;
        data[o + 3] = 255 * read(line, x, y);
    }
    map = new THREE.DataTexture(data, SIZE, SIZE);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.minFilter = THREE.LinearMipmapLinearFilter;
    map.magFilter = THREE.LinearFilter;
    map.generateMipmaps = true;
    map.anisotropy = 4;
    map.needsUpdate = true;
    return map;
}

/** Chão: `ruin(p)` devolve a zona gasta (x), a trinca (y), o buraco (z) e a mancha (w) no ponto. */
export const GROUND_WEAR = /* glsl */ `
    uniform sampler2D uWear;
    float wearH;
    float wearHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    vec4 ruin(vec2 p) {
        vec4 a = texture(uWear, p / 8.7), b = texture(uWear, p.yx / 37.3 + 0.31);
        float zone = smoothstep(0.5, 0.86, b.r);
        // a falha sai da leitura fina: na larga, uma lasca virava poça de um metro
        return vec4(zone, a.g * zone * 0.6, a.b * zone * 0.55, a.r);
    }
    /** Remendo retangular de obra: x cobertura · y emenda de piche · z tom do remendo. */
    vec3 utilityCut(vec2 p) {
        vec2 cell = vec2(19.0, 6.4), id = floor(p / cell);
        float r = wearHash(id);
        if (r < 0.86) return vec3(0.0);
        vec2 q = (fract(p / cell) - 0.5) * cell - vec2(wearHash(id + 3.1) - 0.5, wearHash(id + 7.7) - 0.5) * vec2(6.0, 2.0);
        vec2 h = vec2(0.6 + 3.6 * wearHash(id + 1.3), 0.35 + 0.8 * wearHash(id + 5.9));
        vec2 e = abs(q) - h + (texture(uWear, p / 2.9).r - 0.5) * 0.07;
        float d = max(e.x, e.y), aa = fwidth(d) + 0.004;
        return vec3(smoothstep(aa, -aa, d), smoothstep(0.045 + aa, 0.02, abs(d)), wearHash(id + 9.4));
    }`;

/** Pedra portuguesa: pedras que soltaram, remendo de cimento, encardido e piso que cedeu. */
export const STONE_WEAR = /* glsl */ `
    vec3 looseStones(vec3 base, vec2 stone, vec4 w, float aa) {
        float detail = 1.0 - smoothstep(0.012, 0.05, aa);
        float lost = max(texture(uWear, stone / 5.9).b, step(0.984, wearHash(floor(stone * 60.0)))) * w.x * detail * 0.6;
        vec3 cut = utilityCut(stone * vec2(1.6, 1.3) + 40.0);
        float mend = cut.x * step(0.45, cut.z);
        base *= (0.88 + 0.18 * w.w) * (1.0 - 0.08 * w.x);
        base = mix(base, vec3(0.33, 0.32, 0.3) * (0.75 + 0.4 * texture(uWear, stone / 1.3).r), mend * 0.92);
        lost *= 1.0 - mend;
        wearH -= lost * 0.03 - mend * 0.004;
        return mix(base, vec3(0.2, 0.155, 0.11) * (0.55 + 0.8 * texture(uWear, stone / 0.7).r), lost * 0.9);
    }`;

/** Mobiliário e fachadas do lote estático; entra depois da cor e do relevo de cada peça. */
export const OBJECT_WEAR = /* glsl */ `
    if (vSurf.z < 0.01 && (vMapUv.x < SOLID_UV || vMapUv.x > 1.5)) {
        vec3 a = abs(vNw);
        vec2 g = a.y > a.x && a.y > a.z ? vPw.xz : a.x > a.z ? vPw.zy : vPw.xy;
        vec4 fine = texture(uWear, g / 1.9 + vPw.y * 0.013), wide = texture(uWear, g.yx / 6.7 + 0.37);
        float zone = smoothstep(0.35, 0.75, wide.r);
        float low = exp(-max(0.0, vWash.x) * 3.2) * step(-0.2, vWash.x);
        if (vMapUv.x > 1.5) {
            // tábua: parte queimada de sol, parte escura de umidade, rachadura no veio
            diffuseColor.rgb *= mix(0.86, 1.08, fine.r) * (1.0 - 0.25 * fine.g) * (1.0 - 0.3 * low * zone);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.38))) * 1.1, 0.5 * wide.b);
        } else if (vSurf.y > 0.5) {
            // metal na maresia: ferrugem no pé e em pontos soltos
            float rust = clamp(low * (0.25 + 0.75 * zone) * smoothstep(0.3, 0.7, fine.r) + fine.b * zone * 0.4, 0.0, 1.0) * smoothstep(0.24, 0.34, vSurf.x);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.075, 0.028) * (0.7 + 0.7 * fine.a), rust * 0.5);
            grainRust = rust;
        } else if (vSurf.x > 0.9) {
            // lona e plástico: desbotado em nuvem e encardido
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.34))) * 1.06, 0.14 * zone);
            diffuseColor.rgb *= 1.0 - 0.1 * smoothstep(0.55, 0.9, fine.r);
        } else {
            // pintura e reboco: lasca que mostra a massa, trinca fina e encardido perto do chão
            // a tinta solta primeiro no pé da parede; no alto, só onde a umidade já pegou
            float chip = fine.b * zone * clamp(low * 1.3 + 0.8 * smoothstep(0.74, 0.9, wide.r), 0.0, 1.0);
            vec3 under = vec3(0.36, 0.33, 0.29) * (0.75 + 0.5 * fine.a);
            diffuseColor.rgb = mix(diffuseColor.rgb, under, chip * 0.34);
            diffuseColor.rgb *= (1.0 - 0.1 * fine.g * zone) * mix(0.9, 1.05, wide.r) * (1.0 - 0.2 * low * fine.r);
        }
    }`;
