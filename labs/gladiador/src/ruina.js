/**
 * Gladiador · o mesmo lugar em outras épocas.
 *
 * RUÍNA   anel externo só em 31 dos 80 vãos, com os contrafortes de tijolo nas pontas; por dentro, um
 *         relevo em coordenadas polares h(θ, s): muros radiais a cada vão e, entre eles, abóbadas que
 *         caíram onde o ruído passa de um limiar. A areia sumiu e o hipogeu ficou a céu aberto.
 * OBRA    andaimes, guindastes de roda e blocos em volta do anfiteatro a meia altura (ano 72 em diante).
 * FOGO    línguas de chama e fumaça no andar de madeira (ano 217).
 * FÓRUM   arena de madeira montada entre pórticos, como nos jogos de César (65 a.C.).
 * Tudo é criado na primeira visita à linha do tempo.
 */
import * as THREE from 'three';
import { applyWorldUV, clamp, GLSL_NOISE, lerp, noise2, seeded, smoothstep, TAU } from '../../shared/gfx/core.js';
import { pbrMaterial } from '../../shared/gfx/assets.js';
import { AREIA_FINA, angulos, arco, atico, AX, AZ, caixa, criaCasas, criaGente, criaMetaSudans, encaixaVao, FORA, instancia, junta, M4, normalDe, ponto, sobToldo, tom, travertino, vao, varre } from './arena.js?v=2';
import { atlasPlantas, conjunto, repeteTextura } from './texturas.js';

const N = 80;
const W = 6.8;
/** Vãos do anel externo que resistem, contados a partir do norte. */
const DE = 44;
const QUANTOS = 31;
const resta = i => ((i - DE) % N + N) % N < QUANTOS;
/** 1 no meio do trecho em pé, 0 do lado que caiu em 1349. */
const lado = t => {
    const c = (DE + QUANTOS / 2) / N * TAU;
    return smoothstep(-0.35, 0.45, Math.cos(t - c));
};

/** Tijolo e núcleo de concreto romano, projetados pelos três eixos: serve a qualquer relevo. */
function alvenaria(cor, chave = 'tijolo') {
    const m = pbrMaterial('castle_brick_02_white', { color: 0xffffff });
    m.color.setRGB(...cor);
    m.normalMap = null;
    m.onBeforeCompile = s => {
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;\nvarying vec3 vNw;')
            .replace('#include <begin_vertex>', `#include <begin_vertex>
                vec4 pw = vec4(position, 1.0);
                #ifdef USE_INSTANCING
                    pw = instanceMatrix * pw;
                #endif
                vW = pw.xyz;
                vNw = inverseTransformDirection(normalize(transformedNormal), viewMatrix);`);
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW;\nvarying vec3 vNw;\n${GLSL_NOISE}`)
            .replace('#include <map_fragment>', '')
            .replace('#include <color_fragment>', `#include <color_fragment>
                vec3 an = abs(normalize(vNw));
                float at = atan(vW.x, vW.z) * 46.0;
                vec3 muroX = texture2D(map, vec2(vW.z, vW.y) * 0.36).rgb;
                vec3 muroZ = texture2D(map, vW.xy * 0.36).rgb;
                vec3 muro = mix(muroX, muroZ, smoothstep(-0.15, 0.15, an.z - an.x));
                vec3 topo = texture2D(map, vW.xz * 0.10).rgb;
                float cima = smoothstep(0.55, 0.85, an.y);
                float g = gfxFbm(vW.xz * 0.33 + vW.y * 0.21);
                float f = gfxFbm(vec2(at * 1.6, vW.y * 1.9));
                float graos = gfxNoise(vec2(vW.x * 9.5 + vW.y * 6.0, vW.z * 8.1 - vW.y * 1.6));
                float tufo = (0.76 + 0.48 * g) * (0.84 + 0.24 * graos);
                vec3 nucleo = vec3(0.30, 0.24, 0.17) * tufo * (0.92 + 0.20 * dot(topo, vec3(0.33)));
                vec3 opus = muro * (1.11 + 0.55 * f);
                diffuseColor.rgb = mix(diffuseColor.rgb * opus, nucleo, cima);
                // Crostas de cal e depósitos terrosos não acompanham uma grade perfeita.
                float cal = smoothstep(0.63, 0.77, gfxFbm(vec2(at * 0.23, vW.y * 0.41) + 9.0));
                diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.39, 0.34, 0.27), cal * (0.53 - 0.25 * cima));
                float limo = 0.40 * smoothstep(0.56, 0.76, g) * cima;
                diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.091, 0.103, 0.065), limo);
                float perto = 1.0 - smoothstep(20.0, 110.0, length(vViewPosition));
                float facePedra = dot(muro, vec3(0.36, 0.52, 0.12));
                float nivel = (1.0 - cima) * facePedra * 0.037 + cima * (0.016 * graos + 0.008 * g);
                float patina = smoothstep(0.45, 0.87, f) * (0.68 + 0.32 * graos);
                diffuseColor.rgb *= mix(1.0, 0.71, patina * perto);
                float relevo = nivel * perto;`)
            .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
                vec3 dxMuro = dFdx(-vViewPosition);
                vec3 dyMuro = dFdy(-vViewPosition);
                vec3 rxMuro = cross(dyMuro, nonPerturbedNormal);
                vec3 ryMuro = cross(nonPerturbedNormal, dxMuro);
                float detMuro = dot(dxMuro, rxMuro);
                vec3 gradMuro = dFdx(relevo) * rxMuro + dFdy(relevo) * ryMuro;
                normal = normalize(normal - sign(detMuro) * gradMuro / max(abs(detMuro), 0.000001));`);
    };
    m.customProgramCacheKey = () => `cassia-${chave}`;
    return m;
}

/** Linha das arquibancadas que restou, sem as abóbadas caídas. */
function linha(s) {
    if (s < 1.4) return 3.7;
    if (s < 14.2) return lerp(4.0, 10.2, (s - 1.4) / 12.8);
    if (s < 15.4) return lerp(10.2, 13.4, (s - 14.2) / 1.2);
    if (s < 31) return lerp(13.4, 22.0, (s - 15.4) / 15.6);
    if (s < 33) return lerp(22.0, 24.5, (s - 31) / 2);
    return 24.5;
}

