/**
 * Farda da patrulha sobre os mesmos corpos dos pedestres.
 *
 * Tecido: camisa e calça tingem a roupa da textura mantendo as dobras,
 *   cor' = farda · (0,55 + 1,3 · luminância)
 * no tronco e nas pernas inteiros (fecha decote e cintura) e, nos braços, só nas cores frias:
 *   frio = smoothstep(0,05; 0,2; max(B − G, G − R) / (max(R, G, B) + 0,02))
 * Colete: a própria malha do tronco estufada 2,2 cm pela normal, com fitas a cada 4,5 cm.
 * O cabelo acima da aba é recolhido para dentro do boné. Medidas na pose de repouso.
 */
import * as THREE from 'three';
import { createAvatarHuman } from './avatars.js';
import { P, propMaterial } from './props.js';
import { litByLamps } from './lights.js';

const BRIM = 1.705;
const CHEST = 1.26, HEAD = [1.55, 0.012];
const INK = 0x14161a, GOLD = 0xffb744, WHITE = 0xe8eaeb;

function cloth(avatar, shirt, trousers, vest) {
    const material = new THREE.MeshStandardMaterial({ map: avatar.map, roughness: 0.84, envMapIntensity: 0.85, alphaTest: avatar.meta.alfa ? 0.42 : 0 });
    material.name = `farda:${avatar.meta.id}`;
    const tones = { value: [shirt, trousers, vest].map((c) => new THREE.Color(c)) };
    material.onBeforeCompile = (sh) => {
        sh.uniforms.uCloth = tones;
        // x: 1 no tronco (ossos 0 a 2), y: 1 nas pernas (11 a 16).
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', `#include <common>
                varying vec3 vRest;
                varying vec2 vPart;
                float vestMask(vec3 p) {
                    float straps = smoothstep(1.355, 1.375, p.y) * (1.0 - smoothstep(0.05, 0.066, abs(p.x)));
                    return smoothstep(1.035, 1.05, p.y) * (1.0 - smoothstep(1.43, 1.45, p.y)) * (1.0 - straps) * (1.0 - smoothstep(0.137, 0.15, abs(p.x)));
                }`)
            .replace('#include <begin_vertex>', `#include <begin_vertex>
                vRest = position;
                vPart = vec2(
                    (skinIndex.x < 2.5 ? skinWeight.x : 0.0) + (skinIndex.y < 2.5 ? skinWeight.y : 0.0),
                    (skinIndex.x > 10.5 ? skinWeight.x : 0.0) + (skinIndex.y > 10.5 ? skinWeight.y : 0.0));
                transformed += normal * 0.022 * vestMask(position) * smoothstep(0.35, 0.6, vPart.x);
                float tuck = smoothstep(${BRIM.toFixed(3)}, ${(BRIM + 0.025).toFixed(3)}, position.y);
                transformed.xz = mix(transformed.xz, transformed.xz * 0.88, tuck);
                transformed.y -= tuck * (position.y - ${BRIM.toFixed(3)}) * 0.35;`);
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', `#include <common>
                varying vec3 vRest;
                varying vec2 vPart;
                uniform vec3 uCloth[3];`)
            .replace('#include <map_fragment>', `#include <map_fragment>
                {
                    vec3 c = diffuseColor.rgb;
                    float light = dot(c, vec3(0.3, 0.59, 0.11));
                    float cool = smoothstep(0.05, 0.2, max(c.b - c.g, c.g - c.r) / (max(c.r, max(c.g, c.b)) + 0.02));
                    float body = smoothstep(0.35, 0.6, vPart.x) * (1.0 - smoothstep(1.478, 1.488, vRest.y));
                    float leg = smoothstep(0.35, 0.6, vPart.y);
                    vec3 shade = vec3(0.55 + 1.3 * light);
                    vec3 fabric = mix(uCloth[1], uCloth[0], smoothstep(0.985, 0.99, vRest.y)) * shade;
                    diffuseColor.rgb = mix(c, fabric, max(cool * (1.0 - step(vRest.y, 0.12)), max(body, leg)));
                    if (vRest.y < 0.13) diffuseColor.rgb = uCloth[1] * 0.35;
                    if (body > 0.5) {
                        float straps = step(1.365, vRest.y) * (1.0 - step(0.058, abs(vRest.x)));
                        float inside = step(1.042, vRest.y) * step(vRest.y, 1.44) * (1.0 - straps) * step(abs(vRest.x), 0.144);
                        // Fitas de encaixe e debrum mais escuro na borda.
                        float band = abs(fract((vRest.y - 1.05) / 0.045) - 0.5);
                        float edge = step(0.136, abs(vRest.x)) + step(vRest.y, 1.052);
                        vec3 plate = uCloth[2] * (0.86 + 0.3 * step(0.3, band) * step(vRest.y, 1.24)) * (1.0 - 0.45 * min(1.0, edge));
                        diffuseColor.rgb = mix(diffuseColor.rgb, plate, inside);
                        if (abs(vRest.y - 1.005) < 0.019) diffuseColor.rgb = vec3(0.012);
                    }
                }`);
    };
    material.customProgramCacheKey = () => 'farda';
    return material;
}

/** Letras brancas em relevo: POLÍCIA em 7 matrizes de 5 × 7 pontos, com `w` metros de largura. */
export function insignia(w) {
    const letters = [
        [30, 17, 17, 30, 16, 16, 16], [14, 17, 17, 17, 17, 17, 14], [16, 16, 16, 16, 16, 16, 31],
        [2, 4, 14, 4, 4, 4, 14], [14, 17, 16, 16, 16, 17, 14], [14, 4, 4, 4, 4, 4, 14], [14, 17, 17, 31, 17, 17, 17]
    ];
    const pos = [];
    const idx = [];
    const step = w / 41;
    letters.forEach((letter, k) => letter.forEach((line, j) => {
        for (let i = 0; i < 5; i++) {
            if (!(line & (16 >> i))) continue;
            const x = (k * 6 + i) * step - w / 2;
            const y = (2.5 - j) * step;
            const a = pos.length / 3;
            pos.push(x, y, 0, x + step, y, 0, x + step, y + step, 0, x, y + step, 0);
            idx.push(a, a + 1, a + 2, a, a + 2, a + 3);
        }
    }));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    return P.geo(g, WHITE);
}

/** Leitor da malha em repouso: superfície do tronco à frente e atrás, e a caixa do crânio. */
function measure({ attributes: { position: p, skinIndex } }) {
    const near = (x, y, back) => {
        let z = 0;
        for (let i = 0; i < p.count; i++) {
            if (skinIndex.array[i * 4] > 2 || Math.hypot(p.getX(i) - x, p.getY(i) - y) > 0.045) continue;
            z = back ? Math.min(z, p.getZ(i)) : Math.max(z, p.getZ(i));
        }
        return z;
    };
    const skull = { x: 0, back: 0, front: 0, top: 0 };
    for (let i = 0; i < p.count; i++) {
        const y = p.getY(i);
        if (y < 1.66) continue;
        skull.top = Math.max(skull.top, y);
        if (y > BRIM + 0.03) continue;
        skull.x = Math.max(skull.x, Math.abs(p.getX(i)));
        skull.back = Math.min(skull.back, p.getZ(i));
        skull.front = Math.max(skull.front, p.getZ(i));
    }
    return { near, skull };
}

/** Assenta letras e distintivos na curva do peito, `lift` m acima do tecido. */
function drape(g, near, back, lift) {
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + near(p.getX(i), p.getY(i) + CHEST, back) + (back ? -lift : lift));
    return g;
}

function cap(color, { x, back, front, top }) {
    const z = (front + back) / 2, rz = (front - back) / 2 + 0.006, rx = x + 0.005;
    const base = BRIM - 0.012 - HEAD[0];
    const dome = new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2);
    const p = dome.attributes.position;
    // Copa quase reta até a metade e só depois arredonda, como um boné de verdade.
    for (let i = 0; i < p.count; i++) {
        const k = Math.hypot(p.getX(i), p.getZ(i)), f = k > 0 ? k ** 0.62 / k : 0;
        p.setXYZ(i, p.getX(i) * f * rx, p.getY(i) * (top - BRIM + 0.008), p.getZ(i) * f * rz);
    }
    dome.computeVertexNormals();
    dome.translate(0, base, z - HEAD[1]);
    // Aba: meia-lua de 7,5 cm que desce para os lados.
    const pos = [], idx = [], n = 14;
    for (const y of [0, -0.006]) for (let i = 0; i <= n; i++) {
        const a = (i / n - 0.5) * 2.5, c = Math.cos(a), s = Math.sin(a);
        const out = 0.075 * Math.max(0, Math.cos(a * 1.18)) ** 0.6;
        for (const e of [0, 1]) pos.push(s * (rx + e * out * 0.25), base + 0.004 + y - e * 0.012 - 0.021 * s * s * e, z - HEAD[1] + c * rz + e * out);
    }
    for (const [o, flip] of [[0, 0], [(n + 1) * 2, 1]]) for (let i = 0; i < n; i++) {
        const a = o + i * 2;
        idx.push(...(flip ? [a, a + 2, a + 1, a + 1, a + 2, a + 3] : [a, a + 1, a + 2, a + 1, a + 3, a + 2]));
    }
    const peak = new THREE.BufferGeometry();
    peak.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    peak.setIndex(idx);
    peak.computeVertexNormals();
    return [P.geo(dome, color), P.geo(peak, color), P.cyl(0.009, 0.009, 0.006, 0, top - HEAD[0] + 0.0, z - HEAD[1], color, 8),
        P.cyl(0.015, 0.015, 0.004, 0, base + 0.04, z - HEAD[1] + rz * 0.985, GOLD, 6, Math.PI / 2)];
}

/** Agente de farda, colete e boné, no mesmo formato de createAvatarHuman. */
export function fardado(avatar, { height, shirt = 0x8a8f95, trousers = 0x2b2e33, vest = 0x15171a, hat = 0x2a2d32 } = {}) {
    const material = cloth(avatar, shirt, trousers, vest);
    litByLamps(material);
    const h = createAvatarHuman(avatar, { height, lod: 0, material });
    const { near, skull } = measure(avatar.lods[0]);
    const wear = (bone, parts) => {
        const own = propMaterial().clone();
        delete own.userData.lamps;
        litByLamps(own);
        const mesh = new THREE.Mesh(P.merge(parts), own);
        mesh.castShadow = mesh.receiveShadow = true;
        bone.add(mesh);
    };
    wear(h.bones.head, cap(hat, skull));
    const front = (x, y) => near(x, y + CHEST, false) + 0.022;
    wear(h.bones.chest, [
        drape(insignia(0.23).rotateY(Math.PI).translate(0, 0.075, 0), near, true, 0.031),
        drape(insignia(0.13).translate(-0.062, 0.062, 0), near, false, 0.031),
        P.cyl(0.018, 0.018, 0.006, 0.085, 0.062, front(0.085, 0.062) + 0.003, GOLD, 6, Math.PI / 2),
        P.box(0.048, 0.075, 0.028, -0.092, -0.01, front(-0.092, -0.01) + 0.01, INK),
        P.cyl(0.003, 0.004, 0.08, -0.108, 0.062, front(-0.092, -0.01) + 0.012, INK),
        ...[-0.09, 0, 0.09].map((x) => P.box(0.058, 0.082, 0.03, x, -0.135, front(x, -0.135) + 0.011, INK))
    ]);
    return h;
}
