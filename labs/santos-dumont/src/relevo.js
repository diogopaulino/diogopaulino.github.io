/**
 * relevo — terreno do IGN (RGE ALTI) com o uso do solo de 1901.
 *
 * Uma grade única de alturas (12,5 m) alimenta a malha, a física e o apoio de tudo o que fica no chão.
 * A malha é dividida em ladrilhos de 128 quadros com três densidades; uma saia de 8 m esconde as emendas.
 * uso.webp: R distância à água (±16 m), G cidade (até 0,5) e bosque (acima), B distância à rua (±8 m).
 */
import * as THREE from 'three';
import { pbrSet } from '../../shared/gfx/assets.js';
import { clamp } from '../../shared/gfx/core.js';

const W = 896, H = 520, T = 128;
let alt = null, area = null;

const url = (f) => new URL(`../assets/${f}`, import.meta.url).href;

export async function bitmap(f) {
    const r = await fetch(url(f));
    if (!r.ok) throw new Error(`${f} ${r.status}`);
    return createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
}

export async function textura(f, { srgb = false, repete = false, aniso = 4, lado = 0 } = {}) {
    let im = await bitmap(f);
    if (lado && im.width > lado) im = await createImageBitmap(im, { resizeWidth: lado, resizeHeight: Math.round(lado * im.height / im.width), resizeQuality: 'high' });
    const t = new THREE.Texture(im);
    t.flipY = false;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = repete ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    t.anisotropy = aniso;
    t.needsUpdate = true;
    return t;
}

export async function carregaRelevo(a) {
    area = a;
    const im = await bitmap('relevo.png');
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(im, 0, 0);
    const d = g.getImageData(0, 0, W, H).data;
    alt = new Float32Array(W * H);
    for (let i = 0; i < alt.length; i++) alt[i] = (d[i * 4] * 256 + d[i * 4 + 1]) / 256 + 15;
}

/** Altitude do chão, em metros sobre o mar. */
export function chao(x, z) {
    const u = clamp((x - area.x0) / (area.x1 - area.x0) * (W - 1), 0, W - 1.001);
    const v = clamp((z - area.z0) / (area.z1 - area.z0) * (H - 1), 0, H - 1.001);
    const i = u | 0, j = v | 0, a = u - i, b = v - j, o = j * W + i;
    return (alt[o] * (1 - a) + alt[o + 1] * a) * (1 - b) + (alt[o + W] * (1 - a) + alt[o + W + 1] * a) * b;
}

let solo = null;
/** Uso do solo no ponto: { cidade 0 a 1, bois 0 a 1, agua }. A física pergunta aqui; o desenho usa a mesma imagem. */
export async function carregaUso() {
    const im = await bitmap('uso.webp'), c = document.createElement('canvas');
    c.width = 1024; c.height = 592;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(im, 0, 0, c.width, c.height);
    solo = g.getImageData(0, 0, c.width, c.height);
}
export function uso(x, z) {
    const u = clamp(Math.round((x - area.x0) / (area.x1 - area.x0) * 1023), 0, 1023), v = clamp(Math.round((z - area.z0) / (area.z1 - area.z0) * 591), 0, 591), i = (v * 1024 + u) * 4, g = solo.data[i + 1];
    return { cidade: g > 40 && g < 160 ? 1 : 0, bois: clamp((g - 150) / 80, 0, 1), agua: solo.data[i] > 140 };
}

/** Sombra do balão sobre a cidade: o raio até o sol cruza o elipsoide do invólucro? */
export const sombraBalao = { uBalao: { value: new THREE.Vector4(0, -1e4, 0, 0) }, uEixo: { value: new THREE.Vector3(1, 0, 0) }, uSolDir: { value: new THREE.Vector3(0, 1, 0) } };
export const GLSL_SOMBRA = /* glsl */ `
    uniform vec4 uBalao; uniform vec3 uEixo, uSolDir;
    float sombraBalao(vec3 w) {
        if (uBalao.w < 0.5) return 1.0;
        vec3 o = w - uBalao.xyz;
        float t = max(0.0, -dot(o, uSolDir));
        vec3 q = o + uSolDir * t;
        float a = dot(q, uEixo);
        float r = length(vec2(a / 16.5, length(q - uEixo * a) / 3.0));
        float pen = 0.06 + t * 0.0014;
        return mix(1.0, smoothstep(1.0 - pen, 1.0 + pen, r), step(0.5, t));
    }`;