function relevo(t, s) {
    const k = t / TAU * N;
    const b = Math.floor(k);
    const d = Math.min(k - b, 1 - (k - b));
    const muro = 1 - smoothstep(0.10, 0.135, d);
    const st = lado(t);
    const nx = Math.sin(t) * 7;
    const nz = Math.cos(t) * 7;
    const H = linha(s);
    // do lado que desabou o alto também foi embora
    const teto = lerp(15.5, 25.5, st) + 5 * (noise2(nx * 0.9 + 20, nz * 0.9 + 20, 0, 3) - 0.5) + 2.6 * (noise2(b * 3.7, s * 0.09, 0, 2) - 0.5);
    // pedra quebra em degraus, não em onda
    const gasto = noise2(b * 2.3, s * 0.42, 0, 3);
    const crista = Math.min(H, teto) - 0.38 * Math.floor(gasto * 5) - 0.25 * noise2(b * 9.1, s * 2.1);
    const cai = noise2(b * 1.31 + 7, s * 0.075 + b * 0.37, 0, 2);
    const abobada = crista - 0.5 - (s > 2.2 ? smoothstep(0.42, 0.60, cai) * lerp(4.5, 9.5, smoothstep(3, 30, s)) : 0);
    // corredores em anel que ficaram abertos
    const anel = (smoothstep(0.45, 0.1, Math.abs(s - 13.4)) + smoothstep(0.7, 0.2, Math.abs(s - 32.2))) * 3.2;
    return Math.max(0.3, muro > 0.5 ? crista : Math.min(abobada, crista - 0.35) - anel);
}

