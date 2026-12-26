/**
 * Skyline da orla — a "muralha" de torres residenciais de Santos.
 *
 * Três tipologias reais da Av. Vicente de Carvalho / Presidente Wilson / Bartolomeu de Gusmão:
 *   kind 0 — edifícios residenciais com varandas contínuas ou moduladas, portas-balcão de vidro,
 *            forro amadeirado nas sacadas e pastilhas cerâmicas;
 *   kind 1 — torres modernistas dos anos 60–80 (incluindo os famosos "prédios tortos" entre os
 *            canais 3 e 6, inclinados 1,3–2,2° sobre argila marinha), janelas recuadas, brises,
 *            venezianas e pilotis no térreo;
 *   kind 2 — edifícios contemporâneos envidraçados com pele de vidro laminado verde-azulado.
 *
 * Otimizações:
 *   - faces inferiores (-Y, enterradas) removidas de todos os prismas (−17 % de triângulos);
 *   - torres, coroamentos e quadras distantes numa malha só; as distantes ficam no fim do
 *     índice e o passe de sombra não as desenha;
 *   - guarda-corpos (vidro, ferro, alvenaria) e gradis dos jardins no mesmo lote instanciado.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { seeded } from '../../shared/gfx/core.js';
import { ZONES, CANALS, LAND_Y } from './config.js';
import { X_WEST, X_EAST } from './terrain.js';
import { shadowSubset } from './flora.js';

const FLOOR_H = 3.0;
const BAY = 3.4;

const TINTS = [
    0xf3eee5, 0xeae3d5, 0xded8cc, 0xf6f2eb, 0xd8dfe2, 0xe7dac5, 0xd1c8ba, 0xebe7df,
    0xdacbb3, 0xcbd4d7, 0xf0e7d8, 0xe3ded7, 0xc4ccd0, 0xe7d4bf,
    // pintura desbotada pela maresia: verde-água, salmão, azul-claro, creme, telha
    0xc6d3c4, 0xe2bfa8, 0xb9cbd4, 0xecdcb4, 0xc08f74
];
// Tons arquitetônicos sóbrios (concreto aparente, pastilha grafite, ardósia, calcário escuro)
const ACCENTS = [0x8b9296, 0x9b9286, 0x6f7b84, 0xa8a49b, 0x7c847c, 0x8e7c6c, 0x5c6770];

const RESERVED = [
    ...CANALS.map((c) => [c.x - 16, c.x + 16]),
    [-115, -93], // Av. Ana Costa
    [-36, -4],   // Pinacoteca
    [70, 102],   // Basílica do Embaré
    [288, 352]   // Aquário / Ponta da Praia (prédios baixos)
];
const reserved = (x0, x1) => RESERVED.some(([a, b]) => x1 > a && x0 < b);

/** Prisma indexado sem a face inferior (-Y, invisível), com UV por vãos × pavimentos. */
function towerGeometry(w, h, d, floors, bays, baysSide, tint, seed, kind) {
    const src = new THREE.BoxGeometry(w, h, d);
    src.translate(0, h / 2, 0);
    const sp = src.attributes.position;
    const sn = src.attributes.normal;
    const suv = src.attributes.uv;
    // BoxGeometry: faces 0 (+x), 1 (-x), 2 (+y), 3 (-y, descartada), 4 (+z), 5 (-z)
    const keepFaces = [0, 1, 2, 4, 5];
    const vCount = keepFaces.length * 4;
    const pos = new Float32Array(vCount * 3);
    const nor = new Float32Array(vCount * 3);
    const uv = new Float32Array(vCount * 2);
    const col = new Float32Array(vCount * 3);
    const info = new Float32Array(vCount * 2);
    const idx = new Uint16Array(keepFaces.length * 6);
    const c = new THREE.Color(tint);

    keepFaces.forEach((face, fi) => {
        const nb = face < 2 ? baysSide : bays;
        for (let k = 0; k < 4; k++) {
            const sv = face * 4 + k;
            const dv = fi * 4 + k;
            pos[dv * 3] = sp.getX(sv);
            pos[dv * 3 + 1] = sp.getY(sv);
            pos[dv * 3 + 2] = sp.getZ(sv);
            nor[dv * 3] = sn.getX(sv);
            nor[dv * 3 + 1] = sn.getY(sv);
            nor[dv * 3 + 2] = sn.getZ(sv);
            if (face === 2) {
                uv[dv * 2] = suv.getX(sv) * (w / 4);
                uv[dv * 2 + 1] = suv.getY(sv) * (d / 4);
            } else {
                uv[dv * 2] = suv.getX(sv) * nb;
                uv[dv * 2 + 1] = suv.getY(sv) * floors;
            }
            col[dv * 3] = c.r;
            col[dv * 3 + 1] = c.g;
            col[dv * 3 + 2] = c.b;
            info[dv * 2] = seed;
            info[dv * 2 + 1] = kind;
        }
        const b = fi * 4;
        const oi = fi * 6;
        idx[oi] = b; idx[oi + 1] = b + 2; idx[oi + 2] = b + 1;
        idx[oi + 3] = b + 2; idx[oi + 4] = b + 3; idx[oi + 5] = b + 1;
    });
    src.dispose();

    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aInfo', new THREE.BufferAttribute(info, 2));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    return g;
}

