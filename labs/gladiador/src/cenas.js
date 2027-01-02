/**
 * Gladiador · cenários da vida de César.
 *
 * Cada construtor devolve { grupo, atualiza?, agua? }. A origem é o lugar da conversa: piso em y = 0, atores em
 * volta de (0, 0) e câmera do lado +z. Só o cenário em uso fica visível; todos são montados uma vez.
 *
 * As plantas são reconstituições livres. A cúria segue a proporção da Cúria Júlia (25 × 18 m, três degraus
 * de bancos de cada lado), a ponte do Reno segue a descrição de César em De Bello Gallico 4.17 (pares de
 * estacas inclinadas contra e a favor da corrente) e a paliçada de Alésia, o livro 7.72.
 */
import * as THREE from 'three';
import { applyWorldUV, clamp, fbm2, GLSL_NOISE, lerp, seeded, smoothstep, TAU } from '../../shared/gfx/core.js';
import { loadModel, pbrMaterial } from '../../shared/gfx/assets.js';
import { createOcean } from '../../shared/gfx/ocean.js';
import { caixa, criaCasas, instancia, junta, M4 } from './arena.js?v=2';
import { conjunto, repeteTextura } from './texturas.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const malha = (g, m, sombra = true) => { const o = new THREE.Mesh(g, m); o.castShadow = sombra; o.receiveShadow = true; return o; };

/* ---------------------------------------------------------------- peças comuns */

let pedraM;
/** Mármore branco levemente quente, com veio calculado em metros. */
function marmore(cor = 0xd8d0c2, chave = 'branco') {
    const t = conjunto('travertine_009');
    const m = new THREE.MeshStandardMaterial({ color: cor, roughness: 0.62, normalMap: repeteTextura(t.normalMap, 1), normalScale: new THREE.Vector2(0.22, 0.22) });
    m.onBeforeCompile = s => {
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vM;').replace('#include <project_vertex>', `#include <project_vertex>
            vec4 pm = vec4(transformed, 1.0);
            #ifdef USE_INSTANCING
                pm = instanceMatrix * pm;
            #endif
            vM = (modelMatrix * pm).xyz;`);
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vM;\n${GLSL_NOISE}`).replace('#include <color_fragment>', `#include <color_fragment>
            vec2 mp = vec2(vM.x + vM.z * 0.7, vM.y + vM.z * 0.3);
            vec2 torce = vec2(gfxFbm(mp * 0.9), gfxFbm(mp * 0.9 + 5.2));
            float nuvem = gfxFbm(mp * vec2(0.7, 1.5) + torce * 2.4);
            diffuseColor.rgb *= mix(0.74, 1.08, smoothstep(0.25, 0.62, nuvem));
            diffuseColor.rgb *= mix(vec3(1.0), vec3(0.72, 0.64, 0.53), 0.55 * smoothstep(0.46, 0.78, gfxFbm(vec2((vM.x + vM.z) * 3.1, vM.y * 0.5))));`);
    };
    m.customProgramCacheKey = () => `gladiador-marmore-${chave}`;
    return m;
}

/** Coluna canelada com êntase. Capitel em duas fileiras de folhas. Altura 1 = base + fuste + capitel. */
function coluna(altura, raio, leve) {
    const lados = leve ? 40 : 96;
    const fuste = new THREE.CylinderGeometry(1, 1, altura * 0.80, lados, 12, true).translate(0, altura * 0.46, 0);
    const p = fuste.attributes.position;
    for (let i = 0; i < p.count; i++) {
        const a = Math.atan2(p.getX(i), p.getZ(i));
        const v = clamp((p.getY(i) - altura * 0.06) / (altura * 0.80), 0, 1);
        const r = raio * (1 - 0.15 * v ** 1.7) * (1 - 0.055 * Math.abs(Math.cos(a * 12)) ** 0.7);
        p.setX(i, Math.sin(a) * r);
        p.setZ(i, Math.cos(a) * r);
    }
    fuste.computeVertexNormals();
    const pecas = [fuste,
        caixa(raio * 2.7, altura * 0.022, raio * 2.7, 0, altura * 0.011, 0),
        new THREE.TorusGeometry(raio * 1.10, raio * 0.17, 10, 36).rotateX(Math.PI / 2).translate(0, altura * 0.034, 0),
        new THREE.TorusGeometry(raio * 1.02, raio * 0.11, 10, 36).rotateX(Math.PI / 2).translate(0, altura * 0.054, 0),
        new THREE.CylinderGeometry(raio * 1.16, raio * 0.84, altura * 0.115, 28).translate(0, altura * 0.917, 0),
        caixa(raio * 2.6, altura * 0.024, raio * 2.6, 0, altura * 0.988, 0)];
    for (const [fila, y, r, n] of [[0, 0.885, 0.97, 10], [1, 0.925, 1.07, 10]]) for (let i = 0; i < n; i++) {
        const f = new THREE.PlaneGeometry(raio * 0.62, altura * 0.072, 4, 6);
        const q = f.attributes.position;
        for (let k = 0; k < q.count; k++) {
            const v = q.getY(k) / (altura * 0.072) + 0.5;
            q.setX(k, q.getX(k) * (1 - 0.55 * v ** 3));
            q.setZ(k, raio * (r + 0.42 * v ** 3) - 0.3 * Math.abs(q.getX(k)));
            q.setY(k, q.getY(k) - altura * 0.014 * smoothstep(0.75, 1, v));
        }
        f.computeVertexNormals();
        pecas.push(f.rotateY((i + fila * 0.5) / n * TAU).translate(0, altura * y, 0));
    }
    return junta(pecas, 1.6);
}

function chaoOndulado(largura, fundo, n, altura, escala) {
    const g = new THREE.PlaneGeometry(largura, fundo, n, n).rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, altura(p.getX(i), p.getZ(i)));
    g.computeVertexNormals();
    applyWorldUV(g, escala);
    return g;
}

