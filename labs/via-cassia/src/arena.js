/**
 * Via Cássia · Anfiteatro Flávio, o Coliseu.
 *
 * PLANTA — tudo nasce de uma elipse. O ponto a s metros da arena, no ângulo θ, é
 *   x = (24 + s)·sen θ     z = (41,5 + s)·cos θ
 *   arena 83 × 48 m · muro externo 188 × 153 m (s = 52,5) · altura 48,5 m
 * ARQUIBANCADA — um único perfil (s, y) varrido em θ: pódio, primum, secundum, summum e pórtico.
 * TOLDO — a sombra do velário é analítica: o raio que sai de P na direção do sol cruza a altura
 *   do anel em Q = P + L·(h / L.y); há sol se Q cai dentro da abertura elíptica.
 * PÚBLICO — gente instanciada em 24 cunhas com dois níveis de detalhe. Cada pessoa tem um limiar
 *   sorteado: levanta quando o clamor do seu quadrante passa dele.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { applyWorldUV, clamp, damp, GLSL_NOISE, lerp, noise2, seeded, smoothstep, TAU } from '../../shared/gfx/core.js';
import { pbrMaterial } from '../../shared/gfx/assets.js';

/** Centro da arena no mundo: longe da estrada, que fica escondida durante este ato. */
export const CENTRO_Z = -2000;
export const AX = 24;
export const AZ = 41.5;
export const FORA = 52.5;
const VAO = 2.2;
const ABERTURA = 14;
const ALTO_TOLDO = 44;
const FIM_TUNEL = AZ + FORA + 0.6;
/** Distância ao centro em que Aulo deixa Roma. */
export const SAIDA = 91;

export const ponto = (s, t, y = 0) => new THREE.Vector3((AX + s) * Math.sin(t), y, (AZ + s) * Math.cos(t));
export const normalDe = (s, t) => new THREE.Vector3(Math.sin(t) / (AX + s), 0, Math.cos(t) / (AZ + s)).normalize();
export const arco = (s, t) => Math.hypot((AX + s) * Math.cos(t), (AZ + s) * Math.sin(t));

const limpa = g => {
    const q = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k);
    return q;
};
export const junta = (lista, escala = 2.4) => {
    const g = mergeGeometries(lista.map(limpa));
    applyWorldUV(g, escala);
    return g;
};
export const caixa = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

/* ---------------------------------------------------------------- perfil */

/** Percorre o corte da arquibancada e guarda os degraus em que há gente. */
function corte() {
    const P = [[0, 0]];
    const filas = [];
    let s = 0;
    let y = 0;
    const vai = (ds, dy) => { s += ds; y += dy; P.push([s, y]); };
    const degraus = (n, h, d, classe) => {
        for (let i = 0; i < n; i++) {
            vai(0, h);
            filas.push({ s: s + d * 0.55, y, d, h, classe });
            vai(d, 0);
        }
    };
    vai(0, 4.2); vai(0.32, 0); vai(0, -0.6); vai(0.9, 0);
    degraus(3, 0.36, 1.2, 0);
    vai(0, 1.25); vai(1.1, 0);
    degraus(14, 0.42, 0.78, 1);
    vai(1, 0); vai(0, 1.9); vai(1, 0);
    degraus(20, 0.46, 0.78, 2);
    vai(1, 0); vai(0, 5); vai(1, 0);
    degraus(10, 0.62, 0.80, 3);
    const portico = { s, y };
    vai(4.4, 0); vai(0, 9.4);
    return { P, filas, portico };
}

export function angulos(n, bordas = []) {
    const lista = Array.from({ length: n }, (_, i) => i / n * TAU);
    for (const b of bordas) {
        const alvo = ((b % TAU) + TAU) % TAU;
        let k = 0;
        for (let i = 1; i < n; i++) if (Math.abs(lista[i] - alvo) < Math.abs(lista[k] - alvo)) k = i;
        lista[k] = alvo;
    }
    lista.sort((a, b) => a - b);
    lista.push(lista[0] + TAU);
    return lista;
}

/** Varre o perfil na elipse. Quina viva entre degraus, curva suave ao longo da fila. */
export function varre(perfil, ts, { pula = null, uv = 2.4, sombra = true } = {}) {
    const pos = [];
    const nor = [];
    const cor = [];
    const tex = [];
    const idx = [];
    let v = 0;
    for (let k = 0; k < perfil.length - 1; k++) {
        const [s0, y0] = perfil[k];
        const [s1, y1] = perfil[k + 1];
        const l = Math.hypot(s1 - s0, y1 - y0);
        const ns = -(y1 - y0) / l;
        const ny = (s1 - s0) / l;
        const base = pos.length / 3;
        let u = 0;
        ts.forEach((t, i) => {
            if (i) u += arco(s0, t) * (t - ts[i - 1]);
            const n = normalDe(s0, t);
            const a = ponto(s0, t, y0);
            const b = ponto(s1, t, y1);
            pos.push(a.x, a.y, a.z, b.x, b.y, b.z);
            for (let q = 0; q < 2; q++) nor.push(n.x * ns, ny, n.z * ns);
            // canto interno do degrau recebe menos céu
            const espelho = Math.abs(y1 - y0) > Math.abs(s1 - s0);
            const c = sombra ? (espelho ? [0.62, 1] : [1, 0.70]) : [1, 1];
            cor.push(c[0], c[0], c[0], c[1], c[1], c[1]);
            tex.push(u / uv, v / uv, u / uv, (v + l) / uv);
        });
        for (let i = 0; i < ts.length - 1; i++) {
            if (pula?.((ts[i] + ts[i + 1]) / 2, k)) continue;
            const a = base + i * 2;
            idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
        }
        v += l;
    }
    // confere o sentido pela primeira face
    const p = i => new THREE.Vector3().fromArray(pos, idx[i] * 3);
    const f = p(1).sub(p(0)).cross(p(2).sub(p(0)));
    if (f.dot(new THREE.Vector3().fromArray(nor, idx[0] * 3)) < 0) for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(cor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(tex, 2));
    g.setIndex(idx);
    return g;
}

/* ---------------------------------------------------------------- luz do velário */

const GLSL_TOLDO = /* glsl */ `
    uniform vec3 uSol;
    varying vec3 vAr;
    float solNoToldo(vec3 P) {
        float h = max(${ALTO_TOLDO.toFixed(1)} - P.y, 0.0);
        vec2 q = P.xz + uSol.xz / max(uSol.y, 0.06) * h;
        float e = length(q / vec2(${(AX + ABERTURA).toFixed(1)}, ${(AZ + ABERTURA).toFixed(1)}));
        float m = 0.012 + h * 0.0007;
        return 1.0 - smoothstep(1.0 - m, 1.0 + m, e);
    }
`;

const VERT_AR = `
    vec4 pAr = vec4(transformed, 1.0);
    #ifdef USE_INSTANCING
        pAr = instanceMatrix * pAr;
    #endif
    vAr = (modelMatrix * pAr).xyz - vec3(0.0, 0.0, ${CENTRO_Z.toFixed(1)});`;

