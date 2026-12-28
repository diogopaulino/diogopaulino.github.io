/**
 * forest — Mata Atlântica das encostas e mangue das margens.
 *
 * Longe: a copa é um material. Uma textura de células (copas de 6–12 m, com cúpula, vão e tom próprios)
 * é projetada no terreno em duas escalas e perturba a normal, então a encosta tem grão de floresta.
 * Perto: árvores inteiras em cartões que encaram a câmera, com a luz gravada em seis direções
 * (sombra própria e contraluz), então o sol do filme as ilumina como volume.
 */
import * as THREE from 'three';
import { fbm2, seeded, smoothstep } from '../../shared/gfx/core.js';
import { pbrSet } from '../../shared/gfx/assets.js';
import { weatherNoise, loadSurfaceMap } from './surface.js';

const CELL = 512;
const TILE = 96; // m cobertos por um ladrilho de copas

/** RG = normal da copa, B = altura da cúpula, A = tom da árvore. */
function crownTexture() {
    const n = 14;
    const rnd = seeded(41);
    const pts = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) pts.push([(i + 0.15 + rnd() * 0.7) / n, (j + 0.15 + rnd() * 0.7) / n, 0.62 + rnd() * 0.5, rnd()]);
    const h = new Float32Array(CELL * CELL);
    const id = new Float32Array(CELL * CELL);
    for (let y = 0; y < CELL; y++) {
        for (let x = 0; x < CELL; x++) {
            const u = (x + 0.5) / CELL + (fbm2(x / 20, y / 20, 2, 0, 5) - 0.5) * 0.016;
            const v = (y + 0.5) / CELL + (fbm2(x / 20, y / 20, 2, 0, 6) - 0.5) * 0.016;
            const ci = Math.floor(u * n);
            const cj = Math.floor(v * n);
            let best = 0;
            let who = 0;
            for (let b = -1; b <= 1; b++) {
                for (let a = -1; a <= 1; a++) {
                    const p = pts[((cj + b + n) % n) * n + ((ci + a + n) % n)];
                    const dx = u - p[0] - Math.floor((ci + a) / n);
                    const dy = v - p[1] - Math.floor((cj + b) / n);
                    const r = (dx * dx + dy * dy) * n * n / (p[2] * p[2]);
                    const k = r < 1 ? Math.sqrt(1 - r) * p[2] : 0;
                    if (k > best) { best = k; who = p[3]; }
                }
            }
            h[y * CELL + x] = best + (fbm2(x / 9, y / 9, 2, 0, 7) - 0.5) * 0.3 * Math.min(1, best * 3);
            id[y * CELL + x] = who;
        }
    }
    const data = new Uint8Array(CELL * CELL * 4);
    for (let y = 0; y < CELL; y++) {
        for (let x = 0; x < CELL; x++) {
            const o = y * CELL + x;
            const gx = h[y * CELL + ((x + 1) % CELL)] - h[y * CELL + ((x - 1 + CELL) % CELL)];
            const gy = h[((y + 1) % CELL) * CELL + x] - h[((y - 1 + CELL) % CELL) * CELL + x];
            data[o * 4] = 127.5 - Math.max(-1, Math.min(1, gx * 5)) * 127;
            data[o * 4 + 1] = 127.5 - Math.max(-1, Math.min(1, gy * 5)) * 127;
            data[o * 4 + 2] = Math.max(0, Math.min(1, h[o] / 1.1)) * 255;
            data[o * 4 + 3] = id[o] * 255;
        }
    }
    const t = new THREE.DataTexture(data, CELL, CELL, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
}