/** Tufos de capim em lâminas curvas. `onde` devolve [x, y, z] ou null. */
function capim(quantos, onde, cor = [0.115, 0.125, 0.038], alto = 0.42) {
    const l = [];
    const r = seeded(91);
    for (let i = 0; i < 9; i++) {
        const f = new THREE.PlaneGeometry(0.014, 1, 1, 4).translate(0, 0.5, 0);
        const q = f.attributes.position;
        for (let k = 0; k < q.count; k++) { const v = q.getY(k); q.setX(k, q.getX(k) * (1 - v * 0.9)); q.setZ(k, 0.34 * v * v); }
        l.push(f.scale(1, 0.55 + r() * 0.5, 1).rotateY(r() * TAU).translate((r() - 0.5) * 0.16, 0, (r() - 0.5) * 0.16));
    }
    const g = junta(l, 1);
    const n = g.attributes.normal;
    for (let i = 0; i < n.count; i++) n.setXYZ(i, n.getX(i) * 0.3, 0.95, n.getZ(i) * 0.3);
    const mats = [];
    const cores = [];
    while (mats.length < quantos) {
        const o = onde(r);
        if (!o) continue;
        const e = alto * (0.6 + r() * 0.8);
        mats.push(M4(V(...o), r() * TAU, e * 1.4, e, e * 1.4));
        const s = 0.7 + r() * 0.7;
        cores.push(new THREE.Color(cor[0] * s * (0.8 + r() * 0.8), cor[1] * s, cor[2] * s));
    }
    const o = instancia(g, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.9 }), mats);
    cores.forEach((c, i) => o.setColorAt(i, c));
    return o;
}

/** Morros ao longe, em anel, com a base escondida atrás do plano principal. */
function morros(raio, alto, cor, semente) {
    const N = 160;
    const pos = [], I = [];
    for (let j = 0; j <= 6; j++) for (let i = 0; i <= N; i++) {
        const a = i / N * TAU;
        const v = j / 6;
        const h = fbm2(Math.cos(a) * 3.2 + 9, Math.sin(a) * 3.2 + semente, 5) ** 1.5 * alto * 2.0;
        const r = raio * (1 + v * 0.5);
        pos.push(Math.sin(a) * r, -2 + h * Math.sin(v * Math.PI * 0.5), Math.cos(a) * r);
    }
    for (let j = 0; j < 6; j++) for (let i = 0; i < N; i++) { const k = j * (N + 1) + i; I.push(k, k + 1, k + N + 1, k + 1, k + N + 2, k + N + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(I);
    g.computeVertexNormals();
    applyWorldUV(g, 26);
    return malha(g, pbrMaterial('aerial_grass_rock', { color: cor, side: THREE.DoubleSide }), false);
}

function fogueira(chama, x, z) {
    const g = new THREE.Group();
    const lenha = [];
    for (let i = 0; i < 9; i++) { const a = i / 9 * TAU; lenha.push(new THREE.CylinderGeometry(0.045, 0.06, 0.95, 8).rotateZ(1.02).translate(-0.27, 0.22, 0).rotateY(a)); }
    g.add(malha(junta(lenha, 0.7), pbrMaterial('bark_brown_02', { color: 0x6b5140 })));
    loadModel('stone_fire_pit').then(o => { o.scale.setScalar(1.15); g.add(o); }, () => {});
    const c = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.62, 1.05), chama, 4);
    [[0, 0.62, 0], [0.13, 0.50, 0.1], [-0.15, 0.53, 0.06], [0.02, 0.47, -0.15]].forEach((q, i) => c.setMatrixAt(i, M4(V(q[0] + x, q[1], q[2] + z))));
    c.frustumCulled = false;
    c.position.set(-x, 0, -z);
    const luz = new THREE.PointLight(0xff9a50, 13, 17, 1.8);
    luz.position.y = 0.95;
    g.add(c, luz);
    g.position.set(x, 0, z);
    g.userData.luz = luz;
    return g;
}

function ceuAberto(grupo, leve) {
    const casas = criaCasas({ semente: 44, quantos: leve ? 260 : 800, de: 62, ate: 420 });
    grupo.add(casas);
}

/* ---------------------------------------------------------------- fórum */

