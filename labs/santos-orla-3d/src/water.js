/**
 * Água doce da orla: jatos e quedas das fontes, espelhos d'água e canais.
 *
 * JATOS. Cada gota é um quad instanciado cuja posição é função pura do tempo (nada é escrito
 * na CPU por quadro; um draw call por setor):
 *   p(τ) = origem + v0·τ − ½·g·τ² + vento·τ²      τ = fração(t/T + semente) · T
 *   T    = [v0y + √(v0y² + 2g·(y0 − yAgua))] / g   tempo até tocar a água
 * O quad se estica na direção da velocidade por |v| · 1/28 s, como o borrão de uma foto. Junto
 * ao bico o desvio lateral é zero e as gotas formam um fio contínuo; com a idade ele se rompe.
 * Gota menor que 1 pixel é desenhada com 1 pixel e opacidade proporcional (sem cintilar).
 * No ponto de queda nascem respingos (coroa de gotas curtas) e névoa.
 *
 * ESPELHOS. `aPool` = (impacto, agitação, correnteza, fundo em m), calculado por vértice:
 *   impacto   Σ e^(−(d/0,45)²) dos pontos de queda → espuma branca rendada
 *   agitação  Σ e^(−d/2,2)    → anéis de gota por célula, com raio e amplitude pela idade
 * O fundo aparece refratado (desloca com a normal · profundidade), com rejunte e cáusticas, e
 * escurece por Beer–Lambert. O canal usa o mesmo material com correnteza e água turva.
 */
import * as THREE from 'three';
import { textureSet } from '../../shared/gfx/textures.js';
import { seeded } from '../../shared/gfx/core.js';
import { foamTexture } from './surf.js';
import { night } from './lights.js';

const G = 9.8;
const uTime = { value: 0 };
const uLight = { value: new THREE.Color(1, 1, 1) };
const uSunView = { value: new THREE.Vector3(0, 1, 0) };
const uPixels = { value: 900 };
const uWind = { value: new THREE.Vector2(0.1, -0.05) };

/** Avança a água: chamado uma vez por quadro. */
export function updateWater(t, { camera, sky, height }) {
    uTime.value = t;
    uPixels.value = height;
    uLight.value.copy(sky.lightColor).multiplyScalar(sky.lightIntensity * 0.2).add(sky.zenithColor).multiplyScalar(1.15).addScalar(0.05);
    uSunView.value.copy(sky.sunDir).transformDirection(camera.matrixWorldInverse);
    uWind.value.set(0.16 + 0.1 * Math.sin(t * 0.23), -0.1 + 0.08 * Math.sin(t * 0.31));
}

const DROP = 0;
const SPLASH = 1;
const MIST = 2;

const flight = (vy, y0, land) => (vy + Math.sqrt(Math.max(0.01, vy * vy + 2 * G * (y0 - land)))) / G;

/**
 * Jatos de um setor. Cada item: { from: [x, y, z], vel: [vx, vy, vz], land: y da água,
 * r: raio do fio, spread: desvio de velocidade (m/s), n: gotas, area: [rx, rz] do bico,
 * mist: volume de névoa }.
 */
