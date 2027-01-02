/**
 * Ilha das Palmas: sede do Clube de Pesca de Santos, 2,2 km mar adentro. Quem chega de barco
 * desce no trapiche e anda pela ilha inteira.
 *
 * MEDIDA (OpenStreetMap)
 *   - Contorno da ilha, lugar e tamanho do trapiche, da sede e das três casas menores.
 *
 * ESTIMATIVA (não há foto aberta nem levantamento da ilha por dentro)
 *   - Altura (~17 m), patamares, caminhos, desenho das casas, jardim e mirantes.
 *
 * Relevo   base = 0,6 + 16,5 · s(0; 46; d) · ruído, com d = metros até a costa; cada patamar e
 *          cada caminho puxa a base para a própria cota, com peso 1 no miolo e 0 a poucos metros.
 * Chão     a grade de `STEP` metros é a malha desenhada e também a altura em que se pisa: as duas
 *          usam a mesma interpolação por triângulo, então o pé não afunda nem flutua.
 * Carga    de longe a ilha é a malha simples de hills.js; o detalhe só é montado quando o
 *          visitante (ou a câmera do passeio) vai até lá, em `ensure`.
 */
import * as THREE from 'three';
import { applyWorldUV, clamp, fbm2, lerp, seeded, smoothstep } from '../../shared/gfx/core.js';
import { ISLAND, LAND_Y, S0, unwarpZ } from './config.js';
import { edgeDistance, inside, rockKit } from './hills.js';
import { GroundBatch, S, ROCK_LAYER, groundArrays } from './ground.js';
import { materials } from './terrain.js';
import { glass, lit, steel, surf, timber } from './batch.js';
import { P, createHalos } from './props.js';
import { boxGeo, hipRoofGeo } from './masonry.js';
import { palmKit, plant, shrubKit, treeKit } from './flora.js';
import { night } from './lights.js';
import { launchGeometry, shipMaterial } from './navios.js';
import { indexSurface } from './superficies.js';
import { SolidMap } from './space.js';

/** Contorno do OSM em volta do centro. */
export const PALMAS_AT = [1560, 2380];
const [CX, CZ] = PALMAS_AT;
const SHORE = [[-24, -73], [-52, -67], [-64, -51], [-76, -35], [-83, -11], [-74, 9], [-56, 35], [-35, 56], [-4, 69], [9, 71],
    [18, 87], [40, 92], [52, 73], [33, 44], [32, 23], [47, 21], [64, 32], [71, 22], [68, -31], [37, -86], [16, -101], [-1, -85]];

/** Trapiche: 26 × 3 m, piso a 1,7 m da água. */
const PIER = { ax: -30.6, az: -71.3, bx: -25.4, bz: -96.7, half: 1.5, y: 1.7 };
/** Casas do mapa: [x, z, largura, fundo], giro de 0,3 rad e cota do piso. */
const RY = -0.3;
const HOUSES = {
    sede: { x: -26, z: -34, w: 24, d: 11, y: 4.6 },
    bar: { x: 6, z: -46, w: 13, d: 9, y: 4.2 },
    oeste: { x: -46, z: -8, w: 12, d: 8, y: 9 },
    leste: { x: 28, z: -10, w: 10, d: 8, y: 9.5 }
};
/** Patamares: [x, z, raio x, raio z, cota]. */
const TERRACES = [[-24.5, -38.8, 17.5, 13.5, 4.6], [7.2, -49, 11.5, 9.5, 4.2], [-45, -11, 10.5, 9, 9], [29, -13, 9.5, 9, 9.5], [-6, 14, 8.5, 8.5, 15], [8, 51, 5.5, 5.5, 8.5]];
/** Caminhos: nós [x, z, cota]. */
const PATHS = [
    [[-30.6, -71.3, 1.7], [-31.5, -63, 2.3], [-36, -56, 3.4], [-30, -48, 4.6], [-22, -44, 4.6]],
    [[-22, -44, 4.6], [-8, -46, 4.5], [4, -53, 4.2]],
    [[-30, -48, 4.6], [-41, -39, 4.8], [-51, -28, 6.6], [-50, -18, 9]],
    [[-50, -18, 9], [-39.5, -16.5, 9], [-35.5, -5, 9.6], [-29, 7, 12], [-14, 13, 15]],
    [[4, -53, 4.2], [16, -46, 4.4], [27, -34, 6.2], [28, -19, 9.5]],
    [[28, -19, 9.5], [20, -16, 9.5], [18, -5, 10], [12, 5, 12.4], [2, 13, 15]],
    [[-4, 18, 15], [2, 32, 12.2], [8, 48, 8.5]]
];
const PATH_HALF = 1.15;
const STEP = 1.6;
const X0 = -97.6;
const Z0 = -113.6;
const NX = 116;
const NZ = 137;
/** Onde o barco encosta: `spot` é o lugar de embarque; o visitante desce olhando para `yaw`. */
export const BOAT = {
    shore: { x: 2799, z: 39.9, yaw: Math.PI, reach: 9 },
    island: { x: CX - 26.6, z: CZ - 90.8, yaw: -0.16, reach: 7 }
};

/** Distância a uma linha de nós [x, z, y] e a cota no ponto mais próximo dela. */
function nearestOn(path, x, z, out) {
    for (let i = 1; i < path.length; i++) {
        const [ax, az, ay] = path[i - 1];
        const [bx, bz, by] = path[i];
        const dx = bx - ax;
        const dz = bz - az;
        const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz));
        const d = Math.hypot(x - ax - dx * t, z - az - dz * t);
        if (d < out.d) {
            out.d = d;
            out.y = lerp(ay, by, t);
        }
    }
    return out;
}
const pathAt = (x, z) => PATHS.reduce((out, p) => nearestOn(p, x, z, out), { d: 1e9, y: 0 });
/** Distância normalizada ao patamar (1 = borda), no giro das casas. */
function terraceAt([tx, tz, rx, rz], x, z) {
    const c = Math.cos(RY);
    const s = Math.sin(RY);
    const dx = x - tx;
    const dz = z - tz;
    return Math.hypot((dx * c - dz * s) / rx, (dx * s + dz * c) / rz);
}