/** Praça do Fórum: templo ao fundo, basílica à esquerda, rostra com os esporões dos navios à direita. */
function forum({ leve }) {
    const g = new THREE.Group();
    const branco = pedraM ??= marmore();
    const travertino = pbrMaterial('slate_floor_02', { color: 0xd6c8ac, normalScale: 0.9 });
    const chao = new THREE.PlaneGeometry(260, 260).rotateX(-Math.PI / 2);
    applyWorldUV(chao, 3.4);
    g.add(malha(chao, travertino, false));

    const templo = new THREE.Group();
    templo.position.set(4, 0, -25);
    const H = 11;
    const podio = [caixa(21, 3.2, 26, 0, 1.6, -11), caixa(21.7, 0.35, 26.7, 0, 3.05, -11), caixa(21.7, 0.5, 26.7, 0, 0.25, -11)];
    for (let i = 0; i < 12; i++) podio.push(caixa(15, 3.2 / 12, 0.36, 0, 3.2 - (i + 0.5) * 3.2 / 12, 2.0 + 0.18 + i * 0.36));
    for (const l of [-1, 1]) podio.push(caixa(2.0, 3.2, 4.6, l * 8.6, 1.6, 4.2));
    templo.add(malha(junta(podio, 2.4), branco));
    const cols = [];
    for (let i = 0; i < 6; i++) cols.push(M4(V(-8.75 + i * 3.5, 3.2, 0.9)));
    for (let k = 1; k < 6; k++) for (const l of [-1, 1]) cols.push(M4(V(l * 8.75, 3.2, 0.9 - k * 3.6)));
    templo.add(instancia(coluna(H, 0.62, leve), branco, cols, true));
    const alto = [caixa(19.4, 1.0, 24, 0, 3.2 + H + 0.5, -10.4), caixa(19.8, 0.9, 24.4, 0, 3.2 + H + 1.45, -10.4), caixa(20.9, 0.36, 25.4, 0, 3.2 + H + 2.1, -10.4)];
    for (let i = 0; i < 46; i++) alto.push(caixa(0.22, 0.26, 0.24, -10.0 + i * 20 / 45, 3.2 + H + 1.82, 1.95));
    const frontao = new THREE.Shape([new THREE.Vector2(-10.4, 0), new THREE.Vector2(10.4, 0), new THREE.Vector2(0, 4.1)]);
    alto.push(new THREE.ExtrudeGeometry(frontao, { depth: 24, bevelEnabled: false }).translate(0, 3.2 + H + 2.28, -22.8));
    for (const l of [-1, 1]) alto.push(caixa(11.3, 0.42, 25.6).rotateZ(-l * 0.376).translate(l * 5.25, 3.2 + H + 4.55, -10.4));
    alto.push(caixa(14, H, 17, 0, 3.2 + H / 2, -13.2));
    templo.add(malha(junta(alto, 2.4), branco));
    const porta = pbrMaterial('dark_wooden_planks', { color: 0x8a6a48 });
    templo.add(malha(junta([caixa(3.6, 7, 0.2, 0, 6.7, -4.62)], 1.5), porta));
    const telha = pbrMaterial('clay_roof_tiles_02', { color: 0xc98f68 });
    const aguas = [];
    for (const l of [-1, 1]) aguas.push(caixa(11.5, 0.16, 25.9).rotateZ(-l * 0.376).translate(l * 5.28, 3.2 + H + 4.86, -10.4));
    templo.add(malha(junta(aguas, 2.2), telha));
    // acrotérios e as duas estátuas do alto da escada
    g.add(templo);

    // basílica: dois andares de arcadas retas
    const bas = new THREE.Group();
    bas.position.set(-24, 0, -10);
    bas.rotation.y = Math.PI / 2;
    const c1 = [];
    const c2 = [];
    for (let i = 0; i < 13; i++) { c1.push(M4(V(-24 + i * 4, 0.6, 0))); c2.push(M4(V(-24 + i * 4, 8.1, 0), 0, 0.8, 0.8, 0.8)); }
    const fina = coluna(6.4, 0.42, true);
    bas.add(instancia(fina, branco, c1, true), instancia(fina, branco, c2, true));
    bas.add(malha(junta([caixa(52, 0.6, 9, 0, 0.3, -3.6), caixa(51, 1.1, 1.3, 0, 7.55, 0), caixa(51, 0.9, 1.1, 0, 13.65, 0), caixa(52, 0.3, 1.8, 0, 14.2, 0), caixa(50, 14, 0.8, 0, 7, -8)], 2.4), branco));
    const t2 = new THREE.BoxGeometry(52, 0.2, 10.5).rotateX(0.24).translate(0, 15.4, -4.4);
    applyWorldUV(t2, 2.2);
    bas.add(malha(t2, telha));
    g.add(bas);

    // rostra
    const ro = new THREE.Group();
    ro.position.set(13.5, 0, -5.5);
    ro.rotation.y = -0.62;
    ro.add(malha(junta([caixa(11, 2.6, 5, 0, 1.3, -2.5), caixa(11.5, 0.3, 5.5, 0, 2.5, -2.5), caixa(11.4, 0.36, 5.3, 0, 0.18, -2.5)], 2.0), branco));
    const bronze = new THREE.MeshStandardMaterial({ color: 0x8c6a3a, metalness: 1, roughness: 0.42 });
    const bico = [];
    for (let i = 0; i < 5; i++) {
        const o = new THREE.ConeGeometry(0.34, 1.35, 4, 6).rotateY(Math.PI / 4).scale(0.62, 1, 1).rotateX(Math.PI / 2).translate(-4 + i * 2, 1.35, 0.55);
        bico.push(o, caixa(0.10, 0.10, 1.5, -4 + i * 2, 1.35, 0.5), caixa(0.5, 0.06, 1.0, -4 + i * 2, 1.5, 0.35), caixa(0.5, 0.06, 1.0, -4 + i * 2, 1.2, 0.35));
    }
    ro.add(malha(junta(bico, 1), bronze));
    g.add(ro);
    ceuAberto(g, leve);
    return { grupo: g };
}

/* ---------------------------------------------------------------- cúria */

