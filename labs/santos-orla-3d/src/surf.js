/**
 * Arrebentação da praia sobre o mar do kit (gfx/ocean), do primeiro empinar ao espraiamento.
 *
 * A fase de cada onda corre com a profundidade d (praia de declive SAND_SLOPE):
 *   φ = K·d + W·t + desvio(x)        K = 2π ÷ (24 m · declive)   W = 2π ÷ 7,7 s
 *   u = fração(φ/2π)                 0 = crista; u → 1 = pé da frente que vem chegando
 * Altura:  H(d) = subida(3,2 → 1,5 m) · min(0,6·d, 0,72 m) · sorteio da onda
 *   perfil(u) = max(e^(−5u), degrau(1 − f, 1, u))   f = largura da frente, 30 % ao largo → 10 % quebrada
 *   (0,6·d é o limite de quebra: abaixo dele a onda vira rolo de espuma e perde altura)
 * Espraiamento: quando a crista toca a areia, a lâmina sobe em 28 % do período e escorre nos
 *   72 % restantes. O chão molhado (ground.js) usa a mesma função e brilha onde ela passou.
 * Espuma: cobertura c ∈ [0, 1] recorta a renda de `espuma.webp` (canal R equalizado, logo o
 *   limiar 1 − c cobre a fração c): cheia no rolo, rendada atrás dele, em fios no recuo.
 *
 * O mesmo cálculo existe em JS (`surfaceAt`) para banhistas e pranchas boiarem na onda certa.
 */
import * as THREE from 'three';
import { platformAt, seaDepth, SAND_SLOPE } from './config.js';

const K = 9;
const W = 0.82;
const TAU = Math.PI * 2;
const n = (v) => (Number.isInteger(v) ? `${v}.0` : String(v));

/** `orlaWarp(x)`, `orlaSwash(x, t)`: lâmina d'água na areia, em metros sobre o nível médio. */
export const SWASH_GLSL = /* glsl */ `
    float orlaWarp(float x) {
        return sin(x * 0.021 + sin(x * 0.0063) * 2.3) * 1.4 + sin(x * 0.113) * 0.28 + sin(x * 0.31 + 1.7) * 0.12;
    }
    float orlaLuck(float idx, float x) { return 0.5 + 0.5 * sin(idx * 2.4 + x * 0.027 + sin(x * 0.009 + idx) * 2.0); }
    float orlaSwash(float x, float t) {
        float c = (t * ${n(W)} + orlaWarp(x)) / ${n(TAU)};
        float u = fract(c);
        float run = u < 0.28 ? sin(u * 5.61) : 0.5 + 0.5 * cos((u - 0.28) * 4.3633);
        return run * (0.09 + 0.10 * orlaLuck(floor(c), x)) - 0.03;
    }
`;

const SURF_GLSL = /* glsl */ `
    ${SWASH_GLSL}
    // x = altura (m), y = u, z = quebrada (0–1), w = sorteio da onda
    vec4 orlaWave(float x, float depth, float t) {
        float c = (depth * ${n(K)} + t * ${n(W)} + orlaWarp(x)) / ${n(TAU)};
        float u = fract(c);
        float fw = mix(0.30, 0.10, 1.0 - smoothstep(1.1, 2.0, depth));
        float luck = orlaLuck(floor(c + fw), x);
        float H = (1.0 - smoothstep(1.5, 3.2, depth)) * min(max(depth, 0.0) * 0.6, 0.72) * (0.5 + 0.62 * luck);
        float crest = max(exp(-5.0 * u), smoothstep(1.0 - fw, 1.0, u));
        float broken = 1.0 - smoothstep(1.0, 1.4, depth + (0.5 - luck) * 0.7);
        return vec4(H * (crest - 0.22), u, broken, luck);
    }
`;

const warp = (x) => Math.sin(x * 0.021 + Math.sin(x * 0.0063) * 2.3) * 1.4 + Math.sin(x * 0.113) * 0.28 + Math.sin(x * 0.31 + 1.7) * 0.12;
const luckOf = (idx, x) => 0.5 + 0.5 * Math.sin(idx * 2.4 + x * 0.027 + Math.sin(x * 0.009 + idx) * 2);
const step3 = THREE.MathUtils.smoothstep;

function waveHeight(x, depth, t) {
    const c = (depth * K + t * W + warp(x)) / TAU;
    const u = c - Math.floor(c);
    const fw = 0.3 - 0.2 * (1 - step3(depth, 1.1, 2.0));
    const H = (1 - step3(depth, 1.5, 3.2)) * Math.min(Math.max(depth, 0) * 0.6, 0.72) * (0.5 + 0.62 * luckOf(Math.floor(c + fw), x));
    return H * (Math.max(Math.exp(-5 * u), step3(u, 1 - fw, 1)) - 0.22);
}