/** Terreno: mata, capoeira aberta nas encostas baixas, rocha onde é íngreme, lama na beira d'água. */
export function terrainMaterial() {
    const grass = pbrSet('aerial_grass_rock');
    const rock = pbrSet('aerial_rocks_02');
    const earth = pbrSet('dirt_floor');
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, envMapIntensity: 0.55 });
    const uniforms = {
        uCrown: { value: crownTexture() }, uGrass: { value: grass.map }, uRock: { value: rock.map },
        uEarth: { value: earth.map }, uWeather: { value: weatherNoise() }
    };
    mat.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, uniforms);
        s.vertexShader = s.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vWN;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.0)).xyz; vWN = objectNormal;');
        s.fragmentShader = s.fragmentShader
            .replace('#include <common>', `#include <common>
                varying vec3 vW; varying vec3 vWN; vec3 gN;
                uniform sampler2D uCrown, uGrass, uRock, uEarth, uWeather;`)
            .replace('#include <map_fragment>', `
                vec3 wn = normalize(vWN);
                float dist = distance(vW, cameraPosition);
                vec2 p = vW.xz;
                float big = texture2D(uWeather, p * 0.0011).r;
                float mid = texture2D(uWeather, p * 0.0067).a;
                vec4 c1 = texture2D(uCrown, p / ${TILE.toFixed(1)});
                vec4 c2 = texture2D(uCrown, mat2(0.8, -0.6, 0.6, 0.8) * p / ${(TILE * 4.7).toFixed(1)});
                float far = smoothstep(900.0, 3200.0, dist);
                vec4 cr = mix(c1, c2, 0.25 + 0.5 * far);
                // três famílias de verde
                vec3 leaf = mix(vec3(0.022, 0.042, 0.014), vec3(0.062, 0.085, 0.026), cr.a);
                leaf = mix(leaf, vec3(0.095, 0.098, 0.034), smoothstep(0.55, 0.8, mid) * 0.6);
                leaf *= (0.30 + 0.95 * cr.b) * (0.72 + 0.6 * big);
                gN = wn + vec3(cr.r * 2.0 - 1.0, 0.0, cr.g * 2.0 - 1.0) * mix(0.75, 0.5, far);
                // roçado e capim nas encostas baixas da ilha
                float open = smoothstep(0.54, 0.64, big * 0.55 + mid * 0.45) * smoothstep(120.0, 50.0, vW.y) * smoothstep(60.0, 260.0, vW.x) * (1.0 - far);
                vec3 gr = texture2D(uGrass, p / 21.0).rgb * vec3(0.62, 0.72, 0.5);
                // perto, as copas são árvores de verdade: o terreno vira chão de mata
                leaf = mix(leaf, gr * (0.34 + 0.3 * mid), 0.9 * (1.0 - smoothstep(700.0, 1700.0, dist)) * step(0.0, vW.x));
                leaf *= 1.0 - 0.68 * step(vW.x, 0.0) * (1.0 - smoothstep(900.0, 2200.0, dist));
                leaf = mix(leaf, gr, open);
                gN = mix(gN, wn, open);
                float cliff = smoothstep(0.70, 0.56, wn.y + (mid - 0.5) * 0.35) * (1.0 - 0.6 * far);
                leaf = mix(leaf, texture2D(uRock, vec2(p.x + p.y, vW.y * 1.6) / 38.0).rgb * vec3(0.44, 0.43, 0.38), cliff * 0.85);
                // terra batida na área urbana e lama na margem
                float town = smoothstep(9.0, 3.0, vW.y) * smoothstep(-6.0, 4.0, vW.x) * smoothstep(1100.0, 620.0, abs(p.y));
                vec3 ea = texture2D(uEarth, p / 7.0).rgb;
                ea = mix(vec3(dot(ea, vec3(0.3, 0.6, 0.1))), ea, 0.4) * mix(vec3(0.45, 0.42, 0.33), vec3(0.30, 0.34, 0.20), smoothstep(0.4, 0.62, mid));
                leaf = mix(leaf, ea, town);
                gN = mix(gN, wn, town);
                float mud = smoothstep(0.75, 0.15, vW.y);
                leaf = mix(leaf, vec3(0.055, 0.046, 0.032), mud);
                diffuseColor.rgb = leaf;`)
            .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(normalize(gN), 0.0)).xyz);')
            .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.95, 0.35, smoothstep(0.45, 0.1, vW.y));');
    };
    return mat;
}

// Atlas de árvores inteiras (tests/santos-1908/trees.py): linhas = espécie, colunas = indivíduo.
export const TREE = { figueira: 0, canela: 1, palmeira: 2, mangue: 3 };