/** Salão com bancos em degraus nos dois lados, piso de mármores coloridos e uma abertura no teto por onde entra o sol. */
function curia({ leve }) {
    const g = new THREE.Group();
    const L = 17, C = 25, H = 15;
    const piso = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.34 });
    piso.onBeforeCompile = s => {
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position.xz;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vP;\n${GLSL_NOISE}`).replace('#include <color_fragment>', `#include <color_fragment>
            // opus sectile: quadro, moldura e disco alternando giallo antico, pavonazzetto e pórfiro
            vec2 c = vP / 1.5;
            vec2 id = floor(c);
            vec2 q = abs(fract(c) - 0.5);
            float par = mod(id.x + id.y, 2.0);
            float caixaQ = max(q.x, q.y);
            float disco = length(q);
            float veio = gfxFbm(vP * 3.0 + gfxHash(id) * 19.0 + gfxFbm(vP * 2.0) * 2.5);
            vec3 giallo = mix(vec3(0.27, 0.145, 0.045), vec3(0.42, 0.27, 0.11), veio);
            vec3 pavo = mix(vec3(0.17, 0.115, 0.10), vec3(0.43, 0.38, 0.31), smoothstep(0.24, 0.58, veio));
            vec3 porf = mix(vec3(0.060, 0.012, 0.014), vec3(0.115, 0.030, 0.030), gfxNoise(vP * 90.0));
            vec3 verde = mix(vec3(0.020, 0.032, 0.022), vec3(0.065, 0.085, 0.055), veio);
            vec3 cor = par > 0.5 ? mix(mix(pavo, giallo, step(caixaQ, 0.36)), porf, step(disco, 0.27)) : mix(mix(pavo, verde, step(caixaQ, 0.36)), giallo, step(q.x + q.y, 0.34));
            float rejunte = smoothstep(0.488, 0.496, caixaQ);
            diffuseColor.rgb = cor * (1.0 - 0.6 * rejunte) * (0.86 + 0.2 * gfxFbm(vP * 0.6));
            float gasto = gfxFbm(vP * 1.7);`).replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
            roughnessFactor = 0.26 + 0.34 * smoothstep(0.3, 0.7, gasto) + 0.3 * rejunte;`);
    };
    const p = new THREE.PlaneGeometry(L, C).rotateX(-Math.PI / 2);
    g.add(malha(p, piso, false));

    const branco = marmore(0xa89c88, 'curia');
    const bancos = [];
    for (const l of [-1, 1]) for (let i = 0; i < 3; i++) bancos.push(caixa(1.45, 0.42 * (i + 1), C - 5, l * (L / 2 - 4.35 + 0.72 + i * 1.45), 0.21 * (i + 1), 1));
    bancos.push(caixa(7, 0.45, 3.4, 0, 0.225, -C / 2 + 2.4), caixa(6, 0.45, 2.6, 0, 0.675, -C / 2 + 2.0));
    g.add(malha(junta(bancos, 1.8), branco));

    // paredes: rodapé de mármore até 4,2 m, reboco vermelho pintado acima
    const par = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75, side: THREE.DoubleSide });
    par.onBeforeCompile = s => {
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vP;\n${GLSL_NOISE}`).replace('#include <color_fragment>', `#include <color_fragment>
            vec2 u = vec2(vP.x + vP.z, vP.y);
            vec2 tor = vec2(gfxFbm(u * 1.1), gfxFbm(u * 1.1 + 4.0));
            float id = floor(u.x / 2.1);
            float veio = gfxFbm(u * vec2(1.9, 3.1) + tor * 3.1 + id * 7.0);
            vec3 placa = mod(id, 2.0) > 0.5 ? mix(vec3(0.19, 0.135, 0.115), vec3(0.47, 0.42, 0.34), smoothstep(0.22, 0.56, veio)) : mix(vec3(0.25, 0.135, 0.045), vec3(0.42, 0.275, 0.12), veio);
            float mold = max(smoothstep(0.455, 0.47, abs(fract(u.x / 2.1) - 0.5)), smoothstep(1.72, 1.76, abs(u.y - 2.1)));
            placa = mix(placa, vec3(0.085, 0.022, 0.022), mold);
            vec3 reb = mix(vec3(0.27, 0.050, 0.030), vec3(0.36, 0.080, 0.048), gfxFbm(u * 1.4)) * (0.82 + 0.3 * gfxFbm(u * 5.0));
            float faixaA = smoothstep(4.20, 4.22, u.y) * (1.0 - smoothstep(4.55, 4.57, u.y));
            vec3 alto = mix(reb, vec3(0.40, 0.35, 0.27), faixaA);
            float quadro = max(smoothstep(0.462, 0.466, abs(fract(u.x / 4.2) - 0.5)) * (1.0 - smoothstep(0.478, 0.482, abs(fract(u.x / 4.2) - 0.5))), 0.0);
            alto = mix(alto, vec3(0.55, 0.38, 0.13), quadro * step(4.9, u.y) * step(u.y, 10.0) * 0.8);
            diffuseColor.rgb = mix(placa, alto, step(4.2, u.y));`).replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
            roughnessFactor = vP.y < 4.2 ? 0.30 : 0.88;`);
    };
    const lados = [caixa(0.4, H, C, -L / 2 - 0.2, H / 2, 0), caixa(0.4, H, C, L / 2 + 0.2, H / 2, 0), caixa(L, H, 0.4, 0, H / 2, -C / 2 - 0.2)];
    for (const l of [-1, 1]) lados.push(caixa(L / 2 - 2, H, 0.4, l * (L / 4 + 1), H / 2, C / 2 + 0.2));
    lados.push(caixa(4, H - 7, 0.4, 0, 7 + (H - 7) / 2, C / 2 + 0.2));
    g.add(malha(junta(lados, 1), par));
    const col = [];
    for (const l of [-1, 1]) for (let i = 0; i < 6; i++) col.push(M4(V(l * (L / 2 - 0.1), 4.6, -10 + i * 4)));
    g.add(instancia(coluna(7.4, 0.34, leve), branco, col, true));
    for (const l of [-1, 1]) g.add(malha(junta([caixa(0.7, 0.5, C, l * (L / 2 - 0.35), 12.2, 0), caixa(0.9, 0.22, C, l * (L / 2 - 0.45), 12.55, 0)], 1.8), branco));

    // teto de madeira com caixotões; a claraboia deixa o sol desenhar o piso
    const mad = pbrMaterial('dark_wooden_planks', { color: 0x9c7850, side: THREE.DoubleSide });
    const teto = [caixa(L, 0.25, 8.4, 0, H, 8.3), caixa(L, 0.25, 8.4, 0, H, -8.3), caixa(5.2, 0.25, 8.2, -5.9, H, 0), caixa(5.2, 0.25, 8.2, 5.9, H, 0)];
    for (let i = 0; i <= 8; i++) { const z = -C / 2 + i * C / 8; if (Math.abs(z) > 3.5) teto.push(caixa(L, 0.55, 0.36, 0, H - 0.35, z)); }
    for (let i = 0; i <= 6; i++) { const x = -L / 2 + i * L / 6; if (Math.abs(x) > 3) teto.push(caixa(0.36, 0.55, C, x, H - 0.35, 0)); }
    g.add(malha(junta(teto, 1.6), mad));
    g.add(malha(junta([caixa(4, 7, 0.12, 0, 3.5, C / 2 + 0.2)], 1.6), mad));
    const luz = new THREE.PointLight(0xffdcae, 46, 26, 1.7);
    luz.position.set(0, 8.5, 1);
    g.add(luz);
    return { grupo: g };
}

/* ---------------------------------------------------------------- acampamento */