function plainBox(w, h, d, x, y, z, tint, seed) {
    const g = towerGeometry(w, h, d, 1, 1, 1, tint, seed, 3);
    g.translate(x, y, z);
    return g;
}

/**
 * Fachada desenhada no fragmento, com profundidade de verdade:
 *
 *   vão recuado   o vidro fica R metros atrás da parede. O raio de visão, em coordenadas do
 *                 vão, avança s·R (s = d.xy / d.z); se sai da abertura, o pixel é a espaleta.
 *   cômodo        do vidro para dentro o mesmo raio encontra a primeira face de uma caixa de
 *                 4 m (interior mapping): teto, piso, laterais e fundo, com luz caindo em
 *                 exp(−t/2). À noite a mesma caixa serve de ambiente aceso.
 *
 * Tudo some suavemente quando o vão ocupa poucos pixels, então a torre distante custa só a
 * grade de janelas.
 */
function facadeMaterial(nightUniform) {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.84, metalness: 0, envMapIntensity: 1.05 });
    m.name = 'orlaFacade';
    m.onBeforeCompile = (sh) => {
        sh.uniforms.uNightLights = nightUniform;
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', `#include <common>
                attribute vec2 aInfo;
                varying vec2 vFacUv;
                varying vec2 vInfo;
                varying vec3 vFacN;
                varying vec3 vFacP;`)
            .replace('#include <begin_vertex>', `#include <begin_vertex>
                vFacUv = uv;
                vInfo = aInfo;
                vFacN = normal;
                vFacP = (modelMatrix * vec4(position, 1.0)).xyz;`);
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', `#include <common>
                uniform float uNightLights;
                varying vec2 vFacUv;
                varying vec2 vInfo;
                varying vec3 vFacN;
                varying vec3 vFacP;
                float facGlass;
                float facRough;
                vec3 facEmit;
                float facHash(vec2 p) {
                    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
                    p3 += dot(p3, p3.yzx + 33.33);
                    return fract((p3.x + p3.y) * p3.z);
                }
                float facBox(vec2 p, vec2 a, vec2 b, vec2 aa) {
                    vec2 k = smoothstep(a - aa, a + aa, p) * (1.0 - smoothstep(b - aa, b + aa, p));
                    return k.x * k.y;
                }`)
            .replace('#include <color_fragment>', `#include <color_fragment>
                {
                    facGlass = 0.0; facRough = 0.86; facEmit = vec3(0.0);
                    vec3 wall = diffuseColor.rgb;
                    float kind = vInfo.y;
                    float seed = vInfo.x;
                    if (abs(vFacN.y) > 0.5 || kind > 2.5) {
                        float roof = step(0.5, abs(vFacN.y));
                        float n = facHash(floor(vFacUv * 5.0) + seed);
                        diffuseColor.rgb = mix(wall * 0.86, vec3(0.42, 0.41, 0.39), roof * 0.72) * (0.94 + 0.12 * n);
                    } else {
                        vec2 cell = floor(vFacUv);
                        vec2 f = fract(vFacUv);
                        vec2 aa = fwidth(vFacUv) * 0.8 + 0.0005;
                        float detail = 1.0 - smoothstep(0.02, 0.11, max(aa.x, aa.y));
                        float h1 = facHash(cell + seed * 17.0);
                        float h2 = facHash(cell * 1.7 + seed * 5.0 + 3.0);
                        float ground = step(vFacUv.y, 1.0);
                        float col3 = mod(cell.x + floor(seed * 3.0), 3.0);

                        // proporção do vão por tipologia; a cada três colunas, banheiro ou serviço
                        float slim = seed * 0.09;
                        vec2 a = kind < 0.5 ? vec2(0.09 + slim, 0.05) : kind < 1.5 ? vec2(0.15 + slim, 0.3) : vec2(0.03, 0.07);
                        vec2 b = kind < 0.5 ? vec2(0.91 - slim, 0.8) : kind < 1.5 ? vec2(0.85 - slim, 0.8) : vec2(0.97, 0.94);
                        float service = kind > 0.5 && kind < 1.5 && seed > 0.35 ? step(col3, 0.5) * (1.0 - ground) : 0.0;
                        a = mix(a, vec2(0.36, 0.5), service);
                        b = mix(b, vec2(0.64, 0.8), service);
                        a = mix(a, vec2(0.12, 0.02), ground);
                        b = mix(b, vec2(0.88, 0.86), ground);
                        float open = facBox(f, a, b, aa);

                        // ---- parede: pintura, faixas de pastilha, laje, escorridos ----
                        float band = step(0.7, facHash(vec2(cell.x, seed * 13.0)));
                        vec3 tile = seed < 0.35 ? vec3(0.5, 0.63, 0.66) : seed < 0.7 ? vec3(0.72, 0.58, 0.47) : vec3(0.6, 0.66, 0.55);
                        vec3 w = wall * mix(vec3(1.0), tile, band * 0.5);
                        // peitoril ou vão entre janelas em tom mais escuro: cada prédio com seu ritmo
                        float spandrel = step(0.5, fract(seed * 7.3)) * (1.0 - smoothstep(a.y - aa.y, a.y + aa.y, f.y)) * (1.0 - ground);
                        w *= 1.0 - spandrel * 0.2;
                        if (detail > 0.0) {
                            vec2 g = fract(vFacUv * vec2(34.0, 30.0));
                            float grout = (1.0 - step(0.12, g.x) * step(0.12, g.y)) * band;
                            w *= 1.0 - grout * 0.16 * detail;
                        }
                        float slab = 1.0 - smoothstep(0.05, 0.05 + aa.y, f.y);
                        w = mix(w, wall * 1.06, slab * (1.0 - ground) * step(0.3, fract(seed * 3.7)));
                        w *= 0.95 + 0.07 * facHash(vec2(cell.y, seed));
                        float streak = facHash(vec2(floor(vFacUv.x * 11.0), seed)) * smoothstep(0.75, 0.05, f.y);
                        w *= 1.0 - 0.09 * streak * streak;
                        w *= 0.82 + 0.18 * smoothstep(0.6, 4.0, vFacUv.y);
                        w = mix(w, mix(vec3(0.2, 0.2, 0.205), wall * 0.72, step(0.55, fract(seed * 5.1))), ground * 0.8);
                        // sombra curta sob o peitoril
                        w *= 1.0 - 0.18 * facBox(f, vec2(a.x, a.y - 0.05), vec2(b.x, a.y), aa) * detail;

                        if (kind > 0.5 && kind < 1.5 && ground < 0.5 && h1 > 0.5) {
                            // condensadora de ar sob a janela
                            float ac = facBox(f, vec2(0.24, 0.07), vec2(0.46, 0.23), aa);
                            float fan = length((f - vec2(0.38, 0.15)) * vec2(3.4, 3.0));
                            w = mix(w, vec3(0.62, 0.62, 0.6) * (fan < 0.19 ? 0.5 + 0.25 * step(0.5, fract(fan * 26.0)) : 1.0), ac * detail);
                        }

                        vec3 color = w;
                        if (open > 0.001) {
                            // raio de visão no referencial da fachada (metros → fração do vão)
                            vec3 v = normalize(vFacP - cameraPosition);
                            vec3 n = normalize(vFacN);
                            float inward = max(0.12, -dot(v, n));
                            vec2 s = vec2(dot(v, vec3(n.z, 0.0, -n.x)) / 3.4, v.y / 3.0) / inward;
                            vec2 p = f + s * mix(0.0, kind < 1.5 ? 0.2 : 0.07, detail);
                            float pane = facBox(p, a, b, aa);
                            vec3 reveal = w * (p.y > b.y ? 0.34 : p.y < a.y ? 0.95 : 0.62);

                            // caixilho: borda, montante central e travessa nas janelas antigas
                            vec2 fr = vec2(0.016, 0.02);
                            float inner = facBox(p, a + fr, b - fr, aa);
                            float mull = 1.0 - smoothstep(0.007, 0.007 + aa.x, abs(p.x - 0.5));
                            if (kind < 0.5) mull = max(mull, 1.0 - smoothstep(0.006, 0.006 + aa.x, abs(abs(p.x - 0.5) - (b.x - a.x) * 0.25)));
                            float glass = pane * mix(1.0, inner * (1.0 - mull), detail);
                            vec3 frameCol = seed < 0.4 ? vec3(0.09, 0.095, 0.1) : seed < 0.75 ? vec3(0.7, 0.7, 0.68) : vec3(0.3, 0.2, 0.13);

                            // cômodo atrás do vidro
                            vec3 paintIn = h2 < 0.4 ? vec3(0.72, 0.68, 0.6) : h2 < 0.75 ? vec3(0.62, 0.66, 0.66) : vec3(0.7, 0.55, 0.42);
                            vec3 room = paintIn * 0.2;
                            float lampFall = 0.55;
                            if (detail > 0.0) {
                                vec2 hit = (step(vec2(0.0), s) - p) / (sign(s) * max(abs(s), vec2(1e-3)));
                                float t = min(min(hit.x, hit.y), 4.2);
                                vec2 q = p + s * t;
                                vec3 face = t > 4.19 ? paintIn : hit.x < hit.y ? paintIn * 0.8 : s.y > 0.0 ? vec3(0.84) : vec3(0.32, 0.22, 0.14);
                                // fundo com quadro/estante em parte dos apartamentos
                                if (t > 4.19 && h1 > 0.35) face = mix(face, vec3(h2, 0.4 * h1, 0.3) * 0.5, facBox(q, vec2(0.3, 0.34), vec2(0.62, 0.62), aa * 4.0));
                                room = mix(room, face * mix(0.12, 0.62, exp(-t * 0.5)), detail);
                                lampFall = mix(lampFall, 0.35 + 0.65 * exp(-1.6 * length(q - vec2(0.5, 0.95))), detail);
                            }
                            // cortina de linho, persiana baixada ou vidro livre
                            float drape = step(0.46, h1) * (1.0 - ground);
                            float side = step(abs(p.x - 0.5) / (b.x - a.x), 0.5 - 0.42 * h2);
                            float shade = h1 > 0.82 ? step(mix(a.y, b.y, 0.25 + 0.6 * h2), p.y) : 1.0 - side;
                            float cur = drape * shade;
                            vec3 linen = mix(vec3(0.72, 0.68, 0.6), vec3(0.55, 0.57, 0.58), step(0.5, h2));
                            float fold = h1 > 0.82 ? 0.82 + 0.18 * step(0.35, fract(p.y * 26.0)) : 0.8 + 0.2 * sin(p.x * 70.0 + h1 * 6.0);
                            linen *= mix(0.88, fold, detail) * 0.52;
                            vec3 behind = mix(room, linen, cur);
                            behind *= 1.0 - 0.5 * smoothstep(b.y - 0.16, b.y, p.y);

                            color = mix(w, mix(reveal, mix(frameCol, behind, glass / max(pane, 1e-3)), pane), open);
                            facGlass = open * glass;
                            facRough = mix(0.86, 0.07, facGlass);

                            // noite: parte dos apartamentos acesa; portaria sempre
                            float lit = step(1.0 - 0.36 * uNightLights, h2) * step(0.02, uNightLights) * (1.0 - ground);
                            vec3 warm = h1 > 0.86 ? vec3(0.66, 0.82, 1.0) : h1 > 0.5 ? vec3(1.0, 0.72, 0.42) : vec3(1.0, 0.56, 0.26);
                            vec3 glow = mix(room * 3.4 + 0.05, linen * 1.5, cur) * lampFall;
                            facEmit = warm * glow * facGlass * uNightLights * (lit * (0.8 + 1.5 * h1) + ground * 1.5);
                            facEmit += vec3(1.0, 0.8, 0.56) * room * facGlass * ground * 0.5;
                        }
                        diffuseColor.rgb = color;
                    }
                }`)
            .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = facRough;')
            // vidro laminado: reflete mais que os 4 % de um dielétrico comum
            .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
                material.specularColorBlended = mix(material.specularColorBlended, vec3(0.21, 0.235, 0.24), facGlass);`)
            .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
                totalEmissiveRadiance += facEmit;`);
    };
    m.customProgramCacheKey = () => 'orlaFacadeV3';
    return m;
}

/** Laje de varanda com topo em reboco claro e forro inferior ripado amadeirado + fita LED suave à noite. */
function balconySlabMaterial(nightUniform) {
    const m = new THREE.MeshStandardMaterial({ color: 0xe9e5dc, roughness: 0.8 });
    m.onBeforeCompile = (sh) => {
        sh.uniforms.uNightBalc = nightUniform;
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nvarying float vSlabNy;\nvarying vec2 vSlabUv;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSlabNy = normal.y;\nvSlabUv = uv;');
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', '#include <common>\nuniform float uNightBalc;\nvarying float vSlabNy;\nvarying vec2 vSlabUv;\nvec3 slabEmit;')
            .replace('#include <color_fragment>', `#include <color_fragment>
                slabEmit = vec3(0.0);
                if (vSlabNy < -0.4) {
                    float ripa = 0.88 + 0.12 * sin(vSlabUv.x * 95.0);
                    diffuseColor.rgb = vec3(0.56, 0.39, 0.25) * ripa;
                    slabEmit = vec3(0.45, 0.26, 0.10) * uNightBalc * 0.38;
                }`)
            .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
                totalEmissiveRadiance += slabEmit;`);
    };
    m.customProgramCacheKey = () => 'orlaBalconySlabV2';
    return m;
}