/** Altura do terreno em coordenadas do mundo; também é o relevo da malha distante (hills.js). */
export function palmasY(wx, wz) {
    const x = wx - CX;
    const z = wz - CZ;
    const d = edgeDistance(SHORE, x, z);
    if (!inside(SHORE, x, z)) return 0.6 - d * 0.5;
    const base = 0.6 + 16.5 * smoothstep(0, 46, d) * (0.7 + fbm2(wx * 0.03, wz * 0.03, 3, 0, 77) * 0.6);
    let sum = 0;
    let of = 0;
    let top = 0;
    const pull = (w, y) => {
        sum += w * y;
        of += w;
        top = Math.max(top, w);
    };
    for (const t of TERRACES) {
        const e = terraceAt(t, x, z);
        const wide = 12 / Math.min(t[2], t[3]);
        if (e < 1 + wide) pull(1 - smoothstep(1, 1 + wide, e), t[4]);
    }
    for (const p of PATHS) {
        const near = nearestOn(p, x, z, { d: 7, y: 0 });
        if (near.d < 7) pull(1 - smoothstep(PATH_HALF + 0.7, 7, near.d), near.y);
    }
    return of > 0 ? lerp(base, sum / of, top) : base;
}

const onPier = (x, z) => {
    const dx = PIER.bx - PIER.ax;
    const dz = PIER.bz - PIER.az;
    const len = Math.hypot(dx, dz);
    const t = ((x - PIER.ax) * dx + (z - PIER.az) * dz) / len;
    const across = ((x - PIER.ax) * -dz + (z - PIER.az) * dx) / len;
    return t > 0 && t < len + 0.2 && Math.abs(across) <= PIER.half + 0.2;
};

let heights = null;
function grid() {
    if (heights) return heights;
    heights = new Float32Array((NX + 1) * (NZ + 1));
    for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) heights[j * (NX + 1) + i] = palmasY(CX + X0 + i * STEP, CZ + Z0 + j * STEP);
    return heights;
}

/** Chão da ilha em (x, z) do mundo: o piso do trapiche ou a face da grade sob o ponto. */
function groundAt(wx, wz) {
    const x = wx - CX;
    const z = wz - CZ;
    if (onPier(x, z)) return PIER.y;
    const h = grid();
    const u = clamp((x - X0) / STEP, 0, NX - 0.001);
    const v = clamp((z - Z0) / STEP, 0, NZ - 0.001);
    const i = Math.floor(u);
    const j = Math.floor(v);
    const a = u - i;
    const b = v - j;
    const k = j * (NX + 1) + i;
    const h00 = h[k];
    const h10 = h[k + 1];
    const h01 = h[k + NX + 1];
    const h11 = h[k + NX + 2];
    // mesma diagonal da malha: (0,1)–(1,0)
    return a + b < 1 ? h00 + (h10 - h00) * a + (h01 - h00) * b : h11 + (h01 - h11) * (1 - a) + (h10 - h11) * (1 - b);
}

/** Contorno em que se anda: a costa recuada 7 % e o trapiche. */
const AREA = (() => {
    const s = SHORE.map(([x, z]) => [x * 0.93, z * 0.93]);
    const dx = PIER.bx - PIER.ax;
    const dz = PIER.bz - PIER.az;
    const len = Math.hypot(dx, dz);
    const nx = (-dz / len) * PIER.half;
    const nz = (dx / len) * PIER.half;
    const at = (t, side) => [PIER.ax + dx * t + nx * side, PIER.az + dz * t + nz * side];
    // do lado leste para o oeste do trapiche, entre o primeiro e o segundo ponto da costa
    return [s[0], at(0, 1), at(1, 1), at(1, -1), at(0, -1), ...s.slice(1)].map(([x, z]) => [x + CX, z + CZ]);
})();
ISLAND.area = AREA;
ISLAND.ground = groundAt;

/** Metros até a água, para o som das ondas. */
export const palmasShore = (wx, wz) => edgeDistance(SHORE, wx - CX, wz - CZ);
/** O barco que atende quem está em (x, z), se houver: { to, name, yaw… }. */
export function boatAt(x, z) {
    const { shore, island } = BOAT;
    if (Math.hypot(x - shore.x, z - shore.z) < shore.reach) return { to: island, label: 'Barco para a ilha', toast: 'Ilha das Palmas' };
    if (Math.hypot(x - island.x, z - island.z) < island.reach) return { to: shore, label: 'Barco para Santos', toast: 'Ponte Edgard Perdigão' };
    return null;
}

// ---------------------------------------------------------------- malha do terreno