function acampamento({ leve, tempo, chama }, { noite = true } = {}) {
    const g = new THREE.Group();
    const terra = pbrMaterial('brown_mud_leaves_01', { color: 0xa08d70 });
    const alt = (x, z) => 0.35 * smoothstep(7, 24, Math.hypot(x, z)) * (fbm2(x * 0.08 + 9, z * 0.08 + 3, 4) - 0.3) * 3;
    g.add(malha(chaoOndulado(240, 240, 96, alt, 3.2), terra, false));
    const couro = pbrMaterial('brown_leather', { color: 0xc9a878, side: THREE.DoubleSide, normalScale: 0.6 });
    // tenda de couro para oito homens (contubernium): duas águas, paredes baixas, cordas
    const N = 14;
    const tenda = [];
    for (const l of [-1, 1]) {
        const f = new THREE.PlaneGeometry(4.2, 2.35, N, 8);
        const q = f.attributes.position;
        for (let i = 0; i < q.count; i++) {
            const u = q.getX(i) / 4.2, v = q.getY(i) / 2.35 + 0.5;
            q.setXYZ(i, q.getX(i), 0.62 + 1.55 * v - 0.14 * Math.sin(v * Math.PI) * Math.cos(u * 6.3), l * (1.72 * (1 - v)) + l * 0.03 * Math.sin(u * 31));
        }
        f.computeVertexNormals();
        const pa = new THREE.PlaneGeometry(4.2, 0.66, N, 2).translate(0, 0.33, 0);
        const w = pa.attributes.position;
        for (let i = 0; i < w.count; i++) w.setZ(i, l * (1.76 + 0.05 * Math.sin(w.getX(i) * 7) * (1 - w.getY(i) / 0.66)));
        pa.computeVertexNormals();
        tenda.push(f, pa);
    }
    const ponta = new THREE.Shape([[-1.72, 0], [1.72, 0], [1.72, 0.62], [0, 2.17], [-1.72, 0.62]].map(q => new THREE.Vector2(...q)));
    const vao = new THREE.Path([[-0.42, 0], [0.42, 0], [0.10, 1.75], [-0.10, 1.75]].map(q => new THREE.Vector2(...q)));
    ponta.holes.push(vao);
    tenda.push(new THREE.ShapeGeometry(ponta).rotateY(Math.PI / 2).translate(2.1, 0, 0), new THREE.ShapeGeometry(new THREE.Shape(ponta.getPoints())).rotateY(Math.PI / 2).translate(-2.1, 0, 0));
    const lugares = [];
    for (let fila = 0; fila < (leve ? 3 : 5); fila++) for (let i = -5; i <= 5; i++) {
        const x = i * 7 + 1.2 * Math.sin(i * 9 + fila);
        const z = -9 - fila * 9;
        if (Math.abs(i) < 1 && fila < 1) continue;
        lugares.push(M4(V(x, alt(x, z), z), 1.57 + 0.06 * Math.sin(i * 5)));
    }
    for (const l of [-1, 1]) for (let i = 0; i < 2; i++) lugares.push(M4(V(l * 9.5, 0, -1 + i * 7), l < 0 ? 0 : Math.PI));
    g.add(instancia(junta(tenda, 1.1), couro, lugares, true));
    // pretório: a tenda do general
    const pret = junta(tenda.map(t => t.clone()), 1.1);
    const pr = new THREE.Mesh(pret, pbrMaterial('brown_leather', { color: 0x9c6a50, side: THREE.DoubleSide, normalScale: 0.5 }));
    pr.castShadow = pr.receiveShadow = true;
    pr.scale.set(1.8, 1.65, 1.7);
    pr.rotation.y = -Math.PI / 2;
    pr.position.set(0, 0, -8);
    g.add(pr);

    const mad = pbrMaterial('bark_brown_02', { color: 0x9c8066 });
    const r = seeded(7);
    const estacas = [];
    const R = 62;
    for (let i = 0; i < 640; i++) { const a = i / 640 * TAU; estacas.push(M4(V(Math.sin(a) * R, 1.5 + r() * 0.15, Math.cos(a) * R), r() * 3, 1, 0.95 + r() * 0.14, 1)); }
    g.add(instancia(junta([new THREE.CylinderGeometry(0.16, 0.19, 3.1, 7), new THREE.ConeGeometry(0.16, 0.45, 7).translate(0, 1.77, 0)], 0.9), mad, estacas, true));
    const aterro = new THREE.TorusGeometry(R + 1.6, 1.9, 6, 120).rotateX(Math.PI / 2).scale(1, 0.55, 1);
    applyWorldUV(aterro, 3);
    g.add(malha(aterro, terra, false));
    const torre = [];
    for (const x of [-1.5, 1.5]) for (const z of [-1.5, 1.5]) torre.push(caixa(0.24, 7.5, 0.24, x, 3.75, z));
    for (const y of [3.6, 6.2]) torre.push(caixa(3.6, 0.16, 3.6, 0, y, 0));
    for (const l of [-1, 1]) torre.push(caixa(3.6, 1.0, 0.1, 0, 6.8, l * 1.75), caixa(0.1, 1.0, 3.6, l * 1.75, 6.8, 0), caixa(4.5, 0.12, 0.12).rotateZ(l * 0.72).translate(0, 1.9, 1.5), caixa(4.5, 0.12, 0.12).rotateZ(l * 0.72).translate(0, 1.9, -1.5));
    g.add(instancia(junta(torre, 1.4), pbrMaterial('weathered_brown_planks', { color: 0xb09a7c }), Array.from({ length: 12 }, (_, i) => M4(V(Math.sin(i / 12 * TAU + 0.2) * (R - 2), 0, Math.cos(i / 12 * TAU + 0.2) * (R - 2)), i / 12 * TAU)), true));
    g.add(capim(leve ? 1200 : 4200, q => { const a = q() * TAU, d = 9 + 50 * Math.sqrt(q()); const x = Math.sin(a) * d, z = Math.cos(a) * d; return [x, alt(x, z), z]; }, [0.10, 0.10, 0.035], 0.26));
    // estandartes
    const haste = [];
    for (let i = 0; i < 4; i++) haste.push(new THREE.CylinderGeometry(0.022, 0.026, 3.1, 8).translate(-2.9 + i * 0.5 + (i > 1 ? 4.3 : 0), 1.55, -3.4));
    g.add(malha(junta(haste, 1), mad));
    const ouro = new THREE.MeshStandardMaterial({ color: 0xd2a75e, metalness: 1, roughness: 0.34 });
    const discos = [];
    for (let i = 0; i < 4; i++) {
        const x = -2.9 + i * 0.5 + (i > 1 ? 4.3 : 0);
        for (let k = 0; k < 4; k++) discos.push(new THREE.CylinderGeometry(0.095, 0.095, 0.018, 24).rotateX(Math.PI / 2).translate(x, 2.05 + k * 0.23, -3.365), new THREE.TorusGeometry(0.096, 0.012, 6, 24).translate(x, 2.05 + k * 0.23, -3.36));
        discos.push(new THREE.ConeGeometry(0.045, 0.2, 4).translate(x, 3.16, -3.4));
    }
    // águia da legião no estandarte do meio
    const asa = new THREE.Shape([[0, 0], [0.10, 0.10], [0.20, 0.34], [0.145, 0.30], [0.12, 0.24], [0.085, 0.22], [0.06, 0.14], [0.02, 0.12]].map(q => new THREE.Vector2(...q)));
    for (const l of [-1, 1]) discos.push(new THREE.ExtrudeGeometry(asa, { depth: 0.014, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2 }).scale(l, 1, 1).translate(-0.35, 3.0, -3.4));
    discos.push(new THREE.SphereGeometry(0.055, 16, 12).scale(0.8, 1.7, 0.9).translate(-0.35, 3.05, -3.39), new THREE.SphereGeometry(0.030, 12, 10).translate(-0.35, 3.17, -3.37), new THREE.ConeGeometry(0.012, 0.04, 8).rotateX(Math.PI / 2).translate(-0.35, 3.168, -3.33), caixa(0.14, 0.03, 0.07, -0.35, 2.93, -3.4));
    g.add(malha(junta(discos, 1), ouro), malha(junta([new THREE.CylinderGeometry(0.022, 0.026, 2.95, 8).translate(-0.35, 1.47, -3.4)], 1), mad));
    const pano = new THREE.PlaneGeometry(0.62, 0.62, 12, 10).translate(-2.9, 2.0, -3.3);
    g.add(malha(pano, new THREE.MeshStandardMaterial({ color: 0x7a1d17, side: THREE.DoubleSide, roughness: 0.95 })));
    g.add(morros(150, 26, noite ? 0x6a7058 : 0x9aa27c, 52));
    const fogo = fogueira(chama, 1.75, -0.55);
    fogo.visible = true;
    g.add(fogo);
    const brasas = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.55, 0.95), chama, 10);
    for (let i = 0; i < 10; i++) brasas.setMatrixAt(i, M4(V((i % 2 ? 1 : -1) * (5 + 3.4 * Math.floor(i / 2)), 1.95, -6.5 - 2.2 * Math.floor(i / 2))));
    brasas.frustumCulled = false;
    g.add(brasas, malha(junta(Array.from({ length: 10 }, (_, i) => new THREE.CylinderGeometry(0.03, 0.035, 1.7, 8).translate((i % 2 ? 1 : -1) * (5 + 3.4 * Math.floor(i / 2)), 0.85, -6.5 - 2.2 * Math.floor(i / 2))), 1), mad));
    return {
        grupo: g,
        atualiza() {
            const t = tempo.value;
            fogo.userData.luz.intensity = 12.5 + 1.6 * Math.sin(t * 11) + 1.1 * Math.sin(t * 23.7);
            const q = pano.attributes.position;
            for (let i = 0; i < q.count; i++) { const u = q.getY(i) - 2.31; q.setZ(i, -3.3 + 0.06 * u * Math.sin(t * 2.6 + q.getX(i) * 9) - 0.03 * Math.sin(q.getX(i) * 12)); }
            q.needsUpdate = true;
        }
    };
}

