/**
 * forest — Mata Atlântica das encostas e mangue das margens.
 *
 * Longe: a copa é um material. Uma textura de células (copas de 6–12 m, com cúpula, vão e tom próprios)
 * é projetada no terreno em duas escalas e perturba a normal, então a encosta tem grão de floresta.
 * Perto: árvores instanciadas de cartões de folhagem com normais de copa, que quebram a silhueta.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fbm2, seeded, smoothstep } from '../../shared/gfx/core.js';
import { pbrSet } from '../../shared/gfx/assets.js';
import { weatherNoise } from './surface.js';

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
                // três famílias de verde; embaúbas prateadas salpicadas
                vec3 leaf = mix(vec3(0.022, 0.042, 0.014), vec3(0.062, 0.085, 0.026), cr.a);
                leaf = mix(leaf, vec3(0.095, 0.098, 0.034), smoothstep(0.55, 0.8, mid) * 0.6);
                leaf = mix(leaf, vec3(0.13, 0.15, 0.10), smoothstep(0.965, 0.99, c1.a) * (1.0 - far));
                leaf *= (0.30 + 0.95 * cr.b) * (0.72 + 0.6 * big);
                gN = wn + vec3(cr.r * 2.0 - 1.0, 0.0, cr.g * 2.0 - 1.0) * mix(0.75, 0.5, far);
                // roçado e capim nas encostas baixas da ilha
                float open = smoothstep(0.54, 0.64, big * 0.55 + mid * 0.45) * smoothstep(120.0, 50.0, vW.y) * smoothstep(60.0, 260.0, vW.x) * (1.0 - far);
                vec3 gr = texture2D(uGrass, p / 21.0).rgb * vec3(0.62, 0.72, 0.5);
                leaf = mix(leaf, gr, open);
                gN = mix(gN, wn, open);
                float cliff = smoothstep(0.70, 0.56, wn.y + (mid - 0.5) * 0.35) * (1.0 - 0.6 * far);
                leaf = mix(leaf, texture2D(uRock, vec2(p.x + p.y, vW.y) / 26.0).rgb * 0.55, cliff);
                // terra batida na área urbana e lama na margem
                float town = smoothstep(9.0, 3.0, vW.y) * smoothstep(-6.0, 4.0, vW.x) * smoothstep(1100.0, 620.0, abs(p.y));
                vec3 ea = texture2D(uEarth, p / 7.0).rgb;
                ea = mix(vec3(dot(ea, vec3(0.3, 0.6, 0.1))), ea, 0.4) * mix(vec3(0.44, 0.42, 0.38), vec3(0.30, 0.34, 0.20), smoothstep(0.4, 0.62, mid));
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

/** Galho com folhas: alfa na silhueta de cada folha, tom variando do miolo à ponta. */
function sprayTexture(seed, hue) {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    const rnd = seeded(seed);
    for (let layer = 0; layer < 3; layer++) {
        for (let i = 0; i < 150; i++) {
            const a = rnd() * Math.PI * 2;
            const r = Math.pow(rnd(), 0.62) * (112 - layer * 14);
            const lump = 0.8 + 0.2 * Math.sin(a * 5 + seed);
            g.save();
            g.translate(128 + Math.cos(a) * r * lump, 128 + Math.sin(a) * r * lump);
            g.rotate(a + (rnd() - 0.5) * 2.4);
            g.fillStyle = `hsl(${hue + rnd() * 22 - 11}, ${30 + rnd() * 18}%, ${9 + layer * 6 + rnd() * 9}%)`;
            g.beginPath();
            g.ellipse(0, 0, 9 + rnd() * 6, 3.4 + rnd() * 2.4, 0, 0, Math.PI * 2);
            g.fill();
            g.restore();
        }
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
}

/** Copa unitária (raio 1, base em y = 0): cartões em lóbulos, normal apontando para fora da copa. */
function crownGeometry(seed, cards, spread = 1) {
    const rnd = seeded(seed);
    const parts = [];
    const v = new THREE.Vector3();
    const dir = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const Z = new THREE.Vector3(0, 0, 1);
    for (let i = 0; i < cards; i++) {
        const y = 1 - (i + 0.5) / cards * 1.55;
        const a = i * 2.39996 + rnd() * 0.5;
        const r = Math.sqrt(Math.max(0, 1 - y * y));
        dir.set(Math.cos(a) * r, y, Math.sin(a) * r);
        const s = 0.95 + rnd() * 0.5;
        const g = new THREE.PlaneGeometry(s, s);
        q.setFromUnitVectors(Z, v.copy(dir).add(new THREE.Vector3(rnd() - 0.5, rnd() * 0.6, rnd() - 0.5)).normalize());
        g.applyQuaternion(q);
        const k = 0.58 + rnd() * 0.2;
        g.translate(dir.x * k * spread, 0.95 + dir.y * k * 0.72, dir.z * k * spread);
        const pos = g.attributes.position;
        const nor = g.attributes.normal;
        const col = new Float32Array(pos.count * 3);
        for (let j = 0; j < pos.count; j++) {
            v.fromBufferAttribute(pos, j);
            v.y -= 0.7;
            const ao = 0.32 + 0.68 * smoothstep(-0.5, 0.9, v.y) * smoothstep(0.1, 1.0, v.length());
            v.normalize();
            v.y = v.y * 0.8 + 0.35;
            v.normalize();
            nor.setXYZ(j, v.x, v.y, v.z);
            col[j * 3] = col[j * 3 + 1] = col[j * 3 + 2] = ao;
        }
        g.setAttribute('color', new THREE.BufferAttribute(col, 3));
        parts.push(g);
    }
    return mergeGeometries(parts);
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();

/** list: [{ x, y, z, s (raio da copa, m), sy }]. Três variantes de copa, uma chamada cada. */
export function plantTrees(list, { cards = 22, hue = 92, seed = 3, cast = false, wind = null } = {}) {
    const group = new THREE.Group();
    const rnd = seeded(seed);
    for (let v = 0; v < 3; v++) {
        const mine = list.filter((_, i) => i % 3 === v);
        if (!mine.length) continue;
        const mat = new THREE.MeshStandardMaterial({
            map: sprayTexture(seed * 7 + v, hue + v * 5), alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.88,
            vertexColors: true, envMapIntensity: 0.6
        });
        // cartão visto de trás continua iluminado como copa, não como folha virada
        mat.onBeforeCompile = (s) => {
            s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', `
                float faceDirection = 1.0;
                vec3 normal = normalize(vNormal);
                vec3 nonPerturbedNormal = normal;`);
        };
        const mesh = new THREE.InstancedMesh(crownGeometry(seed * 13 + v, cards, 1 + v * 0.12), mat, mine.length);
        mine.forEach((t, i) => {
            _q.setFromEuler(_e.set((rnd() - 0.5) * 0.2, rnd() * 6.28, (rnd() - 0.5) * 0.2));
            _m.compose(_p.set(t.x, t.y, t.z), _q, _s.set(t.s, t.s * (t.sy ?? 1), t.s));
            mesh.setMatrixAt(i, _m);
            mesh.setColorAt(i, _c.setHSL(0.24 + rnd() * 0.06, 0.12 + rnd() * 0.16, 0.62 + rnd() * 0.34));
        });
        mesh.castShadow = cast;
        mesh.receiveShadow = false;
        mesh.computeBoundingSphere();
        mesh.name = `mata-${v}`;
        group.add(mesh);
    }
    return group;
}
