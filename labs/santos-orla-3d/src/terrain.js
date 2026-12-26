/**
 * Terreno da orla: pistas com trilhas polidas de pneus, calçadão de pedra portuguesa
 * (com mapa de normais real e friso de borda), ciclovia vermelha com faixas brancas,
 * gramado dos jardins (caminhos sinuosos e canteiros bordados de branco), passeio da
 * praia, mureta e balaustrada histórica da Ponta da Praia, areia batida de Santos com
 * espraiamento reflexivo dinâmico e os canais 1–7 (calha, pontes, passarelas e comportas).
 *
 * Tudo fundido por material mantendo índices (vértices ~65 % menores, ≈ 14 draw calls).
 * Lajes horizontais recebem sombra sem auto-projetar (elimina shadow acne rasante).
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { pbrSet, preload } from '../../shared/gfx/assets.js';
import { pbr, textureSet } from '../../shared/gfx/textures.js';
import { applyWorldUV, clamp, fbm2, lerp, seeded, smoothstep } from '../../shared/gfx/core.js';
import {
    ZONES, CANALS, LAND_Y, SAND_Y0, sandY, shoreline, canalEnd, FOOTBRIDGE_Z, PLATFORMS, GARDEN_KEEPOUT, groundY
} from './config.js';
import { kioskSpots, postoSpots, KIOSK_Z } from './props.js';

export const X_WEST = -440;
export const X_EAST = 352;
const ROAD_Y = LAND_Y - 0.14;

/** Retângulo horizontal indexado com UV em metros. */
function rect(x0, x1, z0, z1, y, uvScale, segX = 1, segZ = 1) {
    const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, segX, segZ);
    g.rotateX(-Math.PI / 2);
    g.translate((x0 + x1) / 2, y, (z0 + z1) / 2);
    const p = g.attributes.position;
    const uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / uvScale, p.getZ(i) / uvScale);
    return g;
}

function box(x0, x1, y0, y1, z0, z1, uvScale = 2) {
    const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
    g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    return applyWorldUV(g, uvScale);
}

/** Anel baixo de concreto branco + terra escura para os canteiros ornamentais dos jardins. */
function flowerBedGeometry(cx, cz, rx, rz, rot, curbList, soilList) {
    const seg = 22;
    const w = 0.14;
    const y0 = LAND_Y + 0.015;
    const y1 = LAND_Y + 0.115;
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    const tx = (lx, lz) => cx + lx * c - lz * s;
    const tz = (lx, lz) => cz + lx * s + lz * c;

    // Bordadura branca chanfrada (anel fechado indexado)
    const pos = [];
    const uv = [];
    const idx = [];
    for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * Math.PI * 2;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const ix = (rx - w) * ca, iz = (rz - w) * sa;
        const ox = (rx + w) * ca, oz = (rz + w) * sa;
        // 4 vértices por fatia: interno base, interno topo, externo topo, externo base
        pos.push(
            tx(ix, iz), y0, tz(ix, iz),
            tx(ix, iz), y1, tz(ix, iz),
            tx(ox, oz), y1, tz(ox, oz),
            tx(ox, oz), y0, tz(ox, oz)
        );
        const u = (i / seg) * 4;
        uv.push(u, 0, u, 0.12, u, 0.26, u, 0.38);
        if (i < seg) {
            const b = i * 4;
            // face interna, topo e face externa
            idx.push(
                b, b + 4, b + 1, b + 1, b + 4, b + 5,
                b + 1, b + 5, b + 2, b + 2, b + 5, b + 6,
                b + 2, b + 6, b + 3, b + 3, b + 6, b + 7
            );
        }
    }
    const curb = new THREE.BufferGeometry();
    curb.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    curb.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    curb.setIndex(idx);
    curb.computeVertexNormals();
    curbList.push(curb);

    // Substrato escuro de terra adubada dentro do canteiro
    const sp = [cx, LAND_Y + 0.058, cz];
    const suv = [cx / 2, cz / 2];
    const sidx = [];
    for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * Math.PI * 2;
        const px = tx((rx - w * 0.5) * Math.cos(a), (rz - w * 0.5) * Math.sin(a));
        const pz = tz((rx - w * 0.5) * Math.cos(a), (rz - w * 0.5) * Math.sin(a));
        sp.push(px, LAND_Y + 0.048, pz);
        suv.push(px / 2, pz / 2);
        if (i < seg) sidx.push(0, i + 2, i + 1);
    }
    const soil = new THREE.BufferGeometry();
    soil.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    soil.setAttribute('uv', new THREE.Float32BufferAttribute(suv, 2));
    soil.setIndex(sidx);
    soil.computeVertexNormals();
    soilList.push(soil);
}

// Balaustrada histórica da Ponta da Praia: vãos circulares reais na alvenaria,
// pilaretes clássicos com capitel moldurado e guarda-corpo superior boleado.
function balustrade(parts, curbParts, x0, x1) {
    const span = x1 - x0;
    const n = Math.max(1, Math.round(span / 3.5));
    const step = span / n;
    const z = ZONES.wall;
    const member = (list, a, b, y0, y1, r) => list.push(box(a, b, LAND_Y + y0, LAND_Y + y1, z - r, z + r));
    member(parts, x0, x1, 0, 0.18, 0.19);
    member(curbParts, x0, x1, 0.79, 0.93, 0.21);
    member(curbParts, x0, x1, 0.93, 0.98, 0.17);
    for (let i = 0; i <= n; i++) {
        const x = x0 + 0.16 + (span - 0.32) * i / n;
        member(parts, x - 0.16, x + 0.16, 0, 1.01, 0.23);
        member(curbParts, x - 0.21, x + 0.21, 1.01, 1.09, 0.27);
        member(curbParts, x - 0.12, x + 0.12, 1.09, 1.15, 0.18);
    }
    const profile = new THREE.Shape();
    profile.moveTo(0, 0);
    profile.lineTo(0, 0.61);
    profile.lineTo(span, 0.61);
    profile.lineTo(span, 0);
    profile.closePath();
    const count = Math.max(1, Math.floor((step - 0.62) / 0.48));
    for (let i = 0; i < n; i++) {
        for (let j = 0; j < count; j++) {
            const hole = new THREE.Path();
            const x = i * step + 0.31 + (j + 0.5) * (step - 0.62) / count;
            hole.absarc(x, 0.305, 0.185, 0, Math.PI * 2, false);
            profile.holes.push(hole);
        }
    }
    const panel = new THREE.ExtrudeGeometry(profile, { depth: 0.18, bevelEnabled: false, curveSegments: 10 });
    panel.translate(x0, LAND_Y + 0.18, z - 0.09);
    parts.push(applyWorldUV(panel, 1.6));
}