/**
 * Guarda-corpo em U (frente e laterais) e gradil de jardim, na mesma malha instanciada.
 * `aRail`: 0 vidro laminado · 1 barras de ferro · 2 mureta de alvenaria. Corrimão no topo.
 */
function railMaterial() {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.3, transparent: true, side: THREE.DoubleSide, envMapIntensity: 1.15 });
    m.name = 'orlaRail';
    m.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nattribute float aRail;\nvarying vec3 vRail;')
            .replace('#include <begin_vertex>', `#include <begin_vertex>
                float along = abs(normal.x) > 0.5 ? position.z * length(instanceMatrix[2].xyz) : position.x * length(instanceMatrix[0].xyz);
                vRail = vec3(along, uv.y, aRail);`);
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vRail;\nfloat railGlass;')
            .replace('#include <color_fragment>', `#include <color_fragment>
                {
                    float ax = fwidth(vRail.x) + 1e-4;
                    float ay = fwidth(vRail.y) + 1e-4;
                    float top = smoothstep(0.945 - ay, 0.945 + ay, vRail.y);
                    float low = 1.0 - smoothstep(0.07 - ay, 0.07 + ay, vRail.y);
                    railGlass = 0.0;
                    if (vRail.z < 0.5) {
                        float post = 1.0 - smoothstep(0.022, 0.022 + ax, abs(fract(vRail.x / 1.25) - 0.5) * 1.25);
                        float solid = max(max(top, low), post * 0.9);
                        railGlass = 1.0 - solid;
                        diffuseColor = mix(vec4(diffuseColor.rgb * 0.5, 0.36), vec4(0.5, 0.52, 0.53, 1.0), solid);
                    } else if (vRail.z < 1.5) {
                        float w = ax / 0.12;
                        float d = abs(fract(vRail.x / 0.12) - 0.5);
                        float bar = mix(1.0 - smoothstep(0.075 - w * 0.5, 0.075 + w * 0.5, d), 0.17, clamp(w - 0.35, 0.0, 1.0));
                        diffuseColor.a = max(max(top, low), bar);
                    } else {
                        float cope = smoothstep(0.9 - ay, 0.9 + ay, vRail.y);
                        diffuseColor.rgb *= mix(0.93, 1.08, cope) * (1.0 - 0.12 * smoothstep(0.35, 0.0, vRail.y));
                    }
                }`)
            .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vRail.z > 1.5 ? 0.85 : mix(0.42, 0.06, railGlass);');
    };
    m.customProgramCacheKey = () => 'orlaRail';
    return m;
}

