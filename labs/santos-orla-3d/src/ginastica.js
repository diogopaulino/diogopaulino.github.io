/**
 * Estações de ginástica na areia: aparelhos, lugares e as poses de cada exercício.
 *
 * ESTIMATIVA: a orla tem aparelhos públicos, mas o mapa não traz o endereço deles. Aqui fica
 * uma estação entre cada par de canais, ao lado de um acesso à areia.
 *
 * Medidas (m, no referencial da estação; +z = mar):
 *   barra fixa 2,24 de altura · paralelas a 1,26, com 0,58 de vão · prancha de 0,34 a 0,66
 * Poses: u = 0 embaixo … 1 em cima. Mãos e pés por cinemática inversa, presos ao aparelho.
 */
import * as THREE from 'three';
import { P } from './props.js';
import { surf, steel } from './batch.js';
import { limb } from './bike.js';
import { CANALS, PLATFORMS, ZONES, hasSand } from './config.js';
import { clamp, lerp, smoothstep } from '../../shared/gfx/core.js';

const BAR = 2.24, DIP = 1.26, GAP = 0.29;
const DECK = 0.1;
export const GYM = { w: 11, d: 5 };

export const GYMS = CANALS.slice(1).map((c, i) => {
    const mid = (c.x + CANALS[i].x) / 2;
    return { x: Math.round((mid - 8) / 34) * 34 + 8 + 13, z: ZONES.sandTop + 5.5, ry: 0 };
}).filter((g) => hasSand(g.x) && !PLATFORMS.some((p) => g.x > p.x0 - 10 && g.x < p.x1 + 10));

/** Onde se treina: x, z e giro na estação; `free` é o do jogador, os outros têm gente. */
export const EXERCISES = [
    { id: 'barra', name: 'Barra fixa', verb: 'Treinar na barra', x: -2.5, z: 0, ry: 0, time: 1.75 },
    { id: 'paralela', name: 'Paralelas', verb: 'Treinar nas paralelas', x: 0.1, z: 0, ry: 0, time: 1.5 },
    { id: 'abdominal', name: 'Abdominal', verb: 'Fazer abdominal', x: 2.6, z: 0, ry: 0, time: 1.45 },
    { id: 'flexao', name: 'Flexão', verb: 'Fazer flexão', x: 4.55, z: 0.1, ry: 0, time: 1.25 }
];
/** Lugares de quem já está treinando: [exercício, x, z, giro]. */
export const REGULARS = [['barra', -4.1, 0, 0], ['flexao', 4.55, -1.9, Math.PI]];