/** Grama, terra de mata, pedra do caminho e gnaisse das fotos do chão, misturados por campo. */
function terrainMaterial() {
    const tex = groundArrays();
    const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, envMapIntensity: 0.95 });
    m.name = 'orlaIlha';
    m.onBeforeCompile = (sh) => {
        sh.uniforms.uColor = { value: tex.color };
        sh.uniforms.uRelief = { value: tex.relief };
        sh.uniforms.uNight = night;
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nattribute vec3 aField;\nvarying vec3 vField;\nvarying vec3 vWp;\nvarying vec3 vWn;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvField = aField;\nvWp = (modelMatrix * vec4(position, 1.0)).xyz;\nvWn = normal;');
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', `#include <common>
                uniform highp sampler2DArray uColor;
                uniform highp sampler2DArray uRelief;
                uniform float uNight;
                varying vec3 vField;
                varying vec3 vWp;
                varying vec3 vWn;
                vec4 isleRelief;
                float isleWet, isleBump;
                vec3 isleTilt;`)
            .replace('#include <color_fragment>', `
                {
                    vec3 n = normalize(vWn);
                    vec2 p = vWp.xz;
                    float broad = texture(uRelief, vec3(p * 0.021 + 0.4, 3.0)).a;
                    vec4 fine = texture(uRelief, vec3(p / 1.3, 4.0));
                    // chão da mata: terra escura, folha seca e tapete de mato rasteiro em manchas
                    vec3 leaf = texture(uColor, vec3(p / 0.9, ${ROCK_LAYER}.0)).rgb;
                    vec4 crumb = texture(uRelief, vec3(p.yx / 1.1, ${ROCK_LAYER}.0));
                    vec3 base = vec3(0.075, 0.054, 0.034) * (0.5 + crumb.a * 0.7) * mix(0.7, 1.4, smoothstep(0.12, 0.34, leaf.r));
                    base = mix(base, vec3(0.15, 0.105, 0.052), smoothstep(0.25, 0.36, leaf.g) * 0.6);
                    isleRelief = crumb;
                    isleBump = 0.9;
                    vec4 wild = texture(uRelief, vec3(p / 1.7, 3.0));
                    float patchy = texture(uRelief, vec3(p.yx * 0.043 + 0.2, 3.0)).a * 0.6 + broad * 0.4;
                    float cover = smoothstep(0.56, 0.74, patchy + (wild.a - 0.75) * 0.5);
                    vec3 weed = texture(uColor, vec3(p / 1.7, 3.0)).rgb * mix(vec3(0.42, 0.62, 0.5), vec3(0.72, 0.86, 0.6), leaf.r * 2.0);
                    base = mix(base, weed, cover * 0.92);
                    isleRelief = mix(isleRelief, wild, cover);
                    // gramado dos patamares, com a borda comida pela sombra das árvores
                    float g = smoothstep(0.35, -0.35, vField.y + (broad - 0.75) * 2.2 + (fine.a - 0.8) * 1.4);
                    vec4 gr = texture(uRelief, vec3(p / 4.0, 3.0));
                    vec3 grass = texture(uColor, vec3(p / 4.0, 3.0)).rgb * mix(vec3(0.86, 0.94, 0.84), vec3(1.2, 1.08, 0.92), smoothstep(0.35, 0.8, broad));
                    base = mix(base, grass, g);
                    isleRelief = mix(isleRelief, gr, g);
                    // caminho: lajotas de concreto de 1,15 m, com o mato entrando na borda
                    float edge = vField.x + (fine.a - 0.8) * 0.5;
                    float k = smoothstep(0.05, -0.05, edge);
                    vec4 cr = texture(uRelief, vec3(p / 2.4, 1.0));
                    vec3 slab = texture(uColor, vec3(p / 2.4, 1.0)).rgb * vec3(0.93, 0.9, 0.83);
                    slab *= 1.0 - 0.4 * smoothstep(-0.35, 0.0, edge);
                    base = mix(base, slab, k);
                    isleRelief = mix(isleRelief, cr, k);
                    // costão: nas encostas fortes e junto do mar
                    float r = max(smoothstep(0.8, 0.66, n.y + (fine.a - 0.8) * 0.4), smoothstep(3.4, 1.9, vWp.y + (broad - 0.7) * 3.0) * step(0.0, vField.x)) * (1.0 - k);
                    if (r > 0.001) {
                        vec3 w = pow(abs(n), vec3(5.0));
                        w /= w.x + w.y + w.z;
                        vec3 q = vWp / 2.6;
                        vec3 c = texture(uColor, vec3(q.zy, ${ROCK_LAYER}.0)).rgb * w.x + texture(uColor, vec3(q.xz, ${ROCK_LAYER}.0)).rgb * w.y + texture(uColor, vec3(q.xy, ${ROCK_LAYER}.0)).rgb * w.z;
                        vec4 rr = texture(uRelief, vec3(q.xz, ${ROCK_LAYER}.0));
                        base = mix(base, c * (0.75 + broad * 0.4), r);
                        isleRelief = mix(isleRelief, rr, r);
                    }
                    isleWet = 1.0 - smoothstep(0.5, 1.2, vWp.y);
                    base *= mix(1.0, 0.45, isleWet);
                    isleTilt = vec3(isleRelief.x * 2.0 - 1.0, 0.0, isleRelief.y * 2.0 - 1.0) * isleBump;
                    diffuseColor.rgb = base;
                }`)
            .replace('#include <emissivemap_fragment>', `
                totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.8, 0.54) * vField.z * 0.5 * uNight;`)
            .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(isleRelief.b, 0.3, isleWet);')
            .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(normalize(vWn) + isleTilt, 0.0)).xyz);')
            .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
                reflectedLight.indirectDiffuse *= isleRelief.a * mix(0.62, 1.0, smoothstep(2.5, -1.0, min(vField.x, vField.y)));
                reflectedLight.indirectSpecular *= isleRelief.a;`);
    };
    m.customProgramCacheKey = () => 'orlaIlha';
    return m;
}

