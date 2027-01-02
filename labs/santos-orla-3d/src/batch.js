/**
 * Lote estático da orla: tudo que é opaco, imóvel e pintado por vértice (mobiliário,
 * marcos, placas, lâmpadas) vira poucas malhas fatiadas em x. O three descarta cada fatia
 * pelo frustum, tanto da câmera quanto do sol.
 *
 * Um material só. Cada vértice carrega `aSurf` = (rugosidade, metal, brilho noturno / 14,
 * banho de luz), então vidro, aço, madeira e lâmpada acesa convivem na mesma chamada. A UV
 * aponta para o atlas de placas; peça sem placa usa o texel branco.
 *   emissão = cor · noite · (aSurf.z · 14  +  aSurf.w · refletor de piso)
 *
 * Superfície fosca sem placa ganha a foto do concreto (triplanar pela face dominante). Madeira
 * (`timber`) marca a UV com x ≥ 2 e nela guarda os metros ao longo e através do veio.
 *
 * As peças chegam no corte canônico. `add` leva cada uma, inteira, para o corte real:
 * desloca em z pelo `warpZ` do centro e inclina pelo desvio da faixa naquele ponto, então
 * um gradil comprido acompanha a mureta sem degrau entre um lance e o seguinte. Peça que
 * cai em faixa quase sumida (jardim ou areia que não existem naquele trecho) é descartada.
 */
import * as THREE from 'three';
import { night } from './lights.js';
import { wallTexture } from './fachada.js';
import { LAND_Y, onIsland, warpZ, warpSlope, bandScale, bandGone } from './config.js';
import { OBJECT_WEAR, wearTexture } from './desgaste.js';

const GLOW = 14;
const ATLAS_W = 2048;
const ATLAS_H = 3072;
// O lote é montado e descartado por setor (sectors.js chama build() a cada trecho), então o
// setor é a fatia: as peças se dividem só por `small` e `cast`, no máximo 4 malhas. Um grupo
// de miúdos com menos de FOLD triângulos entra no grupo grande de mesma sombra: um draw call
// a mais custa mais do que desenhar umas centenas de triângulos sem o corte por distância.
const FOLD = 1500;
/** Grau de noite em que a praia é recolhida: some o que é de dia e quem estava na areia. */
export const DUSK = 0.6;

const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _n = new THREE.Matrix3();
const _c = new THREE.Color();
const _v = new THREE.Vector3();
const _w = new THREE.Matrix4();

/**
 * Refletor de piso em fachada de monumento: forte no pé, some com a altura e só pega
 * superfície vertical. Compartilhado pelo lote e pela alvenaria dos marcos.
 */
export const WASH_GLSL = `vec3 orlaWash(float y, float up) {
    return vec3(1.0, 0.78, 0.5) * (0.12 + 1.15 * exp(-max(0.0, y) * 0.085)) * (1.0 - 0.75 * abs(up));
}`;

/** Superfície de uma peça: rugosidade, metal, brilho à noite (0 a 14) e banho de luz (0 a 1). */
export function surf(geometry, rough, metal = 0, glow = 0, wash = 0) {
    const n = geometry.attributes.position.count;
    const a = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) {
        a[i * 4] = rough * 255;
        a[i * 4 + 1] = metal * 255;
        a[i * 4 + 2] = Math.min(255, (glow / GLOW) * 255);
        a[i * 4 + 3] = wash * 255;
    }
    geometry.setAttribute('aSurf', new THREE.BufferAttribute(a, 4, true));
    return geometry;
}

/**
 * Desvio de cada exemplar, sorteado pelo endereço (peças irmãs no mesmo ponto recebem o mesmo).
 * A forma sai de um campo suave no espaço da peça, que cresce com a altura até 1 m e não abre costura:
 *   Δx = k·h·sen(4,7z + 2,3y + a)   Δz = k·h·sen(4,1x + 1,9y + b)   Δy = 0,6k·h·sen(5,3x + 3,7z + c)
 * `lean` reclina o que está acima do assento; `shut` fecha o guarda-sol em volta da haste.
 * A cor desbota: mistura com o cinza claro da própria luz e ganho de ±8%.
 */