function criaRelevo(leve, mat) {
    const NT = N * (leve ? 6 : 10);
    const S = [];
    for (let s = 0; s < 41.6; s += leve ? 1.2 : 0.62) S.push(s);
    S.push(41.6);
    const base = [];
    for (let i = 0; i <= NT; i++) {
        // colunas concentradas nas faces dos muros radiais: quina seca, sem rampa
        const b = Math.floor(i / (NT / N));
        const f = leve ? [0, 0.10, 0.136, 0.5, 0.864, 0.90][i % 6] : [0, 0.10, 0.128, 0.24, 0.38, 0.5, 0.62, 0.76, 0.872, 0.90][i % 10];
        const t = (b + (i === NT ? 0 : f)) / N * TAU;
        for (const s of S) base.push(ponto(s, t, relevo(((t % TAU) + TAU) % TAU, s)));
    }
    const pos = [];
    const M = S.length;
    const poe = (...v) => v.forEach(p => pos.push(p.x, p.y, p.z));
    for (let i = 0; i < NT; i++) {
        for (let j = 0; j < M - 1; j++) {
            const a = base[i * M + j];
            const b = base[(i + 1) * M + j];
            const c = base[i * M + j + 1];
            const d = base[(i + 1) * M + j + 1];
            poe(a, c, b, b, c, d);
        }
        // frente do pódio e fundo
        const a = base[i * M];
        const b = base[(i + 1) * M];
        poe(a, b, a.clone().setY(-6), b, b.clone().setY(-6), a.clone().setY(-6));
        const e = base[i * M + M - 1];
        const g = base[(i + 1) * M + M - 1];
        poe(e, e.clone().setY(0), g, g, e.clone().setY(0), g.clone().setY(0));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    applyWorldUV(g, 3);
    mat.side = THREE.DoubleSide;
    const o = new THREE.Mesh(g, mat);
    o.castShadow = o.receiveShadow = true;
    return o;
}

/** O eixo longitudinal, as passagens laterais e as salas nas duas pontas. */
function criaHipogeu(mat, piso, arqueologico = true) {
    const g = new THREE.Group();
    const rnd = seeded(90);
    const pecas = [];
    const poe = (x, z, w, d, h, ry = 0) => {
        const g = caixa(w, h, d, 0, h / 2, 0);
        if (arqueologico) {
            const p = g.attributes.position;
            const desgaste = Array.from({ length: 4 }, () => rnd.range(0, 0.32));
            for (let k = 0; k < p.count; k++) if (p.getY(k) > 0.1) {
                const canto = Number(p.getX(k) > 0) + 2 * Number(p.getZ(k) > 0);
                p.setY(k, h - desgaste[canto]);
            }
            g.computeVertexNormals();
        }
        pecas.push(g.rotateY(ry).translate(x, -6, z));
    };
    for (const sign of [-1, 1]) for (const [i, distancia] of [3.28, 5.58, 7.98, 10.41, 12.99, 15.53, 18.08, 20.53].entries()) {
        const x = distancia * sign;
        const lim = Math.min(34.0, (AZ - 1.5) * Math.sqrt(Math.max(0, 1 - (x / (AX - 0.8)) ** 2)) - 0.5);
        for (let z = -lim; z < lim - 0.15;) {
            const tamanho = Math.min(2.55, lim - z);
            const centro = z + tamanho * 0.5;
            z += tamanho;
            if (i > 0 && Math.abs(centro - Math.sin(i * 2.7) * 2.0) < 1.4) continue;
            if (arqueologico && rnd() < (i < 2 ? 0.045 : 0.12)) continue;
            const variacao = noise2(x * 0.7 + 3, centro * 0.16, 0, 2);
            const h = arqueologico ? 5.12 - 2.87 * smoothstep(0.28, 0.78, variacao) - rnd() * 0.36 : 4.91 + (i % 2) * 0.12;
            const desvio = i > 3 ? sign * smoothstep(9, lim, Math.abs(centro)) * (i - 3) * 0.22 : 0;
            poe(x - desvio, centro, i === 0 ? 1.06 : 0.72, tamanho + 0.027, h);
        }
    }
    for (const l of [-1, 1]) {
        for (const x of [-5.2, 5.2]) {
            poe(x, l * 35.5, 0.9, 5.3, arqueologico ? 2.7 : 4.98);
            poe(x * 0.82, l * 37.2, 0.8, 3.2, arqueologico ? 2.8 : 4.74, -Math.sign(x) * l * 0.52);
        }
    }
    const parede = new THREE.Shape([[-2.38, 0], [-0.78, 0], [-0.78, 1.48]].map(p => new THREE.Vector2(...p)));
    parede.absarc(0, 1.48, 0.78, Math.PI, 0, true);
    for (const [x, y] of [[0.78, 0], [2.38, 0], [2.38, 2.68], [-2.38, 2.68]]) parede.lineTo(x, y);
    const arcoBaixo = new THREE.ExtrudeGeometry(parede, { depth: 0.79, bevelEnabled: false, curveSegments: 6 });
    for (const [x, z] of [[-8.7, -21.6], [8.7, 18.1], [-4.7, -9.2], [-4.7, 27.1], [4.7, -28.7], [4.7, 11.6]]) {
        pecas.push(arcoBaixo.clone().translate(x, -6, z));
    }
    const rebordo = (r, curvatura = 1) => {
        const q = new THREE.Shape();
        q.absarc(0, 0, r + 0.29, Math.PI, 0, true);
        q.absarc(0, 0, r, 0, Math.PI, false);
        return new THREE.ExtrudeGeometry(q, { depth: 0.55, bevelEnabled: false, curveSegments: 9 }).scale(1, curvatura, 1);
    };
    const nervura = rebordo(0.94);
    // As nervuras de tijolo interrompem a repetição das paredes e deixam os longos vãos visíveis.
    const vaos = arqueologico
        ? [[-6.79, -17], [9.20, 8], [11.7, 14], [11.7, 16.6], [11.7, 19.2], [-14.2, -13]]
        : [[-4.41, -28], [-4.41, -21], [-4.41, -6], [-6.79, 14], [4.41, 16], [4.41, 26], [6.79, -18],
            [6.79, -10], [9.20, 8], [11.7, 11.4], [11.7, 14], [11.7, 16.6], [11.7, 19.2], [-14.2, -13], [-14.2, -10.4]];
    for (const [x, z] of vaos) pecas.push(nervura.clone().translate(x, arqueologico ? -3.48 : -2.64, z - 0.27));
    if (!arqueologico) {
        const grande = rebordo(2.87, 0.53);
        pecas.push(grande.clone().translate(0, -3.25, -31.4), grande.clone().translate(0, -3.25, 31.4));
        for (const s of [-1, 1]) for (const z of [-31.4, 31.67]) poe(s * 2.95, z, 0.54, 0.75, 2.76);
    }
    const n = 92;
    for (let i = 0; i < n; i++) {
        const s = -1.1;
        const t = i / n * TAU;
        const p = ponto(s, t);
        if (Math.abs(p.x) < 3.3 || i % 11 === 3) continue;
        const h = arqueologico ? 5.48 - 2.2 * smoothstep(0.35, 0.83, noise2(i * 0.31, s, 0, 2)) - rnd() * 0.25 : 5.3;
        const q = normalDe(s, t);
        poe(p.x, p.z, arco(s, t) * TAU / n * 1.03, 0.68, h, Math.atan2(q.x, q.z));
    }
    const muros = new THREE.Mesh(junta(pecas, 3), mat);
    muros.castShadow = muros.receiveShadow = true;
    const fundoG = new THREE.CircleGeometry(1, 80).rotateX(-Math.PI / 2).scale(AX, 1, AZ).translate(0, -6, 0);
    applyWorldUV(fundoG, 3.2);
    const fundo = new THREE.Mesh(fundoG, piso);
    fundo.receiveShadow = true;
    const contencao = new THREE.Mesh(varre([[0, -6], [0, 0]], angulos(100), { sombra: false, uv: 3 }), mat);
    contencao.receiveShadow = true;
    g.add(muros, fundo, contencao);
    if (!arqueologico) return { g };
    // plataforma moderna numa das pontas
    const f = new THREE.Shape();
    const K = 40;
    const z0 = 23;
    const lim = Math.acos(z0 / (AZ - 0.2));
    for (let i = 0; i <= K; i++) { const t = lerp(-lim, lim, i / K); f[i ? 'lineTo' : 'moveTo'](Math.sin(t) * (AX - 0.2), -Math.cos(t) * (AZ - 0.2)); }
    f.closePath();
    const tabuado = new THREE.ExtrudeGeometry(f, { depth: 0.45, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, -0.42, 0);
    applyWorldUV(tabuado, 2.2);
    const plat = new THREE.Mesh(tabuado, pbrMaterial('weathered_brown_planks', { color: 0xc0aa8d }));
    plat.castShadow = plat.receiveShadow = true;
    const plataforma = new THREE.Group();
    const vao = Math.sin(lim) * (AX - 0.2);
    const grade = [caixa(vao * 2, 0.044, 0.05, 0, 1.01, z0), caixa(vao * 2, 0.034, 0.038, 0, 0.52, z0)];
    for (let x = -vao; x <= vao; x += vao / 6) grade.push(caixa(0.04, 1.02, 0.04, x, 0.51, z0));
    const corrimao = new THREE.Mesh(junta(grade, 2), new THREE.MeshStandardMaterial({ color: 0x484039, metalness: 0.66, roughness: 0.62 }));
    plataforma.add(plat, corrimao);
    return { g, plat: plataforma };
}

/** Maquete de um alçapão e do guincho de corda para a cena em corte. */
function criaGuinchos() {
    const conjunto = new THREE.Group();
    const madeira = pbrMaterial('weathered_brown_planks', { color: 0xbd9b6d });
    const ferro = pbrMaterial('rusty_metal_02', { color: 0x574531 });
    const pecas = [];
    for (const l of [-1, 1]) {
        pecas.push(caixa(0.15, 5.6, 0.15, l * 0.86, 2.8, -0.64));
        pecas.push(caixa(0.15, 5.6, 0.15, l * 0.86, 2.8, 0.64));
        pecas.push(caixa(0.15, 2.9, 0.14, l * 0.85, 3.9, 0).rotateZ(l * 0.14));
        pecas.push(caixa(1.92, 0.17, 0.15, 0, 5.4, l * 0.70));
    }
    pecas.push(caixa(0.16, 0.16, 1.4, 0, 5.31, 0));
    for (let i = -4; i <= 4; i++) pecas.push(caixa(0.172, 0.11, 1.37, i * 0.18, 2.87, 0));
    const roldana = new THREE.CylinderGeometry(0.19, 0.19, 0.12, 12).rotateZ(Math.PI / 2).translate(0, 5.17, 0);
    const eixo = new THREE.CylinderGeometry(0.06, 0.06, 1.98, 8).rotateZ(Math.PI / 2).translate(0, 1.0, 0.73);
    const sarilho = new THREE.CylinderGeometry(0.24, 0.24, 0.55, 12).rotateZ(Math.PI / 2).translate(0, 1.0, 0.73);
    const corda = new THREE.CylinderGeometry(0.018, 0.018, 2.28, 4).translate(0, 4.0, 0.12);
    const vises = [M4(new THREE.Vector3(-4.8, -6, -14.4)), M4(new THREE.Vector3(4.8, -6, 15.6), Math.PI)];
    conjunto.add(instancia(junta([...pecas, roldana, sarilho], 1.35), madeira, vises, true));
    conjunto.add(instancia(junta([eixo, corda], 1.25), ferro, vises));
    return conjunto;
}

function criaMato(leve) {
    const g = new THREE.Group();
    const rnd = seeded(420);
    const mapa = atlasPlantas();
    const tufo = cel => {
        const pos = [];
        const uv = [];
        const nor = [];
        const u0 = (cel % 4) / 4;
        const v0 = cel < 4 ? 0.5 : 0;
        for (let k = 0; k < 3; k++) {
            const a = k / 3 * Math.PI;
            const cx = Math.cos(a) * 0.5;
            const cz = Math.sin(a) * 0.5;
            const q = [[-1, 0], [1, 0], [1, 1], [-1, 0], [1, 1], [-1, 1]];
            for (const [s, y] of q) { pos.push(s * cx, y, s * cz); uv.push(u0 + (s + 1) / 8, v0 + y / 2); nor.push(s * cx * 0.6, 1, s * cz * 0.6); }
        }
        const b = new THREE.BufferGeometry();
        b.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        b.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        b.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
        return b;
    };
    for (const [cel, n, h, cor] of [[5, leve ? 500 : 1500, 2.6, 0xb7c49a], [7, leve ? 350 : 900, 2.0, 0xc2c890], [2, leve ? 700 : 2600, 1.0, 0xc8cf9a]]) {
        const l = [];
        for (let tenta = 0; l.length < n && tenta < n * 6; tenta++) {
            const t = rnd() * TAU;
            const s = rnd.range(0.6, 41);
            if (noise2(Math.sin(t) * 6 + cel, Math.cos(t) * 6 + s * 0.12, 0, 3) < 0.47) continue;
            const y = relevo(t, s);
            // só onde o vizinho está na mesma altura: nada de moita pendurada na quina
            if (Math.abs(relevo(t + 0.012, s) - y) > 0.9 || Math.abs(relevo(t - 0.012, s) - y) > 0.9) continue;
            const e = h * rnd.range(0.55, 1.3);
            l.push(M4(ponto(s, t, y - 0.12), rnd() * TAU, e * 0.95, e, e * 0.95));
        }
        const o = instancia(tufo(cel), new THREE.MeshLambertMaterial({ map: mapa, alphaTest: 0.38, side: THREE.DoubleSide, color: cor }), l, true);
        g.add(o);
    }
    return g;
}

function pedraAntiga() {
    const mapas = conjunto('travertine_009');
    const arm = repeteTextura(mapas.arm, 2.25);
    return travertino(new THREE.MeshStandardMaterial({
        map: repeteTextura(mapas.map, 2.25), normalMap: repeteTextura(mapas.normalMap, 2.25),
        roughnessMap: arm, aoMap: arm, roughness: 0.99, aoMapIntensity: 0.72, normalScale: new THREE.Vector2(0.88, 0.88),
        color: 0xbcb1a1
    }), 1, true);
}

function galeriasDaCavea(tijolo, reforcos) {
    const g = new THREE.Group();
    const geo = new THREE.Shape();
    const w = 4.4;
    const r = 1.38;
    const ym = 1.54;
    const h = 3.42;
    geo.moveTo(-w / 2, 0);
    geo.lineTo(-r, 0);
    geo.lineTo(-r, ym);
    geo.absarc(0, ym, r, Math.PI, 0, true);
    for (const [x, y] of [[r, 0], [w / 2, 0], [w / 2, h], [-w / 2, h]]) geo.lineTo(x, y);
    geo.closePath();
    const aberturas = junta([new THREE.ExtrudeGeometry(geo, { depth: 1.1, bevelEnabled: false, curveSegments: 8 }).translate(0, 0, -0.88),
        caixa(w, 0.16, 1.3, 0, h + 0.01, -0.33)], 2.2);
    const topo = junta([caixa(4.04, 0.04, 0.04, 0, h + 0.92, -0.46), caixa(4.04, 0.037, 0.037, 0, h + 0.48, -0.46),
        ...[-1.82, 0, 1.82].map(x => caixa(0.045, 0.93, 0.045, x, h + 0.46, -0.46))], 1.4);
    const ferro = new THREE.MeshStandardMaterial({ color: 0x48413a, metalness: 0.46, roughness: 0.68 });
    const l = [];
    const protecoes = [];
    for (const [s, y] of [[12.86, 7.15], [31.86, 20.72]]) for (let i = 0; i < N; i++) {
        const t = i / N * TAU;
        const alto = s > 20;
        if (alto && lado(t) < 0.60 || noise2(i * 0.17 + 31, s, 0, 2) < (alto ? 0.45 : 0.32)) continue;
        const n = normalDe(s, t);
        const sx = arco(s, t) * TAU / N / w * 0.96;
        const m = M4(ponto(s, t, y), Math.atan2(-n.x, -n.z), sx);
        l.push(m);
        if (alto) protecoes.push(m);
    }
    g.add(instancia(aberturas, tijolo, l, true));
    reforcos.add(instancia(topo, ferro, protecoes));
    return g;
}

function criaRuina(leve, escuro) {
    const g = new THREE.Group();
    const reforcos = new THREE.Group();
    const pedra = pedraAntiga();
    const tijolo = alvenaria([1.29, 1.01, 0.81]);
    const vaos = (s, y, filtro) => {
        const l = [];
        for (let i = 0; i < N; i++) {
            if (!filtro(i)) continue;
            l.push(encaixaVao(s, i / N * TAU, y, W, TAU / N));
        }
        return l;
    };
    // anel externo em pé, com o segundo anel logo atrás
    for (const [y, h, o] of [[0, 11.6, 0], [11.6, 11.9, 1], [23.5, 11.6, 2]]) {
        g.add(instancia(vao(h, W, o, leve), pedra, vaos(FORA, y, resta), true));
        g.add(instancia(vao(h, W, 0, leve), pedra, vaos(47.6, y, resta), true));
    }
    const temJanela = i => resta(i) && i % 2 === 1;
    g.add(instancia(atico(13.4, W, true), pedra, vaos(FORA, 35.1, temJanela), true));
    g.add(instancia(atico(13.4, W, false), pedra, vaos(FORA, 35.1, i => resta(i) && i % 2 === 0), true));
    g.add(instancia(caixa(1.11, 1.66, 0.08, 0, 0, -1.57), escuro, vaos(FORA, 35.1 + 13.4 * 0.29, temJanela)));
    // o que sobrou do lado de dentro: dois andares inteiros e pedaços do terceiro
    g.add(instancia(vao(11.6, W, 0, leve), pedra, vaos(42.2, 0, () => true), true));
    g.add(instancia(vao(11.9, W, 0, leve), pedra, vaos(42.2, 11.6, i => resta(i) || noise2(i * 0.23, 3, 0, 2) > 0.40), true));
    g.add(instancia(vao(8.5, W, 0, leve), tijolo, vaos(42.2, 23.5, i => resta(i) && noise2(i * 0.4, 8, 0, 2) > 0.42), true));
    // contrafortes de tijolo de 1807 e 1826
    const cunha = new THREE.Shape([[0, 0], [8.8, 0], [8.4, 11], [6.2, 11.6], [5.4, 23], [3.4, 23.8], [2.8, 34], [1.2, 35], [0.6, 46], [0, 46]].map(q => new THREE.Vector2(...q)));
    const geoC = new THREE.ExtrudeGeometry(cunha, { depth: 4.8, bevelEnabled: false }).translate(0, 0, -4.6);
    for (const [i, s] of [[DE - 0.5, -1], [DE + QUANTOS - 0.5, 1]]) {
        const t = i / N * TAU;
        const n = normalDe(FORA, t);
        const c = geoC.clone();
        if (s < 0) { c.scale(-1, 1, 1); const ix = c.attributes.position; for (let k = 0; k < ix.count; k += 3) for (const a of ['position', 'normal', 'uv']) { const at = c.attributes[a]; const q = at.itemSize; for (let e = 0; e < q; e++) { const v = at.array[(k + 1) * q + e]; at.array[(k + 1) * q + e] = at.array[(k + 2) * q + e]; at.array[(k + 2) * q + e] = v; } } c.computeVertexNormals(); }
        reforcos.add(instancia(c, tijolo, [M4(ponto(FORA, t), Math.atan2(n.x, n.z))], true));
    }
    g.add(criaRelevo(leve, tijolo), galeriasDaCavea(tijolo, reforcos));
    // marca no chão dos pilares que sumiram
    const cotos = [];
    for (let i = 0; i < N; i++) if (!resta(i)) { const t = (i + 0.5) / N * TAU; const n = normalDe(FORA, t); cotos.push(M4(ponto(FORA - 1, t, 0.12), Math.atan2(n.x, n.z), 2.3, 0.3, 2.3)); }
    g.add(instancia(new THREE.BoxGeometry(1, 1, 1), pedra, cotos));
    return { g, reforcos };
}

/** Blocos soltos do lado que caiu: a pedreira de Roma por quatro séculos. */
function criaEntulho() {
    const rnd = seeded(1349);
    const l = [];
    for (let i = 0; i < 620; i++) {
        const t = rnd() * TAU;
        if (lado(t) > 0.35 + rnd() * 0.3) continue;
        const s = 43 + rnd() ** 1.6 * 24;
        const e = rnd.range(0.7, 2.3);
        l.push(new THREE.Matrix4().compose(ponto(s, t, e * 0.17), new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * 0.8, rnd() * TAU, rnd() * 0.7)), new THREE.Vector3(e * 1.5, e, e)));
    }
    const lasca = new THREE.DodecahedronGeometry(0.78);
    const p = lasca.attributes.position;
    for (let i = 0; i < p.count; i++) {
        const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
        p.setXYZ(i, x * (0.8 + 0.43 * noise2(y * 64, z * 93)), y * (0.74 + 0.31 * noise2(x * 85, z * 71)), z * (0.8 + 0.35 * noise2(x * 81, y * 93)));
    }
    lasca.computeVertexNormals();
    return instancia(lasca, pedraAntiga(), l, true);
}