export function sobToldo(m, sol, chave, { cor = '', luz = '', topo = '' } = {}) {
    m.onBeforeCompile = shader => {
        shader.uniforms.uSol = sol;
        shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vAr;')
            .replace('#include <project_vertex>', `#include <project_vertex>\n${VERT_AR}`);
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', `#include <common>\n${GLSL_NOISE}\n${GLSL_TOLDO}\n${topo}`)
            .replace('#include <color_fragment>', `#include <color_fragment>\n${cor}`)
            .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
                float passa = solNoToldo(vAr);
                reflectedLight.directDiffuse *= mix(0.05, 1.0, passa);
                reflectedLight.directSpecular *= passa;
                // luz coada pelo linho: quente e mais fraca que o céu aberto
                reflectedLight.indirectDiffuse *= mix(vec3(2.05, 1.62, 1.16), vec3(1.15, 1.08, 1.0), passa);
                ${luz}`);
    };
    m.customProgramCacheKey = () => `cassia-arena-${chave}`;
    return m;
}

/** Grão do travertino: poros deitados, manchas e escorridos. */
const GRAO = `
    float lt = atan(vAr.x, vAr.z) * 46.0 + length(vAr.xz) * 0.8;
    float pr = smoothstep(0.62, 0.82, gfxNoise(vec2(lt * 4.0, vAr.y * 22.0)) * (0.6 + 0.6 * gfxNoise(vec2(lt, vAr.y * 2.0))));
    float mn = gfxFbm(vec2(lt * 0.7, vAr.y * 0.9));
    diffuseColor.rgb *= (0.74 + 0.46 * mn) * (1.0 - 0.38 * pr);`;

/* ---------------------------------------------------------------- público */

function pessoa(fina) {
    const pos = [];
    const nor = [];
    const tipo = [];
    const add = (g, t) => {
        const q = g.index ? g.toNonIndexed() : g;
        pos.push(...q.attributes.position.array);
        nor.push(...q.attributes.normal.array);
        for (let i = 0; i < q.attributes.position.count; i++) tipo.push(t);
    };
    const lados = fina ? 7 : 4;
    const corpo = (fina ? [[0.25, 0], [0.27, 0.35], [0.20, 0.72], [0.235, 1.10], [0.17, 1.27], [0.06, 1.33]] : [[0.25, 0], [0.22, 1.1], [0.07, 1.32]]).map(([r, y]) => new THREE.Vector2(r, y));
    add(new THREE.LatheGeometry(corpo, lados).scale(1, 1, 0.72), 0);
    add(new THREE.IcosahedronGeometry(0.112, fina ? 1 : 0).scale(0.92, 1.2, 1).translate(0, 1.46, 0.01), 1);
    for (const l of [-1, 1]) {
        const b = new THREE.CylinderGeometry(0.036, 0.055, 0.56, fina ? 5 : 3, 1, true).translate(l * 0.235, 0.94, 0.02);
        add(b, l < 0 ? 2 : 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('aTipo', new THREE.Float32BufferAttribute(tipo, 1));
    return g;
}

function materialGente(sol, uni) {
    const m = new THREE.MeshLambertMaterial();
    m.onBeforeCompile = shader => {
        Object.assign(shader.uniforms, uni, { uSol: sol });
        shader.vertexShader = shader.vertexShader
            .replace('#include <common>', `#include <common>
                attribute float aTipo;
                attribute vec4 iPos, iDat;
                attribute vec3 iCor;
                uniform float uT, uGeral, uOnda;
                uniform vec4 uQuadra;
                varying vec3 vAr;
                varying vec3 vRoupa;
                varying float vPe;
                varying vec3 vDobra;
                float animo;
                mat2 gira(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
                float energia(float th) {
                    vec4 perto = max(vec4(cos(th), sin(th), -cos(th), -sin(th)), 0.0);
                    float e = dot(perto * perto, uQuadra);
                    float o = mod(th - uOnda + 6.2831853, 6.2831853);
                    return clamp(max(e, uGeral) + 0.9 * step(0.0, uOnda) * exp(-o * o * 9.0), 0.0, 1.0);
                }`)
            .replace('#include <beginnormal_vertex>', `
                animo = smoothstep(iDat.x * 0.86, iDat.x * 0.86 + 0.14, energia(iDat.y));
                float ab = 0.0;
                float ladoB = aTipo > 2.5 ? 1.0 : -1.0;
                if (aTipo > 1.5) ab = 0.16 + animo * (iDat.w > 0.5 || aTipo > 2.5 ? 1.0 : 0.25) * (2.35 + 0.45 * sin(uT * (5.0 + iDat.x * 3.0) + iDat.x * 40.0));
                vec3 objectNormal = normal;
                if (aTipo > 1.5) objectNormal.xy = gira(-ab * ladoB) * objectNormal.xy;
                objectNormal.xz = gira(iPos.w) * objectNormal.xz;`)
            .replace('#include <begin_vertex>', `
                vec3 q = position;
                if (aTipo > 1.5) {
                    vec2 ombro = vec2(0.20 * ladoB, 1.18);
                    q.xy = ombro + gira(-ab * ladoB) * (q.xy - ombro);
                }
                // sentado, o pano cobre os joelhos à frente
                float senta = (1.0 - animo) * step(iDat.z, 1.1);
                if (aTipo < 0.5) q.z += senta * 0.30 * (1.0 - smoothstep(0.30, 0.62, q.y));
                q.y *= iDat.z * mix(1.0, 0.76, senta);
                vDobra = vec3(atan(position.x, position.z), position.y, iDat.x);
                q.y += animo * 0.09 * abs(sin(uT * (5.5 + iDat.x * 2.0) + iDat.x * 25.0));
                q.x += sin(uT * (0.7 + iDat.x) + iDat.x * 50.0) * 0.035 * q.y;
                q.xz = gira(iPos.w) * q.xz;
                vec3 transformed = iPos.xyz + q;
                vec3 pele = mix(vec3(0.30, 0.165, 0.095), vec3(0.50, 0.32, 0.21), iDat.x);
                vec3 cabelo = mix(vec3(0.018, 0.013, 0.010), vec3(0.14, 0.10, 0.07), iDat.w * iDat.w);
                vRoupa = aTipo < 0.5 ? iCor : aTipo < 1.5 ? mix(pele, cabelo, smoothstep(1.47, 1.52, position.y - position.z * 0.7)) : mix(pele, iCor, step(1.02, position.y));
                vPe = position.y;`)
            .replace('#include <project_vertex>', `#include <project_vertex>\n${VERT_AR}`);
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', `#include <common>\n${GLSL_TOLDO}\nvarying vec3 vRoupa;\nvarying float vPe;\nvarying vec3 vDobra;`)
            .replace('#include <color_fragment>', `
                float dobra = 0.5 + 0.5 * sin(vDobra.x * 7.0 + vDobra.y * (3.0 + vDobra.z * 9.0) + vDobra.z * 40.0);
                float faixa = smoothstep(0.10, 0.0, abs(vDobra.x + 0.9 - vDobra.y * 1.5)) * step(0.45, vDobra.z) * step(vDobra.y, 1.3);
                diffuseColor.rgb = vRoupa * mix(0.40, 1.0, smoothstep(0.0, 0.95, vPe)) * mix(0.80 + 0.22 * dobra, 1.0, step(1.33, vDobra.y)) * (1.0 - 0.45 * faixa);`)
            .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
                float passa = solNoToldo(vAr);
                reflectedLight.directDiffuse *= mix(0.05, 1.0, passa);
                reflectedLight.indirectDiffuse *= mix(vec3(2.05, 1.62, 1.16), vec3(1.15, 1.08, 1.0), passa);`);
    };
    m.customProgramCacheKey = () => 'cassia-gente';
    return m;
}

const ROUPAS = {
    0: [[0.74, 0.70, 0.62], [0.70, 0.66, 0.57], [0.66, 0.62, 0.55]],
    1: [[0.62, 0.57, 0.47], [0.55, 0.49, 0.39], [0.66, 0.61, 0.52], [0.40, 0.10, 0.07], [0.46, 0.34, 0.16]],
    2: [[0.50, 0.43, 0.32], [0.38, 0.28, 0.17], [0.30, 0.09, 0.06], [0.16, 0.20, 0.13], [0.44, 0.30, 0.12], [0.13, 0.16, 0.24], [0.58, 0.52, 0.42]],
    3: [[0.26, 0.20, 0.14], [0.20, 0.15, 0.11], [0.34, 0.26, 0.17], [0.13, 0.13, 0.13], [0.26, 0.11, 0.08], [0.40, 0.34, 0.25]]
};

const CUNHAS = 16;

export function criaGente(filas, sol, uni, tier, vago = null) {
    const grupo = new THREE.Group();
    const mat = materialGente(sol, uni);
    const finas = pessoa(true);
    const simples = pessoa(false);
    const rnd = seeded(80);
    const setores = Array.from({ length: 24 }, () => ({ pos: [], dat: [], cor: [] }));
    const passo = tier === 'high' ? 0.80 : tier === 'medium' ? 1.12 : 1.85;
    const assenta = (x, y, z, r, classe, t, altura = rnd.range(0.94, 1.08)) => {
        const k = setores[Math.floor((((t % TAU) + TAU) % TAU) / TAU * 24) % 24];
        const c = ROUPAS[classe][Math.floor(rnd() * ROUPAS[classe].length)];
        const f = rnd.range(0.82, 1.12);
        k.pos.push(x, y, z, r);
        k.dat.push(rnd(), ((t % TAU) + TAU) % TAU, altura, rnd());
        k.cor.push(c[0] * f, c[1] * f, c[2] * f);
    };
    for (const { s, y, classe } of filas) {
        const dist = passo * (classe === 0 ? 1.5 : 1);
        for (let t = rnd() * 0.01; t < TAU;) {
            const l = arco(s, t);
            const cunha = Math.abs(((t / TAU * CUNHAS + 0.5) % 1) - 0.5) / CUNHAS * TAU * l;
            const p = ponto(s, t, y);
            const portal = Math.abs(p.x) < 3.1 && s < 6.2;
            const tribuna = vago ? vago(p) : classe === 0 && Math.abs(p.z) < 5.2 && p.x > 0;
            if (cunha > 0.62 && !portal && !tribuna && rnd() < 0.95) {
                const n = normalDe(s, t);
                assenta(p.x + rnd.range(-0.06, 0.06), y - 0.02, p.z + rnd.range(-0.06, 0.06), Math.atan2(-n.x, -n.z) + rnd.range(-0.35, 0.35), classe, t);
            }
            t += dist * rnd.range(0.82, 1.18) / l;
        }
    }
    const pecas = setores.map(q => {
        const n = q.pos.length / 4;
        const iPos = new THREE.InstancedBufferAttribute(new Float32Array(q.pos), 4);
        const iDat = new THREE.InstancedBufferAttribute(new Float32Array(q.dat), 4);
        const iCor = new THREE.InstancedBufferAttribute(new Float32Array(q.cor), 3);
        const caixaG = new THREE.Box3();
        for (let i = 0; i < n; i++) caixaG.expandByPoint(new THREE.Vector3(q.pos[i * 4], q.pos[i * 4 + 1], q.pos[i * 4 + 2]));
        const esfera = caixaG.getBoundingSphere(new THREE.Sphere());
        esfera.radius += 2;
        const faz = base => {
            const g = new THREE.InstancedBufferGeometry();
            for (const k of Object.keys(base.attributes)) g.setAttribute(k, base.attributes[k]);
            g.setAttribute('iPos', iPos);
            g.setAttribute('iDat', iDat);
            g.setAttribute('iCor', iCor);
            g.instanceCount = n;
            g.boundingSphere = esfera;
            return g;
        };
        const perto = faz(finas);
        const longe = faz(simples);
        const o = new THREE.Mesh(longe, mat);
        grupo.add(o);
        return { o, perto, longe, esfera, n };
    });
    return {
        grupo,
        total: pecas.reduce((s, p) => s + p.n, 0),
        /** As cunhas vizinhas da câmera usam a figura detalhada. */
        nivel(cx, cz) {
            const lim = tier === 'high' ? 22 : tier === 'medium' ? 12 : 0;
            for (const p of pecas) p.o.geometry = Math.hypot(p.esfera.center.x - cx, p.esfera.center.z - cz) - p.esfera.radius < lim ? p.perto : p.longe;
        }
    };
}

/** Gente a pé na praça: a mesma figura, sem arquibancada. */
export function criaPassantes(sol, uni) {
    const rnd = seeded(31);
    const base = pessoa(true);
    const g = new THREE.InstancedBufferGeometry();
    for (const k of Object.keys(base.attributes)) g.setAttribute(k, base.attributes[k]);
    const pos = [];
    const dat = [];
    const cor = [];
    for (let i = 0; i < 90; i++) {
        const lado = rnd.sign();
        const z = rnd.range(AZ + FORA + 5, 190);
        const x = lado * rnd.range(4.6, 26);
        const c = ROUPAS[2][Math.floor(rnd() * 7)];
        for (let k = 0; k < rnd.int(1, 3); k++) {
            pos.push(x + rnd.range(-0.9, 0.9), 0, z + rnd.range(-0.9, 0.9), rnd() * TAU);
            dat.push(1, 0, rnd.range(1.12, 1.25), rnd());
            cor.push(...c.map(v => v * rnd.range(0.8, 1.1)));
        }
    }
    g.setAttribute('iPos', new THREE.InstancedBufferAttribute(new Float32Array(pos), 4));
    g.setAttribute('iDat', new THREE.InstancedBufferAttribute(new Float32Array(dat), 4));
    g.setAttribute('iCor', new THREE.InstancedBufferAttribute(new Float32Array(cor), 3));
    g.instanceCount = pos.length / 4;
    const m = new THREE.Mesh(g, materialGente({ value: new THREE.Vector3(0, 1, 0) }, uni));
    m.frustumCulled = false;
    m.castShadow = false;
    return m;
}

/* ---------------------------------------------------------------- fachada */

/** Um vão da fachada: pilar com arco, meia-coluna e entablamento. */
export function vao(h, largura, ordem) {
    const w = largura;
    const r = 2.15;
    const nasce = h * 0.66 - r;
    const forma = new THREE.Shape([[-w / 2, 0], [-r, 0], [-r, nasce]].map(([x, y]) => new THREE.Vector2(x, y)));
    forma.absarc(0, nasce, r, Math.PI, 0, true);
    for (const [x, y] of [[r, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]]) forma.lineTo(x, y);
    const pecas = [new THREE.ExtrudeGeometry(forma, { depth: 2.3, bevelEnabled: false, curveSegments: 7 }).translate(0, 0, -2.3)];
    // arquivolta e impostas
    const volta = new THREE.Shape();
    volta.absarc(0, 0, r + 0.42, Math.PI, 0, true);
    volta.absarc(0, 0, r, 0, Math.PI, false);
    pecas.push(new THREE.ExtrudeGeometry(volta, { depth: 0.12, bevelEnabled: false, curveSegments: 7 }).translate(0, nasce, 0));
    for (const l of [-1, 1]) pecas.push(caixa(0.7, 0.26, 0.2, l * (r + 0.28), nasce - 0.12, 0.08));
    const fuste = h - 2.3;
    pecas.push(new THREE.CylinderGeometry(0.42, 0.50, fuste, 9, 1, true, -Math.PI / 2, Math.PI).translate(-w / 2, 0.5 + fuste / 2, 0.02));
    pecas.push(caixa(1.24, 0.5, 0.66, -w / 2, 0.25, 0.3), caixa(1.16, ordem ? 0.52 : 0.3, 0.62, -w / 2, h - 1.62, 0.28));
    pecas.push(caixa(w, 0.62, 0.42, 0, h - 1.08, 0.2), caixa(w, 0.24, 0.95, 0, h - 0.62, 0.45), caixa(w, 0.5, 0.3, 0, h - 0.25, 0.14));
    return junta(pecas, 3.2);
}

export function atico(h, w) {
    const pecas = [caixa(w, h, 1.6, 0, h / 2, -0.8), caixa(0.95, h - 1.6, 0.24, -w / 2, h / 2, 0.1), caixa(1.2, 0.6, 0.4, -w / 2, h - 1.3, 0.18), caixa(1.2, 0.5, 0.4, -w / 2, 0.45, 0.18)];
    pecas.push(caixa(w, 0.5, 0.5, 0, h - 0.7, 0.2), caixa(w, 0.4, 1.05, 0, h - 0.2, 0.48));
    for (const x of [-w / 4, 0, w / 4]) pecas.push(caixa(0.42, 0.8, 0.8, x + w * 0.06, h * 0.62, 0.36));
    pecas.push(caixa(1.5, 0.2, 0.3, 0, h * 0.40, 0.12), caixa(1.5, 0.2, 0.3, 0, h * 0.18, 0.12));
    return junta(pecas, 3.2);
}

function estatua() {
    const pts = [[0.62, 0], [0.62, 0.7], [0.42, 0.72], [0.44, 1.0], [0.36, 1.9], [0.40, 2.5], [0.30, 2.75], [0.10, 2.86], [0.10, 2.95], [0.17, 3.08], [0.15, 3.28], [0.01, 3.36]];
    const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 10);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
        const y = p.getY(i);
        if (y < 0.75 || y > 2.7) continue;
        const a = Math.atan2(p.getX(i), p.getZ(i));
        const f = 1 + 0.13 * Math.sin(a * 5 + y * 1.6);
        p.setXYZ(i, p.getX(i) * f + 0.08 * Math.sin(y * 1.5), y, p.getZ(i) * f * 0.8);
    }
    g.computeVertexNormals();
    return junta([g], 2);
}

/** Travertino: fiadas de bloco, poros alongados na horizontal, escorridos de chuva e pátina. */
export const tom = (m, r, g, b) => { m.color.setRGB(r, g, b); return m; };

export function travertino(m, velho = 0) {
    m.onBeforeCompile = shader => {
        shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vLoc;\nvarying float vId;')
            .replace('#include <begin_vertex>', `#include <begin_vertex>
                vLoc = position;
                vId = 0.0;
                #ifdef USE_INSTANCING
                    vLoc.y += instanceMatrix[3].y;
                    vId = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5);
                #endif`);
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', `#include <common>\nvarying vec3 vLoc;\nvarying float vId;\n${GLSL_NOISE}`)
            .replace('#include <color_fragment>', `#include <color_fragment>
                float lado = vLoc.x + vLoc.z * 0.7 + vId * 31.0;
                float fiada = vLoc.y / 0.92;
                float bloco = lado / 1.7 + 0.5 * mod(floor(fiada), 2.0);
                float perto = 1.0 - smoothstep(45.0, 160.0, length(vViewPosition));
                float rej = smoothstep(0.500, 0.478, abs(fract(fiada) - 0.5)) * smoothstep(0.500, 0.488, abs(fract(bloco) - 0.5));
                float tomB = gfxHash(vec2(floor(bloco), floor(fiada)) + vId * 17.0);
                float poro = smoothstep(0.62, 0.80, gfxNoise(vec2(lado * 5.0, vLoc.y * 26.0)) * (0.6 + 0.6 * gfxNoise(vec2(lado * 0.9, vLoc.y * 2.0))));
                float chuva = smoothstep(0.45, 0.85, gfxNoise(vec2(lado * 1.9, vLoc.y * 0.13 + vId * 9.0))) * smoothstep(0.3, 0.8, gfxNoise(vec2(lado * 0.4, vLoc.y * 0.2)));
                diffuseColor.rgb *= 0.86 + 0.24 * tomB;
                diffuseColor.rgb *= mix(1.0, 0.52, poro * perto);
                diffuseColor.rgb *= mix(vec3(1.0), vec3(0.50, 0.44, 0.38), chuva * ${(0.42 + velho * 0.5).toFixed(2)});
                diffuseColor.rgb *= mix(1.0, mix(0.80, 0.42, perto), 1.0 - rej);
                ${velho ? `
                // furos dos grampos de ferro arrancados na Idade Média, junto às juntas
                vec2 fu = abs(vec2(fract(bloco) - 0.5, fract(fiada) - 0.5)) - vec2(0.40, 0.34);
                float furo = step(max(abs(fu.x) * 1.7, abs(fu.y) * 0.92), 0.05 + 0.05 * tomB) * step(0.66, gfxHash(vec2(floor(bloco), floor(fiada)) + 5.0));
                diffuseColor.rgb *= mix(1.0, mix(0.72, 0.24, perto), furo);
                diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.16, 0.15, 0.13), 0.55 * smoothstep(0.52, 0.80, gfxFbm(vec2(lado * 0.35, vLoc.y * 0.22))));` : ''}`);
    };
    m.customProgramCacheKey = () => `cassia-travertino-${velho}`;
    return m;
}