export async function criaRelevo(ctx) {
    const { scene, tier, cena } = ctx;
    const nx = area.x1 - area.x0, nz = area.z1 - area.z0;
    const tx = Math.ceil((W - 1) / T), tz = Math.ceil((H - 1) / T);
    const extra = (tz + 1) * W + (tx + 1) * H;
    const pos = new Float32Array((W * H + extra) * 3), nor = new Int8Array((W * H + extra) * 4);
    const dx = nx / (W - 1), dz = nz / (H - 1);
    const n = new THREE.Vector3();
    for (let j = 0; j < H; j++) {
        for (let i = 0; i < W; i++) {
            const o = j * W + i;
            pos[o * 3] = area.x0 + i * dx; pos[o * 3 + 1] = alt[o]; pos[o * 3 + 2] = area.z0 + j * dz;
            const l = alt[o - (i > 0 ? 1 : 0)], r = alt[o + (i < W - 1 ? 1 : 0)], u = alt[o - (j > 0 ? W : 0)], d = alt[o + (j < H - 1 ? W : 0)];
            n.set((l - r) / (2 * dx), 1, (u - d) / (2 * dz)).normalize();
            nor[o * 4] = n.x * 127; nor[o * 4 + 1] = n.y * 127; nor[o * 4 + 2] = n.z * 127;
        }
    }
    let e = W * H;
    const copia = (o) => {
        pos[e * 3] = pos[o * 3]; pos[e * 3 + 1] = pos[o * 3 + 1] - 8; pos[e * 3 + 2] = pos[o * 3 + 2];
        nor.copyWithin(e * 4, o * 4, o * 4 + 4);
        return e++;
    };
    const linha = [], coluna = [];
    for (let k = 0; k <= tz; k++) { const j = Math.min(H - 1, k * T); linha.push(e); for (let i = 0; i < W; i++) copia(j * W + i); }
    for (let k = 0; k <= tx; k++) { const i = Math.min(W - 1, k * T); coluna.push(e); for (let j = 0; j < H; j++) copia(j * W + i); }
    const aP = new THREE.BufferAttribute(pos, 3), aN = new THREE.BufferAttribute(nor, 4, true);
    const mat = await material(tier);
    const grupo = new THREE.Group();
    grupo.name = 'relevo';
    const lad = [];
    for (let b = 0; b < tz; b++) {
        for (let a = 0; a < tx; a++) {
            const i0 = a * T, i1 = Math.min(W - 1, i0 + T), j0 = b * T, j1 = Math.min(H - 1, j0 + T);
            const niveis = [2, 4, 8].map((s0, l) => {
                const s = tier === 'high' && l === 0 ? 1 : s0;
                const idx = [];
                const is = [], js = [];
                for (let i = i0; i < i1; i += s) is.push(i); is.push(i1);
                for (let j = j0; j < j1; j += s) js.push(j); js.push(j1);
                for (let q = 0; q < js.length - 1; q++) for (let p = 0; p < is.length - 1; p++) {
                    const A = js[q] * W + is[p], B = js[q] * W + is[p + 1], C = js[q + 1] * W + is[p], D = js[q + 1] * W + is[p + 1];
                    idx.push(A, C, B, B, C, D);
                }
                for (let p = 0; p < is.length - 1; p++) {
                    let A = j0 * W + is[p], B = j0 * W + is[p + 1], a1 = linha[b] + is[p], b1 = linha[b] + is[p + 1];
                    idx.push(A, B, a1, B, b1, a1);
                    A = j1 * W + is[p]; B = j1 * W + is[p + 1]; a1 = linha[b + 1] + is[p]; b1 = linha[b + 1] + is[p + 1];
                    idx.push(A, a1, B, B, a1, b1);
                }
                for (let q = 0; q < js.length - 1; q++) {
                    let A = js[q] * W + i0, B = js[q + 1] * W + i0, a1 = coluna[a] + js[q], b1 = coluna[a] + js[q + 1];
                    idx.push(A, a1, B, B, a1, b1);
                    A = js[q] * W + i1; B = js[q + 1] * W + i1; a1 = coluna[a + 1] + js[q]; b1 = coluna[a + 1] + js[q + 1];
                    idx.push(A, B, a1, B, b1, a1);
                }
                const g = new THREE.BufferGeometry();
                g.setAttribute('position', aP); g.setAttribute('normal', aN);
                g.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1));
                const cx = area.x0 + (i0 + i1) / 2 * dx, cz = area.z0 + (j0 + j1) / 2 * dz;
                g.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, 45, cz), Math.hypot((i1 - i0) * dx, (j1 - j0) * dz) / 2 + 50);
                return g;
            });
            const m = new THREE.Mesh(niveis[2], mat);
            m.receiveShadow = true;
            m.name = 'relevo';
            grupo.add(m);
            lad.push({ m, niveis, c: niveis[0].boundingSphere.center });
        }
    }
    scene.add(grupo);
    // além do mapa: bruma e campo, para o horizonte não acabar em nada
    const mx = (area.x0 + area.x1) / 2, mz = (area.z0 + area.z1) / 2, lx = (area.x1 - area.x0) / 2, lz = (area.z1 - area.z0) / 2;
    const NA = 128, NR = 9, bp = [], bi = [];
    for (let i = 0; i <= NA; i++) for (let j = 0; j <= NR; j++) {
        // da beira do retângulo do mapa até o círculo do horizonte; as colinas da Île-de-France fecham a vista
        const a = i / NA * Math.PI * 2, c = Math.cos(a), q = Math.sin(a), beira = Math.min(lx / Math.max(1e-6, Math.abs(c)), lz / Math.max(1e-6, Math.abs(q)));
        const k = j / NR, r = THREE.MathUtils.lerp(beira, 15200, k * k), x = mx + c * r, z = mz + q * r;
        bp.push(x, j ? 33 + k ** 3 * (150 + 45 * Math.sin(a * 5) + 25 * Math.sin(a * 13 + 2)) : chao(x, z), z);
        if (i < NA && j < NR) { const o = i * (NR + 1) + j; bi.push(o, o + NR + 1, o + 1, o + 1, o + NR + 1, o + NR + 2); }
    }
    const bg = new THREE.BufferGeometry();
    bg.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3)); bg.setIndex(bi); bg.computeVertexNormals();
    const borda = new THREE.Mesh(bg, new THREE.MeshStandardMaterial({ color: 0x8b8f86, roughness: 1, envMapIntensity: 0.8, side: THREE.DoubleSide }));
    borda.name = 'horizonte';
    scene.add(borda);
    return {
        grupo,
        update(cam) {
            for (const l of lad) {
                const d = Math.hypot(cam.x - l.c.x, cam.z - l.c.z) - 800;
                const g = l.niveis[d < cena.relevo[0] ? 0 : d < cena.relevo[1] ? 1 : 2];
                if (l.m.geometry !== g) l.m.geometry = g;
            }
        }
    };
}