/** O nível medieval recobre o subsolo. As escavações que o expuseram são posteriores. */
function criaAterro() {
    const g = new THREE.Group();
    const sedimento = new THREE.CircleGeometry(1, 96).rotateX(-Math.PI / 2).scale(AX + 0.05, 1, AZ + 0.05).translate(0, -0.54, 0);
    applyWorldUV(sedimento, 2.8);
    const chao = new THREE.Mesh(sedimento, pbrMaterial('dirt_floor', { color: 0x9b8c67, normalScale: 0.88 }));
    chao.receiveShadow = true;
    const rnd = seeded(1349);
    const resto = [];
    for (let i = 0; i < 145; i++) {
        const t = rnd() * TAU;
        const s = -rnd.range(0.85, 8.2);
        const e = rnd.range(0.12, 1.03);
        resto.push(M4(ponto(s, t, -0.52 + e * 0.25), rnd() * TAU, e * 1.18, e * 0.76, e * 0.9, rnd.range(-0.4, 0.4)));
    }
    g.add(chao, instancia(new THREE.DodecahedronGeometry(0.68), pedraAntiga(), resto, true));
    return g;
}

function arcoTriunfal() {
    const f = new THREE.Shape([[-12.8, 0], [12.8, 0], [12.8, 21], [-12.8, 21]].map(q => new THREE.Vector2(...q)));
    for (const [x, r, h] of [[0, 3.25, 8.2], [-8, 1.7, 5.7], [8, 1.7, 5.7]]) {
        const p = new THREE.Path();
        p.moveTo(x - r, 0.01); p.lineTo(x - r, h); p.absarc(x, h, r, Math.PI, 0, true); p.lineTo(x + r, 0.01); p.closePath();
        f.holes.push(p);
    }
    const l = [new THREE.ExtrudeGeometry(f, { depth: 7.4, bevelEnabled: false, curveSegments: 10 }).translate(0, 0, -3.7), caixa(26.8, 0.9, 8.6, 0, 14.2, 0), caixa(26.4, 0.7, 8.2, 0, 21, 0)];
    for (const x of [-12, -4.6, 4.6, 12]) for (const z of [-4.3, 4.3]) l.push(new THREE.CylinderGeometry(0.46, 0.54, 8.6, 12).translate(x, 7.6, z), caixa(1.4, 3.2, 1.4, x, 1.6, z), caixa(1.3, 1, 1.3, x, 12.4, z), caixa(1.1, 3.4, 1.1, x, 16.4, z));
    const o = new THREE.Mesh(junta(l, 3.2), travertino(tom(pbrMaterial('plastered_wall_04'), 2.0, 1.75, 1.4), 1));
    o.castShadow = o.receiveShadow = true;
    return o;
}