/** Faixas de X livres de canal (para gramado e quadras do interior). */
function landSpans(margin = 0) {
    const spans = [];
    let x = X_WEST;
    for (const c of CANALS) {
        spans.push([x, c.x - c.width / 2 - margin]);
        x = c.x + c.width / 2 + margin;
    }
    spans.push([x, X_EAST]);
    return spans;
}

function dashTexture(dash = 0.55, color = '#f4f1e6') {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 8;
    const g = c.getContext('2d');
    g.clearRect(0, 0, 64, 8);
    g.fillStyle = color;
    g.fillRect(0, 0, 64 * dash, 8);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
}

function paintMat(map, color = 0xffffff) {
    return new THREE.MeshStandardMaterial({
        map, color, transparent: true, alphaTest: 0.5, roughness: 0.64,
        polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3
    });
}

/** Fita indexada ao longo de X seguindo z = f(x). */
function ribbon(x0, x1, zFn, width, y, uvScale, step = 2.5) {
    const n = Math.max(2, Math.ceil((x1 - x0) / step));
    const pos = [];
    const uv = [];
    const idx = [];
    for (let i = 0; i <= n; i++) {
        const x = x0 + ((x1 - x0) * i) / n;
        const z = zFn(x);
        const dz = (zFn(x + 0.5) - zFn(x - 0.5));
        const il = 1 / Math.hypot(1, dz);
        const nx = -dz * il;
        const nz = il;
        for (const s of [-0.5, 0.5]) {
            const px = x + nx * width * s;
            const pz = z + nz * width * s;
            pos.push(px, y, pz);
            uv.push(px / uvScale, pz / uvScale);
        }
        if (i < n) {
            const a = i * 2;
            idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
}

export const gardenPathA = (x) => 17.5 + Math.sin(x / 23) * 5.2;
export const gardenPathB = (x) => 32 + Math.sin(x / 31 + 1.3) * 3.6;

function inCanal(x, margin = 0) {
    return CANALS.some((c) => Math.abs(x - c.x) < c.width / 2 + margin);
}

function surface(material, name) {
    preload({ textures: [name] }).then(() => {
        const maps = pbrSet(name);
        for (const key of ['map', 'normalMap', 'roughnessMap', 'aoMap']) {
            if (maps[key].image) material[key] = maps[key];
        }
        material.needsUpdate = true;
    });
    return material;
}

/**
 * Calçadão de pedra portuguesa de Santos: rasterização direta em typed arrays (~10× mais
 * rápida que Path2D) com mapa de normais tangent-space real, juntas de argamassa com AO,
 * brilho mineral por pedra (calcário branco/creme e basalto negro) e frisos de borda
 * autênticos nas margens do calçadão e do passeio da praia.
 */
let paving;
export function mosaicMaterial() {
    if (paving) return paving;
    const size = 512;
    const mask = size - 1;
    const cols = 88;
    const rows = 88;
    const hMap = new Float32Array(size * size);
    const darkMap = new Uint8Array(size * size);
    const idMap = new Float32Array(size * size);

    const cellHash = (ci, rj, salt) => {
        let h = (ci * 374761393 + rj * 668265263 + salt * 1442695041) | 0;
        h = Math.imul(h ^ (h >>> 13), 1274126177);
        return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    };

    const waveLut = new Float32Array(size);
    for (let px = 0; px < size; px++) {
        const u = px / size;
        waveLut[px] = 2.85 * Math.sin(u * Math.PI * 4) + 0.35 * Math.sin(u * Math.PI * 8 + 1.1);
    }

    for (let py = 0; py < size; py++) {
        const v = py / size;
        for (let px = 0; px < size; px++) {
            const u = px / size;
            // Ondas sinuosas clássicas do calçadão santista (periódicas em u e v)
            const rv = v * rows - waveLut[px];
            const rj = Math.floor(rv);
            const fv = rv - rj;
            const rWrap = ((rj % rows) + rows) % rows;

            const rowShift = (rWrap & 1) * 0.48 + (cellHash(0, rWrap, 3) - 0.5) * 0.22;
            const cu = u * cols + rowShift;
            const ci = Math.floor(cu);
            const fu = cu - ci;
            const cWrap = ((ci % cols) + cols) % cols;

            const id = cellHash(cWrap, rWrap, 7);
            const skew = (cellHash(cWrap, rWrap, 19) - 0.5) * 0.16;
            const du = Math.min(fu + skew * (fv - 0.5), 1 - (fu + skew * (fv - 0.5)));
            const dv = Math.min(fv, 1 - fv);
            const edge = Math.min(du, dv);
            // Topo abaulado de cada pedra calcária/basáltica + junta de argamassa
            const stone = smoothstep(0.045, 0.18, edge);
            const crown = stone * (0.78 + 0.22 * smoothstep(0.16, 0.46, edge) + (id - 0.5) * 0.14);
            const idx = py * size + px;
            hMap[idx] = crown;
            // Faixas largas de onda preta e branca (22 fiadas por período)
            const band = ((rWrap % 22) + 22) % 22;
            darkMap[idx] = band < 8 ? 1 : 0;
            idMap[idx] = id;
        }
    }

    const albedo = new Uint8Array(size * size * 4);
    const normal = new Uint8Array(size * size * 4);
    const arm = new Uint8Array(size * size * 4); // R = AO, G = roughness

    for (let py = 0; py < size; py++) {
        for (let px = 0; px < size; px++) {
            const idx = py * size + px;
            const h = hMap[idx];
            const hx = hMap[py * size + ((px + 1) & mask)] - hMap[py * size + ((px - 1) & mask)];
            const hy = hMap[((py + 1) & mask) * size + px] - hMap[((py - 1) & mask) * size + px];
            const id = idMap[idx];
            // Micro-inclinação individual de cada pedra assentada à mão
            const tiltX = (id - 0.5) * 0.16 * smoothstep(0.3, 0.7, h);
            const tiltY = (((id * 17.3) % 1) - 0.5) * 0.16 * smoothstep(0.3, 0.7, h);
            let nx = -hx * 3.1 + tiltX;
            let ny = -hy * 3.1 + tiltY;
            const il = 1 / Math.hypot(nx, ny, 1);
            const o = idx * 4;
            normal[o] = (nx * il * 0.5 + 0.5) * 255;
            normal[o + 1] = (ny * il * 0.5 + 0.5) * 255;
            normal[o + 2] = (il * 0.5 + 0.5) * 255;
            normal[o + 3] = 255;

            const isJoint = 1 - smoothstep(0.22, 0.62, h);
            const dark = darkMap[idx];
            // Pedra branca/creme calcária vs basalto cinza-chumbo (nunca preto carvão puro)
            const baseL = dark ? (0.19 + id * 0.09) : (0.76 + id * 0.16);
            const r = lerp(baseL * (dark ? 0.98 : 1.02), 0.46, isJoint);
            const g = lerp(baseL * (dark ? 0.99 : 0.99), 0.44, isJoint);
            const b = lerp(baseL * (dark ? 1.03 : 0.93), 0.40, isJoint);
            albedo[o] = clamp(r, 0, 1) * 255;
            albedo[o + 1] = clamp(g, 0, 1) * 255;
            albedo[o + 2] = clamp(b, 0, 1) * 255;
            albedo[o + 3] = 255;

            const ao = lerp(1.0, 0.48, isJoint);
            const rough = lerp(dark ? 0.46 + id * 0.18 : 0.52 + id * 0.18, 0.94, isJoint);
            arm[o] = ao * 255;
            arm[o + 1] = rough * 255;
            arm[o + 2] = 0;
            arm[o + 3] = 255;
        }
    }

    const finishTex = (data, srgb) => {
        const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.magFilter = THREE.LinearFilter;
        t.minFilter = THREE.LinearMipmapLinearFilter;
        t.generateMipmaps = true;
        t.anisotropy = 8;
        t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        t.needsUpdate = true;
        return t;
    };

    const map = finishTex(albedo, true);
    const normalMap = finishTex(normal, false);
    const armMap = finishTex(arm, false);

    paving = new THREE.MeshStandardMaterial({
        map,
        normalMap,
        roughnessMap: armMap,
        aoMap: armMap,
        aoMapIntensity: 0.65,
        roughness: 1.0,
        envMapIntensity: 0.95
    });
    paving.normalScale.set(0.85, 0.85);
    // Friso clássico de pedra portuguesa nas bordas do calçadão (Z ∈ [-3, 3]) e do passeio ([40, 45.8])
    paving.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vMosaicWp;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMosaicWp = (modelMatrix * vec4(position, 1.0)).xyz;');
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vMosaicWp;')
            .replace('#include <color_fragment>', `#include <color_fragment>
                {
                    float z = vMosaicWp.z;
                    float dWalk = min(abs(z - (${ZONES.walk[0].toFixed(2)})), abs(z - (${ZONES.walk[1].toFixed(2)})));
                    float inWalk = step(${(ZONES.walk[0] - 0.05).toFixed(2)}, z) * step(z, ${(ZONES.walk[1] + 0.05).toFixed(2)});
                    float dProm = min(abs(z - (${ZONES.promenade[0].toFixed(2)})), abs(z - (${ZONES.wall.toFixed(2)})));
                    float inProm = step(${(ZONES.promenade[0] - 0.05).toFixed(2)}, z) * step(z, ${(ZONES.wall + 0.05).toFixed(2)});
                    float edgeD = inWalk > 0.5 ? dWalk : (inProm > 0.5 ? dProm : 9.0);
                    if (edgeD < 0.36) {
                        float lum = dot(diffuseColor.rgb, vec3(0.333));
                        float grain = clamp((lum - 0.2) * 0.45 + 0.78, 0.55, 1.05);
                        vec3 whiteStone = vec3(0.82, 0.80, 0.75) * grain;
                        vec3 blackStone = vec3(0.16, 0.165, 0.18) * grain;
                        float darkBand = smoothstep(0.14, 0.17, edgeD) * (1.0 - smoothstep(0.28, 0.31, edgeD));
                        float borderMask = 1.0 - smoothstep(0.33, 0.36, edgeD);
                        diffuseColor.rgb = mix(diffuseColor.rgb, mix(whiteStone, blackStone, darkBand), borderMask);
                    }
                }`);
    };
    paving.customProgramCacheKey = () => 'orlaMosaicV2';
    return paving;
}

/** Asfalto costeiro realista: granito agregado claro-médio, trilhas de pneus polidas nas faixas e sarjeta escura. */
function asphaltMaterial() {
    const m = pbr('asphalt', { color: 0xffffff, roughness: 0.92, envMapIntensity: 0.95, normalScale: 0.7 });
    const laneW = (ZONES.roadN[1] - ZONES.roadN[0]) / 3;
    m.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vRoadWp;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoadWp = (modelMatrix * vec4(position, 1.0)).xyz;');
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vRoadWp;\nfloat roadTrack;')
            .replace('#include <color_fragment>', `#include <color_fragment>
                {
                    // Eleva o albedo do asfalto desgastado pelo sol/sal (evita pista preta chapada)
                    vec3 asp = pow(max(diffuseColor.rgb, vec3(0.001)), vec3(0.72)) * vec3(1.42, 1.40, 1.38);
                    float z = vRoadWp.z;
                    roadTrack = 0.0;
                    if (z > ${ZONES.roadN[0].toFixed(2)} && z < ${ZONES.roadS[1].toFixed(2)}) {
                        float base = z < ${ZONES.median[0].toFixed(2)} ? ${ZONES.roadN[0].toFixed(2)} : ${ZONES.roadS[0].toFixed(2)};
                        float localLane = fract((z - base) / ${laneW.toFixed(4)}) - 0.5;
                        float wheel = exp(-pow((abs(localLane) - 0.24) * 11.5, 2.0));
                        roadTrack = wheel * step(0.15, abs(z - ${(ZONES.median[0] + 1.5).toFixed(2)}) - 1.35);
                        float gutter = 1.0 - smoothstep(0.0, 0.55, min(
                            min(abs(z - ${ZONES.roadN[0].toFixed(2)}), abs(z - ${ZONES.roadN[1].toFixed(2)})),
                            min(abs(z - ${ZONES.roadS[0].toFixed(2)}), abs(z - ${ZONES.roadS[1].toFixed(2)}))
                        ));
                        asp *= 1.0 - roadTrack * 0.14 - gutter * 0.22;
                    }
                    diffuseColor.rgb = asp;
                }`)
            .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
                roughnessFactor = mix(roughnessFactor, 0.44, roadTrack * 0.72);`);
    };
    m.customProgramCacheKey = () => 'orlaAsphaltV2';
    return m;
}

/** Ciclovia santista: piso terracota vibrante com faixas brancas contínuas de borda e desgaste sutil de pneus. */
function bikeLaneMaterial() {
    const m = pbr('concrete', { color: 0xc84b3a, roughness: 0.82, normalScale: 0.45, envMapIntensity: 0.8 });
    m.onBeforeCompile = (sh) => {
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vBikeWp;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBikeWp = (modelMatrix * vec4(position, 1.0)).xyz;');
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vBikeWp;\nfloat bikeWear;')
            .replace('#include <color_fragment>', `#include <color_fragment>
                {
                    float z = vBikeWp.z;
                    float edge = min(abs(z - ${ZONES.bike[0].toFixed(2)}), abs(z - ${ZONES.bike[1].toFixed(2)}));
                    float line = smoothstep(0.05, 0.065, edge) * (1.0 - smoothstep(0.165, 0.18, edge));
                    float mid = ${(0.5 * (ZONES.bike[0] + ZONES.bike[1])).toFixed(2)};
                    bikeWear = exp(-pow((abs(z - mid) - 0.72) * 3.6, 2.0));
                    diffuseColor.rgb *= 1.0 - bikeWear * 0.10;
                    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.90, 0.85), line * 0.92);
                }`)
            .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
                roughnessFactor = mix(roughnessFactor, 0.56, bikeWear * 0.5);`);
    };
    m.customProgramCacheKey = () => 'orlaBikeV2';
    return m;
}