/** Peças de uma estação, com o centro na origem. */
export function gymParts(batch) {
    const BLUE = 0x1f5f8b, YELLOW = 0xe7b021, STEEL = 0xc9ced0;
    const { w, d } = GYM;
    const parts = [
        surf(P.box(w, 0.5, d, 0, DECK - 0.25, 0, 0x3b4044), 0.95),
        ...[-1, 1].flatMap((s) => [
            surf(P.box(w + 0.24, 0.5, 0.12, 0, DECK - 0.23, s * (d / 2 + 0.06), 0x8a6a48), 0.85),
            surf(P.box(0.12, 0.5, d, s * (w / 2 + 0.06), DECK - 0.23, 0, 0x8a6a48), 0.85)
        ])
    ];
    const post = (x, z, h, r = 0.045, color = BLUE) => parts.push(
        surf(P.cyl(r, r, h, x, DECK + h / 2, z, color, 12), 0.45),
        surf(P.cyl(r * 1.9, r * 2.1, 0.03, x, DECK + 0.015, z, 0x24282b, 12), 0.6),
        surf(P.cyl(r * 1.12, r * 1.12, 0.05, x, DECK + h, z, YELLOW, 12), 0.5)
    );
    const bar = (a, b, r = 0.017, color = STEEL) => {
        const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
        const g = P.cyl(r, r, l, 0, 0, 0, color, 10);
        g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize()));
        parts.push(steel(g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), 0.28));
    };
    // barra fixa em três vãos
    for (const x of [-4.9, -3.3, -1.7]) post(x, 0, 2.42, 0.05);
    bar([-4.9, DECK + BAR, 0], [-3.3, DECK + BAR, 0]);
    bar([-3.3, DECK + BAR, 0], [-1.7, DECK + BAR, 0]);
    // paralelas
    for (const s of [-1, 1]) {
        for (const z of [-0.75, 0.75]) post(0.1 + s * (GAP + 0.02), z, DIP - 0.03, 0.035);
        bar([0.1 + s * (GAP + 0.02), DECK + DIP, -1], [0.1 + s * (GAP + 0.02), DECK + DIP, 1], 0.02);
    }
    // prancha: cabeça para a avenida, pés presos do lado do mar
    const len = 1.5, tilt = Math.atan2(0.3, len);
    parts.push(surf(P.box(0.42, 0.05, len, 2.6, DECK + 0.5, 0, 0x7d5836, 0, -tilt), 0.75));
    for (const [z, h] of [[-0.62, 0.36], [0.62, 0.6]]) for (const s of [-1, 1]) post(2.6 + s * 0.17, z, h, 0.028);
    bar([2.38, DECK + 0.82, 0.7], [2.82, DECK + 0.82, 0.7], 0.022);
    for (const s of [-1, 1]) bar([2.6 + s * 0.17, DECK + 0.58, 0.66], [2.6 + s * 0.17, DECK + 0.82, 0.7], 0.014);
    // apoios baixos de flexão
    for (const [x, z] of [[4.55, 0.42], [4.55, -2.22]]) for (const s of [-1, 1]) {
        bar([x + s * 0.27, DECK + 0.13, z - 0.1], [x + s * 0.27, DECK + 0.13, z + 0.1], 0.016);
        for (const e of [-0.1, 0.1]) bar([x + s * 0.27, DECK, z + e], [x + s * 0.27, DECK + 0.13, z + e], 0.012);
    }
    // placa
    post(-4.9, -2.1, 1.9, 0.035);
    post(-3.5, -2.1, 1.9, 0.035);
    const face = batch.sign(256, 128, 1.36, 0.68, (g, sw, sh) => {
        g.fillStyle = '#12496b';
        g.fillRect(0, 0, sw, sh);
        g.fillStyle = '#e7b021';
        g.fillRect(0, sh - 14, sw, 14);
        g.fillStyle = '#ffffff';
        g.font = 'bold 27px Arial, sans-serif';
        g.fillText('ESTAÇÃO DE', sw / 2, 34, sw - 24);
        g.fillText('GINÁSTICA', sw / 2, 66, sw - 24);
        g.font = '15px Arial, sans-serif';
        g.fillText('barra · paralelas · abdominal', sw / 2, 95, sw - 20);
    }, { key: 'ginastica' });
    parts.push(face.rotateY(Math.PI).translate(-4.2, DECK + 1.52, -2.13), P.box(1.4, 0.72, 0.03, -4.2, DECK + 1.52, -2.11, 0xdfe3e4));
    return parts;
}

// ---------- poses ----------
const goal = new THREE.Vector3(), pole = new THREE.Vector3();
const hipM = new THREE.Matrix4(), trunk = new THREE.Matrix4();
const tip = new THREE.Quaternion(), flat = new THREE.Quaternion();
const e = new THREE.Euler();

/**
 * Pose do exercício, com o corpo no chão da estação e a frente para +z.
 * @param {number} u 0 embaixo … 1 em cima
 * @param {{ t?: number, tired?: number, trunk?: number }} o relógio, cansaço 0–1 e altura do piso sob os pés
 */
