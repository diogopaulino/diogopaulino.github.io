/**
 * Parquinhos de tronco na areia, ao lado das estações de ginástica.
 *
 * DOCUMENTO / FOTO
 *   - Prefeitura: 15 conjuntos na orla, cada um com dois balanços duplos, duas gangorras duplas
 *     e um escorregador.
 *   - Fotos da manutenção da orla e da academia de inox: eucalipto roliço, escorregador de duas
 *     rampas em "A", gangorra de tronco sobre dois moirões, balanço de dois postes quase juntos em
 *     cada ponta e travessa por cima.
 *   - Endereço de 6 conjuntos no mapa (pontos.js).
 * ESTIMATIVA: os outros endereços, a arrumação dentro do conjunto e o assento do balanço (tábua de
 * madeira em corrente galvanizada, o usual nesses conjuntos; nenhuma foto mostra de perto).
 *
 * A física e a pose do balanço ficam em balanco.js.
 */
import * as THREE from 'three';
import { P } from './props.js';
import { surf, steel, timber } from './batch.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const YARD = { w: 15, d: 7 };
export const ROPE = 1.95;
const BEAM = 2.42;
/** Assentos de balanço no referencial do conjunto: [x, z]. O vaivém é em z. */
export const SWINGS = [-6.3, -5.1, -2.7, -1.5].map((x) => [x, -1.1]);
export const BEAM_Y = BEAM;
/** Eixo de cada gangorra [x, z]; tronco de 3,3 m, assento a 1,42 m do eixo, curso de ±10°. */
export const SEESAWS = [[-4.6, 1.9], [-2.6, 1.9], [4.9, 0.9], [6.4, 0.9]];
export const SEESAW = { h: 0.46, L: 1.65, seat: 1.42, tilt: 0.175 };
/** Escorregador: pé da escada, alto e fim da rampa em x, na linha z. */
export const SLIDE = { z: -1, foot: 0.95, top: 2.05, end: 4.75, h: 1.82, low: 0.34 };

const LOG = 0xb58a48, LOG_DARK = 0x9a6f38, RED_WOOD = 0x8a4a2e, BOLT = 0x565b5e;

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
            log([x + s * 0.06, -0.25, -1.5], [x, BEAM + 0.12, -1.04], 0.085, s > 0 ? LOG : LOG_DARK);
            log([x + s * 0.06, -0.25, -0.7], [x, BEAM + 0.12, -1.16], 0.085, LOG);
            log([x + s * 0.04, 0.55, -1.42], [x + s * 0.04, 0.55, -0.78], 0.05, LOG_DARK);
            parts.push(steel(P.cyl(0.02, 0.02, 0.26, x, BEAM - 0.02, -1.1, BOLT, 6, Math.PI / 2), 0.5));
        }
        log([cx - 1.85, BEAM, -1.1], [cx + 1.85, BEAM, -1.1], 0.09);
    }
    // escorregador de duas pernas em A: escada de um lado, prancha do outro
    {
        const z = -1.0, top = 1.75;
        for (const s of [-1, 1]) {
            log([1.0, -0.25, z + s * 0.3], [2.05, top + 0.35, z + s * 0.3], 0.065, RED_WOOD);
            log([2.3, -0.25, z + s * 0.36], [2.05, top + 0.1, z + s * 0.34], 0.07, LOG_DARK);
        }
        for (let k = 0; k < 6; k++) {
            const u = (k + 0.7) / 6.6;
            log([1.0 + 1.05 * u, -0.1 + (top + 0.2) * u, z - 0.36], [1.0 + 1.05 * u, -0.1 + (top + 0.2) * u, z + 0.36], 0.035, LOG_DARK);
        }
        const run = 2.75, a = Math.atan2(top - 0.28, run), l = Math.hypot(top - 0.28, run);
        for (let k = 0; k < 4; k++) parts.push(surf(P.box(l, 0.035, 0.118, 2.05 + run / 2, (top + 0.28) / 2, z - 0.18 + k * 0.12, k % 2 ? 0x96502f : 0x8a472b, 0, 0, -a), 0.38));
        for (const s of [-1, 1]) log([2.02, top + 0.1, z + s * 0.29], [2.05 + run, 0.36, z + s * 0.29], 0.055, RED_WOOD);
        log([4.45, -0.2, z - 0.34], [4.45, 0.42, z - 0.34], 0.06, LOG_DARK);
        log([4.45, -0.2, z + 0.34], [4.45, 0.42, z + 0.34], 0.06, LOG_DARK);
    }
    // moirões das quatro gangorras; o tronco balança e é desenhado à parte (seesawGeometry)
    for (const [x, z] of SEESAWS) {
        const h = SEESAW.h;
        for (const e of [-1, 1]) {
            log([x + e * 0.2, -0.3, z], [x + e * 0.2, 0.68, z], 0.075, LOG_DARK);
        }
        parts.push(steel(P.cyl(0.018, 0.018, 0.46, x, h, z, BOLT, 6, 0, Math.PI / 2), 0.5));
    }
    return parts;
}