function sandMaterial(uTime) {
    const m = surface(pbr('sand', { vertexColors: true, normalScale: 0.3, envMapIntensity: 1.05 }), 'sand_01');
    m.onBeforeCompile = (sh) => {
        sh.uniforms.uSandTime = uTime;
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vOrlaWp;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOrlaWp = (modelMatrix * vec4(position, 1.0)).xyz;');
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', '#include <common>\nuniform float uSandTime;\nvarying vec3 vOrlaWp;\nfloat orlaWet;\nfloat orlaMirror;')
            .replace('#include <color_fragment>', `#include <color_fragment>
                {
                    float sw = sin(uSandTime * 0.52 + vOrlaWp.x * 0.045 + sin(vOrlaWp.x * 0.011) * 2.2) * 0.08;
                    float n = sin(vOrlaWp.x * 0.071) * 1.4 + sin(vOrlaWp.x * 0.193 + 1.0) * 0.85 + sin(vOrlaWp.x * 0.53) * 0.32;
                    float h = vOrlaWp.y - n * 0.024 - sw * 0.45;
                    // Faixa úmida compacta de Santos + lâmina recém-lavada que espelha o céu
                    orlaWet = 1.0 - smoothstep(0.11, 0.54, h);
                    orlaMirror = 1.0 - smoothstep(0.02, 0.24, h);
                    vec3 patchColor = texture2D(map, vMapUv.yx * 0.17).rgb;
                    diffuseColor.rgb = mix(diffuseColor.rgb, patchColor * vColor.rgb, 0.26);
                    // Tom de areia fina santista (bege-champanhe seco → areia batida → marrom-acinzentado molhado)
                    diffuseColor.rgb *= vec3(1.03, 1.01, 0.97);
                    // Linha sutil de espraiamento / conchas na maré alta
                    float wrack = exp(-pow((h - 0.52) * 18.0, 2.0)) * 0.14;
                    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.83, 0.76), wrack);
                    diffuseColor.rgb *= mix(1.0, 0.44, orlaWet);
                }`)
            .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
                roughnessFactor = mix(roughnessFactor, 0.22, orlaWet * orlaWet);
                roughnessFactor = mix(roughnessFactor, 0.065, orlaMirror);`)
            .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
                normal = normalize(mix(normal, normalize(vNormal), orlaWet * 0.86));`);
    };
    m.customProgramCacheKey = () => 'orlaSandV2';
    return m;
}