export function exercise(h, id, u, { t = 0, tired = 0, floor = DECK } = {}) {
    const b = h.bones;
    const k = 1 / h.object.scale.y;
    const shake = tired * u * 0.016 * Math.sin(t * 34);
    const breath = Math.sin(t * 2.2) * 0.012;
    const hang = (hands, reach, legs) => {
        // altura do quadril: ombros a `reach` das mãos
        const shoulder = hands.y - reach;
        b.hips.position.set(shake, (shoulder * k) - 0.465, (legs.z ?? 0) * k);
        b.hips.rotation.set(legs.lean, 0, shake);
        b.spine.rotation.set(-0.35 * legs.lean + breath, 0, 0);
        b.chest.rotation.set(-0.25 * legs.lean + legs.chest, 0, 0);
        b.neck.rotation.set(legs.look * 0.5, 0, 0);
        b.head.rotation.set(legs.look * 0.5, 0, 0);
        for (const [thigh, shin, foot, s] of [[b.thighL, b.shinL, b.footL, 1], [b.thighR, b.shinR, b.footR, -1]]) {
            thigh.rotation.set(legs.thigh + s * 0.05 * legs.cross, 0, s * 0.03);
            shin.rotation.set(legs.shin + (s > 0 ? 0.1 : 0) * legs.cross, 0, 0);
            foot.rotation.set(0.5, 0, 0);
        }
    };
    const grip = (at, towards, twist = 0) => {
        for (const s of [1, -1]) {
            const arm = s > 0 ? b.armL : b.armR, fore = s > 0 ? b.foreL : b.foreR, hand = s > 0 ? b.handL : b.handR;
            goal.set(s * at.x, at.y, at.z).multiplyScalar(k);
            pole.set(s * towards.x, towards.y, towards.z);
            limb(trunk, arm, fore, hand, goal, pole, s * twist);
            hand.rotation.set(at.bend ?? 0, 0, 0);
        }
    };
    const settle = () => {
        for (const bone of [b.hips, b.spine, b.chest]) bone.updateMatrix();
        hipM.copy(b.hips.matrix);
        trunk.multiplyMatrices(hipM, b.spine.matrix).multiply(b.chest.matrix);
    };
    if (id === 'barra') {
        const y = floor + BAR;
        hang({ y }, lerp(0.5, 0.05, u), { lean: lerp(0.02, -0.16, u), chest: -0.14 * u, look: lerp(-0.12, -0.34, u), thigh: lerp(0.1, 0.02, u) + 0.05 * Math.sin(t * 1.7) * (1 - u), shin: 0.55, cross: 1, z: lerp(0, -0.12, u) });
        settle();
        grip({ x: 0.27, y: y - 0.045, z: 0, bend: 0.25 }, { x: 0.7, y: -1, z: 0.1 });
        // dedos fechados na barra: a mão aponta para cima com a palma para a frente
    } else if (id === 'paralela') {
        const y = floor + DIP;
        hang({ y }, lerp(-0.2, -0.5, u), { lean: lerp(0.42, 0.1, u), chest: 0.05, look: lerp(-0.42, -0.1, u), thigh: lerp(0.35, 0.18, u), shin: lerp(1.75, 0.95, u), cross: 1, z: lerp(-0.1, -0.02, u) });
        settle();
        grip({ x: GAP + 0.02, y: y + 0.045, z: 0.03, bend: -1.15 }, { x: 0.35, y: 0.2, z: -1 });
    } else if (id === 'abdominal') {
        const curl = smoothstep(0, 1, u);
        b.hips.position.set(0, (floor + 0.66) * k, 0.16 * k);
        b.hips.rotation.set(lerp(-1.78, -1.12, curl), 0, 0);
        b.spine.rotation.set(0.12 + 0.52 * curl, 0, 0);
        b.chest.rotation.set(0.06 + 0.42 * curl + breath, 0, 0);
        b.neck.rotation.set(0.12 + 0.2 * curl, 0, 0);
        b.head.rotation.set(0.1 + 0.12 * curl + shake, 0, 0);
        settle();
        for (const s of [1, -1]) {
            goal.set(s * 0.1, floor + 0.78, 0.66).multiplyScalar(k);
            limb(hipM, s > 0 ? b.thighL : b.thighR, s > 0 ? b.shinL : b.shinR, s > 0 ? b.footL : b.footR, goal, pole.set(s * 0.12, 1, -0.05), 0, tip);
            flat.setFromEuler(e.set(-0.25, 0, 0));
            (s > 0 ? b.footL : b.footR).quaternion.copy(tip).invert().multiply(flat);
            const arm = s > 0 ? b.armL : b.armR, fore = s > 0 ? b.foreL : b.foreR, hand = s > 0 ? b.handL : b.handR;
            arm.rotation.set(-0.95, 0, s * 0.35);
            fore.rotation.set(-2.15, -s * 0.75, 0);
            hand.rotation.set(-0.2, 0, 0);
        }
    } else {
        // Flexão: o corpo reto gira sobre a ponta dos pés.
        const top = lerp(0.26, 0.52, u);
        const a = Math.asin(clamp((top - 0.1) / 1.33, 0, 0.9));
        const toe = -0.92;
        b.hips.position.set(shake, (floor + 0.12 + 0.88 * Math.sin(a)) * k, (toe + 0.88 * Math.cos(a)) * k);
        b.hips.rotation.set(Math.PI / 2 - a, 0, 0);
        b.spine.rotation.set(-0.03 + breath, 0, 0);
        b.chest.rotation.set(-0.03, 0, 0);
        b.neck.rotation.set(-0.32, 0, 0);
        b.head.rotation.set(-0.3, 0, 0);
        settle();
        for (const [thigh, shin, foot, s] of [[b.thighL, b.shinL, b.footL, 1], [b.thighR, b.shinR, b.footR, -1]]) {
            thigh.rotation.set(0.03, 0, s * 0.03);
            shin.rotation.set(0.04, 0, 0);
            foot.rotation.set(-0.35, 0, 0);
        }
        grip({ x: 0.27, y: floor + 0.175, z: 0.32, bend: -1.2 }, { x: 0.75, y: 0.5, z: -0.8 });
    }
}