export function instancia(g, m, lista, sombra = false) {
    const o = new THREE.InstancedMesh(g, m, lista.length);
    lista.forEach((x, i) => o.setMatrixAt(i, x));
    o.castShadow = sombra;
    o.receiveShadow = true;
    o.computeBoundingSphere();
    return o;
}

export const M4 = (p, ry = 0, sx = 1, sy = 1, sz = 1, rx = 0) => new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, 0, 'YXZ')), new THREE.Vector3(sx, sy, sz));

function criaFachada(pedra, marmore, escuro) {
    const g = new THREE.Group();
    const N = 80;
    const W = 6.8;
    const niveis = [[0, 11.6, 0], [11.6, 11.9, 1], [23.5, 11.6, 2]];
    const nas = y => Array.from({ length: N }, (_, i) => {
        const t = i / N * TAU;
        const n = normalDe(FORA, t);
        const corda = ponto(FORA, t - TAU / N / 2).distanceTo(ponto(FORA, t + TAU / N / 2));
        return M4(ponto(FORA, t, y), Math.atan2(n.x, n.z), corda / W * 1.004);
    });
    const partes = { andar: niveis.map(([y, h, o]) => instancia(vao(h, W, o), pedra, nas(y))), resto: [] };
    partes.resto.push(instancia(atico(13.4, W), pedra, nas(35.1)));
    g.add(...partes.andar);
    const janelas = nas(35.1 + 13.4 * 0.29).filter((_, i) => i % 2);
    partes.resto.push(instancia(caixa(1.05, 1.7, 0.1, 0, 0, 0.03), escuro, janelas));
    // galeria atrás dos arcos
    const dentro = [[49.4, 35], [49.4, 0]];
    const ts = angulos(160, [-1, 1].map(l => Math.asin(l * VAO / (AX + 49.4))));
    g.add(new THREE.Mesh(varre(dentro, ts, { sombra: false, pula: t => Math.abs(Math.sin(t) * (AX + 49.4)) < VAO + 0.05 && Math.cos(t) > 0 }), escuro));
    for (const y of [11.4, 23.3]) g.add(new THREE.Mesh(varre([[49.4, y], [52.2, y]], angulos(160), { sombra: false }), escuro));
    const figuras = [];
    for (const y of [11.6, 23.5]) for (let i = 0; i < N; i++) {
        const t = i / N * TAU;
        const n = normalDe(FORA, t);
        figuras.push(M4(ponto(FORA - 1.1, t, y), Math.atan2(n.x, n.z), 1.15, 1.15, 1.15));
    }
    partes.resto.push(instancia(estatua(), marmore, figuras));
    g.add(...partes.resto);
    return { g, partes };
}