function treeMaterial() {
    const map = loadSurfaceMap('../arvores.webp', true, 1536);
    const light = loadSurfaceMap('../arvores_luz.webp', false);
    const card = `
        attribute vec4 aTree; // coluna, linha, espelho, altura relativa
        varying vec2 vCell; varying vec3 vBx; varying vec3 vBz; varying float vFlip;`;
    // o cartão gira em torno do próprio eixo e encara quem olha (câmera, espelho d'água ou sol)
    const turn = `
        vec3 root = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        float wide = length(instanceMatrix[0].xyz);
        vec3 look = isPerspectiveMatrix(projectionMatrix) ? cameraPosition - root : vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
        look.y = 0.0; look = normalize(look + vec3(1e-4, 0.0, 0.0));
        vBz = look; vBx = vec3(look.z, 0.0, -look.x);
        vCell = (vec2(aTree.x, 3.0 - aTree.y) + vec2(mix(uv.x, 1.0 - uv.x, aTree.z), uv.y * 0.97)) / 4.0;
        vFlip = 1.0 - 2.0 * aTree.z;
        vec3 transformed = root + (vBx * position.x + vec3(0.0, position.y * 0.97 * aTree.w, 0.0)) * wide;
        // vento: a copa balança, o pé não
        transformed += vBx * sin(uTime * 1.1 + root.x * 0.13 + root.z * 0.07) * 0.012 * wide * position.y * position.y;`;
    const project = `
        vec4 mvPosition = viewMatrix * vec4(transformed, 1.0);
        gl_Position = projectionMatrix * mvPosition;`;
    const time = { value: 0 };
    const vertex = (src) => src
        .replace('#include <common>', `#include <common>\nuniform float uTime;${card}`)
        .replace('#include <begin_vertex>', turn)
        .replace('#include <project_vertex>', project)
        .replace('#include <worldpos_vertex>', 'vec4 worldPosition = vec4(transformed, 1.0);');
    const head = `#include <common>
        uniform sampler2D uTree, uLight; varying vec2 vCell; varying vec3 vBx; varying vec3 vBz; varying float vFlip;
        // longe, o mipmap afina a copa: devolve a cobertura perdida
        float treeAlpha(float a) {
            vec2 d = fwidth(vCell) * 1536.0;
            return a * (1.0 + max(0.0, log2(max(d.x, d.y))) * 0.28);
        }`;
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, side: THREE.DoubleSide, envMapIntensity: 0.7 });
    mat.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, { uTree: { value: map }, uLight: { value: light }, uTime: time });
        s.vertexShader = vertex(s.vertexShader);
        s.fragmentShader = s.fragmentShader
            .replace('#include <common>', head)
            .replace('#include <map_fragment>', `
                vec4 tx = texture2D(uTree, vCell);
                if (treeAlpha(tx.a) < 0.5) discard;
                diffuseColor.rgb *= tx.rgb;
                vec3 near6 = texture2D(uLight, vec2(vCell.x, 0.5 + vCell.y * 0.5)).rgb;
                vec3 far6 = texture2D(uLight, vec2(vCell.x, vCell.y * 0.5)).rgb;
                near6 *= near6; far6 *= far6;`)
            .replace('#include <normal_fragment_begin>', `
                float faceDirection = 1.0;
                vec3 normal = normalize((viewMatrix * vec4(normalize(vBz * 0.6 + vec3(0.0, 0.8, 0.0)), 0.0)).xyz);
                vec3 nonPerturbedNormal = normal;`)
            .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
                {
                    // sol decomposto no referencial do cartão; os pesos somam 1
                    vec3 sun = normalize((vec4(directionalLights[0].direction, 0.0) * viewMatrix).xyz);
                    vec3 l = vec3(dot(sun, vBx) * vFlip, sun.y, dot(sun, vBz));
                    vec3 w = l * l;
                    float lit = w.x * (l.x > 0.0 ? near6.r : near6.g) + w.y * near6.b + w.z * (l.z > 0.0 ? far6.r : far6.g);
                    reflectedLight.directDiffuse = diffuseColor.rgb * RECIPROCAL_PI * directionalLights[0].color * lit * 1.25;
                    reflectedLight.directSpecular = vec3(0.0);
                    reflectedLight.indirectDiffuse *= 0.12 + 0.88 * far6.b;
                    reflectedLight.indirectSpecular *= far6.b * 0.35;
                }`);
    };
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
    depth.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, { uTree: { value: map }, uTime: time });
        s.vertexShader = vertex(s.vertexShader);
        s.fragmentShader = s.fragmentShader
            .replace('#include <common>', head.replace(', uLight', ''))
            .replace('#include <map_fragment>', 'if (texture2D(uTree, vCell).a < 0.5) discard;');
    };
    return { mat, depth, time };
}

let shared = null;
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();

/**
 * Planta árvores: list = [{ x, y, z, s (largura da copa, m), sy (esticamento), kind (TREE.*) }].
 * Uma chamada de desenho e dois triângulos por árvore.
 */
export function plantTrees(list, { seed = 3, cast = false } = {}) {
    shared ??= treeMaterial();
    const rnd = seeded(seed);
    const g = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
    const data = new Float32Array(list.length * 4);
    const mesh = new THREE.InstancedMesh(g, shared.mat, list.length);
    list.forEach((t, i) => {
        mesh.setMatrixAt(i, _m.compose(_p.set(t.x, t.y, t.z), _q, _s.setScalar(t.s)));
        data.set([Math.floor(rnd() * 4), t.kind ?? 0, rnd() < 0.5 ? 1 : 0, (t.sy ?? 1) * (0.92 + rnd() * 0.16)], i * 4);
        const k = 0.72 + rnd() * 0.5;
        mesh.setColorAt(i, _c.setRGB(k * (0.9 + rnd() * 0.25), k, k * (0.85 + rnd() * 0.2)));
    });
    g.setAttribute('aTree', new THREE.InstancedBufferAttribute(data, 4));
    mesh.customDepthMaterial = shared.depth;
    mesh.castShadow = cast;
    mesh.computeBoundingSphere();
    mesh.boundingSphere.radius += 30;
    mesh.name = 'arvores';
    return mesh;
}

export function updateTrees(t) {
    if (shared) shared.time.value = t;
}