const spot = (x, z, k) => {
    const v = Math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453;
    return v - Math.floor(v);
};
function unlike(it, k) {
    const h = (i) => spot(Math.round(it.x * 50) / 50, Math.round(it.z * 50) / 50, i);
    const fade = it.fade ?? 0.16 * h(4) ** 2, gain = 0.92 + 0.16 * h(5);
    return { k, a: h(1) * 6.28, b: h(2) * 6.28, c: h(3) * 6.28, lean: it.lean || 0, shut: it.shut, fade, gain, warm: (h(6) - 0.5) * 0.05 };
}

/** Partes solidárias durante o uso. O lote só precisa das juntas quando há impacto. */
export function joint(key, ...parts) {
    for (const g of parts) g.userData.joint = key;
    return parts;
}

/** Aplica matriz e tinta de cada item e concatena tudo numa geometria só. */
const run = (steps) => { for (;;) { const r = steps.next(); if (r.done) return r.value; } };
const bake = (items) => run(baking(items));
// Lotes pequenos são longos na direção da avenida. Ordenar uma vez por
// trechos de 24 m permite reduzir o intervalo enviado à GPU sem dividir a
// malha. As partes removíveis compartilham origem e ficam consecutivas.
const strip = it => Math.floor((it.matrix?.elements[12] || 0) / 24);
function* baking(items, bands = null, beach = false) {
    if (bands) items.sort((a, b) => strip(a) - strip(b));
    let verts = 0;
    let indices = 0;
    for (const { g } of items) {
        verts += g.attributes.position.count;
        indices += g.index.count;
    }
    const pos = new Float32Array(verts * 3);
    const nor = new Float32Array(verts * 3);
    const col = new Float32Array(verts * 3);
    const uv = new Float32Array(verts * 2);
    const sf = new Uint8Array(verts * 4);
    const idx = verts > 65535 ? new Uint32Array(indices) : new Uint16Array(indices);
    const index = new THREE.BufferAttribute(idx, 1);
    const removable = [], fragile = [];
    let v = 0;
    let k = 0;
    let work = 0;
    for (const item of items) {
        const { g, matrix, tint, range, own } = item;
        if (v - work > 14000) {
            work = v;
            yield;
        }
        const a = g.attributes;
        const n = a.position.count;
        const P = a.position.array;
        const N = a.normal.array;
        const C = a.color.array;
        if (matrix) {
            const e = matrix.elements;
            const ne = _n.getNormalMatrix(matrix).elements;
            for (let i = 0; i < n; i++) {
                const j = i * 3;
                const o = (v + i) * 3;
                let x = P[j], y = P[j + 1], z = P[j + 2];
                if (own) {
                    if (own.lean && y > 0.27) z -= own.lean * (y - 0.27);
                    const r = Math.hypot(x, z);
                    if (own.shut && y > 1.6 && r > 0.05) {
                        y = 2.3 - r * 0.98;
                        const s = (0.045 + r * 0.05) / r;
                        x *= s;
                        z *= s;
                    }
                    const f = own.k * Math.min(1, Math.max(0, y)), x0 = x, z0 = z;
                    x += f * Math.sin(4.7 * z0 + 2.3 * y + own.a);
                    z += f * Math.sin(4.1 * x0 + 1.9 * y + own.b);
                    y += 0.6 * f * Math.sin(5.3 * x0 + 3.7 * z0 + own.c);
                }
                pos[o] = e[0] * x + e[4] * y + e[8] * z + e[12];
                pos[o + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
                pos[o + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
                const nx = N[j], ny = N[j + 1], nz = N[j + 2];
                const wx = ne[0] * nx + ne[3] * ny + ne[6] * nz;
                const wy = ne[1] * nx + ne[4] * ny + ne[7] * nz;
                const wz = ne[2] * nx + ne[5] * ny + ne[8] * nz;
                const il = 1 / Math.max(1e-6, Math.hypot(wx, wy, wz));
                nor[o] = wx * il;
                nor[o + 1] = wy * il;
                nor[o + 2] = wz * il;
            }
        } else {
            pos.set(P, v * 3);
            nor.set(N, v * 3);
        }
        if (tint) {
            for (let i = 0; i < n; i++) {
                const o = (v + i) * 3;
                for (let c = 0; c < 3; c++) col[o + c] = C[i * 3 + c] * tint[c];
            }
        } else col.set(C, v * 3);
        if (own) {
            for (let i = v * 3; i < (v + n) * 3; i += 3) {
                const l = (col[i] + col[i + 1] + col[i + 2]) / 3 * (1 - own.fade) + 0.55 * own.fade;
                for (let c = 0; c < 3; c++) col[i + c] = Math.min(1, (col[i + c] * (1 - own.fade) + l * own.fade) * (own.gain + (1 - c) * own.warm));
            }
        }
        if (a.aSurf) sf.set(a.aSurf.array, v * 4);
        else {
            for (let i = v * 4; i < (v + n) * 4; i += 4) {
                sf[i] = 166;
                sf[i + 1] = 13;
            }
        }
        if (a.uv) uv.set(a.uv.array, v * 2);
        else {
            for (let i = v; i < v + n; i++) {
                uv[i * 2] = 8 / ATLAS_W;
                uv[i * 2 + 1] = 1 - 8 / ATLAS_H;
            }
        }
        const I = g.index.array;
        if (g.userData.fragile) fragile.push({ kind: g.userData.fragile, start: k, end: k + I.length });
        if (bands) {
            const id = strip(item);
            let band = bands.at(-1);
            if (band?.id !== id) {
                band = { id, start: k, min: Infinity, max: -Infinity };
                if (beach) band.box = new THREE.Box3();
                bands.push(band);
            }
            band.end = k + I.length;
            // Use os vértices já transformados. Edifícios, peças deslocadas
            // da origem e trechos na curva conservam a extensão inteira.
            for (let i = v * 3; i < (v + n) * 3; i += 3) {
                band.min = Math.min(band.min, pos[i]);
                band.max = Math.max(band.max, pos[i]);
                if (beach) band.box.expandByPoint(_v.fromArray(pos, i));
            }
        }
        // Cada banco ocupa um intervalo contínuo no próprio lote estático. Na quebra
        // basta invalidar aqueles índices, sem reconstruir o restante do setor.
        if (range) {
            if (!range.index) {
                range.index = index;
                range.start = k;
                range.vertex = v;
                removable.push(range);
            }
            range.end = k + I.length;
            range.count = v + n - range.vertex;
            const part = g.userData.joint;
            if (part) {
                const joints = range.joints ??= [];
                const last = joints.at(-1), start = v - range.vertex;
                if (last?.part === part && last.end === start) last.end += n;
                else joints.push({ part, start, end: start + n });
            }
        }
        for (let i = 0; i < I.length; i++) idx[k++] = I[i] + v;
        v += n;
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    out.setAttribute('aSurf', new THREE.BufferAttribute(sf, 4, true));
    out.setIndex(index);
    if (fragile.length) out.userData.fragile = fragile;
    if (removable.length) out.userData.removable = removable;
    for (const range of removable) range.geometry = out;
    out.computeBoundingSphere();
    return out;
}

// Na areia, cadeiras e guarda-sóis pertencem a uma malha por categoria
// e setor. Cada passe só precisa da faixa entre a primeira e a última
// caixa no seu volume de visão. A câmera da luz vê uma faixa diferente.
// Restaurar o intervalo original preserva o teste de tiros entre quadros.
const clipped = new THREE.Frustum();
function beachPass(mesh, bands) {
    const g = mesh.geometry;
    let start, count;
    function trim(camera) {
        start = g.drawRange.start;
        count = g.drawRange.count;
        _w.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(mesh.matrixWorld);
        clipped.setFromProjectionMatrix(_w, camera.coordinateSystem, camera.reversedDepth);
        let lo = Infinity, hi = 0;
        for (const b of bands) {
            if (b.start >= start + count || b.end <= start || !clipped.intersectsBox(b.box)) continue;
            lo = Math.min(lo, b.start);
            hi = Math.max(hi, b.end);
        }
        g.setDrawRange(hi ? lo : 0, hi ? hi - lo : 0);
    }
    mesh.onBeforeRender = (renderer, scene, camera) => trim(camera);
    mesh.onBeforeShadow = (renderer, scene, camera, shadowCamera) => trim(shadowCamera);
    mesh.onAfterRender = mesh.onAfterShadow = () => g.setDrawRange(start, count);
}

const GRAIN = /* glsl */ `
    grainK = 0.0;
    if (vMapUv.x > 1.5) {
        // madeira ao tempo: veio, rachaduras finas e topo mais cinza
        vec2 g = vec2(vMapUv.x - 2.0, vMapUv.y);
        grain = texture(uWall, vec3(g / vec2(1.3, 0.42), 4.0)).rgb;
        diffuseColor.rgb *= 0.42 + 1.16 * grain.r;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.36))), 0.22 * texture(uWall, vec3(g / 2.2, 3.0)).r);
        grainK = 0.8;
    } else {
        diffuseColor *= texture2D(map, vMapUv);
        if (vMapUv.x < ${(16 / ATLAS_W).toFixed(6)} && vSurf.x > 0.5 && vSurf.y < 0.3 && vSurf.z < 0.01) {
            vec3 a = abs(vNw);
            vec2 g = a.y > a.x && a.y > a.z ? vPw.xz : a.x > a.z ? vPw.zy : vPw.xy;
            // lona e plástico (rugosidade ≥ 0,9) só recebem a variação larga
            float k = vSurf.x > 0.9 ? 0.3 : 0.75;
            grain = texture(uWall, vec3(g / 1.7, vSurf.x > 0.68 ? 1.0 : 0.0)).rgb;
            float wide = texture(uWall, vec3(g.yx / 6.3, 3.0)).r;
            diffuseColor.rgb *= 1.0 + ((grain.r - 0.5) * 0.7 + (wide - 0.5) * 0.7) * k;
            // sujeira junto ao piso nas faces em pé
            diffuseColor.rgb *= 1.0 - 0.22 * k * exp(-max(0.0, vWash.x) * 7.0) * (1.0 - a.y);
            grainK = 0.5 * k;
        }
    }`;

function staticMaterial(map) {
    const material = new THREE.MeshStandardMaterial({ map, vertexColors: true, envMapIntensity: 0.95 });
    material.name = 'orlaStatic';
    material.onBeforeCompile = (sh) => {
        sh.uniforms.uNight = night;
        sh.uniforms.uWall = { value: wallTexture() };
        sh.uniforms.uWear = { value: wearTexture() };
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nattribute vec4 aSurf;\nvarying vec4 vSurf;\nvarying vec2 vWash;\nvarying vec3 vPw;\nvarying vec3 vNw;')
            .replace('#include <begin_vertex>', `#include <begin_vertex>
                vSurf = aSurf;
                vPw = (modelMatrix * vec4(position, 1.0)).xyz;
                vNw = normal;
                vWash = vec2(vPw.y - ${LAND_Y.toFixed(2)}, normal.y);`);
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', `#include <common>\nuniform float uNight;\nvarying vec4 vSurf;\nvarying vec2 vWash;\nvarying vec3 vPw;\nvarying vec3 vNw;\nuniform highp sampler2DArray uWall;\nuniform sampler2D uWear;\nvec3 grain;\nfloat grainK, grainRust = 0.0;\n#define SOLID_UV ${(16 / ATLAS_W).toFixed(6)}\n${WASH_GLSL}`)
            .replace('#include <map_fragment>', GRAIN + OBJECT_WEAR + `
                // Reflexão da faixa clara do horizonte nas vitrines. A face
                // vista de lado devolve mais luz que a face vista de frente.
                if (vSurf.x < .06 && abs(vSurf.y - .235) < .003) {
                    vec3 sight = normalize(vPw - cameraPosition);
                    vec3 bounced = reflect(sight, normalize(vNw));
                    float grazing = pow(1.0 - abs(dot(sight,normalize(vNw))), 4.);
                    float band = exp(-abs(bounced.y - .08) * 9.);
                    vec3 haze = mix(vec3(.035,.054,.06), vec3(.23,.39,.49),smoothstep(-.22,.23,bounced.y));
                    diffuseColor.rgb = diffuseColor.rgb * vec3(.69,.8,.86)
                        + (haze + band * vec3(.25,.21,.17)) * (.29 + .35*grazing) * (1.0 - .85*uNight);
                }`)
            .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
                if (grainK > 0.0) {
                    vec3 gdx = dFdx(vViewPosition), gdy = dFdy(vViewPosition);
                    vec2 slope = (grain.gb - 0.5) * grainK;
                    normal = normalize(normal + normalize(gdx) * slope.x + normalize(gdy) * slope.y);
                }`)
            .replace('#include <roughnessmap_fragment>', `float roughnessFactor = max(0.04, mix(vSurf.x, 0.92, grainRust));
                // pintura, reboco e plástico ao sol perdem o verniz, de forma irregular
                if (grainK > 0.0) roughnessFactor = max(roughnessFactor, 0.8 + 0.18 * grain.r);`)
            .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.y * (1.0 - grainRust);')
            .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance += diffuseColor.rgb * uNight
                * (vSurf.z * ${GLOW.toFixed(1)} + vSurf.w * orlaWash(vWash.x, vWash.y));`);
    };
    material.customProgramCacheKey = () => 'orlaStatic';
    return material;
}

export const steel = (g, rough = 0.36) => surf(g, rough, 0.82);
export function fragile(g, kind) {
    g.userData.fragile = kind;
    return g;
}
export const glass = (g) => surf(g, 0.05, 0.12);
export const lit = (g, glow, rough = 0.4) => surf(g, rough, 0, glow);
/** Madeira aparente: guarda na UV os metros ao longo do lado maior da peça (veio) e através dele. */
export function timber(g, rough = 0.82) {
    g.computeBoundingBox();
    const { min, max } = g.boundingBox;
    const size = [max.x - min.x, max.y - min.y, max.z - min.z];
    const long = size.indexOf(Math.max(...size));
    const [a, b] = [0, 1, 2].filter((k) => k !== long);
    const p = g.attributes.position.array;
    const n = p.length / 3;
    const uv = new Float32Array(n * 2);
    // cada peça começa num ponto diferente da foto
    const seed = Math.abs(Math.sin(min.x * 12.9 + min.y * 78.2 + min.z * 37.7) * 43758.5) % 1;
    for (let i = 0; i < n; i++) {
        uv[i * 2] = 2 + seed * 1.3 + p[i * 3 + long] - [min.x, min.y, min.z][long];
        uv[i * 2 + 1] = seed * 3.7 + p[i * 3 + a] + p[i * 3 + b];
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return surf(g, rough);
}
export const cloth = (g) => surf(g, 0.92);

export class StaticBatch {
    constructor() {
        this.slices = new Map();
        this.canvas = document.createElement('canvas');
        this.canvas.width = ATLAS_W;
        this.canvas.height = ATLAS_H;
        this.g = this.canvas.getContext('2d');
        this.g.fillStyle = '#ffffff';
        this.g.fillRect(0, 0, 16, 16);
        // contorno do que já está pintado no atlas: trechos { x, y, w } da esquerda para a direita
        this.skyline = [{ x: 0, y: 18, w: 18 }, { x: 18, y: 2, w: ATLAS_W - 18 }];
        this.signs = new Map();
        // Placas pedidas pelo trecho em montagem e retângulos devolvidos por trechos desmontados.
        // As placas do kit (props.js) ficam em peças guardadas e nunca são devolvidas.
        this.using = new Set();
        this.vacant = [];
        this.keep = false;
        this.halos = [];
        this.map = new THREE.CanvasTexture(this.canvas);
        this.map.colorSpace = THREE.SRGBColorSpace;
        this.map.anisotropy = 4;
        this.material = staticMaterial(this.map);
    }

    /**
     * @param {THREE.BufferGeometry|THREE.BufferGeometry[]} geometry peças indexadas com cor
     * @param {Array|THREE.Matrix4} [list] instâncias { x, y, z, rx, ry, rz, s, sx, sy, sz, color }
     * @param {boolean} [small] some além de ~105 m (cadeira, lixeira, canga)
     * @param {boolean} [day] recolhida à noite (guarda-sol, cadeira, canga, carrinho)
     * @param {boolean} [real] peça já no corte real (não deforma nem descarta)
     * @param {number} [unique] quanto a forma de cada exemplar foge do modelo, em metros (0: só a cor)
     * @param {boolean} [ghost] não entra no mapa de ocupação: a altura dela está em `groundY`
     */
    add(geometry, list, { small = false, cast = true, real = false, day = false, ghost = false, removable = false, unique = null } = {}) {
        const parts = Array.isArray(geometry) ? geometry : [geometry];
        const places = !list ? [null] : Array.isArray(list) ? list : [list];
        for (const it of places) {
            const range = removable ? (it.range = {}) : null;
            const own = unique !== null && it && !it.isMatrix4 ? unlike(it, unique) : null;
            let x;
            let matrix = null;
            let tint = null;
            if (it?.isMatrix4) matrix = it.clone();
            else if (it) {
                const s = it.s ?? 1;
                matrix = new THREE.Matrix4().compose(_p.set(it.x, it.y, it.z),
                    _q.setFromEuler(_e.set(it.rx || 0, it.ry || 0, it.rz || 0)), _s.set(it.sx ?? s, it.sy ?? s, it.sz ?? s));
                if (it.color !== undefined) tint = _c.set(it.color).toArray();
            }
            for (const g of parts) {
                if (!g.boundingSphere) g.computeBoundingSphere();
                x = _v.copy(g.boundingSphere.center);
                if (matrix) x.applyMatrix4(matrix);
                let placed = matrix;
                if (!real) {
                    if (bandGone(x.x, x.z)) continue;
                    // z' = z + (warp(cx, cz) − cz) + desvio · (x − cx)
                    const slope = warpSlope(x.x, x.z);
                    _w.identity();
                    _w.elements[2] = slope;
                    _w.elements[14] = warpZ(x.x, x.z) - x.z - slope * x.x;
                    placed = matrix ? _w.clone().multiply(matrix) : _w.clone();
                }
                const id = `${small ? 1 : 0}:${cast ? 1 : 0}:${day ? 1 : 0}${ghost ? ':g' : ''}`;
                let slice = this.slices.get(id);
                if (!slice) this.slices.set(id, slice = { items: [], small, cast, day, ghost, tris: 0 });
                slice.items.push({ g, matrix: placed, tint, range, own });
                slice.tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
            }
        }
    }

    /** Reserva w × h no ponto mais alto do contorno em que couber (folga de 2 px), ou null. */
    claim(w, h) {
        const line = this.skyline;
        const W = w + 2;
        let best = null;
        for (let i = 0; i < line.length; i++) {
            if (line[i].x + W > ATLAS_W) break;
            let y = 0;
            for (let j = i, left = W; left > 0; j++) {
                y = Math.max(y, line[j].y);
                left -= line[j].w;
            }
            if (y + h + 2 <= ATLAS_H && (!best || y < best.y || (y === best.y && line[i].w < best.w))) best = { x: line[i].x, y, w: line[i].w };
        }
        if (!best) return null;
        const end = best.x + W;
        const rest = [];
        for (const s of line) {
            if (s.x + s.w <= best.x || s.x >= end) rest.push(s);
            else if (s.x + s.w > end) rest.push({ x: end, y: s.y, w: s.x + s.w - end });
        }
        rest.push({ x: best.x, y: best.y + h + 2, w: W });
        this.skyline = rest.sort((a, b) => a.x - b.x);
        return { x: best.x, y: best.y, w, h };
    }

    /** Retângulo já devolvido em que w × h cabe com a menor sobra; o resto volta para a lista. */
    recycle(w, h) {
        let best = -1, waste = Infinity;
        this.vacant.forEach((r, i) => {
            const left = r.w * r.h - w * h;
            if (r.w >= w && r.h >= h && left < waste) { waste = left; best = i; }
        });
        if (best < 0) return null;
        const [r] = this.vacant.splice(best, 1);
        if (r.w - w > 24) this.vacant.push({ x: r.x + w + 2, y: r.y, w: r.w - w - 2, h });
        if (r.h - h > 18) this.vacant.push({ x: r.x, y: r.y + h + 2, w: r.w, h: r.h - h - 2 });
        return { x: r.x, y: r.y, w, h };
    }

    /** Com o atlas cheio, as placas que nenhum trecho montado usa dão lugar às novas. */
    evict() {
        for (const [name, { refs, pinned, x, y, w, h }] of this.signs) {
            if (refs > 0 || pinned) continue;
            this.signs.delete(name);
            this.vacant.push({ x, y, w, h });
        }
    }

    /** Roda `make` com as placas marcadas como permanentes. */
    pin(make) {
        const before = this.keep;
        this.keep = true;
        const result = make();
        this.keep = before;
        return result;
    }

    /** Desenha uma placa no atlas e devolve o plano texturizado, pronto para `add`. */
    sign(w, h, width, height, draw, { glow = 0, rough = 0.5, key = null } = {}) {
        // `key` identifica o desenho: a mesma placa pedida por outro setor reaproveita o
        // retângulo já pintado no atlas.
        let spot = key && this.signs.get(key);
        if (!spot) {
            // sem vaga no tamanho pedido, a placa entra menor em vez de derrubar o setor
            for (const k of [1, 0.5, 0.25]) {
                const W = Math.ceil(w * k), H = Math.ceil(h * k);
                spot = this.claim(W, H) || this.recycle(W, H);
                if (!spot) {
                    this.evict();
                    spot = this.recycle(W, H);
                }
                if (spot) break;
            }
            // Depois de muitas trocas de setor, ainda pode haver espaço em faixas
            // um pouco menores que 1/4 da placa. Aproveite a maior escala possível
            // sem tocar nos retângulos em uso nem aumentar a textura.
            if (!spot) {
                let scale = 0;
                for (const r of this.vacant) scale = Math.max(scale, Math.min(r.w / w, r.h / h));
                const W = Math.floor(w * scale), H = Math.floor(h * scale);
                if (W > 2 && H > 2) spot = this.recycle(W, H);
            }
            if (!spot) {
                console.warn('Orla: atlas de placas cheio', key);
                spot = { x: 2, y: 2, w: 12, h: 12, painted: true };
            }
        }
        if (!spot.painted) {
            spot.painted = true;
            this.g.save();
            this.g.beginPath();
            this.g.rect(spot.x, spot.y, spot.w, spot.h);
            this.g.clip();
            this.g.clearRect(spot.x, spot.y, spot.w, spot.h);
            this.g.translate(spot.x, spot.y);
            this.g.scale(spot.w / w, spot.h / h);
            this.g.textAlign = 'center';
            this.g.textBaseline = 'middle';
            draw(this.g, w, h);
            this.g.restore();
            this.dirty = true;
            if (key) this.signs.set(key, spot);
        }
        spot.refs ??= 0;
        if (this.keep || !key) spot.pinned = true;
        else if (!this.using.has(spot)) {
            this.using.add(spot);
            spot.refs++;
        }
        const { x, y } = spot;
        const p = new THREE.PlaneGeometry(width, height);
        const uv = p.attributes.uv;
        for (let i = 0; i < uv.count; i++) {
            uv.setXY(i, (x + 1 + uv.getX(i) * (spot.w - 2)) / ATLAS_W, 1 - (y + 1 + (1 - uv.getY(i)) * (spot.h - 2)) / ATLAS_H);
        }
        p.setAttribute('color', new THREE.BufferAttribute(new Float32Array(p.attributes.position.count * 3).fill(1), 3));
        return surf(p, rough, 0, glow);
    }

    /** Funde peças soltas numa malha com o mesmo material (bonde, balsa). */
    solid(parts) {
        const items = parts.map((g) => ({ g, matrix: null, tint: null }));
        const mesh = new THREE.Mesh(bake(items), this.material);
        mesh.castShadow = mesh.receiveShadow = true;
        return mesh;
    }

    build() { return run(this.steps()); }

    /** `build` em fatias, para a montagem de setor não segurar o quadro. */
    *steps() {
        const root = new THREE.Group();
        root.name = 'static';
        // o atlas só sobe de novo para a GPU quando um setor desenhou placa nova
        if (this.dirty !== false) this.map.needsUpdate = true;
        this.dirty = false;
        const used = this.using;
        this.using = new Set();
        const meshes = [];
        for (const kind of ['1:0', '0:0', '1:1', '0:1']) {
            const big = this.slices.get(`0:${kind}`);
            const tiny = this.slices.get(`1:${kind}`);
            if (!big || !tiny) continue;
            if (tiny.tris >= FOLD) continue;
            for (const it of tiny.items) big.items.push(it);
            this.slices.delete(`1:${kind}`);
        }
        for (const slice of this.slices.values()) {
            const bands = (slice.small || slice.day) && slice.tris >= FOLD ? [] : null;
            const mesh = new THREE.Mesh(yield* baking(slice.items, bands, slice.day), this.material);
            if (bands?.length > 1 && slice.small) mesh.userData.bands = bands;
            if (bands?.length > 1 && slice.day) beachPass(mesh, bands);
            mesh.castShadow = slice.cast;
            mesh.receiveShadow = true;
            mesh.matrixAutoUpdate = false;
            mesh.userData.small = slice.small;
            mesh.userData.cast = slice.cast;
            mesh.userData.day = slice.day;
            if (slice.ghost) mesh.userData.ghost = true;
            mesh.geometry.computeBoundingBox();
            root.add(mesh);
            meshes.push(mesh);
            yield;
        }
        this.slices.clear();
        let dark = false;
        return {
            root,
            /** O trecho foi desmontado: as placas dele podem dar lugar a outras. */
            release() {
                for (const spot of used) spot.refs--;
                used.clear();
            },
            setNight(k) {
                night.value = k;
                dark = k > DUSK;
                for (const m of meshes) if (m.userData.day) m.visible = !dark;
            },
            /**
             * A fatia é o setor inteiro, então o teste é pela distância ao longo da orla até a
             * caixa dela (a esfera de um setor de 176 m alcançaria os vizinhos):
             *   miúdos   visíveis até `reach` da câmera
             *   sombra   só de quem chega ao quadrado da sombra (`shadow`, meio-lado em m);
             *            o mobiliário tem até ~15 m, daí a folga de 30 m para o sol baixo
             */
            update(t, dt, { camera, focus, shadow = 90 }) {
                const reach = 105 + 3 * Math.max(0, camera.position.y - 5);
                // da Ilha das Palmas, 2 km mar adentro, o mobiliário da orla não chega a um pixel
                const away = onIsland(camera.position.z);
                for (const m of meshes) {
                    m.visible = !away && !(dark && m.userData.day);
                    if (away) continue;
                    const { min, max } = m.geometry.boundingBox;
                    if (m.userData.small) m.visible = !(dark && m.userData.day) && Math.max(min.x - camera.position.x, camera.position.x - max.x) < reach;
                    if (m.userData.cast) m.castShadow = Math.max(min.x - focus.x, focus.x - max.x) < shadow + 30;
                    const bands = m.userData.bands;
                    if (!m.visible || !bands) continue;
                    let left = camera.position.x - reach, right = camera.position.x + reach;
                    if (m.castShadow && shadow > 0) {
                        left = Math.min(left, focus.x - shadow - 30);
                        right = Math.max(right, focus.x + shadow + 30);
                    }
                    let start = Infinity, end = 0;
                    for (const b of bands) {
                        if (b.max < left || b.min > right) continue;
                        start = Math.min(start, b.start);
                        end = Math.max(end, b.end);
                    }
                    if (end) m.geometry.setDrawRange(start, end - start);
                    else m.visible = false;
                }
            }
        };
    }
}