export function createJets(items, tier) {
    const rnd = seeded(0x6a7);
    const dens = tier === 'high' ? 1 : tier === 'medium' ? 0.7 : 0.4;
    const from = [];
    const vel = [];
    const info = [];
    const push = (p, v, T, size, kind, phase = rnd()) => { from.push(...p); vel.push(...v); info.push(T, phase, size, kind); };
    items.forEach((j, id) => {
        const [x, y, z] = j.from;
        const n = Math.max(8, Math.round((j.n ?? 64) * dens));
        const spread = j.spread ?? 0.1;
        const [ax, az] = j.area ?? [0, 0];
        const speed = Math.hypot(...j.vel);
        for (let k = 0; k < n; k++) {
            // desvio gaussiano: a maioria das gotas segue o eixo do jato
            const g = () => (rnd() + rnd() + rnd() - 1.5) * 1.15 * spread;
            const v = [j.vel[0] + g(), j.vel[1] + g() * (speed > 5 ? 1.6 : 0.5), j.vel[2] + g()];
            const a = rnd() * 6.283;
            const q = Math.sqrt(rnd());
            push([x + Math.cos(a) * q * ax, y, z + Math.sin(a) * q * az], v, flight(v[1], y, j.land), j.r * (0.55 + rnd() * 0.9), DROP, (k + rnd() * 0.8) / n + id * 0.137);
        }
        const T = flight(j.vel[1], y, j.land);
        const hx = x + j.vel[0] * T;
        const hz = z + j.vel[2] * T;
        const wide = spread * T * 0.8;
        const s = Math.max(3, Math.round((j.n ?? 64) * 0.16 * dens));
        for (let k = 0; k < s; k++) {
            const a = rnd() * 6.283;
            const o = Math.sqrt(rnd()) * wide;
            const b = rnd() * 6.283;
            const up = 0.7 + rnd() * 1.3;
            const out = 0.25 + rnd() * 0.75;
            push([hx + Math.cos(a) * o, j.land + 0.01, hz + Math.sin(a) * o], [Math.cos(b) * out, up, Math.sin(b) * out], 2 * up / G, 0.006 + rnd() * 0.007, SPLASH);
        }
        const m = Math.round((j.mist ?? 0.6) * 5 * dens);
        for (let k = 0; k < m; k++) {
            const h = rnd() ** 2 * (j.vel[1] ** 2 / (2 * G)) * 0.7;
            push([hx * 0.75 + x * 0.25 + (rnd() - 0.5) * (wide + 0.4), j.land + 0.1 + h, hz * 0.75 + z * 0.25 + (rnd() - 0.5) * (wide + 0.4)], [(rnd() - 0.5) * 0.4, 0.25 + rnd() * 0.3, (rnd() - 0.5) * 0.4], 1.1 + rnd() * 0.9, 0.22 + rnd() * 0.3 + wide * 0.12, MIST);
        }
    });

    const quad = new THREE.PlaneGeometry(1, 1);
    const geo = new THREE.InstancedBufferGeometry();
    geo.index = quad.index;
    geo.setAttribute('position', quad.attributes.position);
    geo.setAttribute('aFrom', new THREE.InstancedBufferAttribute(new Float32Array(from), 3));
    geo.setAttribute('aVel', new THREE.InstancedBufferAttribute(new Float32Array(vel), 3));
    geo.setAttribute('aInfo', new THREE.InstancedBufferAttribute(new Float32Array(info), 4));
    geo.instanceCount = info.length / 4;
    const box = new THREE.Box3().setFromArray(from);
    geo.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    geo.boundingSphere.radius += 9;

    const mesh = new THREE.Mesh(geo, jetMaterial());
    mesh.name = 'jatos';
    mesh.renderOrder = 20;
    return mesh;
}