/* ---------------------------------------------------------------- velário */

function criaVelario(tempo, simples) {
    const N = 80;
    const g = new THREE.Group();
    const pos = [];
    const cor = [];
    const sol = [];
    const idx = [];
    const L = simples ? 6 : 10;
    const C = 4;
    for (let i = 0; i < N; i++) {
        const t0 = (i + 0.03) / N * TAU;
        const t1 = (i + 0.97) / N * TAU;
        const tinto = i % 8 === 0 ? [0.42, 0.11, 0.06] : i % 4 === 0 ? [0.62, 0.38, 0.13] : [0.70, 0.62, 0.48];
        const b = pos.length / 3;
        for (let j = 0; j <= L; j++) {
            for (let k = 0; k <= C; k++) {
                const v = j / L;
                const u = k / C;
                const s = lerp(ABERTURA + noise2(i * 1.7, 3) * 0.8, 50.6, v);
                const y = lerp(ALTO_TOLDO, 49.2, v) - 1.5 * Math.sin(Math.PI * v) - (0.55 - 0.3 * v) * Math.sin(Math.PI * u);
                const p = ponto(s, lerp(t0, t1, u), y);
                pos.push(p.x, p.y, p.z);
                cor.push(...tinto);
                sol.push(Math.sin(Math.PI * v) * Math.sin(Math.PI * u), i);
            }
        }
        for (let j = 0; j < L; j++) for (let k = 0; k < C; k++) {
            const a = b + j * (C + 1) + k;
            idx.push(a, a + 1, a + C + 1, a + 1, a + C + 2, a + C + 1);
        }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(cor, 3));
    geo.setAttribute('aSolto', new THREE.Float32BufferAttribute(sol, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1, envMapIntensity: 0.5 });
    m.onBeforeCompile = shader => {
        shader.uniforms.uT = tempo;
        shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nattribute vec2 aSolto;\nuniform float uT;\nvarying vec2 vPano;')
            .replace('#include <begin_vertex>', `#include <begin_vertex>
                transformed.y += aSolto.x * (0.32 * sin(uT * 1.3 + aSolto.y * 0.7) + 0.16 * sin(uT * 2.7 + aSolto.y * 1.9 + position.x * 0.3));
                vPano = position.xz;`);
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', '#include <common>\nvarying vec2 vPano;')
            .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
                #if NUM_DIR_LIGHTS > 0
                    // linho contra o sol: o lado de baixo acende
                    float trama = 0.92 + 0.08 * sin(length(vPano) * 5.0);
                    reflectedLight.directDiffuse = max(reflectedLight.directDiffuse, directLight.color * diffuseColor.rgb * diffuseColor.rgb * 0.24 * trama);
                #endif`);
    };
    m.customProgramCacheKey = () => 'cassia-velario';
    const pano = new THREE.Mesh(geo, m);
    pano.castShadow = true;
    g.add(pano);
    const madeira = new THREE.MeshStandardMaterial({ color: 0x3a2818, roughness: 0.9 });
    const mastros = [];
    const cordas = [];
    for (let i = 0; i < N; i++) {
        const t = i / N * TAU;
        const n = normalDe(FORA, t);
        for (const k of [0, 0.5]) mastros.push(M4(ponto(FORA + 0.75, t + k / N * TAU, 46.5)));
        const a = ponto(ABERTURA, t, ALTO_TOLDO + 0.06);
        const b = ponto(FORA + 0.7, t, 51.6);
        const d = b.clone().sub(a);
        const c = d.length();
        cordas.push(new THREE.Matrix4().compose(a.clone().lerp(b, 0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, c, 1)));
        void n;
    }
    g.add(instancia(new THREE.CylinderGeometry(0.11, 0.16, 13, 6), madeira, mastros));
    g.add(instancia(new THREE.CylinderGeometry(0.035, 0.035, 1, 4, 1, true), madeira, cordas));
    const anel = new THREE.CatmullRomCurve3(Array.from({ length: 64 }, (_, i) => ponto(ABERTURA, i / 64 * TAU, ALTO_TOLDO)), true);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(anel, 160, 0.09, 5, true), madeira));
    return g;
}

/* ---------------------------------------------------------------- arredores */

/** Relevo suave em volta: as colinas de Roma começam depois da praça. */
const morro = (x, z) => {
    const r = Math.hypot(x / 1.0, z / 1.15);
    const rua = z > 0 ? smoothstep(12, 60, Math.abs(x)) : 1;
    return smoothstep(125, 330, r) * (10 + 90 * smoothstep(700, 3200, r) * noise2(x * 0.0011 + 9, z * 0.0011 + 9, 0, 6) + 34 * noise2(x * 0.006 + 30, z * 0.006 + 30, 0, 4)) * lerp(0.25, 1, rua);
};

