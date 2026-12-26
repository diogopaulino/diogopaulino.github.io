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
 *   - geometria mantida indexada;
 *   - quadras distantes do interior separadas em malha própria sem projeção de sombra no shadowMap.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { pbr } from '../../shared/gfx/textures.js';
import { seeded } from '../../shared/gfx/core.js';
import { ZONES, CANALS, LAND_Y } from './config.js';
import { X_WEST, X_EAST } from './terrain.js';

const FLOOR_H = 3.0;
const BAY = 3.4;

const TINTS = [
    0xf3eee5, 0xeae3d5, 0xded8cc, 0xf6f2eb, 0xd8dfe2, 0xe7dac5, 0xd1c8ba, 0xebe7df,
    0xdacbb3, 0xcbd4d7, 0xf0e7d8, 0xe3ded7, 0xc4ccd0, 0xe7d4bf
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

function facadeMaterial(nightUniform) {
    const set = pbr('plaster');
    const m = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.84,
        metalness: 0,
        normalMap: set.normalMap,
        envMapIntensity: 1.05
    });
    m.normalScale.set(0.28, 0.28);
    m.onBeforeCompile = (sh) => {
        sh.uniforms.uNightLights = nightUniform;
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', `#include <common>
                attribute vec2 aInfo;
                varying vec2 vFacUv;
                varying vec2 vInfo;
                varying float vRoof;`)
            .replace('#include <begin_vertex>', `#include <begin_vertex>
                vFacUv = uv;
                vInfo = aInfo;
                vRoof = step(0.5, abs(normal.y));`);
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', `#include <common>
                uniform float uNightLights;
                varying vec2 vFacUv;
                varying vec2 vInfo;
                varying float vRoof;
                float facGlass;
                float facRough;
                vec3 facEmit;
                float facHash(vec2 p) {
                    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
                    p3 += dot(p3, p3.yzx + 33.33);
                    return fract((p3.x + p3.y) * p3.z);
                }`)
            .replace('#include <color_fragment>', `#include <color_fragment>
                {
                    facGlass = 0.0; facRough = 0.84; facEmit = vec3(0.0);
                    vec3 wall = diffuseColor.rgb;
                    float kind = vInfo.y;
                    float seed = vInfo.x;
                    if (vRoof > 0.5 || kind > 2.5) {
                        float n = facHash(floor(vFacUv * 5.0) + seed);
                        vec3 roofTar = mix(wall * 0.78, vec3(0.46, 0.46, 0.44), vRoof * 0.72);
                        diffuseColor.rgb = roofTar * (0.92 + 0.16 * n);
                        facRough = mix(0.78, 0.9, vRoof);
                    } else {
                        vec2 cell = floor(vFacUv);
                        vec2 f = fract(vFacUv);
                        float h1 = facHash(cell + seed * 17.0);
                        float h2 = facHash(cell * 1.7 + seed * 5.0 + 3.0);
                        float ground = step(vFacUv.y, 1.0);
                        vec2 wmin = kind < 0.5 ? vec2(0.08, 0.07) : kind < 1.5 ? vec2(0.18, 0.27) : vec2(0.035, 0.06);
                        vec2 wmax = kind < 0.5 ? vec2(0.92, 0.88) : kind < 1.5 ? vec2(0.82, 0.84) : vec2(0.965, 0.95);
                        // Térreo: portaria residencial envidraçada entre pilotis de granito
                        wmin = mix(wmin, vec2(0.15, 0.02), ground);
                        wmax = mix(wmax, vec2(0.85, 0.84), ground);
                        vec2 aa = fwidth(vFacUv) * 1.2;
                        float inX = smoothstep(wmin.x - aa.x, wmin.x + aa.x, f.x) * (1.0 - smoothstep(wmax.x - aa.x, wmax.x + aa.x, f.x));
                        float inY = smoothstep(wmin.y - aa.y, wmin.y + aa.y, f.y) * (1.0 - smoothstep(wmax.y - aa.y, wmax.y + aa.y, f.y));
                        float inW = inX * inY;

                        float fr = 0.022;
                        float inner = smoothstep(wmin.x + fr, wmin.x + fr + aa.x, f.x) * (1.0 - smoothstep(wmax.x - fr - aa.x, wmax.x - fr, f.x))
                            * smoothstep(wmin.y + fr, wmin.y + fr + aa.y, f.y) * (1.0 - smoothstep(wmax.y - fr - aa.y, wmax.y - fr, f.y));
                        float mull = 1.0 - smoothstep(0.008, 0.008 + aa.x, abs(f.x - 0.5));
                        float railBar = kind > 0.5 && kind < 1.5 ? (1.0 - smoothstep(0.007, 0.007 + aa.y, abs(f.y - 0.56))) * 0.65 : 0.0;
                        float detail = 1.0 - smoothstep(0.0, 0.5, max(aa.x, aa.y) * 6.0);
                        float glass = inW * mix(1.0, inner * (1.0 - max(mull, railBar)), detail);
                        float frame = inW - glass;

                        // Alvenaria e pastilhas cerâmicas santistas + friso de laje
                        float slab = 1.0 - smoothstep(0.048, 0.048 + aa.y, f.y);
                        float band = step(0.72, facHash(vec2(cell.x, seed * 13.0)));
                        vec3 tile = mix(vec3(0.56, 0.67, 0.69), vec3(0.74, 0.62, 0.52), step(0.55, seed));
                        vec3 wcol = wall * mix(vec3(1.0), tile, band * 0.42);
                        // Micro-junta de pastilhas nos prédios próximos
                        float tileGrid = (sin(f.x * 110.0) * sin(f.y * 96.0)) * 0.025 * detail;
                        wcol += tileGrid;
                        wcol *= 0.94 + 0.08 * facHash(vec2(cell.y, seed));
                        wcol *= 0.78 + 0.22 * smoothstep(0.0, 3.2, vFacUv.y);
                        wcol = mix(wcol, wall * 1.05, slab * (1.0 - ground));
                        // Embasamento de granito escuro nos pilotis do térreo
                        wcol = mix(wcol, vec3(0.26, 0.27, 0.29), ground * 0.62);
                        float streak = facHash(vec2(floor(vFacUv.x * 9.0), seed)) * smoothstep(0.0, 0.5, f.y);
                        wcol *= 1.0 - 0.05 * streak;

                        // Grelha discreta de ar-condicionado em alguns edifícios modernistas
                        if (kind > 0.5 && kind < 1.5 && ground < 0.5 && h1 > 0.45) {
                            float acX = smoothstep(0.22, 0.24, f.x) * (1.0 - smoothstep(0.42, 0.44, f.x));
                            float acY = smoothstep(0.09, 0.11, f.y) * (1.0 - smoothstep(0.22, 0.24, f.y));
                            float slats = 0.6 + 0.4 * sin(f.y * 220.0) * detail;
                            wcol = mix(wcol, vec3(0.28, 0.29, 0.30) * slats, acX * acY * detail);
                        }

                        // Interior com profundidade, cortinas de linho e venezianas
                        float reveal = smoothstep(wmax.y - 0.18, wmax.y, f.y) + smoothstep(wmin.x + 0.06, wmin.x, f.x) * 0.4;
                        float curtain = step(0.56, h1) * (1.0 - ground);
                        float blind = step(f.y, wmin.y + (wmax.y - wmin.y) * (0.35 + 0.65 * h2));
                        vec3 curtainCol = mix(vec3(0.84, 0.80, 0.73), vec3(0.70, 0.74, 0.77), step(0.5, h2));
                        float cur = curtain * mix(1.0, blind, step(0.78, h1));
                        float pane = facHash(vec2(seed * 6.0, cell.x));
                        vec3 glassTint = mix(vec3(0.07, 0.13, 0.17), vec3(0.22, 0.38, 0.43), pane);
                        float folds = 0.80 + 0.20 * sin(f.x * 54.0 + h1 * 6.0) * detail;
                        vec3 gcol = mix(glassTint, curtainCol * folds * (0.32 + 0.56 * h2), cur);
                        gcol *= (0.58 + 0.42 * smoothstep(0.0, 9.0, vFacUv.y)) * (0.78 + 0.22 * h1);
                        gcol *= 1.0 - clamp(reveal, 0.0, 1.0) * 0.42;

                        vec3 frameCol = mix(vec3(0.22, 0.23, 0.25), vec3(0.76, 0.77, 0.78), step(0.45, seed));
                        vec3 col = mix(wcol, frameCol, frame);
                        col = mix(col, gcol, glass);
                        diffuseColor.rgb = col;
                        facGlass = glass * (1.0 - cur * 0.82);
                        facRough = mix(0.84, mix(0.06, 0.54, cur), glass);

                        // Iluminação interna à noite + portarias acolhedoras no térreo
                        float lobbyLit = ground * (0.22 + 0.78 * uNightLights);
                        float aptLit = step(1.0 - 0.32 * uNightLights, h2) * step(0.02, uNightLights) * (1.0 - ground);
                        vec3 warm = mix(vec3(1.0, 0.54, 0.22), vec3(0.72, 0.85, 1.0), step(0.87, h1));
                        vec3 lobbyCol = vec3(1.0, 0.68, 0.34);
                        float room = 0.42 + 0.58 * smoothstep(wmin.y, wmax.y, f.y) + 0.22 * sin(f.x * 9.0 + h1 * 6.0);
                        facEmit = warm * glass * aptLit * room * uNightLights * (0.42 + 1.28 * h1 * h1) * mix(1.0, 0.48, cur);
                        facEmit += lobbyCol * glass * lobbyLit * (0.35 + 0.55 * smoothstep(wmin.y, wmax.y, f.y));
                    }
                }`)
            .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
                roughnessFactor = facRough;`)
            .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
                metalnessFactor = facGlass * 0.86;`)
            .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
                totalEmissiveRadiance += facEmit;`);
    };
    m.customProgramCacheKey = () => 'orlaFacadeV2';
    return m;
}