/** `lamps`: [x, y, z, força] do mundo; a luz deles entra no vértice, E = força · h / (d² + 1)^1,5, e acende com a noite. */
function terrainMesh(lamps) {
    const h = grid();
    const w = NX + 1;
    const count = w * (NZ + 1);
    const pos = new Float32Array(count * 3);
    const nor = new Float32Array(count * 3);
    // campo: metros até a borda do caminho, metros até a borda do patamar, luz dos postes
    const field = new Float32Array(count * 3);
    for (let j = 0; j <= NZ; j++) for (let i = 0; i <= NX; i++) {
        const k = j * w + i;
        const x = X0 + i * STEP;
        const z = Z0 + j * STEP;
        pos.set([CX + x, h[k], CZ + z], k * 3);
        const sx = (h[j * w + Math.min(NX, i + 1)] - h[j * w + Math.max(0, i - 1)]) / (2 * STEP);
        const sz = (h[Math.min(NZ, j + 1) * w + i] - h[Math.max(0, j - 1) * w + i]) / (2 * STEP);
        const n = 1 / Math.hypot(sx, 1, sz);
        nor.set([-sx * n, n, -sz * n], k * 3);
        let lawn = 9;
        for (const t of TERRACES) lawn = Math.min(lawn, (terraceAt(t, x, z) - 0.97) * Math.min(t[2], t[3]));
        let light = 0;
        for (const [lx, ly, lz, power] of lamps) {
            const d2 = (CX + x - lx) ** 2 + (CZ + z - lz) ** 2;
            if (d2 < 400) light += (power * (ly - h[k])) / (d2 + (ly - h[k]) ** 2 + 1) ** 1.5;
        }
        field.set([clamp(pathAt(x, z).d - PATH_HALF, -3, 9), clamp(lawn, -3, 9), light], k * 3);
    }
    const idx = [];
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
        const k = j * w + i;
        if (Math.max(h[k], h[k + 1], h[k + w], h[k + w + 1]) < -1.6) continue;
        idx.push(k, k + w, k + 1, k + 1, k + w, k + w + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('aField', new THREE.BufferAttribute(field, 3));
    g.setIndex(idx);
    const mesh = new THREE.Mesh(g, terrainMaterial());
    mesh.name = 'palmasChao';
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.ghost = true;
    return mesh;
}

// ---------------------------------------------------------------- casas

const PLASTER = 0xf4f1e8;
const BLUE = 0x2f6187;
const WOOD = 0x6b4427;
const TILE = 0xb58d78;

/** Parede com vãos: contorno w × h, furos [x, base, largura, altura], espessura `t` para dentro. */
function wall(w, h, holes, t = 0.2) {
    const shape = new THREE.Shape([[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]].map(([x, y]) => new THREE.Vector2(x, y)));
    for (const [x, y, hw, hh] of holes) {
        shape.holes.push(new THREE.Path([[x - hw / 2, y], [x - hw / 2, y + hh], [x + hw / 2, y + hh], [x + hw / 2, y]].map(([a, b]) => new THREE.Vector2(a, b))));
    }
    return new THREE.ExtrudeGeometry(shape, { depth: t, bevelEnabled: false }).translate(0, 0, -t);
}

/**
 * Casa de telha: paredes com vãos de verdade, janelas de duas folhas com venezianas abertas,
 * portas almofadadas, varanda na frente. A frente olha para −z local (Santos).
 */
function house(ctx, { x, z, w, d, y }, { floors = 1, floor = 2.9, bays, porch = 2.6, roof = 2.3 }) {
    const { ground, batch } = ctx;
    const m = new THREE.Matrix4().makeRotationY(RY).setPosition(CX + x, y, CZ + z);
    const wallH = floors * floor + 0.35;
    const painted = [];
    const parts = [];
    const tiles = [];
    const flat = [];
    const face = (len, sideM, holes) => {
        painted.push(applyWorldUV(wall(len, wallH, holes), 3).applyMatrix4(sideM));
        for (const [hx, hy, hw, hh, kind] of holes) {
            const add = (g) => parts.push(g.applyMatrix4(sideM));
            const t = -0.12;
            // caixilho, travessas, vidro e o escuro do cômodo atrás
            for (const s of [-1, 1]) add(surf(P.box(0.07, hh, 0.09, hx + s * (hw / 2 - 0.035), hy + hh / 2, t, PLASTER), 0.5));
            add(surf(P.box(hw, 0.07, 0.09, hx, hy + hh - 0.035, t, PLASTER), 0.5));
            if (kind === 'door') {
                for (const s of [-1, 1]) {
                    add(surf(P.box(hw / 2 - 0.09, hh - 0.08, 0.05, hx + s * (hw / 4 - 0.02), hy + hh / 2 - 0.03, t, BLUE), 0.55));
                    for (const [py, ph] of [[0.27, 0.36], [0.72, 0.4]]) add(surf(P.box(hw / 2 - 0.3, hh * ph, 0.03, hx + s * (hw / 4 - 0.02), hy + hh * py, t + 0.03, 0x3b7098), 0.55));
                }
                add(steel(P.sphere(0.035, hx + 0.08, hy + hh * 0.47, t + 0.06, 0xc9b27a)));
            } else {
                add(surf(P.box(hw, 0.07, 0.09, hx, hy + 0.035, t, PLASTER), 0.5));
                add(surf(P.box(0.06, hh, 0.07, hx, hy + hh / 2, t, PLASTER), 0.5));
                add(surf(P.box(hw - 0.1, 0.035, 0.06, hx, hy + hh * 0.66, t, PLASTER), 0.5));
                add(glass(P.box(hw - 0.1, hh - 0.1, 0.012, hx, hy + hh / 2, t - 0.02, 0x243038)));
                // cortina clara: de dia quase não aparece, à noite deixa passar a luz do cômodo
                if ((hx * 7.3 + hy * 3.1 + len) % 2 > 0.7) add(lit(P.box(hw - 0.12, hh - 0.12, 0.01, hx, hy + hh / 2, t - 0.012, 0x4a3a26), 2.2, 0.9));
                // peitoril e venezianas abertas contra a parede
                painted.push(boxGeo(hw + 0.24, 0.07, 0.2, hx, hy - 0.035, 0.07, 3).applyMatrix4(sideM));
                for (const s of [-1, 1]) {
                    const vx = hx + s * (hw / 2 + hw / 4 + 0.03);
                    for (const e of [-1, 1]) add(surf(P.box(0.06, hh, 0.045, vx + e * (hw / 4 - 0.03), hy + hh / 2, 0.045, BLUE), 0.55));
                    for (const e of [0.02, 0.5, 0.98]) add(surf(P.box(hw / 2 - 0.02, 0.07, 0.045, vx, hy + hh * e + (0.5 - e) * 0.07, 0.045, BLUE), 0.55));
                    const slats = Math.round(hh / (ctx.low ? 0.17 : 0.085));
                    for (let i = 1; i < slats; i++) add(surf(P.box(hw / 2 - 0.12, 0.012, ctx.low ? 0.12 : 0.06, vx, hy + (i * hh) / slats, 0.04, 0x3a6f97, 0, -0.6), 0.55));
                }
            }
            add(surf(P.box(hw + 0.1, hh + 0.1, 0.02, hx, hy + hh / 2, -0.5, 0x15181b), 1));
        }
    };
    const front = new THREE.Matrix4().makeRotationY(Math.PI).setPosition(0, 0, -d / 2);
    const back = new THREE.Matrix4().setPosition(0, 0, d / 2);
    const right = new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(w / 2, 0, 0);
    const left = new THREE.Matrix4().makeRotationY(-Math.PI / 2).setPosition(-w / 2, 0, 0);
    const pitch = w / bays;
    const door = Math.floor(bays / 2);
    const openings = (n, step, withDoor) => {
        const list = [];
        for (let f = 0; f < floors; f++) for (let i = 0; i < n; i++) {
            const ox = (i - (n - 1) / 2) * step;
            const isDoor = withDoor && (i === door || (floors > 1 && f === 0 && i % 2 === 0) || (floors > 1 && f === 1 && i % 2 === 0));
            list.push(isDoor ? [ox, f * floor + 0.02, 1.4, 2.25, 'door'] : [ox, f * floor + 0.95, 1.3, 1.3, 'window']);
        }
        return list;
    };
    face(w, front, openings(bays, pitch, true));
    face(w, back, openings(bays, pitch, false));
    face(d, right, openings(d > 9 ? 3 : 2, d / (d > 9 ? 3 : 2), false));
    face(d, left, openings(d > 9 ? 3 : 2, d / (d > 9 ? 3 : 2), false));
    // embasamento de pedra, cinta, beiral de madeira e telhado
    flat.push(boxGeo(w + 0.3, 1.6, d + 0.3, 0, -0.79, 0, 2));
    painted.push(boxGeo(w + 0.12, 0.14, d + 0.12, 0, wallH - 0.05, 0, 3));
    parts.push(timber(P.box(w + 1.3, 0.05, d + 1.3, 0, wallH + 0.03, 0, 0x7a5232)));
    for (const s of [-1, 1]) {
        parts.push(timber(P.box(w + 1.36, 0.16, 0.04, 0, wallH + 0.09, s * (d / 2 + 0.66), 0xe9e4d8)));
        parts.push(timber(P.box(0.04, 0.16, d + 1.36, s * (w / 2 + 0.66), wallH + 0.09, 0, 0xe9e4d8)));
    }
    tiles.push(hipRoofGeo(w, d, roof, 0, wallH + 0.12, 0, 0.72));
    parts.push(surf(P.box(Math.max(0.6, w - d), 0.13, 0.26, 0, wallH + 0.12 + roof, 0, 0xb06a4e), 0.8));
    // varanda: piso, colunas, viga, forro e água de telha; na sede ela tem sacada em cima
    const zv = -d / 2 - porch;
    const deckH = 0.16;
    flat.push(boxGeo(w + 0.6, deckH + 1.2, porch + 0.3, 0, (deckH - 1.2) / 2 - 0.02, -d / 2 - porch / 2, 2));
    const posts = Math.max(3, Math.round(w / 3.4));
    const beamY = floors > 1 ? floor - 0.12 : floor - 0.35;
    for (let i = 0; i <= posts; i++) {
        const px = -w / 2 + 0.2 + (i * (w - 0.4)) / posts;
        painted.push(boxGeo(0.34, beamY - deckH, 0.34, px, (beamY + deckH) / 2, zv + 0.25, 3));
        painted.push(boxGeo(0.46, 0.16, 0.46, px, deckH + 0.08, zv + 0.25, 3), boxGeo(0.44, 0.12, 0.44, px, beamY - 0.06, zv + 0.25, 3));
        if (floors > 1) parts.push(timber(P.box(0.14, floor - 0.35, 0.14, px, floor + (floor - 0.35) / 2 + 0.05, zv + 0.25, 0xeae6da)));
    }
    painted.push(boxGeo(w + 0.2, 0.26, 0.34, 0, beamY + 0.13, zv + 0.25, 3));
    if (floors > 1) {
        flat.push(boxGeo(w + 0.5, 0.18, porch + 0.2, 0, floor + 0.02, -d / 2 - porch / 2 + 0.05, 2));
        for (const [ry, len, ox, oz] of [[0, w - 0.2, 0, zv + 0.25], [Math.PI / 2, porch - 0.25, -w / 2 + 0.2, zv / 2 - d / 4 + 0.12], [Math.PI / 2, porch - 0.25, w / 2 - 0.2, zv / 2 - d / 4 + 0.12]]) {
            const at = (g) => parts.push(g.applyMatrix4(new THREE.Matrix4().makeRotationY(ry).setPosition(ox, floor + 0.11, oz)));
            at(timber(P.box(len, 0.07, 0.09, 0, 0.98, 0, 0xeae6da)));
            at(timber(P.box(len, 0.05, 0.06, 0, 0.12, 0, 0xeae6da)));
            const n = Math.round(len / (ctx.low ? 0.2 : 0.14));
            for (let i = 0; i <= n; i++) at(surf(P.box(0.035, 0.84, 0.035, -len / 2 + (i * len) / n, 0.54, 0, 0xeae6da), 0.6));
        }
    }
    const eave = floors > 1 ? 2 * floor - 0.28 : floor - 0.09;
    const rise = wallH - 0.12 - eave;
    // meia-água da varanda: do beiral à parede
    {
        const depth = porch + 0.45;
        const g = new THREE.PlaneGeometry(w + 1, Math.hypot(depth, rise));
        const uv = g.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * (w + 1)) / 3, (uv.getY(i) * Math.hypot(depth, rise)) / 3);
        g.rotateX(-Math.PI / 2 + Math.atan2(rise, depth)).rotateY(Math.PI);
        g.translate(0, eave + rise / 2, -d / 2 - depth / 2 + 0.05);
        tiles.push(g);
        parts.push(timber(P.box(w + 0.9, 0.04, Math.hypot(depth, rise) - 0.1, 0, eave + rise / 2 - 0.07, -d / 2 - depth / 2 + 0.05, 0x7a5232, 0, -Math.atan2(rise, depth))));
        parts.push(timber(P.box(w + 1, 0.14, 0.05, 0, eave - 0.03, -d / 2 - depth + 0.08, 0xe9e4d8)));
    }
    // arandelas entre os vãos da varanda
    for (let i = 0; i < bays; i += 2) {
        const lx = (i - (bays - 1) / 2) * pitch + pitch / 2;
        if (Math.abs(lx) > w / 2 - 0.5) continue;
        parts.push(steel(P.box(0.1, 0.2, 0.05, lx, 2.05, -d / 2 - 0.03, 0x2b2f33)));
        parts.push(lit(P.sphere(0.09, lx, 2.05, -d / 2 - 0.12, 0xfff1d2), 9));
        const v = new THREE.Vector3(lx, 2.05, -d / 2 - 0.16).applyMatrix4(m);
        ctx.halos.push({ x: v.x, y: v.y, z: unwarpZ(v.x, v.z), s: 2.4 });
        ctx.lamps.push([v.x, v.y, v.z, 4]);
    }
    // os planos de `front` giram 180°: x cresce para o outro lado, sem mudar o desenho simétrico
    const seat = (list, code, tint) => ground.add(list.map((g) => {
        g.applyMatrix4(m);
        g.userData.real = true;
        return g;
    }), code, tint, true);
    seat(painted, S.plaster, PLASTER);
    seat(flat, S.concrete, 0xcfc9bb);
    seat(tiles, S.tile, TILE);
    batch.add(parts, m, { real: true });
    // paredes seguram a câmera
    const n = Math.max(2, Math.round(w / 4));
    for (let i = 0; i < n; i++) {
        const v = new THREE.Vector3(((i + 0.5) / n - 0.5) * (w - d * 0.4), 0, 0).applyMatrix4(m);
        ctx.blockers.push({ x: v.x, z: v.z, r: d * 0.5, h: 20 });
    }
    // o miolo também conta como cheio, para ninguém nascer lá dentro
    for (let i = 0; i <= Math.round(w); i++) for (let j = 0; j <= Math.round(d); j++) {
        const v = new THREE.Vector3(clamp(i - w / 2, -w / 2 + 0.2, w / 2 - 0.2), 0, clamp(j - d / 2, -d / 2 + 0.2, d / 2 - 0.2)).applyMatrix4(m);
        ctx.fills.push({ x: v.x, z: v.z, r: 0.75 });
    }
    return m;
}