/* ---------------------------------------------------------------- obra */

function criaObra() {
    const g = new THREE.Group();
    const rnd = seeded(72);
    const m = pbrMaterial('weathered_brown_planks', { color: 0xa88760 });
    const pau = new THREE.CylinderGeometry(0.11, 0.13, 1, 6).translate(0, 0.5, 0);
    const paus = [];
    const tabuas = [];
    for (let i = 20; i < 62; i++) {
        const alto = i < 34 ? 37 : 26;
        const t = (i - 0.5) / N * TAU;
        const n = normalDe(FORA, t);
        const ry = Math.atan2(n.x, n.z);
        for (const s of [FORA + 1.3, FORA + 3.4]) paus.push(M4(ponto(s, t, 0), ry, 1, alto + rnd.range(-1, 2), 1));
        for (let y = 5.5; y < alto; y += 5.4) {
            tabuas.push(M4(ponto(FORA + 2.35, t + TAU / N / 2, y), Math.atan2(normalDe(FORA, t + TAU / N / 2).x, normalDe(FORA, t + TAU / N / 2).z), 7.4, 0.12, 2.3));
            const a = ponto(FORA + 3.4, t, y - 5);
            const b = ponto(FORA + 3.4, t + TAU / N, y);
            const d = b.clone().sub(a);
            if (i % 2) paus.push(new THREE.Matrix4().compose(a, new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()), new THREE.Vector3(0.8, d.length(), 0.8)));
        }
    }
    g.add(instancia(pau, m, paus, true), instancia(new THREE.BoxGeometry(1, 1, 1), m, tabuas, true));
    // guindaste de roda: cavalete, lança e a roda em que os homens caminham
    const haste = (a, b, r) => { const A = new THREE.Vector3(...a); const d = new THREE.Vector3(...b).sub(A); return new THREE.CylinderGeometry(r, r, d.length(), 7).translate(0, d.length() / 2, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate(...a); };
    const pecas = [haste([-2.4, 0, 0], [0, 19, 9], 0.24), haste([2.4, 0, 0], [0, 19, 9], 0.24), haste([0, 19, 9], [0, 0, -9], 0.05), haste([0, 19, 9], [0, 7, 9], 0.04), new THREE.TorusGeometry(2.6, 0.14, 6, 26).rotateY(Math.PI / 2).translate(-2.0, 2.8, 0.4), new THREE.TorusGeometry(2.6, 0.14, 6, 26).rotateY(Math.PI / 2).translate(-3.4, 2.8, 0.4)];
    for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; pecas.push(caixa(1.5, 0.08, 0.3).rotateX(a).translate(-2.7, 2.8 + Math.cos(a) * 2.55, 0.4 + Math.sin(a) * 2.55)); }
    for (let i = 0; i < 4; i++) pecas.push(haste([-2.0, 2.8 - 2.5 * Math.cos(i * Math.PI / 4), 0.4 - 2.5 * Math.sin(i * Math.PI / 4)], [-2.0, 2.8 + 2.5 * Math.cos(i * Math.PI / 4), 0.4 + 2.5 * Math.sin(i * Math.PI / 4)], 0.07));
    const guind = [];
    for (const i of [24, 38, 50, 66, 4]) { const t = i / N * TAU; const q = normalDe(FORA, t); guind.push(M4(ponto(FORA + 13, t), Math.atan2(-q.x, -q.z), 1.15, 1.15, 1.15)); }
    for (const i of [10, 30, 55, 72]) { const t = i / N * TAU; const q = normalDe(20, t); guind.push(M4(ponto(22, t, 13.6), Math.atan2(q.x, q.z), 0.8, 0.8, 0.8)); }
    g.add(instancia(junta(pecas, 2), m, guind, true));
    const pedra = travertino(tom(pbrMaterial('plastered_wall_04'), 2.05, 1.72, 1.26));
    const blocos = [];
    for (let i = 0; i < 260; i++) { const t = rnd() * TAU; const s = FORA + rnd.range(7, 22); const k = rnd.int(1, 3); for (let y = 0; y < k; y++) blocos.push(M4(ponto(s, t, 0.5 + y * 0.98), t + rnd.range(-0.2, 0.2), rnd.range(1.6, 2.5), 0.95, 1.2)); }
    g.add(instancia(new THREE.BoxGeometry(1, 1, 1), pedra, blocos, true));
    return g;
}