/** Laje de varanda com topo em reboco claro e forro inferior ripado amadeirado + fita LED suave à noite. */
function balconySlabMaterial(nightUniform) {
    const m = pbr('plaster', { color: 0xf2efe9, roughness: 0.76 });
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

        // Varandas voltadas para o mar
        if (front && kind === 0) {
            const continuous = rnd() < 0.62;
            const bw = w / bays;
            const depth = 1.3 + rnd() * 0.38;
            const railTint = rnd() < 0.74 ? 0 : 1;
            for (let f = 1; f < floors; f++) {
                const y = f * FLOOR_H;
                const units = continuous
                    ? [[0, w * 0.95]]
                    : Array.from({ length: bays }, (_, b) => [(-w / 2) + bw * (b + 0.5), bw * 0.82]);
                for (const [cx, sw] of units) {
                    local.makeTranslation(cx, y, d / 2 + depth / 2);
                    m4.multiplyMatrices(tilt, local);
                    slabs.push({ m: m4.clone(), sx: sw, sz: depth });
                    local.makeTranslation(cx, y + 0.58, d / 2 + depth - 0.03);
                    m4.multiplyMatrices(tilt, local);
                    rails.push({ m: m4.clone(), sx: sw, tint: railTint });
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
    const towerMesh = new THREE.Mesh(mergeGeometries(towers), facade);
    towerMesh.castShadow = true;
    towerMesh.receiveShadow = true;
    const topMesh = new THREE.Mesh(mergeGeometries(tops), facade);
    topMesh.castShadow = true;
    topMesh.receiveShadow = true;
    root.add(towerMesh, topMesh);
    towers.forEach((g) => g.dispose());
    tops.forEach((g) => g.dispose());

    if (farTowers.length) {
        const farMesh = new THREE.Mesh(mergeGeometries(farTowers), facade);
        farMesh.castShadow = false;
        farMesh.receiveShadow = true;
        root.add(farMesh);
        farTowers.forEach((g) => g.dispose());
    }

    // ---------- varandas instanciadas ----------
    const slabGeo = new THREE.BoxGeometry(1, 0.16, 1);
    const slabMat = balconySlabMaterial(uNight);
    const slabMesh = new THREE.InstancedMesh(slabGeo, slabMat, slabs.length);
    const railGeo = new THREE.BoxGeometry(1, 1.04, 0.045);
    const railMat = new THREE.MeshPhysicalMaterial({
        color: 0x8fb0b8, roughness: 0.14, metalness: 0.35, ior: 1.5, envMapIntensity: 1.3
    });
    const railMesh = new THREE.InstancedMesh(railGeo, railMat, rails.length);
    const sc = new THREE.Matrix4();
    const col = new THREE.Color();
    slabs.forEach((s, i) => {
        sc.makeScale(s.sx, 1, s.sz);
        slabMesh.setMatrixAt(i, m4.multiplyMatrices(s.m, sc));
    });
    rails.forEach((r, i) => {
        sc.makeScale(r.sx, 1, 1);
        railMesh.setMatrixAt(i, m4.multiplyMatrices(r.m, sc));
        railMesh.setColorAt(i, col.set(r.tint ? 0xc8a987 : 0xddeef2));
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