/** Mesa redonda com quatro cadeiras e guarda-sol de palha. */
function tableSet() {
    const parts = [surf(P.cyl(0.5, 0.5, 0.04, 0, 0.74, 0, 0xf2efe6, 18), 0.4), steel(P.cyl(0.035, 0.035, 0.72, 0, 0.37, 0, 0x8b9196, 8)), steel(P.cyl(0.26, 0.28, 0.03, 0, 0.02, 0, 0x8b9196, 14))];
    for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + 0.6;
        const c = [];
        c.push(timber(P.box(0.42, 0.035, 0.4, 0, 0.44, 0, WOOD)));
        for (const [lx, lz] of [[-0.18, -0.17], [0.18, -0.17], [-0.18, 0.17], [0.18, 0.17]]) c.push(timber(P.box(0.035, lz > 0 ? 0.88 : 0.44, 0.035, lx, lz > 0 ? 0.44 : 0.22, lz, WOOD)));
        for (const h of [0.6, 0.72, 0.84]) c.push(timber(P.box(0.38, 0.06, 0.02, 0, h, 0.17, WOOD)));
        const m = new THREE.Matrix4().makeRotationY(a).multiply(new THREE.Matrix4().makeTranslation(0, 0, 0.78));
        for (const g of c) parts.push(g.applyMatrix4(m));
    }
    parts.push(timber(P.cyl(0.03, 0.035, 2.5, 0, 1.25, 0, 0x7b5a38, 8)));
    parts.push(surf(P.cyl(0.1, 1.45, 0.62, 0, 2.36, 0, 0xb79a62, 20), 0.98));
    parts.push(surf(P.cyl(1.45, 1.5, 0.12, 0, 2.0, 0, 0x9d8250, 20), 0.98));
    return parts;
}