let predioT = null;
function texturaPredio() {
    if (predioT) return predioT;
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const x = c.getContext('2d');
    x.fillStyle = '#fff';
    x.fillRect(0, 0, 256, 256);
    const rnd = seeded(9);
    for (let i = 0; i < 900; i++) {
        x.fillStyle = `rgba(${90 + rnd() * 60},${70 + rnd() * 40},50,${rnd() * 0.10})`;
        x.fillRect(rnd() * 256, rnd() * 256, rnd() * 40, rnd() * 22);
    }
    for (let l = 0; l < 4; l++) for (let k = 0; k < 4; k++) {
        const px = 18 + k * 64;
        const py = 14 + l * 64;
        x.fillStyle = l === 3 ? '#2b1d13' : '#33261b';
        x.fillRect(px, py, 26, l === 3 ? 50 : 34);
        x.fillStyle = 'rgba(255,240,214,.8)';
        x.fillRect(px - 3, py + (l === 3 ? -4 : 34), 32, 4);
        if (rnd() < 0.6 && l < 3) { x.fillStyle = '#5b3a22'; x.fillRect(px - 9, py, 9, 34); x.fillRect(px + 26, py, 9, 34); }
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    predioT = t;
    return t;
}

/** Terra batida perto; longe, hortas, pinhais e telhados viram manchas. */
function chaoRoma(m, hoje) {
    m.onBeforeCompile = shader => {
        shader.uniforms.uHoje = hoje;
        shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vG;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvG = position;');
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', `#include <common>\nvarying vec3 vG;\nuniform float uHoje;\n${GLSL_NOISE}`)
            .replace('#include <color_fragment>', `#include <color_fragment>
                if (length(vG.xz / vec2(24.6, 42.1)) < 1.0) discard;
                float rr = length(vG.xz);
                float ma = gfxFbm(vG.xz * 0.021);
                float mb = gfxFbm(vG.xz * 0.0052 + 7.0);
                diffuseColor.rgb *= 0.62 + 0.66 * gfxFbm(vG.xz * 0.11);
                diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.085, 0.105, 0.035) * (0.6 + 0.9 * ma), smoothstep(0.42, 0.62, ma) * smoothstep(95.0, 150.0, rr));
                vec3 campo = mix(vec3(0.20, 0.155, 0.075), vec3(0.075, 0.095, 0.038), smoothstep(0.38, 0.62, mb));
                diffuseColor.rgb = mix(diffuseColor.rgb, campo * (0.7 + 0.6 * ma), smoothstep(420.0, 900.0, rr));
                // hoje: gramado em volta e o asfalto da via dos Fóruns
                float grama = smoothstep(82.0, 92.0, length(vG.xz / vec2(1.0, 1.18))) * (1.0 - smoothstep(330.0, 520.0, rr));
                vec3 hj = mix(diffuseColor.rgb, mix(vec3(0.150, 0.135, 0.058), vec3(0.070, 0.088, 0.030), smoothstep(0.34, 0.62, gfxFbm(vG.xz * 0.045 + 3.0))) * (0.55 + 0.9 * gfxFbm(vG.xz * 0.35)), grama * (0.55 + 0.45 * smoothstep(0.30, 0.45, ma)));
                float via = abs(vG.x * 0.82 + vG.z * 0.57 - 138.0 - 16.0 * sin(vG.z * 0.008));
                hj = mix(hj, vec3(0.075, 0.073, 0.072) * (0.8 + 0.4 * ma), 1.0 - smoothstep(9.0, 9.8, via));
                hj = mix(hj, vec3(0.32, 0.29, 0.25), smoothstep(9.8, 10.2, via) * (1.0 - smoothstep(13.0, 13.4, via)));
                hj = mix(hj, vec3(0.55), (1.0 - smoothstep(0.10, 0.20, via)) * step(0.5, fract((vG.x * 0.57 - vG.z * 0.82) * 0.12)));
                diffuseColor.rgb = mix(diffuseColor.rgb, hj, uHoje);`);
    };
    m.customProgramCacheKey = () => 'cassia-roma-chao';
    return m;
}

function criaRoma(tier, hoje) {
    const g = new THREE.Group();
    const chaoG = new THREE.PlaneGeometry(2, 2, 110, 110).rotateX(-Math.PI / 2);
    const p = chaoG.attributes.position;
    // malha fina no centro e larga até o horizonte
    for (let i = 0; i < p.count; i++) for (const e of ['X', 'Z']) { const v = p[`get${e}`](i); p[`set${e}`](i, Math.sign(v) * Math.abs(v) ** 2.2 * 4200); }
    for (let i = 0; i < p.count; i++) p.setY(i, morro(p.getX(i), p.getZ(i)) - 0.05);
    chaoG.computeVertexNormals();
    applyWorldUV(chaoG, 5);
    const chao = new THREE.Mesh(chaoG, chaoRoma(pbrMaterial('dirt_floor', { color: 0xa89c86 }), hoje));
    chao.receiveShadow = true;
    g.add(chao);
    // praça lajeada em anel e a rua que sai para o norte
    const laje = pbrMaterial('cobblestone_floor_08', { color: 0xb9a88c, normalScale: 1.1 });
    const praca = new THREE.Mesh(varre([[FORA - 3, 0.0], [FORA + 17, 0.0]], angulos(120), { sombra: false, uv: 4 }), laje);
    praca.receiveShadow = true;
    const rua = new THREE.Mesh(new THREE.PlaneGeometry(9, 170).rotateX(-Math.PI / 2).translate(0, 0.012, 190), laje);
    applyWorldUV(rua.geometry, 4);
    rua.receiveShadow = true;
    g.add(praca, rua);
    g.userData.praca = praca;
    const casas = criaCasas({ semente: 753, quantos: tier === 'low' ? 520 : 1500 });
    g.add(casas);
    return { g, casas, rua };
}

/** Quarteirões em anel. Antigos: ínsulas de tijolo e reboco. `moderna`: prédios ocres mais altos e mais longe. */
export function criaCasas({ semente, quantos, moderna = false, de = 122, ate = 640 }) {
    const g = new THREE.Group();
    const rnd = seeded(semente);
    const corpos = [];
    const telhados = [];
    const cores = [];
    const malha = new Map();
    const chave = (x, z) => `${Math.floor(x / 24)},${Math.floor(z / 24)}`;
    const livre = (x, z, w) => {
        const cx = Math.floor(x / 24);
        const cz = Math.floor(z / 24);
        for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const c of malha.get(`${cx + a},${cz + b}`) || []) if (Math.hypot(c.x - x, c.z - z) < (c.w + w) * 0.42) return false;
        return true;
    };
    for (let i = 0, tenta = 0; i < quantos && tenta < 40000; tenta++) {
        const a = rnd() * TAU;
        const r = lerp(de, ate, rnd() ** 1.25);
        const x = Math.sin(a) * r;
        const z = Math.cos(a) * r * 1.12;
        const w = rnd.range(9, 21) * (moderna ? 1.25 : 1);
        const d = rnd.range(9, 17) * (moderna ? 1.2 : 1);
        if (moderna ? Math.abs(x * 0.82 + z * 0.57 - 138 - 16 * Math.sin(z * 0.008)) < 28 : z > 0 && Math.abs(x) < 19 + w / 2) continue;
        if (!livre(x, z, w)) continue;
        const h = moderna ? rnd.range(14, 24) : rnd.range(6, 18) * (r < 170 ? 0.8 : 1);
        const ry = Math.round(rnd() * 3) * Math.PI / 2 + a * 0.4 + rnd.range(-0.12, 0.12);
        const y = morro(x, z);
        const c = { x, z, w, m: M4(new THREE.Vector3(x, y + h / 2 - 2, z), ry, w, h + 4, d) };
        corpos.push(c);
        const k = chave(x, z);
        if (!malha.has(k)) malha.set(k, []);
        malha.get(k).push(c);
        telhados.push(M4(new THREE.Vector3(x, y + h, z), ry, w + 1, rnd.range(1.8, 3), d + 1));
        cores.push(moderna ? new THREE.Color().setHSL(rnd.range(0.045, 0.11), rnd.range(0.30, 0.55), rnd.range(0.50, 0.68)) : new THREE.Color().setHSL(rnd.range(0.05, 0.095), rnd.range(0.22, 0.42), rnd.range(0.28, 0.52)));
        i++;
    }
    const cubo = new THREE.BoxGeometry(1, 1, 1);
    const parede = instancia(cubo, new THREE.MeshStandardMaterial({ map: texturaPredio(), roughness: 1 }), corpos.map(c => c.m), true);
    cores.forEach((c, i) => parede.setColorAt(i, c));
    // prisma de três lados deitado, com a cumeeira para cima
    const agua = new THREE.BufferGeometry();
    const T = [[-1, 0, 1], [1, 0, 1], [1, 1, 0], [-1, 1, 0], [1, 0, -1], [-1, 0, -1]].map(q => [q[0] / 2, q[1], q[2] / 2]);
    const faces = [[0, 1, 2], [0, 2, 3], [4, 5, 3], [4, 3, 2], [1, 4, 2], [5, 0, 3]];
    agua.setAttribute('position', new THREE.Float32BufferAttribute(faces.flat().flatMap(i => T[i]), 3));
    agua.setAttribute('uv', new THREE.Float32BufferAttribute(faces.flat().flatMap(i => [T[i][0] + 0.5, Math.abs(T[i][2]) * 2]), 2));
    agua.computeVertexNormals();
    const cobre = pbrMaterial('clay_roof_tiles_02', { repeat: 4, color: moderna ? 0xb59a86 : 0x9a8878 });
    cobre.onBeforeCompile = shader => {
        shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying float vCasa;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCasa = 0.5;\n#ifdef USE_INSTANCING\nvCasa = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5);\n#endif');
        // telha velha perde o vermelho: cada telhado envelhece de um jeito
        shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vCasa;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.4, 0.45, 0.15))) * vec3(1.18, 1.0, 0.80), diffuseColor.rgb, 0.30 + 0.34 * vCasa) * (0.72 + 0.5 * fract(vCasa * 7.3));');
    };
    cobre.customProgramCacheKey = () => 'cassia-telha';
    const telha = instancia(agua, cobre, telhados, true);
    g.add(parede, telha);
    return g;
}