let jetMat = null;
function jetMaterial() {
    return jetMat ??= new THREE.ShaderMaterial({
        uniforms: { uTime, uLight, uSunView, uPixels, uWind, uNight: night, uFoam: { value: foamTexture() } },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        vertexShader: /* glsl */ `
            attribute vec3 aFrom, aVel;
            attribute vec4 aInfo;
            uniform float uTime, uPixels;
            uniform vec2 uWind;
            varying vec2 vQ;
            varying float vAlpha, vAge, vSeed, vKind;
            varying vec3 vSide;
            void main() {
                float T = aInfo.x;
                float kind = aInfo.w;
                float seed = fract(aInfo.y);
                float age = fract(uTime / T + seed);
                float tau = age * T;
                // a bomba pulsa: gotas soltas no mesmo instante saem com a mesma força
                float born = uTime - tau;
                float pump = kind < 0.5 ? 1.0 + 0.022 * sin(born * 5.3 + aFrom.x) + 0.014 * sin(born * 12.7 + aFrom.z) : 1.0;
                float g = kind > 1.5 ? 0.35 : 9.8;
                vec3 v0 = aVel * pump;
                vec3 p = aFrom + v0 * tau;
                p.y -= 0.5 * g * tau * tau;
                p.xz += uWind * tau * tau * (kind > 1.5 ? 0.6 : 0.35);
                vec3 v = vec3(v0.x, v0.y - g * tau, v0.z);

                vec4 mv = viewMatrix * vec4(p, 1.0);
                float px = 2.0 * -mv.z / (projectionMatrix[1][1] * uPixels);
                vec2 q = position.xy;
                vAge = age;
                vSeed = fract(seed * 7.31 + aFrom.x * 0.37);
                vKind = kind;
                if (kind > 1.5) {
                    float size = aInfo.z * (0.7 + age * 1.9);
                    mv.xy += q * 2.0 * size;
                    vSide = vec3(1.0, 0.0, 0.0);
                    vAlpha = 0.13 * smoothstep(0.0, 0.2, age) * (1.0 - age) * (1.0 - age);
                } else {
                    vec3 vv = (viewMatrix * vec4(v, 0.0)).xyz;
                    float s2 = length(vv.xy);
                    vec2 dir = s2 > 0.05 ? vv.xy / s2 : vec2(0.0, 1.0);
                    // o fio engrossa e se abre em gotas ao subir
                    float w = aInfo.z * (kind > 0.5 ? 1.0 : 0.75 + 0.9 * age);
                    float draw = max(w, px * 0.75);
                    float len = draw + s2 * (kind > 0.5 ? 0.012 : mix(0.036, 0.022, age));
                    vec2 side = vec2(-dir.y, dir.x);
                    mv.xy += side * q.x * 2.0 * draw + dir * q.y * 2.0 * len * 0.62;
                    vSide = vec3(side, 0.0);
                    vAlpha = min(1.0, w / draw) * (kind > 0.5 ? 0.85 * (1.0 - age * age) : 0.92);
                    vAlpha *= smoothstep(1.0, 0.97, age);
                }
                // gota encostada na lente vira mancha: some a menos de 1,5 m
                vAlpha *= smoothstep(0.35, 1.5, -mv.z);
                vQ = q * 2.0;
                gl_Position = projectionMatrix * mv;
            }
        `,
        fragmentShader: /* glsl */ `
            uniform vec3 uLight, uSunView;
            uniform float uNight;
            uniform sampler2D uFoam;
            varying vec2 vQ;
            varying float vAlpha, vAge, vSeed, vKind;
            varying vec3 vSide;
            void main() {
                float a;
                float shine = 0.0;
                if (vKind > 1.5) {
                    float d = dot(vQ, vQ);
                    float n = texture2D(uFoam, vQ * 0.09 + vSeed * 3.7 + vAge * 0.06).b;
                    a = vAlpha * smoothstep(1.0, 0.0, d + (0.5 - n) * 1.1);
                } else {
                    float x = vQ.x;
                    float round_ = 1.0 - x * x;
                    a = vAlpha * smoothstep(0.0, 0.55, round_) * (1.0 - smoothstep(0.35, 1.0, x * x + vQ.y * vQ.y));
                    // o fio se rompe em gotas conforme envelhece
                    float beads = texture2D(uFoam, vec2(vSeed * 5.0 + x * 0.004, vQ.y * 0.05 + vSeed * 3.0)).g;
                    a *= mix(1.0, smoothstep(0.25, 0.6, beads), vAge * 0.75);
                    // cilindro de água: borda escura, miolo claro e o brilho do sol
                    vec3 N = vec3(vSide.xy * x, sqrt(max(0.0, round_)));
                    shine = pow(max(0.0, dot(reflect(vec3(0.0, 0.0, -1.0), N), uSunView)), 18.0);
                    a *= 0.5 + 0.5 * abs(x) + shine;
                }
                if (a < 0.004) discard;
                vec3 day = uLight * (0.86 + 0.25 * (vSeed - 0.5)) + uLight * shine * 2.6;
                gl_FragColor = vec4(mix(day, day + vec3(0.12, 0.46, 0.7), uNight), min(a, 1.0));
            }
        `
    });
}

/** Lâmina elíptica (rx, rz) ou retangular (rect) no referencial `f`, com malha de ~35 cm. */
export function pool(f, { rx, rz, y, x = 0, z = 0, rect = false, depth = 0.35, color = 0x9fd6dc }) {
    const pos = [];
    const idx = [];
    const put = (lx, lz) => { const p = f.point(x + lx, z + lz); pos.push(p.x, y, p.z); };
    if (rect) {
        const nx = Math.ceil(rx * 2 / 0.35);
        const nz = Math.ceil(rz * 2 / 0.35);
        for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) put((i / nx * 2 - 1) * rx, (j / nz * 2 - 1) * rz);
        for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
            const a = j * (nx + 1) + i;
            idx.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2);
        }
    } else {
        const rings = Math.max(4, Math.ceil(Math.max(rx, rz) / 0.35));
        const seg = Math.min(96, Math.max(32, rings * 5));
        put(0, 0);
        for (let j = 1; j <= rings; j++) for (let i = 0; i < seg; i++) {
            const a = i / seg * Math.PI * 2;
            put(Math.cos(a) * rx * j / rings, Math.sin(a) * rz * j / rings);
        }
        for (let i = 0; i < seg; i++) idx.push(0, 1 + (i + 1) % seg, 1 + i);
        for (let j = 0; j < rings - 1; j++) for (let i = 0; i < seg; i++) {
            const a = 1 + j * seg + i;
            const b = 1 + j * seg + (i + 1) % seg;
            idx.push(a, b, a + seg, b, b + seg, a + seg);
        }
    }
    return { pos, idx, depth, color, y };
}