export function createCity(quality) {
    const root = new THREE.Group();
    root.name = 'city';
    const rnd = seeded(0x5a705);
    const uNight = { value: 0 };

    const towers = [];
    const farTowers = [];
    const detailRnd = seeded(3325);
    const tops = [];
    const slabs = [];
    const rails = [];
    const beacons = [];
    const footprints = [];
    const m4 = new THREE.Matrix4();
    const tilt = new THREE.Matrix4();
    const local = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();

    const addTower = ({ x, z, w, d, floors, front, lean = 0, leanDir = 0 }) => {
        const h = floors * FLOOR_H;
        const bays = Math.max(2, Math.round(w / BAY));
        const baysSide = Math.max(2, Math.round(d / BAY));
        const tint = rnd.pick(TINTS);
        const seed = rnd();
        const kind = front ? (rnd() < 0.72 ? 0 : rnd() < 0.6 ? 1 : 2) : (rnd() < 0.4 ? 0 : rnd() < 0.75 ? 1 : 2);
        const g = towerGeometry(w, h, d, floors, bays, baysSide, tint, seed, kind);
        e.set(Math.sin(leanDir) * lean, 0, Math.cos(leanDir) * lean);
        q.setFromEuler(e);
        tilt.compose(new THREE.Vector3(x, LAND_Y, z - d / 2), q, new THREE.Vector3(1, 1, 1));
        g.applyMatrix4(tilt);
        towers.push(g);
        footprints.push({ x, z: z - d / 2, w, d, h });

        // Coroamento arquitetônico: platibanda, casa de máquinas, reservatório e pérgola de cobertura
        const accent = rnd.pick(ACCENTS);
        const topParts = [
            plainBox(w + 0.34, 0.95, d + 0.34, 0, h, 0, tint, seed),
            plainBox(w * 0.34, 3.1, d * 0.38, (rnd() - 0.5) * w * 0.28, h + 0.95, (rnd() - 0.5) * d * 0.2, accent, seed),
            plainBox(w * 0.18, 2.2, d * 0.22, (rnd() - 0.5) * w * 0.46, h + 0.95, (rnd() - 0.5) * d * 0.45, 0xc8cac6, seed)
        ];
        if (front && rnd() < 0.55) {
            topParts.push(plainBox(w * 0.88, 0.32, d * 0.68, 0, h + 2.85, -d * 0.08, tint, seed));
        }
        if (front) {
            // Marquise elegante da portaria + pilares frontais
            const canopyW = Math.min(8.5, w * 0.52);
            topParts.push(plainBox(canopyW, 0.26, 3.1, 0, FLOOR_H + 0.24, d / 2 + 1.4, 0xedeae2, seed));
            const reach = kind === 0 ? 1.52 : 0.36;
            for (const side of [-1, 1]) {
                topParts.push(plainBox(0.42, h, reach, side * (w / 2 - 0.21), 0, d / 2 + reach / 2, tint, seed));
                topParts.push(plainBox(0.36, FLOOR_H + 0.24, 0.36, side * (canopyW * 0.42), 0, d / 2 + 2.6, 0xd8d4ca, seed));
                if (seed > 0.32) topParts.push(plainBox(0.36, h, d * 0.22, side * w / 2, 0, -d * 0.12, accent, seed));
            }
            if (kind === 0 && seed > 0.32) {
                topParts.push(plainBox(0.85, h - 3, 1.65, 0, 3, d / 2 + 0.78, tint, seed));
            }
            for (let j = 0; j < 3; j++) {
                topParts.push(plainBox(1.15, 0.95, 1.25, j * 1.65 - 1.65, h + 0.95, d * 0.32, 0xc2c0b6, seed));
            }
            if (detailRnd() > 0.28) {
                const mastH = 3.2 + detailRnd() * 4.5;
                const mx = w * 0.22;
                const mz = -d * 0.25;
                topParts.push(plainBox(0.11, mastH, 0.11, mx, h + 0.95, mz, 0x9aa0a6, seed));
                if (floors >= 14) {
                    const bp = new THREE.Vector3(mx, h + 0.95 + mastH + 0.12, mz).applyMatrix4(tilt);
                    beacons.push(bp);
                }
            }
        }
        for (const t of topParts) {
            t.applyMatrix4(tilt);
            tops.push(t);
        }

        // Gradil do jardim da frente, com vão no acesso da portaria
        if (front) {
            const gate = 2.6;
            const run = (w - gate) / 2;
            const ferro = seed > 0.3;
            for (const side of [-1, 1]) {
                m4.makeTranslation(x + side * (gate / 2 + run / 2), LAND_Y, ZONES.buildFront + 0.35);
                rails.push({ m: m4.clone(), sx: run, sy: ferro ? 1.7 : 1.05, sz: 0.4, tint: ferro ? 0x23282a : tint, kind: ferro ? 1 : 2 });
            }
        }

        // Varandas voltadas para o mar
        if (front && kind === 0) {
            const continuous = rnd() < 0.62;
            const bw = w / bays;
            const depth = 1.3 + rnd() * 0.38;
            const style = rnd();
            const railKind = style < 0.45 ? 0 : style < 0.68 ? 1 : 2;
            const railTint = railKind === 0 ? 0xcfe3e2 : railKind === 1 ? 0x2c3234 : tint;
            for (let f = 1; f < floors; f++) {
                const y = f * FLOOR_H;
                const units = continuous
                    ? [[0, w * 0.95]]
                    : Array.from({ length: bays }, (_, b) => [(-w / 2) + bw * (b + 0.5), bw * 0.82]);
                for (const [cx, sw] of units) {
                    local.makeTranslation(cx, y, d / 2 + depth / 2);
                    m4.multiplyMatrices(tilt, local);
                    slabs.push({ m: m4.clone(), sx: sw, sz: depth });
                    local.makeTranslation(cx, y + 0.08, d / 2 + depth / 2 - 0.02);
                    m4.multiplyMatrices(tilt, local);
                    rails.push({ m: m4.clone(), sx: sw, sy: 1.02, sz: depth, tint: railTint, kind: railKind });
                }
            }
        }
    };

    // ---------- fila da frente ----------
    let x = X_WEST + 6;
    while (x < X_EAST - 8) {
        let w = 15 + rnd() * 10;
        if (reserved(x, x + w)) {
            const hit = RESERVED.filter(([a, b]) => x + w > a && x < b).sort((p, q) => p[0] - q[0])[0];
            const room = hit[0] - x - 1;
            if (room >= 11) w = room;
            else {
                x = hit[1] + 1 + rnd() * 1.5;
                continue;
            }
        }
        const central = 1 - Math.min(1, Math.abs(x + w / 2 - 20) / 330);
        const floors = Math.round(9 + rnd() * 12 + central * 4);
        const cx = x + w / 2;
        const old = cx > -50 && cx < 225 && floors < 19 && rnd() < 0.34;
        addTower({
            x: cx, z: ZONES.buildFront - 1 - rnd() * 3, w, d: 16 + rnd() * 7, floors, front: true,
            lean: old ? THREE.MathUtils.degToRad(1.3 + rnd() * 0.95) : 0, leanDir: rnd() * Math.PI * 2
        });
        x += w + 2.5 + rnd() * 3.5;
    }

    // ---------- filas de trás (projetam sombra na avenida) ----------
    const rows = [-64, -98, -134, -176, -224, -280, -350, -430];
    let placed = 0;
    for (const rz of rows) {
        let bx = X_WEST + 4 + rnd() * 10;
        while (bx < X_EAST - 6 && placed < quality.buildingsBack) {
            const w = 13 + rnd() * 12;
            if ((bx + w > -115 && bx < -93) || CANALS.some((c) => bx + w + 1 > c.x - 15 && bx - 1 < c.x + 15)) {
                bx += 8;
                continue;
            }
            const depthK = Math.min(1, Math.abs(rz) / 430);
            if (rnd() < 0.2 + depthK * 0.35) {
                bx += w + 6;
                continue;
            }
            const floors = Math.round(5 + rnd() * (14 - depthK * 7) + (rnd() < 0.12 ? 8 : 0));
            addTower({ x: bx + w / 2, z: rz + rnd() * 8, w, d: 14 + rnd() * 9, floors, front: false });
            placed++;
            bx += w + 5 + rnd() * 9;
        }
    }

    // Quadras distantes do interior e de São Vicente: malha própria sem projeção de sombra (alivia shadowMap!)
    const farBlock = (fx, fz, fw, fd, floors) => {
        const g = towerGeometry(fw, floors * FLOOR_H, fd, floors, Math.max(2, Math.round(fw / BAY)), Math.max(2, Math.round(fd / BAY)),
            detailRnd.pick(TINTS), detailRnd(), detailRnd() > 0.55 ? 1 : 0);
        g.translate(fx, 1, fz);
        farTowers.push(g);
    };
    const stepZ = quality.id === 'low' ? 44 : 34;
    const stepX = quality.id === 'low' ? 28 : 22;
    for (let z = -82; z >= -564; z -= stepZ) {
        for (let fx = X_WEST + 12; fx < 339; fx += stepX) {
            if (Math.abs(fx + 104) < 21 || CANALS.some((c) => Math.abs(c.x - fx) < 23)) continue;
            if (footprints.some((fp) => Math.abs(fp.x - fx) < fp.w / 2 + 9 && Math.abs(fp.z - z) < fp.d / 2 + 10)) continue;
            const floors = 2 + Math.floor(detailRnd() ** 2 * (z < -320 ? 7 : 14));
            farBlock(fx, z, 14 + detailRnd() * 5, 18, floors);
        }
    }
    for (let fx = -526; fx > -990; fx -= 24) {
        for (let z = 12; z >= -180; z -= 38) {
            farBlock(fx, z, 14 + detailRnd() * 6, 19, 4 + Math.floor(detailRnd() * 13));
        }
    }

    const facade = facadeMaterial(uNight);
    const casters = [...towers, ...tops];
    const skyline = new THREE.Mesh(mergeGeometries([...casters, ...farTowers]), facade);
    skyline.name = 'skyline';
    skyline.castShadow = true;
    skyline.receiveShadow = true;
    skyline.geometry.userData.shadowIndices = casters.reduce((n, g) => n + g.index.count, 0);
    shadowSubset(skyline);
    root.add(skyline);
    for (const g of [...casters, ...farTowers]) g.dispose();

    // ---------- varandas instanciadas ----------
    const slabGeo = new THREE.BoxGeometry(1, 0.16, 1);
    const slabMat = balconySlabMaterial(uNight);
    const slabMesh = new THREE.InstancedMesh(slabGeo, slabMat, slabs.length);
    // U de três planos, base em y = 0: frente em +z e as duas laterais
    const railGeo = mergeGeometries([
        new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0.5),
        new THREE.PlaneGeometry(1, 1).rotateY(Math.PI / 2).translate(0.5, 0.5, 0),
        new THREE.PlaneGeometry(1, 1).rotateY(-Math.PI / 2).translate(-0.5, 0.5, 0)
    ]);
    railGeo.setAttribute('aRail', new THREE.InstancedBufferAttribute(Float32Array.from(rails, (r) => r.kind), 1));
    const railMesh = new THREE.InstancedMesh(railGeo, railMaterial(), rails.length);
    railMesh.name = 'guardaCorpo';
    railMesh.receiveShadow = true;
    const sc = new THREE.Matrix4();
    const col = new THREE.Color();
    slabs.forEach((s, i) => {
        sc.makeScale(s.sx, 1, s.sz);
        slabMesh.setMatrixAt(i, m4.multiplyMatrices(s.m, sc));
    });
    rails.forEach((r, i) => {
        sc.makeScale(r.sx, r.sy, r.sz);
        railMesh.setMatrixAt(i, m4.multiplyMatrices(r.m, sc));
        railMesh.setColorAt(i, col.set(r.tint));
    });
    slabMesh.castShadow = true;
    slabMesh.receiveShadow = true;
    slabMesh.instanceMatrix.needsUpdate = true;
    railMesh.instanceMatrix.needsUpdate = true;
    if (railMesh.instanceColor) railMesh.instanceColor.needsUpdate = true;
    slabMesh.computeBoundingSphere();
    railMesh.computeBoundingSphere();
    root.add(slabMesh, railMesh);

    // Luzes vermelhas de sinalização aérea no topo das antenas das torres mais altas
    let beaconMesh = null;
    if (beacons.length) {
        const bMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.6, 0.28, 0.18) });
        beaconMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 6, 5), bMat, beacons.length);
        beacons.forEach((bp, i) => {
            m4.makeTranslation(bp.x, bp.y, bp.z);
            beaconMesh.setMatrixAt(i, m4);
        });
        beaconMesh.instanceMatrix.needsUpdate = true;
        beaconMesh.computeBoundingSphere();
        beaconMesh.visible = false;
        root.add(beaconMesh);
    }

    return {
        root,
        footprints,
        facade,
        setNight(k) {
            uNight.value = k;
            if (beaconMesh) beaconMesh.visible = k > 0.2;
        }
    };
}