async function material(tier) {
    const [uso, cam] = await Promise.all([textura('uso.webp', { aniso: 8 }), textura('caminhos.webp')]);
    const relva = pbrSet('leafy_grass'), campo = pbrSet('aerial_grass_rock'), pedra = pbrSet('cobblestone_floor_08'), terra = pbrSet('dirt_floor');
    const m = new THREE.MeshStandardMaterial({ roughness: 0.95, envMapIntensity: 0.7 });
    m.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, sombraBalao, {
            uUso: { value: uso }, uCam: { value: cam }, uRelva: { value: relva.map }, uRelvaN: { value: relva.normalMap }, uCampo: { value: campo.map },
            uPedra: { value: pedra.map }, uPedraN: { value: pedra.normalMap }, uTerra: { value: terra.map },
            uArea: { value: new THREE.Vector4(area.x0, area.z0, area.x1 - area.x0, area.z1 - area.z0) }
        });
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vWN;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position; vWN = normal;');
        s.fragmentShader = s.fragmentShader
            .replace('#include <common>', `#include <common>
                varying vec3 vW; varying vec3 vWN; vec3 gN; float gRug;
                uniform sampler2D uUso, uCam, uRelva, uRelvaN, uCampo, uPedra, uPedraN, uTerra; uniform vec4 uArea;
                ${GLSL_SOMBRA}
                float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
                float ruido(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
                    return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }`)
            .replace('#include <map_fragment>', `
                vec2 p = vW.xz; vec2 uv = (p - uArea.xy) / uArea.zw;
                vec3 us = texture2D(uUso, uv).rgb; float dist = distance(vW, cameraPosition);
                float agua = (us.r * 255.0 - 127.5) / 127.5 * 16.0;
                float rua = (us.b * 255.0 - 127.5) / 127.5 * 8.0;
                // fora de Paris não havia praça calçada: só estradas de terra; largos viram campo
                float fora = 1.0 - smoothstep(-2600.0, -2350.0, p.x);
                rua = mix(rua, -8.0, fora * smoothstep(6.0, 7.6, rua));
                float trilha = (texture2D(uCam, uv).r * 255.0 - 127.5) / 127.5 * 5.0;
                // Champ de Mars: alamedas retas no eixo da Torre (a, ao longo; t, de través), no lugar do jardim atual
                float ca = dot(p, vec2(0.703, 0.711)), ct = abs(dot(p, vec2(-0.711, 0.703)));
                float cm = smoothstep(62.0, 78.0, ca) * (1.0 - smoothstep(742.0, 758.0, ca)) * (1.0 - smoothstep(205.0, 222.0, ct));
                float alam = max(max(5.5 - abs(ct - 48.0), 4.0 - abs(ct - 128.0)), 4.5 - abs(mod(ca, 136.0) - 68.0));
                alam = max(alam, 27.0 - length(vec2(ca - 408.0, ct))) - step(length(vec2(ca - 408.0, ct)), 15.0) * 40.0;
                trilha = mix(trilha, alam, step(0.5, cm)); rua = mix(rua, -8.0, step(0.5, cm));
                float aa = max(fwidth(p.x) + fwidth(p.y), 0.35);
                float mata = smoothstep(0.52, 0.72, us.g);
                float cid = smoothstep(0.04, 0.30, us.g) * (1.0 - smoothstep(0.5, 0.54, us.g));
                float g1 = ruido(p / 210.0), g2 = ruido(p / 34.0 + 7.0), g3 = ruido(p / 6.5 + 3.0);
                float perto = 1.0 - smoothstep(60.0, 420.0, dist);
                // relva de outubro, roçada em faixas largas e com falhas
                vec3 cr = mix(texture2D(uCampo, p / 27.0).rgb, texture2D(uRelva, p / 3.1).rgb, 0.35 + 0.5 * perto);
                vec3 gr = cr * mix(vec3(0.62, 0.72, 0.42), vec3(0.95, 0.86, 0.5), 0.5 * g1 + 0.4 * g2) * (0.62 + 0.5 * g3);
                // folha seca sob as árvores
                vec3 folha = mix(vec3(0.155, 0.085, 0.032), vec3(0.23, 0.145, 0.05), g3) * (0.55 + 0.9 * texture2D(uTerra, p / 2.6).g * 1.2);
                vec3 c = mix(gr, mix(gr * 0.55, folha, 0.45 + 0.45 * g2), mata);
                // chão batido e jardins de quintal na cidade
                vec3 ter = texture2D(uTerra, p / 4.3).rgb; ter = mix(vec3(dot(ter, vec3(0.4, 0.45, 0.15))) * vec3(1.42, 1.30, 1.08), ter, 0.22);
                vec3 pat = mix(mix(ter * 0.42, vec3(0.15, 0.145, 0.135) * (0.6 + 0.6 * g3), smoothstep(0.44, 0.56, ruido(p / 23.0 + 31.0))), gr * 0.62, smoothstep(0.40, 0.58, g2) * 0.85);
                pat = mix(pat, gr * 0.9, fora * 0.8);
                c = mix(c, pat, cid);
                gRug = 0.96;
                vec3 ped = texture2D(uPedra, p / 2.4).rgb;
                float lum = dot(ped, vec3(0.33));
                // calçada de granito claro, meio-fio e leito de paralelepípedo com o meio gasto pelas rodas
                float larga = smoothstep(2.0, 6.0, rua);
                vec3 calc = vec3(0.36, 0.34, 0.31) * (0.7 + 0.6 * lum) * (0.86 + 0.2 * g3);
                vec3 leito = mix(vec3(0.215, 0.205, 0.195), vec3(0.33, 0.30, 0.25), larga * 0.75) * (0.55 + 1.0 * lum) * (0.82 + 0.3 * g2);
                float ur = cid * (1.0 - fora);
                float faixaC = smoothstep(-3.4 - aa, -3.4 + aa, rua) * ur;
                c = mix(c, calc, faixaC * 0.9);
                vec3 estr = mix(ter * vec3(1.05, 0.97, 0.82), leito, ur);
                c = mix(c, estr, smoothstep(-aa * 0.5, aa * 0.5, rua));
                c *= 1.0 - 0.45 * ur * exp(-pow((rua + 0.1) / max(0.22, aa * 0.5), 2.0)) * (1.0 - smoothstep(300.0, 900.0, dist));
                c = mix(c, ter * vec3(1.12, 1.02, 0.86), smoothstep(-aa * 0.5, aa * 0.5, trilha) * (1.0 - ur) * (1.0 - smoothstep(-0.5, 0.5, rua)));
                gRug = mix(gRug, 0.62, smoothstep(-0.5, 0.5, rua) * ur);
                // cais de pedra e margem úmida
                c = mix(c, vec3(0.30, 0.28, 0.24) * (0.65 + 0.7 * lum) * (0.85 + 0.25 * g2), smoothstep(-9.0, -7.0, agua) * step(-2300.0, p.x));
                c = mix(c, vec3(0.09, 0.085, 0.06), smoothstep(-1.5, 1.0, agua));
                diffuseColor.rgb = c * sombraBalao(vW);
                vec3 nm = mix(texture2D(uRelvaN, p / 3.1).xyz, texture2D(uPedraN, p / 2.4).xyz, max(faixaC, smoothstep(-0.5, 0.5, rua) * ur)) * 2.0 - 1.0;
                gN = normalize(normalize(vWN) + vec3(nm.x, 0.0, -nm.y) * 0.8 * perto);`)
            .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(gN, 0.0)).xyz);')
            .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRug;');
    };
    return m;
}