/* ---------------------------------------------------------------- fogo */

function criaFogo(chamaM, tempo) {
    const g = new THREE.Group();
    const rnd = seeded(217);
    const linguas = [];
    for (let i = 0; i < 90; i++) { const t = rnd.range(1.6, 5.2); linguas.push(M4(ponto(rnd.range(41, 49), t, rnd.range(37, 45)))); }
    const chamas = new THREE.InstancedMesh(new THREE.PlaneGeometry(12, 20), chamaM, linguas.length);
    linguas.forEach((m, i) => chamas.setMatrixAt(i, m));
    chamas.frustumCulled = false;
    chamas.renderOrder = 3;
    const n = 90;
    const fumo = new THREE.InstancedBufferGeometry();
    const q = new THREE.PlaneGeometry(1, 1);
    fumo.index = q.index;
    fumo.setAttribute('position', q.attributes.position);
    fumo.setAttribute('uv', q.attributes.uv);
    const d = [];
    for (let i = 0; i < n; i++) { const p = ponto(rnd.range(38, 49), rnd.range(1.6, 5.2), rnd()); d.push(p.x, p.y, p.z, rnd()); }
    fumo.setAttribute('iDado', new THREE.InstancedBufferAttribute(new Float32Array(d), 4));
    fumo.instanceCount = n;
    const m = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, uniforms: { uT: tempo },
        vertexShader: `attribute vec4 iDado; uniform float uT; varying vec2 vU; varying float vK; varying float vS;
            void main() {
                vU = uv; vS = iDado.w;
                float k = fract(iDado.y + uT * 0.045);
                vK = k;
                vec3 c = vec3(iDado.x, 42.0 + k * 74.0, iDado.z) + vec3(38.0, 0.0, 20.0) * k * k;
                vec4 v = viewMatrix * modelMatrix * vec4(c, 1.0);
                v.xy += position.xy * mix(14.0, 54.0, k);
                gl_Position = projectionMatrix * v;
            }`,
        fragmentShader: `varying vec2 vU; varying float vK; varying float vS; uniform float uT; ${GLSL_NOISE}
            void main() {
                vec2 p = vU * 2.0 - 1.0;
                float n = gfxFbm(p * 1.7 + vS * 40.0 + vec2(0.0, -uT * 0.12));
                float a = (1.0 - smoothstep(0.15, 1.0, length(p) + (n - 0.5) * 1.1)) * smoothstep(0.0, 0.10, vK) * (1.0 - smoothstep(0.45, 1.0, vK));
                vec3 c = mix(vec3(0.012, 0.010, 0.009), vec3(0.105, 0.098, 0.094), n * 0.7 + vK * 0.4);
                c += vec3(1.0, 0.30, 0.06) * (1.0 - smoothstep(0.0, 0.16, vK)) * n * 0.9;
                gl_FragColor = vec4(c, a * 0.86);
            }`
    });
    const f = new THREE.Mesh(fumo, m);
    f.frustumCulled = false;
    f.renderOrder = 4;
    g.add(chamas, f);
    return g;
}