function swashHeight(x, t) {
    const c = (t * W + warp(x)) / TAU;
    const u = c - Math.floor(c);
    const run = u < 0.28 ? Math.sin(u * 5.61) : 0.5 + 0.5 * Math.cos((u - 0.28) * 4.3633);
    return run * (0.09 + 0.1 * luckOf(Math.floor(c), x)) - 0.03;
}

let foamMap = null;
/** Renda, bolhas e manchas de espuma (R, G, B), compartilhada por mar, fontes e canais. */
export function foamTexture() {
    if (!foamMap) {
        foamMap = new THREE.TextureLoader().load(new URL('../assets/agua/espuma.webp', import.meta.url).href);
        foamMap.wrapS = foamMap.wrapT = THREE.RepeatWrapping;
        foamMap.anisotropy = 4;
    }
    return foamMap;
}

/** Liga a arrebentação ao mar e devolve o passo por quadro (respingo das pegadas). */
export function breakSurf(ocean) {
    const material = ocean.material;
    const compile = material.onBeforeCompile;
    // Cada contato de pé cria uma frente circular. Reutilizamos as cinco
    // entradas do uniforme e pulamos o laço inteiro longe das pegadas.
    const steps = Array.from({ length: 5 }, () => new THREE.Vector4(0, 0, -10, 0));
    const last = new THREE.Vector4(0, 0, -10, 0);
    let index = 0;
    let previous = -1;
    material.onBeforeCompile = (shader) => {
        compile(shader);
        shader.uniforms.uSteps = { value: steps };
        shader.uniforms.uLast = { value: last };
        shader.uniforms.uFoamMap = { value: foamTexture() };
        shader.vertexShader = shader.vertexShader
            .replace('vec3 gfxOceanDisplace(', `${SURF_GLSL}\nvec3 gfxOceanDisplace(`)
            .replace('return d;', `
                if (depth < 3.3) {
                    vec4 wave = orlaWave(p.x, depth, uTime);
                    d.y += wave.x + orlaSwash(p.x, uTime) * (1.0 - smoothstep(0.0, 0.9, depth));
                    // tufos do rolo
                    float puff = sin(p.x * 1.9 + uTime * 2.1 + sin(p.x * 0.7) * 2.0) * sin(p.x * 0.83 - uTime * 1.3 + wave.w * 5.0);
                    d.y += puff * 0.09 * wave.z * smoothstep(0.1, 0.5, depth) * max(0.0, wave.x) * 3.0;
                    // a crista corre à frente do pé quando empina
                    d.z -= max(wave.x, 0.0) * 1.5 * smoothstep(0.35, 0.9, depth);
                }
                return d;
            `);
        shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `
            #include <common>
            uniform vec4 uSteps[5];
            uniform vec4 uLast;
            uniform sampler2D uFoamMap;
        `).replace('vec3 gfxOceanN;', `${SURF_GLSL}\nvec3 gfxOceanN;\nfloat orlaGlow;`)
            .replace('foam = clamp(foam, 0.0, 1.0);', `
            orlaGlow = 0.0;
            if (depth < 3.3) {
                vec4 wave = orlaWave(p.x, depth, uTime);
                float u = wave.y;
                float broken = wave.z;
                float slope = (orlaWave(p.x, depth + 0.02, uTime).x - orlaWave(p.x, depth - 0.02, uTime).x) * 25.0;
                float bend = cos(p.x * 0.021 + sin(p.x * 0.0063) * 2.3) * 0.029 + cos(p.x * 0.113) * 0.032;
                n.z -= slope * ${n(SAND_SLOPE)} * 1.6;
                n.x -= slope * bend / ${n(K)} * 1.6;

                // renda em duas escalas, que deriva devagar e se deforma com a marola
                vec2 q = p + dn * 0.5;
                vec3 big = texture2D(uFoamMap, q * vec2(0.115, 0.082) + vec2(0.004, -0.011) * uTime).rgb;
                vec3 small = texture2D(uFoamMap, q * vec2(0.39, 0.31) + vec2(-0.012, -0.03) * uTime).rgb;
                // o rolo carrega a própria textura: v anda com a fase
                float beat3 = (depth * ${n(K)} + uTime * ${n(W)} + orlaWarp(p.x)) * ${n(3 / TAU)};
                vec2 rq = vec2(q.x * 0.16, beat3 + dn.y * 0.1);
                vec3 roll = texture2D(uFoamMap, rq).rgb;
                vec3 lump = texture2D(uFoamMap, rq * vec2(0.5, 0.333) + 0.37).rgb;
                float near = 1.0 / (1.0 + dist * 0.02);
                float lace = mix(big.r, small.r, 0.42 * near);
                float bubble = mix(0.55, small.g, near);

                float inside = smoothstep(0.02, 0.22, depth);
                float front = smoothstep(0.86, 0.95, u) + (1.0 - smoothstep(0.02, 0.11 + 0.08 * lump.b, u));
                float roller = broken * inside * clamp(front, 0.0, 1.0);
                float trail = broken * pow(1.0 - u, 1.35) * (0.62 + 0.3 * big.b);
                // fio de espuma na crista que está para quebrar
                float lip = (1.0 - broken) * smoothstep(0.55, 0.9, wave.w) * (1.0 - smoothstep(0.0, 0.05, u)) * smoothstep(2.4, 1.5, depth);
                float cover = max(trail * inside, lip * 0.55);

                // lâmina na areia: beirada viva na subida, fios que escorrem na descida
                float beat = (uTime * ${n(W)} + orlaWarp(p.x)) / ${n(TAU)};
                float su = fract(beat);
                float rising = 1.0 - smoothstep(0.2, 0.5, su);
                float sheet = 1.0 - smoothstep(0.03, 0.26, depth);
                vec3 thread = texture2D(uFoamMap, q * vec2(0.17, 0.06) + vec2(0.0, su * 0.12)).rgb;
                cover = max(cover, sheet * mix(0.30, 0.66, rising) * (0.55 + 0.9 * thread.b));
                lace = mix(lace, max(thread.r, lace * 0.8), sheet * (1.0 - rising));
                float rim = (1.0 - smoothstep(0.004, mix(0.014, 0.05, rising), thick + (small.r - 0.5) * 0.018)) * sheet;

                float mask = smoothstep(1.0 - cover, 1.0 - cover + 0.24, lace);
                foam = max(foam * 0.6, mask * (0.5 + 0.5 * bubble) * smoothstep(0.02, 0.12, cover));
                foam = max(foam, roller * smoothstep(0.1, 0.62, roll.r + roll.g * 0.3 + lump.b * 0.5 - 0.12) * (0.7 + 0.3 * roll.g));
                foam = max(foam, rim * (0.55 + 0.45 * bubble));
                foamNoise = mix(foamNoise, clamp(0.12 + 0.9 * mix(bubble, roll.g * 0.5 + lump.b * 0.6, roller), 0.0, 1.0), 0.8);
                n.xz += ((roll.rg - 0.5) * 0.8 + (lump.br - 0.5) * 1.1) * roller + (small.rg - 0.5) * mask * 0.35;
                // luz que atravessa a parede fina antes de quebrar
                orlaGlow = (1.0 - broken) * smoothstep(0.75, 1.0, u) * smoothstep(2.9, 1.6, depth);
            }
            if (uTime - uLast.z < 1.2 && distance(pos, uLast.xy) < 8.0) {
                for (int j = 0; j < 5; j++) {
                    float age = uTime - uSteps[j].z;
                    if (age < 0.0 || age >= 1.2) continue;
                    vec2 offset = pos - uSteps[j].xy;
                    float r = length(offset);
                    float wave = r - 0.08 - age * 1.45;
                    float amp = uSteps[j].w * (1.0 - smoothstep(0.0, 1.2, age));
                    float envelope = 1.0 - smoothstep(0.0, 0.32, abs(wave));
                    n.xz += offset / max(r, 0.04) * (cos(wave * 26.0) * amp * envelope * 0.36);
                    foam += amp * (1.0 - smoothstep(0.0, 0.09, abs(wave))) * (0.24 + foamNoise);
                }
            }
            foam = clamp(foam, 0.0, 1.0);
        `).replace('uFoamTint * (0.84 + foamNoise * 0.16)', 'uFoamTint * (0.62 + foamNoise * 0.38)')
            .replace('totalEmissiveRadiance += uOceanScatter * gfxOceanCrest * 0.22', 'totalEmissiveRadiance += uOceanScatter * (gfxOceanCrest * 0.22 + orlaGlow * 0.16)');
    };

    const swell = ocean.surfaceAt.bind(ocean);
    ocean.surfaceAt = (x, z, t, depth) => swell(x, z, t, depth) + (depth < 3.3 ? waveHeight(x, depth, t) + swashHeight(x, t) * (1 - step3(depth, 0, 0.9)) : 0);

    return (t, player) => {
        if (!player) return;
        // A marcha avança π por passo. Em repouso ou após teleporte,
        // mantenha a fase, sem inventar um novo respingo.
        const step = Math.floor(player.phase / Math.PI);
        const crossed = previous >= 0 && step !== previous;
        previous = step;
        if (!crossed || player.riding || player.speed < 0.15) return;
        const { x, z, cz, vx, vz, speed } = player;
        if (seaDepth(cz, x) < 0.01 || platformAt(x, cz)) return;
        const side = step % 2 ? 0.11 : -0.11;
        last.set(x + vz / speed * side, z - vx / speed * side, t, Math.min(1, 0.3 + speed * 0.2));
        steps[index].copy(last);
        index = (index + 1) % steps.length;
    };
}