/** Altura do corpo ao longo da repetição: força para subir, segura e desce devagar. */
export const stroke = (p) => (p < 0.42 ? smoothstep(0, 0.42, p) : p < 0.52 ? 1 : 1 - smoothstep(0.52, 1, p));

// ---------- corpo mais forte ----------
/** Volume ganho por osso com força 100, em m para fora da pele. */
const GAIN = {
    spine: 0.003, chest: 0.02, neck: 0.008, armL: 0.021, foreL: 0.011, armR: 0.021, foreR: 0.011,
    thighL: 0.011, shinL: 0.006, thighR: 0.011, shinR: 0.006
};
const rests = new WeakMap();
/** Engrossa braço, peito e perna na própria malha, ao longo da normal. `k` de 0 a 1. */
export function muscle(human, k) {
    const { geometry, skeleton } = human.object;
    const { position, normal, skinIndex, skinWeight } = geometry.attributes;
    let rest = rests.get(geometry);
    if (!rest) {
        const gains = skeleton.bones.map((bone) => GAIN[bone.name] || 0);
        const push = new Float32Array(position.count);
        for (let i = 0; i < position.count; i++) {
            const w = skinWeight.getX(i);
            push[i] = gains[skinIndex.getX(i)] * w + gains[skinIndex.getY(i)] * (1 - w);
            // No peito cresce a frente e as costas de cima, não a cintura.
            const y = position.getY(i);
            if (y > 1.05 && y < 1.5 && Math.abs(position.getX(i)) < 0.2) push[i] *= smoothstep(1.1, 1.32, y);
        }
        rest = { at: position.array.slice(), push, k: 0 };
        rests.set(geometry, rest);
    }
    if (Math.abs(rest.k - k) < 0.004) return;
    rest.k = k;
    for (let i = 0; i < position.count; i++) {
        const g = rest.push[i] * k;
        position.setXYZ(i, rest.at[i * 3] + normal.getX(i) * g, rest.at[i * 3 + 1] + normal.getY(i) * g * 0.4, rest.at[i * 3 + 2] + normal.getZ(i) * g);
    }
    position.needsUpdate = true;
}