export function createTerrain(quality) {
    const root = new THREE.Group();
    root.name = 'terrain';
    const uTime = { value: 0 };
    const G = {
        asphalt: [], concreteFlat: [], concreteCast: [], mosaic: [], bike: [], lawn: [], sand: [],
        curb: [], wall: [], path: [], soil: [], dash: [], zebra: [], yellow: [], canal: [], inland: [], rail: []
    };

    // ---------- faixas contínuas (horizontais: não auto-projetam sombra) ----------
    G.concreteFlat.push(rect(X_WEST, X_EAST, ZONES.cityWalk[0], ZONES.cityWalk[1], LAND_Y, 3));
    G.asphalt.push(rect(X_WEST, X_EAST, ZONES.roadN[0], ZONES.roadN[1], ROAD_Y, 5));
    G.asphalt.push(rect(X_WEST, X_EAST, ZONES.roadS[0], ZONES.roadS[1], ROAD_Y, 5));
    G.mosaic.push(rect(X_WEST, X_EAST, ZONES.walk[0], ZONES.walk[1], LAND_Y, 5.4));
    G.concreteFlat.push(rect(X_WEST, X_EAST, ZONES.walk[1], ZONES.bike[0], LAND_Y, 3));
    G.bike.push(rect(X_WEST, X_EAST, ZONES.bike[0], ZONES.bike[1], LAND_Y - 0.02, 3));
    G.concreteFlat.push(rect(X_WEST, X_EAST, ZONES.bike[1], ZONES.garden[0], LAND_Y, 3));
    G.mosaic.push(rect(X_WEST, X_EAST, ZONES.promenade[0], ZONES.wall, LAND_Y, 5.4));
    G.lawn.push(rect(X_WEST, X_EAST, ZONES.median[0] + 0.25, ZONES.median[1] - 0.25, LAND_Y + 0.04, 4, 60, 1));

    // guias (meio-fio)
    for (const z of [ZONES.roadN[0], ZONES.roadN[1], ZONES.roadS[0], ZONES.roadS[1]]) {
        const inner = z === ZONES.roadN[1] || z === ZONES.roadS[0];
        const z0 = inner ? (z === ZONES.roadN[1] ? z : z - 0.25) : (z === ZONES.roadN[0] ? z - 0.25 : z);
        G.curb.push(box(X_WEST, X_EAST, ROAD_Y - 0.1, LAND_Y + (inner ? 0.05 : 0), z0, z0 + 0.25, 1.2));
    }

    // sinalização: faixas tracejadas, linha da ciclovia, faixas de pedestre
    const laneW = (ZONES.roadN[1] - ZONES.roadN[0]) / 3;
    for (const base of [ZONES.roadN[0], ZONES.roadS[0]]) {
        for (let l = 1; l < 3; l++) {
            const z = base + laneW * l;
            const g = rect(X_WEST, X_EAST, z - 0.065, z + 0.065, ROAD_Y + 0.012, 1);
            const uv = g.attributes.uv;
            const p = g.attributes.position;
            for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 7, 0.5);
            G.dash.push(g);
        }
    }
    {
        const z = (ZONES.bike[0] + ZONES.bike[1]) / 2;
        const g = rect(X_WEST, X_EAST, z - 0.048, z + 0.048, LAND_Y - 0.008, 1);
        const uv = g.attributes.uv;
        const p = g.attributes.position;
        for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 4, 0.5);
        G.yellow.push(g);
    }
    const crossings = [];
    for (const c of CANALS) crossings.push(c.x - c.width / 2 - 9, c.x + c.width / 2 + 9);
    for (let x = -330; x < 340; x += 47) if (!inCanal(x, 24)) crossings.push(x);
    for (const x of crossings) {
        for (const [z0, z1] of [ZONES.roadN, ZONES.roadS]) {
            const g = rect(x - 2, x + 2, z0 + 0.35, z1 - 0.35, ROAD_Y + 0.014, 1);
            const uv = g.attributes.uv;
            const p = g.attributes.position;
            for (let i = 0; i < p.count; i++) uv.setXY(i, p.getZ(i) / 1.0, 0.5);
            G.zebra.push(g);
        }
    }

    // ---------- jardins ----------
    const spans = landSpans(0.55);
    for (const [x0, x1] of spans) {
        G.lawn.push(rect(x0, x1, ZONES.garden[0], ZONES.garden[1], LAND_Y + 0.02, 4, Math.ceil((x1 - x0) / 6), 6));
        G.path.push(ribbon(x0 + 0.4, x1 - 0.4, gardenPathA, 2.4, LAND_Y + 0.045, 3));
        G.path.push(ribbon(x0 + 0.4, x1 - 0.4, gardenPathB, 2.0, LAND_Y + 0.045, 3));
    }
    const crossPaths = [];
    for (let x = -338; x < 345; x += 31) {
        if (inCanal(x, 9)) continue;
        crossPaths.push(x);
        G.path.push(rect(x - 1.3, x + 1.3, ZONES.garden[0], ZONES.garden[1], LAND_Y + 0.05, 3));
    }
    G.path.push(rect(261, 273, 29.5, 40, LAND_Y + 0.055, 3));

    // ---------- mureta com acessos à areia ----------
    const openings = [];
    for (let x = -332; x < 248; x += 34) {
        if (inCanal(x, 8) || PLATFORMS.some((p) => x > p.x0 - 3 && x < p.x1 + 3)) continue;
        openings.push(x);
    }
    openings.push(252);

    // Canteiros ornamentais com bordadura branca (assinatura dos Jardins da Orla de Santos)
    const flowerBeds = [];
    {
        const bedRnd = seeded(0x4f1b);
        const kiosks = kioskSpots(openings);
        const postos = postoSpots();
        const keepout = (x, z, m) => GARDEN_KEEPOUT.some((k) => (k.r
            ? (x - k.x) ** 2 + (z - k.z) ** 2 < (k.r + m) ** 2
            : x > k.x0 - m && x < k.x1 + m && z > k.z0 - m && z < k.z1 + m));
        const bedStep = (quality?.shrubs ?? 520) > 700 ? 17 : (quality?.shrubs ?? 520) > 400 ? 23 : 36;
        let idx = 0;
        for (let bx = X_WEST + 14; bx < X_EAST - 10; bx += bedStep) {
            const useA = idx % 2 === 0;
            const side = (idx % 4 < 2) ? 1 : -1;
            const cz = (useA ? gardenPathA(bx) : gardenPathB(bx)) + side * (3.6 + bedRnd() * 0.9);
            const rx = 2.6 + bedRnd() * 1.4;
            const rz = 1.25 + bedRnd() * 0.55;
            idx++;
            if (cz - rz < ZONES.garden[0] + 1.2 || cz + rz > ZONES.garden[1] - 1.4) continue;
            if (inCanal(bx, rx + 2.2) || keepout(bx, cz, rx + 1.4)) continue;
            if (crossPaths.some((cx) => Math.abs(bx - cx) < rx + 2.1)) continue;
            if (kiosks.some((kx) => Math.abs(bx - kx) < 9 + rx && cz > KIOSK_Z - 9 - rz)) continue;
            if (postos.some((p) => Math.abs(bx - p.x) < 6 + rx && cz > p.z - 5 - rz)) continue;
            if (Math.abs(cz - gardenPathA(bx)) < rz + 1.55 || Math.abs(cz - gardenPathB(bx)) < rz + 1.35) continue;
            const slope = useA ? (gardenPathA(bx + 1) - gardenPathA(bx - 1)) * 0.5 : (gardenPathB(bx + 1) - gardenPathB(bx - 1)) * 0.5;
            const rot = Math.atan2(slope, 1);
            flowerBedGeometry(bx, cz, rx, rz, rot, G.curb, G.soil);
            flowerBeds.push({ x: bx, z: cz, rx: rx - 0.25, rz: rz - 0.22, rot, variant: 1 + (flowerBeds.length % 3) });
        }
    }

    const wallTop = LAND_Y + 0.62;
    let wx = X_WEST;
    const wallCuts = [
        ...openings.map((x) => [x - 1.8, x + 1.8]),
        ...CANALS.map((c) => [c.x - c.width / 2 - 0.4, c.x + c.width / 2 + 0.4]),
        ...PLATFORMS.map((p) => [p.x0, p.x1])
    ].sort((a, b) => a[0] - b[0]);
    for (const [a, b] of [...wallCuts, [X_EAST, X_EAST]]) {
        if (wx >= 252 && a - wx > 1.1) {
            G.wall.push(box(wx, a, -2, LAND_Y, ZONES.wall - 0.22, ZONES.wall + 0.22, 1.6));
            balustrade(G.wall, G.curb, wx, a);
        } else if (a - wx > 0.3) {
            G.wall.push(box(wx, a, a > 235 ? -2 : SAND_Y0 - 0.9, wallTop, ZONES.wall - 0.22, ZONES.wall + 0.22, 1.6));
            G.curb.push(box(wx, a, wallTop, wallTop + 0.08, ZONES.wall - 0.31, ZONES.wall + 0.31, 1.2));
        }
        wx = Math.max(wx, b);
    }
    // rampas de acesso
    for (const x of openings) {
        const g = new THREE.PlaneGeometry(3.6, 2.0, 1, 1);
        g.rotateX(-Math.PI / 2);
        const p = g.attributes.position;
        for (let i = 0; i < p.count; i++) {
            const z = p.getZ(i);
            p.setY(i, z < 0 ? LAND_Y : SAND_Y0 + 0.03);
        }
        g.translate(x, 0, ZONES.wall + 0.75);
        g.computeVertexNormals();
        G.concreteFlat.push(applyWorldUV(g, 3));
    }

    // ---------- areia ----------
    const sandPatch = (x0, x1, z0) => {
        const z1 = 190;
        const segX = Math.max(1, Math.ceil((x1 - x0) / 2.5));
        const segZ = x1 > 190 ? 68 : 40;
        const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, segX, segZ);
        g.rotateX(-Math.PI / 2);
        g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
        const p = g.attributes.position;
        const uv = g.attributes.uv;
        const col = new Float32Array(p.count * 3);
        for (let i = 0; i < p.count; i++) {
            const x = p.getX(i);
            const z = p.getZ(i);
            const shore = shoreline(x);
            const dune = (fbm2(x * 0.05, z * 0.05, 3, 0, 7) - 0.5) * 0.14
                * Math.min(1, Math.max(0, (z - z0) / 6))
                * Math.max(0, Math.min(1, (shore - 14 - z) / 12));
            p.setY(i, sandY(x, z) + dune);
            uv.setXY(i, x / 5.4, z / 5.4);
            const tone = 0.92 + fbm2(x * 0.028, z * 0.028, 3, 0, 21) * 0.16;
            const trampled = 1 - 0.065 * Math.max(0, 1 - Math.abs(z - 62) / 15);
            // Areia seca mais clara junto à mureta, levemente mais firme rumo ao mar
            const berm = 1 + 0.05 * Math.max(0, 1 - (z - ZONES.sandTop) / 18);
            col[i * 3] = tone * trampled * berm;
            col[i * 3 + 1] = tone * trampled * berm * 0.985;
            col[i * 3 + 2] = tone * trampled * berm * 0.955;
        }
        g.setAttribute('color', new THREE.BufferAttribute(col, 3));
        g.computeVertexNormals();
        G.sand.push(g);
    };
    for (const [x0, x1] of landSpans()) sandPatch(x0, x1, ZONES.wall + 0.2);
    for (const c of CANALS) sandPatch(c.x - c.width / 2, c.x + c.width / 2, canalEnd(c));

    // ---------- canais 1–7 ----------
    const canalWater = [];
    for (const c of CANALS) {
        const hw = c.width / 2;
        const t = 0.42; // espessura da parede da calha
        const zN = ZONES.inland;
        const zS = canalEnd(c);
        const floorY = 0;
        // Na praia a parede da calha acompanha a areia de forma baixa e realista (+0,28 m),
        // sem criar muralhas altas sobre a faixa de areia.
        const topAt = (z) => (z <= ZONES.wall ? LAND_Y : sandY(c.x, z) + 0.28);
        const beachSteps = [];
        for (let zz = ZONES.wall + 8; zz < zS - 3; zz += 9) beachSteps.push(zz);
        const cuts = [zN, ZONES.wall, ...beachSteps, zS];
        for (let i = 0; i < cuts.length - 1; i++) {
            const za = cuts[i];
            const zb = cuts[i + 1];
            const ya = topAt(za + 0.01);
            const yb = topAt(zb);
            for (const s of [-1, 1]) {
                const g = new THREE.BoxGeometry(t, 1, zb - za);
                const p = g.attributes.position;
                for (let k = 0; k < p.count; k++) {
                    const top = p.getY(k) > 0;
                    const zz = p.getZ(k) > 0 ? zb : za;
                    p.setY(k, top ? (zz === zb ? yb : ya) : floorY - 0.4);
                    p.setZ(k, zz);
                    p.setX(k, c.x + s * (hw + t / 2) + p.getX(k));
                }
                g.computeVertexNormals();
                G.canal.push(applyWorldUV(g, 2.4));
            }
        }
        G.canal.push(rect(c.x - hw, c.x + hw, zN, zS, floorY, 2.4));
        canalWater.push(rect(c.x - hw, c.x + hw, zN, ZONES.wall, floorY + 0.9, 4));
        if (zS > ZONES.wall + 0.3) {
            const g = new THREE.PlaneGeometry(c.width, zS - ZONES.wall, 1, 14);
            g.rotateX(-Math.PI / 2);
            g.translate(c.x, 0, (zS + ZONES.wall) / 2);
            const p = g.attributes.position;
            const uv = g.attributes.uv;
            for (let k = 0; k < p.count; k++) {
                const z = p.getZ(k);
                p.setY(k, Math.min(floorY + 0.9, sandY(c.x, z) + 0.04));
                uv.setXY(k, p.getX(k) / 4, z / 4);
            }
            g.computeVertexNormals();
            canalWater.push(g);
        }

        // lajes estruturais das pontes e passarela em arco suave no jardim
        const slab = (z0, z1, thick = 0.55) => G.concreteCast.push(box(c.x - hw - 0.5, c.x + hw + 0.5, LAND_Y - thick, ROAD_Y - 0.02, z0, z1, 3));
        slab(ZONES.cityWalk[0], ZONES.garden[0]);
        slab(ZONES.promenade[0], ZONES.wall + 0.25);
        {
            const [b0, b1] = FOOTBRIDGE_Z;
            const spanW = c.width + 2.4;
            const g = new THREE.BoxGeometry(spanW, 0.28, b1 - b0, 14, 1, 1);
            const p = g.attributes.position;
            for (let k = 0; k < p.count; k++) {
                const u = p.getX(k) / (spanW / 2);
                p.setY(k, p.getY(k) + (1 - u * u) * 0.42);
            }
            g.translate(c.x, LAND_Y - 0.11, (b0 + b1) / 2);
            g.computeVertexNormals();
            G.concreteCast.push(applyWorldUV(g, 2.6));
            // Guarda-corpos curvos da passarela do jardim
            for (const sz of [b0 + 0.12, b1 - 0.12]) {
                const pts = [];
                for (let s = 0; s <= 10; s++) {
                    const u = -1 + (2 * s) / 10;
                    pts.push(new THREE.Vector3(c.x + u * (spanW / 2), LAND_Y + 0.92 + (1 - u * u) * 0.42, sz));
                }
                const curve = new THREE.CatmullRomCurve3(pts);
                G.rail.push(applyWorldUV(new THREE.TubeGeometry(curve, 12, 0.032, 6, false), 1));
                for (let s = 1; s < 10; s += 2) {
                    const u = -1 + (2 * s) / 10;
                    const py = LAND_Y + 0.46 + (1 - u * u) * 0.42;
                    const post = new THREE.CylinderGeometry(0.026, 0.026, 0.92, 6);
                    post.translate(c.x + u * (spanW / 2), py, sz);
                    G.rail.push(applyWorldUV(post, 1));
                }
            }
        }

        // guarda-corpos longitudinais do canal com pilaretes nos encontros das pontes (sem canos soltos!)
        const parapet = (z0, z1) => {
            for (const s of [-1, 1]) {
                const px = c.x + s * (hw + t / 2);
                G.wall.push(box(px - 0.2, px + 0.2, LAND_Y, LAND_Y + 0.52, z0, z1, 1.6));
                G.curb.push(box(px - 0.24, px + 0.24, LAND_Y + 0.52, LAND_Y + 0.58, z0, z1, 1.2));
                // Pilaretes de amarração nas extremidades
                for (const ez of [z0 + 0.2, z1 - 0.2]) {
                    G.wall.push(box(px - 0.25, px + 0.25, LAND_Y, LAND_Y + 1.02, ez - 0.22, ez + 0.22, 1.6));
                    G.curb.push(box(px - 0.29, px + 0.29, LAND_Y + 1.02, LAND_Y + 1.08, ez - 0.26, ez + 0.26, 1.2));
                }
                const spanLen = Math.max(0.2, (z1 - z0) - 0.4);
                const rail = new THREE.CylinderGeometry(0.034, 0.034, spanLen, 8);
                rail.rotateX(Math.PI / 2);
                rail.translate(px, LAND_Y + 0.94, (z0 + z1) / 2);
                G.rail.push(applyWorldUV(rail, 1));
                for (let z = z0 + 1.8; z < z1 - 1.2; z += 2.2) {
                    const post = new THREE.CylinderGeometry(0.028, 0.028, 0.38, 6);
                    post.translate(px, LAND_Y + 0.75, z);
                    G.rail.push(applyWorldUV(post, 1));
                }
            }
        };
        parapet(ZONES.garden[0] - 0.25, FOOTBRIDGE_Z[0]);
        parapet(FOOTBRIDGE_Z[1], ZONES.promenade[0] + 0.25);
        parapet(ZONES.inland, ZONES.cityWalk[0] + 0.25);

        // guarda-corpos transversais das pontes conectados aos pilaretes laterais
        for (const z of [ZONES.cityWalk[0] + 0.25, ZONES.garden[0] - 0.25, ZONES.promenade[0] + 0.25]) {
            const xL = c.x - (hw + t / 2);
            const xR = c.x + (hw + t / 2);
            G.wall.push(box(xL - 0.22, xR + 0.22, LAND_Y, LAND_Y + 0.52, z - 0.2, z + 0.2, 1.6));
            G.curb.push(box(xL - 0.25, xR + 0.25, LAND_Y + 0.52, LAND_Y + 0.58, z - 0.24, z + 0.24, 1.2));
            const rail = new THREE.CylinderGeometry(0.034, 0.034, xR - xL, 8);
            rail.rotateZ(Math.PI / 2);
            rail.translate(c.x, LAND_Y + 0.94, z);
            G.rail.push(applyWorldUV(rail, 1));
            for (const dx of [-hw * 0.5, 0, hw * 0.5]) {
                const post = new THREE.CylinderGeometry(0.028, 0.028, 0.38, 6);
                post.translate(c.x + dx, LAND_Y + 0.75, z);
                G.rail.push(applyWorldUV(post, 1));
            }
        }

        // Comporta de drenagem realista embutida sob o nível do passeio (sem bloquear a vista do mar!)
        const gz = ZONES.wall + 0.12;
        G.wall.push(box(c.x - hw - 0.48, c.x + hw + 0.48, LAND_Y - 0.35, LAND_Y + 0.52, gz - 0.26, gz + 0.26, 1.6));
        G.curb.push(box(c.x - hw - 0.52, c.x + hw + 0.52, LAND_Y + 0.52, LAND_Y + 0.59, gz - 0.3, gz + 0.3, 1.2));
        // Folhas metálicas submersas/rebaixadas sob a viga da ponte + mancais discretos de inox
        G.rail.push(box(c.x - hw + 0.06, c.x - 0.08, floorY + 0.75, LAND_Y - 0.28, gz - 0.06, gz + 0.06, 1));
        G.rail.push(box(c.x + 0.08, c.x + hw - 0.06, floorY + 0.75, LAND_Y - 0.28, gz - 0.06, gz + 0.06, 1));
        for (const sx of [-hw * 0.5, hw * 0.5]) {
            const stem = new THREE.CylinderGeometry(0.035, 0.035, 0.38, 8);
            stem.translate(c.x + sx, LAND_Y + 0.78, gz);
            const wheel = new THREE.TorusGeometry(0.14, 0.022, 6, 14);
            wheel.rotateX(Math.PI / 2);
            wheel.translate(c.x + sx, LAND_Y + 0.96, gz);
            G.rail.push(applyWorldUV(stem, 1), applyWorldUV(wheel, 1));
        }
    }

    // ---------- interior (quadras atrás da orla) ----------
    G.inland.push(rect(X_WEST, X_EAST, -620, ZONES.inland, ROAD_Y - 0.04, 6));
    for (const [x0, x1] of landSpans(10)) {
        G.inland.push(rect(x0, x1, -620, ZONES.cityWalk[0], LAND_Y, 6));
    }
    for (const c of CANALS) {
        for (const s of [-1, 1]) {
            const xa = c.x + s * (c.width / 2 + 0.9);
            const xb = c.x + s * (c.width / 2 + 10);
            G.asphalt.push(rect(Math.min(xa, xb), Math.max(xa, xb), -620, ZONES.cityWalk[0], ROAD_Y, 5));
        }
    }

    for (const s of [-1, 1]) {
        const center = -104 + s * 5;
        G.asphalt.push(rect(center - 3.8, center + 3.8, -620, -25, LAND_Y + 0.024, 5));
        const line = rect(center - 0.07, center + 0.07, -620, -25, LAND_Y + 0.043, 1);
        const { position, uv } = line.attributes;
        for (let i = 0; i < position.count; i++) uv.setXY(i, position.getZ(i) / 6, 0.5);
        G.dash.push(line);
    }
    G.lawn.push(rect(-105.2, -102.8, -620, -30, LAND_Y + 0.04, 5));
    for (let z = -96; z > -580; z -= 64) {
        G.asphalt.push(rect(X_WEST, X_EAST, z - 3.8, z + 3.8, LAND_Y + 0.07, 5));
        for (const c of CANALS) {
            G.concreteCast.push(box(c.x - 5, c.x + 5, LAND_Y - 0.5, LAND_Y, z - 3.8, z + 3.8, 3));
        }
    }

    // ---------- borda leste: muro de cais da Ponta da Praia ----------
    G.wall.push(box(X_EAST - 0.3, X_EAST + 0.5, -4, LAND_Y + 0.62, -620, ZONES.wall + 0.3, 1.6));

    // ---------- materiais e malhas indexadas ----------
    const ensureIndexed = (g) => {
        for (const k of Object.keys(g.attributes)) {
            if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
        }
        if (!g.attributes.normal) g.computeVertexNormals();
        if (!g.index) {
            const count = g.attributes.position.count;
            const arr = count > 65535 ? new Uint32Array(count) : new Uint16Array(count);
            for (let i = 0; i < count; i++) arr[i] = i;
            g.setIndex(new THREE.BufferAttribute(arr, 1));
        }
        return g;
    };

    const add = (list, material, { receive = true, cast = false, order = 0 } = {}) => {
        if (!list.length) return null;
        const norm = list.map(ensureIndexed);
        const mesh = new THREE.Mesh(mergeGeometries(norm), material);
        mesh.receiveShadow = receive;
        mesh.castShadow = cast;
        mesh.renderOrder = order;
        root.add(mesh);
        list.forEach((g) => g.dispose());
        return mesh;
    };

    add(G.asphalt, asphaltMaterial());
    const concreteMat = pbr('concrete', { color: 0xdad6ce });
    add(G.concreteFlat, concreteMat, { cast: false });
    add(G.concreteCast, concreteMat, { cast: true });
    add(G.mosaic, mosaicMaterial());
    add(G.bike, bikeLaneMaterial());
    {
        const lawnMat = surface(pbr('grass', { color: 0xd6eab4, normalScale: 0.72, envMapIntensity: 0.75 }), 'leafy_grass');
        add(G.lawn, lawnMat);
    }
    add(G.sand, sandMaterial(uTime));
    add(G.curb, pbr('concrete', { color: 0xf4f2ec, roughness: 0.78 }), { cast: true });
    add(G.wall, pbr('plaster', { color: 0xf2efe6, normalScale: 0.55 }), { cast: true });
    add(G.path, (() => {
        const m = pbr('concrete', { color: 0xe4dccb, roughness: 0.84 });
        m.polygonOffset = true;
        m.polygonOffsetFactor = -2;
        m.polygonOffsetUnits = -2;
        return m;
    })());
    add(G.soil, (() => {
        const m = pbr('concrete', { color: 0x523e2e, roughness: 0.96, normalScale: 1.1 });
        m.polygonOffset = true;
        m.polygonOffsetFactor = -2;
        m.polygonOffsetUnits = -2;
        return m;
    })());
    add(G.canal, pbr('concrete', { color: 0x9b9d94, roughness: 0.88 }), { cast: true });
    add(G.inland, pbr('concrete', { color: 0x8f8f8c, envMapIntensity: 0.5 }));
    add(G.rail, new THREE.MeshStandardMaterial({ color: 0x6f7780, roughness: 0.34, metalness: 0.82, envMapIntensity: 1.1 }), { cast: true });
    add(G.dash, paintMat(dashTexture(0.5)));
    add(G.yellow, paintMat(dashTexture(0.55, '#f2d24a')));
    add(G.zebra, paintMat(dashTexture(0.5)));

    const canalNormal = textureSet('waterNormal').normalMap.clone();
    canalNormal.needsUpdate = true;
    const canalMat = new THREE.MeshPhysicalMaterial({
        color: 0x26483e, roughness: 0.07, metalness: 0, ior: 1.333,
        normalMap: canalNormal, envMapIntensity: 1.15
    });
    canalMat.normalScale.set(0.22, 0.22);
    add(canalWater, canalMat);

    return {
        root,
        openings,
        crossPaths,
        crossings,
        flowerBeds,
        update(t) {
            uTime.value = t;
            canalNormal.offset.set(t * 0.012, t * 0.035);
        }
    };
}

/** Enrocamento: pedras irregulares instanciadas (borda da Ponta da Praia e base da ilha). */
export function createRocks(list) {
    const rnd = seeded(91);
    const g = new THREE.IcosahedronGeometry(1, 1);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
        const k = 0.78 + rnd() * 0.44;
        p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.8, p.getZ(i) * k);
    }
    g.computeVertexNormals();
    applyWorldUV(g, 1.2);
    const mesh = new THREE.InstancedMesh(g, pbr('rock', { color: 0xb8b2a8 }), list.length);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    list.forEach((r, i) => {
        e.set(rnd() * 3, rnd() * 6, rnd() * 3);
        q.setFromEuler(e);
        m.compose(new THREE.Vector3(r.x, r.y, r.z), q, new THREE.Vector3(r.s, r.s * (0.7 + rnd() * 0.5), r.s));
        mesh.setMatrixAt(i, m);
    });
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
}
