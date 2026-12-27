/**
 * Peças comuns aos marcos da orla: referencial girado, encaixe de um edifício na pegada do
 * mapa e geometria básica de pedra, bronze e água (landmarks.js, heritage.js, monuments.js).
 */
import * as THREE from 'three';
import { applyWorldUV } from '../../shared/gfx/core.js';
import { LAND_Y, S0, N0 } from './config.js';
import { surf } from './batch.js';
import { P } from './props.js';

export const Y = LAND_Y;
export const WHITE = 0xf3f0e8;
export const DARK = 0x2a2e33;
export const BRONZE = 0x6a5236;

/** Pedra, reboco e pintura dos monumentos: recebem o refletor de piso à noite. */
export const stone = (g, wash = 1, rough = 0.72) => surf(g, rough, 0, 0, wash);
/** Peça sem acabamento próprio ganha o de pedra/reboco. */
export const dressed = (parts, wash = 1) => parts.map((g) => (g.attributes.aSurf ? g : stone(g, wash)));
export const bronze = (g) => surf(g, 0.42, 0.62);

export function boxGeo(w, h, d, x, y, z, uvScale = 2) {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(x, y, z);
    return applyWorldUV(g, uvScale);
}

/** Disco de piso (ou elipse) no referencial do marco. */
export function discGeo(rx, rz, y, uvScale = 3, seg = 40) {
    const g = new THREE.CircleGeometry(1, seg);
    g.rotateX(-Math.PI / 2);
    g.scale(rx, 1, rz);
    g.translate(0, y, 0);
    return applyWorldUV(g, uvScale);
}

/**
 * Referencial de um marco: origem (x, z) em coordenadas reais, piso em y e giro `ry`
 * (= −rot do mapa). `ground` leva uma peça de chão já com UV para o corte real; `m` é a
 * matriz para `batch.add(peças, m, { real: true })`; `point` converte um ponto local.
 */
export function frame(x, z, ry = 0, y = Y) {
    const m = new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z);
    const c = Math.cos(ry);
    const s = Math.sin(ry);
    return {
        x, z, ry, m,
        ground(g) {
            g.applyMatrix4(m);
            g.userData.real = true;
            return g;
        },
        point: (lx, lz) => ({ x: x + lx * c + lz * s, z: z - lx * s + lz * c })
    };
}

/** Anel de borda (mureta de fonte), elíptico. */
export function rimGeo(rx, rz, tube, y, color) {
    const g = new THREE.TorusGeometry(1, tube / Math.min(rx, rz), 8, 44);
    g.rotateX(Math.PI / 2);
    g.scale(rx, Math.min(rx, rz), rz);
    g.translate(0, y, 0);
    return P.geo(g, color);
}

/** Tambor de base elíptica (bacia, taça, degrau de fonte). */
export function drum(rx, rz, h, y, color, seg = 32, taper = 1) {
    const g = new THREE.CylinderGeometry(taper, 1, h, seg);
    g.scale(rx, 1, rz);
    g.translate(0, y + h / 2, 0);
    return P.geo(g, color);
}

/** Peça girada em torno de y e levada a (x, y, z) no referencial do marco. */
export const place = (g, x, y, z, ry = 0) => {
    if (ry) g.rotateY(ry);
    return g.translate(x, y, z);
};

/**
 * Jato parabólico de `from` a `to` (pontos locais [x, y, z]) com flecha `rise` acima da corda:
 * y(t) = lerp(y0, y1, t) + 4 · rise · t · (1 − t). Com gravidade g, o voo dura T = √(8·rise/g)
 * e a velocidade de saída é (Δx/T, Δy/T + g·T/2, Δz/T), que water.js usa em cada gota.
 */
export function arcJet(f, from, to, rise, r = 0.03, more = {}) {
    const a = f.point(from[0], from[2]);
    const b = f.point(to[0], to[2]);
    const T = Math.sqrt(8 * rise / 9.8);
    return { from: [a.x, Y + from[1], a.z], vel: [(b.x - a.x) / T, (to[1] - from[1]) / T + 4.9 * T, (b.z - a.z) / T], land: Y + to[1], r: Math.max(0.011, r * 0.75), n: Math.round(26 + 46 * T), ...more };
}

/** Chafariz vertical de altura `h` (v = √(2·g·h)) que se abre em leque e cai em `land`. */
export function plume(f, [x, y, z], h, land, more = {}) {
    const p = f.point(x, z);
    return { from: [p.x, Y + y, p.z], vel: [0, Math.sqrt(19.6 * h), 0], land: Y + land, r: 0.02, spread: 0.5, n: 160, mist: 2, ...more };
}

/** Telhado de quatro águas indexado (fundível por material). */
export function hipRoofGeo(w, d, h, x, y, z, overhang = 0.6) {
    const g = new THREE.BufferGeometry();
    const a = w / 2 + overhang;
    const b = d / 2 + overhang;
    const r = Math.max(0, a - b);
    const v = [
        [-a, 0, -b], [a, 0, -b], [a, 0, b], [-a, 0, b], [-r, h, 0], [r, h, 0]
    ];
    const tris = [[0, 4, 5], [0, 5, 1], [2, 5, 4], [2, 4, 3], [1, 5, 2], [3, 4, 0]];
    const pos = [];
    for (const t of tris) for (const i of t) pos.push(v[i][0] + x, v[i][1] + y, v[i][2] + z);
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const idx = Uint16Array.from({ length: pos.length / 3 }, (_, i) => i);
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeVertexNormals();
    // canal da telha desce a água: u corre no beiral, v sobe do beiral à cumeeira
    const uv = new Float32Array(pos.length / 3 * 2);
    for (let i = 0; i < uv.length / 2; i++) {
        const side = i >= 12;
        const run = side ? pos[i * 3] - x : pos[i * 3 + 2] - z;
        uv[i * 2] = pos[i * 3 + (side ? 2 : 0)] / 3;
        uv[i * 2 + 1] = -Math.abs(run) * Math.hypot(1, h / b) / 3;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return g;
}

/**
 * Referencial de um edifício do mapa: [s, n, largura, fundo, rot] é a pegada; o modelo é
 * desenhado em medidas próprias, com a fachada em z = `front` e o fundo em z = `back`, e a
 * matriz o encaixa na pegada (escala sx em x, sz em z, sy na altura). `base` afunda o
 * embasamento até o chão dos lotes, 22 cm abaixo da calçada.
 */
export function building([s, n, , depth, rot], front, back, sx, sy, base = -0.25) {
    const ry = -rot;
    const sz = depth / (front - back);
    const mid = (front + back) / 2 * sz;
    const x = s - S0 - Math.sin(ry) * mid;
    const z = n - N0 - Math.cos(ry) * mid;
    const m = new THREE.Matrix4().makeRotationY(ry).scale(new THREE.Vector3(sx, sy, sz)).setPosition(x, Y + base, z);
    return {
        m, ry, sz,
        ground(g) {
            g.applyMatrix4(m);
            g.userData.real = true;
            return g;
        },
        // referencial sem escala na frente da pegada, para adro, jardim e gradil
        yard: frame(s - S0 + Math.sin(ry) * depth / 2, n - N0 + Math.cos(ry) * depth / 2, ry)
    };
}