// ---------------------------------------------------------------- montagem

export function createPalmas(quality, far) {
    const root = new THREE.Group();
    root.name = 'palmas';
    const low = quality.id === 'low';
    const part = { root, blockers: [], space: null, benches: [], seats: [], built: false };
    let halos = null;
    let launches = null;

    function build(world) {
        const rnd = seeded(1934);
        const ground = new GroundBatch();
        const { batch, pool } = world;
        const ctx = { ground, batch, halos: [], blockers: part.blockers, fills: [], lamps: [], low };
        const at = (x, z) => ({ x: CX + x, y: groundAt(CX + x, CZ + z), z: CZ + z });
        const place = (parts, x, z, ry = 0, more = {}) => batch.add(parts, [{ ...at(x, z), ry, ...more }], { real: true });

        const sede = house(ctx, HOUSES.sede, { floors: 2, bays: 7, porch: 3, roof: 2.6 });
        house(ctx, HOUSES.bar, { bays: 3, porch: 3.6 });
        house(ctx, HOUSES.oeste, { bays: 3 });
        house(ctx, HOUSES.leste, { bays: 3, porch: 2.2 });

        // letreiro sobre a porta da sede
        const name = batch.sign(1024, 128, 6.4, 0.8, (g, w, h) => {
            g.fillStyle = '#1f4d70';
            g.fillRect(0, 0, w, h);
            g.strokeStyle = '#f3efe2';
            g.lineWidth = 5;
            g.strokeRect(10, 10, w - 20, h - 20);
            g.fillStyle = '#f3efe2';
            g.textAlign = 'center';
            g.textBaseline = 'middle';
            g.font = '700 66px Georgia, serif';
            g.fillText('CLUBE DE PESCA DE SANTOS', w / 2, h / 2 + 4, w - 60);
        }, { key: 'palmas-sede' });
        batch.add(name, new THREE.Matrix4().multiplyMatrices(sede, new THREE.Matrix4().makeRotationY(Math.PI).setPosition(0, 2.95, -8.62)), { real: true, cast: false });

        // ---------- trapiche ----------
        const dx = PIER.bx - PIER.ax;
        const dz = PIER.bz - PIER.az;
        const len = Math.hypot(dx, dz);
        const ry = Math.atan2(dx, dz);
        const pier = new THREE.Matrix4().makeRotationY(ry).setPosition(CX + PIER.ax, PIER.y, CZ + PIER.az);
        const real = (g) => {
            g.applyMatrix4(pier);
            g.userData.real = true;
            return g;
        };
        const deck = [];
        const wood = [];
        for (let k = 0.08; k < len; k += 0.165) wood.push(timber(P.box(3, 0.045, 0.15, 0, -0.022, k, [0x8d7355, 0x7f6749, 0x96805f][Math.floor(rnd() * 3)])));
        for (const s of [-1.1, 0, 1.1]) wood.push(timber(P.box(0.14, 0.2, len, s, -0.145, len / 2, 0x5e4a35)));
        for (let k = 1.2; k < len + 0.1; k += 3.55) {
            const zk = Math.min(k, len - 0.2);
            wood.push(timber(P.box(3.1, 0.2, 0.2, 0, -0.34, zk, 0x5a4632)));
            for (const s of [-1, 1]) {
                wood.push(timber(P.cyl(0.13, 0.15, 4.4, s * 1.34, -1.32, zk, 0x54412e, 10)));
                wood.push(surf(P.cyl(0.14, 0.14, 0.03, s * 1.34, 0.89, zk, 0xe8e4d8, 10), 0.7));
            }
            // cabo de amarração em barriga entre as estacas
            if (zk + 3.55 < len) for (const s of [-1, 1]) wood.push(surf(P.tube([[s * 1.34, 0.72, zk], [s * 1.34, 0.5, zk + 1.77], [s * 1.34, 0.72, zk + 3.55]], 0.022, 0xd8cfb4, 6), 0.95));
        }
        for (const s of [-1, 1]) for (const k of [len - 3, len - 9]) wood.push(steel(P.cyl(0.045, 0.06, 0.16, s * 1.05, 0.08, k, 0x474d52, 8)), steel(P.cyl(0.075, 0.075, 0.03, s * 1.05, 0.17, k, 0x474d52, 8)));
        for (let k = 0; k < 4; k++) for (const s of [-1, 1]) wood.push(surf(new THREE.TorusGeometry(0.27, 0.11, 8, 16).rotateY(Math.PI / 2).translate(s * 1.62, -0.42, len - 2 - k * 3.6), 0.95));
        for (const g of wood) if (!g.attributes.color) P.geo(g, 0x17181a);
        batch.add(wood, pier, { real: true });
        deck.push(real(boxGeo(4.4, 1.6, 2.4, 0, -0.82, -0.9, 2)));
        ground.add(deck, S.concrete, 0xc9c3b4, true);

        const board = batch.sign(640, 400, 1.9, 1.19, (g, w, h) => {
            g.fillStyle = '#f2ede0';
            g.fillRect(0, 0, w, h);
            g.fillStyle = '#1f4d70';
            g.fillRect(0, 0, w, 150);
            g.fillStyle = '#ffffff';
            g.textAlign = 'center';
            g.textBaseline = 'middle';
            g.font = '700 74px Georgia, serif';
            g.fillText('Ilha das Palmas', w / 2, 78, w - 50);
            g.fillStyle = '#243642';
            g.font = '600 38px Arial, sans-serif';
            g.fillText('Clube de Pesca de Santos', w / 2, 212, w - 60);
            g.font = '400 32px Arial, sans-serif';
            g.fillText('Desde 1934', w / 2, 268);
            g.fillText('Visita para sócios e convidados', w / 2, 334, w - 60);
        }, { key: 'palmas-placa' });
        const boardAt = at(-27.2, -65);
        for (const s of [-0.85, 0.85]) batch.add(timber(P.box(0.11, 2.3, 0.11, s, 1.15, 0, WOOD)), [{ ...boardAt, ry: Math.PI - 0.25 }], { real: true });
        batch.add(timber(P.box(2.06, 1.34, 0.05, 0, 1.6, 0.07, WOOD)), [{ ...boardAt, ry: Math.PI - 0.25 }], { real: true });
        batch.add(board, new THREE.Matrix4().makeRotationY(Math.PI - 0.25).setPosition(boardAt.x, boardAt.y, boardAt.z).multiply(new THREE.Matrix4().makeTranslation(0, 1.6, 0.1)), { real: true, cast: false });

        // ---------- mobiliário ----------
        const lamp = [steel(P.cyl(0.045, 0.06, 2.9, 0, 1.45, 0, 0x23282c, 8), 0.5), steel(P.cyl(0.1, 0.12, 0.12, 0, 0.06, 0, 0x23282c, 10), 0.5), steel(P.cyl(0.13, 0.09, 0.06, 0, 2.93, 0, 0x23282c, 10), 0.5), lit(P.sphere(0.16, 0, 3.08, 0, 0xfff1d2, 1, 1, 1, 14, 10), 10), steel(P.cyl(0.02, 0.17, 0.09, 0, 3.24, 0, 0x23282c, 12), 0.5)];
        const lamps = [];
        for (const path of PATHS) {
            let left = 4;
            for (let i = 1; i < path.length; i++) {
                const [ax, az] = path[i - 1];
                const [bx, bz] = path[i];
                const l = Math.hypot(bx - ax, bz - az);
                for (; left < l; left += 11) {
                    const t = left / l;
                    const side = lamps.length % 2 ? 1 : -1;
                    const px = ax + (bx - ax) * t + (-(bz - az) / l) * 1.7 * side;
                    const pz = az + (bz - az) * t + ((bx - ax) / l) * 1.7 * side;
                    if (!onPier(px, pz) && lamps.every((q) => Math.hypot(q[0] - px, q[1] - pz) > 6)) lamps.push([px, pz]);
                }
                left -= l;
            }
        }
        for (const [k, s] of [[6, -1], [15, 1], [len - 1.2, -1]]) lamps.push([PIER.ax + (dx * k) / len + (-dz / len) * 1.2 * s, PIER.az + (dz * k) / len + (dx / len) * 1.2 * s]);
        for (const [x, z] of lamps) {
            const p = at(x, z);
            batch.add(lamp, [p], { real: true });
            ctx.halos.push({ x: p.x, y: p.y + 3.08, z: unwarpZ(p.x, p.z), s: 1.5 });
            ctx.lamps.push([p.x, p.y + 3.08, p.z, 9]);
        }
        // bancos: gramado da sede, alto da ilha e mirante sul, virados para a vista
        const benches = [[-30, -53, Math.PI + RY], [-16, -50, Math.PI + RY], [-11, 19, 0.25], [-1, 20, -0.15], [-12, 9, -2.4], [5, 53.5, 0.1], [11.5, 52.5, -0.3], [4, 16.5, 0.9]];
        for (const [x, z, a] of benches) {
            const p = at(x, z);
            batch.add(batch.kit.bench, [{ ...p, ry: a }], { real: true });
            part.benches.push({ x: p.x, y: p.y, z: unwarpZ(p.x, p.z), ry: a });
        }
        for (const [x, z] of [[1.4, -57.6], [8.4, -56.2], [14.4, -52.8]]) place(tableSet(), x, z, rnd() * 3);
        // mureta de pedra do mirante sul e do alto
        for (const [tx, tz, r, from, to] of [[8, 51, 5, -1.1, 1.2], [-6, 14, 7.8, -0.9, 1.4]]) {
            for (let a = from; a < to; a += 0.1) {
                const g = boxGeo(r * 0.105, 0.55, 0.34, 0, 0.2, 0, 1.4);
                const p = at(tx + Math.sin(a) * r, tz + Math.cos(a) * r);
                if (pathAt(p.x - CX, p.z - CZ).d < PATH_HALF + 0.6) continue;
                g.rotateY(a).translate(p.x, p.y, p.z);
                g.userData.real = true;
                ground.add([g], S.concrete, 0xa89f90, true);
                const cap = boxGeo(r * 0.106, 0.07, 0.42, 0, 0.5, 0, 1.4).rotateY(a).translate(p.x, p.y, p.z);
                cap.userData.real = true;
                ground.add([cap], S.concrete, 0xd9d3c6, true);
            }
        }

        // ---------- vegetação ----------
        const near = !low;
        const kits = {
            coco: palmKit({ kind: 'coco', fronds: low ? 13 : 17, seed: 3, near }),
            alta: palmKit({ kind: 'imperial', fronds: low ? 12 : 16, seed: 2, near }),
            mata: [treeKit({ kind: 'round', cell: 'oiti', density: low ? 0.6 : 0.8, seed: 3, near }), treeKit({ kind: 'amendoeira', density: low ? 0.6 : 0.8, seed: 5, near })],
            moita: [shrubKit({ seed: 11, near }), shrubKit({ seed: 3, cell: 'florVermelha', near })]
        };
        const free = (x, z, gap) => {
            if (pathAt(x, z).d < PATH_HALF + gap || onPier(x, z)) return false;
            return TERRACES.every((t) => (terraceAt(t, x, z) - 1) * Math.min(t[2], t[3]) > gap * 0.4);
        };
        const lists = { coco: [], alta: [], mata: [[], []], moita: [[], []] };
        const trunks = [];
        const gapM = low ? 6.2 : 4.4;
        for (let z = -100; z < 92; z += gapM) for (let x = -84; x < 74; x += gapM) {
            const px = x + (rnd() - 0.5) * gapM * 0.8;
            const pz = z + (rnd() - 0.5) * gapM * 0.8;
            const y = groundAt(CX + px, CZ + pz);
            if (y < 2.4 || !inside(SHORE, px, pz) || !free(px, pz, 1.1)) continue;
            const palm = rnd() < (y < 5 ? 0.6 : 0.22);
            const pl = { x: CX + px, y: y - 0.12, z: CZ + pz, rot: rnd() * 6.28, real: true };
            if (palm) lists.coco.push({ ...pl, scale: 0.72 + rnd() * 0.42, tiltX: (rnd() - 0.5) * 0.18, tiltZ: (rnd() - 0.5) * 0.18 });
            else lists.mata[rnd() < 0.72 ? 0 : 1].push({ ...pl, scale: 0.6 + rnd() * 0.45, scaleY: 0.9 + rnd() * 0.35 });
            trunks.push({ x: pl.x, z: pl.z, r: 0.22 });
            if (rnd() < 0.55) {
                const bx = px + (rnd() - 0.5) * 3.4;
                const bz = pz + (rnd() - 0.5) * 3.4;
                if (free(bx, bz, 0.5)) lists.moita[rnd() < 0.85 ? 0 : 1].push({ x: CX + bx, y: groundAt(CX + bx, CZ + bz) - 0.08, z: CZ + bz, scale: 0.8 + rnd() * 0.9, rot: rnd() * 6.28, real: true });
            }
        }
        // as palmeiras do nome: fileira na frente da sede e em volta do trapiche
        for (const [x, z] of [[-40, -51], [-22, -55.5], [-13, -51.5], [-2, -40], [-36.5, -64], [-24.5, -61], [14, -56.5]]) {
            const p = at(x, z);
            lists.alta.push({ ...p, y: p.y - 0.1, scale: 0.62 + rnd() * 0.16, rot: rnd() * 6.28, real: true });
            trunks.push({ x: p.x, z: p.z, r: 0.28 });
        }
        // canteiros junto às casas
        for (const [h, n] of [[HOUSES.sede, 10], [HOUSES.bar, 5], [HOUSES.oeste, 5], [HOUSES.leste, 4]]) {
            const m = new THREE.Matrix4().makeRotationY(RY).setPosition(CX + h.x, 0, CZ + h.z);
            for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
                const v = new THREE.Vector3(s * (h.w / 2 + 0.9), 0, (i / n - 0.4) * h.d).applyMatrix4(m);
                lists.moita[i % 3 ? 0 : 1].push({ x: v.x, y: groundAt(v.x, v.z) - 0.05, z: v.z, scale: 0.55 + rnd() * 0.3, rot: rnd() * 6.28, real: true });
            }
        }
        const green = new THREE.Group();
        green.add(plant(kits.coco, lists.coco, { vary: 0.2 }), plant(kits.alta, lists.alta));
        kits.mata.forEach((k, i) => green.add(plant(k, lists.mata[i], { vary: 0.3, tint: 0.92 })));
        kits.moita.forEach((k, i) => green.add(plant(k, lists.moita[i], { vary: 0.25 })));
        pool.take(green, 'palmas', true);

        // ---------- costão ----------
        const kit = rockKit(low);
        const rocks = kit.geometries.map(() => []);
        const loop = [...SHORE, SHORE[0]];
        for (let i = 1; i < loop.length; i++) {
            const [ax, az] = loop[i - 1];
            const [bx, bz] = loop[i];
            const l = Math.hypot(bx - ax, bz - az);
            for (let k = 0; k < l; k += low ? 2.1 : 1.5) for (let row = 0; row < 3; row++) {
                const t = (k + rnd()) / l;
                const inset = -1.6 + row * 2.1 + (rnd() - 0.5) * 1.4;
                const c = Math.hypot(ax, az);
                const px = ax + (bx - ax) * t - (ax / c) * inset;
                const pz = az + (bz - az) * t - (az / c) * inset;
                if (Math.hypot(px - PIER.ax, pz - PIER.az) < 3.4 || onPier(px, pz)) continue;
                const s = 0.7 + rnd() * rnd() * 2.2;
                rocks[Math.floor(rnd() * 4)].push({ x: CX + px, y: groundAt(CX + px, CZ + pz) + s * 0.1, z: CZ + pz, s, sy: s * (0.7 + rnd() * 0.5), ry: rnd() * 6.28, rx: (rnd() - 0.5) * 0.8, rz: (rnd() - 0.5) * 0.8 });
            }
        }
        const stones = new THREE.Group();
        // As pedras e árvores têm círculos no mapa a pé. Para os disparos,
        // guarde as instâncias reais do costão e apenas os troncos na lista.
        part.trees = trunks.slice();
        const coast = [];
        const m = new THREE.Matrix4();
        const q = new THREE.Quaternion();
        const e = new THREE.Euler();
        const tone = new THREE.Color();
        kit.geometries.forEach((g, i) => {
            const mesh = new THREE.InstancedMesh(g, kit.material, rocks[i].length);
            rocks[i].forEach((r, k) => {
                m.compose(new THREE.Vector3(r.x, r.y, r.z), q.setFromEuler(e.set(r.rx, r.ry, r.rz)), new THREE.Vector3(r.s, r.sy, r.s));
                mesh.setMatrixAt(k, m);
                coast.push({ geometry: g, visible: true, isMesh: true, matrixWorld: m.clone(), userData: {} });
                mesh.setColorAt(k, tone.setScalar(0.8 + rnd() * 0.35));
                if (r.y > 1.2) trunks.push({ x: r.x, z: r.z, r: r.s * 0.85 });
            });
            mesh.castShadow = mesh.receiveShadow = true;
            mesh.name = 'costaoPalmas';
            stones.add(mesh);
        });
        pool.take(stones, 'palmas');

        // ---------- malhas, sombras e colisão ----------
        const land = terrainMesh(ctx.lamps);
        const meshes = ground.build(materials(low).surface, CX - 100, CX + 100, 1);
        const fixed = batch.build();
        halos = createHalos(ctx.halos);
        const glow = new THREE.Group();
        glow.add(halos.root);
        pool.take(glow, 'palmas');
        root.add(land, ...meshes, fixed.root);
        part.fixed = fixed;

        // lanchas: a que faz a travessia e a do clube
        const boats = [[-22.7, -90.5, ry + Math.PI], [-31.2, -84, ry]];
        launches = boats.map(([x, z, a], i) => {
            const mesh = new THREE.Mesh(launchGeometry(), shipMaterial(low));
            mesh.position.set(CX + x, 0, CZ + z);
            mesh.rotation.y = a;
            mesh.castShadow = mesh.receiveShadow = true;
            mesh.userData.ghost = true;
            mesh.userData.phase = i * 1.7;
            root.add(mesh);
            return mesh;
        });
        root.updateMatrixWorld(true);

        const space = new SolidMap(CX + X0, { width: NX * STEP, z0: CZ + Z0, z1: CZ + Z0 + NZ * STEP, top: 24 });
        for (const b of [...ctx.fills, ...trunks]) space.fill(b);
        for (const mesh of [...meshes, ...fixed.root.children]) if (!mesh.userData.ghost) for (const _ of space.scan(mesh));
        part.surfaces = [land, ...meshes, ...fixed.root.children, ...coast].filter(indexSurface);
        part.space = space;
        part.built = true;
    }

    /** Monta a ilha na primeira visita. Devolve true se acabou de montar. */
    part.ensure = (world, x, z) => {
        if (part.built || Math.hypot(x - CX, z - CZ) > 900) return false;
        build(world);
        return true;
    };
    part.update = (t, dt, { camera }) => {
        const near = part.built && Math.hypot(camera.position.x - CX, camera.position.z - CZ) < 900;
        root.visible = near;
        far.visible = !near;
        if (!near) return;
        for (const b of launches) {
            b.position.y = 0.05 * Math.sin(t * 0.9 + b.userData.phase);
            b.rotation.z = 0.03 * Math.sin(t * 1.1 + b.userData.phase * 2);
            b.rotation.x = 0.014 * Math.sin(t * 0.8 + b.userData.phase);
        }
    };
    part.setNight = (k) => {
        part.fixed?.setNight(k);
        halos?.setNight(k);
    };
    return part;
}