/** Junta os espelhos do setor numa malha e marca onde os jatos caem. */
export function createPools(pools, jets) {
    const hits = jets.map((j) => {
        const T = flight(j.vel[1], j.from[1], j.land);
        return { x: j.from[0] + j.vel[0] * T, z: j.from[2] + j.vel[2] * T, y: j.land, w: 0.4 + (j.spread ?? 0.1) * T * 0.75, k: Math.min(1, (j.n ?? 64) / 70) };
    });
    const pos = [];
    const col = [];
    const data = [];
    const idx = [];
    const c = new THREE.Color();
    for (const p of pools) {
        const base = pos.length / 3;
        c.set(p.color);
        const near = hits.filter((h) => Math.abs(h.y - p.y) < 0.5);
        for (let i = 0; i < p.pos.length; i += 3) {
            let hit = 0;
            let stir = 0;
            for (const h of near) {
                const d = Math.hypot(p.pos[i] - h.x, p.pos[i + 2] - h.z);
                hit += Math.exp(-((d / h.w) ** 2)) * h.k;
                stir += Math.exp(-d / (1.1 + h.w)) * h.k;
            }
            pos.push(p.pos[i], p.pos[i + 1], p.pos[i + 2]);
            col.push(c.r, c.g, c.b);
            data.push(Math.min(1, hit), Math.min(1, stir), 0, p.depth);
        }
        for (const i of p.idx) idx.push(base + i);
    }
    const mesh = new THREE.Mesh(waterGeometry(pos, col, data, idx), waterMaterial(false));
    mesh.name = 'espelhos';
    mesh.receiveShadow = true;
    return mesh;
}