/* ---------------------------------------------------------------- convés */

function navio({ leve, tier, tempo }) {
    const g = new THREE.Group();
    const casco = new THREE.Group();
    const tabua = pbrMaterial('weathered_brown_planks', { color: 0xc8a780 });
    const escura = pbrMaterial('dark_wooden_planks', { color: 0xa98259 });
    const meia = z => 2.9 * Math.sqrt(Math.max(0, 1 - Math.abs(z / 12) ** 3));
    const forma = [];
    for (let i = 0; i <= 40; i++) { const z = -12 + i * 0.6; forma.push([meia(z), z]); }
    const contorno = new THREE.Shape([...forma, ...forma.slice().reverse().map(([x, z]) => [-x, z])].map(([x, z]) => new THREE.Vector2(x, z)));
    const conves = new THREE.ShapeGeometry(contorno, 2).rotateX(Math.PI / 2);
    conves.index.array.reverse();
    conves.computeVertexNormals();
    applyWorldUV(conves, 2.0);
    casco.add(malha(conves, tabua));
    const bordo = [], I = [];
    const perfil = [[0.02, 0.62], [0.14, 0.62], [0.16, 0], [0.05, -0.8], [-0.5, -1.7], [-1.8, -2.4]];
    for (const l of [-1, 1]) for (let i = 0; i <= 40; i++) {
        const z = -12 + i * 0.6;
        const ergue = 1.3 * Math.abs(z / 12) ** 4;
        for (const [f, y] of [[0, 0], ...perfil]) bordo.push(l * Math.max(0, meia(z) + f), y + ergue * (y > 0 ? 1 : 0.5), z * (1 + 0.04 * Math.max(0, y + 1)));
    }
    const P = perfil.length + 1;
    for (let l = 0; l < 2; l++) for (let i = 0; i < 40; i++) for (let k = 0; k < P - 1; k++) {
        const a = l * 41 * P + i * P + k;
        if (l) I.push(a, a + P, a + 1, a + 1, a + P, a + P + 1);
        else I.push(a, a + 1, a + P, a + 1, a + P + 1, a + P);
    }
    const bg = new THREE.BufferGeometry();
    bg.setAttribute('position', new THREE.Float32BufferAttribute(bordo, 3));
    bg.setIndex(I);
    bg.computeVertexNormals();
    applyWorldUV(bg, 1.8);
    const esc2 = escura.clone();
    esc2.side = THREE.DoubleSide;
    casco.add(malha(bg, esc2));
    const mastro = [new THREE.CylinderGeometry(0.15, 0.22, 11, 14).translate(0, 5.5, -3.2), new THREE.CylinderGeometry(0.09, 0.09, 9, 10).rotateZ(Math.PI / 2).translate(0, 9.4, -3.0), caixa(0.7, 0.3, 0.7, 0, 0.15, -3.2)];
    for (const [x, z] of [[-1.7, -7], [1.6, 5.4], [-1.5, 7.2]]) mastro.push(caixa(0.9, 0.7, 0.7, x, 0.35, z));
    casco.add(malha(junta(mastro, 1.2), escura));
    const vela = new THREE.PlaneGeometry(8.4, 6.6, 30, 24).translate(0, 5.9, -2.9);
    const q = vela.attributes.position;
    for (let i = 0; i < q.count; i++) {
        const u = q.getX(i) / 4.2, v = (q.getY(i) - 5.9) / 3.3;
        q.setZ(i, q.getZ(i) + 1.5 * (1 - u * u) * (1 - v * v * 0.8) + 0.05 * Math.sin(u * 19));
    }
    vela.computeVertexNormals();
    const linho = conjunto('rough_linen');
    const velaM = new THREE.MeshStandardMaterial({ color: 0xd8c9a8, map: repeteTextura(linho.map, 9), normalMap: repeteTextura(linho.normalMap, 9), side: THREE.DoubleSide, roughness: 0.95 });
    casco.add(malha(vela, velaM));
    const cordas = [];
    const corda = (a, b) => { const d = b.clone().sub(a); const o = new THREE.CylinderGeometry(0.018, 0.018, d.length(), 6); o.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize())); const m = a.clone().add(b).multiplyScalar(0.5); cordas.push(o.translate(m.x, m.y, m.z)); };
    for (const l of [-1, 1]) for (let i = 0; i < 5; i++) corda(V(0, 9.9, -3.2), V(l * (meia(-6 + i * 1.6) + 0.05), 0.62, -6 + i * 1.6));
    corda(V(0, 10.4, -3.2), V(0, 2, 12));
    corda(V(0, 10.4, -3.2), V(0, 2, -12));
    for (const l of [-1, 1]) corda(V(l * 4.2, 2.7, -2.9), V(l * 2.4, 0.6, 3));
    casco.add(malha(junta(cordas, 0.3), new THREE.MeshStandardMaterial({ color: 0x8a7350, roughness: 1 })));
    const escudos = Array.from({ length: 10 }, (_, i) => M4(V((i % 2 ? 1 : -1) * (meia(-4 + Math.floor(i / 2) * 2.2) + 0.2), 0.42, -4 + Math.floor(i / 2) * 2.2), i % 2 ? Math.PI / 2 : -Math.PI / 2));
    casco.add(instancia(new THREE.SphereGeometry(0.42, 24, 10, 0, TAU, 0, 0.9).rotateX(Math.PI / 2).translate(0, 0, -0.25), new THREE.MeshStandardMaterial({ color: 0x8e3a26, roughness: 0.7 }), escudos, true));
    g.add(casco);
    const mar = createOcean({ tier, waveScale: 0.55, deep: 0x0a3442, shallow: 0x1d5a62, scatter: 0x2f7f7c });
    mar.mesh.position.y = -1.25;
    g.add(mar.mesh);
    const ilha = morros(420, 60, 0x8f8a6c, 17);
    ilha.position.y = -12;
    g.add(ilha);
    const sai = {};
    return {
        grupo: g, agua: 1.5,
        atualiza() {
            const t = tempo.value;
            mar.uniforms.uTime.value = t;
            mar.floatAt(0, 0, t, 0, 9, 2.4, sai);
            g.userData.balanco = sai;
            casco.position.y = 0;
            mar.mesh.position.y = -1.25 - sai.y * 0.6;
        }
    };
}