/* ---------------------------------------------------------------- fórum de César */

/** Tribuna de César em coordenadas do anfiteatro: [x, altura, z]. */
export const TRIBUNA = [17.2, 2.9, 0];

function criaForum(uni, tier, sol) {
    const g = new THREE.Group();
    const madeira = pbrMaterial('weathered_brown_planks', { color: 0xc2a27c, side: THREE.DoubleSide });
    const laje = pbrMaterial('slate_floor_02', { color: 0xc9bda6 });
    const chao = new THREE.PlaneGeometry(190, 230).rotateX(-Math.PI / 2).translate(0, 0.02, 0);
    applyWorldUV(chao, 4);
    const pc = new THREE.Mesh(chao, laje);
    pc.receiveShadow = true;
    // arena baixa de madeira, sem fosso e sem toldo
    const S0 = -9;
    const AREIA = new THREE.CircleGeometry(1, 80).rotateX(-Math.PI / 2).scale(AX + S0, 1, AZ + S0).translate(0, 0.06, 0);
    applyWorldUV(AREIA, 2.6);
    const areia = new THREE.Mesh(AREIA, sobToldo(pbrMaterial('sand_01', { color: 0xe9cda6, normalScale: 0.42 }), { direcao: sol.direcao, velario: { value: 0 } }, 'areia-forum', { cor: `${AREIA_FINA}
        diffuseColor.rgb *= 0.86 + 0.24 * gfxFbm(vAr.xz * 0.16);` }));
    areia.receiveShadow = true;
    const P = [[S0, 0], [S0, 1.9], [S0 + 0.9, 1.9]];
    const filas = [];
    let s = S0 + 0.9;
    let y = 1.9;
    for (let i = 0; i < 11; i++) { y += 0.42; P.push([s, y]); filas.push({ s: s + 0.42, y, d: 0.8, h: 0.42, classe: i < 3 ? 0 : i < 7 ? 1 : 2 }); s += 0.8; P.push([s, y]); }
    P.push([s, 0]);
    const arq = new THREE.Mesh(varre(P, angulos(150, [Math.PI / 2 - 0.09, Math.PI / 2 + 0.09]), { uv: 1.7 }), madeira);
    arq.castShadow = arq.receiveShadow = true;
    const gente = criaGente(filas, { direcao: sol.direcao, velario: { value: 0 } }, uni, tier, p => p.x > 0 && Math.abs(p.z) < 6.6);
    g.userData.nivelPublico = gente.nivel;
    // tribuna de César
    const [tx, ty, tz] = TRIBUNA;
    const t = [caixa(5, ty, 7, tx + 1.4, ty / 2, tz)];
    for (const z of [-3.2, 3.2]) t.push(new THREE.CylinderGeometry(0.11, 0.11, 3.6, 8).translate(tx - 0.8, ty + 1.8, z), new THREE.CylinderGeometry(0.11, 0.11, 3.6, 8).translate(tx + 3.6, ty + 1.8, z));
    const trib = new THREE.Mesh(junta(t, 1.7), madeira);
    trib.castShadow = trib.receiveShadow = true;
    const panoM = new THREE.MeshStandardMaterial({ color: 0x74211a, roughness: 0.95, side: THREE.DoubleSide });
    const cai = new THREE.PlaneGeometry(7, 2.3, 60, 1).rotateY(-Math.PI / 2).translate(tx - 1.2, ty - 1.2, tz);
    const cp = cai.attributes.position;
    for (let i = 0; i < cp.count; i++) cp.setX(i, cp.getX(i) + 0.07 * Math.sin(cp.getZ(i) * 9));
    cai.computeVertexNormals();
    const teto = new THREE.PlaneGeometry(5.2, 7.4, 8, 20).rotateX(-Math.PI / 2).translate(tx + 1.4, ty + 3.6, tz);
    const tp = teto.attributes.position;
    for (let i = 0; i < tp.count; i++) tp.setY(i, tp.getY(i) - 0.35 * Math.sin(Math.PI * clamp((tp.getZ(i) + 3.7) / 7.4)) + 0.04 * Math.sin(tp.getX(i) * 4));
    teto.computeVertexNormals();
    // cortina de fundo e laterais: a tribuna é um camarote fechado
    const cortina = (larg, x, z, ry) => {
        const c = new THREE.PlaneGeometry(larg, 3.7, Math.round(larg * 14), 6);
        const q = c.attributes.position;
        for (let i = 0; i < q.count; i++) q.setZ(i, 0.09 * Math.sin(q.getX(i) * 8.4) + 0.05 * Math.sin(q.getX(i) * 19 + q.getY(i)));
        c.rotateY(ry).translate(x, ty + 1.8, z);
        c.computeVertexNormals();
        return c;
    };
    const dossel = [cortina(6.8, tx + 1.0, tz, -Math.PI / 2), cortina(1.9, tx + 0.1, tz - 3.3, 0), cortina(1.9, tx + 0.1, tz + 3.3, Math.PI), cai, teto].map(q => { const o = new THREE.Mesh(q, panoM); o.castShadow = o.receiveShadow = true; return o; });
    // pórticos dos dois lados e o templo ao fundo
    const pedra = travertino(tom(pbrMaterial('plastered_wall_04'), 2.0, 1.72, 1.32));
    const colG = junta([new THREE.CylinderGeometry(0.62, 0.74, 10, 16).translate(0, 5.6, 0), caixa(1.9, 0.6, 1.9, 0, 0.3, 0), new THREE.CylinderGeometry(0.95, 0.66, 1.1, 12).translate(0, 11, 0), caixa(2, 0.3, 2, 0, 11.7, 0)], 2.6);
    const colunas = [];
    const corpos = [];
    for (const l of [-1, 1]) {
        for (let z = -58; z <= 58; z += 5.2) colunas.push(M4(new THREE.Vector3(l * 41, 0.9, z)));
        corpos.push(caixa(11, 0.9, 122, l * 45, 0.45, 0), caixa(2.4, 1.6, 121, l * 41, 13.6, 0), caixa(10.5, 0.7, 122, l * 45, 14.7, 0), caixa(1.4, 13, 120, l * 49.4, 7, 0), caixa(8, 6, 118, l * 46.5, 18, 0));
    }
    const zT = -78;
    for (let i = 0; i < 8; i++) corpos.push(caixa(30 - i * 0.5, 0.55, 30 - i * 1.1, 0, 0.27 + i * 0.55, zT - i * 0.4));
    for (let x = -12; x <= 12; x += 4.8) colunas.push(M4(new THREE.Vector3(x, 4.4, zT + 9), 0, 1.15, 1.15, 1.15));
    for (let z = 4; z > -14; z -= 5) for (const x of [-12, 12]) colunas.push(M4(new THREE.Vector3(x, 4.4, zT + z), 0, 1.15, 1.15, 1.15));
    corpos.push(caixa(18, 14, 17, 0, 11, zT - 5), caixa(28, 2, 25, 0, 19, zT - 2));
    const fr = new THREE.Shape([new THREE.Vector2(-14.6, 0), new THREE.Vector2(14.6, 0), new THREE.Vector2(0, 5.4)]);
    corpos.push(new THREE.ExtrudeGeometry(fr, { depth: 26, bevelEnabled: false }).translate(0, 20, zT - 15));
    const casa = new THREE.Mesh(junta(corpos, 3.2), pedra);
    casa.castShadow = casa.receiveShadow = true;
    g.add(pc, areia, arq, gente.grupo, trib, ...dossel, instancia(colG, pedra, colunas, true), casa);
    return g;
}

