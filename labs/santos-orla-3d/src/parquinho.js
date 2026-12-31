/**
 * Parquinhos de tronco na areia, ao lado das estações de ginástica.
 *
 * DOCUMENTO / FOTO
 *   - Prefeitura: 15 conjuntos na orla, cada um com dois balanços duplos, duas gangorras duplas
 *     e um escorregador.
 *   - Fotos da manutenção da orla e da academia de inox: eucalipto roliço, escorregador de duas
 *     rampas em "A", gangorra de tronco sobre dois moirões.
 * ESTIMATIVA: endereço exato e a arrumação dos brinquedos dentro do conjunto.
 *
 * Balanço: pêndulo simples de 1,95 m, θ" = −(g / L)·sen θ − 0,12·θ'. O impulso é dado na descida.
 */
import * as THREE from 'three';
import { P } from './props.js';
import { surf, steel, timber } from './batch.js';

export const YARD = { w: 15, d: 7 };
export const ROPE = 1.95;
const BEAM = 2.42;
/** Assentos de balanço no referencial do conjunto: [x, z]. O vaivém é em z. */
export const SWINGS = [-6.3, -5.1, -2.7, -1.5].map((x) => [x, -1.1]);
export const BEAM_Y = BEAM;

const LOG = 0xa9783f, LOG_DARK = 0x8c6233, BOLT = 0x565b5e;

export function yardParts() {
    const parts = [];
    const log = (a, b, r = 0.08, color = LOG) => {
        const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), dir = B.clone().sub(A), l = dir.length();
        const g = P.cyl(r * 0.94, r, l, 0, 0, 0, color, 9);
        g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
        parts.push(timber(g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2)));
    };
    // dois balanços duplos: cavaletes em A e travessa
    for (const cx of [-5.7, -2.1]) {
        for (const s of [-1, 1]) {
            const x = cx + s * 1.55;
            log([x + s * 0.16, -0.25, -2.15], [x, BEAM + 0.12, -1.02], 0.085, s > 0 ? LOG : LOG_DARK);
            log([x + s * 0.16, -0.25, -0.05], [x, BEAM + 0.12, -1.18], 0.085, LOG);
            log([x + s * 0.09, 1.0, -1.66], [x + s * 0.09, 1.0, -0.54], 0.055, LOG_DARK);
            parts.push(steel(P.cyl(0.02, 0.02, 0.26, x, BEAM - 0.02, -1.1, BOLT, 6, Math.PI / 2), 0.5));
        }
        log([cx - 1.85, BEAM, -1.1], [cx + 1.85, BEAM, -1.1], 0.09);
    }
    // escorregador de duas pernas em A: escada de um lado, prancha do outro
    {
        const z = -1.0, top = 1.75;
        for (const s of [-1, 1]) {
            log([1.0, -0.25, z + s * 0.3], [2.05, top + 0.35, z + s * 0.3], 0.065);
            log([2.3, -0.25, z + s * 0.36], [2.05, top + 0.1, z + s * 0.34], 0.07, LOG_DARK);
        }
        for (let k = 0; k < 6; k++) {
            const u = (k + 0.7) / 6.6;
            log([1.0 + 1.05 * u, -0.1 + (top + 0.2) * u, z - 0.36], [1.0 + 1.05 * u, -0.1 + (top + 0.2) * u, z + 0.36], 0.035, LOG_DARK);
        }
        const run = 2.75, a = Math.atan2(top - 0.28, run), l = Math.hypot(top - 0.28, run);
        for (let k = 0; k < 4; k++) parts.push(surf(P.box(l, 0.035, 0.118, 2.05 + run / 2, (top + 0.28) / 2, z - 0.18 + k * 0.12, k % 2 ? 0x9a5f3a : 0x8f5633, 0, 0, -a), 0.38));
        for (const s of [-1, 1]) log([2.02, top + 0.1, z + s * 0.29], [2.05 + run, 0.36, z + s * 0.29], 0.055);
        log([4.45, -0.2, z - 0.34], [4.45, 0.42, z - 0.34], 0.06, LOG_DARK);
        log([4.45, -0.2, z + 0.34], [4.45, 0.42, z + 0.34], 0.06, LOG_DARK);
    }
    // duas gangorras duplas: tronco grosso entre dois moirões, com pegador
    for (const [x, tilt] of [[-4.6, 0.17], [-2.6, -0.17], [4.9, 0.16], [6.4, -0.17]]) {
        const z = x < 0 ? 1.9 : 0.9, h = 0.46, L = 1.65;
        const s = Math.sin(tilt) * L, c = Math.cos(tilt) * L;
        log([x, h - s, z - c], [x, h + s, z + c], 0.11, x < 0 ? LOG : LOG_DARK);
        for (const e of [-1, 1]) {
            log([x + e * 0.2, -0.3, z], [x + e * 0.2, 0.68, z], 0.075, LOG_DARK);
            const y = h + Math.sin(tilt) * e * 1.12, zz = z + Math.cos(tilt) * e * 1.12;
            parts.push(steel(P.tube([[x - 0.17, y + 0.3, zz], [x, y + 0.3, zz], [x + 0.17, y + 0.3, zz]], 0.016, BOLT), 0.5), steel(P.cyl(0.016, 0.016, 0.3, x, y + 0.16, zz, BOLT, 6), 0.5));
            parts.push(P.box(0.24, 0.04, 0.34, x, h + Math.sin(tilt) * e * 1.42 + 0.12, z + Math.cos(tilt) * e * 1.42, 0x6d4a29, 0, -tilt));
        }
        parts.push(steel(P.cyl(0.018, 0.018, 0.46, x, h, z, BOLT, 6, 0, Math.PI / 2), 0.5));
    }
    // tronco deitado que serve de banco na borda
    log([1.2, 0.16, 2.5], [4.4, 0.16, 2.5], 0.16, LOG_DARK);
    return parts;
}

/** Um assento com as duas correntes; a origem fica na travessa. */
export function swingGeometry() {
    const parts = [
        P.box(0.46, 0.035, 0.2, 0, -ROPE, 0, 0x2b2d2f),
        P.box(0.48, 0.02, 0.05, 0, -ROPE + 0.005, 0.1, 0x3a3d40)
    ];
    for (const s of [-1, 1]) {
        // elos alternados de corrente: caixas finas em duas direções
        for (let k = 0; k < 26; k++) {
            const y = -0.04 - (k + 0.5) * ((ROPE - 0.06) / 26);
            parts.push(P.box(k % 2 ? 0.02 : 0.007, 0.062, k % 2 ? 0.007 : 0.02, s * 0.22, y, 0, 0x8c9296));
        }
    }
    return parts;
}