const plain = (g, color) => {
    const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.toArray(a, i * 3);
    return g.setAttribute('color', new THREE.BufferAttribute(a, 3));
};
/** Tronco da gangorra com assentos e pegadores; a origem é o eixo. */
export function seesawGeometry() {
    const { L, seat } = SEESAW, parts = [plain(new THREE.CylinderGeometry(0.1, 0.115, L * 2, 12, 6).rotateX(Math.PI / 2), LOG)];
    const { position, color } = parts[0].attributes;
    for (let i = 0; i < position.count; i++) { const k = 0.86 + 0.14 * Math.sin(position.getX(i) * 60 + position.getZ(i) * 3); color.setXYZ(i, color.getX(i) * k, color.getY(i) * k, color.getZ(i) * k); }
    for (const e of [-1, 1]) {
        parts.push(plain(new THREE.BoxGeometry(0.25, 0.04, 0.34).translate(0, 0.12, e * seat), 0x6d4a29),
            plain(new THREE.CylinderGeometry(0.016, 0.016, 0.4, 8).rotateZ(Math.PI / 2).translate(0, 0.36, e * (seat - 0.34)), BOLT),
            plain(new THREE.CylinderGeometry(0.016, 0.016, 0.3, 8).translate(0, 0.21, e * (seat - 0.34)), BOLT));
    }
    return mergeGeometries(parts);
}

/** Um assento com as duas correntes de elos; a origem fica na travessa. */
export function swingGeometry() {
    const paint = (g, color) => {
        const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) c.toArray(a, i * 3);
        return g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    };
    const link = new THREE.TorusGeometry(0.017, 0.0042, 3, 7).scale(1, 1.75, 1);
    const wood = new THREE.BoxGeometry(0.52, 0.042, 0.2).translate(0, -ROPE, 0);
    const worn = new THREE.BoxGeometry(0.4, 0.004, 0.14).translate(0, -ROPE + 0.022, 0);
    const parts = [paint(wood, 0x8a5f34), paint(worn, 0xa57b4a)];
    for (const s of [-1, 1]) {
        parts.push(paint(new THREE.BoxGeometry(0.05, 0.008, 0.23).translate(s * 0.23, -ROPE - 0.024, 0), BOLT),
            paint(new THREE.TorusGeometry(0.026, 0.007, 4, 9).translate(s * 0.23, -0.06, 0), BOLT));
        // acima do assento a corrente abre em dois tirantes, um em cada borda da tábua
        for (const e of [-1, 1]) {
            const bar = new THREE.CylinderGeometry(0.005, 0.005, 0.235, 5).rotateX(e * -0.44).translate(s * 0.23, -ROPE + 0.108, e * 0.05);
            parts.push(paint(bar, 0x9aa0a4));
        }
        const top = -0.09, foot = -ROPE + 0.215, n = Math.round((top - foot) / 0.05);
        for (let k = 0; k <= n; k++) {
            const g = link.clone();
            if (k % 2) g.rotateY(Math.PI / 2);
            parts.push(paint(g.translate(s * 0.23, top + ((foot - top) * k) / n, 0), 0xa3a9ad));
        }
    }
    return mergeGeometries(parts);
}