/** Onde ficam os pinheiros e ciprestes de Roma, no formato que criaArvores espera. */
export function arvoresDeRoma() {
    const rnd = seeded(64);
    const L = { pinheiro: [], cipreste: [] };
    const poe = (k, x, z, s) => L[k].push({ x, y: morro(x, z) - 0.05, z: z + CENTRO_Z, s, sy: rnd.range(0.95, 1.15), ry: rnd() * TAU, tom: 1 });
    for (let z = 112; z < 260; z += 17) for (const l of [-1, 1]) poe('pinheiro', l * rnd.range(12, 15), z + rnd.range(-3, 3), rnd.range(0.95, 1.2));
    for (let i = 0; i < 60; i++) {
        const a = rnd() * TAU;
        const r = rnd.range(118, 420);
        const x = Math.sin(a) * r;
        const z = Math.cos(a) * r * 1.12;
        if (z > 0 && Math.abs(x) < 20) continue;
        poe(rnd() < 0.5 ? 'cipreste' : 'pinheiro', x, z, rnd.range(0.9, 1.35));
    }
    return L;
}

/* ---------------------------------------------------------------- portões e túnel */

function criaTunel(sol) {
    const alto = 2.35;
    const de = -0.55;
    const ate = 49.6;
    const forma = [[-VAO, 0], [-VAO, alto]];
    for (let i = 1; i <= 12; i++) forma.push([-VAO * Math.cos(i / 12 * Math.PI), alto + VAO * Math.sin(i / 12 * Math.PI)]);
    forma.push([VAO, 0]);
    const pos = [];
    const uv = [];
    const idx = [];
    const Z = 26;
    let l = 0;
    forma.forEach(([x, y], i) => {
        if (i) l += Math.hypot(x - forma[i - 1][0], y - forma[i - 1][1]);
        for (let j = 0; j <= Z; j++) {
            const z = AZ + lerp(de, ate, j / Z);
            pos.push(x, y, z);
            uv.push(z / 2.2, l / 2.2);
        }
    });
    for (let i = 0; i < forma.length - 1; i++) for (let j = 0; j < Z; j++) {
        const a = i * (Z + 1) + j;
        idx.push(a, a + 1, a + Z + 1, a + 1, a + Z + 2, a + Z + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const chao = new THREE.PlaneGeometry(VAO * 2, ate - de).rotateX(-Math.PI / 2).translate(0, 0.02, AZ + (de + ate) / 2);
    applyWorldUV(chao, 2.4);
    const tochas = Array.from({ length: 5 }, (_, i) => AZ + 5 + i * 9.6);
    const escurece = (m, chave) => sobToldo(m, sol, chave, {
        luz: `
            float boca = min(abs(vAr.z - ${(AZ - 0.5).toFixed(1)}), abs(${(AZ + ate).toFixed(1)} - vAr.z));
            float fundo = exp(-boca * 0.26);
            reflectedLight.directDiffuse *= 0.0;
            reflectedLight.directSpecular *= 0.0;
            reflectedLight.indirectDiffuse *= mix(0.05, 0.85, fundo);
            reflectedLight.indirectSpecular *= fundo * 0.5;
            for (int i = 0; i < 5; i++) {
                vec3 dt = vec3((mod(float(i), 2.0) < 0.5 ? -1.0 : 1.0) * 1.75, 2.35, ${tochas[0].toFixed(1)} + float(i) * 9.6) - vAr;
                float bruxo = 0.88 + 0.12 * gfxNoise(vec2(uSol.x * 0.0 + float(i) * 7.0, vAr.z * 0.02));
                reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1.0, 0.42, 0.13) * bruxo * 0.85 / (0.35 + dot(dt, dt));
            }`
    });
    const grupo = new THREE.Group();
    grupo.add(new THREE.Mesh(g, escurece(pbrMaterial('medieval_blocks_02', { color: 0xcbb391, side: THREE.DoubleSide }), 'tunel')));
    grupo.add(new THREE.Mesh(chao, escurece(pbrMaterial('slate_floor_02', { color: 0xc4b08e }), 'tunel')));
    return { grupo, tochas };
}

function criaPortal(pedra, madeira, bronze, z, sentido) {
    const g = new THREE.Group();
    const alto = 2.35;
    const f = new THREE.Shape([[-4, 0], [-VAO, 0], [-VAO, alto]].map(([x, y]) => new THREE.Vector2(x, y)));
    f.absarc(0, alto, VAO, Math.PI, 0, true);
    for (const [x, y] of [[VAO, 0], [4, 0], [4, 5.7], [-4, 5.7]]) f.lineTo(x, y);
    const pecas = [new THREE.ExtrudeGeometry(f, { depth: 5.9, bevelEnabled: false, curveSegments: 14 })];
    for (const l of [-1, 1]) {
        pecas.push(new THREE.CylinderGeometry(0.27, 0.32, 4.3, 14).translate(l * 3.1, 2.55, -0.32), caixa(0.86, 0.42, 0.86, l * 3.1, 0.21, -0.32), caixa(0.8, 0.34, 0.8, l * 3.1, 4.85, -0.32));
    }
    pecas.push(caixa(8.5, 0.34, 1.3, 0, 5.2, -0.2), caixa(8.9, 0.22, 1.6, 0, 5.48, -0.3));
    const frontao = new THREE.Shape([new THREE.Vector2(-4.3, 0), new THREE.Vector2(4.3, 0), new THREE.Vector2(0, 1.7)]);
    pecas.push(new THREE.ExtrudeGeometry(frontao, { depth: 1.1, bevelEnabled: false }).translate(0, 5.6, -0.7));
    const corpo = new THREE.Mesh(junta(pecas, 2.4), pedra);
    corpo.castShadow = corpo.receiveShadow = true;
    g.add(corpo);
    const folhas = [];
    for (const l of [-1, 1]) {
        const eixo = new THREE.Group();
        eixo.position.set(l * VAO, 0, 0.75);
        const tabua = new THREE.Mesh(junta([caixa(VAO, 4.6, 0.14, -l * VAO / 2, 2.3, 0)], 1.6), madeira);
        const cravos = [];
        for (let y = 0; y < 5; y++) for (let x = 0; x < 4; x++) cravos.push(new THREE.SphereGeometry(0.052, 6, 4).translate(-l * (0.3 + x * 0.52), 0.5 + y * 0.85, -0.08));
        for (const y of [0.92, 2.6]) cravos.push(caixa(VAO - 0.1, 0.12, 0.05, -l * VAO / 2, y, -0.08));
        const ferro = new THREE.Mesh(junta(cravos, 1), bronze);
        tabua.castShadow = tabua.receiveShadow = true;
        eixo.add(tabua, ferro);
        g.add(eixo);
        folhas.push([eixo, l]);
    }
    g.position.z = z;
    if (sentido < 0) g.rotation.y = Math.PI;
    return { g, abre: v => { for (const [e, l] of folhas) e.rotation.y = -l * v * 1.92; } };
}

/* ---------------------------------------------------------------- montagem */

export function criaArena(stage, tempo) {
    const tier = stage.tier;
    const sol = { value: stage.sky.lightDir };
    const uni = { uT: tempo, uGeral: { value: 0.16 }, uOnda: { value: -99 }, uQuadra: { value: new THREE.Vector4() } };
    const grupo = new THREE.Group();
    grupo.position.z = CENTRO_Z;
    stage.scene.add(grupo);
    const { P, filas, portico } = corte();

    /* materiais */
    const listras = `
        float pe = vAr.y < 4.3 ? 1.0 : 0.0;
        float veio = gfxFbm(vec2(atan(vAr.x, vAr.z) * 34.0, vAr.y * 1.7));
        ${GRAO}
        // quem senta há décadas escurece a pedra
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.72, 0.64, 0.54), smoothstep(0.45, 0.75, gfxNoise(vec2(lt * 0.5, vAr.y * 1.4))) * 0.6);
        // o pódio é revestido de mármore, com faixa vermelha embaixo
        vec3 marmore = mix(vec3(0.36, 0.315, 0.255), vec3(0.50, 0.455, 0.385), smoothstep(0.25, 0.7, veio))
            * (1.0 - 0.42 * smoothstep(0.035, 0.0, abs(gfxFbm(vec2(lt * 0.55, vAr.y * 0.75) + 3.0) - 0.5)))
            * (1.0 - 0.30 * smoothstep(0.5, 0.8, gfxNoise(vec2(lt * 1.7, vAr.y * 0.25))));
        float junta = smoothstep(0.012, 0.03, abs(fract(atan(vAr.x, vAr.z) * 12.732) - 0.5));
        marmore = mix(vec3(0.23, 0.062, 0.038) * (0.7 + 0.5 * veio), marmore, smoothstep(0.78, 0.80, vAr.y));
        diffuseColor.rgb = mix(diffuseColor.rgb, marmore * mix(0.55, 1.0, junta) * vColor.rgb, pe);`;
    const banco = sobToldo(tom(pbrMaterial('plastered_wall_04', { vertexColors: true }), 1.75, 1.45, 1.06), sol, 'banco', { cor: listras });
    const pedra = travertino(tom(pbrMaterial('plastered_wall_04'), 1.95, 1.60, 1.14));
    const claro = sobToldo(tom(pbrMaterial('plastered_wall_04'), 2.0, 1.72, 1.32), sol, 'claro', { cor: GRAO });
    const tijolo = sobToldo(tom(pbrMaterial('plastered_wall_04', { vertexColors: true }), 1.45, 1.15, 0.80), sol, 'claro-v', { cor: GRAO });
    const marmore = new THREE.MeshStandardMaterial({ color: 0xb5a88f, roughness: 0.7 });
    const escuro = new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 1, envMapIntensity: 0.35 });
    const madeira = sobToldo(pbrMaterial('weathered_brown_planks', { color: 0xb98a5c }), sol, 'madeira');
    const bronze = new THREE.MeshStandardMaterial({ color: 0x9c6c30, roughness: 0.4, metalness: 1 });

    /* areia: rastelo em elipses, marcas de pés e alçapões do hipogeu */
    const areiaG = new THREE.CircleGeometry(1, 96).rotateX(-Math.PI / 2).scale(AX + 0.1, 1, AZ + 0.1);
    applyWorldUV(areiaG, 2.6);
    const areia = new THREE.Mesh(areiaG, sobToldo(pbrMaterial('sand_01', { color: 0xe9c3a2, normalScale: 0.7 }), sol, 'areia', {
        cor: `
            float raio = length(vAr.xz / vec2(24.0, 41.5));
            float grande = gfxFbm(vAr.xz * 0.16);
            float rastelo = sin(raio * 520.0 + 5.0 * gfxNoise(vAr.xz * 0.35)) * smoothstep(0.42, 0.62, gfxNoise(vAr.xz * 0.11 + 4.0));
            float pisada = smoothstep(0.66, 0.80, gfxNoise(vAr.xz * 2.6)) * smoothstep(0.35, 0.7, grande);
            diffuseColor.rgb *= (0.86 + 0.24 * grande) * (1.0 + 0.045 * rastelo) * (1.0 - 0.18 * pisada);
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.60, 0.52, 0.46), smoothstep(0.93, 1.0, raio) * 0.7);`
    }));
    areia.receiveShadow = true;
    // tudo o que some quando a cena é de outra época
    const miolo = new THREE.Group();
    grupo.add(miolo);
    miolo.add(areia);
    const alcapoes = [];
    for (const x of [-9.5, 9.5]) for (const z of [-22, -8, 8, 22]) alcapoes.push(M4(new THREE.Vector3(x, 0.015, z)));
    miolo.add(instancia(junta([caixa(2.6, 0.05, 1.9), caixa(2.84, 0.04, 0.12, 0, 0, 1.0), caixa(2.84, 0.04, 0.12, 0, 0, -1.0), caixa(0.12, 0.04, 2.1, 1.36), caixa(0.12, 0.04, 2.1, -1.36)], 1.5), madeira, alcapoes));

    /* arquibancada */
    const interior = new THREE.Group();
    grupo.add(interior);
    const corta = Math.asin(3.6 / AX);
    const ts = angulos(tier === 'low' ? 120 : 176, [corta, -corta, Math.PI - corta, Math.PI + corta]);
    const portaoAberto = t => Math.abs(Math.sin(t) * AX) < 3.55;
    const bacia = new THREE.Mesh(varre(P, ts, { pula: (t, k) => k < 11 && portaoAberto(t) }), banco);
    bacia.receiveShadow = true;
    bacia.castShadow = true;
    interior.add(bacia);
    const escada = [];
    for (const f of filas) {
        if (f.classe === 0) continue;
        for (let i = 0; i < CUNHAS; i++) {
            const t = i / CUNHAS * TAU;
            const n = normalDe(f.s, t);
            escada.push(M4(ponto(f.s - f.d * 0.32, t, f.y + f.h * 0.25), Math.atan2(n.x, n.z), 1.1, f.h * 0.5, f.d * 0.42));
        }
    }
    interior.add(instancia(new THREE.BoxGeometry(1, 1, 1), claro, escada));
    // vomitórios: por onde a plateia entra e sai
    const vomitorios = [];
    const bocas = [];
    for (const [s, y] of [[P[20][0] + 0.2, 7.2], [20.4, 14.2]]) for (let i = 0; i < CUNHAS; i++) {
        const t = (i + 0.5) / CUNHAS * TAU;
        const n = normalDe(s, t);
        const ry = Math.atan2(-n.x, -n.z);
        vomitorios.push(M4(ponto(s + 1.2, t, y), ry));
        bocas.push(M4(ponto(s + 0.06, t, y), ry));
    }
    interior.add(instancia(junta([caixa(0.4, 2.7, 2.6, -1.15, 1.0, 0), caixa(0.4, 2.7, 2.6, 1.15, 1.0, 0), caixa(2.7, 0.36, 2.6, 0, 2.42, 0)], 2), claro, vomitorios));
    interior.add(instancia(caixa(1.9, 2.4, 0.05, 0, 1.0, 0), escuro, bocas));
    // pórtico do alto
    const colunas = [];
    for (let i = 0; i < 80; i++) colunas.push(M4(ponto(portico.s + 0.4, i / 80 * TAU, portico.y)));
    interior.add(instancia(junta([new THREE.CylinderGeometry(0.30, 0.36, 7, 9, 1, true).translate(0, 3.7, 0), caixa(0.95, 0.3, 0.95, 0, 0.15, 0), caixa(0.95, 0.5, 0.95, 0, 7.3, 0)], 2), claro, colunas));
    interior.add(new THREE.Mesh(varre([[portico.s - 0.3, 41.7], [portico.s - 0.3, 42.9], [portico.s + 5.4, 44.4]], angulos(120), { sombra: false }), tijolo));
    interior.add(new THREE.Mesh(varre([[portico.s + 4.6, 43.6], [portico.s - 0.3, 41.7]], angulos(120), { sombra: false }), escuro));

    // pilastras, guirlandas e panos vermelhos no pódio
    const pilastras = [];
    const guirlandas = [];
    const panos = [];
    for (let i = 0; i < 80; i++) {
        const t = i / 80 * TAU;
        const n = normalDe(0, t);
        const ry = Math.atan2(-n.x, -n.z);
        if (Math.abs(ponto(0, t).x) > 4.3) pilastras.push(M4(ponto(-0.05, t, 0), ry));
        const m = (i + 0.5) / 80 * TAU;
        const pm = ponto(-0.12, m, 3.92);
        if (Math.abs(pm.x) < 4.9) continue;
        const nm = normalDe(0, m);
        const l = arco(0, m) * TAU / 80;
        (i % 5 === 2 ? panos : guirlandas).push(M4(pm, Math.atan2(-nm.x, -nm.z), l / 2.4));
    }
    interior.add(instancia(junta([caixa(0.34, 3.7, 0.16, 0, 1.95, 0), caixa(0.5, 0.3, 0.28, 0, 0.15, 0), caixa(0.5, 0.26, 0.28, 0, 3.75, 0), caixa(0.62, 0.14, 0.4, 0, 4.24, 0)], 2), claro, pilastras));
    const folhasG = new THREE.TorusGeometry(1.2, 0.13, 7, 16, Math.PI).rotateZ(Math.PI).scale(1, 0.62, 1);
    const fp = folhasG.attributes.position;
    for (let i = 0; i < fp.count; i++) {
        const k = 1 + 0.16 * (noise2(i * 3.1, i * 0.7) - 0.5);
        fp.setXYZ(i, fp.getX(i) * k, fp.getY(i) * k, fp.getZ(i) * (0.8 + noise2(i * 1.3, 5) * 0.7));
    }
    folhasG.computeVertexNormals();
    interior.add(instancia(folhasG, sobToldo(new THREE.MeshStandardMaterial({ color: 0x35461c, roughness: 0.85 }), sol, 'liso'), guirlandas));
    const panoG = new THREE.PlaneGeometry(2.1, 2.7, 20, 1).translate(0, -1.2, 0.06);
    const pp = panoG.attributes.position;
    for (let i = 0; i < pp.count; i++) pp.setZ(i, 0.09 + 0.055 * Math.sin(pp.getX(i) * 11) * (pp.getY(i) < -1 ? 1.3 : 0.7));
    panoG.computeVertexNormals();
    interior.add(instancia(panoG, sobToldo(new THREE.MeshStandardMaterial({ color: 0x7c1a12, roughness: 0.92, side: THREE.DoubleSide }), sol, 'liso'), panos));

    // tribuna de honra, no eixo menor
    const tribuna = new THREE.Group();
    const cols = [];
    for (const x of [-4.2, -1.4, 1.4, 4.2]) cols.push(new THREE.CylinderGeometry(0.17, 0.2, 3.5, 12).translate(x, 1.75, 0), caixa(0.5, 0.2, 0.5, x, 3.6, 0), caixa(0.5, 0.2, 0.5, x, 0.1, 0));
    cols.push(caixa(9.4, 0.4, 0.5, 0, 3.9, 0), caixa(9.6, 0.6, 3.4, 0, -0.32, -1.6));
    const tc = new THREE.Mesh(junta(cols, 2), claro);
    tc.castShadow = true;
    const dossel = new THREE.PlaneGeometry(9.6, 4, 30, 6).rotateX(-Math.PI / 2 + 0.22).translate(0, 4.55, -1.9);
    const dp = dossel.attributes.position;
    for (let i = 0; i < dp.count; i++) dp.setY(i, dp.getY(i) - 0.16 * Math.abs(Math.sin(dp.getX(i) * 1.12)));
    dossel.computeVertexNormals();
    const td = new THREE.Mesh(dossel, sobToldo(new THREE.MeshStandardMaterial({ color: 0x5e1530, roughness: 0.85, side: THREE.DoubleSide }), sol, 'liso'));
    td.castShadow = true;
    tribuna.add(tc, td);
    tribuna.position.copy(ponto(0.4, Math.PI / 2, 4.3));
    tribuna.rotation.y = -Math.PI / 2;
    interior.add(tribuna);

    /* portões */
    const saida = criaPortal(claro, madeira, bronze, AZ - 0.7, 1);
    const entrada = criaPortal(claro, madeira, bronze, -(AZ - 0.7), -1);
    const tunel = criaTunel(sol);
    miolo.add(saida.g, entrada.g, tunel.grupo);

    /* chamas do túnel */
    const chamaM = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uT: tempo },
        vertexShader: `varying vec2 vU; varying float vF;
            void main() { vU = uv; vF = instanceMatrix[3].z; vec4 c = viewMatrix * modelMatrix * vec4(instanceMatrix[3].xyz, 1.0); c.xy += position.xy; gl_Position = projectionMatrix * c; }`,
        fragmentShader: `varying vec2 vU; varying float vF; uniform float uT; ${GLSL_NOISE}
            void main() {
                vec2 p = vU * 2.0 - 1.0;
                float n = gfxNoise(vec2(p.x * 2.5 + vF, p.y * 1.8 - uT * 3.4));
                float f = 1.0 - smoothstep(0.15, 0.55, abs(p.x + (n - 0.5) * 0.5) * (1.2 + p.y) + max(0.0, p.y) * 0.35 + max(0.0, -p.y - 0.55) * 3.0);
                float halo = exp(-dot(p, p) * 5.0) * 0.10;
                vec3 c = mix(vec3(1.0, 0.22, 0.03), vec3(1.0, 0.72, 0.30), f) * (f * 5.0 + halo);
                gl_FragColor = vec4(c, f + halo);
            }`
    });
    const chamas = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.55, 0.8), chamaM, tunel.tochas.length);
    tunel.tochas.forEach((z, i) => chamas.setMatrixAt(i, M4(new THREE.Vector3((i % 2 ? 1 : -1) * (VAO - 0.24), 2.42, z))));
    chamas.frustumCulled = false;
    miolo.add(chamas);
    miolo.add(instancia(junta([new THREE.CylinderGeometry(0.10, 0.05, 0.5, 8).translate(0, -0.52, 0), caixa(0.3, 0.05, 0.05, 0, -0.5, 0)], 1), bronze, tunel.tochas.map((z, i) => M4(new THREE.Vector3((i % 2 ? 1 : -1) * (VAO - 0.24), 2.42, z)))));

    /* fachada, velário, cidade e gente */
    const { g: fachada, partes } = criaFachada(pedra, marmore, escuro);
    const velario = criaVelario(tempo, tier === 'low');
    const hoje = { value: 0 };
    const { g: roma, casas, rua } = criaRoma(tier, hoje);
    const { praca } = roma.userData;
    const gente = criaGente(filas, sol, uni, tier);
    const passantes = criaPassantes(sol, uni);
    grupo.add(fachada, velario, roma, gente.grupo, passantes);

    /* épocas: o que aparece em cada uma. `extra` são grupos que a história acrescenta */
    const extra = {};
    const arcos = P.length - 1;
    const porFila = bacia.geometry.index.count / arcos;
    const EPOCAS = {
        auge: { fora: 1, dentro: 1, gente: 1, velario: 1, casas: 1 },
        obra: { fora: 1, casas: 1, obra: 1, passantes: 1, alto: 0.42, dentro: 1, nu: 1 },
        fogo: { fora: 1, dentro: 1, casas: 1, fogo: 1 },
        cesar: { casas: 1, forum: 1 },
        ruina: { ruina: 1, casas: 0, mato: 1 },
        hoje: { ruina: 1, moderna: 1, hoje: 1 }
    };
    const outros = interior.children.filter(o => o !== bacia);
    function epoca(nome) {
        const e = EPOCAS[nome];
        estado.epoca = nome;
        fachada.visible = Boolean(e.fora);
        partes.andar[2].count = e.obra ? 34 : 80;
        for (const o of partes.resto) o.visible = !e.obra;
        interior.visible = Boolean(e.dentro);
        miolo.visible = Boolean(e.dentro);
        for (const o of outros) o.visible = !e.nu;
        bacia.geometry.setDrawRange(0, e.nu ? Math.floor(arcos * 0.56) * porFila : Infinity);
        velario.visible = Boolean(e.velario);
        gente.grupo.visible = Boolean(e.gente);
        passantes.visible = Boolean(e.gente || e.passantes);
        casas.visible = Boolean(e.casas);
        rua.visible = !e.hoje && !e.forum;
        praca.visible = !e.forum;
        roma.visible = true;
        hoje.value = e.hoje ? 1 : e.mato ? 0.45 : 0;
        for (const [k, g] of Object.entries(extra)) g.visible = Boolean(e[k]);
    }

    const estado = { epoca: null, aberto: 0, abre: false, clamor: 0.16, onda: -99, feitos: [0, 0, 0, 0] };
    return {
        grupo,
        estado,
        publico: gente.total,
        materiais: { sol, uni, escuro, chamaM, madeira },
        extra,
        epoca,
        /** Devolve o anfiteatro ao dia da despedida. */
        presente() { epoca('auge'); estado.epoca = null; },
        /** Altura do piso: areia, lajes e praça são planas. */
        chao: () => 0.02,
        /** Quadrante da arquibancada que fica na direção r: 0 norte, 1 leste, 2 sul, 3 oeste. */
        quadrante: r => ((Math.round(r / (Math.PI / 2)) % 4) + 4) % 4,
        rumoDo: q => [0, Math.PI / 2, Math.PI, -Math.PI / 2][q],
        /** Faz a onda correr a arquibancada a partir do ângulo t. */
        onda(t) { estado.onda = 0; estado.ondaDe = t; },
        abre() { estado.abre = true; },
        reinicia() { Object.assign(estado, { aberto: 0, abre: false, clamor: 0.16, onda: -99, feitos: [0, 0, 0, 0] }); uni.uQuadra.value.set(0, 0, 0, 0); saida.abre(0); },
        /** Mantém Aulo na areia, no túnel ou na praça. Devolve [x, z] do mundo. */
        limita(x, zm) {
            let z = zm - CENTRO_Z;
            const passagem = estado.aberto > 0.6 && Math.abs(x) < VAO - 0.45;
            if (z < AZ - 1.2 || !passagem && z < AZ) {
                const e = Math.hypot(x / (AX - 0.75), z / (AZ - 1.5));
                if (e > 1 && !(passagem && z > 0)) { x /= e; z /= e; }
            } else if (z < FIM_TUNEL + 1.2) x = clamp(x, -(VAO - 0.5), VAO - 0.5);
            else {
                x = clamp(x, -24, 24);
                const e = Math.hypot(x / (AX + FORA + 1.6), z / (AZ + FORA + 1.2));
                if (e < 1 && Math.abs(x) > VAO - 0.5) z /= e;
            }
            return [x, z + CENTRO_Z];
        },
        /** A câmera não atravessa o pódio nem a abóbada. */
        camera(pos, aulo) {
            const z = pos.z - CENTRO_Z;
            const za = aulo.z - CENTRO_Z;
            if (za > AZ - 2 && za < FIM_TUNEL + 5 && z > AZ - 2 && z < FIM_TUNEL) {
                pos.x = clamp(pos.x, -(VAO - 0.35), VAO - 0.35);
                pos.y = Math.min(pos.y, 3.3);
            } else if (za < AZ) {
                const e = Math.hypot(pos.x / (AX - 0.6), z / (AZ - 1.6));
                if (e > 1) { pos.x /= e; pos.z = z / e + CENTRO_Z; }
            }
        },
        /** 0 ao ar livre, 1 no meio do túnel. */
        penumbra(z) {
            const d = Math.min(z - CENTRO_Z - AZ, AZ + 50 - (z - CENTRO_Z));
            return smoothstep(0, 9, d);
        },
        atualiza(dt, cam) {
            const z = cam.z - CENTRO_Z;
            const alto = cam.y > 6;
            const dentro = Math.hypot(cam.x / (AX + 46), z / (AZ + 46)) < 1;
            if (!estado.epoca) {
                fachada.visible = roma.visible = passantes.visible = !dentro || alto || estado.aberto > 0;
                interior.visible = gente.grupo.visible = dentro || alto;
            }
            if (gente.grupo.visible) gente.nivel(cam.x, z);
            estado.aberto = estado.abre ? Math.min(1, estado.aberto + dt / 3.2) : 0;
            saida.abre(smoothstep(0, 1, estado.aberto));
            uni.uGeral.value = damp(uni.uGeral.value, estado.clamor, 1.6, dt);
            const q = uni.uQuadra.value;
            for (const [i, k] of ['x', 'y', 'z', 'w'].entries()) q[k] = damp(q[k], estado.feitos[i], 2.2, dt);
            if (estado.onda > -1) {
                estado.onda += dt * 1.5;
                if (estado.onda > TAU + 1.4) estado.onda = -99;
            }
            uni.uOnda.value = estado.onda > -1 ? (estado.onda + (estado.ondaDe || 0)) % TAU : -99;
        }
    };
}