/* ---------------------------------------------------------------- rio */

/** Margem de rio. `ponte`: a ponte de estacas de César sobre o Reno; sem ela, o vau estreito do Rubicão. */
function rio({ leve, tempo }, { largo = false } = {}) {
    const g = new THREE.Group();
    const meio = largo ? 27 : 11;
    const centro = -(4.5 + meio);
    const leito = (x, z) => {
        const d = Math.abs(z - centro - (largo ? 0 : 1.6 * Math.sin(x * 0.09))) - meio;
        const margem = smoothstep(-2.5, 3.2, d);
        return lerp(-1.7, 0, margem) + 0.9 * smoothstep(10, 45, d) * (fbm2(x * 0.05 + 4, z * 0.05, 4) - 0.25) * 2;
    };
    const chao = chaoOndulado(260, 220, leve ? 110 : 190, leito, 3.4);
    chao.translate(0, 0, 0);
    const terra = pbrMaterial(largo ? 'leafy_grass' : 'aerial_grass_rock', { color: largo ? 0xa7a37c : 0xb5a37c });
    terra.onBeforeCompile = s => {
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vP;\n${GLSL_NOISE}`).replace('#include <color_fragment>', `#include <color_fragment>
            float molhado = 1.0 - smoothstep(-0.95, -0.35, vP.y + 0.25 * (gfxFbm(vP.xz * 1.1) - 0.5));
            float trilha = exp(-pow((vP.x - 0.7 * sin(vP.z * 0.2)) / 2.4, 2.0));
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.24, 0.185, 0.125) * (0.7 + 0.6 * gfxFbm(vP.xz * 2.2)), clamp(trilha * 0.85 + molhado, 0.0, 1.0));
            diffuseColor.rgb *= 1.0 - 0.48 * molhado;`).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.34, molhado * 0.8);');
    };
    terra.customProgramCacheKey = () => 'gladiador-margem';
    g.add(malha(chao, terra, false));
    const agua = new THREE.MeshPhysicalMaterial({ color: largo ? 0x24392f : 0x2c3a30, roughness: 0.08, metalness: 0, transparent: true, opacity: 0.90, envMapIntensity: 1.1 });
    const uT = tempo;
    agua.onBeforeCompile = s => {
        s.uniforms.uT = uT;
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vP;\nuniform float uT;\n${GLSL_NOISE}
            float onda(vec2 p) { return gfxFbm(p * vec2(0.5, 1.5) - vec2(uT * 0.55, 0.0)) * 0.7 + gfxNoise(p * vec2(2.4, 5.5) - vec2(uT * 1.4, uT * 0.1)) * 0.3; }`)
            .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
                float e = 0.05;
                float h0 = onda(vP.xz);
                vec2 dd = vec2(onda(vP.xz + vec2(e, 0.0)) - h0, onda(vP.xz + vec2(0.0, e)) - h0) / e;
                float longe = 1.0 - 0.75 * smoothstep(8.0, 60.0, length(vViewPosition));
                normal = normalize((viewMatrix * vec4(normalize(vec3(-dd.x * 0.16 * longe, 1.0, -dd.y * 0.16 * longe)), 0.0)).xyz);`);
    };
    const lam = new THREE.PlaneGeometry(260, meio * 2 + 7).rotateX(-Math.PI / 2).translate(0, -0.62, centro);
    const espelho = new THREE.Mesh(lam, agua);
    espelho.receiveShadow = true;
    g.add(espelho);
    const r = seeded(13);
    const pedra = new THREE.IcosahedronGeometry(1, 3);
    const pp = pedra.attributes.position;
    for (let i = 0; i < pp.count; i++) { const k = 0.72 + 0.5 * fbm2(pp.getX(i) * 1.3 + 5, pp.getY(i) * 1.3 + pp.getZ(i) * 2.1 + 9, 3); pp.setXYZ(i, pp.getX(i) * k * 1.3, pp.getY(i) * k * 0.7, pp.getZ(i) * k); }
    pedra.computeVertexNormals();
    applyWorldUV(pedra, 0.9);
    const seixos = [];
    for (let i = 0; i < (leve ? 160 : 520); i++) {
        const x = (r() - 0.5) * 70;
        const lado = r() < 0.8 ? 1 : -1;
        const z = centro + lado * (meio - 1.2 + r() * 3.4);
        if (Math.abs(x) < 1.3 && !largo) continue;
        const s = 0.05 + 0.30 * r() ** 4;
        seixos.push(M4(V(x, leito(x, z) + s * 0.1, z), r() * TAU, s, s, s));
    }
    g.add(instancia(pedra, pbrMaterial('mossy_rock', { color: 0xcfc4b2 }), seixos, true));
    g.add(capim(leve ? 2200 : 9000, q => {
        const x = (q() - 0.5) * 90, z = q() < 0.72 ? 1 - 3.4 + q() * 32 : centro - meio - 1 - q() * 34;
        const y = leito(x, z);
        if (y < -0.5 || Math.abs(x - 0.7 * Math.sin(z * 0.2)) < 2.2 || Math.hypot(x, z) < 4.2) return null;
        return [x, y - 0.02, z];
    }, largo ? [0.10, 0.135, 0.035] : [0.155, 0.135, 0.05], 0.40));
    // junco na beira
    g.add(capim(leve ? 400 : 1500, q => { const x = (q() - 0.5) * 80, z = centro + meio - 0.6 + q() * 1.1; return Math.abs(x) < 3.2 ? null : [x, leito(x, z), z]; }, [0.12, 0.14, 0.04], 1.15));
    g.add(morros(130, largo ? 30 : 15, largo ? 0x74805f : 0x93916c, largo ? 5 : 31));
    if (largo) {
        const mad = pbrMaterial('bark_brown_02', { color: 0xb59a7c });
        const par = [];
        // estacas de um pé e meio, juntas duas a duas a dois pés, inclinadas; travessa de dois pés entre os pares
        for (const l of [-1, 1]) {
            for (const k of [-0.3, 0.3]) par.push(new THREE.CylinderGeometry(0.22, 0.20, 7.4, 10).rotateZ(l * 0.30).translate(l * 4.35, -0.9, k));
            par.push(new THREE.CylinderGeometry(0.15, 0.15, 6.2, 8).rotateZ(l * 0.72).translate(l * 6.1, -1.0, 0));
        }
        par.push(new THREE.CylinderGeometry(0.29, 0.29, 8.6, 10).rotateZ(Math.PI / 2).translate(0, 1.5, 0));
        const vaos = [];
        for (let z = -2.4; z > centro - meio - 2; z -= 4.6) vaos.push(M4(V(-14, 0, z)));
        g.add(instancia(junta(par, 1.1), mad, vaos, true));
        const tab = pbrMaterial('weathered_brown_planks', { color: 0xc0a47e });
        const comp = meio * 2 + 12;
        const piso = [caixa(6.4, 0.16, comp, -14, 1.98, centro), caixa(0.2, 0.2, comp, -16.6, 1.85, centro), caixa(0.2, 0.2, comp, -11.4, 1.85, centro)];
        for (const l of [-1, 1]) { piso.push(caixa(0.10, 0.10, comp, -14 + l * 3.0, 3.0, centro)); for (let z = 0; z < comp; z += 2.3) piso.push(caixa(0.12, 1.1, 0.12, -14 + l * 3.0, 2.5, centro - comp / 2 + z)); }
        g.add(malha(junta(piso, 1.6), tab));
        const rampa = caixa(6.4, 0.16, 9).rotateX(0.235).translate(-14, 0.98, centro + comp / 2 + 4.2);
        applyWorldUV(rampa, 1.6);
        g.add(malha(rampa, tab));
    }
    return { grupo: g, agua: 7 };
}

/* ---------------------------------------------------------------- índice */

const CONSTROI = {
    forum: o => forum(o),
    curia: o => curia(o),
    noite: o => acampamento(o),
    navio: o => navio(o),
    rubicao: o => rio(o),
    reno: o => rio(o, { largo: true })
};

/** Monta os cenários sob demanda e mostra um de cada vez. */
export function criaCenarios(stage, tempo, chama) {
    const feitos = new Map();
    const ctx = { leve: stage.tier === 'low', tier: stage.tier, tempo, chama };
    return {
        monta(nome) {
            if (!feitos.has(nome)) {
                const c = CONSTROI[nome](ctx);
                c.grupo.visible = false;
                stage.scene.add(c.grupo);
                feitos.set(nome, c);
            }
            return feitos.get(nome);
        },
        mostra(nome) {
            for (const [n, c] of feitos) c.grupo.visible = n === nome;
            return feitos.get(nome) || null;
        }
    };
}