/* ---------------------------------------------------------------- montagem */

/** Só o fórum e a arena de madeira: o duelo não espera pelas outras épocas. */
export function montaForum(stage, arena) {
    if (arena.extra.forum) return;
    const g = criaForum(arena.materiais.uni, stage.tier, arena.materiais.sol);
    g.visible = false;
    arena.extra.forum = g;
    arena.grupo.add(g);
}

/** Constrói as épocas aos poucos: `respira` devolve o controle ao navegador entre os blocos. */
export async function criaEpocas(stage, tempo, arena, respira) {
    const leve = stage.tier === 'low';
    const { escuro, chamaM } = arena.materiais;
    const E = arena.extra;
    const guarda = (k, g) => { g.visible = false; E[k] = g; arena.grupo.add(g); };
    const { g: ruina, reforcos } = criaRuina(leve, escuro);
    guarda('ruina', ruina);
    const hipPiso = pbrMaterial('dirt_floor', { color: 0xb09c80 });
    const hipMuro = alvenaria([1.18, 0.90, 0.67]);
    const presente = criaHipogeu(hipMuro, hipPiso);
    const corte = criaHipogeu(alvenaria([1.33, 1.01, 0.78]), hipPiso, false);
    corte.g.add(criaGuinchos());
    guarda('hipogeu', corte.g);
    await respira();
    const mato = new THREE.Group();
    mato.add(criaMato(leve), criaEntulho(), criaAterro(), criaMetaSudans(tempo, 'ruina', pedraAntiga()),
        criaCasas({ semente: 1349, quantos: leve ? 122 : 340, de: 151, ate: 465, medieval: true }));
    guarda('mato', mato);
    await respira();
    const moderna = new THREE.Group();
    const arcoC = arcoTriunfal();
    arcoC.position.set(-52, 0, 146);
    arcoC.rotation.y = -0.35;
    moderna.add(criaCasas({ semente: 2026, quantos: leve ? 420 : 1500, moderna: true, de: 185, ate: 980 }),
        presente.g, presente.plat, reforcos, criaMetaSudans(tempo, 'fundacao', pedraAntiga()));
    guarda('moderna', moderna);
    guarda('arcoC', arcoC);
    await respira();
    guarda('obra', criaObra());
    guarda('fogo', criaFogo(chamaM, tempo));
    await respira();
    montaForum(stage, arena);
}