function waterGeometry(pos, col, data, idx) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(Float32Array.from(pos, (_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('aPool', new THREE.Float32BufferAttribute(data, 4));
    g.setIndex(idx);
    return g;
}

/** Água de canal: recebe a malha da calha já deformada. */
export function canalWaterMesh(geometry) {
    const n = geometry.attributes.position.count;
    const data = new Float32Array(n * 4);
    const col = new Float32Array(n * 3);
    const c = new THREE.Color(0x5a5f3c);
    for (let i = 0; i < n; i++) {
        data.set([0, 0.12, 1, 0.9], i * 4);
        col.set([c.r, c.g, c.b], i * 3);
    }
    geometry.setAttribute('aPool', new THREE.BufferAttribute(data, 4));
    geometry.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mesh = new THREE.Mesh(geometry, waterMaterial(true));
    mesh.name = 'canalWater';
    mesh.receiveShadow = true;
    return mesh;
}

const mats = {};
function waterMaterial(canal) {
    if (mats[canal]) return mats[canal];
    const mat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.045, ior: 1.333, envMapIntensity: canal ? 0.7 : 1 });
    mat.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, { uTime, uAguaNoite: night, uFoam: { value: foamTexture() }, uWaveN: { value: textureSet('waterNormal').normalMap } });
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', `#include <common>
                attribute vec4 aPool;
                varying vec4 vPool;
                varying vec3 vWp;`)
            .replace('#include <begin_vertex>', `#include <begin_vertex>
                vPool = aPool;
                vWp = position;`);
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', `#include <common>
                uniform float uTime, uAguaNoite;
                uniform sampler2D uFoam, uWaveN;
                varying vec4 vPool;
                varying vec3 vWp;
                vec3 waterN;
                float waterFoam;
                vec2 h2(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
                // anel de gota por célula: raio cresce com a idade, amplitude morre
                vec2 drops(vec2 p, float t) {
                    vec2 cell = floor(p);
                    vec2 h = h2(cell);
                    float beat = t * (0.8 + h.x * 0.5) + h.y;
                    float age = fract(beat);
                    vec2 o = (h2(cell + floor(beat) * 7.0) - 0.5) * 0.5;
                    vec2 d = fract(p) - 0.5 - o;
                    float r = length(d) + 1e-4;
                    float w = r - age * 0.42;
                    return d / r * sin(w * 46.0) * exp(-w * w * 420.0) * (1.0 - age) * (1.0 - smoothstep(0.32, 0.46, r));
                }`)
            .replace('#include <color_fragment>', `
                {
                    vec2 p = vWp.xz;
                    float dist = length(vViewPosition);
                    float flow = vPool.z;
                    float fade = 1.0 / (1.0 + dist * 0.03);
                    vec2 run = vec2(0.0, uTime * 0.55) * flow;
                    vec2 a = texture2D(uWaveN, p * vec2(0.62, 0.62 - flow * 0.3) - run * 0.42 + uTime * vec2(0.031, -0.027)).xy * 2.0 - 1.0;
                    vec2 b = texture2D(uWaveN, p.yx * vec2(0.23 - flow * 0.1, 0.23) + uTime * vec2(-0.021, 0.017) - run.yx * 0.16).xy * 2.0 - 1.0;
                    vec2 n = (a * 0.5 + b * 0.5) * (0.055 + 0.10 * vPool.y + 0.035 * flow);
                    float stir = vPool.y * fade;
                    if (stir > 0.02) n += (drops(p * 1.9, uTime) + drops(p * 3.1 + 17.0, uTime * 1.2) * 0.8 + drops(p * 5.3 + 41.0, uTime * 1.4) * 0.6) * min(1.0, stir * 1.8) * 0.5;
                    n += (texture2D(uWaveN, p * 1.7 + uTime * vec2(0.4, -0.35)).xy * 2.0 - 1.0) * vPool.x * 0.4;

                    // fundo refratado: o olhar entra na água e o desvio cresce com a profundidade
                    vec3 eye = normalize((vec4(vViewPosition, 0.0) * viewMatrix).xyz);
                    vec2 bed = p - eye.xz / max(0.35, eye.y) * vPool.w * 0.72 - n * vPool.w * 1.6;
                    vec3 base = vColor.rgb;
                    vec2 grid = abs(fract(bed / 0.2) - 0.5);
                    float aa = max(fwidth(bed.x), fwidth(bed.y)) / 0.2;
                    float grout = smoothstep(0.5 - 0.045 - aa, 0.5 - 0.03 + aa * 0.2, max(grid.x, grid.y)) * (1.0 - smoothstep(0.25, 0.9, aa));
                    vec2 tone = h2(floor(bed / 0.2));
                    vec3 tile = base * (0.88 + 0.2 * tone.x) * (1.0 - 0.35 * grout);
                    vec3 bank = texture2D(uFoam, bed * 0.11).rgb;
                    vec3 murk = base * (0.55 + 0.55 * bank.b) * mix(0.75, 1.1, bank.r * bank.b);
                    base = mix(tile, murk, flow);
                    // cáusticas: duas rendas que se cruzam
                    float c1 = texture2D(uFoam, bed * 0.33 + uTime * vec2(0.021, 0.016)).r;
                    float c2 = texture2D(uFoam, bed.yx * 0.29 - uTime * vec2(0.018, 0.023)).r;
                    base *= 0.86 + 1.5 * pow(min(c1, c2), 3.0) * (1.0 - flow) * (1.0 - uAguaNoite);
                    float path = vPool.w / max(0.4, eye.y);
                    base *= exp(-mix(vec3(0.62, 0.16, 0.11), vec3(0.5, 0.42, 0.72), flow) * path);

                    float lace = texture2D(uFoam, p * 0.55 - run * 0.5 + n * 0.6 + uTime * vec2(0.03, 0.02)).r;
                    float bubble = texture2D(uFoam, p * 1.3 - run * 1.2 + n).g;
                    float cover = vPool.x * 0.95 + vPool.y * 0.10;
                    // no canal, linhas de espuma e folhas seguem a corrente
                    float line = texture2D(uFoam, vec2(p.x * 0.5, p.y * 0.045 - uTime * 0.025)).b;
                    cover += flow * smoothstep(0.62, 0.86, line) * 0.32;
                    waterFoam = smoothstep(1.0 - cover, 1.0 - cover + 0.3, lace) * (0.45 + 0.55 * bubble) * smoothstep(0.04, 0.2, cover);
                    diffuseColor.rgb = mix(base, vec3(0.93, 0.96, 0.97) * (0.7 + 0.3 * bubble) * mix(1.0, 0.6, flow), waterFoam);
                    waterN = normalize(vec3(n.x, 1.0, n.y));
                }`)
            .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
                roughnessFactor = mix(roughnessFactor + clamp(length(vViewPosition) * 0.0012, 0.0, 0.12), 0.75, waterFoam);`)
            .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(waterN, 0.0)).xyz);')
            .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
                totalEmissiveRadiance += (vec3(0.05, 0.30, 0.42) * vColor.rgb + vec3(0.1, 0.3, 0.4) * waterFoam) * uAguaNoite * (1.0 - vPool.z);`);
    };
    mat.customProgramCacheKey = () => 'orlaAgua';
    return mats[canal] = mat;
}
